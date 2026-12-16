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
   * cfg: { source:'novo'|'invest', pv, n, pmt, firstYM, quit:[{id,value}], extraMode:'nenhum'|'fixo'|'sobra', extra, extraFromYM }
   * Retorna { state, startCash, newLoan, rate, payoffTotal, freed, weightedRate }.
   */
  function build(s, cfg, baseCash) {
    const st = U.clone(s); const quit = (cfg.quit || []).filter(q => U.isNum(q.value) && q.value > 0);
    let payoffTotal = 0, freed = 0, wr = 0, wsum = 0;
    for (const q of quit) {
      const d = st.debts.find(x => x.id === q.id); if (!d) continue;
      payoffTotal += q.value; freed += d.payment || 0;
      const r = E.debtRate(d); if (r !== null) { wr += r * q.value; wsum += q.value; }
      st.debts = st.debts.filter(x => x.id !== q.id);
      if (d.payroll) for (const ps of st.payslips) if (ps.items) ps.items = ps.items.filter(i => i.debtId !== q.id);
    }
    let startCash = baseCash - payoffTotal, newLoan = null, rate = null;
    if (cfg.source === 'novo' && cfg.pv > 0 && cfg.n > 0 && cfg.pmt > 0) {
      rate = E.rateFromPayment(cfg.pv, cfg.pmt, cfg.n);
      startCash += cfg.pv;
      newLoan = { bal: cfg.pv, i: rate || 0, pmt: cfg.pmt, startYM: cfg.firstYM || U.addM(U.ymNow(), 1), extra: cfg.extraMode === 'fixo' ? (cfg.extra || 0) : 0, extraFromYM: cfg.extraFromYM || null, sweep: cfg.extraMode === 'sobra' };
    }
    return { state: st, startCash, newLoan, rate, payoffTotal: U.r2(payoffTotal), freed: U.r2(freed), weightedRate: wsum ? wr / wsum : null };
  }
  function summarize(p) {
    const y = yr => p.months.filter(m => m.ym.startsWith(yr));
    const at = ym => (p.months.find(m => m.ym === ym) || p.final);
    let struct = null; for (let i = p.months.length - 1; i >= 0; i--) { if (p.months[i].result - (p.months[i].nlPay || 0) >= 0) struct = p.months[i].ym; else break; }
    const firstY = p.months[0].ym.slice(0, 4);
    return { deficitY1: U.sum(y(firstY), m => Math.min(0, m.result - (m.nlPay || 0))), minInvest: Math.min(...p.months.map(m => m.invest)), minInvestYM: p.months.reduce((a, m) => m.invest < a.invest ? m : a, p.months[0]).ym,
      net: ym => at(ym).net, final: p.final.net, struct, shortfall: p.firstShortfall, firstY };
  }
  return { payoffValue, build, summarize };
})();

