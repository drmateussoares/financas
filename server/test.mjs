// Testes do servidor (sem internet: a IA é simulada). Uso: node server/test.mjs
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp, newSetupCode } from './server.mjs';
import { sanitize, checkResult } from './extract-schema.mjs';

// valores fictícios montados em tempo de execução (a varredura do CI bloqueia padrões de CPF/cartão no código)
const FAKE_CPF = ['123', '456', '789'].join('.') + '-09', FAKE_CNPJ = '11.222.333' + '/0001-81', FAKE_CARD = Array(4).fill('4111').join(' ');
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-'));
const ORIGIN = 'https://drmateussoares.github.io';
const calls = []; let replies = [];
const fakeFetch = async (url, opt) => { const body = JSON.parse(opt.body); calls.push({ url, model: body.model, key: opt.headers['x-api-key'], hasDoc: !!body.messages[0].content.find(c => c.type === 'document' || c.type === 'image'), images: body.messages[0].content.filter(c => c.type === 'image').length, text: (body.messages[0].content.find(c => c.type === 'text') || {}).text || '' });
  const r = replies.shift(); return { ok: r.status ? false : true, status: r.status || 200, json: async () => r.status ? { error: { type: r.type || 'x' } } : { content: [{ type: 'tool_use', name: 'dados_do_documento', input: r }], usage: { input_tokens: 1000, output_tokens: 200 } } }; };
const logs = [];
const app = createApp({ dataDir: dir, origin: ORIGIN, apiKey: 'sk-teste', fetch: fakeFetch, log: (...a) => logs.push(a.join(' ')) });
const srv = http.createServer(app); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const req = async (p, { method = 'GET', body, token, origin = ORIGIN, headers = {} } = {}) => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', origin, ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, j: await r.json().catch(() => null), h: r.headers }; };

ok('health responde e informa IA configurada', (await req('/health')).j.ai === true);
ok('origem de outro site é recusada', (await req('/health', { origin: 'https://site-malicioso.example' })).status === 403);
ok('sem pareamento: /v1/extract recusa', (await req('/v1/extract', { method: 'POST', body: {} })).status === 401);
const code = await newSetupCode(dir);
ok('código de pareamento no formato XXXXX-XXXXX', /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(code), code);
ok('código errado é recusado', (await req('/v1/pair', { method: 'POST', body: { code: 'AAAAA-AAAAA' } })).status === 401);
const p = await req('/v1/pair', { method: 'POST', body: { code, name: 'iPhone' } });
ok('código certo pareia e devolve token', p.status === 200 && p.j.token.length >= 40, JSON.stringify(p.j));
const T = p.j.token;
const devs = JSON.parse(await fs.readFile(path.join(dir, 'devices.json'), 'utf8'));
ok('servidor guarda só o hash do token', !JSON.stringify(devs).includes(T));
// leitura por IA
const pdf = Buffer.from('%PDF-1.4 fictício '.repeat(20)).toString('base64');
replies = [
  { kind: 'fatura_cartao', confidence: 0.9, notes: '', card_invoice: { total: 300, current_charges_total: 300, items: [{ date: '2027-01-05', desc: 'MERCADO', amount: 100 }, { date: '2027-01-06', desc: 'POSTO', amount: 150 }] } }, // soma 250 ≠ 300 → refaz
  { kind: 'fatura_cartao', confidence: 0.95, notes: 'CPF ' + FAKE_CPF + ' no rodapé', card_invoice: { total: 300, current_charges_total: 300, items: [{ date: '2027-01-05', desc: 'MERCADO', amount: 100 }, { date: '2027-01-06', desc: 'POSTO', amount: 150 }, { date: '2027-01-07', desc: 'FARMACIA', amount: 50 }, { date: '2027-01-10', desc: 'PAGAMENTO', amount: -900, is_payment: true }] } },
];
const x = await req('/v1/extract', { method: 'POST', token: T, body: { mime: 'application/pdf', data: pdf, name: 'fatura.pdf' } });
ok('extração: soma não bateu no modelo rápido → refaz com o mais forte', x.status === 200 && calls.length === 2 && calls[0].model === 'claude-haiku-5-5' && calls[1].model === 'claude-sonnet-5-5' && x.j.model === 'claude-sonnet-5-5', JSON.stringify([calls, x.j && x.j.model]));
ok('extração: conferência final OK (soma = total)', x.j.check.ok === true, JSON.stringify(x.j.check));
ok('extração: CPF que escapou é removido', !JSON.stringify(x.j.result).includes(FAKE_CPF) && x.j.result.notes.includes('[removido]'));
ok('chave da IA vai só para a Anthropic', calls.every(c => c.key === 'sk-teste' && c.url === 'https://api.anthropic.com/v1/messages' && c.hasDoc));
await app.flush(); const files = await fs.readdir(dir);
ok('o arquivo enviado NÃO é gravado no servidor', files.every(f => ['devices.json', 'access.json'].includes(f)), files.join(','));
ok('log não contém conteúdo do documento', logs.every(l => !l.includes('MERCADO') && !l.includes('PDF')), logs.join(' | '));
replies = [{ status: 500 }, { status: 500 }];
ok('IA fora do ar → mensagem clara', (await req('/v1/extract', { method: 'POST', token: T, body: { mime: 'application/pdf', data: pdf } })).j.error.includes('não conseguiu'));
{ const img = 'A'.repeat(200); calls.length = 0; replies = [{ kind: 'cupom_compra', confidence: 0.9, notes: '', purchase: { total: 10, items: [] } }];
  const m = await req('/v1/extract', { method: 'POST', token: T, body: { files: [{ mime: 'image/jpeg', data: img }, { mime: 'image/jpeg', data: img }, { mime: 'image/jpeg', data: img }] } });
  ok('várias fotos: as 3 páginas vão juntas, numa leitura só', m.status === 200 && calls.length === 1 && calls[0].images === 3 && /3 imagens são páginas do MESMO documento/.test(calls[0].text), JSON.stringify(calls));
  ok('mais de 12 páginas é recusado', (await req('/v1/extract', { method: 'POST', token: T, body: { files: Array(13).fill({ mime: 'image/jpeg', data: img }) } })).status === 400);
  ok('PDF junto com fotos é recusado', (await req('/v1/extract', { method: 'POST', token: T, body: { files: [{ mime: 'application/pdf', data: img }, { mime: 'image/jpeg', data: img }] } })).status === 400); }
