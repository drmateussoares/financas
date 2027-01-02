// Testes de navegador da Fase 2 (dados fictícios): manter conectado, histórico de versões,
// ocultar valores, Liberdade Financeira, liquidez, importadores (fatura XLSX, notas XLSX, OFX) e desfazer.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path'), fs = require('fs');
const PORT = process.env.PORT || 8765, URL = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
const pick = async (p, label, file) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(label)]); await fc.setFiles(FX(file)); };
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); await p.route(/brapi\.dev|api\.bcb\.gov\.br|api\.coingecko\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' })); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  await pick(p, 'text=Carregar a base inicial', 'sintetico.json'); await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  // Manter conectado
  ok('padrões: inatividade 30 min, lembrar 12 h', await p.evaluate(() => MF.session.state.settings.autoLockMin === 30 && MF.session.state.settings.rememberHours === 12));
  await p.reload(); await p.waitForSelector('#page-title', { timeout: 15000 }); ok('recarregar: entra sem pedir senha (lembrado)', !(await p.locator('.auth-form button:has-text("Entrar")').count()));
  const leaked = await p.evaluate(async () => { const r = await MF.idb.get('remember'); return { type: r.key.constructor.name, extractable: r.key.extractable, json: JSON.stringify(r) }; });
  ok('chave lembrada é CryptoKey não exportável', leaked.type === 'CryptoKey' && leaked.extractable === false);
  ok('senha não é guardada', !leaked.json.includes(PASS));
  await p.click('[data-user-btn]'); await p.click('button[title^="Bloquear agora"]'); await p.waitForSelector('.auth-form button:has-text("Entrar")');
  await p.reload(); await p.waitForSelector('.auth-form button:has-text("Entrar")'); ok('"Bloquear agora" desconecta (recarregar pede senha)', true);
  await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(1).press('Enter'); await p.waitForSelector('#page-title');
  await p.evaluate(() => MF.app.setRemember(0)); await p.reload(); await p.waitForSelector('.auth-form button:has-text("Entrar")'); ok('"Manter conectado" desligado: pede senha', true);
  await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(1).press('Enter'); await p.waitForSelector('#page-title');
  ok('validade vencida não entra', await p.evaluate(async () => { await MF.app.setRemember(1); const r = await MF.idb.get('remember'); r.exp = Date.now() - 1; await MF.idb.put('remember', r); return !(await MF.session.tryResume()); }));
  // Ocultar valores
  await p.click('button[title^="Ocultar/mostrar"]'); ok('ocultar valores ativa o desfoque', await p.evaluate(() => document.documentElement.classList.contains('hide-values')));
  await p.click('button[title^="Ocultar/mostrar"]'); ok('mostrar valores de novo', !(await p.evaluate(() => document.documentElement.classList.contains('hide-values'))));
  // Liberdade financeira
  await p.click('.side .nav-i[data-r="liberdade"]'); await p.waitForSelector('text=Ano a ano');
  ok('Liberdade financeira: abre com KPIs, ano a ano e simulações', (await p.locator('.kpi').count()) >= 9 && await p.locator('text=Investir as parcelas liberadas').isVisible());
  const fr = await p.evaluate(() => { const s = MF.session.state, ser = MF.freedom.series(s); const last = ser.months[ser.months.length - 1]; return { base: ser.base, lastTotal: last.total, lastYM: last.ym, mono: ser.months.every(m => m.freed >= 0) }; });
  ok('compromissos caem até o horizonte e liberado ≥ 0', fr.lastTotal <= fr.base && fr.mono && fr.lastYM >= '2035-12', JSON.stringify(fr));
  // Liquidez
  await p.click('.side .nav-i[data-r="liquidez"]'); await p.waitForSelector('text=Limite para gastos extras');
  await p.click('.tab:has-text("365 dias")'); await p.waitForSelector('text=Resumo mensal'); ok('liquidez 365 dias com resumo mensal', true);
  await p.click('.tab:has-text("Semanal")'); await p.waitForSelector('text=Resumo semanal'); ok('resumo semanal', true);
  // Importar fatura XLSX
  await p.click('.side .nav-i[data-r="conferencia"]'); await p.waitForSelector('text=Importar arquivo');
  const nTx0 = await p.evaluate(() => MF.session.state.transactions.length), nIt0 = await p.evaluate(() => MF.session.state.cardItems.length);
  await pick(p, 'button:has-text("Importar arquivo")', 'fatura-ficticia.xlsx'); await p.waitForSelector('text=Importar fatura do cartão');
  ok('fatura: 3 compras a registrar, pagamento ignorado', /\n3\b/.test(await p.locator('.modal .kpi').first().innerText()), await p.locator('.modal .kpi').first().innerText());
  await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => { const s = MF.session.state; return { tx: s.transactions.filter(t => t.importId).map(t => [t.desc, t.amount, t.category, t.date]), fut: s.cardItems.filter(t => t.importId).map(t => [t.desc, t.n, t.total, t.ym]), inv: s.cardInvoices.find(v => v.ym === '2027-01' && v.cardId === 'c1') }; });
  ok('fatura: 3 lançamentos com data e categoria', after.tx.length === 3 && after.tx.some(t => t[0] === 'SUPERMERCADO EXEMPLO' && t[2] === 'mercado' && t[3] === '2026-12-02') && after.tx.some(t => t[0] === 'POSTO EXEMPLO' && t[2] === 'transporte'), JSON.stringify(after.tx));
  ok('fatura: parcela 2/5 cria as futuras (3/5 em fev/2027)', after.fut.length === 1 && after.fut[0][1] === 3 && after.fut[0][2] === 5 && after.fut[0][3] === '2027-02', JSON.stringify(after.fut));
  ok('fatura: valor e vencimento registrados', after.inv && after.inv.amount === 1350.5 && after.inv.dueDate === '2027-01-10', JSON.stringify(after.inv));
  await pick(p, 'button:has-text("Importar arquivo")', 'fatura-ficticia.xlsx'); await p.waitForSelector('text=Importar fatura do cartão');
  ok('fatura reimportada: tudo marcado como duplicado', /\n0\b/.test(await p.locator('.modal .kpi').first().innerText()) && /\n3\b/.test(await p.locator('.modal .kpi').nth(1).innerText()));
  await p.click('.modal button:has-text("Cancelar")');
  // Desfazer importação
  await p.locator('.card:has-text("Importações feitas") tr:has-text("fatura-ficticia.xlsx") button:has-text("Desfazer")').click(); await p.waitForTimeout(200);
  const confirmBtn = p.locator('.modal button:has-text("Desfazer importação")'); if (await confirmBtn.count()) await confirmBtn.click(); await p.waitForTimeout(300);
  ok('desfazer importação restaura tudo', await p.evaluate(([a, c]) => MF.session.state.transactions.length === a && MF.session.state.cardItems.length === c && !MF.session.state.cardInvoices.some(v => v.importId), [nTx0, nIt0]));
  // Notas fiscais
  await pick(p, 'button:has-text("Importar arquivo")', 'notas-ficticias.xlsx'); await p.waitForSelector('text=Importar relatório de notas fiscais');
  await p.click('.modal label.chk input'); await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(400);
  const nf = await p.evaluate(() => { const s = MF.session.state; return { nov: s.medFiscal.find(x => x.ym === '2026-11'), out: s.medFiscal.find(x => x.ym === '2026-10'), entries: s.medEntries.filter(e => e.importId).length, json: JSON.stringify(s) }; });
  ok('notas: nov = 1.200 (anulada excluída), out = 1.000', nf.nov && nf.nov.gross === 1200 && nf.nov.annulled === 300 && nf.out.gross === 1000, JSON.stringify([nf.nov, nf.out]));
  ok('notas: 3 receitas lançadas como recebidas', nf.entries === 3);
  ok('notas: nomes e CPF de pacientes NÃO guardados', !/PACIENTE FICTICIO|DOC-FICTICIO/.test(nf.json));
  // OFX
  await pick(p, 'button:has-text("Importar arquivo")', 'extrato-ficticio.ofx'); await p.waitForSelector('text=Importar extrato bancário');
  await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(300);
  const ofx = await p.evaluate(() => MF.session.state.transactions.filter(t => t.extId && t.extId.startsWith('ofx:')).map(t => [t.desc, t.amount, t.dir, t.category]));
  ok('OFX: 2 lançamentos (saída farmácia = saúde, entrada pix)', ofx.length === 2 && ofx.some(t => t[1] === 45.9 && t[2] === 'saida' && t[3] === 'saude') && ofx.some(t => t[1] === 1200 && t[2] === 'entrada'), JSON.stringify(ofx));
  await pick(p, 'button:has-text("Importar arquivo")', 'extrato-ficticio.ofx'); await p.waitForSelector('text=Importar extrato bancário'); await p.click('.modal button:has-text("Importar")'); await p.waitForTimeout(300);
  ok('OFX reimportado: sem duplicar (FITID)', await p.evaluate(() => MF.session.state.transactions.filter(t => t.extId && t.extId.startsWith('ofx:')).length === 2));
  // Histórico de versões
  const snaps = await p.evaluate(async () => (await MF.session.listSnapshots()).length); ok('histórico: cópias criadas antes das importações', snaps >= 4, String(snaps));
  const restored = await p.evaluate(async () => { const list = await MF.session.listSnapshots(); const old = list.find(x => /^Antes de importar fatura-ficticia/.test(x.reason)); const st = await MF.session.openSnapshot(old); return st.transactions.filter(t => t.importId).length; });
  ok('histórico: cópia antiga abre (sem as importações posteriores)', restored === 0, String(restored));
  await p.click('.side .nav-i[data-r="config"]'); await p.waitForSelector('text=Versões anteriores dos dados'); ok('Configurações: lista de versões anteriores', await p.waitForSelector('button:has-text("Restaurar")', { timeout: 10000 }).then(() => true, () => false));
  // Dívidas: estratégia de liberação de caixa
  ok('payoffPlan "fluxo" roda', await p.evaluate(() => { const r = MF.engine.payoffPlan(MF.session.state.debts, 500, 'fluxo'); return r.method === 'fluxo' && r.debts.length >= 0; }));
  ok('sem erros de JavaScript/CSP', errs.length === 0, errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FALHA(S)' : 'E2E FASE 2: OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERRO', e.message); process.exit(2); });
