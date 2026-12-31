/* =====================================================================
 * QUAL SERVIÇO FOI PAGO — o extrato só diz "pagamento recebido". Com os
 * preços e as palavras de cada tipo de recebimento, o app reconhece o
 * serviço, desfaz a taxa da maquininha e aplica a divisão certa.
 * work.types[]: prices[] (valores cheios), words[] (palavras), taxPct (imposto próprio).
 * medEntries[].typeOk = a pessoa disse; .svc = o app já olhou; .svcBy = por que escolheu.
 * Se dois serviços servem, o app não escolhe.
 * ===================================================================== */
MF.servicos = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn, card } = UI || {}, S = () => MF.session.state, M = (...a) => MF.app.mutate(...a);
  const ruled = s => E.workOf(s).types.filter(t => (t.prices || []).length || (t.words || []).length), text = (s, e) => { const t = s.transactions.find(x => x.medEntryId === e.id); return U.norm([e.source, t && t.desc].filter(Boolean).join(' ')); };
  const COLS = [{ key: 'prices', label: 'Preços', editable: true, get: t => (t.prices || []).map(p => U.num(p)).join('; ') }, { key: 'words', label: 'Palavras no extrato', editable: true, get: t => (t.words || []).join('; ') }, { key: 'taxPct', label: 'Imposto próprio (%)', type: 'pct', editable: true }];
  const imported = e => !!e.importId || e.prov === 'banco';
  function setRule(st, t, k, v) {
    if (k === 'taxPct') { if (U.isNum(v)) t.taxPct = U.clamp(v, 0, 100); else delete t.taxPct; return; }
    const L = String(v || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean), R = k === 'prices' ? L.map(x => U.parseNum(x.replace(/r\$\s*/i, ''))).filter(x => x > 0).map(U.r2) : L.map(x => U.clean(x, 40)).filter(x => x.length >= 3);
    if (R.length) t[k] = [...new Set(R)].slice(0, 20); else delete t[k];
    for (const e of st.medEntries) if (imported(e) && !e.svc) e.svc = 1; // o que já estava lançado só muda com a sua confirmação
  }
  /** Taxas de maquininha que fazem sentido para esta pessoa: a tabela dela e as que já apareceram. */
  const fees = s => [...new Set([...Object.values((s.assumptions || {}).cardFees || {}), ...s.medEntries.map(e => e.feePct)].filter(f => U.isNum(f) && f > 0 && f < 35).map(f => Math.round(f * 1e4) / 1e4))];
  /** { type, why, gross? } ou null. gross = preço cheio, quando o valor recebido é ele menos uma taxa conhecida. */
  function guess(s, e, F = fees(s)) {
    const R = ruled(s); if (!R.length || !(e.gross > 0)) return null; const n = text(s, e), one = L => { const k = [...new Set(L.map(x => x.type))]; return k.length === 1 ? L[0] : null; };
    const w = R.flatMap(t => (t.words || []).filter(x => new RegExp(`(^|[^a-z0-9])${U.norm(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(n)).map(x => ({ type: t.id, why: `o extrato diz "${x}"` })));
    const P = (tol, f) => R.flatMap(t => (t.prices || []).flatMap(p => f(p, tol).map(x => ({ type: t.id, ...x }))));
    const full = P(0.005, (p, tol) => Math.abs(p - e.gross) < tol ? [{ why: `é o preço de ${U.brl(p)}` }] : []);
    const net = full.length || (U.isNum(e.feePct) && e.feePct > 0) ? [] : P(0.0151, (p, tol) => F.filter(f => Math.abs(p * (1 - f / 100) - e.gross) <= tol).slice(0, 1).map(f => ({ gross: p, why: `${U.brl(p)} menos ${U.numMax(f, 2)}% de taxa` })));
    const v = full.length ? full : net, nets = new Set(v.map(x => x.gross || 0));
    if (w.length) { const a = one(w); if (!a) return null; const m = v.filter(x => x.type === a.type); return m.length && new Set(m.map(x => x.gross || 0)).size === 1 && m[0].gross ? { ...a, gross: m[0].gross } : a; }
    return nets.size === 1 ? one(v) : null;
  }
  function apply(st, e, g) { E.setType(st, e, g.type); if (g.gross > e.gross) { e.feePct = Math.round((1 - e.gross / g.gross) * 1e8) / 1e6; e.gross = g.gross; } e.svc = 1; e.svcBy = g.why; }
  const open = (s, e) => imported(e) && !e.typeOk && !e.payer && e.status !== 'cancelado' && (e.type || 'outro') === E.baseType(s);
  /** Depois de cada extrato: só os recebimentos novos. */
  function auto(st) { if (!ruled(st).length) return 0; let n = 0; const F = fees(st); for (const e of st.medEntries) if (!e.svc && open(st, e)) { const g = guess(st, e, F); if (g) { apply(st, e, g); n++; } } return n; }
  /** Já lançados que parecem outro serviço: esperam confirmação. */
  function pending(s) { if (!ruled(s).length) return []; const F = fees(s), from = U.addM(U.ymNow(), -12); return s.medEntries.filter(e => e.svc && !e.svcBy && U.ymOf(e.date) >= from && open(s, e)).map(e => ({ e, g: guess(s, e, F) })).filter(x => x.g && (x.g.type !== (x.e.type || 'outro') || x.g.gross)).sort((a, b) => a.e.date < b.e.date ? 1 : -1); }
  async function review() {
    const s = S(), L = pending(s), N = new Map(E.workTypes(s)), on = new Set(L.map(x => x.e.id)); if (!L.length) return false;
    const ok = await UI.modal('Que serviço foi este?', h('div', null, h('p', null, 'O app reconheceu estes recebimentos pelos seus preços e palavras. Desmarque o que estiver errado.'), h('ul', { class: 'pay-l' }, L.map(({ e, g }) => { const id = 'sv-' + e.id, i = h('input', { type: 'checkbox', id, checked: true }); i.addEventListener('change', () => { if (i.checked) on.add(e.id); else on.delete(e.id); }); return h('li', null, i, h('label', { for: id }, h('span', null, h('b', null, N.get(g.type) || g.type), h('small', null, `${U.fmtDate(e.date)}, ${g.why}. ${e.source || ''}`)), h('b', { class: 'num' }, U.brl(e.gross)))); }))), [{ label: 'Cancelar', value: false }, { label: 'Aplicar', cls: 'primary', value: true }], { wide: true });
    if (!ok) return false; M(`Serviço reconhecido em ${on.size} recebimento(s)`, st => { for (const { e, g } of L) { const x = st.medEntries.find(y => y.id === e.id); if (!x) continue; if (on.has(e.id)) apply(st, x, g); else x.typeOk = true; } }); UI.toast('Pronto. A divisão de cada serviço já foi aplicada.', 'ok'); return true;
  }
  function banner(s) { const n = pending(s).length; return n ? h('div', { class: 'banner info', 'data-svc': '1' }, h('span', null, n === 1 ? 'Reconheci o serviço de 1 recebimento já lançado.' : `Reconheci o serviço de ${n} recebimentos já lançados.`), btn('Ver e aplicar', () => review(), 'sm primary')) : null; }
  /** Por serviço: quanto entrou, o que saiu de imposto e taxa, o que é dos outros e o que é seu. */
  function byService(s, ym) {
    const L = E.medEntriesOf(s, ym), avg = E.medFeeAvgPct(s), T0 = U.sum(L, e => E.entryNet(s, e, avg).tax), m = L.length ? E.medFor(s, ym) : null, k = m && T0 > 0 ? m.tax / T0 : 1, N = new Map(E.workTypes(s)), by = new Map();
    for (const e of L) { const id = e.type || 'outro', x = E.entryNet(s, e, avg, k); if (!by.has(id)) by.set(id, { id, name: N.get(id) || id, n: 0, gross: 0, tax: 0, fee: 0, others: 0, net: 0 }); const r = by.get(id); r.n++; r.gross += e.gross || 0; r.tax += x.tax; r.fee += x.fee; r.others += x.partners; r.net += x.net; }
    return [...by.values()].sort((a, b) => b.gross - a.gross);
  }
  function monthCard(s, ym) {
    const R = byService(s, ym), shared = E.workOf(s).types.filter(t => t.split), none = shared.filter(t => !R.some(r => r.id === t.id)); if (!R.length || (R.length < 2 && !R[0].others && !shared.length)) return null; const go = () => MF.app.goTo('config', { anchor: 'trabalho' });
    return card('O que é seu em cada serviço', [h('ul', { class: 'fw-l svc' }, R.map(r => h('li', { 'data-svc-type': r.id }, h('div', null, h('b', null, `${r.name}: ${r.n}`), h('small', null, `Entrou ${U.brl(r.gross)}. Imposto ${U.brl(r.tax)}, taxas ${U.brl(r.fee)}${r.others > 0.004 ? `, de outras pessoas ${U.brl(r.others)}` : ''}.`)), h('div', { class: 'fw-v' }, h('b', { class: 'num' }, U.brl(r.net)), h('small', null, 'seu'))))),
      none.length ? h('p', { class: 'muted' }, `Nenhum recebimento deste mês está como ${none.map(t => t.name).join(' ou ')}, que é dividido. Se houve algum, ele está contando inteiro como seu.`) : null,
      h('div', { class: 'btns' }, btn(ruled(s).length ? 'Mudar preços e palavras' : 'Ensinar os preços de cada serviço', go, 'sm', 'edit'))].filter(Boolean), { icon: 'income', anchor: 'servicos' });
  }
  return { COLS, setRule, guess, auto, pending, review, banner, byService, monthCard };
})();
