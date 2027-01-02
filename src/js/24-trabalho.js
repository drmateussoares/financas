/* =====================================================================
 * MEU TRABALHO E DIVISÕES — o app se molda a cada pessoa:
 *  • trabalho: área, como chama quem paga e os tipos de recebimento (com modelos por profissão);
 *  • divisões: regras de quanto é seu e quanto é de outra pessoa ou empresa;
 *  • acertos: quanto você deve repassar, o que é guardado em comum e o que já foi acertado.
 * Tudo fica no cofre. Os acertos são controle: não mexem no saldo das contas.
 * ===================================================================== */
MF.trabalho = (() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, icon, btn, card, table, note, money } = UI, S = () => MF.session.state, M = (d, f) => MF.app.mutate(d, f);
  const BASES = [['liquido', 'depois do imposto e da taxa'], ['taxa', 'depois da taxa, antes do imposto'], ['bruto', 'sobre o valor cheio']];
  const HOLDS = [['repassar', 'Fica comigo e eu repasso depois'], ['comum', 'Fica guardada para um gasto em comum'], ['direto', 'Já é paga direto a cada um']];
  const lbl = (L, v) => (L.find(x => x[0] === v) || ['', ''])[1];
  const partTxt = p => `${p.who}: ${p.mode === 'fixo' ? U.brl(p.v) : U.numMax(p.v, 2) + '%'}`;
  const ruleTxt = r => `${r.parts.map(partTxt).join(' · ')} (${lbl(BASES, r.base)}${(r.costs || []).length ? `, tirando antes: ${r.costs.map(c => c.name || 'custo').join(', ')}` : ''})`;
  /** Grava trabalho e divisões no cofre antes da primeira mudança (até lá valem os modelos). */
  function own(st) { if (!st.work) st.work = U.clone(E.workOf(st)); if (!st.splits) st.splits = U.clone(E.splitsOf(st)); }

  /** Editor de uma divisão, com um exemplo que se atualiza. Devolve a regra ou null. */
  async function editRule(r0, opt = {}) {
    const r = U.clone(r0 || { name: '', base: 'liquido', hold: 'repassar', parts: [{ who: '', mode: 'pct', v: 50 }] }), box = h('div', { class: 'split-ed' });
    const ex = h('div', { class: 'split-ex' });
    const calc = () => { const s = S(), g = opt.gross || 1000, x = E.entryNet(s, { gross: g, feePct: opt.gross ? undefined : 3, ...(opt.entry || {}), split: { ...r, parts: r.parts.filter(p => U.isNum(p.v)) } });
      const line = (n, v, c) => h('li', { class: c || '' }, h('span', null, n), h('b', null, U.brl(v)));
      ex.replaceChildren(h('p', { class: 'muted' }, opt.gross ? 'Neste recebimento:' : `Exemplo com um recebimento de ${U.brl(g)} e taxa de 3%:`), h('ul', null, line('Imposto', x.tax), line('Taxa', x.fee), ...(r.costs || []).filter(c => c.v > 0).map(c => line(`${c.name || 'Custo'} (sai antes de dividir)`, c.mode === 'pct' ? g * c.v / 100 : c.v)), ...x.shares.map(p => line(p.who || 'Outra pessoa', p.v)), line((r.costs || []).some(c => c.v > 0) ? 'Fica para você, custos incluídos' : 'Fica para você', x.net, 'me'))); };
    const fld = (l, el, help) => h('label', { class: 'fld' }, h('span', null, l), el, help ? h('small', null, help) : null);
    const draw = () => {
      box.replaceChildren(...[opt.single ? null : fld('Nome da divisão', UI.input('text', r.name, v => { r.name = U.clean(v, 60); }, { placeholder: 'ex.: Comissão do salão, Sociedade do laser' })),
        h('div', { class: 'split-parts' }, h('b', null, 'Quem mais recebe'), ...r.parts.map((p, i) => h('div', { class: 'split-p' },
          UI.input('text', p.who, v => { p.who = U.clean(v, 60); calc(); }, { placeholder: 'pessoa ou empresa', label: 'Pessoa ou empresa' }), UI.input('num', p.v, v => { p.v = v === null ? null : Math.max(0, p.mode === 'pct' ? Math.min(100, v) : v); calc(); }, { label: 'Quanto' }),
          UI.input('select', p.mode, v => { p.mode = v; calc(); }, { options: [['pct', '%'], ['fixo', 'R$ por recebimento']], label: 'Porcentagem ou valor fixo' }), r.parts.length > 1 ? UI.iconBtn('trash', 'Tirar', () => { r.parts.splice(i, 1); draw(); }, 'del') : null)),
          r.parts.length < 8 ? btn('Mais alguém', () => { r.parts.push({ who: '', mode: 'pct', v: null }); draw(); }, 'sm ghost', 'plus') : null),
        h('div', { class: 'split-parts' }, h('b', null, 'Custos que saem antes de dividir'), h('small', { class: 'muted' }, 'Ex.: insumo, ponteira, sala. Só diminuem o valor a dividir: o pagamento deles continua aparecendo como gasto quando sai do banco.'), ...(r.costs || []).map((c, i) => h('div', { class: 'split-p' },
          UI.input('text', c.name, v => { c.name = U.clean(v, 40); calc(); }, { placeholder: 'ex.: insumo', label: 'Nome do custo' }), UI.input('num', c.v, v => { c.v = v === null ? null : Math.max(0, c.mode === 'pct' ? Math.min(100, v) : v); calc(); }, { label: 'Quanto custa' }), UI.input('select', c.mode, v => { c.mode = v; calc(); }, { options: [['fixo', 'R$ por recebimento'], ['pct', '% do valor cheio']], label: 'Tipo do custo' }), UI.iconBtn('trash', 'Tirar custo', () => { r.costs.splice(i, 1); draw(); }, 'del'))),
          (r.costs || []).length < 5 ? btn('Adicionar custo', () => { (r.costs = r.costs || []).push({ name: '', mode: 'fixo', v: null }); draw(); }, 'sm ghost', 'plus') : null),
        fld('A divisão é feita', UI.input('select', r.base, v => { r.base = v; calc(); }, { options: BASES })), fld('A parte dos outros', UI.input('select', r.hold, v => { r.hold = v; }, { options: HOLDS }), 'Define se ela entra em "a repassar", em "reserva compartilhada" ou em nenhum dos dois.'), ex].filter(Boolean)); calc(); };
    draw();
    return UI.modal(opt.single ? 'Divisão deste recebimento' : r0 && r0.id ? 'Editar divisão' : 'Nova divisão', box, [{ label: 'Cancelar', value: null }, { label: 'Salvar', cls: 'primary', get: () => ({ ...r, costs: (r.costs || []).filter(c => U.isNum(c.v) && c.v > 0), parts: r.parts.filter(p => p.who && U.isNum(p.v) && p.v > 0) }), validate: () => {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); const P = r.parts.filter(p => p.who && U.isNum(p.v) && p.v > 0);
      if (!opt.single && !r.name) { UI.toast('Dê um nome para a divisão.', 'err'); return false; } if (!P.length) { UI.toast('Informe quem recebe e quanto.', 'err'); return false; }
      if (U.sum(P.filter(p => p.mode === 'pct'), p => p.v) > 100) { UI.toast('As porcentagens passam de 100%.', 'err'); return false; } return true; } }]);
  }
  const MODELS = [['Metade com um sócio', { name: 'Sociedade', base: 'liquido', hold: 'repassar', parts: [{ who: 'Sócio', mode: 'pct', v: 50 }] }], ['Comissão do espaço', { name: 'Comissão do espaço', base: 'bruto', hold: 'repassar', parts: [{ who: 'Espaço', mode: 'pct', v: 30 }] }],
    ['Valor fixo por atendimento', { name: 'Uso de sala', base: 'bruto', hold: 'repassar', parts: [{ who: 'Dono da sala', mode: 'fixo', v: 50 }] }], ['Agência ou plataforma', { name: 'Agência', base: 'bruto', hold: 'direto', parts: [{ who: 'Agência', mode: 'pct', v: 20 }] }], ['Equipamento em comum', { name: 'Equipamento em sociedade', base: 'liquido', hold: 'comum', parts: [{ who: 'Sócios', mode: 'pct', v: 50 }] }]];
  async function newRule(model) { const r = await editRule(model); if (r) M('Divisão criada: ' + r.name, st => { own(st); st.splits.push({ ...r, id: 'sp-' + U.uid() }); }); }
  /** Usa a regra atual nos recebimentos já lançados com ela. */
  async function applyPast(r) {
    const L = S().medEntries.filter(e => (e.split && e.split.id === r.id) && e.status !== 'cancelado'); if (!L.length) return UI.alertBox('Nenhum recebimento com esta divisão', 'Escolha a divisão em um tipo de recebimento ou direto no lançamento.');
    if (await UI.confirmBox(`Recalcular ${L.length} recebimento(s) já lançado(s) com a divisão "${r.name}" como está hoje? Sem isso, eles ficam com as porcentagens da época.`, { ok: 'Recalcular' })) M('Divisão aplicada aos lançados: ' + r.name, st => { for (const e of st.medEntries) if (e.split && e.split.id === r.id) E.setSplit(st, e, r.id); });
  }

  function configCard() {
    const s = S(), W = E.workOf(s), R = E.splitsOf(s), setW = (k, d) => v => M('Meu trabalho: ' + d, st => { own(st); if (v) st.work[k] = U.clean(v, 40).trim(); }), used = id => s.medEntries.some(e => (e.type || 'outro') === id);
    const f = (l, k, d, help) => h('label', { class: 'fld' }, h('span', null, l), UI.input('text', W[k], setW(k, d)), help ? h('small', null, help) : null);
    return [card('Meu trabalho', [
      h('p', { class: 'muted' }, 'O app usa as suas palavras em todas as telas. Comece por um modelo e mude o que quiser.'),
      h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Modelo'), UI.input('select', W.preset || 'outro', v => M('Meu trabalho: modelo', st => { own(st); const P = U.clone(E.WORK[v]), keep = st.work.types.filter(t => used(t.id) && !P.types.some(p => p.id === t.id)); st.work = { ...P, preset: v, types: [...P.types, ...keep] }; }), { options: Object.entries(E.WORK).map(([k, w]) => [k, w.title]) })),
        f('Nome da área', 'area', 'área', 'aparece em Rendas'), f('Fonte pagadora', 'one', 'quem paga'), f('Fontes pagadoras', 'many', 'quem paga'), f('Cada serviço (um)', 'act', 'serviço'), f('Cada serviço (vários)', 'acts', 'serviço')),
      h('h4', null, 'Tipos de recebimento'), table({ rows: W.types, search: false, stack: true, compact: true, onEdit: (r, k, v) => M('Tipo de recebimento', st => { own(st); const t = st.work.types.find(x => x.id === r.id); if (/^(prices|words|taxPct)$/.test(k)) MF.servicos.setRule(st, t, k, v); else if (k === 'name') { if (v) t.name = U.clean(v, 40).trim(); } else if (v) t.split = v; else delete t.split; }),
        onDelete: async r => { if (used(r.id)) return UI.alertBox('Tipo em uso', 'Há recebimentos com este tipo. Mude o tipo deles antes, em Rendas → Entradas.'); M('Tipo excluído', st => { own(st); st.work.types = st.work.types.filter(t => t.id !== r.id); }); },
        columns: [{ key: 'name', label: 'Tipo', editable: true }, { key: 'split', label: 'Divisão padrão', type: 'select', editable: true, get: r => r.split || '', options: [['', 'Só meu'], ...R.map(x => [x.id, x.name])] }, ...MF.servicos.COLS] }),
      h('p', { class: 'muted' }, 'Com os preços e as palavras, o app reconhece sozinho cada serviço no extrato, mesmo com a taxa da maquininha já descontada. Vários preços: separe com ponto e vírgula.'), MF.servicos.banner(s),
      h('div', { class: 'btns' }, btn('Novo tipo', async () => { const v = await UI.form('Novo tipo de recebimento', [{ key: 'name', label: 'Nome', required: true, full: true, placeholder: 'ex.: Mensalidade, Palestra, Venda' }, { key: 'split', label: 'Divisão padrão', type: 'select', options: [['', 'Só meu'], ...R.map(x => [x.id, x.name])] }], { split: '' }); if (v) M('Tipo criado', st => { own(st); st.work.types.push({ id: 't-' + U.uid(), name: U.clean(v.name, 40).trim(), ...(v.split ? { split: v.split } : {}) }); }); }, 'sm', 'plus')),
      h('label', { class: 'chk' }, UI.input('bool', showFunp(s), v => M('Previdência do servidor', st => { st.settings.funprespOn = v; })), ' Sou servidor federal com Funpresp (mostra a aba em Rendas)')], { icon: 'settings', anchor: 'trabalho' }),
    card('Divisões com outras pessoas', [
      h('p', { class: 'muted' }, 'Para quando só uma parte do que você recebe é sua: sócio, comissão do espaço, agência, uso de sala, equipamento em comum. O que é dos outros não conta como renda sua.'),
      R.length ? h('ul', { class: 'split-l' }, R.map(r => h('li', null, h('div', null, h('b', null, r.name), h('small', null, ruleTxt(r)), h('small', null, lbl(HOLDS, r.hold))), h('div', { class: 'btns' }, btn('Editar', async () => { const n = await editRule(r); if (n) M('Divisão alterada: ' + n.name, st => { own(st); const i = st.splits.findIndex(x => x.id === r.id); st.splits[i] = { ...n, id: r.id }; }); }, 'sm', 'edit'), btn('Aplicar aos já lançados', () => applyPast(E.splitsOf(S()).find(x => x.id === r.id)), 'sm ghost'),
        UI.iconBtn('trash', 'Excluir', async () => { if (await UI.confirmBox(`Excluir a divisão "${r.name}"? Os recebimentos já lançados continuam divididos como estão.`, { ok: 'Excluir', danger: true })) M('Divisão excluída', st => { own(st); st.splits = st.splits.filter(x => x.id !== r.id); for (const t of st.work.types) if (t.split === r.id) delete t.split; }); }, 'del'))))) : null,
      h('b', null, 'Criar a partir de um modelo'), h('div', { class: 'btns' }, ...MODELS.map(([n, m]) => btn(n, () => newRule(m), 'sm')), btn('Em branco', () => newRule(null), 'sm ghost', 'plus'))], { icon: 'users', anchor: 'divisoes' })];
  }
  const showFunp = s => s.settings.funprespOn ?? !!(!s.meta.neutral || s.funpresp.startYM || U.isNum(s.funpresp.balance) || U.isNum(s.funpresp.ownContribution));

  /* ------------------------------ acertos ------------------------------ */
  const KINDS = [['pago', 'Paguei / repassei'], ['recebido', 'Recebi'], ['devo', 'Passei a dever'], ['meDevem', 'Passaram a me dever']];
  async function settle(who, kind, amount) {
    const names = [...new Set([...E.ledger(S()).people.map(p => p.who), ...E.splitsOf(S()).flatMap(r => r.parts.map(p => p.who))])];
    const v = await UI.form('Registrar acerto', [{ key: 'who', label: 'Pessoa ou empresa', required: true, full: true, placeholder: names.slice(0, 3).join(', ') || 'nome' }, { key: 'kind', label: 'O que aconteceu', type: 'select', options: KINDS }, { key: 'amount', label: 'Valor', type: 'money', required: true }, { key: 'date', label: 'Data', type: 'date', required: true }, { key: 'note', label: 'Observação', full: true }], { who: who || '', kind: kind || 'pago', amount: amount || null, date: U.today() });
    if (!v || !(v.amount > 0)) return; const w = names.find(n => U.norm(n) === U.norm(v.who.trim())) || U.clean(v.who, 60).trim();
    M(`Acerto: ${w}`, st => { (st.settlements = st.settlements || []).push({ id: U.uid(), ...v, who: w, amount: U.r2(v.amount) }); }); UI.toast('Acerto registrado.');
  }
  async function usePot(r) {
    const v = await UI.form(`Usar o guardado: ${r.name}`, [{ key: 'amount', label: 'Valor usado (parte dos outros)', type: 'money', required: true, help: 'ex.: a parte deles na parcela do equipamento' }, { key: 'date', label: 'Data', type: 'date', required: true }, { key: 'note', label: 'Para quê', full: true }], { date: U.today() });
    if (v && v.amount > 0) M('Uso do guardado em comum: ' + r.name, st => { (st.settlements = st.settlements || []).push({ id: U.uid(), kind: 'uso', rule: r.id, who: r.name, ...v, amount: U.r2(v.amount) }); });
  }
  /** De onde veio o guardado: cada recebimento dividido, com a conta aberta e a divisão corrigível ali mesmo. */
  async function potBox(id) {
    const box = h('div'), draw = () => { const s = S(), p = E.ledger(s).pots.find(x => x.id === id), types = new Map(E.workTypes(s)), R = p ? p.list.map(x => { const e = s.medEntries.find(y => y.id === x.id); return { ...x, e, from: [types.get(e.type) || e.type, e.source].filter(Boolean).join(': ') || 'Recebimento' }; }).sort((a, b) => a.date < b.date ? 1 : -1) : [];
      UI.clear(box); box.append(...[!p || !R.length ? h('p', null, 'Nenhum recebimento está dividido agora.') : h('p', null, h('b', null, `${R.length} recebimento(s) marcados como divididos somam ${U.brl(p.in)} de outras pessoas.`)), h('p', { class: 'muted' }, 'A conta de cada um: valor recebido, menos imposto e taxas; do que sobra, a parte dos outros fica guardada e o resto é seu. Se algum não era dividido, mude para "Só meu".'),
        R.length ? UI.table({ id: 'pote|' + id, rows: R, search: false, stack: true, onEdit: async (r, k, v) => { await setSplit(r.e, v); draw(); }, columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'from', label: 'Recebimento', keep: true }, { key: 'gross', label: 'Recebido', type: 'money' }, { key: 'cost', label: 'Imposto e taxas', type: 'money' }, { key: 'others', label: 'Parte dos outros', type: 'money', keep: true, sum: true }, { key: 'mine', label: 'Sua parte', type: 'money', sum: true }, { key: 'split', label: 'Divisão', type: 'select', keep: true, editable: true, get: r => splitVal(r.e), options: r => splitOpts(r.e) }] }) : null,
        p && p.used ? h('p', { class: 'muted' }, `Já usado: ${U.brl(p.used)}. Guardado: ${U.brl(p.bal)}.`) : null].filter(Boolean)); };
    draw(); await UI.modal('De onde veio o guardado em comum', box, [{ label: 'Fechar', value: true, cls: 'primary' }]); MF.app.render();
  }
  const potted = (s, rule) => { const L = s.accounts.flatMap(a => (a.potOf && a.parts) || []).filter(x => x.rule === rule); return L.length ? U.r2(U.sum(L, x => x.v || 0)) : null; };
  function acertos(root) {
    const s = S(), L = E.ledger(s);
    root.appendChild(h('div', { class: 'row-between' }, h('p', { class: 'muted' }, 'Quem tem algo a receber de você, ou a pagar. É um controle: o dinheiro só sai da conta quando aparece no extrato, como acerto.'), btn('Registrar acerto', () => settle(), 'primary', 'plus')));
    if (L.people.length) root.appendChild(card('Pessoas e empresas', h('ul', { class: 'split-l' }, L.people.map(p => h('li', null, h('div', null, h('b', null, p.who), h('small', null, p.due ? `parte nos recebimentos: ${U.brl(p.due)} · já repassado: ${U.brl(p.paid)}` : 'acertos avulsos')),
      h('div', { class: 'split-v' }, h('small', null, Math.abs(p.bal) < 0.005 ? 'tudo certo' : p.bal > 0 ? 'você repassa' : 'você recebe'), h('b', { class: p.bal > 0.004 ? 'neg' : p.bal < -0.004 ? 'pos' : '' }, U.brl(Math.abs(p.bal)))), Math.abs(p.bal) > 0.004 ? btn(p.bal > 0 ? 'Repassei' : 'Recebi', () => settle(p.who, p.bal > 0 ? 'pago' : 'recebido', Math.abs(U.r2(p.bal))), 'sm') : null))), { icon: 'users', anchor: 'acertos' }));
    if (L.pots.length) root.appendChild(card('Reserva compartilhada', [h('p', { class: 'muted' }, 'A parte dos outros que fica com você para pagar algo de todos. Não é renda sua.'), h('ul', { class: 'split-l' }, L.pots.map(p => h('li', null, h('div', null, h('b', null, p.name), h('small', null, `entrou ${U.brl(p.in)} · usado ${U.brl(p.used)}`), (v => v === null ? null : h('small', null, `separado nos cofrinhos: ${U.brl(v)}`))(potted(s, p.id))), h('div', { class: 'split-v' }, h('small', null, 'guardado'), h('b', null, U.brl(p.bal))), h('div', { class: 'btns' }, p.list.length ? btn('Ver de onde veio', () => potBox(p.id), 'sm') : null, btn('Registrar uso', () => usePot(p), 'sm')))))], { icon: 'bank' }));
    if (!L.people.length && !L.pots.length) root.appendChild(card('Nenhum acerto pendente', [h('p', null, 'Recebe com um sócio, paga comissão ou divide um equipamento? Crie uma divisão e o app calcula a parte de cada um.'), h('div', { class: 'btns' }, btn('Criar uma divisão', () => MF.app.goTo('config', { anchor: 'divisoes' }), 'primary', 'plus'))], { icon: 'users' }));
    if ((s.settlements || []).length) root.appendChild(card('Histórico de acertos', table({ rows: s.settlements.slice().sort((a, b) => a.date < b.date ? 1 : -1), stack: true, compact: true, onEdit: (r, k, v) => M('Acerto alterado', st => { const x = st.settlements.find(z => z.id === r.id); if (x) x[k] = v; }), onDelete: r => M('Acerto excluído', st => { st.settlements = st.settlements.filter(x => x.id !== r.id); }),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'who', label: 'Com quem' }, { key: 'kind', label: 'O que foi', type: 'select', options: [...KINDS, ['uso', 'Usei o guardado']] }, { key: 'amount', label: 'Valor', type: 'money', editable: true }, { key: 'note', label: 'Observação', editable: true }] }), { icon: 'file' }));
  }
  /** Opções e escolha da divisão de um recebimento. */
  const splitOpts = r => [['', 'Só meu'], ...E.splitsOf(S()).map(x => [x.id, x.name]), ...(r.split && !E.splitsOf(S()).some(x => x.id === r.split.id) ? [['atual', r.split.id ? r.split.name : ruleTxt(r.split).replace(/ \(.*/, '')]] : []), ['custom', r.split ? 'Mudar só neste…' : 'Dividir só este…']];
  const splitVal = r => !r.split ? '' : E.splitsOf(S()).some(x => x.id === r.split.id) ? r.split.id : 'atual';
  async function setSplit(r, v) {
    if (v === 'atual') return; let c = null; if (v === 'custom') { c = await editRule(r.split || undefined, { single: true, gross: r.gross, entry: { taxPct: r.taxPct, feePct: r.feePct, method: r.method, installments: r.installments } }); if (!c) return MF.app.render(); delete c.id; c.name = 'Só neste'; }
    M('Divisão do recebimento', st => { const e = st.medEntries.find(x => x.id === r.id); if (e) E.setSplit(st, e, c || v || null); });
  }
  return { configCard, acertos, splitOpts, splitVal, setSplit, showFunp, editRule, own };
})();
