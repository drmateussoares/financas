// Painel: cada quadro de número abre a tela que o explica (com mouse, toque e teclado). Dados fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  for (const vp of [{ width: 1300, height: 900, name: 'computador' }, { width: 390, height: 844, name: 'celular', touch: true }]) {
    const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch, isMobile: !!vp.touch });
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**', 'https://financas-api.drmateussoares.com/**']) await p.route(host, r => r.abort());
    await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
    const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
    await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
    const cases = [['Patrimônio líquido', 'Patrimônio'], ['Entradas do mês', 'Rendas'], ['Saídas do mês', 'Mês a mês'], ['Resultado do mês', 'Mês a mês'], ['Endividamento', 'Dívidas']];
    for (const [k, title] of cases) {
      await p.evaluate(() => MF.app.go('painel')); await p.waitForSelector('button.kpi.link');
      const q = p.locator('button.kpi.link').filter({ has: p.locator('.kpi-l', { hasText: new RegExp('^' + k + '$', 'i') }) });
      await q.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150);
      if (vp.touch) await q.tap(); else await q.click();
      await p.waitForSelector(`#page-title:has-text("${title}")`).catch(() => {});
      ok(`[${vp.name}] "${k}" abre ${title}`, (await p.textContent('#page-title')).trim() === title, await p.textContent('#page-title'));
    }
    if (vp.touch) { await p.evaluate(() => MF.app.go('painel')); await p.waitForTimeout(200); ok(`[${vp.name}] o botão + não cobre o conteúdo`, await p.evaluate(() => document.querySelector('.tb-add').getBoundingClientRect().top >= document.querySelector('.tabbar').getBoundingClientRect().top)); }
    await p.evaluate(() => MF.app.go('painel')); { const q = p.locator('button.kpi.link', { hasText: 'Contas e bancos' }); if (vp.touch) await q.tap(); else await q.click(); } await p.waitForSelector('.sd-l li'); ok(`[${vp.name}] "Saldos em contas" mostra cada conta`, await p.locator('.sd-l li').count() >= 1); await p.click('.modal button:has-text("Editar contas")'); await p.waitForFunction(() => document.querySelector('#page-title').textContent.trim() === 'Liquidez diária').catch(() => {});
    await p.waitForTimeout(200);
    const r = await p.evaluate(() => { const el = document.querySelector('[data-anchor="contas"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { top: b.top, h: innerHeight }; });
    ok(`[${vp.name}] "Em contas" rola até a lista de contas`, r && r.top >= -5 && r.top < r.h * 0.6, JSON.stringify(r));
    if (!vp.touch) {
      await p.evaluate(() => MF.app.go('painel')); await p.waitForSelector('button.kpi.link');
      await p.locator('button.kpi.link').filter({ has: p.locator('.kpi-l', { hasText: /^Endividamento$/i }) }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      ok('teclado: Enter no quadro abre a tela', (await p.textContent('#page-title')).trim() === 'Dívidas');
      await p.evaluate(() => MF.app.go('painel')); await p.waitForSelector('button.kpi.link');
      const lab = await p.locator('button.kpi.link').filter({ has: p.locator('.kpi-l', { hasText: /^Patrimônio líquido$/i }) }).getAttribute('aria-label');
      ok('leitor de tela: o quadro diz o que abre', /^Patrimônio líquido: .*R\$.* — abrir Patrimônio$/.test(lab || ''), lab);
      ok('os 6 quadros do Painel são clicáveis', await p.locator('button.kpi.link').count() === 6, String(await p.locator('button.kpi.link').count()));
      ok('quadros de outras telas continuam simples (não viram botão)', await p.evaluate(() => { MF.app.go('patrimonio'); return document.querySelectorAll('div.kpi').length > 0 && !document.querySelector('#main button.kpi.link'); }));
    }
    ok(`[${vp.name}] sem erros no console`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do Painel passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
