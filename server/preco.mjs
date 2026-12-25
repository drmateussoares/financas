// Cotação histórica em reais, por dia. Só dados públicos de mercado: nenhuma informação da pessoa sai daqui além da moeda e da data.
// Ordem: Binance (par em reais), Mercado Bitcoin e, por fim, Coinbase em dólar × dólar do Banco Central.
const cache = new Map(), DAY = 864e5, num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
/** Data em Brasília (UTC-3). */
export const dayOf = ts => new Date(ts - 3 * 36e5).toISOString().slice(0, 10);
export async function dailyBRL(sym, day, fetchFn = fetch) {
  const S = String(sym).toUpperCase(); if (!/^[A-Z0-9]{2,8}$/.test(S)) return null; const key = S + day; if (cache.has(key)) return cache.get(key);
  const t0 = Date.parse(day + 'T00:00:00Z'), get = async u => { try { const r = await fetchFn(u, { signal: AbortSignal.timeout(12000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const mid = (a, b) => num(a) && num(b) ? (num(a) + num(b)) / 2 : num(b); let p = null;
  const k = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${S}BRL&interval=1d&startTime=${t0}&endTime=${t0 + DAY - 1}&limit=1`); if (Array.isArray(k) && Array.isArray(k[0]) && Math.abs(k[0][0] - t0) < DAY) p = mid(k[0][1], k[0][4]);
  if (!p) { const m = await get(`https://api.mercadobitcoin.net/api/v4/candles?symbol=${S}-BRL&resolution=1d&from=${t0 / 1000}&to=${t0 / 1000 + 86399}`), i = m && Array.isArray(m.t) ? m.t.findIndex(t => Math.abs(t * 1000 - t0) < DAY) : -1; if (i >= 0) p = mid(m.o && m.o[i], m.c && m.c[i]); }
  if (!p) { const c = await get(`https://api.exchange.coinbase.com/products/${S}-USD/candles?granularity=86400&start=${day}T00:00:00Z&end=${day}T23:59:59Z`), r = Array.isArray(c) && c.find(x => Array.isArray(x) && Math.abs(x[0] * 1000 - t0) < DAY), br = d => d.split('-').reverse().join('/'); // [hora, mínima, máxima, abertura, fechamento, volume]
    if (r) { const f = new Date(t0 - 7 * DAY).toISOString().slice(0, 10), u = await get(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=${br(f)}&dataFinal=${br(day)}`), usd = Array.isArray(u) && u.length ? num(u[u.length - 1].valor) : null; if (usd) p = mid(r[3], r[4]) * usd; } }
  if (p) { if (cache.size > 5000) cache.clear(); cache.set(key, p); } return p;
}
/** Junta a cotação do dia a cada entrada. */
export async function withPrices(sym, moves, fetchFn) { const days = [...new Set(moves.filter(m => m.d > 0).map(m => dayOf(m.ts)))].slice(-200), P = new Map(); for (let i = 0; i < days.length; i += 4) await Promise.all(days.slice(i, i + 4).map(async d => P.set(d, await dailyBRL(sym, d, fetchFn)))); return moves.map(m => ({ ...m, date: dayOf(m.ts), p: m.d > 0 ? P.get(dayOf(m.ts)) || null : null })); }
