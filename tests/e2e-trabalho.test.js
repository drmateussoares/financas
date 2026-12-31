// v1.33: trabalho personalizável, divisões e acertos para qualquer pessoa. Dados 100% fictícios.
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
  const shot = async n => { if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } }, st = f => p.evaluate(f);
  const T = await p.evaluate(() => { const U = MF.util, d = U.today(); MF.app.mutate('cenário', s => { delete s.work; delete s.splits; s.transactions = []; s.medEntries = [{ id: 'v', date: d, gross: 1000, source: 'Consulta do Zé Medicina', type: 'tecnologia', feePct: 0, status: 'recebido', myPct: 50 }]; s.taxPayments = []; s.taxMonths = {}; s.assumptions.medTaxPct = 10; s.settlements = []; }); return { d, ym: U.ymNow() }; });
  ok('quem já usava o app continua com Medicina e a mesma divisão', await st(() => { const s = MF.session.state, E = MF.engine; return E.workOf(s).area === 'Medicina' && E.splitsOf(s)[0].id === 'sp-socios' && E.entryNet(s, s.medEntries[0]).net === 450; }));
  await p.evaluate(() => MF.app.go('config')); const mw = p.locator('[data-anchor="trabalho"]');
  await mw.locator('select').first().selectOption('beleza'); await p.waitForTimeout(300);
  ok('trocar o modelo guarda os tipos em uso', await st(() => { const W = MF.session.state.work; return W.area === 'Beleza' && W.types.some(t => t.id === 'pacote') && W.types.some(t => t.id === 'tecnologia'); }));
  // regra nova pelo modelo, com exemplo ao vivo
  await p.click('[data-anchor="divisoes"] button:has-text("Comissão do espaço")'); await p.waitForSelector('text=Nova divisão'); const ex = await p.locator('.split-ex').textContent(); ok('exemplo ao vivo: 30% sobre o cheio', /Espaço.*300,00/.test(ex) && /Fica para você.*570,00/.test(ex), ex); await shot('trab-regra');
  await p.click('.modal >> text=Mais alguém'); await p.locator('.split-p').nth(1).locator('input').first().fill('Assistente'); await p.locator('.split-p').nth(1).locator('input').nth(1).fill('20'); await p.locator('.split-p').nth(1).locator('select').selectOption('fixo'); await modalBtn('Salvar'); await p.waitForTimeout(300);
  await p.locator('[data-anchor="trabalho"] tr[data-row="pacote"] td[data-k=split] select').selectOption({ label: 'Comissão do espaço' }); await p.waitForTimeout(200);
  ok('duas pessoas: porcentagem e valor fixo; ligada ao tipo Pacote', await st(() => { const s = MF.session.state, r = s.splits.find(x => x.name === 'Comissão do espaço'); return r.parts.length === 2 && r.parts[1].mode === 'fixo' && s.work.types.find(t => t.id === 'pacote').split === r.id; }));
  // lançar pelo formulário: a divisão do tipo vale sozinha
  p.evaluate(() => MF.forms.medicina({ gross: 500, source: 'Cliente X', type: 'pacote', feePct: 0 })).catch(() => {}); await p.waitForSelector('text=Recebimento'); await modalBtn('Salvar'); await p.waitForTimeout(300);
  ok('500 − imposto 50 − espaço 150 − assistente 20 = 280', await st(() => { const s = MF.session.state, e = s.medEntries.find(x => x.source === 'Cliente X'); return MF.engine.entryNet(s, e).net; }) === 280);
  await p.evaluate(() => { MF.uiState.rendasTab = 'entradas'; MF.app.go('rendas'); }); await p.waitForTimeout(300); const tx = await p.locator('main').innerText();
  ok('as telas usam as palavras da pessoa, sem mexer nos dados dela', /Beleza/.test(tx) && !/Medicina|paciente/.test(tx.replace(/Consulta do Zé Medicina/g, '')) && await st(() => [...document.querySelectorAll('main input, main textarea')].some(i => i.value === 'Consulta do Zé Medicina')), (tx.match(/.{0,30}(Medicina|paciente).{0,20}/) || [''])[0]);
  const bad = []; for (const r of await st(() => MF.app.NAV.map(n => n[0]))) { await p.evaluate(r => MF.app.go(r), r); await p.waitForTimeout(80); for (const t of r === 'rendas' ? ['medicina', 'acertos', 'extras', 'impostos', 'entradas'] : ['']) { if (t) { await p.evaluate(t => { MF.uiState.rendasTab = t; MF.app.render(); }, t); } const x = (await p.locator('main').innerText()).match(/.{0,40}(Medicina|medicina|[Pp]aciente|médic[oa]|JFDF|Justiça Federal).{0,30}/); if (x && !/Medicina e saúde|contracheque da/.test(x[0])) bad.push(r + ': ' + x[0]); if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) bad.push(r + ' ' + t + ': passa da largura'); } }
  ok('nenhuma tela fala em Medicina ou paciente para quem é de outra área', !bad.length, bad.join(' | '));
  // acertos
  await p.evaluate(() => { MF.uiState.rendasTab = 'acertos'; MF.app.go('rendas'); }); await p.waitForTimeout(300); await shot('trab-acertos');
  ok('Acertos: quanto repassar a cada um, e o guardado em comum separado', await st(() => { const L = MF.engine.ledger(MF.session.state), b = n => L.people.find(p => p.who === n).bal; return b('Espaço') === 150 && b('Assistente') === 20 && L.pots.length === 1 && L.pots[0].bal === 450; }));
  await p.locator('li:has-text("Espaço") button:has-text("Repassei")').click(); await p.waitForSelector('text=Registrar acerto'); await modalBtn('Salvar'); await p.waitForTimeout(300); ok('"Repassei" zera o acerto', await st(() => MF.engine.ledger(MF.session.state).people.find(p => p.who === 'Espaço').bal) === 0);
  // mudar a regra não muda o passado, a não ser que a pessoa peça
  await st(() => MF.app.mutate('x', s => { s.splits.find(r => r.name === 'Comissão do espaço').parts[0].v = 40; })); const past = () => st(() => { const s = MF.session.state; return MF.engine.entryNet(s, s.medEntries.find(x => x.source === 'Cliente X')).net; });
  ok('mudar a regra não altera o que já foi lançado', await past() === 280); await p.evaluate(() => MF.app.go('config')); await p.locator('[data-anchor="divisoes"] li:has-text("Comissão do espaço") >> text=Aplicar aos já lançados').click(); await modalBtn('Recalcular'); await p.waitForTimeout(300); ok('"Aplicar aos já lançados" recalcula', await past() === 230);
  // dívida dividida
  const dv = await st(() => { const E = MF.engine, U = MF.util, s = U.clone(MF.session.state); s.debts = [{ id: 'd', name: 'Equipamento', payment: 1000, remaining: 10, nextDue: U.addM(U.ymNow(), 1) + '-10', rateMonthlyPct: 1, active: true }]; s.consortia = []; const ym = U.addM(U.ymNow(), 1), a = [E.debtsOutFor(s, ym).total, E.balances(s).debt]; s.debts[0].myPct = 50; const b = [E.debtsOutFor(s, ym).total, E.balances(s).debt]; return [a[0], b[0], U.r2(a[1] / b[1])]; });
  ok('dívida 50% minha: parcela e saldo devedor pela metade', dv.join() === '1000,500,2', dv.join());
  const cap = await st(() => { const s = MF.session.state; return MF.engine.entryNet(s, { gross: 100, feePct: 0, split: { base: 'bruto', parts: [{ who: 'A', mode: 'fixo', v: 500 }] } }).net; }); ok('ninguém recebe mais do que sobra', cap === 0);
  ok('cofre novo: área neutra e sem Funpresp; quem já usava continua vendo', await st(() => { const d = MF.schema.defaults(), v = MF.trabalho.showFunp(d); d.meta.neutral = true; const w = MF.engine.workOf(d); return v && !MF.trabalho.showFunp(d) && w.preset === 'outro' && !/Medicina/.test(JSON.stringify(w)); }));
  ok('recebimento do extrato usa o tipo da área da pessoa', await st(() => { const E = MF.engine, U = MF.util, d = MF.schema.defaults(), T = Object.keys(E.WORK).every(k => { const s = { ...d, work: { ...U.clone(E.WORK[k]), preset: k } }; return E.workOf(s).types.some(t => t.id === E.baseType(s)); }); return T && E.baseType({ ...d, work: { ...U.clone(E.WORK.direito), preset: 'direito' } }) === 'honorarios' && E.baseType({ ...d, work: { ...U.clone(E.WORK.medicina), preset: 'medicina' } }) === 'consulta' && !/cl[ií]nica/i.test(JSON.stringify(d.categories)); }));
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do trabalho personalizável passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
