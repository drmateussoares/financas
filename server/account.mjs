// Conta de acesso (usuário + senha + código do Authenticator) — sem dependências externas.
//
// Princípio: o servidor NUNCA recebe a senha. O aparelho deriva da senha uma "chave de acesso"
// (PBKDF2-SHA256, 600 mil iterações, com sal próprio "lobeira-auth:v1:<usuário>") — diferente da
// chave que abre o cofre (que usa outro sal, aleatório). O servidor guarda só um hash (scrypt) dessa
// chave de acesso e o segredo do Authenticator (TOTP, RFC 6238: SHA-1, 6 dígitos, 30 s).
// Com a conta certa + código certo, o servidor emite um token de aparelho; o cofre continua
// cifrado e só abre no aparelho, com a senha.
import crypto from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export function unbase32(s) {
  const clean = String(s).toUpperCase().replace(/[^A-Z2-7]/g, ''); let bits = 0, val = 0; const out = [];
  for (const c of clean) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
/** Código TOTP de 6 dígitos para o passo de tempo `step` (= floor(segundos / 30)). */
export function totp(secretB32, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', unbase32(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, '0');
}
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
/** Confere o código aceitando ±1 passo (relógio do celular adiantado/atrasado) e recusando reuso. */
export function checkTotp(secretB32, code, lastStep = -1, now = Date.now()) {
  const c = String(code || '').replace(/\D/g, ''); if (c.length !== 6) return null;
  const s0 = Math.floor(now / 30000);
  for (const s of [s0, s0 - 1, s0 + 1]) if (s > lastStep && eq(totp(secretB32, s), c)) return s;
  return null;
}
const normUser = u => String(u || '').trim().toLowerCase();
const userHash = u => crypto.createHash('sha256').update('lobeira-account:' + normUser(u)).digest('hex');
const scrypt = (key, salt) => crypto.scryptSync(String(key), Buffer.from(salt, 'base64'), 32, { N: 16384, r: 8, p: 1 }).toString('base64');
const validKey = k => typeof k === 'string' && /^[A-Za-z0-9_-]{40,64}$/.test(k);

/**
 * store: { read(): Promise<obj|null>, write(obj): Promise }  — account.json
 * issueDevice(name): Promise<{ token, device }>             — cria token de aparelho (mesmo mecanismo do pareamento)
 */
export function createAccount({ store, issueDevice, issuer = 'Lobeira', now = () => Date.now(), note = () => {} }) {
  async function status() {
    const a = await store.read();
    return { enabled: !!(a && a.enabled), since: (a && a.enabledAt) || null, pending: !!(a && a.pending) };
  }
  /** Chamado por um aparelho JÁ pareado. Gera um novo segredo (ainda pendente até confirmar). */
  async function setup(body) {
    const a = (await store.read()) || {};
    const user = normUser(body.user);
    if (!/^[a-z0-9._@-]{3,60}$/.test(user)) return [400, { error: 'Usuário inválido (3 a 60 letras, números ou . _ @ -).' }];
    if (!validKey(body.authKey)) return [400, { error: 'Chave de acesso inválida.' }];
    if (a.enabled) { // trocar senha/Authenticator de uma conta ativa exige o código atual
      if (checkTotp(a.secret, body.code, a.lastStep ?? -1, now()) === null) return [401, { error: 'Para refazer, informe o código atual do Authenticator.' }];
    }
    const secret = base32(crypto.randomBytes(20)), salt = crypto.randomBytes(16).toString('base64');
    a.pending = { userHash: userHash(user), salt, authHash: scrypt(body.authKey, salt), secret, createdAt: new Date(now()).toISOString() };
    await store.write(a);
    const label = encodeURIComponent(issuer) + ':' + encodeURIComponent(user);
    const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    return [200, { secret, uri }];
  }
  /** Confirma com o primeiro código lido no Authenticator — só então a conta passa a valer. */
  async function confirm(body) {
    const a = await store.read();
    if (!a || !a.pending) return [400, { error: 'Nada para confirmar. Comece de novo.' }];
    if (now() - Date.parse(a.pending.createdAt) > 30 * 60e3) { delete a.pending; await store.write(a); return [400, { error: 'O cadastro expirou (30 min). Comece de novo.' }]; }
    const step = checkTotp(a.pending.secret, body.code, -1, now());
    if (step === null) return [401, { error: 'Código incorreto. Confira o relógio do celular e tente o código atual.' }];
    const p = a.pending; const next = { userHash: p.userHash, salt: p.salt, authHash: p.authHash, secret: p.secret, enabled: true, enabledAt: new Date(now()).toISOString(), lastStep: step, fails: 0, lockUntil: 0 };
    await store.write(next); note(a.enabled ? 'account-redo' : 'account-on');
    return [200, { ok: true }];
  }
  async function disable(body) {
    const a = await store.read();
    if (!a || !a.enabled) return [400, { error: 'A conta não está ativa.' }];
    if (checkTotp(a.secret, body.code, a.lastStep ?? -1, now()) === null) return [401, { error: 'Código incorreto.' }];
    await store.write({}); note('account-off'); return [200, { ok: true }];
  }
  /** Login de um aparelho novo: usuário + chave de acesso + código. Bloqueio progressivo após erros. */
  async function login(body) {
    const a = await store.read();
    // só conta para o bloqueio quem acerta o usuário: um estranho não consegue trancar a conta de fora (o limite por endereço vale para todos)
    const fail = async (known, msg = 'Usuário, senha ou código incorretos.') => {
      note('login-fail'); if (a && a.enabled && known) { a.fails = (a.fails || 0) + 1; if (a.fails >= 5) a.lockUntil = now() + Math.min(15 * 60e3 * 2 ** (a.fails - 5), 24 * 3600e3); await store.write(a); }
      return [401, { error: msg }];
    };
    if (!a || !a.enabled) return [401, { error: 'Usuário, senha ou código incorretos.' }];
    if ((a.lockUntil || 0) > now()) return [429, { error: `Muitas tentativas. Tente de novo em ${Math.ceil((a.lockUntil - now()) / 60e3)} min.` }];
    const okUser = eq(userHash(body.user), a.userHash);
    if (!validKey(body.authKey)) return fail(okUser);
    const okKey = eq(scrypt(body.authKey, a.salt), a.authHash);
    const step = checkTotp(a.secret, body.code, a.lastStep ?? -1, now());
    if (!okUser || !okKey || step === null) return fail(okUser);
    a.lastStep = step; a.fails = 0; a.lockUntil = 0; await store.write(a);
    const r = await issueDevice(String(body.name || 'aparelho').slice(0, 60)); note('login', r.device);
    return [200, r];
  }
  /** Só o código, vindo de um aparelho já autorizado (pedir o código ao abrir o app; remover outro aparelho). Mesmo bloqueio progressivo, em contador próprio. */
  async function verify(body) {
    const a = await store.read();
    if (!a || !a.enabled) return [400, { error: 'A entrada com Authenticator não está ativa.' }];
    if ((a.codeLockUntil || 0) > now()) return [429, { error: `Muitas tentativas. Tente de novo em ${Math.ceil((a.codeLockUntil - now()) / 60e3)} min.` }];
    const step = checkTotp(a.secret, body.code, a.lastStep ?? -1, now());
    if (step === null) { note('code-fail'); a.codeFails = (a.codeFails || 0) + 1; if (a.codeFails >= 5) a.codeLockUntil = now() + Math.min(5 * 60e3 * 2 ** (a.codeFails - 5), 24 * 3600e3); await store.write(a); return [422, { error: 'Código incorreto ou já usado. Espere o próximo código do Authenticator.' }]; }
    a.lastStep = step; a.codeFails = 0; a.codeLockUntil = 0; await store.write(a); return [200, { ok: true }];
  }
  return { status, setup, confirm, disable, login, verify };
}
