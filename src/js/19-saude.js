/* =====================================================================
 * SAÚDE DOS DADOS — o app se confere sozinho e explica em linguagem simples.
 * • Cada ponto diz o que aconteceu, por que importa e traz o botão que resolve.
 * • "Está certo assim": o app lembra e não pergunta de novo — a menos que a
 *   situação mude (a chave inclui os itens e valores envolvidos).
 * • Conferência banco × app: o que cada banco informou e onde isso está no app.
 * ===================================================================== */
MF.checks = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI;
  const S = () => MF.session.state;
  const DAY = 864e5;
  const ageDays = iso => iso ? Math.floor((Date.now() - new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso)) / DAY) : null;
  const fp = (...parts) => parts.map(p => typeof p === 'number' ? U.r2(p) : String(p ?? '')).join('|'); // impressão digital da situação

  /** Aparelho que ficou no GitHub depois que outro aparelho passou para o servidor: só leitura. */
  function readOnly(s = S()) {
    if (!s) return false; const sv = s.settings.server || {}, sy = s.settings.sync || {};
    return !!(s.meta && s.meta.movedToServerAt) && !(sv.token && sy.enabled && sy.provider === 'server');
  }

  /** Banco × app: para cada banco, o que ele informou e se está ligado a algo no app. */
  function bankRecon(s = S()) {
    const b = s.bank || {}, L = b.links || {}, IL = b.invLinks || {}, LL = b.loanLinks || {};
    const target = (e) => { const v = e.kind === 'inv' ? IL[e.id] : e.kind === 'loan' ? LL[e.id] : L[e.id]; return v && v !== 'ignore' ? v : null; };
    return (b.lastItems || []).filter(i => i.ok && (i.entries || []).length).map(i => {
      const rows = i.entries.map(e => ({ ...e, link: target(e) }));
      const vals = rows.filter(e => U.isNum(e.value) && e.kind !== 'loan');
      const linked = U.sum(vals.filter(e => e.link), e => e.value), loose = vals.filter(e => !e.link && Math.abs(e.value) >= 1);
      return { institution: i.institution, at: i.lastUpdatedAt, total: U.sum(vals, e => e.value), linked, loose, rows };
    });
  }

  /** Investimentos e contas que NÃO recebem atualização de banco nenhum (valor digitado). */
  function manualItems(s = S()) {
    const b = s.bank || {}, linkedInv = new Set(Object.values(b.invLinks || {}).filter(v => v && v.startsWith('inv:')).map(v => v.slice(4)));
    const linkedAcc = new Set(Object.values(b.links || {}).filter(v => v && v.startsWith('account:')).map(v => v.slice(8)));
    const inv = s.investments.filter(i => i.cls !== 'proventos' && !linkedInv.has(i.id) && !(i.ticker && /brapi|B3/.test(i.priceSource || '')) && E.invValue(i) > 0);
    const acc = s.accounts.filter(a => !linkedAcc.has(a.id) && U.isNum(a.balance) && a.balance !== 0);
    return { inv, acc };
  }

  /** O que fazer quando um banco para de chegar, conforme o motivo que a Pluggy deu. */
  function connHelp(i) {
    const B = i.institution, when = s => `${s} Depois, toque em "Buscar agora" em Configurações → Bancos.`;
    if (i.errorCode === 'not_shared' || i.errorCode === 'not_found') return when(`As suas chaves funcionam, mas a Pluggy não liberou ${B} para elas. No Meu Pluggy (passport.pluggy.ai) → aba "Passaporte" → "Gerenciar credenciais" → "Conexões na API", marque ${B}. Se você reconectou ${B} na Carteira, ele pode ter ganhado um código novo: copie o código e adicione em "Bancos conectados" (e remova o antigo).`);
    if (i.errorCode === 'auth') return when('As chaves do Meu Pluggy foram recusadas: o Client Secret foi trocado ou revogado. No Meu Pluggy, gere um novo secret e cole em Configurações → Bancos → "Conectar Meu Pluggy".');
    if (i.status === 'LOGIN_ERROR') return when(`O banco pediu nova autorização. No Meu Pluggy → aba "Carteira", reconecte ${B} (a autorização é feita no app do banco).`);
    return when((i.error || 'O banco não respondeu.') + ' Os dados desse banco pararam de chegar. Se continuar, confira ' + B + ' no Meu Pluggy (aba "Carteira").');
  }
  /** Onde um item mora no app: texto da linha + tela, aba, linha e coluna para abrir direto nele. */
  function place(kind, x, o = {}) {
    const P = { investments: ['investimentos', 'value', x.name + (x.ticker && x.ticker !== x.name ? ` (${x.ticker})` : ''), () => E.invValue(x)], accounts: ['liquidez', 'balance', x.name, () => x.balance], cards: ['cartoes', 'name', x.name, () => null],
      debts: ['dividas', 'name', x.name, () => x.payment], transactions: ['despesas', 'amount', `${U.fmtDate(x.date)} · ${x.desc}`, () => x.amount],
      cardInvoices: ['cartoes', 'status', () => { const c = (o.s || S()).cards.find(y => y.id === x.cardId); return `Fatura ${c ? c.name : 'de cartão'} · ${x.dueDate ? 'venceu em ' + U.fmtDate(x.dueDate) : U.ymLabel(x.ym)}`; }, () => x.amount] }[kind];
    const label = typeof P[2] === 'function' ? P[2]() : P[2], val = P[3]();
    return { label: label + (o.other ? ' (2 parecidos)' : ''), value: U.isNum(val) ? U.brl(val) : '', route: P[0], to: { ids: [x.id, ...(o.other ? [o.other.id] : [])], cell: o.cell || P[1], label, hint: o.hint || (o.other ? 'Os dois itens parecidos estão destacados. Se forem o mesmo, volte e toque em "Conferir este".' : 'Confira este item.'), ...(kind === 'transactions' ? { ui: { despTab: 'lanc', txMonth: U.ymOf(x.date) } } : {}) } };
  }
  const openItem = (f, it) => MF.app.goTo(it.route, { ...it.to, back: f.id });
  /** Toque no quadrado: abre a tela que resolve (vínculos, repetidos, bancos…); quando o conserto é no próprio item, vai direto a ele. */
  function openPoint(f) { const n = (f.items || []).length; if (n && (f.itemsFirst || !f.fix)) return openItem(f, f.items[0]); if (f.fix) f.fix[1](); }
  /** A resposta guardada ainda vale? Vale se tudo o que está no ponto agora já fazia parte dele quando você respondeu: um item a menos não reabre a pergunta.
   *  near: o valor pode variar um pouco (até 25% ou R$ 50) sem perguntar de novo. */
  function answered(was, now, near) {
    if (was === undefined || was === null) return false; if (was === now) return true;
    const W = String(was).split('|'), N = String(now).split('|'); if (!now || !N.every(Boolean)) return false; const cut = x => { const i = x.lastIndexOf(':'); return i > 0 && x.slice(i + 1).trim() !== '' && Number.isFinite(Number(x.slice(i + 1))) ? [x.slice(0, i), Number(x.slice(i + 1))] : null; };
    return N.every(x => W.includes(x) || (near && (c => c && W.some(w => { const o = cut(w); return o && o[0] === c[0] && Math.abs(o[1] - c[1]) <= Math.max(50, Math.abs(o[1]) * 0.25); }))(cut(x))));
  }
  /** Lista de pontos para conferir. level: 'alta' (mexe nos números) ou 'media'. */
  function run(s = S()) {
    if (!s) return [];
    const out = [], ok = (s.meta && s.meta.checksOk) || {};
    const add = f => { if (answered(ok[f.id], f.key, f.near)) return; out.push(f); };
    // conferidos um a um: some só aquele item; se o valor dele mudar, volta a aparecer
    const open = (id, list, keyOf, valOf) => { const g = new Set(String(ok[id] || '').split('|')); return list.filter(x => ok[id + '#' + keyOf(x)] !== fp(valOf(x)) && !g.has(String(keyOf(x)))); };
    const one = (id, key, val, o = {}) => ({ okKey: id + '#' + key, okVal: fp(val), ...o });
    const bankOn = !!((s.settings.server || {}).token && s.bank && s.bank.lastSyncAt);

    if (readOnly(s)) add({ id: 'device', key: fp(s.meta.movedToServerAt), level: 'alta', title: 'Este aparelho está desatualizado', text: 'Seus outros aparelhos já sincronizam pelo servidor. Enquanto este não passar para o servidor, ele fica só para leitura (para não criar dados conflitantes).', fix: ['Passar para o servidor', () => MF.app.go('config')], noOk: true });

    { const b = s.bank || {}, names = [], dupT = []; // o mesmo item do app recebendo dados de 2+ itens do banco (vínculos antigos)
      for (const map of [b.links || {}, b.invLinks || {}]) { const c = {}; for (const v of Object.values(map)) if (v && v !== 'ignore') c[v] = (c[v] || 0) + 1;
        for (const [v, n] of Object.entries(c)) if (n > 1) { const [k, id] = v.split(':'); const x = (k === 'card' ? s.cards : k === 'account' ? s.accounts : k === 'inv' ? s.investments : []).find(y => y.id === id); names.push(x ? x.name : v); const pl = { card: 'cards', account: 'accounts', inv: 'investments' }[k]; if (x && pl) dupT.push(place(pl, x)); } }
      if (names.length) add({ id: 'links-dup', key: fp(...names), level: 'alta', title: `${names.length} item(ns) do app recebem dados de mais de um item do banco`, text: `${names.join(', ')}. Um sobrescreveria o outro — por isso o app parou de atualizar esses itens até você corrigir. Abra os vínculos: o app já sugere o destino certo para cada um.`, fix: ['Ver contas e cartões', () => MF.bank.link()], noOk: true, items: dupT }); }
    const dups = MF.dups ? MF.dups.pending(s) : [];
    if (dups.length) add({ id: 'dups', key: fp(...dups.map(d => d.keep.id + '>' + d.drop.id)), level: dups.some(d => d.sure) ? 'alta' : 'media', title: `${dups.length} possível(is) item(ns) repetido(s)`, text: 'Itens repetidos contam o mesmo dinheiro duas vezes (patrimônio, gastos ou dívidas). Confira lado a lado e junte só o que for de fato repetido.', fix: ['Conferir repetidos', () => MF.dups.review()], items: dups.map(d => ({ ...place(d.kind, d.keep, { other: d.drop }), ...one('dups', MF.dups.pairKey(d), 'ok', { okLabel: 'Não é repetido', act: ['Conferir este', () => MF.dups.reviewOne(MF.dups.pairKey(d))] }) })) });

    if (bankOn) for (const r of bankRecon(s)) if ((b0 => { r.loose = r.loose.filter(e => !e.idle && (b0.autoImport === false || ((e.kind === 'inv' ? b0.invLinks : e.kind === 'loan' ? b0.loanLinks : b0.links) || {})[e.id] || e.kind === 'loan')); return r.loose.length; })(s.bank || {})) add({ id: 'bank-loose:' + r.institution, near: true, key: fp(...r.loose.map(e => e.id + ':' + e.value)), level: 'alta', title: r.loose.length === 1 ? `${r.institution}: ${r.loose[0].plain || r.loose[0].name} está fora do app` : `${r.institution}: ${r.loose.length} itens estão fora do app`, text: `${r.loose.slice(0, 4).map(e => `${e.plain || e.name}: ${U.brl(e.value)}`).join('; ')}${r.loose.length > 4 ? '…' : ''}. O banco informa, mas não soma no seu dinheiro. Veja o que é e escolha o que fazer.`, fix: ['Ver o que é', () => MF.bank.resolve(r.institution, r.loose)] });

    if (bankOn) { const m = manualItems(s), old = open('manual', [...m.inv.map(i => ({ id: i.id, n: i.name, d: [i.priceDate, i.valueDate].filter(Boolean).map(String).sort().pop() || null, v: E.invValue(i), to: place('investments', i, { cell: U.isNum(i.qty) && U.isNum(i.price) ? 'price' : 'value', hint: 'Digite aqui o valor de hoje, como aparece no banco ou na corretora.' }) })), ...m.acc.map(a => ({ id: a.id, n: a.name, d: a.balanceDate || null, v: a.balance, to: place('accounts', a, { hint: 'Digite aqui o saldo de hoje, como aparece no banco.' }) }))].filter(x => x.d === null || ageDays(x.d) > 30), x => x.id, x => x.v);
      if (old.length) add({ id: 'manual', key: fp(...old.map(x => x.n + ':' + x.v)), level: 'media', title: `${old.length} valor(es) digitado(s) que nenhum banco atualiza`, text: 'Alguns itens (ex.: um segundo Tesouro do mesmo tipo) não vêm pelo Open Finance: toque em cada um e digite o valor atual.', fix: null, items: old.map(x => ({ ...x.to, ...one('manual', x.id, x.v), label: `${x.to.label} — ${x.d ? 'há ' + ageDays(x.d) + ' dias' : 'sem data'}` })) }); }

    const noAvg = open('avg', s.investments.filter(i => i.ticker && U.isNum(i.qty) && i.qty > 0 && !(U.isNum(i.avgPrice) && i.avgPrice > 0)), i => i.id, () => 'ok');
    if (noAvg.length) add({ id: 'avg', key: fp(...noAvg.map(i => i.id)), level: 'media', title: `${noAvg.length} ação(ões)/fundo(s) sem preço médio`, text: `${noAvg.map(i => i.ticker).join(', ')}: sem o preço médio o app não calcula seu ganho ou perda. Importe um print da tela do ativo na corretora e o app preenche sozinho, ou toque no ativo para digitar.`, fix: ['Importar print', () => MF.statements.quick()], itemsFirst: true, items: noAvg.map(i => ({ ...place('investments', i, { cell: 'avgPrice', hint: 'Digite aqui o preço médio que aparece na corretora.' }), ...one('avg', i.id, 'ok') })) });

    const qtyOff = open('qty', s.investments.filter(i => i.ticker && U.isNum(i.qty) && U.isNum(i.price) && U.isNum(i.value) && i.value > 0 && Math.abs(i.qty * i.price - i.value) / i.value > 0.03), i => i.id, i => i.qty);
    if (qtyOff.length) add({ id: 'qty', key: fp(...qtyOff.map(i => i.id + ':' + i.qty)), level: 'media', title: `Quantidade × cotação não bate em ${qtyOff.length} ativo(s)`, text: `${qtyOff.map(i => `${i.ticker}: ${U.numMax(i.qty, 4)} × ${U.brl(i.price)} = ${U.brl(i.qty * i.price)}, mas o valor é ${U.brl(i.value)}`).join('; ')}. Confira a quantidade na corretora — na próxima cotação o app recalcula com ela.`, fix: null, items: qtyOff.map(i => ({ ...place('investments', i, { cell: 'qty', hint: 'Confira a quantidade com a da corretora.' }), ...one('qty', i.id, i.qty) })) });

    for (const a of (MF.pj ? MF.pj.stale(s) : [])) add({ id: 'pj:' + a.id, key: fp(U.ymNow()), level: 'media', title: `${a.name}: sem extrato importado neste mês`, text: 'Contas da empresa não vêm pelo Meu Pluggy. Baixe o extrato no banco e importe — leva 1 minuto e mantém o caixa da empresa em dia.', fix: ['Importar extrato', () => MF.pj.importGuide(a)] });
    { const z = MF.saldos.status(s); if (z.neg.length) add({ id: 'neg', near: true, key: fp(...z.neg.map(x => x.id + ':' + Math.round(x.balance))), level: 'alta', title: `${z.neg.length} conta(s) negativa(s)`, text: z.neg.map(x => { const l = MF.saldos.limits(s).find(y => y.state === 'usando' && y.accounts.some(a => a.id === x.id)); return `${x.name}: ${U.brl(x.balance)}${l ? ` (o banco informa ${U.brl(l.value)} de limite em uso)` : ''}`; }).join('; ') + '. Juros de cheque especial costumam ser altos.', fix: ['Ver saldos', () => MF.saldos.box()] });
      if (z.twins.length) add({ id: 'twin', key: fp(...z.twins.map(x => x.id)), level: 'alta', title: `${z.twins.length} conta(s) pode(m) estar somada(s) duas vezes`, text: z.twins.map(x => `${x.name} (${U.brl(x.balance)}) não está ligada ao banco, mas ${MF.smart.accNick(s, x.twin.id)} está`).join('; ') + '.', fix: ['Ver saldos', () => MF.saldos.box()] });
      if (z.off.length) add({ id: 'recon', key: fp(...z.off.map(x => x.id + ':' + x.r.diff)), level: 'media', title: `Saldo e extrato não fecham em ${z.off.length} conta(s)`, text: z.off.map(x => `${x.name}: diferença de ${U.brl(Math.abs(x.r.diff))}`).join('; ') + '. Pode faltar um lançamento ou haver um repetido.', fix: ['Ver saldos', () => MF.saldos.box()] }); }
    { const L = MF.importer.badBacks(s); if (L.length) add({ id: 'backs', key: fp(...L.map(t => t.id)), level: 'alta', title: `${L.length} Pix recusado(s) ou devolução(ões) contado(s) como receita`, text: `Somam ${U.brl(U.sum(L, t => t.amount))} nas suas entradas, mas é dinheiro seu que voltou. "Corrigir" tira da receita e, quando acha a saída de mesmo valor, tira também do gasto.`, fix: ['Corrigir', () => MF.importer.fixBacks()], items: L.map(t => place('transactions', t)) }); }
    { const L = MF.importer.badAuto(s); if (L.length) add({ id: 'autoinv', key: fp(...L.map(t => t.id)), level: 'alta', title: `${L.length} aplicação(ões) automática(s) do banco contada(s) como renda ou gasto`, text: `É o saldo parado indo e voltando sozinho (ex.: BB Rende Fácil), não é dinheiro novo nem gasto. "Corrigir" tira ${U.brl(U.sum(L, t => t.amount))} dessa soma; os lançamentos continuam no extrato.`, fix: ['Corrigir', () => MF.importer.fixAuto()], items: L.map(t => place('transactions', t)) }); }
    for (const g of MF.same.find(s)) add({ id: 'same:' + g.a + g.b, key: 'v1', level: 'alta', title: `O mesmo extrato parece ter entrado duas vezes (${g.pairs.length} lançamentos)`, text: g.med.length ? MF.w`${g.med.length} recebimento(s) contam em dobro em Medicina: ${U.brl(g.total)}.` : 'Os lançamentos estão em dobro no extrato.', fix: ['Conferir e corrigir', () => MF.same.review(g)] });
    for (const a of s.accounts) if (!a.potOf && a.holder !== 'outro' && !MF.pj.potFor(s, a.id) && s.transactions.some(t => t.accountId === a.id && !t.planned && MF.importer.isPotMove(t.desc) && U.daysBetween(t.date, U.today()) <= 120)) add({ id: 'pot:' + a.id, key: 'v1', level: 'media', title: `${a.name}: tem dinheiro em cofrinhos?`, text: 'O extrato mostra dinheiro guardado ou retirado de cofrinho, mas o saldo da conta não inclui essa parte. Informe o total guardado e, se quiser, para que é cada parte.', fix: ['Informar', () => MF.pj.askPot(a)] });
    { const L = MF.importer.badMoves(s).map(x => x.t); if (L.length) add({ id: 'moves', key: fp(...L.map(t => t.id)), level: 'alta', title: `${L.length} venda(s) de investimento ou transferência(s) sua(s) contada(s) como renda ou gasto`, text: `Somam ${U.brl(U.sum(L, t => t.amount))}. É dinheiro que já era seu. Dividendos, juros e rendimentos continuam contando como renda.`, fix: ['Corrigir', () => MF.importer.fixMoves()], items: L.map(t => place('transactions', t)) }); }
    { const L = MF.importer.badSweep(s); if (L.length) add({ id: 'sweep', key: fp(...L.map(t => t.id)), level: 'alta', title: `${L.length} lançamento(s) que entram e saem da mesma conta: aplicação automática?`, text: `${[...new Set(L.map(t => t.desc))].slice(0, 2).join('; ')}. Se é o banco aplicando o saldo parado, toque em "Corrigir": sai da renda e dos gastos, sem apagar nada. Se não é, abra cada um e escolha o que é.`, fix: ['Corrigir', () => MF.importer.fixAuto(MF.importer.badSweep(S()))], items: L.map(t => place('transactions', t)) }); }
    { const L = s.transactions.filter(t => t.dir === 'entrada' && t.kind === 'neutro' && t.kindNote === 'A confirmar'); if (L.length) add({ id: 'toconfirm', key: fp(...L.map(t => t.id)), level: 'media', title: `${L.length} entrada(s) a confirmar (${U.brl(U.sum(L, t => t.amount))})`, text: 'Não estão somando na sua renda até você dizer o que são, em "O que é".', fix: null, items: L.map(t => place('transactions', t)) }); }
    for (const a of s.accounts) if (U.isNum(a.autoInv) && a.autoInv > 0.005 && !a.autoMode && a.holder !== 'outro') add({ id: 'autobal:' + a.id, key: 'v1', level: 'media', title: `${MF.smart.accNick(s, a.id)}: ${U.brl(a.autoInv)} aplicados automaticamente`, text: `O banco informou esse valor separado do saldo de ${U.brl(a.balance)}. Confira no aplicativo do banco se o saldo já inclui essa aplicação, para o app não esquecer nem contar duas vezes.`, fix: ['Responder', () => MF.bank.askAuto(a.id)] });
    { const L = MF.importer.badOwn(s); if (L.length) add({ id: 'ownmove', key: fp(...L.map(e => e.id)), level: 'alta', title: MF.w`${L.length} retirada(s) de cofrinho ou reserva contada(s) como consulta`, text: MF.w`Somam ${U.brl(U.sum(L, e => e.gross))} em Medicina, mas é dinheiro seu que só saiu da reserva. "Corrigir" tira da renda; os lançamentos continuam no extrato como transferência.`, fix: ['Corrigir', () => MF.importer.fixOwn()] }); }
    { const y = U.ymNow(), g = E.profitGap(s, y); if (g) add({ id: 'profit:' + y, key: fp(g.lucro, g.net), level: 'media', title: MF.w`Lucros da empresa maiores que a renda lançada em Medicina (diferença de ${U.brl(g.gap)})`, text: MF.w`Neste mês você recebeu ${U.brl(g.lucro)} da sua empresa, mas em Rendas → Medicina há ${U.brl(g.net)} líquidos lançados. Lucro não soma como renda; então, se faltam consultas, suas entradas estão menores do que a realidade. Importe o extrato da conta da empresa. Se o dinheiro é de consultas de meses anteriores, está certo assim.`, fix: ['Importar extratos', () => MF.statements.open()] }); }
    const late = MF.statements ? MF.statements.stale(s) : [];
    if (late.length) add({ id: 'stmt', key: fp(U.today().slice(0, 7), ...late.map(a => a.id + a.stmtUntil)), level: 'media', title: `Hora de importar os extratos (${late.length} conta(s))`, text: `${late.map(a => `${a.name}: até ${U.fmtDate(a.stmtUntil)}`).join('; ')}. Escolha todos os arquivos de uma vez: o app organiza e só pergunta as dúvidas.`, fix: ['Importar extratos', () => MF.statements.open()] });
    const inv = open('invoices', MF.bank && MF.bank.staleInvoices ? MF.bank.staleInvoices(s) : [], v => v.id, v => v.amount);
    if (inv.length) add({ id: 'invoices', key: fp(...inv.map(v => v.id)), level: 'alta', title: `${inv.length} fatura(s) antiga(s) ainda "aberta(s)"`, text: 'Faturas já vencidas marcadas como abertas pesam no Mês a mês como se ainda fossem ser pagas. Se já foram pagas, marque como pagas.', fix: ['Marcar como pagas', () => MF.bank.closeStale()], items: inv.map(v => ({ ...place('cardInvoices', v, { s, hint: 'Se já foi paga, mude a Situação para "Paga".' }), ...one('invoices', v.id, v.amount, { act: ['Marcar como paga', () => MF.bank.closeStale(v.id)] }) })), itemsFirst: true });

    for (const i of ((s.bank || {}).lastItems || [])) {
      const left = i.consentExpiresAt ? Math.ceil((new Date(i.consentExpiresAt) - Date.now()) / DAY) : null;
      if (!i.ok || i.status === 'LOGIN_ERROR') add({ id: 'conn:' + i.institution, key: fp(i.error || i.status), level: 'alta', title: `${i.institution}: a conexão precisa de atenção`, text: connHelp(i), fix: ['Bancos conectados', () => MF.bank.manage()] });
      else if (left !== null && left <= 30) add({ id: 'consent:' + i.institution, key: fp(i.consentExpiresAt), level: left <= 7 ? 'alta' : 'media', title: `${i.institution}: autorização vence em ${Math.max(0, left)} dia(s)`, text: 'A autorização do Open Finance vale 12 meses. Renove no Meu Pluggy antes de vencer para os dados não pararem de chegar.', fix: ['Bancos conectados', () => MF.bank.manage()] });
    }

    { const L = MF.saldos.limits(s), A = L.filter(x => x.state === 'semconta'), O = L.filter(x => x.state === 'outra'), names = Q => Q.map(e => `${e.institution}: ${e.name} (${U.brl(e.value)})`).join('; ');
      if (A.length) add({ id: 'overdraft', near: true, key: fp(...A.map(e => e.id + ':' + U.r2(e.value))), level: 'media', title: `Uso de limite ou cheque especial: ${U.brl(U.sum(A, e => e.value))}`, text: `${names(A)}. A conta desse banco não está no app, então não consigo ver se já foi coberto. Se já foi, toque em "Está certo assim".`, fix: ['Ver contas do banco', () => MF.bank.link()] });
      if (O.length) add({ id: 'loan-open', near: true, key: fp(...O.map(e => e.id + ':' + U.r2(e.value))), level: 'media', title: `Dívida informada pelo banco, sem parcelas: ${U.brl(U.sum(O, e => e.value))}`, text: `${names(O)}. O banco não disse quantas parcelas são. Se ainda existe, cadastre em Dívidas.`, fix: ['Abrir Dívidas', () => MF.app.go('dividas')] }); }
    for (const g of MF.pj.sameName(s)) add({ id: 'samename:' + [g.keep.a.id, g.drop.a.id].sort().join('+'), key: 'v1', level: 'alta', title: `Duas contas com o mesmo nome: ${g.keep.a.name}`, text: `${[g.keep, g.drop].map(x => `uma com ${U.brl(x.a.balance)} e ${x.n} lançamento(s) (${MF.pj.balSource(x).t})`).join('; ').replace('; uma', '; outra')}. Se for a mesma conta, junte. Se forem duas contas de verdade, toque em "Está certo assim".`, fix: ['Juntar numa só', () => MF.pj.joinSame(g)] });
    return out.sort((a, b) => (a.level === 'alta' ? 0 : 1) - (b.level === 'alta' ? 0 : 1));
  }

  function markOk(f) { MF.app.mutate(`Qualidade dos dados: "${f.title}" — está certo assim`, st => { st.meta.checksOk = { ...(st.meta.checksOk || {}), [f.id]: f.key, ...Object.fromEntries((f.items || []).filter(i => i.okKey).map(i => [i.okKey, i.okVal])) }; }); }
  /** Confere um item só da lista. */
  function markItem(it) { MF.app.mutate(`Qualidade dos dados: ${it.label} — conferido`, st => { st.meta.checksOk = { ...(st.meta.checksOk || {}), [it.okKey]: it.okVal }; }); }
  async function resetOk() { if (await UI.confirmBox('Apagar as suas respostas da Conferência e perguntar tudo de novo?', { ok: 'Perguntar de novo' })) MF.app.mutate('Qualidade dos dados: voltar a perguntar tudo', st => { st.meta.checksOk = {}; }); }

  /** O que você respondeu em outro aparelho e não existe aqui (usado quando os dois mudaram ao mesmo tempo). Não troca nenhuma resposta. */
  function mergeAnswers(st, other) {
    const RST = /voltar a perguntar tudo/, reset = x => (x.audit || []).filter(e => RST.test(e.desc || '')).map(e => e.ts).pop() || ''; let n = 0;
    if (reset(st) === reset(other)) for (const [k, v] of Object.entries((other.meta || {}).checksOk || {})) { const m = st.meta.checksOk = st.meta.checksOk || {}; if (m[k] === undefined) { m[k] = v; n++; } }
    for (const a of st.accounts) { const o = (other.accounts || []).find(x => x.id === a.id); if (o && o.autoMode === 'inclui' && !a.autoMode) { a.autoMode = o.autoMode; if (o.autoBy) a.autoBy = o.autoBy; n++; } }
    return n;
  }

  const many = f => (f.items || []).filter(i => i.okKey).length > 1;
  /** Quadro da Conferência: lista com o botão que resolve e o "Está certo assim". */
  function card(s = S()) {
    const list = run(s), dismissed = Object.keys((s.meta && s.meta.checksOk) || {}).length;
    const body = list.length ? h('ul', { class: 'chk-list' }, list.map(f => h('li', { class: 'chk-item open ' + f.level, 'data-chk': f.id },
      h('div', { class: 'chk-t' }, h('b', null, h('button', { type: 'button', class: 'chk-open', on: { click: () => openPoint(f) } }, f.title)), h('span', { class: 'chk-lv' }, f.level === 'alta' ? 'mexe nos números' : 'conferir')),
      h('p', null, f.text),
      (f.items || []).length ? h('ul', { class: 'chk-go' }, f.items.slice(0, 12).map(it => h('li', null, h('button', { type: 'button', 'aria-label': `Abrir no app: ${it.label}`, on: { click: () => openItem(f, it) } }, h('span', null, it.label), it.value ? h('b', null, it.value) : null),
        it.okKey && f.items.length > 1 ? h('div', { class: 'chk-one' }, it.act ? UI.btn(it.act[0], it.act[1], 'sm') : null, UI.btn(it.okLabel || 'Está certo assim', () => markItem(it), 'sm ghost', 'check')) : null))) : null,
      (f.items || []).length > 12 ? h('small', { class: 'muted' }, `e mais ${f.items.length - 12}.`) : null,
      h('div', { class: 'btns' }, f.fix ? UI.btn(f.fix[0] + (many(f) ? ' (todos)' : ''), f.fix[1], 'sm primary') : null, f.noOk ? null : UI.btn(many(f) ? 'Todos estão certos' : 'Está certo assim', () => markOk(f), 'sm ghost', 'check')))))
      : h('p', null, '✓ Tudo conferido: nenhum ponto pendente.');
    const recon = bankRecon(s);
    return UI.card('Qualidade dos dados' + (list.length ? ` · ${list.length}` : ''), [
      h('p', { class: 'muted' }, 'O app confere sozinho repetidos, valores desatualizados, faturas antigas e se o que cada banco informa está no app. Toque num ponto para ir direto ao lugar de corrigir.'),
      body,
      recon.length ? UI.formula('Conferência banco × app', recon.map(r => `${r.institution}${r.at ? ` (dados de ${new Date(r.at).toLocaleDateString('pt-BR')})` : ''}: o banco informa ${U.brl(r.total)}; ${U.brl(r.linked)} estão ligados a itens do app${r.loose.length ? `; ${U.brl(U.sum(r.loose, e => e.value))} não estão (${r.loose.map(e => e.name).join(', ')})` : ' — tudo bate'}.`)) : null,
      dismissed ? h('div', { class: 'btns' }, UI.btn(`Rever ${dismissed} resposta(s)`, resetOk, 'sm ghost', 'undo')) : null], { icon: 'check', cls: 'saude', anchor: 'saude' });
  }
  return { run, card, markItem, readOnly, bankRecon, manualItems, markOk, answered, mergeAnswers };
})();
