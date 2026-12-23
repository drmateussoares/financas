// Cotações automáticas (B3/brapi, CoinGecko), indicadores do Banco Central, relatórios e dívidas.
// Os serviços externos são SIMULADOS aqui (page.route) — valores fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); const errs = []; const calls = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await p.route('https://brapi.dev/**', route => { const u = new URL(route.request().url()); calls.push(u.pathname + u.search); const t = u.pathname.split('/').pop();
    if (!u.searchParams.get('token') && !['PETR4', 'VALE3', 'MGLU3', 'ITUB4'].includes(t)) return json(route, { error: true, message: 'token' }, 401);
    return json(route, { results: [{ symbol: t, regularMarketPrice: t === 'ITUB4' ? 40.5 : 15.25, regularMarketTime: '2026-12-16T21:00:00.000Z' }] }); });
  await p.route('https://api.bcb.gov.br/**', route => { const u = route.request().url(); const v = /13522/.test(u) ? '4,46' : /4389/.test(u) ? '14,90' : '15,00'; return json(route, [{ data: '01/11/2026', valor: v }]); });
  await p.route('https://api.coingecko.com/**', route => json(route, { bitcoin: { brl: 500000, usd: 90000 } }));
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  await p.evaluate(() => MF.app.mutate('dados de teste', st => { st.investments.push({ id: 'it4', ticker: 'ITUB4', name: 'ITUB4', cls: 'rv_br', qty: 10, price: 30, value: 300 }); st.crypto = [{ id: 'c1', symbol: 'BTC', cgId: 'bitcoin', qty: 0.01 }]; }));
  // automático ao entrar (agenda roda ~4s depois)
  await p.waitForFunction(() => (MF.session.state.settings.macro || {}).ipca12 === 4.46 && (MF.session.state.crypto[0] || {}).priceBRL, null, { timeout: 15000 }).catch(() => {});
  const st1 = await p.evaluate(() => { const s = MF.session.state; return { A: s.assumptions, mac: s.settings.macro, it: s.investments.find(x => x.ticker === 'ITUB4'), aa: s.investments.find(x => x.ticker === 'AAAA3'), btc: s.crypto[0], audit: s.audit.filter(a => /Cotações|Indicadores/.test(a.desc)).length }; });
  ok('Banco Central: IPCA 12m 4,46%, CDI 14,90%, Selic 15%', st1.mac && st1.mac.ipca12 === 4.46 && st1.mac.cdi === 14.9 && st1.mac.selic === 15, JSON.stringify(st1.mac));
  ok('premissas automáticas: inflação = IPCA, caixa = CDI', st1.A.inflationPct === 4.46 && st1.A.cashReturnPct === 14.9, JSON.stringify([st1.A.inflationPct, st1.A.cashReturnPct]));
  ok('sem token: só a ação de teste (ITUB4) é atualizada; AAAA3 mantém o preço', st1.it.price === 40.5 && st1.it.value === 405 && st1.aa.price === 12, JSON.stringify([st1.it, st1.aa]));
  ok('cripto atualizada sozinha (BTC R$ 500.000)', st1.btc.priceBRL === 500000);
  ok('atualizações automáticas não poluem o histórico de alterações', st1.audit === 0, String(st1.audit));
  // rendimento esperado da carteira
  await p.evaluate(() => MF.app.go('projecoes')); await p.waitForSelector('text=Indicadores do Brasil');
  const rv = p.locator('label.fld:has(span:text-is("Rendimento esperado da renda variável (% a.a.)")) input'); await rv.fill('10'); await rv.press('Tab'); await p.waitForTimeout(300);
  const er = await p.evaluate(() => [MF.session.state.assumptions.investReturnPct, MF.market.expectedReturn(MF.session.state)]);
  // carteira: 20.000 em RF (CDI 14,9) + 1.200 + 405 em RV (10) → (20000×14,9 + 1605×10) ÷ 21605
  const exp = Math.round((20000 * 14.9 + 1605 * 10) / 21605 * 100) / 100;
  ok(`rendimento da carteira = média ponderada (${exp}% a.a.)`, Math.abs(er[0] - exp) < 0.02, JSON.stringify(er));
  // definir à mão desliga o automático; "voltar ao automático" religa
  const inf = p.locator('label.fld:has(span:text-is("Inflação anual (%)")) input'); await inf.fill('5'); await inf.press('Tab'); await p.waitForTimeout(250);
  ok('inflação digitada à mão fica fixa', await p.evaluate(() => MF.session.state.assumptions.inflationPct === 5 && MF.session.state.assumptions.inflationAuto === false));
  await p.click('a:has-text("voltar ao automático")'); await p.waitForTimeout(250);
  ok('voltar ao automático usa o IPCA de novo', await p.evaluate(() => MF.session.state.assumptions.inflationPct === 4.46));
  // com token: todos os ativos da B3
  await p.evaluate(() => MF.app.go('investimentos')); await p.waitForSelector('text=Cotações automáticas da bolsa');
  const tk = p.locator('label.fld:has(span:text-is("Token gratuito da brapi.dev")) input'); await tk.fill('tok-ficticio-1234'); await tk.press('Tab'); await p.waitForTimeout(250);
  await p.click('button:has-text("Atualizar agora")'); await p.waitForTimeout(600);
  ok('com token: AAAA3 atualizada (15,25 × 100 = 1.525)', await p.evaluate(() => { const x = MF.session.state.investments.find(q => q.ticker === 'AAAA3'); return x.price === 15.25 && x.value === 1525; }));
  ok('token aparece mascarado na tela', (await tk.inputValue()).startsWith('••') && !(await p.content()).includes('tok-ficticio-1234'));
  ok('só o código do ativo vai na consulta', calls.every(c => /^\/api\/quote\/[A-Z0-9]+(\?token=.*)?$/.test(c)), calls.join(' '));
  // atualização automática não rouba o foco de quem está digitando
  await p.evaluate(() => MF.app.go('despesas')); const anyInp = p.locator('#main input.inp').first(); await anyInp.focus();
  await p.evaluate(() => MF.app.mutate('x', st => { st.settings.marketStatus = {}; }, { noRender: true })); await p.evaluate(() => MF.market.tick()); await p.waitForTimeout(500);
  ok('atualização automática não tira o foco do campo', await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('inp')));
  // relatórios: mês passado sem dados não é inventado
  await p.evaluate(() => { MF.uiState.repYM = '2025-04'; MF.app.go('relatorios'); }); await p.waitForSelector('text=Resumo anual 2025');
  ok('relatório de mês passado sem dados: não inventa valores', await p.locator('text=Nenhum dado registrado neste mês').count() === 1 && await p.locator('text=Previsto').count() === 0);
  // dívidas: sem "null" na tela e com plano mês a mês
  await p.evaluate(() => MF.app.go('dividas')); await p.waitForSelector('text=Qual dívida pagar primeiro?');
  ok('tela de dívidas sem a palavra "null"', !(await p.locator('#main').innerText()).includes('null'));
  ok('plano mês a mês do valor extra aparece', await p.locator('text=Plano mês a mês').count() === 1);
  // taxa da maquininha (Rendas)
  await p.evaluate(() => { MF.uiState.rendasTab = 'medicina'; MF.app.go('rendas'); }); await p.waitForSelector('text=Taxas da maquininha');
  const cr = p.locator('label.fld:has(span:text-is("Crédito 2 a 6x (%)")) input'); await cr.fill('4,5'); await cr.press('Tab'); await p.waitForTimeout(250);
  ok('taxa do crédito parcelado gravada pela tela', await p.evaluate(() => MF.session.state.assumptions.cardFees.credito2a6 === 4.5));
  await p.evaluate(() => { MF.forms.medicina(); }); await p.waitForSelector('.modal :text("Forma de pagamento")'); await p.waitForTimeout(250);
  const mi = p.locator('.modal input.inp:not(.t-date)'); await mi.nth(0).fill('1000');
  await p.locator('.modal label.fld:has(span:text-is("Forma de pagamento")) select').selectOption('credito');
  await p.locator('.modal label.fld:has(span:text-is("Parcelas (se crédito)")) input').fill('3');
  await p.click('.modal button:has-text("Salvar")'); await p.waitForSelector('.modal', { state: 'detached', timeout: 10000 }).catch(() => {});
  const me = await p.evaluate(() => { const s = MF.session.state; const e = s.medEntries[s.medEntries.length - 1]; return { m: e.method, n: e.installments, net: MF.engine.entryNet(s, e).net, tax: s.assumptions.medTaxPct }; });
  ok('recebimento no crédito 3x: líquido desconta imposto e taxa', me.m === 'credito' && me.n === 3 && Math.abs(me.net - 1000 * (1 - me.tax / 100 - 0.045)) < 0.01, JSON.stringify(me));
  ok('tabela de lançamentos mostra a coluna da taxa', await p.locator('th:has-text("Taxa maquininha")').count() >= 1);
  ok('sem erros de JavaScript/CSP', errs.length === 0, errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E MERCADO: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
