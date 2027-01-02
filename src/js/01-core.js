'use strict';
/* =====================================================================
 * MEU FINANCEIRO — núcleo
 * Módulos: MF.util (formatação/datas), MF.crypto (PBKDF2 + AES-256-GCM),
 * MF.idb (IndexedDB), MF.schema (versão + migrações), MF.session (cofre).
 * Nenhum dado sai do aparelho, exceto: cotações (CoinGecko, só leitura)
 * e, se você ativar, a sincronização do arquivo JÁ CRIPTOGRAFADO (GitHub Gist).
 * ===================================================================== */
const MF = (typeof globalThis !== 'undefined' ? globalThis : window).MF || {};
(typeof globalThis !== 'undefined' ? globalThis : window).MF = MF;
MF.APP_NAME = 'Lobeira';
MF.APP_VERSION = '1.57.0';
/** Endereço do "Contato" (Ajuda e suporte). Vazio = só o botão de copiar a mensagem. */
MF.SUPPORT_EMAIL = '';

/* ----------------------------- UTIL -------------------------------- */
MF.util = (() => {
  const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const isNum = v => typeof v === 'number' && isFinite(v);
  const brl = v => isNum(v) ? fBRL.format(v) : '—';
  const brlShort = v => {
    if (!isNum(v)) return '—';
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + 'R$ ' + (a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
    if (a >= 1e4) return s + 'R$ ' + (a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return brl(v);
  };
  const num = (v, d = 2) => isNum(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '';
  const numMax = (v, d = 8) => isNum(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: d }) : '';
  const pct = (v, d = 1) => isNum(v) ? (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%' : '—';
  /** Aceita "1.234,56", "1234.56", "R$ -1.234", "12%" → número; vazio → null */
  function parseNum(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/\s|R\$|%/g, '').replace('−', '-');
    if (s === '' || s === '-') return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return isFinite(n) ? n : null;
  }
  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const pad = n => String(n).padStart(2, '0');
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDate(new Date());
  const ymOf = iso => String(iso).slice(0, 7);
  const ymNow = () => ymOf(today());
  function addM(ym, n) {
    let [y, m] = ym.split('-').map(Number);
    m = m - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return `${y}-${pad(m + 1)}`;
  }
  const diffM = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + (mb - ma); };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ymLabel = ym => { if (!ym) return '—'; const [y, m] = ym.split('-'); return `${MESES[+m - 1]}/${y}`; };
  const ymLong = ym => { const [y, m] = ym.split('-'); return `${MESES_L[+m - 1]} de ${y}`; };
  const fmtDate = iso => { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : `${m}/${y}`; };
  function parseDateBR(s) {
    if (!s) return null; s = String(s).trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return null;
  }
  function parseYM(s) {
    if (!s) return null; s = String(s).trim();
    let m = s.match(/^(\d{1,2})\/(\d{4})$/); if (m) return `${m[2]}-${pad(+m[1])}`;
    m = s.match(/^(\d{4})-(\d{2})$/); if (m) return s;
    return null;
  }
  const daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const dateOf = (ym, day) => `${ym}-${pad(Math.min(day, daysInMonth(ym)))}`;
  const weekday = iso => new Date(iso + 'T12:00:00').getDay();
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  const uid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID().slice(0, 13) : Math.random().toString(36).slice(2, 15);
  const clone = o => JSON.parse(JSON.stringify(o));
  const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Remove caracteres de controle e limita tamanho — entrada de texto livre */
  const clean = (s, max = 500) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);
  function csv(rows, sep = ';') {
    const esc = v => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return '﻿' + rows.map(r => r.map(esc).join(sep)).join('\r\n');
  }
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return { isNum, brl, brlShort, num, numMax, pct, parseNum, r2, pad, isoDate, today, ymOf, ymNow, addM, diffM, ymLabel, ymLong, fmtDate, parseDateBR, parseYM, daysInMonth, dateOf, weekday, addDays, daysBetween, uid, clone, sum, clamp, clean, csv, parseCSV, norm, MESES };
})();

