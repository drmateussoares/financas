// Testes de navegador (dados fictícios): Mês a mês, correções, atualização, Enter nos formulários, anti-clickjacking.
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path'), fs = require('fs');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, SEED = path.resolve(__dirname, 'fixtures/sintetico.json'), ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
async function setup(ctx) {
  const p = await ctx.newPage(); await p.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' })); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  await p.clock.setFixedTime(new Date('2026-12-31T12:00:00-03:00')); // a base fictícia é de dezembro de 2026
  await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(SEED);
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 }); return { p, errs };
}
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const { p, errs } = await setup(await b.newContext({ viewport: { width: 1300, height: 900 } }));
  // Mês a mês
  await p.click('.side .nav-i[data-r="mes"]'); await p.waitForTimeout(300);
  const chips = await p.locator('.mchip:not(.done)').count(); ok('Mês a mês: jan/2027 até jan/2029 (mês seguinte ao último parcelamento) = 25', chips === 25, String(chips));
  await p.click('.mchip[title^="jan/2029"]'); ok('banner de liberação (financiamento terminou)', (await p.locator('.banner:has-text("Financiamento Exemplo")').count()) > 0);
  // Painel: seletor de meses
  await p.click('.side .nav-i[data-r="painel"]'); const n = await p.locator('.month-pick option').count(); ok('Painel: seletor com todos os meses', n === 26, String(n));
  // Enter envia formulário
  await p.click('button:has-text("Lançar")'); await p.click('.choice:has-text("Receita extra")');
  const f = p.locator('.modal .form-grid input.inp'); await f.nth(1).fill('123'); await f.nth(2).fill('Teste Enter'); await f.nth(2).press('Enter'); await p.waitForTimeout(400);
  ok('Enter no formulário salva', await p.evaluate(() => MF.session.state.extraIncomes.some(x => x.desc === 'Teste Enter')));
  // Correções
  await p.click('.side .nav-i[data-r="conferencia"]');
  const apply = async (pkg) => { await p.evaluate(() => { MF.patchUI.open(); }); await p.waitForSelector('.modal textarea'); await p.fill('.modal textarea', JSON.stringify(pkg)); await p.click('.modal footer button:has-text("Ver mudanças")'); await p.waitForSelector('.patch-row'); };
  await apply({ format: 'mfin-patch', v: 1, ops: [{ op: 'set', path: 'debts[id=fin1].rateMonthlyPct', value: 2 }, { op: 'set', path: 'debts[id=naoexiste].payment', value: 1 }] });
  ok('pacote com erro: nada é aplicado', await p.locator('.modal footer button:has-text("Aplicar")').count() === 0); await p.click('.modal footer button:has-text("Fechar")');
  await apply({ format: 'mfin-patch', v: 1, ops: [{ op: 'set', path: 'settings.sync.token', value: 'x' }] });
  ok('pacote não pode mexer na sincronização', (await p.locator('.patch-row.err').innerText()).includes('protegido')); await p.click('.modal footer button:has-text("Fechar")');
  await apply({ format: 'mfin-patch', v: 1, title: 'teste', ops: [{ op: 'merge', path: 'debts[id=fin1]', value: { rateMonthlyPct: 2 } }, { op: 'remove', path: 'cardItems[id=ci1]' }, { op: 'push', path: 'medEntries', value: { date: '2027-01-05', gross: 1000, status: 'recebido' } }] });
  await p.locator('.modal footer button.primary').click(); await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ r: MF.session.state.debts.find(d => d.id === 'fin1').rateMonthlyPct, it: MF.session.state.cardItems.length, med: MF.session.state.medEntries.length }));
  ok('pacote válido aplicado', st.r === 2 && st.it === 0 && st.med === 1, JSON.stringify(st));
  await p.click('button[title^="Desfazer"]'); await p.waitForTimeout(300);
  ok('desfazer reverte o pacote inteiro', await p.evaluate(() => MF.session.state.cardItems.length === 1));
  // Atualização
  const vf = path.join(ROOT, 'version.json'), orig = fs.readFileSync(vf, 'utf8');
  try {
    fs.writeFileSync(vf, JSON.stringify({ build: 'outra', version: '9.9.9' })); await p.evaluate(() => MF.app.checkUpdate(false)); await p.waitForTimeout(300);
    ok('versão nova: botão "Atualizar app" aparece', await p.locator('#upd-btn').isVisible());
  } finally { fs.writeFileSync(vf, orig); }
  await Promise.all([p.waitForNavigation(), p.click('#upd-btn')]); await p.waitForSelector('#page-title');
  ok('após atualizar: continua conectado e dados preservados', await p.evaluate(() => MF.session.state.extraIncomes.some(x => x.desc === 'Teste Enter')));
  await p.click('[data-user-btn]'); await p.click('button[title^="Bloquear agora"]'); await p.waitForSelector('.auth-form button:has-text("Entrar")');
  await p.locator('.auth-form input').nth(0).fill('teste'); await p.locator('.auth-form input').nth(1).fill(PASS); await p.locator('.auth-form input').nth(1).press('Enter');
  await p.waitForSelector('#page-title'); ok('Enter no login entra', true);
  // Anti-clickjacking
  const fr = await (await b.newContext()).newPage(); await fr.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' })); await fr.setContent(`<iframe src="${URL}" width="600" height="400"></iframe>`); await fr.waitForTimeout(1500);
  const txt = await fr.frames()[1].evaluate(() => document.body.innerText); ok('não roda dentro de iframe (anti-clickjacking)', /não pode ser abert[oa] dentro de outro site/.test(txt), txt.slice(0, 80));
  // Celular
  const m = await setup(await b.newContext({ ...devices['iPhone 13'] })); await m.p.click('.tabbar [data-r="mes"]'); await m.p.waitForTimeout(300);
  ok('celular: sem rolagem horizontal', !(await m.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  ok('sem erros de JavaScript/CSP', errs.length + m.errs.length === 0, errs.concat(m.errs).join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E EXTRA: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
