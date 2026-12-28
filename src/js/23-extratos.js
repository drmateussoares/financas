/* =====================================================================
 * JUNTAR EXTRATOS — vários bancos e contas de uma vez, uma conferência só.
 * • Descobre de que banco e conta é cada arquivo (e aprende com a sua escolha).
 * • Confere saldo inicial + entradas − saídas = saldo final.
 * • Não repete o que já está no app nem o que aparece em dois arquivos.
 * • Reconhece transferências entre as suas contas, pagamento de fatura,
 *   aplicações, salário e recebimentos de Medicina: nada conta em dobro.
 * • Pergunta só as dúvidas, agrupadas por descrição, e lembra a resposta.
 * ===================================================================== */
MF.statements = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, I = MF.importer, { h, btn } = UI;
  const S = () => MF.session.state;

  /* ------------------------- de que banco é? ------------------------- */
  const BANKS = [['Mercado Pago', /mercado ?pago/, '323'], ['PagBank', /pag ?bank|pag ?seguro/, '290'], ['Itaú', /\bitau\b/, '341'], ['XP', /\bxp\b/, '102', '348'], ['Sicoob', /sicoob|bancoob/, '756'], ['Unicred', /unicred/, '136'], ['Nubank', /nubank|\bnu pagamentos\b/, '260'],
    ['Banco do Brasil', /banco do brasil|\bbb\b/, '001', '1'], ['Caixa', /\bcaixa\b|\bcef\b/, '104'], ['Bradesco', /bradesco/, '237'], ['Santander', /santander/, '033', '33'], ['Inter', /banco inter\b|\binter\b/, '077', '77'], ['C6 Bank', /\bc6\b/, '336'], ['BTG Pactual', /\bbtg\b/, '208'], ['Sicredi', /sicredi/, '748'], ['PicPay', /picpay/, '380'], ['BRB', /\bbrb\b/, '070', '70']];
  const flat = t => U.norm(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
  const bankOf = t => { const n = flat(t); const b = BANKS.find(x => x[1].test(n)); return b ? b[0] : null; };
  const bankByCode = c => { const b = BANKS.find(x => x.slice(2).includes(String(c || '').replace(/^0+(?=\d{3})/, ''))); return b ? b[0] : null; };
  const isSav = t => /poupanca|savings/.test(flat(t));

  function readOFX(text) {
    const tag = k => { const m = text.match(new RegExp('<' + k + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    if (/<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(text)) throw new Error('Este arquivo é a fatura de um cartão. Envie a fatura em PDF ou planilha por "Importar arquivo".');
    const list = I.parseOFX(text), d8 = v => /^\d{8}/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : null;
    const code = tag('BANKID'), last4 = tag('ACCTID').replace(/\D/g, '').slice(-4), led = text.match(/<LEDGERBAL>([\s\S]*?)(<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>|$)/i), bal = led && led[1].match(/<BALAMT>([^<\r\n]*)/i), at = led && led[1].match(/<DTASOF>([^<\r\n]*)/i);
    const n = bal ? Number(bal[1].trim().replace(',', '.')) : NaN;
    return { list, bank: bankByCode(code) || bankOf(tag('ORG')), last4: last4 || null, savings: /SAVINGS/i.test(tag('ACCTTYPE')), key: last4 ? `ofx:${code}:${last4}` : null, exact: true,
      meta: { opening: null, closing: Number.isFinite(n) ? U.r2(n) : null, totalIn: null, totalOut: null, periodEnd: (at && d8(at[1].trim())) || d8(tag('DTEND')) || null, source: 'ofx' } };
  }
  const decode = buf => { let t = new TextDecoder('utf-8').decode(buf); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(buf); return t; };
  function fromRows(rows, name) {
    const list = I.parseStatement(rows); if (!list) return null; const head = rows.slice(0, 12).map(r => (r || []).join(' ')).join(' ');
    const mp = /release_date|transaction_net_amount/i.test(head); const bank = mp ? 'Mercado Pago' : bankOf(name) || bankOf(head);
    return { list, bank, savings: isSav(name) || isSav(head.slice(0, 300)), key: null, exact: true, meta: { ...list.meta } };
  }
  /** Lê um arquivo: extrato pronto, PDF para a IA, outro documento (vai para a tela própria) ou erro. */
  async function readFile(f) {
    try {
      if (/\.(ofx|qfx)$/i.test(f.name)) return { st: readOFX(decode(await f.arrayBuffer())) };
      if (/\.csv$/i.test(f.name) || f.type === 'text/csv') { const st = fromRows(I.parseCSV(await f.arrayBuffer()), f.name); return st ? { st } : { err: 'Não achei as colunas de data e valor.' }; }
      if (/\.xlsx$/i.test(f.name)) { const sh = await MF.xlsx.read(await f.arrayBuffer()); if (I.detect(sh).kind !== 'desconhecido') return { doc: () => I.open({ file: f }) }; for (const x of sh) { const st = fromRows(x.rows, f.name); if (st) return { st }; } return { err: 'Não achei as colunas de data e valor.' }; }
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { const x = await MF.pdfImport.localStatement(f); if (x) return { st: { ...x, bank: 'Mercado Pago', savings: false, exact: true, key: x.last4 ? `pdf:${flat('Mercado Pago')}:${x.last4}` : null } }; const k = await MF.pdfImport.localKind(f); return k ? { doc: () => MF.pdfImport.handle(f) } : { ia: true }; }
      if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) return { ia: true };
      return { err: 'Formato não aceito. Use OFX, CSV, Excel (.xlsx) ou PDF.' };
    } catch (e) { return { err: e.cancelled ? 'Senha do PDF não informada.' : e.message }; }
  }

  /* ----------------------- de que conta é? ----------------------- */
  function pickAccount(st, x) {
    const A = st.accounts.filter(a => !a.potOf), k = x.key && A.filter(a => (a.stmtKeys || []).includes(x.key)); if (k && k.length === 1) return { id: k[0].id, sure: true };
    let c = x.bank ? A.filter(a => bankOf(a.name) === x.bank) : [];
    if (x.savings) c = c.filter(a => isSav(a.name) || a.kind === 'poupanca'); else if (c.length > 1) c = c.filter(a => !isSav(a.name) && a.kind !== 'poupanca');
    if (x.holder) c = c.filter(a => (a.holder === 'pj' ? 'pj' : 'pf') === x.holder);
    if (c.length > 1) { // desempate: a conta que já tem lançamentos iguais aos deste extrato
      const score = c.map(a => x.list.filter(t => st.transactions.some(y => y.accountId === a.id && y.date === t.date && Math.abs(y.amount - Math.abs(t.amount)) < 0.005)).length), m = Math.max(...score);
      if (m >= 2 && score.filter(v => v === m).length === 1) return { id: c[score.indexOf(m)].id, sure: true };
    }
    return c.length === 1 ? { id: c[0].id, sure: !x.last4 || !(c[0].stmtKeys || []).length } : { id: '', sure: false };
  }

  /* ----------------------- o que já está no app? ----------------------- */
  const day = (a, b) => Math.abs(U.daysBetween(a, b));
  /** Cada lançamento existente "gasta" uma linha só: dois pagamentos reais iguais no mesmo dia continuam sendo dois. */
  function markDups(rows, pool) {
    const used = new Set(), same = (t, r) => !used.has(t) && t.dir === r.dir && MF.engine.isAuto(t.desc) === MF.engine.isAuto(r.desc) && Math.abs(t.amount - r.amount) < 0.005; for (const r of rows) r.dup = false;
    const pass = f => { for (const r of rows) if (!r.dup) { const t = pool.find(x => !used.has(x) && f(x, r)); if (t) { used.add(t); r.dup = true; } } };
    pass((t, r) => t.extId === r.extId); pass((t, r) => same(t, r) && t.date === r.date); pass((t, r) => same(t, r) && day(t.date, r.date) <= (t.accountId ? 1 : 2) && !(t.fit && r.fitid));
    // dentro de um período já trazido, o mesmo valor com a data um pouco deslocada (compra x compensação) é o mesmo lançamento
    const had = MF.same.inside(pool); pass((t, r) => same(t, r) && had(r.date) && day(t.date, r.date) <= 3 && !(realId(t) && r.fitid));
  }
  const realId = t => !!t.extId && !t.extId.includes('|');
  const MOVE = /transf|\bpix\b|\bted\b|\bdoc\b|deposito|aporte|resgate|retirada|saque/;
  function compute(P) {
    const st = S(), used = new Set(), done = [];
    for (const f of P.files) {
      f.newHolder = f.acc === 'new:pj' ? 'pj' : f.acc === 'new:pf' ? 'pf' : null; const A = st.accounts.find(a => a.id === f.acc); f.pj = f.newHolder ? f.newHolder === 'pj' : !!(A && A.holder === 'pj');
      const sib = f.pj ? MF.pj.siblings(st, f.newHolder ? null : f.acc, f.bank) : new Set(), mine = f.newHolder ? st.transactions.filter(t => !t.planned && sib.has(t.accountId)) : st.transactions.filter(t => !t.planned && (t.accountId === f.acc || sib.has(t.accountId) || (!t.accountId && t.method !== 'cartao')));
      const before = f.newHolder ? [] : done.filter(d => d.acc === f.acc).flatMap(d => d.rows.map(r => ({ ...r, accountId: f.acc, fit: !!r.fitid })));
      if (f.acc) markDups(f.rows, [...mine, ...before]); else for (const r of f.rows) r.dup = false;
      I.classify(st, f.rows, f.newHolder ? null : f.acc, { pj: f.pj, used, keepDup: true }); done.push(f);
      // responde as dúvidas já respondidas e reaplica o que você mudou à mão
      for (const r of f.rows) { r.move = false; const a = P.answers.get(gkey(f, r)); if (a && r.doubt) { r.kind = a.kind; r.kindNote = a.kindNote || ''; r.category = a.category; r.doubt = false; r.catOk = true; if (a.kind === 'medicina') r.method = I.payMethod(r.desc); } else r.catOk = false; }
    }
    // transferências entre as suas contas: sai de uma, entra na outra, mesmo valor, até 2 dias
    const ins = [...done.filter(f => f.acc).flatMap(f => f.rows.filter(r => r.dir === 'entrada').map(r => ({ acc: f.newHolder ? f : f.acc, r, desc: r.desc, date: r.date, amount: r.amount }))), ...st.transactions.filter(t => t.dir === 'entrada' && t.accountId && !t.planned).map(t => ({ acc: t.accountId, desc: t.desc, date: t.date, amount: t.amount }))];
    const outs = [...done.filter(f => f.acc).flatMap(f => f.rows.filter(r => r.dir === 'saida').map(r => ({ acc: f.newHolder ? f : f.acc, r, desc: r.desc, date: r.date, amount: r.amount }))), ...st.transactions.filter(t => t.dir === 'saida' && t.accountId && !t.planned).map(t => ({ acc: t.accountId, desc: t.desc, date: t.date, amount: t.amount }))];
    const taken = new Set();
    for (const o of outs) {
      const c = ins.filter(i => !taken.has(i) && i.acc !== o.acc && (i.r || o.r) && !(i.r && i.r.dup && !o.r) && Math.abs(i.amount - o.amount) < 0.005 && day(i.date, o.date) <= 2 && MOVE.test(U.norm(o.desc)) && MOVE.test(U.norm(i.desc)))
        .sort((a, b) => day(a.date, o.date) - day(b.date, o.date))[0]; if (!c) continue; taken.add(c);
      const hold = a => a && typeof a === 'object' ? !!a.pj : !!(st.accounts.find(z => z.id === a) || {}).holder && st.accounts.find(z => z.id === a).holder === 'pj', profit = hold(o.acc) && !hold(c.acc);
      for (const x of [o.r, c.r]) if (x && !x.dup && !x.catOk) { if (x.medId) used.delete(x.medId); Object.assign(x, { kind: profit && x === c.r ? 'lucro' : 'transferencia', category: 'outros', doubt: false, move: true, medId: null, medHint: '', hint: profit && x === c.r ? 'entre as suas contas: veio da empresa' : 'entre as suas contas' }); }
    }
    for (const f of P.files) for (const r of f.rows) if (r.ov) { Object.assign(r, r.ov); r.doubt = false; if ('kind' in r.ov || 'category' in r.ov) r.catOk = true; if (r.kind !== 'ja_medicina') r.medId = null; }
  }
  const gkey = (f, r) => [f.pj ? 'pj' : 'pf', r.dir, I.descKey(r.desc) || r.desc].join('|');

  /* ------------------------------ tela ------------------------------ */
  const ACCEPT_NOTE = 'OFX (às vezes "Money") e planilha CSV/Excel são os melhores: lidos aqui no aparelho, linha por linha, sem custo. PDF também serve: o do Mercado Pago é lido aqui no aparelho; os outros, pela IA do seu servidor.';
  const every = () => Number((S().settings || {}).stmtEvery) || 30;
  async function open() {
    const sel = UI.input('select', String(every()), v => MF.app.mutate('Lembrete de extratos', x => { x.settings.stmtEvery = Number(v); }, { noRender: true }), { options: [['7', 'toda semana'], ['15', 'a cada 15 dias'], ['30', 'todo mês']] });
    const auto = [...linked()].map(id => S().accounts.find(a => a.id === id)).filter(Boolean).map(a => a.name);
    const ok = await UI.modal('Juntar extratos', h('div', { class: 'rev-body' },
      h('p', null, 'Escolha de uma vez os extratos de todas as suas contas, de qualquer banco, pessoais e da empresa. O app descobre de que conta é cada um, separa entradas e saídas e só pergunta o que tiver dúvida.'),
      h('ul', { class: 'plain' }, h('li', null, h('b', null, 'Conta corrente e conta de pagamento: '), 'o essencial.'), h('li', null, h('b', null, 'Poupança: '), 'só se você movimenta.'), h('li', null, h('b', null, 'Investimentos: '), 'aplicação e resgate já aparecem na conta corrente e não contam como gasto. O valor de cada investimento vem do banco conectado ou da tela Investimentos.')),
      auto.length ? UI.note(`Já chegam sozinhas pelo banco conectado: ${auto.join(', ')}. Não precisa juntar o extrato delas.`, 'ok') : null,
      UI.note(ACCEPT_NOTE, 'info'), h('label', { class: 'fld' }, h('span', null, 'Me lembrar de juntar os extratos'), sel)), [{ label: 'Cancelar', value: false }, { label: 'Escolher os arquivos', value: true, cls: 'primary' }]);
    if (!ok) return; const fs = await UI.pickFiles(''); if (fs && fs.length) return run(fs);
  }
  async function run(files, opt = {}) {
    const list = [...files].slice(0, 30), P = { files: [], answers: new Map() }, errs = [], docs = [], ia = [];
    const t = UI.toast(`Lendo ${list.length} arquivo(s)…`, 'info', 240000);
    const add = (f, x) => { if (!x.list.length) return errs.push([f.name, 'O extrato não tem lançamentos.']);
      if (P.files.some(p => p.sig === JSON.stringify(x.list))) return errs.push([f.name, 'É igual a outro arquivo que você escolheu. Usei só um.']);
      const rows = x.list.map(r => ({ ...r, id: U.uid(), extId: 'ofx:' + (r.fitid || [r.date, r.amount, U.norm(r.desc).replace(/[^a-z0-9]/g, '')].join('|')), amount: U.r2(Math.abs(r.amount)), dir: r.amount < 0 ? 'saida' : 'entrada' })), rc = I.reconcile(x.list, x.meta), a = opt.accountId && S().accounts.some(y => y.id === opt.accountId) ? { id: opt.accountId, sure: true } : pickAccount(S(), x), ds = rows.map(r => r.date).sort();
      P.files.push({ ...x, file: f.name, sig: JSON.stringify(x.list), rows, rc, acc: a.id, sure: a.sure, from: ds[0], to: ds[ds.length - 1], inc: !(rc && rc.ok === false) }); };
    for (const f of list) { const r = await readFile(f); if (r.st) add(f, r.st); else if (r.doc) docs.push([f, r.doc]); else if (r.ia) ia.push(f); else errs.push([f.name, r.err]); }
    t.remove();
    if (ia.length) {
      if (!MF.server.paired()) for (const f of ia) errs.push([f.name, 'PDF e foto precisam da leitura por IA do servidor, e este aparelho não está conectado a ele.']);
      else if ((await UI.confirmBox(`${ia.length} arquivo(s) em PDF ou foto vão para a leitura por IA do seu servidor (até 1 minuto cada, alguns centavos). Se o banco oferecer OFX ou planilha, é mais rápido e sem custo.`, { ok: 'Ler com IA', cancel: 'Deixar de fora' })) && await MF.ia.consent()) {
        for (const [i, f] of ia.entries()) { const w = UI.toast(`Lendo com IA: ${i + 1} de ${ia.length}…`, 'info', 240000);
          try { const r = await MF.ia.readQuiet(f); if (r.result.kind === 'extrato_bancario') { const s = MF.ia.statementOf(r.result), bank = bankOf(s.bank) || bankOf(f.name); add(f, { ...s, bank, key: s.last4 && bank ? `pdf:${flat(bank)}:${s.last4}` : null }); } else docs.push([f, () => MF.ia.route(f.name, r.result, r.check, r.model)]); }
          catch (e) { errs.push([f.name, e.message]); } finally { w.remove(); } }
      } else for (const f of ia) errs.push([f.name, 'Ficou de fora: não foi lido.']);
    }
    P.files.sort((a, b) => a.from < b.from ? -1 : 1); let saved = false;
    if (P.files.length) saved = await review(P, errs, docs); else await UI.alertBox(docs.length ? 'Nenhum extrato de conta entre os arquivos' : 'Não consegui ler os arquivos', h('div', null, errsBox(errs), docs.length ? h('p', null, 'Os outros documentos abrem a seguir, um por vez.') : null));
    if (docs.length && (saved || !P.files.length || await UI.confirmBox(`Conferir agora os outros ${docs.length} documento(s) que não são extrato?`, { ok: 'Conferir' }))) for (const [, go] of docs) await go();
  }
  const errsBox = errs => errs.length ? UI.note(h('div', null, h('b', null, 'Não entraram:'), h('ul', { class: 'plain' }, errs.map(([n, m]) => h('li', null, `${n}: ${m}`)))), 'warn') : null;
  const cats = () => S().categories.map(c => [c.id, c.name]);

  async function review(P, errs, docs) {
    const box = h('div', { class: 'rev-body' });
    const totals = () => { const on = P.files.filter(f => f.inc && f.acc), R = on.flatMap(f => f.rows), nw = R.filter(r => r.inc && !r.dup); return { read: R.length, nw: nw.length, dup: R.filter(r => r.dup).length, mv: nw.filter(r => r.move).length, med: nw.filter(r => r.kind === 'medicina').length, jm: nw.filter(r => r.kind === 'ja_medicina').length, doubt: nw.filter(r => r.doubt).length }; };
    const draw = () => {
      compute(P); const st = S(), T = totals();
      const groups = new Map(); for (const f of P.files) if (f.inc && f.acc) for (const r of f.rows) { if (r.dup || !r.inc) continue; const k = gkey(f, r); if (!r.doubt && !P.answers.has(k)) continue; if (!r.doubt && !r.catOk) continue; const g = groups.get(k) || { k, pj: f.pj, dir: r.dir, desc: r.desc, n: 0, total: 0, r }; g.n++; g.total += r.amount; groups.set(k, g); }
      const lim = MF.smart.minAsk(st), allG = [...groups.values()], small = allG.filter(g => !P.answers.has(g.k) && g.total < lim), G = allG.filter(g => !small.includes(g)).sort((a, b) => (P.answers.has(a.k) - P.answers.has(b.k)) || b.total - a.total);
      const setAns = (g, o) => { const cur = P.answers.get(g.k) || { kind: g.r.kind, category: g.r.category }; P.answers.set(g.k, { ...cur, ...o }); draw(); };
      const chip = (n, one, t, c) => n ? h('span', { class: 'stm-chip ' + (c || '') }, h('b', null, String(n)), ' ' + (n === 1 ? one : t)) : null;
      const fileBox = f => {
          const A = st.accounts.find(a => a.id === f.acc), nw = f.rows.filter(r => r.inc && !r.dup), sum = d => U.sum(f.rows.filter(r => r.dir === d), r => r.amount), up = balanceUpdate(f);
          const opts = [['', 'Escolha a conta…'], ...st.accounts.map(a => [a.id, I.accLabel(st.accounts, a)]), ['new:pf', '＋ Criar conta pessoal'], ['new:pj', '＋ Criar conta da empresa (PJ)']];
          return h('section', { class: 'stm' + (!f.acc ? ' miss' : '') + (f.inc ? '' : ' off'), 'data-file': f.file },
            h('div', { class: 'stm-h' }, h('label', { class: 'chk' }, UI.input('bool', f.inc, v => { f.inc = v; draw(); }), h('b', null, ' ' + (f.bank || 'Banco não identificado') + (f.savings ? ' · poupança' : ''))), h('small', { class: 'muted' }, `${f.file} · ${U.fmtDate(f.from)} a ${U.fmtDate(f.to)}`)),
            h('label', { class: 'fld' }, h('span', null, 'De qual conta é?'), UI.input('select', f.acc, v => { f.acc = v; f.sure = true; for (const r of f.rows) delete r.ov; draw(); }, { options: opts, label: 'Conta do extrato' }),
              !f.acc ? h('small', { class: 'warn-t' }, 'Não descobri sozinho. Escolha uma vez e o app lembra, quando o arquivo traz o número da conta.') : f.sure ? null : h('small', { class: 'warn-t' }, 'Achei pelo nome do banco. Confira se é esta conta.')),
            h('p', { class: 'stm-n' }, `Entradas ${U.brl(sum('entrada'))} · saídas ${U.brl(sum('saida'))} · ${nw.length} novo(s) de ${f.rows.length}`),
            (() => { const x = f.acc && MF.same.overlapText(st, new Set([f.newHolder ? '' : f.acc, ...(f.pj ? MF.pj.siblings(st, f.newHolder ? null : f.acc, f.bank) : [])]), f.from, f.to, f.rows.filter(r => r.dup).length, nw.length); return x ? h('p', { class: 'stm-over' }, x) : null; })(),
            f.rc && f.rc.ok !== null ? I.reconBox(f.rc) : f.exact ? null : I.reconBox(f.rc),
            A && linked().has(A.id) ? UI.note('Esta conta já chega sozinha pelo banco conectado. O extrato só completa o que faltar.', 'info') : null,
            f.meta.net && f.rows.some(r => r.inc && !r.dup && r.kind === 'medicina') ? UI.note(MF.w('Esta planilha traz os recebimentos já sem a taxa da maquininha. Os novos entram em Medicina pelo valor recebido, sem descontar a taxa de novo. Para o imposto ficar exato, corrija para o valor bruto da nota.'), 'info') : null,
            up ? h('small', { class: 'muted' }, `O saldo da conta passa a ${U.brl(f.meta.closing)} (saldo do extrato em ${U.fmtDate(f.meta.periodEnd || f.to)}).`) : null,
            h('details', { ...(f.open ? { open: true } : {}), on: { toggle: e => { f.open = e.currentTarget.open; } } }, h('summary', null, `Ver os ${f.rows.length} lançamentos`), UI.table({ rows: f.rows, compact: true, stack: true, search: f.rows.length > 15, onEdit: async (r, k, v) => { if (k === 'kind') { const a = await I.askKind(r, v); if (a) r.ov = { ...(r.ov || {}), ...a }; } else r.ov = { ...(r.ov || {}), [k]: v }; draw(); },
              columns: [{ key: 'inc', label: 'Importar', type: 'bool', editable: r => !r.dup }, { key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Descrição' }, { key: 'amount', label: 'Valor', type: 'money', get: r => r.dir === 'saida' ? -r.amount : r.amount }, { key: 'kind', label: 'O que é', type: 'select', editable: r => !r.dup, get: I.kindVal, options: r => I.natRow(f.pj, r) }, { key: 'category', label: 'Categoria do gasto', cls: 'opt', type: 'select', options: cats, editable: r => !r.dup && r.dir === 'saida' && r.kind === 'despesa', fmt: () => '' }, { key: 'hint', label: 'Por quê', fmt: r => r.dup ? 'já está no app' : r.medHint && r.medHint !== 'novo' ? r.medHint : r.hint || (r.doubt ? 'confira' : '') }] })));
        };
      const needs = f => !f.acc || !f.sure || (f.rc && f.rc.ok === false);
      box.replaceChildren(...[
        h('div', { class: 'stm-sum' }, chip(T.nw, 'lançamento novo', 'lançamentos novos', 'ok'), chip(T.dup, 'já estava no app', 'já estavam no app'), chip(T.mv, 'transferência entre suas contas', 'transferências entre suas contas'), chip(T.med, MF.w('recebimento novo para Medicina'), MF.w('recebimentos novos para Medicina')), chip(T.jm, MF.w('já em Medicina'), MF.w('já em Medicina')), chip(G.filter(g => !P.answers.has(g.k)).length, 'pergunta', 'perguntas', 'warn')),
        errsBox(errs), docs.length ? UI.note(`${docs.length} arquivo(s) não são extrato (fatura, contracheque ou outro) e abrem depois, na tela própria: ${docs.map(d => d[0].name).join(', ')}.`, 'info') : null,
        ...P.files.filter(needs).map(fileBox),
        G.length ? h('section', { class: 'stm-q' }, h('h3', null, G.some(g => !P.answers.has(g.k)) ? `Só falta você dizer o que são estes (${G.filter(g => !P.answers.has(g.k)).length})` : 'Tudo classificado'),
          h('p', { class: 'muted' }, 'Agrupei os iguais. A resposta vale para todos do grupo e o app lembra nos próximos extratos. Pode importar sem responder: a pergunta fica guardada no Painel.'),
          small.length ? h('p', { class: 'muted' }, `Outros ${small.length} pequenos (menos de ${U.brl(lim)} cada) eu classifiquei sozinho.`) : null,
          h('ul', { class: 'stm-g' }, G.slice(0, 60).map(g => h('li', { class: P.answers.has(g.k) ? 'done' : '' },
            h('div', null, h('b', null, MF.smart.phrase(g.r)), h('small', { class: 'muted d-block' }, g.desc), h('small', { class: 'muted d-block' }, `${g.dir === 'saida' ? 'saiu' : 'entrou'} ${U.brl(g.total)}${g.n > 1 ? ` em ${g.n} vezes` : ` em ${U.fmtDate(g.r.date)}`}${g.pj ? ' · empresa' : ''}`), ...MF.smart.context(st, { dir: g.dir, list: [{ ...g.r, accountId: null }] }).slice(1, 3).map(x => h('small', { class: 'd-block' }, x))),
            h('div', { class: 'stm-sel' }, UI.input('select', I.kindVal(g.r), async v => { const a = await I.askKind(g.r, v); if (a) setAns(g, a); else draw(); }, { options: I.natRow(g.pj, g.r).filter(k => k[0] !== 'ja_medicina'), label: 'O que é: ' + g.desc }), g.r.kind === 'despesa' ? UI.input('select', g.r.category, v => setAns(g, { category: v }), { options: cats(), label: 'Categoria: ' + g.desc }) : null, P.answers.has(g.k) ? h('span', { class: 'ok-t' }, '✓') : btn('Está certo', () => setAns(g, {}), 'sm ghost', 'check'))))),
          G.length > 60 ? h('small', { class: 'muted' }, `e mais ${G.length - 60}: eles aparecem na lista de cada extrato.`) : null) : null, ...P.files.filter(f => !needs(f)).map(fileBox)].filter(Boolean));
    };
    draw();
    for (;;) {
      const ok = await UI.modal(`Extratos para importar (${P.files.length})`, box, [{ label: 'Cancelar', value: false }, { label: 'Importar tudo', value: true, cls: 'primary' }], { wide: true }); if (!ok) return false;
      const on = P.files.filter(f => f.inc), no = on.filter(f => !f.acc);
      if (!on.length) { await UI.alertBox('Nenhum extrato marcado', 'Marque pelo menos um extrato para importar.'); continue; }
      if (no.length) { await UI.alertBox('Falta escolher a conta', `Diga de qual conta é: ${no.map(f => f.file).join(', ')}. Ou desmarque o arquivo.`); continue; }
      const bad = on.filter(f => f.rc && f.rc.ok === false); if (bad.length && !(await UI.confirmBox(`A conta não fecha em: ${bad.map(f => f.file).join(', ')}. Faltaram lançamentos na leitura. Importar mesmo assim?`, { ok: 'Importar mesmo assim', cancel: 'Voltar' }))) continue;
      if (!(await reuse(P))) { draw(); continue; }
      await apply(P); return true;
    }
  }
  /** O saldo do extrato só vale se for mais novo que o do app e a conta não vier do banco conectado. */
  function balanceUpdate(f) { if (!U.isNum(f.meta.closing) || !f.acc) return false; if (f.newHolder) return true; const A = S().accounts.find(a => a.id === f.acc); return !!A && !linked().has(A.id) && !(A.balanceDate && A.balanceDate.slice(0, 10) > (f.meta.periodEnd || f.to)); }

  /** "Criar conta" para um banco que já tem conta no app: usa a existente, a não ser que a pessoa diga que é outra. Extrato sem nada novo nunca cria conta. */
  async function reuse(P) {
    let ch = false; for (const f of P.files) { if (!f.inc || !f.newHolder || f.other) continue;
      const C = S().accounts.filter(a => !a.potOf && a.holder !== 'outro' && (a.holder === 'pj' ? 'pj' : 'pf') === f.newHolder && f.bank && bankOf(a.name) === f.bank && (isSav(a.name) || a.kind === 'poupanca') === !!f.savings); if (!C.length) continue;
      const n = a => S().transactions.filter(t => t.accountId === a.id).length, A = C.slice().sort((x, y) => n(y) - n(x))[0], fresh = f.rows.some(r => r.inc && !r.dup);
      const v = !fresh ? 'use' : await UI.modal('Você já tem esta conta', h('div', null, h('p', null, `"${I.accLabel(S().accounts, A)}" já está no app, com ${n(A)} lançamento(s).`), h('p', { class: 'muted' }, 'Se o extrato é dela, use a que já existe. Criar outra faria a mesma conta aparecer duas vezes.')), [{ label: 'Voltar', value: null }, { label: 'É outra conta', value: 'new' }, { label: 'Usar a que já existe', value: 'use', cls: 'primary' }]);
      if (!v) return false; if (v === 'new') f.other = true; else { f.acc = A.id; f.sure = true; ch = true; } }
    if (ch) compute(P); return true;
  }
  async function apply(P) {
    const on = P.files.filter(f => f.inc && f.acc); await MF.session.snapshot(`Antes de juntar ${on.length} extrato(s)`); let n = 0, nMed = 0; const link = linked(), lim = MF.smart.minAsk();
    MF.app.mutate(`Extratos importados (${on.length})`, st => {
      const news = new Map();
      for (const f of on) {
        const id = 'imp-' + U.uid(); let created = null, A;
        if (f.newHolder) { const nk = [f.newHolder, f.key || f.bank || f.file, f.savings].join('|'); A = news.get(nk); if (!A) { const nm = (f.bank || 'Conta') + (f.savings ? ' poupança' : '') + (f.newHolder === 'pj' ? ' PJ' : ''); let nx = nm, i = 2; while (st.accounts.some(a => a.name === nx)) nx = `${nm} ${i++}`; A = { id: U.uid(), name: nx, kind: 'conta', holder: f.newHolder, balance: 0, ...(f.other ? { otherAcc: true } : {}) }; st.accounts.push(A); news.set(nk, A); created = A.id; } }
        else A = st.accounts.find(a => a.id === f.acc);
        const scope = I.scopeOf(st, A); let k = 0, km = 0;
        for (const r of f.rows) { if (!r.inc || r.dup) continue; let medId = r.kind === 'ja_medicina' ? r.medId : null; if (!f.pj && r.doubt && r.dir === 'entrada' && r.kind === 'receita' && r.amount >= lim) { r.kind = 'neutro'; r.kindNote = 'A confirmar'; }
          if (r.kind === 'medicina' && r.dir === 'entrada') { medId = U.uid(); const m = r.method || I.payMethod(r.desc); st.medEntries.push({ id: medId, date: r.date, gross: r.amount, status: 'recebido', type: MF.engine.baseType(st), ...(m ? { method: m } : {}), ...(f.meta.net || !f.pj ? { feePct: 0 } : {}), ...(U.isNum(r.taxPct) ? { taxPct: r.taxPct } : {}), ...(r.payer ? { payer: true } : {}), source: r.payer ? MF.smart.who(r) || U.clean(r.desc, 60) : U.clean(r.desc, 60), importId: id, prov: 'doc' }); km++; }
          st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: r.amount, dir: r.dir, kind: r.kind, method: 'transferencia', accountId: A.id, category: r.category, scope, extId: r.extId, importId: id, prov: 'doc', ...(r.catOk ? { catOk: true } : {}), ...(r.kindNote ? { kindNote: r.kindNote } : {}), ...(medId ? { medEntryId: medId } : {}), ...(r.doubt ? { ask: true } : {}) }); I.applyPair(st, r, id); k++; }
        MF.pj.movePots(st, A.id, f.rows.filter(r => r.inc && !r.dup));
        const end = f.meta.periodEnd || f.to; let prev = null;
        const KEEP = ['balance', 'balanceDate', 'prov', 'stmtUntil', 'stmtKeys'], old = Object.fromEntries(KEEP.filter(x => x in A).map(x => [x, U.clone(A[x])]));
        prev = { id: A.id, had: Object.keys(old), ...old };
        if (U.isNum(f.meta.closing) && (created || (!link.has(A.id) && !(A.balanceDate && A.balanceDate.slice(0, 10) > end)))) { A.balance = U.r2(f.meta.closing); A.balanceDate = end; A.prov = 'doc'; }
        if (!A.stmtUntil || A.stmtUntil < end) A.stmtUntil = end;
        if (f.key && !(A.stmtKeys || []).includes(f.key)) { for (const o of st.accounts) if (o !== A && (o.stmtKeys || []).includes(f.key)) o.stmtKeys = o.stmtKeys.filter(x => x !== f.key); A.stmtKeys = [...(A.stmtKeys || []), f.key]; }
        (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Extrato', file: f.file, from: f.from, to: end > f.to ? end : f.to, summary: `${A.name}: ${k} lançamentos${km ? MF.w`, ${km} em Medicina` : ''}`, accountPrev: prev, ...(created ? { accountNew: created } : {}) }); n += k; nMed += km;
      }
    });
    UI.toast(`Pronto: ${n} lançamentos de ${on.length} extrato(s)${nMed ? MF.w`, ${nMed} recebimentos novos em Medicina` : ''}. ${on.some(f => f.rows.some(r => r.dup)) ? ` ${U.sum(on, f => f.rows.filter(r => r.dup).length)} já estavam no app e não foram repetidos.` : ''} Para voltar atrás, use Desfazer.`, 'ok', 9000); await MF.same.auto(); await MF.pj.joinCopies(); MF.money.tidy();
  }

  /* --------------------------- lembrete --------------------------- */
  /** Contas que já chegam pelo banco conectado. */
  function linked(s = S()) { const b = s.bank || {}; return new Set(b.enabled === false ? [] : Object.values(b.links || {}).filter(v => v && v.startsWith('account:')).map(v => v.slice(8))); }
  /** Contas que você atualiza por extrato e estão sem extrato há mais tempo que o combinado (3 dias de folga). */
  const stale = (s = S()) => { const L = linked(s), d = (Number(s.settings.stmtEvery) || 30) + 3; return s.accounts.filter(a => a.stmtUntil && !L.has(a.id) && U.daysBetween(a.stmtUntil, U.today()) > d); };
  return { open, run, readFile, readOFX, bankOf, bankByCode, pickAccount, markDups, stale, linked };
})();