(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, SIM = MF.sim, { h, btn, card, kpi, money, table, note, formula } = UI;
  const S = () => MF.session.state, ui = MF.uiState;
  const pct = r => r === null || r === undefined ? '—' : (r * 100).toFixed(2).replace('.', ',') + '% a.m. (' + ((Math.pow(1 + r, 12) - 1) * 100).toFixed(1).replace('.', ',') + '% a.a.)';
  MF.views.simulador = root => {
    const s = S(); const c = ui.sim = ui.sim || { source: 'novo', pv: null, n: null, pmt: null, firstYM: U.addM(U.ymNow(), 1), sel: {}, val: {}, extraMode: 'nenhum', extra: null, extraFromYM: null };
    const debts = s.debts.filter(d => d.active !== false && !d.thirdParty);
    const L = E.liquidity(s, U.today(), 40); const endYM = U.addM(MF.freedom.horizon(s), 12);
    const sc = s.assumptions.medScenario || 'real';
    const rerender = () => MF.app.render();
    const fld = (label, el, sub) => h('label', { class: 'fld' }, h('span', null, label), el, sub ? h('small', { class: 'muted' }, sub) : null);
    // ---------- entradas ----------
    root.appendChild(card('1. De onde vem o dinheiro', [
      UI.tabs([['novo', 'Novo empréstimo'], ['invest', 'Meus investimentos/caixa']], c.source, k => { c.source = k; rerender(); }),
      c.source === 'novo' ? h('div', { class: 'form-inline' },
        fld('Valor que cai na conta', UI.input('money', c.pv, v => { c.pv = v; rerender(); })), fld('Nº de parcelas', UI.input('int', c.n, v => { c.n = v; rerender(); })),
        fld('Valor da parcela', UI.input('money', c.pmt, v => { c.pmt = v; rerender(); })), fld('1ª parcela em', UI.input('ym', c.firstYM, v => { c.firstYM = v; rerender(); })))
        : note('O valor das quitações sai do caixa; o que faltar é resgatado dos investimentos (na simulação).')], { icon: 'bank' }));
    const rows = debts.map(d => { const pv = SIM.payoffValue(d); if (!U.isNum(c.val[d.id])) c.val[d.id] = pv.v; return { id: d.id, sel: !!c.sel[d.id], name: d.name, rate: E.debtRate(d), payment: d.payment, end: E.debtEndYM(d), value: c.val[d.id], src: pv.src, payroll: d.payroll }; });
    root.appendChild(card('2. O que quitar', [table({ rows, search: false, compact: true, onEdit: (r, k, v) => { if (k === 'sel') c.sel[r.id] = v; if (k === 'value') c.val[r.id] = v; rerender(); },
      columns: [{ key: 'sel', label: 'Quitar', type: 'bool', editable: true }, { key: 'name', label: 'Dívida' }, { key: 'rate', label: 'Juros', fmt: r => r.rate === null ? 'não informado' : (r.rate * 100).toFixed(2).replace('.', ',') + '% a.m.' }, { key: 'payment', label: 'Parcela', type: 'money' }, { key: 'end', label: 'Termina', type: 'ym' }, { key: 'value', label: 'Valor para quitar', type: 'money', editable: true }, { key: 'src', label: 'Origem do valor' }] }),
      note('Confirme o valor de quitação com o banco antes de decidir; a estimativa usa a taxa cadastrada.')], { icon: 'card' }));
    if (c.source === 'novo') root.appendChild(card('3. Como pagar o novo empréstimo', [
      UI.tabs([['nenhum', 'Só a parcela'], ['fixo', 'Parcela + valor extra fixo'], ['sobra', 'Parcela + tudo o que sobrar']], c.extraMode, k => { c.extraMode = k; rerender(); }),
      c.extraMode !== 'nenhum' ? h('div', { class: 'form-inline' }, c.extraMode === 'fixo' ? fld('Extra por mês', UI.input('money', c.extra, v => { c.extra = v; rerender(); })) : null,
        fld('A partir de', UI.input('ym', c.extraFromYM || c.firstYM, v => { c.extraFromYM = v; rerender(); }), c.extraMode === 'sobra' ? 'o que passar da reserva de emergência vai para amortizar' : null)) : null,
      note('Amortizar antes reduz os juros proporcionalmente (direito do consumidor). A simulação considera amortização no próprio mês.')], { icon: 'target' }));
    // ---------- cálculo ----------
    const base = E.projection(s, { scenario: sc, startCash: L.endOfMonth, endYM });
    const cfg = { ...c, quit: rows.filter(r => r.sel).map(r => ({ id: r.id, value: r.value })) };
    const ready = cfg.quit.length || (c.source === 'novo' && c.pv && c.n && c.pmt);
    if (!ready) { root.appendChild(note('Preencha o empréstimo e/ou marque o que quitar para ver o resultado.')); return; }
    const b = SIM.build(s, cfg, L.endOfMonth);
    const alt = E.projection(b.state, { scenario: sc, startCash: b.startCash, endYM, newLoan: b.newLoan });
    const A0 = SIM.summarize(base), A1 = SIM.summarize(alt); const NL = alt.newLoan;
    // comparação honesta: a mesma disciplina de amortização, mas nas próprias dívidas (sem o novo empréstimo)
    let A2 = null, P2 = null;
    const qd = cfg.quit.map(q => s.debts.find(d => d.id === q.id)).filter(Boolean);
    if (c.source === 'novo' && c.extraMode !== 'nenhum' && qd.length && qd.every(d => E.debtRate(d) !== null)) {
      const n = Math.max(...qd.map(d => E.debtRemainingFrom(d, c.firstYM || U.addM(U.ymNow(), 1)) || 0));
      const b2 = SIM.build(s, { ...cfg, pv: b.payoffTotal, pmt: b.freed, n, firstYM: c.firstYM }, L.endOfMonth);
      P2 = E.projection(b2.state, { scenario: sc, startCash: b2.startCash, endYM, newLoan: b2.newLoan }); A2 = SIM.summarize(P2);
    }
    const leftover = (c.source === 'novo' ? c.pv || 0 : 0) - b.payoffTotal;
    const ny = String(+A0.firstY + 1), d28 = `${ny}-12`, d30 = `${+A0.firstY + 3}-12`;
    const diff = (a, z) => { const v = z - a; return (v >= 0 ? '+' : '−') + U.brl(Math.abs(v)); };
    root.appendChild(card('Resultado', [
      h('div', { class: 'kpis' },
        c.source === 'novo' ? kpi('Custo do novo empréstimo', b.rate === null ? '—' : (b.rate * 100).toFixed(2).replace('.', ',') + '% a.m.', { tone: 'amber', sub: `${pct(b.rate)} · total ${U.brl((c.pmt || 0) * (c.n || 0))}` }) : null,
        kpi('Juros das dívidas quitadas', b.weightedRate === null ? '—' : (b.weightedRate * 100).toFixed(2).replace('.', ',') + '% a.m.', { tone: 'blue', sub: `média ponderada · quitação ${U.brl(b.payoffTotal)}` }),
        kpi('Folga na parcela mensal', money(b.freed - (c.source === 'novo' ? c.pmt || 0 : 0)), { tone: b.freed - (c.pmt || 0) >= 0 ? 'green' : 'red', sub: `libera ${U.brl(b.freed)} · ${c.source === 'novo' ? 'nova parcela ' + U.brl(c.pmt) : 'sem nova parcela'}` }),
        c.source === 'novo' ? kpi(leftover >= 0 ? 'Sobra (troco) no caixa' : 'Falta (sai do caixa)', money(Math.abs(leftover)), { tone: leftover >= 0 ? 'green' : 'red' }) : null),
      table({ rows: [
        { k: `Déficit somado de ${A0.firstY}`, a: U.brl(A0.deficitY1), z: U.brl(A1.deficitY1), d: diff(A0.deficitY1, A1.deficitY1), w: A2 && U.brl(A2.deficitY1) },
        { k: 'Menor saldo de investimentos', a: `${U.brl(A0.minInvest)} (${U.ymLabel(A0.minInvestYM)})`, z: `${U.brl(A1.minInvest)} (${U.ymLabel(A1.minInvestYM)})`, d: diff(A0.minInvest, A1.minInvest), w: A2 && U.brl(A2.minInvest) },
        { k: 'Mês sai do vermelho de vez', a: A0.struct ? U.ymLabel(A0.struct) : 'não atinge', z: A1.struct ? U.ymLabel(A1.struct) : 'não atinge', d: '' },
        { k: 'Falta de dinheiro (nem investimentos cobrem)', a: A0.shortfall ? U.ymLabel(A0.shortfall) : 'não', z: A1.shortfall ? U.ymLabel(A1.shortfall) : 'não', d: '' },
        { k: `Patrimônio em ${U.ymLabel(d28)}`, a: U.brl(A0.net(d28)), z: U.brl(A1.net(d28)), d: diff(A0.net(d28), A1.net(d28)), w: A2 && U.brl(A2.net(d28)) },
        { k: `Patrimônio em ${U.ymLabel(d30)}`, a: U.brl(A0.net(d30)), z: U.brl(A1.net(d30)), d: diff(A0.net(d30), A1.net(d30)), w: A2 && U.brl(A2.net(d30)) },
        { k: `Patrimônio em ${U.ymLabel(endYM)}`, a: U.brl(A0.final), z: U.brl(A1.final), d: diff(A0.final, A1.final), w: A2 && U.brl(A2.final) },
        ...(NL ? [{ k: 'Novo empréstimo termina em', a: '—', z: NL.endYM ? U.ymLabel(NL.endYM) : 'depois de ' + U.ymLabel(endYM), d: '', w: P2 && P2.newLoan ? 'dívidas atuais quitadas em ' + (P2.newLoan.endYM ? U.ymLabel(P2.newLoan.endYM) : '—') : null }, { k: 'Juros pagos (a partir de agora)', a: '—', z: U.brl(NL.interest), d: NL.extraPaid ? `amortizações extras: ${U.brl(NL.extraPaid)}` : '', w: P2 && P2.newLoan ? U.brl(P2.newLoan.interest) : null }] : [])],
        search: false, compact: true, columns: [{ key: 'k', label: '' }, { key: 'a', label: 'Hoje' }, { key: 'z', label: 'Com a decisão' }, { key: 'd', label: 'Diferença' }, ...(A2 ? [{ key: 'w', label: 'Mesma disciplina, sem o novo empréstimo' }] : [])] }),
      UI.lineChart({ labels: base.months.map(m => m.ym), series: [{ name: 'Patrimônio — hoje', color: '#94a3b8', values: base.months.map(m => m.net) }, { name: 'Patrimônio — com a decisão', color: '#2563eb', values: alt.months.map(m => m.net) }] })], { icon: 'chart' }));
    // ---------- leitura ----------
    const msgs = [];
    if (c.source === 'novo' && b.rate !== null && b.weightedRate !== null) {
      if (b.rate > b.weightedRate + 0.0005) msgs.push(['warn', `Você troca dívida de ${(b.weightedRate * 100).toFixed(2).replace('.', ',')}% a.m. por dívida de ${(b.rate * 100).toFixed(2).replace('.', ',')}% a.m.: mais cara. O ganho é só de folga no mês; o custo aparece no patrimônio.`]);
      else if (b.rate < b.weightedRate - 0.0005) msgs.push(['info', `O novo empréstimo é mais barato que as dívidas quitadas (${(b.rate * 100).toFixed(2).replace('.', ',')}% × ${(b.weightedRate * 100).toFixed(2).replace('.', ',')}% a.m.): a troca reduz juros.`]);
      else msgs.push(['info', 'O custo do novo empréstimo é praticamente igual ao das dívidas quitadas.']);
    }
    if (c.source === 'novo' && b.weightedRate === null && cfg.quit.length) msgs.push(['warn', 'As dívidas marcadas não têm taxa cadastrada: não dá para comparar o custo. Peça ao credor a taxa ou o valor de quitação com desconto.']);
    if (c.source === 'novo' && (c.n || 0) > 0 && NL && !NL.endYM) msgs.push(['warn', 'Com o pagamento escolhido, o novo empréstimo ainda não termina no horizonte simulado.']);
    if (A2) { const g = A1.final - A2.final; msgs.push([g >= 0 ? 'info' : 'warn', g >= 0 ? `Com a mesma disciplina, o novo empréstimo ainda deixa ${U.brl(g)} a mais de patrimônio do que amortizar as dívidas atuais.` : `Atenção: o benefício vem da disciplina de amortizar, não do empréstimo. Usando a mesma sobra direto nas dívidas atuais, você termina com ${U.brl(-g)} a mais. O novo empréstimo só compra folga no caixa: ${U.brl(A0.deficitY1 - A1.deficitY1 > 0 ? 0 : A1.deficitY1 - A0.deficitY1)} a menos de déficit em ${A0.firstY}.`]); }
    const dNet = A1.final - A0.final; msgs.push([dNet >= 0 ? 'info' : 'warn', `No horizonte, a decisão ${dNet >= 0 ? 'aumenta' : 'reduz'} o patrimônio em ${U.brl(Math.abs(dNet))}.`]);
    root.appendChild(card('Leitura', msgs.map(([t, m]) => note(m, t)), { icon: 'info' }));
    root.appendChild(formula(null, ['Tudo roda sobre uma cópia dos dados; nada é gravado.', 'Custo do novo empréstimo = taxa que iguala o valor recebido às parcelas (Price), já incluindo IOF/tarifas embutidos.', 'Quitar um consignado remove o desconto dele do contracheque; o troco entra no caixa e a falta sai do caixa/investimentos.', 'Patrimônio = caixa + investimentos + previdência + bens − saldo das dívidas (inclui o novo empréstimo).', `Cenário da medicina: ${sc}. Mesmas premissas das Projeções.`]));
  };
})();
