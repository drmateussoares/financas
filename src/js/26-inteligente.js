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
  /** "PIX-RECEB", "TED/CRED": só termos do banco, sem nome de ninguém. */
  const codeOnly = x => { const w = U.norm(x).split(/[^a-z]+/).filter(Boolean); return w.length > 1 && w.every(k => STOP.has(k)); };
  /** Nome da pessoa ou loja, sem "Pix enviado", datas e números. '' se o banco não disse. */
  function partyOf(d) {
    const w = clean(d).split(' ').filter(Boolean); while (w.length && (STOP.has(U.norm(w[0]).replace(/[^a-z]/g, '')) || !/[a-z]/i.test(w[0]) || codeOnly(w[0]))) w.shift();
    while (w.length && !/[a-z0-9]/i.test(w[w.length - 1])) w.pop(); const t = w.join(' '); if (!/[a-z]{2}/i.test(U.norm(t))) return '';
    return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s/.&-])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, x => x.toLowerCase()) : t;
  }
  const who = t => (t.who ? partyOf(t.who) || (/\b(pix|ted|doc|transf\w*)\b/.test(U.norm(t.who)) ? '' : t.who) : '') || partyOf(t.desc);
  /** O que mais o banco contou: nome no texto original, mensagem do Pix e banco de quem enviou. Só informação; não muda classificação. */
  function clues(t) { const o = {}; if (t.raw && U.norm(t.raw) !== U.norm(t.desc || '')) { o.raw = U.clean(t.raw, 140); if (!t.party && !t.merchant && !partyOf(t.desc) && partyOf(t.raw)) o.who = partyOf(t.raw); } if (t.note) o.note = U.clean(t.note, 100); const b = t.bankCode && MF.statements.bankByCode(t.bankCode); if (b) o.fromBank = b; return o; }
  /** Lançamentos já importados ganham as pistas novas que a conexão passou a trazer. Nunca troca o que já existe. */
  function fill(d) {
    const N = new Map(); for (const i of (d && d.items) || []) for (const a of i.accounts || []) if (a.type !== 'CREDIT') for (const t of a.transactions || []) { const c = { ...((t.party || t.merchant) ? { who: t.party || t.merchant } : {}), ...clues(t) }; if (Object.keys(c).length) N.set('ofx:pluggy:' + t.id, c); }
    const need = t => { const c = N.get(t.extId); return c && Object.keys(c).some(k => !t[k]); }; if (!N.size || !S().transactions.some(need)) return; MF.app.mutate('Detalhes dos bancos completados', st => { for (const t of st.transactions) if (need(t)) for (const [k, v] of Object.entries(N.get(t.extId))) if (!t[k]) t[k] = v; }, { auto: true, noUndo: true, noAudit: true, noRender: true });
  }
  const savAcc = a => a.kind === 'poupanca' || /poupan/.test(U.norm(a.name || '')) || !!(S() && ((id, L) => id && L.some(i => (i.entries || []).some(e => e.id === id && e.sav)))((Object.entries((S().bank || {}).links || {}).find(x => x[1] === 'account:' + a.id) || [])[0], (S().bank || {}).lastItems || []));
  /** Chave do nome: os bancos cortam o fim, então valem as primeiras palavras. */
  const partyKey = t => { const w = U.norm(typeof t === 'string' ? partyOf(t) : who(t)).replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x.length > 1 && !/^(de|da|do|dos|das|ltda|me|sa|epp|eireli)$/.test(x)); return w.slice(0, 2).join(' '); };
  /** Pessoas ou empresas diferentes? Só responde sim quando os dois textos trazem um nome. Aceita nome cortado ou abreviado pelo banco. */
  const nameOf2 = t => U.norm(who(t)).replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x && !/^(de|da|do|dos|das|e|ltda|me|sa|epp|eireli)$/.test(x)).slice(0, 2);
  const otherPerson = (a, b) => { const x = nameOf2(a), y = nameOf2(b), n = Math.min(x.length, y.length); if (!n) return false; for (let i = 0; i < n; i++) if (!x[i].startsWith(y[i]) && !y[i].startsWith(x[i])) return true; return false; };
  const PIX = /\bpix\b|\bted\b|\bdoc\b|transf/, hourOf = t => { const m = /\b(\d{1,2})[:h](\d{2})\b/.exec(t.desc || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  /** Dois Pix (ou transferências) que com certeza não são o mesmo: nomes completos diferentes, ou horários diferentes. */
  const distinct = (a, b) => { const h1 = hourOf(a), h2 = hourOf(b); return PIX.test(U.norm(a.desc || '')) && PIX.test(U.norm(b.desc || '')) && ((h1 !== null && h2 !== null && h1 !== h2) || (nameOf2(a).length > 1 && nameOf2(b).length > 1 && otherPerson(a, b))); };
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
  const nick0 = a => { if (a.potOf) return `Cofrinhos, ${MF.statements.bankOf(a.name) || String(a.name).replace(/^Cofrinhos · /, '')}`; const l = (/••(\d{4})/.exec(a.name) || [])[1], b = MF.statements.bankOf(a.name); const role = / · (conta (?:de investimento|digital))$/.exec(a.name); return b ? b + (role ? `, ${role[1]}` : l ? `, ${savAcc(a) ? 'poupança' : 'conta'} final ${l}` : savAcc(a) ? ', poupança' : '') : a.name; };
  /** Nome curto da conta. Se duas ficarem iguais (ex.: Mercado Pago pessoal e da empresa), diz o que diferencia cada uma. */
  const accNick = (s, id) => { const a = s.accounts.find(x => x.id === id); if (!a) return null; const n = nick0(a), H = x => x.holder || 'pf', same = s.accounts.filter(x => x.id !== id && !x.potOf === !a.potOf && x.holder !== 'outro' && nick0(x) === n); if (!same.length) return n;
    const parts = []; if (same.some(x => H(x) !== H(a))) parts.push({ pj: 'da empresa', conj: 'conjunta' }[H(a)] || 'pessoal'); const eq = same.filter(x => H(x) === H(a)); if (eq.length) { const L = new Set(Object.values((s.bank || {}).links || {})), on = x => L.has('account:' + x.id); parts.push(eq.every(x => on(x) !== on(a)) ? (on(a) ? 'ligada ao banco' : 'sem ligação com o banco') : `saldo ${U.brl(a.balance || 0)}`); } return `${n} (${parts.join(', ')})`; };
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
      for (const t of st.transactions) if (t.catOk && !t.solo && t.method !== 'cartao' && PJ.has(t.accountId) === !!pj && !/medicina|ja_renda|estorno/.test(t.kind)) { const k = partyKey(t); if (k.length >= 5 && k.includes(' ')) known.set(t.dir + '|' + k, t); } return known; };
    const set = (r, o) => { Object.assign(r, { kindNote: '', doubt: false }, o); };
    for (const r of rows) {
      if (r.dup || !r.doubt || r.varia) continue; const out = r.dir === 'saida', k = byParty().get(r.dir + '|' + partyKey(r));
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
    fill(d); const G = MF.bank.pending(d), R = { n: 0, by: {}, sum: {} }; if (!G.length) return R; await MF.session.snapshot('Antes de organizar os lançamentos dos bancos'); if (!S()) return R; const lim = minAsk();
    MF.app.mutate('Bancos: lançamentos organizados', st => {
      for (const g of G) {
        const id = 'imp-' + U.uid(); let n = 0;
        if (g.kind === 'cartao') { const c = st.cards.find(x => x.id === g.p.cardId); if (!c) continue; n = MF.importer.commitCard(st, g.p, c.id, id, g.name).nTx; R.by.cartao = (R.by.cartao || 0) + n; R.n += n; continue; }
        const A = st.accounts.find(a => a.id === g.accountId); if (!A) continue; const rows = g.list.map(toRow), pj = MF.importer.classify(st, rows, A.id), scope = MF.importer.scopeOf(st, A), fresh = [];
        for (const r of rows) { if (r.dup) continue; let medId = r.kind === 'ja_medicina' ? r.medId : null;
          if (!pj && r.doubt && r.dir === 'entrada' && r.kind === 'receita' && r.amount >= lim) { r.kind = 'neutro'; r.kindNote = 'A confirmar'; } // na dúvida, não soma
          if (r.kind === 'medicina' && r.dir === 'entrada') { medId = U.uid(); st.medEntries.push({ id: medId, date: r.date, gross: r.amount, status: 'recebido', type: MF.engine.baseType(st), ...(r.method ? { method: r.method } : {}), ...(pj ? {} : { feePct: 0 }), ...(U.isNum(r.taxPct) ? { taxPct: r.taxPct } : {}), ...(r.payer ? { payer: true } : {}), source: r.payer ? who(r) || U.clean(r.desc, 60) : U.clean(r.desc, 60), importId: id, prov: 'banco' }); }
          st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: r.amount, dir: r.dir, kind: r.kind, method: 'transferencia', accountId: A.id, category: r.category, scope, extId: r.extId, importId: id, prov: 'banco', ...(r.who ? { who: r.who } : {}), ...(r.raw ? { raw: r.raw } : {}), ...(r.note ? { note: r.note } : {}), ...(r.fromBank ? { fromBank: r.fromBank } : {}), ...(r.kindNote ? { kindNote: r.kindNote } : {}), ...(medId ? { medEntryId: medId } : {}), ...(r.doubt ? { ask: true } : {}) });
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
      const pk = partyKey(t), k = [t.dir, PJ.has(t.accountId) ? 'pj' : 'pf', pk.length >= 3 ? pk : t.dir === 'entrada' && /^(Pix|TED|DOC|Transferência)$/.test(method(t.desc)) ? 'id ' + t.id : MF.importer.descKey(t.desc) || t.id].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push(t); }
    return [...G].map(([k, list]) => ({ type: 'tx', k, pj: k.split('|')[1] === 'pj', dir: list[0].dir, list: list.sort((a, b) => a.date < b.date ? 1 : -1), total: U.r2(U.sum(list, t => t.amount)) })).filter(g => g.total >= lim).sort((a, b) => b.total - a.total);
  }
  const questions = (s = S()) => [...MF.bank.openItems(s), ...txQuestions(s), ...MF.money.originQuestions(s)];
  const canRule = q => { const k = partyKey(q.list[0]); return k.length >= 5 && k.includes(' '); };
  /** O que o app sabe sobre este lançamento, para você não precisar abrir o banco. */
  function context(s, g) {
    const t = g.list[0], k = partyKey(t), ids = new Set(g.list.map(x => x.id)), out = [], acc = accNick(s, t.accountId);
    out.push(g.list.length === 1 ? `Dia ${U.fmtDate(t.date)}${acc ? `, ${g.dir === 'saida' ? 'saiu de' : 'entrou em'} ${acc}` : ''}.` : `${g.list.length} vezes${acc && g.list.every(x => x.accountId === t.accountId) ? `. ${g.dir === 'saida' ? 'Saiu de' : 'Entrou em'} ${acc}` : ''}.`);
    if (k.length >= 5) {
      const same = s.transactions.filter(x => !ids.has(x.id) && !x.planned && partyKey(x) === k), a = same.filter(x => x.dir === g.dir), b = same.filter(x => x.dir !== g.dir), p = who(t);
      if (a.length) out.push(`Antes disso, ${g.dir === 'saida' ? 'você já pagou' : 'você já recebeu'} ${a.length} ${a.length === 1 ? 'vez' : 'vezes'}, em média ${U.brl(U.sum(a, x => x.amount) / a.length)}.`);
      if (b.length) out.push(g.dir === 'saida' ? `${p} também já te enviou ${U.brl(U.sum(b, x => x.amount))}.` : `Você também já enviou para ${p}: ${b.slice().sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 6).map(x => `${U.brl(x.amount)} em ${U.fmtDate(x.date).slice(0, 5)}`).join(', ')}${b.length > 6 ? ` e mais ${b.length - 6}` : ''}.`);
      if (!a.length && !b.length) out.push('É a primeira vez que este nome aparece.');
    } else out.push(`O banco não informou o nome. O texto dele é “${U.clean(t.raw || t.desc, 90)}”.`);
    if (g.list.length === 1) { if (t.note) out.push(`Mensagem do Pix: “${t.note}”.`); if (t.fromBank) out.push(`${g.dir === 'saida' ? 'Foi para' : 'Veio de'} uma conta no ${t.fromBank}.`); const m = mirror(s, t), p = passed(s, t);
      if (m) out.push(`No mesmo valor, ${g.dir === 'saida' ? 'entrou em' : 'saiu de'} ${accNick(s, m.accountId)} em ${U.fmtDate(m.date)}: parece dinheiro seu mudando de conta.`); else if (p) out.push(`O mesmo valor ${p.dir === 'saida' ? 'saiu' : 'entrou'} nesta conta em ${U.fmtDate(p.date)}: ${short(p)}.`); else if (k.length < 5 && g.dir === 'entrada') out.push('Não achei saída desse valor nas suas outras contas.'); }
    return out;
  }
  const near1 = L => L.length === 1 ? L[0] : null;
  /** O outro lado do mesmo dinheiro em outra conta sua, até 3 dias antes ou depois. Só se houver um único. */
  function mirror(s, t) { if (!t.accountId) return null; const off = new Set(s.accounts.filter(a => a.holder === 'outro').map(a => a.id)), M1 = L => L.filter(x => x.id !== t.id && !x.planned && x.method !== 'cartao' && x.accountId && x.accountId !== t.accountId && !off.has(x.accountId) && x.dir !== t.dir && !E.isAuto(x.desc) && Math.abs(x.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 3); return near1(M1(s.transactions).filter(x => x.kind === 'transferencia' || !who(x) || MF.importer.ownName(s, who(x)) === 'eu')); }
  /** O mesmo valor que passou por esta conta em sentido contrário, até 5 dias. */
  function passed(s, t) { return near1(s.transactions.filter(x => x.id !== t.id && !x.planned && x.accountId === t.accountId && x.dir !== t.dir && !E.isAuto(x.desc) && Math.abs(x.amount - t.amount) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 5)); }
  /** Mesmo valor que foi e voltou com a mesma pessoa em poucos dias: provavelmente não é renda nem gasto. */
  function backOf(s, t) { const k = partyKey(t); return k.length < 5 ? null : s.transactions.filter(x => x.id !== t.id && !x.planned && x.dir !== t.dir && Math.abs(x.amount - t.amount) < 0.01 && Math.abs(U.daysBetween(x.date, t.date)) <= 7 && partyKey(x) === k)[0] || null; }
  function answer(g, a, solo) {
    const ids = new Set(g.list.map(t => t.id));
    MF.app.mutate(`Respondido: ${U.clean(phrase(g.list[0]), 80)}`, st => { for (const t of st.transactions) if (ids.has(t.id)) { delete t.ask; if (solo) t.solo = true; if (a.skip) { t.flagOk = true; continue; }
      t.kind = a.kind; t.category = a.category || (a.kind === 'despesa' ? t.category : 'outros'); t.catOk = true; if (a.kindNote) t.kindNote = a.kindNote; else delete t.kindNote;
      if (a.kind === 'medicina' && !t.medEntryId) { const id = U.uid(); st.medEntries.push({ id, date: t.date, gross: t.amount, status: 'recebido', type: MF.engine.baseType(st), feePct: 0, source: U.clean(who(t) || t.desc, 60), prov: 'banco' }); t.medEntryId = id; } } });
  }
  /** Uma pergunta por vez, na mesma janela. onDone recebe quantas foram respondidas. */
  async function ask() {
    const box = h('div', { class: 'ask' }), done = { n: 0, tx: 0 }, later = new Set(); const picks = new Map(), split = new Set(); const total0 = questions().length;
    if (!total0) return UI.alertBox('Nenhuma pergunta', 'Está tudo organizado. Quando aparecer algo que o app não consiga identificar, ele pergunta aqui.');
    const qid = q => q.type === 'tx' ? q.k : q.type + ':' + q.id;
    const next = () => {
      const Q = questions().filter(q => !later.has(qid(q))), s = S(), q = Q[0];
      if (!q) { box.replaceChildren(h('div', { class: 'ask-end' }, UI.icon('check', 30), h('h3', null, later.size ? 'Por enquanto é isso' : 'Tudo organizado'), h('p', { class: 'muted' }, later.size ? `${later.size} pergunta(s) ficaram para depois.` : done.tx ? `Suas respostas classificaram ${num(done.tx)} e valem para os próximos.` : 'Não falta responder nada.'))); return; }
      if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur(); // a opção tocada antes não pode parecer escolhida na pergunta nova
      const step = h('div', { class: 'ask-step' }, `${done.n + 1} de ${done.n + Q.length}`), act = f => async () => { const r = await f(); if (r === false) return; if (r !== 'parte') done.n++; next(); };
      const opt = (label, f, cls) => h('button', { type: 'button', class: 'ask-opt' + (cls ? ' ' + cls : ''), on: { click: act(f) } }, label), wait = opt('Não sei agora', () => { later.add(qid(q)); done.n--; done.n++; }, 'quiet');
      if (q.type !== 'tx') { box.replaceChildren(...[step, h('h3', null, q.title), h('p', { class: 'muted' }, q.text), q.facts ? h('ul', { class: 'plain ask-facts' }, q.facts.map(x => h('li', null, x))) : null, h('div', { class: 'ask-opts' }, q.options.map(o => opt(o.label, o.act))), wait].filter(Boolean)); return; }
      const t = q.list[0], out = q.dir === 'saida', many = q.list.length > 1, back = new Map(q.list.map(x => [x.id, backOf(s, x)]).filter(x => x[1]));
      // lista completa: cada pagamento pode ter uma resposta diferente. O que foi e voltou começa desmarcado e é perguntado em seguida
      if (!picks.has(q.k)) picks.set(q.k, new Set(q.list.filter(x => back.size === q.list.length || !back.has(x.id)).map(x => x.id)));
      const sel = picks.get(q.k), chosen = () => q.list.filter(x => sel.has(x.id)), need = () => { if (chosen().length) return true; UI.toast('Marque pelo menos um pagamento da lista.', 'info'); return false; };
      /** Resposta para os marcados. Se sobrou algum, o app para de tratar essa pessoa como um caso só. */
      const reply = f => () => { if (!need()) return false; const L = chosen(), solo = L.length < q.list.length || split.has(q.k); if (solo) split.add(q.k); done.tx += L.length; f({ ...q, list: L }, solo); picks.delete(q.k); return L.length < q.list.length ? 'parte' : true; };
      const depends = st => { if (!out && !q.pj && canRule(q)) MF.money.setPayer(st, who(t), 'varia'); }, varies = !out && ((MF.money.payerOf(s, t) || {}).as === 'varia');
      const go = a => reply((g, solo) => { solo = solo || varies; answer(g, a, solo); if (solo) MF.app.mutate('Perguntar a cada pagamento', depends, { noUndo: true, noAudit: true }); });
      /** Resposta sobre quem paga: se vale para todos, vira regra; senão, vale só para os marcados. */
      const pay = (as, part) => reply((g, solo) => { solo = solo || varies || U.isNum(part); const ids = new Set(g.list.map(x => x.id)); MF.app.mutate(`Respondido: ${U.clean(phrase(t), 80)}`, st => { if (solo) depends(st); else if (canRule(q)) MF.money.setPayer(st, who(t), as, true); for (const x of st.transactions) if (ids.has(x.id) && !(x.catOk && x.medEntryId)) { MF.money.applyAs(st, x, as, part); if (solo) x.solo = true; if (as === 'terceiro' && back.has(x.id)) { const o = st.transactions.find(y => y.id === back.get(x.id).id); if (o && !o.catOk && o.dir === 'saida') { o.kind = 'transferencia'; o.kindNote = 'Foi e voltou'; o.category = 'outros'; o.catOk = o.solo = true; delete o.ask; } } } }); });
      const partly = async () => { const L = chosen(); if (L.length !== 1) { UI.toast('Marque só o pagamento que quer dividir.', 'info'); return false; } const x = L[0], r = await UI.form(`Dividir ${U.brl(x.amount)}`, [{ key: 'v', label: 'Quanto disso é renda do seu trabalho?', type: 'money', required: true, full: true, help: 'O restante fica como devolução ou acerto e não entra nas contas.' }, { key: 'as', label: 'Essa parte', type: 'select', full: true, options: [['liquido', 'já vem livre de imposto e taxas'], ['bruto', 'falta descontar o imposto']] }], { as: 'liquido' }); if (!r) return false; if (!(r.v > 0 && r.v < x.amount)) { UI.toast(`Digite um valor maior que zero e menor que ${U.brl(x.amount)}.`, 'info'); return false; } return pay(r.as, r.v)(); };
      const sum = h('b'), hintN = h('span', { class: 'muted' }), upd = () => { const L = chosen(); sum.textContent = U.brl(U.sum(L, x => x.amount)); hintN.textContent = many ? ` ${L.length} de ${q.list.length} marcados` : ''; };
      const pickList = !many ? null : h('div', { class: 'ask-list' }, h('p', null, h('b', null, 'Marque os que são da mesma natureza'), ' e escolha a resposta. Os que ficarem de fora eu pergunto em seguida.'), out ? null : h('p', { class: 'muted' }, 'Responder não muda o saldo das suas contas: ele vem do banco. Cada valor conta só no mês em que caiu.'),
        h('div', { class: 'ask-all' }, ...[['Marcar todos', () => q.list.forEach(x => sel.add(x.id))], ['Desmarcar todos', () => sel.clear()]].map(([l, f]) => h('button', { type: 'button', class: 'linkbtn', on: { click: () => { f(); box.querySelectorAll('.ask-list input').forEach(c => { c.checked = sel.has(c.value); }); upd(); } } }, l))),
        h('ul', null, q.list.map(x => { const c = h('input', { type: 'checkbox', value: x.id }); c.checked = sel.has(x.id); c.addEventListener('change', () => { if (c.checked) sel.add(x.id); else sel.delete(x.id); upd(); }); const b = back.get(x.id), a2 = accNick(s, x.accountId); return h('li', null, h('label', null, c, h('span', { class: 'ask-l' }, h('b', null, U.brl(x.amount)), h('small', null, [U.fmtDate(x.date), q.list.some(y => y.accountId !== x.accountId) ? a2 : '', x.note ? `mensagem: “${x.note}”` : ''].filter(Boolean).join(', ')), h('small', { class: 'muted ask-raw' }, `Texto do banco: ${U.clean(x.raw || x.desc, 70)}`), b ? h('small', { class: 'ask-back' }, `Mesmo valor que você ${out ? 'recebeu' : 'enviou'} em ${U.fmtDate(b.date).slice(0, 5)}: parece ida e volta`) : null))); })));
      const custom = async () => { const a = await MF.importer.askKind(t, 'escrever'); if (!a) return false; return go(a)(); };
      const cat = s.categories.filter(c => c.id !== 'outros').map(c => opt(c.name, go({ kind: 'despesa', category: c.id }), 'chip')), sec = (t2, ...k) => [h('b', { class: 'ask-sec' }, t2), h('div', { class: 'ask-opts' + (k.flat().length > 6 ? ' chips' : '') }, k)];
      const body = q.pj ? sec('O que é?', MF.importer.natFor(true, q.dir).filter(o => !/^(ja_medicina|escrever)$/.test(o[0])).map(o => opt(o[1], go({ kind: o[0] }))))
        : out ? [...sec('Foi um gasto com…', cat), ...sec('Ou não foi gasto', opt('Mandei para outra conta minha', go({ kind: 'transferencia' })), opt('Emprestei, dividi ou acertei uma conta', go({ kind: 'transferencia', kindNote: 'Acerto com alguém' })), opt('Investi', go({ kind: 'investimento' })))]
          : [...(back.size && chosen().every(x => back.has(x.id)) ? sec('Mais provável', opt('Dinheiro que eu tinha enviado e voltou (não é renda)', pay('terceiro'))) : []), ...(!many && mirror(s, t) ? sec('Mais provável', opt(`Veio da minha conta ${accNick(s, mirror(s, t).accountId)} (não é renda)`, pay('transferencia'))) : []), ...sec('É renda sua', opt('Do meu trabalho, já livre de imposto e taxas', pay('liquido')), opt('Do meu trabalho, falta descontar o imposto', pay('bruto')), opt('Lucro da minha empresa', pay('lucro')), opt('13º, reembolso ou extra do emprego', pay('extra')), opt('Outra renda', pay('receita')), opt('Só uma parte é renda: dividir o valor', partly)), ...sec('Não é renda', opt('Devolução, rateio ou acerto de uma conta', pay('terceiro')), opt('Veio de outra conta minha', pay('transferencia')), opt('Estorno ou devolução', go({ kind: 'estorno' })), opt('Venda de investimento ou cripto', go({ kind: 'investimento' })))];
      upd(); box.replaceChildren(...[step, h('h3', null, phrase(t)), h('div', { class: 'ask-v ' + (out ? 'neg' : 'pos') }, sum, hintN), h('ul', { class: 'plain ask-ctx' }, context(s, q).map(x => h('li', null, x))), pickList, ...body, h('div', { class: 'ask-foot' }, h('button', { type: 'button', class: 'linkbtn', on: { click: act(custom) } }, 'Outra coisa: escrever'), done.tx ? h('button', { type: 'button', class: 'linkbtn', on: { click: () => { MF.app.doUndo(); picks.clear(); next(); } } }, 'Desfazer a última resposta') : null, wait)].filter(Boolean));
      for (let m = box; m && m !== document.body; m = m.parentElement) if (m.scrollTop) m.scrollTop = 0; // cada pergunta começa do alto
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
  return { clues, fill, mirror, passed, otherPerson, distinct, partyOf, partyKey, phrase, short, method, who, accNick, bankCat, catFor, enrich, fixedOf, minAsk, importAll, questions, txQuestions, context, backOf, answer, ask, report, summary };
})();
