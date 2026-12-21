// Testes da conta com Authenticator (TOTP) — tudo fictício, relógio simulado.
import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs/promises'; import crypto from 'node:crypto';
import { createApp } from './server.mjs'; import { totp, base32, unbase32, checkTotp } from './account.mjs';
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };

// RFC 6238 (SHA-1, segredo "12345678901234567890"): T=59 → 94287082 (8 dígitos) → 287082 com 6
const rfc = base32(Buffer.from('12345678901234567890'));
ok('TOTP confere com o vetor da RFC 6238 (T=59s)', totp(rfc, Math.floor(59 / 30)) === '287082', totp(rfc, 1));
ok('TOTP confere com o vetor da RFC 6238 (T=1111111109s)', totp(rfc, Math.floor(1111111109 / 30)) === '081804', totp(rfc, Math.floor(1111111109 / 30)));
ok('base32 ida e volta', unbase32(base32(Buffer.from('lobeira'))).toString() === 'lobeira');

let clock = Date.parse('2026-12-21T12:00:00Z');
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-acc-'));
const T = 'T'.repeat(43);
await fs.writeFile(path.join(dir, 'devices.json'), JSON.stringify({ devices: [{ id: 'd1', name: 'notebook', tokenHash: crypto.createHash('sha256').update(T).digest('hex') }] }));
const app = createApp({ dataDir: dir, apiKey: '', origin: 'https://exemplo.test', now: () => clock, log: () => {} });
const srv = http.createServer(app); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
const call = async (p, { method = 'GET', body, token } = {}) => { const r = await fetch(base + p, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const KEY = crypto.randomBytes(32).toString('base64url'), WRONG = crypto.randomBytes(32).toString('base64url');
const code = (sec, dt = 0) => totp(sec, Math.floor((clock + dt) / 30000));

let r = await call('/health'); ok('/health anuncia login e versão', r.j.login === true && /^\d+\.\d+\.\d+$/.test(r.j.version), JSON.stringify(r.j));
r = await call('/v1/account', { token: T }); ok('conta começa desativada', r.s === 200 && r.j.enabled === false);
r = await call('/v1/account/setup', { method: 'POST', body: { user: 'pessoa', authKey: KEY } }); ok('cadastrar conta exige aparelho pareado', r.s === 401);
r = await call('/v1/account/setup', { method: 'POST', token: T, body: { user: 'x', authKey: KEY } }); ok('usuário curto é recusado', r.s === 400);
r = await call('/v1/account/setup', { method: 'POST', token: T, body: { user: 'pessoa', authKey: 'curta' } }); ok('chave de acesso inválida é recusada', r.s === 400);
r = await call('/v1/account/setup', { method: 'POST', token: T, body: { user: 'Pessoa', authKey: KEY } });
const SEC = r.j.secret;
ok('cadastro devolve segredo e link otpauth do Authenticator', r.s === 200 && /^[A-Z2-7]{32}$/.test(SEC) && r.j.uri.startsWith('otpauth://totp/Lobeira:pessoa?secret=' + SEC) && r.j.uri.includes('issuer=Lobeira'), JSON.stringify(r.j));
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC) } }); ok('antes de confirmar, o login não funciona', r.s === 401);
r = await call('/v1/account/confirm', { method: 'POST', token: T, body: { code: '000000' } }); ok('confirmação com código errado é recusada', r.s === 401);
r = await call('/v1/account/confirm', { method: 'POST', token: T, body: { code: code(SEC) } }); ok('confirmação com o código certo ativa a conta', r.s === 200);
r = await call('/v1/account', { token: T }); ok('status: conta ativa', r.j.enabled === true && !!r.j.since);
const acc = JSON.parse(await fs.readFile(path.join(dir, 'account.json'), 'utf8'));
ok('servidor não guarda a chave de acesso nem o usuário em claro', !JSON.stringify(acc).includes(KEY) && !JSON.stringify(acc).includes('pessoa') && acc.authHash && acc.salt);
ok('arquivo da conta só legível pelo servidor (600)', ((await fs.stat(path.join(dir, 'account.json'))).mode & 0o777) === 0o600);

