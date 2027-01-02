/* =====================================================================
 * DUPLICIDADES — procura itens repetidos (investimentos, contas, cartões,
 * dívidas e lançamentos) e junta/remove SÓ o que você marcar.
 * • Roda no aparelho, sobre os dados já abertos (nada vai para fora).
 * • Juntar = manter um, passar para ele tudo o que apontava para o outro
 *   (lançamentos, faturas, vínculos dos bancos) e apagar o repetido.
 * • Tudo numa única alteração: o botão Desfazer volta atrás.
 * ===================================================================== */
MF.dups = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h } = UI;
  const S = () => MF.session.state;
  const N = s => U.norm(s || '').replace(/[^a-z0-9]+/g, ' ').trim();
  const invValue = i => U.isNum(i.value) ? i.value : (U.isNum(i.qty) && U.isNum(i.price) ? i.qty * i.price : 0);
  const TES = [[/\bntn ?b(1|\s?principal)?\b|\bipca\b/, 'ipca'], [/\blft\b|\bselic\b/, 'selic'], [/\bntn ?f\b/, 'prefixado juros'], [/\bltn\b|\bprefixad/, 'prefixado'], [/\brenda\+|\brendamais\b/, 'renda+'], [/\beduca\+/, 'educa+']];
  /** Título do Tesouro em forma canônica (ipca/selic/prefixado…) ou null. */
  function treasury(...txt) { const n = N(txt.join(' ')); for (const [re, k] of TES) if (re.test(n)) return k; return null; }
  const year = (...txt) => { const m = N(txt.join(' ')).match(/\b(20[2-9]\d)\b/); return m ? m[1] : null; };
  /** Código de negociação (ITUB4, IVVB11, BERK34…) ou null. */
  function ticker(...txt) { const m = String(txt.filter(Boolean).join(' ')).toUpperCase().match(/\b([A-Z]{4}\d{1,2})\b/); return m ? m[1] : null; }
  const invKey = i => { const t = ticker(i.ticker, i.name); if (t) return 'T:' + t; const k = treasury(i.name), y = year(i.name, i.maturity); if (k && y) return 'TD:' + k + ':' + y; return 'N:' + N(i.name); }; // Tesouro sem ano: só pelo nome (NTN-B ≠ NTN-B1)

  /** Qual manter: o original (não criado pelo banco); empate → o mais antigo (vem antes na lista). */
  const rank = (x, list) => (x.bankNew ? 2e6 : 0) + (x.prov === 'banco' ? 1e6 : 0) + list.indexOf(x);
  /* ---- a mesma conta com dois nomes: a que você cadastrou e a que a busca no banco criou ---- */
  const bankName = t => (MF.statements && MF.statements.bankOf(t)) || N(t).split(' ')[0] || null;
  /** Códigos do banco que ainda existem. Ao reconectar um banco, os códigos mudam e os vínculos antigos ficam sem uso. */
  const liveIds = s => new Set(((s.bank || {}).lastItems || []).filter(i => i.ok).flatMap(i => (i.entries || []).map(e => e.id)));
  const linkedTo = (s, v) => { const src = Object.entries((s.bank || {}).links || {}).filter(e => e[1] === v).map(e => e[0]), live = liveIds(s); if (!src.length || src.some(x => live.has(x))) return src.length > 0;
    const a = s.accounts.find(x => 'account:' + x.id === v), b = a && bankName(a.name); // vínculo sem uso só quando o banco respondeu e não trouxe mais este código
    return !((s.bank || {}).lastItems || []).some(i => i.ok && (i.entries || []).length && bankName(i.institution) === b); };
  /** 'inv' (conta investimento), 'cc' (digital/corrente) ou null: pelo nome, pelo tipo ou pelo que os lançamentos contam. */
  function accRole(s, a) {
    const n = N(a.name); if (/investiment|corretora/.test(n)) return 'inv'; if (/digital|corrente/.test(n)) return 'cc'; if (a.kind === 'corretora') return 'inv';
    return roleOf(s.transactions.filter(t => t.accountId === a.id).map(t => t.desc));
  }
  function roleOf(descs) {
    let inv = 0, cc = 0; for (const d of descs) { const n = N(d); if (/transf.*\bconta (digital|corrente)\b/.test(n)) inv++; else if (/transf.*\bconta (de )?investimento\b/.test(n)) cc++; }
    return inv > cc ? 'inv' : cc > inv ? 'cc' : null;
  }
  function accountTwins(s) {
    const out = [], by = new Map(), hold = a => a.holder === 'pj' ? 'pj' : 'pf';
    for (const a of s.accounts) { const b = a.potOf ? null : bankName(a.name); if (!b) continue; const k = b + '|' + hold(a); if (!by.has(k)) by.set(k, { own: [], bank: [] }); const g = by.get(k), on = linkedTo(s, 'account:' + a.id); if (a.bankNew && on) g.bank.push(a); else if (!a.bankNew && !on) g.own.push(a); }
    for (const g of by.values()) {
      const R = new Map([...g.own, ...g.bank].map(a => [a, accRole(s, a)]));
      // duas contas iguais do banco: sabendo qual é uma, a outra é a que sobra
      if (g.bank.length === 2) { const [x, y] = g.bank; if (R.get(x) && !R.get(y)) R.set(y, R.get(x) === 'inv' ? 'cc' : 'inv'); else if (R.get(y) && !R.get(x)) R.set(x, R.get(y) === 'inv' ? 'cc' : 'inv'); }
      const near = (a, b) => Math.abs((a.balance || 0) - (b.balance || 0)) <= Math.max(1, 0.02 * Math.abs(b.balance || 0));
      const c = g.own.flatMap(o => g.bank.map(b => { const x = R.get(o), y = R.get(b); return x && y && x !== y ? null : { o, b, p: (x && x === y ? 4 : 0) + (near(o, b) ? 2 : 0), d: Math.abs((o.balance || 0) - (b.balance || 0)), role: !!x && x === y }; }).filter(Boolean)).sort((m, n) => n.p - m.p || m.d - n.d);
      const used = new Set(); for (const e of c) { if (used.has(e.o) || used.has(e.b)) continue; used.add(e.o); used.add(e.b);
        out.push({ kind: 'accounts', keep: e.o, drop: e.b, why: 'a conta que você cadastrou e a mesma conta criada pela busca no banco', sure: e.role || (near(e.o, e.b) && Math.abs(e.b.balance || 0) >= 1) }); }
    }
    return out;
  }
  /** Procura grupos de possíveis repetidos. sure = alta confiança (já vem marcado). */
  function scan(s = S()) {
    const out = [];
    // dois itens que recebem dados de itens DIFERENTES do banco são coisas diferentes (ex.: duas contas XP de mesmo final)
    const bk = s.bank || {}, tgt = new Map();
    for (const [src, v] of [...Object.entries(bk.links || {}), ...Object.entries(bk.invLinks || {}), ...Object.entries(bk.loanLinks || {})]) if (v && v !== 'ignore') { if (!tgt.has(v)) tgt.set(v, new Set()); tgt.get(v).add(src); }
    const pre = { investments: 'inv:', accounts: 'account:', cards: 'card:', debts: 'debt:' };
    const distinct = (kind, a, b) => { const A = tgt.get(pre[kind] + a.id), B = tgt.get(pre[kind] + b.id); return !!(A && B && ![...A].some(x => B.has(x))); };
    const near = (a, b, f) => Math.abs((f(a) || 0) - (f(b) || 0)) <= Math.max(1, 0.02 * Math.max(Math.abs(f(a) || 0), Math.abs(f(b) || 0)));
    const group = (kind, list, keyOf, why, sureOf = () => true) => {
      const m = new Map();
      for (const x of list) { const k = keyOf(x); if (!k || /:$/.test(k)) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
      for (const [, g] of m) if (g.length > 1) {
        const keep = g.slice().sort((x, y) => rank(x, list) - rank(y, list))[0];
        for (const x of g) if (x !== keep && !distinct(kind, keep, x)) out.push({ kind, keep, drop: x, why, sure: sureOf(keep, x) });
      }
    };
    group('investments', s.investments.filter(i => i.cls !== 'proventos'), invKey, 'mesmo ativo', (a, b) => near(a, b, invValue));
    // cópia criada pelo banco com nome diferente, mas mesmo tipo/código e mesmo valor (±1%)
    // títulos do Tesouro com vencimentos diferentes (ex.: IPCA+ 2035 × 2045) nunca são o mesmo, mesmo com valores parecidos
    const yearsDiffer = (a, b) => { const ya = year(a.name, a.maturity), yb = year(b.name, b.maturity); return !!(ya && yb && ya !== yb); };
    const inv = s.investments, kindOf = i => ticker(i.ticker, i.name) || treasury(i.name, i.ticker);
    for (const b of inv.filter(i => i.prov === 'banco')) {
      if (out.some(o => o.drop === b || o.keep === b) || !kindOf(b)) continue;
      const twin = inv.find(i => i !== b && !out.some(o => o.drop === i) && !distinct('investments', i, b) && kindOf(i) === kindOf(b) && !yearsDiffer(i, b) && invValue(i) > 0 && Math.abs(invValue(i) - invValue(b)) <= Math.max(1, 0.01 * invValue(i)));
      if (!twin) continue;
      const [keep, drop] = rank(twin, inv) <= rank(b, inv) ? [twin, b] : [b, twin];
      out.push({ kind: 'investments', keep, drop, why: 'parece criado pelo banco: mesmo tipo e mesmo valor', sure: false });
    }
    group('accounts', s.accounts, a => 'N:' + N(a.name), 'mesmo nome', (a, b) => near(a, b, x => x.balance));
    for (const t of accountTwins(s)) if (!out.some(o => o.kind === 'accounts' && [o.keep, o.drop].some(x => x === t.keep || x === t.drop))) out.push(t);
    group('cards', s.cards, c => 'N:' + N(c.name), 'mesmo nome', () => false);
    group('debts', s.debts, d => d.contractRef ? 'C:' + N(d.contractRef) : 'N:' + N(d.name), 'mesmo contrato ou nome', () => false);
    // lançamentos: mesmo valor, mesmo dia (±1), mesmo cartão/conta e descrição parecida; últimos 13 meses
    const since = U.addDays(U.today(), -400), seen = new Map();
    const tx = s.transactions.filter(t => t.date >= since && U.isNum(t.amount)).sort((a, b) => a.date < b.date ? -1 : 1);
    // a mesma linha, uma vez com a conta (busca do banco) e outra sem (extrato em PDF): sobra a que tem conta
    const dd = t => N(t.desc), lone = tx.filter(t => !t.accountId && !t.cardId && t.method !== 'cartao' && t.dir), took = new Set();
    for (const t of lone) { const k = tx.find(x => x.accountId && !took.has(x) && x.dir === t.dir && U.r2(x.amount) === U.r2(t.amount) && Math.abs(U.daysBetween(x.date, t.date)) <= 1 && dd(x).length > 3 && (dd(x) === dd(t) || dd(x).includes(dd(t)) || dd(t).includes(dd(x))));
      if (k) { took.add(k); out.push({ kind: 'transactions', keep: k, drop: t, why: 'mesmo valor, dia e descrição: um veio do banco e o outro de um extrato sem conta', sure: k.date === t.date && dd(k) === dd(t) }); } }
    const dk = t => N(t.desc).replace(/\b(parc|parcela)\b.*$/, '').slice(0, 10);
    const alike = (p, t) => dk(p) === dk(t) || dk(p).includes(dk(t)) || dk(t).includes(dk(p)) || !!(p.extId && t.extId && p.extId === t.extId);
    for (const t of tx) {
      const where = t.cardId ? 'c' + t.cardId : 'a' + (t.accountId || t.method || '');
      const base = `${where}|${U.r2(t.amount)}|${t.dir || ''}|${((t.note || '').match(/parcela \d+\/\d+/) || [''])[0]}`;
      for (const d of [0, -1]) {
        const k = base + '|' + U.addDays(t.date, d), prev = (seen.get(k) || []).find(p => p !== t && !MF.smart.otherPerson(p, t) && !MF.smart.distinct(p, t) && alike(p, t));
        if (prev) {
          const same = !!(prev.extId && prev.extId === t.extId), twoInBank = !same && !!(prev.extId && t.extId) && String(prev.extId).split(':')[0] === String(t.extId).split(':')[0];
          // o banco listou como DOIS lançamentos (ex.: duas cotas de consórcio pagas no mesmo dia) → pode ser real: vem desmarcado
          out.push({ kind: 'transactions', keep: prev, drop: t, why: same ? 'mesma importação' : twoInBank ? 'o banco mostra como dois lançamentos — confira (podem ser dois pagamentos reais)' : 'mesmo valor, dia e descrição', sure: same || (!twoInBank && dk(prev) === dk(t) && MF.smart.partyKey(prev) === MF.smart.partyKey(t)) });
          break;
        }
      }
      seen.set(base + '|' + t.date, [...(seen.get(base + '|' + t.date) || []), t]);
    }
    return out;
  }

  const REF = { investments: ['investmentId', 'invId'], accounts: ['accountId', 'fromAccountId', 'toAccountId'], cards: ['cardId'], debts: ['debtId', 'linkedDebtId'] };
  const PFX = { investments: 'inv:', accounts: 'account:', cards: 'card:', debts: 'debt:' };
  /** Junta drop em keep: aponta tudo para keep e remove drop. Em st (rascunho da alteração). */
  function merge(st, kind, keepId, dropId) {
    if (kind === 'transactions') { st.transactions = st.transactions.filter(t => t.id !== dropId); return; }
    const keys = REF[kind] || [];
    for (const [k, v] of Object.entries(st)) if (Array.isArray(v)) for (const o of v) if (o && typeof o === 'object') for (const f of keys) if (o[f] === dropId) o[f] = keepId;
    const b = st.bank || {}; for (const m of [b.links, b.invLinks, b.loanLinks]) if (m) for (const id of Object.keys(m)) if (m[id] === PFX[kind] + dropId) m[id] = PFX[kind] + keepId;
    // o que ficou recebe só o código que o banco ainda usa (dois códigos no mesmo item parariam a atualização)
    { const live = liveIds(st), v = PFX[kind] + keepId; for (const m of [b.links, b.invLinks, b.loanLinks]) if (m) { const src = Object.keys(m).filter(k => m[k] === v); if (src.length > 1 && src.some(k => live.has(k))) for (const k of src) if (!live.has(k)) delete m[k]; } }
    const arr = st[kind], keep = arr.find(x => x.id === keepId), drop = arr.find(x => x.id === dropId);
    if (keep && drop && drop.prov === 'banco') { // o repetido veio do banco: os números dele são os mais recentes
      for (const f of kind === 'investments' ? ['value', 'qty', 'price', 'priceDate', 'priceSource'] : kind === 'accounts' ? ['balance', 'balanceDate'] : []) if (drop[f] !== undefined && drop[f] !== null) keep[f] = drop[f];
    }
    if (keep && drop) { // o que você já tinha informado no item que sai continua valendo no que fica
      for (const f of kind === 'investments' ? ['avgPrice', 'invested', 'ticker'] : kind === 'accounts' ? ['autoMode', 'autoBy', 'autoInv'] : []) if ((keep[f] === undefined || keep[f] === null) && drop[f] !== undefined && drop[f] !== null) keep[f] = drop[f];
      if (kind === 'accounts') { const P = arr.filter(p => p.potOf === dropId || p.potOf === keepId); if (P.length) { P.sort((a, b) => String(a.balanceDate || '') < String(b.balanceDate || '') ? 1 : -1); P[0].potOf = keepId; const out = new Set(P.slice(1)); for (let i = arr.length - 1; i >= 0; i--) if (out.has(arr[i])) arr.splice(i, 1); } }
      const ok = (st.meta || {}).checksOk; if (ok) for (const [k, v] of Object.entries(ok)) { if (k.startsWith('dups')) continue; const swap = x => x === dropId ? keepId : x.startsWith(dropId + ':') ? keepId + x.slice(dropId.length) : x, m = /^(.*?[:#])(.+)$/.exec(k), nk = m && m[2] === dropId ? m[1] + keepId : k, nv = typeof v === 'string' ? v.split('|').map(swap).join('|') : v; if (nk !== k) { if (ok[nk] === undefined) ok[nk] = nv; delete ok[k]; } else ok[k] = nv; }
    }
    st[kind] = arr.filter(x => x.id !== dropId);
  }
  const KIND = { investments: 'Investimento', accounts: 'Conta', cards: 'Cartão', debts: 'Dívida', transactions: 'Lançamento' };
  const show = (kind, x) => kind === 'investments' ? `${x.name}${x.ticker ? ' (' + x.ticker + ')' : ''} — ${U.brl(invValue(x))}${x.prov === 'banco' ? ' · veio do banco' : ''}`
    : kind === 'accounts' ? `${x.name} — ${U.brl(x.balance)}${x.prov === 'banco' ? ' · veio do banco' : ''}`
    : kind === 'transactions' ? `${U.fmtDate(x.date)} · ${x.desc} — ${U.brl(x.amount)}` : x.name;

  /** Chave de um par (não muda com a ordem) e pares que você já disse que NÃO são repetidos. */
  const pairKey = g => [g.keep.id, g.drop.id].sort().join('+');
  const pending = (s = S()) => { const ok = (s.meta && s.meta.checksOk) || {}; return scan(s).filter(g => !ok['dups#' + pairKey(g)]); };
  const fix = list => {
    MF.app.mutate(`Duplicidades corrigidas (${list.length})`, st => { for (const g of list) if ((st[g.kind] || []).some(x => x.id === g.drop.id)) merge(st, g.kind, g.keep.id, g.drop.id); });
    UI.toast(`${list.length} repetido(s) corrigido(s). Se algo saiu errado, toque em Desfazer.`, 'ok', 8000); return list.length;
  };
  const notDup = g => MF.app.mutate(`Conferido: não são repetidos (${U.clean(g.keep.name || g.keep.desc || '', 60)})`, st => { st.meta.checksOk = { ...(st.meta.checksOk || {}), ['dups#' + pairKey(g)]: 'ok' }; });
  /** Confere um par só, lado a lado. */
  async function reviewOne(key) {
    const g = pending().find(x => pairKey(x) === key); if (!g) return 0;
    const line = (cls, t, x) => h('div', { class: 'dup-one ' + cls }, h('small', null, t), h('b', null, show(g.kind, x)), x.note ? h('small', null, x.note) : null);
    const tx = g.kind === 'transactions';
    const r = await UI.modal('São o mesmo item?', h('div', null, h('p', null, `${KIND[g.kind]}: ${g.why}.`), line('keep', 'Fica', g.keep), line('drop', tx ? 'Sai, se for repetido' : 'Junta no de cima e sai, se for repetido', g.drop),
      h('small', { class: 'muted' }, tx ? 'Duas compras ou dois pagamentos reais do mesmo valor não são repetidos.' : 'Ao juntar, lançamentos e vínculos do que sai passam para o que fica.')),
      [{ label: 'Agora não', value: false }, { label: 'São diferentes', value: 'diff' }, { label: tx ? 'É repetido: remover um' : 'É o mesmo: juntar', value: 'fix', cls: 'primary' }]);
    if (r === 'diff') { notDup(g); return 0; }
    return r === 'fix' ? fix([g]) : 0;
  }
  /** Junta à mão duas contas que são a mesma (botão em Fluxo de caixa → Contas). */
  async function joinAccount(a) {
    const s = S(), L = s.accounts.filter(x => x.id !== a.id && (x.holder === 'pj') === (a.holder === 'pj')); if (!L.length) return UI.alertBox('Não há outra conta para juntar', 'Só dá para juntar contas do mesmo titular: pessoal com pessoal, empresa com empresa.');
    let to = ''; const box = h('div', null, h('p', null, `"${a.name}" (${U.brl(a.balance)}) é a mesma conta que:`),
      UI.input('select', '', v => { to = v; }, { options: [['', 'Escolha a conta que fica…'], ...L.map(x => [x.id, `${x.name} — ${U.brl(x.balance)}`])], label: 'Conta que fica' }),
      h('p', { class: 'muted' }, `Os lançamentos e a ligação com o banco passam para a conta escolhida, e "${a.name}" sai da lista. Se errar, toque em Desfazer.`));
    if (!(await UI.modal('Juntar contas', box, [{ label: 'Cancelar', value: false }, { label: 'Juntar', value: true, cls: 'primary', validate: () => !!to || (UI.toast('Escolha a conta que fica.', 'info'), false) }]))) return 0;
    const n = fix([{ kind: 'accounts', keep: s.accounts.find(x => x.id === to), drop: a }]); MF.app.render(); return n;
  }
  /** Tela de revisão. Devolve quantos foram corrigidos. */
  async function review(opts = {}) {
    const list = pending().filter(g => !opts.only || opts.only.includes(g.kind));
    if (!list.length) { if (!opts.quiet) UI.alertBox('Nenhuma duplicidade encontrada', 'Procurei investimentos, contas, cartões, dívidas e lançamentos dos últimos 13 meses repetidos. Está tudo em ordem.'); return 0; }
    const sel = list.map(g => g.sure);
    const rows = list.map((g, i) => h('label', { class: 'dup-row' + (g.sure ? ' sure' : '') },
      (() => { const c = h('input', { type: 'checkbox' }); c.checked = g.sure; c.addEventListener('change', () => { sel[i] = c.checked; }); return c; })(),
      h('div', null, h('b', null, `${KIND[g.kind]}: ${g.why}${g.sure ? '' : ' (confira)'}`),
        h('div', { class: 'dup-pair' }, h('span', { class: 'keep' }, 'Fica: ', show(g.kind, g.keep)), h('span', { class: 'drop' }, g.kind === 'transactions' ? 'Sai (repetido): ' : 'Junta e sai: ', show(g.kind, g.drop))))));
    const ok = await UI.modal(`Possíveis repetidos (${list.length})`, h('div', null,
      h('p', null, 'Marque o que é de fato repetido. Ao juntar, tudo o que apontava para o item que sai (lançamentos, faturas, vínculos dos bancos) passa para o que fica. Os marcados já vêm com alta confiança; os "confira" ficam desmarcados.'),
      h('div', { class: 'dup-list' }, rows), h('small', { class: 'muted' }, 'Se errar, use Desfazer (seta curva no topo) logo em seguida.')),
      [{ label: 'Agora não', value: false }, { label: 'Corrigir os marcados', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return 0;
    const chosen = list.filter((_, i) => sel[i]); if (!chosen.length) return 0;
    fix(chosen); MF.app.render(); return chosen.length;
  }
  return { joinAccount, accRole, roleOf, scan, pending, pairKey, reviewOne, notDup, merge, review, ticker, treasury, year, invKey };
})();
