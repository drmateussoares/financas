// v1.21: adicionar banco pelo app (assistente), contas da empresa (PJ), Saúde dos dados e aparelho só leitura.
// Servidor SIMULADO, dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', TOKEN = 'tok'.repeat(15);
const iso = d => d.toISOString().slice(0, 10), addD = n => iso(new Date(Date.now() + n * 864e5));
const IPJ = 'abcdef12-3456-4789-8abc-def123456789', IPF = '0f0f0f0f-1111-4222-8333-444455556666';
const srv = { items: [{ id: IPF, institution: 'Banco Pessoa', source: 'servidor', status: 'UPDATED', business: false }], posts: [], dels: [] };
const bankData = () => ({ fetchedAt: new Date().toISOString(), from: addD(-90), items: [
  { id: IPF, institution: 'Banco Pessoa', ok: true, status: 'UPDATED', lastUpdatedAt: new Date().toISOString(), consentExpiresAt: new Date(Date.now() + 10 * 864e5).toISOString(), accounts: [], loans: [],
    investments: [{ id: 'v-cdb', type: 'FIXED_INCOME', subtype: 'CDB', name: 'CDB EXEMPLO', balance: 1500 }] },
  ...(srv.items.some(i => i.id === IPJ) ? [{ id: IPJ, institution: 'Banco Empresa PJ', ok: true, status: 'UPDATED', lastUpdatedAt: new Date().toISOString(), investments: [], loans: [], accounts: [
    { id: 'acc-pj', type: 'BANK', name: 'Conta Empresa', last4: '7777', balance: 8000, transactions: [{ id: 'pj-t1', date: addD(-2), desc: 'TARIFA EXEMPLO', amount: -50, type: 'DEBIT', status: 'POSTED' }] }] }] : [])] });
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route('https://meu.pluggy.ai/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Meu Pluggy (simulado)</p>' }));
  await p.route(API + '/**', route => { const rq = route.request(), u = new URL(rq.url()), m = rq.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/health') return json(route, { ok: true, bank: true });
    if (u.pathname === '/v1/bank/items' && m === 'GET') return json(route, { items: srv.items });
    if (u.pathname === '/v1/bank/items' && m === 'POST') { const bd = rq.postDataJSON(); srv.posts.push(bd); if (bd.itemId !== IPJ) return json(route, { error: 'A Pluggy não encontrou essa conexão.' }, 404);
      const it = { id: IPJ, institution: bd.label || 'Banco Empresa PJ', source: 'app', status: 'UPDATED', business: true }; srv.items.push(it); return json(route, { item: it }); }
    if (u.pathname.startsWith('/v1/bank/items/') && m === 'DELETE') { const id = decodeURIComponent(u.pathname.split('/').pop()); srv.dels.push(id); srv.items = srv.items.filter(i => i.id !== id); return json(route, { ok: true }); }
    if (u.pathname === '/v1/bank') return json(route, bankData());
    return json(route, { error: 'x' }, 404); });
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = t => p.locator(`.modal footer button:has-text("${t}")`).last().click();
  await p.evaluate(tok => MF.app.mutate('par', st => { st.settings.server.token = tok; st.settings.server.deviceName = 'teste'; st.bank = { enabled: true, auto: false, autoImport: false, links: {}, invLinks: {}, loanLinks: {} }; }, { volatile: true }), TOKEN);
  ok('migração: contas e cartões da base ficam como pessoais', await p.evaluate(() => MF.session.state.schemaVersion === 2 && MF.session.state.accounts.every(a => a.holder === 'pf')));

  // ---------- Bancos conectados + assistente ----------
  await p.evaluate(() => MF.app.go('config')); await p.click('button:has-text("Bancos conectados")'); await p.waitForSelector('.modal >> text=Bancos conectados à Lobeira');
  ok('lista as conexões com a situação de cada uma', await p.locator('.modal tbody tr', { hasText: 'Banco Pessoa' }).count() === 1 && await p.locator('.modal tbody tr', { hasText: 'atualizado' }).count() === 1);
  ok('conexão feita no servidor não tem botão de remover', await p.locator('.modal tbody tr', { hasText: 'Banco Pessoa' }).locator('button:has-text("Remover")').count() === 0);
  await modalBtn('Adicionar banco'); await p.waitForSelector('.modal >> text=Cole o ID aqui');
  ok('assistente mostra os 4 passos e o link para o Meu Pluggy (nova aba, sem repassar a origem)', await p.locator('.modal ol.wiz > li').count() === 4 && await p.locator('.modal a[href="https://passport.pluggy.ai"][target="_blank"][rel~="noopener"]').count() === 1);
  await p.locator('.modal input[aria-label="ID da conexão"]').fill('cole-errado'); await p.waitForTimeout(100);
  ok('enquanto digita: avisa que ainda não é um ID', /Ainda não parece/.test(await p.locator('.modal small.muted.d-block').textContent()));
  await p.locator('.modal input[aria-label="ID da conexão"]').fill('itemId: ' + IPJ.toUpperCase() + '  '); await p.waitForTimeout(100);
  ok('texto colado com sobra: reconhece o ID dentro dele', (await p.locator('.modal small.muted.d-block').textContent()).includes(IPJ));
  await p.locator('.modal input[aria-label="Nome para mostrar (opcional)"]').fill('Empresa Exemplo');
  await modalBtn('Conferir e adicionar'); await p.waitForSelector('text=/Empresa Exemplo \\(empresa\\) conectado/');
  ok('envia só o ID limpo e o nome (nada de senha)', srv.posts.length === 1 && srv.posts[0].itemId === IPJ && srv.posts[0].label === 'Empresa Exemplo' && Object.keys(srv.posts[0]).sort().join() === 'itemId,label', JSON.stringify(srv.posts));
  ok('guarda que a conexão é de empresa', await p.evaluate(id => MF.session.state.bank.itemMeta[id].business === true, IPJ));
  await modalBtn('Buscar agora'); await p.waitForSelector('text=Seus bancos no app');
  const sel = p.locator('.modal label.fld', { hasText: 'Conta Empresa' }).locator('select');
  ok('conta de um banco que ainda não existe no app: já vem marcada para entrar', await sel.inputValue() === 'new');
  await sel.selectOption('new');
  await p.locator('.modal label.fld', { hasText: 'CDB EXEMPLO' }).locator('select').selectOption('ignore');
  await modalBtn('Está certo');
  await p.waitForSelector('text=grupo(s) para conferir'); await modalBtn('Conferir');
  await p.waitForSelector('.modal >> text=De qual conta é este extrato?');
  ok('lançamentos da conta do banco já vêm ligados à conta certa (a da empresa)', /\(empresa\)/.test(await p.locator('.modal label.fld:has-text("De qual conta") select option:checked').textContent()));
  await modalBtn('Importar'); await p.waitForTimeout(600);
  const pj = await p.evaluate(() => { const s = MF.session.state, a = s.accounts.find(x => x.holder === 'pj'); const t = s.transactions.find(x => x.desc === 'TARIFA EXEMPLO'); return { a, t, B: MF.engine.balances(s) }; });
  ok('conta criada a partir de conexão de empresa fica como PJ', pj.a && pj.a.balance === 8000, JSON.stringify(pj.a));
  ok('lançamento da conta da empresa entra como Profissional e ligado à conta', pj.t && pj.t.scope === 'profissional' && pj.t.accountId === pj.a.id, JSON.stringify(pj.t));
  ok('caixa da empresa fica à parte das suas contas', pj.B.pjCash === 8000 && !pj.B.pjIncluded);
  await p.evaluate(() => MF.app.go('painel')); await p.waitForSelector('button.kpi.link');
  { const tx = await p.locator('button.kpi.link', { hasText: 'Saldos em contas' }).textContent(); ok('Painel: "Saldos em contas" mostra a empresa à parte', /empresa R\$\s?8\.000,00 \(à parte\)/.test(tx), tx); }
  await p.evaluate(() => MF.app.go('patrimonio')); await p.waitForSelector('text=Empresa (PJ)');
  const n0 = await p.evaluate(() => MF.engine.balances(MF.session.state).net);
  await p.locator('.card', { hasText: 'Empresa (PJ)' }).locator('input[type=checkbox]').check(); await p.waitForTimeout(300);
  ok('Patrimônio: opção de somar a empresa funciona', await p.evaluate(n => MF.engine.balances(MF.session.state).net === n + 8000, n0));
  await p.locator('.card', { hasText: 'Empresa (PJ)' }).locator('input[type=checkbox]').uncheck(); await p.waitForTimeout(200);
  // OFX: escolher a conta da empresa
  const pjId = pj.a.id;
  const ofx = p.evaluate(() => MF.importer.reviewOFX('extrato.ofx', [{ date: '2026-12-01', amount: -120, desc: 'CONTADOR EXEMPLO', fitid: 'f-pj-1' }]));
  await p.waitForSelector('.modal >> text=De qual conta é este extrato?');
  await p.locator('.modal label.fld:has-text("De qual conta") select').selectOption(pjId); await modalBtn('Importar'); await ofx;
  ok('extrato OFX importado na conta da empresa: Profissional', await p.evaluate(id => { const t = MF.session.state.transactions.find(x => x.desc === 'CONTADOR EXEMPLO'); return t && t.scope === 'profissional' && t.accountId === id; }, pjId));
  // remover conexão adicionada pelo app
  await p.evaluate(() => MF.app.go('config')); await p.click('button:has-text("Bancos conectados")'); await p.waitForSelector('.modal tbody tr:has-text("Empresa Exemplo")');
  await p.locator('.modal tbody tr', { hasText: 'Empresa Exemplo' }).locator('button:has-text("Remover")').click();
  await p.waitForSelector('.modal >> text=/Remover a conexão/'); await modalBtn('Remover'); await p.waitForSelector('.modal >> text=Bancos conectados à Lobeira');
  ok('remover: chama o servidor e a lista atualiza', srv.dels.join() === IPJ && await p.locator('.modal tbody tr', { hasText: 'Empresa Exemplo' }).count() === 0);
  ok('uma janela por vez (a lista antiga fechou)', await p.locator('.overlay').count() === 1, String(await p.locator('.overlay').count()));
  await modalBtn('Fechar');

  // ---------- Saúde dos dados ----------
  await p.evaluate(() => MF.app.mutate('cenário saúde', st => {
    st.investments.push({ id: 'sem-pm', name: 'Ação Exemplo', ticker: 'EXMP3', cls: 'rv_br', qty: 10, price: 10, value: 100 });
    st.investments.push({ id: 'qtd-ruim', name: 'Fundo Exemplo', ticker: 'FUND11', cls: 'rv_br', qty: 10, price: 10, value: 150, avgPrice: 9 });
  }));
  await p.evaluate(() => MF.app.go('conferencia')); await p.waitForSelector('.card.saude');
  const titles = await p.locator('.chk-item b').allTextContents();
  ok('aponta o que o banco informa e não está no app (CDB ignorado)', titles.some(t => /Banco Pessoa informa 1 item/.test(t)), titles.join(' | '));
  ok('aponta ação sem preço médio', titles.some(t => /sem preço médio/.test(t)));
  ok('aponta quantidade × cotação que não bate', titles.some(t => /Quantidade × cotação/.test(t)));
  ok('aponta autorização do banco perto de vencer', titles.some(t => /autorização vence em/.test(t)));
  ok('conferência banco × app por instituição', /Banco Pessoa.*informa R\$\s1\.500,00/.test(await p.locator('.card.saude details').textContent()));
  await p.locator('.chk-item', { hasText: 'Banco Pessoa informa' }).locator('button:has-text("Está certo assim")').click(); await p.waitForTimeout(300);
  ok('"Está certo assim" some com o ponto', await p.locator('.chk-item', { hasText: 'Banco Pessoa informa' }).count() === 0);
  await p.evaluate(() => MF.app.mutate('banco mudou', st => { st.bank.lastItems.find(i => i.institution === 'Banco Pessoa').entries.find(e => e.id === 'v-cdb').value = 2500; }, { volatile: true }));
  ok('…mas volta se a situação mudar (valor diferente)', await p.locator('.chk-item', { hasText: 'Banco Pessoa informa' }).count() === 1);
  await p.evaluate(() => MF.app.go('painel')); await p.waitForTimeout(200);
  ok('Painel mostra quantos pontos há para conferir', /\d+ pontos? importantes?/.test(await p.locator('button.pill', { hasText: 'importante' }).textContent()));

  // ---------- aparelho desatualizado: só leitura ----------
  await p.evaluate(() => MF.app.mutate('simula aparelho esquecido no GitHub', st => { st.meta.movedToServerAt = new Date().toISOString(); st.settings.server.token = ''; st.settings.sync = { ...st.settings.sync, enabled: true, provider: 'gist', token: 'x', gistId: 'g', auto: false }; }, { volatile: true }));
  await p.evaluate(() => MF.app.go('painel')); await p.waitForTimeout(200);
  ok('aviso diz que o aparelho está só para leitura', await p.locator('.banner.warn', { hasText: 'só para leitura' }).count() === 1);
  const before = await p.evaluate(() => MF.session.state.profile.name);
  await p.evaluate(() => MF.app.mutate('edição', st => { st.profile.name = 'Não Deveria Mudar'; }));
  ok('edição bloqueada, com explicação', await p.evaluate(() => MF.session.state.profile.name) === before && await p.locator('text=/só para leitura\\. Passe para o servidor/').count() >= 1);
  await p.evaluate(() => MF.app.mutate('tema', st => { st.settings.theme = 'claro'; }, { volatile: true }));
  ok('ajustes técnicos (tema, conexão) continuam liberados', await p.evaluate(() => MF.session.state.settings.theme === 'claro'));
  ok('Saúde dos dados mostra o aparelho desatualizado (sem "Está certo assim")', await p.evaluate(() => { const f = MF.checks.run().find(x => x.id === 'device'); return !!f && f.noOk === true; }));
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes da v1.21 passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
