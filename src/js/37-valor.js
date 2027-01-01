/* =====================================================================
 * VALOR FIXO, REAJUSTE, BÔNUS E COMISSÃO de uma despesa que se repete.
 * expense.rates[] = { from, v }: cada mês usa o valor que valia nele.
 * expense.only[mês] = valor só daquele mês. expense.adjM = mês do reajuste anual.
 * expense.vars[] = { id, name, mode: un|pct|livre, unit, lag, m: { mês do pagamento: { q, v, auto? } } }.
 * lag 1 = a quantidade é do mês anterior ao pagamento. O mês já lançado guarda
 * o valor calculado: mudar o valor por unidade depois não altera o passado.
 * ===================================================================== */
MF.valor = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn } = UI || {}, S = () => MF.session.state, M = (...a) => MF.app.mutate(...a), get = id => S().expenses.find(e => e.id === id), low = s => s.charAt(0).toLowerCase() + s.slice(1);
  const MODES = [['un', 'Quantidade × valor (ex.: por cliente)'], ['pct', 'Porcentagem de um total (ex.: comissão)'], ['livre', 'Valor que muda, sem cálculo']];
  const rule = p => p.mode === 'un' ? `${U.brl(p.unit || 0)} por unidade` : p.mode === 'pct' ? `${U.numMax(p.unit || 0, 2)}% de um total` : 'valor informado a cada mês', qty = (p, q) => p.mode === 'un' ? `${U.numMax(q, 2)} × ${U.brl(p.unit || 0)}` : p.mode === 'pct' ? `${U.numMax(p.unit || 0, 2)}% de ${U.brl(q)}` : '';
  /* ----------------------------- banco ----------------------------- */
  /** O que passou do valor fixo vira o bônus, só quando há uma parte que varia e a conta fecha. { id, q, v } ou null. */
  function infer(e, fixed, paid) {
    const L = (e.vars || []).filter(p => p.active !== false); if (L.length !== 1) return null; const p = L[0], d = U.r2(paid - fixed); if (d < -0.005) return null; const v = Math.max(0, d);
    if (p.mode === 'livre') return { id: p.id, q: v, v }; if (!(p.unit > 0)) return null; if (p.mode === 'pct') return { id: p.id, q: U.r2(v / p.unit * 100), v }; const q = Math.round(v / p.unit); return Math.abs(q * p.unit - v) < 0.011 ? { id: p.id, q, v } : null;
  }
  /** Pagamento ligado: descobre a quantidade. O que a pessoa informou nunca é trocado. */
  function fromBank(x, it, paid, l) { const i = infer(x, it.fixed, paid), p = i && x.vars.find(y => y.id === i.id); if (!p || (p.m && p.m[it.ym] && !p.m[it.ym].auto)) return; l.bon = { id: p.id, was: (p.m || {})[it.ym] || null }; (p.m = p.m || {})[it.ym] = { q: i.q, v: i.v, auto: true }; }
  function back(x, ym, b) { const p = (x.vars || []).find(y => y.id === b.id); if (!p || !p.m || !p.m[ym] || !p.m[ym].auto) return; if (b.was) p.m[ym] = b.was; else delete p.m[ym]; }
  const partText = x => `${low(x.p.name)} ${U.brl(x.v)}${x.q !== null && x.p.mode !== 'livre' ? ` (${qty(x.p, x.q)}${x.real ? '' : ', previsão'})` : x.real ? '' : x.from ? ' (previsão)' : ' (a informar)'}`;
  const explain = it => `Fixo ${U.brl(it.fixed)} + ${it.parts.list.map(partText).join(' + ')}`;

  /* ---------------------------- reajuste ---------------------------- */
  /** Valor novo: a partir de quando vale? */
  async function change(id, v, o = {}) {
    const e = get(id), cur = U.ymNow(); if (!e) return false; if (!U.isNum(v) || v < 0) { UI.toast('Digite um valor válido.', 'err'); MF.app.render(); return false; } const old = E.rateOf(e, cur).v; if (Math.abs(old - v) < 0.005) { MF.app.render(); return false; }
    if (!(old > 0)) { M(`Despesa fixa: ${e.name} ${U.brl(v)}`, st => E.fixRate(st.expenses.find(x => x.id === id), v)); return true; }
    let mode = o.from && o.from !== cur ? 'mes' : 'ja', from = o.from && o.from !== cur ? o.from : U.addM(cur, 1); const pct = (v / old - 1) * 100, other = h('div', { class: 'vl-from' }, UI.input('ym', from, x => { from = x; }, { label: 'A partir de qual mês' })), show = () => { other.hidden = mode !== 'mes'; }; show();
    const opt = (k, t, d, x) => { const i = h('input', { type: 'radio', name: 'vl-mode', value: k }); i.checked = mode === k; i.addEventListener('change', () => { mode = k; show(); }); return h('li', null, h('label', null, i, h('span', null, h('b', null, t), h('small', null, d))), x || null); };
    const ok = await UI.modal(`${e.name}: novo valor`, h('div', { class: 'vl' }, h('p', null, `De ${U.brl(old)} para `, h('b', null, U.brl(v)), ` (${pct > 0 ? 'mais' : 'menos'} ${U.numMax(Math.abs(pct), 1)}%). A partir de quando vale?`), h('ul', { class: 'vl-o' }, opt('ja', `De ${U.ymLong(cur)} em diante`, 'Os meses que passaram ficam como estavam.'), opt('mes', 'A partir de outro mês', 'Para um aumento já combinado, ou um que começou antes.', other), opt('so', `Só em ${U.ymLong(cur)}`, `No mês que vem volta a ${U.brl(old)}.`), opt('erro', 'O valor estava errado', 'Corrige também os meses que passaram com este valor.'))),
      [{ label: 'Cancelar', value: false }, { label: 'Salvar', cls: 'primary', value: true, validate: () => { if (mode !== 'mes' || /^\d{4}-\d{2}$/.test(from || '')) return true; UI.toast('Escolha o mês.', 'info'); return false; } }]);
    if (!ok) { MF.app.render(); return false; }
    M(mode === 'erro' ? `Valor corrigido: ${e.name}` : mode === 'so' ? `${e.name}: ${U.brl(v)} só em ${U.ymLabel(cur)}` : `Reajuste: ${e.name} ${U.brl(v)} desde ${U.ymLabel(mode === 'ja' ? cur : from)}`, st => { const x = st.expenses.find(y => y.id === id); if (mode === 'erro') E.fixRate(x, v); else if (mode === 'so') (x.only = x.only || {})[cur] = U.r2(v); else { E.setRate(x, v, mode === 'ja' ? cur : from); if (mode === 'ja' && x.only) delete x.only[cur]; } });
    UI.toast(mode === 'so' ? `Só ${U.ymLabel(cur)} muda.` : mode === 'erro' ? 'Valor corrigido.' : `Vale de ${U.ymLabel(mode === 'ja' ? cur : from)} em diante. O valor anterior fica no histórico.`, 'ok', 6000); return true;
  }

  /* ------------------------- bônus e comissão ------------------------- */
  const FORM = e => [{ key: 'name', label: 'Nome', required: true, full: true, placeholder: 'ex.: Clientes novos' }, { key: 'mode', label: 'Como é calculado', type: 'select', options: MODES, full: true }, { key: 'unit', label: 'Valor por unidade, ou a porcentagem', type: 'num', help: 'Ex.: 50 para R$ 50,00 por cliente; 5 para 5%. Deixe vazio se for um valor sem cálculo.' }, { key: 'lag', label: 'A quantidade é de qual mês?', type: 'select', options: [['1', 'Do mês anterior ao pagamento'], ['0', 'Do próprio mês do pagamento']], help: e.dueDay ? `Você paga no dia ${e.dueDay}.` : '' }];
  async function addPart(id, pid) {
    const e = get(id); if (!e) return false; const p = pid && e.vars.find(x => x.id === pid), v = await UI.form(p ? `Mudar: ${p.name}` : `${e.name}: bônus ou comissão`, [...(e.variable && !p ? [{ key: 'fixed', label: 'Parte fixa por mês', type: 'money', required: true, full: true }] : []), ...FORM(e)], p ? { ...p, lag: String(p.lag ? 1 : 0) } : { mode: 'un', lag: !e.dueDay || e.dueDay <= 15 ? '1' : '0', fixed: e.amount });
    if (!v) return false; if (v.mode !== 'livre' && !(v.unit > 0)) { UI.toast(v.mode === 'pct' ? 'Informe a porcentagem.' : 'Informe o valor por unidade.', 'err'); return false; }
    M(p ? `Bônus alterado: ${v.name}` : `Bônus criado: ${v.name}`, st => { const x = st.expenses.find(y => y.id === id), d = { name: v.name.trim(), mode: v.mode, unit: v.mode === 'livre' ? null : U.r2(v.unit), lag: Number(v.lag) }; if (p) Object.assign(x.vars.find(y => y.id === pid), d); else { if (x.variable) { x.variable = false; E.fixRate(x, v.fixed); } (x.vars = x.vars || []).push({ id: U.uid(), ...d, m: {} }); } });
    UI.toast(p ? 'Salvo. Os meses já lançados não mudam.' : 'Criado. Quando o pagamento aparecer no banco, o app descobre a quantidade.', 'ok', 6000); return true;
  }
  function setQty(id, pid, ym, q) { M(`Bônus de ${U.ymLabel(ym)}`, st => { const p = st.expenses.find(x => x.id === id).vars.find(x => x.id === pid); p.m = p.m || {}; if (U.isNum(q) && q >= 0) p.m[ym] = { q, v: E.partVal(p, q) }; else delete p.m[ym]; }); }
  const MES = [['', 'Não definido'], ...Array.from({ length: 12 }, (_, k) => [String(k + 1), U.ymLong(`2027-${String(k + 1).padStart(2, '0')}`).split(' ')[0].replace(/^./, c => c.toUpperCase())])];
  /** Tela única: valor fixo e histórico, mês do reajuste, bônus e o total do mês. */
  async function open(id, ym = U.ymNow()) {
    if (!get(id)) return false; const box = h('div', { class: 'vl' });
    const draw = () => {
      const e = get(id), s = S(); if (!e) return; const cur = U.ymNow(), R = E.ratesOf(e), now = E.rateOf(e, cur), act = E.expensesFor(s, ym), it = [...act.items, ...act.taxes].find(x => x.e.id === id), done = !!s.paidMarks[`exp:${id}:${ym}`], P = E.partsAt(e, ym), again = f => async () => { await f(); draw(); };
      const hist = R.length < 2 ? null : h('ul', { class: 'fw-l vl-h' }, R.map((r, i) => h('li', null, h('div', null, h('b', null, r.from > cur ? `A partir de ${U.ymLabel(r.from)}` : i ? `Desde ${U.ymLabel(r.from)}` : 'Antes'), h('small', null, [R[i + 1] ? `até ${U.ymLabel(U.addM(R[i + 1].from, -1))}` : r === now ? 'valor de hoje' : 'agendado', i ? `${r.v > R[i - 1].v ? 'mais' : 'menos'} ${U.numMax(Math.abs(r.v / R[i - 1].v - 1) * 100, 1)}%` : ''].filter(Boolean).join(', '))), h('div', { class: 'fw-v' }, h('b', { class: 'num' }, U.brl(r.v))), i ? UI.iconBtn('trash', `Tirar o reajuste de ${U.ymLabel(r.from)}`, () => { M(`Reajuste retirado: ${e.name}`, st => { const x = st.expenses.find(y => y.id === id); x.rates = E.ratesOf(x).filter(y => y.from !== r.from); if (x.rates.length < 2) { x.amount = x.rates[0].v; delete x.rates; } else x.amount = E.rateOf(x, cur).v; }); draw(); }, 'del') : null)));
      const mes = x => U.ymLabel(x.p.lag ? U.addM(ym, -1) : ym), lab = x => x.p.mode === 'un' ? `Quantidade de ${mes(x)}` : x.p.mode === 'pct' ? `Total de ${mes(x)}` : `Valor de ${mes(x)}`;
      box.replaceChildren(...[h('h3', null, 'Parte fixa'), e.variable ? h('p', { class: 'muted' }, 'Esta conta muda inteira todo mês: vale o valor de cada guia. Se ela tem uma parte fixa e um bônus, adicione o bônus abaixo.') : h('p', null, h('b', { class: 'vl-n num' }, U.brl(now.v)), ' por mês'), U.isNum((e.only || {})[ym]) && !e.variable ? h('p', { class: 'muted' }, `Só em ${U.ymLabel(ym)}: ${U.brl(e.only[ym])}. `, h('button', { type: 'button', class: 'linkbtn', on: { click: () => { M(`${e.name}: volta ao valor normal`, st => { delete st.expenses.find(x => x.id === id).only[ym]; }); draw(); } } }, 'Voltar ao normal')) : null, hist,
        e.variable ? null : h('div', { class: 'btns' }, btn('Registrar reajuste', again(async () => { const v = await UI.form(`Reajuste: ${e.name}`, [{ key: 'v', label: 'Novo valor fixo por mês', type: 'money', required: true, full: true }], { v: null }); if (v) await change(id, v.v); }), 'sm', 'edit')),
        e.variable || e.revTax ? null : h('label', { class: 'fld' }, h('span', null, 'Mês do reajuste anual'), UI.input('select', String(e.adjM || ''), v => { M(`Mês do reajuste: ${e.name}`, st => { const x = st.expenses.find(y => y.id === id); if (Number(v)) x.adjM = Number(v); else delete x.adjM; }); draw(); }, { options: MES, label: 'Mês do reajuste anual' }), h('small', { class: 'muted' }, e.adjM ? 'O app avisa quando chegar, e as projeções sobem nesse mês.' : 'Escolha para o app avisar quando chegar. Sem ele, as projeções sobem em janeiro.')),
        e.revTax ? null : h('h3', null, 'Bônus e comissão'), e.revTax ? null : (e.vars || []).length && !e.variable ? h('ul', { class: 'vl-p' }, P.list.map(x => h('li', { 'data-part': x.p.id }, h('div', { class: 'vl-t' }, h('div', null, h('b', null, x.p.name), h('small', null, rule(x.p))), h('div', null, UI.iconBtn('edit', `Mudar ${x.p.name}`, again(() => addPart(id, x.p.id))), UI.iconBtn('trash', `Tirar ${x.p.name}`, again(async () => { if (await UI.confirmBox(`Tirar "${x.p.name}"? Os meses já lançados deste bônus saem junto.`, { danger: true, ok: 'Tirar' })) M(`Bônus retirado: ${x.p.name}`, st => { const y = st.expenses.find(z => z.id === id); y.vars = y.vars.filter(z => z.id !== x.p.id); if (!y.vars.length) delete y.vars; }); }), 'del'))),
          h('label', { class: 'fld' }, h('span', null, lab(x)), UI.input(x.p.mode === 'un' ? 'num' : 'money', x.real ? x.q : null, v => { setQty(id, x.p.id, ym, v); draw(); }, { label: lab(x) })), h('small', { class: 'muted' }, x.real ? `${U.brl(x.v)}${x.auto ? ', descoberto pelo pagamento no banco' : ''}` : x.from ? `Previsão: ${U.brl(x.v)}, igual a ${U.ymLabel(x.from)}` : 'Ainda sem informação: conta como zero')))) : h('p', { class: 'muted' }, 'Para quem recebe um valor fixo e mais um tanto por cliente, venda ou meta.'),
        e.revTax ? null : h('div', { class: 'btns' }, btn((e.vars || []).length ? 'Adicionar outro' : 'Adicionar bônus ou comissão', again(() => addPart(id)), 'sm', 'plus')),
        it ? h('div', { class: 'vl-sum' }, h('div', { class: 'vl-nav' }, UI.monthBtn(-1, () => { ym = U.addM(ym, -1); draw(); }), h('b', null, `${done ? 'Pago' : 'A pagar'} em ${U.ymLong(ym)}`), UI.monthBtn(1, () => { ym = U.addM(ym, 1); draw(); })), h('b', { class: 'num vl-n' }, U.brl(it.gross)), it.parts ? h('small', null, explain({ fixed: it.fixed, parts: it.parts }) + (Math.abs(it.fixed + it.parts.v - it.gross) > 0.01 ? `. No banco saiu ${U.brl(it.gross)}: confira o bônus` : '') + '.') : null) : null].filter(Boolean));
    };
    draw(); await UI.modal(get(id).name, box, [{ label: 'Fechar', value: true, cls: 'primary' }]); MF.app.render(); return true;
  }
  /** Célula da lista de despesas. */
  function cell(r) { const s = S(), n = (r.rates || []).length, fut = n ? r.rates.find(x => x.from > U.ymNow()) : null, P = E.partsAt(r, U.ymNow()); void s; return h('div', { class: 'vl-c' }, btn('Abrir', () => open(r.id), 'sm ghost'), h('small', { class: 'muted' }, [fut ? `${U.brl(fut.v)} a partir de ${U.ymLabel(fut.from)}` : n ? `desde ${U.ymLabel(E.rateOf(r, U.ymNow()).from)}` : '', ...P.list.map(partText)].filter(Boolean).join('; '))); }

  /* ------------------------------ avisos ------------------------------ */
  /** Mesmo valor diferente em dois meses seguidos no banco: provável reajuste. { e, v, from } */
  function raised(s) {
    const cur = U.ymNow(), out = []; for (const e of s.expenses) { if (e.variable || e.revTax || e.active === false || (e.vars || []).length || (e.months || []).length) continue; const at = ym => { const l = (s.payLinks || {})[`exp:${e.id}:${ym}`]; return l && (l.tx || []).length && l.v > 0 ? l.v : null; };
      for (const b of [cur, U.addM(cur, -1)]) { const a = U.addM(b, -1), y = at(b), x = at(a); if (x === null || y === null) continue; const ra = E.rateOf(e, a).v, rb = E.rateOf(e, b).v; if (Math.abs(x - y) <= y * 0.005 && Math.abs(x - ra) > ra * 0.01 && Math.abs(y - rb) > rb * 0.01 && y !== e.adjNo && Math.abs(y - (rb - (e.partnerShare || 0))) > 0.02) out.push({ e, v: y, from: a }); break; } }
    return out;
  }
  function nudges(s) {
    const cur = U.ymNow(), out = [], quiet = (id, f) => M('Aviso de reajuste dispensado', st => f(st.expenses.find(x => x.id === id)), { noUndo: true });
    for (const r of raised(s)) out.push({ k: 'valor', t: `${r.e.name}: houve reajuste?`, sub: `dois meses seguidos a ${U.brl(r.v)}; no app está ${U.brl(E.rateOf(r.e, cur).v)}`, act: ['Ver', async () => { if (!await change(r.e.id, r.v, { from: r.from }) && await UI.confirmBox(`Não foi reajuste? O app deixa de avisar sobre ${U.brl(r.v)}.`, { ok: 'Não avisar mais' })) quiet(r.e.id, x => { x.adjNo = r.v; }); }] });
    for (const e of s.expenses) if (e.adjM && !e.variable && E.expenseActive(e, cur) && Number(cur.slice(5)) === e.adjM && e.adjOk !== cur && !(e.rates || []).some(r => r.from === cur)) out.push({ k: 'valor', t: `${e.name}: mês do reajuste`, sub: `hoje ${U.brl(E.rateOf(e, cur).v)}`, act: ['Ver', async () => { const v = await UI.form(`Reajuste: ${e.name}`, [{ key: 'v', label: 'Novo valor fixo por mês', type: 'money', full: true, help: 'Deixe vazio se este ano não houve aumento.' }], { v: null }); if (!v) return; if (U.isNum(v.v) && v.v > 0) await change(e.id, v.v); else quiet(e.id, x => { x.adjOk = cur; }); }] });
    return out;
  }
  return { infer, fromBank, back, explain, change, addPart, setQty, open, cell, raised, nudges };
})();
