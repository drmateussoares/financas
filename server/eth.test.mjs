// Ethereum só leitura. Rede simulada; endereços fictícios.
import { balance } from './eth.mjs';
let n = 0, fails = 0; const ok = (t, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + t + (x ? ' — ' + x : '')); };
const A = '0x' + '1a'.repeat(20), B = '0x' + '2b'.repeat(20), bal = { [A]: '0x1bc16d674ec80000', [B]: '0x0' }; let calls = [], down = false;
const f = async (url, o) => { calls.push(url); if (down || (/publicnode/.test(url) && f.one)) return { ok: false }; const q = JSON.parse(o.body); return { ok: true, json: async () => ({ result: q.method === 'eth_getBalance' ? bal[q.params[0]] : '0x0' }) }; };
let r = await balance([A, B, A], f); ok('soma os endereços, sem repetir', r[0] === 200 && r[1].eth === 2 && r[1].used === 1, JSON.stringify(r));
f.one = true; r = await balance([A], f); ok('primeira fonte fora do ar: usa a reserva', r[1].eth === 2); f.one = false;
down = true; r = await balance([A], f); ok('sem rede: erro claro, nunca saldo zero', r[0] === 502 && r[1].eth === undefined); down = false; calls = [];
for (const [t, k] of [['frase', 'abandon '.repeat(11) + 'about'], ['chave privada', '0x' + 'ab'.repeat(32)], ['chave privada sem 0x', 'ab'.repeat(32)], ['endereço incompleto', '0x1234'], ['zpub', 'zpub6rFR7']]) { r = await balance([k], f); ok(`recusa ${t}`, r[0] === 400 && !calls.length); }
console.log(`\n${n - fails}/${n} testes do Ethereum passaram`); process.exit(fails ? 1 : 0);
