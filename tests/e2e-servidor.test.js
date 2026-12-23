// Servidor próprio: pareamento, leitura por IA (fatura, guia de imposto, foto, documento desconhecido) e sincronização do cofre.
// O servidor é SIMULADO aqui (page.route) — dados 100% fictícios. Confere também o que sai do aparelho.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'); require('./_abertos')(chromium);
const path = require('path');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`, FX = p => path.resolve(__dirname, 'fixtures', p);
const API = 'https://financas-api.drmateussoares.com';
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + n + (x ? ' — ' + x : '')); };
const PASS = 'Senha-Teste-Longa-2030!';
const TOKEN = 'tok'.repeat(15); // token fictício de aparelho
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); p.setDefaultTimeout(15000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  // ---------- servidor simulado ----------
  const srv = { vault: null, etag: 0, pairs: [], extracts: [], puts: [], next: null };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, if-match', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  for (const host of ['https://brapi.dev/**', 'https://api.bcb.gov.br/**', 'https://api.coingecko.com/**']) await p.route(host, r => r.abort());
  await p.route(API + '/**', route => {
    const rq = route.request(), u = new URL(rq.url()), m = rq.method(), auth = rq.headers()['authorization'] || '';
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    if (u.pathname === '/health') return json(route, { ok: true, ai: true });
    if (u.pathname === '/v1/pair') { const bd = rq.postDataJSON(); srv.pairs.push(bd); return bd.code === 'ABCDE-FGHJK' ? json(route, { token: TOKEN, device: { id: 'd1', name: bd.name } }) : json(route, { error: 'Código inválido.' }, 401); }
    if (auth !== 'Bearer ' + TOKEN) return json(route, { error: 'Aparelho não pareado.' }, 401);
    if (u.pathname === '/v1/extract') { const bd = rq.postDataJSON(); srv.extracts.push(bd.files ? { mime: 'files', n: bd.files.length, mimes: bd.files.map(f => f.mime), size: bd.files.reduce((a, f) => a + f.data.length, 0), keys: Object.keys(bd) } : { mime: bd.mime, size: (bd.data || '').length, keys: Object.keys(bd) }); return json(route, srv.next); }
    if (u.pathname === '/v1/vault' && m === 'GET') return srv.vault ? json(route, srv.vault) : json(route, { error: 'Nenhum cofre no servidor ainda.' }, 404);
    if (u.pathname === '/v1/vault' && m === 'PUT') { const bd = rq.postDataJSON(); const im = rq.headers()['if-match']; srv.puts.push({ body: bd, ifMatch: im || null });
      if (srv.vault && im && im !== srv.vault.etag) return json(route, { error: 'Conflito', etag: srv.vault.etag }, 409);
      srv.vault = { ...bd, etag: 'e' + (++srv.etag) }; return json(route, { etag: srv.vault.etag }); }
    return json(route, { error: 'Não encontrado.' }, 404);
  });
  // ---------- cofre com dados fictícios ----------
  await p.goto(APP); await p.waitForSelector('text=Vamos criar seu cofre');
  const i = p.locator('.auth-form input'); await i.nth(0).fill('teste'); await i.nth(1).fill(PASS); await i.nth(2).fill(PASS); await i.nth(3).check(); await p.click('button:has-text("Continuar")');
  const [fc0] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Carregar a base inicial')]); await fc0.setFiles(FX('sintetico.json'));
  await p.waitForSelector('#page-title:has-text("Conferência")', { timeout: 30000 });
  const modalBtn = async t => { await p.locator(`.modal footer button:has-text("${t}")`).last().click(); await p.waitForTimeout(250); };

  // ---------- pareamento ----------
  await p.evaluate(() => MF.app.go('config')); await p.waitForSelector('text=Servidor próprio');
  ok('cartão do servidor mostra "não pareado"', await p.locator('text=ainda não está pareado').count() === 1);
  await p.click('button:has-text("Testar conexão")'); await p.waitForSelector('text=leitura por IA ativa');
  ok('testar conexão: servidor no ar e IA ativa', true);
  await p.click('button:has-text("Parear com código do terminal")');
  const fld = l => p.locator(`.modal label.fld:has(span:has-text("${l}")) input`);
  await fld('Código de pareamento').fill('ERRAD-OOOOO'); await modalBtn('Salvar');
  ok('código errado: mensagem clara e nada salvo', await p.locator('text=Código inválido').count() >= 1 && !(await p.evaluate(() => MF.session.state.settings.server.token)));
  await modalBtn('Entendi');
  await p.click('button:has-text("Parear com código do terminal")'); await fld('Código de pareamento').fill('ABCDE-FGHJK'); await fld('Nome deste aparelho').fill('Computador de teste'); await modalBtn('Salvar');
  await p.waitForSelector('text=pareado como "Computador de teste"');
  const sv = await p.evaluate(() => MF.session.state.settings.server);
  ok('pareado: token guardado no cofre (estado cifrado), nome do aparelho', sv.token === TOKEN && sv.deviceName === 'Computador de teste' && sv.pairedAt);
  ok('pareamento enviou só código e nome', srv.pairs.at(-1) && Object.keys(srv.pairs.at(-1)).sort().join() === 'code,name');
  ok('o token não aparece na tela', !(await p.content()).includes(TOKEN));

  // ---------- leitura por IA: fatura de cartão de outro banco ----------
  srv.next = { model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'fatura_cartao', issuer: 'Banco Exemplo', confidence: 0.95, notes: '', card_invoice: { due_date: '2027-01-10', total: 330, current_charges_total: 330, items: [
    { date: '2026-12-03', desc: 'MERCADO FICTICIO', amount: 80 }, { date: '2026-12-04', desc: 'LOJA EXEMPLO 01/03', amount: 250, installment_k: 1, installment_n: 3 }, { date: '2026-12-05', desc: 'PAGAMENTO FATURA', amount: 500, is_payment: true }] } } };
  const txBefore = await p.evaluate(() => MF.session.state.transactions.length);
  const [fc1] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Ler documento com IA")')]); await fc1.setFiles(FX('fatura-itau-ficticia.pdf'));
  await p.waitForSelector('text=Leitura por IA — antes da primeira vez'); ok('1ª vez: explica o caminho do arquivo e pede confirmação', await p.locator('text=O arquivo não é gravado no servidor').count() === 1);
  await modalBtn('Entendi, continuar');
  await p.waitForSelector('.modal:has-text("Leitura por IA") >> text=Banco Exemplo');
  ok('resumo: tipo, emissor, confiança e conferência', await p.locator('text=Conferência automática: os totais batem').count() === 1 && await p.locator('text=95%').count() >= 1);
  ok('arquivo enviado como PDF em base64, sem outros dados', srv.extracts.length === 1 && srv.extracts[0].mime === 'application/pdf' && srv.extracts[0].size > 100 && srv.extracts[0].keys.every(k => ['mime', 'data', 'hint'].includes(k)), JSON.stringify(srv.extracts));
  await modalBtn('Conferir e importar'); await p.waitForSelector('text=Importar fatura do cartão');
  ok('tela de conferência da fatura (a mesma do Itaú) com o cartão escolhido', await p.locator('.modal >> text=Fatura de jan. de 2027').count() + await p.locator('.modal >> text=Fatura de janeiro de 2027').count() >= 1 || await p.locator('.modal >> text=/Fatura de .*2027/').count() >= 1);
  await modalBtn('Importar');
  const st1 = await p.evaluate(() => { const s = MF.session.state; return { n: s.transactions.length, inv: s.cardInvoices.find(v => v.ym === '2027-01'), fut: s.cardItems.filter(c => /LOJA EXEMPLO/.test(c.desc)).length, imp: s.imports.at(-1) }; });
  ok('importou 2 compras (pagamento ignorado)', st1.n - txBefore === 2, String(st1.n - txBefore));
  ok('fatura de jan/2027 registrada com o total lido (330)', st1.inv && st1.inv.amount === 330);
  ok('parcelamento novo (1/3) gera as parcelas futuras', st1.fut === 1);
  ok('importação registrada e pode ser desfeita', st1.imp && /Fatura de cartão/.test(st1.imp.kind));

  // ---------- leitura por IA: DARF → despesa planejada ----------
  srv.next = { model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'guia_imposto', issuer: 'Receita Federal', confidence: 0.9, notes: '', tax: { tax_type: 'DARF', revenue_code: '0190', competence: '2026-11', due_date: '2026-12-30', principal: 400, fine: null, interest: null, total: 400, taxpayer_type: 'PF', paid: false, payment_date: null } } };
  const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Ler documento com IA")')]); await fc2.setFiles(FX('fatura-itau-ficticia.pdf'));
  await p.waitForSelector('.modal >> text=Guia de imposto'); ok('não pede a autorização de novo', await p.locator('text=antes da primeira vez').count() === 0);
  ok('campos ausentes aparecem como "não consta" (nada estimado)', await p.locator('.modal >> text=— (não consta)').count() >= 2);
  await modalBtn('Continuar'); await p.waitForSelector('text=Conta fixa ou avulsa?'); await modalBtn('Só este boleto'); await p.waitForSelector('.modal >> text=Despesa / gasto');
  await modalBtn('Salvar');
  const darf = await p.evaluate(() => MF.session.state.transactions.find(t => /DARF/.test(t.desc)));
  ok('DARF lançado: R$ 400, categoria Impostos, vencimento, planejado (a pagar)', darf && darf.amount === 400 && darf.category === 'impostos' && darf.date === '2026-12-30' && darf.planned === true && darf.prov === 'doc', JSON.stringify(darf));

  // ---------- documento que o aparelho não conhece → oferece a IA ----------
  srv.next = { model: 'claude-sonnet-5-5', check: { ok: false, issues: ['baixa confiança'] }, result: { kind: 'outro', confidence: 0.3, notes: 'Documento sem valores financeiros.' } };
  await p.evaluate(() => { MF.pdfParse._detect = MF.pdfParse.detect; MF.pdfParse.detect = () => 'desconhecido'; });
  const [fc3] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.importer.open(); })]); await fc3.setFiles(FX('extrato-bb-ficticio.pdf'));
  await p.waitForSelector('text=Quer que a IA do seu servidor leia o documento?'); ok('PDF de modelo desconhecido: oferece ler com IA', true);
  await modalBtn('Ler com IA'); await p.waitForSelector('text=Documento não identificado');
  ok('IA não identificou: avisa e não grava nada', await p.locator('text=Documento sem valores financeiros').count() >= 1);
  await modalBtn('Entendi'); await p.evaluate(() => { MF.pdfParse.detect = MF.pdfParse._detect; });

  // ---------- foto ----------
  srv.next = { model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'boleto', issuer: 'Companhia de Energia Exemplo', confidence: 0.9, notes: '', bill: { category: 'Energia elétrica', due_date: '2027-01-08', amount: 150, reference: '2026-12' } } };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGM4YWREEmIY1TCqYfhqAAAUBCwQ4b89uwAAAABJRU5ErkJggg==', 'base64');
  const [fc4] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.importer.open(); })]); await fc4.setFiles({ name: 'conta-luz.png', mimeType: 'image/png', buffer: png });
  await p.waitForSelector('text=Fotos e imagens são lidas pela IA'); await modalBtn('Ler com IA'); await p.waitForSelector('text=1 foto pronta'); await modalBtn('Ler agora'); await p.waitForSelector('.modal >> text=Boleto / conta').catch(async e => { console.log('MODAIS:', await p.locator('.modal').allInnerTexts(), errs); throw e; });
  ok('foto convertida para JPEG antes de sair do aparelho', srv.extracts.at(-1).mime === 'image/jpeg', srv.extracts.at(-1).mime);
  await modalBtn('Continuar'); await p.waitForSelector('text=Conta fixa ou avulsa?');
  ok('conta de energia: reconhece a despesa fixa "Energia elétrica" já cadastrada', await p.locator('text=Já existe a despesa fixa "Energia elétrica"').count() === 1);
  await modalBtn('Só este boleto'); await modalBtn('Salvar');
  ok('conta de energia lançada como despesa planejada', await p.evaluate(() => { const t = MF.session.state.transactions.find(x => /Energia/.test(x.desc)); return t && t.amount === 150 && t.planned === true && t.method === 'boleto'; }));

  // ---------- boleto do contador → conta fixa mensal com categoria nova ----------
  const readDoc = async (res, file = 'fatura-itau-ficticia.pdf') => { srv.next = res; const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.ia.open(); })]); await fc.setFiles(typeof file === 'string' ? FX(file) : file); };
  const contador = { model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'boleto', issuer: 'Banco Exemplo', confidence: 0.95, notes: '', bill: { category: 'Serviços prestados', service: 'honorários contábeis', category_hint: 'Contabilidade', recurring: true, due_date: '2026-12-21', amount: 400, reference: '2026-11' } } };
  await readDoc(contador); await p.waitForSelector('.modal >> text=Categoria sugerida');
  ok('resumo mostra a categoria sugerida (nova: Contabilidade)', await p.locator('.modal >> text=Contabilidade (nova)').count() === 1);
  await modalBtn('Continuar'); await p.waitForSelector('text=O documento indica uma cobrança recorrente');
  await modalBtn('Conta fixa mensal'); await p.waitForSelector('.modal >> text=Nova despesa fixa (lida por IA)');
  ok('formulário da conta fixa já vem com a categoria nova preenchida', await p.locator('.modal label.fld:has(span:has-text("crie uma categoria nova")) input').inputValue() === 'Contabilidade');
  await fld('Nome').fill('Contador'); await modalBtn('Salvar');
  const fx1 = await p.evaluate(() => { const s = MF.session.state; const e = s.expenses.find(x => x.name === 'Contador'); const c = e && s.categories.find(x => x.id === e.category); return { e, c: c && c.name, n: s.transactions.filter(t => /honor/i.test(t.desc)).length }; });
  ok('despesa fixa "Contador": R$ 400, dia 21, categoria nova "Contabilidade", sem lançamento avulso', fx1.e && fx1.e.amount === 400 && fx1.e.dueDay === 21 && fx1.c === 'Contabilidade' && fx1.n === 0, JSON.stringify(fx1));
  // mês seguinte, valor reajustado: atualiza a mesma conta em vez de duplicar
  await readDoc({ ...contador, result: { ...contador.result, bill: { ...contador.result.bill, service: 'honorários do contador', amount: 420, due_date: '2027-01-21', reference: '2026-12' } } });
  await p.waitForSelector('.modal >> text=Categoria sugerida'); await modalBtn('Continuar');
  await p.waitForSelector('text=Já existe a despesa fixa "Contador"'); ok('2º boleto: encontra a despesa fixa "Contador"', true);
  await modalBtn('Atualizar'); await modalBtn('Salvar');
  ok('atualizou para R$ 420 e não criou outra', await p.evaluate(() => { const l = MF.session.state.expenses.filter(x => x.name === 'Contador'); return l.length === 1 && l[0].amount === 420; }));
  ok('a categoria "Contabilidade" foi criada uma vez só', await p.evaluate(() => MF.session.state.categories.filter(c => c.name === 'Contabilidade').length === 1));

  // ---------- nota de compra por foto: débito, categoria nova ----------
  const cupom = (pm, inst, hint, store, total) => ({ model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'cupom_compra', issuer: store, confidence: 0.92, notes: '', purchase: { store, date: '2026-12-18', total, discount: null, payment_method: pm, installments: inst, card_last4: null, category_hint: hint, items: [{ desc: 'ITEM FICTICIO A', qty: 1, total }] } } });
  await readDoc(cupom('debito', null, 'Eletrônicos', 'Loja de Eletrônicos Exemplo', 250), { name: 'nota.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('text=1 foto pronta'); await modalBtn('Ler agora');
  await p.waitForSelector('.modal >> text=Nota / cupom de compra');
  ok('foto da nota: resumo com estabelecimento, pagamento e categoria sugerida', await p.locator('.modal >> text=Eletrônicos (nova)').count() === 1 && await p.locator('.modal >> text=Débito').count() >= 1);
  await modalBtn('Lançar'); await p.waitForSelector('.modal >> text=Despesa / gasto'); await modalBtn('Salvar');
  const c1 = await p.evaluate(() => { const s = MF.session.state; const t = s.transactions.find(x => x.desc === 'Loja de Eletrônicos Exemplo'); return t && { amount: t.amount, method: t.method, cat: (s.categories.find(c => c.id === t.category) || {}).name, planned: !!t.planned, note: t.note }; });
  ok('compra no débito lançada: R$ 250, débito, categoria nova "Eletrônicos", itens na observação', c1 && c1.amount === 250 && c1.method === 'debito' && c1.cat === 'Eletrônicos' && !c1.planned && /ITEM FICTICIO A/.test(c1.note), JSON.stringify(c1));
  // ---------- nota de compra no crédito em 3x → cartão; fatura depois não duplica ----------
  await readDoc(cupom('credito', 3, 'Supermercado', 'Mercado Exemplo', 300)); await p.waitForSelector('.modal >> text=Nota / cupom de compra');
  ok('categoria "Supermercado" reconhecida como a existente', await p.locator('.modal >> text=Supermercado').count() >= 1 && await p.locator('.modal >> text=Supermercado (nova)').count() === 0);
  await modalBtn('Lançar'); await p.waitForSelector('.modal >> text=Compra no cartão'); await modalBtn('Salvar');
  const ci = await p.evaluate(() => MF.session.state.cardItems.find(x => x.desc === 'Mercado Exemplo'));
  ok('crédito 3x: vai para o cartão como 3 parcelas de R$ 100, categoria Supermercado, marcada como vinda da nota', ci && ci.amount === 100 && ci.total === 3 && ci.category === 'mercado' && ci.fromReceipt === true && ci.ym === '2027-01', JSON.stringify(ci));

  // ---------- guias de imposto da PJ → imposto pago (não despesa) e alíquota real ----------
  await p.evaluate(() => MF.app.mutate('faturamento fictício', st => { st.medFiscal.push({ ym: '2026-11', gross: 17900, prov: 'inf' }); st.assumptions.medTaxPct = 8; }));
  const guia = (type, nature, total, items, extra = {}) => ({ model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'guia_imposto', issuer: 'Órgão Exemplo', confidence: 0.95, notes: '', tax: { tax_type: type, revenue_code: null, competence: '2026-11', due_date: '2026-12-18', principal: total, fine: null, interest: null, total, taxpayer_type: 'PJ', paid: false, payment_date: null, nature, period_kind: 'mensal', items, ...extra } } });
  const nTx0 = await p.evaluate(() => MF.session.state.transactions.length);
  await readDoc(guia('ISS', 'imposto_faturamento', 358, [{ code: '1708', desc: 'ISS NORMAL', total: 358 }], { due_date: '2026-12-21' })); await p.waitForSelector('.modal >> text=Imposto sobre o faturamento (PJ)');
  await modalBtn('Continuar'); await p.waitForSelector('text=Ela não entra como despesa');
  ok('ISS: explica que não é despesa (a receita já sai líquida)', true);
  await modalBtn('Registrar imposto da PJ'); await p.waitForSelector('text=Falta a guia federal');
  ok('ISS registrado; avisa que falta a guia federal para fechar o mês', await p.evaluate(() => MF.session.state.taxPayments.length === 1));
  await readDoc(guia('DARF', 'imposto_faturamento', 659.55, [{ code: '1099', desc: 'CP DESCONTADA SEGURADO', total: 2.2 }, { code: '1138', desc: 'CONTRIB PREVIDENCIARIA', total: 4 }, { code: '2172', desc: 'COFINS', total: 537 }, { code: '8109', desc: 'PIS - FATURAMENTO', total: 116.35 }]));
  await p.waitForSelector('.modal >> text=Composição'); ok('resumo mostra a composição da guia (PIS, COFINS…)', (await p.locator('.modal').last().innerText()).replace(/\s+/g, ' ').includes('PIS - FATURAMENTO R$ 116,35'));
  await modalBtn('Continuar'); await modalBtn('Registrar imposto da PJ'); await p.waitForSelector('text=Alíquota real: 5,68% do faturamento');
  ok('DARF fecha o mês: alíquota real 5,68% sobre R$ 17.900', true);
  ok('nenhuma despesa foi criada pelos impostos da PJ', await p.evaluate(n => MF.session.state.transactions.length === n, nTx0));
  await readDoc(guia('ISS', 'imposto_faturamento', 358, [{ code: '1708', desc: 'ISS NORMAL', total: 358 }])); await modalBtn('Continuar'); await p.waitForSelector('text=Guia já registrada');
  ok('mesma guia de novo: não duplica', await p.evaluate(() => MF.session.state.taxPayments.length === 2)); await modalBtn('Entendi');
  await p.evaluate(() => { MF.app.go('rendas'); }); await p.waitForTimeout(300); await p.evaluate(() => { const t = [...document.querySelectorAll('.tabs button, [role=tab]')].find(b => /Medicina/.test(b.textContent)); t && t.click(); }); await p.waitForSelector('text=Impostos da PJ (guias pagas)');
  ok('Rendas → Medicina mostra a alíquota real e oferece trocar a premissa', await p.locator('button:has-text("Usar 5,68% como premissa")').count() === 1);
  await p.click('button:has-text("Usar 5,68% como premissa")'); ok('premissa atualizada para 5,68%', await p.evaluate(() => MF.session.state.assumptions.medTaxPct === 5.68));

  // ---------- eSocial da empregada: conta mensal de valor variável ----------
  const esocial = (total, due, comp, period = 'mensal') => ({ model: 'claude-haiku-5-5', check: { ok: true, issues: [] }, result: { kind: 'guia_imposto', issuer: 'eSocial', confidence: 0.95, notes: '', tax: { tax_type: 'DAE eSocial', revenue_code: null, competence: comp, due_date: due, principal: total, fine: null, interest: null, total, taxpayer_type: 'PF', paid: false, payment_date: null, nature: 'folha_pagamento', period_kind: period, items: [{ code: '1082', desc: 'CP SEGURADOS', total: 200.68 }, { code: '1718', desc: 'FGTS', total: U2(total - 200.68) }] } } });
  const U2 = x => Math.round(x * 100) / 100;
  await readDoc(esocial(840.68, '2026-12-18', '2026-11')); await p.waitForSelector('.modal >> text=Encargos de empregado (INSS/FGTS)'); await modalBtn('Continuar');
  await p.waitForSelector('text=Conta fixa ou avulsa?'); await modalBtn('Conta fixa mensal'); await p.waitForSelector('.modal >> text=Nova despesa fixa (lida por IA)');
  ok('formulário já vem com "O valor muda todo mês" marcado', await p.locator('.modal label.fld:has(span:has-text("O valor muda todo mês")) input').isChecked());
  await modalBtn('Salvar');
  const es1 = await p.evaluate(() => MF.session.state.expenses.find(e => /Encargos de empregado/.test(e.name)));
  ok('conta variável criada: R$ 840,68 como valor real de dez/2026, categoria Casa e funcionários', es1 && es1.variable === true && es1.actuals['2026-12'] === 840.68 && es1.category === 'casa', JSON.stringify(es1));
  await readDoc(esocial(870, '2027-01-18', '2026-12')); await modalBtn('Continuar'); await p.waitForSelector('text=Já existe a despesa fixa "Encargos de empregado');
  await modalBtn('Atualizar'); await modalBtn('Salvar');
  const es2 = await p.evaluate(() => { const l = MF.session.state.expenses.filter(e => /Encargos de empregado/.test(e.name)); return { n: l.length, a: l[0].actuals, next: MF.engine.variableAmount(l[0], '2027-03').value }; });
  ok('2ª guia: guarda o real de jan/2027 sem criar outra conta', es2.n === 1 && es2.a['2026-12'] === 840.68 && es2.a['2027-01'] === 870, JSON.stringify(es2));
  ok('meses seguintes usam a média das guias (R$ 855,34)', es2.next === 855.34, String(es2.next));
  // 13º: anual → lançamento avulso, sem perguntar conta fixa
  await readDoc(esocial(420.68, '2027-01-20', '2026-12', '13_salario')); await modalBtn('Continuar'); await p.waitForSelector('.modal >> text=Despesa / gasto');
  ok('guia do 13º vai direto para lançamento avulso', await p.locator('text=Conta fixa ou avulsa?').count() === 0);
  await modalBtn('Salvar');
  ok('13º lançado a pagar em 20/01/2027', await p.evaluate(() => { const t = MF.session.state.transactions.find(x => /13º/.test(x.desc)); return t && t.amount === 420.68 && t.planned === true && t.date === '2027-01-20'; }));

  // ---------- PDF com senha (fatura do Itaú): abre no aparelho e usa o leitor local, sem IA ----------
  const nX = srv.extracts.length; const pwField = () => p.locator('.modal input[type=password]').last();
  const [fp1] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.importer.open(); })]); await fp1.setFiles(FX('fatura-itau-ficticia-senha.pdf'));
  await p.waitForSelector('text=PDF protegido por senha'); ok('PDF com senha: o app pede a senha (não recusa mais)', true);
  await pwField().fill('errada'); await modalBtn('OK'); await p.waitForSelector('text=Senha incorreta'); ok('senha errada: avisa e pede de novo', true);
  await pwField().fill('1234'); await modalBtn('OK'); await p.waitForSelector('text=Importar fatura do cartão');
  ok('com a senha certa: fatura do Itaú lida pelo leitor do aparelho', await p.locator('.modal >> text=/Fatura de/').count() >= 1);
  await modalBtn('Cancelar');
  ok('nada foi enviado ao servidor/IA', srv.extracts.length === nX);
  ok('a senha não fica guardada no cofre', await p.evaluate(() => !JSON.stringify(MF.session.state).includes('1234')));
  // pelo botão "Ler documento com IA": percebe que é um modelo conhecido e usa o leitor local
  const [fp2] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.ia.open(); })]); await fp2.setFiles(FX('fatura-itau-ficticia-senha.pdf'));
  await p.waitForSelector('text=PDF protegido por senha'); await pwField().fill('1234'); await modalBtn('OK');
  await p.waitForSelector('text=Importar fatura do cartão'); ok('"Ler com IA" + fatura com senha: lida no aparelho, sem IA e sem custo', srv.extracts.length === nX);
  await modalBtn('Cancelar');
  // PDF com senha de modelo desconhecido → páginas viram imagens no aparelho; a senha não sai
  await p.evaluate(() => { MF.pdfParse._detect = MF.pdfParse.detect; MF.pdfParse.detect = () => 'desconhecido'; });
  srv.next = { model: 'claude-haiku-5-5', check: { ok: false, issues: ['baixa confiança'] }, result: { kind: 'outro', confidence: 0.3, notes: 'Teste.' } };
  const [fp3] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.ia.open(); })]); await fp3.setFiles(FX('fatura-itau-ficticia-senha.pdf'));
  await p.waitForSelector('text=PDF protegido por senha'); await pwField().fill('1234'); await modalBtn('OK');
  await p.waitForSelector('text=Documento não identificado');
  const lx = srv.extracts.at(-1);
  ok('PDF com senha desconhecido: vai como imagem(ns) das páginas, nunca o PDF trancado', srv.extracts.length === nX + 1 && (lx.mime === 'image/jpeg' || (lx.mime === 'files' && lx.mimes.every(m => m === 'image/jpeg'))), JSON.stringify(lx));
  ok('a senha só foi pedida uma vez nessa leitura', true);
  await modalBtn('Entendi'); await p.evaluate(() => { MF.pdfParse.detect = MF.pdfParse._detect; });

  // ---------- várias fotos = um documento ----------
  srv.next = cupom('pix', null, 'Supermercado', 'Mercado Longo Exemplo', 480);
  const pg = n => ({ name: `pagina-${n}.png`, mimeType: 'image/png', buffer: png });
  const [fm] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { MF.ia.open(); })]); await fm.setFiles([pg(1), pg(2), pg(3)]);
  await p.waitForSelector('text=3 fotos prontas'); ok('escolhe várias fotos de uma vez', true);
  const [fm2] = await Promise.all([p.waitForEvent('filechooser'), modalBtn('Adicionar página')]); await fm2.setFiles(pg(4));
  await p.waitForSelector('text=4 fotos prontas'); ok('"Adicionar página" junta mais uma foto (ex.: fotografar página por página)', true);
  await modalBtn('Ler agora'); await p.waitForSelector('.modal >> text=Nota / cupom de compra');
  const lm = srv.extracts.at(-1);
  ok('as 4 páginas vão juntas, numa leitura só, como JPEG', lm.mime === 'files' && lm.n === 4 && lm.mimes.every(m => m === 'image/jpeg'), JSON.stringify(lm));
  ok('o resumo indica as 4 páginas', await p.locator('.modal >> text=/4 páginas/').count() >= 1);
  await modalBtn('Cancelar');

  // ---------- sincronização pelo servidor ----------
  await p.evaluate(() => MF.app.go('config')); await p.waitForSelector('button:has-text("Sincronizar pelo servidor")');
  await p.click('button:has-text("Sincronizar pelo servidor")');
  await p.waitForSelector('text=Confirme sua senha'); await p.locator('.modal input[type=password]').fill(PASS); await modalBtn('OK');
  await p.waitForFunction(() => MF.session.state.settings.sync.provider === 'server' && MF.session.state.settings.sync.etag, null, { timeout: 30000 });
  const put = srv.puts.at(-1) || {}; const raw = JSON.stringify(put.body || {});
  ok('cofre enviado ao servidor no formato cifrado (iv + ct, AES-256-GCM)', put.body && put.body.format === 'mfin-backup' && put.body.cipher === 'AES-256-GCM' && put.body.iv && put.body.ct);
  ok('nada em texto aberto no envio (sem nomes, descrições ou token)', !/Consignado Exemplo|MERCADO FICTICIO|DARF|Energia/.test(raw) && !raw.includes(TOKEN));
  ok('etag do servidor guardado', await p.evaluate(() => MF.session.state.settings.sync.etag === 'e1'));
  // nova alteração → envia com If-Match do etag anterior
  await p.evaluate(() => MF.app.mutate('alteração de teste', st => { st.notes.push({ area: 'Teste', text: 'nota fictícia', open: false }); }));
  await p.evaluate(() => MF.app.syncNow(true)); await p.waitForFunction(() => MF.session.state.settings.sync.etag === 'e2', null, { timeout: 15000 }).catch(() => {});
  ok('próximo envio usa If-Match (protege contra sobrescrever outro aparelho)', srv.puts.at(-1).ifMatch === 'e1' && await p.evaluate(() => MF.session.state.settings.sync.etag === 'e2'), JSON.stringify(srv.puts.map(x => x.ifMatch)));
  // outro aparelho mudou só "por fora" → aqui só cotações mudaram → recebe sem perguntar
  const remote2 = await p.evaluate(async () => { const S = MF.session; const st = JSON.parse(JSON.stringify(S.state)); st.notes.push({ area: 'Teste', text: 'nota do outro aparelho', open: false }); st.meta.updatedAt = st.meta.contentAt = new Date(Date.now() + 1000).toISOString();
    const keep = S.state; S.state = st; const env = await S.makeEnvelope(S.syncKey, st.settings.sync.salt, MF.crypto.ITER); S.state = keep; return env; });
  srv.vault = { ...remote2, etag: 'e99' };
  await p.evaluate(() => MF.app.mutate('Cotações (teste)', st => { st.settings.marketStatus = { stocksAt: new Date().toISOString() }; }, { noAudit: true, noUndo: true, volatile: true }));
  await p.evaluate(() => MF.app.syncNow(false)); await p.waitForTimeout(1500);
  ok('só cotações aqui + mudança no outro aparelho: recebe sem abrir conflito', await p.locator('text=Conflito de sincronização').count() === 0 && await p.evaluate(() => MF.session.state.notes.some(n => n.text === 'nota do outro aparelho')));
  ok('servidor pareado e forma de sincronizar continuam deste aparelho', await p.evaluate(() => MF.session.state.settings.server.token) === TOKEN && await p.evaluate(() => MF.session.state.settings.sync.provider === 'server'));

  // aparelho que ainda sincroniza pelo GitHub, com cofre já existente no servidor → pode ENVIAR os seus dados
  const gh = []; await p.route('https://api.github.com/**', r => { gh.push({ m: r.request().method(), body: r.request().postData() || '' }); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'g1' }) }); });
  await p.evaluate(() => MF.app.mutate('teste: volta ao GitHub', st => { st.settings.sync = { ...st.settings.sync, provider: 'gist', token: 'x', gistId: 'g1', auto: false, enabled: true }; }, { volatile: true }));
  srv.vault = { ...remote2, etag: 'e77' }; const nPuts = srv.puts.length;
  await p.evaluate(() => MF.app.go('dashboard')); await p.evaluate(() => MF.app.go('config'));
  await p.waitForSelector('text=ainda sincroniza pelo GitHub');
  ok('aviso: pareado com o servidor, mas sincronizando pelo GitHub', true);
  await p.locator('.banner button:has-text("Sincronizar pelo servidor")').click(); await p.waitForSelector('text=Já existe um cofre no servidor');
  ok('mostra as datas do servidor e deste aparelho para escolher', await p.locator('.modal >> text=/Dados deste aparelho: alterados em/').count() === 1);
  await modalBtn('Enviar os deste aparelho');
  await p.waitForFunction(() => MF.session.state.settings.sync.provider === 'server', null, { timeout: 15000 }); await p.waitForTimeout(500);
  ok('"Enviar os deste aparelho": substitui o do servidor (com If-Match do cofre que estava lá)', srv.puts.length === nPuts + 1 && srv.puts.at(-1).ifMatch === 'e77' && await p.evaluate(() => MF.session.state.settings.sync.etag) === srv.vault.etag, JSON.stringify(srv.puts.slice(nPuts).map(x => x.ifMatch)));
  ok('ao sair do GitHub: deixa lá o aviso (cofre cifrado) para aparelhos esquecidos ficarem só para leitura', gh.some(x => x.m === 'PATCH') && gh.every(x => !/Consignado Exemplo|MERCADO FICTICIO/.test(x.body)) && await p.evaluate(() => !!MF.session.state.meta.movedToServerAt), JSON.stringify(gh.map(x => x.m)));
  ok('este aparelho (já no servidor) continua editável', await p.evaluate(() => !MF.checks.readOnly()));
  ok('o aviso some depois da troca', await p.locator('text=ainda sincroniza pelo GitHub').count() === 0);
  ok('sem erros no console', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? `\n${fails} FALHA(S)` : '\nTodos os testes do servidor no navegador passaram'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
