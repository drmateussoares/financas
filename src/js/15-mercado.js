/* =====================================================================
 * DADOS DE MERCADO — cotações e indicadores buscados direto do aparelho.
 *  • Ações/FIIs/BDRs/ETFs da B3: brapi.dev (token gratuito do próprio usuário; atraso de ~30 min no plano grátis)
 *  • Criptomoedas: CoinGecko (sem chave)
 *  • Indicadores do Brasil: Banco Central (SGS): IPCA 12 meses, CDI e Selic
 * Nada dos seus dados é enviado: só os códigos dos ativos (tickers) vão na consulta.
 * Atualizações automáticas não entram no "desfazer" nem no histórico, e não redesenham
 * a tela enquanto você digita.
 * ===================================================================== */
MF.market = (() => {
  const U = MF.util, E = MF.engine;
  const S = () => MF.session.state;
  const TEST = new Set(['PETR4', 'VALE3', 'MGLU3', 'ITUB4']); // a brapi responde estes sem token
  const isB3 = t => /^[A-Z]{4}\d{1,2}[A-Z]?$/.test(String(t || '').trim().toUpperCase());
  const typing = () => /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '');
  const save = (desc, fn, manual) => MF.app.mutate(desc, fn, manual ? {} : { noAudit: true, noUndo: true, volatile: true, noRender: typing() });
  const getJSON = async (url, opt = {}) => { const r = await fetch(url, { cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit', ...opt }); if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; } return r.json(); };
  const status = { stocks: null, crypto: null, macro: null };

  /* ------------------------------ B3 (brapi) ------------------------------ */
  async function updateStocks({ manual = false } = {}) {
    const s = S(); const token = (s.settings.brapiToken || '').trim();
    const all = [...new Set(s.investments.filter(i => isB3(i.ticker)).map(i => i.ticker.trim().toUpperCase()))];
    const tickers = token ? all : all.filter(t => TEST.has(t));
    if (!all.length) return { ok: 0, skipped: 0, msg: 'Nenhum ativo da B3 com código (ticker) na carteira.' };
    const got = {}, errs = [];
    for (const t of tickers) { // plano gratuito: 1 ativo por consulta
      try {
        const j = await getJSON(`https://brapi.dev/api/quote/${encodeURIComponent(t)}${token ? '?token=' + encodeURIComponent(token) : ''}`);
        const r = (j.results || [])[0]; if (r && U.isNum(r.regularMarketPrice)) got[t] = { price: r.regularMarketPrice, at: r.regularMarketTime || new Date().toISOString() };
      } catch (e) { errs.push(`${t}: ${e.status === 401 || e.status === 403 ? 'token inválido ou sem permissão' : e.status === 429 ? 'limite de consultas do plano atingido' : e.message}`); if (e.status === 429) break; }
    }
    const n = Object.keys(got).length;
    if (n) save(`Cotações da B3 atualizadas (${n} ativos)`, st => {
      for (const x of st.investments) { const q = got[(x.ticker || '').trim().toUpperCase()]; if (!q) continue; x.price = U.r2(q.price * 100) / 100; x.priceDate = q.at; x.priceSource = 'brapi/B3'; if (U.isNum(x.qty)) x.value = U.r2(x.qty * x.price); }
      st.settings.marketStatus = { ...(st.settings.marketStatus || {}), stocksAt: new Date().toISOString() };
    }, manual);
    status.stocks = { at: new Date(), n, total: all.length, missingToken: !token && all.length > tickers.length, errs };
    return status.stocks;
  }

  /* ---------------------------- Cripto (CoinGecko) ---------------------------- */
  async function updateCrypto({ manual = false } = {}) {
    const s = S(); const ids = [...new Set(s.crypto.map(c => c.cgId).filter(Boolean))]; if (!ids.length) return { n: 0 };
    const j = await getJSON(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.map(encodeURIComponent).join(',')}&vs_currencies=brl,usd`);
    const now = new Date().toISOString();
    save('Cotações de cripto atualizadas (CoinGecko)', st => {
      for (const c of st.crypto) { const q = j[c.cgId]; if (q && U.isNum(q.brl)) { c.priceBRL = q.brl; c.priceUSD = q.usd; c.priceDate = now; c.source = 'CoinGecko'; } }
      const any = Object.values(j).find(q => q.brl && q.usd); if (any) st.fx = { usdbrl: any.brl / any.usd, date: now, source: 'CoinGecko (implícito)' };
      st.settings.marketStatus = { ...(st.settings.marketStatus || {}), cryptoAt: now };
    }, manual);
    status.crypto = { at: new Date(), n: Object.keys(j).length }; return status.crypto;
  }

  /* ------------------------- Indicadores (Banco Central) ------------------------- */
  const SGS = { ipca12: 13522, cdi: 4389, selic: 432 };
  async function updateMacro({ manual = false } = {}) {
    const out = {};
    for (const [k, code] of Object.entries(SGS)) {
      try { const j = await getJSON(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados/ultimos/1?formato=json`); const v = Number(String((j[0] || {}).valor).replace(',', '.')); if (Number.isFinite(v)) out[k] = { v, date: (j[0] || {}).data }; } catch (e) { out[k] = { err: e.message }; }
    }
    const ok = Object.values(out).filter(x => U.isNum(x.v)).length;
    if (ok) save('Indicadores do Banco Central atualizados', st => {
      const m = st.settings.macro = { ...(st.settings.macro || {}), at: new Date().toISOString(), source: 'Banco Central (SGS)' };
      for (const [k, x] of Object.entries(out)) if (U.isNum(x.v)) { m[k] = x.v; m[k + 'Date'] = x.date; }
      applyAuto(st);
    }, manual);
    status.macro = { at: new Date(), ok, out }; return status.macro;
  }

  /** Premissas automáticas: inflação = IPCA 12m; caixa = CDI; carteira = média ponderada por classe. */
  function applyAuto(st) {
    const A = st.assumptions, m = st.settings.macro || {};
    if (A.inflationAuto !== false && U.isNum(m.ipca12)) A.inflationPct = m.ipca12;
    if (A.cashReturnAuto !== false && U.isNum(m.cdi)) A.cashReturnPct = U.r2(m.cdi);
    const er = expectedReturn(st); if (A.investReturnAuto !== false && U.isNum(er.pct)) A.investReturnPct = U.r2(er.pct);
  }
  const RF = new Set(['rf_pos', 'rf_pre', 'rf_ipca', 'previdencia']), RV = new Set(['rv_br', 'rv_global', 'fii', 'fundos']);
  /** Rendimento bruto esperado da carteira (% a.a.): renda fixa ≈ CDI; renda variável = sua premissa. */
  function expectedReturn(st) {
    const m = st.settings.macro || {}, A = st.assumptions; let w = 0, acc = 0, rv = 0;
    for (const i of st.investments) { const v = E.invValue(i); if (!(v > 0)) continue;
      if (RF.has(i.cls)) { if (!U.isNum(m.cdi)) return { pct: null, why: 'sem CDI' }; acc += v * m.cdi; w += v; }
      else if (RV.has(i.cls)) { rv += v; if (!U.isNum(A.rvReturnPct)) continue; acc += v * A.rvReturnPct; w += v; } }
    const needRV = rv > 0 && !U.isNum(A.rvReturnPct);
    return { pct: w && !needRV ? acc / w : null, needRV, rvShare: rv };
  }

  /* ------------------------------- agenda ------------------------------- */
  let timer = null;
  const hoursSince = iso => iso ? (Date.now() - new Date(iso).getTime()) / 36e5 : Infinity;
  const marketHours = () => { const d = new Date(); const wd = d.getDay(), h = d.getHours() + d.getMinutes() / 60; return wd >= 1 && wd <= 5 && h >= 10 && h <= 18.2; };
  async function tick() {
    if (!MF.session.state || document.hidden || !navigator.onLine) return;
    const st = S(), ms = st.settings.marketStatus || {};
    try { if (hoursSince((st.settings.macro || {}).at) > 24 * 7) await updateMacro(); } catch (e) { console.warn('macro', e); }
    try { const every = st.settings.stocksIntraday && marketHours() ? 0.5 : 12; if (st.settings.marketAuto !== false && hoursSince(ms.stocksAt) > every) await updateStocks(); } catch (e) { console.warn('b3', e); }
    try { if (st.settings.marketAuto !== false && hoursSince(ms.cryptoAt) > 1 / 6) await updateCrypto(); } catch (e) { console.warn('cripto', e); }
  }
  let started = false;
  function start() { clearInterval(timer); if (!started) { started = true; document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tick, 1500); }); } setTimeout(tick, 4000); timer = setInterval(tick, 5 * 60e3); }
  return { start, tick, updateStocks, updateCrypto, updateMacro, expectedReturn, applyAuto, isB3, status };
})();
