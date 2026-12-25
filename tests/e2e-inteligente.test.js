// v1.35: o app liga as contas, classifica sozinho e pergunta só o essencial. Simula meses completos de quatro pessoas. Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', TOKEN = 'tok'.repeat(15);
const iso = d => d.toISOString().slice(0, 10), addD = n => iso(new Date(Date.now() + n * 864e5));
let seq = 0; const tx = (n, desc, amount, o = {}) => ({ id: 'z' + (++seq), date: addD(-n), desc, amount, type: amount < 0 ? 'DEBIT' : 'CREDIT', status: 'POSTED', ...o });
const card = (n, desc, amount, o = {}) => ({ id: 'z' + (++seq), date: addD(-n), desc, amount, type: 'DEBIT', status: 'POSTED', card: { purchaseDate: addD(-n) }, ...o });
const acc = (id, name, last4, balance, transactions, o = {}) => ({ id, type: 'BANK', name, last4, balance, transactions, ...o });
const cc = (id, name, last4, transactions, o = {}) => ({ id, type: 'CREDIT', name, last4, balance: 0, credit: { limit: 40000 }, bills: [], transactions, ...o });
const pack = items => ({ fetchedAt: new Date().toISOString(), from: addD(-90), items: items.map(([id, institution, accounts, x]) => ({ id, institution, ok: true, status: 'UPDATED', lastUpdatedAt: new Date().toISOString(), accounts, investments: [], loans: [], ...(x || {}) })) });
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match' };
  let data = null;
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route(API + '/**', route => { const u = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/health') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, ai: true, bank: true }) });
    if (u.pathname === '/v1/bank') { return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(data) }); }
    return route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: '{"error":"x"}' }); });
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc0] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc0.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = async t => { await p.locator(`.modal footer button:has-text("${t}")`).last().click(); await p.waitForTimeout(250); };
  const st = (f, a) => p.evaluate(f, a), shot = async n => { if (process.env.SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } };
  await p.setViewportSize({ width: 393, height: 852 });
  const reset = (o = {}) => st(({ tok, o }) => MF.app.mutate('cenário', s => { s.settings.server.token = tok; s.profile = { ...(s.profile || {}), name: 'Pessoa Exemplo Silva', companies: ['Empresa Modelo Ltda'] }; Object.assign(s, { transactions: [], medEntries: [], cardInvoices: [], cardItems: [], extraIncomes: [], payslips: [], imports: [], debts: [], consortia: [], investments: [], expenses: [{ id: 'ex1', name: 'Aluguel', category: 'moradia', amount: 2500, dueDay: 5, scope: 'pessoal', active: true }, { id: 'ex2', name: 'Escola Girassol', category: 'educacao', amount: 1800, dueDay: 10, scope: 'pessoal', active: true }], accounts: [{ id: 'a', name: 'Itaú', kind: 'conta', holder: 'pf', balance: 1 }, { id: 'b', name: 'Banco do Brasil', kind: 'conta', holder: 'pf', balance: 1 }], cards: [{ id: 'c', name: 'Itaú Azul Infinite', limit: 40000 }], bank: { enabled: true, auto: true, links: {}, invLinks: {}, loanLinks: {}, lastItems: [] } }, o); }), { tok: TOKEN, o });
  const sync = async () => { p.evaluate(() => MF.bank.syncNow(true)).catch(() => {}); };
  const links = { 'i-cc': 'account:a', 'bb-cc': 'account:b' };

  // 1) o caso real: LATAM ligado no lugar do Azul, com o Azul em "Ignorar"
  const azulTx = [card(9, 'MERCADO BOM', 210), card(3, 'POSTO SOL', 180)];
  data = pack([['i1', 'Itaú', [acc('i-cc', 'itau', '1484', 5.08, [tx(2, 'PIX TRANSF MARIA', -30)]), cc('latam', 'LATAM PASS ITAU MASTERCARD BLACK', '4434', []), cc('azul', 'AZUL ITAU VISA INFINITE', '9153', azulTx, { bills: [{ id: 'bz', dueDate: addD(-5), closeDate: addD(-12), total: 390 }] })]], ['i2', 'Banco do Brasil', [acc('bb-cc', 'BANCO DO BRASIL S/A', '3169', 900, [tx(1, 'Padaria', -12)]), acc('bb-0', 'BANCO DO BRASIL S/A', '3161', 0, [])]], ['i3', 'Sicoob', [acc('sic', 'Conta Corrente', '8125', 20, [])]]]);
  await reset({ bank: { enabled: true, links: { ...links, latam: 'card:c', azul: 'ignore' }, invLinks: {}, loanLinks: {}, lastItems: [] }, cardInvoices: [{ id: 'v1', cardId: 'c', ym: addD(-5).slice(0, 7), amount: 0, status: 'aberta', prov: 'banco', src: 'latam', dueDate: addD(-5) }] });
  await sync(); await p.waitForSelector('text=Também corrigi'); await shot('int-corrigi'); const r1 = await st(() => { const s = MF.session.state; return { L: s.bank.links, inv: s.cardInvoices.map(v => [v.amount, v.src]), n: s.transactions.filter(t => t.cardId === 'c').length, q: MF.smart.questions().length }; });
  ok('troca o LATAM pelo Azul, com a fatura e as compras certas', !r1.L.latam && r1.L.azul === 'card:c' && r1.inv.some(v => v[0] === 390) && !r1.inv.some(v => v[1] === 'latam') && r1.n === 2, JSON.stringify(r1));
  ok('cartão, conta zerada e conta parada ficam de fora sem perguntar', r1.q === 0 && !r1.L.sic && !r1.L['bb-0'], String(r1.q)); await modalBtn('Fechar');
  p.evaluate(() => MF.bank.link()).catch(() => {}); await p.waitForSelector('text=Seus bancos no app'); await p.evaluate(() => document.querySelectorAll('.bk-line details').forEach(d => { d.open = false; })); const scr = await p.locator('.bk').innerText();
  ok('tela dos bancos em português claro: o que é, saldo e para onde vai', /Conta, final 1484/.test(scr) && /✓ Entra em “Itaú”/.test(scr) && /Azul Itau Visa Infinite, final 9153[\s\S]*Entra em “Itaú Azul Infinite”/.test(scr) && /Sem uso: Cartão Latam/.test(scr) && !/Ignorar|Vincul/.test(scr), scr.slice(0, 500)); await shot('int-bancos');
  ok('iPhone: a tela dos bancos cabe na largura', await st(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; })); await modalBtn('Cancelar');

  // 2) meses completos de quatro pessoas: cada lançamento tem o resultado esperado
  const X = (t, kind, cat) => { t.exp = kind + (cat ? ':' + cat : ''); return t; };
  const people = {
    'médico com empresa': [X(tx(1, 'BB Rende Fácil', 4000), 'transferencia'), X(tx(2, 'BB Rende Fácil RENDE FACIL', -8000), 'transferencia'), X(tx(3, 'Pix - Recebido 01/12 10:00 [removido] EMPRESA MODELO LTDA', 12000), 'lucro'), X(tx(3, 'Pix - Enviado 01/12 11:00 PESSOA EXEMPLO SILVA', -5000), 'transferencia'), X(tx(4, 'Pagamento de fatura', -390), 'pagamento_fatura'), X(tx(5, 'ALUGUEL IMOB CENTRAL', -2500), 'despesa', 'moradia'), X(tx(6, 'BOLETO ESCOLA GIRASSOL', -1800), 'despesa', 'educacao'), X(tx(6, 'DIVIDENDOS EXMP3', 80), 'receita'), X(tx(7, 'OPERAÇÕES EM BOLSA NOTA Nº 9', 9000), 'investimento'), X(tx(8, 'DROGARIA VIDA', -90), 'despesa', 'saude'), X(tx(9, 'Compra com cartao SUSHI YAMA', -140, { category: 'Eating out' }), 'despesa', 'lazer'), X(tx(10, 'TAR PACOTE SERV', -45, { category: 'Account fees' }), 'despesa', 'outros'), X(tx(11, 'Pix - Enviado 02/12 09:00 CARLOS DESCONHECIDO', -700), '?'), X(tx(12, 'Pix - Enviado 03/12 09:00 ANA PEQUENA', -20), 'despesa'), X(tx(13, 'CREDITO DESCONHECIDO', 3000), '?')],
    'servidora': [X(tx(1, 'PROVENTOS TED', 9000, { category: 'Salary' }), 'receita'), X(tx(2, 'CIA ENERGIA', -260, { category: 'Electricity' }), 'despesa', 'contas'), X(tx(3, 'SUPERMERCADO UNIAO', -640), 'despesa', 'mercado'), X(tx(4, 'PIX ENVIADO PESSOA EXEMPLO SILVA', -1000), 'transferencia'), X(tx(5, 'TED ENVIADA 0001', -2000, { category: 'Same person transfer - TED' }), 'transferencia'), X(tx(6, 'APLICACAO CDB', -1500), 'investimento'), X(tx(7, 'POSTO ALVORADA', -210), 'despesa', 'transporte'), X(tx(8, 'ACADEMIA CORPO', -130, { category: 'Gyms and fitness centers' }), 'despesa', 'saude'), X(tx(9, 'PIX QRS LOJA MODA', -320, { category: 'Clothing' }), 'despesa', 'vestuario'), X(tx(10, 'RESGATE CDB', 1510), 'investimento')],
    'motorista': [X(tx(1, 'PIX RECEBIDO APP CORRIDAS LTDA', 650), '?'), X(tx(8, 'PIX RECEBIDO APP CORRIDAS LTDA', 720), '?'), X(tx(15, 'PIX RECEBIDO APP CORRIDAS LTDA', 610), '?'), X(tx(2, 'POSTO ALVORADA', -180), 'despesa', 'transporte'), X(tx(3, 'POSTO ALVORADA', -190), 'despesa', 'transporte'), X(tx(4, 'SEGURO AUTO MODELO', -240), 'despesa', 'transporte'), X(tx(5, 'OFICINA DO ZE', -480, { category: 'Vehicle maintenance' }), 'despesa', 'transporte'), X(tx(6, 'NETFLIX', -55), 'despesa', 'assinaturas')],
    'casal com autônoma': [X(tx(1, 'PIX RECEBIDO CLIENTE BEATRIZ LIMA', 400), '?'), X(tx(2, 'PIX RECEBIDO CLIENTE BEATRIZ LIMA', 400), '?'), X(tx(3, 'PIX ENVIADO FAXINA DONA ROSA', -200), '?'), X(tx(10, 'PIX ENVIADO FAXINA DONA ROSA', -200), '?'), X(tx(4, 'PET SHOP FOFO', -150), 'despesa', 'pets'), X(tx(5, 'RESTAURANTE DO PORTO', -160), 'despesa', 'lazer'), X(tx(6, 'PIX DEVOLVIDO RESTAURANTE DO PORTO', 160), 'estorno'), X(tx(7, 'SAQUE 24H', -100), 'despesa')] };
  let tot = 0, wrong = [], asked = 0;
  for (const [who, list] of Object.entries(people)) {
    data = pack([['i1', 'Itaú', [acc('i-cc', 'itau', '1484', 100, [])]], ['i2', 'Banco do Brasil', [acc('bb-cc', 'BANCO DO BRASIL S/A', '3169', 900, list)]]]); await reset({ bank: { enabled: true, links, invLinks: {}, loanLinks: {}, lastItems: [] } });
    const R = await st(async d => { await MF.smart.importAll(d); const s = MF.session.state; return { t: s.transactions.map(t => [t.extId.slice(11), t.kind, t.category, !!t.ask]), q: MF.smart.questions().map(q => MF.smart.phrase(q.list[0]) + ' ×' + q.list.length) }; }, data);
    const m = new Map(R.t.map(t => [t[0], t])); for (const t of list) { tot++; const r = m.get(t.id); if (!r) { wrong.push(who + ': faltou ' + t.desc); continue; } const [k, c] = t.exp.split(':'); if (k === '?' ? !r[3] : r[1] !== k || (c && r[2] !== c)) wrong.push(`${who}: ${t.desc} → ${r[1]}:${r[2]}${r[3] ? ' (pergunta)' : ''}`); }
    asked += R.q.length; console.log(`   ${who}: ${list.length} lançamentos, ${R.q.length} pergunta(s): ${R.q.join(' | ')}`);
    if (R.q.length > 3) wrong.push(who + ': perguntas demais');
  }
  ok(`${tot} lançamentos de quatro pessoas: todos com o resultado esperado`, !wrong.length, wrong.join(' ‖ ')); ok('no máximo 3 perguntas por pessoa', asked <= 7, String(asked));

  // 3) responder: explicação, uma resposta para os iguais, de antes e de depois
  data = pack([['i1', 'Itaú', [acc('i-cc', 'itau', '1484', 100, [])]], ['i2', 'Banco do Brasil', [acc('bb-cc', 'BANCO DO BRASIL S/A', '3169', 900, [tx(1, 'Pix - Enviado 02/12 09:00 CARLOS DESCONHECIDO DE SOUZ', -700), tx(12, 'PIX ENVIADO CARLOS DESCONHECIDO', -300), tx(2, 'CREDITO XPTO', 3000), tx(3, 'Pix enviado ANA PEQUENA', -20)])]]]); await reset({ bank: { enabled: true, links, invLinks: {}, loanLinks: {}, lastItems: [] } });
  await sync(); await p.waitForSelector('text=Só preciso de você em 2 perguntas'); await shot('int-resumo'); ok('antes da resposta, a entrada desconhecida não soma na renda', await st(() => MF.engine.bankIncome(MF.session.state, MF.util.ymNow())) === 0); await modalBtn('Responder'); await p.waitForSelector('.ask h3');
  await p.click('.ask-opt:has-text("Outra renda")'); await p.waitForTimeout(250); const q2 = await p.locator('.ask').innerText(); await shot('int-pergunta');
  ok('a pergunta explica quem, quando, de onde saiu e quanto', /Pix que você enviou para Carlos Desconhecido/.test(q2) && /1\.000,00/.test(q2) && /2 vezes/.test(q2) && /Banco do Brasil/.test(q2) && /primeira vez/.test(q2), q2.slice(0, 300));
  ok('iPhone: a pergunta cabe na largura e os botões têm tamanho de toque', await st(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1 && [...document.querySelectorAll('.ask-opt')].every(b => b.offsetHeight >= 40); }));
  await p.click('.ask-opt.chip:has-text("Casa e funcionários")'); await p.waitForSelector('text=Tudo organizado'); await modalBtn('Fechar'); await p.waitForTimeout(300);
  const a1 = await st(() => { const s = MF.session.state; return [s.transactions.filter(t => /CARLOS/.test(t.desc)).map(t => t.category + t.catOk).join(), MF.smart.questions().length, s.transactions.find(t => /XPTO/.test(t.desc)).kind].join('|'); }); ok('uma resposta vale para os dois Pix da mesma pessoa', a1 === 'casatrue,casatrue|0|receita', a1);
  data.items[1].accounts[0].transactions.push(tx(0, 'Pix - Enviado 24/12 08:12 CARLOS DESCONHECIDO DE SOUZA', -650)); await sync(); await p.waitForSelector('text=/Bancos em dia/'); await p.waitForTimeout(400);
  const a2 = await st(() => { const s = MF.session.state, t = s.transactions.find(t => t.amount === 650); return [t.category, !!t.ask, MF.smart.questions().length, s.transactions.length].join(); }); ok('o próximo Pix para ele já entra certo, sem perguntar e sem repetir nada', a2 === 'casa,false,0,5', a2);

  // 4) conta nova com movimento vira uma pergunta simples
  data.items.push({ id: 'i9', institution: 'Banco Novo', ok: true, accounts: [acc('nova', 'Conta Corrente', '7777', 800, [tx(1, 'MERCADO BOM', -60)])], investments: [{ id: 'v9', name: 'CDB Exemplo', type: 'FIXED_INCOME', balance: 5000 }], loans: [] }); await sync(); await p.waitForSelector('text=Só preciso de você em 2 perguntas'); await modalBtn('Responder'); await p.waitForSelector('text=Banco Novo: Conta Corrente, final 7777 é sua?'); await shot('int-conta'); await p.click('.ask-opt:has-text("É só minha")'); await p.waitForSelector('text=Banco Novo: um investimento'); await p.click('.ask-opt:has-text("Adicionar ao meu patrimônio")'); await p.waitForSelector('text=Tudo organizado'); await modalBtn('Fechar'); await p.waitForTimeout(500);
  const n1 = await st(() => { const s = MF.session.state, x = s.accounts.find(a => /Banco Novo/.test(a.name)); return [x.balance, s.transactions.filter(t => t.accountId === x.id).length, s.investments.length, MF.smart.questions().length].join(); }); ok('conta e investimento entram com saldo e lançamentos, sem outra tela', n1 === '800,1,1,0', n1);

  // 5) vários extratos juntos: só pergunta o que pesa
  const cf = await st(() => { const d = MF.util.today(), S = MF.session.state, rows = [['PIX ENVIADO FULANO GRANDE', -900], ['PIX ENVIADO BELTRANO MINI', -15], ['LOJINHA QUALQUER', -22]].map(([desc, a], i) => ({ id: 'r' + i, date: d, desc, amount: Math.abs(a), dir: 'saida', extId: 'q' + i })); MF.importer.classify(S, rows, 'a'); return rows.map(r => r.doubt).join(); }); ok('extrato: as dúvidas continuam marcadas para o app decidir o que vale perguntar', cf === 'true,true,true', cf);

  // 6) sincronização: só pergunta quando duas pessoas/aparelhos mexeram de verdade
  const df = await st(() => { const mk = (since, L) => ({ settings: { sync: { lastSyncAt: since } }, audit: L.map(([ts, desc, a]) => ({ ts, desc, ...(a ? { a: 1 } : {}) })) }), f = MF.app.syncDiff; const a = f(mk('2', [['1', 'velho'], ['3', 'Bancos: saldos e valores atualizados'], ['4', 'x', 1]]), mk('', [['3', 'Despesa fixa criada: Aluguel']])); return [a.here.length, a.there.length].join(); }); ok('ajuste automático não conta como mudança sua', df === '0,1', df);
  const ca = await st(() => { const m = MF.session.state.meta, c = m.contentAt; MF.app.mutate('auto', () => { }, { auto: true }); const same = m.contentAt === c; return same; }); ok('mudança automática não marca o aparelho como alterado', ca);
  // Painel
  await p.evaluate(() => { MF.app.mutate('x', s => { s.transactions.push({ id: 'pp', date: MF.util.today(), desc: 'PIX ENVIADO ZE NOVO', amount: 5000, dir: 'saida', kind: 'despesa', accountId: 'a', category: 'compras', ask: true }); }); MF.app.go('painel'); }); await p.waitForSelector('[data-ask]'); await shot('int-painel'); ok('Painel mostra "1 pergunta rápida" e não a lista de pendências', /1 pergunta rápida/.test(await p.locator('main').innerText()) && !/dados pendentes/.test(await p.locator('main').innerText()));
  await p.click('[data-ask]'); await p.click('.ask-opt.quiet'); await p.waitForSelector('text=Por enquanto é isso'); await modalBtn('Fechar'); ok('"Não sei agora" guarda a pergunta', await st(() => MF.smart.questions().length) === 1);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes da organização automática passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
