/* =====================================================================
 * SIMULADOR DE DECISÕES — "e se eu pegar um empréstimo para quitar outros?",
 * "e se eu quitar uma dívida com os investimentos?". Tudo roda sobre uma
 * CÓPIA dos dados: nada é gravado. Compara "hoje" × "cenário".
 * ===================================================================== */
MF.sim = (() => {
  const U = MF.util, E = MF.engine;
  /** Valor sugerido para quitar uma dívida hoje: cotação do banco > valor presente pela taxa > soma nominal. */
  function payoffValue(d) {
    if (U.isNum(d.payoffQuote)) return { v: d.payoffQuote, src: 'cotação informada' };
    const pv = E.debtPV(d); if (U.isNum(pv)) return { v: U.r2(pv), src: 'estimado pela taxa' };
    const nom = E.debtNominal(d); return U.isNum(nom) ? { v: U.r2(nom), src: 'soma das parcelas (sem desconto)' } : { v: null, src: 'informe o valor' };
  }
  /**
   * cfg: { source:'novo'|'invest', pv, n, pmt, firstYM, whenYM, quit:[{id, value, mode:'total'|'parcial', amount, how:'prazo'|'parcela'}],
   *        extraMode:'nenhum'|'fixo'|'sobra', extra, extraFromYM, ret, varBudget }
   * Retorna { state, startCash, cashEvents, newLoan, rate, payoffTotal, freed, weightedRate, atYM }.
   */
  function build(s, cfg, baseCash, startYM) {
    startYM = startYM || U.addM(U.ymNow(), 1);
    const st = U.clone(s);
    if (U.isNum(cfg.ret)) st.assumptions.investReturnPct = cfg.ret;
    if (U.isNum(cfg.varBudget)) { st.assumptions.variableBudget = cfg.varBudget; st.assumptions.includeVariableBudget = true; }
    const atYM = cfg.source === 'invest' && cfg.whenYM && cfg.whenYM > startYM ? cfg.whenYM : startYM;
    let payoffTotal = 0, freed = 0, wr = 0, wsum = 0; const cashEvents = [];
    for (const q of cfg.quit || []) {
      const d = st.debts.find(x => x.id === q.id); if (!d) continue;
      const full = U.isNum(q.value) && q.value > 0 ? q.value : null; if (!full) continue;
      const partial = q.mode === 'parcial' && U.isNum(q.amount) && q.amount > 0 && q.amount < full;
      const amt = partial ? q.amount : full; payoffTotal += amt;
      const r = debtRate(d); if (r !== null) { wr += r * amt; wsum += amt; }
      const left = E.debtRemainingFrom(d, atYM) || 0;
      // a dívida original termina antes do mês da decisão (ou sai, se a decisão é já)
      if (atYM <= startYM) { st.debts = st.debts.filter(x => x !== d); if (d.payroll) for (const ps of st.payslips) if (ps.items) ps.items = ps.items.filter(it => it.debtId !== d.id); }
      else d.simEndYM = U.addM(atYM, -1);
      if (partial && left > 0) {
        const restBal = full - amt; let pay = d.payment, n = left;
        if (q.how === 'parcela') pay = U.r2(d.payment * restBal / full);
        else n = r ? Math.ceil(-Math.log(1 - r * restBal / d.payment) / Math.log(1 + r)) : Math.ceil(restBal / d.payment);
        freed += d.payment - pay;
        st.debts.push({ id: d.id + '-resto', name: d.name + ' (após amortizar)', kind: d.kind, payroll: false, payment: pay, remaining: n, nextDue: U.dateOf(atYM, d.dueDay || Number((d.nextDue || '').slice(8, 10)) || 10), dueDay: d.dueDay, rateMonthlyPct: r === null ? null : r * 100, active: true });
      } else freed += d.payment || 0;
      if (atYM > startYM) cashEvents.push({ ym: atYM, amount: -amt });
    }
    let startCash = baseCash - (atYM > startYM ? 0 : payoffTotal), newLoan = null, rate = null;
    if (cfg.source === 'novo' && cfg.pv > 0 && cfg.n > 0 && cfg.pmt > 0) {
      rate = E.rateFromPayment(cfg.pv, cfg.pmt, cfg.n);
      startCash += cfg.pv;
      newLoan = { bal: cfg.pv, i: rate || 0, pmt: cfg.pmt, startYM: cfg.firstYM || startYM, extra: cfg.extraMode === 'fixo' ? (cfg.extra || 0) : 0, extraFromYM: cfg.extraFromYM || null, sweep: cfg.extraMode === 'sobra' };
    }
    return { state: st, startCash, cashEvents, newLoan, rate, payoffTotal: U.r2(payoffTotal), freed: U.r2(freed), weightedRate: wsum ? wr / wsum : null, atYM };
  }
  const debtRate = d => E.debtRate(d);
  /** Valor estimado para quitar no mês informado (cotação vale só para "agora"). */
  function payoffAt(d, ym, startYM) {
    if (!ym || ym <= startYM) return payoffValue(d);
    const pv = E.debtPV(d, ym); if (U.isNum(pv)) return { v: U.r2(pv), src: 'estimado pela taxa, em ' + U.ymLabel(ym) };
    const nom = E.debtNominal(d, ym); return U.isNum(nom) ? { v: U.r2(nom), src: 'parcelas restantes em ' + U.ymLabel(ym) } : { v: null, src: 'informe o valor' };
  }
  function summarize(p) {
    const y = yr => p.months.filter(m => m.ym.startsWith(yr));
    const at = ym => (p.months.find(m => m.ym === ym) || p.final);
    let struct = null; for (let i = p.months.length - 1; i >= 0; i--) { if (p.months[i].result - (p.months[i].nlPay || 0) >= 0) struct = p.months[i].ym; else break; }
    const firstY = p.months[0].ym.slice(0, 4);
    return { deficitY1: U.sum(y(firstY), m => Math.min(0, m.result - (m.nlPay || 0))), minInvest: Math.min(...p.months.map(m => m.invest)), minInvestYM: p.months.reduce((a, m) => m.invest < a.invest ? m : a, p.months[0]).ym,
      net: ym => at(ym).net, final: p.final.net, struct, shortfall: p.firstShortfall, firstY };
  }
  return { payoffValue, payoffAt, build, summarize };
})();