clock += 60000; // passa 1 minuto
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: WRONG, code: code(SEC) } }); ok('senha errada (chave de acesso errada) é recusada', r.s === 401 && /incorretos/.test(r.j.error));
r = await call('/v1/login', { method: 'POST', body: { user: 'outra', authKey: KEY, code: code(SEC) } }); ok('usuário errado é recusado', r.s === 401);
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: '123456' } }); ok('código errado é recusado', r.s === 401);
r = await call('/v1/login', { method: 'POST', body: { user: ' PESSOA ', authKey: KEY, code: code(SEC), name: 'iPad' } });
ok('usuário + chave + código certos: entra e recebe token de aparelho', r.s === 200 && typeof r.j.token === 'string' && r.j.token.length >= 40 && r.j.device.name === 'iPad', JSON.stringify(r.j));
const NEWTOKEN = r.j.token;
r = await call('/v1/vault', { method: 'PUT', token: T, body: { format: 'mfin-backup', iv: 'aaaa', ct: 'bbbb', salt: 'c', updatedAt: 'x' } });
r = await call('/v1/vault', { token: NEWTOKEN }); ok('o aparelho que entrou baixa o cofre (ainda cifrado)', r.s === 200 && r.j.ct === 'bbbb');
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC) } }); ok('o mesmo código não serve duas vezes (anti-reuso)', r.s === 401);
clock += 60000;
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC, -30000) } }); ok('código de 30 s atrás ainda vale se não foi usado (relógio do celular)', r.s === 200, JSON.stringify(r.j));

// bloqueio progressivo
clock += 90000; const LT = 'L'.repeat(43);
for (let i = 0; i < 5; i++) await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: WRONG, code: code(SEC) } });
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC) } }); ok('após 5 erros, bloqueia por um tempo (mesmo com dados certos)', r.s === 429 && /min/.test(r.j.error), JSON.stringify(r.j));
clock += 16 * 60e3;
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC) } }); ok('depois do tempo de espera, volta a entrar', r.s === 200);

// refazer (trocar senha ou celular) exige o código atual
clock += 60000;
r = await call('/v1/account/setup', { method: 'POST', token: T, body: { user: 'pessoa', authKey: WRONG } }); ok('refazer a conta ativa sem o código atual é recusado', r.s === 401);
r = await call('/v1/account/setup', { method: 'POST', token: T, body: { user: 'pessoa', authKey: WRONG, code: code(SEC) } }); const SEC2 = r.j.secret; ok('refazer com o código atual gera novo segredo', r.s === 200 && SEC2 && SEC2 !== SEC);
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC, 30000) } }); ok('até confirmar o novo, o antigo continua valendo', r.s === 200, JSON.stringify(r.j));
clock += 60000;
r = await call('/v1/account/confirm', { method: 'POST', token: T, body: { code: code(SEC2) } }); ok('confirma o novo Authenticator', r.s === 200);
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: KEY, code: code(SEC, 30000) } }); ok('depois de trocar, a senha/código antigos não servem', r.s === 401);
clock += 60000;
r = await call('/v1/account/disable', { method: 'POST', token: T, body: { code: '000000' } }); ok('desativar exige o código certo', r.s === 401);
r = await call('/v1/account/disable', { method: 'POST', token: T, body: { code: code(SEC2) } }); ok('desativar com o código certo', r.s === 200);
r = await call('/v1/login', { method: 'POST', body: { user: 'pessoa', authKey: WRONG, code: code(SEC2) } }); ok('conta desativada: ninguém entra', r.s === 401);
ok('checkTotp recusa código com letras ou curto', checkTotp(SEC2, '12ab56') === null && checkTotp(SEC2, '123') === null);

// limite por IP
const app2 = createApp({ dataDir: dir, apiKey: '', loginPerHour: 3, log: () => {} }); const s2 = http.createServer(app2); await new Promise(rr => s2.listen(0, '127.0.0.1', rr));
let last; for (let i = 0; i < 4; i++) last = await fetch('http://127.0.0.1:' + s2.address().port + '/v1/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
ok('limite de tentativas de login por endereço', last.status === 429);
s2.close(); await app.flush(); srv.close();
console.log(fails ? `${fails} de ${n} testes da conta FALHARAM` : `${n}/${n} testes da conta passaram`); process.exit(fails ? 1 : 0);
