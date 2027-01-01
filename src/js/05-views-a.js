/* =====================================================================
 * TELAS (1/3): Painel, Rendas, Despesas, Casal, Liquidez + lançamentos
 * ===================================================================== */
(() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, icon, btn, card, kpi, money, table, note, formula, prov } = UI;
  const S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o);
  const V = MF.views;
  const catOpts = () => S().categories.map(c => [c.id, c.name]);
  const cardOpts = () => S().cards.map(c => [c.id, c.name]);
  const catName = id => (S().categories.find(c => c.id === id) || {}).name || id || '—';
  const catColor = id => (S().categories.find(c => c.id === id) || {}).color || '#94a3b8';
  const SCOPE = [['pessoal', 'Pessoal'], ['profissional', 'Profissional'], ['compartilhado', 'Compartilhado']];
  const GROWTH = [['inflacao', 'Inflação'], ['aluguel', 'Reajuste aluguel'], ['profissional', 'Custos profissionais'], ['nenhum', 'Sem reajuste']];
  const ui = MF.uiState = MF.uiState || { dashMonth: 0, rendasTab: 'entradas', despTab: 'fixas', txMonth: null, liqDays: 60, psSel: null, calMonth: null };
  const partner = () => S().profile.partnerName || 'Parceiro(a)';
  const editRow = (arr, desc) => (row, key, val) => M(desc + ': ' + key, s => { const r = s[arr].find(x => x.id === row.id); if (!r) return; r[key] = val; if (arr === 'accounts' && key === 'balance') r.balanceDate = U.today(); });
  const delRow = (arr, desc) => async row => { if (await UI.confirmBox(`Excluir "${row.name || row.desc || row.ticker || 'item'}"?`, { danger: true, ok: 'Excluir' })) M(desc + ' excluído', s => { s[arr] = s[arr].filter(x => x.id !== row.id); }); };
  MF.viewHelpers = { catOpts, cardOpts, catName, catColor, SCOPE, editRow, delRow, partner };

  /* ======================= LANÇAMENTOS RÁPIDOS ====================== */
  /* Categoria escolhida OU criada na hora ("Contador", "Eletrônicos", "Presentes"…). */
  const NEW_CAT = { key: 'newCategory', label: '…ou crie uma categoria nova', placeholder: 'ex.: Contador, Eletrônicos, Presentes', full: true, help: 'Se preencher, a categoria é criada e usada.' };
  const PALETTE = ['#0891b2', '#7c3aed', '#db2777', '#65a30d', '#ea580c', '#2563eb', '#ca8a04', '#9333ea', '#059669', '#dc2626'];
  function ensureCategory(st, name, group = 'estilo') {
    const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40); if (!n) return null;
    const ex = st.categories.find(c => U.norm(c.name) === U.norm(n)); if (ex) return ex.id;
    let id = 'c-' + U.norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'c' + U.uid(); while (st.categories.some(c => c.id === id)) id += '-2';
    st.categories.push({ id, name: n.charAt(0).toUpperCase() + n.slice(1), group, color: PALETTE[st.categories.length % PALETTE.length], kind: 'saida' }); return id;
  }
  const applyCat = (st, v) => { const nc = v.newCategory; delete v.newCategory; if (nc && String(nc).trim()) v.category = ensureCategory(st, nc, v.scope === 'profissional' ? 'profissional' : 'estilo'); return v; };
  const catLabel = v => v.newCategory && String(v.newCategory).trim() ? String(v.newCategory).trim() : catName(v.category);

  MF.forms = {
    ensureCategory,
    async despesa(initial = {}) {
      const v = await UI.form('Despesa / gasto', [
        { key: 'date', label: 'Data', type: 'date', required: true }, { key: 'amount', label: 'Valor (R$)', type: 'money', required: true },
        { key: 'desc', label: 'Descrição', required: true, full: true }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts },
        { key: 'method', label: 'Forma de pagamento', type: 'select', options: [['pix', 'Pix'], ['debito', 'Débito'], ['boleto', 'Boleto'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência']] },
        { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE }, { key: 'planned', label: 'Ainda vai pagar (planejado)', type: 'bool' },
        NEW_CAT, { key: 'note', label: 'Observação', full: true }], { date: U.today(), category: 'outros', method: 'pix', scope: 'pessoal', ...initial });
      if (!v) return;
      const cat = catLabel(v);
      M(`Despesa lançada: ${v.desc} ${U.brl(v.amount)}`, s => s.transactions.push({ id: U.uid(), dir: 'saida', kind: 'despesa', ...applyCat(s, v) }));
      UI.toast(`Despesa lançada em ${cat}.`); return true;
    },
    /** Despesa fixa/recorrente (conta mensal: contador, escola, internet…). */
    async despesaFixa(initial = {}, title = 'Nova despesa fixa/recorrente') {
      const v = await UI.form(title, [{ key: 'name', label: 'Nome', required: true, full: true }, { key: 'amount', label: 'Valor mensal (se variar: o deste mês)', type: 'money', required: true }, { key: 'variable', label: 'O valor muda todo mês (impostos de folha, energia, água…)', type: 'bool', full: true, help: 'O app usa o valor real de cada mês e, para os próximos, repete o último.' }, { key: 'hasVars', label: 'Tem bônus ou comissão além do valor fixo', type: 'bool', full: true, help: 'Ex.: funcionário com salário e um valor por cliente. O app pergunta os detalhes em seguida.' }, { key: 'dueDay', label: 'Dia de vencimento', type: 'day' }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts }, NEW_CAT, { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE }, { key: 'revTax', label: 'É imposto sobre o faturamento da empresa?', type: 'select', options: MF.bills.TAX, help: 'Aparece em Pagamentos, mas não soma nas despesas: a receita já é contada sem ele.' }, { key: 'partnerShare', label: `Parte paga por ${partner()}`, type: 'money' }, { key: 'growth', label: 'Reajuste', type: 'select', options: GROWTH }, { key: 'monthsTxt', label: 'Só em certos meses (ex.: 12 ou 1,7)', placeholder: 'vazio = todo mês' }, { key: 'startYM', label: 'Início', type: 'ym' }, { key: 'endYM', label: 'Fim', type: 'ym' }], { category: 'outros', scope: 'pessoal', growth: 'inflacao', ...initial });
      if (!v) return; v.revTax = Number(v.revTax) || 0; if (!v.revTax) delete v.revTax; else { v.variable = true; v.scope = 'profissional'; v.partnerShare = null; if (v.revTax === 3 && !v.monthsTxt) v.monthsTxt = '1,4,7,10'; }
      const months = (v.monthsTxt || '').split(/[,; ]+/).map(Number).filter(x => x >= 1 && x <= 12); delete v.monthsTxt;
      const aym = v.actualYM || U.ymNow(); delete v.actualYM;
      if (v.variable) { v.actuals = { [aym]: v.amount }; v.growth = 'nenhum'; }
      const extra = v.hasVars && !v.variable && !v.revTax, nid = U.uid(); delete v.hasVars;
      M('Despesa fixa criada: ' + v.name, st => st.expenses.push({ id: nid, ...applyCat(st, v), months, active: true, prov: v.prov || 'inf' }));
      UI.toast(v.variable ? `"${v.name}" criada como conta mensal de valor variável: ${U.brl(v.amount)} em ${U.ymLabel(aym)}; nos próximos meses, o último valor se repete.` : `Despesa fixa "${v.name}" criada: entra todo mês nas projeções e na liquidez.`, 'ok', 6000); if (extra) await MF.valor.addPart(nid); return true;
    },
    async medicina(initial = {}) {
      const v = await UI.form(MF.w('Receita médica'), [
        { key: 'date', label: 'Data', type: 'date', required: true }, { key: 'gross', label: 'Valor bruto (R$)', type: 'money', required: true },
        { key: 'source', label: MF.w('Nome ou origem (paciente, empresa, contrato…)'), full: true }, { key: 'type', label: 'Tipo', type: 'select', options: E.workTypes(S()) }, { key: 'splitId', label: 'Divisão', type: 'select', options: [['auto', 'A padrão do tipo'], ['', 'Só meu'], ...E.splitsOf(S()).map(x => [x.id, x.name])] },
        { key: 'status', label: 'Situação', type: 'select', options: [['recebido', 'Recebido'], ['previsto', 'Previsto / a receber']] },
        { key: 'method', label: 'Forma de pagamento', type: 'select', options: [['pix', 'Pix'], ['debito', 'Débito'], ['credito', 'Crédito'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência/TED'], ['convenio', 'Convênio/repasse']] }, { key: 'installments', label: 'Parcelas (se crédito)', type: 'int', help: '1 = à vista' },
        { key: 'taxPct', label: 'Imposto % (vazio = premissa)', type: 'pct' }, { key: 'feePct', label: 'Taxa da maquininha % (vazio = tabela)', type: 'pct' }, { key: 'note', label: 'Observação', full: true }],
        { date: U.today(), type: E.workTypes(S())[0][0], splitId: 'auto', status: 'recebido', method: 'pix', installments: 1, ...initial });
      if (v && v.method !== 'credito') delete v.installments;
      if (!v) return;
      const { splitId, ...ent } = v;
      M(MF.w`Receita médica: ${v.source || v.type} ${U.brl(v.gross)}`, s => { const e = { id: U.uid(), ...ent }; if (splitId === 'auto') E.setType(s, e, e.type); else E.setSplit(s, e, splitId || null); s.medEntries.push(e); });
      UI.toast('Recebimento lançado.');
    },
    async cartao(initial = {}) {
      if (!S().cards.length) return UI.toast('Cadastre um cartão primeiro.', 'err');
      const v = await UI.form('Compra no cartão', [
        { key: 'cardId', label: 'Cartão', type: 'select', options: cardOpts, required: true }, { key: 'date', label: 'Data da compra', type: 'date', required: true },
        { key: 'desc', label: 'Descrição', required: true, full: true }, { key: 'amount', label: 'Valor da PARCELA (R$)', type: 'money', required: true },
        { key: 'total', label: 'Nº de parcelas', type: 'int' }, { key: 'firstYM', label: 'Fatura da 1ª parcela', type: 'ym', required: true },
        { key: 'category', label: 'Categoria', type: 'select', options: catOpts }, NEW_CAT, { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE },
        { key: 'recurring', label: 'É assinatura/recorrente (sem fim)', type: 'bool' }],
        { date: U.today(), total: 1, firstYM: U.addM(U.ymNow(), 1), category: 'compras', scope: 'pessoal', cardId: S().cards[0].id, ...initial });
      if (!v) return;
      M(`Compra no cartão: ${v.desc}`, s => {
        applyCat(s, v);
        s.cardItems.push({ id: U.uid(), cardId: v.cardId, desc: v.desc, amount: v.amount, n: 1, total: v.recurring ? null : Math.max(1, v.total || 1), ym: v.firstYM, recurring: !!v.recurring, category: v.category, scope: v.scope, purchaseDate: v.date, ...(v.fromReceipt ? { fromReceipt: true, prov: 'doc' } : {}) });
        const c = s.cards.find(x => x.id === v.cardId); if (c && U.isNum(c.used)) c.used = U.r2(c.used + v.amount * (v.recurring ? 1 : Math.max(1, v.total || 1)));
      });
      UI.toast('Compra registrada; parcelas futuras geradas automaticamente.'); return true;
    },
    async casal() {
      const v = await UI.form('Despesa compartilhada', [
        { key: 'date', label: 'Data', type: 'date', required: true }, { key: 'total', label: 'Valor total (R$)', type: 'money', required: true },
        { key: 'desc', label: 'Descrição', required: true, full: true }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts },
        { key: 'payer', label: 'Quem pagou', type: 'select', options: [['eu', 'Eu'], ['parceiro', partner()]] }, { key: 'method', label: 'Cartão ou conta utilizada' },
        { key: 'pctMe', label: 'Minha responsabilidade (%)', type: 'pct' }, { key: 'note', label: 'Observação', full: true }],
        { date: U.today(), category: 'mercado', payer: 'eu', pctMe: 50 });
      if (!v) return;
      M(`Despesa compartilhada: ${v.desc}`, s => s.shared.entries.push({ id: U.uid(), ...v }));
      UI.toast('Despesa compartilhada registrada.');
    },
    async extra() {
      const v = await UI.form('Receita extra', [{ key: 'date', label: 'Data', type: 'date', required: true }, { key: 'value', label: 'Valor líquido (R$)', type: 'money', required: true },
      { key: 'desc', label: 'Descrição', required: true, full: true }, { key: 'status', label: 'Situação', type: 'select', options: [['previsto', 'Previsto'], ['recebido', 'Recebido']] },
      { key: 'repeat', label: 'Repete todo mês? (ex.: parceria)', type: 'select', options: [['', 'Não, só esta vez'], ['mensal', 'Sim — usar como estimativa mensal']] }, { key: 'untilYM', label: 'Até (opcional)', type: 'ym', help: 'Para recorrentes: o valor entra nas projeções dos meses futuros. No mês corrente, lance o que de fato recebeu.' }], { date: U.today(), status: 'recebido', repeat: '' });
      if (!v) return; if (v.repeat !== 'mensal') { delete v.repeat; delete v.untilYM; } else v.status = 'previsto';
      M(`Receita extra: ${v.desc}`, s => s.extraIncomes.push({ id: U.uid(), ...v }));
    },
    async transfer(init = {}) {
      const v = await UI.form('Acerto / transferência', [{ key: 'date', label: 'Data', type: 'date', required: true }, { key: 'value', label: 'Valor (R$)', type: 'money', required: true },
      { key: 'dir', label: 'Direção', type: 'select', options: [['in', `${partner()} → eu`], ['out', `Eu → ${partner()}`]] }, { key: 'note', label: 'Observação', full: true }], { date: U.today(), dir: 'in', ...(init && init.value !== undefined ? init : {}) });
      if (!v) return; M(`Acerto com ${partner()}: ${U.brl(v.value)}`, s => s.shared.transfers.push({ id: U.uid(), ...v }));
      UI.toast('Acerto registrado (não conta como renda).');
    },
  };

  /* ============================== PAINEL ============================= */
  V.painel = root => {
    const s = S(), minOff = -U.diffM(MF.passado.first(s), U.ymNow()); ui.dashMonth = Math.max(ui.dashMonth, minOff); const ym = U.addM(U.ymNow(), ui.dashMonth); const m = E.monthCalc(s, ym); const B = E.balances(s); const H = E.health(s, m, B);
    const days = s.meta.lastBackupAt ? (Date.now() - new Date(s.meta.lastBackupAt)) / 864e5 : Infinity;
    // sincronizando pelo servidor (que guarda as 30 versões anteriores) há menos de 3 dias: o backup em arquivo é opcional, sem lembrete
    const sy = s.settings.sync || {}, onServer = sy.enabled && sy.provider === 'server' && sy.lastSyncAt && (Date.now() - new Date(sy.lastSyncAt)) < 3 * 864e5;
    if (!onServer && days > (s.settings.backupReminderDays || 7)) root.appendChild(h('div', { class: 'banner warn' }, icon('alert', 18), h('span', null, s.meta.lastBackupAt ? `Último backup há ${Math.floor(days)} dias.` : 'Você ainda não fez nenhum backup.'), btn('Fazer backup agora', MF.app.exportBackup, 'sm primary', 'download')));
    const miss = E.missing(s);
    // seletor de mês: do primeiro mês de uso até o mês seguinte ao último parcelamento
    let lastYM = U.ymNow(); for (const d of s.debts) { const e = E.debtEndYM(d); if (d.active !== false && e && e > lastYM) lastYM = e; }
    for (const it of s.cardItems) if (!it.recurring) { const e = E.itemLastYM(it); if (e > lastYM) lastYM = e; }
    const maxOff = U.diffM(U.ymNow(), U.addM(lastYM, 1)); ui.dashMonth = Math.min(ui.dashMonth, maxOff);
    const setOff = k => { ui.dashMonth = U.clamp(k, minOff, maxOff); MF.app.render(); };
    const opts = []; for (let k = minOff; k <= maxOff; k++) { const y = U.addM(U.ymNow(), k); opts.push([String(k), (k === 0 ? 'Este mês · ' : k === 1 ? 'Próximo · ' : '') + U.ymLong(y)]); }
    const picker = h('div', { class: 'month-pick' }, UI.monthBtn(-1, () => setOff(ui.dashMonth - 1)), UI.input('select', String(ui.dashMonth), v => setOff(Number(v)), { options: opts, label: 'Mês' }), UI.monthBtn(1, () => setOff(ui.dashMonth + 1)),
      ui.dashMonth ? btn('Hoje', () => setOff(0), 'sm ghost') : null);
    root.appendChild(h('div', { class: 'row-between' }, picker));
    if (ui.dashMonth < 0) return MF.passado.render(root, s, ym);
    const grossIn = m.sal.gross + m.med.gross - (m.med.partners || 0) + m.extras; const debtSvc = m.sal.loans + m.debts.own + m.cons.total;
    // o extrato do mês: um número principal, entradas × saídas na mesma escala, o resto em linhas finas
    const flowMax = Math.max(m.inflow, m.outflow, 1), flow = (label, v, color, parts) => h('div', { class: 'flow-b', role: 'img', 'aria-label': `${label}: ${U.brl(v)}` }, parts.filter(x => x[1] > 0.5).map((x, k) => h('i', { title: `${x[0]}: ${U.brl(x[1])}`, style: { width: (x[1] / flowMax * 100).toFixed(2) + '%', background: `var(--flow-${color})`, opacity: String(Math.max(0.35, 1 - k * 0.2)) } })));
    root.appendChild(h('div', { class: 'kpis stmt' },
      ui.dashMonth ? null : MF.saldos.hero(s), ui.dashMonth ? null : MF.agora.tile(s), ui.dashMonth ? null : MF.freedom.tile(s),
      kpi('Entradas do mês', money(m.inflow), { go: 'rendas', goLabel: 'as entradas, item por item', ui: { rendasTab: 'entradas', incYM: ym }, tone: 'half green', extra: flow('Entradas', m.inflow, 'in', [['Salário e extras do emprego', m.sal.net + E.jobIncome(s, ym)], [MF.w('Medicina'), m.med.net], ['Outras extras', m.extras - E.jobIncome(s, ym)], ['Outras receitas', m.bankIn]]), sub: MF.w`salário ${U.brlShort(m.sal.net + E.jobIncome(s, ym))} · medicina ${U.brlShort(m.med.net)}${m.med.net && m.med.source !== 'lançado' ? ' (estimativa)' : ''}${m.extras ? ' · extras ' + U.brlShort(m.extras) : ''}${m.bankIn ? ' · outras ' + U.brlShort(m.bankIn) : ''}` }),
      kpi('Saídas do mês', money(m.outflow), { go: 'mes', goLabel: 'Mês a mês', tone: 'half red', extra: flow('Saídas', m.outflow, 'out', [['Contas fixas', m.exp.net], ['Dívidas e consórcios', m.debts.total + m.cons.total], ['Cartões', m.cards.total], ['Dia a dia', m.variable]]), sub: `fixas ${U.brlShort(m.exp.net)} · dívidas ${U.brlShort(m.debts.total + m.cons.total)} · cartões ${U.brlShort(m.cards.total)}` }),
      MF.saldos.kpiCard(s, B, !ui.dashMonth),
      kpi('Resultado do mês', money(m.result), { go: 'mes', goLabel: 'Mês a mês', tone: (ui.dashMonth ? 'hero ' : '') + (m.result >= 0 ? 'green' : 'red'), sub: m.result < 0 ? MF.w`equilíbrio: faturar ${U.brlShort(m.medNeededGross)} na medicina` : `${U.pct(m.inflow ? m.result / m.inflow : 0)} do que entra; mês inteiro, não é o que está em conta` }),
      kpi('Patrimônio líquido', money(B.net), { go: 'patrimonio', goLabel: 'Patrimônio', tone: B.net >= 0 ? 'green' : 'red', sub: `ativos ${U.brlShort(B.assets)} − passivos ${U.brlShort(B.liabilities)}` }),
      kpi('Endividamento', U.pct(grossIn ? debtSvc / grossIn : 0), { go: 'dividas', goLabel: 'Dívidas', tone: debtSvc / grossIn > 0.3 ? 'red' : 'amber', sub: 'parcelas próprias ÷ renda bruta' })));
    const grid = h('div', { class: 'grid2' }); root.appendChild(grid);
    grid.appendChild(card('Saúde financeira', h('div', { class: 'health' }, UI.gauge(H.score, H.label),
      h('ul', { class: 'hlist' }, H.components.map(c => h('li', null, h('div', null, h('b', null, c.k), h('small', null, c.v)), UI.progress(c.score / 100, c.score >= 66 ? 'green' : c.score >= 33 ? 'amber' : 'red'))))),
      { icon: 'target', actions: formula('Como calculamos (0 a 100)', [`Média ponderada de 6 componentes, cada um de 0 a 100 pontos (mês ${U.ymLabel(ym)}):`, ...H.components.map(c => `• ${c.k} (peso ${c.w}): ${c.f} Valor: ${c.v} → ${Math.round(c.score)} pts.`)]) }));
    if (!ui.dashMonth) { const D = E.incomeBreakdown(s, ym), see = r => r.ids ? btn('Ver', () => MF.app.goTo('despesas', { ids: r.ids, cell: 'kind', ui: { despTab: 'lanc', txMonth: ym }, label: r.n, hint: 'Se algum estiver errado, mude em "O que é".' }), 'sm ghost') : null;
      const list = (L, cls) => h('ul', { class: 'inc-list ' + cls }, L.map(r => h('li', null, h('div', null, h('b', null, r.n), h('small', null, r.why)), h('span', { class: 'inc-v' }, U.brl(r.v)), see(r))));
      grid.appendChild(card(`O que entrou em ${U.ymLong(ym).split(' ')[0].toLowerCase()}`, [
        h('h4', null, `Soma nas entradas: ${U.brl(D.total)}`), D.in.length ? list(D.in, 'yes') : h('p', { class: 'muted' }, 'Nada lançado ainda.'),
        ...(D.out.length ? [h('h4', null, 'Entrou no banco, mas não soma de novo'), list(D.out, 'no')] : []),
        h('p', { class: 'muted' }, MF.w('Consulta paga na conta da empresa: junte o extrato dela e o app lança em Medicina, sem digitar uma por uma.')),
        h('div', { class: 'btns' }, btn('Conferir item por item', () => { Object.assign(ui, { rendasTab: 'entradas', incYM: ym }); MF.app.go('rendas'); }, 'sm primary', 'check'), btn('Juntar documento', () => MF.statements.open(), 'sm', 'upload'))], { icon: 'income', anchor: 'entradas' })); }
    const ins = E.insights(s);
    grid.appendChild(card('Alertas e insights' + (ins.length ? ` · ${ins.length}` : ''), h('ul', { class: 'insights' }, ins.length ? ins.map(i => h('li', { class: 'ins-' + i.level, title: i.why }, icon(i.level === 'bad' ? 'alert' : i.level === 'good' ? 'check' : i.level === 'warn' ? 'alert' : 'info', 18), h('div', null, h('span', null, i.text), h('small', null, 'Cálculo: ' + i.why)))) : h('li', null, 'Sem alertas.')), { icon: 'alert' }));
    // próximos vencimentos
    const L = E.liquidity(s, U.today(), 21); const upcoming = L.events.filter(e => !e.spread && e.amount < 0).slice(0, 10);
    grid.appendChild(card('Próximos vencimentos (21 dias)', table({ rows: upcoming, search: false, compact: true, columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'label', label: 'Item', fmt: r => h('span', null, r.label, r.nodate ? h('small', { class: 'muted' }, ' (data não informada)') : null) }, { key: 'amount', label: 'Valor', type: 'money', get: r => -r.amount }], empty: 'Nada vencendo.' }),
      { icon: 'calendar', actions: btn('Liquidez', () => MF.app.go('liquidez'), 'sm ghost') }));
    // composição das saídas
    grid.appendChild(card('Para onde vai o dinheiro · ' + U.ymLabel(ym), UI.donut([
      { label: 'Despesas fixas (líquidas)', value: m.exp.net, color: '#8b5cf6' }, { label: 'Financiamentos/empréstimos', value: m.debts.own, color: '#dc2626' },
      { label: `Consignado ${partner()}`, value: m.debts.third, color: '#f97316' }, { label: 'Consórcios', value: m.cons.total, color: '#eab308' },
      { label: 'Cartões (compromissos)', value: m.cards.total, color: '#0ea5e9' }, { label: 'Gastos variáveis (orçamento)', value: m.variable, color: '#94a3b8' }], [U.brlShort(m.outflow), 'saídas']), { icon: 'pie' }));
    // fluxo 12 meses
    const P = E.projection(s, { startYM: U.ymNow(), endYM: U.addM(U.ymNow(), 11) });
    root.appendChild(card('Entradas x saídas — próximos 12 meses (cenário ' + ({ cons: 'conservador', real: 'realista', otim: 'otimista' }[s.assumptions.medScenario] || 'realista') + ')', UI.barChart({ labels: P.months.map(x => x.ym), xFmt: U.ymLabel, series: [{ name: 'Entradas', color: '#16a34a', values: P.months.map(x => x.inflow) }, { name: 'Saídas', color: '#dc2626', values: P.months.map(x => x.outflow) }, { name: 'Saldo do mês', color: '#2563eb', values: P.months.map(x => x.result) }] }), { icon: 'chart' }));
    const ms = E.milestones(s).filter(x => x.amount >= 250).slice(0, 8);
    const g2 = h('div', { class: 'grid2' }); root.appendChild(g2);
    g2.appendChild(card('Marcos de liberação de caixa', h('ol', { class: 'timeline' }, ms.map(x => h('li', { class: x.amount > 10000 ? 'big' : '' }, h('b', null, U.ymLabel(x.freeFrom)), h('span', null, x.label.replace('Fim: ', '').replace('Fim parcelamento: ', 'Parcelamento ')), h('em', { class: 'pos' }, '+' + U.brl(x.amount) + '/mês'), x.estimated ? UI.badge('estimado', 'b-est') : null))), { icon: 'calendar' }));
    g2.appendChild(card('Patrimônio', UI.donut([
      { label: 'Investimentos', value: B.invest, color: '#2563eb' }, { label: 'Contas', value: B.cash, color: '#0ea5e9' }, { label: 'Cripto', value: B.crypto, color: '#f59e0b' },
      { label: 'Bens', value: B.physical, color: '#8b5cf6' }, { label: 'Previdência', value: B.funpresp, color: '#14b8a6' }], [U.brlShort(B.assets), 'ativos']), { icon: 'building', actions: B.cryptoUnknown ? UI.badge('cripto sem cotação em R$', 'b-est') : null }));
  };

  /* ============================== RENDAS ============================= */
  V.rendas = root => {
    root.appendChild(UI.tabs([['entradas', 'Entradas'], ['holerite', 'Holerite'], ['medicina', E.workOf(S()).area], ['acertos', 'Acertos'], ['extras', 'Extras'], ...(MF.trabalho.showFunp(S()) ? [['funpresp', 'Funpresp']] : []), ['impostos', 'Impostos (autônomo/PJ)']], ui.rendasTab, k => { ui.rendasTab = k; MF.app.render(); }));
    ({ entradas, holerite, medicina, acertos: MF.trabalho.acertos, extras, funpresp, impostos })[ui.rendasTab](root);
  };
  /** Troca "O que é" de um lançamento já gravado (com texto livre em "Outro"). */
  async function setKind(r, v) {
    const a = await MF.importer.askKind(r, v); if (!a) return MF.app.render();
    M('Lançamento: o que é', st => { const t = st.transactions.find(x => x.id === r.id); if (t) { t.kind = a.kind; t.catOk = true; t.notJob = a.kind === 'receita' && !a.kindNote; if (a.kindNote) t.kindNote = a.kindNote; else delete t.kindNote; } });
  }
  /** Tudo o que forma "Entradas do mês", item por item, para conferir e corrigir na hora. */
  function entradas(root) {
    const s = S(), cur = U.ymNow(), ym = ui.incYM = ui.incYM || cur, D = E.incomeBreakdown(s, ym), m = E.monthCalc(s, ym), F = E.incomeFlags(s, ym), twins = E.netTwins(s, ym), own = MF.importer.badOwn(s), I = E.bankIns(s, ym), share = E.accShare(s), nav = d => () => { ui.incYM = U.addM(ym, d); MF.app.render(); };
    const accName = id => (s.accounts.find(a => a.id === id) || {}).name || 'conta não informada', flagged = Object.keys(F).length;
    root.appendChild(h('div', { class: 'month-pick' }, UI.monthBtn(-1, nav(-1)), h('b', { class: 'month-lbl' }, U.ymLong(ym)), UI.monthBtn(1, nav(1))));
    root.appendChild(h('div', { class: 'kpis' }, kpi('Entradas do mês', money(D.total), { tone: 'green', sub: 'a soma dos itens abaixo' }), ...D.in.map(x => kpi(x.n, money(x.v), { tone: 'blue', sub: x.why }))));
    if (own.length) root.appendChild(h('div', { class: 'banner warn' }, icon('alert', 18), h('span', null, MF.w`${own.length} retirada(s) de cofrinho ou reserva entraram como consulta (${U.brl(U.sum(own, e => e.gross))}). É dinheiro seu, não é renda.`), btn('Corrigir', () => MF.importer.fixOwn(), 'sm primary')));
    { const b = MF.same.banner(s); if (b) root.appendChild(b); }
    if (flagged) root.appendChild(note(`${flagged} item(ns) podem estar contados errado. Eles vêm primeiro, com o motivo em "Atenção".`, 'warn'));
    const first = (a, b) => (!!F[b.id] - !!F[a.id]) || (a.date < b.date ? 1 : -1), warn = { key: 'flag', label: 'Atenção', cls: 'opt', fmt: r => { if (!F[r.id]) return ''; const med = s.medEntries.some(e => e.id === r.id), pair = med && (twins.get(r.id) || s.medEntries.find(x => x.id !== r.id && Math.abs(x.gross - r.gross) < 0.005 && Math.abs(U.daysBetween(x.date, r.date)) <= 1));
      return h('div', { class: 'flag-b' }, h('b', { class: 'warn-t' }, F[r.id]), h('div', { class: 'btns' }, btn('Está certo', () => M('Conferido: está certo', st => { const x = (med ? st.medEntries : st.transactions).find(z => z.id === r.id); if (x) x.flagOk = true; }), 'sm', 'check'), pair ? btn('É o mesmo', () => joinMed(r, pair), 'sm ghost') : null)); } };
    /** Fica um só recebimento: o que você lançou (ou o primeiro). A diferença vira a taxa real da maquininha. */
    const joinMed = async (r, k) => { if (await UI.confirmBox(`Juntar os dois num só? Fica "${k.source || 'recebimento'}" de ${U.fmtDate(k.date)}, ${U.brl(k.gross)}${k.gross - r.gross > 0.005 ? `, com a taxa real de ${U.brl(k.gross - r.gross)}` : ''}. O outro sai da soma.`, { ok: 'Juntar' })) { M('Recebimentos juntados', st => MF.importer.reclassMed(st, r.id, 'x:igual', k.id)); UI.toast('Pronto: conta uma vez só.'); } };
    const MOPT = r => [...E.workTypes(s), ['x:transferencia', 'Não é renda: dinheiro meu (cofrinho, transferência)'], ['x:estorno', 'Não é renda: estorno ou devolução'], ['x:receita', MF.w('Não é paciente: outra receita da empresa')], ['x:repetido', 'Repetido: já lancei este recebimento…'], ...(r.type && !E.workTypes(s).some(t => t[0] === r.type) ? [[r.type, r.type]] : [])];
    const editMed = async (r, k, v) => {
      if (k === 'split') return MF.trabalho.setSplit(r, v);
      if (k !== 'type') return editRow('medEntries', MF.w('Receita médica'))(r, k, v);
      if (v === 'x:repetido') { const C = s.medEntries.filter(x => x.id !== r.id && x.status !== 'cancelado' && Math.abs(U.daysBetween(x.date, r.date)) <= 15).sort((a, b) => Math.abs(a.gross - r.gross) - Math.abs(b.gross - r.gross)).slice(0, 12); MF.app.render();
        if (!C.length) return UI.alertBox('Nenhum outro recebimento por perto', MF.w('Não há outro recebimento de Medicina a até 15 dias deste.'));
        const f = await UI.form('É o mesmo que qual?', [{ key: 'k', label: 'Recebimento que fica', type: 'select', required: true, full: true, options: C.map(x => [x.id, `${U.fmtDate(x.date)} · ${x.source || 'recebimento'} · ${U.brl(x.gross)}`]) }], { k: C[0].id }); return f ? joinMed(r, C.find(x => x.id === f.k)) : undefined; }
      M('Recebimento reclassificado', st => MF.importer.reclassMed(st, r.id, v)); if (v.startsWith('x:')) UI.toast(MF.w('Saiu de Medicina e não soma mais como consulta. O lançamento continua no extrato.'), 'ok', 5000); };
    const kinds = r => MF.importer.natRow(false, r).filter(o => !/^(ja_)?medicina$/.test(o[0]) || o[0] === r.kind);
    const txT = L => table({ rows: L.slice().sort(first), compact: true, stack: true, openRow: r => !!F[r.id], brief: r => [MF.smart.short(r), `${U.fmtDate(r.date).slice(0, 5)}, ${MF.money.GROUPS[MF.money.groupOf(r)]}${r.ask ? ' (confirme)' : ''}`, U.brl(r.amount), !E.NEUTRAL.has(r.kind)], search: L.length > 15, hay: r => r.desc, onEdit: (r, k, v) => setKind(r, v), columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'nick', label: 'Descrição', get: MF.smart.short }, { key: 'acc', label: 'Conta', filter: true, get: r => (MF.smart.accNick(s, r.accountId) || accName(r.accountId)) + (share(r.accountId) < 1 ? ` (conta ${U.numMax(share(r.accountId) * 100, 2)}%)` : '') }, { key: 'amount', label: 'Valor', type: 'money' },
      { key: 'kind', label: 'O que é', type: 'select', filter: true, get: MF.importer.kindVal, options: kinds, editable: r => !r.medEntryId }, warn] });
    const job = E.jobTx(s, ym), yes = I.filter(t => E.inKind(s, ym, t) === 'receita' && !job.includes(t)), no = I.filter(t => E.inKind(s, ym, t) !== 'receita');
    if (yes.length) root.appendChild(card(`Outras receitas do banco · ${U.brl(m.bankIn)}`, [h('p', { class: 'muted' }, 'Soma nas entradas. Se algum não for renda, mude em "O que é" e o total muda na hora.'), txT(yes)], { icon: 'bank', anchor: 'inc-banco' }));
    const med = E.medEntriesOf(s, ym);
    { const b = MF.servicos.banner(s); if (b) root.appendChild(b); const c = MF.servicos.monthCard(s, ym); if (c) root.appendChild(c); }
    root.appendChild(card(MF.w`Medicina · ${U.brl(m.med.net)}`, med.length ? [h('p', { class: 'muted' }, 'Dê o nome que quiser e diga o que é cada um. Se um recebimento é dividido com alguém, escolha a divisão: só a sua parte conta. O que não for renda sai da soma, sem sumir do extrato.'),
      m.med.partners > 0.005 ? note(h('span', null, `Parte de outras pessoas neste mês: ${U.brl(m.med.partners)}. Não conta como renda sua. `, h('button', { type: 'button', class: 'linkbtn', on: { click: () => { ui.rendasTab = 'acertos'; MF.app.render(); } } }, 'Ver acertos'))) : null,
      table({ rows: med.slice().sort(first), compact: true, stack: true, search: med.length > 15, onEdit: editMed, onDelete: delRow('medEntries', MF.w('Receita médica')), columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'source', label: 'Nome', editable: true }, { key: 'type', label: 'O que é', type: 'select', editable: true, options: MOPT, get: r => r.type || 'outro' }, { key: 'split', label: 'Divisão', type: 'select', editable: true, get: MF.trabalho.splitVal, options: MF.trabalho.splitOpts }, { key: 'gross', label: 'Bruto', type: 'money', editable: true }, { key: 'net', label: 'Líquido (meu)', type: 'money', get: r => E.entryNet(s, r).net }, warn] })].filter(Boolean)
      : note(m.med.net ? MF.w('É só uma estimativa: não há consulta lançada neste mês. Junte o extrato da conta da empresa para usar os valores reais.') : 'Nada lançado neste mês.'), { icon: 'income', anchor: 'inc-med' }));
    const ex = s.extraIncomes.filter(e => e.repeat !== 'mensal' && U.ymOf(e.date) === ym && e.status !== 'cancelado');
    root.appendChild(card(`Salário e extras · ${U.brl(m.sal.net + m.extras)}`, [table({ rows: [{ n: `Salário líquido (contracheque de ${m.sal.comp ? U.ymLabel(m.sal.comp) : '—'})`, v: m.sal.net }, ...ex.map(e => ({ n: `${U.fmtDate(e.date)} · ${e.desc}`, v: e.value }))], search: false, compact: true, columns: [{ key: 'n', label: 'Item' }, { key: 'v', label: 'Valor', type: 'money' }] }),
      job.length ? h('h4', { class: 'form-sec' }, 'Também pago pelo seu emprego') : null, job.length ? txT(job) : null,
      h('div', { class: 'btns' }, btn('Abrir o holerite', () => { ui.rendasTab = 'holerite'; MF.app.render(); }, 'sm ghost'), btn('Abrir extras', () => { ui.rendasTab = 'extras'; MF.app.render(); }, 'sm ghost'))].filter(Boolean), { icon: 'file', anchor: 'inc-salario' }));
    if (no.length) root.appendChild(card(`Entrou no banco e não soma · ${U.brl(U.sum(D.out, x => x.v))}`, [h('p', { class: 'muted' }, MF.w('Lucros da empresa, transferências, devoluções e o que já está em Medicina ou no salário. Se algum for renda de verdade, mude em "O que é".')), txT(no)], { icon: 'refresh', anchor: 'inc-fora' }));
    { const c = MF.money.fateCard(s, ym); if (c) root.appendChild(c); }
    { const c = MF.money.pathCard(s, ym); if (c) root.appendChild(c); }
    const by = s.accounts.filter(a => a.holder !== 'pj').map(a => ({ id: a.id, name: a.name, holder: a.holder || 'pf', v: U.sum(yes.filter(t => t.accountId === a.id), t => t.amount * share(a.id)) }));
    if (by.length) root.appendChild(card('De quem é cada conta', [h('p', { class: 'muted' }, 'Conta que é de outra pessoa, mesmo que esteja no seu CPF como conjunta: marque aqui e tudo dela sai dos seus totais.'),
      table({ rows: by, search: false, compact: true, stack: true, onEdit: editRow('accounts', 'Conta'), columns: [{ key: 'name', label: 'Conta' }, { key: 'v', label: 'Receitas somadas no mês', type: 'money' }, { key: 'holder', label: 'De quem é', type: 'select', editable: true, options: MF.importer.HOLD }] })], { icon: 'users', anchor: 'inc-contas' }));
  }
  function holerite(root) {
    const s = S(); const list = [...s.payslips].sort((a, b) => a.comp < b.comp ? 1 : -1);
    if (!ui.psSel || !s.payslips.find(p => p.id === ui.psSel)) ui.psSel = (list.find(p => p.items.length) || list[0] || {}).id;
    const p = s.payslips.find(x => x.id === ui.psSel);
    const BEH = [['cresce', 'Cresce com reajuste'], ['fixo', 'Fixo'], ['proporcional', 'Proporcional (cresce)'], ['ir', 'Imposto de renda'], ['emprestimo', 'Empréstimo em folha']];
    root.appendChild(h('div', { class: 'row-between' }, h('div', { class: 'chips' }, list.map(x => h('button', { type: 'button', class: 'chip' + (x.id === ui.psSel ? ' on' : ''), on: { click: () => { ui.psSel = x.id; MF.app.render(); } } }, U.ymLabel(x.comp) + (x.kind === 'natalina' ? ' · 13º' : '')))),
      h('div', { class: 'btns' }, btn('Novo contracheque', async () => {
        const v = await UI.form('Novo contracheque', [{ key: 'comp', label: 'Competência', type: 'ym', required: true }, { key: 'copy', label: 'Copiar rubricas do mais recente', type: 'bool' }], { comp: U.ymNow(), copy: true }); if (!v) return;
        const base = E.latestPayslip(s); const id = U.uid();
        M('Contracheque criado ' + v.comp, st => st.payslips.push({ id, comp: v.comp, payDay: base ? base.payDay : 22, items: v.copy && base ? U.clone(base.items) : [], prov: 'inf' })); ui.psSel = id; MF.app.render();
      }, 'sm', 'plus'))));
    if (!p) { root.appendChild(note('Nenhum contracheque cadastrado.')); return; }
    const R = p.items.filter(i => i.type === 'R'), D = p.items.filter(i => i.type === 'D');
    const gross = U.sum(R, i => i.value), ded = U.sum(D, i => i.value);
    const editIt = (row, key, val) => M(`Rubrica ${row.desc}: ${key}`, st => { const pp = st.payslips.find(x => x.id === p.id); const it = pp.items[p.items.indexOf(row)]; if (it) it[key] = val; });
    const delIt = async row => { if (await UI.confirmBox(`Excluir a rubrica "${row.desc}"?`, { danger: true })) M('Rubrica excluída', st => { const pp = st.payslips.find(x => x.id === p.id); pp.items.splice(p.items.indexOf(row), 1); }); };
    root.appendChild(h('div', { class: 'kpis' }, kpi('Bruto', money(p.items.length ? gross : p.gross), { tone: 'green' }), kpi('Descontos', money(p.items.length ? ded : p.deductions), { tone: 'red' }), kpi('Líquido', money(p.items.length ? gross - ded : p.net), { tone: 'blue', sub: `pago no dia ${p.payDay || 22}` }),
      kpi('Consignados em folha', money(U.sum(D.filter(i => i.behavior === 'emprestimo'), i => i.value)), { tone: 'amber', sub: 'já descontados — não somar de novo' })));
    if (p.items.length && U.isNum(p.net) && Math.abs(gross - ded - p.net) > 0.01) root.appendChild(note(`Atenção: soma das rubricas (${U.brl(gross - ded)}) difere do líquido do documento (${U.brl(p.net)}).`, 'warn'));
    if (p.note) root.appendChild(note(p.note));
    const cols = [{ key: 'code', label: 'Código', editable: true, size: 6 }, { key: 'desc', label: 'Rubrica', editable: true }, { key: 'value', label: 'Valor', type: 'money', editable: true },
    { key: 'behavior', label: 'Na projeção', type: 'select', options: BEH, editable: true }, { key: 'debtId', label: 'Dívida vinculada', type: 'select', allowEmpty: true, options: () => s.debts.map(d => [d.id, d.name]), editable: r => r.behavior === 'emprestimo' }];
    root.appendChild(h('div', { class: 'grid2' },
      card('Rendimentos', table({ rows: R, columns: cols.filter(c => c.key !== 'debtId'), onEdit: editIt, onDelete: delIt, search: false }), { icon: 'income', actions: btn('Rubrica', () => M('Rubrica adicionada', st => st.payslips.find(x => x.id === p.id).items.push({ code: '', desc: 'Nova rubrica', type: 'R', value: 0, behavior: 'cresce' })), 'sm ghost', 'plus') }),
      card('Descontos', table({ rows: D, columns: cols, onEdit: editIt, onDelete: delIt, search: false }), { icon: 'expense', actions: btn('Desconto', () => M('Desconto adicionado', st => st.payslips.find(x => x.id === p.id).items.push({ code: '', desc: 'Novo desconto', type: 'D', value: 0, behavior: 'fixo' })), 'sm ghost', 'plus') })));
    root.appendChild(h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Quem paga meu salário'), UI.input('text', s.profile.employer || [...E.employers(s)].map(x => x.replace(/^./, y => y.toUpperCase()))[0] || '', v => M('Quem paga o salário', st => { st.profile.employer = v; }), { placeholder: 'como aparece no extrato' })), h('label', { class: 'fld' }, h('span', null, 'Dia do pagamento'), UI.input('day', p.payDay, v => M('Dia de pagamento', st => { st.payslips.find(x => x.id === p.id).payDay = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Reajuste anual (%)'), UI.input('pct', s.assumptions.salaryGrowthPct, v => M('Reajuste salarial', st => { st.assumptions.salaryGrowthPct = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Reajustes a partir de'), UI.input('ym', s.assumptions.salaryGrowthStartYM, v => M('Início reajustes', st => { st.assumptions.salaryGrowthStartYM = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Alíquota marginal IR (%)'), UI.input('pct', s.assumptions.irMarginalPct, v => M('IR marginal', st => { st.assumptions.irMarginalPct = v; }))),
      btn('Excluir este contracheque', async () => { if (await UI.confirmBox('Excluir este contracheque?', { danger: true })) M('Contracheque excluído', st => { st.payslips = st.payslips.filter(x => x.id !== p.id); }); }, 'sm danger ghost', 'trash')));
    const months = []; for (let k = 0; k < 84; k++) months.push(U.addM(U.ymNow(), k));
    const proj = months.map(ym => E.salaryFor(s, ym));
    root.appendChild(card('Salário líquido projetado (7 anos)', UI.lineChart({ labels: months, series: [{ name: 'Líquido', color: '#16a34a', values: proj.map(x => x.net) }, { name: 'Bruto', color: '#2563eb', values: proj.map(x => x.gross), dash: '5 4' }, { name: 'Consignados em folha', color: '#dc2626', values: proj.map(x => x.loans) }],
      markers: s.debts.filter(d => d.payroll).map(d => ({ at: U.addM(E.debtEndYM(d), 1), label: 'libera ' + d.name.replace('Consignado ', '') })) }),
      { icon: 'chart', actions: formula(null, ['Rubricas "cresce" × (1 + reajuste)^anos (aplicado a cada janeiro a partir da data escolhida).', 'Descontos "proporcional" (ex.: Funpresp) crescem junto; "fixo" (PSS teto, Sindjus, Pró-Social) ficam constantes.', 'IR projetado = IR do contracheque + alíquota marginal × (aumento das rubricas tributáveis − aumento dos descontos dedutíveis). É aproximação — o IR real depende da tabela vigente.', 'Empréstimo em folha some no mês seguinte à última parcela da dívida vinculada: o valor volta para o salário líquido. Nunca é descontado de novo no fluxo de caixa.']) }));
    root.appendChild(card('Histórico', table({ rows: list, search: false, columns: [{ key: 'comp', label: 'Competência', type: 'ym' }, { key: 'kind', label: 'Tipo', fmt: r => r.kind === 'natalina' ? 'Gratificação natalina' : 'Mensal' }, { key: 'gross', label: 'Bruto', type: 'money', get: r => r.items.length ? U.sum(r.items.filter(i => i.type === 'R'), i => i.value) : r.gross }, { key: 'deductions', label: 'Descontos', type: 'money', get: r => r.items.length ? U.sum(r.items.filter(i => i.type === 'D'), i => i.value) : r.deductions }, { key: 'net', label: 'Líquido', type: 'money', get: r => r.items.length ? U.sum(r.items, i => i.type === 'R' ? i.value : -i.value) : r.net }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) || '—' }] })));
  }
  function medicina(root) {
    const s = S(), A = s.assumptions;
    const recv = E.medMonthly(s, 'gross', ['recebido']); const all = E.medMonthly(s, 'gross', ['recebido', 'previsto']);
    const cur = U.ymNow();
    root.appendChild(h('div', { class: 'kpis' },
      kpi('Base de referência (antes dos impostos)', money(s.medBaseline.monthlyGross), { tone: 'green', sub: 'média financeira — não a fiscal' }),
      kpi('Média fiscal (notas emitidas)', money(s.medFiscal.length ? U.sum(s.medFiscal, x => x.gross) / s.medFiscal.length : null), { tone: 'blue', sub: `${s.medFiscal.length} meses · faturamento ≠ recebido` }),
      kpi('Média móvel 3m (recebido)', money(E.movingAvg(recv, cur, 3)), { sub: '6m ' + U.brl(E.movingAvg(recv, cur, 6)) + ' · 12m ' + U.brl(E.movingAvg(recv, cur, 12)) }),
      kpi('Recebido em ' + U.ymLabel(cur), money(recv[cur] || 0), { tone: 'green', sub: 'previsto + recebido: ' + U.brl(all[cur] || 0) }),
      (() => { const fx = s.medFiscal.filter(x => x.count); const g = U.sum(fx, x => x.gross), n = U.sum(fx, x => x.count); const rec = s.medEntries.filter(e => e.status === 'recebido'); const tk = n ? g / n : rec.length ? U.sum(rec, e => e.gross) / rec.length : null;
        return kpi('Ticket médio', money(tk), { sub: n ? `${n} notas válidas em ${fx.length} meses` : rec.length ? `${rec.length} recebimentos` : 'importe o relatório de notas' }); })()));
    const scen = h('div', { class: 'form-inline' },
      ...[['cons', 'Conservador'], ['real', 'Realista'], ['otim', 'Otimista']].map(([k, l]) => h('label', { class: 'fld' }, h('span', null, `${l} (bruto/mês)`), UI.input('money', A.medScenarios[k], v => M(MF.w('Cenário medicina ') + l, st => { st.assumptions.medScenarios[k] = v; if (k === 'real') st.medBaseline.monthlyGross = v; })), h('small', null, 'após impostos e taxas: ' + U.brl(U.isNum(A.medScenarios[k]) ? A.medScenarios[k] * (1 - A.medTaxPct / 100 - E.medFeeAvgPct(s).pct / 100) : null)))),
      h('label', { class: 'fld' }, h('span', null, 'Cenário usado no app'), UI.input('select', A.medScenario, v => M('Cenário ativo', st => { st.assumptions.medScenario = v; }), { options: [['cons', 'Conservador'], ['real', 'Realista'], ['otim', 'Otimista']] })),
      h('label', { class: 'fld' }, h('span', null, 'Impostos médios (%)'), UI.input('pct', A.medTaxPct, v => M(MF.w('Alíquota medicina'), st => { st.assumptions.medTaxPct = v; }))),
      h('label', { class: 'fld' }, h('span', null, 'Crescimento anual (%)'), UI.input('pct', A.medGrowthPct, v => M(MF.w('Crescimento medicina'), st => { st.assumptions.medGrowthPct = v; }))));
    root.appendChild(MF.forecast.historyCard(s));
    root.appendChild(card('Cenários e premissas', [scen, note('Cenários conservador e otimista são premissas de simulação, não rendimentos garantidos. Meses que tiverem lançamentos usam os lançamentos; os demais usam o cenário ativo.')], { icon: 'target' }));
    // taxas da maquininha
    const feeAvg = E.medFeeAvgPct(s); const F = A.cardFees || {};
    const ffld = (k, label) => h('label', { class: 'fld' }, h('span', null, label), UI.input('pct', F[k], v => { if (U.isNum(v) && (v < 0 || v > 30)) { UI.toast('Use um valor entre 0% e 30%.', 'err'); MF.app.render(); return; } M('Taxa da maquininha: ' + label, st => { st.assumptions.cardFees = { ...(st.assumptions.cardFees || {}), [k]: v }; }); }));
    root.appendChild(card('Taxas da maquininha (cartão e Pix)', [h('div', { class: 'form-inline' }, ffld('pix', 'Pix (%)'), ffld('debito', 'Débito (%)'), ffld('credito1', 'Crédito à vista (%)'), ffld('credito2a6', 'Crédito 2 a 6x (%)'), ffld('credito7a12', 'Crédito 7 a 12x (%)')),
      h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Taxa média usada nas projeções (%)'), UI.input('pct', A.medCardFeeAuto === false ? A.medCardFeeAvgPct : U.r2(feeAvg.pct), v => M('Taxa média da maquininha', st => { st.assumptions.medCardFeeAvgPct = v; st.assumptions.medCardFeeAuto = !U.isNum(v) ? true : false; })),
        h('small', null, `origem: ${feeAvg.src}${A.medCardFeeAuto === false ? ' · ' : ''}`, A.medCardFeeAuto === false ? h('a', { href: '#', on: { click: e => { e.preventDefault(); M('Taxa média automática', st => { st.assumptions.medCardFeeAuto = true; }); } } }, 'voltar ao automático') : null))),
      note('Copie as taxas do contrato ou do app da sua maquininha (com antecipação, se você recebe tudo de uma vez). Cada recebimento usa a taxa da forma de pagamento escolhida; meses futuros usam a taxa média — calculada sozinha a partir dos últimos 6 meses de lançamentos com forma de pagamento. Recebimentos sem forma de pagamento (ex.: importados das notas fiscais) também usam a média. Líquido = bruto − imposto − taxa.')], { icon: 'card' }));
    const rows = [...s.medEntries].sort((a, b) => a.date < b.date ? 1 : -1);
    root.appendChild(card('Lançamentos (por dia, fonte e tipo)', table({
      rows, placeholder: 'Buscar fonte, tipo…', onEdit: (r, k, v) => k === 'split' ? MF.trabalho.setSplit(r, v) : k === 'type' ? M('Tipo do recebimento', st => MF.importer.reclassMed(st, r.id, v)) : editRow('medEntries', MF.w('Receita médica'))(r, k, v), onDelete: delRow('medEntries', MF.w('Receita médica')),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'source', label: 'Fonte', editable: true }, { key: 'type', label: 'Tipo', editable: true, type: 'select', options: E.workTypes(s) }, { key: 'split', label: 'Divisão', type: 'select', editable: true, get: MF.trabalho.splitVal, options: MF.trabalho.splitOpts },
      { key: 'gross', label: 'Bruto', type: 'money', editable: true, sum: true }, { key: 'method', label: 'Pagamento', type: 'select', editable: true, options: [['', '—'], ...[['pix', 'Pix'], ['debito', 'Débito'], ['credito', 'Crédito'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência/TED'], ['convenio', 'Convênio/repasse']]] }, { key: 'installments', label: 'Parc.', type: 'int', editable: r => r.method === 'credito' },
      { key: 'taxPct', label: 'Imposto %', type: 'pct', editable: true }, { key: 'fee', label: 'Taxa maquininha', type: 'money', get: r => E.entryNet(s, r, feeAvg).fee, sum: true }, { key: 'partners', label: 'Dos outros', type: 'money', get: r => E.entryNet(s, r, feeAvg).partners, sum: true }, { key: 'net', label: 'Líquido (meu)', type: 'money', get: r => E.entryNet(s, r, feeAvg).net, sum: true },
      { key: 'status', label: 'Situação', type: 'select', editable: true, options: [['recebido', 'Recebido'], ['previsto', 'Previsto'], ['cancelado', 'Cancelado']] }],
      empty: MF.w('Nenhuma receita lançada. Use o botão "+" para lançar consultas e outros recebimentos.'),
    }), { icon: 'income', actions: btn('Lançar', MF.forms.medicina, 'sm primary', 'plus') }));
    // resumo mensal: faturado x recebido x impostos x despesas profissionais x lucro
    const months = []; for (let k = 11; k >= 0; k--) months.push(U.addM(cur, -k));
    const fiscal = Object.fromEntries(s.medFiscal.map(x => [x.ym, x.gross]));
    const prof = ym => U.sum(E.expensesFor(s, ym).items.filter(x => x.e.scope === 'profissional'), x => x.net) + U.sum(E.myDebts(s).filter(d => d.scope === 'profissional' && E.debtActive(d, ym)), d => d.payment);
    const rowsM = months.map(ym => { const r = recv[ym] || 0; const rec = E.medEntriesOf(s, ym).filter(e => e.status === 'recebido').map(e => E.entryNet(s, e)); const tx = U.sum(rec, x => x.tax), fee = U.sum(rec, x => x.fee), part = U.sum(rec, x => x.partners); return { part, ym, fiscal: fiscal[ym] ?? null, recv: r, tax: tx, fee, prof: prof(ym), lucro: r - tx - fee - part - prof(ym), ma3: E.movingAvg(recv, ym, 3) }; });
    root.appendChild(card('Faturamento, recebimento e lucro efetivo — 12 meses', [
      UI.barChart({ labels: months, xFmt: U.ymLabel, series: [{ name: 'Faturado (notas)', color: '#93c5fd', values: rowsM.map(r => r.fiscal || 0) }, { name: 'Recebido', color: '#16a34a', values: rowsM.map(r => r.recv) }, { name: 'Lucro efetivo', color: '#2563eb', values: rowsM.map(r => r.recv ? r.lucro : 0) }] }),
      table({ rows: rowsM, search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'fiscal', label: 'Faturado (fiscal)', type: 'money' }, { key: 'recv', label: 'Recebido', type: 'money' }, { key: 'tax', label: 'Impostos', type: 'money' }, { key: 'fee', label: 'Taxa maquininha', type: 'money' }, { key: 'part', label: 'Parte dos sócios', type: 'money' }, { key: 'prof', label: 'Despesas profissionais', type: 'money' }, { key: 'lucro', label: 'Lucro efetivo', type: 'money' }, { key: 'ma3', label: 'Média móvel 3m', type: 'money' }] }),
      formula(null, ['Faturado = notas fiscais emitidas (histórico informado). Não é somado à média financeira e não equivale ao que entrou na conta.', 'Recebido = lançamentos com situação "Recebido". Impostos = recebido × alíquota (do lançamento ou da premissa).', 'Despesas profissionais = despesas fixas marcadas como "Profissional" (ex.: secretária, custos PJ) + parcelas de dívidas profissionais (equipamentos).', 'Taxa maquininha = taxa da forma de pagamento de cada recebimento (Pix, débito, crédito à vista ou parcelado); sem forma informada, a taxa média.', 'Lucro efetivo = recebido − impostos − taxas da maquininha − despesas profissionais. Médias móveis de 3, 6 e 12 meses consideram apenas meses com recebimento.'])], { icon: 'chart' }));
    root.appendChild(card('Histórico fiscal (notas emitidas)', table({ rows: s.medFiscal, search: false, onEdit: (r, k, v) => M('Histórico fiscal', st => { const x = st.medFiscal.find(q => q.ym === r.ym); if (x) x[k] = v; }), onDelete: r => M('Mês fiscal excluído', st => { st.medFiscal = st.medFiscal.filter(q => q.ym !== r.ym); }), columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'gross', label: 'Valor bruto das notas', type: 'money', editable: true, sum: true }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) }] }),
      { actions: btn('Mês', async () => { const v = await UI.form('Mês fiscal', [{ key: 'ym', label: 'Mês', type: 'ym', required: true }, { key: 'gross', label: 'Valor bruto', type: 'money', required: true }]); if (v) M('Mês fiscal adicionado', st => { st.medFiscal.push({ ...v, prov: 'inf' }); st.medFiscal.sort((a, b) => a.ym < b.ym ? -1 : 1); }); }, 'sm ghost', 'plus') }));
    root.appendChild(pjTaxCard(s));
  }
  function extras(root) {
    const s = S();
    root.appendChild(card('Receitas extraordinárias', table({ rows: s.extraIncomes, onEdit: editRow('extraIncomes', 'Receita extra'), onDelete: delRow('extraIncomes', 'Receita extra'),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'desc', label: 'Descrição', editable: true }, { key: 'value', label: 'Valor líquido', type: 'money', editable: true, sum: true }, { key: 'repeat', label: 'Repete', type: 'select', editable: true, options: [['', 'Não'], ['mensal', 'Todo mês']] }, { key: 'untilYM', label: 'Até', type: 'ym', editable: r => r.repeat === 'mensal' }, { key: 'status', label: 'Situação', type: 'select', editable: true, options: [['previsto', 'Previsto'], ['recebido', 'Recebido'], ['cancelado', 'Cancelado']] }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) }] }),
      { icon: 'plus', actions: btn('Adicionar', MF.forms.extra, 'sm primary', 'plus') }));
    root.appendChild(note('Previsões ficam marcadas como "Previsto" até você confirmar. Vendas de investimentos, transferências entre contas próprias e acertos com o(a) parceiro(a) NÃO são receitas — não lance aqui.'));
  }
  function funpresp(root) {
    const s = S(), f = s.funpresp, A = s.assumptions;
    const set = k => v => M('Funpresp: ' + k, st => { st.funpresp[k] = v; });
    root.appendChild(card('Funpresp-Jud', h('div', { class: 'form-inline' },
      h('label', { class: 'fld' }, h('span', null, 'Início das contribuições'), UI.input('ym', f.startYM, set('startYM'))),
      h('label', { class: 'fld' }, h('span', null, 'Contribuição própria/mês'), UI.input('money', f.ownContribution, set('ownContribution'))),
      h('label', { class: 'fld' }, h('span', null, 'Contrapartida patrocinador (estimada)'), UI.input('money', f.sponsorContribution, set('sponsorContribution'))),
      h('label', { class: 'fld' }, h('span', null, 'Percentual (%)'), UI.input('pct', f.pct, set('pct'))),
      h('label', { class: 'fld' }, h('span', null, 'Saldo individual (extrato)'), UI.input('money', f.balance, set('balance'))),
      h('label', { class: 'fld' }, h('span', null, 'Data do saldo'), UI.input('date', f.balanceDate, set('balanceDate'))),
      h('label', { class: 'fld' }, h('span', null, 'Benefício Especial (R$/mês)'), UI.input('money', f.specialBenefit, set('specialBenefit'))),
      h('label', { class: 'fld' }, h('span', null, 'Rentabilidade anual (%)'), UI.input('pct', A.funprespReturnPct, v => M('Rentabilidade Funpresp', st => { st.assumptions.funprespReturnPct = v; })))), { icon: 'building' }));
    if (f.note) root.appendChild(note(f.note));
    root.appendChild(note('A contribuição própria já é descontada no contracheque — não é somada de novo como despesa. Previdência complementar NÃO conta como reserva de emergência. Contribuição bruta ≠ reserva efetiva (há custeios do plano): use o extrato para o saldo real.', 'warn'));
    if (!f.startYM) return;
    const P = E.projection(s, {}); const pts = P.months.filter((x, i) => i % 12 === 0 || i === P.months.length - 1);
    root.appendChild(card('Evolução projetada (contribuições + rentabilidade)', [UI.lineChart({ labels: pts.map(x => x.ym), series: [{ name: 'Saldo Funpresp (nominal)', color: '#14b8a6', values: pts.map(x => x.funp) }, { name: 'Saldo (real, descontada inflação)', color: '#0f766e', dash: '5 4', values: pts.map(x => x.funp / x.deflator) }], area: true }),
      formula(null, [`Contribuição combinada = própria + patrocinador = ${U.brl((f.ownContribution || 0) + (f.sponsorContribution || 0))}/mês, reajustada junto com o salário.`, `Saldo(t+1) = saldo(t) × (1 + r_mensal) + contribuição. r anual = ${U.isNum(A.funprespReturnPct) ? A.funprespReturnPct + '%' : 'não definida (0%)'}.`, `Saldo inicial = ${U.isNum(f.balance) ? U.brl(f.balance) : 'não confirmado (usamos 0)'}. Custeios administrativos não descontados.`])], { icon: 'chart' }));
  }
  function impostos(root) {
    const s = S(), A = s.assumptions;
    const st = MF.uiState.tax = MF.uiState.tax || { gross: A.medScenarios.real || s.medBaseline.monthlyGross || 0, livro: 0, inss: 0 };
    const res = h('div');
    const calc = () => {
      UI.clear(res);
      const pj = st.gross * (A.pjTaxPct || 0) / 100;
      const base = Math.max(0, st.gross - st.livro - st.inss); const ir = E.irMonthly(s, base);
      UI.put(res, h('div', { class: 'kpis' }, kpi('PJ (alíquota efetiva)', money(pj), { tone: 'red', sub: `${U.numMax(A.pjTaxPct, 2)}% sobre o faturamento` }), kpi('Carnê-leão (pessoa física)', money(ir), { tone: 'red', sub: `base ${U.brl(base)} · efetiva ${U.pct(st.gross ? ir / st.gross : 0)}` }), kpi('Diferença', money(ir + st.inss - pj), { tone: 'amber', sub: 'carnê-leão + INSS − PJ' })));
    };
    const f = (k, l) => h('label', { class: 'fld' }, h('span', null, l), UI.input('money', st[k], v => { st[k] = v || 0; calc(); }));
    root.appendChild(card(MF.w('Simulador de impostos sobre a renda médica'), [h('div', { class: 'form-inline' }, f('gross', 'Faturamento mensal'), f('livro', 'Despesas dedutíveis (livro-caixa)'), f('inss', 'INSS autônomo (R$/mês)'),
      h('label', { class: 'fld' }, h('span', null, 'Alíquota PJ (%)'), UI.input('pct', A.pjTaxPct, v => M('Alíquota PJ', x => { x.assumptions.pjTaxPct = v; })))), res,
    note('Simulação. Regras tributárias (Simples/Lucro Presumido, fator R, carnê-leão, INSS de autônomo para servidor) devem ser conferidas com seu contador.', 'warn')], { icon: 'file' }));
    calc();
    root.appendChild(card('Tabela progressiva mensal do IR (editável)', [table({ rows: A.irTable.map((r, i) => ({ ...r, i })), search: false, onEdit: (r, k, v) => M('Tabela IR', x => { x.assumptions.irTable[r.i][k] = v; }), columns: [{ key: 'upTo', label: 'Base até (vazio = acima)', type: 'money', editable: true }, { key: 'rate', label: 'Alíquota %', type: 'pct', editable: true }, { key: 'deduct', label: 'Parcela a deduzir', type: 'money', editable: true }] }),
      note('Valores iniciais: tabela mensal de 2026 (Lei 15.191/2025). A redução da Lei 15.270/2025 (isenção até R$ 5 mil e redutor até R$ 7.350) não se aplica a bases maiores. Confira anualmente.')], { icon: 'file' }));
  }

  /* ------------------- impostos da PJ pagos por guia ------------------- */
  function pjTaxCard(s) {
    const ef = E.pjEffectiveTax(s); const A = s.assumptions;
    const rows = ef.rows.slice().reverse().map(r => ({ ...r, kinds: r.items.map(t => t.type).filter(Boolean).join(' + ') }));
    return card('Impostos da PJ (guias pagas)', [
      h('div', { class: 'kpis' }, kpi('Alíquota da premissa', U.numMax(A.medTaxPct, 2) + '%', { tone: 'blue', sub: 'usada nos meses sem guias completas' }),
        kpi('Alíquota efetiva real', ef.pct === null ? '—' : U.numMax(ef.pct, 2) + '%', { tone: ef.pct === null ? 'blue' : ef.pct > (A.medTaxPct || 0) ? 'red' : 'green', sub: ef.months ? `impostos ÷ faturamento, ${ef.months} ${ef.months > 1 ? 'meses completos' : 'mês completo'}` : 'leia as guias com IA (ISS, DARF, DAS)' })),
      ef.pct !== null && Math.abs(ef.pct - (A.medTaxPct || 0)) >= 0.25 ? h('div', { class: 'banner info' }, h('span', null, `As guias indicam ${U.numMax(ef.pct, 2)}% de impostos sobre o faturamento; a premissa usa ${U.numMax(A.medTaxPct, 2)}%. `),
        btn(`Usar ${U.numMax(ef.pct, 2)}% como premissa`, () => M(MF.w('Alíquota da medicina = média real das guias'), st => { st.assumptions.medTaxPct = ef.pct; }), 'sm primary', 'check')) : null,
      rows.length ? table({ rows, search: false, compact: true,
        onEdit: (r, k, v) => k === 'complete' ? M(`Impostos de ${U.ymLabel(r.ym)}: ${v ? 'completo' : 'incompleto'}`, st => { st.taxMonths = st.taxMonths || {}; st.taxMonths[r.ym] = !!v; }) : null,
        onDelete: async r => { if (await UI.confirmBox(`Excluir as guias de ${U.ymLabel(r.ym)} (${U.brl(r.tax)})?`, { danger: true, ok: 'Excluir' })) M(`Guias de ${U.ymLabel(r.ym)} excluídas`, st => { st.taxPayments = st.taxPayments.filter(t => t.ym !== r.ym); if (st.taxMonths) delete st.taxMonths[r.ym]; }); },
        columns: [{ key: 'ym', label: 'Competência', type: 'ym' }, { key: 'kinds', label: 'Guias' }, { key: 'tax', label: 'Impostos pagos', type: 'money', sum: true }, { key: 'gross', label: 'Faturamento', type: 'money', fmt: r => r.gross === null ? '— (lance as notas)' : U.brl(r.gross) + (r.grossSource === 'lançamentos' ? ' (lançamentos)' : '') },
          { key: 'pct', label: 'Alíquota', fmt: r => r.pct === null ? '—' : U.numMax(r.pct, 2) + '%' }, { key: 'complete', label: 'Mês completo', type: 'bool', editable: true }] }) : null,
      note(MF.w('Impostos sobre o faturamento (ISS, PIS, COFINS, IRPJ, CSLL, DAS) não são despesa à parte: a receita da Medicina já sai líquida deles. As guias servem para medir a alíquota real e, nos meses completos (guia municipal + federal, ou DAS), substituir a porcentagem pelo valor pago. IRPJ e CSLL trimestrais entram no mês da competência informada na guia; a conta cadastrada como trimestral é dividida pelos três meses que cobre.'))], { icon: 'file' });
  }

  /* ============================= DESPESAS ============================ */
  V.despesas = root => {
    root.appendChild(UI.tabs([['fixas', 'Fixas e recorrentes'], ['lanc', 'Lançamentos'], ['orc', 'Orçamento'], ['cal', 'Calendário de vencimentos'], ['cats', 'Categorias']], ui.despTab, k => { ui.despTab = k; MF.app.render(); }));
    ({ fixas, lanc, orc, cal, cats })[ui.despTab](root);
  };
  function fixas(root) {
    const s = S(); const m = E.expensesFor(s, U.ymNow()); const fixVal = e => e.variable ? E.variableAmount(e, U.ymNow()).value : E.rateOf(e, U.ymNow()).v + E.partsAt(e, U.ymNow()).v;
    root.appendChild(h('div', { class: 'kpis' }, kpi('Despesas fixas brutas', money(U.sum(s.expenses.filter(e => !e.revTax && E.expenseActive(e, U.ymNow()) && !(e.months && e.months.length)), fixVal)), { tone: 'red', sub: 'sem sazonais; parcelas de dívidas ficam em Dívidas' }),
      kpi(`Parte de ${partner()}`, money(U.sum(s.expenses.filter(e => !e.revTax && E.expenseActive(e, U.ymNow()) && !(e.months && e.months.length)), e => e.partnerShare || 0)), { tone: 'green', sub: 'sem sazonais; reduz o custo (não é renda)' }),
      kpi('Custo individual líquido', money(U.sum(s.expenses.filter(e => !e.revTax && E.expenseActive(e, U.ymNow()) && !(e.months && e.months.length)), e => fixVal(e) - (e.partnerShare || 0))), { tone: 'blue' })));
    { const b = MF.bills.hint(s); if (b) root.appendChild(b); }
    { const b = MF.valor.hint(s); if (b) root.appendChild(b); }
    { const c = MF.pay.card(s); if (c) root.appendChild(c); }
    { const c = MF.fisco.card(s); if (c) root.appendChild(c); }
    root.appendChild(card('Despesas fixas e recorrentes', table({
      rows: s.expenses.map(e => ({ ...e, _real: e.variable ? (e.actuals || {})[U.ymNow()] ?? null : null })),
      onEdit: (r, k, v) => k === '_real' ? M(`Valor real de ${U.ymLabel(U.ymNow())}: ${r.name}`, st => { const e = st.expenses.find(x => x.id === r.id); if (!e) return; e.actuals = e.actuals || {}; if (U.isNum(v)) e.actuals[U.ymNow()] = v; else delete e.actuals[U.ymNow()]; e.variable = true; })
        : k === 'variable' ? M(`Despesa fixa: ${v ? 'valor variável' : 'valor fixo'}`, st => { const e = st.expenses.find(x => x.id === r.id); if (e) { e.variable = !!v; if (v && !e.actuals) e.actuals = {}; } }) : k === 'revTax' ? M(v ? `Imposto do faturamento: ${r.name}` : `Volta a ser despesa: ${r.name}`, st => MF.bills.setTax(st, r.id, v)) : k === 'amount' && !r.variable ? MF.valor.change(r.id, v) : editRow('expenses', 'Despesa fixa')(r, k, v),
      onDelete: delRow('expenses', 'Despesa fixa'),
      columns: [{ key: 'name', label: 'Despesa', editable: true }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts, editable: true }, { key: 'amount', label: 'Valor fixo por mês', type: 'money', editable: true }, MF.pay.column(s, 'exp'),
      { key: '_valor', label: 'Reajuste, bônus e comissão', sort: false, fmt: r => MF.valor.cell(r) }, { key: '_split', label: 'Separar', sort: false, fmt: r => btn('Separar', () => MF.valor.isHome(r) ? MF.valor.compose(r.id) : MF.bills.split(r.id), 'sm ghost') }, { key: 'revTax', label: 'Imposto do faturamento', type: 'select', options: MF.bills.TAX, editable: true, get: r => String(r.revTax || '') },
      { key: 'variable', label: 'Varia', type: 'bool', editable: true }, { key: '_real', label: `Real ${U.ymLabel(U.ymNow())}`, type: 'money', editable: true },
      { key: '_next', label: 'Próximos meses', fmt: r => { if (!r.variable) return ''; const va = E.variableAmount(r, U.addM(U.ymNow(), 1)); return `${U.brl(va.value)} (${va.basis})`; } },
      { key: 'dueDay', label: 'Venc.', type: 'day', editable: true, size: 3 }, { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE, editable: true }, { key: 'partnerShare', label: `Parte ${partner()}`, type: 'money', editable: true },
      { key: 'growth', label: 'Previsão de reajuste por ano', type: 'select', options: GROWTH, editable: true }, { key: 'months', label: 'Só nos meses', fmt: r => r.months && r.months.length ? r.months.map(x => U.MESES[x - 1]).join(', ') : 'todos' },
      { key: 'endYM', label: 'Até', type: 'ym', editable: true }, { key: 'active', label: 'Ativa', type: 'bool', editable: true, get: r => r.active !== false }, { key: 'prov', label: 'Origem', fmt: r => prov(r.prov) || '' }],
    }), { icon: 'expense', actions: btn('Nova despesa fixa', () => MF.forms.despesaFixa(), 'sm primary', 'plus') }));
    for (const e of s.expenses.filter(x => x.note)) root.appendChild(note(`${e.name}: ${e.note}`));
    root.appendChild(card('Gastos variáveis (cartão/Pix novos)', h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Orçamento mensal'), UI.input('money', s.assumptions.variableBudget, v => M('Orçamento variável', st => { st.assumptions.variableBudget = v; }))),
      h('label', { class: 'fld chk' }, UI.input('bool', s.assumptions.includeVariableBudget, v => M('Incluir variáveis', st => { st.assumptions.includeVariableBudget = v; })), h('span', null, 'Incluir nas projeções e na liquidez')),
      (() => { const va = E.variableActuals(s, 3); return va.avg === null ? note('Quando você importar faturas/extratos, o app mostra aqui quanto você gastou de fato por mês (média dos últimos 3 meses).') :
        h('div', { class: 'banner info' }, h('span', null, `Gasto real (média de ${va.n} ${va.n > 1 ? 'meses' : 'mês'}: ${va.months.filter(m => m.count).map(m => U.ymLabel(m.ym) + ' ' + U.brl(m.total)).join(' · ')}): `, h('b', null, U.brl(va.avg))),
          btn('Usar como orçamento', () => M('Orçamento variável = média real', st => { st.assumptions.variableBudget = va.avg; }), 'sm primary', 'check')); })(),
      note('Gastos variáveis = o que você gasta no dia a dia e não é conta fixa nem parcela: mercado, restaurantes, aplicativos, combustível, farmácia, lazer, compras à vista no cartão ou Pix. Compras parceladas já feitas entram pelos cartões, então não duplicamos.')), { icon: 'card' }));
    void m;
  }
  function lanc(root) {
    const s = S(), G = MF.money, R = () => MF.app.render(), ym = ui.txMonth = ui.txMonth || U.ymNow(), nav = d => () => { ui.txMonth = U.addM(ym, d); ui.txG = ui.txC = null; R(); };
    const all = s.transactions.filter(t => U.ymOf(t.date) === ym).sort((a, b) => a.date < b.date ? 1 : -1), gasto = t => t.dir === 'saida' && !E.NEUTRAL.has(t.kind);
    const VW = [['gastos', 'Gastos', gasto], ['entradas', 'Entradas', t => t.dir === 'entrada' && !/^(proprias|investimento|auto)$/.test(G.groupOf(t))], ['proprias', 'Entre contas e investimentos', t => /^(proprias|investimento|fatura|auto)$/.test(G.groupOf(t))], ['tudo', 'Tudo', () => true]], v = VW.find(x => x[0] === (ui.txView || 'gastos')) || VW[0];
    root.appendChild(h('div', { class: 'month-pick' }, UI.monthBtn(-1, nav(-1)), h('b', { class: 'month-lbl' }, U.ymLong(ym)), UI.monthBtn(1, nav(1))));
    root.appendChild(h('div', { class: 'seg', role: 'group', 'aria-label': 'O que mostrar' }, VW.map(([k, n, f]) => { const L = all.filter(f); return h('button', { type: 'button', class: v[0] === k ? 'on' : '', 'aria-pressed': String(v[0] === k), on: { click: () => { ui.txView = k; ui.txG = ui.txC = null; R(); } } }, h('span', null, n), h('small', null, k === 'gastos' || k === 'entradas' ? U.brl(U.sum(L, t => t.amount)) : `${L.length} lançamento(s)`)); })));
    const base = all.filter(v[2]), by = (L, f) => { const m = {}; for (const t of L) { const k = f(t); m[k] = (m[k] || 0) + t.amount; } return m; }, g1 = by(base, G.groupOf), g2 = by(base.filter(gasto), t => t.category), set = (k, x) => { ui[k] = x; R(); };
    const charts = [G.bars(v[0] === 'gastos' ? 'Como você pagou' : v[0] === 'entradas' ? 'De onde veio' : 'Por tipo', Object.entries(g1).map(([k, x]) => ({ k, n: G.GROUPS[k], v: x })), x => set('txG', x), ui.txG), v[0] === 'gastos' ? G.bars('Com o quê', Object.entries(g2).map(([k, x]) => ({ k, n: catName(k), v: x })), x => set('txC', x), ui.txC) : null].filter(Boolean);
    const rows = base.filter(t => (!ui.txG || G.groupOf(t) === ui.txG) && (!ui.txC || t.category === ui.txC)), on = [ui.txG && G.GROUPS[ui.txG], ui.txC && catName(ui.txC)].filter(Boolean);
    if (charts.length) root.appendChild(card('Resumo do mês', h('div', { class: 'hbs' }, charts), { icon: 'chart', anchor: 'tx-resumo' }));
    const pjIds = E.pjAccountIds(s), kindOpts = t => { const L0 = MF.importer.natRow(pjIds.has(t.accountId), t), L = L0.filter(o => !/^(ja_)?medicina$/.test(o[0])), cur = t.kind || ''; // depois de importado, recebimento de paciente se lança em Rendas → Medicina
      return !cur || L.some(o => o[0] === cur) ? L : [...L, L0.find(o => o[0] === cur) || [cur, cur]]; };
    const place = t => t.method === 'cartao' ? (s.cards.find(c => c.id === t.cardId) || {}).name || 'Cartão' : MF.smart.accNick(s, t.accountId) || '', PAY = [['pix', 'Pix'], ['debito', 'Débito'], ['boleto', 'Boleto'], ['debaut', 'Débito automático'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência'], ['cartao', 'Cartão']];
    root.appendChild(card('Lançamentos do mês', [on.length ? h('div', { class: 'btns' }, h('span', { class: 'pill' }, `Só: ${on.join(' e ')}`), btn('Limpar filtro', () => { ui.txG = ui.txC = null; R(); }, 'sm ghost', 'x')) : null, table({
      id: 'lanc|' + ym + '|' + v[0], rows, stack: true, brief: t => [MF.smart.short(t), [U.fmtDate(t.date).slice(0, 5), v[0] === 'gastos' ? catName(t.category) : G.GROUPS[G.groupOf(t)], place(t)].filter(Boolean).join(', '), (t.dir === 'entrada' ? '+ ' : '') + U.brl(t.amount), t.dir === 'entrada'], hay: t => t.desc, onEdit: (r, k, x) => { if (k === 'kind') return setKind(r, x); if (k === 'nick') return M('Lançamento: nome', st => { const t = st.transactions.find(y => y.id === r.id); if (t) { if (t.importId) t.nick = x; else t.desc = x; } }); editRow('transactions', 'Lançamento')(r, k, x); }, onDelete: delRow('transactions', 'Lançamento'),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'nick', label: 'Descrição', editable: true, get: MF.smart.short, size: 28 },
      { key: 'kind', label: 'O que é', type: 'select', filter: true, get: t => MF.importer.kindVal(t) || (t.dir === 'saida' ? 'despesa' : 'receita'), options: kindOpts, editable: t => t.method !== 'cartao' && !t.medEntryId },
      { key: 'category', label: 'Categoria', type: 'select', filter: true, options: catOpts, editable: gasto, fmt: t => gasto(t) ? catName(t.category) : '' },
      { key: 'method', label: 'Pagamento', type: 'select', filter: true, editable: true, get: G.payOf, options: PAY }, { key: 'place', label: 'Conta ou cartão', filter: true, get: place, fmt: (t, x) => x || '—' },
      { key: 'dir', label: 'Tipo', type: 'select', filter: v[0] === 'tudo', editable: true, options: [['saida', 'Saída'], ['entrada', 'Entrada']] }, { key: 'amount', label: 'Valor', type: 'money', editable: true, sum: true, sumOf: t => v[0] === 'gastos' || v[0] === 'entradas' ? t.amount : t.dir === 'saida' ? -t.amount : t.amount },
      { key: 'scope', label: 'Natureza', type: 'select', options: SCOPE, editable: true }, ...(all.some(t => t.planned) ? [{ key: 'planned', label: 'Planejado', type: 'bool', editable: true }] : [])],
      empty: 'Sem lançamentos aqui neste mês.',
    })], { icon: 'expense', anchor: 'tx-lista', actions: [btn('Despesa', () => MF.forms.despesa(), 'sm primary', 'plus'), btn('Juntar documento', () => MF.statements.open(), 'sm', 'bank'), btn('Importar', () => MF.importer.open(), 'sm', 'upload'), btn('CSV', () => UI.download(`lancamentos-${ym}.csv`, U.csv([['Data', 'Descrição', 'Texto do banco', 'O que é', 'Categoria', 'Tipo', 'Valor', 'Pagamento', 'Conta ou cartão', 'Natureza'], ...rows.map(t => [U.fmtDate(t.date), MF.smart.short(t), t.desc, G.GROUPS[G.groupOf(t)], catName(t.category), t.dir, U.num(t.amount), G.payOf(t), place(t), t.scope])]), 'text/csv'), 'sm ghost', 'download')] }));
    if (v[0] === 'proprias' || v[0] === 'tudo') { const c = G.pathCard(s, ym); if (c) root.appendChild(c); }
    root.appendChild(note('Para compras no cartão use "Compra no cartão" (gera as parcelas futuras). O pagamento da fatura não é gasto: as compras já contam.'));
  }
  function orc(root) {
    const s = S(), ym = ui.txMonth || U.ymNow(); const spent = E.spentByCategory(s, ym); const fx = E.expensesFor(s, ym).items;
    const fixedBy = {}; fx.forEach(x => { fixedBy[x.e.category] = (fixedBy[x.e.category] || 0) + x.net; });
    const rows = s.categories.filter(c => c.kind !== 'entrada').map(c => ({ id: c.id, name: c.name, color: c.color, budget: s.budgets[c.id] ?? null, fixed: fixedBy[c.id] || 0, spent: spent[c.id] || 0 }));
    root.appendChild(card('Orçamento por categoria · ' + U.ymLong(ym), h('div', { class: 'budget-list' }, rows.map(r => {
      const tot = r.spent; const frac = U.isNum(r.budget) && r.budget > 0 ? tot / r.budget : 0;
      return h('div', { class: 'budget' }, h('div', { class: 'b-top' }, h('span', { class: 'dot', style: { background: r.color } }), h('b', null, r.name), h('span', { class: 'muted' }, `lançado ${U.brl(tot)}${r.fixed ? ' · fixas previstas ' + U.brl(r.fixed) : ''}`),
        h('label', { class: 'b-inp' }, h('span', null, 'Orçamento'), UI.input('money', r.budget, v => M('Orçamento ' + r.name, st => { st.budgets[r.id] = v; })))), UI.progress(frac, frac > 1 ? 'red' : frac > 0.8 ? 'amber' : 'green'),
        frac > 1 ? h('small', { class: 'neg' }, `Estourado em ${U.brl(tot - r.budget)}`) : null);
    })), { icon: 'target' }));
    const withB = rows.filter(r => U.isNum(r.budget) || r.spent);
    if (withB.length) root.appendChild(card('Orçado x realizado', UI.barChart({ labels: withB.map(r => r.name), series: [{ name: 'Orçado', color: '#93c5fd', values: withB.map(r => r.budget || 0) }, { name: 'Realizado (lançamentos)', color: '#dc2626', values: withB.map(r => r.spent) }] }), { icon: 'chart' }));
    root.appendChild(note('Realizado = lançamentos do mês na categoria (para despesas compartilhadas lançadas aqui, conta só a sua parte, se informada). Despesas fixas aparecem como "previstas" para referência e não somam ao realizado, evitando duplicidade.'));
  }
  function cal(root) {
    const s = S(); ui.calMonth = ui.calMonth || U.ymNow(); const ym = ui.calMonth;
    const first = U.dateOf(ym, 1); const L = E.liquidity({ ...s, paidMarks: {} }, first < U.today() ? first : U.today(), U.diffM(U.ymOf(U.today()), ym) * 31 + 62);
    const evs = L.events.filter(e => U.ymOf(e.date) === ym && !e.spread);
    const nav = h('div', { class: 'btns' }, UI.monthBtn(-1, () => { ui.calMonth = U.addM(ym, -1); MF.app.render(); }), h('b', { class: 'month-lbl' }, U.ymLong(ym)), UI.monthBtn(1, () => { ui.calMonth = U.addM(ym, 1); MF.app.render(); }));
    const grid = h('div', { class: 'calgrid' }, ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(d => h('div', { class: 'cal-h' }, d)));
    for (let i = 0; i < U.weekday(first); i++) grid.appendChild(h('div', { class: 'cal-d empty' }));
    for (let d = 1; d <= U.daysInMonth(ym); d++) {
      const dt = U.dateOf(ym, d); const e = evs.filter(x => x.date === dt);
      grid.appendChild(h('div', { class: 'cal-d' + (dt === U.today() ? ' today' : '') }, h('span', { class: 'n' }, d), e.map(x => h('div', { class: 'cal-e ' + (x.amount > 0 ? 'in' : 'out'), title: `${x.label}: ${U.brl(x.amount)}` }, h('span', null, x.label), h('b', null, U.brlShort(Math.abs(x.amount)))))));
    }
    root.appendChild(card('Calendário de vencimentos', [nav, grid, ym < U.ymNow() ? note('Meses passados mostram apenas o que está a partir de hoje.') : null], { icon: 'calendar' }));
  }
  function cats(root) {
    const s = S();
    root.appendChild(card('Categorias', table({ rows: s.categories, onEdit: editRow('categories', 'Categoria'), onDelete: async r => { if (s.transactions.some(t => t.category === r.id) || s.expenses.some(e => e.category === r.id)) return UI.toast('Categoria em uso — troque os lançamentos antes.', 'err'); delRow('categories', 'Categoria')(r); },
      columns: [{ key: 'name', label: 'Nome', editable: true }, { key: 'color', label: 'Cor', fmt: r => { const i = h('input', { type: 'color', value: r.color, 'aria-label': 'Cor' }); i.addEventListener('change', () => editRow('categories', 'Categoria')(r, 'color', i.value)); return i; } },
      { key: 'group', label: 'Grupo', type: 'select', editable: true, options: [['essencial', 'Essencial'], ['profissional', 'Profissional'], ['estilo', 'Estilo de vida'], ['divida', 'Dívida']] }] }),
      { icon: 'settings', actions: btn('Nova', async () => { const v = await UI.form('Nova categoria', [{ key: 'name', label: 'Nome', required: true }, { key: 'group', label: 'Grupo', type: 'select', options: [['essencial', 'Essencial'], ['profissional', 'Profissional'], ['estilo', 'Estilo de vida'], ['divida', 'Dívida']] }], { group: 'estilo' }); if (v) M('Categoria criada', st => st.categories.push({ id: 'c' + U.uid(), name: v.name, group: v.group, color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), kind: 'saida' })); }, 'sm primary', 'plus') }));
  }

  /* =============================== CASAL ============================= */
  /* ---- Casal: corrigir as partes fixas direto na tela ---- */
  function sharedFixedEdit(r, k, v, ym) {
    if (k !== 'name' && (!U.isNum(v) || v < 0)) { UI.toast('Digite um valor válido.', 'err'); return MF.app.render(); }
    if (k === 'name' && !String(v || '').trim()) return MF.app.render();
    M(`Casal: ${r.name} (${k === 'name' ? 'nome' : k === '_total' ? 'total' : k === '_me' ? 'minha parte' : 'parte de ' + partner()})`, st => {
      const e = st.expenses.find(x => x.id === r.id); if (!e) return;
      const total = e.variable ? E.variableAmount(e, ym).value : E.rateOf(e, ym).v + E.partsAt(e, ym).v;
      if (k === 'name') e.name = String(v).trim();
      else if (k === '_total') { if (e.variable) { e.actuals = e.actuals || {}; e.actuals[ym] = U.r2(v); } else E.fixRate(e, Math.max(0, v - E.partsAt(e, ym).v), ym); if ((e.partnerShare || 0) > v) e.partnerShare = U.r2(v); }
      else if (k === '_me') e.partnerShare = U.r2(Math.max(0, total - Math.min(v, total)));
      else if (k === 'partnerShare') e.partnerShare = U.r2(Math.min(v, total));
    });
  }
  async function sharedFixedForm(r, ym) {
    const P = partner(); const total = r.variable ? E.variableAmount(r, ym).value : U.r2(E.rateOf(r, ym).v + E.partsAt(r, ym).v);
    const v = await UI.form(`Corrigir: ${r.name}`, [{ key: 'name', label: 'Despesa', required: true, full: true }, { key: 'total', label: r.variable ? `Total de ${U.ymLabel(ym)} (R$)` : 'Total por mês (R$)', type: 'money', required: true },
      { key: 'partnerShare', label: `Parte de ${P} (R$)`, type: 'money', required: true, help: 'A sua parte é o total menos esta.' }, { key: 'dueDay', label: 'Dia do vencimento', type: 'num' },
      { key: 'endYM', label: 'Dividir até (mês)', type: 'ym', help: 'Vazio = todos os meses. Uma despesa só de um mês: ponha o próprio mês.' }],
      { name: r.name, total, partnerShare: r.partnerShare || 0, dueDay: r.dueDay, endYM: r.endYM || null });
    if (!v) return;
    if (v.partnerShare > v.total) return UI.alertBox('Valor maior que o total', `A parte de ${P} (${U.brl(v.partnerShare)}) não pode passar do total (${U.brl(v.total)}).`);
    M(`Casal: ${v.name} corrigida`, st => { const e = st.expenses.find(x => x.id === r.id); if (!e) return; e.name = v.name.trim(); if (e.variable) { e.actuals = e.actuals || {}; e.actuals[ym] = U.r2(v.total); } else E.fixRate(e, Math.max(0, v.total - E.partsAt(e, ym).v), ym);
      e.partnerShare = U.r2(v.partnerShare); e.dueDay = v.dueDay || e.dueDay; if (v.endYM) e.endYM = v.endYM; else delete e.endYM; });
    UI.toast('Corrigido.', 'ok');
  }
  async function sharedFixedDelete(r) {
    const P = partner();
    const ch = await UI.modal(`"${r.name}"`, h('div', null, h('p', null, `Parar de dividir: a despesa continua em Despesas, só que inteira sua (${P} deixa de pagar parte).`), h('p', null, 'Excluir: a despesa some do app (de Despesas e daqui). Use quando ela foi cadastrada por engano.')),
      [{ label: 'Cancelar', value: false }, { label: 'Parar de dividir', value: 'stop' }, { label: 'Excluir a despesa', value: 'del', cls: 'danger' }]);
    if (ch === 'stop') M(`Casal: ${r.name} deixou de ser dividida`, st => { const e = st.expenses.find(x => x.id === r.id); if (e) e.partnerShare = 0; });
    if (ch === 'del') M(`Despesa fixa excluída: ${r.name}`, st => { st.expenses = st.expenses.filter(x => x.id !== r.id); });
  }
  V.compartilhadas = root => {
    const s = S(); const ym = ui.shMonth = ui.shMonth || U.ymNow(); const P = partner();
    const fixed = s.expenses.filter(e => (e.partnerShare || 0) > 0 && E.expenseActive(e, ym));
    const ents = s.shared.entries.filter(e => U.ymOf(e.date) === ym);
    const tr = s.shared.transfers.filter(t => U.ymOf(t.date) === ym);
    const owesMe = U.sum(fixed, e => e.partnerShare) + U.sum(ents.filter(e => e.payer === 'eu'), e => e.total * (1 - (U.isNum(e.pctMe) ? e.pctMe : 50) / 100));
    const iOwe = U.sum(ents.filter(e => e.payer === 'parceiro'), e => e.total * (U.isNum(e.pctMe) ? e.pctMe : 50) / 100);
    const recv = U.sum(tr.filter(t => t.dir === 'in'), t => t.value), sent = U.sum(tr.filter(t => t.dir === 'out'), t => t.value);
    const pending = owesMe - iOwe - recv + sent;
    root.appendChild(h('div', { class: 'row-between' }, h('div', { class: 'btns' }, UI.monthBtn(-1, () => { ui.shMonth = U.addM(ym, -1); MF.app.render(); }), h('b', { class: 'month-lbl' }, U.ymLong(ym)), UI.monthBtn(1, () => { ui.shMonth = U.addM(ym, 1); MF.app.render(); })),
      h('div', { class: 'btns' }, btn('Despesa compartilhada', MF.forms.casal, 'sm primary', 'plus'), btn('Registrar acerto', MF.forms.transfer, 'sm', 'refresh'))));
    root.appendChild(h('div', { class: 'kpis' }, kpi(`${P} me deve`, money(owesMe), { tone: 'green', sub: 'partes fixas + compras que eu paguei' }), kpi(`Eu devo a ${P}`, money(iOwe), { tone: 'red', sub: 'compras que ele(a) pagou' }),
      kpi('Transferências no mês', money(recv - sent), { sub: `recebido ${U.brl(recv)} · enviado ${U.brl(sent)}` }), kpi('Saldo pendente', money(pending), { tone: Math.abs(pending) < 1 ? 'green' : 'amber', sub: pending > 0 ? `${P} ainda deve transferir` : pending < 0 ? `você deve a ${P}` : 'acertado' })));
    const totalOf = e => e.variable ? E.variableAmount(e, ym).value : e.amount;
    const fixedRows = fixed.map(e => ({ ...e, _total: totalOf(e), _me: U.r2(totalOf(e) - (e.partnerShare || 0)) }));
    root.appendChild(card(`Partes fixas de ${P}`, h('div', null, table({ rows: fixedRows, search: false, stack: true,
      onEdit: (r, k, v) => sharedFixedEdit(r, k, v, ym), actions: r => UI.iconBtn('edit', `Corrigir "${r.name}"`, () => sharedFixedForm(r, ym), 'edit'), onDelete: r => sharedFixedDelete(r),
      columns: [{ key: 'name', label: 'Despesa', editable: true }, { key: '_total', label: 'Total', type: 'money', editable: true, sum: true }, { key: '_me', label: 'Eu', type: 'money', editable: true, sum: true }, { key: 'partnerShare', label: P, type: 'money', editable: true, sum: true }] }),
      h('small', { class: 'muted' }, `Toque num valor para corrigir (mudar "Eu" ou "${P}" ajusta a outra parte). O lápis abre a ficha completa; a lixeira para de dividir ou exclui a despesa.`)),
      { icon: 'users', actions: pending > 0.005 ? btn(`Registrar acerto de ${U.brl(pending)}`, () => MF.forms.transfer({ value: U.r2(pending), dir: 'in', note: `Acerto de ${U.ymLabel(ym)}` }), 'sm', 'refresh') : null }));
    root.appendChild(card('Compras compartilhadas do mês', table({
      rows: ents, stack: true, onEdit: (r, k, v) => M('Despesa compartilhada', st => { const x = st.shared.entries.find(q => q.id === r.id); if (x) x[k] = v; }), onDelete: async r => { if (await UI.confirmBox('Excluir?', { danger: true })) M('Despesa compartilhada excluída', st => { st.shared.entries = st.shared.entries.filter(q => q.id !== r.id); }); },
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'desc', label: 'Descrição', editable: true }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts, editable: true }, { key: 'total', label: 'Total', type: 'money', editable: true, sum: true },
      { key: 'payer', label: 'Pagou', type: 'select', options: [['eu', 'Eu'], ['parceiro', P]], editable: true }, { key: 'method', label: 'Cartão/conta', editable: true }, { key: 'pctMe', label: 'Minha %', type: 'pct', editable: true },
      { key: 'mine', label: 'Minha parte', type: 'money', get: r => r.total * (U.isNum(r.pctMe) ? r.pctMe : 50) / 100, sum: true }, { key: 'theirs', label: `Parte ${P}`, type: 'money', get: r => r.total * (1 - (U.isNum(r.pctMe) ? r.pctMe : 50) / 100), sum: true }],
      empty: 'Nenhuma compra compartilhada neste mês.',
    }), { icon: 'card' }));
    root.appendChild(card('Histórico de transferências (acertos)', table({ rows: [...s.shared.transfers].sort((a, b) => a.date < b.date ? 1 : -1), stack: true, onDelete: async r => { if (await UI.confirmBox('Excluir acerto?', { danger: true })) M('Acerto excluído', st => { st.shared.transfers = st.shared.transfers.filter(q => q.id !== r.id); }); },
      onEdit: (r, k, v) => M('Acerto', st => { const x = st.shared.transfers.find(q => q.id === r.id); if (x) x[k] = v; }),
      columns: [{ key: 'date', label: 'Data', type: 'date', editable: true }, { key: 'dir', label: 'Direção', type: 'select', options: [['in', `${P} → eu`], ['out', `Eu → ${P}`]], editable: true }, { key: 'value', label: 'Valor', type: 'money', editable: true }, { key: 'note', label: 'Obs.', editable: true }] }), { icon: 'refresh' }));
    root.appendChild(formula('Regras para não duplicar', [`As partes fixas de ${P} reduzem o custo das despesas (ex.: aluguel, funcionária doméstica). Elas NÃO entram como renda — por isso o painel mostra o custo líquido.`, 'Uma compra compartilhada paga no seu cartão entra no cartão pelo valor total; a parte do(a) parceiro(a) volta pelo acerto do dia ' + (s.assumptions.partnerSettlementDay || 22) + ' e é registrada como transferência (reembolso), nunca como receita profissional.', 'Saldo pendente = (partes fixas + parte dele(a) nas compras que você pagou) − (sua parte nas compras que ele(a) pagou) − transferências recebidas + transferências enviadas.']));
  };

  /* ============================= LIQUIDEZ ============================ */
  V.liquidez = root => {
    const s = S(); const L = E.liquidity(s, U.today(), ui.liqDays);
    const minDay = L.days.reduce((a, d) => d.end < a.end ? d : a, L.days[0]);
    ui.liqMode = ui.liqMode || 'dia';
    root.appendChild(h('div', { class: 'row-between' }, h('div', { class: 'btns' }, UI.tabs([[30, '30 dias'], [60, '60 dias'], [90, '90 dias'], [365, '365 dias']], ui.liqDays, k => { ui.liqDays = k; if (k > 90 && ui.liqMode === 'dia') ui.liqMode = 'mes'; MF.app.render(); }),
      UI.tabs([['dia', 'Dia a dia'], ['semana', 'Semanal'], ['mes', 'Mensal']], ui.liqMode, k => { ui.liqMode = k; MF.app.render(); })),
      h('label', { class: 'fld inline' }, h('span', null, MF.w('Medicina entra')), UI.input('select', s.assumptions.medDistribution, v => M(MF.w('Distribuição medicina'), st => { st.assumptions.medDistribution = v; }), { options: [['uteis', 'distribuída nos dias úteis'], ['fim', 'no fim do mês']] }))));
    if (L.firstNegTotal) root.appendChild(h('div', { class: 'banner bad' }, icon('alert', 18), h('span', null, `Saldo total fica negativo em ${U.fmtDate(L.firstNegTotal)}. Será preciso resgatar investimentos ou reduzir saídas.`)));
    else if (L.firstNegBank) root.appendChild(h('div', { class: 'banner warn' }, icon('alert', 18), h('span', null, `Saldo bancário fica negativo em ${U.fmtDate(L.firstNegBank)} (menor: ${U.brl(L.minBank)}). Transfira da conta investimento antes dessa data para evitar cheque especial.`)));
    root.appendChild(h('div', { class: 'kpis' }, kpi('Saldo bancário hoje', money(L.start.bank), { tone: 'blue', sub: 'contas correntes/digitais' }), kpi('Conta investimento (corretora)', money(L.start.broker), { tone: 'blue', sub: 'precisa transferir para usar' }),
      kpi('Menor saldo projetado', money(minDay.end), { tone: minDay.end < 0 ? 'red' : 'amber', sub: 'em ' + U.fmtDate(minDay.date) }),
      kpi(`Precisa ter até 10/${L.need10.ym.slice(5)}`, money(L.need10.net), { tone: 'amber', sub: `saídas ${U.brl(L.need10.out)} − entradas ${U.brl(L.need10.in)} (dias 1–10)` }),
      kpi('Saldo no fim do mês', money(L.endOfMonth), { tone: L.endOfMonth >= 0 ? 'green' : 'red', sub: 'base da projeção de longo prazo' })));
    const reserve = U.isNum(s.assumptions.emergencyTarget) ? s.assumptions.emergencyTarget : 0;
    const safe = Math.max(0, L.minTotal - reserve), need = Math.max(0, -L.minTotal);
    const est = L.events.filter(e => e.estimate), conf = L.events.filter(e => !e.estimate);
    root.appendChild(h('div', { class: 'kpis' },
      kpi('Posso gastar a mais, sem comprometer', money(safe), { tone: safe > 0 ? 'green' : 'red', sub: `até ${U.fmtDate(L.days[L.days.length - 1].date)}, mantendo ${U.brl(reserve)} de reserva no pior dia (${U.fmtDate(minDay.date)})` }),
      kpi('Falta para não ficar negativo', money(need), { tone: need > 0 ? 'red' : 'green', sub: need > 0 ? `até ${U.fmtDate(L.firstNegTotal)} — resgate, antecipe recebimentos ou adie gastos` : 'nenhum déficit no período' }),
      kpi('Entradas confirmadas × estimadas', h('span', null, money(U.sum(conf.filter(e => e.amount > 0), e => e.amount)), h('small', null, ' + ' + U.brl(U.sum(est.filter(e => e.amount > 0), e => e.amount)) + ' estim.')), { tone: 'blue', sub: MF.w('estimadas = medicina sem lançamento e gastos variáveis') })));
    if (ui.liqMode !== 'dia') {
      const groups = {}; for (const d of L.days) { const k = ui.liqMode === 'mes' ? U.ymOf(d.date) : (() => { const dt = new Date(d.date + 'T12:00:00'); dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); return U.isoDate(dt); })();
        const g = groups[k] || (groups[k] = { k, inflow: 0, outflow: 0, start: d.start, end: d.end, min: d.end, minDate: d.date }); g.inflow += d.inflow; g.outflow += d.outflow; g.end = d.end; if (d.end < g.min) { g.min = d.end; g.minDate = d.date; } }
      root.appendChild(card(ui.liqMode === 'mes' ? 'Resumo mensal' : 'Resumo semanal (semanas começando na segunda)', table({ rows: Object.values(groups), search: false, compact: true, rowClass: r => r.min < 0 ? 'neg-row' : '', columns: [{ key: 'k', label: ui.liqMode === 'mes' ? 'Mês' : 'Semana de', fmt: r => ui.liqMode === 'mes' ? U.ymLabel(r.k) : U.fmtDate(r.k) }, { key: 'start', label: 'Saldo inicial', type: 'money' }, { key: 'inflow', label: 'Entradas', type: 'money' }, { key: 'outflow', label: 'Saídas', type: 'money' }, { key: 'end', label: 'Saldo final', type: 'money' }, { key: 'min', label: 'Menor saldo', type: 'money' }, { key: 'minDate', label: 'Em', type: 'date' }] }), { icon: 'calendar' }));
    }
    root.appendChild(card('Saldo diário projetado', UI.lineChart({ labels: L.days.map(d => d.date), xFmt: U.fmtDate, series: [{ name: 'Saldo total (banco + corretora)', color: '#2563eb', values: L.days.map(d => d.end) }, { name: 'Só banco', color: '#f59e0b', values: L.days.map(d => d.endBank), dash: '5 4' }], area: true }), { icon: 'chart' }));
    root.appendChild(card('Contas (atualize os saldos sempre que olhar o banco)', table({ rows: s.accounts, search: false, onEdit: (r, k, v) => { editRow('accounts', 'Conta')(r, k, v); if (/^(holder|myPct)$/.test(k) && MF.pj.potFor(s, r.id)) M('Cofrinhos: mesmo titular da conta', st => { const p = MF.pj.potFor(st, r.id); if (p) p[k] = v; }); }, onDelete: delRow('accounts', 'Conta'), actions: r => r.potOf ? [btn('Separar por destino', () => MF.pj.askPot(s.accounts.find(a => a.id === r.potOf) || r), 'sm ghost')] : [(MF.smart.accNick(s, r.id) || r.name) !== r.name ? btn('Mudar nome', async () => { const v = await UI.form('Nome da conta', [{ key: 'name', label: 'Nome', required: true, full: true }], { name: r.name }); if (v) M('Conta: nome', st => { const x = st.accounts.find(a => a.id === r.id); if (x) x.name = U.clean(v.name, 80).trim(); }); }, 'sm ghost') : null, r.holder === 'pj' ? btn('Importar extrato', () => MF.pj.importGuide(r), 'sm ghost', 'upload') : null, s.accounts.length > 1 ? btn('É repetida?', () => MF.dups.joinAccount(r), 'sm ghost') : null, btn('Cofrinhos', () => MF.pj.askPot(r), 'sm ghost')],
      columns: [{ key: 'name', label: 'Conta', get: r => MF.smart.accNick(s, r.id) || r.name, editable: r => (MF.smart.accNick(s, r.id) || r.name) === r.name }, { key: 'kind', label: 'Tipo', type: 'select', editable: true, options: [['conta', 'Conta corrente/digital'], ['corretora', 'Conta investimento (corretora)']] }, { key: 'holder', label: 'De quem é', type: 'select', editable: true, options: MF.importer.HOLD, get: r => r.holder || 'pf' }, { key: 'myPct', label: 'Minha parte (%)', type: 'pct', get: r => r.holder === 'conj' ? (U.isNum(r.myPct) ? r.myPct : 50) : null, editable: r => r.holder === 'conj', fmt: () => '' }, { key: 'balance', label: 'Saldo', type: 'money', editable: true, sum: true }, { key: 'asof', label: 'Dados de', get: r => { const b = s.bank || {}, src = Object.keys(b.links || {}).find(k => b.links[k] === 'account:' + r.id), it = src && (b.lastItems || []).find(i => (i.entries || []).some(e => e.id === src)); return it && it.lastUpdatedAt ? 'banco, ' + new Date(it.lastUpdatedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : r.balanceDate ? U.fmtDate(String(r.balanceDate).slice(0, 10)) : ''; } }, { key: 'note', label: 'Obs.', editable: true }] }),
      { anchor: 'contas', icon: 'bank', actions: [btn('Juntar documento', () => MF.statements.open(), 'sm primary', 'upload'), btn('Conta', () => M('Conta criada', st => st.accounts.push({ id: U.uid(), name: 'Nova conta', kind: 'conta', holder: 'pf', balance: 0 })), 'sm ghost', 'plus'), btn('Conta da empresa (PJ)', () => MF.pj.wizard(), 'sm ghost', 'building')] }));
    const days = L.days.filter(d => d.events.some(e => !e.spread) || d.date === U.today());
    const list = h('div', { class: 'liq-days' }, days.map(d => h('div', { class: 'liq-day' + (d.end < 0 ? ' neg' : '') },
      h('div', { class: 'ld-h' }, h('b', null, U.fmtDate(d.date) + ' · ' + ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][U.weekday(d.date)]), h('span', null, 'saldo ao fim do dia ', money(d.end)), h('small', { class: 'muted' }, ' banco ' + U.brl(d.endBank))),
      h('ul', null, d.events.filter(e => !e.spread).map(e => h('li', { class: e.amount > 0 ? 'in' : 'out' },
        h('label', { class: 'paid', title: 'Marcar como pago/recebido (sai da projeção)' }, UI.input('bool', false, v => { if (v && MF.pay.find(S(), e.key)) return MF.pay.pay(e.key).then(done => { if (!done) MF.app.render(); }); if (v) M(`Marcado como ${e.amount > 0 ? 'recebido' : 'pago'}: ${e.label}`, st => { st.paidMarks[e.key] = U.today(); }); })),
        h('span', null, e.label, e.nodate ? h('small', { class: 'muted' }, ' (data não informada)') : null, e.estimate ? UI.badge('estimado', 'b-est') : null), money(e.amount)))),
      (() => { const sp = d.events.filter(e => e.spread); return sp.length ? h('small', { class: 'muted' }, 'Estimativas diárias: ' + sp.map(e => `${e.label.split(' (')[0]} ${U.brl(e.amount)}`).join(' · ')) : null; })())));
    if (ui.liqMode === 'dia') root.appendChild(card('Dia a dia', list, { icon: 'calendar', actions: Object.keys(s.paidMarks).length ? btn('Limpar marcações antigas', () => M('Marcações limpas', st => { for (const k of Object.keys(st.paidMarks)) if (st.paidMarks[k] < U.addDays(U.today(), -90)) delete st.paidMarks[k]; }), 'sm ghost') : null }));
    root.appendChild(formula(null, ['Saldo inicial = soma dos saldos das contas (banco) + conta investimento (corretora). Investimentos não entram: precisam ser resgatados.', 'Entradas: salário líquido no dia de pagamento, extras previstos, acerto fixo do(a) parceiro(a) no dia ' + (s.assumptions.partnerSettlementDay || 22) + MF.w(', medicina (lançamentos previstos; sem lançamentos, a estimativa mensal do cenário dividida pelos dias úteis ou no fim do mês).'), 'Saídas: despesas fixas no vencimento (valor cheio — a parte do(a) parceiro(a) volta no acerto), parcelas de dívidas e consórcios fora da folha, faturas dos cartões no vencimento e o orçamento variável dividido pelos dias do mês.', 'Consignados em folha não aparecem: já vêm descontados do salário. Itens marcados como pagos saem da projeção.', '"Precisa ter até dia 10" = saídas dos dias 1 a 10 do próximo mês − entradas no mesmo período.']));
  };
})();
