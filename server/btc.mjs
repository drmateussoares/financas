// Saldo público de uma carteira de Bitcoin, só leitura. Recebe a chave PÚBLICA estendida (zpub, ypub, xpub) ou endereços,
// deriva os endereços aqui (BIP32/44/49/84) e consulta o saldo de cada um num explorador público.
// Nada é gravado nem registrado em log. Chave privada ou frase de recuperação é recusada. Sem dependências externas.
import crypto from 'node:crypto';
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const mod = (a, m = P) => ((a % m) + m) % m;
const pow = (b, e) => { let r = 1n; b = mod(b); while (e) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
const inv = a => pow(a, P - 2n);
const add = (a, b) => { if (!a) return b; if (!b) return a; if (a[0] === b[0] && mod(a[1] + b[1]) === 0n) return null; const m = a[0] === b[0] ? mod(3n * a[0] * a[0] * inv(2n * a[1])) : mod((b[1] - a[1]) * inv(mod(b[0] - a[0]))); const x = mod(m * m - a[0] - b[0]); return [x, mod(m * (a[0] - x) - a[1])]; };
const mul = k => { let r = null, q = G; while (k) { if (k & 1n) r = add(r, q); q = add(q, q); k >>= 1n; } return r; };
const big = b => BigInt('0x' + Buffer.from(b).toString('hex')), b32 = n => Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
const dec = b => { const x = big(b.subarray(1)); if (x >= P) throw new Error('chave'); const y2 = mod(x * x * x + 7n), y = pow(y2, (P + 1n) / 4n); if (mod(y * y) !== y2) throw new Error('chave'); return [x, (y & 1n) === BigInt(b[0] & 1) ? y : P - y]; };
const enc = p => Buffer.concat([Buffer.from([p[1] & 1n ? 3 : 2]), b32(p[0])]);
const sha = b => crypto.createHash('sha256').update(b).digest(), h160 = b => crypto.createHash('ripemd160').update(sha(b)).digest();
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const un58 = s => { let n = 0n; for (const c of s) { const i = A58.indexOf(c); if (i < 0) throw new Error('chave'); n = n * 58n + BigInt(i); } let h = n.toString(16); if (h.length % 2) h = '0' + h; const z = s.match(/^1*/)[0].length; return Buffer.concat([Buffer.alloc(z), Buffer.from(h, 'hex')]); };
const to58 = b => { const f = Buffer.concat([b, sha(sha(b)).subarray(0, 4)]); let n = big(f), s = ''; while (n) { s = A58[Number(n % 58n)] + s; n /= 58n; } for (const x of f) { if (x) break; s = '1' + s; } return s; };
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function bech(hash) { // P2WPKH, versão 0
  const w = [0]; let acc = 0, bits = 0; for (const v of hash) { acc = (acc << 8) | v; bits += 8; while (bits >= 5) { bits -= 5; w.push((acc >> bits) & 31); acc &= (1 << bits) - 1; } }
  const pm = v => { let c = 1; for (const x of v) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((t >>> i) & 1) c ^= g; }); } return c; };
  const k = pm([3, 3, 0, 2, 3, ...w, 0, 0, 0, 0, 0, 0]) ^ 1; return 'bc1' + [...w, ...[0, 1, 2, 3, 4, 5].map(i => (k >>> (5 * (5 - i))) & 31)].map(x => B32[x]).join('');
}
const VER = { '0488b21e': 'p2pkh', '049d7cb2': 'p2sh', '04b24746': 'p2wpkh' };
export function parseKey(s) {
  const b = un58(String(s).trim()); if (b.length !== 82 || !sha(sha(b.subarray(0, 78))).subarray(0, 4).equals(b.subarray(78))) throw new Error('chave');
  const type = VER[b.subarray(0, 4).toString('hex')]; if (!type) throw new Error('chave'); return { type, chain: b.subarray(13, 45), pub: b.subarray(45, 78) };
}
export function child(k, i) { const ix = Buffer.alloc(4); ix.writeUInt32BE(i); const I = crypto.createHmac('sha512', k.chain).update(Buffer.concat([k.pub, ix])).digest(), L = big(I.subarray(0, 32)); if (L >= N) throw new Error('chave'); return { type: k.type, chain: I.subarray(32), pub: enc(add(mul(L), dec(k.pub))) }; }
export function address(k) { const h = h160(k.pub); return k.type === 'p2wpkh' ? bech(h) : k.type === 'p2pkh' ? to58(Buffer.concat([Buffer.from([0]), h])) : to58(Buffer.concat([Buffer.from([5]), h160(Buffer.concat([Buffer.from([0, 20]), h]))])); }
export const isSecret = s => /^[xyz]prv/i.test(s.trim()) || /^(?:[5KL][1-9A-HJ-NP-Za-km-z]{50,51})$/.test(s.trim()) || s.trim().split(/\s+/).length >= 11;
const isAddr = s => /^(bc1[02-9ac-hj-np-z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(s);
const HOSTS = ['https://mempool.space/api', 'https://blockstream.info/api'], GAP = 20, MAX = 400;
const clean = keys => { const list = [...new Set((Array.isArray(keys) ? keys : []).map(k => String(k || '').trim()).filter(Boolean))].slice(0, 6); if (!list.length) return [null, [400, { error: 'Informe a chave pública da carteira.' }]];
  return list.some(isSecret) ? [null, [400, { error: 'Isto parece uma chave PRIVADA ou frase de recuperação. Não envie a ninguém. Use só a chave pública (zpub ou xpub).' }]] : [list, null]; };
/** Leitura com fonte reserva: tenta uma, depois a outra. */
function reader(fetchFn) { let host = 0; return async p => { for (let t = 0; t < 4; t++) { try { const r = await fetchFn(`${HOSTS[host % 2]}${p}`, { signal: AbortSignal.timeout(15000) }); if (r.ok) return await r.json(); } catch (e) { /* tenta a outra */ } host++; await new Promise(r => setTimeout(r, 400 * t)); } throw new Error('explorador'); }; }
/** Percorre os endereços da carteira até 20 seguidos sem uso. */
async function walk(list, get, on) {
  const one = async a => { const j = await get('/address/' + a), c = j.chain_stats, m = j.mempool_stats || {}; return { a, sat: c.funded_txo_sum - c.spent_txo_sum + ((m.funded_txo_sum || 0) - (m.spent_txo_sum || 0)), used: c.tx_count + (m.tx_count || 0) > 0 }; }; let seen = 0;
  for (const s of list) {
    if (isAddr(s)) { on(await one(s)); continue; }
    const root = parseKey(s);
    for (const branch of [0, 1]) { const k = child(root, branch); let empty = 0; for (let i = 0; empty < GAP; i += 5) { if ((seen += 5) > MAX) throw new Error('muitos'); for (const r of await Promise.all([0, 1, 2, 3, 4].map(j => one(address(child(k, i + j)))))) { on(r); if (r.used) empty = 0; else empty++; } } }
  }
}
const fail = e => e.message === 'chave' ? [400, { error: 'Chave em formato inválido. Ela começa com zpub, ypub ou xpub.' }] : e.message === 'muitos' ? [413, { error: 'Carteira com endereços demais para consultar.' }] : [502, { error: 'Não consegui consultar a rede do Bitcoin agora.' }];
/** Saldo em satoshis. keys: chaves públicas estendidas e/ou endereços. */
export async function balance(keys, fetchFn = fetch) {
  const [list, bad] = clean(keys); if (bad) return bad; let sat = 0, used = 0;
  try { await walk(list, reader(fetchFn), r => { sat += r.sat; if (r.used) used++; }); } catch (e) { return fail(e); }
  return [200, { sat, btc: sat / 1e8, used, at: new Date().toISOString() }];
}
/** Entradas e saídas da carteira: { id, ts, d } com d em BTC, positivo quando entrou. O troco entre endereços próprios se anula. */
export async function history(keys, fetchFn = fetch) {
  const [list, bad] = clean(keys); if (bad) return bad; const mine = new Set(), use = [], get = reader(fetchFn), txs = new Map();
  try {
    await walk(list, get, r => { mine.add(r.a); if (r.used) use.push(r.a); }); let pages = 0;
    for (const a of new Set(use)) { let last = ''; for (;;) { if (++pages > 300) throw new Error('muitos'); const L = await get(`/address/${a}/txs` + (last ? '/chain/' + last : '')), conf = L.filter(t => t.status && t.status.confirmed); let fresh = 0; for (const t of conf) if (!txs.has(t.txid)) { txs.set(t.txid, t); fresh++; } if (conf.length < 25 || conf[conf.length - 1].txid === last || (last && !fresh && conf.length < 25)) break; last = conf[conf.length - 1].txid; } }
  } catch (e) { return fail(e); }
  const moves = []; for (const t of txs.values()) { let d = 0; for (const o of t.vout || []) if (mine.has(o.scriptpubkey_address)) d += o.value; for (const i of t.vin || []) if (i.prevout && mine.has(i.prevout.scriptpubkey_address)) d -= i.prevout.value; if (d) moves.push({ id: t.txid.slice(0, 16), ts: t.status.block_time * 1000, d: d / 1e8 }); }
  return [200, { moves: moves.sort((a, b) => a.ts - b.ts) }];
}
