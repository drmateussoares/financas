/* =====================================================================
 * MÊS A MÊS — uma "aba" por mês, do próximo mês até o fim do último
 * parcelamento (ou além), com cada entrada, cada parcela e quanto sobra.
 * ===================================================================== */
(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, icon, btn, card, kpi, money, table, note, formula } = UI;
  const S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o);
  const ui = MF.uiState;
  const SCN = [['cons', 'Conservador'], ['real', 'Realista'], ['otim', 'Otimista']];

  /** Último mês com parcela de dívida/cartão (sem consórcios, que vão até 2041). */
  function lastInstallmentYM(s, withCons) {
    let last = U.ymNow();
    for (const d of s.debts) if (d.active !== false) { const e = E.debtEndYM(d); if (e && e > last) last = e; }
    for (const it of s.cardItems) if (!it.recurring) { const e = E.itemLastYM(it); if (e > last) last = e; }
    if (withCons) for (const c of s.consortia) { const e = E.consEndYM(c); if (e && e > last) last = e; }
    return last;
  }

  MF.views.mes = root => {
    const s = S(), A = s.assumptions;
    ui.mesHorizon = ui.mesHorizon || 'dividas';
    ui.mesScenario = ui.mesScenario || A.medScenario || 'real';
    const endYM = ui.mesHorizon === 'aposentadoria' ? (s.profile.retireYM || U.addM(U.ymNow(), 240)) : U.addM(lastInstallmentYM(s, ui.mesHorizon === 'consorcios'), 1);
    const L = E.liquidity(s, U.today(), 40);
    const P = E.projection(s, { scenario: ui.mesScenario, startCash: L.endOfMonth, endYM });
    const months = P.months;
    if (!ui.mesSel || !months.find(m => m.ym === ui.mesSel)) ui.mesSel = months[0] && months[0].ym;
    const idx = months.findIndex(m => m.ym === ui.mesSel);
    const pm = months[idx];

    // ---- controles: premissas rápidas
    const fld = (k, label, type = 'pct') => h('label', { class: 'fld' }, h('span', null, label), UI.input(type, A[k], v => M('Premissa: ' + label, st => { st.assumptions[k] = v; })));
    root.appendChild(card('Premissas desta visão', h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, MF.w('Cenário da medicina')), UI.input('select', ui.mesScenario, v => { ui.mesScenario = v; MF.app.render(); }, { options: SCN })),
      fld('salaryGrowthPct', 'Reajuste salarial (% ao ano)'), fld('medGrowthPct', MF.w('Crescimento medicina (% ao ano)')),
      fld('investReturnPct', 'Rendimento dos investimentos (% ao ano)'), fld('inflationPct', 'Inflação (% ao ano)'),
      h('label', { class: 'fld' }, h('span', null, 'Mostrar até'), UI.input('select', ui.mesHorizon, v => { ui.mesHorizon = v; MF.app.render(); }, { options: [['dividas', 'Fim do último parcelamento'], ['consorcios', 'Fim dos consórcios'], ['aposentadoria', 'Aposentadoria']] }))), { icon: 'settings' }));

    // ---- linha do tempo: um botão por mês, agrupado por ano
    const years = {}; months.forEach(m => (years[m.ym.slice(0, 4)] = years[m.ym.slice(0, 4)] || []).push(m));
    const strip = h('div', { class: 'mstrip' }, MF.passado.strip(s), Object.entries(years).map(([y, ms]) => h('div', { class: 'my' },
      h('div', { class: 'my-h' }, y, h('small', null, ' · sobra no ano ', U.brlShort(U.sum(ms, m => m.result)))),
      h('div', { class: 'my-row' }, ms.map(m => h('button', { type: 'button', class: 'mchip' + (m.ym === ui.mesSel ? ' on' : '') + (m.result >= 0 ? ' pos' : ' neg'), title: `${U.ymLabel(m.ym)}: saldo ${U.brl(m.result)}`, on: { click: () => { ui.mesSel = m.ym; MF.app.render(); } } },
        h('b', null, U.MESES[+m.ym.slice(5) - 1]), h('span', null, U.brlShort(m.result).replace('R$ ', '')), E.milestones(s).some(x => x.freeFrom === m.ym && x.amount >= 1000) ? h('i', { class: 'mk', title: 'Dívida terminou no mês anterior — parcela liberada' }) : null))))));
    root.appendChild(card(`Linha do tempo · ${U.ymLabel(months[0].ym)} a ${U.ymLabel(months[months.length - 1].ym)} (${months.length} meses)`, [strip,
      h('small', { class: 'muted' }, 'Verde = sobra dinheiro no mês; vermelho = falta. O pontinho indica mês em que uma parcela grande foi liberada.')], { icon: 'calendar' }));
    if (!pm) return;

    // ---- detalhe do mês selecionado
    const m = E.monthCalc(s, pm.ym, ui.mesScenario, P.startYM);
    const prev = months[idx - 1];
    const ending = E.milestones(s).filter(x => x.ym === pm.ym);
    const freed = E.milestones(s).filter(x => x.freeFrom === pm.ym);
    root.appendChild(h('div', { class: 'row-between' },
      btn('‹ ' + (prev ? U.ymLabel(prev.ym) : ''), () => { if (prev) { ui.mesSel = prev.ym; MF.app.render(); } }, 'sm ghost'),
      h('h2', { class: 'month-big' }, (t => t[0].toUpperCase() + t.slice(1))(U.ymLong(pm.ym))),
      btn((months[idx + 1] ? U.ymLabel(months[idx + 1].ym) : '') + ' ›', () => { if (months[idx + 1]) { ui.mesSel = months[idx + 1].ym; MF.app.render(); } }, 'sm ghost')));
    if (ending.length || freed.length) root.appendChild(h('div', { class: 'banner info' }, icon('check', 18), h('span', null,
      ending.length ? 'Última parcela neste mês: ' + ending.map(x => `${x.label.replace(/^Fim( parcelamento)?: /, '')} (${U.brl(x.amount)})`).join('; ') + '. ' : '',
      freed.length ? 'Liberado a partir deste mês: ' + freed.map(x => `${x.label.replace(/^Fim( parcelamento)?: /, '')} +${U.brl(x.amount)}/mês`).join('; ') + '.' : '')));
    const d = (v, p) => prev && U.isNum(p) ? ` (${v - p >= 0 ? '+' : '−'}${U.brl(Math.abs(v - p))} vs mês anterior)` : '';
    root.appendChild(h('div', { class: 'kpis' },
      kpi('Entradas', money(pm.inflow), { tone: 'green', sub: d(pm.inflow, prev && prev.inflow) }),
      kpi('Saídas', money(pm.outflow), { tone: 'red', sub: d(pm.outflow, prev && prev.outflow) }),
      kpi('Sobra do mês', money(pm.result), { tone: pm.result >= 0 ? 'green' : 'red', sub: pm.result < 0 ? MF.w`faturamento médico de equilíbrio: ${U.brl(pm.medNeededGross)}` : `${U.pct(pm.inflow ? pm.result / pm.inflow : 0)} das entradas` }),
      kpi(pm.withdraw > 0 ? 'Resgate necessário' : 'Vai para investimentos', money(pm.withdraw > 0 ? pm.withdraw : pm.invested), { tone: pm.withdraw > 0 ? 'red' : 'blue', sub: pm.withdraw > 0 ? 'tirado dos investimentos' : `caixa mantido em ${U.brl(pm.cash)} (reserva)` }),
      kpi('Investimentos acumulados', money(pm.invest), { tone: 'blue', sub: U.isNum(A.investReturnPct) ? `rendendo ${A.investReturnPct}% a.a.` : 'sem rendimento (defina a premissa)' }),
      kpi('Dívidas restantes', money(pm.liab), { tone: 'amber', sub: 'saldo estimado no fim do mês' }),
      kpi('Patrimônio líquido', money(pm.net), { tone: pm.net >= 0 ? 'green' : 'red', sub: U.isNum(A.inflationPct) ? `${U.brl(pm.netReal)} em valores de hoje` : '' })));

    // Entradas
    const inRows = [
      { n: 'Salário bruto', v: m.sal.gross, sub: `reajuste acumulado ${U.pct(m.sal.g - 1)}` },
      { n: '(−) Descontos em folha, sem consignados', v: -(m.sal.deductions - m.sal.loans) },
      { n: '(−) Consignados descontados em folha', v: -m.sal.loans, sub: m.sal.released ? `já liberado: +${U.brl(m.sal.released)}` : '' },
      { n: '= Salário líquido', v: m.sal.net, total: true },
      { n: MF.w`Medicina — faturamento (${m.med.source})`, v: m.med.gross },
      { n: MF.w('(−) Impostos da medicina'), v: -m.med.tax },
      ...(m.med.fee ? [{ n: '(−) Taxas da maquininha', v: -m.med.fee }] : []),
      ...(m.med.partners ? [{ n: '(−) Parte de outras pessoas', v: -m.med.partners }] : []),
      { n: MF.w('= Medicina líquida'), v: m.med.net, total: true },
      ...(m.extras ? [{ n: 'Receitas extraordinárias', v: m.extras }] : []),
      ...(m.bankIn ? [{ n: 'Outras receitas do banco', v: m.bankIn }] : []),
      { n: 'TOTAL DE ENTRADAS', v: m.inflow, total: true },
    ];
    // Saídas: cada item
    const outRows = [];
    m.exp.items.forEach(x => outRows.push({ g: 'Despesas fixas', n: x.e.name, v: x.net, sub: x.partner ? `total ${U.brl(x.gross)} − parte ${s.profile.partnerName || 'parceiro'} ${U.brl(x.partner)}` : '' }));
    m.debts.items.forEach(x => { const left = E.debtRemainingFrom(x.d, pm.ym); outRows.push({ g: 'Dívidas', n: x.d.name, v: x.amount, sub: `faltam ${left} parcela(s), incluindo esta · última em ${U.ymLabel(E.debtEndYM(x.d))}${x.d.endEstimated ? ' (estimada)' : ''}` }); });
    m.cons.items.forEach(x => outRows.push({ g: 'Consórcios', n: x.c.name, v: x.amount, sub: `faltam ${U.diffM(pm.ym, E.consEndYM(x.c)) + 1} parcelas · até ${U.ymLabel(E.consEndYM(x.c))}` }));
    m.cards.by.filter(c => c.amount).forEach(c => outRows.push({ g: 'Cartões', n: c.card.name, v: c.amount, sub: c.source === 'fatura' ? 'fatura registrada' : c.items.map(it => `${it.desc}${it.recurring ? '' : ' ' + E.itemNumberAt(it, pm.ym) + '/' + it.total}`).join(' · ') }));
    if (m.variable) outRows.push({ g: 'Variáveis', n: 'Gastos avulsos (orçamento)', v: m.variable, sub: 'compras novas no cartão/Pix' });
    const payroll = s.debts.filter(x => x.payroll && E.debtActive(x, pm.ym));
    root.appendChild(h('div', { class: 'grid2' },
      card('Entradas', table({ rows: inRows, search: false, compact: true, rowClass: r => r.total ? 'total' : '', columns: [{ key: 'n', label: 'Item', fmt: r => h('span', null, r.n, r.sub ? h('small', { class: 'muted' }, ' · ' + r.sub) : null) }, { key: 'v', label: 'Valor', type: 'money' }] }), { icon: 'income' }),
      card('Saídas', [table({ rows: outRows, search: false, compact: true, columns: [{ key: 'g', label: 'Grupo' }, { key: 'n', label: 'Item', fmt: r => h('span', null, r.n, r.sub ? h('small', { class: 'muted d-block' }, r.sub) : null) }, { key: 'v', label: 'Valor', type: 'money', sum: true }] }),
        payroll.length ? h('small', { class: 'muted' }, 'Descontados em folha (já fora do salário líquido): ' + payroll.map(x => `${x.name} ${U.brl(x.payment)} — faltam ${E.debtRemainingFrom(x, pm.ym)}, até ${U.ymLabel(E.debtEndYM(x))}`).join(' · ')) : null], { icon: 'expense' })));

    // visão geral do horizonte
    const ms = E.milestones(s).filter(x => x.amount >= 2000 && x.freeFrom <= endYM).map(x => ({ at: x.freeFrom, label: '' }));
    root.appendChild(card('Quanto sobra por mês e quanto acumula', [
      UI.barChart({ labels: months.map(x => x.ym), xFmt: U.ymLabel, series: [{ name: 'Sobra do mês', color: '#2563eb', values: months.map(x => x.result) }] }),
      UI.lineChart({ labels: months.map(x => x.ym), markers: ms, series: [{ name: 'Investimentos acumulados', color: '#16a34a', values: months.map(x => x.invest) }, { name: 'Dívidas restantes', color: '#dc2626', values: months.map(x => x.liab) }, { name: 'Patrimônio líquido', color: '#b08d57', values: months.map(x => x.net), dash: '5 4' }] }),
      formula(null, [`Começa em ${U.ymLabel(P.startYM)} com o saldo previsto para o fim deste mês (${U.brl(L.endOfMonth)}) e os investimentos atuais. O mês corrente fica em Painel e Fluxo de caixa.`,
        MF.w`Salário: rubricas reajustadas ${A.salaryGrowthPct ?? 0}% a cada janeiro; consignados somem da folha no mês seguinte à última parcela. Medicina: cenário ${SCN.find(x => x[0] === ui.mesScenario)[1].toLowerCase()} crescendo ${A.medGrowthPct ?? 0}% ao ano (meses com lançamentos usam os lançamentos).`,
        `Sobra positiva: mantém ${U.brl(A.emergencyTarget || 0)} de reserva em caixa e investe o resto. Sobra negativa: usa o caixa e depois resgata investimentos.`,
        'Despesas fixas reajustam pela inflação/premissas a cada janeiro; parcelas de dívidas são fixas e somem na data final. Simulação, não garantia.'])], { icon: 'chart' }));
  };
})();
