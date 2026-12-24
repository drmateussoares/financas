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
  return { commitments, series, horizon, structuralSurplus, investFreed };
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
