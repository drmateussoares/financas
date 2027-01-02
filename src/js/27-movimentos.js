/* =====================================================================
 * MOVIMENTOS — quem paga, de onde o dinheiro saiu e onde ele está.
 * • Fontes pagadoras: uma regra por pessoa ou empresa (já líquido, com imposto,
 *   extra do trabalho, só acerto…). Vale para o passado e para o futuro.
 * • Movimentações entre contas: liga a saída de um lugar à entrada em outro
 *   (venda de ações → corretora → conta → fatura do cartão).
 * • Carteira de Bitcoin e de Ethereum: saldo público, só leitura, pelo servidor da pessoa.
 * ===================================================================== */
MF.money = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn } = UI, S = () => MF.session.state;
  const M = (d, f, o) => MF.app.mutate(d, f, o);

  /* --------------------------- quem me paga --------------------------- */
  const AS = [['liquido', 'Meu trabalho: já vem livre de imposto e taxas'], ['bruto', 'Meu trabalho: falta descontar o imposto'], ['extra', '13º, férias, reembolso ou extra do emprego'], ['receita', 'Outra renda'], ['lucro', 'Lucro da minha empresa'], ['terceiro', 'Acerto ou rateio: não é renda'], ['transferencia', 'Sou eu mesmo, por outra conta'], ['varia', 'Depende: perguntar a cada pagamento']];
  const keyOf = t => MF.smart.partyKey(t);
  /** Regra que vale para este lançamento (ou null). */
  function payerOf(st, t) { if (!(st.payers || []).length || t.dir !== 'entrada') return null; const k = keyOf(t); return k.length < 4 ? null : st.payers.find(p => { const q = keyOf(p.name); return q && (q === k || k.startsWith(q + ' ') || (q.includes(' ') && k.includes(' ') && (q.startsWith(k) || k.startsWith(q)))); }) || null; }
  const KIND = { liquido: { kind: 'medicina', taxPct: 0 }, bruto: { kind: 'medicina' }, extra: { kind: 'receita', kindNote: 'Extra do trabalho' }, receita: { kind: 'receita' }, lucro: { kind: 'lucro' }, terceiro: { kind: 'terceiro' }, transferencia: { kind: 'transferencia' } };
  const nameOf = t => MF.smart.who(t) || U.clean(t.desc, 60);
  /** Aplica uma classificação a um lançamento já gravado, criando ou tirando o recebimento ligado a ele. */
  function applyAs(st, t, as, part) {
    const val = U.isNum(part) ? part : t.amount; if (U.isNum(part)) t.part = part; else delete t.part; // só uma parte é renda: o resto fica fora das contas
    const k = KIND[as]; if (!k) return; const sal = k.kind === 'receita' && !t.medEntryId && (MF.importer.incomeMatch(st, t) || E.inKind(st, U.ymOf(t.date), { ...t, kind: 'receita', catOk: false, kindNote: '' }) === 'ja_renda'); if (sal) { t.kind = 'ja_renda'; t.catOk = true; delete t.ask; delete t.kindNote; return; } // o salário do mesmo pagador já está em Rendas: não soma de novo
    const mine = t.medEntryId && st.medEntries.find(e => e.id === t.medEntryId);
    t.kind = k.kind; t.catOk = true; delete t.ask; delete t.flagOk; if (k.kindNote) t.kindNote = k.kindNote; else delete t.kindNote;
    if (k.kind === 'medicina') {
      if (mine) { if (U.isNum(k.taxPct)) mine.taxPct = k.taxPct; else if (mine.payer) delete mine.taxPct; if (U.isNum(k.taxPct)) mine.feePct = 0; mine.gross = val; mine.payer = true; return; }
      const near = st.medEntries.find(e => e.status !== 'cancelado' && Math.abs((e.gross || 0) - val) < 0.01 && Math.abs(U.daysBetween(e.date, t.date)) <= 3 && !st.transactions.some(x => x.medEntryId === e.id)); // já lançado à mão: liga, não repete
      if (near) { t.medEntryId = near.id; t.kind = 'ja_medicina'; if (U.isNum(k.taxPct)) { near.taxPct = k.taxPct; near.feePct = 0; } return; }
      const id = U.uid(); st.medEntries.push({ id, date: t.date, gross: val, status: 'recebido', type: MF.engine.baseType(st), feePct: 0, ...(U.isNum(k.taxPct) ? { taxPct: k.taxPct } : {}), source: nameOf(t), payer: true, prov: 'banco' }); t.medEntryId = id;
    } else if (mine && mine.payer) { st.medEntries = st.medEntries.filter(e => e !== mine); delete t.medEntryId; }
  }
  /** Cria ou muda a regra e aplica a tudo o que essa pessoa ou empresa já pagou. */
  function setPayer(st, name, as, open) {
    st.payers = st.payers || []; let p = st.payers.find(x => keyOf(x.name) === keyOf(name)); if (!p) { p = { id: U.uid(), name }; st.payers.push(p); } p.as = as; if (as === 'varia') return 0; // cada pagamento é um caso: nada é mudado em lote
    const off = E.pjAccountIds(st); let n = 0; for (const t of st.transactions) if (t.dir === 'entrada' && !t.planned && t.method !== 'cartao' && !off.has(t.accountId) && payerOf(st, t) === p && !t.solo && !(open && t.catOk)) { // resposta dada só para aquele pagamento não muda
      applyAs(st, t, as); n++; } return n;
  }
  function payersCard(s) {
    const L = s.payers || [], used = p => { const T = s.transactions.filter(t => t.dir === 'entrada' && payerOf(s, t) === p); return T.length ? `${T.length} vez(es), ${U.brl(U.sum(T, t => t.amount))}` : 'nenhum lançamento ainda'; };
    const add = async () => { const r = await UI.form('Quem te paga?', [{ key: 'name', label: 'Nome como aparece no extrato', required: true, full: true, placeholder: 'ex.: Empresa Modelo Ltda' }, { key: 'as', label: 'O que esse dinheiro é', type: 'select', full: true, options: AS }], { as: 'liquido' }); if (!r) return; let n = 0; M(`Fontes pagadoras: ${r.name}`, st => { n = setPayer(st, r.name.trim(), r.as); }); UI.toast(n ? `Regra criada e aplicada a ${n} lançamento(s).` : 'Regra criada. Vale para os próximos.', 'ok'); };
    return UI.card('Fontes pagadoras', [h('p', { class: 'muted' }, 'Uma regra por pessoa ou empresa. Quando o nome aparecer no extrato, o app já sabe o que é e se desconta imposto. Mudar aqui corrige também o que já entrou.'),
      L.length ? UI.table({ rows: L, search: false, stack: true, onEdit: (r, k, v) => M(`Fontes pagadoras: ${r.name}`, st => { const p = st.payers.find(x => x.id === r.id); if (!p) return; if (k === 'as') setPayer(st, p.name, v); else p[k] = v; }), onDelete: async r => { if (await UI.confirmBox(`Tirar a regra de "${r.name}"? O que já foi classificado fica como está.`, { ok: 'Tirar' })) M('Regra de pagador retirada', st => { st.payers = st.payers.filter(x => x.id !== r.id); }); }, columns: [{ key: 'name', label: 'Nome', editable: true }, { key: 'as', label: 'O que é', type: 'select', options: AS, editable: true }, { key: 'u', label: 'Já recebido', fmt: used }] }) : UI.note('Nenhuma regra ainda. Elas também nascem das suas respostas nas perguntas rápidas.'),
      h('div', { class: 'btns' }, btn('Adicionar', add, 'sm', 'plus'))], { icon: 'income', anchor: 'pagadores' });
  }

  /* ------------------------ caminho do dinheiro ------------------------ */
  const ORG = [['cripto', 'Venda de cripto'], ['invest', 'Venda ou resgate de investimento'], ['empresa', 'Minha empresa'], ['cofre', 'Cofrinho ou dinheiro guardado']];
  const orgName = k => ({ cripto: 'Criptomoedas', invest: 'Investimentos', conta: 'Outra conta minha', empresa: 'Minha empresa', cofre: 'Dinheiro guardado', outro: 'Outra origem' })[k] || k;
  const accLabel = (s, id) => MF.smart.accNick(s, id) || 'Conta não informada';
  /** Nome do cofrinho de uma conta: "Cofrinhos (Mercado Pago)". */
  const potLabel = (s, id) => { const n = id && accLabel(s, id); return n && n !== 'Conta não informada' ? `Cofrinhos (${n})` : 'Dinheiro guardado'; };
  const sameText = (a, b) => { const k = MF.importer.descKey(a.desc); return k.length >= 6 && k === MF.importer.descKey(b.desc); };
  /** Origem que a pessoa já respondeu para o mesmo texto do banco, na mesma conta. Só vale o que descreve o tipo do movimento, não um acerto ou caso avulso. */
  const taught = s => { const L = s.transactions.filter(t => t.origin === 'cofre' && t.dir === 'entrada'); return t => L.find(x => x.id !== t.id && x.accountId === t.accountId && sameText(x, t)) || null; };
  /** Cada movimento do próprio dinheiro com de onde saiu e para onde foi. known=false: ninguém sabe a origem. */
  function moves(s, ym) {
    const T = s.transactions.filter(t => !t.planned && t.method !== 'cartao' && !E.isAuto(t.desc) && (!ym || U.ymOf(t.date) === ym)), OWN = /^(transferencia|investimento|lucro|pagamento_fatura)$/, used = new Set(), out = [], learned = taught(s), pot = t => MF.importer.isPotMove(t.desc) || t.origin === 'cofre' || !!learned(t);
    const pool = s.transactions.filter(t => !t.planned && t.method !== 'cartao' && t.dir === 'saida' && !E.isAuto(t.desc) && OWN.test(t.kind) && !MF.importer.isPotMove(t.desc));
    const card = t => { const v = s.cardInvoices.filter(v2 => U.isNum(v2.amount) && v2.dueDate && Math.abs(v2.amount - t.amount) < 0.01 && Math.abs(U.daysBetween(v2.dueDate, t.date)) <= 20)[0], c = v && s.cards.find(x => x.id === v.cardId); return c ? c.name : 'Fatura do cartão'; };
    const inv = t => { const b = t.accountId && MF.statements.bankOf((s.accounts.find(a => a.id === t.accountId) || {}).name); return b ? `Investimentos (${b})` : 'Investimentos'; };
    for (const t of T.filter(x => x.dir === 'entrada' && OWN.test(x.kind))) {
      if (pot(t)) { out.push({ t, from: potLabel(s, t.accountId), to: accLabel(s, t.accountId), v: t.amount, known: true }); continue; }
      const o = pool.find(x => !used.has(x) && Math.abs(x.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 3 && (x.accountId || null) !== (t.accountId || null)); if (o) used.add(o);
      const org = t.origin ? t.originName || orgName(t.origin) : o ? accLabel(s, o.accountId) : t.kind === 'investimento' && !/\bpix\b|\bted\b|\bdoc\b/.test(U.norm(t.desc || '')) ? inv(t) : t.kind === 'lucro' ? 'Minha empresa' : /poupanca|cofrinho|caixinha|reserva/.test(U.norm(t.desc || '')) ? 'Dinheiro guardado' : null;
      out.push({ t, from: org || 'Origem não identificada', to: accLabel(s, t.accountId), v: t.amount, known: !!org });
    }
    for (const t of T.filter(x => x.dir === 'saida' && OWN.test(x.kind) && !used.has(x))) out.push({ t, from: accLabel(s, t.accountId), to: pot(t) ? potLabel(s, t.accountId) : t.kind === 'pagamento_fatura' ? card(t) : t.kind === 'investimento' ? inv(t) : 'Outra conta minha', v: t.amount, known: true });
    return out;
  }
  function paths(s, ym) { const m = new Map(); for (const x of moves(s, ym)) { const k = x.from + '→' + x.to; if (!m.has(k)) m.set(k, { id: k, from: x.from, to: x.to, v: 0, n: 0, known: x.known, last: '', notes: [], list: [] }); const p = m.get(k); p.v += x.v; p.n++; p.list.push(x.t); if (x.t.originNote && !p.notes.includes(x.t.originNote)) p.notes.push(x.t.originNote); if (x.t.date > p.last) p.last = x.t.date; } return [...m.values()].sort((a, b) => a.known - b.known || b.v - a.v); }
  function pathCard(s, ym) {
    const P = paths(s, ym); if (!P.length) return null;
    return UI.card('Movimentações entre contas', [h('p', { class: 'muted' }, 'Dinheiro seu que só mudou de lugar neste mês. Não é renda nem gasto.'), h('ul', { class: 'path' }, P.map(p => h('li', { class: p.known ? '' : 'miss' }, h('div', null, h('b', null, p.from), h('span', { class: 'path-a', 'aria-label': 'foi para' }, '→'), h('b', null, p.to), p.notes.length ? h('small', { class: 'muted d-block' }, p.notes.slice(0, 3).join('; ')) : null), h('div', { class: 'path-v' }, U.brl(p.v), p.n > 1 ? h('small', { class: 'muted' }, ` em ${p.n} vezes`) : h('small', { class: 'muted' }, ` em ${U.fmtDate(p.last)}`)), p.known ? null : btn('Dizer de onde veio', () => whence(p), 'sm'))))], { icon: 'refresh', anchor: 'caminho' });
  }
  /** Os lançamentos sem origem de uma conta, com o texto do banco. Uma resposta pode valer para todos e, no cofrinho, para os próximos iguais. */
  async function whence(p) {
    const s = S(), L = p.list.slice().sort((a, b) => a.date < b.date ? 1 : -1), acc = L[0].accountId, on = new Set(L.map(t => t.id)); let pick = null;
    const OPT = [['cofre', potLabel(s, acc) === 'Dinheiro guardado' ? 'Cofrinho ou dinheiro guardado' : `Cofrinho desta conta (${accLabel(s, acc)})`], ...ownPlaces(s, L[0]).A.map(a => ['acc:' + a[1], a[1]]), ...ownPlaces(s, L[0]).S.map(a => ['acc:' + a[1], a[1]]), ['invest', 'Venda ou resgate de investimento'], ['cripto', 'Venda de cripto'], ['empresa', 'Minha empresa'], ['fora', 'Outra conta minha, fora do app']];
    const body = h('div', null, h('p', null, `Não achei a saída destes valores que entraram em ${p.to}. De onde vieram?`), h('ul', { class: 'pay-l' }, L.map(t => { const id = 'wh-' + t.id, i = h('input', { type: 'checkbox', id, checked: true }); i.addEventListener('change', () => { if (i.checked) on.add(t.id); else on.delete(t.id); }); return h('li', null, i, h('label', { for: id }, h('span', null, h('b', null, U.clean(t.desc || 'sem texto do banco', 90)), h('small', null, U.fmtDate(t.date))), h('b', { class: 'num' }, U.brl(t.amount)))); })),
      h('label', { class: 'fld' }, h('span', null, 'Os marcados vieram de'), UI.input('select', '', v => { pick = v; }, { options: [['', 'Escolha…'], ...OPT], label: 'De onde vieram' })), h('p', { class: 'muted' }, 'Nenhuma destas respostas soma como renda. Se for cofrinho, os próximos com o mesmo texto do banco já entram certos.'));
    const ok = await UI.modal('De onde veio este dinheiro', body, [{ label: 'Cancelar', value: false }, { label: 'Salvar', cls: 'primary', value: true, validate: () => { if (pick && on.size) return true; UI.toast(on.size ? 'Escolha de onde veio.' : 'Marque pelo menos um lançamento.', 'info'); return false; } }]);
    if (!ok) return false; const k = pick.startsWith('acc:') || pick === 'fora' ? 'conta' : pick, name = pick.startsWith('acc:') ? pick.slice(4) : pick === 'fora' ? 'Outra conta minha' : null; if (k === 'cripto') { for (const id of on) setOrigin(id, k); return true; }
    M(`Origem do dinheiro: ${name || orgName(k)}`, st => { for (const t of st.transactions) if (on.has(t.id)) { t.origin = k; if (name) t.originName = name; else delete t.originName; t.catOk = true; delete t.ask; t.kind = k === 'invest' ? 'investimento' : k === 'empresa' ? 'lucro' : 'transferencia'; } });
    UI.toast('Pronto. As movimentações foram atualizadas.', 'ok'); return true;
  }
  /** Entrada grande do próprio dinheiro sem origem conhecida: uma pergunta. */
  /* Extrato antigo importado sem dizer a conta: o app descobre comparando com as contas que já conhece. */
  const loose = t => !t.accountId && !t.cardId && !t.planned && t.method !== 'cartao' && !!t.dir;
  /** O mesmo lançamento, já presente numa conta. */
  const twin = (s, t) => s.transactions.find(x => x.accountId && x.dir === t.dir && !x.planned && x.method !== 'cartao' && Math.abs(x.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 1) || null;
  const files = s => { const m = new Map(); for (const t of s.transactions) if (loose(t) && t.importId) { if (!m.has(t.importId)) m.set(t.importId, []); m.get(t.importId).push(t); } return m; };
  const fromBank = imp => /··|••/.test(imp.file || '') || /^Banco/.test(imp.kind || '');
  /** Conta provável de um extrato sem conta. sure = vários lançamentos iguais numa única conta, ou o nome do arquivo aponta o único banco possível. */
  function guessAccount(s, id, L) {
    const n = new Map(); for (const t of L) { const x = twin(s, t); if (x) n.set(x.accountId, (n.get(x.accountId) || 0) + 1); } const R = [...n].sort((a, b) => b[1] - a[1]), imp = (s.imports || []).find(x => x.id === id) || {};
    if (R.length && R[0][1] >= 3 && R[0][1] >= (R[1] ? R[1][1] * 4 : 0)) return { id: R[0][0], sure: true };
    // veio da conexão com o banco (ex.: "XP · XP ••0001"): é a conta de mesmo nome; se a corretora tem duas, os lançamentos dizem qual
    if (fromBank(imp)) { const base = x => U.norm(x || '').replace(/ · conta (de investimento|digital)$/, '').trim(), l4 = (/••(\d{4})/.exec(imp.file) || [])[1], C = s.accounts.filter(a => !a.potOf && a.holder !== 'outro' && (base(a.name) === base(imp.file) || (l4 && a.name.includes('••' + l4) && MF.statements.bankOf(a.name) === MF.statements.bankOf(imp.file)))); if (C.length === 1) return { id: C[0].id, sure: true };
      if (C.length > 1) { const N = L.map(t => U.norm(t.desc || '')), cc = N.filter(x => /\bpix\b|pagamento (para|de)|boleto|compra (com|no)|fatura/.test(x)).length, iv = N.filter(x => /\bbolsa\b|nota n|\bfii\b|dividendo|juros s|custodia|aplicacao|resgate|tesouro|\bcdb\b/.test(x)).length, r = MF.dups.roleOf(L.map(t => t.desc)) || (cc >= 3 && cc >= iv * 3 ? 'cc' : iv >= 3 && iv >= cc * 3 ? 'inv' : null), D = r ? C.filter(a => (a.kind === 'corretora' || /conta de investimento$/.test(a.name) ? 'inv' : 'cc') === r) : []; if (D.length === 1) return { id: D[0].id, sure: true }; } }
    const b = MF.statements.bankOf(imp.file || ''), A = b ? s.accounts.filter(a => !a.potOf && a.holder !== 'outro' && MF.statements.bankOf(a.name) === b) : []; if (A.length === 1 && (!R.length || R[0][0] === A[0].id)) return { id: A[0].id, sure: true };
    return { id: R.length ? R[0][0] : A.length ? A[0].id : null, sure: false };
  }
  /** Põe a conta em todo o extrato. O que já existe naquela conta não é repetido: sai a cópia sem conta. */
  function setFileAccount(st, id, acc) {
    const L = st.transactions.filter(t => loose(t) && t.importId === id), used = new Set(), drop = new Set(), a = st.accounts.find(x => x.id === acc); if (!a) return 0;
    for (const t of L) { const x = st.transactions.find(y => y.accountId === acc && !used.has(y.id) && y.dir === t.dir && !y.planned && y.method !== 'cartao' && Math.abs(y.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(y.date, t.date)) <= 1);
      if (!x) { t.accountId = acc; used.add(t.id); continue; } used.add(x.id); drop.add(t.id);
      if (t.catOk && !x.catOk) for (const k of ['kind', 'category', 'kindNote', 'catOk', 'solo', 'nick', 'origin', 'part']) if (t[k] !== undefined) x[k] = t[k]; else if (k === 'kindNote') delete x[k]; // vale o que você já tinha decidido
      if (t.medEntryId) { if (!x.medEntryId) x.medEntryId = t.medEntryId; else if (x.medEntryId !== t.medEntryId) { const e = st.medEntries.find(y => y.id === t.medEntryId); if (e && e.importId) st.medEntries = st.medEntries.filter(y => y !== e); } }
      for (const v of st.cardInvoices) if (v.paidTx === t.id) v.paidTx = x.id; for (const o of st.cryptoOps) if (o.txId === t.id) o.txId = x.id; }
    st.transactions = st.transactions.filter(t => !drop.has(t.id)); return L.length;
  }
  function fixFiles(st) { let n = 0; for (const [id, L] of files(st)) { const g = guessAccount(st, id, L); if (g.sure) n += setFileAccount(st, id, g.id); } return n; }
  /** Uma pergunta por arquivo, com tudo o que ajuda a reconhecer. Resolve todos os lançamentos dele. */
  function fileQuestions(s) {
    const min = MF.smart.minAsk(s) * 5, out = [];
    for (const [id, L] of files(s)) { const big = L.slice().sort((a, b) => b.amount - a.amount); if (!big.length || big[0].amount < min) continue; const imp = (s.imports || []).find(x => x.id === id) || {}, g = guessAccount(s, id, L), D = L.map(t => t.date).sort(), acc = s.accounts.filter(a => !a.potOf && a.holder !== 'outro').sort((a, b) => (b.id === g.id) - (a.id === g.id));
      out.push({ type: 'file', id, title: fromBank(imp) ? 'De qual conta são estes lançamentos?' : 'De qual conta é este extrato?', text: fromBank(imp) ? 'Eles vieram da conexão com o banco, mas ficaram sem a conta. Uma resposta resolve todos.' : 'Você importou este arquivo sem dizer a conta. Uma resposta resolve todos os lançamentos dele.', facts: [fromBank(imp) ? `Banco: ${MF.statements.bankOf(imp.file || '') || 'não informado'}${/••(\d{4})/.test(imp.file || '') ? `, conta final ${/••(\d{4})/.exec(imp.file)[1]}` : ''}${imp.at ? `, recebidos em ${U.fmtDate(imp.at.slice(0, 10))}` : ''}` : `Arquivo: ${imp.file || 'nome não guardado'}${imp.at ? `, importado em ${U.fmtDate(imp.at.slice(0, 10))}` : ''}`, `${L.length} lançamento(s), de ${U.fmtDate(D[0])} a ${U.fmtDate(D[D.length - 1])}`, ...big.slice(0, 4).map(t => `${t.dir === 'saida' ? 'Saiu' : 'Entrou'} ${U.brl(t.amount)} em ${U.fmtDate(t.date).slice(0, 5)}: “${U.clean(t.desc, 70)}”`)],
        options: [...acc.map(a => ({ label: MF.smart.accNick(s, a.id) + (a.id === g.id ? ' (mais provável)' : ''), act: () => M('Conta do extrato informada', st => { setFileAccount(st, id, a.id); }) })), { label: 'É de uma conta que não está no app', act: () => M('Extrato de conta fora do app', st => { for (const t of st.transactions) if (loose(t) && t.importId === id) t.noAcc = true; }) }] }); }
    return out.filter(q => s.transactions.some(t => t.importId === q.id && loose(t) && !t.noAcc)).slice(0, 3);
  }
  /** Saídas de mesmo valor, em dias próximos, que podem ser o outro lado deste dinheiro. */
  const sources = (s, t) => s.transactions.filter(x => x.dir === 'saida' && !x.planned && x.method !== 'cartao' && x.id !== t.id && Math.abs(x.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 5 && !(x.accountId && x.accountId === t.accountId)).slice(0, 3);
  function originQuestions(s) {
    const job = jobQuestions(s), fq = fileQuestions(s), wait = new Set(fq.map(q => q.id));
    const min = Math.max(1000, MF.smart.minAsk(s) * 5), from = U.addDays(U.today(), -45), off = E.pjAccountIds(s);
    return [...job, ...fq, ...moves(s).filter(x => !x.known && x.t.dir === 'entrada' && x.v >= min && x.t.date >= from && !x.t.originSkip && !off.has(x.t.accountId) && !(loose(x.t) && (wait.has(x.t.importId) || twin(s, x.t)))).sort((a, b) => b.v - a.v).slice(0, 3).map(x => { const t = x.t, src = sources(s, t), imp = !t.accountId && t.importId && (s.imports || []).find(y => y.id === t.importId);
      return { type: 'origin', id: t.id, title: `De onde vieram estes ${U.brl(x.v)}?`, text: 'Foi enviado por você mesmo. Não conta como renda; é só para o app saber de onde saiu.',
        facts: [t.accountId ? `Entrou em ${x.to}, dia ${U.fmtDate(t.date)}` : `Dia ${U.fmtDate(t.date)}, numa conta que não está no app${imp && imp.file ? ` (arquivo ${imp.file})` : t.importId ? '' : ' (lançado à mão ou na base inicial)'}`, `Texto do banco: “${U.clean(t.desc, 90)}”`, src.length ? 'Achei saída do mesmo valor em dias próximos: veja as primeiras opções' : seen(s, t)],
        options: [...src.map(y => ({ label: `Saiu de ${accLabel(s, y.accountId)} em ${U.fmtDate(y.date).slice(0, 5)}: ${U.clean(MF.smart.short(y), 50)}`, act: () => M('Origem ligada', st => { const a = st.transactions.find(z => z.id === t.id), b = st.transactions.find(z => z.id === y.id); if (!a || !b) return; a.kind = b.kind = 'transferencia'; a.catOk = b.catOk = true; a.origin = 'conta'; b.category = 'outros'; delete a.ask; delete b.ask; }) })), ...again(s, t).map(o => ({ label: `${o.originName}, como da última vez`, act: () => setOrigin(t.id, o.origin, o.originName) })), { label: 'Da minha poupança ou de outra conta minha', act: () => originForm(t.id, 'conta') }, { label: `Acerto de contas com ${s.profile.partnerName || 'outra pessoa'}`, act: () => originForm(t.id, 'acerto') }, ...ORG.map(([k, l]) => ({ label: l, act: () => setOrigin(t.id, k) })), { label: 'Outra coisa: escrever', act: () => originForm(t.id, 'outro') }, { label: 'Não precisa saber', act: () => M('Origem dispensada', st => { const y = st.transactions.find(z => z.id === t.id); if (y) y.originSkip = true; }) }] }; })];
  }
  /** Poupanças que a conexão trouxe e bancos conectados que não mandaram nenhuma. */
  function savings(s) {
    const L = (s.bank && s.bank.links) || {}, got = [], none = [];
    for (const i of (s.bank && s.bank.enabled && s.bank.lastItems) || []) { if (!i.ok) continue; const P = (i.entries || []).filter(e => e.kind === 'account' && (e.sav || /poupan/.test(U.norm(`${e.plain || ''} ${e.name || ''}`)))), bank = MF.statements.bankOf(i.institution) || i.institution; if (P.length) got.push(...P.map(e => ({ bank, id: e.id, on: String(L[e.id] || '').startsWith('account:') }))); else if (!none.includes(bank)) none.push(bank); }
    return { got, none: none.filter(b => !got.some(g => g.bank === b) && !s.accounts.some(a => isSav(a) && MF.statements.bankOf(a.name) === b)) };
  }
  const isSav = a => a.kind === 'poupanca' || /poupan/.test(U.norm(a.name || '')), savName = b => `Poupança (${b})`, SAVB = /^(Banco do Brasil|Caixa|Itaú|Bradesco|Santander|Inter|Sicoob|Sicredi|BRB|C6 Bank|Unicred)$/;
  /** Contas que poderiam ser a origem: as do app e as poupanças que ele não recebe. */
  function ownPlaces(s, t) {
    const A = s.accounts.filter(a => !a.potOf && a.id !== t.accountId && a.holder !== 'outro').map(a => [a.id, accLabel(s, a.id)]), has = new Set(s.accounts.filter(isSav).map(a => MF.statements.bankOf(a.name)));
    const B = [...new Set([...s.accounts.filter(a => a.holder !== 'pj' && a.holder !== 'outro').map(a => MF.statements.bankOf(a.name)), ...savings(s).none, ...savings(s).got.map(x => x.bank)])].filter(b => b && SAVB.test(b) && !has.has(b)).sort();
    return { A, S: B.map(b => ['sav:' + b, savName(b)]) };
  }
  /** Por que o app não achou sozinho: em quais contas procurou e qual poupança não chega até ele. */
  function seen(s, t) {
    const v = savings(s), out = v.got.filter(x => !x.on).map(x => x.bank), miss = v.none.filter(b => SAVB.test(b)), lst = L => [...new Set(L)].join(', ').replace(/, ([^,]*)$/, ' e $1');
    return 'Não achei saída do mesmo valor nas outras contas do app.' + (out.length ? ` A poupança de ${lst(out)} chega pela conexão, mas está fora do app.` : '') + (miss.length ? ` A conexão não traz a poupança de ${lst(miss)}: se saiu de lá, escolha abaixo.` : '');
  }
  /** A última origem escrita ou escolhida para dinheiro que entrou nesta mesma conta. */
  const again = (s, t) => { const L = s.transactions.filter(x => x.id !== t.id && x.origin === 'conta' && x.originName && x.accountId === t.accountId).sort((a, b) => a.date < b.date ? 1 : -1); return L.slice(0, 1); };
  /** Lê o que a pessoa escreveu: "poupança do BB, acerto do Fulano" → a conta e o acerto. */
  function readOrigin(s, text) {
    const n = U.norm(text || ''), bank = MF.statements.bankOf(text), pn = U.norm(s.profile.partnerName || '').split(' ')[0], sav = /poupan/.test(n);
    return { place: sav ? (bank ? savName(bank) : 'Poupança') : null, deal: /\b(acert\w*|rateio|rate\w+|divis\w+|dividi\w*|reembols\w*)\b/.test(n) && (!pn || n.split(/[^a-z0-9]+/).includes(pn) || !/\bcom\b|\bd[eoa]\b/.test(n)), partner: pn.length > 1 && n.split(/[^a-z0-9]+/).includes(pn) };
  }
  async function originForm(id, mode) {
    const s = S(), t = s.transactions.find(x => x.id === id); if (!t) return false; const { A, S: SV } = ownPlaces(s, t), P = s.profile.partnerName;
    const place = { key: 'from', label: 'De qual conta saiu?', type: 'select', full: true, options: [...SV, ...A, ['?', mode === 'conta' ? 'Outra conta, fora do app' : 'Não sei ou não importa']] }, note = { key: 'note', label: mode === 'outro' ? 'Escreva com as suas palavras' : 'Quer anotar algo? (opcional)', full: true, required: mode === 'outro', placeholder: mode === 'outro' ? 'ex.: veio da poupança, acerto das contas de novembro' : 'ex.: contas de novembro' };
    const v = await UI.form(`De onde vieram os ${U.brl(t.amount)}?`, mode === 'outro' ? [{ ...note, help: 'Não conta como renda. O app guarda o texto e tenta reconhecer a conta.' }] : mode === 'acerto' ? [{ key: 'who', label: 'Com quem foi o acerto?', required: true, full: true }, place, note] : [place, note], mode === 'outro' ? {} : { from: mode === 'acerto' ? '?' : (SV[0] || A[0] || ['?'])[0], who: P || '' });
    if (!v) return false;
    const R = readOrigin(s, v.note), acc = A.find(a => a[0] === v.from), sv = SV.find(a => a[0] === v.from), at = acc ? acc[1] : sv ? sv[1] : R.place, who = mode === 'acerto' ? U.clean(v.who || '', 60) : '', deal = mode === 'acerto' || R.deal, same = P && (R.partner && deal || U.norm(who).split(' ')[0] === U.norm(P).split(' ')[0] && !!who);
    const name = at || (mode === 'acerto' ? `Acerto com ${who}` : mode === 'conta' ? 'Outra conta minha' : U.clean(v.note, 60)), text = [mode === 'acerto' && at ? `Acerto com ${who}` : '', name === v.note ? '' : U.clean(v.note || '', 160)].filter(Boolean).join(': ');
    setOrigin(id, at || mode === 'conta' ? 'conta' : 'outro', name, text);
    // acerto do casal: abate o que está pendente, se ainda não foi registrado
    if (same) { const near = (s.shared.transfers || []).find(x => x.dir === 'in' && Math.abs(x.value - t.amount) < 0.01 && Math.abs(U.daysBetween(x.date, t.date)) <= 35); if (near) UI.toast(`O acerto de ${U.brl(near.value)} em ${U.fmtDate(near.date)} já estava registrado.`, 'ok'); else if (await UI.confirmBox(`Registrar também em Casal o que ${P} te passou? Isso abate o que ${P} te deve e não conta como renda. Você pode mudar o valor na próxima tela.`, { ok: 'Registrar', cancel: 'Agora não' })) await MF.forms.transfer({ value: t.amount, date: t.date, dir: 'in', note: U.clean(v.note || '', 120) }); }
    return true;
  }
  function setOrigin(id, k, name, note) {
    M(`Origem do dinheiro: ${name || orgName(k)}`, st => { const t = st.transactions.find(y => y.id === id); if (!t) return; t.origin = k; if (name) t.originName = name; else delete t.originName; if (note) t.originNote = note; else delete t.originNote; t.catOk = true; delete t.ask; t.kind = k === 'cripto' || k === 'invest' ? 'investimento' : k === 'empresa' ? 'lucro' : 'transferencia';
      // venda de cripto entra na apuração; a quantidade fica em branco, porque o extrato não informa
      if (k === 'cripto' && !st.cryptoOps.some(o => o.type === 'venda' && Math.abs((o.grossBRL || 0) - t.amount) <= Math.max(1, t.amount * 0.02) && Math.abs(U.daysBetween(o.date || t.date, t.date)) <= 7)) st.cryptoOps.push({ id: U.uid(), date: t.date, type: 'venda', symbol: st.crypto.length === 1 ? st.crypto[0].symbol : '', qty: null, grossBRL: t.amount, feeBRL: 0, exchange: '', foreign: false, note: 'criada pelo dinheiro que entrou no banco; confira quantidade e corretora', txId: t.id }); });
    if (k === 'cripto') UI.toast('Registrei a venda em Criptomoedas → Operações. Falta só a quantidade e a corretora.', 'ok', 7000);
  }
  /** Fatura que foi paga: o pagamento no extrato fecha a fatura do cartão. */
  function settle(st) { let n = 0; for (const v of st.cardInvoices) { if (v.status === 'paga' || !U.isNum(v.amount) || !(v.amount > 0) || !v.dueDate) continue; const t = st.transactions.find(x => x.kind === 'pagamento_fatura' && x.dir === 'saida' && !x.planned && Math.abs(x.amount - v.amount) < 0.01 && Math.abs(U.daysBetween(x.date, v.dueDate)) <= 20); if (t) { v.status = 'paga'; v.paidTx = t.id; n++; } } return n; }
  /** Duas contas com o mesmo nome (ex.: XP conta digital e XP conta de investimento): o nome passa a dizer qual é qual. */
  function nameTwins(st) {
    const by = new Map(); for (const a of st.accounts) if (!a.potOf) { if (!by.has(a.name)) by.set(a.name, []); by.get(a.name).push(a); } let n = 0;
    for (const L of by.values()) { if (L.length !== 2) continue; const r = L.map(a => MF.dups.accRole(st, a)); if (!r[0] && !r[1]) continue; if (!r[0]) r[0] = r[1] === 'inv' ? 'cc' : 'inv'; if (!r[1]) r[1] = r[0] === 'inv' ? 'cc' : 'inv'; if (r[0] === r[1]) continue; L.forEach((a, i) => { a.name += r[i] === 'inv' ? ' · conta de investimento' : ' · conta digital'; if (r[i] === 'inv') a.kind = 'corretora'; n++; }); }
    return n;
  }
  /** Pix de outra pessoa que estava como "transferência própria": passa ao tipo certo e, se pesar, vira pergunta. */
  function fixThird(st) {
    const off = E.pjAccountIds(st); let n = 0;
    for (const t of st.transactions) { if (t.dir !== 'entrada' || t.kind !== 'transferencia' || t.kindNote || t.origin || t.planned || off.has(t.accountId) || E.isAuto(t.desc) || !/\bpix\b|transf|\bted\b|\bdoc\b/.test(U.norm(t.desc || ''))) continue;
      const p = keyOf(t); if (p.length < 5 || !p.includes(' ') || MF.importer.ownName(st, t.who || t.desc) || MF.importer.ownName(st, t.desc) || /poupanca|conta (digital|corrente|investimento|de investimento)|cofrinho/.test(U.norm(t.desc))) continue;
      t.kind = 'terceiro'; delete t.catOk; t.ask = true; n++; } return n;
  }
  const cap = t => t.replace('justica', 'justiça').replace('ministerio publico', 'ministério público').split(' ').map(x => /^(de|do|da)$/.test(x) ? x : x.replace(/^./, y => y.toUpperCase())).join(' ');
  /** Órgãos que pagaram e ainda não sabemos se são o emprego: uma pergunta só, e vale para sempre. */
  const bodies = s => { const m = new Map(); for (const t of s.transactions) if (t.dir === 'entrada' && !t.planned && t.kind === 'receita' && E.PUBLIC.test(U.norm(t.who || t.desc || ''))) { const k = E.payKey(t.who || t.desc); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 4); };
  function jobQuestions(s) {
    if (!s.payslips.length || s.profile.employer || E.employers(s, true).size) return []; const L = bodies(s); if (!L.length) return [];
    return [{ type: 'job', id: 'job', title: 'Quem paga o seu salário?', text: 'Assim, 13º, férias e reembolsos desse pagador entram em "Salário e extras". Os outros continuam em "Outras receitas".', options: [...L.map(k => ({ label: cap(k), act: () => M('Quem paga o salário', st => { st.profile.employer = cap(k); dropNotes(st); }) })), { label: 'Nenhum destes', act: () => M('Quem paga o salário', st => { st.profile.employer = '—'; dropNotes(st); }) }] }];
  }
  /** Só é "extra do trabalho" o que veio de quem paga o salário. Pagamento de outro tribunal (ex.: perícia) volta para "Outra receita". */
  function dropNotes(st) { const B2 = E.employers(st, true); let n = 0; for (const t of st.transactions) if (t.kindNote === 'Extra do trabalho' && t.dir === 'entrada') { const k = E.payKey(t.who || t.desc); if (!t.catOk || ((B2.size || st.profile.employer) && !st.meta.jobFix && k && !B2.has(k))) { delete t.kindNote; if (t.catOk && !B2.has(k)) t.notJob = true; n++; } } if (B2.size || st.profile.employer) st.meta.jobFix = true; return n; }

  /** Venda de cripto e o dinheiro que entrou no banco são a mesma coisa: um completa a data e a origem do outro. */
  function linkSales(st) {
    let n = 0; const used = new Set(st.cryptoOps.map(o => o.txId).filter(Boolean)), off = E.pjAccountIds(st);
    for (const o of st.cryptoOps) { if (o.type !== 'venda' || o.txId || !(o.grossBRL > 0)) continue;
      const net = o.grossBRL - (o.feeBRL || 0), L = st.transactions.filter(t => t.dir === 'entrada' && !t.planned && !used.has(t.id) && !off.has(t.accountId) && !t.medEntryId && /^(transferencia|investimento|terceiro|receita|neutro)$/.test(t.kind) && t.amount <= o.grossBRL + 0.01 && t.amount >= net * 0.985 && (o.date ? Math.abs(U.daysBetween(o.date, t.date)) <= 7 : true) && (t.origin === 'cripto' || MF.importer.ownName(st, t.desc) || /binance|mercado ?bitcoin|bitso|foxbit|coinbase|novadax|cripto|bitcoin/.test(U.norm(t.desc || ''))));
      if (L.length !== 1) continue; const t = L[0]; o.txId = t.id; used.add(t.id); if (!o.date) { o.date = t.date; o.note = U.clean(`${o.note ? o.note + '. ' : ''}Data do dinheiro que entrou no banco`, 200); } if (!t.origin) { t.origin = 'cripto'; t.kind = 'investimento'; t.catOk = true; delete t.ask; } n++; }
    return n;
  }
  /* Nome de moeda como a pessoa escreve → código e cotação certos. */
  const KNOWN = 'BTC bitcoin Bitcoin|ETH ethereum Ethereum|ADA cardano Cardano|SOL solana Solana|XRP ripple XRP|DOGE dogecoin Dogecoin|LTC litecoin Litecoin|BNB binancecoin BNB|USDT tether Tether|USDC usd-coin USDC|DOT polkadot Polkadot|LINK chainlink Chainlink|AVAX avalanche-2 Avalanche|TRX tron Tron|BCH bitcoin-cash Bitcoin_Cash|SHIB shiba-inu Shiba_Inu|XLM stellar Stellar|ATOM cosmos Cosmos|UNI uniswap Uniswap|DAI dai Dai|POL polygon-ecosystem-token Polygon|NEAR near NEAR|ALGO algorand Algorand|XTZ tezos Tezos'.split('|').map(x => { const [sym, id, name] = x.split(' '); return { sym, id, name: name.replace('_', ' ') }; });
  const coin = t => { const n = U.norm(t || '').trim(); return n ? KNOWN.find(k => [k.sym, k.id, k.name].some(x => U.norm(x) === n)) || null : null; };
  async function findCoin(t) { const k = coin(t); if (k) return k; try { const r = await fetch('https://api.coingecko.com/api/v3/search?query=' + encodeURIComponent(U.clean(t, 40)), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }), j = r.ok ? await r.json() : {}, n = U.norm(t), c = (j.coins || []).find(x => [x.symbol, x.id, x.name].some(y => U.norm(y || '') === n)); return c ? { sym: String(c.symbol).toUpperCase(), id: c.id, name: c.name } : null; } catch (e) { return null; } }
  const fixCoins = st => { let n = 0; for (const c of st.crypto) { const k = coin(c.cgId) || coin(c.symbol); if (k && ((c.cgId || '') !== k.id || !c.symbol || /^novo$/i.test(c.symbol)) && !(coin(c.symbol) && coin(c.cgId) && coin(c.symbol) !== coin(c.cgId))) { c.cgId = k.id; c.symbol = k.sym; n++; } } return n; };
  async function addCoin() {
    const r = await UI.form('Adicionar criptomoeda', [{ key: 'n', label: 'Qual moeda?', required: true, full: true, placeholder: 'ex.: Cardano ou ADA', help: 'Pode ser o nome ou a sigla. O app acha a cotação.' }, { key: 'q', label: 'Quantidade', type: 'num', required: true }, { key: 'w', label: 'Onde está guardada', placeholder: 'ex.: Trezor, Binance' }]); if (!r) return;
    const k = await findCoin(r.n); if (!k && !(await UI.confirmBox(`Não encontrei "${U.clean(r.n, 40)}" nas cotações. Adicionar assim mesmo, com valor manual?`, { ok: 'Adicionar' }))) return;
    M(`${k ? k.name : U.clean(r.n, 40)} adicionado`, st => st.crypto.push({ id: U.uid(), symbol: k ? k.sym : U.clean(r.n, 12), cgId: k ? k.id : '', qty: r.q, avgPriceBRL: null, priceBRL: null, priceUSD: null, wallet: r.w || '', source: 'manual' })); if (k) MF.market.updateCrypto({ manual: false }).catch(() => { });
  }
  /** Mudou o nome ou o código da moeda na lista: ajusta os dois juntos e busca a cotação. */
  async function editCoin(r, k, v) {
    if (k === 'symbol' || k === 'cgId') { const c = await findCoin(v); M('Cripto: moeda', st => { const x = st.crypto.find(y => y.id === r.id); if (!x) return; if (c) { x.symbol = c.sym; x.cgId = c.id; } else x[k] = v; }); if (c) MF.market.updateCrypto({ manual: false }).catch(() => { }); return; }
    M('Cripto: ' + k, st => { const x = st.crypto.find(y => y.id === r.id); if (!x) return; x[k] = v; if (k === 'avgPriceBRL') { if (U.isNum(v)) x.avgSrc = 'informado'; else { delete x.avgSrc; recost(x); } } });
  }
  /** Depósito que o app tomou pelo salário só pelo texto, mas o salário do mês já tinha caído: é extra do emprego. */
  function fixSalary(st) { let n = 0; for (const t of st.transactions) if (t.kind === 'ja_renda' && !t.catOk && t.dir === 'entrada' && !t.planned && /salario|vencimentos|proventos|folha de pag/.test(U.norm(t.desc || '')) && E.paidSalary(st, U.ymOf(t.date), t) && !MF.importer.incomeMatch(st, t)) { t.kind = 'receita'; n++; } return n; }
  /** Depois de cada busca e ao abrir: arruma o que é certo, sem perguntar. */
  /** Conserta respostas perdidas: cofrinho cuja conta foi juntada a outra, e aplicação automática igual ao saldo. */
  function fixAnswers(st) {
    let n = 0; const ids = new Set(st.accounts.map(a => a.id)), bank = a => MF.statements.bankOf(String(a.name || '').replace(/^Cofrinhos · /, ''));
    for (const p of st.accounts) if (p.potOf && !ids.has(p.potOf)) { const L = st.accounts.filter(a => !a.potOf && bank(a) && bank(a) === bank(p) && (a.holder || 'pf') === (p.holder || 'pf') && !st.accounts.some(q => q.potOf === a.id)); if (L.length === 1) { p.potOf = L[0].id; n++; } }
    for (const a of st.accounts) if (MF.bank.sameAuto(a, a.balance)) n++;
    return n;
  }
  function tidy() {
    const s = S(); if (!s) return; const run = st => [E.syncRates(st), MF.saldos.settleAuto(st), settle(st), nameTwins(st), (st.meta || {}).thirdFix ? 0 : fixThird(st), linkSales(st), fixCoins(st), dropNotes(st), fixSalary(st), fixAnswers(st), MF.servicos.auto(st), MF.pay.auto(st), fixFiles(st)], c = U.clone(s), was = (s.meta || {}).jobFix, n = run(c); if (!n.some(Boolean) && (s.meta || {}).thirdFix && was === c.meta.jobFix) return;
    const go = () => { if (S()) M('Extratos: movimentos ligados', st => { run(st); st.meta.thirdFix = true; }, { auto: true, noUndo: true }); };
    return n[n.length - 1] ? MF.session.snapshot('Antes de pôr a conta em extratos antigos').then(go) : go(); // junta lançamentos repetidos: guarda uma cópia antes
  }

  /* ----------------------- como foi pago, em grupos ----------------------- */
  const GROUPS = { cartao: 'Cartão de crédito', pix: 'Pix e transferências', boleto: 'Boletos e débito automático', debito: 'Compras no débito', saque: 'Saques', outros: 'Outros gastos', proprias: 'Entre contas minhas', fatura: 'Pagamento de fatura', investimento: 'Investimentos', renda: 'Renda', terceiro: 'Pix de outras pessoas', estorno: 'Estornos e devoluções', auto: 'Aplicação automática' };
  const payOf = t => { if (t.method && t.method !== 'transferencia') return t.method; const m = MF.smart.method(t.desc); return m === 'Pix' ? 'pix' : m === 'Boleto' ? 'boleto' : m === 'Débito automático' ? 'debaut' : m === 'Saque' ? 'dinheiro' : m === 'Compra' ? 'debito' : 'transferencia'; };
  function groupOf(t) {
    if (E.isAuto(t.desc)) return 'auto'; const k = t.kind || (t.dir === 'saida' ? 'despesa' : 'receita');
    if (k === 'transferencia') return 'proprias'; if (k === 'pagamento_fatura') return 'fatura'; if (k === 'investimento') return 'investimento'; if (k === 'terceiro') return 'terceiro'; if (k === 'estorno' || k === 'neutro') return 'estorno';
    if (t.dir === 'entrada') return 'renda'; const p = payOf(t); return p === 'cartao' ? 'cartao' : p === 'pix' || p === 'transferencia' && /ted|doc|transf/.test(U.norm(t.desc || '')) ? 'pix' : p === 'boleto' || p === 'debaut' ? 'boleto' : p === 'debito' ? 'debito' : p === 'dinheiro' ? 'saque' : 'outros';
  }
  /** Barras simples, da maior para a menor. Tocar numa barra filtra a lista. */
  function bars(title, items, on, cur) {
    const L = items.filter(i => i.v > 0.005).sort((a, b) => b.v - a.v), max = L.length ? L[0].v : 1, tot = U.sum(L, i => i.v); if (!L.length) return null;
    return h('section', { class: 'hb' }, h('h4', null, title), h('ul', null, L.slice(0, 10).map(i => h('li', null, h('button', { type: 'button', class: cur === i.k ? 'on' : '', 'aria-pressed': String(cur === i.k), 'aria-label': `${i.n}: ${U.brl(i.v)}`, on: { click: () => on(cur === i.k ? null : i.k) } }, h('span', { class: 'hb-n' }, i.n), h('span', { class: 'hb-v' }, U.brl(i.v), h('small', { class: 'muted' }, ` ${Math.round(i.v / tot * 100)}%`)), h('span', { class: 'hb-t' }, h('i', { style: { width: Math.max(1.5, i.v / max * 100) + '%' } })))))));
  }

  /* ------------------- livre agora e destino do dinheiro ------------------- */
  function freeBox() {
    const s = S(), f = E.freeNow(s), pj = !!s.settings.pjInNetWorth, A = MF.saldos.accounts(s).filter(x => (x.group === 'pj' ? pj : x.share > 0) && Math.abs(x.balance) > 0.004), body = h('div'), li = (n, v, sub, extra) => h('li', null, h('div', null, h('b', null, n), sub ? h('small', null, sub) : null, extra || null), h('span', { class: 'inc-v' }, U.brl(v)));
    const accs = L => h('ul', { class: 'inc-list yes' }, L.sort((a, b) => b.mine - a.mine).map(x => li(x.name, x.mine, [x.share < 1 ? 'a sua parte' : '', x.at ? 'saldo de ' + U.fmtDate(String(x.at).slice(0, 10)) : ''].filter(Boolean).join(' · '), x.twin ? h('small', { class: 'sd-m bad' }, h('span', null, 'Não está ligada ao banco. Pode ser repetida. '), btn('Conferir', () => { const m = body.closest('.modal').querySelector('footer button:last-child'); m.click(); setTimeout(() => MF.dups.joinAccount(x.a), 60); }, 'sm')) : null)));
    const inv = A.filter(x => x.group === 'inv'), acc = A.filter(x => x.group !== 'inv'), sum = L => U.r2(U.sum(L, x => x.mine));
    body.append(...[h('h4', null, `Está nas contas: ${U.brl(sum(acc))}`), accs(acc), inv.length ? h('h4', null, `Parado na conta de investimento: ${U.brl(sum(inv))}`) : null, inv.length ? accs(inv) : null, inv.length ? h('p', { class: 'muted' }, 'É dinheiro em conta na corretora, ainda não aplicado. Ações, fundos e títulos não entram.') : null, inv.length ? h('h4', null, `Total disponível: ${U.brl(f.bank)}`) : null,
      h('h4', null, `Vence até ${U.fmtDate(f.until)}: ${U.brl(f.dueSum + f.daily)}`), h('ul', { class: 'inc-list no' }, f.due.map(x => li(x.label, x.v, U.fmtDate(x.date))), f.daily ? li('Gastos avulsos', f.daily, 'pelo seu orçamento') : null, !f.due.length && !f.daily ? h('li', null, 'Nada previsto.') : null),
      h('h4', null, `Livre agora: ${U.brl(f.free)}`), h('p', { class: 'muted' }, 'O que você já recebeu não é somado aqui: ou ainda está no saldo do banco, ou já foi gasto.' + (f.wait > 0 ? ` Ainda são esperados ${U.brl(f.wait)} nesse período; só contam quando caírem na conta.` : ''))].filter(Boolean));
    return UI.modal('Como chegamos ao livre agora', body, [{ label: 'Fechar', value: true, cls: 'primary' }]);
  }
  /** O que entrou nas contas no mês e para onde foi. Mudanças entre contas suas não aparecem. */
  function fate(s, ym) {
    const off = E.offAccountIds(s), sh = E.accShare(s), T = s.transactions.filter(t => !t.planned && t.method !== 'cartao' && t.accountId && !off.has(t.accountId) && U.ymOf(t.date) === ym), i = {}, o = {};
    for (const t of T) { const g = groupOf(t); if (g === 'proprias' || g === 'auto') continue; const m = t.dir === 'entrada' ? i : o; m[g] = (m[g] || 0) + t.amount * sh(t.accountId); }
    const a = U.r2(U.sum(Object.values(i), x => x)), b = U.r2(U.sum(Object.values(o), x => x)); return { in: i, out: o, total: a, spent: b, left: U.r2(a - b) };
  }
  function fateCard(s, ym) {
    const f = fate(s, ym); if (!f.total || !f.spent) return null; const past = ym < U.ymNow(), name = U.ymLong(ym).split(' ')[0].toLowerCase(), N = { ...GROUPS, renda: 'Rendas', investimento: 'Resgates e vendas de investimento', terceiro: 'Acertos e devoluções', pix: 'Pix e transferências para outras pessoas', outros: 'Outras contas e compras' }, items = (m, inv) => Object.entries(m).map(([k, v]) => ({ k, n: k === 'investimento' && inv ? 'Investido' : N[k], v }));
    const say = f.left >= 0 ? `Do que entrou em ${name}, ${U.brl(f.spent)} já saíram. ${past ? 'Sobraram' : 'Restam'} ${U.brl(f.left)}.` : `Em ${name} saíram ${U.brl(-f.left)} a mais do que entrou. A diferença veio do dinheiro que já estava nas contas.`;
    return UI.card(`Destino do dinheiro de ${name}`, [h('p', null, h('b', null, say)), h('p', { class: 'muted' }, past ? 'Este mês já fechou. Ele serve para a sua história e para as médias, mas não soma no "Livre agora".' : 'O que você tem hoje é o saldo do banco. Veja em "Livre agora", no Painel.'), h('div', { class: 'hbs' }, [bars('Entrou nas contas', items(f.in), () => { }), bars('Saiu das contas', items(f.out, true), () => { })].filter(Boolean))], { icon: 'chart', anchor: 'destino' });
  }

  /* ------------------ carteira: Bitcoin e Ethereum ------------------ */
  const secret = v => /^[xyz]prv/i.test(v.trim()) || v.trim().split(/\s+/).length >= 11 || /^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(v.trim()) || v.trim().split(/[\s,;]+/).some(k => /^(0x)?[0-9a-fA-F]{64}$/.test(k));
  const COINS = {
    btc: { name: 'Bitcoin', sym: 'BTC', cg: 'bitcoin', label: 'Chave pública da carteira (zpub e, se houver, xpub)', ph: 'zpub…', ok: /^([xyz]pub[1-9A-HJ-NP-Za-km-z]{90,115}|bc1[02-9ac-hj-np-z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/, bad: 'Ela começa com zpub, ypub ou xpub e é bem longa. Copie de novo, inteira.',
      help: 'Na Exodus do computador: abra o Bitcoin → menu (⋯) → Export XPub. Ela cria a pasta exodus-exports na Área de Trabalho, com um arquivo de texto. Copie dele a zpub e a xpub e cole aqui, separadas por espaço. Elas só permitem VER saldo e histórico.' },
    eth: { name: 'Ethereum', sym: 'ETH', cg: 'ethereum', label: 'Endereço do Ethereum (começa com 0x)', ph: '0x…', ok: /^0x[0-9a-fA-F]{40}$/, bad: 'O endereço do Ethereum começa com 0x e tem 42 caracteres. Copie de novo, inteiro.',
      help: 'Na Exodus: abra o Ethereum → Receber (Receive) → copie o endereço que começa com 0x. O Ethereum não usa zpub. O endereço só permite VER saldo e histórico. Conta o ETH da rede principal; valor em staking, em outras redes e outras moedas não entram.' } };
  const coinOf = c => /^btc$/i.test(c.symbol || '') || c.cgId === 'bitcoin' ? 'btc' : /^eth$/i.test(c.symbol || '') || c.cgId === 'ethereum' ? 'eth' : null;
  async function syncWallet(id, manual) {
    const c = S().crypto.find(x => x.id === id), k = c && coinOf(c), C = COINS[k]; if (!C || !(c.watch || []).length) return; if (!MF.server.paired()) { if (manual) UI.alertBox('Servidor não conectado', 'Este aparelho precisa estar conectado ao seu servidor: Configurações → Servidor próprio → Entrar com minha conta.'); return; }
    try {
      const r = await MF.server.req('/v1/' + k, { method: 'POST', body: { keys: c.watch }, timeoutMs: 120000 }), q = r[k]; if (!U.isNum(q)) throw new Error('O servidor devolveu uma resposta incompleta.'); if (manual && !r.used && c.qty > 0 && !(await UI.confirmBox(`Nenhum movimento foi encontrado nesta carteira, mas o app tem ${U.numMax(c.qty, 8)} ${C.sym}. Trocar por zero?`, { ok: 'Trocar por zero' }))) return r; if (!manual && !r.used && c.qty > 0) return r;
      M(`Extratos: saldo da carteira de ${C.name}`, st => { const x = st.crypto.find(y => y.id === id); if (!x) return; const down = x.watchAt && U.isNum(x.qty) ? x.qty - q : 0; x.qty = q; x.watchAt = r.at; x.source = x.source === 'manual' ? 'carteira' : x.source;
        // a saída só completa uma venda da mesma moeda e de valor compatível com a cotação
        if (down > 1e-8) { const op = st.cryptoOps.filter(o => o.type === 'venda' && !U.isNum(o.qty) && (coinOf({ symbol: o.symbol }) === k || (!o.symbol && st.crypto.length === 1)) && U.isNum(x.priceBRL) && Math.abs(down * x.priceBRL - o.grossBRL) <= o.grossBRL * 0.25); if (op.length === 1) { op[0].qty = Math.round(down * 1e8) / 1e8; op[0].symbol = C.sym; op[0].note = 'quantidade pela saída da carteira (inclui a taxa da rede); confira'; } } }, { auto: true, noUndo: true });
      if (manual) UI.toast(`Carteira atualizada: ${U.numMax(q, 8)} ${C.sym}.${r.used ? '' : ' Nenhum movimento foi encontrado. Confira se copiou o dado certo.'}`, r.used ? 'ok' : 'info', 7000); return r;
    } catch (e) { if (manual) UI.alertBox('Não consegui atualizar a carteira', e.status === 404 ? 'O servidor ainda não tem esta função. Ele se atualiza sozinho de madrugada, às 04:30.' : e.message); }
  }
  /* ---------------- preço médio pelo histórico da carteira ----------------
   * A rede mostra quando e quanto entrou, não quanto foi pago. O app usa a cotação do dia de cada entrada e
   * diz que é estimativa; quem souber o valor pago corrige a entrada e o preço médio se ajusta. */
  function cost(c) { let q = 0, v = 0, miss = 0; const paid = c.paid || {}; for (const m of (c.hist || []).slice().sort((a, b) => a.ts - b.ts)) { if (m.d > 0) { const t = U.isNum(paid[m.id]) ? paid[m.id] : U.isNum(m.p) ? m.p * m.d : null; if (t === null) { miss++; continue; } q += m.d; v += t; } else if (q > 0) { const k = Math.min(1, -m.d / q); q -= q * k; v -= v * k; } } return { q, avg: q > 1e-9 ? v / q : null, miss }; }
  function recost(c) { if (c.avgSrc === 'informado' && U.isNum(c.avgPriceBRL) && c.avgPriceBRL > 0) return; const r = cost(c), near = U.isNum(c.qty) && c.qty > 0 && Math.abs(r.q - c.qty) <= Math.max(1e-6, c.qty * 0.02); if (r.avg && !r.miss && near) { c.avgPriceBRL = U.r2(r.avg); const ins = c.hist.filter(m => m.d > 0); c.avgSrc = ins.every(m => U.isNum((c.paid || {})[m.id])) ? 'informado' : 'estimado'; } else if (c.avgSrc === 'estimado') { c.avgPriceBRL = null; delete c.avgSrc; } }
  async function syncCost(id, manual) {
    const c = S().crypto.find(x => x.id === id), k = c && coinOf(c); if (!k || !(c.watch || []).length || !MF.server.paired()) return; if (!manual && c.histAt && c.histQty === c.qty) return;
    try { const r = await MF.server.req('/v1/wallet-history', { method: 'POST', body: { coin: k, keys: c.watch }, timeoutMs: 180000 }); M('Extratos: histórico da carteira', st => { const x = st.crypto.find(y => y.id === id); if (!x) return; x.hist = (r.moves || []).slice(-400); x.histAt = r.at; x.histQty = x.qty; recost(x); }, { auto: true, noUndo: true }); return true; }
    catch (e) { if (manual) UI.alertBox('Não consegui buscar o histórico', e.status === 404 ? 'O servidor ainda não tem esta função. Ele se atualiza sozinho de madrugada, às 04:30.' : e.message); }
  }
  async function costBox(id) {
    const c0 = S().crypto.find(x => x.id === id); if (!(c0.hist || []).length && !(await syncCost(id, true))) return; const box = h('div');
    const draw = () => { const c = S().crypto.find(x => x.id === id), r = cost(c), ok = r.avg && !r.miss && Math.abs(r.q - c.qty) <= Math.max(1e-6, c.qty * 0.02); UI.clear(box); box.append(h('p', null, ok ? `Preço médio: ${U.brl(r.avg)}${c.avgSrc === 'informado' ? '' : ' (estimado)'}.` : 'O histórico encontrado não fecha com o saldo da carteira, então não preenchi o preço médio.'), h('p', { class: 'muted' }, 'A carteira registra quando a moeda entrou, não quanto você pagou. Usei a cotação do dia de cada entrada. Se souber o valor pago, escreva em "Paguei" e o preço médio se ajusta.'),
      UI.table({ id: 'custo|' + id, rows: (c.hist || []).filter(m => m.d > 0).slice().sort((a, b) => b.ts - a.ts), search: false, onEdit: (m, k, v) => { M('Cripto: valor pago', st => { const x = st.crypto.find(y => y.id === id); x.paid = x.paid || {}; if (U.isNum(v)) x.paid[m.id] = v; else delete x.paid[m.id]; if (x.avgSrc === 'informado') x.avgSrc = 'estimado'; recost(x); }); draw(); }, columns: [{ key: 'ts', label: 'Entrou em', get: m => U.fmtDate(m.date) }, { key: 'd', label: 'Quantidade', type: 'num' }, { key: 'p', label: 'Cotação do dia', type: 'money' }, { key: 'paid', label: 'Paguei (R$)', type: 'money', keep: true, editable: true, get: m => (c.paid || {})[m.id] ?? null }] })); };
    draw(); await UI.modal(`De onde vem o preço médio do ${COINS[coinOf(c0)].name}`, box, [{ label: 'Fechar', value: true, cls: 'primary' }]);
  }
  async function wallet(c) {
    const C = COINS[coinOf(c)], r = await UI.form(`Atualizar o ${C.name} sozinho`, [{ key: 'k', label: C.label, required: true, full: true, placeholder: C.ph, help: C.help + ' Nunca cole a frase de recuperação nem chave privada.' }], { k: (c.watch || []).join(' ') }); if (!r) return;
    if (secret(r.k)) return UI.alertBox('Pare: isto dá acesso ao seu dinheiro', 'O que você colou parece ser a frase de recuperação ou uma chave privada. Não guardei. Nunca envie isso a ninguém, nem a este app. ' + (C.sym === 'ETH' ? 'Use só o endereço, que começa com 0x e tem 42 caracteres.' : 'Use só a chave pública, que começa com zpub ou xpub.'));
    const L = r.k.split(/[\s,;]+/).filter(Boolean).slice(0, 6); if (!L.length || !L.every(k => C.ok.test(k))) return UI.alertBox('Não reconheci', C.bad);
    M(`Carteira de ${C.name} ligada (só leitura)`, st => { const x = st.crypto.find(y => y.id === c.id); x.watch = L; delete x.watchAt; if (!x.cgId) x.cgId = C.cg; }); await syncWallet(c.id, true); return syncCost(c.id);
  }
  const unwatch = c => M('Carteira desligada', st => { const x = st.crypto.find(y => y.id === c.id); delete x.watch; delete x.watchAt; });
  function start() { const s = S(); if (!s) return; tidy(); for (const c of s.crypto) if ((c.watch || []).length) setTimeout(async () => { const x = (S() || { crypto: [] }).crypto.find(y => y.id === c.id); if (!x) return; if (!(x.watchAt && Date.now() - new Date(x.watchAt) < 12 * 3600e3)) await syncWallet(c.id); await syncCost(c.id); }, 6000); }
  return { files, guessAccount, setFileAccount, fileQuestions, freeBox, fate, fateCard, AS, payerOf, KIND, applyAs, setPayer, payersCard, moves, paths, pathCard, originQuestions, setOrigin, settle, nameTwins, fixThird, tidy, payOf, groupOf, GROUPS, bars, secret, coinOf, coin, addCoin, editCoin, syncCost, costBox, cost, linkSales, jobQuestions, wallet, unwatch, syncWallet, start };
})();
