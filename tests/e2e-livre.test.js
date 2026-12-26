// v1.41: livre agora, destino do dinheiro, mês fechado e fatura paga. Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', TOKEN = 'tok'.repeat(15);
const iso = d => d.toISOString().slice(0, 10), addD = n => iso(new Date(Date.now() + n * 864e5));
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match' };
  let data = null, btc = 0.5, eth = 2; const btcCalls = [], ethCalls = [];
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route(API + '/**', route => { const u = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/health') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, ai: true, bank: true }) });
    if (u.pathname === '/v1/eth') { ethCalls.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ eth, used: eth ? 1 : 0, at: new Date().toISOString() }) }); }
    if (u.pathname === '/v1/btc') { btcCalls.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ sat: 1, btc: btc, used: 3, at: new Date().toISOString() }) }); }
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



  const setup = async () => { await reset(); await st(() => MF.app.mutate('x', s => { const U = MF.util, T = U.today(), d = n => U.addDays(T, n), pd = Number(d(12).slice(8, 10)); s.payers = []; s.paidMarks = {};
    s.accounts = [{ id: 'b', name: 'Banco do Brasil', kind: 'conta', holder: 'pf', balance: 8000 }, { id: 'j', name: 'Conta Conjunta', kind: 'conta', holder: 'conj', myPct: 50, balance: 1000 }, { id: 'xp', name: 'XP', kind: 'corretora', holder: 'pf', balance: 5000 }];
    s.expenses = []; s.debts = [{ id: 'dv', name: 'Financiamento Modelo', payment: 1500, remaining: 10, startYM: U.addM(U.ymNow(), -2), endYM: U.addM(U.ymNow(), 10), nextDue: d(5), dueDay: Number(d(5).slice(8, 10)), active: true }]; s.consortia = []; s.cardItems = [{ id: 'it', cardId: 'c', desc: 'Parcela', amount: 333, total: 5, n: 1, ym: U.ymNow() }]; s.assumptions.includeVariableBudget = false; s.payslips = [{ id: 'h', comp: U.ymNow(), payDay: pd, gross: 5000, net: 4000, items: [{ desc: 'Vencimento', value: 5000, type: 'R' }, { desc: 'Descontos', value: 1000, type: 'D' }] }];
    s.cardInvoices = [{ id: 'f', cardId: 'c', ym: U.ymOf(d(4)), amount: 2000, dueDate: d(4), status: 'aberta' }]; s.extraIncomes = []; s.medEntries = []; })); };
  await setup(); const f0 = await st(() => { const s = MF.session.state, f = MF.engine.freeNow(s); return { ...f, due: f.due.map(x => x.label + '=' + x.v) }; });
  ok('livre agora = saldo do banco (com a sua parte da conta conjunta, sem corretora) menos o que vence', f0.bank === 8500 && f0.due.some(x => /Financiamento Modelo=1500/.test(x)) && f0.due.some(x => /Fatura.*=2000/.test(x)) && Math.abs(f0.free - (8500 - f0.dueSum - f0.daily)) < 0.01, JSON.stringify(f0));
  // o caso relatado: marcar recebimentos antigos e deste mês como renda
  await st(() => MF.app.mutate('renda antiga', s => { const U = MF.util, ym = U.addM(U.ymNow(), -1); for (const [id, dt, v] of [['m1', ym + '-10', 9120], ['m2', ym + '-06', 1259], ['m3', U.today(), 6200]]) { s.transactions.push({ id, date: dt, desc: 'Pix recebido de Clinica Modelo Saude Ltda', amount: v, dir: 'entrada', kind: 'terceiro', accountId: 'b', importId: 'x', method: 'transferencia', category: 'outros' }); MF.money.applyAs(s, s.transactions[s.transactions.length - 1], 'liquido'); } }));
  const f1 = await st(() => { const s = MF.session.state, U = MF.util, E = MF.engine; return { free: E.freeNow(s).free, bank: E.balances(s).bank, prev: E.monthCalc(s, U.addM(U.ymNow(), -1)).med.net, cur: E.monthCalc(s, U.ymNow()).med.net }; });
  ok('marcar renda antiga ou deste mês não aumenta o saldo nem o livre agora', f1.free === f0.free && f1.bank === f0.bank, JSON.stringify(f1)); ok('cada valor fica no mês em que caiu', f1.prev === 10379 && f1.cur === 6200, JSON.stringify(f1));
  // fatura paga
  await st(() => MF.app.mutate('paguei a fatura', s => { s.transactions.push({ id: 'pg', date: MF.util.today(), desc: 'PAGAMENTO FATURA', amount: 2000, dir: 'saida', kind: 'pagamento_fatura', accountId: 'b', method: 'transferencia', category: 'outros' }, { id: 'pd', date: MF.util.today(), desc: 'DEB FINANCIAMENTO MODELO', amount: 1500, dir: 'saida', kind: 'despesa', accountId: 'b', method: 'transferencia', category: 'dividas' }); s.accounts[0].balance -= 3500; }));
  const pre = await st(() => MF.engine.freeNow(MF.session.state).due.map(x => x.label)); ok('o que já saiu do banco não é descontado de novo, mesmo antes de marcar como pago', !pre.some(x => /Fatura Ita|Financiamento Modelo/.test(x)) || pre.length < f0.due.length - 1, pre.join());
  await st(() => MF.money.tidy()); const pv = await st(() => { const s = MF.session.state, U = MF.util, ym = s.cardInvoices[0].ym, m = MF.engine.cardMonth(s, s.cards.find(c => c.id === 'c'), ym), L = MF.engine.liquidity(s, U.today(), 10); return { st: s.cardInvoices[0].status, v: m.amount, again: L.events.filter(e => e.key === `card:c:${ym}`).length, free: MF.engine.freeNow(s).free }; });
  ok('fatura paga continua sendo o gasto do mês e não vence outra vez', pv.st === 'paga' && pv.v === 2000 && pv.again === 0, JSON.stringify(pv)); ok('pagar uma conta que já estava prevista não muda o livre agora', Math.abs(pv.free - f0.free) < 0.01, `${f0.free} → ${pv.free}`);
  // telas
  await p.setViewportSize({ width: 393, height: 852 }); await p.evaluate(() => { MF.uiState.dashMonth = 0; MF.app.go('painel'); }); await p.waitForTimeout(300); const t = await p.locator('.stmt').innerText(); ok('Painel: "Livre agora" é o principal e "Resultado do mês" explica que não é saldo', /Livre agora/.test(t) && /até o salário de/.test(t) && /Resultado do mês/.test(t) && !/disponível para investir/.test(t), t.slice(0, 200)); await shot('liv-painel');
  await p.click('text=Ver a conta'); await p.waitForSelector('text=Como chegamos ao livre agora'); const bx = await p.locator('.modal').innerText(); ok('a conta aparece aberta: saldos, vencimentos e o que não foi somado', /Banco do Brasil/.test(bx) && /a sua parte/.test(bx) && /já foi gasto/.test(bx), bx.slice(0, 300)); await shot('liv-conta'); await modalBtn('Fechar');
  await st(() => MF.app.mutate('gastos', s => { const ym = MF.util.addM(MF.util.ymNow(), -1); s.transactions.push({ id: 'g1', date: ym + '-15', desc: 'PAGAMENTO FATURA', amount: 8000, dir: 'saida', kind: 'pagamento_fatura', accountId: 'b', method: 'transferencia', category: 'outros' }, { id: 'g2', date: ym + '-16', desc: 'BB Rende Fácil', amount: 99999, dir: 'saida', kind: 'transferencia', accountId: 'b', method: 'transferencia', category: 'outros' }, { id: 'g3', date: ym + '-17', desc: 'Aplicação CDB', amount: 1000, dir: 'saida', kind: 'investimento', accountId: 'b', method: 'transferencia', category: 'outros' }); }));
  await p.evaluate(() => { MF.uiState.rendasTab = 'entradas'; MF.uiState.incYM = MF.util.addM(MF.util.ymNow(), -1); MF.app.go('rendas'); }); await p.waitForTimeout(300); const fx = await p.locator('[data-anchor="destino"]').innerText(); ok('mês passado: mostra para onde foi e avisa que já fechou; aplicação automática fica fora', /9\.000,00 já saíram/.test(fx) && /Sobraram R\$\s1\.379,00/.test(fx) && /já fechou/.test(fx) && !/99\.999/.test(fx), fx.slice(0, 400)); await p.locator('[data-anchor="destino"]').scrollIntoViewIfNeeded(); await shot('liv-destino');
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do livre agora passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
