/* =====================================================================
 * PREVISÃO QUE APRENDE — a renda futura sai do que entrou de verdade.
 * • Histórico: líquido de cada mês fechado (depois de impostos, taxas e
 *   parte de sócios). Mês sem recebimento lançado usa as notas emitidas.
 * • Previsão: média = realista; quarto pior mês em cada quatro = conservador;
 *   quarto melhor = otimista. Nada muda sem a pessoa tocar em "Usar".
 * • Próximas parcelas encerradas: quando cada parcela acaba, quanto libera, e as
 *   mudanças que a pessoa prevê (assumptions.plans).
 * ===================================================================== */
MF.forecast = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn, card, table, kpi, money, note, formula } = UI, S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o);
  const mean = L => L.length ? U.sum(L, x => x) / L.length : null, quart = (L, q) => { const a = [...L].sort((x, y) => x - y), i = (a.length - 1) * q, k = Math.floor(i); return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); };
  /** Fração do faturamento que sobra depois de imposto e taxa, como a projeção calcula. */
  const keep = s => 1 - (s.assumptions.medTaxPct || 0) / 100 - E.medFeeAvgPct(s).pct / 100;
  /** Até 12 meses fechados, do mais antigo ao mais novo: { ym, net, extra, src, skip }. */
  function history(s = S(), n = 12) {
    const out = [], skip = new Set(s.assumptions.fcSkip || []); for (let k = n; k >= 1; k--) { const ym = U.addM(U.ymNow(), -k), L = E.medEntriesOf(s, ym).filter(e => e.status === 'recebido'), fx = (s.medFiscal || []).find(x => x.ym === ym && x.gross > 0), extra = U.r2(U.sum(s.extraIncomes.filter(e => e.repeat !== 'mensal' && U.ymOf(e.date) === ym && e.status === 'recebido'), e => e.value));
      if (L.length) { const m = E.medFor(s, ym), part = m.gross > 0 ? m.received / m.gross : 0; out.push({ ym, net: U.r2(m.net * part), extra, src: 'recebido', skip: skip.has(ym) }); } else if (fx) out.push({ ym, net: U.r2(fx.gross * keep(s)), extra, src: 'notas', skip: skip.has(ym) }); }
    return out;
  }
  /** Sugestão a partir dos meses contados. Os cenários do app são brutos: converte o líquido para o faturamento que dá o mesmo líquido. */
  function suggest(s = S()) {
    const H = history(s), L = H.filter(x => !x.skip), k = keep(s); if (!L.length || !(k > 0.05)) return { H, n: L.length, ok: false };
    const V = L.map(x => x.net), g = v => U.r2(v / k), net = { real: U.r2(mean(V)), cons: U.r2(quart(V, 0.25)), otim: U.r2(quart(V, 0.75)) }, now = s.assumptions.medScenarios.real ?? s.medBaseline.monthlyGross, cur = U.isNum(now) ? U.r2(now * k) : null;
    return { H, n: L.length, ok: true, net, gross: { real: g(net.real), cons: g(net.cons), otim: g(net.otim) }, extra: U.r2(mean(L.map(x => x.extra))), cur, diff: cur > 0 ? net.real / cur - 1 : null };
  }
  function use() {
    const x = suggest(); if (!x.ok) return; M(MF.w`Previsão de Medicina pela média real de ${x.n} ${x.n === 1 ? 'mês' : 'meses'}`, st => { const A = st.assumptions; A.medScenarios = { ...A.medScenarios, real: x.gross.real, ...(x.n >= 4 ? { cons: x.gross.cons, otim: x.gross.otim } : {}) }; st.medBaseline.monthlyGross = x.gross.real; if (x.extra > 0) A.extraAvg = x.extra; else delete A.extraAvg; A.fcAt = U.today(); A.fcN = x.n; delete A.fcAsk; });
    UI.toast('Pronto. As projeções agora usam a sua média real.', 'ok', 6000);
  }
  const trust = n => n >= 12 ? 'Um ano completo: boa base para prever os próximos.' : n >= 6 ? `${n} meses: já serve de base. Com 12, inclui os meses fracos e fortes do ano.` : `Só ${n} ${n === 1 ? 'mês' : 'meses'} até agora: use com cuidado. A previsão melhora a cada mês fechado.`;
  function historyCard(s) {
    const x = suggest(s), A = s.assumptions; if (!x.H.length) return card('Previsão pela sua média real', h('p', null, 'Ainda não há mês fechado com recebimentos. Quando houver, o app calcula a média e sugere a previsão dos próximos anos.'), { icon: 'trend', anchor: 'previsao' });
    return card('Previsão pela sua média real', [x.ok ? h('p', null, h('b', null, MF.w`Em média, a Medicina rende ${U.brl(x.net.real)} líquidos por mês. `), trust(x.n)) : h('p', null, 'Marque pelo menos um mês para calcular a média.'),
      x.ok ? h('div', { class: 'kpis' }, kpi('Média real, líquida', money(x.net.real), { tone: 'green', sub: `equivale a faturar ${U.brl(x.gross.real)}` }), kpi('Usado hoje na projeção', money(x.cur), { sub: U.isNum(x.diff) ? Math.abs(x.diff) < 0.02 ? 'igual à média real' : `a média real é ${U.pct(Math.abs(x.diff))} ${x.diff > 0 ? 'maior' : 'menor'}` : 'ainda sem previsão' }), x.n >= 4 ? kpi('Menor e maior mês', `${U.brlShort(x.net.cons)} e ${U.brlShort(x.net.otim)}`, { sub: 'viram os cenários conservador e otimista' }) : null, x.extra > 0 ? kpi('Extras avulsas, em média', money(x.extra), { sub: 'por mês' }) : null) : null,
      table({ rows: x.H.map(r => ({ ...r, id: r.ym, on: !r.skip })), search: false, compact: true, onEdit: (r, k, v) => M(`Previsão: ${U.ymLabel(r.ym)} ${v ? 'conta' : 'não conta'}`, st => { const L = new Set(st.assumptions.fcSkip || []); if (v) L.delete(r.ym); else L.add(r.ym); st.assumptions.fcSkip = [...L]; }), columns: [{ key: 'on', label: 'Contar', type: 'bool', editable: true }, { key: 'ym', label: 'Mês', type: 'ym' }, { key: 'net', label: 'Líquido', type: 'money' }, { key: 'extra', label: 'Extras avulsas', type: 'money' }, { key: 'src', label: 'Origem', fmt: r => r.src === 'notas' ? 'notas emitidas' : 'recebimentos' }] }),
      h('p', { class: 'muted' }, 'Desmarque um mês incompleto ou fora do comum, como férias longas ou uma venda única.'), x.ok ? h('div', { class: 'btns' }, btn('Usar nas projeções', use, 'primary', 'check')) : null, A.fcAt ? h('p', { class: 'muted' }, `Última atualização em ${U.fmtDate(A.fcAt)}, com ${A.fcN} ${A.fcN === 1 ? 'mês' : 'meses'}.`) : null,
      formula('Como calculamos', ['Líquido = recebido no mês − impostos − taxas de cartão − parte de sócios. Só entram meses já fechados, no máximo os 12 últimos.', 'Realista = média. Conservador e otimista = o valor que separa o quarto mais fraco e o quarto mais forte dos meses (a partir de 4 meses).', 'O passado é o melhor ponto de partida, não uma garantia.'])], { icon: 'trend', anchor: 'previsao' });
  }
  /** Linha em "Para fazer agora": fechou o ano, ou a renda real se afastou da prevista. Uma vez por situação. */
  function nudge(s = S()) {
    const A = s.assumptions, x = suggest(s); if (!x.ok || x.n < 3) return null; const y = Number(U.today().slice(0, 4)) - 1, jan = Number(U.today().slice(5, 7)) <= 3 && x.H.filter(r => r.ym.startsWith(String(y))).length >= 6 && !(A.fcAt && A.fcAt >= `${y + 1}-01-01`), off = x.cur === null || Math.abs(x.diff) >= 0.15, k = jan ? 'ano' + y : off ? 'dif' + U.ymNow() : null; if (!k || (!jan && A.fcAt && U.daysBetween(A.fcAt, U.today()) < 60) || A.fcAsk === k) return null;
    return { k: 'forecast', t: jan ? `${y} fechou: atualizar a previsão dos próximos anos?` : 'Sua renda real está diferente da prevista', sub: x.cur > 0 ? `média de ${U.brl(x.net.real)} por mês; a projeção usa ${U.brl(x.cur)}` : `média de ${U.brl(x.net.real)} por mês; a projeção ainda não usa nada`, act: ['Ver', () => { M('Previsão: aviso visto', st => { st.assumptions.fcAsk = k; }, { noUndo: true, noRender: true, auto: true }); MF.app.goTo('rendas', { ui: { rendasTab: 'medicina' }, anchor: 'previsao' }); }] };
  }

  /* ------------------------ o que vem pela frente ------------------------ */
  /** Parcelas que terminam, agrupadas pelo mês em que o dinheiro fica livre. */
  function steps(s = S()) {
    const G = new Map(); for (const x of E.milestones(s)) { if (!(x.amount > 0)) continue; const g = G.get(x.freeFrom) || { ym: x.freeFrom, v: 0, L: [], est: false }; g.v += x.amount; g.L.push({ n: x.label.replace(/^Fim( parcelamento)?: /, ''), v: x.amount, est: x.estimated }); g.est = g.est || x.estimated; G.set(x.freeFrom, g); }
    let acc = 0; return [...G.values()].sort((a, b) => a.ym < b.ym ? -1 : 1).map(g => ({ ...g, v: U.r2(g.v), acc: U.r2(acc += g.v), L: g.L.sort((a, b) => b.v - a.v) }));
  }
  /** Frase do maior alívio, para o Painel. */
  function relief(s = S()) { const L = steps(s), b = L.reduce((a, x) => !a || x.v > a.v ? x : a, null); return b && b.v >= 100 ? `Maior alívio: em ${U.ymLong(b.ym)}, ${U.brl(b.v)} por mês ficam livres com o fim de ${b.L[0].n}${b.L.length > 1 ? ` e mais ${b.L.length - 1}` : ''}.` : ''; }
  async function plan(id) {
    const p = id ? (S().assumptions.plans || []).find(x => x.id === id) : null, v = await UI.form(p ? 'Mudança prevista' : 'Nova mudança prevista', [{ key: 'name', label: 'O que vai mudar', required: true, full: true, placeholder: 'ex.: renda do equipamento já quitado' }, { key: 'dir', label: 'Efeito', type: 'select', options: [['1', 'Entra mais dinheiro'], ['-1', 'Sai mais dinheiro']] }, { key: 'v', label: 'Por mês', type: 'money', required: true, help: 'O valor líquido, só a sua parte, em valores de hoje.' }, { key: 'fromYM', label: 'A partir de', type: 'ym', required: true }, { key: 'untilYM', label: 'Até (vazio = sem fim)', type: 'ym' }], p ? { ...p, dir: p.v < 0 ? '-1' : '1', v: Math.abs(p.v) } : { dir: '1', fromYM: U.addM(U.ymNow(), 1) });
    if (!v) return false; M(`Mudança prevista: ${v.name}`, st => { const L = st.assumptions.plans = st.assumptions.plans || [], n = { id: p ? p.id : U.uid(), name: v.name, v: U.r2(Math.abs(v.v) * Number(v.dir || 1)), fromYM: v.fromYM, untilYM: v.untilYM || null, on: p ? p.on !== false : true }, i = L.findIndex(x => x.id === n.id); if (i >= 0) L[i] = n; else L.push(n); }); return true;
  }
  /** Mês típico de um ano da projeção: média dos meses. */
  function yearAvg(P) { const G = {}; for (const m of P.months) (G[m.ym.slice(0, 4)] = G[m.ym.slice(0, 4)] || []).push(m); return Object.entries(G).map(([y, L]) => ({ id: y, y, n: L.length, inflow: mean(L.map(m => m.inflow)), commit: mean(L.map(m => m.debts + m.consortia + m.cards + m.loansPayroll)), result: mean(L.map(m => m.result)) })); }
  function aheadCard(s, P) {
    const L = steps(s), big = L.filter(x => x.v >= 250).slice(0, 12), Y = yearAvg(P).slice(0, 8), plans = s.assumptions.plans || [], r = relief(s), turn = Y.find((y, i) => i > 0 && y.result > 0 && Y[i - 1].result <= 0);
    return card('Próximas parcelas encerradas', [h('p', null, h('b', null, r || 'Nenhuma parcela com data para acabar.'), L.length ? ` Quando todas acabarem, serão ${U.brl(L[L.length - 1].acc)} por mês a mais do que hoje.` : ''), turn ? h('p', null, `${turn.y} é o primeiro ano em que, na média, passa a sobrar dinheiro: ${U.brl(turn.result)} por mês.`) : null,
      big.length ? h('ol', { class: 'fw-l' }, big.map(g => h('li', null, h('div', null, h('b', null, U.ymLong(g.ym)), h('small', null, `Acaba: ${g.L.map(x => `${x.n} (${U.brl(x.v)})`).join('; ')}${g.est ? '. Data estimada' : ''}`)), h('span', { class: 'fw-v' }, h('b', { class: 'money pos' }, `+${U.brl(g.v)}`), h('small', null, `total livre ${U.brl(g.acc)}`))))) : null,
      h('h4', null, 'Seu mês, em média, a cada ano'), h('ul', { class: 'fw-l', 'data-years': '1' }, Y.map(y => h('li', null, h('div', null, h('b', null, y.y), h('small', null, `entram ${U.brl(y.inflow)}; parcelas e cartões levam ${U.brl(y.commit)}`)), h('span', { class: 'fw-v' }, h('b', { class: 'money ' + (y.result >= 0 ? 'pos' : 'neg') }, U.brl(y.result)), h('small', null, y.result >= 0 ? 'sobra por mês' : 'falta por mês'))))),
      h('h4', null, 'Mudanças que você prevê'), h('p', { class: 'muted' }, 'Renda ou custo que ainda não existe hoje, como o ganho de um equipamento depois de quitado. Entra em todas as projeções e na sua independência financeira.'),
      plans.length ? h('ul', { class: 'fw-l' }, plans.map(p => h('li', { class: p.on === false ? 'off' : '' }, h('div', null, h('b', null, p.name), h('small', null, `${p.untilYM ? `de ${U.ymLabel(p.fromYM)} a ${U.ymLabel(p.untilYM)}` : `a partir de ${U.ymLabel(p.fromYM)}`}${p.on === false ? '. Desligada: não conta' : ''}`), h('div', { class: 'btns' }, btn('Editar', () => plan(p.id), 'sm'), btn(p.on === false ? 'Ligar' : 'Desligar', () => M(`Mudança prevista: ${p.name} ${p.on === false ? 'ligada' : 'desligada'}`, st => { st.assumptions.plans.find(x => x.id === p.id).on = p.on === false; }), 'sm ghost'), btn('Excluir', () => M(`Mudança prevista excluída: ${p.name}`, st => { st.assumptions.plans = st.assumptions.plans.filter(x => x.id !== p.id); }), 'sm ghost'))), h('span', { class: 'fw-v' }, h('b', { class: 'money ' + (p.v >= 0 ? 'pos' : 'neg') }, `${p.v > 0 ? '+' : ''}${U.brl(p.v)}`), h('small', null, 'por mês'))))) : null,
      h('div', { class: 'btns' }, btn('Adicionar mudança', () => plan(), 'sm', 'plus')), formula('Como calculamos', ['Cada parcela entra só com a sua parte. O dinheiro fica livre no mês seguinte ao da última parcela.', 'A média do ano soma tudo o que está cadastrado: salário, renda do trabalho pela previsão, extras, contas, dívidas, consórcios e cartões.', 'As mudanças previstas não são corrigidas pela inflação.'])], { icon: 'calendar', anchor: 'frente' });
  }
  return { history, suggest, use, historyCard, nudge, steps, relief, aheadCard, yearAvg, plan };
})();
