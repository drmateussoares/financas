// v1.26: Casal editável (partes fixas), Ajuda e suporte, passo a passo do Mercado Pago. Dados 100% fictícios.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**', 'https://financas-api.drmateussoares.com/**']) await p.route(host, r => r.abort());
  await p.clock.install({ time: new Date('2026-12-31T12:00:00-03:00') }); // a base fictícia é de dezembro de 2026
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = t => p.locator(`.modal footer button:has-text("${t}")`).last().click();
  const exp = id => p.evaluate(id => { const e = MF.session.state.expenses.find(x => x.id === id); return e ? { amount: e.amount, share: e.partnerShare, name: e.name, endYM: e.endYM || null } : null; }, id);
  // ---------------- Casal ----------------
  await p.evaluate(() => MF.app.go('compartilhadas')); await p.waitForSelector('.card:has-text("Partes fixas de Parceiro Exemplo")');
  const fixedCard = p.locator('.card', { hasText: 'Partes fixas de Parceiro Exemplo' });
  const row = () => fixedCard.locator('tbody tr').first(); // o nome é um campo editável (não é texto da linha)
  const cellInput = n => row().locator('td').nth(n).locator('input');
  ok('Casal: total, minha parte e a parte do parceiro são editáveis', await cellInput(1).count() === 1 && await cellInput(2).count() === 1 && await cellInput(3).count() === 1);
  await cellInput(3).fill('2.500,00'); await cellInput(3).press('Tab'); await p.waitForTimeout(400);
  let e = await exp('e-aluguel'); ok('mudar a parte do parceiro grava (2.500) e o "Eu" vira 2.500', e.share === 2500 && e.amount === 5000, JSON.stringify(e));
  ok('o quadro "me deve" acompanha a correção', await p.locator('.kpi', { hasText: 'me deve' }).locator('text=R$ 2.500,00').count() === 1);
  await cellInput(2).fill('3.000,00'); await cellInput(2).press('Tab'); await p.waitForTimeout(400);
  e = await exp('e-aluguel'); ok('mudar a minha parte ajusta a do parceiro (5.000 − 3.000 = 2.000)', e.share === 2000, JSON.stringify(e));
  await cellInput(3).fill('9.000,00'); await cellInput(3).press('Tab'); await p.waitForTimeout(400);
  e = await exp('e-aluguel'); ok('parte maior que o total é limitada ao total', e.share === 5000, JSON.stringify(e));
  await row().locator('button[title^="Corrigir"]').click(); await p.waitForSelector('.modal >> text=Corrigir: Aluguel');
  const f = p.locator('.modal .form-grid input.inp'); await f.nth(1).fill('6.000,00'); await f.nth(2).fill('2.400,00'); await modalBtn('Salvar'); await p.waitForTimeout(400);
  e = await exp('e-aluguel'); ok('o lápis abre a ficha completa e salva total e parte', e.amount === 6000 && e.share === 2400, JSON.stringify(e));
  ok('botão "Registrar acerto" já com o saldo pendente', await p.locator('button:has-text("Registrar acerto de R$ 2.400,00")').count() === 1);
  await p.click('button:has-text("Registrar acerto de R$ 2.400,00")'); await p.waitForSelector('.modal >> text=Acerto / transferência');
  ok('o acerto abre com o valor pendente preenchido', /2\.400,00/.test(await p.locator('.modal .form-grid input.inp').nth(1).inputValue()));
  await modalBtn('Salvar'); await p.waitForTimeout(400);
  ok('depois do acerto, saldo pendente zerado', await p.locator('.kpi', { hasText: 'Saldo pendente' }).locator('text=acertado').count() === 1);
  await row().locator('button[title="Excluir"]').click(); await p.waitForSelector('.modal >> text=Parar de dividir');
  await modalBtn('Parar de dividir'); await p.waitForTimeout(400);
  e = await exp('e-aluguel'); ok('lixeira → "Parar de dividir": a despesa continua, sem parte do parceiro', e && e.share === 0 && e.amount === 6000, JSON.stringify(e));
  await p.evaluate(() => MF.app.mutate('t', st => { st.expenses.find(x => x.id === 'e-energia').partnerShare = 100; }));
  ok('a ficha mostra a despesa certa', await p.locator('.card', { hasText: 'Partes fixas' }).locator('tbody tr').count() === 1 && await p.locator('.card', { hasText: 'Partes fixas' }).locator('tbody tr textarea, tbody tr input').first().inputValue() === 'Energia elétrica');
  await p.locator('.card', { hasText: 'Partes fixas' }).locator('tbody tr').first().locator('button[title="Excluir"]').click();
  await p.waitForSelector('.modal >> text=Excluir a despesa'); await modalBtn('Excluir a despesa'); await p.waitForTimeout(400);
  ok('lixeira → "Excluir a despesa": some do app', (await exp('e-energia')) === null);
  // ---------------- Ajuda ----------------
  ok('menu tem "Ajuda e suporte"', await p.evaluate(() => MF.app.NAV.some(x => x[0] === 'ajuda')));
  await p.evaluate(() => MF.app.go('compartilhadas')); await p.click('button[title="Ajuda desta tela"]'); await p.waitForSelector('#page-title:has-text("Ajuda e suporte")');
  ok('ajuda da tela atual abre já no assunto do Casal', await p.locator('details#ajuda-casal[open]').count() === 1 && await p.locator('details[open]').count() === 1);
  ok('todos os assuntos com passos', await p.evaluate(() => MF.help.TOPICS.length >= 15 && MF.help.TOPICS.every(t => t.steps.length >= 2)));
  await p.fill('input[aria-label="Buscar na ajuda"]', 'authenticator'); await p.waitForTimeout(200);
  ok('busca encontra "Authenticator" e abre os resultados', await p.locator('details.help-topic').count() >= 1 && await p.locator('details.help-topic:not([open])').count() === 0 && await p.locator('#ajuda-aparelhos').count() === 1);
  await p.fill('input[aria-label="Buscar na ajuda"]', 'xyzinexistente'); await p.waitForTimeout(200);
  ok('busca sem resultado orienta a escrever para nós', await p.locator('text=Nada encontrado').count() === 1);
  await p.fill('input[aria-label="Buscar na ajuda"]', ''); await p.locator('#ajuda-bancos summary').click();
  await p.locator('#ajuda-bancos button:has-text("Abrir: Configurações")').click(); await p.waitForSelector('#page-title:has-text("Configurações")');
  ok('"Abrir: ..." leva à tela do assunto', true);
  // contato
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.waitForTimeout(1700); await p.keyboard.press('?'); await p.waitForSelector('#page-title:has-text("Ajuda e suporte")'); ok('tecla ? abre a ajuda', true);
  ok('sem e-mail configurado, só o botão de copiar', await p.locator('button:has-text("Enviar por e-mail")').count() === 0 && await p.locator('button:has-text("Copiar a mensagem")').count() === 1);
  await p.fill('textarea[aria-label="Sua mensagem"]', 'Meu cartão 4111 1111 1111 1111 não aparece na fatura'); await p.click('button:has-text("Copiar a mensagem")');
  await p.waitForSelector('.modal >> text=Tire os dados sensíveis'); ok('mensagem com número de cartão é barrada antes de enviar', true); await modalBtn('OK').catch(() => p.keyboard.press('Escape')); await p.waitForTimeout(200);
  if (await p.locator('.overlay').count()) await p.locator('.modal footer button').last().click();
  await p.fill('textarea[aria-label="Sua mensagem"]', 'Não encontro onde importar a fatura do cartão.'); await p.click('button:has-text("Copiar a mensagem")'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  ok('mensagem copiada com assunto, versão e aparelho, sem dados financeiros', /\[Lobeira\] Dúvida: Não encontro/.test(clip) && /Versão do app: 1\.\d+\.\d/.test(clip) && /Aparelho: /.test(clip), clip);
  await p.evaluate(() => { MF.SUPPORT_EMAIL = 'suporte@exemplo.com'; MF.app.render(); }); await p.waitForSelector('button:has-text("Enviar por e-mail")');
  ok('com e-mail configurado, aparece "Enviar por e-mail"', await p.locator('text=/pronta para suporte@exemplo\\.com/').count() === 1);
  // PJ: passo a passo novo
  await p.evaluate(() => { const id = MF.util.uid(); MF.app.mutate('pj', st => { st.accounts.push({ id, name: 'Mercado Pago PJ', kind: 'conta', holder: 'pj', pjBank: 'mercadopago', balance: 0 }); }); MF.pj.importGuide(MF.session.state.accounts.find(a => a.id === id)); });
  await p.waitForSelector('.modal >> text=Extrato de Mercado Pago PJ');
  ok('passo a passo do Mercado Pago com os menus do app (e o aviso do Mercado Livre)', await p.locator('.modal', { hasText: 'Consultar transações' }).count() === 1 && await p.locator('.modal', { hasText: 'não o do Mercado Livre' }).count() === 1 && await p.locator('.modal', { hasText: 'Gerar extrato da conta' }).count() === 1);
  // Qualidade dos dados: motivo certo quando um banco para de chegar
  const msgs = await p.evaluate(() => { MF.app.mutate('bancos', st => { st.bank = st.bank || {}; st.bank.lastItems = [{ id: 'i1', institution: 'Banco A', ok: false, error: 'x', errorCode: 'not_shared' }, { id: 'i2', institution: 'Banco B', ok: false, error: 'y', errorCode: 'auth' }]; });
    const f = MF.checks.run(); return [f.find(x => /Banco A/.test(x.title)), f.find(x => /Banco B/.test(x.title))].map(x => x && x.text); });
  ok('banco não liberado na API: manda marcar em "Conexões na API" (não diz que as chaves foram recusadas)', /Conexões na API/.test(msgs[0] || '') && !/recusad/.test(msgs[0] || ''), msgs[0]);
  ok('chaves recusadas de verdade: manda gerar novo secret', /novo secret/.test(msgs[1] || ''), msgs[1]);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do Casal e da Ajuda passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