/* ---------------------------- CRYPTO ------------------------------- */
MF.crypto = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const ITER = 600000; // OWASP 2023+ para PBKDF2-HMAC-SHA256
  const subtle = () => { if (!globalThis.crypto || !crypto.subtle) throw new Error('Este navegador não oferece criptografia segura (Web Crypto). Abra via https ou atualize o navegador.'); return crypto.subtle; };
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  function b64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  /** Deriva chave AES-256-GCM NÃO exportável a partir da senha (PBKDF2-SHA256). */
  async function deriveKey(password, saltBytes, iter = ITER) {
    const base = await subtle().importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', salt: saltBytes, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /** Criptografa JSON. IV de 96 bits aleatório e único a cada gravação. AAD amarra o contexto. */
  async function encryptJSON(key, obj, aad) {
    const iv = rand(12);
    const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad), tagLength: 128 }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function decryptJSON(key, box, aad) {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: enc.encode(aad), tagLength: 128 }, key, unb64(box.ct));
    return JSON.parse(dec.decode(pt));
  }
  async function sha256hex(s) { const h = await subtle().digest('SHA-256', enc.encode(s)); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  /** Estimativa simples de força (0–4) — orienta, não garante. */
  function strength(p) {
    if (!p) return { score: 0, label: 'vazia' };
    let pool = 0; if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
    let bits = p.length * Math.log2(Math.max(pool, 1));
    if (/(.)\1{2,}/.test(p) || /^(?:123|abc|senha|password|qwerty)/i.test(p)) bits *= 0.6;
    const score = bits < 40 ? 0 : bits < 55 ? 1 : bits < 70 ? 2 : bits < 90 ? 3 : 4;
    return { score, bits: Math.round(bits), label: ['muito fraca', 'fraca', 'razoável', 'forte', 'muito forte'][score] };
  }
  /** Chave de ACESSO à conta do servidor (≠ chave do cofre): PBKDF2 com sal fixo por usuário. O servidor só vê isto, nunca a senha. */
  async function deriveAuth(password, user) {
    const base = await subtle().importKey('raw', enc.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle().deriveBits({ name: 'PBKDF2', salt: enc.encode('lobeira-auth:v1:' + String(user || '').trim().toLowerCase()), iterations: ITER, hash: 'SHA-256' }, base, 256);
    return b64(bits).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return { ITER, rand, b64, unb64, deriveKey, deriveAuth, encryptJSON, decryptJSON, sha256hex, strength };
})();

/* ---------------------------- STORAGE ------------------------------ */
MF.idb = (() => {
  const DB = 'meu-financeiro', STORE = 'kv';
  let dbp = null, useLS = false;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      try {
        if (!globalThis.indexedDB) throw new Error('sem IndexedDB');
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    }).catch(e => { console.warn('IndexedDB indisponível, usando localStorage', e); useLS = true; return null; });
    return dbp;
  }
  async function tx(mode, fn) {
    const db = await open();
    if (useLS || !db) return fn(null);
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode); const st = t.objectStore(STORE);
      const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  const get = k => tx('readonly', st => st ? st.get(k) : { result: JSON.parse(localStorage.getItem('mf:' + k) || 'null') });
  const put = (k, v) => tx('readwrite', st => st ? st.put(v, k) : (localStorage.setItem('mf:' + k, JSON.stringify(v)), null));
  const del = k => tx('readwrite', st => st ? st.delete(k) : (localStorage.removeItem('mf:' + k), null));
  async function clearAll() {
    await tx('readwrite', st => st ? st.clear() : (Object.keys(localStorage).filter(k => k.startsWith('mf:')).forEach(k => localStorage.removeItem(k)), null));
  }
  async function persist() { try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { } return false; }
  return { get, put, del, clearAll, persist, get usingLocalStorage() { return useLS; } };
})();

