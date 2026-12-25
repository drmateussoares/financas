// v1.25: extrato conferido (saldo inicial + entradas − saídas = saldo final), saldo da conta pelo extrato
// e recebimentos da conta da empresa conferidos com Rendas → Medicina (sem renda nem imposto em dobro). Dados 100% fictícios.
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
  // conta da empresa com saldo antigo + uma consulta já lançada à mão em Medicina (mesmo valor e dia do Pix do extrato)
  const ids = await p.evaluate(() => { const acc = MF.util.uid(), med = MF.util.uid();
    MF.app.mutate('teste', st => { st.accounts.push({ id: acc, name: 'Mercado Pago PJ', kind: 'conta', holder: 'pj', pjBank: 'mercadopago', balance: 1000, balanceDate: '2026-11-30' });
      st.medEntries.push({ id: med, date: '2026-12-01', gross: 1500, status: 'recebido', type: 'consulta', method: 'pix', source: 'lançado à mão' }); });
    return { acc, med, meds: MF.session.state.medEntries.length }; });
  const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(id => { MF.importer.open({ accountId: id }); }, ids.acc)]);
  await fc2.setFiles(FX('extrato-mp-ficticio.csv'));
  await p.waitForSelector('.modal >> text=/Extrato em planilha/');
  const M = p.locator('.modal').last();
  ok('planilha: confere saldo inicial + entradas − saídas = saldo final', await M.locator('.note-ok', { hasText: 'Todos os lançamentos foram lidos' }).count() === 1, await M.locator('.note').first().textContent());
  ok('oferece atualizar o saldo da conta pelo saldo final do extrato', await M.locator('label.chk', { hasText: 'para R$ 2.650,00' }).count() === 1);
  const kinds = await p.evaluate(() => [...document.querySelectorAll('.modal tbody tr:not(.more)')].map(tr => { const sel = [...tr.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'ja_medicina' || o.value === 'imposto')); return sel ? sel.value : null; }));
  ok('Pix de paciente já lançado à mão → "Já está em Medicina"; venda nova → "lançar em Medicina"', kinds[0] === 'ja_medicina' && kinds[3] === 'medicina', JSON.stringify(kinds));
  ok('saídas da empresa: boleto = despesa da empresa, tarifa = taxa (não desconta de novo)', kinds[1] === 'despesa' && kinds[2] === 'taxa', JSON.stringify(kinds));
  ok('mostra a qual lançamento de Medicina cada recebimento corresponde', await M.locator('tbody tr:not(.more)').first().locator('text=/✓ 01\\/12\\/2026/').count() === 1);
  await modalBtn('Importar'); await p.waitForTimeout(500);
  const st = await p.evaluate(id => { const s = MF.session.state; const a = s.accounts.find(x => x.id === id);
    return { bal: a.balance, date: a.balanceDate, meds: s.medEntries.length, newMed: s.medEntries.filter(e => e.prov === 'doc' && e.date === '2026-12-10').map(e => [e.gross, e.status]), tx: s.transactions.filter(t => t.accountId === id).map(t => [t.kind, t.medEntryId || null]), spent: MF.engine.spentByCategory(s, '2026-12') }; }, ids.acc);
  ok('saldo da conta = saldo final do extrato (R$ 2.650,00 em 10/12)', st.bal === 2650 && st.date === '2026-12-10', JSON.stringify([st.bal, st.date]));
  ok('só o recebimento novo entra em Medicina (bruto, recebido); o já lançado não duplica', st.meds === ids.meds + 1 && st.newMed.length === 1 && st.newMed[0][0] === 500 && st.newMed[0][1] === 'recebido', JSON.stringify(st));
  ok('o lançamento do extrato fica ligado ao de Medicina', st.tx.find(t => t[0] === 'ja_medicina')[1] === ids.med && !!st.tx.find(t => t[0] === 'medicina')[1]);
  ok('movimentos da conta da empresa não entram nos gastos pessoais do mês', !Object.keys(st.spent).length || !Object.values(st.spent).some(v => v === 300 || v === 50), JSON.stringify(st.spent));
  // desfazer devolve o saldo antigo e remove o lançamento criado em Medicina
  await p.evaluate(() => { const s = MF.session.state; const imp = s.imports[s.imports.length - 1]; MF.importer.undo(imp.id); });
  await p.waitForSelector('.modal >> text=Desfazer a importação'); await modalBtn('Desfazer importação'); await p.waitForTimeout(400);
  const u = await p.evaluate(id => { const s = MF.session.state; const a = s.accounts.find(x => x.id === id); return [a.balance, a.balanceDate, s.medEntries.length]; }, ids.acc);
  ok('desfazer: volta o saldo antigo e tira o que entrou em Medicina', u[0] === 1000 && u[1] === '2026-11-30' && u[2] === ids.meds, JSON.stringify(u));
  // leitura por IA que esqueceu as saídas: a conta não fecha e o app avisa antes de importar
  await Promise.all([p.waitForEvent('filechooser'), p.evaluate(id => { MF.importer.open({ accountId: id }); }, ids.acc)]); // escolhe a conta e o PDF segue para a IA
  const r = { kind: 'extrato_bancario', confidence: 0.9, issuer: 'Banco Exemplo', bank_statement: { period_start: '2026-12-01', period_end: '2026-12-10', opening_balance: 1000, closing_balance: 2650, total_in: 2000, total_out: 350,
    transactions: [{ date: '2026-12-01', desc: 'Pagamento Link de pagamento - Cartão de crédito Visa', amount: 1500, dir: 'entrada' }, { date: '2026-12-10', desc: 'Pagamento Point - Cartão de crédito Master', amount: 500, dir: 'entrada' }] } };
  p.evaluate(r => MF.ia.route('extrato-ficticio.pdf', r, { ok: false, issues: ['saldo inicial + entradas − saídas ≠ saldo final'] }, 'teste'), r).catch(() => {});
  await p.waitForSelector('.modal >> text=Leitura por IA');
  ok('resumo da IA mostra quantas entradas e saídas leu', await p.locator('.modal', { hasText: '2 (2 entradas, 0 saídas)' }).count() === 1);
  await modalBtn('Conferir e importar'); await p.waitForSelector('.modal >> text=Importar extrato bancário (lido por IA)');
  const W = p.locator('.modal').last();
  ok('IA sem as saídas: avisa que a conta NÃO fecha e mostra a diferença', await W.locator('.note-warn', { hasText: 'NÃO fecha' }).count() === 1 && await W.locator('.note-warn', { hasText: 'diferença de R$ 350,00' }).count() === 1);
  ok('a conta escolhida antes de mandar o PDF continua escolhida', /Mercado Pago PJ \(empresa\)/.test(await W.locator('label.fld:has-text("De qual conta") select option:checked').textContent()));
  const k2 = await p.evaluate(() => [...document.querySelectorAll('.modal tbody tr:not(.more)')].map(tr => [...tr.querySelectorAll('select')].map(x => x.value)[0]));
  ok('PDF: o recebimento já lançado à mão é reconhecido; o de cartão sem par vai para Medicina', k2[0] === 'ja_medicina' && k2[1] === 'medicina', JSON.stringify(k2));
  await modalBtn('Importar'); await p.waitForSelector('.modal >> text=A conta deste extrato não fecha');
  ok('ao importar, pede confirmação e permite voltar', true); await modalBtn('Voltar'); await p.waitForSelector('.modal >> text=Importar extrato bancário (lido por IA)');
  await modalBtn('Cancelar'); await p.waitForTimeout(300);
  // conta pessoal continua como antes
  const pf = await p.evaluate(() => { const s = MF.session.state; const a = s.accounts.find(x => x.holder !== 'pj'); return a ? a.id : null; });
  if (pf) { p.evaluate(id => MF.importer.reviewOFX('x.ofx', [{ date: '2026-12-05', desc: 'PIX RECEBIDO', amount: 100, fitid: 'f1' }, { date: '2026-12-06', desc: 'SUPERMERCADO', amount: -50, fitid: 'f2' }], null, { accountId: id }), pf).catch(() => {});
    await p.waitForSelector('.modal >> text=Importar extrato bancário (OFX)');
    const k = await p.evaluate(() => [...document.querySelectorAll('.modal tbody tr:not(.more)')].map(tr => [...tr.querySelectorAll('select')].map(s => s.value)));
    ok('conta pessoal: naturezas de sempre (Pix de outra pessoa / despesa), sem Medicina', JSON.stringify(k).includes('terceiro') && JSON.stringify(k).includes('despesa') && !JSON.stringify(k).includes('medicina'), JSON.stringify(k));
    await modalBtn('Cancelar'); }
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do extrato conferido passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
