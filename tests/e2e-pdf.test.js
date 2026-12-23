// Testes de navegador: importação de PDF (contracheque, natalina, fatura Itaú, extrato BB) com documentos FICTÍCIOS.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
const pick = async (p, label, file) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(label)]); await fc.setFiles(FX(file)); };
const st = (p, fn) => p.evaluate(fn);
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); await p.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' })); const errs = [], logs = []; p.on('console', m => logs.push(m.type() + ':' + m.text().slice(0, 200)));
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  await pick(p, 'text=Carregar a base inicial', 'sintetico.json'); await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const imp = async f => { await pick(p, 'button:has-text("Importar arquivo")', f); };
  // Contracheque
  await imp('contracheque-ficticio.pdf'); try { await p.waitForSelector('text=Importar contracheque', { timeout: 20000 }); } catch (e) { console.log('DEBUG', JSON.stringify(errs), JSON.stringify(await p.locator('.modal').allInnerTexts()), await p.evaluate(() => document.body.innerText.slice(0, 300)), JSON.stringify(logs)); throw e; }
  ok('contracheque: conferência mostra soma conferida', await p.locator('.modal :text("Conferido: soma das rubricas")').count() === 1);
  await p.click('.modal label.chk input'); await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(400);
  const ps = await st(p, () => { const s = MF.session.state; const x = s.payslips.find(q => q.comp === '2027-01'); const d = s.debts.find(q => q.id === 'cons1'); return { x, d: { remaining: d.remaining, nextDue: d.nextDue }, sal: MF.engine.salaryFor(s, '2027-02') }; });
  const beh = Object.fromEntries((ps.x ? ps.x.items : []).map(q => [q.code, q.behavior + (q.debtId ? ':' + q.debtId : '') + (q.taxable === false ? ':isento' : '')]));
  ok('contracheque: gravado com 6 rubricas', ps.x && ps.x.items.length === 6 && ps.x.net === 6400);
  ok('contracheque: comportamentos sugeridos (cresce/isento/IR/proporcional/empréstimo→dívida)', beh['111101'] === 'cresce' && beh['129005'] === 'fixo:isento' && beh['511001'] === 'ir' && beh['523035'] === 'proporcional' && beh['526002'] === 'emprestimo:cons1', JSON.stringify(beh));
  ok('contracheque: projeção passa a usar a folha de jan/2027', ps.sal.comp === '2027-01', ps.sal.comp);
  ok('contracheque: prazo do consignado atualizado (11, venc. jan/2027)', ps.d.remaining === 11 && ps.d.nextDue.startsWith('2027-01'), JSON.stringify(ps.d));
  // Natalina
  await imp('natalina-ficticia.pdf'); await p.waitForSelector('.modal :text("Gratificação natalina")', { timeout: 20000 }); await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(300);
  const nat = await st(p, () => { const s = MF.session.state; return { n: s.payslips.filter(q => q.kind === 'natalina' && q.importId).length, comp: MF.engine.salaryFor(s, '2027-02').comp }; });
  ok('natalina: registrada sem substituir o salário mensal da projeção', nat.n === 1 && nat.comp === '2027-01', JSON.stringify(nat));
  // Fatura Itaú PDF
  await imp('fatura-itau-ficticia.pdf'); await p.waitForSelector('text=Importar fatura do cartão', { timeout: 20000 });
  ok('fatura PDF: soma conferida com o total da fatura', await p.locator('.modal :text("Conferido: a soma dos lançamentos")').count() === 1);
  await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(400);
  const fat = await st(p, () => { const s = MF.session.state; return { tx: s.transactions.filter(t => t.importId && t.method === 'cartao').map(t => t.desc + '|' + t.category), fut: s.cardItems.filter(t => t.importId).map(t => [t.n, t.total, t.ym]), inv: s.cardInvoices.find(v => v.ym === '2027-02') }; });
  ok('fatura PDF: 3 compras com categorias do banco', fat.tx.length === 3 && fat.tx.includes('MERCADO FICTICIO|mercado') && fat.tx.includes('POSTO FICTICIO|transporte'), JSON.stringify(fat.tx));
  ok('fatura PDF: parcela 3/5 criada para mar/2027 e fatura de fev/2027 = 1.400', fat.fut.length === 1 && fat.fut[0][0] === 3 && fat.fut[0][2] === '2027-03' && fat.inv && fat.inv.amount === 1400, JSON.stringify(fat));
  // Extrato BB
  await imp('extrato-bb-ficticio.pdf'); await p.waitForSelector('text=Atualizar dívida pelo extrato do BB', { timeout: 20000 });
  await p.locator('.modal select').first().selectOption('cons1'); await p.waitForTimeout(150);
  await p.click('.modal button:has-text("Atualizar")'); await p.waitForTimeout(400);
  const d = await st(p, () => { const x = MF.session.state.debts.find(q => q.id === 'cons1'); return { r: x.rateMonthlyPct, bal: x.balance, end: x.endYM, ref: x.contractRef, all: JSON.stringify(x) }; });
  ok('extrato BB: taxa, saldo e término atualizados', d.r === 1.5 && d.bal === 10900 && d.end === '2027-12', JSON.stringify(d));
  ok('extrato BB: número completo do contrato não guardado', d.ref === '…6789' && !d.all.includes('123456789'));
  // DDC (Documento Descritivo de Crédito)
  await imp('ddc-ficticio.pdf'); await p.waitForSelector('text=Atualizar dívida pelo extrato do banco (DDC)', { timeout: 20000 });
  await p.locator('.modal select').first().selectOption('fin1'); await p.waitForTimeout(150); await p.click('.modal button:has-text("Atualizar")'); await p.waitForTimeout(400);
  const dd = await st(p, () => { const x = MF.session.state.debts.find(q => q.id === 'fin1'); return { q: x.payoffQuote, r: x.remaining, n: x.nextDue, rate: x.rateMonthlyPct }; });
  ok('DDC: dívida atualizada (quitação 30.123,45, 38 parcelas, juros 1,3% a.m.)', dd.q === 30123.45 && dd.r === 38 && dd.n === '2027-01-20' && dd.rate === 1.3, JSON.stringify(dd));
  // Desfazer
  await p.locator('.card:has-text("Importações feitas") tr:has-text("extrato-bb-ficticio.pdf") button:has-text("Desfazer")').click();
  await p.locator('.modal button:has-text("Desfazer importação")').click(); await p.waitForTimeout(300);
  ok('desfazer extrato BB restaura a dívida', await st(p, () => { const x = MF.session.state.debts.find(q => q.id === 'cons1'); return x.balance !== 10900 && x.rateMonthlyPct !== 1.5; }));
  await p.locator('.card:has-text("Importações feitas") tr:has-text("contracheque-ficticio.pdf") button:has-text("Desfazer")').click();
  await p.locator('.modal button:has-text("Desfazer importação")').click(); await p.waitForTimeout(300);
  ok('desfazer contracheque restaura folha e prazo', await st(p, () => { const s = MF.session.state; return !s.payslips.some(q => q.comp === '2027-01') && s.debts.find(q => q.id === 'cons1').remaining === 12; }));
  ok('sem erros de JavaScript/CSP (pdf.js carregado localmente)', errs.length === 0, errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E PDF: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