/* ----------------------------- SCHEMA ------------------------------ */
MF.schema = (() => {
  const VERSION = 2;
  const CAT = (id, name, color, group, kind = 'saida') => ({ id, name, color, group, kind });
  function defaults() {
    return {
      schemaVersion: VERSION,
      meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), rev: 0, lastBackupAt: null, refDate: MF.util.today(), seedLoaded: false },
      profile: { name: '', birthDate: '', retireYM: '', partnerName: '', city: '', companies: [] },
      settings: { pjInNetWorth: false, theme: 'auto', themeNight: { from: '18:00', to: '06:00' }, autoLockMin: 30, lockOnHideMin: 30, rememberHours: 12, nfAtPayment: false, marketAuto: true, stocksIntraday: false, brapiToken: '', backupReminderDays: 7, sync: { enabled: false, provider: 'gist', token: '', gistId: '', etag: null, salt: null, lastSyncAt: null, lastRemoteUpdatedAt: null, auto: true },
        server: { url: 'https://financas-api.drmateussoares.com', token: '', deviceName: '', pairedAt: null, aiConsent: false } },
      assumptions: {
        salaryGrowthPct: 5, salaryGrowthStartYM: '2027-01', irMarginalPct: 27.5,
        medGrowthPct: 0, medTaxPct: 8, medScenario: 'real', medScenarios: { cons: null, real: null, otim: null }, medDistribution: 'uteis',
        inflationPct: null, investReturnPct: null, cashReturnPct: null, funprespReturnPct: null,
        consorcioAdjPct: null, rentAdjPct: null, profCostGrowthPct: null, vehicleDepreciationPct: null,
        variableBudget: null, includeVariableBudget: true, emergencyTarget: null, emergencyMonths: 6,
        partnerSettlementDay: 22, projectionStartYM: null,
        irTable: [ // Tabela progressiva mensal (Lei 15.191/2025) — EDITÁVEL; conferir com contador
          { upTo: 2428.80, rate: 0, deduct: 0 }, { upTo: 2826.65, rate: 7.5, deduct: 182.16 }, { upTo: 3751.05, rate: 15, deduct: 394.16 },
          { upTo: 4664.68, rate: 22.5, deduct: 675.49 }, { upTo: null, rate: 27.5, deduct: 908.73 }],
        pjTaxPct: 8, inssAutonomoPct: 0,
      },
      categories: [
        CAT('moradia', 'Moradia', '#6366f1', 'essencial'), CAT('casa', 'Casa e funcionários', '#8b5cf6', 'essencial'),
        CAT('mercado', 'Supermercado', '#10b981', 'essencial'), CAT('contas', 'Contas (energia, água, internet)', '#0ea5e9', 'essencial'),
        CAT('transporte', 'Transporte', '#f59e0b', 'essencial'), CAT('saude', 'Saúde', '#ef4444', 'essencial'),
        CAT('profissional', 'Profissional / Trabalho', '#0d9488', 'profissional'), CAT('assinaturas', 'Assinaturas', '#a855f7', 'estilo'),
        CAT('lazer', 'Lazer e restaurantes', '#ec4899', 'estilo'), CAT('educacao', 'Educação', '#14b8a6', 'estilo'),
        CAT('pets', 'Pets', '#f97316', 'estilo'), CAT('vestuario', 'Vestuário', '#e11d48', 'estilo'),
        CAT('compras', 'Compras diversas', '#64748b', 'estilo'), CAT('dividas', 'Dívidas', '#b91c1c', 'divida'),
        CAT('impostos', 'Impostos', '#78716c', 'essencial'), CAT('outros', 'Outros', '#94a3b8', 'estilo'),
      ],
      payslips: [], extraIncomes: [], medBaseline: { monthlyGross: null, note: '' }, medFiscal: [], medEntries: [],
      expenses: [], transactions: [], budgets: {}, debts: [], consortia: [],
      taxPayments: [], taxMonths: {},
      bank: { enabled: false, auto: true, lastSyncAt: null, links: {}, invLinks: {}, loanLinks: {}, lastItems: [] },
      cards: [], cardInvoices: [], cardItems: [],
      accounts: [], investments: [], allocTargets: { rv_br: null, rv_global: null, rf_ipca: null, rf_pos: null, rf_pre: null, fundos: null, fii: null, previdencia: null, proventos: null },
      crypto: [], cryptoOps: [], fx: { usdbrl: null, date: null, source: null },
      funpresp: { startYM: null, ownContribution: null, sponsorContribution: null, pct: null, balance: null, balanceDate: null, specialBenefit: null, note: '' },
      assets: [], nwHistory: [],
      shared: { entries: [], transfers: [] },
      goals: [], paidMarks: {}, notes: [], audit: [], imports: [],
    };
  }
  /** Migrações: cada função leva o estado da versão N para N+1. Nunca apaga dados do usuário. */
  const MIGRATIONS = {
    // 1 → 2 (v1.21): titular de cada conta e cartão — 'pf' (você) ou 'pj' (sua empresa). Tudo o que já existe é pessoal.
    1: s => { for (const a of s.accounts || []) if (!a.holder) a.holder = 'pf'; for (const c of s.cards || []) if (!c.holder) c.holder = 'pf'; s.schemaVersion = 2; return s; },
  };
  function migrate(s) {
    if (!s || typeof s !== 'object') throw new Error('Dados inválidos');
    if (!s.schemaVersion) s.schemaVersion = 1;
    if (s.schemaVersion > VERSION) throw new Error(`Estes dados são de uma versão mais nova do app (esquema ${s.schemaVersion}). Atualize o arquivo do site.`);
    while (s.schemaVersion < VERSION) { const f = MIGRATIONS[s.schemaVersion]; if (!f) throw new Error('Migração ausente ' + s.schemaVersion); s = f(s); }
    // garante campos novos que ainda não existam (merge raso, sem sobrescrever)
    const d = defaults();
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    for (const k of ['meta', 'settings', 'assumptions', 'profile', 'funpresp', 'fx', 'shared', 'allocTargets', 'medBaseline'])
      for (const kk of Object.keys(d[k])) if (s[k][kk] === undefined) s[k][kk] = d[k][kk];
    for (const kk of Object.keys(d.settings.sync)) if (s.settings.sync[kk] === undefined) s.settings.sync[kk] = d.settings.sync[kk];
    for (const kk of Object.keys(d.settings.server)) if (s.settings.server[kk] === undefined) s.settings.server[kk] = d.settings.server[kk];
    // "parcelas em ser" (jargão do extrato bancário) → "parcelas a vencer"
    // rendimento esperado da renda variável: 8% a.a. como ponto de partida (ajustável de 0 a 100%)
    if (!s.meta.rvDefaultV1) { if (!MF.util.isNum(s.assumptions.rvReturnPct)) s.assumptions.rvReturnPct = 8; s.meta.rvDefaultV1 = true; }
    if (!s.meta.textFixV1) { for (const col of ['debts', 'consortia', 'cardItems']) for (const d of s[col] || []) for (const k of ['notes', 'note']) if (typeof d[k] === 'string') d[k] = d[k].replace(/(\d+)\s+(parcelas\s+)?em ser\b/gi, (m, n, p) => `${n} ${p ? 'parcelas ' : ''}a vencer`); s.meta.textFixV1 = true; }
    // v1.33: a divisão passa a ser uma regra; o que já estava dividido continua com a mesma conta
    for (const e of s.medEntries || []) if (MF.util.isNum(e.myPct) && e.myPct < 100 && !e.split) e.split = { id: 'sp-socios', name: 'Dividido com sócios', base: 'liquido', hold: 'comum', parts: [{ who: 'Sócios', mode: 'pct', v: 100 - e.myPct }] };
    if (!s.meta.sessionDefaultsV2) { if (s.settings.autoLockMin === 5) s.settings.autoLockMin = 30; if (s.settings.lockOnHideMin === 1) s.settings.lockOnHideMin = 30; s.meta.sessionDefaultsV2 = true; }
    return s;
  }
  return { VERSION, defaults, migrate };
})();

