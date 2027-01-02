// Open Finance (piloto): vínculos, atualização automática (saldos, investimentos, faturas fechadas, empréstimos)
// e lançamentos novos para conferir — sem duplicar o que já veio por PDF. Servidor SIMULADO, dados fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', TOKEN = 'tok'.repeat(15);
const iso = d => d.toISOString().slice(0, 10), addD = n => iso(new Date(Date.now() + n * 864e5));
const ymOf = s => s.slice(0, 7);
const closedDue = addD(-10), closedClose = addD(-20), openDue = addD(25), openClose = addD(15);
const bankData = () => ({ fetchedAt: new Date().toISOString(), from: addD(-90), items: [
  { id: 'item-1', institution: 'Banco Exemplo', ok: true, status: 'UPDATED', lastUpdatedAt: new Date().toISOString(), accounts: [
    { id: 'acc-1', type: 'BANK', name: 'Conta Corrente', last4: '1234', balance: 12345.67, transactions: [
      { id: 'tx-1', date: addD(-3), desc: 'PIX RECEBIDO EXEMPLO', amount: 500, type: 'CREDIT', status: 'POSTED' },
      { id: 'tx-2', date: addD(-2), desc: 'PADARIA EXEMPLO', amount: -35.5, type: 'DEBIT', status: 'POSTED' },
      { id: 'tx-3', date: addD(-1), desc: 'PENDENTE', amount: -10, type: 'DEBIT', status: 'PENDING' }] },
    { id: 'acc-2', type: 'CREDIT', name: 'Cartão Platinum', last4: '9876', balance: 900, credit: { limit: 10000, available: 9100, closeDate: openClose, dueDate: openDue },
      bills: [{ id: 'bill-closed', dueDate: closedDue, closeDate: closedClose, total: 700 }, { id: 'bill-open', dueDate: openDue, closeDate: openClose, total: 200 }],
      transactions: [
        { id: 'ct-1', date: addD(-25), desc: 'MERCADO DUPLICADO', amount: 120, type: 'DEBIT', status: 'POSTED', card: { purchaseDate: addD(-25), billId: 'bill-closed' } },
        { id: 'ct-2', date: addD(-22), desc: 'LOJA PARCELADA 1/3', amount: 300, type: 'DEBIT', status: 'POSTED', card: { purchaseDate: addD(-22), k: 1, N: 3, billId: 'bill-closed' } },
        { id: 'ct-3', date: addD(-5), desc: 'POSTO EXEMPLO', amount: 200, type: 'DEBIT', status: 'POSTED', card: { purchaseDate: addD(-5), billId: 'bill-open' } }] }],
    investments: [{ id: 'iv-1', type: 'FIXED_INCOME', subtype: 'CDB', name: 'Renda fixa', balance: 21000.5, amount: 20000 }],
    loans: [{ id: 'ln-1', product: 'CONSIGNADO', contractLast4: '4321', outstanding: 9876.54, total: 60, paid: 50 }] },
  { id: 'item-2', label: 'Outro Banco', institution: 'Outro Banco', ok: false, error: 'Não foi possível buscar este banco agora.' }] });
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match' };
  let bankCalls = 0, data = bankData();
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route(API + '/**', route => { const u = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/health') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, ai: true, bank: true }) });
    if (u.pathname === '/v1/bank') { bankCalls++; return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(data) }); }
    return route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: '{"error":"x"}' }); });
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc0] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc0.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = async t => { await p.locator(`.modal footer button:has-text("${t}")`).last().click(); await p.waitForTimeout(250); };
  // aparelho pareado + uma compra que já veio pelo PDF da fatura (mesma data e valor, outra descrição)
  await p.evaluate(({ tok, d }) => MF.app.mutate('teste', st => { st.bank.autoImport = false; st.settings.server.token = tok; /* conferência um por um, opcional */ st.settings.server.deviceName = 'teste';
    st.transactions.push({ id: 'pdf1', date: d, desc: 'MERCADO DO PDF', amount: 120, dir: 'saida', kind: 'despesa', method: 'cartao', cardId: 'c1', category: 'mercado', scope: 'pessoal', extId: 'itau:x', prov: 'doc' });
    st.debts.find(x => x.id === 'cons1').contractRef = '•••4321'; }), { tok: TOKEN, d: addD(-25) });
  ok('sem banco conectado, o botão de banco não aparece no topo', !(await p.locator('#bank-btn').isVisible()));
  await p.evaluate(() => MF.app.go('config')); await p.waitForSelector('text=Bancos — Open Finance (piloto)');
  ok('cartão "Bancos" aparece para aparelho pareado', await p.locator('button:has-text("Buscar dos bancos agora")').count() === 1);
  await p.click('button:has-text("Buscar dos bancos agora")'); await p.waitForSelector('text=Seus bancos no app');
  ok('1ª busca: pede para vincular cada conta, cartão, investimento e empréstimo', await p.locator('.modal label.fld').count() === 4, String(await p.locator('.modal label.fld').count()));
  const pick = async (txt, val) => { await p.locator('.modal label.fld', { hasText: txt }).locator('select').selectOption(val); };
  const sels = await p.evaluate(() => [...document.querySelectorAll('.modal label.fld')].map(l => [l.querySelector('span').textContent, l.querySelector('select').value]));
  ok('sugestões: investimento "Renda fixa" existente e empréstimo pelo final do contrato', sels.find(s => /Renda fixa/.test(s[0]))[1] === 'inv:inv1' && sels.find(s => /CONSIGNADO/.test(s[0]))[1] === 'debt:cons1', JSON.stringify(sels));
  await pick('Cartão Platinum', 'card:c1'); await pick('Conta Corrente', 'account:a1');
  await modalBtn('Está certo');
  // resumo antes de conferir: grupos e o que já estava no app
  await p.waitForSelector('text=/grupos? para conferir/');
  ok('resumo: mostra quantos grupos há e quantos já estavam no app', await p.locator('.modal', { hasText: 'já estavam no app' }).count() === 1);
  await modalBtn('Conferir');
  // lançamentos novos: conta (2, sem o pendente) e cartão (fatura fechada e aberta)
  await p.waitForSelector('text=1 de 3');
  ok('lançamentos da conta: 2 novos (o pendente fica de fora)', await p.locator('.modal tbody tr:not(.more)').count() === 2, String(await p.locator('.modal tbody tr:not(.more)').count()));
  await modalBtn('Importar');
  await p.waitForSelector('text=Importar fatura do cartão');
  ok('compra que já veio pelo PDF (outra descrição, mesma data/valor) nem aparece para conferir', await p.locator('.modal tbody tr:not(.more)', { hasText: 'MERCADO DUPLICADO' }).count() === 0 && await p.locator('.modal tbody tr:not(.more)', { hasText: 'LOJA PARCELADA' }).count() === 1);
  await modalBtn('Importar');
  await p.waitForSelector('text=Importar fatura do cartão'); await modalBtn('Importar');
  await p.waitForTimeout(600);
  const st = await p.evaluate(() => { const s = MF.session.state; return {
    acc: s.accounts.find(a => a.id === 'a1'), inv: s.investments.find(x => x.id === 'inv1'), debt: s.debts.find(x => x.id === 'cons1'),
    invs: s.cardInvoices.filter(v => v.cardId === 'c1').map(v => [v.ym, v.amount, v.prov]),
    tx: s.transactions.filter(t => /PIX RECEBIDO EXEMPLO|PADARIA EXEMPLO|LOJA PARCELADA|POSTO EXEMPLO|MERCADO DUPLICADO/.test(t.desc)).map(t => t.desc),
    fut: s.cardItems.filter(c => /LOJA PARCELADA/.test(c.desc)).length, bank: s.bank }; });
  ok('saldo da conta atualizado sozinho (R$ 12.345,67, origem banco)', st.acc.balance === 12345.67 && st.acc.prov === 'banco', JSON.stringify(st.acc));
  ok('investimento atualizado sozinho (R$ 21.000,50)', st.inv.value === 21000.5 && st.inv.prov === 'banco');
  ok('empréstimo: saldo devedor e parcelas restantes (60 − 50 = 10)', st.debt.balance === 9876.54 && st.debt.remaining === 10, JSON.stringify(st.debt));
  ok('fatura FECHADA registrada com o total do banco (R$ 700); a aberta não', st.invs.some(v => v[0] === ymOf(closedDue) && v[1] === 700 && v[2] === 'banco') && !st.invs.some(v => v[0] === ymOf(closedDue) && v[1] !== 700) && !st.invs.some(v => v[0] === ymOf(openDue) && v[1] === 200 && v[2] === 'banco'), JSON.stringify(st.invs));
  ok('lançamentos importados: PIX, padaria, compra parcelada e posto — sem a compra repetida', st.tx.length === 4 && !st.tx.includes('MERCADO DUPLICADO'), JSON.stringify(st.tx));
  ok('compra parcelada 1/3 gera as parcelas futuras', st.fut === 1);
  ok('banco com erro aparece com aviso, sem travar os outros', (st.bank.lastItems || []).some(x => !x.ok && x.institution === 'Outro Banco'));
  await p.evaluate(() => MF.app.go('config')); await p.waitForSelector('text=Última busca');
  ok('cartão mostra a última busca e o status de cada banco', await p.locator('text=⚠ Outro Banco').count() === 1);
  // 2ª busca: nada novo → não repete nada
  const n0 = await p.evaluate(() => MF.session.state.transactions.length);
  await p.evaluate(() => MF.app.go('painel')); await p.setViewportSize({ width: 393, height: 852 }); await p.waitForTimeout(300);
  ok('com banco conectado, o botão aparece no topo em qualquer tela', await p.locator('#bank-btn').isVisible());
  ok('iPhone: o topo cabe e o título não é cortado', await p.evaluate(() => { const t = document.querySelector('.top'), h = document.getElementById('page-title'); return t.scrollWidth <= innerWidth && h.scrollWidth <= h.clientWidth + 1; }), await p.locator('#page-title').textContent());
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/topo.png' });
  const cb = bankCalls; await p.click('#bank-btn'); await p.waitForSelector('text=/Nenhum lançamento novo/');
  ok('um toque no botão busca os bancos', bankCalls === cb + 1); await p.setViewportSize({ width: 1300, height: 900 });
  ok('2ª busca: nenhum lançamento repetido', await p.evaluate(n => MF.session.state.transactions.length === n, n0));
  // diagnóstico
  await p.evaluate(() => MF.app.go('config'));
  await p.click('button:has-text("Ver dados recebidos")'); await p.waitForSelector('text=Dados recebidos dos bancos');
  ok('"Ver dados recebidos" lista conta, cartão, investimento, empréstimo e o erro', await p.locator('.modal tbody tr:not(.more)').count() === 5);
  await modalBtn('Fechar');
  // automático: não busca de novo no mesmo dia; busca se a última foi há mais de 20 h
  const c0 = bankCalls; await p.evaluate(() => MF.bank.start()); await p.waitForTimeout(5000);
  ok('ao abrir de novo no mesmo dia: não busca de novo', bankCalls === c0);
  data.items[0].accounts[0].balance = 13000; data.items[0].accounts[0].transactions = [];
  await p.evaluate(() => MF.app.mutate('teste', st => { st.bank.lastSyncAt = new Date(Date.now() - 21 * 3600e3).toISOString(); }));
  await p.evaluate(() => MF.bank.start()); await p.waitForFunction(() => MF.session.state.accounts.find(a => a.id === 'a1').balance === 13000, null, { timeout: 15000 });
  ok('no dia seguinte: busca sozinha e atualiza o saldo, sem pedir nada', bankCalls === c0 + 1);
  ok('nenhum dado pessoal fictício foi parar no cofre', await p.evaluate(() => !/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(JSON.stringify(MF.session.state))));
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes dos bancos passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
