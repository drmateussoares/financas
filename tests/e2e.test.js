const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const URL = 'http://localhost:' + (process.env.PORT || 8765) + '/';
const SEED = path.resolve(__dirname, 'fixtures/sintetico.json');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const USER = 'teste', PASS = 'Senha-Teste-Longa-2030!';
let fails = 0; const ok = (n, c, extra = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (extra ? ' — ' + extra : '')); };
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const page = await ctx.newPage(); await page.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  const errors = []; page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL);
  await page.waitForSelector('text=Vamos criar seu cofre');
  ok('CSP não bloqueou o script (onboarding apareceu)', true);
  const inputs = page.locator('.auth-form input');
  await inputs.nth(0).fill(USER); await inputs.nth(1).fill('curta'); await inputs.nth(2).fill('curta'); await inputs.nth(3).check();
  await page.click('button:has-text("Continuar")'); ok('rejeita senha curta', await page.locator('.auth-err:has-text("10 caracteres")').count() === 1);
  await inputs.nth(1).fill(PASS); await inputs.nth(2).fill(PASS); await page.click('button:has-text("Continuar")');
  await page.waitForSelector('text=De onde vêm seus dados?');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Carregar a base inicial')]);
  const t0 = Date.now(); await fc.setFiles(SEED);
  await page.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  ok('cofre criado e base carregada', true, `${Date.now() - t0} ms (inclui PBKDF2 600k)`);
  await page.screenshot({ path: OUT + '/01-conferencia.png', fullPage: false });
  // todas as abas
  const routes = await page.$$eval('.side .nav-i', b => b.map(x => x.dataset.r));
  for (const r of routes) {
    await page.click(`.side .nav-i[data-r="${r}"]`); await page.waitForTimeout(250);
    const bad = await page.locator('main .note-warn:has-text("Erro ao montar")').count();
    ok('tela ' + r + ' monta sem erro', bad === 0);
    await page.screenshot({ path: `${OUT}/d-${r}.png`, fullPage: true });
  }
  // sub-abas
  await page.click('.side .nav-i[data-r="rendas"]');
  for (const t of ['Medicina', 'Extras', 'Funpresp', 'Impostos (autônomo/PJ)', 'Holerite']) { await page.click(`.tab:has-text("${t}")`); await page.waitForTimeout(150); ok('rendas/' + t, await page.locator('main .note-warn:has-text("Erro ao montar")').count() === 0); await page.screenshot({ path: `${OUT}/r-${t.split(' ')[0]}.png`, fullPage: true }); }
  const liq = await page.locator('main .kpi').first().innerText().catch(() => '');
  await page.click('.side .nav-i[data-r="despesas"]');
  for (const t of ['Lançamentos', 'Orçamento', 'Calendário de vencimentos', 'Categorias', 'Fixas e recorrentes']) { await page.click(`.tab:has-text("${t}")`); await page.waitForTimeout(150); ok('despesas/' + t, await page.locator('main .note-warn:has-text("Erro ao montar")').count() === 0); await page.screenshot({ path: `${OUT}/x-${t.split(' ')[0]}.png`, fullPage: true }); }
  // painel: números chave
  await page.click('.side .nav-i[data-r="painel"]'); await page.waitForTimeout(200);
  const kp = await page.$$eval('main .kpi', k => k.map(x => x.innerText.replace(/\n/g, ' | ')));
  console.log('   KPIs painel:', kp.slice(0, 7).join('  ‖  '));
  ok('saldo em contas no painel (R$ 15.000,00)', kp.some(x => x.includes('15.000,00')));
  // editar energia elétrica 575 -> 612,34
  await page.click('.side .nav-i[data-r="despesas"]'); await page.click('.tab:has-text("Fixas e recorrentes")');
  const rowIdx = async pg => pg.$$eval('main table tbody tr', trs => trs.findIndex(tr => { const i = tr.querySelector('td textarea, td input'); return i && i.value === 'Energia elétrica'; }));
  const ri = await rowIdx(page); ok('linha Energia elétrica encontrada', ri >= 0);
  const amt = page.locator('main table tbody tr').nth(ri).locator('td[data-k=amount] input');
  await amt.fill('612,34'); await amt.press('Tab'); await page.waitForTimeout(600);
  ok('indicador Salvo', (await page.locator('#save-ind').innerText()).includes('Salvo'));
  // lançamento rápido
  if (await page.locator('.vl-o').count()) { ok('mudar o valor na lista pergunta a partir de quando', true); await page.locator('.modal footer button:has-text("Salvar")').click(); await page.waitForTimeout(700); }
  await page.click('button:has-text("Lançar")'); await page.click('.choice:has-text("Receita médica")');
  const mf = page.locator('.modal .form-grid input.inp'); await mf.nth(1).fill('3500'); await mf.nth(2).fill('Clínica Teste');
  await page.click('.modal footer button:has-text("Salvar")'); await page.waitForTimeout(500);
  ok('receita médica lançada', (await page.locator('.toast').allInnerTexts()).join().includes('Recebimento lançado'));
  // desfazer e refazer via lançar de novo
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  ok('desfazer funcionou', (await page.locator('.toast').allInnerTexts()).join().includes('Desfeito'));
  await page.waitForTimeout(800);
  // cifrado em repouso
  const vault = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('meu-financeiro'); r.onsuccess = () => { const t = r.result.transaction('kv').objectStore('kv').get('vault'); t.onsuccess = () => res(t.result); }; }));
  const raw = JSON.stringify(vault);
  ok('IndexedDB não contém texto legível', !/Exemplo|Energia|Aluguel|Consignado/.test(raw), `${raw.length} bytes; iter=${vault.iter}; cipher=${vault.cipher}`);
  ok('PBKDF2 ≥ 600.000', vault.iter >= 600000);
  // decifra de fora com node (prova de formato)
  const key = crypto.pbkdf2Sync(PASS.normalize('NFKC'), Buffer.from(vault.salt, 'base64'), vault.iter, 32, 'sha256');
  const ct = Buffer.from(vault.box.ct, 'base64'); const dec = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(vault.box.iv, 'base64'));
  dec.setAAD(Buffer.from('mfin:vault:v1:' + vault.userHash)); dec.setAuthTag(ct.subarray(ct.length - 16));
  const plain = JSON.parse(Buffer.concat([dec.update(ct.subarray(0, ct.length - 16)), dec.final()]).toString());
  ok('decifra com a senha (AES-256-GCM) e contém a edição', plain.expenses.find(e => e.id === 'e-energia').amount === 612.34);
  const iv1 = vault.box.iv;
  // backup
  await page.click('.side .nav-i[data-r="config"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Exportar backup criptografado")')]);
  const bp = OUT + '/backup.json'; await dl.saveAs(bp); const env = JSON.parse(fs.readFileSync(bp, 'utf8'));
  ok('backup é envelope cifrado', env.format === 'mfin-backup' && !/Exemplo|Energia/.test(fs.readFileSync(bp, 'utf8')));
  const k2 = crypto.pbkdf2Sync(PASS.normalize('NFKC'), Buffer.from(env.salt, 'base64'), env.iter, 32, 'sha256'); const c2 = Buffer.from(env.ct, 'base64');
  const d2 = crypto.createDecipheriv('aes-256-gcm', k2, Buffer.from(env.iv, 'base64')); d2.setAAD(Buffer.from('mfin:backup:v1')); d2.setAuthTag(c2.subarray(c2.length - 16));
  ok('backup decifra com a senha', JSON.parse(Buffer.concat([d2.update(c2.subarray(0, c2.length - 16)), d2.final()]).toString()).profile.partnerName === 'Parceiro Exemplo');
  await page.waitForTimeout(700);
  const v2 = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('meu-financeiro'); r.onsuccess = () => { const t = r.result.transaction('kv').objectStore('kv').get('vault'); t.onsuccess = () => res(t.result); }; }));
  ok('IV novo a cada gravação', v2.box.iv !== iv1);
  // bloqueio + persistência após recarregar
  await page.click('[data-user-btn]'); await page.click('button[title^="Bloquear agora"]'); await page.waitForSelector('.auth-form button[type=submit]:has-text("Entrar")'); // a tela de entrada de fato (não um botão "Entrar com minha conta" de outra tela)
  ok('bloquear agora → tela de login', true);
  await page.reload();
  try { await page.waitForSelector('.auth-form button:has-text("Entrar")'); }
  catch (e) { console.log('DIAGNÓSTICO após recarregar:', JSON.stringify({ url: page.url(), body: (await page.evaluate(() => document.body ? document.body.innerText.slice(0, 600) : '(sem body)').catch(x => 'falhou: ' + x.message)), erros: errors.slice(-8) })); throw e; }
  const li = page.locator('.auth-form input');
  for (let i = 0; i < 3; i++) { await li.nth(1).fill('senha-errada-123'); await page.click('.auth-form button:has-text("Entrar")'); await page.waitForFunction(() => /incorretos|Aguarde/.test(document.querySelector('.auth-err').textContent), null, { timeout: 15000 }); }
  const msg = await page.locator('.auth-err').innerText(); ok('atraso progressivo após 3 erros', /Aguarde|Nova tentativa/.test(msg), msg);
  ok('botão desabilitado durante espera', await page.locator('.auth-form button:has-text("Entrar")').isDisabled());
  await page.waitForTimeout(5600);
  await li.nth(0).fill(USER); await li.nth(1).fill(PASS); await page.click('.auth-form button:has-text("Entrar")');
  await page.waitForSelector('#page-title', { timeout: 20000 });
  await page.click('.side .nav-i[data-r="despesas"]'); await page.click('.tab:has-text("Fixas e recorrentes")');
  const val = await page.locator('main table tbody tr').nth(await rowIdx(page)).locator('td[data-k=amount] input').inputValue();
  ok('persistiu após recarregar', val === '612,34', val);
  // trocar senha
  await page.click('.side .nav-i[data-r="config"]'); await page.click('button:has-text("Trocar senha")');
  await page.waitForSelector('.modal input[type=password]'); await page.waitForTimeout(300);
  const pw = page.locator('.modal input[type=password]'); const NEW = 'Nova-Senha-Forte-2027#';
  await pw.nth(0).fill(PASS); await pw.nth(1).fill(NEW); await pw.nth(2).fill(NEW); await page.click('.modal footer button:has-text("Trocar")');
  await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes('Senha alterada')) || document.querySelector('.modal h2') && /Não foi possível/.test(document.querySelector('.modal h2').textContent), null, { timeout: 20000 });
  const errModal = await page.locator('.modal').allInnerTexts(); ok('troca de senha', !errModal.join().includes('Não foi possível'), errModal.join(' ').slice(0, 200));
  await page.click('[data-user-btn]'); await page.click('button[title^="Bloquear agora"]'); await li.nth(1).fill(NEW); await page.click('.auth-form button:has-text("Entrar")');
  await page.waitForSelector('#page-title', { timeout: 20000 }); ok('entra com a nova senha', true);
  // import do backup antigo (senha antiga)
  await page.click('.side .nav-i[data-r="config"]');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Importar backup")')]);
  await fc2.setFiles(bp); await page.fill('.modal input[type=password]', PASS); await page.click('.modal footer button:has-text("OK")');
  await page.click('.modal footer button:has-text("Substituir")'); await page.waitForSelector('.toast:has-text("Backup restaurado")', { timeout: 20000 }); ok('restaura backup (senha antiga) para o cofre atual', true);
  // celular
  const m = await browser.newContext({ ...devices['iPhone 13'], locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' }); const mp = await m.newPage(); await mp.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  mp.on('pageerror', e => errors.push('mobile pageerror: ' + e.message));
  await mp.goto(URL); await mp.waitForSelector('text=Vamos criar seu cofre');
  const mi = mp.locator('.auth-form input'); await mi.nth(0).fill(USER); await mi.nth(1).fill(PASS); await mi.nth(2).fill(PASS); await mi.nth(3).check(); await mp.click('button:has-text("Continuar")');
  const [fc3] = await Promise.all([mp.waitForEvent('filechooser'), mp.click('text=Carregar a base inicial')]); await fc3.setFiles(SEED);
  await mp.waitForSelector('#page-title:has-text("Conferência")', { timeout: 40000 });
  for (const r of ['painel', 'liquidez', 'mes']) { await mp.click(`.tabbar [data-r="${r}"]`); await mp.waitForTimeout(300); await mp.screenshot({ path: `${OUT}/m-${r}.png` }); await mp.screenshot({ path: `${OUT}/m-${r}-full.png`, fullPage: true }); }
  await mp.click('.tb-add'); await mp.waitForTimeout(200); await mp.screenshot({ path: `${OUT}/m-add.png` });
  await mp.click('.choice:has-text("Compra no cartão")'); await mp.waitForTimeout(200); await mp.screenshot({ path: `${OUT}/m-cartao.png` });
  await mp.click('.modal header .icon-btn'); await mp.click('.tabbar .tb-i:has-text("Mais")'); await mp.waitForTimeout(200); await mp.screenshot({ path: `${OUT}/m-menu.png` });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); ok('celular sem rolagem horizontal da página', !overflow);
  // dark
  await page.click('[data-user-btn]'); await page.click('[data-theme-opt="escuro"]'); await page.keyboard.press('Escape'); await page.click('.side .nav-i[data-r="painel"]'); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/d-painel-escuro.png', fullPage: true });
  ok('sem erros de JavaScript/CSP no console', errors.length === 0, errors.slice(0, 8).join(' || '));
  await browser.close();
  console.log(fails ? `\n${fails} FALHA(S)` : '\nE2E: TODOS OS TESTES PASSARAM'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e); process.exit(2); });