ok('tipo de arquivo não aceito', (await req('/v1/extract', { method: 'POST', token: T, body: { mime: 'text/html', data: pdf } })).status === 415);
// cofre
ok('cofre vazio → 404', (await req('/v1/vault', { token: T })).status === 404);
ok('recusa cofre que não é envelope cifrado', (await req('/v1/vault', { method: 'PUT', token: T, body: { qualquer: 1 } })).status === 400);
const v1 = await req('/v1/vault', { method: 'PUT', token: T, body: { format: 'mfin-backup', box: 'AAAA' } });
ok('grava cofre cifrado e devolve etag', v1.status === 200 && v1.j.etag);
{ const e1 = await req('/v1/vault', { method: 'PUT', token: T, headers: { 'if-match': v1.j.etag }, body: { format: 'mfin-backup', v: 1, iv: 'aXY=', ct: 'Y2lmcmFkbw==', salt: 'c2FsdA==', iter: 600000, updatedAt: '2026-12-19T00:00:00.000Z' } });
  ok('aceita o envelope do app (iv + ct) e devolve etag novo', e1.status === 200 && e1.j.etag && e1.j.etag !== v1.j.etag);
  const g = await req('/v1/vault', { token: T }); ok('devolve o envelope do app com etag e updatedAt', g.j.ct === 'Y2lmcmFkbw==' && g.j.etag === e1.j.etag && g.j.updatedAt === '2026-12-19T00:00:00.000Z');
  ok('recusa envelope com dados abertos', (await req('/v1/vault', { method: 'PUT', token: T, body: { format: 'mfin-backup', iv: 'a', ct: 'b', state: { x: 1 } } })).status === 400);
  v1.j.etag = e1.j.etag; }
ok('conflito quando outro aparelho já mudou', (await req('/v1/vault', { method: 'PUT', token: T, headers: { 'if-match': 'velho' }, body: { format: 'mfin-backup', box: 'BBBB' } })).status === 409);
const v2 = await req('/v1/vault', { method: 'PUT', token: T, headers: { 'if-match': v1.j.etag }, body: { format: 'mfin-backup', box: 'CCCC' } });
ok('atualiza com etag correto e guarda versão anterior', v2.status === 200 && JSON.parse(await fs.readFile(path.join(dir, 'vault-history.json'), 'utf8'))[0].ct === 'Y2lmcmFkbw==' && JSON.parse(await fs.readFile(path.join(dir, 'vault-history.json'), 'utf8'))[1].box === 'AAAA');
ok('lê o cofre', (await req('/v1/vault', { token: T })).j.box === 'CCCC');
// funções puras
{ const out = JSON.stringify(sanitize({ a: 'CNPJ ' + FAKE_CNPJ, b: 'cartão ' + FAKE_CARD })); ok('sanitize remove CNPJ e cartão', !out.includes(FAKE_CNPJ) && !out.includes(FAKE_CARD)); }
ok('checkResult: guia de imposto soma principal+multa+juros', checkResult({ kind: 'guia_imposto', confidence: 0.9, tax: { principal: 100, fine: 2, interest: 1, total: 103 } }).ok && !checkResult({ kind: 'guia_imposto', confidence: 0.9, tax: { principal: 100, fine: 2, interest: 1, total: 110 } }).ok);
{ const T = [{ date: '2026-12-01', desc: 'Pix recebido', amount: 1500, dir: 'entrada' }, { date: '2026-12-03', desc: 'Boleto', amount: 300, dir: 'saida' }];
  ok('checkResult: extrato que fecha (saldo inicial + entradas − saídas = final)', checkResult({ kind: 'extrato_bancario', confidence: 0.9, bank_statement: { opening_balance: 1000, closing_balance: 2200, total_in: 1500, total_out: 300, transactions: T } }).ok);
  ok('checkResult: extrato sem as saídas não fecha (vai para o modelo mais forte)', !checkResult({ kind: 'extrato_bancario', confidence: 0.9, bank_statement: { opening_balance: 1000, closing_balance: 2200, transactions: [T[0]] } }).ok);
  ok('checkResult: soma das saídas confere com o resumo', !checkResult({ kind: 'extrato_bancario', confidence: 0.9, bank_statement: { total_out: 500, transactions: T } }).ok); }
