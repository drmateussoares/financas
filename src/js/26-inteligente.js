/* =====================================================================
 * ORGANIZAÇÃO AUTOMÁTICA — o app faz o trabalho, a pessoa só tira dúvida.
 * • Liga sozinho cada conta e cartão do banco ao item certo do app.
 * • Traz os lançamentos, reconhece o que são e guarda, sem conferência.
 * • Pergunta só o que muda a conta e o app não tem como saber: uma
 *   pergunta por pessoa ou loja, com a explicação do que é.
 * • Uma resposta vale para os iguais, de antes e de depois.
 * Tudo no aparelho, sem custo e sem inteligência artificial paga.
 * ===================================================================== */
MF.smart = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI, S = () => MF.session.state;
  const num = n => `${n} lançamento${n === 1 ? '' : 's'}`;

  /* ---------------------- quem está do outro lado? ---------------------- */
  const STOP = new Set('pix ted doc tef transf transferencia transferido transferida enviado enviada recebido recebida env rec receb pagamento pagto pgto pag pago compra cartao debito credito deb cred automatico aut conta corrente poupanca boleto titulo cobranca para por de da do dos das em no na via com qr code qrcode efetuado efetuada efetivado realizado realizada internet mobile int lancamento valor r banco outros outra mesma titularidade chave dinheiro liberacao visa elo mastercard master nacional'.split(' '));
  const clean = d => String(d || '').replace(/\[removido\]/gi, ' ').replace(/\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/g, ' ').replace(/\b\d{1,2}[:h]\d{2}(?::\d{2})?\b/g, ' ').replace(/[*•#|·:;_]+/g, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/\s+-\s+|\s-|-\s/g, ' ').replace(/\s+/g, ' ').trim();
  /** Nome da pessoa ou loja, sem "Pix enviado", datas e números. '' se o banco não disse. */
  function partyOf(d) {
    const w = clean(d).split(' ').filter(Boolean); while (w.length && (STOP.has(U.norm(w[0]).replace(/[^a-z]/g, '')) || !/[a-z]/i.test(w[0]))) w.shift();
    while (w.length && !/[a-z0-9]/i.test(w[w.length - 1])) w.pop(); const t = w.join(' '); if (!/[a-z]{2}/i.test(U.norm(t))) return '';
    return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s/.&-])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase()) : t;
  }
  const who = t => t.who ? partyOf(t.who) || t.who : partyOf(t.desc);
  /** Chave do nome: os bancos cortam o fim, então valem as primeiras palavras. */
  const partyKey = t => { const w = U.norm(typeof t === 'string' ? partyOf(t) : who(t)).replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x.length > 1 && !/^(de|da|do|dos|das|ltda|me|sa|epp|eireli)$/.test(x)); return w.slice(0, 2).join(' '); };
  const method = d => { const n = U.norm(d || ''); return /\bpix\b/.test(n) ? 'Pix' : /\bted\b/.test(n) ? 'TED' : /\bdoc\b/.test(n) ? 'DOC' : /boleto|titulo|cobranca/.test(n) ? 'Boleto' : /saque/.test(n) ? 'Saque' : /tarifa|cesta de serv|anuidade/.test(n) ? 'Tarifa' : /deb(ito)? ?aut/.test(n) ? 'Débito automático' : /transf/.test(n) ? 'Transferência' : /compra|cartao/.test(n) ? 'Compra' : ''; };
  /** Uma frase que qualquer pessoa entende. */
  function phrase(t) {
    const p = who(t), m = method(t.desc), out = t.dir === 'saida';
    if (m === 'Saque') return 'Saque em dinheiro'; if (m === 'Tarifa') return `Tarifa do banco${p ? ': ' + p : ''}`;
    if (!p) return out ? `${m || 'Saída'}: o banco não disse para quem foi` : `${m || 'Entrada'}: o banco não disse quem enviou`;
    if (m === 'Boleto') return `Boleto pago: ${p}`; if (m === 'Débito automático') return `Débito automático: ${p}`; if (m === 'Compra' || t.method === 'cartao') return `Compra em ${p}`;
    const x = m === 'Transferência' || !m ? (out ? 'Pagamento' : 'Dinheiro') : m, f = m === 'Transferência' ? 'a' : 'o';
    return m === 'Transferência' ? (out ? `Transferência que você fez para ${p}` : `Transferência que você recebeu de ${p}`) : m ? `${x} que você ${out ? 'enviou para' : 'recebeu de'} ${p}` : out ? `${x} para ${p}` : `${x} que veio de ${p}`;
  }
  const accNick = (s, id) => { const a = s.accounts.find(x => x.id === id); if (!a) return null; const l = (/••(\d{4})/.exec(a.name) || [])[1], b = MF.statements.bankOf(a.name); const role = / · (conta (?:de investimento|digital))$/.exec(a.name); return b ? b + (role ? `, ${role[1]}` : l ? `, conta final ${l}` : '') : a.name; };
  /** Descrição curta para listas: quem, sem o texto cru do banco. */
  const short = t => { if (t.nick) return t.nick; if (!t.importId && t.prov !== 'banco' && t.prov !== 'doc') return t.desc; if (E.isAuto(t.desc)) return 'Aplicação automática do banco'; const p = who(t), m = method(t.desc); return !p ? t.desc : m === 'Pix' || m === 'TED' || m === 'DOC' || m === 'Transferência' ? `${m} ${t.dir === 'saida' ? 'para' : 'de'} ${p}` : p; };

  /* ------------------- o que o próprio banco já sabe ------------------- */
  const BANKCAT = [[/same person/, { kind: 'transferencia', why: 'o banco informa que é entre contas suas' }], [/credit card payment/, { kind: 'pagamento_fatura', out: 1, why: 'pagamento de fatura: as compras já contam' }], [/automatic investment/, { kind: 'transferencia', why: 'aplicação automática do banco' }],
    [/proceeds|dividend/, { kind: 'receita', inn: 1, why: 'rendimento de investimento' }], [/fixed income|mutual fund|variable income|^investments?$|^margin$/, { kind: 'investimento', why: 'movimento de investimento: não é gasto nem renda' }], [/^salary/, { kind: 'receita', inn: 1, why: 'salário, segundo o banco' }],
    [/grocer|supermarket/, 'mercado'], [/gas station|taxi|ride|parking|toll|public transport|vehicle|car rental|bus ticket|automotive/, 'transporte'], [/pharmac|health|hospital|clinic|dentist|optometr|wellness|gym/, 'saude'], [/pet /, 'pets'], [/streaming|digital service|gaming/, 'assinaturas'], [/eating|food|restaurant|airport|airline|accommodation|travel|leisure|tickets|entertain|sport|mileage/, 'lazer'],
    [/electric|^water|^gas$|internet|mobile|telecom|utilit|^tv$/, 'contas'], [/^rent|urban land|condomin/, 'moradia'], [/houseware|housing/, 'casa'], [/school|universit|course|kindergarten|education|bookstore/, 'educacao'], [/cloth/, 'vestuario'], [/loan|financing|interests? charged|overdraft|late payment/, 'dividas'], [/tax/, 'impostos'], [/fees?$/, 'outros'], [/insurance|donation|gambling|lotter|bet$/, 'outros'], [/shopping|electronics|office|bookstore/, 'compras']];
  const bankCat = c => { const n = String(c || '').toLowerCase().trim(), x = n && BANKCAT.find(b => b[0].test(n)); return x ? x[1] : null; };
  /** Categoria pronta para uma compra de cartão, ou null. */
  const catFor = (c, st = S()) => { const x = bankCat(c); return typeof x === 'string' && x !== 'compras' && st.categories.some(k => k.id === x) ? x : null; };
  const words = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4);
  /** Conta fixa que você já cadastrou: pelo nome, ou pelo mesmo valor perto do vencimento. */
  function fixedOf(st, r) {
    const L = (st.expenses || []).filter(e => e.active !== false && U.isNum(e.amount) && e.amount > 0), d = Number(r.date.slice(8, 10)), W = new Set(words(who(r) || r.desc));
    const n = L.filter(e => words(e.name).some(w => W.has(w))); if (n.length === 1) return n[0];
    const v = L.filter(e => Math.abs(e.amount - r.amount) < 0.01 && e.dueDay && Math.min(Math.abs(d - e.dueDay), 30 - Math.abs(d - e.dueDay)) <= 4); return v.length === 1 ? v[0] : null;
  }
  /** Segunda leitura do que ficou em dúvida, com tudo o que o app e o banco sabem. */
  function enrich(st, rows, pj) {
    let known = null;
    const byParty = () => { if (known) return known; known = new Map(); const PJ = new Set(st.accounts.filter(a => a.holder === 'pj').map(a => a.id));
      for (const t of st.transactions) if (t.catOk && t.method !== 'cartao' && PJ.has(t.accountId) === !!pj && !/medicina|ja_renda|estorno/.test(t.kind)) { const k = partyKey(t); if (k.length >= 5 && k.includes(' ')) known.set(t.dir + '|' + k, t); } return known; };
    const set = (r, o) => { Object.assign(r, { kindNote: '', doubt: false }, o); };
    for (const r of rows) {
      if (r.dup || !r.doubt) continue; const out = r.dir === 'saida', k = byParty().get(r.dir + '|' + partyKey(r));
      if (r.self) { set(r, { kind: 'transferencia', category: 'outros', hint: 'entre contas suas' }); continue; }
      if (k) { set(r, { kind: k.kind, category: k.category || r.category, kindNote: k.kindNote || '', hint: 'como você respondeu antes' }); continue; }
      const b = bankCat(r.bankCat);
      if (b && typeof b === 'object' && !(b.out && !out) && !(b.inn && out)) { set(r, { kind: b.kind, category: 'outros', hint: b.why }); continue; }
      if (pj) continue;
      if (out) { const f = fixedOf(st, r); if (f) { set(r, { kind: 'despesa', category: f.category || r.category, hint: `conta fixa: ${f.name}` }); continue; }
        if (typeof b === 'string' && st.categories.some(c => c.id === b)) { set(r, { kind: 'despesa', category: b, hint: 'categoria informada pelo banco' }); continue; }
        if (method(r.desc) === 'Tarifa') { set(r, { kind: 'despesa', category: 'outros', hint: 'tarifa do banco' }); continue; } }
    }
  }

  /* ------------------------- importar sozinho ------------------------- */
  /** Abaixo disso não vale a sua atenção: 0,5% da renda do mês, no mínimo R$ 100. */
  const minAsk = (s = S()) => { let t = 0; try { t = Math.max(E.monthCalc(s, U.ymNow()).inflow || 0, E.monthCalc(s, U.addM(U.ymNow(), -1)).inflow || 0); } catch (e) { } return Math.max(100, Math.round((U.isNum(t) ? t : 0) * 0.005 / 10) * 10); };
  const toRow = t => ({ ...t, extId: 'ofx:' + t.fitid, amount: U.r2(Math.abs(t.amount)), dir: t.amount < 0 ? 'saida' : 'entrada' });
  /** Traz tudo o que é novo nos bancos, já classificado. Devolve o resumo. */
  async function importAll(d) {
    const G = MF.bank.pending(d), R = { n: 0, by: {}, sum: {} }; if (!G.length) return R; await MF.session.snapshot('Antes de organizar os lançamentos dos bancos'); if (!S()) return R; const lim = minAsk();
    MF.app.mutate('Bancos: lançamentos organizados', st => {
      for (const g of G) {
        const id = 'imp-' + U.uid(); let n = 0;
        if (g.kind === 'cartao') { const c = st.cards.find(x => x.id === g.p.cardId); if (!c) continue; n = MF.importer.commitCard(st, g.p, c.id, id, g.name).nTx; R.by.cartao = (R.by.cartao || 0) + n; R.n += n; continue; }
        const A = st.accounts.find(a => a.id === g.accountId); if (!A) continue; const rows = g.list.map(toRow), pj = MF.importer.classify(st, rows, A.id), scope = MF.importer.scopeOf(st, A), fresh = [];
        for (const r of rows) { if (r.dup) continue; let medId = r.kind === 'ja_medicina' ? r.medId : null;
          if (!pj && r.doubt && r.dir === 'entrada' && r.kind === 'receita' && r.amount >= lim) { r.kind = 'neutro'; r.kindNote = 'A confirmar'; } // na dúvida, não soma
          if (r.kind === 'medicina' && r.dir === 'entrada') { medId = U.uid(); st.medEntries.push({ id: medId, date: r.date, gross: r.amount, status: 'recebido', type: 'consulta', ...(r.method ? { method: r.method } : {}), ...(pj ? {} : { feePct: 0 }), ...(U.isNum(r.taxPct) ? { taxPct: r.taxPct } : {}), ...(r.payer ? { payer: true } : {}), source: r.payer ? who(r) || U.clean(r.desc, 60) : U.clean(r.desc, 60), importId: id, prov: 'banco' }); }
          st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: r.amount, dir: r.dir, kind: r.kind, method: 'transferencia', accountId: A.id, category: r.category, scope, extId: r.extId, importId: id, prov: 'banco', ...(r.who ? { who: r.who } : {}), ...(r.kindNote ? { kindNote: r.kindNote } : {}), ...(medId ? { medEntryId: medId } : {}), ...(r.doubt ? { ask: true } : {}) });
          MF.importer.applyPair(st, r, id); fresh.push(r); n++; const k = r.kind; R.by[k] = (R.by[k] || 0) + 1; R.sum[k] = U.r2((R.sum[k] || 0) + r.amount); }
        if (n) { if (MF.pj) MF.pj.movePots(st, A.id, fresh); (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Banco (automático)', file: g.name, summary: num(n) }); R.n += n; }
      }
    }, { auto: true }); MF.money.tidy();
    return R;
  }

  /* ----------------------------- perguntas ----------------------------- */
  function txQuestions(s) {
    const lim = minAsk(s), from = U.addDays(U.today(), -120), PJ = new Set(s.accounts.filter(a => a.holder === 'pj').map(a => a.id)), off = new Set(s.accounts.filter(a => a.holder === 'outro').map(a => a.id)), G = new Map();
    for (const t of s.transactions) { if (t.catOk || t.flagOk || t.planned || t.date < from || off.has(t.accountId) || !(t.ask || (t.kind === 'neutro' && t.kindNote === 'A confirmar'))) continue;
      const pk = partyKey(t), k = [t.dir, PJ.has(t.accountId) ? 'pj' : 'pf', pk.length >= 3 ? pk : MF.importer.descKey(t.desc) || t.id].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push(t); }
    return [...G].map(([k, list]) => ({ type: 'tx', k, pj: k.split('|')[1] === 'pj', dir: list[0].dir, list: list.sort((a, b) => a.date < b.date ? 1 : -1), total: U.r2(U.sum(list, t => t.amount)) })).filter(g => g.total >= lim).sort((a, b) => b.total - a.total);
  }
  const questions = (s = S()) => [...MF.bank.openItems(s), ...txQuestions(s), ...MF.money.originQuestions(s)];
  const canRule = q => { const k = partyKey(q.list[0]); return k.length >= 5 && k.includes(' '); };
  /** O que o app sabe sobre este lançamento, para você não precisar abrir o banco. */
  function context(s, g) {
    const t = g.list[0], k = partyKey(t), ids = new Set(g.list.map(x => x.id)), out = [], acc = accNick(s, t.accountId);
    out.push(g.list.length === 1 ? `Dia ${U.fmtDate(t.date)}${acc ? `, ${g.dir === 'saida' ? 'saiu de' : 'entrou em'} ${acc}` : ''}.` : `${g.list.length} vezes: ${g.list.slice(0, 4).map(x => `${U.fmtDate(x.date).slice(0, 5)} (${U.brl(x.amount)})`).join(', ')}${g.list.length > 4 ? '…' : ''}${acc ? `. ${g.dir === 'saida' ? 'Saiu de' : 'Entrou em'} ${acc}` : ''}.`);
    if (k.length >= 5) {
      const same = s.transactions.filter(x => !ids.has(x.id) && !x.planned && partyKey(x) === k), a = same.filter(x => x.dir === g.dir), b = same.filter(x => x.dir !== g.dir), p = who(t);
      if (a.length) out.push(`Antes disso, ${g.dir === 'saida' ? 'você já pagou' : 'você já recebeu'} ${a.length} ${a.length === 1 ? 'vez' : 'vezes'}, em média ${U.brl(U.sum(a, x => x.amount) / a.length)}.`);
      if (b.length) out.push(g.dir === 'saida' ? `${p} também já te enviou ${U.brl(U.sum(b, x => x.amount))}.` : `Você também já enviou ${U.brl(U.sum(b, x => x.amount))} para ${p}.`);
      if (!a.length && !b.length) out.push('É a primeira vez que este nome aparece.');
    } else out.push(`O texto do banco foi só este: “${U.clean(t.desc, 80)}”.`);
    return out;
  }
  function answer(g, a) {
    const ids = new Set(g.list.map(t => t.id));
    MF.app.mutate(`Respondido: ${U.clean(phrase(g.list[0]), 80)}`, st => { for (const t of st.transactions) if (ids.has(t.id)) { delete t.ask; if (a.skip) { t.flagOk = true; continue; }
      t.kind = a.kind; t.category = a.category || (a.kind === 'despesa' ? t.category : 'outros'); t.catOk = true; if (a.kindNote) t.kindNote = a.kindNote; else delete t.kindNote;
      if (a.kind === 'medicina' && !t.medEntryId) { const id = U.uid(); st.medEntries.push({ id, date: t.date, gross: t.amount, status: 'recebido', type: 'consulta', feePct: 0, source: U.clean(who(t) || t.desc, 60), prov: 'banco' }); t.medEntryId = id; } } });
  }
  /** Uma pergunta por vez, na mesma janela. onDone recebe quantas foram respondidas. */
  async function ask() {
    const box = h('div', { class: 'ask' }), done = { n: 0, tx: 0 }, later = new Set(); const total0 = questions().length;
    if (!total0) return UI.alertBox('Nenhuma pergunta', 'Está tudo organizado. Quando aparecer algo que o app não consiga identificar, ele pergunta aqui.');
    const qid = q => q.type === 'tx' ? q.k : q.type + ':' + q.id;
    const next = () => {
      const Q = questions().filter(q => !later.has(qid(q))), s = S(), q = Q[0];
      if (!q) { box.replaceChildren(h('div', { class: 'ask-end' }, UI.icon('check', 30), h('h3', null, later.size ? 'Por enquanto é isso' : 'Tudo organizado'), h('p', { class: 'muted' }, later.size ? `${later.size} pergunta(s) ficaram para depois.` : done.tx ? `Suas respostas classificaram ${num(done.tx)} e valem para os próximos.` : 'Não falta responder nada.'))); return; }
      const step = h('div', { class: 'ask-step' }, `${done.n + 1} de ${done.n + Q.length}`), act = f => async () => { const r = await f(); if (r !== false) { done.n++; next(); } };
      const opt = (label, f, cls) => h('button', { type: 'button', class: 'ask-opt' + (cls ? ' ' + cls : ''), on: { click: act(f) } }, label), wait = opt('Não sei agora', () => { later.add(qid(q)); done.n--; done.n++; }, 'quiet');
      if (q.type !== 'tx') { box.replaceChildren(...[step, h('h3', null, q.title), h('p', { class: 'muted' }, q.text), h('div', { class: 'ask-opts' }, q.options.map(o => opt(o.label, o.act))), wait].filter(Boolean)); return; }
      const t = q.list[0], out = q.dir === 'saida', go = a => () => { done.tx += q.list.length; answer(q, a); };
      /** Resposta sobre quem paga: vira regra e corrige também o que já entrou. */
      const pay = as => () => { done.tx += q.list.length; const ids = new Set(q.list.map(x => x.id)); MF.app.mutate(`Respondido: ${U.clean(phrase(t), 80)}`, st => { if (canRule(q)) MF.money.setPayer(st, who(t), as); for (const x of st.transactions) if (ids.has(x.id) && !(x.catOk && x.medEntryId)) MF.money.applyAs(st, x, as); }); };
      const custom = async () => { const a = await MF.importer.askKind(t, 'escrever'); if (!a) return false; go(a)(); };
      const cat = s.categories.filter(c => c.id !== 'outros').map(c => opt(c.name, go({ kind: 'despesa', category: c.id }), 'chip')), sec = (t2, ...k) => [h('b', { class: 'ask-sec' }, t2), h('div', { class: 'ask-opts' + (k.flat().length > 6 ? ' chips' : '') }, k)];
      const body = q.pj ? sec('O que é?', MF.importer.natFor(true, q.dir).filter(o => !/^(ja_medicina|escrever)$/.test(o[0])).map(o => opt(o[1], go({ kind: o[0] }))))
        : out ? [...sec('Foi um gasto com…', cat), ...sec('Ou não foi gasto', opt('Mandei para outra conta minha', go({ kind: 'transferencia' })), opt('Emprestei, dividi ou acertei uma conta', go({ kind: 'transferencia', kindNote: 'Acerto com alguém' })), opt('Investi', go({ kind: 'investimento' })))]
          : [...sec('É renda sua', opt('Do meu trabalho, já livre de imposto e taxas', pay('liquido')), opt('Do meu trabalho, falta descontar o imposto', pay('bruto')), opt('Lucro da minha empresa', pay('lucro')), opt('13º, reembolso ou extra do emprego', pay('extra')), opt('Outra renda', pay('receita'))), ...sec('Não é renda', opt('Me devolveram ou dividiram uma conta', pay('terceiro')), opt('Veio de outra conta minha', pay('transferencia')), opt('Estorno ou devolução', go({ kind: 'estorno' })), opt('Venda de investimento ou cripto', go({ kind: 'investimento' })))];
      box.replaceChildren(step, h('h3', null, phrase(t)), h('div', { class: 'ask-v ' + (out ? 'neg' : 'pos') }, U.brl(q.total)), h('ul', { class: 'plain ask-ctx' }, context(s, q).map(x => h('li', null, x))), ...body, h('div', { class: 'ask-foot' }, h('button', { type: 'button', class: 'linkbtn', on: { click: act(custom) } }, 'Outra coisa: escrever'), wait));
      const m = box.closest('.modal-body') || box.parentElement; if (m) m.scrollTop = 0;
    };
    next(); await UI.modal('Perguntas rápidas', box, [{ label: 'Fechar', value: true }]); MF.app.render(); return done;
  }
  const LBL = { despesa: ['gasto', 'gastos'], cartao: ['compra no cartão', 'compras no cartão'], transferencia: ['movimento entre contas suas', 'movimentos entre contas suas'], lucro: ['retirada da empresa', 'retiradas da empresa'], pagamento_fatura: ['pagamento de fatura', 'pagamentos de fatura'], receita: ['entrada', 'entradas'], ja_renda: ['renda que já estava lançada', 'rendas que já estavam lançadas'], medicina: ['recebimento', 'recebimentos'], ja_medicina: ['recebimento já lançado', 'recebimentos já lançados'], investimento: ['movimento de investimento', 'movimentos de investimento'], terceiro: ['Pix de outra pessoa', 'Pix de outras pessoas'], neutro: ['entrada a confirmar', 'entradas a confirmar'], estorno: ['estorno', 'estornos'] };
  const summary = R => Object.entries(R.by).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${(LBL[k] || ['outro', 'outros'])[n === 1 ? 0 : 1]}${R.sum[k] && /despesa|receita|neutro/.test(k) ? ` (${U.brl(R.sum[k])})` : ''}`);
  /** Depois da busca: conta o que foi feito e oferece as perguntas, se houver. */
  async function report(R, notes = [], manual = true) {
    const q = questions().length; if (!manual || (!q && !notes.length)) { if (R.n || manual) UI.toast(R.n ? `Bancos em dia: ${num(R.n)} organizado(s).${q ? ` ${q} pergunta(s) no Painel.` : ''}` : 'Bancos em dia. Nenhum lançamento novo.', 'ok', 7000); return; }
    const go = await UI.modal('Bancos em dia', h('div', null, R.n ? h('div', null, h('p', null, `Organizei ${num(R.n)} sozinho:`), h('ul', null, summary(R).map(x => h('li', null, x)))) : h('p', null, 'Nenhum lançamento novo.'), notes.length ? h('div', null, h('b', null, 'Também corrigi:'), h('ul', null, notes.map(x => h('li', null, x)))) : null,
      q ? h('p', null, h('b', null, q === 1 ? 'Só preciso de você em 1 pergunta.' : `Só preciso de você em ${q} perguntas.`)) : h('p', { class: 'muted' }, 'Não preciso de nada de você.')), q ? [{ label: 'Depois', value: false }, { label: 'Responder', value: true, cls: 'primary' }] : [{ label: 'Fechar', value: false, cls: 'primary' }]);
    if (go) return ask();
  }
  return { partyOf, partyKey, phrase, short, method, who, accNick, bankCat, catFor, enrich, fixedOf, minAsk, importAll, questions, txQuestions, context, answer, ask, report, summary };
})();
