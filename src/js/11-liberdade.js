/* =====================================================================
 * LIBERDADE FINANCEIRA — quanto da renda é liberado à medida que dívidas,
 * consignados, consórcios e parcelamentos terminam. Tudo derivado dos
 * contratos cadastrados (nenhum valor fixo no código).
 * ===================================================================== */
MF.freedom = (() => {
  const U = MF.util, E = MF.engine;
  /** Compromissos contratados no mês (não inclui despesas fixas nem gastos variáveis). */
  function commitments(s, ym) {
    const payroll = E.salaryFor(s, ym).loans;
    const d = E.debtsOutFor(s, ym), c = E.consortiaFor(s, ym);
    const cards = U.sum(s.cardItems.filter(it => !it.recurring && E.itemInMonth(it, ym)), it => it.amount);
    return { payroll, debts: d.total, consortia: c.total, cards, total: payroll + d.total + c.total + cards };
  }
  function horizon(s) {
    let last = '2035-12';
    for (const d of s.debts) { const e = E.debtEndYM(d); if (d.active !== false && e && e > last) last = e; }
    for (const c of s.consortia) { const e = E.consEndYM(c); if (e && e > last) last = e; }
    for (const it of s.cardItems) if (!it.recurring) { const e = E.itemLastYM(it); if (e > last) last = e; }
    return U.addM(last, 1);
  }
  /** Série mensal: compromisso, liberado (vs. mês base), % da renda bruta comprometida. */
  function series(s, startYM = U.addM(U.ymNow(), 1), endYM = horizon(s)) {
    const base = commitments(s, startYM).total; const out = [];
    for (let ym = startYM; ym <= endYM; ym = U.addM(ym, 1)) {
      const c = commitments(s, ym); const sal = E.salaryFor(s, ym), med = E.medFor(s, ym, null, startYM);
      const gross = sal.gross + med.gross - (med.partners || 0);
      out.push({ ym, ...c, freed: Math.max(0, base - c.total), pct: gross ? c.total / gross : null });
    }
    return { base, months: out };
  }
  /** Primeiro mês a partir do qual o saldo do mês nunca mais fica negativo. */
  function structuralSurplus(proj) {
    let found = null; for (let i = proj.months.length - 1; i >= 0; i--) { if (proj.months[i].result >= 0) found = proj.months[i].ym; else break; }
    return found;
  }
  /** Patrimônio acumulado investindo `share` do valor liberado a cada mês, à taxa anual informada. */
  function investFreed(months, share, annualPct) {
    const r = E.monthlyRate(annualPct || 0); let v = 0; const vals = [];
    for (const m of months) { v = v * (1 + r) + m.freed * share; vals.push(v); }
    return vals;
  }
  /* ------------------- independência financeira -------------------
   * Independente = o que está investido, depois de quitar as dívidas, sustenta o seu custo de vida.
   * Necessário = (custo por mês − outra renda que continua) × 12 ÷ retirada anual (premissa, padrão 4%).
   * Tudo em dinheiro de hoje: na projeção, o necessário sobe com a inflação. Sem rentabilidade definida, não há data. */
  const DRAW = 4;
  /** Custo de vida sem trabalhar e sem dívidas: contas pessoais (média de 12 meses), assinaturas no cartão e o orçamento do dia a dia. */
  function lifeCost(s) {
    const a = U.addM(U.ymNow(), 1); let sum = 0; for (let k = 0; k < 12; k++) sum += U.sum(E.expensesFor(s, U.addM(a, k), a).items.filter(i => i.e.scope !== 'profissional'), i => i.net);
    const cards = U.sum(s.cardItems.filter(it => it.recurring && E.itemInMonth(it, a) && !E.isPJ(s.cards.find(c => c.id === it.cardId))), it => it.amount), A = s.assumptions, daily = U.isNum(A.variableBudget) ? A.variableBudget : null;
    return { fixed: U.r2(sum / 12), cards: U.r2(cards), daily, total: U.r2(sum / 12 + cards + (daily || 0)) };
  }
  let memo = null;
  function independence(s) {
    const key = `${s.meta.updatedAt}|${U.today()}|${s.assumptions.fiMonthly}|${s.assumptions.investReturnPct}`; if (memo && memo.s === s && memo.key === key) return memo.v;
    const A = s.assumptions, life = lifeCost(s), monthly = U.isNum(A.fiMonthly) ? A.fiMonthly : life.total, other = A.fiOther || 0, draw = A.fiDrawPct > 0 ? A.fiDrawPct : DRAW, B = E.balances(s), reserve = U.isNum(A.emergencyTarget) ? A.emergencyTarget : 0;
    const target = U.r2(Math.max(0, monthly - other) * 1200 / draw), now = U.r2(B.invest + B.crypto + Math.max(0, B.cash - reserve)), out = { life, own: U.isNum(A.fiMonthly), monthly, other, draw, target, now, debts: B.debt, pct: target > 0 ? Math.max(0, now / target) : null, rate: A.investReturnPct, infl: A.inflationPct, retire: s.profile.retireYM || null };
    out.missing = [monthly > 0 ? null : 'custo', U.isNum(A.investReturnPct) ? null : 'rentabilidade', U.isNum(A.inflationPct) ? null : 'inflacao'].filter(Boolean);
    if (!out.missing.length) {
      const P = E.projection(s, { endYM: s.profile.retireYM && s.profile.retireYM > U.addM(U.ymNow(), 12) ? s.profile.retireYM : U.addM(U.ymNow(), 480), startCash: E.liquidity(s, U.today(), 40).endOfMonth }), ri = E.monthlyRate(A.investReturnPct), rf = E.monthlyRate(A.inflationPct);
      const free = m => m.invest + B.crypto + Math.max(0, m.cash - reserve) + Math.min(0, m.cash) - m.liab, hit = x => P.months.find((m, k) => free(m) + x[k] >= target * m.deflator);
      /** Quanto rende, até cada mês, guardar mais 1 real por mês (corrigido pela inflação). */
      let v = 0; const one = P.months.map((m, k) => (v = v * (1 + ri) + Math.pow(1 + rf, k))), zero = one.map(() => 0), at = hit(zero), end = P.months[P.months.length - 1];
      Object.assign(out, { at: at ? at.ym : null, end: end.ym, endPct: target > 0 ? Math.max(0, free(end) / (target * end.deflator)) : null, short: P.firstShortfall, surplus: P.firstSurplus, more: 1000, moreAt: (h => h ? h.ym : null)(hit(one.map(x => x * 1000))) });
      out.goals = [10, 20, 30].map(y => ({ y, k: y * 12 - 1 })).filter(g => P.months[g.k]).map(g => { const m = P.months[g.k]; return { y: g.y, ym: m.ym, extra: U.r2(Math.max(0, (target * m.deflator - free(m)) / one[g.k])) }; });
    }
    memo = { s, key, v: out }; return out;
  }
  const years = ym => { const n = U.diffM(U.ymNow(), ym); return n < 12 ? `${n} ${n === 1 ? 'mês' : 'meses'}` : `${Math.floor(n / 12)} ${n < 24 ? 'ano' : 'anos'}${n % 12 ? ` e ${n % 12} ${n % 12 === 1 ? 'mês' : 'meses'}` : ''}`; };
  /** Uma frase honesta sobre o ritmo de hoje. */
  function say(x) {
    if (x.missing.length) return x.missing[0] === 'custo' ? 'Diga quanto você quer ter por mês para viver sem depender do trabalho.' : `Falta informar ${x.missing.includes('rentabilidade') ? 'a rentabilidade esperada dos investimentos' : 'a inflação esperada'} para calcular a data.`;
    if (x.target <= 0) return 'Sua outra renda já cobre o custo de vida informado.';
    if (x.at) return `No ritmo de hoje, você chega em ${U.ymLong(x.at)}, daqui a ${years(x.at)}.`;
    return `No ritmo de hoje, até ${U.ymLong(x.end)} você teria ${U.pct(x.endPct)} do necessário.${x.short ? ` A projeção mostra falta de dinheiro em ${U.ymLong(x.short)}: resolver isso vem antes.` : ''}`;
  }
  async function setup() {
    const s = MF.session.state, A = s.assumptions, x = independence(s), L = x.life, UI = MF.ui;
    const v = await UI.form('Sua independência financeira', [{ key: 'm', label: 'Quanto você quer ter por mês, em valores de hoje', type: 'money', required: true, full: true, help: `Suas contas pessoais somam ${U.brl(L.fixed + L.cards)} por mês${L.daily ? `, mais ${U.brl(L.daily)} do dia a dia` : ', sem contar mercado, lazer e outros gastos do dia a dia. Some esses gastos aqui'}. Parcelas e custos do trabalho ficaram de fora.` }, { key: 'o', label: 'Renda que continua sem trabalhar', type: 'money', full: true, help: 'Aluguel ou pensão, por exemplo. Deixe vazio se não houver.' }, { key: 'r', label: 'Rentabilidade dos investimentos (% ao ano)', type: 'pct', required: true, help: 'Antes da inflação.' }, { key: 'i', label: 'Inflação (% ao ano)', type: 'pct', required: true }, { key: 'd', label: 'Retirada por ano (% do investido)', type: 'pct', help: 'Padrão: 4%. Quanto menor, mais seguro e maior o valor necessário.' }, { key: 'a', label: 'Aposentadoria planejada', type: 'ym' }], { m: x.monthly || null, o: x.other || null, r: A.investReturnPct, i: A.inflationPct, d: x.draw, a: s.profile.retireYM });
    if (!v) return false;
    MF.app.mutate('Independência financeira: premissas', st => { const B = st.assumptions; B.fiMonthly = v.m; B.fiOther = v.o || 0; B.fiDrawPct = v.d > 0 ? v.d : DRAW; if (v.r !== A.investReturnPct) { B.investReturnPct = v.r; B.investReturnAuto = false; } if (v.i !== A.inflationPct) { B.inflationPct = v.i; B.inflationAuto = false; } if (v.a) st.profile.retireYM = v.a; }); return true;
  }
  const bar = x => MF.ui.h('div', { class: 'ind-b', role: 'img', 'aria-label': `${U.pct(x.pct || 0)} do necessário` }, MF.ui.progress(x.pct || 0, 'green'));
  /** Resumo do Painel. */
  function tile(s) {
    const x = independence(s), { h, btn } = MF.ui;
    return h('div', { class: 'kpi indep' }, h('div', { class: 'kpi-l' }, 'Independência financeira'), x.at ? h('div', { class: 'kpi-v' }, x.at.slice(0, 4)) : null, x.target > 0 ? bar(x) : null, x.target > 0 ? h('p', { class: 'ind-n' }, h('b', { class: 'money' }, U.brlShort(x.now)), ' de ', h('b', { class: 'money' }, U.brlShort(x.target)), ` (${U.pct(x.pct)})`) : null, h('p', null, say(x)), (t => t ? h('p', { class: 'ind-n' }, t) : null)(MF.forecast.relief(s)),
      h('div', { class: 'btns' }, x.missing.length ? btn('Completar', setup, 'sm primary') : btn('Ver como chegar', () => MF.app.goTo('liberdade', { anchor: 'independencia' }), 'sm'), x.missing.length ? null : btn('Ajustar', setup, 'sm ghost')));
  }
  /** Quadro da tela Liberdade financeira. */
  function indepCard(s) {
    const x = independence(s), { h, btn, card, kpi, money, table, formula, note } = MF.ui, kids = [h('p', null, h('b', null, say(x)))];
    if (x.target > 0) kids.push(bar(x), h('div', { class: 'kpis' }, kpi('Necessário', money(x.target), { sub: `para ter ${U.brl(x.monthly)} por mês${x.other ? `, com ${U.brl(x.other)} de outra renda` : ''}` }), kpi('Já investido', money(x.now), { tone: 'green', sub: `${U.pct(x.pct)} do necessário` }), kpi('Dívidas a quitar antes', money(x.debts), { tone: x.debts > 0 ? 'red' : 'green', sub: 'a data só vale com elas pagas' })));
    if (x.goals && x.goals.length && x.target > 0) kids.push(h('h4', null, 'Quanto guardar a mais por mês para chegar em'), table({ rows: x.goals, search: false, compact: true, columns: [{ key: 'y', label: 'Prazo', fmt: r => `${r.y} anos (${U.ymLabel(r.ym)})` }, { key: 'extra', label: 'A mais por mês', align: 'right', fmt: r => r.extra > 0.5 ? U.brl(r.extra) : 'nada: já chega antes' }] }));
    if (x.moreAt && x.moreAt !== x.at) kids.push(h('p', null, `Guardar mais ${U.brl(x.more)} por mês leva a data para ${U.ymLong(x.moreAt)}${x.at ? `, ${years(U.addM(U.ymNow(), U.diffM(x.moreAt, x.at)))} antes` : ''}.`));
    if (!x.own && x.life.daily === null && !x.missing.includes('custo')) kids.push(note('O custo usado soma só as contas cadastradas. Toque em "Ajustar" e inclua mercado, lazer e outros gastos do dia a dia.', 'warn'));
    kids.push(formula('Como calculamos', [`Necessário = (${U.brl(x.monthly)} − ${U.brl(x.other)}) × 12 ÷ ${U.numMax(x.draw, 2)}%. A retirada de ${U.numMax(x.draw, 2)}% ao ano é uma regra prática de estudos de aposentadoria, não uma garantia.`, 'Já investido = investimentos + criptomoedas + dinheiro em conta acima da reserva. Previdência complementar e bens não entram.', `Rentabilidade ${U.isNum(x.rate) ? U.numMax(x.rate, 2) + '%' : 'não definida'} e inflação ${U.isNum(x.infl) ? U.numMax(x.infl, 2) + '%' : 'não definida'} ao ano, sem descontar imposto. O necessário sobe com a inflação.`, 'A projeção usa suas rendas, contas e dívidas cadastradas e supõe que toda sobra é investida. É simulação, não garantia.']));
    return card('Independência financeira', kids, { icon: 'target', anchor: 'independencia', actions: btn('Ajustar', setup, 'sm', 'edit') });
  }
  return { lifeCost, independence, setup, tile, indepCard, say, commitments, series, horizon, structuralSurplus, investFreed };
})();

