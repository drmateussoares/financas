/* =====================================================================
 * CORREÇÕES — aplica um "pacote de correções" (texto JSON gerado pelo
 * Claude) aos dados: mostra antes → depois, aplica com desfazer e auditoria.
 * Formato: {"format":"mfin-patch","v":1,"title":"...","ops":[
 *   {"op":"set","path":"debts[id=sant].rateMonthlyPct","value":1.89,"note":"..."},
 *   {"op":"merge","path":"debts[id=sant]","value":{...}},
 *   {"op":"push","path":"medEntries","value":{...}},
 *   {"op":"remove","path":"cardItems[id=ci-gws]"} ]}
 * Por segurança, não altera configurações de segurança/sincronização nem o histórico.
 * ===================================================================== */
MF.patch = (() => {
  const U = MF.util;
  const FORBIDDEN = ['settings', 'meta', 'audit', 'schemaVersion'];
  function parsePath(p) {
    if (typeof p !== 'string' || !p) throw new Error('Caminho vazio');
    const parts = []; let cur = '', depth = 0;               // divide por "." fora de [ ]
    for (const ch of p) { if (ch === '[') depth++; if (ch === ']') depth--; if (ch === '.' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch; }
    parts.push(cur);
    return parts.map(seg => {
      const m = seg.match(/^([A-Za-z_]\w*)(?:\[(\w+)=([^\]]*)\])?$/);
      if (!m) throw new Error('Caminho inválido: ' + p);
      return { key: m[1], selK: m[2], selV: m[3] };
    });
  }
  /** Retorna {container, key} (objeto) ou {arr, index} (item de lista selecionado). */
  function locate(state, path) {
    const segs = parsePath(path);
    if (FORBIDDEN.includes(segs[0].key)) throw new Error(`"${segs[0].key}" é protegido e não pode ser alterado por correção.`);
    if (segs[0].key === 'bank' && segs[1] && segs[1].key === 'own') throw new Error('As credenciais do Meu Pluggy são protegidas e não podem ser alteradas por correção.');
    if (!(segs[0].key in MF.schema.defaults())) throw new Error('Área desconhecida: ' + segs[0].key);
    let obj = state;
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i], last = i === segs.length - 1;
      if (obj === null || typeof obj !== 'object') throw new Error('Caminho não encontrado: ' + path);
      if (sg.selK) {
        const arr = obj[sg.key]; if (!Array.isArray(arr)) throw new Error(`"${sg.key}" não é lista (${path})`);
        const idx = arr.findIndex(x => x && String(x[sg.selK]) === sg.selV);
        if (idx < 0) throw new Error(`Item não encontrado: ${sg.key}[${sg.selK}=${sg.selV}]`);
        if (last) return { arr, index: idx };
        obj = arr[idx];
      } else {
        if (last) return { container: obj, key: sg.key };
        if (obj[sg.key] === undefined) obj[sg.key] = {};
        obj = obj[sg.key];
      }
    }
  }
  const get = L => L.arr ? L.arr[L.index] : L.container[L.key];
  function applyOne(state, o) {
    const L = locate(state, o.path);
    if (o.op === 'set') { if (L.arr) L.arr[L.index] = U.clone(o.value); else L.container[L.key] = U.clone(o.value); }
    else if (o.op === 'merge') { const t = get(L); if (!t || typeof t !== 'object' || Array.isArray(t)) throw new Error('merge exige um objeto: ' + o.path); Object.assign(t, U.clone(o.value)); }
    else if (o.op === 'push') { const t = get(L); if (!Array.isArray(t)) throw new Error('push exige uma lista: ' + o.path); const v = U.clone(o.value); if (v && typeof v === 'object' && !Array.isArray(v) && !v.id && o.path !== 'medFiscal') v.id = U.uid(); t.push(v); }
    else if (o.op === 'remove') { if (!L.arr) throw new Error('remove exige um item selecionado: ' + o.path); L.arr.splice(L.index, 1); }
    else throw new Error('Operação desconhecida: ' + o.op);
  }
  const short = v => { if (v === undefined) return '(vazio)'; if (v === null) return '— (vazio)'; if (typeof v === 'number') return U.numMax(v, 6); if (typeof v === 'string') return v.length > 90 ? v.slice(0, 90) + '…' : v; const s = JSON.stringify(v); return s.length > 120 ? s.slice(0, 120) + '…' : s; };
  function parse(text) {
    let j; try { j = JSON.parse(String(text).trim().replace(/^```(?:json)?|```$/g, '')); } catch (e) { throw new Error('O texto colado não é um pacote válido (JSON). Copie o bloco inteiro.'); }
    if (j.format !== 'mfin-patch' || !Array.isArray(j.ops)) throw new Error(`Este texto não é um pacote de correções do ${MF.APP_NAME}.`);
    if (j.ops.length > 2000) throw new Error('Pacote grande demais.');
    return j;
  }
  /** Simula num clone e descreve cada operação (antes → depois). Erros não aplicam nada. */
  function preview(state, pkg) {
    const sim = U.clone(state); const rows = [];
    pkg.ops.forEach((o, i) => {
      let before;
      try { const L = locate(sim, o.path); before = get(L); } catch (e) { before = undefined; if (o.op !== 'push') { rows.push({ i, o, err: e.message }); return; } }
      try { applyOne(sim, o); rows.push({ i, o, before: o.op === 'push' ? null : before, after: o.op === 'remove' ? '(removido)' : o.op === 'merge' ? o.value : o.value }); }
      catch (e) { rows.push({ i, o, err: e.message }); }
    });
    return { rows, ok: rows.every(r => !r.err), result: sim };
  }
  function apply(state, pkg) { for (const o of pkg.ops) applyOne(state, o); }
  return { parse, preview, apply, short, locate };
})();

