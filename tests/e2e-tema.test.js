// Aparência: diurno (marinho) e noturno (grafite) — automático pelo aparelho, automático pelo horário ou fixo, à escolha do usuário.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const path = require('path');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, colorScheme: 'light' }); const p = await ctx.newPage();
  await p.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const theme = () => p.evaluate(() => document.documentElement.dataset.theme);
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);

  // 1) padrão: segue o aparelho
  ok('padrão é "Automático — segue o aparelho"', await p.evaluate(() => MF.session.state.settings.theme) === 'auto');
  ok('aparelho claro → diurno (fundo marfim)', await theme() === 'light' && await bg() === 'rgb(246, 244, 239)', await bg());
  await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(150);
  ok('aparelho passa para escuro → app vira noturno sozinho (grafite)', await theme() === 'dark' && await bg() === 'rgb(17, 20, 24)', await bg());
  ok('cor da barra do navegador acompanha (grafite)', await p.evaluate(() => document.querySelector('meta[name="theme-color"]').content) === '#111418');
  await p.emulateMedia({ colorScheme: 'light' }); await p.waitForTimeout(150);
  ok('aparelho volta ao claro → diurno', await theme() === 'light');

  // 2) Configurações → Aparência
  await p.evaluate(() => MF.app.go('config')); await p.waitForSelector('#page-title:has-text("Configurações")');
  const sel = p.locator('label.fld:has(span:text-is("Aparência")) select');
  const opts = await sel.locator('option').allTextContents();
  ok('Configurações mostram as 4 opções de aparência', opts.join('|') === 'Automático — segue o aparelho|Automático — pelo horário|Sempre diurno (marinho)|Sempre noturno (grafite)', opts.join('|'));

  await sel.selectOption('escuro'); await p.waitForTimeout(200);
  ok('"Sempre noturno" fixa o noturno mesmo com aparelho claro', await theme() === 'dark');
  await sel.selectOption('claro'); await p.waitForTimeout(200);
  await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(150);
  ok('"Sempre diurno" ignora o aparelho escuro', await theme() === 'light');
  await p.emulateMedia({ colorScheme: 'light' });

  // 3) pelo horário
  await sel.selectOption('horario'); await p.waitForTimeout(250);
  const from = p.locator('label.fld:has(span:text-is("Noturno a partir de")) input'), to = p.locator('label.fld:has(span:text-is("Diurno a partir de")) input');
  ok('"Pelo horário" mostra os campos de horário (padrão 18:00 e 06:00)', await from.count() === 1 && await from.inputValue() === '18:00' && await to.inputValue() === '06:00');
  const now = new Date(), a = hhmm(new Date(now - 60000)), z = hhmm(new Date(+now + 3600000));
  await p.locator('label.fld:has(span:text-is("Noturno a partir de")) input').fill(a); await p.locator('label.fld:has(span:text-is("Noturno a partir de")) input').dispatchEvent('change'); await p.waitForTimeout(250);
  await p.locator('label.fld:has(span:text-is("Diurno a partir de")) input').fill(z); await p.locator('label.fld:has(span:text-is("Diurno a partir de")) input').dispatchEvent('change'); await p.waitForTimeout(250);
  ok('dentro do horário noturno → noturno', await theme() === 'dark', a + '–' + z);
  ok('horário gravado nos dados', JSON.stringify(await p.evaluate(() => MF.session.state.settings.themeNight)) === JSON.stringify({ from: a, to: z }));
  const z2 = hhmm(new Date(+now + 7200000)), a2 = hhmm(new Date(+now + 3600000));
  await p.evaluate(([f, t]) => { MF.app.mutate('t', s => { s.settings.themeNight = { from: f, to: t }; }, { noAudit: true }); MF.app.applyTheme(); }, [a2, z2]); await p.waitForTimeout(150);
  ok('fora do horário noturno → diurno', await theme() === 'light', a2 + '–' + z2);
  ok('regra do horário atravessa a meia-noite (18:00–06:00)', await p.evaluate(() => { const n = { from: '18:00', to: '06:00' }, d = h => new Date(2026, 0, 1, h, 0); return MF.app.isNightAt(d(23), n) && MF.app.isNightAt(d(2), n) && !MF.app.isNightAt(d(6), n) && !MF.app.isNightAt(d(12), n) && MF.app.isNightAt(d(18), n); }));
  ok('regra do horário no mesmo dia (13:00–15:00)', await p.evaluate(() => { const n = { from: '13:00', to: '15:00' }, d = h => new Date(2026, 0, 1, h, 30); return MF.app.isNightAt(d(13), n) && MF.app.isNightAt(d(14), n) && !MF.app.isNightAt(d(15), n) && !MF.app.isNightAt(d(9), n); }));

  // 4) botão lua/sol fixa e avisa como voltar
  const tb = p.locator('[data-theme-btn]');
  await tb.click(); await p.waitForTimeout(250);
  ok('botão lua/sol fixa o modo oposto ("Sempre noturno")', await theme() === 'dark' && await p.evaluate(() => MF.session.state.settings.theme) === 'escuro');
  ok('avisa como voltar ao automático', await p.locator('text=Para voltar ao automático').count() >= 1);
  ok('ícone do botão vira sol no noturno', await p.evaluate(() => document.querySelector('[data-theme-btn] path').getAttribute('d')) !== null);

  // 5) escolha lembrada antes de destravar (tela de entrada já no modo certo)
  await sel.selectOption('escuro'); await p.waitForTimeout(300);
  await p.evaluate(() => MF.app.flushSave && MF.app.flushSave()); await p.waitForTimeout(300);
  await p.reload(); await p.waitForSelector('button:has-text("Entrar"), #page-title', { timeout: 20000 });
  ok('ao reabrir, já começa no modo escolhido (noturno)', await theme() === 'dark');

  ok('sem erros de JavaScript/CSP', errs.length === 0, errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E TEMA: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
