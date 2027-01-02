/* =====================================================================
 * MESES QUE JÁ PASSARAM — do primeiro mês de uso (ou do extrato mais
 * antigo) até o mês passado. Mostra o que os bancos registraram; não
 * refaz projeção. Sem extrato no mês, diz isso em vez de estimar.
 * ===================================================================== */
MF.passado = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn, card, kpi, money } = UI, S = () => MF.session.state, name = ym => U.ymLong(ym).split(' ')[0].toLowerCase();
  /** Primeiro mês com história: o que a pessoa escolheu. Sem escolha, o mês em que o cofre foi criado ou o primeiro com três ou mais lançamentos do banco. */
  function first(s) {
    const st = E.startYM(s); if (st) return st < U.ymNow() ? (st < U.addM(U.ymNow(), -120) ? U.addM(U.ymNow(), -120) : st) : U.ymNow();
    const cur = U.ymNow(), lim = U.addM(cur, -120), n = {}; for (const t of s.transactions) if (!t.planned && t.date) { const y = U.ymOf(t.date); if (y >= lim && y < cur) n[y] = (n[y] || 0) + 1; }
    const c = s.meta && s.meta.createdAt ? U.ymOf(U.isoDate(new Date(s.meta.createdAt))) : cur, L = Object.keys(n).filter(y => n[y] >= 3); if (c >= lim && c < cur) L.push(c); return L.sort()[0] || cur;
  }
  /** O que entrou e saiu de verdade. null = nenhum extrato no mês. */
  function real(s, ym) { const f = MF.money.fate(s, ym); return f.total || f.spent ? f : null; }
  function render(root, s, ym) {
    const f = real(s, ym), D = E.incomeBreakdown(s, ym), lanc = () => MF.app.goTo('despesas', { ui: { despTab: 'lanc', txMonth: ym, txView: 'tudo' } }), rend = () => { Object.assign(MF.uiState, { rendasTab: 'entradas', incYM: ym }); MF.app.go('rendas'); };
    root.appendChild(h('p', { class: 'muted', 'data-past': ym }, `${U.ymLong(ym).replace(/^./, c => c.toUpperCase())} já fechou. Aqui está o que aconteceu, não uma previsão.`));
    if (f) root.appendChild(h('div', { class: 'kpis' }, kpi(f.left >= 0 ? 'Sobrou no mês' : 'Faltou no mês', money(Math.abs(f.left)), { tone: f.left >= 0 ? 'hero green' : 'hero red', sub: f.left >= 0 ? 'entrou mais do que saiu' : 'saiu mais do que entrou; a diferença veio do que já estava nas contas' }), kpi('Entrou nas contas', money(f.total), { tone: 'green', sub: 'sem contar mudanças entre contas suas' }), kpi('Saiu das contas', money(f.spent), { tone: 'red', sub: 'inclui faturas pagas e investimentos' })));
    else root.appendChild(card('Sem extrato neste mês', [h('p', null, `Ainda não há extrato de ${name(ym)} no app. Importe o arquivo do banco para ver o que entrou e saiu.`), h('div', { class: 'btns' }, btn('Importar extrato', () => MF.statements.open(), 'primary', 'upload'))], { icon: 'file' }));
    const fc = MF.money.fateCard(s, ym); if (fc) root.appendChild(fc);
    const In = D.in.filter(x => !x.est); if (In.length) root.appendChild(card(`Sua renda de ${name(ym)}`, [h('ul', { class: 'inc-list yes' }, In.map(r => h('li', null, h('div', null, h('b', null, r.n), h('small', null, r.why)), h('span', { class: 'inc-v' }, U.brl(r.v))))), h('p', { class: 'muted' }, 'Só o que é renda sua, já sem impostos, taxas e parte de outras pessoas. Por isso difere do total que entrou nas contas.'), h('div', { class: 'btns' }, btn('Conferir item por item', rend, 'sm', 'check'))], { icon: 'income' }));
    { const c = MF.servicos.monthCard(s, ym); if (c) root.appendChild(c); }
    const P = MF.pay.items(s, ym).filter(i => i.done), paid = U.sum(P, i => i.v); if (P.length) root.appendChild(card(`Contas pagas em ${name(ym)}`, [h('ul', { class: 'fw-l' }, P.map(i => h('li', null, h('div', null, h('b', null, i.name)), h('div', { class: 'fw-v' }, h('b', { class: 'num' }, U.brl(i.v)))))), h('p', { class: 'muted' }, `Soma: ${U.brl(paid)}.`)], { icon: 'check' }));
    root.appendChild(h('div', { class: 'btns' }, btn(`Ver os lançamentos de ${name(ym)}`, lanc, 'primary', 'list')));
  }
  /** Meses anteriores na linha do tempo do Mês a mês; tocar abre o mês no Painel. */
  function strip(s) {
    const cur = U.ymNow(), a = first(s), n = U.diffM(a, cur), L = Array.from({ length: Math.min(n, 24) + 1 }, (_, k) => U.addM(cur, k - Math.min(n, 24)));
    return h('div', { class: 'my' }, h('div', { class: 'my-h' }, n ? 'O que já passou e este mês' : 'Este mês'), h('div', { class: 'my-row' }, L.map(ym => { const now = ym === cur, f = now ? null : real(s, ym); return h('button', { type: 'button', class: 'mchip done' + (f ? f.left >= 0 ? ' pos' : ' neg' : ''), title: `${U.ymLabel(ym)}: ${f ? `${f.left >= 0 ? 'sobrou' : 'faltou'} ${U.brl(Math.abs(f.left))}` : now ? 'este mês, no Painel' : 'sem extrato'}`, on: { click: () => { MF.uiState.dashMonth = -U.diffM(ym, cur); MF.app.go('painel'); } } }, h('b', null, `${U.MESES[+ym.slice(5) - 1]} ${ym.slice(2, 4)}`), h('span', null, f ? U.brlShort(f.left).replace('R$ ', '') : now ? 'agora' : 'sem extrato')); })));
  }
  return { first, real, render, strip };
})();