(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, SIM = MF.sim, { h, card, kpi, money, table, note, formula } = UI;
  const S = () => MF.session.state, ui = MF.uiState;
  const pm = r => r === null || r === undefined ? '—' : (r * 100).toFixed(2).replace('.', ',') + '% a.m.';
  const pa = r => r === null || r === undefined ? '' : ((Math.pow(1 + r, 12) - 1) * 100).toFixed(1).replace('.', ',') + '% a.a.';
  MF.views.simulador = root => {
    const s = S(), A = s.assumptions;
    const c = ui.sim = ui.sim || { source: 'invest', pv: null, n: null, pmt: null, firstYM: U.addM(U.ymNow(), 1), whenYM: null, act: {}, val: {}, amt: {}, how: {}, extraMode: 'nenhum', extra: null, extraFromYM: null, ret: A.investReturnPct, varBudget: A.variableBudget };
    const debts = s.debts.filter(d => d.active !== false && !d.thirdParty);
    const L = E.liquidity(s, U.today(), 40); const endYM = U.addM(MF.freedom.horizon(s), 12); const startYM = U.addM(U.ymNow(), 1);
    const sc = A.medScenario || 'real'; const reserve = U.isNum(A.emergencyTarget) ? A.emergencyTarget : 0;
    const rerender = () => MF.app.render();
    const fld = (label, el, sub) => h('label', { class: 'fld' }, h('span', null, label), el, sub ? h('small', { class: 'muted' }, sub) : null);
    // ---------- 1. origem ----------
    root.appendChild(card('1. De onde vem o dinheiro', [
      UI.tabs([['invest', 'Meus investimentos/caixa'], ['novo', 'Novo empréstimo']], c.source, k => { c.source = k; rerender(); }),
      c.source === 'novo' ? h('div', { class: 'form-inline' },
        fld('Valor que cai na conta', UI.input('money', c.pv, v => { c.pv = v; rerender(); })), fld('Nº de parcelas', UI.input('int', c.n, v => { c.n = v; rerender(); })),
        fld('Valor da parcela', UI.input('money', c.pmt, v => { c.pmt = v; rerender(); })), fld('1ª parcela em', UI.input('ym', c.firstYM, v => { c.firstYM = v; rerender(); })))
        : h('div', null, h('div', { class: 'form-inline' },
          fld('Quando', UI.tabs([['agora', 'Agora'], ['depois', 'Esperar e fazer em…']], c.whenYM ? 'depois' : 'agora', k => { c.whenYM = k === 'depois' ? U.addM(startYM, 3) : null; c.val = {}; rerender(); })),
          c.whenYM ? fld('Mês da decisão', UI.input('ym', c.whenYM, v => { c.whenYM = v && v > startYM ? v : U.addM(startYM, 1); c.val = {}; rerender(); }), 'até lá, tudo segue como hoje') : null),
          note('O valor sai do caixa; o que faltar é resgatado dos investimentos (na simulação). Em ações, o resgate pode ter imposto sobre o lucro e depende do preço do dia.'))], { icon: 'bank' }));
    // ---------- 2. dívidas ----------
    const when = c.source === 'invest' ? c.whenYM : null;
    const rows = debts.map(d => { const pv = SIM.payoffAt(d, when, startYM); const val = U.isNum(c.val[d.id]) ? c.val[d.id] : pv.v;
      return { id: d.id, act: c.act[d.id] || 'nao', name: d.name, rate: E.debtRate(d), payment: d.payment, end: E.debtEndYM(d), value: val, src: U.isNum(c.val[d.id]) ? 'informado por você' : pv.src, amount: c.amt[d.id] ?? null, how: c.how[d.id] || 'parcela' }; });
    root.appendChild(card('2. O que quitar ou amortizar', [table({ rows, search: false, compact: true,
      onEdit: (r, k, v) => { if (k === 'act') c.act[r.id] = v; if (k === 'value') c.val[r.id] = v; if (k === 'amount') c.amt[r.id] = v; if (k === 'how') c.how[r.id] = v; rerender(); },
      columns: [{ key: 'name', label: 'Dívida' }, { key: 'act', keep: true, label: 'Ação', type: 'select', editable: true, options: [['nao', '—'], ['total', 'Quitar tudo'], ['parcial', 'Amortizar parte']] },
        { key: 'rate', label: 'Juros', fmt: r => r.rate === null ? 'não informado' : pm(r.rate) }, { key: 'payment', label: 'Parcela', type: 'money' }, { key: 'end', label: 'Termina', type: 'ym' },
        { key: 'value', label: when ? `Quitação em ${U.ymLabel(when)}` : 'Valor para quitar', type: 'money', editable: true }, { key: 'src', label: 'Origem do valor' },
        { key: 'amount', keep: true, label: 'Quanto amortizar', type: 'money', editable: r => r.act === 'parcial' }, { key: 'how', label: 'Para', type: 'select', editable: r => r.act === 'parcial', options: [['parcela', 'Reduzir a parcela'], ['prazo', 'Reduzir o prazo']] }] }),
      note('Confirme o valor de quitação com o banco. "Reduzir a parcela" alivia o mês; "reduzir o prazo" economiza mais juros.')], { icon: 'card' }));
    if (c.source === 'novo') root.appendChild(card('3. Como pagar o novo empréstimo', [
      UI.tabs([['nenhum', 'Só a parcela'], ['fixo', 'Parcela + valor extra fixo'], ['sobra', 'Parcela + tudo o que sobrar']], c.extraMode, k => { c.extraMode = k; rerender(); }),
      c.extraMode !== 'nenhum' ? h('div', { class: 'form-inline' }, c.extraMode === 'fixo' ? fld('Extra por mês', UI.input('money', c.extra, v => { c.extra = v; rerender(); })) : null,
        fld('A partir de', UI.input('ym', c.extraFromYM || c.firstYM, v => { c.extraFromYM = v; rerender(); }), c.extraMode === 'sobra' ? 'o que passar da reserva de emergência vai para amortizar' : null)) : null,
      note('Amortizar antes reduz os juros proporcionalmente (direito do consumidor).')], { icon: 'target' }));
    root.appendChild(card((c.source === 'novo' ? '4' : '3') + '. Premissas desta simulação', [h('div', { class: 'form-inline' },
      fld('Rendimento esperado dos investimentos (% ao ano)', UI.input('pct', c.ret, v => { c.ret = v; rerender(); }), U.isNum(A.investReturnPct) ? `nas Projeções: ${A.investReturnPct}%` : 'nas Projeções: não definido (0%)'),
      fld('Gastos do dia a dia (R$/mês)', UI.input('money', c.varBudget, v => { c.varBudget = v; rerender(); }), `nas Projeções: ${U.brl(A.variableBudget)}`)),
      note('Mude só aqui para testar ("e se eu gastar mais?", "e se a bolsa render menos?"). Não altera suas Projeções.')], { icon: 'info' }));
    // ---------- cálculo ----------
    const quit = rows.filter(r => r.act !== 'nao').map(r => ({ id: r.id, value: r.value, mode: r.act, amount: r.amount, how: r.how }));
    const ready = quit.length || (c.source === 'novo' && c.pv && c.n && c.pmt);
    if (!ready) { root.appendChild(note('Escolha uma dívida para quitar/amortizar (e, se for o caso, preencha o empréstimo) para ver o resultado.')); return; }
    const cfg = { ...c, quit };
    const baseS = U.clone(s); if (U.isNum(c.ret)) baseS.assumptions.investReturnPct = c.ret; if (U.isNum(c.varBudget)) { baseS.assumptions.variableBudget = c.varBudget; baseS.assumptions.includeVariableBudget = true; }
    const base = E.projection(baseS, { scenario: sc, startCash: L.endOfMonth, endYM, startYM });
    const b = SIM.build(s, cfg, L.endOfMonth, startYM);
    const alt = E.projection(b.state, { scenario: sc, startCash: b.startCash, endYM, startYM, newLoan: b.newLoan, cashEvents: b.cashEvents });
    const A0 = SIM.summarize(base), A1 = SIM.summarize(alt); const NL = alt.newLoan;
    let A2 = null, P2 = null; const qd = quit.map(q => s.debts.find(d => d.id === q.id)).filter(Boolean);
    if (c.source === 'novo' && c.extraMode !== 'nenhum' && qd.length && qd.every(d => E.debtRate(d) !== null) && quit.every(q => q.mode === 'total')) {
      const n = Math.max(...qd.map(d => E.debtRemainingFrom(d, c.firstYM || startYM) || 0));
      const b2 = SIM.build(s, { ...cfg, pv: b.payoffTotal, pmt: b.freed, n }, L.endOfMonth, startYM);
      P2 = E.projection(b2.state, { scenario: sc, startCash: b2.startCash, endYM, startYM, newLoan: b2.newLoan }); A2 = SIM.summarize(P2);
    }
    const leftover = (c.source === 'novo' ? c.pv || 0 : 0) - b.payoffTotal;
    const y1 = A0.firstY, d1 = `${y1}-12`, d2 = `${+y1 + 1}-12`, d4 = `${+y1 + 3}-12`;
    const diff = (a, z) => { const v = z - a; return (v >= 0 ? '+' : '−') + U.brl(Math.abs(v)); };
    const retM = U.isNum(c.ret) ? E.monthlyRate(c.ret) : 0;
    root.appendChild(card('Resultado', [
      h('div', { class: 'kpis' },
        c.source === 'novo' ? kpi('Custo do novo empréstimo', pm(b.rate), { tone: 'amber', sub: `${pa(b.rate)} · total ${U.brl((c.pmt || 0) * (c.n || 0))}` }) : kpi('Rendimento esperado dos investimentos', pm(retM), { tone: 'blue', sub: (U.isNum(c.ret) ? pa(retM) : 'não definido — a simulação favorece quitar') + ' (antes do IR)' }),
        kpi('Juros das dívidas quitadas', pm(b.weightedRate), { tone: 'red', sub: `${pa(b.weightedRate)} · ${U.brl(b.payoffTotal)}${b.atYM > startYM ? ' em ' + U.ymLabel(b.atYM) : ''}` }),
        kpi('Folga na parcela mensal', money(b.freed - (c.source === 'novo' ? c.pmt || 0 : 0)), { tone: b.freed - (c.source === 'novo' ? c.pmt || 0 : 0) >= 0 ? 'green' : 'red', sub: `libera ${U.brl(b.freed)}${c.source === 'novo' ? ' · nova parcela ' + U.brl(c.pmt) : ''}` }),
        kpi('Menor saldo de investimentos', money(A1.minInvest), { tone: A1.shortfall ? 'red' : A1.minInvest < reserve ? 'amber' : 'green', sub: `${U.ymLabel(A1.minInvestYM)} · hoje ${U.brl(A0.minInvest)} · reserva ${U.brl(reserve)}` }),
        c.source === 'novo' ? kpi(leftover >= 0 ? 'Sobra (troco) no caixa' : 'Falta (sai do caixa)', money(Math.abs(leftover)), { tone: leftover >= 0 ? 'green' : 'red' }) : null),
      table({ rows: [
        { k: `Déficit somado de ${y1}`, a: U.brl(A0.deficitY1), z: U.brl(A1.deficitY1), d: diff(A0.deficitY1, A1.deficitY1), w: A2 && U.brl(A2.deficitY1) },
        { k: 'Menor saldo de investimentos', a: `${U.brl(A0.minInvest)} (${U.ymLabel(A0.minInvestYM)})`, z: `${U.brl(A1.minInvest)} (${U.ymLabel(A1.minInvestYM)})`, d: diff(A0.minInvest, A1.minInvest), w: A2 && U.brl(A2.minInvest) },
        { k: 'Falta dinheiro (nem investimentos cobrem)', a: A0.shortfall ? U.ymLabel(A0.shortfall) : 'não', z: A1.shortfall ? U.ymLabel(A1.shortfall) : 'não', d: '', w: A2 && (A2.shortfall ? U.ymLabel(A2.shortfall) : 'não') },
        { k: 'Mês em que sai do vermelho de vez', a: A0.struct ? U.ymLabel(A0.struct) : 'não atinge', z: A1.struct ? U.ymLabel(A1.struct) : 'não atinge', d: '' },
        ...[d1, d2, d4].map(ym => ({ k: `Patrimônio em ${U.ymLabel(ym)}`, a: U.brl(A0.net(ym)), z: U.brl(A1.net(ym)), d: diff(A0.net(ym), A1.net(ym)), w: A2 && U.brl(A2.net(ym)) })),
        { k: `Patrimônio em ${U.ymLabel(endYM)}`, a: U.brl(A0.final), z: U.brl(A1.final), d: diff(A0.final, A1.final), w: A2 && U.brl(A2.final) },
        ...(NL ? [{ k: 'Novo empréstimo termina em', a: '—', z: NL.endYM ? U.ymLabel(NL.endYM) : 'depois de ' + U.ymLabel(endYM), d: '', w: P2 && P2.newLoan ? 'dívidas atuais quitadas em ' + (P2.newLoan.endYM ? U.ymLabel(P2.newLoan.endYM) : '—') : null }, { k: 'Juros pagos (a partir de agora)', a: '—', z: U.brl(NL.interest), d: NL.extraPaid ? `amortizações extras: ${U.brl(NL.extraPaid)}` : '', w: P2 && P2.newLoan ? U.brl(P2.newLoan.interest) : null }] : [])],
        search: false, compact: true, columns: [{ key: 'k', label: '' }, { key: 'a', label: 'Hoje' }, { key: 'z', label: 'Com a decisão' }, { key: 'd', label: 'Diferença' }, ...(A2 ? [{ key: 'w', label: 'Mesma disciplina, sem o novo empréstimo' }] : [])] }),
      UI.lineChart({ labels: base.months.map(m => m.ym), series: [{ name: 'Patrimônio — hoje', color: '#94a3b8', values: base.months.map(m => m.net) }, { name: 'Patrimônio — com a decisão', color: '#2563eb', values: alt.months.map(m => m.net) }] }),
      UI.lineChart({ labels: base.months.slice(0, 36).map(m => m.ym), series: [{ name: 'Investimentos — hoje', color: '#94a3b8', values: base.months.slice(0, 36).map(m => m.invest) }, { name: 'Investimentos — com a decisão', color: '#16a34a', values: alt.months.slice(0, 36).map(m => m.invest) }] })], { icon: 'chart' }));
    // ---------- leitura ----------
    const msgs = []; const pct2 = r => (r * 100).toFixed(2).replace('.', ',') + '%';
    if (A1.shortfall) msgs.push(['warn', `Risco alto: com essa decisão o dinheiro acaba em ${U.ymLabel(A1.shortfall)} (nem os investimentos cobrem). Na prática isso levaria a cheque especial ou rotativo, muito mais caros. Considere quitar menos, esperar ou amortizar só parte.`]);
    else if (A1.minInvest < reserve) msgs.push(['warn', `Seus investimentos chegam a ${U.brl(A1.minInvest)} em ${U.ymLabel(A1.minInvestYM)}, abaixo da reserva de emergência (${U.brl(reserve)}). Pouca margem para imprevistos.`]);
    if (c.source === 'invest' && b.weightedRate !== null) {
      if (b.weightedRate > retM) msgs.push(['info', `Os juros que você deixa de pagar (${pct2(b.weightedRate)} a.m.) são maiores que o rendimento esperado dos investimentos (${pct2(retM)} a.m.): quitar economiza com certeza, enquanto o rendimento é incerto.`]);
      else msgs.push(['warn', `O rendimento esperado dos investimentos (${pct2(retM)} a.m.) é maior que os juros da dívida (${pct2(b.weightedRate)} a.m.): manter investido tende a render mais (com risco).`]);
      if (!U.isNum(c.ret)) msgs.push(['warn', 'Defina o rendimento esperado dos investimentos acima: sem ele, a simulação considera 0% e exagera a vantagem de quitar.']);
    }
    if (c.source === 'novo' && b.rate !== null && b.weightedRate !== null) {
      if (b.rate > b.weightedRate + 0.0005) msgs.push(['warn', `Você troca dívida de ${pct2(b.weightedRate)} a.m. por dívida de ${pct2(b.rate)} a.m.: mais cara. O ganho é só de folga no mês.`]);
      else if (b.rate < b.weightedRate - 0.0005) msgs.push(['info', `O novo empréstimo é mais barato que as dívidas quitadas (${pct2(b.rate)} × ${pct2(b.weightedRate)} a.m.): a troca reduz juros.`]);
    }
    if (quit.length && b.weightedRate === null) msgs.push(['warn', 'Há dívida marcada sem taxa cadastrada: não dá para comparar o custo. Peça ao credor a taxa ou o valor de quitação com desconto.']);
    if (NL && !NL.endYM) msgs.push(['warn', 'Com o pagamento escolhido, o novo empréstimo ainda não termina no horizonte simulado.']);
    if (A2) { const g = A1.final - A2.final; msgs.push([g >= 0 ? 'info' : 'warn', g >= 0 ? `Mesmo comparando com a mesma disciplina, o novo empréstimo deixa ${U.brl(g)} a mais.` : `O benefício vem da disciplina, não do empréstimo: usando a mesma sobra direto nas dívidas atuais, você termina com ${U.brl(-g)} a mais.`]); }
    const dNet = A1.final - A0.final; msgs.push([dNet >= 0 ? 'info' : 'warn', `No horizonte, a decisão ${dNet >= 0 ? 'aumenta' : 'reduz'} o patrimônio em ${U.brl(Math.abs(dNet))}${A1.net(d2) - A0.net(d2) >= 0 ? '' : `, e até ${U.ymLabel(d2)} reduz em ${U.brl(A0.net(d2) - A1.net(d2))}`}.`]);
    root.appendChild(card('Leitura', msgs.map(([t, m]) => note(m, t)), { icon: 'info' }));
    root.appendChild(formula(null, ['Tudo roda sobre uma cópia dos dados; nada é gravado.', '"Esperar": até o mês escolhido tudo segue igual; no mês, o valor sai do caixa/investimentos e a dívida termina (ou continua menor, se for amortização).', 'Custo do novo empréstimo = taxa que iguala o valor recebido às parcelas (Price), com IOF/tarifas embutidos.', 'Quitar um consignado remove o desconto dele do contracheque.', 'Patrimônio = caixa + investimentos + previdência + bens − saldo das dívidas.', MF.w`Cenário da medicina: ${sc}. Demais premissas iguais às Projeções, exceto as alteradas no item "Premissas desta simulação".`]));
  };
})();
