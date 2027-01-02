/* =====================================================================
 * SALDOS EM CONTAS — quanto há em cada conta e se os números fecham.
 * • Saldo × extrato: entre duas buscas no banco, a mudança do saldo tem de
 *   ser igual à soma dos lançamentos novos. Se não for, o app diz quanto falta.
 * • Rendas e dívidas × extrato: o salário caiu? As parcelas e faturas que
 *   venceram saíram da conta? Só avisa; nunca muda um número sozinho.
 * ===================================================================== */
MF.saldos = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn } = UI, S = () => MF.session.state, M = (d, f, o) => MF.app.mutate(d, f, o);
  const BACK = 10, near = (a, b, tol = 0.01) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * tol);
  const linkedIds = s => new Set(Object.values((s.bank || {}).links || {}).filter(v => String(v).startsWith('account:')).map(v => v.slice(8)));
  const sign = t => t.dir === 'saida' ? -t.amount : t.amount;
  /** Lançamentos da conta que mexem no saldo que o banco informa. Aplicação automática só entra quando o saldo não inclui a parte aplicada. */
  const moves = (s, a, from) => s.transactions.filter(t => t.accountId === a.id && !t.planned && t.method !== 'cartao' && t.date >= from && (!a.autoMode || !E.isAuto(t.desc)));
  const keyOf = t => `${t.date}|${t.dir[0]}|${U.r2(t.amount).toFixed(2)}`;
  const anchor = (s, a, at) => ({ at, v: a.balance, mode: a.autoMode || '', seen: moves(s, a, U.addDays(at.slice(0, 10), -BACK)).map(keyOf) });
  /** Compara o saldo com os lançamentos novos desde o ponto de partida. null = ainda não há duas leituras do banco. */
  function recon(s, a) {
    const r = a.recon; if (!r || !a.reconAt || a.reconAt === r.at || !U.isNum(a.balance)) return null; if (r.mode !== (a.autoMode || '')) return null;
    const left = new Map(); for (const k of r.seen) left.set(k, (left.get(k) || 0) + 1); let sum = 0, n = 0;
    for (const t of moves(s, a, U.addDays(r.at.slice(0, 10), -BACK))) { const k = keyOf(t), c = left.get(k) || 0; if (c) { left.set(k, c - 1); continue; } sum += sign(t); n++; }
    const change = U.r2(a.balance - r.v), diff = U.r2(change - sum); return { from: r.at, change, sum: U.r2(sum), n, diff, ok: Math.abs(diff) < 0.01, since: a.reconOff || null };
  }
  /** Depois de cada busca: guarda a leitura. Se fechou, este vira o novo ponto de partida; se não, o antigo fica até alguém resolver. */
  function record(d) {
    const s = S(); if (!s) return; const L = (s.bank || {}).links || {}, got = new Map(); for (const i of (d.items || [])) if (i.ok) for (const x of i.accounts || []) { const v = L[x.id] || ''; if (v.startsWith('account:') && U.isNum(x.balance) && Object.values(L).filter(y => y === v).length === 1) got.set(v.slice(8), x.updatedAt || i.lastUpdatedAt || d.fetchedAt || new Date().toISOString()); }
    if (!got.size) return;
    M('Extratos: saldos conferidos', st => { for (const [id, at] of got) { const a = st.accounts.find(x => x.id === id); if (!a || a.reconAt === at) continue; a.reconAt = at; if (!a.recon || a.recon.mode !== (a.autoMode || '')) { a.recon = anchor(st, a, at); delete a.reconOff; continue; } const r = recon(st, a); if (!r) continue; if (r.ok) { a.recon = anchor(st, a, at); delete a.reconOff; a.reconOk = at; } else if (!a.reconOff) a.reconOff = at; } }, { auto: true, noUndo: true });
  }
  /** Procura o motivo de uma diferença: um lançamento que já estava no extrato antes de mexer no saldo, ou que está no extrato e ainda não mexeu. */
  function why(s, a, r) {
    const eq = (t, v) => Math.abs(sign(t) - v) < 0.005, from = U.addDays(r.from.slice(0, 10), -BACK), L = moves(s, a, from), seen = new Set(a.recon.seen), old = L.filter(t => seen.has(keyOf(t)) && eq(t, r.diff) && t.date >= U.addDays(r.from.slice(0, 10), -3)), extra = L.filter(t => !seen.has(keyOf(t)) && eq(t, -r.diff));
    return old.length ? { k: 'antes', t: old[old.length - 1] } : extra.length ? { k: 'depois', t: extra[extra.length - 1] } : null;
  }
  /** Até R$ 100 a diferença se resolve sozinha. O saldo do banco é sempre o que vale. */
  const small = r => Math.abs(r.diff) <= 100;
  /** Diferença que durou: com motivo achado ou valor pequeno, o app segue pelo saldo do banco e guarda a explicação. Nenhum lançamento é criado. */
  function settleAuto(st) {
    let n = 0; for (const x of accounts(st)) { if (!lasting(x)) continue; const a = x.a, w = why(st, a, x.r); if (!w && !small(x.r)) continue; const name = w ? MF.smart.short(w.t) : ''; a.reconNote = { at: a.reconAt, diff: x.r.diff, text: w ? `Causa provável: ${name}, de ${U.fmtDate(w.t.date).slice(0, 5)}, entrou no extrato e no saldo em momentos diferentes.` : `O banco não mandou ${x.r.diff < 0 ? 'uma saída' : 'uma entrada'} de ${U.brl(Math.abs(x.r.diff))}.` }; a.recon = anchor(st, a, a.reconAt); a.reconOk = a.reconAt; delete a.reconOff; n++; }
    return n;
  }
  const settleNow = () => { const s = S(); if (s && settleAuto(U.clone(s))) M('Saldos: diferença explicada', st => { settleAuto(st); }, { auto: true, noUndo: true }); };
  const accept = id => M('Saldo conferido por você', st => { const a = st.accounts.find(x => x.id === id); if (!a) return; a.recon = anchor(st, a, a.reconAt); a.reconOk = a.reconAt; delete a.reconOff; });
  const item = (s, id) => { const src = Object.keys((s.bank || {}).links || {}).find(k => s.bank.links[k] === 'account:' + id); return src ? ((s.bank || {}).lastItems || []).find(i => (i.entries || []).some(e => e.id === src)) || null : null; };
  const stamp = t => /T/.test(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : U.fmtDate(t).slice(0, 5);
  /** Conta sem ligação, do mesmo banco e titular de outra que já vem do banco: pode ser a mesma, criada antes da conexão. */
  const twinOf = (s, a, link) => { if (link.has(a.id) || a.potOf || Math.abs(a.balance || 0) < 0.005) return null; const b = MF.statements.bankOf(a.name); return b ? s.accounts.find(x => x.id !== a.id && link.has(x.id) && !x.potOf && (x.holder || 'pf') === (a.holder || 'pf') && MF.statements.bankOf(x.name) === b) || null : null; };
  const LIMIT = /cheque|especial|dias sem juros|limite|rotativo|adiantamento/i;
  /** Limite que o banco diz estar em uso × saldo da conta. Com saldo positivo não há limite em uso: o banco só ainda não baixou o valor. */
  function limits(s = S()) {
    const b = s.bank || {}, L = b.links || {}, LL = b.loanLinks || {}, out = [];
    for (const i of b.lastItems || []) for (const e of i.entries || []) { if (e.kind !== 'loan' || !e.noInstallments || !U.isNum(e.value) || !(e.value > 0) || String(LL[e.id] || '').startsWith('debt:')) continue;
      const A = (i.entries || []).filter(x => x.kind === 'account' && String(L[x.id] || '').startsWith('account:')).map(x => s.accounts.find(a => a.id === L[x.id].slice(8))).filter(a => a && U.isNum(a.balance)), neg = A.filter(a => a.balance < -0.004), limit = LIMIT.test(e.name || '');
      out.push({ ...e, institution: i.institution, limit, accounts: A, state: !limit ? 'outra' : !A.length ? 'semconta' : neg.length ? 'usando' : 'coberto' }); }
    return out;
  }
  /** Situação de cada conta. */
  function accounts(s = S()) {
    const link = linkedIds(s), sh = E.accShare(s);
    return s.accounts.filter(a => a.holder !== 'outro' && U.isNum(a.balance)).map(a => { const it = item(s, a.id), auto = link.has(a.id), r = auto ? recon(s, a) : null, at = auto ? a.reconAt || (it && it.lastUpdatedAt) || a.balanceDate : a.balanceDate, old = at ? U.daysBetween(String(at).slice(0, 10), U.today()) : null;
      return { a, id: a.id, name: MF.smart.accNick(s, a.id) || a.name, balance: a.balance, mine: U.r2(a.balance * (E.isPJ(a) ? 1 : sh(a.id))), share: E.isPJ(a) ? 1 : sh(a.id), group: E.isPJ(a) ? 'pj' : a.kind === 'corretora' ? 'inv' : 'pf', auto, at, old, r, twin: twinOf(s, a, link), neg: a.balance < -0.004, stale: auto && old !== null && old > 2, last: a.reconOk || null }; });
  }
  /** Diferença que durou: o banco às vezes manda o saldo antes do lançamento, então uma leitura só não é problema. */
  const lasting = x => !!(x.r && !x.r.ok && Math.abs(x.r.diff) >= 1 && // centavos (rendimento, IOF, arredondamento) não pedem conferência
     x.r.since && x.a.reconAt && x.r.since !== x.a.reconAt && U.daysBetween(x.r.since.slice(0, 10), x.a.reconAt.slice(0, 10)) >= 1);

  /* ------------------------ rendas e dívidas do mês ------------------------ */
  function month(s = S(), today = U.today()) {
    const ym = U.ymOf(today), first = ym + '-01', off = E.offAccountIds(s), T = s.transactions.filter(t => !t.planned && t.method !== 'cartao' && t.accountId && !off.has(t.accountId) && t.date >= U.addDays(first, -12)), until = T.reduce((m, t) => t.date > m ? t.date : m, ''), out = []; if (!until) return { until: null, rows: out };
    const sal = E.salaryFor(s, ym), pay = sal.net ? U.dateOf(ym, sal.payDay) : null;
    if (sal.net && pay <= today) { const t = T.find(x => x.dir === 'entrada' && near(x.amount, sal.net, 0.005) && x.date >= U.addDays(pay, -12)); out.push(t ? { ok: true, n: 'Salário', v: sal.net, why: `caiu em ${U.fmtDate(t.date)}` } : until < pay ? { wait: true, n: 'Salário', v: sal.net, why: 'o extrato ainda não chegou até o dia do pagamento' } : { n: 'Salário', v: sal.net, why: `previsto para ${U.fmtDate(pay)}, e não achei esse valor no extrato`, go: ['rendas', { rendasTab: 'holerite' }] }); }
    const hand = E.medEntriesOf(s, ym).filter(e => e.status === 'recebido' && !e.importId && e.prov !== 'banco' && e.prov !== 'doc' && !s.transactions.some(t => t.medEntryId === e.id) && !T.some(t => t.dir === 'entrada' && near(t.amount, e.gross) && Math.abs(U.daysBetween(t.date, e.date)) <= 3));
    if (hand.length) out.push({ info: true, n: MF.w`Medicina: ${hand.length} recebimento(s) sem depósito no extrato`, v: U.sum(hand, e => e.gross), why: 'normal se foi em dinheiro ou numa conta que não está ligada ao app', go: ['rendas', { rendasTab: 'medicina' }] });
    const used = new Set(), nx = U.addM(ym, 1), gone = new Set(), back = L0 => (L0 || []).map(x => { if (!x.nextDue || U.ymOf(x.nextDue) !== nx) return x; gone.add(x.id); return { ...x, nextDue: first }; }), // a próxima já é a do mês que vem: a deste mês só aparece se o pagamento for achado
      L = E.liquidity({ ...s, debts: back(s.debts), consortia: back(s.consortia), paidMarks: {} }, first, U.daysBetween(first, today) + 1).events.filter(e => /^(debt|cons|card):/.test(e.key) && e.date <= today);
    for (const e of L) { const v = -e.amount, card = e.key.startsWith('card:'), d = e.key.startsWith('debt:') && s.debts.find(x => e.key.startsWith('debt:' + x.id + ':')), vals = [v, d && d.payment].filter(U.isNum), whole = d && s.debts.find(x => x.id === d.id); if (whole && U.isNum(whole.myPct) && whole.myPct > 0) vals.push(v / (whole.myPct / 100));
      const t = T.find(x => !used.has(x.id) && x.dir === 'saida' && vals.some(y => near(x.amount, y, card ? 0.001 : 0.02)) && Math.abs(U.daysBetween(x.date, e.date)) <= 12 && (!card || x.kind === 'pagamento_fatura' || x.kind === 'despesa'));
      if (t) { used.add(t.id); out.push({ ok: true, n: e.label, v, why: `pago em ${U.fmtDate(t.date)}` }); } else if (s.paidMarks[e.key]) out.push({ ok: true, n: e.label, v, why: 'você marcou como pago' });
      else if (gone.has(e.key.split(':')[1])) continue;
      else if (until < e.date) out.push({ wait: true, n: e.label, v, why: `venceu em ${U.fmtDate(e.date)}; o extrato ainda não chegou até esse dia` }); else out.push({ n: e.label, v, key: e.key, why: `venceu em ${U.fmtDate(e.date)}, e não achei o pagamento no extrato` }); }
    for (const v of s.cardInvoices.filter(x => x.status === 'paga' && x.paidTx && x.dueDate >= first && x.dueDate <= today)) { const c = s.cards.find(x => x.id === v.cardId), t = s.transactions.find(x => x.id === v.paidTx); if (t && !used.has(t.id)) out.push({ ok: true, n: `Fatura ${c ? c.name : 'do cartão'}`, v: v.amount, why: `paga em ${U.fmtDate(t.date)}` }); }
    return { until, rows: out };
  }
  function status(s = S()) { const A = accounts(s), R = month(s); return { A, R, neg: A.filter(x => x.neg), off: A.filter(lasting), miss: R.rows.filter(x => !x.ok && !x.wait && !x.info), twins: A.filter(x => x.twin) }; }

  /* ------------------------------- telas ------------------------------- */
  /** Os três saldos: tudo o que existe nas contas, só o que vem do banco conectado e o que sobra depois das contas a pagar. */
  function three(s = S()) {
    const A = accounts(s).filter(x => x.share > 0), sum = L => U.r2(U.sum(L, x => x.mine)), on = A.filter(x => x.auto), off = A.filter(x => !x.auto), old = L => L.map(x => String(x.at || '')).filter(Boolean).sort()[0] || null;
    return { all: sum(A), on: sum(on), nOn: on.length, nOff: off.length, n: A.length, pj: sum(A.filter(x => x.group === 'pj')), atOn: old(on), atOff: old(off.filter(x => Math.abs(x.balance) > 0.004)), free: E.freeNow(s) };
  }
  function hero(s) {
    const t = three(s), f = t.free, d = U.fmtDate(f.salary || f.until).slice(0, 5), short = f.free < -0.004;
    const line = (k, label, v, sub, act) => h('button', { type: 'button', class: 'bal-r', 'data-bal': k, on: { click: act } }, h('span', null, h('b', null, label), h('small', null, sub)), h('b', { class: 'bal-v' }, U.brl(v)));
    return h('div', { class: 'kpi hero bal' }, h('button', { type: 'button', class: 'bal-top', 'data-bal': 'todas', 'aria-label': `Em todas as contas: ${U.brl(t.all)}. Ver cada conta`, on: { click: () => box() } }, h('span', { class: 'kpi-l' }, 'Em todas as contas'), h('span', { class: 'kpi-v' + (t.all < 0 ? ' neg' : '') }, U.brl(t.all)),
      h('span', { class: 'kpi-s' }, [t.nOff ? 'bancos conectados e últimos extratos enviados' : `${t.n} ${t.n === 1 ? 'conta' : 'contas'}`, Math.abs(t.pj) > 0.004 ? `inclui ${U.brl(t.pj)} da empresa` : ''].filter(Boolean).join('; '))),
      h('div', { class: 'bal-l' }, t.nOn && t.nOff ? line('conectados', 'Só nos bancos conectados', t.on, t.atOn ? `atualizado em ${stamp(t.atOn)}` : 'atualizado pelo banco', () => box()) : null,
        line('livre', 'Livre agora', f.free, (short ? `faltam para cobrir tudo o que vence ${f.salary ? 'até o salário de' : 'até'} ${d}` : `sobra depois do que vence ${f.salary ? 'até o salário de' : 'até'} ${d}`) + (f.wait > 0.5 ? `, sem contar ${U.brl(f.wait)} que ainda deve entrar` : ''), () => MF.money.freeBox())),
      btn('Importar documento ou print', () => MF.statements.open(), 'sm', 'upload'));
  }
  function kpiCard(s, B, noTotal) {
    const z = status(s), warn = z.off.length + z.miss.length + z.twins.length, ats = z.A.filter(x => x.auto && x.at).map(x => String(x.at)).sort(), sub = [z.neg.length ? `${z.neg.length} negativa(s): ${z.neg.map(x => x.name).slice(0, 2).join(', ')}` : '', warn ? `${warn} ponto(s) para conferir` : '', ats.length ? `${z.A.length} conta(s), dados de ${stamp(ats[0])}` : `${z.A.length} conta(s)`, B.pjCash && !B.pjIncluded ? `empresa ${U.brlShort(B.pjCash)} (à parte)` : ''].filter(Boolean).join(' · ');
    if (noTotal) return UI.kpi('Contas e bancos', warn ? (warn === 1 ? '1 a conferir' : `${warn} a conferir`) : z.neg.length ? `${z.neg.length} negativa(s)` : 'Tudo certo', { on: () => box(), goLabel: 'o saldo de cada conta', tone: z.neg.length ? 'red' : warn ? 'amber' : 'green', sub: [z.neg.length ? `negativa: ${z.neg.map(x => x.name).slice(0, 2).join(', ')}` : '', ats.length ? `${z.A.length} conta(s), dados de ${stamp(ats[0])}` : `${z.A.length} conta(s)`].filter(Boolean).join('; ') });
    return UI.kpi('Saldos em contas', U.brl(B.cash), { on: () => box(), goLabel: 'o saldo de cada conta', tone: z.neg.length ? 'red' : warn ? 'amber' : 'blue', sub });
  }
  const mark = (k, t) => h('small', { class: 'sd-m ' + k }, UI.icon(k === 'ok' ? 'check' : k === 'bad' ? 'alert' : 'info', 14), h('span', null, t));
  function accLine(s, x, redraw, close) {
    const r = x.r, lim = limits(s), notes = [], acts = [], see = () => { const from = r ? r.from.slice(0, 10) : U.today(); close(() => MF.app.goTo('despesas', { ids: moves(s, x.a, from).map(t => t.id), ui: { despTab: 'lanc', txMonth: U.ymNow() }, label: x.name, hint: 'Confira se falta algum lançamento desta conta ou se há um repetido.' })); };
    for (const l of lim.filter(l => l.accounts.some(a => a.id === x.id))) { if (l.state === 'usando' && x.neg) notes.push(mark('bad', `O banco informa ${U.brl(l.value)} de limite em uso (${l.name})`)); else if (l.state === 'coberto') notes.push(mark('ok', `Limite já coberto. O banco ainda lista ${U.brl(l.value)} em "${l.name}", mas o saldo está positivo`)); }
    if (x.a.potOf && x.a.parts && x.a.parts.length) { const rest = U.r2(x.balance - U.sum(x.a.parts, p => p.v || 0)); notes.push(h('ul', { class: 'pot-s' }, ...x.a.parts.map(p => h('li', null, h('span', null, p.name), h('b', null, U.brl(p.v)))), Math.abs(rest) > 0.004 ? h('li', { class: 'muted' }, h('span', null, 'Sem destino'), h('b', null, U.brl(rest))) : null)); }
    if (x.a.potOf) { const m = s.accounts.find(a => a.id === x.a.potOf); if (m) acts.push(btn('Separar por destino', () => close(() => MF.pj.askPot(m)), 'sm')); }
    if (x.neg) notes.push(mark('bad', 'Conta negativa'));
    if (x.twin) { notes.push(mark('bad', `Não está ligada ao banco, e ${MF.smart.accNick(s, x.twin.id)} está. Pode ser a mesma conta somada duas vezes.`)); acts.push(btn('Conferir se é repetida', () => close(() => MF.dups.joinAccount(x.a)), 'sm')); }
    if (x.auto) { if (x.stale) notes.push(mark('info', `O banco não manda dados novos há ${x.old} dias`));
      if (r && !r.ok) { const f = Math.abs(r.diff); notes.push(lasting(x) ? mark('bad', `O banco não mandou todos os lançamentos desde ${stamp(r.from)}: ${r.diff > 0 ? 'faltam entradas' : 'faltam saídas'} de ${U.brl(f)}. O saldo acima está certo, porque vem do banco. Se quiser completar, importe o extrato ou um print desse período.`) : mark('info', f < 1 ? `Diferença de ${U.brl(f)}, provavelmente rendimento ou arredondamento do banco` : `Diferença de ${U.brl(f)}. O banco pode ainda não ter enviado o lançamento; confiro de novo na próxima busca.`)); if (lasting(x)) acts.push(btn('Importar extrato', () => close(() => MF.statements.open()), 'sm')); if (r.n) acts.push(btn('Ver lançamentos', see, 'sm ghost')); acts.push(btn('Seguir pelo saldo do banco', () => { accept(x.id); redraw(); }, 'sm ghost')); }
      else if (r || x.last) notes.push(x.a.reconNote && x.a.reconNote.at === x.a.reconOk ? mark('ok', `Conferido em ${stamp(x.last)}. ${x.a.reconNote.text} O app seguiu pelo saldo do banco. Você não precisa fazer nada.`) : mark('ok', `Saldo e extrato fecham${x.last ? `, conferido em ${stamp(x.last)}` : ''}`)); else notes.push(mark('info', x.a.recon ? 'Primeira leitura feita. A conferência começa na próxima busca' : 'A conferência começa na próxima busca nos bancos')); }
    else notes.push(mark('info', x.a.potOf ? 'Valor informado por você ou pelo extrato' : 'Sem ligação com o banco: saldo digitado ou do último extrato'));
    return h('li', null, h('div', { class: 'sd-t' }, h('div', null, h('b', null, x.name), h('small', { class: 'muted' }, [x.at ? `${x.auto ? 'banco' : 'saldo'} de ${stamp(String(x.at))}` : 'sem data', x.share < 1 ? `sua parte: ${U.brl(x.mine)}` : ''].filter(Boolean).join(' · '))), h('span', { class: 'sd-v' + (x.neg ? ' neg' : '') }, U.brl(x.balance))), ...notes, acts.length ? h('div', { class: 'btns' }, acts) : null);
  }
  async function box() {
    const el = h('div', { class: 'sd' }); let done = () => { }, nav = null;
    const close = f => { nav = f; done(); }, // sai da janela primeiro e só depois abre a outra tela
      draw = () => { const s = S(), z = status(s), B = E.balances(s), sec = (g, t) => { const L = z.A.filter(x => x.group === g).sort((a, b) => a.balance < 0 !== b.balance < 0 ? (a.balance < 0 ? -1 : 1) : b.balance - a.balance); return L.length ? [h('h4', null, t), h('ul', { class: 'sd-l' }, L.map(x => accLine(s, x, draw, close)))] : []; };
      const R = z.R.rows, line = x => h('li', null, h('div', { class: 'sd-t' }, h('div', null, h('b', null, x.n)), h('span', { class: 'sd-v' }, U.brl(x.v))), mark(x.ok ? 'ok' : x.wait || x.info ? 'info' : 'bad', x.why), x.key || x.go ? h('div', { class: 'btns' }, x.key ? btn('Já paguei', () => { M('Marcado como pago: ' + x.n, st => { st.paidMarks[x.key] = U.today(); }); draw(); }, 'sm') : null, x.go ? btn('Abrir', () => close(() => { Object.assign(MF.uiState, x.go[1]); MF.app.go(x.go[0]); }), 'sm ghost') : null) : null);
      UI.clear(el); el.append(h('div', { class: 'sd-sum' }, h('span', { class: 'muted' }, 'Total nas suas contas'), h('b', { class: B.cash < 0 ? 'neg' : '' }, U.brl(B.cash)), h('span', { class: z.neg.length ? 'neg' : 'muted' }, z.neg.length ? `${z.neg.length} conta(s) negativa(s)` : 'Nenhuma conta negativa')),
        ...sec('pf', 'Contas pessoais'), ...sec('inv', 'Corretoras'), ...sec('pj', B.pjIncluded ? 'Contas da empresa' : 'Contas da empresa (à parte do total)'),
        h('h4', null, 'Rendas e dívidas deste mês'), ...(R.length ? [h('p', { class: 'muted' }, `Comparei com os extratos até ${U.fmtDate(z.R.until)}.`), h('ul', { class: 'sd-l' }, R.slice().sort((a, b) => (a.ok ? 2 : a.wait || a.info ? 1 : 0) - (b.ok ? 2 : b.wait || b.info ? 1 : 0)).map(line))] : [h('p', { class: 'muted' }, z.R.until ? 'Nada venceu até hoje neste mês.' : 'Ainda não há extrato para comparar.')]),
        h('div', { class: 'btns' }, MF.server.paired() ? btn('Buscar nos bancos agora', () => close(() => MF.bank.syncNow(true)), 'sm primary', 'refresh') : null, btn('Editar contas', () => close(() => MF.app.goTo('liquidez', { anchor: 'contas' })), 'sm ghost', 'edit'))); };
    draw(); const wait = UI.modal('Saldos em contas', el, [{ label: 'Fechar', value: true, cls: 'primary' }]); done = () => { const m = el.closest('.modal'), b = m && m.querySelector('footer button:last-child'); if (b) b.click(); }; await wait; if (nav) nav(); else MF.app.render();
  }
  return { why, settleAuto, settleNow, three, hero, limits, recon, record, accept, accounts, month, status, lasting, kpiCard, box };
})();
