// Chaves e endereços PÚBLICOS de exemplo da especificação BIP84/BIP32 (não são de ninguém).
import { parseKey, child, address, balance, isSecret } from './btc.mjs';
let f = 0, n = 0; const ok = (t, c, x = '') => { n++; if (!c) f++; console.log((c ? '✔ ' : '✘ ') + t + (c ? '' : ' — ' + x)); };
const Z = 'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
const at = (b, i) => address(child(child(parseKey(Z), b), i));
ok('BIP84: 1º endereço de recebimento', at(0, 0) === 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', at(0, 0));
ok('BIP84: 2º endereço de recebimento', at(0, 1) === 'bc1qnjg0jd8228aq7egyzacy8cys3knf9xvrerkf9g', at(0, 1));
ok('BIP84: 1º endereço de troco', at(1, 0) === 'bc1q8c6fshw2dlwun7ekn9qwf37cu2rn755upcp6el', at(1, 0));
const used = { [at(0, 0)]: 150000000, [at(0, 7)]: 2500, [at(1, 2)]: 40000 }; let calls = 0, down = 0;
const fake = async u => { calls++; if (down && u.includes('mempool')) return { ok: false }; const a = u.split('/').pop(), v = used[a] || 0; return { ok: true, json: async () => ({ chain_stats: { funded_txo_sum: v + 10, spent_txo_sum: v ? 10 : 10, tx_count: v ? 1 : 0 }, mempool_stats: {} }) }; };
const [c, r] = await balance([Z], fake); ok('soma os endereços usados, recebimento e troco', c === 200 && r.sat === 150042500 && r.used === 3, JSON.stringify(r)); ok('para depois de 20 vazios seguidos', calls < 70, String(calls));
down = 1; ok('se um explorador falhar, usa o outro', (await balance([at(0, 0)], fake))[1].sat === 150000000);
ok('recusa chave privada e frase de recuperação', isSecret('zprvAdG4iTXWBoARxkkzNpNh8r6Qag3irQB8PzEMkAFeTRXxHpbF9z4QgEvBRmfvqWvGp42t42nvgGpNgYSJA9iefm1yYNZKEm7z6qUWCroSQnE') && isSecret('abandon '.repeat(11) + 'about') && (await balance(['abandon '.repeat(12)], fake))[0] === 400);
ok('recusa chave com erro de digitação', (await balance([Z.slice(0, -1) + 'x'], fake))[0] === 400);
console.log(f ? `${f} FALHA(S)` : `${n}/${n} testes do Bitcoin passaram`); process.exit(f ? 1 : 0);
