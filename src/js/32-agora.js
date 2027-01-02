/* =====================================================================
 * PARA FAZER AGORA — uma lista só, com o que pede ação hoje: contas que
 * vencem, perguntas e pontos da Conferência. Não guarda nada: é montada
 * na hora a partir do que já existe em cada tela.
 * ===================================================================== */
MF.agora = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h, btn } = UI, S = () => MF.session.state, NEAR = 7, SHOW = 4;
  const when = d => { const n = U.daysBetween(U.today(), d); return n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : n > 0 ? `vence em ${n} dias, ${U.fmtDate(d).slice(0, 5)}` : `venceu em ${U.fmtDate(d).slice(0, 5)}`; };
  /** Itens em ordem de urgência: { k, t, sub, v?, act: [rótulo, função] }. */
  function list(s = S()) {
    const today = U.today(), ym = U.ymNow(), out = [], open = [ym, U.addM(ym, 1)].flatMap(y => MF.pay.items(s, y)).filter(i => i.due && !i.done && !(i.type === 'exp' && !(i.v > 0))), past = open.filter(i => i.due < today), next = open.filter(i => i.due >= today && U.daysBetween(today, i.due) <= NEAR).sort((a, b) => a.due < b.due ? -1 : 1);
    const toPay = i => () => { MF.uiState.payYM = i.ym; return MF.pay.pay(i.key); };
    const row = i => ({ k: 'pay', key: i.key, t: i.name, sub: when(i.due), v: i.v, act: i.parts && !i.parts.real && i.due >= today ? ['Informar', () => MF.valor.open(i.id, i.ym)] : ['Paguei', toPay(i)], ...(i.parts && !i.parts.real && i.due >= today ? { sub: `${when(i.due)}. Falta informar: ${i.parts.list.filter(x => !x.real).map(x => x.p.name).join(', ')}` } : {}) });
    const ac = MF.privacidade.nudge(); if (ac) out.push(ac);
    for (const i of next.filter(i => i.due === today)) out.push(row(i));
    if (past.length > 2) out.push({ k: 'past', t: `${past.length} contas venceram neste mês e não achei o pagamento`, sub: 'Se já pagou, ligue ao extrato', v: U.sum(past, i => i.v), act: ['Conferir', () => late(past)] }); else for (const i of past) out.push({ ...row(i), sub: `${when(i.due)}. Já pagou?` });
    const F = MF.checks.run(s), hi = F.filter(f => f.level === 'alta'), lo = F.length - hi.length, chk = f => () => MF.app.goTo('conferencia', { anchor: 'saude' });
    for (const f of hi.slice(0, 2)) out.push({ k: 'check', t: f.title, sub: 'mexe nos seus números', act: f.fix && !(f.items || []).length ? ['Resolver', f.fix[1]] : ['Ver', chk(f)] });
    if (hi.length > 2) out.push({ k: 'check', t: `Mais ${hi.length - 2} ${hi.length === 3 ? 'ponto que mexe' : 'pontos que mexem'} nos seus números`, sub: 'na Conferência', act: ['Ver', chk()] });
    const q = MF.smart.questions(s).length; if (q) out.push({ k: 'ask', t: q === 1 ? '1 pergunta rápida' : `${q} perguntas rápidas`, sub: 'para o app classificar certo', act: ['Responder', () => MF.smart.ask()] });
    for (const i of next.filter(i => i.due !== today)) out.push(row(i));
    for (const x of MF.valor.nudges(s)) out.push(x);
    for (const x of MF.fisco.nudges(s)) out.push(x);
    const fc = MF.forecast.nudge(s); if (fc) out.push(fc);
    if (lo) out.push({ k: 'later', t: lo === 1 ? '1 conferência sem pressa' : `${lo} conferências sem pressa`, sub: 'quando puder', act: ['Ver', chk()] });
    return out;
  }
  /** Contas vencidas, uma por linha, com o "Paguei" de cada uma. */
  async function late(L) {
    const box = h('ul', { class: 'ag-l' }); let nav = null; const close = f => { nav = f; box.closest('.modal').querySelector('footer button:last-child').click(); };
    box.append(...L.map(i => line({ t: i.name, sub: when(i.due), v: i.v, act: ['Paguei', () => close(() => MF.pay.pay(i.key))] }))); await UI.modal('Contas vencidas neste mês', h('div', null, h('p', { class: 'muted' }, 'Toque em "Paguei" e o app procura o pagamento no extrato.'), box), [{ label: 'Fechar', value: true, cls: 'primary' }]); if (nav) await nav();
  }
  const line = x => h('li', { 'data-ag': x.k || 'pay' }, h('span', { class: 'ag-t' }, h('b', null, x.t), h('small', null, x.sub)), U.isNum(x.v) ? h('span', { class: 'ag-v money' }, U.brl(x.v)) : null, UI.h('button', { type: 'button', class: 'btn sm', 'aria-label': `${x.act[0]}: ${x.t}`, ...(x.k === 'ask' ? { 'data-ask': '1' } : {}), on: { click: () => x.act[1]() } }, x.act[0]));
  function tile(s) {
    const L = list(s), all = !!MF.uiState.agAll, V = all ? L : L.slice(0, SHOW), nx = L.length ? null : [U.ymNow(), U.addM(U.ymNow(), 1)].flatMap(y => MF.pay.items(s, y)).filter(i => i.due && !i.done && i.due >= U.today() && i.v > 0).sort((a, b) => a.due < b.due ? -1 : 1)[0];
    return h('section', { class: 'kpi agora', 'aria-label': 'Para fazer agora' }, h('div', { class: 'kpi-l' }, 'Para fazer agora'), L.length ? h('ul', { class: 'ag-l' }, V.map(line)) : h('p', { class: 'ag-0' }, h('b', null, 'Tudo em dia.'), nx ? ` Próxima conta: ${nx.name}, ${U.brl(nx.v)}, ${when(nx.due)}.` : ' Nenhuma conta com vencimento próximo.'),
      L.length > SHOW ? h('button', { type: 'button', class: 'linkbtn', on: { click: () => { MF.uiState.agAll = !all; MF.app.render(); } } }, all ? 'Mostrar menos' : `Ver mais ${L.length - SHOW}`) : null);
  }
  return { list, tile };
})();
