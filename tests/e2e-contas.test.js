// v1.29.1: a mesma conta cadastrada e criada pela busca no banco; os dois lados da transferência. Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 393, height: 852 } })).newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**', 'https://financas-api.drmateussoares.com/**']) await p.route(host, r => r.abort());
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = t => p.locator(`.modal footer button:has-text("${t}")`).last().click();
  const setup = (o = {}) => p.evaluate(o => MF.app.mutate('cenário', st => {
    st.meta.checksOk = {}; st.transactions = []; st.medEntries = [];
    st.accounts = [{ id: 'oi', name: 'XP — conta investimento', kind: 'corretora', holder: 'pf', balance: 9000 }, { id: 'od', name: 'XP — conta digital', kind: 'conta', holder: 'pf', balance: 300 }, { id: 'it', name: 'Itaú', kind: 'conta', holder: 'pf', balance: 50 },
      { id: 'n1', name: 'XP · XP ••0001', kind: 'conta', holder: 'pf', balance: 800, prov: 'banco', bankNew: true }, { id: 'n2', name: 'XP · XP ••0001', kind: 'conta', holder: 'pf', balance: 1200, prov: 'banco', bankNew: true }, { id: 'pj', name: 'Mercado Pago PJ', kind: 'conta', holder: 'pj', balance: 0 }];
    st.bank = { enabled: true, links: { b1: 'account:n1', b2: 'account:n2', ...(o.old ? { v1: 'account:od', v2: 'account:oi' } : {}) }, lastItems: [{ institution: 'XP', ok: true, entries: [{ kind: 'account', id: 'b1', name: 'XP', value: 800 }, { kind: 'account', id: 'b2', name: 'XP', value: 1200 }] }] };
    if (o.tx) st.transactions.push({ id: 't1', date: '2026-12-22', desc: 'Transferência recebida da conta investimento', amount: 7000, dir: 'entrada', kind: 'transferencia', method: 'transferencia', accountId: 'n1', extId: 'ofx:pluggy:1' });
  }), o);
  const pairs = () => p.evaluate(() => MF.dups.scan().filter(g => g.kind === 'accounts').map(g => `${g.keep.id}<${g.drop.id}:${g.sure}`).sort().join());
  await setup({ tx: true }); let r = await pairs();
  ok('com um lado importado: digital com digital e investimento com investimento (não pelo saldo)', r === 'od<n1:true,oi<n2:true', r);
  await setup({ tx: true, old: true }); r = await pairs();
  ok('vínculo antigo (banco reconectado) não esconde a repetição', r === 'od<n1:true,oi<n2:true', r);
  await setup(); r = await pairs(); ok('sem nenhuma pista: sugere, mas desmarcado', r.split(',').length === 2 && !/true/.test(r), r);
  await p.evaluate(() => MF.app.mutate('x', st => { st.bank.lastItems[0].entries.push({ id: 'v1' }, { id: 'v2' }); st.bank.links.v1 = 'account:od'; st.bank.links.v2 = 'account:oi'; })); r = await pairs();
  ok('contas que o banco atualiza por códigos diferentes e vivos: não junta', r === '', r);
  await setup({ tx: true, old: true });
  // o outro lado da transferência, na conferência
  p.evaluate(() => MF.importer.reviewOFX('XP', [{ date: '2026-12-22', desc: 'Transferência enviada para a conta digital', amount: -7000, fitid: 'pluggy:2' }], 'Lançamentos novos do banco — teste', { loose: true, accountId: 'n2' })).catch(() => {});
  await p.waitForSelector('.modal >> text=Lançamentos novos do banco'); await p.waitForTimeout(400); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/contas-1.png' });
  ok('explica que é o outro lado da mesma transferência', await p.locator('.modal td[data-k=hint]', { hasText: 'outro lado da mesma transferência' }).count() === 1 && await p.locator('.modal td[data-k=kind] select').inputValue() === 'transferencia');
  const names = await p.locator('.modal select').first().evaluate(x => [...x.options].map(o => o.text));
  ok('contas de nome igual aparecem com o saldo para distinguir', new Set(names).size === names.length && names.filter(n => /0001 — R\$/.test(n)).length === 2, names.join(' | '));
  await modalBtn('Importar'); await p.waitForTimeout(400);
  // juntar pela Conferência
  p.evaluate(() => MF.dups.review()).catch(() => {}); await p.waitForSelector('text=Possíveis repetidos'); await p.waitForTimeout(400); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/contas-2.png' });
  await modalBtn('Corrigir os marcados'); await p.waitForTimeout(400);
  const f = await p.evaluate(() => { const s = MF.session.state; return { a: s.accounts.map(x => `${x.id}:${x.name}:${x.balance}`), l: s.bank.links, t: s.transactions.map(t => t.dir + ':' + t.accountId).sort().join(), left: MF.dups.scan().length, k: s.accounts.find(x => x.id === 'oi').kind }; });
  ok('junta: ficam os nomes que você deu, com o saldo do banco', f.a.join() === 'oi:XP — conta investimento:1200,od:XP — conta digital:800,it:Itaú:50,pj:Mercado Pago PJ:0' && f.k === 'corretora', f.a.join());
  ok('os lançamentos vão para a conta certa e nenhum se perde', f.t === 'entrada:od,saida:oi', f.t);
  ok('fica só o código atual do banco: a próxima busca continua atualizando', JSON.stringify(f.l) === '{"b1":"account:od","b2":"account:oi"}', JSON.stringify(f.l));
  ok('não sobra repetido', f.left === 0);
  await p.evaluate(() => MF.app.doUndo()); ok('Desfazer devolve as 6 contas', await p.evaluate(() => MF.session.state.accounts.length) === 6);
  // à mão
  await setup(); await p.evaluate(() => MF.app.goTo('liquidez', { anchor: 'contas' })); { const m = p.locator('[data-anchor="contas"] .more-b[aria-expanded=false]'); await p.waitForTimeout(300); while (await m.count()) await m.first().click(); } await p.locator('tr[data-row="n2"] + tr.more button:has-text("É repetida?")').click(); await p.waitForSelector('text=Juntar contas');
  const jo = await p.locator('.modal select').evaluate(x => [...x.options].map(o => o.value).join()); ok('à mão: não oferece juntar conta pessoal com a da empresa', jo === ',oi,od,it,n1', jo);
  await p.locator('.modal select').selectOption('oi'); await modalBtn('Juntar'); await p.waitForTimeout(300);
  ok('à mão: junta na conta escolhida', await p.evaluate(() => { const s = MF.session.state; return s.accounts.length === 5 && s.accounts.find(a => a.id === 'oi').balance === 1200 && s.bank.links.b2 === 'account:oi'; }));
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes das contas repetidas passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
