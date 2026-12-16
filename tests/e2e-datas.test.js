// Digitação de datas (dd/mm/aaaa e mês/ano) em tabelas e formulários — regressão do bug do "ano 0002".
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const path = require('path');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
// Digita dd, mm, aaaa na ordem que o Chrome mostra (pt-BR: dd/mm/aaaa; en-US: mm/dd/aaaa)
let ORDER = null;
const typeDate = async (p, loc, dd, mm, yyyy) => {
  if (!ORDER) { // descobre a ordem real dos campos digitando numa data de teste
    await p.evaluate(() => { const e = document.createElement('input'); e.type = 'date'; e.id = 'probe-date'; document.body.appendChild(e); });
    await p.focus('#probe-date'); await p.keyboard.type('01022000', { delay: 20 }); const v = await p.inputValue('#probe-date');
    ORDER = v === '2000-02-01' ? ['day', 'month', 'year'] : ['month', 'day', 'year']; await p.evaluate(() => document.getElementById('probe-date').remove()); }
  await loc.focus(); for (const t of ORDER) await p.keyboard.type(t === 'day' ? dd : t === 'month' ? mm : yyyy, { delay: 40 });
};
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--lang=pt-BR'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, locale: 'pt-BR' })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  await p.evaluate(() => MF.app.mutate('Meta de teste', st => { st.goals = st.goals || []; st.goals.unshift({ id: 'g-teste', name: 'Meta de teste', target: 50000, current: 0, deadline: null }); }));
  await p.click('.side .nav-i[data-r="metas"]'); await p.waitForSelector('#page-title:has-text("Metas")');
  const goal = await p.evaluate(() => MF.session.state.goals[0] && MF.session.state.goals[0].name);
  const cell = () => p.locator(`.card:has(th:has-text("Valor alvo")) tbody input[type=date]`).first();
  // digitação tecla a tecla, como no teclado físico (dia, mês, ano)
  await typeDate(p, cell(), '31', '03', '2052');
  ok('enquanto digita o ano, nada é gravado (sem "0002")', await p.evaluate(() => !/^0/.test(MF.session.state.goals[0].deadline || '')), await p.evaluate(() => MF.session.state.goals[0].deadline));
  await p.locator('#page-title').click(); await p.waitForTimeout(300);
  ok('ao sair do campo grava 31/03/2052', await p.evaluate(() => MF.session.state.goals[0].deadline) === '2052-03-31', await p.evaluate(() => MF.session.state.goals[0].deadline));
  // ano implausível é recusado
  await typeDate(p, cell(), '01', '01', '0002'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('ano 0002 é recusado e mantém o valor anterior', await p.evaluate(() => MF.session.state.goals[0].deadline) === '2052-03-31');
  // mês/ano no simulador (input month)
  await p.click('.side .nav-i[data-r="simulador"]'); await p.click('.tab:has-text("Novo empréstimo")');
  const ym = p.locator('label.fld:has(span:text-is("1ª parcela em")) input'); await ym.fill('2031-07'); await p.locator('#page-title').click(); await p.waitForTimeout(200);
  ok('campo mês/ano grava 07/2031', await p.evaluate(() => MF.uiState.sim.firstYM) === '2031-07');
  // formulário: data digitada e Enter envia já com a data
  await p.evaluate(() => { MF.forms.extra(); }); await p.waitForSelector('text=Repete todo mês'); await p.waitForTimeout(250);
  const mi = p.locator('.modal input.inp'); const d = p.locator('.modal input[type=date]').first();
  await typeDate(p, d, '15', '04', '2027');
  await mi.nth(1).fill('321'); await mi.nth(2).fill('Teste data'); await mi.nth(2).press('Enter'); await p.waitForTimeout(300);
  ok('formulário: data 15/04/2027 gravada', await p.evaluate(() => (MF.session.state.extraIncomes.find(x => x.desc === 'Teste data') || {}).date) === '2027-04-15');
  // pendência para datas inválidas antigas
  ok('Conferência aponta datas com ano inválido', await p.evaluate(() => { const s = MF.util.clone(MF.session.state); s.goals[0].deadline = '0002-03-31'; return MF.engine.missing(s).some(x => x.area === 'Datas'); }));
  ok('sem erros de JavaScript/CSP', errs.length === 0, errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E DATAS: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