(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, F = MF.freedom, { h, btn, card, kpi, money, table, note, formula } = UI;
  const S = () => MF.session.state, ui = MF.uiState;
  MF.views.liberdade = root => {
    const s = S(), A = s.assumptions;
    const L = E.liquidity(s, U.today(), 40); const sc = ui.libScen || A.medScenario || 'real';
    const proj = E.projection(s, { scenario: sc, startCash: L.endOfMonth, endYM: F.horizon(s) });
    const ser = F.series(s); const ms = ser.months; const struct = F.structuralSurplus(proj);
    const last = ms[ms.length - 1]; const first = ms[0];
    const y2035 = ms.find(m => m.ym === '2035-12') || last;
    root.appendChild(h('div', { class: 'kpis' },
      kpi('Compromissos hoje', money(ser.base), { tone: 'red', sub: `${U.pct(first.pct)} da renda bruta · parcelas, consignados, consórcios e cartões` }),
      kpi('Liberado até dez/2028', money((ms.find(m => m.ym === '2028-12') || last).freed), { tone: 'green', sub: 'por mês, em relação a hoje' }),
      kpi('Liberado até dez/2035', money(y2035.freed), { tone: 'green', sub: `restam ${U.brl(y2035.total)}/mês` }),
      kpi('Superávit estrutural', struct ? U.ymLabel(struct) : 'não atinge', { tone: struct ? 'blue' : 'red', sub: struct ? 'a partir daqui o saldo do mês não fica mais negativo' : 'no horizonte, com as premissas atuais' }),
      kpi('Renda comprometida no fim', U.pct(last.pct), { tone: 'blue', sub: U.ymLabel(last.ym) })));
    root.appendChild(h('div', { class: 'row-between' }, UI.tabs([['cons', 'Conservador'], ['real', 'Realista'], ['otim', 'Otimista']], sc, k => { ui.libScen = k; MF.app.render(); }), h('small', { class: 'muted' }, MF.w('Cenário da medicina usado no superávit estrutural'))));
    root.appendChild(F.indepCard(s));
    root.appendChild(MF.forecast.aheadCard(s, proj));
    // gráfico: compromisso e liberado
    const pts = ms.filter((m, i) => i % 3 === 0 || i === ms.length - 1);
    root.appendChild(card('Compromissos mensais × renda liberada', [UI.lineChart({ labels: pts.map(m => m.ym), series: [{ name: 'Compromissos contratados', color: '#dc2626', values: pts.map(m => m.total) }, { name: 'Liberado por mês (vs. hoje)', color: '#16a34a', values: pts.map(m => m.freed) }], area: true, markers: E.milestones(s).filter(x => x.amount >= 2000).map(x => ({ at: pts.find(p => p.ym >= x.freeFrom) ? pts.find(p => p.ym >= x.freeFrom).ym : x.freeFrom, label: '' })) }),
      UI.barChart({ labels: pts.map(m => m.ym), xFmt: U.ymLabel, yFmt: v => Math.round(v * 100) + '%', series: [{ name: '% da renda bruta comprometida', color: '#f59e0b', values: pts.map(m => m.pct || 0) }] })], { icon: 'chart' }));
    // linha do tempo por ano
    const years = {}; for (const m of ms) (years[m.ym.slice(0, 4)] = years[m.ym.slice(0, 4)] || []).push(m);
    let acc = 0; const yrows = Object.entries(years).map(([y, arr]) => { const sumFreed = U.sum(arr, m => m.freed); acc += sumFreed; const dec = arr[arr.length - 1]; const prevEnd = (years[String(+y - 1)] || [first]).slice(-1)[0];
      return { y, commit: dec.total, freedMonth: dec.freed, newInYear: Math.max(0, prevEnd.total - dec.total), freedYear: sumFreed, acc, pct: dec.pct, ends: E.milestones(s).filter(x => x.ym.startsWith(y) && x.amount >= 500).map(x => x.label.replace(/^Fim( parcelamento)?: /, '')).join(' · ') }; });
    root.appendChild(card('Ano a ano', table({ rows: yrows, search: false, compact: true, columns: [{ key: 'y', label: 'Ano' }, { key: 'commit', label: 'Compromisso/mês (dez)', type: 'money' }, { key: 'newInYear', label: 'Liberado no ano (por mês)', type: 'money' }, { key: 'freedMonth', label: 'Liberado acumulado/mês', type: 'money' }, { key: 'freedYear', label: 'Total liberado no ano', type: 'money' }, { key: 'acc', label: 'Total liberado acumulado', type: 'money' }, { key: 'pct', label: '% renda', fmt: r => U.pct(r.pct) }, { key: 'ends', label: 'O que termina' }] }), { icon: 'calendar' }));
    // investir o liberado
    const rate = A.investReturnPct; const labels = ms.map(m => m.ym);
    const sims = [[0.25, '#93c5fd'], [0.5, '#60a5fa'], [0.75, '#2563eb'], [1, '#1e3a8a']].map(([sh, col]) => ({ sh, col, vals: F.investFreed(ms, sh, rate) }));
    const at = ym => { const i = labels.indexOf(ym); return i < 0 ? null : i; };
    const i35 = at('2035-12') ?? labels.length - 1;
    root.appendChild(card('Se eu investir o que for liberado…', [
      h('div', { class: 'kpis' }, sims.map(x => kpi(`${x.sh * 100}% do liberado`, money(x.vals[i35]), { tone: 'blue', sub: `acumulado em ${U.ymLabel(labels[i35])} · ${U.brlShort(x.vals[x.vals.length - 1])} em ${U.ymLabel(labels[labels.length - 1])}` }))),
      UI.lineChart({ labels, series: sims.map(x => ({ name: `${x.sh * 100}%`, color: x.col, values: x.vals })) }),
      note(U.isNum(rate) ? `Rendimento usado: ${rate}% ao ano (bruto, premissa editável em Projeções). Simulação, não garantia.` : 'Sem rendimento definido (0%): os valores mostram só a soma do que seria aportado. Defina a rentabilidade em Projeções.', U.isNum(rate) ? 'info' : 'warn')], { icon: 'trend' }));
    // simuladores de impacto
    const box = h('div'); const nd = ui.newDebt = ui.newDebt || { payment: 1000, n: 24 }; const am = ui.amort = ui.amort || { id: '' };
    const run = () => {
      UI.clear(box);
      const sim = U.clone(s); sim.debts.push({ id: 'sim-nova', name: 'Nova dívida (simulação)', kind: 'emprestimo', payroll: false, payment: nd.payment || 0, dueDay: 10, nextDue: U.dateOf(U.addM(U.ymNow(), 1), 10), remaining: nd.n || 1 });
      const p2 = E.projection(sim, { scenario: sc, startCash: L.endOfMonth, endYM: F.horizon(s) }); const st2 = F.structuralSurplus(p2);
      const shift = struct && st2 ? U.diffM(struct, st2) : null;
      UI.put(box, h('div', { class: 'kpis' }, kpi('Nova dívida: superávit estrutural', st2 ? U.ymLabel(st2) : 'não atinge', { tone: 'red', sub: shift ? `${shift > 0 ? 'atrasa ' + shift : 'adianta ' + -shift} meses · custo total ${U.brl((nd.payment || 0) * (nd.n || 0))}` : `custo total ${U.brl((nd.payment || 0) * (nd.n || 0))}` }),
        (() => { const d = s.debts.find(x => x.id === am.id); if (!d) return kpi('Quitação antecipada', '—', { sub: 'escolha uma dívida' });
          const cost = U.isNum(d.payoffQuote) ? d.payoffQuote : E.debtPV(d) ?? E.debtNominal(d);
          const sim2 = U.clone(s); sim2.debts = sim2.debts.filter(x => x.id !== d.id);
          const p3 = E.projection(sim2, { scenario: sc, startCash: (L.endOfMonth || 0) - (cost || 0), endYM: F.horizon(s) }); const st3 = F.structuralSurplus(p3);
          const nomLeft = E.debtNominal(d) || 0;
          return kpi(`Quitar "${d.name}" agora`, st3 ? U.ymLabel(st3) : 'não atinge', { tone: 'green', sub: `custa ${U.brl(cost)} (${U.isNum(d.payoffQuote) ? 'cotação do banco' : 'estimativa'}) · libera ${U.brl(d.payment)}/mês · juros evitados ≈ ${U.brl(Math.max(0, nomLeft - (cost || 0)))} · patrimônio no fim: ${U.brlShort(p3.final.net - proj.final.net)} vs. hoje` }); })()));
    };
    root.appendChild(card('Impacto de decisões (simulação)', [h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, 'Nova dívida: parcela'), UI.input('money', nd.payment, v => { nd.payment = v || 0; run(); })), h('label', { class: 'fld' }, h('span', null, 'Nº de parcelas'), UI.input('int', nd.n, v => { nd.n = v || 1; run(); })),
      h('label', { class: 'fld' }, h('span', null, 'Quitar antecipadamente'), UI.input('select', am.id, v => { am.id = v || ''; run(); }, { allowEmpty: true, options: s.debts.filter(d => d.active !== false && !d.thirdParty).map(d => [d.id, d.name]) }))), box,
      note('Na simulação, a quitação sai do caixa; se faltar, a projeção resgata dos investimentos (não é recomendação). Compare o patrimônio final e a data do superávit; confirme o valor de quitação com o banco.')], { icon: 'target' }));
    run();
    root.appendChild(formula(null, ['Compromissos = consignados em folha + parcelas de dívidas pagas do caixa (incluindo terceiros) + consórcios + parcelas de cartão já contratadas. Despesas fixas e gastos do dia a dia ficam de fora.', `Liberado = compromisso do mês base (${U.ymLabel(ms[0].ym)}) − compromisso do mês.`, MF.w('% da renda = compromissos ÷ (salário bruto + faturamento médico do cenário).'), 'Superávit estrutural = primeiro mês a partir do qual o saldo mensal da projeção não volta a ficar negativo.', 'Investir o liberado: V(t+1) = V(t) × (1 + r_mensal) + parcela liberada × percentual.']));
  };
})();
