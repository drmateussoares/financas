// v1.26: cada ponto da Conferência abre o item exato no app (iPhone). Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`;
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true })).newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**', 'https://financas-api.drmateussoares.com/**']) await p.route(host, r => r.abort());
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(path.resolve(__dirname, 'fixtures', 'sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  await p.evaluate(() => { const U = MF.util; MF.app.mutate('cenário', st => {
    st.settings.server.token = 't'.repeat(45); st.bank = { enabled: true, auto: false, links: {}, invLinks: {}, loanLinks: {}, lastSyncAt: new Date().toISOString(), lastItems: [] };
    st.cardInvoices.push({ id: 'fat-velha', cardId: st.cards[0].id, ym: '2026-10', amount: 321, status: 'aberta', dueDate: '2026-10-10', prov: 'banco' });
    st.investments.push({ id: 'tes-35', name: 'Tesouro Exemplo 2035', cls: 'rf_ipca', value: 5000 }, { id: 'sem-pm', name: 'Ação Exemplo', ticker: 'EXMP3', cls: 'rv_br', qty: 10, price: 10, value: 100 });
    st.accounts.push({ id: 'cta-x', name: 'Conta Exemplo X', kind: 'conta', holder: 'pf', balance: 70 });
    const d = U.addDays(U.today(), -40); for (const id of ['dup-1', 'dup-2']) st.transactions.push({ id, date: d, desc: 'PADARIA EXEMPLO', amount: 45.67, dir: 'saida', kind: 'despesa', method: 'pix', category: 'mercado' });
  }, { volatile: true }); MF.app.go('painel'); });
  const title = () => p.locator('#page-title').textContent();
  const inView = sel => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 60 && r.bottom <= innerHeight - 90 && r.left >= -2 && r.right <= innerWidth + 2 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 4)); }, sel); // visível e NÃO coberto pela barra
  const point = t => p.locator('.chk-item', { hasText: t });
  // toque real na posição da tela (a camada do botão cobre o quadrado todo)
  const tap = async loc => { await loc.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(100); const r = await loc.boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
  const back = async () => { await p.click('.hit-bar button:has-text("Voltar à Conferência")'); await p.waitForSelector('.card.saude'); await p.waitForTimeout(250); };
  await p.waitForFunction(() => !document.querySelector('#toasts > *'), null, { timeout: 20000 });
  await p.click('button.pill:has-text("importante")'); await p.waitForTimeout(300);
  ok('Painel → abre já no quadro Saúde dos dados', await p.evaluate(() => { const r = document.querySelector('[data-anchor="saude"]').getBoundingClientRect(); return r.top > -5 && r.top < 300; }));
  // fatura: tocar no quadrado (no texto, não no botão)
  await tap(point('fatura(s) antiga(s)').locator('p')); await p.waitForTimeout(350);
  ok('fatura antiga: tocar no quadrado abre Cartões na linha da fatura', await title() === 'Cartões' && await p.locator('tr.hit[data-row="fat-velha"]').count() === 1);
  ok('o campo Situação está destacado e visível na tela', await inView('.hit-c[data-k="status"]'));
  ok('tocar no quadrado não altera nada', await p.evaluate(() => MF.session.state.cardInvoices.find(v => v.id === 'fat-velha').status) === 'aberta');
  ok('a barra diz o que conferir', /Fatura.*venceu em 10\/10\/2026/.test(await p.locator('.hit-bar').textContent()));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/conf2.png' });
  await back(); ok('"Voltar à Conferência" volta ao mesmo ponto', await title() === 'Conferência' && await inView('[data-chk="invoices"] .chk-t'));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/conf1.png' });
  await point('fatura(s) antiga(s)').locator('button:has-text("Marcar como pagas")').click(); await p.waitForSelector('.modal'); ok('os botões de dentro continuam funcionando', await title() === 'Conferência');
  await p.locator('.modal footer button').first().click(); await p.waitForTimeout(300);
  // investimento sem data
  await point('nenhum banco').locator('button:has-text("Tesouro Exemplo 2035")').click(); await p.waitForTimeout(350);
  ok('valor digitado: abre Investimentos no valor do título certo', await title() === 'Investimentos' && await inView('tr[data-row="tes-35"] .hit-c[data-k="value"], tr[data-row="tes-35"] + tr.more .hit-c[data-k="value"]'));
  await p.locator('.hit-c input').fill('5.275,10'); await p.locator('.hit-c input').press('Tab'); await p.waitForTimeout(400);
  ok('corrigir ali grava o valor e a data', await p.evaluate(() => { const x = MF.session.state.investments.find(v => v.id === 'tes-35'); return x.value === 5275.1 && x.valueDate === MF.util.today(); }));
  ok('depois de editar, o destaque e a barra continuam', await p.locator('tr.hit').count() === 1 && await p.locator('.hit-bar').count() === 1);
  await back(); ok('o item corrigido sai da lista', await point('nenhum banco').locator('button:has-text("Tesouro Exemplo 2035")').count() === 0);
  await point('nenhum banco').locator('button:has-text("Conta Exemplo X")').click(); await p.waitForTimeout(350);
  ok('conta: abre Liquidez no saldo da conta certa', await title() === 'Liquidez diária' && await inView('tr[data-row="cta-x"] .hit-c[data-k="balance"], tr[data-row="cta-x"] + tr.more .hit-c[data-k="balance"]'));
  await p.locator('.hit-c input').fill('80,00'); await p.locator('.hit-c input').press('Tab'); await p.waitForTimeout(400);
  ok('saldo corrigido grava a data', await p.evaluate(() => { const x = MF.session.state.accounts.find(v => v.id === 'cta-x'); return x.balance === 80 && x.balanceDate === MF.util.today(); }));
  await back();
  await point('sem preço médio').locator('button:has-text("EXMP3")').click(); await p.waitForTimeout(350);
  ok('sem preço médio: abre no campo Preço médio', await inView('tr[data-row="sem-pm"] .hit-c[data-k="avgPrice"], tr[data-row="sem-pm"] + tr.more .hit-c[data-k="avgPrice"]')); await back();
  // repetidos
  await point('repetido(s)').locator('.chk-go button:has-text("PADARIA EXEMPLO")').click(); await p.waitForTimeout(350);
  ok('repetidos: abre os Lançamentos no mês certo, com os dois destacados', await title() === 'Despesas' && await p.locator('tr.hit').count() === 2); await back();
  await tap(point('repetido(s)').locator('p')); await p.waitForSelector('.modal >> text=/Possíveis repetidos/'); ok('repetidos: tocar no quadrado abre a comparação lado a lado', true);
  await p.locator('.modal footer button:has-text("Agora não")').click(); await p.waitForTimeout(300);
  // um a um
  await p.evaluate(() => { const U = MF.util; MF.app.mutate('mais pares', st => { const d = U.addDays(U.today(), -20);
    for (const id of ['cons-1', 'cons-2']) st.transactions.push({ id, date: d, desc: 'CONSORCIO EXEMPLO', amount: 650, dir: 'saida', kind: 'despesa', method: 'pix', category: 'outros' });
    for (const id of ['far-1', 'far-2']) st.transactions.push({ id, date: d, desc: 'FARMACIA EXEMPLO', amount: 33, dir: 'saida', kind: 'despesa', method: 'pix', category: 'outros' });
    st.cardInvoices.push({ id: 'fat-velha2', cardId: st.cards[0].id, ym: '2026-09', amount: 222, status: 'aberta', dueDate: '2026-09-10', prov: 'banco' }); }); });
  const li = t => p.locator('.chk-go > li', { hasText: t }); const tx = id => p.evaluate(i => MF.session.state.transactions.some(t => t.id === i), id);
  if (process.env.SHOTS) { await p.locator('[data-chk="dups"]').evaluate(e => e.scrollIntoView()); await p.screenshot({ path: process.env.SHOTS + '/um1.png' }); }
  const c0 = await p.evaluate(() => MF.session.state.meta.contentAt); await p.waitForTimeout(20);
  await li('CONSORCIO').locator('button:has-text("Não é repetido")').click(); await p.waitForTimeout(300);
  ok('"Não é repetido" tira só aquele par da lista e não apaga nada', await li('CONSORCIO').count() === 0 && await li('PADARIA').count() === 1 && await li('FARMACIA').count() === 1 && await tx('cons-1') && await tx('cons-2'));
  ok('a decisão conta como alteração sua (não se perde na sincronização)', await p.evaluate(() => MF.session.state.meta.contentAt) > c0);
  await li('PADARIA').locator('button:has-text("Conferir este")').click(); await p.waitForSelector('.modal >> text=São o mesmo item?'); await p.waitForTimeout(250);
  ok('"Conferir este" mostra só aquele par', await p.locator('.modal .dup-one').count() === 2 && !/FARMACIA/.test(await p.locator('.modal').textContent()));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/um2.png' });
  await p.click('.modal footer button:has-text("É repetido")'); await p.waitForTimeout(400);
  ok('"É repetido" remove um só, sem mexer nos outros', (await tx('dup-1')) !== (await tx('dup-2')) && await tx('far-1') && await tx('far-2') && await tx('cons-1') && await tx('cons-2'));
  await p.evaluate(() => document.querySelector('button[title^="Desfazer"]').click()); await p.waitForTimeout(300);
  ok('Desfazer traz de volta e conta como alteração nova', await tx('dup-1') && await tx('dup-2') && await p.evaluate(() => MF.session.state.meta.contentAt === MF.session.state.meta.updatedAt));
  await li('09/2026').locator('button:has-text("Marcar como paga")').click(); await p.locator('.modal footer button').last().click(); await p.waitForTimeout(400);
  ok('fatura: marca só a escolhida como paga', JSON.stringify(await p.evaluate(() => ['fat-velha', 'fat-velha2'].map(i => MF.session.state.cardInvoices.find(v => v.id === i).status))) === '["aberta","paga"]');
  { const it = p.locator('[data-chk="manual"] .chk-go > li'); const n = await it.count(), nome = await it.first().locator('span').first().textContent();
    await it.first().locator('button:has-text("Está certo assim")').click(); await p.waitForTimeout(300); ok('valor digitado: confirma um só', await it.count() === n - 1 && !(await p.locator('[data-chk="manual"]').textContent()).includes(nome), nome); }
  // pendências
  ok('dados pendentes não cobram a pessoa no Painel', await p.evaluate(() => { MF.app.go('painel'); return !/dados pendentes/.test(document.querySelector('main').innerText); })); await p.evaluate(() => MF.app.goTo('conferencia', { anchor: 'pendencias' })); await p.waitForTimeout(300);
  ok('Conferência abre direto nas Pendências', await p.evaluate(() => { const r = document.querySelector('[data-anchor="pendencias"]').getBoundingClientRect(); return r.top > -5 && r.top < innerHeight - 100; }));
  await tap(p.locator('.pend li', { hasText: 'EXMP3' }).locator('span').nth(1)); await p.waitForTimeout(350);
  ok('pendência: tocar na linha abre o campo certo', await title() === 'Investimentos' && await inView('tr[data-row="sem-pm"] .hit-c[data-k="avgPrice"], tr[data-row="sem-pm"] + tr.more .hit-c[data-k="avgPrice"]'));
  const lost = await p.evaluate(() => { const out = []; for (const m of MF.engine.missing(MF.session.state)) { if (!m.nav || !m.to) continue; MF.app.goTo(m.nav, m.to); if (m.to.ids && !document.querySelector(m.to.cell ? '.hit-c' : 'tr.hit')) out.push(m.text); if (m.to.anchor && !document.querySelector(`[data-anchor="${m.to.anchor}"]`)) out.push(m.text); } return out; });
  ok('todas as pendências encontram o lugar na tela', lost.length === 0, lost.join(' | '));
  await p.evaluate(() => MF.app.goTo('cartoes', { ids: ['fat-velha'], label: 'x' })); await p.click('.hit-bar button[aria-label="Fechar"]'); ok('fechar a barra tira o destaque', await p.locator('.hit,.hit-bar').count() === 0);
  await p.evaluate(() => { MF.app.goTo('cartoes', { ids: ['fat-velha'], label: 'x' }); MF.app.go('painel'); }); ok('mudar de tela pelo menu limpa a barra', await p.locator('.hit-bar').count() === 0);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes da Conferência passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