/* ------------------------------- UI ------------------------------------ */
MF.patchUI = (() => {
  const U = MF.util, UI = MF.ui, { h } = UI;
  async function open(prefill) {
    const ta = h('textarea', { class: 'inp', rows: 8, placeholder: 'Cole aqui o bloco de correções que o Claude te enviou (começa com {"format":"mfin-patch"…)', spellcheck: 'false', autocapitalize: 'off' });
    if (prefill) ta.value = prefill;
    const fileBtn = UI.btn('Ou escolher arquivo .json', async () => { const f = await UI.pickFile('.json,application/json,text/plain'); if (f) ta.value = await f.text(); }, 'sm ghost', 'upload');
    const text = await UI.modal('Aplicar correções do Claude', h('div', null, h('p', { class: 'muted' }, 'Nada é aplicado sem você ver antes. Depois de aplicar, dá para desfazer (botão ↶).'), ta, fileBtn), [{ label: 'Cancelar', value: null }, { label: 'Ver mudanças', cls: 'primary', get: () => ta.value }], { wide: true });
    if (!text) return;
    let pkg; try { pkg = MF.patch.parse(text); } catch (e) { return UI.alertBox('Não deu para ler', e.message); }
    const pv = MF.patch.preview(MF.session.state, pkg);
    const list = h('div', { class: 'patch-list' }, pv.rows.map(r => h('div', { class: 'patch-row' + (r.err ? ' err' : '') },
      h('div', { class: 'pr-h' }, UI.badge({ set: 'alterar', merge: 'alterar', push: 'adicionar', remove: 'remover' }[r.o.op] || r.o.op, r.o.op === 'remove' ? 'b-bad' : r.o.op === 'push' ? 'b-doc' : 'b-inf'), h('b', null, r.o.note || r.o.path)),
      r.err ? h('small', { class: 'neg' }, 'Erro: ' + r.err) : h('small', { class: 'muted' }, r.o.op === 'push' ? 'novo: ' + MF.patch.short(r.after) : r.o.op === 'remove' ? 'remove: ' + MF.patch.short(r.before) : `${MF.patch.short(r.before)}  →  ${MF.patch.short(r.after)}`),
      h('small', { class: 'mono muted' }, r.o.path))));
    const ok = await UI.modal(pkg.title || 'Correções', h('div', null, pv.ok ? h('p', null, `${pv.rows.length} mudança(s). Confira e aplique.`) : UI.note('Há itens com erro — nada será aplicado. Mande print desta tela ao Claude.', 'warn'), list),
      pv.ok ? [{ label: 'Cancelar', value: false }, { label: `Aplicar ${pv.rows.length} mudança(s)`, cls: 'primary', value: true }] : [{ label: 'Fechar', value: false }], { wide: true });
    if (!ok) return;
    await MF.session.snapshot('Antes de aplicar correções: ' + (pkg.title || ''));
    MF.app.mutate(`Correções aplicadas: ${pkg.title || pv.rows.length + ' itens'}`, s => MF.patch.apply(s, pkg));
    UI.toast(`${pv.rows.length} correção(ões) aplicada(s). Se errou algo, toque em desfazer (↶).`, 'ok', 6000);
  }
  return { open };
})();
