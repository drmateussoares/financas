/* =====================================================================
 * O MESMO EXTRATO DUAS VEZES — por exemplo, a conta da empresa criada de
 * novo, ou o PDF e a planilha do mesmo mês. Compara importações inteiras
 * (não um lançamento solto): dois pagamentos reais iguais continuam dois.
 * Com certeza, corrige sozinho (com cópia de segurança). Sem certeza, pergunta.
 * Guarda também que período de cada conta já foi trazido: um extrato que
 * começa antes do fim do anterior só acrescenta os dias novos.
 * ===================================================================== */
MF.same = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI, S = () => MF.session.state;
  const bankOf = a => a ? MF.pj.bankName(a) : null, eq = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.005, day = (a, b) => Math.abs(U.daysBetween(a, b));
  const realId = t => !!t.extId && !t.extId.includes('|');
  /** Pares um a um: primeiro o mesmo dia, depois um dia de diferença. */
  function match(A, B, sameAcc) {
    const used = new Set(), out = [], left = new Set(B);
    const pass = f => { for (const b of [...left]) { const a = A.find(x => !used.has(x) && x.dir === b.dir && eq(x.amount, b.amount) && E.isAuto(x.desc) === E.isAuto(b.desc) && !(sameAcc && realId(x) && realId(b) && x.extId !== b.extId) && (x.extId && x.extId === b.extId || !MF.smart.distinct(x, b)) && f(x, b)); if (a) { used.add(a); left.delete(b); out.push({ keep: a, drop: b }); } } };
    pass((x, b) => x.extId && x.extId === b.extId); pass((x, b) => x.date === b.date); pass((x, b) => day(x.date, b.date) <= 1); return out;
  }
  /** Períodos já trazidos, um por importação: [{ from, to }]. */
  function periods(list, imports = []) {
    const by = new Map(); for (const t of list) if (t.importId && !t.importId.startsWith('imp-foto-') && t.date && !t.planned) { const p = by.get(t.importId); if (!p) by.set(t.importId, { from: t.date, to: t.date }); else { if (t.date < p.from) p.from = t.date; if (t.date > p.to) p.to = t.date; } }
    for (const m of imports) { const p = by.get(m.id); if (p && m.from && m.to) { if (m.from < p.from) p.from = m.from; if (m.to > p.to) p.to = m.to; } } return [...by.values()].sort((a, b) => a.from < b.from ? -1 : 1);
  }
  /** Períodos emendados: 10/12 a 10/01 e 01/01 a 01/02 viram 10/12 a 01/02. */
  const cover = L => { const out = []; for (const p of L) { const u = out[out.length - 1]; if (u && p.from <= U.addDays(u.to, 1)) { if (p.to > u.to) u.to = p.to; } else out.push({ ...p }); } return out; };
  const coverOf = (s, ids) => cover(periods(s.transactions.filter(t => ids.has(t.accountId) && t.method !== 'cartao'), (s.imports || [])));
  /** Dentro de um período já trazido (as pontas não: o extrato pode ter sido tirado no meio do dia). */
  const inside = list => { const L = periods(list); return d => L.some(p => p.from < d && d < p.to); };
  /** O que este extrato repete e o que falta entre ele e os anteriores, em uma frase. */
  function overlapText(s, ids, from, to, dup, nw) {
    const C = coverOf(s, ids); if (!C.length) return null; const f = U.fmtDate, O = C.map(p => ({ from: p.from > from ? p.from : from, to: p.to < to ? p.to : to })).filter(p => p.from <= p.to), out = [];
    if (O.length) out.push(`De ${O.map(p => p.from === p.to ? f(p.from) : `${f(p.from)} a ${f(p.to)}`).join(' e de ')} eu já tinha os lançamentos: reconheci ${dup} e não repeti.${nw ? (nw === 1 ? ' Entra só o que é novo.' : ` Entram só os ${nw} novos.`) : ' Não há nada novo.'}`);
    const before = C.filter(p => p.to < from).pop(), after = C.find(p => p.from > to);
    const gap = (a, b) => U.daysBetween(a, b) > 5 ? `Pode faltar o extrato de ${f(U.addDays(a, 1))} a ${f(U.addDays(b, -1))}.` : null; if (!O.length) for (const g of [before && gap(before.to, from), after && gap(to, after.from)]) if (g) out.push(g);
    return out.length ? out.join(' ') : null;
  }
  const key = g => 'same#' + g.a + '+' + g.b;
  function find(s = S()) {
    const by = new Map(), acc = new Map(s.accounts.map(a => [a.id, a])), med = new Map(s.medEntries.map(e => [e.id, e])), ok = (s.meta && s.meta.checksOk) || {}, out = [], gone = new Set();
    for (const t of s.transactions) if (t.importId && !t.planned && t.method !== 'cartao' && t.date && t.dir) { if (!by.has(t.importId)) by.set(t.importId, []); by.get(t.importId).push(t); }
    const G = [...by].map(([id, list]) => { const d = list.map(t => t.date).sort(); return { id, list, from: d[0], to: d[d.length - 1], acc: list[0].accountId || null, A: acc.get(list[0].accountId) || null }; });
    for (let j = 1; j < G.length; j++) for (let i = 0; i < j; i++) {
      const a = G[i], b = G[j]; if (gone.has(a.id) || a.from > U.addDays(b.to, 1) || b.from > U.addDays(a.to, 1)) continue;
      const ba = bankOf(a.A), bb = bankOf(b.A); if (a.A && b.A && a.acc !== b.acc && (!ba || ba !== bb || (a.A.holder === 'pj') !== (b.A.holder === 'pj') || a.A.otherAcc || b.A.otherAcc)) continue;
      const lo = U.addDays(a.from > b.from ? a.from : b.from, -1), hi = U.addDays(a.to < b.to ? a.to : b.to, 1), inn = L => L.filter(t => t.dir === 'entrada' && t.date >= lo && t.date <= hi).length;
      const P = match(a.list, b.list, a.acc === b.acc), n = P.filter(x => x.drop.dir === 'entrada').length, min = Math.min(inn(a.list), inn(b.list)); if (n < 2 || n / min < 0.6) continue;
      const g = { a: a.id, b: b.id, pairs: P, accKeep: a.A, accDrop: b.A && b.acc !== a.acc ? b.A : null }; if (ok[key(g)]) continue;
      g.med = P.filter(x => x.drop.medEntryId && x.drop.medEntryId !== x.keep.medEntryId && med.has(x.drop.medEntryId)).map(x => med.get(x.drop.medEntryId)); g.total = U.r2(U.sum(g.med, e => e.gross));
      // certeza: 4 ou mais valores/dias diferentes coincidem entre os dois extratos, ou o trecho em comum é praticamente o mesmo
      g.sure = new Set(P.map(x => x.drop.date + '|' + x.drop.dir + '|' + x.drop.amount)).size >= 4 || (n >= 3 && n / min >= 0.8); g.undone = !!((s.meta || {}).sameDone || {})[key(g)]; out.push(g); gone.add(b.id);
    }
    return out;
  }
  const edited = e => !!(e && (e.flagOk || e.split || U.isNum(e.myPct) || (e.type && e.type !== 'consulta' && e.type !== MF.engine.baseType(MF.session.state))));
  function fix(st, g) {
    const drop = new Set(g.pairs.map(x => x.drop.id)), meds = new Set();
    for (const { keep, drop: d } of g.pairs) { if (!d.medEntryId || d.medEntryId === keep.medEntryId) continue; const de = st.medEntries.find(e => e.id === d.medEntryId), ke = st.medEntries.find(e => e.id === keep.medEntryId); if (!de) continue; meds.add(de.id);
      if (ke && edited(de) && !edited(ke)) for (const k of ['type', 'split', 'myPct', 'flagOk', 'source']) if (de[k] !== undefined) ke[k] = de[k]; } // o que você ajustou na cópia não se perde
    st.transactions = st.transactions.filter(t => !drop.has(t.id)); const still = new Set(st.transactions.map(t => t.medEntryId).filter(Boolean)); st.medEntries = st.medEntries.filter(e => !meds.has(e.id) || still.has(e.id));
    const k = g.accKeep && st.accounts.find(a => a.id === g.accKeep.id), x = g.accDrop && st.accounts.find(a => a.id === g.accDrop.id);
    if (k && x) { // era a mesma conta criada de novo: fica uma, com o saldo mais recente
      if (String(x.balanceDate || '') > String(k.balanceDate || '')) { k.balance = x.balance; k.balanceDate = x.balanceDate; if (x.prov) k.prov = x.prov; }
      if (x.stmtUntil && !(k.stmtUntil >= x.stmtUntil)) k.stmtUntil = x.stmtUntil; if (x.stmtKeys) k.stmtKeys = [...new Set([...(k.stmtKeys || []), ...x.stmtKeys])];
      const hasPot = st.accounts.some(a => a.potOf === k.id); for (const p of st.accounts) if (p.potOf === x.id) { if (hasPot) p.potDrop = true; else p.potOf = k.id; } st.accounts = st.accounts.filter(a => !a.potDrop);
      MF.dups.merge(st, 'accounts', k.id, x.id);
    }
  }
  const label = g => (g.accKeep || g.accDrop || {}).name || 'sua conta';
  async function review(g = find()[0]) {
    if (!g) return UI.alertBox('Nenhum extrato repetido', 'Não encontrei o mesmo extrato importado duas vezes.');
    const r = await UI.modal('O mesmo extrato entrou duas vezes?', h('div', null,
      h('p', null, `Encontrei ${g.pairs.length} lançamento(s) de ${label(g)} que já estavam no app, com o mesmo valor e a mesma data (ou um dia de diferença).`),
      g.med.length ? h('p', null, h('b', null, MF.w`${g.med.length} recebimento(s) contados em dobro em Medicina: ${U.brl(g.total)}.`)) : null,
      h('p', { class: 'muted' }, `Ao corrigir, fica uma cópia só de cada um.${g.accDrop ? ` As contas "${g.accKeep ? g.accKeep.name : 'anterior'}" e "${g.accDrop.name}" viram uma.` : ''} O que você já tinha ajustado é mantido, e dá para desfazer.`),
      UI.table({ rows: g.pairs.map((x, i) => ({ id: 'p' + i, ...x })), compact: true, stack: true, search: false, columns: [{ key: 'd1', label: 'Fica', fmt: x => U.fmtDate(x.keep.date) + ' · ' + x.keep.desc }, { key: 'd2', label: 'Sai (repetido)', fmt: x => U.fmtDate(x.drop.date) + ' · ' + x.drop.desc }, { key: 'v', label: 'Valor', fmt: x => U.brl(x.drop.amount) }] })),
      [{ label: 'Agora não', value: false }, { label: 'São diferentes', value: 'diff' }, { label: 'Tirar os repetidos', value: 'fix', cls: 'primary' }], { wide: true });
    if (r === 'diff') return MF.app.mutate('Conferido: extratos diferentes', st => { st.meta.checksOk = { ...(st.meta.checksOk || {}), [key(g)]: 'ok' }; });
    if (r !== 'fix') return;
    await MF.session.snapshot('Antes de tirar o extrato repetido'); MF.app.mutate(`Extrato repetido corrigido (${g.pairs.length})`, st => fix(st, g));
    UI.toast(`Pronto: ${g.pairs.length} repetido(s) a menos${g.med.length ? `, ${U.brl(g.total)} fora da soma` : ''}. Se algo saiu errado, toque em Desfazer.`, 'ok', 9000);
  }
  /** Tira sozinho o que com certeza entrou duas vezes. Se você desfizer, não insiste: passa a perguntar. */
  async function auto() {
    let n = 0, total = 0, med = 0, name = ''; for (let i = 0; i < 24 && S(); i++) {
      const g = find().find(x => x.sure && !x.undone); if (!g) break; if (!n) { await MF.session.snapshot('Antes de tirar lançamentos repetidos de extratos'); if (!S()) return 0; }
      const k = key(g); MF.app.mutate('Extratos: marca de conferência', st => { st.meta.sameDone = { ...(st.meta.sameDone || {}), [k]: 1 }; }, { auto: true, noAudit: true, noUndo: true, noRender: true });
      MF.app.mutate(`Extratos: ${g.pairs.length} lançamento(s) repetido(s) retirados`, st => fix(st, g), { auto: true }); n += g.pairs.length; total += g.total; med += g.med.length; name = name || label(g);
    }
    if (n) UI.toast(MF.w`O extrato de ${name} tinha ${n} lançamento(s) que já estavam no app. Tirei os repetidos${med ? `: ${U.brl(total)} a menos nas entradas` : ''}. Há uma cópia de segurança e dá para desfazer.`, 'ok', 14000); return n;
  }
  const banner = s => { const L = find(s); return L.length ? h('div', { class: 'banner warn', 'data-anchor': 'mesmo-extrato' }, UI.icon('alert', 18), h('span', null, MF.w`O mesmo extrato de ${label(L[0])} parece ter entrado duas vezes: ${L[0].med.length} recebimento(s) em dobro (${U.brl(L[0].total)}).`), UI.btn('Conferir e corrigir', () => review(L[0]), 'sm primary')) : null; };
  return { find, fix, review, banner, auto, periods, cover, coverOf, inside, overlapText };
})();
