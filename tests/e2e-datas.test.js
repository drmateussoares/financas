// Digitação de datas (dd/mm/aaaa) e mês/ano (mm/aaaa) — regressão do bug do "ano 0001/0002" e da troca de página.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  for (const vp of [{ width: 1300, height: 900, name: 'computador' }, { width: 820, height: 1180, name: 'iPad', touch: true }]) {
    const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch }); const p = await ctx.newPage(); await p.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' })); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
    await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
    const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
    await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
    await p.evaluate(() => MF.app.mutate('Meta de teste', st => { st.goals = st.goals || []; st.goals.unshift({ id: 'g-teste', name: 'Meta de teste', target: 50000, current: 0, deadline: null }); }));
    await p.evaluate(() => MF.app.go('metas')); await p.waitForSelector('#page-title:has-text("Metas")');
    { const m = p.locator('.card:has(th:has-text("Valor alvo")) .more-b[aria-expanded=false]'); if (await m.count()) await m.first().click(); }
    const cell = () => p.locator('.card:has(th:has-text("Valor alvo")) tbody input.t-date').first();
    const dl = () => p.evaluate(() => MF.session.state.goals.find(g => g.id === 'g-teste').deadline);
    const T = `[${vp.name}] `;
    // a sequência exata relatada: 1 6 0 3 1 … continuar digitando
    await cell().click(); let broke = null;
    for (const ch of '16032052') { await p.keyboard.type(ch, { delay: 30 });
      const st = await p.evaluate(() => [document.querySelector('#page-title').textContent, document.activeElement && document.activeElement.classList.contains('t-date')]);
      if (st[0] !== 'Metas' || !st[1]) { broke = ch + ':' + st.join('/'); break; }
      if (await dl() !== null) { broke = ch + ': gravou cedo ' + await dl(); break; } }
    ok(T + 'digitando 1-6-0-3-2-0-5-2: não grava no meio, não perde o foco, não muda de página', !broke, broke || '');
    ok(T + 'barras entram sozinhas: 16/03/2052', await cell().inputValue() === '16/03/2052', await cell().inputValue());
    await p.keyboard.press('Enter'); await p.waitForTimeout(250);
    ok(T + 'Enter grava 2052-03-16', await dl() === '2052-03-16', await dl());
    // incompleta / ano absurdo: recusa e volta ao anterior
    await cell().click(); await cell().fill(''); await p.keyboard.type('16031', { delay: 30 }); await p.locator('#page-title').click(); await p.waitForTimeout(250);
    ok(T + 'data incompleta (16/03/1) é recusada e mantém 16/03/2052', await dl() === '2052-03-16' && await cell().inputValue() === '16/03/2052', await cell().inputValue());
    await cell().click(); await cell().fill(''); await p.keyboard.type('01010002', { delay: 20 }); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
    ok(T + 'ano 0002 é recusado', await dl() === '2052-03-16');
    await cell().click(); await cell().fill(''); await p.keyboard.type('31022030', { delay: 20 }); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
    ok(T + '31/02 (não existe) é recusado', await dl() === '2052-03-16');
    // números fora de campo não mudam de página; Alt+número muda
    await p.locator('#page-title').click(); await p.keyboard.type('2345', { delay: 20 }); await p.waitForTimeout(200);
    ok(T + 'números digitados fora de campo não trocam de página', (await p.locator('#page-title').textContent()) === 'Metas');
    if (vp.name === 'computador') {
      // mês/ano no simulador
      await p.evaluate(() => MF.app.go('simulador')); await p.click('.tab:has-text("Novo empréstimo")');
      const ym = p.locator('label.fld:has(span:text-is("1ª parcela em")) input.t-ym'); await ym.click(); await ym.fill(''); await p.keyboard.type('072031', { delay: 20 });
      ok(T + 'mês/ano mostra 07/2031 ao digitar', await ym.inputValue() === '07/2031'); await p.locator('#page-title').click(); await p.waitForTimeout(200);
      ok(T + 'mês/ano grava 2031-07', await p.evaluate(() => MF.uiState.sim.firstYM) === '2031-07');
      // formulário: data digitada e Enter envia já com a data
      await p.evaluate(() => { MF.forms.extra(); }); await p.waitForSelector('text=Repete todo mês'); await p.waitForTimeout(250);
      const d = p.locator('.modal input.t-date').first(); await d.click(); await d.fill(''); await p.keyboard.type('15042027', { delay: 20 });
      const mi = p.locator('.modal input.inp:not(.t-date):not(.t-ym)'); await mi.nth(0).fill('321'); await mi.nth(1).fill('Teste data'); await mi.nth(1).press('Enter');
      await p.waitForSelector('.modal', { state: 'detached', timeout: 10000 }).catch(() => {});
      ok(T + 'formulário: data 15/04/2027 gravada', await p.evaluate(() => (MF.session.state.extraIncomes.find(x => x.desc === 'Teste data') || {}).date) === '2027-04-15');
      ok(T + 'botão de calendário presente (seletor nativo)', await p.locator('.date-btn').count() >= 1);
      ok(T + 'Conferência aponta datas com ano inválido', await p.evaluate(() => { const s = MF.util.clone(MF.session.state); s.goals[0].deadline = '0001-03-16'; return MF.engine.missing(s).some(x => x.area === 'Datas'); }));
    }
    ok(T + 'sem erros de JavaScript/CSP', errs.length === 0, errs.join(' | ').slice(0, 300));
    await ctx.close();
  }
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E DATAS: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
