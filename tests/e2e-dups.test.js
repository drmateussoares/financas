// Vínculos inteligentes do Open Finance + verificação de repetidos. Cenário parecido com o real (XP com duas contas
// de mesmo final, Tesouro NTN-B, ações com código, posição zerada e cheque especial) — tudo fictício.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!', TOKEN = 'tok'.repeat(15);
const iso = d => d.toISOString().slice(0, 10), addD = n => iso(new Date(Date.now() + n * 864e5));
const data = { fetchedAt: new Date().toISOString(), from: addD(-90), items: [
  { id: 'it-xp', institution: 'XP', ok: true, accounts: [
    { id: 'xp-a1', type: 'BANK', name: 'XP', last4: '0001', balance: 11000.5, transactions: [] },
    { id: 'xp-a2', type: 'BANK', name: 'XP', last4: '0001', balance: 27000.25, transactions: [] }],
    investments: [
      { id: 'v-ntnb', type: 'FIXED_INCOME', subtype: 'TREASURY', name: 'NTN-B', code: 'NTN-B', balance: 5200, dueDate: '2035-05-15' },
      { id: 'v-lft', type: 'FIXED_INCOME', subtype: 'TREASURY', name: 'LFT', code: 'LFT', balance: 11600, dueDate: '2029-03-01' },
      { id: 'v-itub', type: 'EQUITY', subtype: 'STOCK', name: 'ITUB4', code: 'ITUB4', balance: 24000, quantity: 600, value: 40 },
      { id: 'v-logg', type: 'EQUITY', subtype: 'STOCK', name: 'LOGG3', code: 'LOGG3', balance: 0, quantity: 0 },
      { id: 'v-novo', type: 'EQUITY', subtype: 'STOCK', name: 'NOVA3', code: 'NOVA3', balance: 1000, quantity: 10 }],
    loans: [{ id: 'ln-cep', product: 'CEP DIAS SEM JUROS', contractLast4: '0002', outstanding: 7000, total: null, paid: null }] },
  { id: 'it-itau', institution: 'Itaú', ok: true, accounts: [
    { id: 'cc-l', type: 'CREDIT', name: 'LATAM PASS MASTERCARD BLACK', last4: '0003', balance: 0, credit: { limit: 1000 }, transactions: [] },
    { id: 'cc-a', type: 'CREDIT', name: 'AZUL ITAU VISA INFINITE', last4: '0004', balance: 0, credit: { limit: 1000 }, transactions: [] }] }] };
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match' };
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route(API + '/**', route => { const u = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/v1/bank') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(data) });
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '{"ok":true,"bank":true}' }); });
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = t => p.locator(`.modal footer button:has-text("${t}")`).click();
  await p.evaluate(tok => MF.app.mutate('cenário', st => {
    st.settings.server.token = tok;
    st.accounts = [{ id: 'xc', name: 'XP Conta', kind: 'conta', balance: 10900 }, { id: 'xk', name: 'XP Corretora', kind: 'corretora', balance: 27500 }];
    st.investments = [{ id: 'td', name: 'Tesouro IPCA+ 2035', cls: 'rf_ipca', value: 5100, maturity: '2035-05-15' }, { id: 'ts', name: 'Tesouro Selic 2029', cls: 'rf_pos', value: 11500 },
      { id: 'it', name: 'Itaú Unibanco PN', ticker: 'ITUB4', cls: 'rv_br', qty: 500, price: 38, value: 19000 }, { id: 'lg', name: 'Log Commercial', ticker: 'LOGG3', cls: 'rv_br', qty: 100, price: 20, value: 2000 }];
    st.cards.push({ id: 'ca', name: 'Itaú Azul Infinite' }, { id: 'cl', name: 'Itaú Latam Pass' });
    st.debts = st.debts.filter(d => d.id !== 'fin1'); }), TOKEN);
  await p.evaluate(() => MF.app.go('config')); await p.click('button:has-text("Buscar dos bancos agora")'); await p.waitForSelector('text=Seus bancos no app');
  const sels = Object.fromEntries(await p.evaluate(() => [...document.querySelectorAll('.modal .bk-line')].map(l => [l.querySelector('b').textContent + '|' + (l.querySelector('.bk-t small') || {}).textContent, [l.querySelector('select').value, (l.querySelector('label small') || {}).textContent || '']])));
  const get = re => Object.entries(sels).find(([k]) => re.test(k)) || [null, [null, '']];
  const a1 = get(/final 0001\|Saldo R\$\s11/)[1][0], a2 = get(/final 0001\|Saldo R\$\s27/)[1][0];
  ok('duas contas XP de mesmo final vão para contas DIFERENTES (pelo saldo mais próximo)', a1 === 'account:xc' && a2 === 'account:xk', a1 + ' / ' + a2);
  ok('dois cartões do mesmo banco: cada um pelo nome do produto (Latam ≠ Azul), não pelo nome do banco', get(/LATAM PASS/i)[1][0] === 'card:cl' && get(/AZUL ITAU/i)[1][0] === 'card:ca', get(/LATAM PASS/i)[1][0] + ' / ' + get(/AZUL ITAU/i)[1][0]);
  ok('NTN-B → Tesouro IPCA+ 2035 (tipo + vencimento)', get(/NTN-B/)[1][0] === 'inv:td', JSON.stringify(get(/NTN-B/)));
  ok('LFT → Tesouro Selic', get(/LFT/)[1][0] === 'inv:ts');
  ok('ITUB4 → investimento com código ITUB4 (nome diferente)', get(/ITUB4/)[1][0] === 'inv:it');
  ok('LOGG3 zerada → Ignorar, com o motivo', get(/LOGG3/)[1][0] === 'ignore' && /valor zero/.test(get(/LOGG3/)[1][1]));
  ok('ativo sem correspondente → Ignorar (não cria novo sozinho)', get(/NOVA3/)[1][0] === 'ignore' && /sem correspondente/.test(get(/NOVA3/)[1][1]));
  ok('cheque especial (sem parcelas) → Ignorar, com explicação', get(/CEP DIAS SEM JUROS/)[1][0] === 'ignore' && /cheque especial/.test(get(/CEP DIAS SEM JUROS/)[1][1]));
  ok('opções mostram o valor atual de cada item do app', await p.locator('.modal option', { hasText: 'Tesouro IPCA+ 2035 — R$ 5.100,00' }).count() >= 1);
  // escolher o mesmo destino duas vezes → aviso
  await p.locator('.modal .bk-line', { hasText: /Saldo R\$\s27\.000,25/ }).locator('select').selectOption('account:xc');
  await modalBtn('Está certo'); await p.waitForSelector('text=mais de um item do banco');
  ok('mesmo destino para dois itens do banco: avisa antes de salvar', true);
  await modalBtn('Voltar e corrigir'); await p.waitForSelector('text=Seus bancos no app');
  await modalBtn('Está certo'); await p.waitForTimeout(800);
  const st = await p.evaluate(() => { const s = MF.session.state; return { inv: s.investments, acc: s.accounts, debts: s.debts.map(d => [d.name, d.balance]) }; });
  const it = st.inv.find(x => x.id === 'it');
  ok('ação: quantidade e preço vêm do banco (para a cotação não recalcular com a quantidade antiga)', it.qty === 600 && it.price === 40 && it.value === 24000, JSON.stringify(it));
  ok('LOGG3 não foi tocada e nada novo foi criado', st.inv.find(x => x.id === 'lg').value === 2000 && st.inv.length === 4, String(st.inv.length));
  ok('contas atualizadas cada uma com o seu saldo', st.acc.find(x => x.id === 'xc').balance === 11000.5 && st.acc.find(x => x.id === 'xk').balance === 27000.25);
  ok('cheque especial não virou dívida', !st.debts.some(d => d[1] === 7000));
  // ----- repetidos -----
  await p.evaluate(() => MF.app.mutate('cópias', st => {
    st.investments.push({ id: 'cp1', name: 'NTN-B', cls: 'rf_pos', value: 5200, prov: 'banco' });            // cópia criada pelo banco
    st.investments.push({ id: 'cp2', name: 'Itau PN', ticker: 'ITUB4', cls: 'rv_br', value: 24000, prov: 'banco' }); // mesmo código
    st.bank.invLinks['v-itub'] = 'inv:cp2';
    st.accounts.push({ id: 'xx1', name: 'XP Extra', balance: 100, prov: 'banco' }, { id: 'xx2', name: 'XP Extra', balance: 100, prov: 'banco' });
    st.bank.links['acc-z1'] = 'account:xx1'; st.bank.links['acc-z2'] = 'account:xx2';
    st.investments.push({ id: 'y35', name: 'Tesouro IPCA+ juros semestrais 2040', cls: 'rf_ipca', value: 8249.3 }, { id: 'y45', name: 'Tesouro IPCA+ juros semestrais 2050', cls: 'rf_ipca', value: 8217.96, prov: 'banco' });
    st.investments.push({ id: 'n1', name: 'NTN-B1', cls: 'rf_ipca', value: 3000, prov: 'banco' }, { id: 'n2', name: 'NTN-B Principal', cls: 'rf_ipca', value: 5000, prov: 'banco' });
    st.transactions.push({ id: 't1', date: '2026-12-01', desc: 'MERCADO EXEMPLO', amount: 80, dir: 'saida', kind: 'despesa', method: 'cartao', cardId: 'c1', scope: 'pessoal' });
    st.transactions.push({ id: 't2', date: '2026-12-01', desc: 'MERCADO EXEMPLO', amount: 80, dir: 'saida', kind: 'despesa', method: 'cartao', cardId: 'c1', scope: 'pessoal' });
    st.transactions.push({ id: 'q1', date: '2026-12-04', desc: 'Pagamento CONSORCIO EXEMPLO', amount: 500, dir: 'saida', kind: 'despesa', method: 'pix', accountId: 'xc', scope: 'pessoal', extId: 'pluggy:q1' });
    st.transactions.push({ id: 'q2', date: '2026-12-04', desc: 'Pagamento CONSORCIO EXEMPLO', amount: 500, dir: 'saida', kind: 'despesa', method: 'pix', accountId: 'xc', scope: 'pessoal', extId: 'pluggy:q2' });
    st.transactions.push({ id: 't3', date: '2026-12-02', desc: 'FARMACIA', amount: 80, dir: 'saida', kind: 'despesa', method: 'cartao', cardId: 'c1', scope: 'pessoal' }); }));
  const found = await p.evaluate(() => MF.dups.scan().map(g => [g.kind, g.keep.id, g.drop.id, g.sure]));
  ok('acha: cópia do Tesouro, ação com o mesmo código e lançamento repetido', found.some(f => f[0] === 'investments' && f[1] === 'td' && f[2] === 'cp1') && found.some(f => f[0] === 'investments' && f[1] === 'it' && f[2] === 'cp2' && f[3]) && found.some(f => f[0] === 'transactions' && f[2] === 't2' && f[3]), JSON.stringify(found));
  ok('não junta duas contas de mesmo nome que recebem dados de contas DIFERENTES do banco', !found.some(f => ['xx1', 'xx2'].includes(f[1]) || ['xx1', 'xx2'].includes(f[2])));
  ok('não junta títulos do Tesouro de vencimentos diferentes, mesmo com valores parecidos (2040 × 2050)', !found.some(f => ['y35', 'y45'].includes(f[1]) || ['y35', 'y45'].includes(f[2])), JSON.stringify(found));
  ok('não junta títulos do Tesouro diferentes sem ano no nome (NTN-B1 × NTN-B Principal)', !found.some(f => ['n1', 'n2'].includes(f[1]) || ['n1', 'n2'].includes(f[2])));
  const q = found.find(f => f[1] === 'q1' && f[2] === 'q2');
  ok('dois pagamentos que o BANCO lista separados (ex.: duas cotas): aparece, mas desmarcado', q && q[3] === false, JSON.stringify(q));
  ok('não confunde compras diferentes de mesmo valor (farmácia ≠ mercado)', !found.some(f => f[2] === 't3' || f[1] === 't3'));
  await p.evaluate(() => MF.app.go('conferencia')); await p.waitForSelector('text=Saúde dos dados');
  ok('Saúde dos dados mostra os repetidos com a contagem', await p.locator('.chk-item', { hasText: '4 possível(is) item(ns) repetido(s)' }).count() === 1, await p.locator('.card.saude').textContent());
  await p.locator('.chk-item', { hasText: 'repetido' }).locator('button:has-text("Conferir repetidos")').click(); await p.waitForSelector('text=Possíveis repetidos (4)');
  const checks = await p.locator('.dup-row input').evaluateAll(xs => xs.map(x => x.checked));
  ok('alta confiança já vem marcada; o "confira" vem desmarcado', checks.filter(Boolean).length === 2 && checks.length === 4, JSON.stringify(checks));
  ok('o par das duas cotas explica que o banco mostra dois lançamentos', await p.locator('.dup-row', { hasText: 'o banco mostra como dois lançamentos' }).count() === 1);
  await p.locator('.dup-row', { hasText: 'criado pelo banco' }).locator('input').check();
  await modalBtn('Corrigir os marcados'); await p.waitForTimeout(500);
  const after = await p.evaluate(() => { const s = MF.session.state; return { ids: s.investments.map(x => x.id), link: s.bank.invLinks['v-itub'], tx: s.transactions.filter(t => /MERCADO EXEMPLO|FARMACIA/.test(t.desc)).map(t => t.id), q: s.transactions.filter(t => /CONSORCIO EXEMPLO/.test(t.desc)).length, itv: s.investments.find(x => x.id === 'it').value }; });
  ok('junta os investimentos (fica o original) e passa o vínculo do banco para ele', !after.ids.includes('cp1') && !after.ids.includes('cp2') && after.ids.includes('n1') && after.link === 'inv:it' && after.itv === 24000, JSON.stringify(after));
  ok('remove só o lançamento repetido (as duas cotas ficam)', after.tx.join() === 't1,t3' && after.q === 2, after.tx.join());
  await p.click('button[title^="Desfazer"]').catch(async () => p.evaluate(() => MF.app.undo && MF.app.undo()));
  await p.waitForTimeout(500);
  ok('Desfazer volta tudo', await p.evaluate(() => MF.session.state.investments.some(x => x.id === 'cp1') && MF.session.state.transactions.some(t => t.id === 't2')));
  // faturas antigas do banco que ficaram "abertas" (versões até 1.18)
  await p.evaluate(d => MF.app.mutate('faturas antigas', st => { st.cardInvoices.push({ id: 'fa1', cardId: 'c1', ym: d.slice(0, 7), amount: 999, status: 'aberta', dueDate: d, prov: 'banco' }); }), addD(-70));
  await p.evaluate(() => MF.app.go('dashboard')); await p.evaluate(() => MF.app.go('conferencia')); await p.waitForSelector('.chk-item:has-text("fatura(s) antiga(s)")');
  await p.locator('.chk-item', { hasText: 'fatura(s) antiga(s)' }).locator('button:has-text("Marcar como pagas")').click(); await modalBtn('Marcar como pagas'); await p.waitForTimeout(400);
  ok('fatura antiga do banco: um clique marca como paga', await p.evaluate(() => MF.session.state.cardInvoices.find(v => v.id === 'fa1').status === 'paga'));
  ok('nenhuma fatura antiga do banco continua "aberta"', await p.evaluate(() => !MF.session.state.cardInvoices.some(v => v.prov === 'banco' && v.status === 'aberta' && v.dueDate < MF.util.addDays(MF.util.today(), -40))));
  // vínculos antigos: dois cartões do banco apontando para o MESMO cartão do app (caso real das versões antigas)
  await p.evaluate(() => MF.app.mutate('vínculos antigos', st => { st.bank.links['cc-l'] = 'card:ca'; st.bank.links['cc-a'] = 'card:ca'; }, { volatile: true }));
  ok('Saúde dos dados aponta o destino repetido (sem "Está certo assim")', await p.evaluate(() => { const f = MF.checks.run().find(x => x.id === 'links-dup'); return !!f && f.noOk && /Itaú Azul Infinite/.test(f.text); }));
  const invBefore = await p.evaluate(() => MF.session.state.cardInvoices.length);
  await p.evaluate(() => MF.bank.applySnapshot(MF.bank.lastData()));
  ok('enquanto houver destino repetido, a busca não mistura faturas dos dois cartões', await p.evaluate(n => MF.session.state.cardInvoices.length === n, invBefore));
  p.evaluate(() => MF.bank.link()).catch(() => {}); await p.waitForSelector('text=Seus bancos no app');
  const cards = await p.evaluate(() => [...document.querySelectorAll('.modal .bk-line')].filter(l => /LATAM PASS|AZUL ITAU/i.test(l.querySelector('b').textContent)).map(l => [/LATAM/i.test(l.querySelector('b').textContent) ? 'latam' : 'azul', l.querySelector('select').value, !!l.querySelector('.warn-t')]));
  const latam = cards.find(c => c[0] === 'latam'), azul = cards.find(c => c[0] === 'azul');
  ok('ao vincular de novo: o Azul continua no cartão Azul', azul && azul[1] === 'card:ca' && !azul[2], JSON.stringify(cards));
  ok('…e o LATAM ganha a sugestão certa, com aviso para conferir', latam && latam[1] === 'card:cl' && latam[2], JSON.stringify(cards));
  await modalBtn('Está certo'); await p.waitForTimeout(600);
  ok('salvo sem perguntar "mesmo assim" e sem destino repetido', await p.evaluate(() => { const v = Object.values(MF.session.state.bank.links).filter(x => x !== 'ignore'); return v.length === new Set(v).size; }) && await p.evaluate(() => !MF.checks.run().some(x => x.id === 'links-dup')));
  // Pix do mesmo valor, no mesmo dia, para pessoas diferentes
  let px = await p.evaluate(() => { MF.app.mutate('x', s => { const D = MF.util.today(), t = (id, desc, o = {}) => ({ id, date: D, desc, amount: 40, dir: 'saida', kind: 'despesa', method: 'transferencia', accountId: 'px', category: 'compras', extId: 'ofx:' + id, ...o }); s.transactions = [t('x1', 'Pix - Enviado 21/11 09:10 Antonio Exemplo Ferreira'), t('x2', 'Pix - Enviado 21/11 16:08 Juliana Modelo Souza'), t('x3', 'Pix - Enviado Pessoa Um'), t('x4', 'Pix - Enviado Pessoa Um'), t('x5', 'Pix - Enviado 21/11 10:00 Carla Teste Lima'), t('x6', 'Pix - Enviado 21/11 11:30 Carla Teste Lima')]; }); return MF.dups.scan().filter(g => g.kind === 'transactions').map(g => g.keep.id + g.drop.id).join(); });
  ok('Pix para pessoas diferentes, ou em horários diferentes, não é repetido; o igual em tudo continua apontado', px === 'x3x4', px);
  px = await p.evaluate(() => { MF.app.mutate('x', s => { s.accounts.push({ id: 'px', name: 'Conta Teste', kind: 'conta', holder: 'pf', balance: 1 }); s.transactions = s.transactions.filter(t => t.id === 'x1'); }); const D = MF.util.today(), r = (desc, e, amount = 40) => ({ date: D, desc, amount, dir: 'saida', extId: e }), run = L => { MF.importer.classify(MF.session.state, L, 'px'); return L.map(x => x.dup).join(); };
    return [run([r('Pix enviado Juliana Modelo Souza', 'ofx:n1')]), run([r('PIX ENVIADO ANTONIO EXEMPLO FERR', 'pdf|1')]), run([r('Pix - Enviado Juliana Modelo Souza', 'ofx:n1'), r('Pix - Enviado Antonio Exemplo Ferreira', 'ofx:n2')])].join('|'); });
  ok('ao trazer extrato: outra pessoa entra; a mesma, com o nome cortado, não repete', px === 'false|true|false,true', px);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes de vínculos e repetidos passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
