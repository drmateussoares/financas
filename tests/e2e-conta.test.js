// Conta com Authenticator, de ponta a ponta, com o SERVIDOR DE VERDADE (server/server.mjs) rodando aqui.
// Aparelho A (notebook) ativa a conta; aparelho B (novo) entra com usuário + senha + código e recebe os dados.
// Dados 100% fictícios. Confere também que a senha nunca sai do aparelho.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path'), os = require('os'), fs = require('fs/promises'), http = require('http');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', USER = 'teste';
(async () => {
  const { createApp, newSetupCode } = await import('../server/server.mjs');
  const { totp } = await import('../server/account.mjs');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-e2e-conta-'));
  let shift = 0; const now = () => Date.now() + shift;
  const app = createApp({ dataDir: dir, apiKey: '', origin: 'https://drmateussoares.github.io', now, log: () => {} });
  const srv = http.createServer(app); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const LOCAL = 'http://127.0.0.1:' + srv.address().port;
  const sent = []; // tudo o que os aparelhos mandaram ao servidor
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  async function device(name) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
    await p.route(API + '/**', async route => { // encaminha ao servidor real local
      const rq = route.request(), u = new URL(rq.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
      if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
      const body = rq.postData(); if (body) sent.push({ dev: name, path: u.pathname, body });
      const h = { 'content-type': 'application/json' }; if (rq.headers()['authorization']) h.authorization = rq.headers()['authorization']; if (rq.headers()['if-match']) h['if-match'] = rq.headers()['if-match'];
      const r = await fetch(LOCAL + u.pathname + u.search, { method: rq.method(), headers: h, body: body || undefined });
      return route.fulfill({ status: r.status, headers: { ...cors, 'content-type': 'application/json' }, body: await r.text() });
    });
    return { p, ctx, errs };
  }
  const modalBtn = (p, t) => p.locator(`.modal footer button:has-text("${t}")`);
  // ---------- aparelho A: cria o cofre, pareia, ativa a conta ----------
  const A = await device('A'), pa = A.p;
  await pa.goto(APP); await pa.waitForSelector('text=Vamos criar seu cofre');
  ok('primeira tela oferece "Entrar com minha conta"', await pa.locator('button:has-text("Já uso a Lobeira: entrar com minha conta")').count() === 1);
  let i = pa.locator('.auth-form input'); await i.nth(0).fill(USER); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await pa.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([pa.waitForEvent('filechooser'), pa.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await pa.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  await pa.evaluate(() => MF.app.mutate('nome', s => { s.profile.name = 'Pessoa Conta Exemplo'; }));
  const code0 = await newSetupCode(dir);
  await pa.evaluate(async c => { const r = await MF.server.pair(c, 'Notebook'); MF.app.mutate('par', s => { s.settings.server = { ...s.settings.server, token: r.token, deviceName: 'Notebook', pairedAt: new Date().toISOString() }; }, { volatile: true }); }, code0);
  await pa.evaluate(() => MF.app.go('config')); await pa.waitForSelector('button:has-text("Ativar entrada com Authenticator")');
  ok('Configurações: cartão da conta mostra "Ativar"', true);
  await pa.click('button:has-text("Ativar entrada com Authenticator")');
  await modalBtn(pa, 'Continuar').click();                         // passar a sincronizar pelo servidor
  await pa.locator('.modal input[type=password]').fill(PASS); await modalBtn(pa, 'OK').click(); // senha p/ chave de sincronização
  await pa.waitForSelector('.modal input[type=password]'); await pa.locator('.modal input[type=password]').fill(PASS); await modalBtn(pa, 'OK').click(); // confirma senha da conta
  await pa.waitForSelector('.qr-box svg', { timeout: 30000 });
  ok('mostra o QR code para o Authenticator', await pa.locator('.qr-box svg path').count() === 1);
  const secret = (await pa.locator('code.secret').textContent()).replace(/\s/g, '');
  ok('mostra também a chave para digitar sem câmera', /^[A-Z2-7]{32}$/.test(secret), secret);
  await pa.locator('.modal .code-inp').fill('000000'); await modalBtn(pa, 'Confirmar').click();
  await pa.waitForSelector('text=Código não confere'); ok('código errado: avisa e deixa tentar de novo', true);
  await modalBtn(pa, 'Entendi').click(); await pa.waitForSelector('.qr-box svg');
  await pa.locator('.modal .code-inp').fill(totp(secret, Math.floor(now() / 30000))); await modalBtn(pa, 'Confirmar').click();
  await pa.waitForSelector('text=Entrada com Authenticator ativada'); ok('código certo: conta ativada', true);
  await modalBtn(pa, 'Entendi').click();
  const vaultFile = JSON.parse(await fs.readFile(path.join(dir, 'vault.json'), 'utf8'));
  ok('o cofre foi para o servidor criptografado', vaultFile.format === 'mfin-backup' && !!vaultFile.ct && !JSON.stringify(vaultFile).includes('Pessoa Conta Exemplo'));
  await pa.waitForSelector('text=Ativa desde'); ok('cartão passa a mostrar "Ativa desde…"', true);

  // ---------- aparelho B: novo, entra pela conta ----------
  shift += 60000; // passa 1 minuto (cada código vale uma vez)
  const B = await device('B'), pb = B.p;
  await pb.goto(APP); await pb.waitForSelector('text=Vamos criar seu cofre');
  await pb.click('button:has-text("Já uso a Lobeira: entrar com minha conta")'); await pb.waitForSelector('h2:has-text("Entrar com minha conta")');
  const f = pb.locator('.auth-form'); const fill = async (u, pw, c) => { await f.locator('input[autocomplete=username]').fill(u); await f.locator('input[type=password]').fill(pw); await f.locator('.code-inp').fill(c); await f.locator('button[type=submit]').click(); };
  await fill(USER, 'Senha-Errada-1234', totp(secret, Math.floor(now() / 30000)));
  await pb.waitForSelector('.auth-err:has-text("incorretos")'); ok('senha errada: recusa', true);
  shift += 30000;
  await fill(USER, PASS, '123456'); await pb.waitForSelector('.auth-err:has-text("incorretos")'); ok('código errado: recusa', true);
  shift += 30000;
  await fill(USER, PASS, totp(secret, Math.floor(now() / 30000)));
  await pb.waitForSelector('#page-title', { timeout: 40000 });
  ok('usuário + senha + código certos: entra no app', true);
  const stB = await pb.evaluate(() => ({ name: MF.session.state.profile.name, prov: MF.session.state.settings.sync.provider, en: MF.session.state.settings.sync.enabled, tok: MF.session.state.settings.server.token, dev: MF.session.state.settings.server.deviceName }));
  const tokA = await pa.evaluate(() => MF.session.state.settings.server.token);
  ok('chega com os dados do outro aparelho', stB.name === 'Pessoa Conta Exemplo', stB.name);
  ok('já sincronizando pelo servidor', stB.prov === 'server' && stB.en === true);
  ok('recebe um acesso próprio (token diferente do notebook)', stB.tok && stB.tok !== tokA);
  ok('o cofre deste aparelho fica criptografado localmente (pede senha ao reabrir)', await pb.evaluate(async () => { const v = await MF.idb.get('vault'); return !!(v && v.box && !JSON.stringify(v).includes('Pessoa Conta')); }));
  // mudança em B chega em A
  await pb.evaluate(() => MF.app.mutate('nome B', s => { s.profile.name = 'Nome Mudado no B'; })); await pb.evaluate(() => MF.app.syncNow(true)); await pb.waitForTimeout(1500);
  await pa.evaluate(() => MF.app.syncNow(true)); await pa.waitForTimeout(2500);
  ok('mudança feita no aparelho novo chega ao notebook', await pa.evaluate(() => MF.session.state.profile.name) === 'Nome Mudado no B');
  // ---------- aparelho C: já tem a Lobeira, ainda pelo GitHub, dados velhos (como um Mac esquecido) ----------
  const C = await device('C'), pc = C.p;
  await pc.goto(APP); await pc.waitForSelector('text=Vamos criar seu cofre');
  i = pc.locator('.auth-form input'); await i.nth(0).fill(USER); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await pc.click('button:has-text("Continuar")');
  const [fcC] = await Promise.all([pc.waitForEvent('filechooser'), pc.click('text=Carregar a base inicial')]); await fcC.setFiles(FX('sintetico.json'));
  await pc.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  await pc.evaluate(() => MF.app.mutate('velho', s => { s.profile.name = 'Dados Velhos do Mac'; s.settings.sync = { ...s.settings.sync, enabled: true, provider: 'gist', token: 'x', gistId: 'g1', auto: false }; }, { volatile: true }));
  await pc.evaluate(() => MF.app.go('painel')); await pc.waitForSelector('text=Este aparelho sincroniza pelo GitHub');
  ok('aparelho ainda no GitHub: aviso em todas as telas para não editar', await pc.locator('.banner.warn:has-text("podem estar desatualizados")').count() === 1);
  await pc.click('.banner button:has-text("Passar para o servidor")'); await pc.waitForSelector('#page-title:has-text("Configurações")');
  ok('cartão do servidor oferece "Entrar com minha conta (Authenticator)" (sem código de terminal)', await pc.locator('button:has-text("Entrar com minha conta (Authenticator)")').count() === 1);
  shift += 60000;
  await pc.locator('.banner button:has-text("Entrar com minha conta")').click();
  if (await pc.waitForSelector('.modal >> text=Seu usuário', { timeout: 2500 }).then(() => true, () => false)) { await pc.locator('.modal input').first().fill(USER); await modalBtn(pc, 'Salvar').click(); }
  await pc.waitForSelector('.modal >> text=Senha da conta'); await pc.locator('.modal input[type=password]').fill(PASS); await modalBtn(pc, 'OK').click();
  await pc.waitForSelector('.modal .code-inp', { timeout: 30000 }); await pc.locator('.modal .code-inp').fill(totp(secret, Math.floor(now() / 30000))); await modalBtn(pc, 'Confirmar').click();
  // sem corrida entre esperas (a que perde não pode estourar depois): espera qualquer uma das duas janelas e vê qual abriu
  await pc.waitForSelector('.modal:has-text("Confirme sua senha"), .modal:has-text("Já existe um cofre no servidor")', { timeout: 60000 });
  const step = await pc.locator('.modal:has-text("Confirme sua senha")').count() ? 'senha' : 'escolha';
  if (step === 'senha') { await pc.locator('.modal input[type=password]').fill(PASS); await modalBtn(pc, 'OK').click(); await pc.waitForSelector('.modal >> text=Já existe um cofre no servidor', { timeout: 60000 }); }
  ok('entrou pela conta e mostra a escolha entre o cofre do servidor e o deste aparelho', true);
  await modalBtn(pc, 'Usar o do servidor').click();
  await pc.waitForFunction(() => MF.session.state.profile.name === 'Nome Mudado no B', null, { timeout: 60000 }).catch(() => {});
  const stC = await pc.evaluate(() => ({ name: MF.session.state.profile.name, prov: MF.session.state.settings.sync.provider, tok: MF.session.state.settings.server.token }));
  ok('"Usar o do servidor": o aparelho velho recebe os dados atuais', stC.name === 'Nome Mudado no B', stC.name);
  ok('passa a sincronizar pelo servidor, com acesso próprio', stC.prov === 'server' && stC.tok && stC.tok !== tokA, JSON.stringify({ ...stC, tok: !!stC.tok }));
  await pc.evaluate(() => MF.app.go('painel')); await pc.waitForTimeout(300);
  ok('o aviso some depois de passar para o servidor', await pc.locator('text=Este aparelho sincroniza pelo GitHub').count() === 0);
  ok('versão antiga deste aparelho guardada em "Versões anteriores"', (await pc.evaluate(async () => (await MF.session.listSnapshots()).map(x => x.reason))).some(r => /servidor/.test(r)));
  // a senha nunca saiu de nenhum aparelho
  ok('a senha nunca foi enviada ao servidor', sent.length > 3 && sent.every(x => !x.body.includes(PASS)), String(sent.length));
  ok('o servidor recebeu só a chave de acesso derivada no login', sent.some(x => x.path === '/v1/login' && /"authKey":"[A-Za-z0-9_-]{43}"/.test(x.body)));
  ok('sem erros de JavaScript/CSP (notebook)', A.errs.length === 0, A.errs.join(' | ').slice(0, 300));
  ok('sem erros de JavaScript/CSP (aparelho novo)', B.errs.length === 0, B.errs.join(' | ').slice(0, 300));
  ok('sem erros de JavaScript/CSP (aparelho antigo)', C.errs.length === 0, C.errs.join(' | ').slice(0, 300));
  await b.close(); srv.close();
  console.log(fails ? fails + ' FALHA(S)' : 'E2E CONTA: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
