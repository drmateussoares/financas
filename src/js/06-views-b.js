/* =====================================================================
 * TELAS (2/3): Dívidas e consórcios, Cartões, Investimentos, Cripto
 * ===================================================================== */
(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, icon, btn, card, kpi, money, table, note, formula, prov } = UI;
  const S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o), V = MF.views;
  const { editRow, delRow, catOpts, SCOPE } = MF.viewHelpers;
  const ui = MF.uiState;
  const KIND = [['consignado', 'Consignado'], ['financiamento', 'Financiamento'], ['emprestimo', 'Empréstimo pessoal'], ['equipamento', 'Equipamento/profissional'], ['terceiro', 'Compromisso de terceiro']];

  /* ============================== DÍVIDAS ============================ */
  V.dividas = root => {
    const s = S(); const cur = U.ymNow(); const B = E.balances(s);
    const mineD = E.myDebts(s), own = mineD.filter(d => !d.thirdParty && d.active !== false);
    const futInt = U.sum(own, d => { const pv = E.debtPV(d), n = E.debtNominal(d); return pv !== null && n !== null ? n - pv : 0; });
    const payroll = U.sum(own.filter(d => d.payroll && E.debtActive(d, cur)), d => d.payment), out = U.sum(mineD.filter(d => !d.payroll && E.debtActive(d, U.addM(cur, 1))), d => d.payment);
    root.appendChild(h('div', { class: 'kpis' },
      kpi('Saldo devedor (melhor estimativa)', money(B.debt), { tone: 'red', sub: 'VP à taxa contratual, saldo informado ou soma nominal' }),
      kpi('Parcelas em folha', money(payroll), { tone: 'amber', sub: 'já descontadas do salário' }),
      kpi('Parcelas pagas do caixa (próx. mês)', money(out), { tone: 'red', sub: 'só a sua parte, quando a dívida é dividida' }),
      kpi('Juros futuros embutidos', money(futInt), { tone: 'red', sub: 'só dívidas com taxa conhecida' }),
      kpi('Consórcios (parcelas/mês)', money(U.sum(E.myCons(s), c => c.payment)), { tone: 'amber', sub: `crédito não contemplado ${U.brlShort(U.sum(E.myCons(s), c => c.credit))} (fora do patrimônio)` })));
    const rows = s.debts;
    root.appendChild(card('Empréstimos e financiamentos', table({
      rows, onEdit: editRow('debts', 'Dívida'), onDelete: delRow('debts', 'Dívida'), rowClass: r => r.thirdParty ? 'third' : '',
      columns: [{ key: 'name', label: 'Dívida', editable: true }, { key: 'kind', label: 'Tipo', type: 'select', options: KIND, editable: true }, { key: 'payroll', label: 'Em folha', type: 'bool', editable: true },
      { key: 'payment', label: 'Parcela (cheia)', type: 'money', editable: true }, { key: 'myPct', label: 'Minha parte %', type: 'pct', editable: true, get: r => U.isNum(r.myPct) ? r.myPct : 100, size: 4 }, { key: 'dueDay', label: 'Dia', type: 'day', editable: true, size: 3 }, { key: 'nextDue', label: 'Próx. vencimento', type: 'date', editable: true },
      { key: 'remaining', label: 'Parcelas restantes', type: 'int', editable: true, size: 4 }, { key: 'end', label: 'Última parcela', get: r => E.debtEndYM(r), fmt: r => h('span', null, U.ymLabel(E.debtEndYM(r)), r.endEstimated ? UI.badge('estimada', 'b-est') : null) },
      { key: 'rateMonthlyPct', label: 'Juros % a.m.', type: 'pct', editable: true, size: 5 }, { key: 'cetAnnualPct', label: 'CET % a.a.', type: 'pct', editable: true, size: 5 },
      { key: 'balance', label: 'Saldo informado', type: 'money', editable: true }, { key: 'balanceDate', label: 'Data do saldo', type: 'date', editable: true },
      { key: 'pv', label: 'VP estimado hoje', type: 'money', get: r => E.debtPV(r) }, { key: 'nom', label: 'Soma nominal restante', type: 'money', get: r => E.debtNominal(r) },
      { key: 'payoffQuote', label: 'Cotação de quitação (banco)', type: 'money', editable: true }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) || '' }],
    }), { icon: 'bank', actions: btn('Nova dívida', async () => {
      const v = await UI.form('Nova dívida', [{ key: 'name', label: 'Nome', required: true, full: true }, { key: 'kind', label: 'Tipo', type: 'select', options: KIND }, { key: 'payroll', label: 'Descontada em folha', type: 'bool' }, { key: 'payment', label: 'Parcela', type: 'money', required: true }, { key: 'dueDay', label: 'Dia de vencimento', type: 'day' }, { key: 'nextDue', label: 'Próximo vencimento (não pago)', type: 'date', required: true }, { key: 'remaining', label: 'Parcelas restantes (incluindo a próxima)', type: 'int', required: true }, { key: 'rateMonthlyPct', label: 'Juros % a.m.', type: 'pct' }, { key: 'cetAnnualPct', label: 'CET % a.a.', type: 'pct' }, { key: 'balance', label: 'Saldo devedor informado', type: 'money' }, { key: 'balanceDate', label: 'Data do saldo', type: 'date' }, { key: 'thirdParty', label: 'É compromisso de terceiro (fora do meu passivo)', type: 'bool' }], { kind: 'emprestimo', nextDue: U.dateOf(U.addM(U.ymNow(), 1), 10) });
      if (v) M('Dívida criada: ' + v.name, st => st.debts.push({ id: U.uid(), ...v, endYM: null, system: 'price', prov: 'inf' }));
    }, 'sm primary', 'plus') }));
    for (const d of s.debts.filter(x => x.notes)) root.appendChild(note(`${d.name}: ${d.notes}`, d.thirdParty ? 'warn' : 'info'));
    root.appendChild(formula('Saldo devedor: três números diferentes', ['Saldo informado: o que o banco mostrou numa data (fica desatualizado a cada parcela paga).', 'VP estimado hoje = parcela × [1 − (1+i)^−n] ÷ i, com i = juros mensais do contrato e n = parcelas restantes. É uma estimativa do saldo a valor presente; a quitação real do banco usa juros pro rata dia.', 'Soma nominal = parcela × parcelas restantes. NÃO é saldo devedor (inclui juros futuros). Quando falta a taxa, só esta soma existe — e nenhuma economia de juros é calculada como certa.', '"Última parcela" = mês do próximo vencimento + (restantes − 1). Se você editar "Última parcela" diretamente no contrato, ajuste "Parcelas restantes".']));
    // simulador
    const known = s.debts.filter(d => E.debtRate(d) !== null && E.debtPV(d) !== null);
    if (!ui.debtSel || !known.find(d => d.id === ui.debtSel)) ui.debtSel = known[0] && known[0].id;
    const d = known.find(x => x.id === ui.debtSel);
    if (d) {
      const i = E.debtRate(d), n = E.debtRemainingFrom(d, cur), pv = U.isNum(d.payoffQuote) ? d.payoffQuote : E.debtPV(d);
      ui.extra = ui.extra ?? 10000; ui.sys = ui.sys || 'price';
      const res = h('div'); const tbl = h('div');
      const run = () => {
        UI.clear(res); UI.clear(tbl);
        const pp = E.prepay(pv, i, n, d.payment, ui.extra || 0);
        const ret = S().assumptions.investReturnPct; const cet = E.debtCET(d);
        UI.put(res, pp.quitacao ? note(`Com ${U.brl(ui.extra)} a dívida é quitada. Juros futuros evitados ≈ ${U.brl(pp.economia)}.`, 'info') : h('div', { class: 'kpis' },
          kpi('Reduzir PRAZO', h('span', null, money(pp.prazo.economia), h('small', null, ' de economia')), { tone: 'green', sub: `${pp.prazo.novasParcelas} ${pp.prazo.novasParcelas === 1 ? 'parcela restante' : 'parcelas restantes'} (${pp.prazo.mesesEconomizados} ${pp.prazo.mesesEconomizados === 1 ? 'mês' : 'meses'} a menos) · termina ${U.ymLabel(U.addM(U.ymOf(d.nextDue), pp.prazo.novasParcelas - 1))}` }),
          kpi('Reduzir PARCELA', h('span', null, money(pp.parcela.economia), h('small', null, ' de economia')), { tone: 'blue', sub: `nova parcela ${U.brl(pp.parcela.novaParcela)} (−${U.brl(pp.parcela.reducaoMensal)}/mês) · mesmo prazo` }),
          kpi('Amortizar "rende" (garantido)', h('span', null, `${U.numMax(cet, 2)}% a.a.`), { tone: 'amber', sub: U.isNum(ret) ? `é o juro que você deixa de pagar. Seus investimentos (premissa): ${U.numMax(ret, 2)}% a.a. bruto → ${cet > ret ? 'amortizar ganha, sem risco' : 'manter investido tende a render mais (com risco)'}` : 'é o juro (custo efetivo) que você deixa de pagar. Compare com o rendimento dos seus investimentos — defina em Projeções' })));
        const sched = ui.sys === 'sac' ? E.sac(pv, i, n) : E.price(pv, i, n);
        UI.put(tbl, h('p', { class: 'muted' }, `${ui.sys === 'sac' ? 'SAC' : 'Price'} a partir de ${U.brl(pv)} (${U.isNum(d.payoffQuote) ? 'cotação do banco' : 'VP estimado'}), ${U.numMax(i * 100, 4)}% a.m., ${n} parcelas. Total de juros: ${U.brl(sched.totalJuros)}.`),
          table({ rows: sched.rows.map(r => ({ ...r, ym: U.addM(U.ymOf(d.nextDue) > cur ? U.ymOf(d.nextDue) : cur, r.k - 1) })), compact: true, search: false, columns: [{ key: 'k', label: 'Nº', type: 'int' }, { key: 'ym', label: 'Mês', type: 'ym' }, { key: 'parcela', label: 'Parcela', type: 'money', sum: true }, { key: 'juros', label: 'Juros', type: 'money', sum: true }, { key: 'amort', label: 'Amortização', type: 'money', sum: true }, { key: 'saldo', label: 'Saldo', type: 'money' }] }));
      };
      root.appendChild(card('Simulador: amortização extra e tabela de amortização', [
        h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Dívida'), UI.input('select', ui.debtSel, v => { ui.debtSel = v; MF.app.render(); }, { options: known.map(x => [x.id, x.name]) })),
          h('label', { class: 'fld' }, h('span', null, 'Amortização extra hoje (R$)'), UI.input('money', ui.extra, v => { ui.extra = v || 0; run(); })),
          h('label', { class: 'fld' }, h('span', null, 'Tabela'), UI.input('select', ui.sys, v => { ui.sys = v; run(); }, { options: [['price', 'Price (parcela fixa)'], ['sac', 'SAC (amortização fixa)']] }))),
        res, h('details', { class: 'amort' }, h('summary', null, 'Ver tabela de amortização'), tbl),
        formula(null, ['Reduzir prazo: mantém a parcela e recalcula n\' = −ln(1 − VP\'·i/PMT) ÷ ln(1+i), com VP\' = VP − extra.', 'Reduzir parcela: mantém o prazo e recalcula PMT\' = VP\'·i ÷ [1 − (1+i)^−n].', 'Economia = (parcelas originais somadas) − (extra + parcelas novas somadas). O banco calcula com juros diários e pode cobrar IOF/tarifas: peça a simulação oficial antes de decidir.', 'Os contratos do BB são prefixados no sistema Price; a tabela SAC é apenas comparativa.'])], { icon: 'chart' }));
      run();
    }
    // avalanche x bola de neve
    ui.snowExtra = ui.snowExtra ?? 2000;
    const plan = h('div');
    const runPlan = () => {
      UI.clear(plan);
      const ds = s.debts.filter(x => !x.thirdParty);
      const av = E.payoffPlan(ds, ui.snowExtra || 0, 'avalanche'), sn = E.payoffPlan(ds, ui.snowExtra || 0, 'snowball'), fx = E.payoffPlan(ds, ui.snowExtra || 0, 'fluxo'), base = E.payoffPlan(ds, 0, 'avalanche');
      const excl = ds.filter(x => E.debtRate(x) === null);
      UI.put(plan, h('div', { class: 'kpis' }, kpi('Só as parcelas (sem extra)', money(base.totalJuros), { sub: 'juros totais pagando só as parcelas normais' }), kpi('Avalanche (maior taxa primeiro)', money(av.totalJuros), { tone: 'green', sub: `economiza ${U.brl(base.totalJuros - av.totalJuros)}` }), kpi('Bola de neve (menor saldo primeiro)', money(sn.totalJuros), { tone: 'blue', sub: `economiza ${U.brl(base.totalJuros - sn.totalJuros)}` }), kpi('Maior liberação de caixa primeiro', money(fx.totalJuros), { tone: 'amber', sub: `economiza ${U.brl(base.totalJuros - fx.totalJuros)} · prioriza parcela ÷ saldo` })),
        table({ rows: av.debts.map(x => ({ ...x, sn: (sn.debts.find(y => y.id === x.id) || {}).paidOffYM, fx: (fx.debts.find(y => y.id === x.id) || {}).paidOffYM, base: (base.debts.find(y => y.id === x.id) || {}).paidOffYM })), search: false, columns: [{ key: 'name', label: 'Dívida' }, { key: 'base', label: 'Quitação sem extra', type: 'ym' }, { key: 'paidOffYM', label: 'Avalanche', type: 'ym' }, { key: 'sn', label: 'Bola de neve', type: 'ym' }, { key: 'fx', label: 'Liberação de caixa', type: 'ym' }] }),
        excl.length ? note('Fora da simulação por falta de taxa de juros: ' + excl.map(x => x.name).join(', ') + '. Informe taxa/CET para incluí-las.', 'warn') : null);
      // plano mês a mês: quanto do extra vai para cada dívida
      if ((ui.snowExtra || 0) > 0) {
        ui.planM = ui.planM || 'avalanche'; const P = { avalanche: av, snowball: sn, fluxo: fx }[ui.planM];
        const cols = P.debts.filter(d => P.schedule.some(m => m.extra[d.id] > 0.005));
        const rows = P.schedule.filter(m => m.extraTotal > 0.005).map(m => ({ ym: m.ym, total: m.extraTotal, ...Object.fromEntries(cols.map(d => [d.id, m.extra[d.id] || null])), done: m.paidOff.map(id => (P.debts.find(d => d.id === id) || {}).name).join(', ') }));
        UI.put(plan, h('h4', { class: 'form-sec' }, 'Plano mês a mês: quanto do extra vai para cada dívida'),
          UI.tabs([['avalanche', 'Avalanche'], ['snowball', 'Bola de neve'], ['fluxo', 'Liberação de caixa']], ui.planM, k => { ui.planM = k; runPlan(); }),
          table({ rows, search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, ...cols.map(d => ({ key: d.id, label: d.name, type: 'money' })), { key: 'total', label: 'Extra no mês', type: 'money' }, { key: 'done', label: 'Quitada neste mês' }] }),
          note('Como usar: além das parcelas normais, peça ao banco a amortização (ou quitação) da dívida indicada, no valor da linha do mês. Quando uma dívida acaba, a parcela dela passa a engordar o extra — por isso o valor cresce. O extra precisa caber no seu mês: confira em Liquidez e no Simulador de decisões.'));
      }
    };
    root.appendChild(card('Qual dívida pagar primeiro?', [h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Valor extra por mês para dívidas'), UI.input('money', ui.snowExtra, v => { ui.snowExtra = v || 0; runPlan(); }))), plan,
      formula(null, ['Avalanche: todo valor extra vai para a dívida com maior taxa; minimiza juros. Bola de neve: vai para a de menor saldo; quita contas mais rápido (motivação).', 'Quando uma dívida termina, a parcela dela passa a reforçar o valor extra.', 'Saldo inicial = VP estimado. Simulação — a quitação real depende das condições do banco.'])], { icon: 'target' }));
    runPlan();
    // consórcios
    root.appendChild(card('Consórcios', table({
      rows: s.consortia, onEdit: editRow('consortia', 'Consórcio'), onDelete: delRow('consortia', 'Consórcio'),
      columns: [{ key: 'name', label: 'Cota', editable: true }, { key: 'group', label: 'Grupo', editable: true, size: 7 }, { key: 'credit', label: 'Crédito', type: 'money', editable: true }, { key: 'payment', label: 'Parcela', type: 'money', editable: true },
      { key: 'paid', label: 'Pagas', type: 'int', editable: true, size: 4 }, { key: 'total', label: 'Total', type: 'int', editable: true, size: 4 }, { key: 'prog', label: 'Progresso', fmt: r => r.total ? U.pct(r.paid / r.total) : '—' },
      { key: 'nextDue', label: 'Próx. vencimento', type: 'date', editable: true }, { key: 'remaining', label: 'Restantes', type: 'int', editable: true, size: 4 }, { key: 'end', label: 'Fim estimado', get: r => E.consEndYM(r), type: 'ym' },
      { key: 'contemplated', label: 'Contemplada', type: 'bool', editable: true }, { key: 'adminFeePct', label: 'Taxa adm. %', type: 'pct', editable: true, size: 5 }, { key: 'adjIndex', label: 'Índice reajuste', editable: true, size: 6 }, { key: 'nextAssembly', label: 'Próx. assembleia', type: 'date', editable: true }],
    }), { icon: 'building', actions: [btn('Reajuste anual %', async () => { const v = await UI.form('Reajuste dos consórcios', [{ key: 'p', label: 'Reajuste anual estimado (%)', type: 'pct' }], { p: s.assumptions.consorcioAdjPct }); if (v) M('Reajuste consórcios', st => { st.assumptions.consorcioAdjPct = v.p; }); }, 'sm ghost'), btn('Cota', () => M('Consórcio criado', st => st.consortia.push({ id: U.uid(), name: 'Nova cota', credit: null, payment: 0, total: null, paid: 0, remaining: null, dueDay: 10, nextDue: null, contemplated: false })), 'sm ghost', 'plus')] }));
    root.appendChild(note('Cartas de consórcio não contempladas não são dinheiro disponível nem patrimônio. Ao ser contemplado, registre aqui (lance, uso da carta) e cadastre o bem em Patrimônio.', 'warn'));
  };

  /* ============================== CARTÕES ============================ */
  V.cartoes = root => {
    const s = S(); const cur = U.ymNow(), nx = U.addM(cur, 1);
    const lim = U.sum(s.cards, c => c.limit || 0), used = U.sum(s.cards, c => c.used || 0);
    root.appendChild(h('div', { class: 'kpis' }, kpi('Limite total', money(lim), { sub: 'limite disponível NÃO é patrimônio' }), kpi('Utilizado', money(used), { tone: used / lim > 0.3 ? 'red' : 'amber', sub: U.pct(lim ? used / lim : 0) + ' do limite' }),
      kpi('Compromisso ' + U.ymLabel(cur), money(E.cardsFor(s, cur).total), { tone: 'red' }), kpi('Compromisso ' + U.ymLabel(nx), money(E.cardsFor(s, nx).total), { tone: 'red' })));
    root.appendChild(h('div', { class: 'cards-grid' }, s.cards.map(c => {
      const f = c.limit ? (c.used || 0) / c.limit : 0; const r = E.cardReconcile(s, c);
      const m = E.cardMonth(s, c, cur), m2 = E.cardMonth(s, c, nx);
      return h('div', { class: 'ccard', style: { '--cc': c.color || '#4f46e5' } },
        h('div', { class: 'cc-top' }, h('b', null, c.name), f > 0.8 ? UI.badge('limite quase no fim', 'b-bad') : f > 0.5 ? UI.badge('uso alto', 'b-est') : null),
        h('div', { class: 'cc-used' }, money(c.used), h('small', null, ' de ', U.brl(c.limit))), UI.progress(f, f > 0.8 ? 'red' : f > 0.5 ? 'amber' : 'green'),
        h('div', { class: 'cc-meta' }, h('span', null, 'Fecha: ', c.closingDay ? 'dia ' + c.closingDay : '?'), h('span', null, 'Vence: ', c.dueDay ? 'dia ' + c.dueDay : '?'), h('span', null, 'Melhor dia de compra: ', c.closingDay ? 'dia ' + (c.closingDay % 31 + 1) : '?')),
        h('div', { class: 'cc-meta' }, h('span', null, U.ymLabel(cur) + ': ', U.brl(m.amount), m.source === 'fatura' ? ' (fatura)' : m.source === 'parcelas' ? ' (parcelas)' : ''), h('span', null, U.ymLabel(nx) + ': ', U.brl(m2.amount))),
        r.diff !== null && Math.abs(r.diff) > 1 ? h('small', { class: 'neg' }, `Divergência: utilizado − compromissos registrados = ${U.brl(r.diff)}`) : h('small', { class: 'pos' }, 'Limite utilizado conciliado com os compromissos ✓'),
        c.notes ? h('small', { class: 'muted' }, c.notes) : null);
    })));
    root.appendChild(card('Cartões', table({ rows: s.cards, search: false, onEdit: editRow('cards', 'Cartão'), onDelete: delRow('cards', 'Cartão'),
      columns: [{ key: 'name', label: 'Cartão', editable: true }, { key: 'holder', label: 'Titular', type: 'select', editable: true, options: [['pf', 'Pessoal (PF)'], ['pj', 'Empresa (PJ)']], get: r => r.holder || 'pf' }, { key: 'limit', label: 'Limite', type: 'money', editable: true, sum: true }, { key: 'used', label: 'Utilizado', type: 'money', editable: true, sum: true }, { key: 'avail', label: 'Disponível', type: 'money', get: r => (r.limit || 0) - (r.used || 0), sum: true },
      { key: 'closingDay', label: 'Fechamento', type: 'day', editable: true, size: 3 }, { key: 'dueDay', label: 'Vencimento', type: 'day', editable: true, size: 3 }, { key: 'color', label: 'Cor', fmt: r => { const i = h('input', { type: 'color', value: r.color || '#4f46e5', 'aria-label': 'Cor' }); i.addEventListener('change', () => editRow('cards', 'Cartão')(r, 'color', i.value)); return i; } }] }),
      { icon: 'card', actions: btn('Novo cartão', () => M('Cartão criado', st => st.cards.push({ id: U.uid(), name: 'Novo cartão', limit: 0, used: 0, closingDay: null, dueDay: null, color: '#6366f1' })), 'sm ghost', 'plus') }));
    root.appendChild(note('Nunca guarde número completo do cartão, CVV ou senhas aqui. O app só precisa do nome, limite e datas.'));
    // compromissos futuros
    const months = []; for (let k = 0; k < 14; k++) months.push(U.addM(cur, k));
    const series = s.cards.map(c => ({ name: c.name, color: c.color || '#6366f1', values: months.map(ym => E.cardMonth(s, c, ym).amount) })).filter(x => x.values.some(v => v));
    root.appendChild(card('Compromissos já assumidos (faturas e parcelas futuras)', [UI.barChart({ labels: months, xFmt: U.ymLabel, series, stacked: true }),
      table({ rows: months.map(ym => ({ ym, ...Object.fromEntries(s.cards.map(c => [c.id, E.cardMonth(s, c, ym)])) })), search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, ...s.cards.map(c => ({ key: c.id, label: c.name, type: 'money', get: r => r[c.id].amount, fmt: r => h('span', null, money(r[c.id].amount), r[c.id].source === 'fatura' ? h('sup', { title: 'fatura registrada' }, ' F') : null) })), { key: 'tot', label: 'Total', type: 'money', get: r => U.sum(s.cards, c => r[c.id].amount) }] }),
      formula('Como evitamos duplicidade', ['Se existe fatura registrada para o mês, usamos o valor da fatura (F). Senão, somamos as parcelas e recorrências daquele cartão naquele mês.', 'O pagamento da fatura não é lançado como despesa separada; compras feitas no cartão são registradas uma única vez (aqui).', 'A parcela nº n informada numa competência gera automaticamente as seguintes até a última (n = total), encerrando na competência certa.'])], { icon: 'chart' }));
    const items = [...s.cardItems].sort((a, b) => E.itemLastYM(a) < E.itemLastYM(b) ? -1 : 1);
    root.appendChild(card('Parcelamentos e recorrências', table({
      rows: items, onEdit: editRow('cardItems', 'Parcela'), onDelete: delRow('cardItems', 'Parcelamento'), rowClass: r => E.itemLastYM(r) < cur ? 'done' : '',
      columns: [{ key: 'cardId', label: 'Cartão', type: 'select', options: () => s.cards.map(c => [c.id, c.name]), editable: true }, { key: 'desc', label: 'Compra', editable: true }, { key: 'amount', label: 'Parcela', type: 'money', editable: true },
      { key: 'n', label: 'Parcela nº', type: 'int', editable: r => !r.recurring, size: 3 }, { key: 'total', label: 'de', type: 'int', editable: r => !r.recurring, size: 3 }, { key: 'ym', label: 'na fatura de', type: 'ym', editable: true },
      { key: 'now', label: 'Hoje', fmt: r => r.recurring ? 'recorrente' : (E.itemInMonth(r, cur) ? `${E.itemNumberAt(r, cur)}/${r.total}` : E.itemLastYM(r) < cur ? 'encerrado' : 'futuro') },
      { key: 'last', label: 'Última', fmt: r => r.recurring ? (r.endYM ? U.ymLabel(r.endYM) : 'sem fim') : U.ymLabel(E.itemLastYM(r)) }, { key: 'left', label: 'A pagar', type: 'money', get: r => r.recurring ? null : r.amount * Math.max(0, U.diffM(cur > r.ym ? cur : r.ym, E.itemLastYM(r)) + 1) },
      { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE, editable: true }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts, editable: true }],
      actions: r => r.recurring || E.itemLastYM(r) <= cur ? null : UI.iconBtn('download', 'Antecipar parcelas restantes', async () => {
        if (!(await UI.confirmBox(`Antecipar as parcelas restantes de "${r.desc}" na fatura de ${U.ymLabel(cur)}? As parcelas futuras deixam de ser projetadas (o valor antecipado, com eventual desconto, deve estar na fatura).`))) return;
        M('Parcelas antecipadas: ' + r.desc, st => { const x = st.cardItems.find(q => q.id === r.id); const k = E.itemNumberAt(x, cur); if (k >= x.n) { x.total = Math.max(x.n, k); x.note = (x.note || '') + ` Antecipado em ${U.fmtDate(U.today())}.`; } });
      }),
    }), { icon: 'card', actions: btn('Compra no cartão', MF.forms.cartao, 'sm primary', 'plus') }));
    root.appendChild(card('Faturas registradas', table({ rows: [...s.cardInvoices].sort((a, b) => a.ym < b.ym ? 1 : -1), onEdit: editRow('cardInvoices', 'Fatura'), onDelete: delRow('cardInvoices', 'Fatura'),
      columns: [{ key: 'cardId', label: 'Cartão', type: 'select', options: () => s.cards.map(c => [c.id, c.name]), editable: true }, { key: 'ym', label: 'Competência', type: 'ym', editable: true }, { key: 'amount', label: 'Valor', type: 'money', editable: true },
      { key: 'status', label: 'Situação', type: 'select', options: [['aberta', 'Aberta'], ['prevista', 'Prevista'], ['paga', 'Paga']], editable: true }, { key: 'dueDate', label: 'Vencimento', type: 'date', editable: true }, { key: 'note', label: 'Obs.', editable: true }] }),
      { icon: 'file', actions: btn('Fatura', async () => { const v = await UI.form('Registrar fatura', [{ key: 'cardId', label: 'Cartão', type: 'select', options: () => s.cards.map(c => [c.id, c.name]), required: true }, { key: 'ym', label: 'Competência (mês do vencimento)', type: 'ym', required: true }, { key: 'amount', label: 'Valor', type: 'money', required: true }, { key: 'dueDate', label: 'Vencimento', type: 'date' }, { key: 'status', label: 'Situação', type: 'select', options: [['aberta', 'Aberta'], ['prevista', 'Prevista'], ['paga', 'Paga']] }], { cardId: s.cards[0] && s.cards[0].id, ym: U.ymNow(), status: 'aberta' }); if (v) M('Fatura registrada', st => st.cardInvoices.push({ id: U.uid(), ...v, prov: 'inf' })); }, 'sm ghost', 'plus') }));
  };

  /* =========================== INVESTIMENTOS ========================= */
  const CLS = E.CLASSES; const CLS_OPTS = Object.entries(CLS);
  const CLS_COL = { rv_br: '#2563eb', rv_global: '#7c3aed', fii: '#0891b2', fundos: '#0d9488', rf_ipca: '#16a34a', rf_pos: '#65a30d', rf_pre: '#ca8a04', previdencia: '#14b8a6', proventos: '#94a3b8', cripto: '#f59e0b' };
  V.investimentos = root => {
    const s = S(); const tot = U.sum(s.investments, E.invValue); const B = E.balances(s);
    const withCost = s.investments.filter(i => E.invCost(i) !== null); const cost = U.sum(withCost, E.invCost), valC = U.sum(withCost, E.invValue);
    root.appendChild(h('div', { class: 'kpis' }, kpi('Total investido (valor atual)', money(tot), { tone: 'blue' }), kpi('Conta investimento + digital XP', money(B.cash), { sub: 'caixa, fora dos investimentos' }),
      kpi('Valor aplicado (onde há preço médio)', money(cost), { sub: `${withCost.length} de ${s.investments.length} ativos` }), kpi('Resultado desses ativos', money(valC - cost), { tone: valC >= cost ? 'green' : 'red', sub: cost ? U.pct(valC / cost - 1) : '—' })));
    const byCls = {}; s.investments.forEach(i => { byCls[i.cls] = (byCls[i.cls] || 0) + E.invValue(i); });
    const keys = Object.keys(CLS).filter(k => byCls[k] || U.isNum(s.allocTargets[k]));
    ui.newMoney = ui.newMoney ?? 0;
    const T = tot + (ui.newMoney || 0);
    const rows = keys.map(k => { const v = byCls[k] || 0, tg = s.allocTargets[k]; return { k, name: CLS[k], v, pct: tot ? v / tot : 0, tg, ideal: U.isNum(tg) ? T * tg / 100 : null, move: U.isNum(tg) ? T * tg / 100 - v : null }; });
    const sumTg = U.sum(rows, r => r.tg || 0);
    root.appendChild(h('div', { class: 'grid2' }, card('Alocação atual', UI.donut(rows.map(r => ({ label: r.name, value: r.v, color: CLS_COL[r.k] })), [U.brlShort(tot), 'investido']), { icon: 'pie' }),
      card('Alocação x meta e rebalanceamento', [table({ rows, search: false, compact: true, onEdit: (r, k, v) => M('Meta de alocação ' + r.name, st => { st.allocTargets[r.k] = v; }), columns: [{ key: 'name', label: 'Classe' }, { key: 'v', label: 'Atual', type: 'money' }, { key: 'pct', label: '%', fmt: r => U.pct(r.pct) }, { key: 'tg', label: 'Meta %', type: 'pct', editable: true, size: 4 }, { key: 'move', label: 'Comprar(+)/vender(−)', type: 'money' }] }),
        h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Dinheiro novo a aportar (opcional)'), UI.input('money', ui.newMoney, v => { ui.newMoney = v || 0; MF.app.render(); }))),
        sumTg && Math.abs(sumTg - 100) > 0.01 ? note(`As metas somam ${U.numMax(sumTg, 2)}% (deveriam somar 100%).`, 'warn') : null,
        note('Sugestão matemática para voltar à meta — não é recomendação. Prefira rebalancear com aportes (evita IR sobre vendas). Confira com seu assessor.')], { icon: 'target', anchor: 'alocacao' })));
    {
      const st0 = s.settings, ms = st0.marketStatus || {}; const b3 = s.investments.filter(i => MF.market.isB3(i.ticker)); const msg = h('small', { class: 'muted' });
      const last = ms.stocksAt ? `última atualização: ${new Date(ms.stocksAt).toLocaleString('pt-BR')}` : 'ainda não atualizado';
      const run = async () => { msg.textContent = 'Buscando cotações na B3…'; try { const r = await MF.market.updateStocks({ manual: true }); msg.textContent = r.msg || `${r.n} de ${r.total} ativos atualizados.` + (r.missingToken ? ' Sem token, só PETR4, VALE3, MGLU3 e ITUB4 são atualizados.' : '') + (r.errs.length ? ' Problemas: ' + r.errs.slice(0, 3).join('; ') : ''); } catch (e) { msg.textContent = 'Sem conexão: ' + e.message; } };
      root.appendChild(card('Cotações automáticas da bolsa (B3)', [
        h('p', null, `${b3.length} ativos da B3 na carteira (ações, FIIs, BDRs, ETFs) · ${last}. Atualiza sozinho uma vez por dia ao abrir o app${st0.stocksIntraday ? ' e a cada 30 min durante o pregão' : ''}.`),
        h('div', { class: 'form-inline' },
          h('label', { class: 'fld' }, h('span', null, 'Token gratuito da brapi.dev'), UI.input('text', st0.brapiToken ? '••••••••' + st0.brapiToken.slice(-4) : '', v => { if (v && !/^•/.test(v)) M('Token de cotações (brapi)', st => { st.settings.brapiToken = String(v).trim(); }); else if (!v) M('Token de cotações removido', st => { st.settings.brapiToken = ''; }); }, { placeholder: 'cole aqui o token' }), h('small', null, 'Crie grátis em brapi.dev (cadastro → token). Fica guardado criptografado no seu cofre.')),
          h('label', { class: 'fld' }, h('span', null, 'Atualização'), UI.input('select', st0.stocksIntraday ? 'intra' : st0.marketAuto === false ? 'manual' : 'dia', v => M('Frequência das cotações', st => { st.settings.marketAuto = v !== 'manual'; st.settings.stocksIntraday = v === 'intra'; }), { options: [['dia', 'Automática, 1 vez por dia'], ['intra', 'A cada 30 min no pregão (gasta mais consultas)'], ['manual', 'Só quando eu pedir']] }))),
        h('div', { class: 'btns' }, btn('Atualizar agora', run, 'sm primary', 'refresh'), msg),
        note('Plano gratuito da brapi: cotações com atraso de cerca de 30 minutos e limite mensal de consultas (1 consulta por ativo). Só o código do ativo é enviado — nenhum dado seu. Bolsas dos EUA e da Europa ficam para uma próxima etapa.')], { icon: 'refresh' }));
    }
    root.appendChild(card('Carteira', table({
      rows: s.investments, onEdit: (r, k, v) => M(`Investimento ${r.ticker || r.name}: ${k}`, st => { const x = st.investments.find(q => q.id === r.id); if (!x) return; x[k] = v; if ((k === 'qty' || k === 'price') && U.isNum(x.qty) && U.isNum(x.price)) x.value = U.r2(x.qty * x.price); if (['value', 'price', 'qty'].includes(k)) x.valueDate = U.today(); }),
      onDelete: delRow('investments', 'Investimento'), placeholder: 'Buscar ativo…',
      columns: [{ key: 'ticker', label: 'Ticker', editable: true, size: 7 }, { key: 'name', label: 'Nome', editable: true }, { key: 'cls', label: 'Classe', type: 'select', options: CLS_OPTS, editable: true },
      { key: 'qty', label: 'Qtd.', type: 'num', editable: true, size: 6 }, { key: 'avgPrice', label: 'Preço médio', type: 'money', editable: true, size: 8 }, { key: 'price', label: 'Cotação', type: 'money', editable: true, size: 8 },
      { key: 'value', label: 'Valor atual', type: 'money', editable: r => !(U.isNum(r.qty) && U.isNum(r.price)), sum: true }, { key: 'invested', label: 'Aplicado', type: 'money', get: r => E.invCost(r), editable: r => !(U.isNum(r.qty) && U.isNum(r.avgPrice)) },
      { key: 'res', label: 'Resultado', fmt: r => { const c = E.invCost(r); if (c === null || !c) return U.isNum(r.gainInformedPct) ? `${U.numMax(r.gainInformedPct, 2)}% (inf.)` : '—'; const g = E.invValue(r) - c; return h('span', { class: g >= 0 ? 'pos' : 'neg' }, `${U.brl(g)} (${U.pct(g / c)})`); } },
      { key: 'share', label: '% carteira', fmt: r => U.pct(tot ? E.invValue(r) / tot : 0) }, { key: 'maturity', label: 'Vencimento', type: 'date', editable: true }],
    }), { icon: 'trend', actions: [btn('Ativo', async () => { const v = await UI.form('Novo investimento', [{ key: 'ticker', label: 'Ticker (se houver)' }, { key: 'name', label: 'Nome', required: true }, { key: 'cls', label: 'Classe', type: 'select', options: CLS_OPTS }, { key: 'qty', label: 'Quantidade', type: 'num' }, { key: 'avgPrice', label: 'Preço médio', type: 'money' }, { key: 'price', label: 'Cotação atual', type: 'money' }, { key: 'value', label: 'Valor atual (se não houver qtd × cotação)', type: 'money' }, { key: 'invested', label: 'Valor aplicado (renda fixa/fundos)', type: 'money' }, { key: 'maturity', label: 'Vencimento', type: 'date' }], { cls: 'rv_br' }); if (!v) return; if (U.isNum(v.qty) && U.isNum(v.price)) v.value = U.r2(v.qty * v.price); M('Investimento adicionado: ' + v.name, st => st.investments.push({ id: U.uid(), ...v, prov: 'inf' })); }, 'sm primary', 'plus'),
      btn('Importar CSV', importCSV, 'sm', 'upload'), btn('Modelo CSV', () => UI.download('modelo-investimentos.csv', U.csv([['ticker', 'nome', 'classe', 'quantidade', 'preco_medio', 'cotacao', 'valor', 'aplicado', 'vencimento'], ['ITUB4', 'Itaú PN', 'rv_br', '100', '30,00', '38,15', '', '', ''], ['', 'Tesouro Selic 2031', 'rf_pos', '', '', '', '11627,17', '11035,09', '01/03/2031']]), 'text/csv'), 'sm ghost', 'download')] }));
    root.appendChild(note('Classes aceitas no CSV: ' + CLS_OPTS.map(([k, l]) => `${k} (${l})`).join(', ') + '. Ativos com o mesmo ticker/nome são atualizados; novos são adicionados. Vendas de investimentos não são renda: o dinheiro vai para o saldo da conta.'));
  };
  async function importCSV() {
    const f = await UI.pickFile('.csv,text/csv,text/plain'); if (!f) return;
    try {
      const rows = U.parseCSV(await f.text()); const head = rows.shift().map(x => U.norm(x).replace(/[^a-z_]/g, ''));
      const col = names => head.findIndex(x => names.includes(x));
      const ix = { t: col(['ticker', 'ativo', 'codigo', 'papel']), n: col(['nome', 'name', 'descricao', 'produto']), c: col(['classe', 'class', 'tipo']), q: col(['quantidade', 'qtd', 'qty']), a: col(['preco_medio', 'precomedio', 'pm', 'avgprice']), p: col(['cotacao', 'preco', 'price', 'ultimo']), v: col(['valor', 'valor_atual', 'saldo', 'saldobruto', 'value']), i: col(['aplicado', 'valor_aplicado', 'investido']), m: col(['vencimento', 'maturity']) };
      if (ix.t < 0 && ix.n < 0) throw new Error('O CSV precisa de uma coluna "ticker" ou "nome".');
      const get = (r, k) => ix[k] >= 0 ? (r[ix[k]] || '').trim() : '';
      let add = 0, upd = 0;
      M('Importação CSV de investimentos (' + f.name + ')', st => {
        for (const r of rows) {
          const t = get(r, 't').toUpperCase(), n = get(r, 'n') || t; if (!t && !n) continue;
          const rec = { ticker: t, name: n, cls: CLS[get(r, 'c')] ? get(r, 'c') : (Object.entries(CLS).find(([, l]) => U.norm(l) === U.norm(get(r, 'c'))) || [])[0] || 'rv_br', qty: U.parseNum(get(r, 'q')), avgPrice: U.parseNum(get(r, 'a')), price: U.parseNum(get(r, 'p')), value: U.parseNum(get(r, 'v')), invested: U.parseNum(get(r, 'i')), maturity: U.parseDateBR(get(r, 'm')) };
          if (U.isNum(rec.qty) && U.isNum(rec.price)) rec.value = U.r2(rec.qty * rec.price);
          const ex = st.investments.find(x => (t && x.ticker === t) || (!t && U.norm(x.name) === U.norm(n)));
          if (ex) { for (const [k, v] of Object.entries(rec)) if (v !== null && v !== '' && v !== undefined) ex[k] = v; upd++; } else { st.investments.push({ id: U.uid(), ...rec, prov: 'inf' }); add++; }
        }
      });
      UI.toast(`CSV importado: ${add} novos, ${upd} atualizados.`);
    } catch (e) { UI.alertBox('Erro no CSV', e.message); }
  }

  /* ============================== CRIPTO ============================= */
  V.cripto = root => {
    const s = S(); const B = E.balances(s); const tot = B.crypto; const allAssets = B.assets;
    root.appendChild(h('div', { class: 'kpis' }, kpi('Valor em reais', money(tot || null), { tone: 'amber', sub: B.cryptoUnknown ? 'há ativos sem cotação em R$' : (s.crypto[0] && s.crypto[0].priceDate ? 'cotação de ' + new Date(s.crypto[0].priceDate).toLocaleString('pt-BR') : '') }),
      kpi('% do patrimônio (ativos)', U.pct(allAssets ? tot / allAssets : 0), { tone: allAssets && tot / allAssets > 0.1 ? 'red' : 'blue', sub: allAssets && tot / allAssets > 0.1 ? 'concentração acima de 10%' : 'abaixo de 10%' }),
      kpi('Dólar (USD→BRL)', s.fx.usdbrl ? 'R$ ' + U.num(s.fx.usdbrl, 4) : '—', { sub: s.fx.source ? `${s.fx.source} · ${new Date(s.fx.date).toLocaleDateString('pt-BR')}` : 'não informado' })));
    const status = h('small', { class: 'muted' });
    const refresh = async () => {
      if (!s.crypto.some(c => c.cgId)) return UI.toast('Informe o ID CoinGecko dos ativos (ex.: bitcoin).', 'err');
      status.textContent = 'Buscando cotações…';
      try { await MF.market.updateCrypto({ manual: true }); UI.toast('Cotações atualizadas.'); }
      catch (e) { status.textContent = 'Sem conexão com a CoinGecko — mantendo o último valor salvo.'; UI.toast('Não foi possível atualizar: ' + e.message, 'err'); }
    };
    root.appendChild(card('Carteira de criptomoedas', [table({
      rows: s.crypto, search: false, stack: true, onEdit: editRow('crypto', 'Cripto'), onDelete: delRow('crypto', 'Cripto'), actions: r => !MF.money.coinOf(r) ? [] : (r.watch || []).length ? [btn('Atualizar carteira', () => MF.money.syncWallet(r.id, true), 'sm ghost', 'refresh'), btn('Desligar', () => MF.money.unwatch(r), 'sm ghost')] : [btn('Atualizar sozinho', () => MF.money.wallet(r), 'sm ghost', 'refresh')],
      columns: [{ key: 'symbol', label: 'Ativo', editable: true, size: 5 }, { key: 'cgId', label: 'ID CoinGecko', editable: true, size: 9 }, { key: 'wallet', label: 'Carteira', editable: true, size: 8 }, { key: 'qty', label: 'Quantidade', type: 'num', editable: true, size: 10 },
      { key: 'avgPriceBRL', label: 'Preço médio (R$)', type: 'money', editable: true }, { key: 'priceBRL', label: 'Cotação (R$)', type: 'money', editable: true }, { key: 'priceUSD', label: 'Cotação (US$)', type: 'num', editable: true, size: 9 },
      { key: 'val', label: 'Valor (R$)', type: 'money', get: r => E.cryptoValueBRL(r, s) }, { key: 'pl', label: 'Lucro/prejuízo', fmt: r => { const v = E.cryptoValueBRL(r, s); if (v === null || !U.isNum(r.avgPriceBRL)) return '—'; const g = v - r.qty * r.avgPriceBRL; return h('span', { class: g >= 0 ? 'pos' : 'neg' }, U.brl(g)); } },
      { key: 'src', label: 'Fonte', fmt: r => (r.watchAt ? `carteira em ${new Date(r.watchAt).toLocaleDateString('pt-BR')} · ` : '') + r.source + (r.priceDate ? ' · ' + new Date(r.priceDate).toLocaleDateString('pt-BR') : '') }],
    }), h('div', { class: 'btns' }, btn('Atualizar cotações (CoinGecko)', refresh, 'sm primary', 'refresh'), status),
    h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Dólar manual (USD→BRL)'), UI.input('num', s.fx.usdbrl, v => M('Câmbio manual', st => { st.fx = { usdbrl: v, date: new Date().toISOString(), source: 'manual' }; })))),
    note('As cotações são atualizadas sozinhas a cada ~10 minutos enquanto o app está aberto (CoinGecko, sem chave, só leitura; não envia seus dados). Sem câmbio informado não convertemos para reais — nenhum câmbio é inventado. Offline, vale o último valor salvo.')],
    { icon: 'bitcoin', actions: [['btc', 'BTC', 'bitcoin', 'Bitcoin'], ['eth', 'ETH', 'ethereum', 'Ethereum']].filter(k => !s.crypto.some(c => MF.money.coinOf(c) === k[0])).map(k => btn(k[3], () => M(`${k[3]} adicionado`, st => st.crypto.push({ id: U.uid(), symbol: k[1], cgId: k[2], qty: 0, avgPriceBRL: null, priceBRL: null, priceUSD: null, wallet: '', source: 'manual' })), 'sm ghost', 'plus')).concat(btn('Outro ativo', () => M('Cripto adicionada', st => st.crypto.push({ id: U.uid(), symbol: 'NOVO', cgId: '', qty: 0, avgPriceBRL: null, priceBRL: null, priceUSD: null, wallet: '', source: 'manual' })), 'sm ghost', 'plus')) }));
    root.appendChild(card('Operações (para apuração de imposto)', table({
      rows: s.cryptoOps, onEdit: editRow('cryptoOps', 'Operação cripto'), onDelete: delRow('cryptoOps', 'Operação cripto'),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'type', label: 'Tipo', type: 'select', options: [['compra', 'Compra'], ['venda', 'Venda'], ['permuta', 'Permuta']], editable: true }, { key: 'symbol', label: 'Ativo', editable: true, size: 5 },
      { key: 'qty', label: 'Quantidade', type: 'num', editable: true, size: 9 }, { key: 'grossBRL', label: 'Valor bruto (R$)', type: 'money', editable: true }, { key: 'feeBRL', label: 'Taxa (R$)', type: 'money', editable: true, size: 7 },
      { key: 'exchange', label: 'Corretora', editable: true, size: 8 }, { key: 'foreign', label: 'Exchange no exterior', type: 'bool', editable: true }, { key: 'note', label: 'Obs.', editable: true }],
    }), { icon: 'file', actions: btn('Operação', () => M('Operação cripto adicionada', st => st.cryptoOps.push({ id: U.uid(), date: U.today(), type: 'compra', symbol: 'BTC', qty: null, grossBRL: null, feeBRL: 0, exchange: '', foreign: false })), 'sm ghost', 'plus') }));
    const tx = E.cryptoTax(s);
    root.appendChild(card('Apuração mensal (simulação)', [table({ rows: tx, search: false, columns: [{ key: 'ym', label: 'Mês', fmt: r => r.ym === 'sem data' ? 'sem data' : U.ymLabel(r.ym) }, { key: 'sales', label: 'Vendas no mês', type: 'money' }, { key: 'gain', label: 'Ganho', fmt: r => r.gainKnown ? U.brl(r.gain) : 'precisa do preço médio' }, { key: 'foreign', label: 'Exterior', type: 'bool' }, { key: 'exempt', label: 'Isento (≤ R$ 35 mil, Brasil)', type: 'bool' }, { key: 'tax', label: 'IR estimado (15%)', type: 'money' }], empty: 'Sem vendas registradas.' }),
      note('Regras vigentes conforme pesquisa em dez/2026 (confira com seu contador): em exchanges no Brasil, vendas totais de até R$ 35 mil no mês são isentas; acima disso, o ganho paga de 15% a 22,5% via DARF até o último dia útil do mês seguinte. A MP 1.303/2025, que acabaria com a isenção, não virou lei. Em exchanges estrangeiras ou carteiras no exterior aplica-se a Lei 14.754/2023 (15% sobre o ganho, apuração anual, sem isenção mensal). Sobre a Binance, verifique com o contador qual regime se aplica. A obrigação de informar operações (IN 1.888 → DeCripto) também deve ser verificada.', 'warn')], { icon: 'file' }));
  };
})();
