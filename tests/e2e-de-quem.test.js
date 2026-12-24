// v1.33.1: conta que a pessoa não reconhece e aplicação automática do banco. Dados 100% fictícios.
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
  const st = f => p.evaluate(f);
  await st(() => MF.app.mutate('cenário', s => { s.profile = { ...(s.profile || {}), name: 'Pessoa Exemplo' }; s.transactions = []; s.medEntries = []; s.accounts = [{ id: 'a', name: 'Minha', kind: 'conta', holder: 'pf', balance: 100 }, { id: 'x', name: 'Banco Exemplo ••1234', kind: 'conta', holder: 'pf', balance: 700 }]; s.bank = { enabled: true, links: { bx: 'account:x' } }; }));
  const T = await st(() => MF.util.today()), list = [[-8000, 'BB Rende Fácil RENDE FACIL Rende Facil'], [4000, 'BB Rende Fácil'], [3, 'Rendimento BB Rende Fácil'], [-500, 'Pix - Enviado FULANO DE TAL'], [-20, 'Padaria']].map(([amount, desc], i) => ({ date: T, desc, amount, fitid: 'pluggy:q' + i }));
  const open = () => { p.evaluate(l => MF.importer.reviewOFX('B', l, 'Lançamentos novos do banco — Banco Exemplo ••1234', { loose: true, accountId: 'x' }), list).catch(() => {}); return p.waitForSelector('.modal >> text=Lançamentos novos do banco'); };
  await open(); await p.waitForTimeout(300);
  const kinds = await p.locator('.modal td[data-k=kind] select').evaluateAll(x => x.map(o => o.value)); ok('Rende Fácil sai da conferência; o rendimento é renda', kinds.join() === 'receita,despesa,despesa' && await p.locator('.modal >> text=2 movimentação(ões) da aplicação automática').count() === 1, kinds.join());
  await p.click('.whose summary'); const tx = await p.locator('.whose').innerText(); ok('pistas: final da conta, saldo e pagamentos, sem a aplicação automática', /1234/.test(tx) && /123-4/.test(tx) && /700,00/.test(tx) && /FULANO/.test(tx) && !/Rende/.test(tx), tx);
  ok('iPhone: cabe na largura', await st(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; })); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/dequem.png' });
  await p.click('.whose button:has-text("Só a outra pessoa usa")'); await p.waitForTimeout(300); ok('marca como de outra pessoa e avisa', await st(() => MF.session.state.accounts[1].holder) === 'outro' && await p.locator('.modal >> text=Nada desta conta soma').count() === 1);
  await modalBtn('Cancelar'); await p.waitForTimeout(300); ok('nada importado e o saldo não soma', await st(() => MF.session.state.transactions.length === 0 && MF.engine.balances(MF.session.state).cash === 100));
  await st(() => MF.app.mutate('x', s => { s.accounts[1].holder = 'pf'; })); const d = T;
  await p.evaluate(d => MF.app.mutate('x', s => { const t = (id, desc, dir, kind, o = {}) => s.transactions.push({ id, date: d, desc, amount: 4000, dir, kind, accountId: 'x', category: 'compras', ...o }); t('r1', 'BB Rende Fácil', 'entrada', 'receita'); t('r2', 'BB Rende Fácil RENDE FACIL', 'saida', 'despesa'); t('r3', 'BB Rende Fácil', 'entrada', 'receita', { catOk: true }); }), d);
  ok('Conferência acha os antigos e respeita o que a pessoa escolheu', await st(() => MF.importer.badAuto(MF.session.state, true).map(t => t.id).join() + '|' + MF.importer.badAuto(MF.session.state).length) === 'r1,r2|3');
  await st(() => MF.importer.fixAuto()); ok('"Corrigir" tira da soma sem apagar', await st(() => { const s = MF.session.state; return s.transactions.length === 3 && s.transactions.filter(t => t.kind === 'transferencia').length === 3; }));
  // correção única ao abrir
  await p.evaluate(d => MF.app.mutate('x', s => { delete s.meta.autoInvFix; s.transactions = [{ id: 'q1', date: d, desc: 'BB Rende Fácil', amount: 9000, dir: 'entrada', kind: 'receita', accountId: 'x', category: 'outros' }, { id: 'q2', date: d, desc: 'BB Rende Fácil RENDE FACIL', amount: 891.78, dir: 'saida', kind: 'transferencia', accountId: 'x', category: 'outros' }, { id: 'q3', date: d, desc: 'Ordem Bancária EXEMPLO', amount: 891.78, dir: 'entrada', kind: 'receita', accountId: 'x', category: 'outros' }]; }), T);
  await st(() => MF.importer.autoFixOnce()); const c = await st(() => { const s = MF.session.state, ym = MF.util.ymNow(); return [s.transactions[0].kind, MF.engine.bankIncome(s, ym), Object.keys(MF.engine.incomeFlags(s, ym)).length, s.meta.autoInvFix].join(); });
  ok('ao abrir, corrige sozinho; a ordem bancária real continua somando e sem aviso falso', c === 'transferencia,891.78,0,true', c);
  // pagamento real de mesmo valor da aplicação não some
  p.evaluate(d => MF.importer.reviewOFX('B', [{ date: d, desc: 'Boleto escola', amount: -891.78, fitid: 'pluggy:z1' }, { date: d, desc: 'CREDITO DESCONHECIDO', amount: 5000, fitid: 'pluggy:z2' }], 'Conferir de novo', { loose: true, accountId: 'x' }), T).catch(() => {}); await p.waitForSelector('text=Conferir de novo'); await p.waitForTimeout(300);
  ok('pagamento real com o mesmo valor da aplicação não é tomado como repetido', await p.locator('.modal >> text=já está no app').count() === 0);
  await modalBtn('Importar'); await p.waitForSelector('text=Isto é renda sua?'); await modalBtn('Confirmar depois'); await p.waitForTimeout(500);
  ok('na dúvida, não soma: fica "A confirmar"', await st(() => { const s = MF.session.state, t = s.transactions.find(x => x.desc === 'CREDITO DESCONHECIDO'); return t.kind === 'neutro' && t.kindNote === 'A confirmar' && MF.engine.bankIncome(s, MF.util.ymNow()) === 891.78; }));
  // vaivém de banco desconhecido
  const sw = await p.evaluate(d => { const s = MF.util.clone(MF.session.state), r = [-3000, 2500, -1000, 1400].map((a, i) => ({ desc: 'SALDO TURBINADO ' + i, amount: Math.abs(a), dir: a < 0 ? 'saida' : 'entrada', date: d, extId: 'k' + i })); r.push({ desc: 'Mercado Bom', amount: 90, dir: 'saida', date: d, extId: 'm' }); MF.importer.classify(s, r, 'x'); return r.map(x => x.kind + (x.doubt ? '?' : '')).join(); }, T);
  ok('reconhece vaivém de nome que o app nunca viu', /^(transferencia\?,){4}despesa/.test(sw), sw);
  // valor aplicado à parte
  p.evaluate(() => { MF.app.mutate('x', s => { s.accounts[1].holder = 'pf'; s.accounts[1].balance = 10; s.accounts[1].autoInv = 4000; }); MF.bank.askAuto('x'); }).catch(() => {}); await p.waitForSelector('text=Dinheiro aplicado automaticamente'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/autoinv.png' }); await modalBtn('é a soma'); await p.waitForTimeout(300);
  ok('saldo aplicado à parte pode ser somado', await st(() => MF.session.state.accounts[1].balance) === 4010);
  // investimentos: ganho é renda, principal não
  const iv = await st(() => [['OPERAÇÕES EM BOLSA PR 01/12/2026 NOTA Nº 1', 'entrada'], ['OPERAÇÕES EM BOLSA PR 01/12/2026 NOTA Nº 2', 'saida'], ['AMORTIZAÇÃO - TESOURO DIRETO', 'entrada'], ['RESGATE CDB', 'entrada'], ['VENCIMENTO LCI', 'entrada'], ['DIVIDENDOS DE CLIENTES EXMP3', 'entrada'], ['JUROS S/ CAPITAL EXMP3', 'entrada'], ['JUROS - TESOURO DIRETO', 'entrada'], ['RENDIMENTOS FII', 'entrada'], ['Rendimento automático', 'entrada'], ['Bolsa de estudo', 'entrada'], ['Amortização financiamento casa', 'saida'], ['Venda de bolo', 'entrada']].map(x => MF.engine.invKind(...x) || '-').join());
  ok('separa ganho de principal', iv === 'principal,principal,principal,principal,principal,renda,renda,renda,renda,-,-,-,-', iv);
  await p.evaluate(d => MF.app.mutate('x', s => { delete s.meta.autoMoveFix; const t = (id, desc, amount, dir, kind, o = {}) => ({ id, date: d, desc, amount, dir, kind, category: 'outros', method: 'transferencia', ...o });
    s.transactions = [t('i1', 'OPERAÇÕES EM BOLSA PR 01/12 NOTA Nº 1', 26000, 'entrada', 'receita'), t('i2', 'DIVIDENDOS EXMP3', 50, 'entrada', 'receita'), t('i3', 'Pix - Recebido 11/12 [removido] PESSOA DE EXEMP', 16000, 'entrada', 'receita', { accountId: 'x' }), t('i4', 'OPERAÇÕES EM BOLSA NOTA Nº 2', 300, 'saida', 'despesa'), t('i5', 'Pix - Recebido OUTRA PESSOA', 70, 'entrada', 'receita', { accountId: 'x' }), t('i6', 'DIVIDENDOS EXMP3', 50, 'entrada', 'receita', { accountId: 'x', extId: 'ofx:pluggy:9' })]; }), T);
  ok('mesmo dividendo com conta e sem conta: acusa repetido e fica o que tem conta', await st(() => MF.dups.scan().filter(g => g.kind === 'transactions').map(g => g.keep.id + '<' + g.drop.id + ':' + g.sure).join()) === 'i6<i2:true');
  await st(() => MF.importer.autoFixOnce()); const mv = await st(() => { const s = MF.session.state, ym = MF.util.ymNow(); return s.transactions.map(t => t.kind).join() + '|' + MF.engine.bankIncome(s, ym) + '|' + MF.util.sum(Object.values(MF.engine.spentByCategory(s, ym))); });
  ok('ao abrir: venda de ações e Pix próprio saem da renda; dividendo e Pix de outra pessoa ficam', mv === 'investimento,receita,transferencia,investimento,receita,receita|170|0', mv);
  await p.evaluate(() => { MF.uiState.rendasTab = 'entradas'; MF.app.go('rendas'); }); await p.waitForTimeout(300); ok('a venda aparece em "não soma", com o tipo certo', await p.locator('[data-anchor="inc-fora"] tr[data-row="i1"] td[data-k=kind] select').inputValue() === 'investimento');
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes de "de quem é a conta" passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