/* ---------------------------- SESSION ------------------------------ */
MF.session = (() => {
  const C = MF.crypto, U = MF.util;
  const VAULT = 'vault', SEC = 'sec';
  let key = null, syncKey = null, vault = null, state = null;
  const aadVault = userHash => 'mfin:vault:v1:' + userHash;
  const AAD_BACKUP = 'mfin:backup:v1';
  const normUser = u => String(u || '').trim().toLowerCase();

  async function hasVault() { return !!(await MF.idb.get(VAULT)); }
  async function getSec() { return (await MF.idb.get(SEC)) || { fails: 0, lockUntil: 0 }; }
  /** Atraso progressivo: a partir da 3ª falha, 5s, 10s, 20s… até 15 min. */
  function delayFor(fails) { return fails < 3 ? 0 : Math.min(5000 * 2 ** (fails - 3), 15 * 60 * 1000); }

  async function create(user, password, initialState) {
    if (password.length < 10) throw new Error('A senha precisa ter pelo menos 10 caracteres.');
    const salt = C.rand(16);
    const userHash = await C.sha256hex('mfin-user:' + normUser(user));
    key = await C.deriveKey(password, salt);
    state = MF.schema.migrate(initialState || MF.schema.defaults());
    vault = { format: 'mfin-vault', v: 1, userHash, salt: C.b64(salt), iter: C.ITER, kdf: 'PBKDF2-SHA256', cipher: 'AES-256-GCM', box: null, updatedAt: null };
    await save();
    await MF.idb.put(SEC, { fails: 0, lockUntil: 0 });
    MF.idb.persist();
    await initSyncKey(password);
    await remember(state.settings.rememberHours || 0);
    return state;
  }

  async function unlock(user, password) {
    const sec = await getSec();
    const now = Date.now();
    if (sec.lockUntil > now) { const e = new Error(`Muitas tentativas. Aguarde ${Math.ceil((sec.lockUntil - now) / 1000)} s.`); e.wait = sec.lockUntil - now; throw e; }
    const v = await MF.idb.get(VAULT);
    if (!v) throw new Error('Nenhuma conta neste aparelho.');
    const userHash = await C.sha256hex('mfin-user:' + normUser(user));
    try {
      if (userHash !== v.userHash) throw new Error('x');
      const k = await C.deriveKey(password, C.unb64(v.salt), v.iter);
      const s = await C.decryptJSON(k, v.box, aadVault(v.userHash));
      key = k; vault = v; state = MF.schema.migrate(s);
      await MF.idb.put(SEC, { fails: 0, lockUntil: 0 });
      MF.idb.persist();
      await initSyncKey(password);
      return state;
    } catch (e) {
      const fails = sec.fails + 1; const d = delayFor(fails);
      await MF.idb.put(SEC, { fails, lockUntil: d ? Date.now() + d : 0 });
      const err = new Error(d ? `Usuário ou senha incorretos. Nova tentativa em ${Math.ceil(d / 1000)} s.` : 'Usuário ou senha incorretos.');
      err.wait = d; throw err;
    }
  }

  async function initSyncKey(password) {
    syncKey = null;
    const sy = state && state.settings.sync;
    if (sy && sy.enabled && sy.salt) syncKey = await C.deriveKey(password, C.unb64(sy.salt));
  }

  let saving = Promise.resolve();
  /** Criptografa o estado inteiro e grava. Serializado para evitar corrida. */
  function save() {
    saving = saving.then(async () => {
      if (!key || !state) return;
      state.meta.savedAt = new Date().toISOString(); // updatedAt só muda em alterações do usuário (MF.app.mutate)
      vault.box = await C.encryptJSON(key, state, aadVault(vault.userHash));
      vault.updatedAt = state.meta.savedAt;
      await MF.idb.put(VAULT, vault);
    });
    return saving;
  }

  function lock() { key = null; syncKey = null; state = null; vault = null; }

  async function changePassword(oldPass, newPass) {
    if (newPass.length < 10) throw new Error('A nova senha precisa ter pelo menos 10 caracteres.');
    const k = await C.deriveKey(oldPass, C.unb64(vault.salt), vault.iter);
    await C.decryptJSON(k, vault.box, aadVault(vault.userHash)).catch(() => { throw new Error('Senha atual incorreta.'); });
    const salt = C.rand(16);
    key = await C.deriveKey(newPass, salt);
    vault.salt = C.b64(salt); vault.iter = C.ITER;
    if (state.settings.sync.enabled) { state.settings.sync.salt = C.b64(C.rand(16)); state.settings.sync.lastRemoteUpdatedAt = null; }
    await save();
    await initSyncKey(newPass);
    if (await MF.idb.get(REM)) await remember(state.settings.rememberHours || 12);
  }

  async function wipe() { lock(); await MF.idb.clearAll(); }

  /* --- "Manter conectado neste aparelho": guarda a CryptoKey NÃO EXPORTÁVEL no IndexedDB por N horas.
         A senha nunca é guardada; a chave não pode ser lida por JavaScript, só usada neste navegador. --- */
  const REM = 'remember';
  async function remember(hours) {
    if (!key || !hours) { await MF.idb.del(REM); return; }
    await MF.idb.put(REM, { key, syncKey, userHash: vault.userHash, salt: vault.salt, exp: Date.now() + hours * 3600e3 });
  }
  async function forget() { await MF.idb.del(REM); }
  async function rememberedUntil() { const r = await MF.idb.get(REM); return r && r.exp > Date.now() ? r.exp : null; }
  async function tryResume() {
    try {
      const r = await MF.idb.get(REM); if (!r || !(r.exp > Date.now()) || !r.key) { if (r) await forget(); return null; }
      const v = await MF.idb.get(VAULT); if (!v || v.userHash !== r.userHash || v.salt !== r.salt) { await forget(); return null; }
      const s = await C.decryptJSON(r.key, v.box, aadVault(v.userHash));
      key = r.key; syncKey = r.syncKey || null; vault = v; state = MF.schema.migrate(s);
      return state;
    } catch (e) { await forget(); return null; }
  }

  /* --- Histórico de versões do cofre: cópias JÁ CIFRADAS antes de operações críticas (máx. 20). --- */
  const HIST = 'history';
  async function snapshot(reason) {
    if (!vault || !vault.box) return;
    const h = (await MF.idb.get(HIST)) || [];
    h.unshift({ at: new Date().toISOString(), reason: String(reason || '').slice(0, 120), salt: vault.salt, iter: vault.iter, userHash: vault.userHash, box: vault.box, updatedAt: state && state.meta.updatedAt });
    await MF.idb.put(HIST, h.slice(0, 20));
  }
  async function listSnapshots() { return (await MF.idb.get(HIST)) || []; }
  async function openSnapshot(snap, password) {
    const k = (snap.salt === vault.salt && !password) ? key : await C.deriveKey(password, C.unb64(snap.salt), snap.iter);
    try { return MF.schema.migrate(await C.decryptJSON(k, snap.box, aadVault(snap.userHash))); }
    catch (e) { const er = new Error('Senha da versão antiga necessária ou incorreta.'); er.needPassword = true; throw er; }
  }
  async function verifyPassword(pw) {
    const k = await C.deriveKey(pw, C.unb64(vault.salt), vault.iter);
    await C.decryptJSON(k, vault.box, aadVault(vault.userHash)).catch(() => { throw new Error('Senha incorreta.'); });
    return true;
  }

  /** Envelope criptografado portátil (backup e sincronização). Só metadados mínimos em claro. */
  async function makeEnvelope(k, saltB64, iter) {
    const at = state.meta.updatedAt, box = await C.encryptJSON(k, state, AAD_BACKUP);
    return { format: 'mfin-backup', v: 1, app: MF.APP_NAME, schemaVersion: state.schemaVersion, createdAt: new Date().toISOString(), updatedAt: at, kdf: 'PBKDF2-SHA256', iter, salt: saltB64, cipher: 'AES-256-GCM', iv: box.iv, ct: box.ct };
  }
  async function exportBackup() { return makeEnvelope(key, vault.salt, vault.iter); }
  async function openEnvelope(env, password, cachedKey) {
    if (!env || env.format !== 'mfin-backup' || !env.ct) throw new Error(`Arquivo não é um backup do ${MF.APP_NAME}.`);
    const k = cachedKey || await C.deriveKey(password, C.unb64(env.salt), env.iter || C.ITER);
    try { return MF.schema.migrate(await C.decryptJSON(k, { iv: env.iv, ct: env.ct }, AAD_BACKUP)); }
    catch (e) { if (e.message && e.message.includes('versão')) throw e; throw new Error('Senha do backup incorreta ou arquivo corrompido.'); }
  }
  async function replaceState(newState) { state = MF.schema.migrate(newState); await save(); }

  return {
    hasVault, create, unlock, save, lock, changePassword, wipe, verifyPassword, remember, forget, rememberedUntil, tryResume, snapshot, listSnapshots, openSnapshot, exportBackup, openEnvelope, replaceState, initSyncKey, makeEnvelope, getSec, delayFor,
    get state() { return state; }, set state(s) { state = s; },
    get unlocked() { return !!key; }, get syncKey() { return syncKey; }, set syncKey(k) { syncKey = k; },
    get vaultInfo() { return vault ? { iter: vault.iter, kdf: vault.kdf, cipher: vault.cipher, updatedAt: vault.updatedAt } : null; },
  };
})();

