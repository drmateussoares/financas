// "Conectar Meu Pluggy": credenciais DA PESSOA a cada pedido, nunca gravadas nem registradas. Pluggy SIMULADA, dados fictícios.
import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs/promises'; import crypto from 'node:crypto';
import { createApp } from './server.mjs';
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };
const CID = 'cid-da-pessoa-0001', SEC = 'segredo-da-pessoa-XYZ-123', IT = 'abcdef12-3456-4789-8abc-def123456789';
const J = (status, body) => ({ ok: status < 400, status, json: async () => body });
const seen = []; const logs = [];
const pluggy = async (url, opt = {}) => {
  const u = new URL(url); seen.push(u.pathname);
  if (u.pathname === '/auth') { const b = JSON.parse(opt.body); return b.clientId === CID && b.clientSecret === SEC ? J(200, { apiKey: 'k-pessoa' }) : J(401, {}); }
  if ((opt.headers || {})['x-api-key'] !== 'k-pessoa') return J(403, {});
  if (u.pathname === '/items/' + IT) return J(200, { id: IT, connector: { id: 9, name: 'Banco Nove', type: 'PERSONAL_BANK' }, status: 'UPDATED' });
  if (u.pathname.startsWith('/items/')) return J(404, {});
  if (u.pathname === '/accounts') return J(200, { page: 1, totalPages: 1, results: [{ id: 'acc-9', type: 'BANK', name: 'Conta', number: '1234-5', balance: 321, currencyCode: 'BRL' }] });
  if (u.pathname === '/v2/transactions') return J(200, { results: [], next: null });
  if (['/investments', '/loans', '/bills'].includes(u.pathname)) return J(200, { page: 1, totalPages: 1, results: [] });
  return J(404, {});
};
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-with-'));
const TOKEN = 'W'.repeat(43);
await fs.writeFile(path.join(dir, 'devices.json'), JSON.stringify({ devices: [{ id: 'd1', name: 'teste', tokenHash: crypto.createHash('sha256').update(TOKEN).digest('hex') }] }));
// servidor SEM credenciais próprias da Pluggy (como seria para um cliente)
const app = createApp({ dataDir: dir, apiKey: '', log: (...a) => logs.push(a.join(' ')), bankFetch: pluggy, pluggyClientId: '', pluggyClientSecret: '', pluggyItems: '' });
const srv = http.createServer(app); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const post = async (body, token = TOKEN) => { const r = await fetch(base + '/v1/bank/with', { method: 'POST', headers: { origin: 'https://drmateussoares.github.io', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const h = await (await fetch(base + '/health')).json();
ok('/health avisa que o servidor aceita "Conectar Meu Pluggy" mesmo sem credenciais próprias', h.bankWith === true && h.bank === false);
ok('sem pareamento: recusa', (await post({ clientId: CID, clientSecret: SEC, action: 'check' }, '')).status === 401);
ok('formato inválido: recusa com explicação', (await post({ clientId: 'x', clientSecret: SEC, action: 'check' })).status === 400);
let r = await post({ clientId: CID, clientSecret: 'errado-errado-123', action: 'check' });
ok('credenciais recusadas pela Pluggy: explica o que fazer', r.status === 422 && /gere um novo secret/.test(r.j.error), JSON.stringify(r));
r = await post({ clientId: CID, clientSecret: SEC, action: 'check' });
ok('credenciais certas: confirma', r.status === 200 && r.j.ok === true);
r = await post({ clientId: CID, clientSecret: SEC, action: 'check', itemId: IT });
ok('confere uma conexão com as credenciais da pessoa', r.status === 200 && r.j.item.institution === 'Banco Nove');
r = await post({ clientId: CID, clientSecret: SEC, action: 'check', itemId: '99999999-9999-4999-8999-999999999999' });
ok('conexão que não é dessa pessoa: 404 com explicação', r.status === 404 && /Acesso via API/.test(r.j.error));
r = await post({ clientId: CID, clientSecret: SEC, action: 'list', items: [{ id: IT, label: 'Meu banco' }] });
ok('lista as conexões da pessoa com a situação', r.status === 200 && r.j.items.length === 1 && r.j.items[0].status === 'UPDATED');
r = await post({ clientId: CID, clientSecret: SEC, action: 'sync', items: [{ id: IT }, { id: 'nao-e-id' }] });
ok('busca os dados só das conexões dela (ignora ID inválido)', r.status === 200 && r.j.items.length === 1 && r.j.items[0].accounts[0].balance === 321, JSON.stringify(r.j).slice(0, 200));
await app.flush(); ok('nada gravado no servidor (nem credenciais, nem IDs, nem dados)', (await fs.readdir(dir)).join() === 'devices.json', (await fs.readdir(dir)).join());
ok('log sem credenciais nem conteúdo', logs.length > 0 && logs.every(l => !l.includes(SEC) && !l.includes(CID) && !l.includes(IT)), logs.join(' | '));
ok('resposta nunca devolve o secret', !JSON.stringify(r.j).includes(SEC));
ok('o servidor continua sem Open Finance próprio (/v1/bank: 503)', (await fetch(base + '/v1/bank', { headers: { authorization: 'Bearer ' + TOKEN, origin: 'https://drmateussoares.github.io' } })).status === 503);
srv.close(); await fs.rm(dir, { recursive: true, force: true });
console.log(`\n${n - fails}/${n} testes do "Conectar Meu Pluggy" passaram`); process.exit(fails ? 1 : 0);
