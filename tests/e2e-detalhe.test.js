// v1.30: entradas item por item, Pix recusado, "Outro: escrever", conta conjunta/de outra pessoa. Dados 100% fictícios.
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
  const shot = async n => { if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: true }); } };
  const T = await p.evaluate(() => { const U = MF.util, d = U.today(); MF.app.mutate('cenário', st => { st.transactions = []; st.medEntries = []; st.extraIncomes = []; st.accounts = [{ id: 'pf', name: 'Banco A', kind: 'conta', holder: 'pf', balance: 1000 }, { id: 'bb', name: 'Banco B', kind: 'conta', holder: 'pf', balance: 400 }]; }); return { d, ym: U.ymNow(), sal: MF.engine.salaryFor(MF.session.state, U.ymNow()).net }; });
  const list = [['Pix - Enviado 12:45 LOJA FICTICIA', -66, 'a'], ['Pix - Rejeitado 12:45 CONTA DO RECEBEDOR INDISPO', 66, 'b'], ['Pix - Enviado LOJA FICTICIA', -30, 'c'], ['Pix - Recebido FULANA FICTICIA', 500, 'd'], ['Pix - Recebido BELTRANO', 90, 'e']].map(([desc, amount, x]) => ({ date: T.d, desc, amount, fitid: 'pluggy:' + x }));
  const row = t => p.locator('.modal tbody tr').filter({ has: p.locator('td[data-k=desc]', { hasText: t }) }), sel = l => l.locator('td[data-k=kind] select');
  p.evaluate(l => MF.importer.reviewOFX('B', l, 'Lançamentos novos do banco — B', { loose: true, accountId: 'bb' }), list).catch(() => {}); await p.waitForSelector('.modal >> text=Lançamentos novos do banco');
  ok('Pix recusado: a volta e a ida se anulam sozinhas', await sel(row('Rejeitado')).inputValue() === 'estorno' && await sel(row('Enviado 12:45')).inputValue() === 'estorno' && await sel(row('Enviado LOJA')).inputValue() === 'despesa');
  await sel(row('BELTRANO')).selectOption('escrever'); await p.waitForSelector('text=O que é este lançamento?'); await p.locator('.modal').last().locator('input[type=text]').first().fill('Caução devolvida'); await p.locator('.modal').last().locator('footer .primary').click(); await p.waitForTimeout(300);
  ok('"Outro": escreve com as próprias palavras e aparece na lista', /“Caução devolvida” \(não soma\)/.test(await sel(row('BELTRANO')).evaluate(x => x.selectedOptions[0].text)));
  await sel(row('FULANA')).selectOption('receita'); await shot('det-1'); await modalBtn('Importar'); await p.waitForTimeout(500);
  const k = () => p.evaluate(ym => { const s = MF.session.state, E = MF.engine, m = E.monthCalc(s, ym); return { k: s.transactions.map(t => t.kind + (t.kindNote || '')).sort().join(), inn: m.bankIn, sp: MF.util.sum(Object.values(E.spentByCategory(s, ym))), cash: E.balances(s).cash }; }, T.ym);
  let r = await k(); ok('só a receita real soma; o Pix recusado não vira gasto nem renda', r.inn === 500 && r.sp === 30 && r.k === 'despesa,estorno,estorno,neutroCaução devolvida,receita', JSON.stringify(r));
  // Painel → item por item
  await p.evaluate(() => MF.app.go('painel')); await p.locator('.kpi:has-text("Entradas do mês")').click(); await p.waitForTimeout(300);
  ok('tocar em "Entradas do mês" abre a lista do que está somando', await p.locator('[data-anchor="inc-banco"] tr', { hasText: 'FULANA' }).count() === 1 && await p.locator('[data-anchor="inc-fora"]').count() === 1);
  const kp = await p.evaluate(() => { const v = [...document.querySelectorAll('#main .kpi .kpi-v')].map(x => MF.util.parseNum(x.textContent)); return Math.abs(v[0] - v.slice(1).reduce((a, b) => a + b, 0)); }); ok('as partes somam o total mostrado', kp < 0.02, String(kp));
  ok('iPhone: nada escapa para o lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await shot('det-2');
  // conta conjunta e de outra pessoa
  const hold = p.locator('[data-anchor="inc-contas"] tr[data-row="bb"] td[data-k=holder] select');
  await hold.selectOption('conj'); await p.waitForTimeout(300); r = await k(); ok('conjunta: conta só a minha parte (50%) em renda, gasto e saldo', r.inn === 250 && r.sp === 15 && r.cash === 1200, JSON.stringify(r));
  await p.evaluate(() => MF.app.mutate('x', s => { s.accounts[1].myPct = 25; })); r = await k(); ok('conjunta com 25%', r.inn === 125 && r.cash === 1100, JSON.stringify(r));
  await hold.selectOption('outro'); await p.waitForTimeout(300); r = await k(); ok('de outra pessoa: nada soma', r.inn === 0 && r.sp === 0 && r.cash === 1000, JSON.stringify(r));
  ok('os lançamentos continuam guardados', await p.evaluate(() => MF.session.state.transactions.length) === 5); await hold.selectOption('pf');
  // corrigir na própria tela, e avisos
  await p.evaluate(d => MF.app.mutate('x', s => { const t = (id, desc, amount, dir, kind, accountId) => s.transactions.push({ id, date: d, desc, amount, dir, kind, method: 'transferencia', accountId, category: 'outros', scope: 'pessoal' });
    t('v1', 'Pix - Rejeitado antigo', 77, 'entrada', 'receita', 'bb'); t('v0', 'Pix - Enviado antigo', 77, 'saida', 'despesa', 'bb'); t('w1', 'TED recebida', 800, 'entrada', 'receita', 'bb'); t('w0', 'TED enviada', 800, 'saida', 'transferencia', 'pf');
    s.medEntries.push({ id: 'm1', date: d, gross: 300, status: 'recebido', source: 'A' }, { id: 'm2', date: d, gross: 300, status: 'recebido', source: 'B' }); }), T.d);
  const F = await p.evaluate(ym => MF.engine.incomeFlags(MF.session.state, ym), T.ym);
  ok('avisa o que parece errado: devolução, transferência e consulta em dobro', /recusado/.test(F.v1) && /Banco A/.test(F.w1) && /outro recebimento/.test(F.m2) && !F.m1, JSON.stringify(F));
  const first = await p.locator('[data-anchor="inc-banco"] tbody tr').first().getAttribute('data-row'); ok('os suspeitos vêm primeiro', ['v1', 'w1'].includes(first), first);
  await p.locator('tr[data-row="w1"] td[data-k=kind] select').selectOption('transferencia'); await p.waitForTimeout(300); ok('mudar "O que é" ali mesmo atualiza o total', (await k()).inn === 577);
  ok('Qualidade dos dados aponta devolução antiga contada como receita', await p.evaluate(() => MF.checks.run().some(f => f.id === 'backs'))); await p.evaluate(() => MF.importer.fixBacks());
  ok('"Corrigir" tira da receita e do gasto', await p.evaluate(() => { const g = i => MF.session.state.transactions.find(t => t.id === i).kind; return g('v1') === 'estorno' && g('v0') === 'estorno'; }) && (await k()).inn === 500);
  // média do dia a dia: sem parcelas nem contas fixas
  const avg = await p.evaluate(() => { const s = MF.util.clone(MF.session.state), ym = MF.util.addM(MF.util.ymNow(), -1), t = (amount, category) => ({ id: amount, date: ym + '-10', dir: 'saida', kind: 'despesa', category, amount, desc: 'x', scope: 'pessoal', method: 'transferencia', accountId: 'pf' });
    s.expenses = [{ id: 'e', name: 'Aluguel', amount: 3000, category: 'moradia' }]; s.debts = [{ id: 'd', name: 'Carro', payment: 1234, remaining: 5 }]; s.consortia = []; s.transactions = [t(1000, 'mercado'), t(2000, 'dividas'), t(3000, 'moradia'), t(1234, 'compras'), t(50, 'moradia')]; return MF.engine.variableActuals(s, 3).avg; });
  ok('"Gasto real" do dia a dia não soma parcelas nem contas fixas (1.050)', avg === 1050, String(avg));
  // desfazer importação devolve a saída anulada depois
  await p.evaluate(d => MF.app.mutate('x', s => s.transactions.push({ id: 'z0', date: d, desc: 'Pix enviado Z', amount: 41, dir: 'saida', kind: 'despesa', method: 'transferencia', accountId: 'pf', category: 'outros' })), T.d);
  p.evaluate(d => MF.importer.reviewOFX('Z', [{ date: d, desc: 'Pix devolvido Z', amount: 41, fitid: 'z1' }], 'Extrato Z', { accountId: 'pf' }), T.d).catch(() => {}); await p.waitForSelector('text=Extrato Z'); await modalBtn('Importar'); await p.waitForTimeout(400);
  const z = () => p.evaluate(() => MF.session.state.transactions.find(t => t.id === 'z0').kind); ok('devolução anula a saída que já estava no app', await z() === 'estorno');
  p.evaluate(() => MF.importer.undo(MF.session.state.imports.slice(-1)[0].id)).catch(() => {}); await p.waitForTimeout(200); await modalBtn('Desfazer importação'); await p.waitForTimeout(400); ok('desfazer a importação devolve o gasto', await z() === 'despesa');
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do detalhe das entradas passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
