// v1.42: saldos em contas, saldo × extrato e rendas/dívidas × extrato. Dados 100% fictícios.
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


  const at = n => new Date(Date.now() - n * 864e5).toISOString(), B = (n, bb, itau, list, x) => { data = pack([['i1', 'Itaú', [acc('i-cc', 'itau', '1484', itau, [], { updatedAt: at(n) })]], ['i2', 'Banco do Brasil', [acc('bb-cc', 'BANCO DO BRASIL S/A', '3169', bb, list, { updatedAt: at(n), ...(x || {}) })]]]); data.items.forEach(i => { i.lastUpdatedAt = at(n); }); };
  const run = async () => { await st(() => { document.querySelectorAll('.modal footer button:last-child').forEach(b => b.click()); return MF.bank.syncNow(false); }); await p.waitForTimeout(250); }, R = id => st(id => { const s = MF.session.state, a = s.accounts.find(x => x.id === id), r = MF.saldos.recon(s, a); return r ? { ok: r.ok, diff: r.diff, n: r.n } : null; }, id);
  const L0 = [tx(12, 'MERCADO BOM', -100), tx(6, 'PADARIA', -20)]; await reset({ bank: { enabled: true, links, invLinks: {}, loanLinks: {}, lastItems: [] } });
  B(5, 1000, -250, L0); await run(); ok('primeira leitura: guarda o ponto de partida e não inventa resultado', await R('b') === null && await st(() => MF.session.state.accounts[1].balance) === 1000);
  const L1 = [...L0, tx(4, 'FARMACIA', -80), tx(4, 'CREDITO XPTO', 500), tx(5, 'POSTO', -50)]; B(3, 1370, -250, L1); await run(); let a = await st(() => { const x = MF.session.state.accounts[1]; return { ok: x.reconOk === x.reconAt, off: !!x.reconOff }; }); ok('saldo mudou exatamente o que os lançamentos novos somam: confere (mesmo com um deles no dia da leitura anterior)', a.ok && !a.off, JSON.stringify(a));
  const L2 = [...L1, tx(2, 'LOJA', -70)]; B(2, 1100, -250, L2); await run(); let r = await R('b'); ok('falta um lançamento: mostra a diferença exata', r && !r.ok && r.diff === -200, JSON.stringify(r)); ok('…mas na primeira vez é só aviso, sem alarme', await st(() => MF.saldos.status().off.length) === 0);
  B(0, 1100, -250, L2); await run(); ok('se dura até a leitura seguinte, vira ponto para conferir, também na Conferência', await st(() => MF.saldos.status().off.length) === 1 && await st(() => MF.checks.run().some(f => f.id === 'recon')));
  await p.evaluate(() => { MF.uiState.dashMonth = 0; MF.app.go('painel'); }); await p.waitForTimeout(250); const k = p.locator('button.kpi.link', { hasText: 'Saldos em contas' }), kt = await k.innerText(); ok('Painel: total, conta negativa e ponto a conferir no próprio quadro', /850,00/.test(kt) && /1 negativa/.test(kt), kt); await shot('sal-painel');
  await k.click(); await p.waitForSelector('.sd-l'); let t = await p.locator('.sd').innerText(); await st(() => document.querySelectorAll('.toast').forEach(x => x.remove())); await shot('sal-lista'); ok('ao tocar: cada conta com saldo, data e a negativa primeiro', /Itaú/.test(await p.locator('.sd-l li').first().innerText()) && /Conta negativa/.test(t) && /-\s?R\$\s?250,00|R\$\s?-250,00|−/.test(t) && /1\.100,00/.test(t), t.slice(0, 300)); ok('explica a diferença em palavras', /Não fecha/.test(t) && /Falta uma saída de R\$\s200,00/.test(t), t);
  ok('iPhone: cabe na largura', await st(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; }));
  await p.click('.sd button:has-text("Está certo assim")'); await p.waitForTimeout(200); ok('"Está certo assim" encerra o aviso sem mudar o saldo', await st(() => MF.saldos.status().off.length === 0 && MF.session.state.accounts[1].balance === 1100) && /Saldo e extrato fecham/.test(await p.locator('.sd').innerText())); await modalBtn('Fechar');
  // lançamento que faltava, aplicação automática
  await st(() => MF.app.mutate('x', s => { const a = s.accounts[1]; delete a.recon; delete a.reconAt; delete a.reconOff; a.autoMode = 'soma'; })); B(2, 0, -250, L2, { bank: { autoInvested: 1100 } }); await run(); B(1, 0, -250, [...L2, tx(1, 'BB RENDE FACIL', 40), tx(1, 'ALUGUEL EXEMPLO', -40)], { bank: { autoInvested: 1060 } }); await run(); ok('aplicação automática somada ao saldo não atrapalha a conta', await st(() => { const x = MF.session.state.accounts[1]; return x.balance === 1060 && x.reconOk === x.reconAt; }), JSON.stringify(await R('b')));
  B(0, 0, -250, [...L2, tx(1, 'BB RENDE FACIL', 40), tx(1, 'ALUGUEL EXEMPLO', -40)], { bank: { autoInvested: 960 } }); await run(); await st(() => MF.app.mutate('à mão', s => s.transactions.push({ id: 'mao', date: MF.util.today(), desc: 'Saque', amount: 100, dir: 'saida', kind: 'despesa', method: 'dinheiro', accountId: 'b', category: 'outros' }))); r = await R('b'); ok('lançar o que faltava fecha a conta na hora', r && r.ok, JSON.stringify(r));

  // rendas e dívidas do mês (data fixa, para não depender do dia em que o teste roda)
  await reset(); const mo = (o = {}) => st(o => { MF.app.mutate('mês', s => { s.accounts = [{ id: 'b', name: 'Banco do Brasil', kind: 'conta', holder: 'pf', balance: 10 }]; s.paidMarks = {}; s.payslips = [{ id: 'h', comp: '2026-05', payDay: 22, gross: 5000, net: 4000, items: [{ desc: 'V', value: 5000, type: 'R' }, { desc: 'D', value: 1000, type: 'D' }] }]; s.debts = [{ id: 'dv', name: 'Financiamento Modelo', payment: 1500, remaining: 20, nextDue: '2026-05-10', dueDay: 10, active: true }]; s.cardInvoices = [{ id: 'f', cardId: 'c', ym: '2026-05', amount: 900, dueDate: '2026-05-15', status: 'aberta' }];
    const t = (id, date, desc, amount, dir, kind) => ({ id, date, desc, amount, dir, kind, accountId: 'b', method: 'transferencia', category: 'outros' }); s.transactions = [t('1', '2026-05-21', 'PROVENTOS', 4000, 'entrada', 'ja_renda'), t('2', '2026-05-11', 'DEB FINANC', 1500, 'saida', 'despesa'), t('3', '2026-05-28', 'PADARIA', 9, 'saida', 'despesa')].filter(x => !(o.drop || []).includes(x.id)); }); return MF.saldos.month(MF.session.state, '2026-05-28').rows.map(x => x.n + ':' + (x.ok ? 'ok' : x.wait ? 'espera' : x.info ? 'info' : 'falta')); }, o);
  r = await mo(); ok('salário e parcela encontrados no extrato; fatura vencida sem pagamento é apontada', r.join() === 'Salário:ok,Financiamento Modelo:ok,Fatura Itaú Azul Infinite:falta', r.join()); r = await mo({ drop: ['3'] }); ok('o que venceu depois do último extrato espera, não acusa', !r.some(x => /Salário:falta/.test(x)), r.join()); r = await mo({ drop: ['1', '2'] }); ok('salário e parcela que não apareceram são avisados', r.join() === 'Salário:falta,Financiamento Modelo:falta,Fatura Itaú Azul Infinite:falta', r.join());
  r = await st(() => { MF.app.mutate('sócios', s => { const d = s.debts[0]; d.payment = 3000; d.myPct = 50; s.transactions.push({ id: 'z', date: '2026-05-09', desc: 'PARCELA', amount: 3000, dir: 'saida', kind: 'despesa', accountId: 'b', method: 'transferencia', category: 'dividas' }); }); return MF.saldos.month(MF.session.state, '2026-05-28').rows.find(x => /Financiamento/.test(x.n)); }); ok('dívida dividida com sócios: reconhece o pagamento da parcela inteira', r && r.ok, JSON.stringify(r));

  r = await st(() => { MF.app.mutate('avançou', s => { s.debts[0].nextDue = '2026-06-10'; }); const f = () => MF.saldos.month(MF.session.state, '2026-05-28').rows.filter(x => /Financiamento/.test(x.n)).map(x => !!x.ok).join(), a = f(); MF.app.mutate('sem', s => { s.transactions = s.transactions.filter(t => !['2', 'z'].includes(t.id)); }); return a + '|' + f(); }); ok('parcela já avançada para o mês seguinte: mostra o pagamento achado e nunca acusa falta', r === 'true|', r);

  // cursor não some quando a tabela se ajusta
  await p.setViewportSize({ width: 1300, height: 800 }); await p.evaluate(() => { MF.uiState.despTab = 'fixas'; MF.app.go('despesas'); const i = document.querySelector('#main .tbl input.inp'); i.focus(); }); await p.waitForTimeout(300); ok('focar um campo logo ao abrir a tela não perde o cursor', await st(() => document.activeElement.tagName === 'INPUT'));
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes dos saldos passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
