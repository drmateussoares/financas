// Saldo público de Ethereum (ETH na rede principal), só leitura. Recebe só endereços públicos (0x + 40 caracteres).
// Nada é gravado nem registrado em log. Chave privada ou frase de recuperação é recusada. Sem dependências externas.
import { isSecret } from './btc.mjs';
const HOSTS = ['https://ethereum-rpc.publicnode.com', 'https://eth.api.onfinality.io/public'], ADDR = /^0x[0-9a-fA-F]{40}$/;
export async function balance(keys, fetchFn = fetch) {
  const raw = (Array.isArray(keys) ? keys : []).map(k => String(k || '').trim()).filter(Boolean); if (!raw.length) return [400, { error: 'Informe o endereço do Ethereum.' }];
  if (raw.some(k => isSecret(k) || /^(0x)?[0-9a-fA-F]{64}$/.test(k))) return [400, { error: 'Isto parece uma chave PRIVADA ou frase de recuperação. Não envie a ninguém. Use só o endereço, que começa com 0x.' }];
  if (!raw.every(k => ADDR.test(k))) return [400, { error: 'Endereço em formato inválido. Ele começa com 0x e tem 42 caracteres.' }];
  const list = [...new Set(raw.map(k => k.toLowerCase()))].slice(0, 6);
  const rpc = async (method, a) => { for (let t = 0; t < 4; t++) { try { const r = await fetchFn(HOSTS[t % 2], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [a, 'latest'] }), signal: AbortSignal.timeout(15000) }); const j = r.ok && await r.json(); if (j && typeof j.result === 'string' && /^0x[0-9a-f]+$/i.test(j.result)) return BigInt(j.result); } catch (e) { /* tenta o outro */ } await new Promise(r => setTimeout(r, 300 * t)); } throw new Error('rede'); };
  try { let wei = 0n, used = 0; for (const a of list) { const b = await rpc('eth_getBalance', a), n = await rpc('eth_getTransactionCount', a); wei += b; if (b > 0n || n > 0n) used++; } return [200, { eth: Number(wei / 10n ** 10n) / 1e8, used, at: new Date().toISOString() }]; }
  catch (e) { return [502, { error: 'Não consegui consultar a rede do Ethereum agora.' }]; }
}
