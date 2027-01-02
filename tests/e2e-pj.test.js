// v1.24: conta da empresa (PJ) guiada + extrato em planilha (CSV/Excel). Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**', 'https://financas-api.drmateussoares.com/**']) await p.route(host, r => r.abort());
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = t => p.locator(`.modal footer button:has-text("${t}")`).last().click();
  // pontos de entrada
  await p.evaluate(() => MF.app.go('patrimonio')); await p.waitForSelector('.card:has-text("Tem empresa (CNPJ)?")');
  ok('Patrimônio: sem conta PJ, convida a adicionar', await p.locator('button:has-text("Adicionar conta da empresa")').count() === 1);
  await p.evaluate(() => MF.app.go('config')); ok('Configurações → Bancos tem o botão da conta da empresa', await p.locator('button:has-text("Conta da empresa (PJ)")').count() >= 1);
  await p.evaluate(() => MF.app.go('liquidez')); await p.waitForSelector('[data-anchor="contas"]');
  await p.locator('[data-anchor="contas"] button:has-text("Conta da empresa (PJ)")').click(); await p.waitForSelector('.modal >> text=Adicionar conta da empresa (PJ)');
  ok('assistente explica por que a PJ não vem pelo Meu Pluggy', await p.locator('.modal', { hasText: 'só traz contas do seu CPF' }).count() === 1);
  ok('Mercado Pago já vem escolhido e o nome sugerido', await p.locator('.modal input[aria-label="Nome da conta"]').inputValue() === 'Mercado Pago PJ');
  await p.locator('.modal .pick-b:has-text("PagBank")').click(); ok('trocar o banco troca o nome sugerido', await p.locator('.modal input[aria-label="Nome da conta"]').inputValue() === 'PagBank PJ');
  await p.locator('.modal .pick-b:has-text("Mercado Pago")').click();
  await p.locator('.modal input[aria-label="Saldo atual"]').fill('1.000,00');
  await modalBtn('Criar a conta'); await p.waitForSelector('.modal >> text=Extrato de Mercado Pago PJ');
  const acc = await p.evaluate(() => MF.session.state.accounts.find(a => a.name === 'Mercado Pago PJ'));
  ok('conta criada como Empresa (PJ), com o saldo informado', acc && acc.holder === 'pj' && acc.balance === 1000 && acc.pjBank === 'mercadopago', JSON.stringify(acc));
  ok('mostra como baixar o extrato no Mercado Pago (csv, não PDF)', await p.locator('.modal', { hasText: 'Gerar novo extrato' }).count() === 1 && await p.locator('.modal', { hasText: '.csv' }).count() === 1);
  const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('.modal button:has-text("Escolher arquivo ou prints")')]); await fc2.setFiles(FX('extrato-mp-ficticio.csv'));
  await p.waitForSelector('.modal >> text=Extratos para importar');
  ok('o guia fecha e a revisão já vem ligada à conta da empresa', await p.locator('.overlay').count() === 1 && /Mercado Pago PJ \(empresa\)/.test(await p.locator('.modal label.fld:has-text("De qual conta") select option:checked').textContent()));
  ok('lê o CSV do Mercado Pago (pula o bloco de saldo do topo): 4 lançamentos', await p.locator('.modal tbody tr:not(.more)').count() === 4, String(await p.locator('.modal tbody tr:not(.more)').count()));
  await modalBtn('Importar tudo'); await p.waitForTimeout(500);
  const tx = await p.evaluate(id => MF.session.state.transactions.filter(t => t.accountId === id).map(t => [t.date, t.dir, t.amount, t.scope]), acc.id);
  ok('lançamentos com data, sentido e valor certos, como Profissional', tx.length === 4 && tx.some(t => t[0] === '2026-12-01' && t[1] === 'entrada' && t[2] === 1500) && tx.some(t => t[0] === '2026-12-03' && t[1] === 'saida' && t[2] === 300) && tx.every(t => t[3] === 'profissional'), JSON.stringify(tx));
  // importar de novo: não duplica
  await p.evaluate(() => MF.app.go('liquidez')); await p.waitForSelector('[data-anchor="contas"]');
  { const m = p.locator('[data-anchor="contas"] .more-b[aria-expanded=false]'); while (await m.count()) await m.first().click(); }
  await p.locator('[data-anchor="contas"] button:has-text("Importar extrato")').first().click(); await p.waitForSelector('.modal >> text=Extrato de Mercado Pago PJ');
  const [fc3] = await Promise.all([p.waitForEvent('filechooser'), p.click('.modal button:has-text("Escolher arquivo ou prints")')]); await fc3.setFiles(FX('extrato-mp-ficticio.csv'));
  await p.waitForSelector('.modal >> text=Extratos para importar');
  ok('na tabela de contas, a conta PJ tem o botão "Importar extrato"; reimportar marca tudo como já importado', await p.evaluate(() => [...document.querySelectorAll('.modal tbody input[type=checkbox]')].every(x => !x.checked)));
  await modalBtn('Cancelar');
  // outros formatos de planilha
  const variants = await p.evaluate(() => {
    const P = MF.importer.parseStatement, C = t => MF.importer.parseCSV(new TextEncoder().encode(t));
    const a = P(C('Data,Descrição,Valor\n02/12/2026,PIX ENVIADO,"-1,234.56"\n04/12/2026,TED RECEBIDA,"2,000.00"\n'));
    const b2 = P([['Extrato da conta'], [], ['Data', 'Histórico', 'Crédito', 'Débito', 'Saldo'], [46357, 'Recebimento', '250,00', '', '1.250,00'], ['06/12/2026', 'Tarifa', '', '12,90', '1.237,10']]);
    const c = P([['Nome', 'Idade'], ['x', 1]]);
    return { a, b2, c };
  });
  ok('CSV com vírgula e número americano (1,234.56)', variants.a && variants.a.length === 2 && variants.a[0].amount === -1234.56 && variants.a[1].amount === 2000, JSON.stringify(variants.a));
  ok('planilha com colunas Crédito/Débito e data serial do Excel', variants.b2 && variants.b2.length === 2 && variants.b2[0].amount === 250 && /^\d{4}-\d{2}-\d{2}$/.test(variants.b2[0].date) && variants.b2[1].amount === -12.9, JSON.stringify(variants.b2));
  ok('planilha sem data/valor: não inventa lançamentos', variants.c === null);
  // Qualidade dos dados: lembrar de importar
  const pid = await p.evaluate(() => { const id = MF.util.uid(); MF.app.mutate('pj 2', st => { st.accounts.push({ id, name: 'PagBank PJ', kind: 'conta', holder: 'pj', pjBank: 'pagbank', balance: 0 }); }); return id; });
  ok('Qualidade dos dados lembra de importar o extrato da conta PJ sem lançamentos no mês', await p.evaluate(() => MF.checks.run().some(f => /PagBank PJ: sem extrato/.test(f.title))) && await p.evaluate(() => !MF.checks.run().some(f => /Mercado Pago PJ: sem extrato/.test(f.title))));
  await p.evaluate(() => MF.app.go('patrimonio')); await p.waitForSelector('.card:has-text("Caixa da empresa")');
  ok('Patrimônio → Empresa (PJ): botão de importar extrato de cada conta', await p.locator('button:has-text("Importar extrato: PagBank PJ")').count() === 1);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes da conta da empresa passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
