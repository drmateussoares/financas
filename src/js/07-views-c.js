/* =====================================================================
 * TELAS (3/3): Projeções, Metas, Patrimônio, Relatórios, Conferência,
 * Configurações
 * ===================================================================== */
(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, icon, btn, card, kpi, money, table, note, formula, prov } = UI;
  const S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o), V = MF.views;
  const { editRow, delRow, partner } = MF.viewHelpers;
  const ui = MF.uiState;
  const SC = { cons: ['Conservador', '#dc2626'], real: ['Realista', '#2563eb'], otim: ['Otimista', '#16a34a'] };

  /* ============================ PROJEÇÕES ============================ */
  function startCash(s) { const L = E.liquidity(s, U.today(), 40); return L.endOfMonth; }
  V.projecoes = root => {
    const s = S(), A = s.assumptions; const sc0 = startCash(s);
    const set = (k, label) => v => {
      if (k === 'rvReturnPct' && U.isNum(v) && (v < 0 || v > 100)) { UI.toast('Use um valor entre 0% e 100% ao ano.', 'err'); MF.app.render(); return; }
      M('Premissa: ' + label, st => { st.assumptions[k] = v; if (k === 'rvReturnPct') MF.market.applyAuto(st); });
    };
    const fld = (k, label, type = 'pct', help) => h('label', { class: 'fld' }, h('span', null, label), UI.input(type, A[k], set(k, label)), help ? h('small', null, help) : null);
    // indicadores do Brasil (Banco Central) e rendimento esperado da carteira
    const mac = s.settings.macro || {}; const er = MF.market.expectedReturn(s); const mmsg = h('small', { class: 'muted' });
    const autoSet = (k, label) => v => M('Premissa: ' + label, st => { st.assumptions[k] = v; st.assumptions[k.replace('Pct', 'Auto')] = false; });
    const afld = (k, label, autoKey, autoTxt) => h('label', { class: 'fld' }, h('span', null, label), UI.input('pct', A[k], autoSet(k, label)),
      h('small', null, A[autoKey] === false ? h('span', null, 'definido por você · ', h('a', { href: '#', on: { click: e => { e.preventDefault(); M('Premissa automática: ' + label, st => { st.assumptions[autoKey] = true; MF.market.applyAuto(st); }); } } }, 'voltar ao automático')) : autoTxt));
    root.appendChild(card('Indicadores do Brasil', [
      h('div', { class: 'kpis' }, kpi('Inflação (IPCA 12 meses)', U.isNum(mac.ipca12) ? U.numMax(mac.ipca12, 2) + '%' : '—', { sub: mac.ipca12Date ? 'referência ' + mac.ipca12Date : 'não buscado' }),
        kpi('CDI (ao ano)', U.isNum(mac.cdi) ? U.numMax(mac.cdi, 2) + '%' : '—', { sub: mac.cdiDate ? 'em ' + mac.cdiDate : '' }), kpi('Selic (meta)', U.isNum(mac.selic) ? U.numMax(mac.selic, 2) + '%' : '—', { sub: mac.selicDate ? 'em ' + mac.selicDate : '' }),
        kpi('Rendimento esperado da carteira', U.isNum(er.pct) ? U.numMax(er.pct, 2) + '% a.a.' : '—', { tone: 'blue', sub: er.needRV ? 'informe abaixo o rendimento esperado da renda variável' : 'bruto · renda fixa ≈ CDI, renda variável = sua premissa' })),
      h('div', { class: 'btns' }, btn('Atualizar agora (Banco Central)', async () => { mmsg.textContent = 'Buscando…'; try { const r = await MF.market.updateMacro({ manual: true }); mmsg.textContent = r.ok ? `${r.ok} indicadores atualizados.` : 'O Banco Central não respondeu. Tente mais tarde ou digite os valores.'; } catch (e) { mmsg.textContent = 'Sem conexão: ' + e.message; } }, 'sm', 'refresh'), mmsg),
      note(`Atualizados automaticamente toda semana${mac.at ? ' (último: ' + new Date(mac.at).toLocaleDateString('pt-BR') + ')' : ''}. Inflação passada e CDI atual não garantem o futuro — são o ponto de partida mais razoável. Fonte: Banco Central (SGS).`)], { icon: 'chart' }));
    root.appendChild(card('Premissas', h('div', { class: 'form-inline' },
      afld('inflationPct', 'Inflação anual (%)', 'inflationAuto', 'automático: IPCA dos últimos 12 meses'),
      afld('investReturnPct', 'Rentabilidade investimentos (% a.a., bruta)', 'investReturnAuto', U.isNum(A.investReturnPct) ? 'automático: média ponderada da sua carteira' : 'não definida → 0% (informe a renda variável)'),
      fld('rvReturnPct', 'Rendimento esperado da renda variável (% a.a.)', 'pct', 'ações, FIIs, BDRs — padrão 8% (mínimo esperado); ajuste de 0 a 100%'),
      afld('cashReturnPct', 'Rendimento do caixa (% a.a.)', 'cashReturnAuto', 'automático: CDI'), fld('salaryGrowthPct', 'Reajuste salarial (% a.a.)'), fld('medGrowthPct', 'Crescimento da renda profissional (% a.a.)', 'pct', 'consultório, autônomo, empresa'),
      fld('rentAdjPct', 'Reajuste aluguel/condomínio (% a.a.)', 'pct', 'vazio = inflação'), fld('profCostGrowthPct', 'Crescimento custos profissionais (%)', 'pct', 'vazio = inflação'),
      fld('consorcioAdjPct', 'Reajuste consórcios (% a.a.)'), fld('vehicleDepreciationPct', 'Depreciação veículos (% a.a.)'), fld('emergencyTarget', 'Reserva mínima em caixa (R$)', 'money'),
      h('label', { class: 'fld' }, h('span', null, 'Horizonte (aposentadoria)'), UI.input('ym', s.profile.retireYM, v => M('Horizonte', st => { st.profile.retireYM = v; })))), { icon: 'settings', anchor: 'premissas' }));
    const runs = Object.fromEntries(Object.keys(SC).map(k => [k, E.projection(s, { scenario: k, startCash: sc0 })]));
    const R = runs[A.medScenario] || runs.real;
    const yrs = R.months.filter((m, i) => i % 12 === 0 || i === R.months.length - 1);
    const ms = E.milestones(s).filter(x => x.amount >= 2000).map(x => ({ at: x.freeFrom, label: '' }));
    root.appendChild(h('div', { class: 'kpis' }, ...Object.entries(runs).map(([k, r]) => kpi(`${SC[k][0]} · ${U.brlShort(s.assumptions.medScenarios[k] ?? (k === 'real' ? s.medBaseline.monthlyGross : null))}/mês`, money(r.final ? r.final.net : null), {
      tone: k === 'cons' ? 'red' : k === 'otim' ? 'green' : 'blue',
      sub: `patrimônio em ${U.ymLabel(r.endYM)}; começa a sobrar em ${r.firstSurplus ? U.ymLabel(r.firstSurplus) : 'não ocorre'} · resgates ${U.brlShort(r.totalWithdraw)}${r.firstShortfall ? ' · FALTA CAIXA em ' + U.ymLabel(r.firstShortfall) : ''}`,
    }))));
    root.appendChild(card(MF.w('Patrimônio líquido projetado — três cenários de renda médica'), UI.lineChart({ labels: yrs.map(m => m.ym), markers: [], series: [...Object.entries(runs).map(([k, r]) => ({ name: SC[k][0], color: SC[k][1], values: r.months.filter((m, i) => i % 12 === 0 || i === r.months.length - 1).map(m => m.net) })), { name: 'Realista (real, sem inflação)', color: '#93c5fd', dash: '6 4', values: runs.real.months.filter((m, i) => i % 12 === 0 || i === runs.real.months.length - 1).map(m => m.netReal) }] }), { icon: 'chart' }));
    const first = R.months.slice(0, 72);
    root.appendChild(card(MF.w('Saldo mensal e faturamento médico de equilíbrio — próximos 6 anos'), UI.lineChart({ labels: first.map(m => m.ym), markers: ms, series: [
      ...Object.entries(runs).map(([k, r]) => ({ name: 'Saldo do mês · ' + SC[k][0], color: SC[k][1], values: r.months.slice(0, 72).map(m => m.result) })),
      { name: MF.w('Faturamento médico mínimo (bruto)'), color: '#f59e0b', dash: '5 4', values: first.map(m => m.medNeededGross) }] }), { icon: 'chart', actions: formula(null, ['Linhas verticais: meses em que dívidas/parcelamentos acima de R$ 2 mil terminam (liberação começa no mês seguinte à última parcela).', MF.w('Faturamento mínimo = (saídas − salário líquido − extras) ÷ (1 − alíquota da medicina): quanto precisa faturar para o mês fechar no zero.')]) }));
    // tabela anual + mensal
    const years = {}; for (const m of R.months) { const y = m.ym.slice(0, 4); (years[y] = years[y] || []).push(m); }
    const yrows = Object.entries(years).map(([y, ms2]) => ({ y, inflow: U.sum(ms2, m => m.inflow), outflow: U.sum(ms2, m => m.outflow), result: U.sum(ms2, m => m.result), withdraw: U.sum(ms2, m => m.withdraw), invested: U.sum(ms2, m => m.invested), net: ms2[ms2.length - 1].net, netReal: ms2[ms2.length - 1].netReal, cash: ms2[ms2.length - 1].cash, invest: ms2[ms2.length - 1].invest }));
    ui.projYear = ui.projYear || Object.keys(years)[0];
    root.appendChild(card(`Fluxo de caixa ano a ano · cenário ${SC[R.scenario][0]}`, [
      table({ rows: yrows, search: false, compact: true, rowClass: r => r.y === ui.projYear ? 'sel' : '', columns: [{ key: 'y', label: 'Ano', fmt: r => h('button', { type: 'button', class: 'linkish', on: { click: () => { ui.projYear = r.y; MF.app.render(); } } }, r.y) }, { key: 'inflow', label: 'Entradas', type: 'money' }, { key: 'outflow', label: 'Saídas', type: 'money' }, { key: 'result', label: 'Saldo', type: 'money' }, { key: 'invested', label: 'Capacidade de investir', type: 'money' }, { key: 'withdraw', label: 'Resgates necessários', type: 'money' }, { key: 'cash', label: 'Caixa (dez)', type: 'money' }, { key: 'invest', label: 'Investimentos (dez)', type: 'money' }, { key: 'net', label: 'PL nominal', type: 'money' }, { key: 'netReal', label: 'PL real', type: 'money' }] }),
      h('h4', null, 'Mês a mês — ' + ui.projYear),
      table({ rows: years[ui.projYear] || [], search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'salary', label: 'Salário líq.', type: 'money' }, { key: 'medNet', label: MF.w('Medicina líq.'), type: 'money' }, { key: 'extras', label: 'Extras', type: 'money' }, { key: 'expenses', label: 'Fixas líq.', type: 'money' }, { key: 'debts', label: 'Dívidas', type: 'money' }, { key: 'consortia', label: 'Consórcios', type: 'money' }, { key: 'cards', label: 'Cartões', type: 'money' }, { key: 'variable', label: 'Variáveis', type: 'money' }, { key: 'result', label: 'Saldo', type: 'money' }, { key: 'medNeededGross', label: MF.w('Medicina mínima'), type: 'money' }, { key: 'withdraw', label: 'Resgate', type: 'money' }, { key: 'net', label: 'PL', type: 'money' }] })],
      { icon: 'file', actions: btn('CSV completo', () => UI.download(`projecao-${R.scenario}-${U.today()}.csv`, U.csv([['Mês', 'Salário líquido', 'Consignados em folha', 'Liberado de folha', MF.w('Medicina bruta'), MF.w('Medicina líquida'), 'Extras', 'Despesas fixas líquidas', `Parte ${partner()}`, 'Dívidas', 'Consórcios', 'Cartões', 'Variáveis', 'Entradas', 'Saídas', 'Saldo', MF.w('Medicina mínima (bruta)'), 'Caixa', 'Investimentos', 'Previdência', 'Passivos', 'PL nominal', 'PL real', 'Resgate', 'Investido'], ...R.months.map(m => [U.ymLabel(m.ym), m.salary, m.loansPayroll, m.released, m.medGross, m.medNet, m.extras, m.expenses, m.partner, m.debts, m.consortia, m.cards, m.variable, m.inflow, m.outflow, m.result, m.medNeededGross, m.cash, m.invest, m.funp, m.liab, m.net, m.netReal, m.withdraw, m.invested].map(v => typeof v === 'number' ? U.num(v) : v))]), 'text/csv'), 'sm ghost', 'download') }));
    root.appendChild(formula('Como a projeção funciona', [
      `Começa em ${U.ymLabel(R.startYM)} com o saldo previsto para o fim deste mês no calendário de liquidez (${U.brl(sc0)}) e os investimentos atuais.`,
      MF.w('Cada mês: salário líquido projetado (com reajuste e liberação dos consignados) + medicina do cenário após impostos + extras − despesas fixas líquidas da parte do(a) parceiro(a) − parcelas fora da folha − consórcios − compromissos dos cartões − orçamento variável.'),
      `Se sobrar: o caixa vai até a reserva mínima (${U.brl(A.emergencyTarget)}) e o excedente é investido. Se faltar: usa o caixa e depois resgata investimentos ("resgates necessários"). Se acabar tudo, aparece "falta caixa".`,
      'Investimentos rendem a premissa (bruta, sem IR); previdência recebe contribuição + rentabilidade. Dívidas com taxa são amortizadas pela Price; sem taxa, entra a soma nominal restante como passivo. Consórcios e o consignado de terceiro não entram no passivo.',
      'PL real = PL nominal ÷ (1 + inflação)^tempo. Sem inflação definida, real = nominal.']));
  };

  /* ============================== METAS ============================== */
  V.metas = root => {
    const s = S(), A = s.assumptions, B = E.balances(s); const r = E.monthlyRate(A.investReturnPct);
    const ess = (() => { const m = E.monthCalc(s, U.addM(U.ymNow(), 1)); return m.exp.net + m.debts.total + m.cons.total; })();
    root.appendChild(card('Reserva de emergência', [h('div', { class: 'kpis' }, kpi('Despesas essenciais/mês', money(ess), { sub: 'fixas líquidas + parcelas + consórcios' }), ...[3, 6, 9, 12].map(n => kpi(`${n} meses`, money(ess * n), { tone: B.cash >= ess * n ? 'green' : 'amber', sub: B.cash >= ess * n ? 'coberto' : `faltam ${U.brl(ess * n - B.cash)}` }))),
      h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Meta atual de reserva (R$)'), UI.input('money', A.emergencyTarget, v => M('Meta reserva', st => { st.assumptions.emergencyTarget = v; const g = st.goals.find(x => x.kind === 'reserva'); if (g) g.target = v; }))),
        h('label', { class: 'fld' }, h('span', null, 'Meses desejados'), UI.input('select', String(A.emergencyMonths), v => M('Meses de reserva', st => { st.assumptions.emergencyMonths = Number(v); }), { options: [['3', '3 meses'], ['6', '6 meses'], ['9', '9 meses'], ['12', '12 meses']] })),
        btn(`Usar ${A.emergencyMonths} meses (${U.brl(ess * A.emergencyMonths)}) como meta`, () => M('Meta de reserva por meses', st => { st.assumptions.emergencyTarget = U.r2(ess * A.emergencyMonths); const g = st.goals.find(x => x.kind === 'reserva'); if (g) g.target = st.assumptions.emergencyTarget; }), 'sm')),
      note('Previdência e investimentos de risco não contam como reserva.')], { icon: 'target' }));
    const pmt = (fv, pv, n) => { if (n <= 0) return null; if (!r) return (fv - pv) / n; return (fv - pv * Math.pow(1 + r, n)) * r / (Math.pow(1 + r, n) - 1); };
    root.appendChild(card('Metas', table({
      rows: s.goals, onEdit: editRow('goals', 'Meta'), onDelete: delRow('goals', 'Meta'),
      columns: [{ key: 'name', label: 'Meta', editable: true }, { key: 'target', label: 'Valor alvo', type: 'money', editable: true }, { key: 'current', label: 'Já tenho', type: 'money', editable: r => !r.linkAccounts, get: r => r.linkAccounts ? B.cash : r.current },
      { key: 'deadline', label: 'Prazo', type: 'date', editable: true }, { key: 'prog', label: 'Progresso', fmt: r => { const c = r.linkAccounts ? B.cash : r.current || 0; return U.isNum(r.target) && r.target ? h('div', { class: 'mini-prog' }, UI.progress(c / r.target, c >= r.target ? 'green' : 'blue'), U.pct(Math.min(1, c / r.target))) : '—'; } },
      { key: 'pmt', label: 'Aporte mensal necessário', fmt: r => { if (!U.isNum(r.target) || !r.deadline) return '—'; const n = U.diffM(U.ymNow(), U.ymOf(r.deadline)); const v = pmt(r.target, r.linkAccounts ? B.cash : r.current || 0, n); return v === null ? 'prazo vencido' : v <= 0 ? 'já atingível' : U.brl(v); } }],
    }), { icon: 'target', actions: btn('Nova meta', async () => { const v = await UI.form('Nova meta', [{ key: 'name', label: 'Meta', required: true, full: true }, { key: 'target', label: 'Valor alvo', type: 'money' }, { key: 'current', label: 'Já tenho', type: 'money' }, { key: 'deadline', label: 'Prazo', type: 'date' }]); if (v) M('Meta criada: ' + v.name, st => st.goals.push({ id: U.uid(), kind: 'outra', ...v })); }, 'sm primary', 'plus') }));
    root.appendChild(UI.formula('Como calculamos o aporte necessário', [`Aporte necessário = (Alvo − Atual·(1+r)^n)·r ÷ ((1+r)^n − 1), com r mensal equivalente a ${U.isNum(A.investReturnPct) ? A.investReturnPct + '% a.a.' : '0% (defina a rentabilidade em Projeções)'}. Sem prazo ou alvo, não há cálculo.`]));
    // juros compostos
    const cs = ui.comp = ui.comp || { pv: 0, pmt: 2000, rate: U.isNum(A.investReturnPct) ? A.investReturnPct : 10, years: 10 };
    const out = h('div');
    const runC = () => {
      UI.clear(out); const rm = E.monthlyRate(cs.rate); const n = Math.round(cs.years * 12); const lab = [], tot = [], ap = []; let v = cs.pv;
      for (let k = 0; k <= n; k++) { if (k) v = v * (1 + rm) + cs.pmt; if (k % 12 === 0 || k === n) { lab.push(U.addM(U.ymNow(), k)); tot.push(v); ap.push(cs.pv + cs.pmt * k); } }
      UI.put(out, h('div', { class: 'kpis' }, kpi('Valor final', money(v), { tone: 'green' }), kpi('Total aportado', money(cs.pv + cs.pmt * n)), kpi('Juros ganhos', money(v - cs.pv - cs.pmt * n), { tone: 'blue' })),
        UI.lineChart({ labels: lab, series: [{ name: 'Saldo', color: '#16a34a', values: tot }, { name: 'Aportes', color: '#94a3b8', values: ap, dash: '5 4' }], area: true }));
    };
    const cf = (k, l, t = 'money') => h('label', { class: 'fld' }, h('span', null, l), UI.input(t, cs[k], x => { cs[k] = x || 0; runC(); }));
    root.appendChild(card('Simulador de juros compostos', [h('div', { class: 'form-inline' }, cf('pv', 'Valor inicial'), cf('pmt', 'Aporte mensal'), cf('rate', 'Rentabilidade (% a.a.)', 'pct'), cf('years', 'Anos', 'num')), out, note('VF = VP·(1+i)^n + PMT·[(1+i)^n − 1]/i. Simulação sem impostos, taxas e inflação.')], { icon: 'chart' }));
    runC();
    // onde alocar
    const net = U.isNum(A.investReturnPct) ? A.investReturnPct * 0.85 : null;
    const ds = E.myDebts(s).filter(d => !d.thirdParty && E.debtActive(d, U.addM(U.ymNow(), 1)) || (!d.thirdParty && E.debtActive(d, U.ymNow()))).map(d => ({ name: d.name, cet: E.debtCET(d), pv: E.debtPV(d) })).sort((a, b) => (b.cet || -1) - (a.cet || -1));
    const steps = [];
    if (U.isNum(A.emergencyTarget) && B.bank < A.emergencyTarget) steps.push(`1º Completar a reserva em conta: faltam ${U.brl(A.emergencyTarget - B.bank)} no banco (a conta investimento ajuda, mas depende de liquidação).`);
    ds.forEach(d => { if (d.cet === null) steps.push(`${d.name}: sem taxa/CET informados — não é possível comparar com segurança.`); else if (net === null) steps.push(`${d.name}: CET ${U.numMax(d.cet, 2)}% a.a. — defina a rentabilidade esperada para comparar.`); else steps.push(`${d.name}: CET ${U.numMax(d.cet, 2)}% a.a. ${d.cet > net ? `> rendimento líquido esperado ${U.numMax(net, 2)}% → amortizar tende a ser melhor (retorno "garantido" = juros evitados)` : `< rendimento líquido esperado ${U.numMax(net, 2)}% → investir tende a render mais, com risco`}.`); });
    steps.push('Depois: aportar conforme as metas de alocação (Investimentos), priorizando classes abaixo da meta.');
    root.appendChild(card('Onde alocar o saldo livre? (simulação)', [h('ol', { class: 'steps' }, steps.map(t => h('li', null, t))), note('Comparação usa o CET (custo total) de cada dívida e a rentabilidade esperada × 0,85 (≈ IR de 15% no longo prazo). Não é recomendação de investimento; confira com seu assessor e, para questões tributárias, com seu contador. Perfil informado: longo prazo, tolera volatilidade.', 'warn')], { icon: 'info' }));
  };

  /* =========================== PATRIMÔNIO ============================ */
  V.patrimonio = root => {
    const s = S(), B = E.balances(s);
    root.appendChild(h('div', { class: 'kpis' }, kpi('Ativos', money(B.assets), { tone: 'blue' }), kpi('Passivos', money(B.liabilities), { tone: 'red', sub: `dívidas ${U.brlShort(B.debt)} · cartões ${U.brlShort(B.cardsOpen)}` }), kpi('Patrimônio líquido', money(B.net), { tone: B.net >= 0 ? 'green' : 'red' })));
    if (!(s.accounts.some(E.isPJ) || s.cards.some(E.isPJ))) root.appendChild(card('Empresa (PJ)', [h('p', null, 'Tem empresa (CNPJ)? Adicione as contas dela: o saldo fica à parte do seu patrimônio pessoal e os gastos entram como "Profissional".'), h('div', { class: 'btns' }, btn('Adicionar conta da empresa', () => MF.pj.wizard(), 'sm', 'plus'))], { icon: 'building' }));
    if (s.accounts.some(E.isPJ) || s.cards.some(E.isPJ)) root.appendChild(card('Empresa (PJ)', [
      h('p', null, `Caixa da empresa: ${U.brl(B.pjCash)}${B.pjCardsOpen ? ` · cartões da empresa em uso: ${U.brl(B.pjCardsOpen)}` : ''}. ` + (B.pjIncluded ? 'Está somado ao seu patrimônio e às suas contas.' : 'Fica à parte: o dinheiro da empresa só vira seu quando sai como pró-labore ou lucro distribuído.')),
      h('label', { class: 'chk' }, UI.input('bool', !!s.settings.pjInNetWorth, v => M(v ? 'Patrimônio: somar a empresa (PJ)' : 'Patrimônio: empresa (PJ) à parte', x => { x.settings.pjInNetWorth = !!v; })), h('span', null, 'Somar o caixa e os cartões da empresa ao meu patrimônio e às minhas contas')),
      h('small', { class: 'muted' }, 'Os gastos das contas e cartões da empresa entram como "Profissional" e nunca somam nos seus gastos pessoais do mês.'),
      ...MF.pj.sameName(s).filter(g => E.isPJ(g.keep.a) || E.isPJ(g.drop.a)).map(g => UI.note(h('div', null, h('p', null, `Há duas contas com o nome "${g.keep.a.name}".`), btn('Juntar numa só', () => MF.pj.joinSame(g), 'sm primary')), 'warn')),
      h('div', { class: 'btns' }, ...s.accounts.filter(a => E.isPJ(a) && !a.potOf && !MF.pj.sameName(s).some(g => g.drop.a.id === a.id)).map(a => btn('Importar extrato: ' + a.name, () => MF.pj.importGuide(a), 'sm ghost', 'upload')), btn('Adicionar conta da empresa', () => MF.pj.wizard(), 'sm ghost', 'plus'))], { icon: 'building' }));
    root.appendChild(card('Bens (imóveis, veículos, equipamentos, outros)', table({
      rows: s.assets, onEdit: editRow('assets', 'Bem'), onDelete: delRow('assets', 'Bem'),
      columns: [{ key: 'name', label: 'Bem', editable: true }, { key: 'kind', label: 'Tipo', type: 'select', editable: true, options: [['imovel', 'Imóvel'], ['veiculo', 'Veículo'], ['equipamento', 'Equipamento'], ['outro', 'Outro']] }, { key: 'value', label: 'Valor de mercado', type: 'money', editable: true, sum: true }, { key: 'date', label: 'Data do valor', type: 'date', editable: true },
      { key: 'linkedDebtId', label: 'Dívida vinculada', type: 'select', allowEmpty: true, options: () => s.debts.map(d => [d.id, d.name]), editable: true }, { key: 'eq', label: 'Valor líquido do bem', fmt: r => { const d = s.debts.find(x => x.id === r.linkedDebtId); if (!d) return U.brl(r.value); const row = B.debtRows.find(x => x.d.id === d.id); return h('span', null, U.brl(r.value - (row ? row.used : 0)), h('small', { class: 'muted' }, ` (− ${row ? row.basis : 'dívida'})`)); } }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) || '' }],
    }), { icon: 'building', actions: btn('Bem', () => M('Bem adicionado', st => st.assets.push({ id: U.uid(), name: 'Novo bem', kind: 'outro', value: null, date: U.today() })), 'sm ghost', 'plus') }));
    root.appendChild(note('Não entram aqui: cartas de consórcio não contempladas e o limite disponível dos cartões. Imóveis, veículos e equipamentos entram quando você cadastra em Bens.'));
    const rowsA = [['Contas (banco)', B.bank], ['Conta investimento', B.broker], ['Investimentos', B.invest], ['Criptomoedas', B.crypto], ['Previdência (Funpresp)', B.funpresp], ['Bens', B.physical]];
    const rowsL = [...B.debtRows.map(r => [`${r.d.name} (${r.basis})`, r.used]), ['Cartões — limite utilizado', B.cardsOpen]];
    root.appendChild(h('div', { class: 'grid2' }, card('Ativos', table({ rows: rowsA.map(([n, v]) => ({ n, v })), search: false, compact: true, columns: [{ key: 'n', label: 'Item' }, { key: 'v', label: 'Valor', type: 'money', sum: true }] }), { icon: 'trend' }),
      card('Passivos', table({ rows: rowsL.map(([n, v]) => ({ n, v })), search: false, compact: true, columns: [{ key: 'n', label: 'Item' }, { key: 'v', label: 'Valor', type: 'money', sum: true }] }), { icon: 'bank' })));
    const hist = [...s.nwHistory].sort((a, b) => a.ym < b.ym ? -1 : 1);
    root.appendChild(card('Evolução mensal do patrimônio líquido', [hist.length > 1 ? UI.lineChart({ labels: hist.map(x => x.ym), series: [{ name: 'Patrimônio líquido', color: '#2563eb', values: hist.map(x => x.net) }, { name: 'Ativos', color: '#16a34a', values: hist.map(x => x.assets), dash: '4 4' }, { name: 'Passivos', color: '#dc2626', values: hist.map(x => x.liabilities), dash: '4 4' }] }) : note('A evolução aparece a partir do 2º mês: o app registra automaticamente uma "fotografia" por mês ao abrir.'),
      table({ rows: hist.slice().reverse(), search: false, compact: true, onDelete: r => M('Fotografia excluída', st => { st.nwHistory = st.nwHistory.filter(x => x.ym !== r.ym); }), columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'assets', label: 'Ativos', type: 'money' }, { key: 'liabilities', label: 'Passivos', type: 'money' }, { key: 'net', label: 'PL', type: 'money' }] })],
      { icon: 'chart', actions: btn('Atualizar fotografia do mês', () => M('Fotografia do patrimônio', st => snapshot(st, true)), 'sm', 'refresh') }));
  };
  function snapshot(st, force) {
    const ym = U.ymNow(); const ex = st.nwHistory.find(x => x.ym === ym); if (ex && !force) return false;
    const B = E.balances(st); const rec = { ym, assets: U.r2(B.assets), liabilities: U.r2(B.liabilities), net: U.r2(B.net), at: new Date().toISOString() };
    if (ex) Object.assign(ex, rec); else st.nwHistory.push(rec); return true;
  }
  MF.hooks = { onEnter() { const s = S(); if (s) MF.importer.autoFixOnce().then(() => MF.same.auto()).then(() => MF.pj.joinCopies()).then(() => MF.money.start()).catch(e => console.warn(e)); if (s && !s.nwHistory.find(x => x.ym === U.ymNow())) M('Fotografia mensal automática do patrimônio', st => snapshot(st, false), { noRender: true, auto: true }); } };

  /* =========================== RELATÓRIOS ============================ */
  /** Realizado de um mês: somente o que foi registrado (nada estimado). */
  function realized(s, ym) {
    const ps = s.payslips.filter(p => p.comp === ym && p.kind !== 'natalina'); const nat = s.payslips.filter(p => p.comp === ym && p.kind === 'natalina');
    const salary = U.sum([...ps, ...nat], p => U.isNum(p.net) ? p.net : 0);
    const pro = U.sum(s.medEntries.filter(e => e.status === 'recebido' && U.ymOf(e.date) === ym), e => E.entryNet(s, e).net);
    const extras = U.sum(s.extraIncomes.filter(e => e.repeat !== 'mensal' && e.status === 'recebido' && U.ymOf(e.date) === ym), e => e.value);
    const pj = E.offAccountIds(s), sh = E.accShare(s); const tx = s.transactions.filter(t => !t.planned && U.ymOf(t.date) === ym && !pj.has(t.accountId));
    const otherIn = U.sum(tx.filter(t => t.dir === 'entrada' && E.inKind(s, ym, t) === 'receita'), t => t.amount * sh(t.accountId));
    const outflow = U.sum(tx.filter(t => t.dir === 'saida' && t.kind === 'despesa'), t => t.amount * sh(t.accountId));
    const count = ps.length + nat.length + tx.length + s.medEntries.filter(e => e.status === 'recebido' && U.ymOf(e.date) === ym).length + s.extraIncomes.filter(e => e.status === 'recebido' && U.ymOf(e.date) === ym).length;
    return { salary, pro, extras, otherIn, inflow: salary + pro + extras + otherIn, outflow, count };
  }
  V.relatorios = root => {
    const s = S(); ui.repYM = ui.repYM || U.ymNow(); const ym = ui.repYM; const y = ym.slice(0, 4);
    const m = E.monthCalc(s, ym); const tx = s.transactions.filter(t => !t.planned && U.ymOf(t.date) === ym);
    root.appendChild(h('div', { class: 'row-between no-print' }, h('div', { class: 'btns' }, UI.monthBtn(-1, () => { ui.repYM = U.addM(ym, -1); MF.app.render(); }), h('b', { class: 'month-lbl' }, U.ymLong(ym)), UI.monthBtn(1, () => { ui.repYM = U.addM(ym, 1); MF.app.render(); })),
      h('div', { class: 'btns' }, btn('Imprimir / salvar PDF', () => window.print(), 'sm primary', 'print'), btn('CSV do mês', () => UI.download(`resumo-${ym}.csv`, U.csv([['Item', 'Valor'], ['Salário líquido', U.num(m.sal.net)], [MF.w('Medicina líquida'), U.num(m.med.net)], ['Extras', U.num(m.extras)], ['Outras receitas do banco', U.num(m.bankIn)], ['Entradas', U.num(m.inflow)], ['Despesas fixas líquidas', U.num(m.exp.net)], ['Dívidas', U.num(m.debts.total)], ['Consórcios', U.num(m.cons.total)], ['Cartões', U.num(m.cards.total)], ['Variáveis (orçamento)', U.num(m.variable)], ['Saídas', U.num(m.outflow)], ['Saldo', U.num(m.result)], [], ['Lançamentos realizados'], ...tx.map(t => [`${U.fmtDate(t.date)} ${t.desc}`, U.num(t.dir === 'saida' ? -t.amount : t.amount)])]), 'text/csv'), 'sm ghost', 'download'))));
    root.appendChild(h('div', { class: 'print-only print-h' }, h('h2', null, `${MF.APP_NAME} — Relatório de ${U.ymLong(ym)}`), h('small', null, `Gerado em ${new Date().toLocaleString('pt-BR')}`)));
    const cur = U.ymNow(); const past = ym < cur; const R = realized(s, ym);
    if (past) root.appendChild(card('Resumo do mês (realizado — só o que foi registrado)', R.count ? table({ rows: [['Salário (contracheque do mês)', R.salary], ['Receitas profissionais recebidas', R.pro], ['Receitas extras recebidas', R.extras], ['Outras entradas lançadas', R.otherIn], ['= Entradas registradas', R.inflow], ['Despesas lançadas', -R.outflow], ['= Saldo registrado', R.inflow - R.outflow]].map(([n, v]) => ({ n, v })), search: false, compact: true, rowClass: r => r.n.startsWith('=') ? 'total' : '', columns: [{ key: 'n', label: 'Item' }, { key: 'v', label: 'Valor', type: 'money' }] })
      : note('Nenhum dado registrado neste mês. O app não inventa meses passados: o ponto de partida das projeções é o seu saldo atual (contas, investimentos e dívidas de hoje).'), { icon: 'file' }));
    else root.appendChild(card(ym === cur ? 'Resumo do mês (previsto — mês em andamento)' : 'Resumo do mês (previsto)', table({ rows: [['Salário líquido', m.sal.net], [MF.w`Medicina líquida (${m.med.source})`, m.med.net], ['Receitas extraordinárias', m.extras], ...(m.bankIn ? [['Outras receitas do banco', m.bankIn]] : []), ['= Entradas', m.inflow], ['Despesas fixas (líquidas da parte do parceiro)', -m.exp.net], ['Parcelas de dívidas (fora da folha)', -m.debts.total], ['Consórcios', -m.cons.total], ['Cartões (faturas/parcelas)', -m.cards.total], ['Gastos variáveis (orçamento)', -m.variable], ['= Saldo do mês', m.result], [MF.w('Faturamento médico de equilíbrio (bruto)'), m.medNeededGross]].map(([n, v]) => ({ n, v })), search: false, compact: true, rowClass: r => r.n.startsWith('=') ? 'total' : '', columns: [{ key: 'n', label: 'Item' }, { key: 'v', label: 'Valor', type: 'money' }] }), { icon: 'file' }));
    const spent = E.spentByCategory(s, ym);
    root.appendChild(card('Realizado por categoria (lançamentos)', Object.keys(spent).length ? UI.donut(Object.entries(spent).map(([k, v]) => ({ label: MF.viewHelpers.catName(k), value: v, color: MF.viewHelpers.catColor(k) })), [U.brlShort(U.sum(Object.values(spent))), 'lançado']) : note('Nenhum lançamento realizado neste mês.'), { icon: 'pie' }));
    const months = []; for (let k = 1; k <= 12; k++) months.push(`${y}-${U.pad(k)}`);
    const P = months.map(x => { if (x < cur) { const r = realized(s, x); return { ym: x, kind: r.count ? 'Realizado' : 'Sem dados', inflow: r.count ? r.inflow : null, outflow: r.count ? r.outflow : null, result: r.count ? r.inflow - r.outflow : null }; }
      const c = E.monthCalc(s, x); return { ym: x, kind: x === cur ? 'Previsto (em andamento)' : 'Previsto', inflow: c.inflow, outflow: c.outflow, result: c.result }; });
    root.appendChild(card(`Resumo anual ${y}`, [UI.barChart({ labels: months, xFmt: U.ymLabel, series: [{ name: 'Entradas', color: '#16a34a', values: P.map(x => x.inflow || 0) }, { name: 'Saídas', color: '#dc2626', values: P.map(x => x.outflow || 0) }] }),
      table({ rows: P, search: false, compact: true, rowClass: r => r.kind === 'Sem dados' ? 'muted' : '', columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'kind', label: 'Tipo' }, { key: 'inflow', label: 'Entradas', type: 'money', sum: true }, { key: 'outflow', label: 'Saídas', type: 'money', sum: true }, { key: 'result', label: 'Saldo', type: 'money', sum: true }] }),
      note('Meses passados mostram apenas o que você registrou (contracheques, receitas recebidas, lançamentos e faturas importadas) — sem estimativas. O mês atual e os futuros são previsão a partir de hoje: saldo atual, investimentos e dívidas atuais, custos e rendas cadastrados e suas premissas.')], { icon: 'chart' }));
    const prof = E.profitsReceived(s, y); if (prof) root.appendChild(note(MF.w`Lucros recebidos da sua empresa em ${y}: ${U.brl(prof)}. Não somam nas entradas acima, porque a renda já conta nas consultas (Medicina). Confira com o informe do contador na hora do Imposto de Renda.`));
    root.appendChild(card('Histórico de alterações (auditoria)', table({ rows: [...s.audit].reverse().slice(0, 1000), placeholder: 'Buscar no histórico…', compact: true, columns: [{ key: 'ts', label: 'Quando', fmt: r => new Date(r.ts).toLocaleString('pt-BR') }, { key: 'desc', label: 'O que mudou' }] }),
      { icon: 'file', cls: 'no-print', actions: btn('CSV', () => UI.download('auditoria.csv', U.csv([['Quando', 'Alteração'], ...s.audit.map(a => [new Date(a.ts).toLocaleString('pt-BR'), a.desc])]), 'text/csv'), 'sm ghost', 'download') }));
  };

  /* =========================== CONFERÊNCIA =========================== */
  V.conferencia = root => {
    const s = S(); const miss = E.missing(s);
    if (s.meta.seedLoaded && !s.meta.reviewedAt) root.appendChild(h('div', { class: 'banner info' }, icon('info', 18), h('span', null, 'Base inicial carregada. Revise os valores abaixo (eles podem ser editados nas respectivas abas) e confirme.'), btn('Revisei e confirmo', () => M('Conferência da base inicial confirmada', st => { st.meta.reviewedAt = new Date().toISOString(); }), 'sm primary', 'check')));
    else if (s.meta.reviewedAt) root.appendChild(note(`Revisão confirmada em ${new Date(s.meta.reviewedAt).toLocaleString('pt-BR')}.`));
    root.appendChild(h('div', { class: 'banner info' }, icon('edit', 18), h('span', null, 'Importe extratos, prints, faturas, boletos, notas ou contracheques. O app acha o lugar certo e mostra tudo antes de gravar.'), btn('Importar documento ou print', () => MF.statements.open(), 'sm primary', 'upload'), btn('Importar arquivo', () => MF.importer.open(), 'sm')));
    root.appendChild(MF.checks.card(s));
    if ((s.imports || []).length) root.appendChild(card('Importações feitas', table({ rows: [...s.imports].reverse(), search: false, compact: true, columns: [{ key: 'at', label: 'Quando', fmt: r => new Date(r.at).toLocaleString('pt-BR') }, { key: 'kind', label: 'Tipo' }, { key: 'file', label: 'Arquivo' }, { key: 'summary', label: 'Resumo' }], actions: r => btn('Desfazer', () => MF.importer.undo(r.id), 'sm ghost', 'undo') }), { icon: 'upload' }));
    const R = []; const add = (grp, item, val, pv, obs = '') => R.push({ grp, item, val, prov: pv, obs });
    const ps = E.latestPayslip(s);
    if (ps) { const g = U.sum(ps.items.filter(i => i.type === 'R'), i => i.value), d = U.sum(ps.items.filter(i => i.type === 'D'), i => i.value); add('Renda', `Contracheque ${U.ymLabel(ps.comp)} — bruto / descontos / líquido`, `${U.brl(g)} / ${U.brl(d)} / ${U.brl(g - d)}`, ps.prov, ps.items.filter(i => i.behavior === 'emprestimo').map(i => i.desc).join('; ')); }
    add('Renda', MF.w('Medicina — base de referência (bruta)'), U.brl(s.medBaseline.monthlyGross), s.medBaseline.prov, `impostos ${s.assumptions.medTaxPct}% · cenários ${['cons', 'real', 'otim'].map(k => U.brl(s.assumptions.medScenarios[k])).join(' / ')}`);
    if (s.medFiscal.length) add('Renda', MF.w`Medicina — notas fiscais ${U.ymLabel(s.medFiscal[0].ym)} a ${U.ymLabel(s.medFiscal[s.medFiscal.length - 1].ym)}`, `${U.brl(U.sum(s.medFiscal, x => x.gross))} (média ${U.brl(U.sum(s.medFiscal, x => x.gross) / s.medFiscal.length)})`, 'inf', 'faturamento ≠ recebido; não somado à média financeira');
    s.extraIncomes.forEach(x => add('Renda', x.desc, U.brl(x.value), x.prov, `${U.fmtDate(x.date)} · ${x.status}`));
    if (s.funpresp.startYM) add('Renda', 'Funpresp — contribuição própria + patrocinador', `${U.brl(s.funpresp.ownContribution)} + ${U.brl(s.funpresp.sponsorContribution)}`, 'inf', `saldo: ${U.isNum(s.funpresp.balance) ? U.brl(s.funpresp.balance) : '?'} · benefício especial: ${U.isNum(s.funpresp.specialBenefit) ? U.brl(s.funpresp.specialBenefit) : '?'}`);
    s.expenses.forEach(e => add('Despesas', e.name, U.brl(e.amount), e.prov, `${e.dueDay ? 'dia ' + e.dueDay : 'sem dia'}${e.partnerShare ? ' · parte ' + partner() + ' ' + U.brl(e.partnerShare) : ''}${e.months && e.months.length ? ' · só em ' + e.months.map(x => U.MESES[x - 1]).join(',') : ''}`));
    s.debts.forEach(d => add('Dívidas', d.name, `${U.brl(d.payment)} × ${d.remaining ?? '?'} (até ${U.ymLabel(E.debtEndYM(d))})`, d.prov, `taxa ${U.isNum(d.rateMonthlyPct) ? U.numMax(d.rateMonthlyPct, 2) + '% a.m.' : '?'} · CET ${U.isNum(d.cetAnnualPct) ? U.numMax(d.cetAnnualPct, 2) + '% a.a.' : '?'} · saldo ${U.isNum(d.balance) ? U.brl(d.balance) + ' em ' + U.fmtDate(d.balanceDate) : '?'}${d.payroll ? ' · em folha' : ''}`));
    s.consortia.forEach(c => add('Dívidas', c.name, `${U.brl(c.payment)} × ${c.remaining} (crédito ${U.brl(c.credit)})`, c.prov, `pagas ${c.paid}/${c.total} · taxa adm. ${U.isNum(c.adminFeePct) ? c.adminFeePct + '%' : '?'} · reajuste ${c.adjIndex || '?'}`));
    s.cards.forEach(c => add('Cartões', c.name, `limite ${U.brl(c.limit)} · usado ${U.brl(c.used)}`, c.prov, `fecha ${c.closingDay || '?'} · vence ${c.dueDay || '?'}`));
    s.accounts.forEach(a => add('Contas', a.name, U.brl(a.balance), a.prov, a.note || ''));
    add('Investimentos', `${s.investments.length} posições`, U.brl(U.sum(s.investments, E.invValue)), 'inf', Object.entries(s.investments.reduce((o, i) => (o[i.cls] = (o[i.cls] || 0) + E.invValue(i), o), {})).map(([k, v]) => `${E.CLASSES[k]} ${U.brlShort(v)}`).join(' · '));
    s.crypto.forEach(c => add('Cripto', c.name || c.symbol, `${U.numMax(c.qty, 8)} ${c.symbol}`, c.prov, `US$ ${U.isNum(c.priceUSD) ? U.num(c.priceUSD) : '?'} (${c.source}) · R$ ${U.isNum(c.priceBRL) ? U.num(c.priceBRL) : '?'} · preço médio ${U.isNum(c.avgPriceBRL) ? U.brl(c.avgPriceBRL) : '?'}`));
    s.assets.forEach(a => add('Patrimônio', a.name, U.brl(a.value), a.prov));
    root.appendChild(card('Dados carregados (marcados com origem)', table({ rows: R, placeholder: 'Buscar…', compact: true, columns: [{ key: 'grp', label: 'Área' }, { key: 'item', label: 'Item' }, { key: 'val', label: 'Valor' }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) || prov('unk') }, { key: 'obs', label: 'Detalhes ("?" = ausente)' }] }), { icon: 'check' }));
    root.appendChild(card(`Pendências e divergências (${miss.length})`, h('ul', { class: 'pend' }, miss.map(x => { const lab = h('span', null, x.text); if (!x.nav) return h('li', null, UI.badge(x.area), lab);
      return h('li', { class: 'open' }, UI.badge(x.area), lab, h('button', { type: 'button', class: 'btn sm ghost chk-open', 'aria-label': 'Abrir: ' + x.text, on: { click: () => MF.app.goTo(x.nav, { ...(x.to || {}), label: x.area, hint: x.text, back: 'pendencias' }) } }, 'Abrir')); })), { icon: 'alert', anchor: 'pendencias' }));
    root.appendChild(UI.formula('O que significa a origem de cada valor', ['Documento: lido de um arquivo que você enviou. Informado: digitado por você. Estimado: previsão a confirmar.', 'O app não inventa valores. Campo com "?" está vazio e pode ser preenchido.']));
    if ((s.notes || []).length) root.appendChild(card('Lembretes da base', table({ rows: s.notes.map((n, i) => ({ ...n, i })), search: false, compact: true, onEdit: (r, k, v) => M('Lembrete', st => { st.notes[r.i][k] = v; }), columns: [{ key: 'area', label: 'Área' }, { key: 'text', label: 'Lembrete' }, { key: 'open', label: 'Em aberto', type: 'bool', editable: true }] }), { icon: 'info' }));
  };

  /* ========================== CONFIGURAÇÕES ========================== */
  V.config = root => {
    const s = S(), st = s.settings; const vi = MF.session.vaultInfo || {};
    const setS = (k, l) => v => M('Configuração: ' + l, x => { x.settings[k] = v; }, { noAudit: false });
    const remExp = MF.app.rememberedUntil();
    root.appendChild(card('Segurança', [h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, 'Manter conectado neste aparelho'), UI.input('select', String(st.rememberHours ?? 0), v => { const n = Number(v); M('Manter conectado: ' + n + ' h', x => { x.settings.rememberHours = n; }); MF.app.setRemember(n).then(() => MF.app.render()); }, { options: [['0', 'Não — pedir senha sempre'], ['1', '1 hora'], ['8', '8 horas'], ['12', '12 horas'], ['24', '1 dia'], ['72', '3 dias'], ['168', '7 dias']] }),
        h('small', null, remExp ? `Conectado até ${new Date(remExp).toLocaleString('pt-BR')}. "Bloquear agora" desconecta.` : 'Desligado: a senha é pedida ao abrir.')),
      h('label', { class: 'fld' }, h('span', null, 'Bloquear após inatividade'), UI.input('select', String(st.autoLockMin), v => setS('autoLockMin', 'bloqueio automático')(Number(v)), { options: [['5', '5 min'], ['15', '15 min'], ['30', '30 min'], ['60', '1 hora'], ['120', '2 horas'], ['0', 'Nunca']] }), h('small', null, 'Não vale enquanto "Manter conectado" estiver ativo.')),
      h('label', { class: 'fld' }, h('span', null, 'Bloquear depois de sair do app'), UI.input('select', String(st.lockOnHideMin), v => setS('lockOnHideMin', 'bloqueio ao sair')(Number(v)), { options: [['0.05', 'Imediatamente'], ['1', '1 min'], ['5', '5 min'], ['15', '15 min'], ['30', '30 min'], ['60', '1 hora'], ['0', 'Nunca']] }))),
      note('"Manter conectado" guarda neste aparelho a chave do cofre de um jeito que não pode ser copiada nem lida (chave não exportável do navegador). A senha não é guardada. Quem pegar o aparelho desbloqueado abre o app sem senha durante esse período — use o bloqueio de tela do iPhone.', 'warn'),
    h('div', { class: 'btns' }, btn('Bloquear agora', () => MF.app.lockNow('Bloqueado.'), '', 'lock'), btn('Trocar senha', changePass, '', 'edit'), btn('Apagar os dados só deste aparelho', wipeAll, 'danger ghost', 'trash')),
    h('p', { class: 'muted' }, `Cofre: ${vi.cipher || 'AES-256-GCM'} · chave ${vi.kdf || 'PBKDF2-SHA256'} com ${U.numMax(vi.iter || MF.crypto.ITER, 0)} iterações e salt aleatório · IV novo a cada gravação · armazenamento: ${MF.idb.usingLocalStorage ? 'localStorage' : 'IndexedDB'}.`),
    formula('Limitações reais desta abordagem (leia)', [
      'Protege bem contra: alguém que copie os arquivos do navegador/aparelho, backup roubado, Gist lido pelo GitHub — sem a senha, só há texto cifrado.',
      'NÃO protege contra: vírus/extensões maliciosas no navegador, alguém com o aparelho DESBLOQUEADO e o app aberto, keylogger capturando a senha, ou um site falso imitando este. Senha fraca pode ser quebrada por força bruta offline (por isso 600 mil iterações e mínimo de 10 caracteres).',
      'O limite de tentativas fica no próprio aparelho: dificulta tentativas manuais, mas quem copiar o arquivo cifrado pode tentar offline — a força da senha é a verdadeira defesa.',
      'Se você esquecer a senha, não há recuperação. Mantenha backups e anote a senha em local seguro (ex.: gerenciador de senhas).',
      'Hospedado na internet, o site em si é público (só o código, sem dados). Use HTTPS (Netlify/GitHub Pages já fornecem). Os cabeçalhos de segurança do arquivo _headers reforçam a proteção no Netlify.',
      'Para elevar o nível: backend com autenticação forte + 2FA (TOTP/passkey), criptografia ponta a ponta mantida (o servidor guarda só o cofre cifrado), passkeys/WebAuthn para desbloqueio, e logs de acesso. Veja o guia que acompanha o app.'])], { icon: 'lock' }));
    for (const c of MF.trabalho.configCard()) root.appendChild(c);
    root.appendChild(MF.money.payersCard(s));
    const last = s.meta.lastBackupAt;
    root.appendChild(card('Backup', [h('p', null, last ? `Último backup: ${new Date(last).toLocaleString('pt-BR')}.` : 'Nenhum backup feito ainda.'),
      h('div', { class: 'btns' }, btn('Exportar backup criptografado', MF.app.exportBackup, 'primary', 'download'), btn('Importar backup / base inicial', MF.app.importBackup, '', 'upload'), btn('Aplicar correções do Claude', () => MF.patchUI.open(), '', 'check')),
      h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Lembrar de fazer backup a cada (dias)'), UI.input('int', st.backupReminderDays, setS('backupReminderDays', 'lembrete de backup')))),
      note('O backup é um .json com os dados cifrados pela sua senha atual (AES-256-GCM). No iPhone, escolha "Salvar em Arquivos" → iCloud Drive. Se trocar a senha, backups antigos continuam abrindo com a senha antiga.')], { icon: 'download' }));
    root.appendChild(serverCard(s));
    root.appendChild(accountCard(s));
    { const c = MF.devices.card(s); if (c) root.appendChild(c); }
    root.appendChild(MF.privacidade.card(s));
    root.appendChild(bankCard(s));
    const sy = st.sync;
    root.appendChild(card('Sincronização entre iPhone e computador (opcional)', [
      !(st.server || {}).token && sy.enabled && sy.provider !== 'server' ? h('div', { class: 'banner warn' }, icon('alert', 18), h('span', null, 'Este aparelho sincroniza pelo GitHub. Se os seus outros aparelhos já usam o servidor, os dados aqui podem estar desatualizados: entre com a sua conta para passar este também para o servidor.'), btn('Entrar com minha conta', pairByAccount, 'sm primary', 'lock')) : null,
      (st.server || {}).token && sy.enabled && sy.provider !== 'server' ? h('div', { class: 'banner warn' }, icon('alert', 18), h('span', null, 'Este aparelho ainda sincroniza pelo GitHub, mas já está pareado com o servidor próprio. Se outro aparelho usa o servidor, os dados dos dois deixam de se encontrar. Recomendado: passar este também para o servidor.'), btn('Sincronizar pelo servidor', () => useServerSync(), 'sm primary', 'cloud')) : null,
      h('p', null, sy.enabled ? `Ativa ${sy.provider === 'server' ? 'pelo servidor próprio' : 'pelo GitHub (Gist ' + (sy.gistId || 'criado no 1º envio') + ')'} · última sincronização: ${sy.lastSyncAt ? new Date(sy.lastSyncAt).toLocaleString('pt-BR') : '—'}` : 'Desativada. Sem ela, cada aparelho tem seus próprios dados (use backup para levar de um para o outro).'),
      h('div', { class: 'btns' }, sy.enabled ? [btn('Sincronizar agora', () => MF.app.syncNow(true), 'primary', 'refresh'), h('label', { class: 'fld chk inline' }, UI.input('bool', sy.auto, v => M('Sincronização automática', x => { x.settings.sync.auto = v; })), h('span', null, 'Automática')), btn('Desativar', () => M('Sincronização desativada', x => { x.settings.sync.enabled = false; MF.app.setSyncState('off'); }), 'ghost')] : btn('Ativar sincronização', enableSync, 'primary', 'cloud')),
      formula('Como funciona e é seguro?', ['Há dois caminhos: o servidor próprio (recomendado — veja o cartão "Servidor próprio") ou o GitHub. Nos dois, o app envia apenas o cofre já criptografado com AES-256-GCM; ninguém lê seus dados sem a senha. Todos os aparelhos devem usar o MESMO caminho.', 'Pelo GitHub (Gist secreto da SUA conta): o GitHub não tem a chave.', 'Passo a passo: 1) Crie uma conta em github.com. 2) Em Settings → Developer settings → Personal access tokens → Fine-grained (ou Classic), crie um token só com permissão "Gists" (leitura e escrita). 3) Cole aqui. 4) No outro aparelho, no primeiro acesso, escolha "Conectar à minha sincronização" e informe o mesmo token e o ID do Gist mostrado aqui.', 'Use a MESMA senha nos dois aparelhos. Conflitos (alterações nos dois ao mesmo tempo, sem sincronizar) são detectados e você escolhe qual manter.', 'O token fica guardado dentro do cofre criptografado. Metadado visível no Gist: data da última alteração.'])], { icon: 'cloud' }));
    const histBox = h('div'); MF.session.listSnapshots().then(list => { UI.put(UI.clear(histBox), list.length ? table({ rows: list, search: false, compact: true, columns: [{ key: 'at', label: 'Quando', fmt: r => new Date(r.at).toLocaleString('pt-BR') }, { key: 'reason', label: 'Motivo' }],
      actions: r => btn('Restaurar', async () => { try { let st2; try { st2 = await MF.session.openSnapshot(r); } catch (e) { if (!e.needPassword) throw e; const pw = await UI.askPassword('Senha daquela época', 'Esta cópia foi feita com outra senha.'); if (!pw) return; st2 = await MF.session.openSnapshot(r, pw); }
        if (!(await UI.confirmBox(`Voltar os dados para a cópia de ${new Date(r.at).toLocaleString('pt-BR')}? O estado atual também é guardado antes.`, { ok: 'Restaurar', danger: true }))) return;
        await MF.session.snapshot('Antes de restaurar uma versão'); await MF.session.replaceState(st2); MF.app.mutate('Versão restaurada de ' + new Date(r.at).toLocaleString('pt-BR'), () => { }); UI.toast('Versão restaurada.'); } catch (e) { UI.alertBox('Não foi possível restaurar', e.message); } }, 'sm ghost', 'undo') }) : note('Nenhuma cópia ainda. O app guarda uma por dia e antes de importações, correções, atualizações e recebimentos da nuvem.')); });
    root.appendChild(card('Versões anteriores dos dados (cofre)', [histBox, h('small', { class: 'muted' }, 'Cópias criptografadas guardadas neste aparelho (até 20). Servem para voltar atrás se algo der errado.')], { icon: 'undo' }));
    root.appendChild(card('Versão do app', [h('p', null, `Você está na versão ${MF.APP_VERSION} (build ${MF.BUILD || '—'}).`),
      h('div', { class: 'btns' }, btn('Verificar e atualizar agora', async () => { if (await MF.app.checkUpdate(true)) { if (await UI.confirmBox('Há uma versão nova. Atualizar agora? Seus dados ficam salvos; o app vai pedir sua senha de novo.', { ok: 'Atualizar' })) MF.app.applyUpdate(); } }, 'primary', 'refresh'),
        btn('Recarregar mesmo assim', async () => { if (await UI.confirmBox('Recarregar o app agora? Ele vai pedir sua senha de novo.', { ok: 'Recarregar' })) MF.app.applyUpdate(); }, 'ghost', 'refresh')),
      h('small', { class: 'muted' }, 'O app também verifica sozinho ao abrir, ao voltar para ele e a cada 10 minutos. Quando houver versão nova, aparece o botão "Atualizar app" no topo.')], { icon: 'refresh' }));
    root.appendChild(card('Aparência', [h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, 'Aparência'), UI.input('select', st.theme || 'auto', v => { M('Aparência', x => { x.settings.theme = v; if (v === 'horario' && !x.settings.themeNight) x.settings.themeNight = { from: '18:00', to: '06:00' }; }, { noAudit: true }); MF.app.applyTheme(); }, { options: [['auto', 'Automático — segue o aparelho'], ['horario', 'Automático — pelo horário'], ['claro', 'Sempre diurno (marinho)'], ['escuro', 'Sempre noturno (grafite)']] })),
      st.theme === 'horario' ? h('label', { class: 'fld' }, h('span', null, 'Noturno a partir de'), (() => { const i = h('input', { class: 'inp', type: 'time', value: (st.themeNight || {}).from || '18:00', 'aria-label': 'Noturno a partir de' }); i.addEventListener('change', () => { if (!i.value) return; M('Aparência: início do noturno', x => { x.settings.themeNight = { ...(x.settings.themeNight || { to: '06:00' }), from: i.value }; }, { noAudit: true }); MF.app.applyTheme(); }); return i; })()) : null,
      st.theme === 'horario' ? h('label', { class: 'fld' }, h('span', null, 'Diurno a partir de'), (() => { const i = h('input', { class: 'inp', type: 'time', value: (st.themeNight || {}).to || '06:00', 'aria-label': 'Diurno a partir de' }); i.addEventListener('change', () => { if (!i.value) return; M('Aparência: início do diurno', x => { x.settings.themeNight = { ...(x.settings.themeNight || { from: '18:00' }), to: i.value }; }, { noAudit: true }); MF.app.applyTheme(); }); return i; })()) : null),
      h('label', { class: 'chk' }, UI.input('bool', MF.folds.always(), v => { MF.folds.setAlways(v); MF.app.render(); }), ' Deixar todos os quadros sempre abertos (só neste aparelho)'),
      h('small', { class: 'muted' }, 'Diurno: marinho e champanhe. Noturno: grafite e azul petróleo. "Segue o aparelho" acompanha o modo claro/escuro do iPhone, iPad ou computador; "Pelo horário" troca sozinho nos horários escolhidos. O botão de lua/sol no topo fixa um dos modos na hora.')], { icon: 'settings' }));
    root.appendChild(card('Perfil', h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, 'Seu primeiro mês no Lobeira'), UI.input('ym', MF.passado.first(s), v => { if (/^\d{4}-\d{2}$/.test(v || '') && v <= U.ymNow()) M('Primeiro mês no Lobeira', x => { x.meta.startYM = v; }); else { UI.toast('Escolha um mês até o atual.', 'info'); MF.app.render(); } }, { label: 'Seu primeiro mês no Lobeira' }), h('small', null, 'O Painel e as médias começam nele. O que veio antes não é apagado e continua servindo para empréstimos e compras parceladas.')),
      h('label', { class: 'fld' }, h('span', null, 'Nome'), UI.input('text', s.profile.name, v => M('Perfil: nome', x => { x.profile.name = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Nascimento'), UI.input('date', s.profile.birthDate, v => M('Perfil: nascimento', x => { x.profile.birthDate = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Aposentadoria (mês)'), UI.input('ym', s.profile.retireYM, v => M('Perfil: aposentadoria', x => { x.profile.retireYM = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Nome do(a) parceiro(a)'), UI.input('text', s.profile.partnerName, v => M('Perfil: parceiro', x => { x.profile.partnerName = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Suas empresas (nome no extrato)'), UI.input('text', (s.profile.companies || []).join('; '), v => M('Perfil: empresas', x => { x.profile.companies = MF.pj.splitNames(v); }))),
      h('label', { class: 'fld' }, h('span', null, 'Dia do acerto do casal'), UI.input('day', s.assumptions.partnerSettlementDay, v => M('Dia do acerto', x => { x.assumptions.partnerSettlementDay = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Moeda'), h('input', { class: 'inp', value: 'BRL (R$)', disabled: true })),
      h('small', { class: 'muted' }, 'Suas empresas: escreva a razão social como aparece no Pix, mesmo que não tenha nada do seu nome. Mais de uma, separe com ponto e vírgula. Serve para o app reconhecer os lucros que ela passa para você.')), { icon: 'settings' }));
    root.appendChild(card('Usar no iPhone ou iPad como app', h('ol', { class: 'steps' }, ['Abra drmateussoares.github.io/financas no Safari.', 'Toque em Compartilhar (quadrado com seta) → "Adicionar à Tela de Início" → Adicionar.', 'Abra pelo ícone do Lobeira. Se a entrada com Authenticator estiver ativa, toque em "Entrar com minha conta" e use usuário, senha e o código: seus dados chegam atualizados.', 'Atenção: apagar o ícone da Tela de Início apaga os dados guardados naquele aparelho. Com a conta ativa, basta entrar de novo; sem ela, faça um backup antes.'].map(t => h('li', null, t))), { icon: 'info' }));
    root.appendChild(card('Atalhos de teclado (computador)', h('ul', { class: 'plain' }, ['Alt/Option + 1–9 e 0: abas na ordem do menu', 'N: novo lançamento', 'B: bloquear', '/: buscar na tabela', 'Ctrl/⌘ + Z: desfazer', '?: ajuda'].map(t => h('li', null, t))), { icon: 'info' }));
    root.appendChild(h('p', { class: 'muted center' }, `${MF.APP_NAME} v${MF.APP_VERSION} · esquema de dados ${MF.schema.VERSION} · criado em ${U.fmtDate(s.meta.createdAt)}`));
  };
  async function changePass() {
    const a = h('input', { type: 'password', class: 'inp', autocomplete: 'current-password' }), b = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password' }), c = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password' });
    const ok = await UI.modal('Trocar senha', h('div', null, h('label', { class: 'fld' }, h('span', null, 'Senha atual'), a), h('label', { class: 'fld' }, h('span', null, 'Nova senha (mín. 10)'), b), h('label', { class: 'fld' }, h('span', null, 'Confirme'), c),
      note('Tudo é recriptografado com a nova senha. Backups antigos continuam com a senha antiga. Com sincronização, use a nova senha também no outro aparelho.')), [{ label: 'Cancelar', value: false }, { label: 'Trocar', cls: 'primary', value: true, validate: () => { if (b.value !== c.value) { UI.toast('As senhas novas não conferem.', 'err'); return false; } if (MF.crypto.strength(b.value).score < 2) { UI.toast('Nova senha fraca.', 'err'); return false; } return true; } }]);
    if (!ok) return;
    try { await MF.app.flushSave(); await MF.session.changePassword(a.value, b.value); M('Senha alterada (dados recriptografados)', () => { }); UI.toast('Senha alterada e dados recriptografados.'); if (S().settings.sync.enabled) MF.app.syncNow(false); if ((S().settings.server || {}).token) UI.alertBox('Senha alterada', 'Se você usa a entrada com Authenticator, vá em Configurações → Conta e acesso com Authenticator → "Refazer" para cadastrar a senha nova.'); }
    catch (e) { UI.alertBox('Não foi possível trocar', e.message); }
  }
  async function wipeAll() {
    if (!(await UI.confirmBox('Apagar TODOS os dados deste aparelho? Sem backup, não há volta.', { danger: true, ok: 'Continuar' }))) return;
    const t = await UI.form('Confirmação final', [{ key: 'w', label: 'Digite APAGAR para confirmar', required: true }]); if (!t || t.w !== 'APAGAR') return;
    await MF.session.wipe(); location.reload();
  }
  /* ------------------------- SERVIDOR PRÓPRIO ------------------------- */
  const guessDevice = () => MF.devices.guess();
  function serverCard(s) {
    const sv = s.settings.server || {}, sy = s.settings.sync, paired = !!sv.token;
    const status = h('small', { class: 'muted d-block' }, '');
    const test = async () => { status.textContent = 'Testando…'; try { const r = await MF.server.health(); status.textContent = r.ok ? `Servidor no ar${r.ai ? ' · leitura por IA ativa' : ' · leitura por IA desligada (falta a chave no servidor)'}.` : 'Resposta inesperada.'; } catch (e) { status.textContent = e.message; } };
    return card('Servidor próprio (leitura por IA e sincronização)', [
      h('p', null, paired ? `Este aparelho está pareado como "${sv.deviceName || 'aparelho'}"${sv.pairedAt ? ' desde ' + U.fmtDate(sv.pairedAt.slice(0, 10)) : ''}.` : 'Este aparelho ainda não está pareado com o servidor.'),
      h('p', { class: 'muted' }, `Endereço: ${sv.url || '—'}`), status,
      h('div', { class: 'btns' }, btn('Testar conexão', test, '', 'refresh'),
        paired ? [btn('Ler documento com IA', () => MF.ia.open(), 'primary', 'upload'),
          sy.provider === 'server' && sy.enabled ? btn('Voltar a sincronizar pelo GitHub', useGistSync, 'ghost', 'cloud') : btn('Sincronizar pelo servidor', () => useServerSync(), '', 'cloud'),
          btn('Desparear este aparelho', unpair, 'ghost danger', 'trash')]
          : [btn('Entrar com minha conta (Authenticator)', pairByAccount, 'primary', 'lock'), btn('Parear com código do terminal', pairDevice, 'ghost', 'lock')]),
      formula('Como funciona e é seguro?', [
        'O servidor é seu (conta AWS, São Paulo). Cada aparelho é pareado uma vez com um código gerado no servidor (comando sudo mfin-codigo no terminal do Lightsail). O código vale para um aparelho e o servidor guarda só uma impressão (hash) do acesso.',
        'Leitura por IA: o PDF ou a foto vai do aparelho ao servidor e dele à IA (Anthropic), que devolve só os números. Nada do arquivo é gravado no servidor, a Anthropic não treina com esses dados, e CPF, CNPJ e número de cartão são removidos da resposta. Você confere tudo antes de gravar.',
        'Sincronização: o servidor recebe o cofre já criptografado neste aparelho (AES-256-GCM, chave derivada da sua senha) — igual ao Gist. Sem a senha, o servidor não lê nada. Ele guarda as 30 versões anteriores.',
        'Desparear apaga o acesso deste aparelho, aqui e no servidor. Perdeu um aparelho? Remova-o em "Aparelhos com acesso".'])], { icon: 'cloud' });
  }
  /* -------------- CONTA: entrar em aparelho novo com usuário + senha + Authenticator -------------- */
  const lastUser = () => { try { return localStorage.getItem('mf:lastUser') || ''; } catch (e) { return ''; } };
  function accountCard(s) {
    const paired = !!(s.settings.server || {}).token;
    const box = h('div', null, h('p', { class: 'muted' }, paired ? 'Consultando o servidor…' : 'Pareie este aparelho com o servidor (cartão acima) para ativar.'));
    if (paired) MF.server.account.status().then(r => UI.put(UI.clear(box), r.enabled
      ? [h('p', null, `✓ Ativa desde ${new Date(r.since).toLocaleString('pt-BR')}. Em qualquer aparelho novo: abra o site no Safari, adicione à Tela de Início e toque em "Entrar com minha conta".`),
        h('div', { class: 'btns' }, btn('Refazer (novo celular ou nova senha)', () => setupAccount(true), '', 'refresh'), btn('Desativar', disableAccount, 'ghost danger', 'trash'))]
      : [h('p', null, 'Ainda não ativada. Ativando, um aparelho novo entra só com usuário, senha e o código do app Authenticator — e já chega com tudo atualizado, sem backup nem arquivo.'),
        h('div', { class: 'btns' }, btn('Ativar entrada com Authenticator', () => setupAccount(false), 'primary', 'lock'))]))
      .catch(e => UI.put(UI.clear(box), h('p', { class: 'muted' }, e.status === 404 ? 'O servidor ainda não tem essa função: atualize-o (sudo mfin-atualizar no terminal do Lightsail).' : 'Não foi possível consultar o servidor: ' + e.message)));
    return card('Conta e acesso com Authenticator', [box, formula('Como funciona e é seguro?', [
      'Para entrar num aparelho novo são precisos três fatores juntos: o usuário, a senha e o código de 6 dígitos que muda a cada 30 segundos no app Authenticator do seu celular.',
      'A senha nunca sai do aparelho. Dela o aparelho deriva uma "chave de acesso" (PBKDF2, 600 mil iterações) diferente da chave que abre o cofre; o servidor guarda só uma impressão (hash) dessa chave de acesso.',
      'Conferidos os três, o servidor entrega o cofre AINDA CRIPTOGRAFADO; ele só abre no aparelho, com a sua senha. Quem invadisse o servidor não leria nada.',
      'Cinco erros seguidos bloqueiam a entrada por 15 minutos (o tempo dobra a cada nova série de erros). Cada código vale uma vez só.',
      'Trocou a senha ou o celular do Authenticator? Use "Refazer" (pede o código atual).'])], { icon: 'lock' });
  }
  async function askCode(title, text) {
    const i = h('input', { class: 'inp code-inp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]*', 'aria-label': 'Código de 6 dígitos', placeholder: '000000' });
    const ok = await UI.modal(title, h('div', null, h('p', null, text), h('label', { class: 'fld' }, h('span', null, 'Código de 6 dígitos do Authenticator'), i)), [{ label: 'Cancelar', value: false }, { label: 'Confirmar', value: true, cls: 'primary' }]);
    return ok ? i.value.replace(/\D/g, '') : null;
  }
  async function setupAccount(redo) {
    try {
      const S0 = MF.session; let sy = S().settings.sync;
      if (!(sy.enabled && sy.provider === 'server')) {
        if (!(await UI.confirmBox('Para entrar de outro aparelho, o cofre precisa estar no servidor. Este aparelho vai passar a sincronizar pelo servidor (cofre sempre criptografado). Continuar?', { ok: 'Continuar' }))) return;
        await useServerSync(true); sy = S().settings.sync; if (!(sy.enabled && sy.provider === 'server')) return;
      }
      const user = lastUser() || (await UI.form('Seu usuário', [{ key: 'u', label: 'Usuário (o mesmo do login)', required: true }]) || {}).u; if (!user) return;
      const pw = await UI.askPassword('Confirme sua senha', `A entrada pela conta usa o usuário "${user}" e a mesma senha do cofre. A senha não sai deste aparelho.`); if (!pw) return;
      await S0.verifyPassword(pw);
      const code = redo ? await askCode('Código atual', 'Para refazer, informe o código que aparece agora no Authenticator (o cadastro atual).') : undefined; if (redo && !code) return;
      const r = await MF.server.account.setup(user, await MF.crypto.deriveAuth(pw, user), code);
      const pretty = r.secret.match(/.{1,4}/g).join(' ');
      for (;;) {
        const i = h('input', { class: 'inp code-inp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]*', 'aria-label': 'Código de 6 dígitos', placeholder: '000000' });
        const ok = await UI.modal('Cadastrar no app Authenticator', h('div', { class: 'acc-setup' },
          h('div', { class: 'qr-box' }, MF.qr.svg(r.uri, 220, 'QR code para o app Authenticator')),
          h('ol', { class: 'steps' },
            h('li', null, 'No celular, abra o app Authenticator (o mesmo que você usa no Metabolic).'),
            h('li', null, 'Toque em ', h('b', null, '+'), ' e escolha ', h('b', null, 'Ler código QR'), '. Aponte a câmera para o quadrado acima.'),
            h('li', null, 'Vai aparecer ', h('b', null, 'Lobeira (' + user + ')'), ' com um número de 6 dígitos. Digite-o abaixo.')),
          h('small', { class: 'muted d-block' }, 'Sem câmera? No Authenticator, escolha "Inserir chave de configuração" e digite: '), h('code', { class: 'secret' }, pretty),
          h('label', { class: 'fld' }, h('span', null, 'Código de 6 dígitos'), i)),
          [{ label: 'Cancelar', value: false }, { label: 'Confirmar', value: true, cls: 'primary' }]);
        if (!ok) return UI.toast(redo ? 'Nada mudou: o cadastro anterior continua valendo.' : 'Cadastro cancelado.', 'info');
        try { await MF.server.account.confirm(i.value.replace(/\D/g, '')); break; }
        catch (e) { await UI.alertBox('Código não confere', e.message + ' Espere o número trocar no Authenticator e tente o novo.'); }
      }
      MF.app.render();
      UI.alertBox('Pronto! Entrada com Authenticator ativada', h('div', null,
        h('p', null, 'Num aparelho novo (ou depois de apagar e reinstalar o ícone):'),
        h('ol', { class: 'steps' }, h('li', null, 'Abra o site no Safari e adicione à Tela de Início.'), h('li', null, 'Abra pelo ícone e toque em "Entrar com minha conta".'), h('li', null, `Digite o usuário (${user}), a senha e o código do Authenticator.`)),
        h('p', { class: 'muted' }, 'Seus dados chegam atualizados. O backup em arquivo continua disponível, mas passa a ser opcional.')));
    } catch (e) { UI.alertBox('Não foi possível ativar', e.message); }
  }
  async function disableAccount() {
    const code = await askCode('Desativar a entrada com Authenticator', 'Aparelhos que já estão conectados continuam funcionando; só deixa de ser possível entrar em aparelhos novos pela conta.'); if (!code) return;
    try { await MF.server.account.disable(code); UI.toast('Entrada com Authenticator desativada.'); MF.app.render(); } catch (e) { UI.alertBox('Não foi possível desativar', e.message); }
  }
  /* -------------------- BANCOS (Open Finance — piloto) -------------------- */
  function bankCard(s) {
    const b = s.bank || {}, paired = !!(s.settings.server || {}).token, items = b.lastItems || [];
    const diag = () => { const d = MF.bank.lastData(); if (!d) return UI.alertBox('Sem dados nesta sessão', 'Toque em "Buscar dos bancos agora" primeiro.');
      const rows = (d.items || []).flatMap(i => i.ok ? [...(i.accounts || []).map(a => ({ inst: i.institution, what: a.type === 'CREDIT' ? 'Cartão' : 'Conta', name: (a.name || '') + (a.last4 ? ' ••' + a.last4 : ''), value: a.balance, extra: `${(a.transactions || []).length} lançamentos${a.bills ? ', ' + a.bills.length + ' faturas' : ''}` })),
        ...(i.investments || []).map(v => ({ inst: i.institution, what: 'Investimento', name: v.name || v.subtype || '', value: v.balance, extra: [v.type, v.subtype].filter(Boolean).join(' / ') })),
        ...(i.loans || []).map(l => ({ inst: i.institution, what: 'Empréstimo', name: (l.product || '') + (l.contractLast4 ? ' ••' + l.contractLast4 : ''), value: l.outstanding, extra: Number.isInteger(l.total) ? `${l.paid}/${l.total} parcelas pagas` : '' }))] : [{ inst: i.institution || i.label || 'Banco', what: 'Erro', name: i.error, value: null, extra: '' }]);
      UI.modal('Dados recebidos dos bancos', h('div', null, h('p', { class: 'muted' }, `Busca de ${new Date(d.fetchedAt).toLocaleString('pt-BR')} · lançamentos desde ${U.fmtDate(d.from)}. Dados pessoais (CPF, titular, número completo de conta e cartão) já chegam removidos.`),
        UI.table({ rows, search: false, compact: true, columns: [{ key: 'inst', label: 'Banco' }, { key: 'what', label: 'Tipo' }, { key: 'name', label: 'Nome' }, { key: 'value', label: 'Saldo/valor', type: 'money' }, { key: 'extra', label: 'Detalhes' }] })), [{ label: 'Fechar', value: true, cls: 'primary' }], { wide: true }); };
    return card('Bancos — Open Finance (piloto)', [
      h('p', null, !paired ? 'Pareie este aparelho com o servidor (cartão acima) para usar.' : b.lastSyncAt ? `Última busca: ${new Date(b.lastSyncAt).toLocaleString('pt-BR')}.` : 'Ainda não buscou dados dos bancos.'),
      paired && MF.bank.ownOn() ? h('p', { class: 'muted' }, `✓ Meu Pluggy conectado com as suas chaves (guardadas só no seu cofre) desde ${new Date(b.own.connectedAt).toLocaleDateString('pt-BR')} · ${(b.own.items || []).length} conexão(ões). `, h('button', { type: 'button', class: 'linkbtn', on: { click: () => MF.bank.disconnectOwn() } }, 'Desconectar')) : null,
      items.length ? h('ul', { class: 'plain' }, items.map(i => h('li', null, `${i.ok ? '✓' : '⚠'} ${i.institution}` + (i.ok ? (i.lastUpdatedAt ? ` — dados do banco de ${new Date(i.lastUpdatedAt).toLocaleString('pt-BR')}` : '') : ` — ${i.error}`)))) : null,
      paired ? h('div', { class: 'btns' }, btn('Buscar dos bancos agora', async () => { if (!S().bank || !S().bank.enabled) M('Bancos (Open Finance) ativado', st => { st.bank = { ...(st.bank || {}), enabled: true }; }, { volatile: true }); await MF.bank.syncNow(true); }, 'primary', 'refresh'),
        (() => { const q = MF.smart.questions(s).length; return q ? btn(`Responder ${q} pergunta(s)`, () => MF.smart.ask(), '', 'help') : null; })(),
        MF.bank.ownOn() ? null : btn('Conectar Meu Pluggy', () => MF.bank.connectWizard(), b.lastSyncAt ? '' : 'primary', 'plus'), b.lastSyncAt ? btn('Contas e cartões', () => MF.bank.link(), 'ghost', 'bank') : null) : null,
      paired ? h('details', { class: 'bk-more' }, h('summary', null, 'Mais opções'), h('div', { class: 'btns' }, btn('Bancos conectados', () => MF.bank.manage(), 'ghost', 'bank'), b.lastSyncAt ? [btn('Conferir lançamentos novos', () => MF.bank.review(), 'ghost', 'check'), btn('Ver dados recebidos', diag, 'ghost', 'eye')] : null),
        h('label', { class: 'chk' }, UI.input('bool', b.autoImport !== false, v => M(v ? 'Bancos: organizar sozinho' : 'Bancos: conferir um por um', st => { st.bank.autoImport = !!v; })), h('span', null, 'Organizar os lançamentos sozinho e perguntar só as dúvidas'))) : null,
      h('div', { class: 'btns' }, btn('Importar documento ou print', () => MF.statements.open(), paired ? '' : 'primary', 'upload'), h('small', { class: 'muted' }, 'Extrato, saldo, investimento, empréstimo ou consórcio. O app acha o lugar certo.')),
      MF.pj.list(s),
      h('div', { class: 'btns' }, btn(s.accounts.some(a => a.holder === 'pj') ? 'Adicionar outra conta da empresa (PJ)' : 'Conta da empresa (PJ)', () => MF.pj.wizard(), 'ghost', 'building'), h('small', { class: 'muted' }, 'Contas de CNPJ (ex.: Mercado Pago, PagBank) entram por extrato — o assistente mostra o caminho.')),
      b.enabled ? h('label', { class: 'chk' }, UI.input('bool', b.auto !== false, v => M(v ? 'Bancos: busca diária automática' : 'Bancos: só busca manual', st => { st.bank.auto = !!v; }, { volatile: true })), h('span', null, 'Buscar sozinho uma vez por dia ao abrir o app')) : null,
      formula('Como funciona (piloto)', [
        'Os bancos são conectados no Meu Pluggy (Open Finance oficial do Banco Central, com o seu consentimento em cada banco). Seu servidor busca os dados na Pluggy — só leitura: nenhum pagamento ou transferência — e remove CPF, titular e números completos de conta e cartão antes de mandar ao app. Nada dos bancos é gravado no servidor.',
        'Automático: saldos, investimentos, faturas, empréstimos e lançamentos. O app reconhece cada um, não repete o que já veio por PDF, extrato ou digitação e pergunta só o que não dá para saber.',
        'O Meu Pluggy atualiza os dados dos bancos uma vez por dia. Para forçar, reconecte o banco no Meu Pluggy (passport.pluggy.ai).',
        'Para conectar outro banco (ou a conta da empresa): "Bancos conectados" → "Adicionar banco". O assistente mostra o caminho no Meu Pluggy; você só cola aqui o ID da conexão — nunca senha.',
        'Contas da empresa (CNPJ): o Meu Pluggy só traz contas do seu CPF. Use "Conta da empresa (PJ)": o app cria a conta, mostra onde baixar o extrato no banco (Mercado Pago, PagBank ou outro) e importa a planilha/OFX ligada a ela.',
        'Conectar Meu Pluggy: você cria a sua conta gratuita no Meu Pluggy e cola aqui o Client ID e o Client Secret dela. As duas chaves ficam só no seu cofre criptografado; a cada busca o servidor as usa e descarta, sem gravar. Nunca cole a senha do banco em lugar nenhum do Lobeira.'])], { icon: 'bank' });
  }
  /** Aparelho que já tem o Lobeira (ex.: Mac ainda no GitHub): entra pela conta (usuário + senha + Authenticator),
   *  recebe o acesso próprio e passa a sincronizar pelo servidor — sem código de terminal e sem apagar o app. */
  async function pairByAccount() {
    try {
      const user = lastUser() || (await UI.form('Seu usuário', [{ key: 'u', label: 'Usuário (o mesmo do login)', required: true }]) || {}).u; if (!user) return;
      const pw = await UI.askPassword('Senha da conta', `Usuário "${user}" — a mesma senha do Lobeira. A senha não sai deste aparelho.`); if (!pw) return;
      const code = await askCode('Código do Authenticator', 'Abra o app Authenticator no celular e digite os 6 dígitos da linha Lobeira.'); if (!code) return;
      const base = (S().settings.server || {}).url || MF.schema.defaults().settings.server.url;
      UI.toast('Conferindo (alguns segundos)…');
      const r = await MF.server.login(base, user, await MF.crypto.deriveAuth(pw, user), code, guessDevice());
      M('Servidor: aparelho conectado pela conta', x => { x.settings.server = { ...x.settings.server, url: base, token: r.token, deviceName: (r.device && r.device.name) || guessDevice(), pairedAt: new Date().toISOString(), codeAt: new Date().toISOString() }; }, { volatile: true });
      await MF.app.flushSave();
      await useServerSync();
    } catch (e) { UI.alertBox('Não foi possível entrar pela conta', e.status === 401 || e.status === 403 ? 'Usuário, senha ou código não conferem. Espere o próximo código do Authenticator e tente de novo.' : e.message); }
  }
  async function pairDevice() {
    const v = await UI.form('Parear este aparelho com o servidor', [{ key: 'code', label: 'Código de pareamento (XXXXX-XXXXX)', required: true, full: true, help: 'No terminal do Lightsail: sudo mfin-codigo' }, { key: 'name', label: 'Nome deste aparelho', required: true, full: true }], { name: guessDevice() });
    if (!v) return;
    try {
      const r = await MF.server.pair(String(v.code).trim(), String(v.name).trim());
      M('Servidor: aparelho pareado', x => { x.settings.server = { ...x.settings.server, token: r.token, deviceName: (r.device && r.device.name) || v.name, pairedAt: new Date().toISOString() }; }, { volatile: true });
      await MF.app.flushSave(); UI.toast('Aparelho pareado com o servidor.', 'ok');
    } catch (e) { UI.alertBox('Não foi possível parear', e.status === 401 ? 'Código inválido. Confira as letras e números (sem confundir 0 com O) ou gere outro com sudo mfin-codigo.' : e.message); }
  }
  async function unpair() {
    if (!(await UI.confirmBox('Desparear este aparelho? Ele deixa de usar a leitura por IA e a sincronização pelo servidor até ser pareado de novo.', { ok: 'Desparear', danger: true }))) return;
    await MF.devices.forgetThis();
    M('Servidor: aparelho despareado', x => { x.settings.server = { ...x.settings.server, token: '', pairedAt: null }; if (x.settings.sync.provider === 'server') { x.settings.sync.provider = 'gist'; x.settings.sync.enabled = !!x.settings.sync.token; x.settings.sync.lastRemoteUpdatedAt = null; x.settings.sync.etag = null; } }, { volatile: true });
    UI.toast('Aparelho despareado.');
  }
  /** Passa a sincronizar pelo servidor. Se já houver cofre lá (outro aparelho), oferece recebê-lo; nunca sobrescreve sem perguntar. */
  async function useServerSync(quiet) {
    const S0 = MF.session; let pw = null;
    try {
      await MF.app.flushSave();
      // saindo do GitHub: deixa um aviso no cofre do GitHub para que aparelhos esquecidos lá fiquem só para leitura
      { const sy0 = S().settings.sync; if (sy0.enabled && sy0.provider !== 'server' && sy0.token && S0.syncKey) { M('Aviso aos aparelhos no GitHub: dados agora no servidor', x => { x.meta.movedToServerAt = new Date().toISOString(); }, { volatile: true, noAudit: true }); try { await MF.app.flushSave(); await MF.sync.push(); } catch (e) { console.warn('aviso no GitHub não enviado:', e.message); } } }
      if (!S0.syncKey || !S().settings.sync.salt) { pw = await UI.askPassword('Confirme sua senha', 'A chave da sincronização é derivada da sua senha.'); if (!pw) return; await S0.verifyPassword(pw); }
      const remote = await MF.server.getVault();
      if (remote) {
        const when = new Date(remote.updatedAt).toLocaleString('pt-BR'), mine = S().meta.updatedAt ? new Date(S().meta.updatedAt).toLocaleString('pt-BR') : '—';
        const use = await UI.modal('Já existe um cofre no servidor', h('div', null,
          h('p', null, `Cofre no servidor: alterado em ${when}.`), h('p', null, `Dados deste aparelho: alterados em ${mine}.`),
          h('p', null, 'Escolha qual fica valendo. Fique com o aparelho onde você fez as alterações mais recentes. Nada se perde: o servidor guarda as 30 versões anteriores e este aparelho guarda os dados atuais em "Versões anteriores".')),
          [{ label: 'Cancelar', value: false }, { label: 'Enviar os deste aparelho', value: 'push' }, { label: 'Usar o do servidor', value: 'pull', cls: 'primary' }]);
        if (!use) return;
        if (use === 'push') {
          if (!pw && !S0.syncKey) { pw = await UI.askPassword('Confirme sua senha', 'A chave da sincronização é derivada da sua senha.'); if (!pw) return; await S0.verifyPassword(pw); }
          const salt = S().settings.sync.salt || MF.crypto.b64(MF.crypto.rand(16));
          if (!S0.syncKey || !S().settings.sync.salt) S0.syncKey = await MF.crypto.deriveKey(pw, MF.crypto.unb64(salt));
          M('Sincronização pelo servidor ativada (dados deste aparelho)', x => { x.settings.sync = { ...x.settings.sync, enabled: true, provider: 'server', salt, auto: true, etag: remote.etag || null, lastSyncAt: null, lastRemoteUpdatedAt: null }; }, { volatile: true });
          await MF.app.flushSave(); await MF.sync.push(); MF.app.setSyncState('idle'); MF.app.render();
          return UI.toast('Dados deste aparelho enviados ao servidor (criptografados). A versão anterior do servidor ficou guardada.', 'ok', 9000);
        }
        const k = remote.salt === S().settings.sync.salt && S0.syncKey ? S0.syncKey : null;
        if (!k && !pw) { pw = await UI.askPassword('Senha da nuvem', 'O cofre do servidor foi criado com outra chave. Informe a senha usada lá:'); if (!pw) return; }
        const ns = await S0.openEnvelope(remote, pw, k);
        if (!k) S0.syncKey = await MF.crypto.deriveKey(pw, MF.crypto.unb64(remote.salt), remote.iter || MF.crypto.ITER);
        await S0.snapshot('Antes de receber dados do servidor');
        S().settings.sync.provider = 'server';
        await MF.sync.adopt(ns, remote); MF.app.setSyncState('idle'); MF.app.render(); return UI.toast('Sincronizando pelo servidor.', 'ok');
      }
      const salt = S().settings.sync.salt || MF.crypto.b64(MF.crypto.rand(16));
      if (!S0.syncKey || !S().settings.sync.salt) S0.syncKey = await MF.crypto.deriveKey(pw, MF.crypto.unb64(salt));
      M('Sincronização pelo servidor ativada', x => { x.settings.sync = { ...x.settings.sync, enabled: true, provider: 'server', salt, auto: true, etag: null, lastSyncAt: null, lastRemoteUpdatedAt: null }; }, { volatile: true });
      await MF.app.flushSave(); await MF.sync.push(); MF.app.setSyncState('idle'); MF.app.render();
      if (!quiet) UI.toast('Cofre enviado ao servidor (criptografado). Nos outros aparelhos: pareie e toque em "Sincronizar pelo servidor".', 'ok', 9000);
    } catch (e) { UI.alertBox('Erro na sincronização pelo servidor', e.message); }
  }
  async function useGistSync() {
    const sy = S().settings.sync;
    if (!sy.token) return UI.alertBox('Sem token do GitHub', 'Este aparelho não tem o token do Gist guardado. Use "Ativar sincronização" depois de desligar a atual.');
    if (!(await UI.confirmBox('Voltar a sincronizar pelo GitHub (Gist)? O cofre no servidor continua lá, sem ser atualizado.', { ok: 'Voltar ao GitHub' }))) return;
    M('Sincronização: de volta ao GitHub', x => { Object.assign(x.settings.sync, { provider: 'gist', etag: null, lastRemoteUpdatedAt: null, lastSyncAt: null }); }, { volatile: true });
    MF.app.syncNow(true);
  }
  async function enableSync() {
    const v = await UI.form('Ativar sincronização (GitHub Gist)', [{ key: 'token', label: 'Token do GitHub (permissão Gists)', required: true, full: true }, { key: 'gistId', label: 'ID do Gist existente (deixe vazio para criar)', full: true }]); if (!v) return;
    const pw = await UI.askPassword('Confirme sua senha', 'A chave de sincronização é derivada da sua senha.'); if (!pw) return;
    try {
      await MF.app.flushSave(); await MF.session.verifyPassword(pw);
      const s = S(); const salt = MF.crypto.b64(MF.crypto.rand(16));
      if (v.gistId) {
        const remote = await MF.sync.fetchRemote(v);
        if (remote) {
          const use = await UI.confirmBox(`Já existe um cofre nesse Gist (alterado em ${new Date(remote.updatedAt).toLocaleString('pt-BR')}). Substituir os dados DESTE aparelho por ele?`, { ok: 'Usar o da nuvem' });
          if (use) { const ns = await MF.session.openEnvelope(remote, pw); MF.session.syncKey = await MF.crypto.deriveKey(pw, MF.crypto.unb64(remote.salt), remote.iter || MF.crypto.ITER); ns.settings.sync = { ...ns.settings.sync, token: v.token, gistId: v.gistId }; await MF.sync.adopt(ns, remote); MF.app.setSyncState('idle'); MF.app.render(); return UI.toast('Sincronizado com a nuvem.'); }
        }
      }
      M('Sincronização ativada', x => { x.settings.sync = { ...x.settings.sync, enabled: true, token: v.token, gistId: v.gistId || '', salt, auto: true, lastSyncAt: null, lastRemoteUpdatedAt: null }; });
      MF.session.syncKey = await MF.crypto.deriveKey(pw, MF.crypto.unb64(salt));
      await MF.app.flushSave(); await MF.sync.push(); MF.app.setSyncState('idle'); MF.app.render(); UI.toast('Sincronização ativada. Anote o ID do Gist para o outro aparelho: ' + S().settings.sync.gistId, 'ok', 9000);
      void s;
    } catch (e) { UI.alertBox('Erro na sincronização', e.message); }
  }
})();