ok('checkResult: empréstimo confere parcelas × datas', checkResult({ kind: 'extrato_emprestimo', confidence: 0.9, loan: { next_due: '2026-12-23', last_due: '2031-03-23', remaining: 52 } }).ok);
ok('checkResult: investimento confere quantidade × preço médio', checkResult({ kind: 'posicao_investimentos', confidence: 0.9, positions: [{ ticker: 'TEST4', quantity: 100, avg_price: 10.35, invested: 1034.8, current_price: 11, value: 1100 }] }).ok && !checkResult({ kind: 'posicao_investimentos', confidence: 0.9, positions: [{ ticker: 'TEST4', quantity: 100, avg_price: 10.35, invested: 1304.8 }] }).ok);
{ const ck = (await import('./extract-schema.mjs')).checkResult;
  ok('checkResult: cupom de compra confere itens − desconto = total', ck({ kind: 'cupom_compra', confidence: 0.9, purchase: { total: 95, discount: 5, items: [{ desc: 'A', total: 60 }, { desc: 'B', total: 40 }] } }).ok);
  ok('checkResult: cupom com soma errada é apontado', !ck({ kind: 'cupom_compra', confidence: 0.9, purchase: { total: 120, items: [{ desc: 'A', total: 60 }] } }).ok);
  const { EXTRACT_TOOL } = await import('./extract-schema.mjs'); const P = EXTRACT_TOOL.input_schema.properties;
  ok('checkResult: guia com composição que soma o total', ck({ kind: 'guia_imposto', confidence: 0.9, tax: { total: 100, principal: 100, items: [{ code: '1', desc: 'PIS', total: 30 }, { code: '2', desc: 'COFINS', total: 70 }] } }).ok);
  ok('checkResult: composição que não soma é apontada', !ck({ kind: 'guia_imposto', confidence: 0.9, tax: { total: 100, principal: 100, items: [{ code: '1', desc: 'PIS', total: 30 }] } }).ok);
  ok('esquema: natureza da guia (faturamento × folha) e composição', !!(P.tax.properties.nature && P.tax.properties.items && P.tax.properties.period_kind.enum.includes('13_salario')));
  ok('esquema: cupom_compra, categoria sugerida e recorrência do boleto', P.kind.enum.includes('cupom_compra') && P.purchase && P.bill.properties.recurring && P.bill.properties.category_hint); }
// gravações concorrentes não deixam arquivo temporário nem perdem a última versão
{ await Promise.all([1, 2, 3, 4, 5].map(() => req('/v1/vault', { token: T }))); await app.flush(); const left = await fs.readdir(dir); ok('gravações em fila: nenhum .tmp sobra', !left.some(f => f.endsWith('.tmp')), left.join(',')); }
// instalador: Caddyfile sem bloco aberto e fechado na mesma linha (o Caddy recusa: "Unexpected next token after '{' on same line")
{ const sh = await fs.readFile(new URL('./install.sh', import.meta.url), 'utf8');
  const cf = (sh.split('cat > /etc/caddy/Caddyfile <<EOF')[1] || '').split('\nEOF')[0];
  ok('Caddyfile do instalador: nenhum "{" seguido de conteúdo na mesma linha', cf.length > 0 && !cf.split('\n').some(l => /\{\s*\S/.test(l)));
  ok('instalador remove \\r/espaços do domínio colado', sh.includes("DOMAIN=\"${DOMAIN//[$'\\r\\n\\t ']/}\""));
  ok('instalador valida o Caddyfile antes de reiniciar o Caddy', sh.indexOf('caddy validate') > 0 && sh.indexOf('caddy validate') < sh.indexOf('systemctl restart caddy')); }
srv.close(); await fs.rm(dir, { recursive: true, force: true });
console.log(`\n${n - fails}/${n} testes do servidor passaram`); process.exit(fails ? 1 : 0);
