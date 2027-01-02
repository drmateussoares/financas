// Servidor do Meu Financeiro — Fase B.
// Sem dependências externas (só Node.js ≥ 22): menos risco de cadeia de suprimentos.
//
// O que faz:
//   • POST /v1/pair      — pareia um aparelho com o código de instalação e devolve um token de aparelho
//   • POST /v1/extract   — recebe um PDF/imagem, pede à IA os dados estruturados e devolve o JSON.
//                          O arquivo NÃO é gravado em disco; o log não guarda conteúdo.
//   • GET/PUT /v1/vault  — guarda o cofre JÁ CRIPTOGRAFADO no aparelho (o servidor não tem a senha)
//   • /v1/account (status), /v1/account/setup, /v1/account/confirm, /v1/account/disable — conta com Authenticator
//   • POST /v1/login     — aparelho novo entra com usuário + chave de acesso (derivada da senha) + código do Authenticator
//   • GET /v1/events    — acessos recentes (entradas, erros, aparelhos); sem IP e sem conteúdo, guardados por 180 dias
//   • POST /v1/erase     — exclui tudo o que o servidor guarda da pessoa (pede o código, se a conta estiver ativa)
//   • GET /health
//
// Configuração por variáveis de ambiente (arquivo /etc/mfin/env, permissão 600):
//   ANTHROPIC_API_KEY, MFIN_DATA_DIR, MFIN_ALLOWED_ORIGIN, PORT, MFIN_MODEL_FAST, MFIN_MODEL_STRONG

import { balance as btcBalance, history as btcHistory } from './btc.mjs';
import { balance as ethBalance, history as ethHistory } from './eth.mjs';
import { withPrices } from './preco.mjs';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { EXTRACT_TOOL, PROMPT, sanitize, checkResult } from './extract-schema.mjs';
import { createBank, parseItems, isItemId } from './bank.mjs';
import { createAccount } from './account.mjs';

let VERSION = '0.3.0'; try { VERSION = (await fs.readFile(new URL('./VERSION', import.meta.url), 'utf8')).trim(); } catch {}