/* ----------------------------- SERVIDOR -----------------------------
 * Servidor próprio (Lightsail). Cada aparelho é pareado uma vez com um código
 * gerado no servidor (mfin-codigo); o token fica DENTRO do cofre cifrado.
 * Serve para: leitura de documentos por IA e sincronização do cofre já cifrado. */
MF.server = (() => {
  const cfg = () => (MF.session.state && MF.session.state.settings.server) || {};
  const paired = () => !!(cfg().url && cfg().token);
  async function req(path, { method = 'GET', body, token, headers = {}, timeoutMs = 30000, base } = {}) {
    const c = { ...cfg(), ...(base ? { url: base } : {}) }; if (!c.url) throw new Error('Servidor não configurado.');
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const tm = ctl && setTimeout(() => ctl.abort(), timeoutMs);
    let r;
    try {
      r = await fetch(c.url.replace(/\/+$/, '') + path, { method, cache: 'no-store', signal: ctl && ctl.signal, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...((token ?? c.token) ? { authorization: 'Bearer ' + (token ?? c.token) } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'O servidor demorou demais para responder.' : 'Sem conexão com o servidor (internet ou servidor fora do ar).'); }
    finally { if (tm) clearTimeout(tm); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || ('Servidor respondeu ' + r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
  }
  const health = () => req('/health', { token: '' , timeoutMs: 10000 });
  const pair = (code, name) => req('/v1/pair', { method: 'POST', token: '', body: { code, name } });
  /** Envia o arquivo (base64) para leitura por IA. Nada é gravado no servidor. */
  const extract = payload => req('/v1/extract', { method: 'POST', body: payload, timeoutMs: 240000 }); // { mime, data } ou { files: [{ mime, data }, …] }
  async function getVault() { try { return await req('/v1/vault'); } catch (e) { if (e.status === 404) return null; throw e; } }
  async function putVault(env, etag) {
    try { return await req('/v1/vault', { method: 'PUT', body: env, headers: etag ? { 'if-match': etag } : {} }); }
    catch (e) { if (e.status === 409) { const c = new Error('O cofre mudou em outro aparelho. Sincronize de novo.'); c.conflict = true; throw c; } throw e; }
  }
  /* Conta (usuário + senha + Authenticator). A senha nunca sai do aparelho: vai só a chave de acesso derivada. */
  const account = {
    status: () => req('/v1/account'),
    setup: (user, authKey, code) => req('/v1/account/setup', { method: 'POST', body: { user, authKey, code } }),
    confirm: code => req('/v1/account/confirm', { method: 'POST', body: { code } }),
    disable: code => req('/v1/account/disable', { method: 'POST', body: { code } }),
  };
  /** Aparelho novo: entra pela conta e recebe um token de aparelho (ainda sem cofre aberto). */
  const login = (base, user, authKey, code, name) => req('/v1/login', { method: 'POST', base, token: '', body: { user, authKey, code, name } });
  async function vaultWith(base, token) { try { return await req('/v1/vault', { base, token }); } catch (e) { if (e.status === 404) return null; throw e; } }
  return { req, health, pair, extract, getVault, putVault, paired, cfg, account, login, vaultWith };
})();

/* ------------------------------ SYNC -------------------------------
 * Opcional. Envia SOMENTE o envelope criptografado para um Gist secreto
 * da sua conta GitHub (token com escopo "gist") ou para o servidor próprio.
 * Sem a senha, o arquivo é ilegível para o GitHub, o servidor ou qualquer pessoa. */
MF.sync = (() => {
  const C = MF.crypto, FILE = 'meu-financeiro.cofre.json';
  const API = 'https://api.github.com/gists';
  const hdr = t => ({ 'Authorization': 'Bearer ' + t, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  const viaServer = sy => sy && sy.provider === 'server';
  /** Exclui a cópia criptografada no GitHub. */
  async function removeRemote(sy) { const r = await fetch(`${API}/${encodeURIComponent(sy.gistId)}`, { method: 'DELETE', headers: hdr(sy.token) }); if (!r.ok && r.status !== 404) throw new Error('GitHub respondeu ' + r.status); }
  async function fetchGist(sy) {
    if (!sy.gistId) return null;
    const r = await fetch(`${API}/${encodeURIComponent(sy.gistId)}`, { headers: hdr(sy.token), cache: 'no-store' });
    if (r.status === 404) throw new Error('Gist não encontrado (confira o ID e o token).');
    if (!r.ok) throw new Error('GitHub respondeu ' + r.status);
    const g = await r.json(); const f = g.files && g.files[FILE];
    if (!f) return null;
    let content = f.content;
    if (f.truncated && f.raw_url) { const rr = await fetch(f.raw_url, { cache: 'no-store' }); content = await rr.text(); }
    return JSON.parse(content);
  }
  const fetchRemote = sy => viaServer(sy) ? MF.server.getVault() : fetchGist(sy);
  async function pushRemote(sy, env) {
    if (viaServer(sy)) { const r = await MF.server.putVault(env, sy.etag); sy.etag = r.etag || null; return 'servidor'; }
    const body = JSON.stringify({ description: MF.APP_NAME + ' — cofre criptografado (AES-256-GCM)', files: { [FILE]: { content: JSON.stringify(env) } }, ...(sy.gistId ? {} : { public: false }) });
    const r = await fetch(sy.gistId ? `${API}/${encodeURIComponent(sy.gistId)}` : API, { method: sy.gistId ? 'PATCH' : 'POST', headers: { ...hdr(sy.token), 'Content-Type': 'application/json' }, body });
    if (!r.ok) throw new Error('Falha ao enviar (GitHub ' + r.status + '). Confira o token (escopo gist).');
    const g = await r.json(); return g.id;
  }
  /* Campos que mudam sozinhos (cotações, indicadores, carimbos de sincronização).
   * Se dois aparelhos só diferem neles, não é conflito de verdade. */
  function essence(st) {
    const x = JSON.parse(JSON.stringify(st || {}));
    if (x.meta) { delete x.meta.updatedAt; delete x.meta.savedAt; delete x.meta.rev; delete x.meta.lastBackupAt; }
    if (x.settings) { delete x.settings.sync; delete x.settings.server; delete x.settings.marketStatus; delete x.settings.macro; }
    delete x.fx; if (x.bank) { delete x.bank.lastSyncAt; delete x.bank.lastItems; }
    for (const i of x.investments || []) { delete i.price; delete i.priceDate; delete i.priceSource; if (i.ticker) delete i.value; }
    for (const c of x.crypto || []) { delete c.priceBRL; delete c.priceUSD; delete c.priceDate; delete c.source; }
    const A = x.assumptions || {};
    if (A.inflationAuto !== false) delete A.inflationPct;
    if (A.cashReturnAuto !== false) delete A.cashReturnPct;
    if (A.investReturnAuto !== false) delete A.investReturnPct;
    const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (o[k] = sort(v[k]), o), {}) : v;
    return JSON.stringify(sort(x));
  }
  const onlyVolatile = (a, b) => essence(a) === essence(b);
  /** Decide puxar/enviar. Retorna {action, remote?}. Conflito → pede decisão do usuário. */
  async function analyze() {
    const st = MF.session.state, sy = st.settings.sync;
    const remote = await fetchRemote(sy);
    if (!remote) return { action: 'push' };
    if (!sy.lastRemoteUpdatedAt) return { action: 'first', remote };           // 1ª conexão deste aparelho
    const localChanged = st.meta.updatedAt !== sy.lastSyncAt;
    const remoteChanged = remote.updatedAt !== sy.lastRemoteUpdatedAt;
    if (!localChanged && !remoteChanged) { if (viaServer(sy)) sy.etag = remote.etag || sy.etag; return { action: 'none', remote }; }
    // aqui só mudaram cotações/indicadores automáticos desde a última sincronização?
    const localReal = localChanged && (!st.meta.contentAt || st.meta.contentAt > (sy.lastSyncAt || ''));
    if (localChanged && remoteChanged && !localReal) return { action: 'pull', remote, auto: true };
    if (localChanged && remoteChanged) {
      // conteúdo igual nos dois (só cotações/indicadores diferem)? recebe a da nuvem sem perguntar
      try { const other = await openRemote(remote); if (onlyVolatile(other, st)) return { action: 'pull', remote, auto: true }; } catch (e) { /* senha diferente etc.: pergunta */ }
      return { action: 'conflict', remote };
    }
    return { action: remoteChanged ? 'pull' : 'push', remote };
  }
  async function push() {
    const S = MF.session, st = S.state, sy = st.settings.sync;
    if (!sy.salt) sy.salt = C.b64(C.rand(16));
    if (!S.syncKey) throw new Error('Bloqueie e desbloqueie o app uma vez para ativar a chave de sincronização.');
    const at = st.meta.updatedAt, env = await S.makeEnvelope(S.syncKey, sy.salt, C.ITER); // o que foi mudado depois deste ponto ainda não está no envelope
    const id = await pushRemote(sy, env);
    if (!viaServer(sy) && !sy.gistId) sy.gistId = id;
    sy.lastSyncAt = at; sy.lastRemoteUpdatedAt = env.updatedAt;
    await S.save();
    return { id, late: st.meta.updatedAt !== at };
  }
  /** Abre o envelope remoto. Usa a chave em memória se o salt bater; senão pede a senha. */
  async function openRemote(remote, password) {
    const S = MF.session, sy = S.state.settings.sync;
    const k = (remote.salt === sy.salt && S.syncKey) ? S.syncKey : null;
    if (!k && !password) { const e = new Error('Senha da nuvem necessária'); e.needPassword = true; throw e; }
    const st = await S.openEnvelope(remote, password, k);
    if (!k) S.syncKey = await C.deriveKey(password, C.unb64(remote.salt), remote.iter || C.ITER);
    return st;
  }
  /** Adota o estado remoto. O que é DESTE aparelho (servidor pareado, forma de sincronizar) é preservado. */
  async function adopt(remoteState, remote) {
    const S = MF.session, mine = S.state.settings.sync, myServer = S.state.settings.server;
    const rs = remoteState.settings.sync || {};
    remoteState.settings.sync = { ...rs, provider: mine.provider || 'gist', token: rs.token || mine.token, gistId: rs.gistId || mine.gistId, enabled: true, salt: remote.salt, auto: rs.auto !== false, etag: remote.etag || null, lastRemoteUpdatedAt: remote.updatedAt, lastSyncAt: remoteState.meta.updatedAt };
    if (myServer) remoteState.settings.server = { ...(remoteState.settings.server || {}), ...myServer, codeAt: myServer.codeAt || null }; // o código conferido em outro aparelho não vale aqui
    await S.replaceState(remoteState);
  }
  return { removeRemote, analyze, push, openRemote, adopt, fetchRemote, essence, onlyVolatile, FILE };
})();

if (typeof module !== 'undefined') module.exports = MF;
