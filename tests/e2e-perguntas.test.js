// v1.40: perguntas rápidas com a lista completa, ida e volta, divisão e regra que depende. Dados 100% fictícios.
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


  const base = async () => { await reset(); await st(() => MF.app.mutate('x', s => { s.payers = []; const d = n => MF.util.addDays(MF.util.today(), -n), t = (id, n, amount, dir = 'entrada', o = {}) => s.transactions.push({ id, date: d(n), desc: dir === 'entrada' ? 'Pix recebido de Clinica Modelo Saude Ltda' : 'Pix enviado para Clinica Modelo Saude Ltda', amount, dir, kind: 'terceiro', ask: true, method: 'transferencia', accountId: 'b', importId: 'x', prov: 'banco', category: 'outros', ...o });
    t('a', 2, 6200); t('b', 9, 7600); t('c', 10, 10000); t('e', 40, 9100); t('f', 60, 2500); t('g', 70, 2600); t('h', 80, 2700); t('env', 11, 10000, 'saida', { kind: 'despesa', category: 'compras', ask: undefined }); s.meta.thirdFix = true; })); };
  const open = async () => { p.evaluate(() => MF.smart.ask()).catch(() => {}); await p.waitForSelector('.ask h3'); await p.waitForTimeout(150); }, txt = () => p.locator('.ask').innerText(), opt = l => p.click(`.ask-opt:has-text("${l}")`);
  await base(); await open(); let t1 = await txt(); await shot('per-lista');
  ok('mostra todos os pagamentos, com data e valor', await p.locator('.ask-list li').count() === 7 && ['6.200,00', '7.600,00', '10.000,00', '9.100,00', '2.500,00', '2.600,00', '2.700,00'].every(v => t1.includes(v)), t1.slice(0, 200));
  ok('o valor que foi e voltou vem avisado e desmarcado', /ida e volta/.test(t1) && /6 de 7 marcados/.test(t1) && await p.locator('.ask-list input[value=c]').isChecked() === false);
  ok('iPhone: cabe na largura', await st(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; }));
  await p.locator('.ask-list input[value=b]').uncheck(); ok('o total acompanha os marcados', /23\.100,00/.test(await p.locator('.ask-v').innerText()), await p.locator('.ask-v').innerText()); await opt('já livre de imposto e taxas'); await p.waitForTimeout(250);
  let r = await st(() => { const s = MF.session.state; return { m: s.medEntries.map(e => e.gross).sort((a, b) => a - b).join(), k: ['b', 'c'].map(i => s.transactions.find(t => t.id === i)).map(t => t.kind + !!t.catOk).join(), p: s.payers.map(x => x.as).join() }; }); ok('só os marcados são classificados; a pessoa não vira regra única', r.m === '2500,2600,2700,6200,9100' && r.k === 'terceirofalse,terceirofalse' && r.p === 'varia', JSON.stringify(r));
  t1 = await txt(); ok('os que ficaram de fora são perguntados em seguida', await p.locator('.ask-list li').count() === 2, t1.slice(0, 160)); await opt('dividir o valor'); await p.waitForSelector('text=Quanto disso é renda'); await shot('per-dividir'); await p.locator('.modal input').last().fill('5600'); await modalBtn('Salvar'); await p.waitForTimeout(300);
  r = await st(() => { const s = MF.session.state, t = s.transactions.find(t => t.id === 'b'), e = s.medEntries.find(e => e.id === t.medEntryId); return [e.gross, MF.engine.entryNet(s, e).net, t.amount, t.part].join(); }); ok('pagamento dividido: só a parte da renda conta, e o extrato fica inteiro', r === '5600,5600,7600,5600', r);
  t1 = await txt(); ok('ida e volta: a resposta mais provável vem primeiro', /Mais provável/.test(t1) && /10\.000,00/.test(t1)); await shot('per-volta'); await opt('voltou (não é renda)'); await p.waitForSelector('text=Tudo organizado'); await modalBtn('Fechar');
  ok('a devolução não vira renda', await st(() => { const s = MF.session.state, t = s.transactions.find(t => t.id === 'c'); return t.kind === 'terceiro' && t.catOk && !t.medEntryId && s.medEntries.length === 6; })); ok('…e o que você tinha enviado deixa de contar como gasto', await st(() => MF.session.state.transactions.find(t => t.id === 'env').kind) === 'transferencia');
  await st(() => MF.app.mutate('x', s => { MF.money.setPayer(s, 'Clinica Modelo Saude Ltda', 'bruto'); })); ok('mudar a regra depois não mexe no que foi respondido um a um', await st(() => { const s = MF.session.state; return s.medEntries.length === 6 && s.medEntries.every(e => e.taxPct === 0) && s.transactions.find(t => t.id === 'c').kind === 'terceiro'; }));
  await st(() => MF.app.mutate('x', s => { s.payers[0].as = 'varia'; })); r = await st(() => { const L = [{ id: 'n', date: MF.util.today(), desc: 'Pix recebido de Clinica Modelo Saude Ltda', amount: 4321, dir: 'entrada', extId: 'n1' }]; MF.importer.classify(MF.session.state, L, 'b'); return L[0].kind + L[0].doubt; }); ok('próximo pagamento dessa pessoa: o app pergunta, não adivinha', r === 'terceirotrue', r);

  await base(); await open(); await p.click('text=Desmarcar todos'); await opt('Outra renda'); await p.waitForTimeout(150); ok('sem nenhum marcado, não responde nada', await st(() => MF.session.state.transactions.filter(t => t.ask).length) === 7); await p.click('text=Marcar todos'); await opt('já livre de imposto e taxas'); await p.waitForSelector('text=Tudo organizado'); await modalBtn('Fechar'); ok('todos iguais: uma resposta só, e vira regra', await st(() => MF.session.state.payers[0].as === 'liquido' && MF.session.state.medEntries.length === 7));
  await base(); await open(); await opt('Outra renda'); await p.waitForTimeout(200); await p.click('text=Desfazer a última resposta'); await p.waitForTimeout(250); r = await st(() => [MF.session.state.transactions.filter(t => t.ask).length, (MF.session.state.payers || []).length].join()); ok('desfazer volta a pergunta inteira', r === '7,0' && await p.locator('.ask-list li').count() === 7, r);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes das perguntas passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