export function createApp(cfg = {}) {
  const C = {
    dataDir: cfg.dataDir || process.env.MFIN_DATA_DIR || '/var/lib/mfin',
    origin: cfg.origin || process.env.MFIN_ALLOWED_ORIGIN || 'https://drmateussoares.github.io',
    apiKey: cfg.apiKey ?? process.env.ANTHROPIC_API_KEY ?? '',
    fast: cfg.fast || process.env.MFIN_MODEL_FAST || 'claude-haiku-5-5',
    strong: cfg.strong || process.env.MFIN_MODEL_STRONG || 'claude-sonnet-5-5',
    fetch: cfg.fetch || globalThis.fetch,
    maxBytes: cfg.maxBytes || 12 * 1024 * 1024, // corpo JSON com o arquivo em base64
    extractPerHour: cfg.extractPerHour || 60,
    bankPerHour: cfg.bankPerHour || 20,
    loginPerHour: cfg.loginPerHour || 20,
    log: cfg.log || ((...a) => console.log(new Date().toISOString(), ...a)),
  };
  // Open Finance (piloto): credenciais da Pluggy só no /etc/mfin/env
  const bank = createBank({ clientId: cfg.pluggyClientId ?? process.env.PLUGGY_CLIENT_ID ?? '', clientSecret: cfg.pluggyClientSecret ?? process.env.PLUGGY_CLIENT_SECRET ?? '', items: parseItems(cfg.pluggyItems ?? process.env.PLUGGY_ITEMS ?? ''), extraItems: async () => (await readJSON('bank-items.json', { items: [] })).items || [], fetch: cfg.bankFetch || C.fetch });
  const file = n => path.join(C.dataDir, n);
  const sha = s => crypto.createHash('sha256').update(s).digest('hex');
  const readJSON = async (n, d) => { try { return JSON.parse(await fs.readFile(file(n), 'utf8')); } catch { return d; } };
  // gravação atômica (arquivo temporário + rename), em fila: duas gravações nunca disputam o mesmo arquivo
  let writes = Promise.resolve(), seq = 0;
  const writeJSON = (n, v) => { const data = JSON.stringify(v); const job = writes.then(async () => { await fs.mkdir(C.dataDir, { recursive: true, mode: 0o700 }); const t = file(n) + '.' + process.pid + '.' + (++seq) + '.tmp'; await fs.writeFile(t, data, { mode: 0o600 }); await fs.rename(t, file(n)); }); writes = job.catch(() => {}); return job; };

  /* ---------------- acessos recentes ---------------- */
  // Só o tipo, a hora e o aparelho. Erros seguidos viram uma linha com a contagem: um ataque não apaga o histórico.
  const KEEP_DAYS = 180, KEEP = 300, now = cfg.now || (() => Date.now()); let evLock = Promise.resolve();
  const note = (k, dev) => { const job = evLock.then(async () => {
    const t = now(), at = new Date(t).toISOString(), db = await readJSON('access.json', { events: [] }), L = (db.events || []).filter(e => t - Date.parse(e.last || e.at) < KEEP_DAYS * 864e5), last = L.find(e => e.k === k);
    if (/-fail$/.test(k) && last && t - Date.parse(last.last || last.at) < 3600e3) { last.n = (last.n || 1) + 1; last.last = at; } else L.unshift({ at, k, n: 1, ...(dev ? { id: dev.id, name: dev.name } : {}) });
    await writeJSON('access.json', { events: L.slice(0, KEEP) });
  }); evLock = job.catch(() => {}); return evLock; };
  async function events() { await evLock; const t = now(), db = await readJSON('access.json', { events: [] }); return { days: KEEP_DAYS, events: (db.events || []).filter(e => t - Date.parse(e.last || e.at) < KEEP_DAYS * 864e5) }; }

  /* ---------------- aparelhos (pareamento por código de instalação) ---------------- */
  // ler-alterar-gravar em fila: sem isso, um "último acesso" gravado ao mesmo tempo poderia ressuscitar um aparelho removido
  let devLock = Promise.resolve();
  const withDevices = fn => { const job = devLock.then(async () => { const db = await readJSON('devices.json', { devices: [] }); db.devices = db.devices || []; const r = await fn(db); if (r && r.save) await writeJSON('devices.json', db); return r && 'out' in r ? r.out : r; }); devLock = job.catch(() => {}); return job; };
  // devices.json: { setupHash, setupTries, devices: [{ id, name, tokenHash, createdAt, lastSeen }] }
  async function auth(req) {
    const m = /^Bearer\s+([A-Za-z0-9_-]{40,})$/.exec(req.headers.authorization || ''); if (!m) return null;
    const h = sha(m[1]);
    return withDevices(db => { const d = db.devices.find(x => crypto.timingSafeEqual(Buffer.from(x.tokenHash), Buffer.from(h))); if (!d) return { out: null };
      const save = !d.lastSeen || Date.now() - Date.parse(d.lastSeen) > 60e3; if (save) d.lastSeen = new Date().toISOString(); return { out: d, save }; });
  }
  const pair = body => withDevices(async db => ({ out: await pairIn(db, body) }));
  async function pairIn(db, body) {
    if (!db.setupHash) return [403, { error: 'Pareamento desativado. Gere um novo código no servidor (mfin-codigo).' }];
    if ((db.setupTries || 0) >= 10) return [429, { error: 'Muitas tentativas. Gere um novo código no servidor (mfin-codigo).' }];
    const code = String(body.code || '').replace(/\s|-/g, '').toUpperCase();
    if (!code || sha(code) !== db.setupHash) { note('pair-fail'); db.setupTries = (db.setupTries || 0) + 1; await writeJSON('devices.json', db); return [401, { error: 'Código inválido.' }]; }
    const { token, dev } = newDevice(db, body.name); db.setupTries = 0; note('pair', dev);
    if (db.devices.length >= (db.maxDevices || 5)) delete db.setupHash; // fecha o pareamento ao atingir o limite
    await writeJSON('devices.json', db);
    return [200, { token, device: { id: dev.id, name: dev.name } }];
  }
  function newDevice(db, name) {
    const token = crypto.randomBytes(32).toString('base64url');
    const dev = { id: crypto.randomUUID(), name: String(name || 'aparelho').slice(0, 60), tokenHash: sha(token), createdAt: new Date().toISOString() };
    db.devices = [...(db.devices || []), dev].slice(-10); return { token, dev };
  }
  /* ---------------- conta (usuário + senha + Authenticator) ---------------- */
  const account = createAccount({
    store: { read: () => readJSON('account.json', null), write: v => writeJSON('account.json', v) },
    issueDevice: name => withDevices(db => { const { token, dev } = newDevice(db, name); return { save: true, out: { token, device: { id: dev.id, name: dev.name } } }; }),
    now: cfg.now, note,
  });
  /** Exclusão definitiva: cofre, versões, conta, conexões de banco, acessos e aparelhos. Espera as filas para nada ser regravado depois. */
  async function erase() {
    await withDevices(async () => { await evLock; await writes; for (const n of ['vault.json', 'vault-history.json', 'account.json', 'bank-items.json', 'access.json', 'devices.json']) await fs.rm(file(n), { force: true }); return { out: true }; });
    const rest = (await fs.readdir(C.dataDir).catch(() => [])).filter(n => /^(vault|vault-history|account|bank-items|access|devices)\.json/.test(n)); for (const n of rest) await fs.rm(file(n), { force: true });
  }

  /* ---------------- limite de uso por aparelho ---------------- */
  // atrás do Caddy, o endereço da conexão é sempre o do próprio servidor: vale o último X-Forwarded-For, que é o Caddy quem escreve
  const ipOf = req => { const r = String(req.socket.remoteAddress || ''), x = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim(); return x && /^(::1|(::ffff:)?127\.)/.test(r) ? x.slice(0, 64) : r; };
  const hits = new Map();
  const limited = (key, perHour) => { const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < 3600e3); if (arr.length >= perHour) return true; arr.push(now); hits.set(key, arr); return false; };

  /* ---------------- IA ---------------- */
  const MIME = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  async function callModel(model, files, hint) {
    const blocks = files.map(f => f.mime === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: f.mime, data: f.data } } : { type: 'image', source: { type: 'base64', media_type: f.mime, data: f.data } });
    const multi = files.length > 1 ? `\nAs ${files.length} imagens são páginas do MESMO documento, em ordem: leia como um documento só.` : '';
    const r = await C.fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': C.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 16000, tools: [EXTRACT_TOOL], tool_choice: { type: 'tool', name: EXTRACT_TOOL.name },
        messages: [{ role: 'user', content: [...blocks, { type: 'text', text: PROMPT + multi + (hint ? `\nDica do usuário sobre o documento: ${String(hint).slice(0, 200)}` : '') }] }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error && j.error.type) || 'erro_ia_' + r.status); e.status = r.status; throw e; }
    const tu = (j.content || []).find(c => c.type === 'tool_use');
    if (!tu) throw new Error('resposta_sem_dados');
    return { data: tu.input, usage: j.usage || {} };
  }
  async function extract(body) {
    if (!C.apiKey) return [503, { error: 'Leitura por IA não configurada no servidor.' }];
    // um arquivo ({ mime, data }) ou várias páginas ({ files: [{ mime, data }, …] }, até 12; PDF só sozinho)
    const files = Array.isArray(body.files) ? body.files.map(f => ({ mime: String(f && f.mime || ''), data: String(f && f.data || '') })) : [{ mime: String(body.mime || ''), data: String(body.data || '') }];
    if (!files.length || files.length > 12) return [400, { error: 'Envie de 1 a 12 páginas.' }];
    for (const f of files) {
      if (!MIME.has(f.mime)) return [415, { error: 'Envie PDF ou imagem (JPG, PNG, WEBP).' }];
      if (!/^[A-Za-z0-9+/=]+$/.test(f.data) || f.data.length < 100) return [400, { error: 'Arquivo inválido.' }];
    }
    if (files.length > 1 && files.some(f => f.mime === 'application/pdf')) return [400, { error: 'Várias páginas: envie só imagens.' }];
    let used = C.fast, out, usage = [];
    try {
      out = await callModel(C.fast, files, body.hint); usage.push({ model: C.fast, ...out.usage });
      const chk = checkResult(out.data);
      if (!chk.ok) { used = C.strong; out = await callModel(C.strong, files, body.hint); usage.push({ model: C.strong, ...out.usage }); }
    } catch (e) {
      if (used === C.fast) { try { used = C.strong; out = await callModel(C.strong, files, body.hint); usage.push({ model: C.strong, ...out.usage }); } catch (e2) { e = e2; out = null; } }
      if (!out) return [502, { error: e.status === 429 ? 'Limite de uso da IA atingido. Tente mais tarde.' : e.status === 400 && /credit/i.test(e.message) ? 'Sem créditos na conta da IA.' : 'A IA não conseguiu ler o documento agora.' }];
    }
    const result = sanitize(out.data);
    return [200, { result, check: checkResult(result), model: used, usage, reads: 2 }]; // reads: 2 = também lê investimentos, saldos, empréstimos e consórcios
  }

  /* ---------------- cofre (já cifrado no aparelho) ---------------- */
  async function getVault() { const v = await readJSON('vault.json', null); return v ? [200, v] : [404, { error: 'Nenhum cofre no servidor ainda.' }]; }
  async function putVault(body, req) {
    // envelope do app: { format: 'mfin-backup', iv, ct, salt, iter, updatedAt, ... } — só texto cifrado
    const cipherText = typeof body?.ct === 'string' && typeof body?.iv === 'string' ? body.iv + '.' + body.ct : typeof body?.box === 'string' ? body.box : null;
    if (!body || body.format !== 'mfin-backup' || !cipherText) return [400, { error: 'Formato inválido (esperado envelope cifrado mfin-backup).' }];
    if (body.data !== undefined || body.state !== undefined) return [400, { error: 'Recusado: o cofre deve chegar já cifrado.' }];
    const cur = await readJSON('vault.json', null); const ifm = req.headers['if-match'];
    if (cur && ifm && ifm !== cur.etag) return [409, { error: 'Conflito: o cofre mudou em outro aparelho.', etag: cur.etag }];
    const etag = sha(cipherText).slice(0, 16); const v = { ...body, etag, storedAt: new Date().toISOString() };
    if (cur) { const hist = await readJSON('vault-history.json', []); hist.unshift(cur); await writeJSON('vault-history.json', hist.slice(0, 30)); }
    await writeJSON('vault.json', v); return [200, { etag }];
  }

  /* ---------------- HTTP ---------------- */
  const cors = (res) => { res.setHeader('access-control-allow-origin', C.origin); res.setHeader('vary', 'origin'); res.setHeader('access-control-allow-headers', 'authorization, content-type, if-match'); res.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS'); res.setHeader('access-control-max-age', '600'); };
  const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(JSON.stringify(obj)); };
  const readBody = req => new Promise((ok, fail) => { let n = 0; const parts = []; req.on('data', c => { n += c.length; if (n > C.maxBytes) { fail(Object.assign(new Error('grande'), { status: 413 })); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { fail(Object.assign(new Error('json'), { status: 400 })); } }); req.on('error', fail); });

  async function handler(req, res) {
    const t0 = Date.now(); const url = new URL(req.url, 'http://x'); let code = 500;
    try {
      cors(res);
      if (req.headers.origin && req.headers.origin !== C.origin) { code = 403; return send(res, 403, { error: 'Origem não permitida.' }); }
      if (req.method === 'OPTIONS') { code = 204; res.writeHead(204); return res.end(); }
      if (url.pathname === '/health') { code = 200; return send(res, 200, { ok: true, ai: !!C.apiKey, bank: bank.configured(), bankWith: true, login: true, version: VERSION }); }
      if (url.pathname === '/v1/pair' && req.method === 'POST') { if (limited('pair:' + ipOf(req), 20)) { code = 429; return send(res, 429, { error: 'Muitas tentativas.' }); } const [c, o] = await pair(await readBody(req)); code = c; return send(res, c, o); }
      if (url.pathname === '/v1/login' && req.method === 'POST') { if (limited('login:' + ipOf(req), C.loginPerHour)) { code = 429; return send(res, 429, { error: 'Muitas tentativas. Tente mais tarde.' }); } const [c, o] = await account.login(await readBody(req)); code = c; return send(res, c, o); }
      const dev = await auth(req); if (!dev) { code = 401; return send(res, 401, { error: 'Aparelho não pareado.' }); }
      if (url.pathname === '/v1/account' && req.method === 'GET') { code = 200; return send(res, 200, await account.status()); }
      if (url.pathname.startsWith('/v1/account/') && req.method === 'POST') {
        if (limited('acc:' + dev.id, 20)) { code = 429; return send(res, 429, { error: 'Muitas tentativas. Tente mais tarde.' }); }
        if (url.pathname === '/v1/account/verify') { const [c, o] = await account.verify(await readBody(req)); code = c; return send(res, c, o); }
        const fn = { '/v1/account/setup': account.setup, '/v1/account/confirm': account.confirm, '/v1/account/disable': account.disable }[url.pathname];
        if (fn) { const [c, o] = await fn(await readBody(req)); code = c; return send(res, c, o); }
      }
      if (url.pathname === '/v1/events' && req.method === 'GET') { code = 200; return send(res, 200, await events()); }
      if (url.pathname === '/v1/erase' && req.method === 'POST') {
        if (limited('erase:' + dev.id, 10)) { code = 429; return send(res, 429, { error: 'Muitas tentativas. Tente mais tarde.' }); }
        const b = await readBody(req) || {}; if (b.confirm !== 'EXCLUIR') { code = 400; return send(res, 400, { error: 'Falta a confirmação.' }); }
        if ((await account.status()).enabled) { const [c, o] = await account.verify(b); if (c !== 200) { code = c; return send(res, c, o); } }
        await erase(); code = 200; return send(res, 200, { ok: true });
      }
      // aparelhos com acesso: listar, dar nome ao próprio, remover (outro aparelho exige o código do Authenticator, se a conta estiver ativa)
      if (url.pathname === '/v1/devices' && req.method === 'GET') { code = 200; return send(res, 200, { devices: await withDevices(db => ({ out: db.devices.map(d => ({ id: d.id, name: d.name, createdAt: d.createdAt || null, lastSeen: d.lastSeen || null, current: d.id === dev.id })) })) }); }
      if ((url.pathname === '/v1/devices/name' || url.pathname === '/v1/devices/remove') && req.method === 'POST') {
        if (limited('dev:' + dev.id, 30)) { code = 429; return send(res, 429, { error: 'Muitas tentativas. Tente mais tarde.' }); }
        const b = await readBody(req) || {};
        if (url.pathname.endsWith('/name')) {
          const name = String(b.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60); if (!name) { code = 400; return send(res, 400, { error: 'Informe um nome.' }); }
          await withDevices(db => { const d = db.devices.find(x => x.id === dev.id); if (d) d.name = name; return { save: true }; }); code = 200; return send(res, 200, { ok: true, name });
        }
        const id = String(b.id || '');
        if (id !== dev.id && (await account.status()).enabled) { const [c, o] = await account.verify(b); if (c !== 200) { code = c; return send(res, c, o); } }
        const gone = await withDevices(db => { const n = db.devices.length, d0 = db.devices.find(d => d.id === id); db.devices = db.devices.filter(d => d.id !== id); if (d0) note('device-removed', d0); return { save: db.devices.length !== n, out: db.devices.length !== n }; });
        code = gone ? 200 : 404; return send(res, code, gone ? { ok: true } : { error: 'Aparelho não encontrado.' });
      }
      if (url.pathname === '/v1/extract' && req.method === 'POST') { if (limited('x:' + dev.id, C.extractPerHour)) { code = 429; return send(res, 429, { error: 'Limite de leituras por hora atingido.' }); } const [c, o] = await extract(await readBody(req)); code = c; return send(res, c, o); }
      if (url.pathname === '/v1/bank' && req.method === 'GET') {
        if (!bank.configured()) { code = 503; return send(res, 503, { error: 'Open Finance não configurado no servidor (sudo mfin-pluggy).' }); }
        if (limited('b:' + dev.id, C.bankPerHour)) { code = 429; return send(res, 429, { error: 'Limite de consultas aos bancos por hora atingido.' }); }
        const today = new Date(); const min = new Date(today.getTime() - 365 * 864e5).toISOString().slice(0, 10); const def = new Date(today.getTime() - 90 * 864e5).toISOString().slice(0, 10);
        let from = url.searchParams.get('from') || def; if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) from = def; if (from < min) from = min;
        try { code = 200; return send(res, 200, await bank.sync(from)); } catch (e) { code = 502; return send(res, 502, { error: 'Não foi possível buscar os dados dos bancos agora.' }); }
      }
      // Saldo público de carteira (Bitcoin, Ethereum): recebe só chave ou endereço PÚBLICO; não grava nem registra.
      // Histórico da carteira com a cotação de cada dia, para estimar o preço médio. Mesmas regras: só chave pública, nada gravado.
      if (url.pathname === '/v1/wallet-history' && req.method === 'POST') { if (limited('hist:' + dev.id, 12)) { code = 429; return send(res, 429, { error: 'Muitas consultas à carteira nesta hora. Tente mais tarde.' }); } const b = await readBody(req) || {}, f = cfg.histFetch || C.fetch || fetch, H = { btc: btcHistory, eth: ethHistory }[b.coin]; if (!H) { code = 400; return send(res, 400, { error: 'Moeda sem leitura de histórico.' }); } let [c, o] = await H(b.keys, f); if (c === 200) o = { moves: await withPrices(b.coin, o.moves, f), at: new Date().toISOString() }; code = c; return send(res, c, o); }
      const wal = req.method === 'POST' && { '/v1/btc': [btcBalance, cfg.btcFetch], '/v1/eth': [ethBalance, cfg.ethFetch] }[url.pathname];
      if (wal) { if (limited(url.pathname + ':' + dev.id, 12)) { code = 429; return send(res, 429, { error: 'Muitas consultas à carteira nesta hora. Tente mais tarde.' }); } const b = await readBody(req) || {}; const [c, o] = await wal[0](b.keys, wal[1] || C.fetch || fetch); code = c; return send(res, c, o); }
      // "Conectar Meu Pluggy": o app manda as credenciais DA PESSOA (guardadas cifradas no cofre dela) a cada pedido.
      // O servidor usa só durante o pedido — não grava, não registra em log, não guarda em memória depois.
      if (url.pathname === '/v1/bank/with' && req.method === 'POST') {
        if (limited('bw:' + dev.id, C.bankPerHour)) { code = 429; return send(res, 429, { error: 'Limite de consultas aos bancos por hora atingido.' }); }
        const b = await readBody(req) || {}; const cred = v => typeof v === 'string' && /^[A-Za-z0-9._-]{8,200}$/.test(v.trim());
        if (!cred(b.clientId) || !cred(b.clientSecret)) { code = 400; return send(res, 400, { error: 'Client ID ou Client Secret em formato inválido. Copie de novo no Meu Pluggy ("Acesso via API").' }); }
        const its = Array.isArray(b.items) ? b.items.filter(i => i && isItemId(i.id)).slice(0, 30).map(i => ({ id: String(i.id).toLowerCase(), label: typeof i.label === 'string' ? i.label.replace(/[\u0000-\u001f<>]/g, '').slice(0, 60) : null })) : [];
        const own = createBank({ clientId: b.clientId.trim(), clientSecret: b.clientSecret.trim(), items: its, fetch: cfg.bankFetch || C.fetch });
        const v = await own.verify();
        if (!v.ok) { code = v.status === 401 ? 401 : 502; return send(res, code === 401 ? 422 : 502, { error: code === 401 ? 'A Pluggy não aceitou o Client ID e o Client Secret. No Meu Pluggy, gere um novo secret e cole os dois de novo.' : 'Não foi possível falar com a Pluggy agora. Tente de novo em instantes.' }); }
        if (b.action === 'check') {
          if (!b.itemId) { code = 200; return send(res, 200, { ok: true }); }
          if (!isItemId(b.itemId)) { code = 400; return send(res, 400, { error: 'Isso não parece um ID de conexão da Pluggy (formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).' }); }
          const c = await own.check(String(b.itemId).toLowerCase());
          if (!c.ok) { code = 404; return send(res, 404, { error: 'A Pluggy não encontrou essa conexão para as suas credenciais. No Meu Pluggy, confira se ela está marcada em "Acesso via API" e copie o ID de novo.' }); }
          code = 200; return send(res, 200, { ok: true, item: { id: c.id, institution: c.institution, business: c.business, status: c.status, consentExpiresAt: c.consentExpiresAt } });
        }
        if (b.action === 'list') { code = 200; return send(res, 200, { items: await own.list() }); }
        const today = new Date(); const min = new Date(today.getTime() - 365 * 864e5).toISOString().slice(0, 10); const def = new Date(today.getTime() - 90 * 864e5).toISOString().slice(0, 10);
        let from = typeof b.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.from) ? b.from : def; if (from < min) from = min;
        try { code = 200; return send(res, 200, await own.sync(from)); } catch (e) { code = 502; return send(res, 502, { error: 'Não foi possível buscar os dados dos bancos agora.' }); }
      }
      // conexões com os bancos (Meu Pluggy): o app lista, adiciona (só o ID da conexão, conferido na Pluggy) e remove as que ele adicionou
      if (url.pathname === '/v1/bank/items') {
        if (!bank.configured()) { code = 503; return send(res, 503, { error: 'Open Finance não configurado no servidor (sudo mfin-pluggy).' }); }
        if (limited('bi:' + dev.id, 60)) { code = 429; return send(res, 429, { error: 'Muitas consultas. Tente mais tarde.' }); }
        if (req.method === 'GET') { code = 200; return send(res, 200, { items: await bank.list() }); }
        if (req.method === 'POST') {
          const b = await readBody(req); const id = String((b && b.itemId) || '').trim().toLowerCase(); const label = String((b && b.label) || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || null;
          if (!isItemId(id)) { code = 400; return send(res, 400, { error: 'Isso não parece um ID de conexão da Pluggy (formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).' }); }
          if ((await bank.allItems()).some(i => i.id.toLowerCase() === id)) { code = 409; return send(res, 409, { error: 'Essa conexão já está cadastrada.' }); }
          const c = await bank.check(id);
          if (!c.ok) { code = c.status === 404 || c.status === 403 ? 404 : 502; return send(res, code, { error: code === 404 ? 'A Pluggy não encontrou essa conexão para as suas credenciais. No Meu Pluggy, confira se ela está marcada em "Acesso à API" e copie o ID de novo.' : 'Não foi possível conferir na Pluggy agora. Tente de novo em instantes.' }); }
          const db = await readJSON('bank-items.json', { items: [] }); db.items = (db.items || []).filter(i => i.id !== id);
          if (db.items.length >= 30) { code = 400; return send(res, 400, { error: 'Limite de 30 conexões.' }); }
          db.items.push({ id, label, addedAt: new Date().toISOString() }); await writeJSON('bank-items.json', db);
          code = 200; return send(res, 200, { item: { id, label, source: 'app', institution: label || c.institution, business: c.business, status: c.status, consentExpiresAt: c.consentExpiresAt } });
        }
      }
      if (url.pathname.startsWith('/v1/bank/items/') && req.method === 'DELETE') {
        const id = decodeURIComponent(url.pathname.slice('/v1/bank/items/'.length)).toLowerCase();
        const db = await readJSON('bank-items.json', { items: [] }); const before = (db.items || []).length; db.items = (db.items || []).filter(i => i.id !== id);
        if (db.items.length === before) { code = (await bank.allItems()).some(i => i.id.toLowerCase() === id) ? 409 : 404; return send(res, code, { error: code === 409 ? 'Essa conexão foi cadastrada no terminal (sudo mfin-pluggy); remova por lá.' : 'Conexão não encontrada.' }); }
        await writeJSON('bank-items.json', db); code = 200; return send(res, 200, { ok: true });
      }
      if (url.pathname === '/v1/vault' && req.method === 'GET') { const [c, o] = await getVault(); code = c; return send(res, c, o); }
      if (url.pathname === '/v1/vault' && req.method === 'PUT') { const [c, o] = await putVault(await readBody(req), req); code = c; return send(res, c, o); }
      code = 404; return send(res, 404, { error: 'Não encontrado.' });
    } catch (e) { code = e.status || 500; return send(res, code, { error: code === 413 ? 'Arquivo grande demais (máx. ~8 MB).' : code === 400 ? 'Requisição inválida.' : 'Erro interno.' }); }
    finally { C.log(req.method, url.pathname, code, Date.now() - t0 + 'ms'); } // sem conteúdo, sem IP completo
  }
  handler.flush = () => devLock.then(() => evLock).then(() => writes); // espera as gravações pendentes (usado nos testes)
  return handler;
}

/** Gera um novo código de pareamento (executado no servidor: mfin-codigo). */
export async function newSetupCode(dataDir = process.env.MFIN_DATA_DIR || '/var/lib/mfin') {
  const code = Array.from(crypto.randomBytes(10), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  const f = path.join(dataDir, 'devices.json'); let db = { devices: [] };
  try { db = JSON.parse(await fs.readFile(f, 'utf8')); } catch {}
  db.setupHash = crypto.createHash('sha256').update(code).digest('hex'); db.setupTries = 0;
  await fs.mkdir(dataDir, { recursive: true, mode: 0o700 }); await fs.writeFile(f, JSON.stringify(db), { mode: 0o600 });
  return code.match(/.{1,5}/g).join('-');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2] === 'codigo') { newSetupCode().then(c => { console.log('\nCódigo de pareamento (válido até ser usado):\n\n   ' + c + '\n'); }); }
  else { const port = Number(process.env.PORT || 8787); http.createServer(createApp()).listen(port, '127.0.0.1', () => console.log('Meu Financeiro (servidor) ouvindo em 127.0.0.1:' + port)); }
}
