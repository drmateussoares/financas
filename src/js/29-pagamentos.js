/* =====================================================================
 * PAGAMENTOS DO MÊS — "Paguei": o app procura no extrato o Pix, boleto,
 * débito ou transferência e liga à conta fixa, parcela ou fatura.
 * paidMarks[chave] = dia do pagamento (já existia: tira da Liquidez e do Livre agora).
 * payLinks[chave] = { tx: [lançamentos], v, by: 'voce'|'app', act?, adv? } — o que foi ligado e como desfazer.
 * payNo[chave] = lançamentos que a pessoa disse que não são daquela conta.
 * Chaves: exp:<id>:<mês>, debt:<id>:<mês>, cons:<id>:<mês>, card:<id>:<mês>.
 * ===================================================================== */
MF.pay = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h, btn } = UI, S = () => MF.session.state, M = (...a) => MF.app.mutate(...a);
  const ARR = { exp: 'expenses', debt: 'debts', cons: 'consortia', card: 'cards' }, split = k => { const m = /^(exp|debt|cons|card):(.+):(\d{4}-\d{2})$/.exec(k); return m ? { type: m[1], id: m[2], ym: m[3] } : null; };
  const link = (s, k) => (s.payLinks || {})[k] || null, near = (a, b, p) => b > 0 && Math.abs(a - b) <= Math.max(0.011, b * p);
  const STOP = /^(pagamento|pagamentos|despesa|despesas|conta|contas|custo|custos|mensal|mensais|parcela|parcelas|emprestimo|financiamento|credito|banco|fixa|fixo|gastos?|valor|inclui|outros?|servicos?|compra|transferencia|enviado|cartao)$/;
  const words = t => [...new Set(U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !STOP.test(w) && !/^\d+$/.test(w)))];
  /** Guia ou boleto aparece no extrato com o nome de quem recebe, não com o nome da conta. */
  const HINT = [[/\biss(qn)?\b/, /\biss(qn)?\b|prefeitura|municip|\bdar\b|\bgdf\b|sefaz|fazenda|dist(rito)? federal/], [/darf|\bpis\b|cofins|irpj|csll|\binss\b/, /\bdarf\b|receita federal|\brfb\b|tributos? federa/], [/\bcbs\b/, /\bcbs\b|\bdarf\b|receita federal|\brfb\b|tributos? federa/], [/^das\b|\bdas$|simples nacional/, /\bdas\b|simples nacional|receita federal/], [/esocial|\bfgts\b|(encargo|guia|inss|boleto|imposto|recolhimento).*(empregad|domestic)|(empregad|domestic).*(encargo|guia|inss|boleto|imposto)/, /esocial|\bdae\b/], [/contador|contab/, /contab|contador/]];
  /** Tudo o que há para pagar no mês, com a situação de cada um. */
  function items(s, ym) {
    const out = [], today = U.today(), nx = U.addM(ym, 1), add = (type, x, v, day, o = {}) => { const key = `${type}:${x.id}:${ym}`, l = link(s, key), at = s.paidMarks[key], due = type === 'exp' ? E.dueOf(x, ym) : day ? U.dateOf(ym, day) : null, done = !!at || !!o.done;
      out.push({ key, type, id: x.id, ym, name: x.name, v: U.r2(v), due, x, l, at: typeof at === 'string' ? at : null, done, state: done ? 'paga' : due && due < today ? 'vencida' : 'aberta', ...o }); };
    const EX = E.expensesFor(s, ym); for (const i of [...EX.items, ...EX.taxes]) add('exp', i.e, i.gross, i.e.dueDay, { alt: i.partner > 0 ? U.r2(i.net) : null, variable: !!i.e.variable, ...(i.parts ? { parts: i.parts, fixed: i.fixed, rest: i.rest } : {}) });
    const mine = new Map(E.myDebts(s).map(d => [d.id, d]));
    for (const d of s.debts) { if (d.payroll || d.thirdParty || d.active === false || !(d.payment > 0)) continue; const k = `debt:${d.id}:${ym}`, on = E.debtActive(d, ym), next = d.nextDue && U.ymOf(d.nextDue) === nx; if (!on && !s.paidMarks[k] && !next) continue; const m = mine.get(d.id) || d;
      add('debt', d, m.payment, d.dueDay || (d.nextDue && Number(d.nextDue.slice(8, 10))), { alt: m.payment !== d.payment ? d.payment : null, done: !on && next }); }
    for (const i of E.consortiaFor(s, ym).items) { const c = i.c, k = `cons:${c.id}:${ym}`; add('cons', s.consortia.find(y => y.id === c.id) || c, i.amount, c.dueDay || (c.nextDue && Number(c.nextDue.slice(8, 10))), { done: !s.paidMarks[k] && !!c.nextDue && U.ymOf(c.nextDue) === nx }); }
    for (const c of s.cards) { if (c.holder === 'pj' || c.holder === 'outro') continue; const m = E.cardMonth(s, c, ym); if (!(m.amount > 0)) continue; const inv = m.invoice; add('card', { ...c, name: `Fatura ${c.name}` }, m.amount, inv && inv.dueDate ? null : c.dueDay, { inv, done: !!m.paid, ...(inv && inv.dueDate ? { due: inv.dueDate, state: m.paid || s.paidMarks[`card:${c.id}:${ym}`] ? 'paga' : inv.dueDate < today ? 'vencida' : 'aberta' } : {}) }); }
    return out.sort((a, b) => (a.done - b.done) || String(a.due || '9').localeCompare(String(b.due || '9')) || b.v - a.v);
  }
  /** Quem emite o boleto, guardado quando ele é lido: o banco mostra esse nome no pagamento. Exige nome e sobrenome. */
  const issued = (x, n) => { const w = U.norm(x.issuer || '').split(/[^a-z]+/).filter(k => k.length > 2 && !/^(ltda|eireli|epp|das|dos)$/.test(k)); return w.length >= 2 && w.slice(0, 2).every(k => n.includes(k)); };
  const taken = (s, but) => { const u = new Set(); for (const [k, l] of Object.entries(s.payLinks || {})) if (k !== but) for (const id of l.tx || []) u.add(id); return u; };
  /** Saídas que podem ser o pagamento, da mais provável para a menos provável. */
  function candidates(s, it, all) {
    const used = taken(s, it.key), no = new Set((s.payNo || {})[it.key] || []), from = it.due ? U.addDays(it.due, -20) : U.addDays(U.dateOf(it.ym, 1), -5), to = it.due ? U.addDays(it.due, 25) : U.addDays(U.dateOf(it.ym, 31), 10), W = words(it.x.name), hint = it.type === 'exp' ? HINT.filter(([a]) => a.test(U.norm(it.x.name))).map(x => x[1]) : [], L = [];
    for (const t of s.transactions) {
      if (t.dir !== 'saida' || t.planned || used.has(t.id) || t.date < from || t.date > to || E.isAuto(t.desc)) continue;
      if (it.type === 'card' ? t.kind !== 'pagamento_fatura' : /^(pagamento_fatura|investimento|lucro|estorno|neutro)$/.test(t.kind || '')) continue;
      const own = t.kind === 'transferencia', n = U.norm(`${t.desc || ''} ${t.nick || ''}`), pk = MF.smart.partyKey(t), learned = !!it.x.payee && it.x.payee === pk, name = learned || issued(it.x, n) || W.some(w => n.includes(w)) || hint.some(re => re.test(n)) || (!!it.x.revTax && t.kind === 'imposto'), vals = [it.v, it.alt].filter(v => v > 0);
      const exact = vals.some(v => near(t.amount, v, 0)), close = exact || vals.some(v => near(t.amount, v, 0.05)), loose = close || vals.some(v => near(t.amount, v, it.variable ? 0.5 : 0.2)) || (!!it.parts && t.amount >= it.fixed - 0.01 && t.amount <= it.fixed * 2), gap = it.due ? Math.abs(U.daysBetween(t.date, it.due)) : 15, cat = !!t.category && t.category === it.x.category && t.category !== 'outros';
      if (own && !learned && !(name && close)) continue; if (!all && !(name && loose) && !close && !learned) continue;
      L.push({ t, full: near(t.amount, it.v, 0), exact, close, loose, name, learned, tax: hint.some(re => re.test(n)), gap, cat, no: no.has(t.id), score: (learned ? 60 : name ? 45 : 0) + (exact ? 40 : close ? 28 : loose ? 12 : 0) + (gap <= 3 ? 12 : gap <= 8 ? 8 : gap <= 15 ? 3 : 0) + (cat ? 8 : 0) - (no.has(t.id) ? 200 : 0) });
    }
    return L.sort((a, b) => b.score - a.score || a.gap - b.gap);
  }
  /** O pagamento certo, quando não há dúvida. auto = sem ninguém pedir: exige nome (ou quem já recebeu antes) e valor. */
  function sure(s, it, auto) {
    const L = candidates(s, it).filter(c => !c.no); if (!L.length) return null;
    if (it.parts && it.fixed > 0) { const F = L.filter(c => (c.name || c.learned) && c.loose && MF.valor.infer(it.x, it.fixed, c.t.amount, it.ym)); if (F.length === 1) return F[0]; if (F.length > 1) return null; } // fixo + bônus: o que passa do fixo precisa fechar com o bônus combinado
    const strong = L.filter(c => it.type === 'card' ? c.exact : (c.learned && (it.variable ? c.loose : c.close)) || (c.name && c.close)); if (strong.length === 1) return strong[0]; if (strong.length > 1) { const ex = strong.filter(c => c.exact); return ex.length === 1 ? ex[0] : null; }
    // guia que muda de valor: vale o que saiu do banco, se só um pagamento serve para esta conta e ele não serve para outra guia aberta
    if (it.type === 'exp' && it.variable) { const G = L.filter(c => c.tax && c.gap <= 12 && (c.loose || !(it.v > 0))); if (G.length !== 1) return null; const n = U.norm(`${G[0].t.desc || ''} ${G[0].t.nick || ''}`), rival = items(s, it.ym).some(o => o.key !== it.key && o.type === 'exp' && !(o.l && o.l.tx.length) && (near(G[0].t.amount, o.v, 0) || (o.variable && HINT.some(([a, re]) => a.test(U.norm(o.name)) && re.test(n))))); return rival ? null : G[0]; }
    if (auto || it.variable) return null; const ex = L.filter(c => c.full); return ex.length === 1 && it.due && ex[0].gap <= 7 ? ex[0] : null;
  }
  /** Despesa em partes paga em vários Pix para a mesma pessoa: serve só se a soma de todos eles fecha com o total do mês. */
  function several(s, it) {
    if (!it.parts || !(it.v > 0)) return null; const L = candidates(s, it, true).filter(c => !c.no && (c.name || c.learned) && c.t.amount < it.v && (U.ymOf(c.t.date) === it.ym || c.gap <= 8)).map(c => c.t);
    return L.length > 1 && L.length <= 6 && near(U.sum(L, t => t.amount), it.v, 0) ? L : null;
  }
  /** Grava o pagamento. Na dívida e no consórcio, a parcela é baixada: o próximo vencimento anda e a data final não muda. */
  function apply(st, it, T, o = {}) {
    undo(st, it.key); const v = T.length ? U.r2(U.sum(T, t => t.amount)) : U.isNum(o.v) ? U.r2(o.v) : null, date = T.length ? T.map(t => t.date).sort().pop() : o.date || U.today(), l = { tx: T.map(t => t.id), v, by: o.by || 'voce' }, x = st[ARR[it.type]].find(y => y.id === it.id); if (!x) return false;
    if (it.type === 'exp' && x.variable && v > 0) { x.actuals = x.actuals || {}; l.act = { was: U.isNum(x.actuals[it.ym]) ? x.actuals[it.ym] : null, now: v }; x.actuals[it.ym] = v; }
    if (it.type === 'exp' && it.parts && v > 0) MF.valor.fromBank(x, it, v, l);
    if ((it.type === 'debt' || it.type === 'cons') && x.nextDue && U.ymOf(x.nextDue) <= it.ym) {
      const was = { nextDue: x.nextDue, remaining: x.remaining, ...(it.type === 'cons' ? { paid: x.paid } : {}) }, n = U.diffM(U.ymOf(x.nextDue), it.ym) + 1, bank = Object.values((st.bank || {}).loanLinks || {}).includes('debt:' + x.id); // ligada ao banco: a quantidade restante vem dele
      x.nextDue = U.dateOf(U.addM(it.ym, 1), x.dueDay || Number(x.nextDue.slice(8, 10)) || 10); if (U.isNum(x.remaining) && !bank) x.remaining = Math.max(0, x.remaining - n); if (it.type === 'cons' && U.isNum(x.paid)) x.paid += n;
      l.adv = { was, now: { nextDue: x.nextDue, remaining: x.remaining, ...(it.type === 'cons' ? { paid: x.paid } : {}) } };
    }
    if (it.type === 'card') { const inv = st.cardInvoices.find(y => y.cardId === it.id && y.ym === it.ym); if (inv && inv.status !== 'paga') { l.inv = inv.status || 'aberta'; inv.status = 'paga'; if (T[0]) inv.paidTx = T[0].id; } }
    if (x.revTax) for (const t of T) if (t.kind === 'despesa') { (l.kinds = l.kinds || {})[t.id] = 'despesa'; t.kind = 'imposto'; } // já descontado da receita: não conta também como gasto
    if (T.length === 1 && it.type !== 'card' && l.by === 'voce') { const k = MF.smart.partyKey(T[0]); if (k && k.length > 3) x.payee = k; }
    st.paidMarks[it.key] = date; (st.payLinks = st.payLinks || {})[it.key] = l; return true;
  }
  /** Desfaz a marca e devolve só o que ela mudou (se ninguém mexeu depois). */
  function undo(st, key) {
    const k = split(key), l = link(st, key); delete st.paidMarks[key]; if (!k || !l) return; delete st.payLinks[key]; const x = (st[ARR[k.type]] || []).find(y => y.id === k.id); if (!x) return;
    for (const [id, was] of Object.entries(l.kinds || {})) { const t = st.transactions.find(y => y.id === id); if (t && t.kind === 'imposto') t.kind = was; }
    if (l.act && x.actuals && x.actuals[k.ym] === l.act.now) { if (l.act.was === null) delete x.actuals[k.ym]; else x.actuals[k.ym] = l.act.was; }
    if (l.bon) MF.valor.back(x, k.ym, l.bon);
    if (l.adv && x.nextDue === l.adv.now.nextDue) for (const [f, v] of Object.entries(l.adv.was)) if (x[f] === l.adv.now[f]) x[f] = v;
    if (l.inv) { const inv = st.cardInvoices.find(y => y.cardId === k.id && y.ym === k.ym); if (inv && inv.status === 'paga') { inv.status = l.inv; delete inv.paidTx; } }
  }
  /** Depois de cada extrato: liga o que não deixa dúvida, neste mês e no anterior. Também completa o que a pessoa marcou antes de o extrato chegar. */
  function auto(st) {
    let n = 0; const cur = U.ymNow(); for (const ym of [U.addM(cur, -1), cur]) for (const it of items(st, ym)) {
      if (it.type === 'card' || (it.l && it.l.tx.length) || (it.done && !it.at && ym !== cur)) continue; const c = sure(st, it, true); if (!c && !it.at) { const G = several(st, it); if (G) { apply(st, it, G, { by: 'app' }); n++; } } if (!c || (it.at && Math.abs(U.daysBetween(it.at, c.t.date)) > 25)) continue;
      const keep = it.l && it.l.adv, act = it.l && it.l.act; if (it.at && it.l) { it.l.tx = [c.t.id]; it.l.v = c.t.amount; if (it.parts) MF.valor.fromBank(st.expenses.find(e => e.id === it.id), it, c.t.amount, it.l); st.paidMarks[it.key] = c.t.date; void keep; void act; } else apply(st, it, [c.t], { by: it.at ? 'voce' : 'app' }); n++;
    }
    return n;
  }
  const find = (s, key) => { const k = split(key); return k && items(s, k.ym).find(i => i.key === key) || null; };
  const accOf = (s, t) => t.accountId ? MF.smart.accNick(s, t.accountId) : t.cardId ? (s.cards.find(c => c.id === t.cardId) || {}).name || 'cartão' : 'lançado à mão', nameOf = t => MF.smart.short(t);
  const say = (it, T) => `${it.name}: paga em ${U.fmtDate(T[0].date)}, ${nameOf(T[0])}, ${U.brl(U.sum(T, t => t.amount))}.${it.type === 'debt' || it.type === 'cons' ? ' Parcela baixada.' : ''}`;
  /** "Paguei": acha sozinho quando não há dúvida; senão mostra os mais prováveis. */
  async function pay(key) {
    const it = find(S(), key); if (!it) return false; const c = sure(S(), it, false);
    if (c) { M(`Pagamento ligado: ${it.name}`, st => { apply(st, find(st, key), [st.transactions.find(t => t.id === c.t.id)]); }); UI.toast(say(it, [c.t]) + ' Se não for este, toque em "Paga".', 'ok', 8000); return true; }
    const G = several(S(), it); if (G) { M(`Pagamentos ligados: ${it.name}`, st => { const ids = new Set(G.map(t => t.id)); apply(st, find(st, key), st.transactions.filter(t => ids.has(t.id))); }); UI.toast(`${it.name}: ${G.length} pagamentos somam ${U.brl(it.v)}. Se não forem estes, toque em "Paga".`, 'ok', 8000); return true; }
    return choose(key);
  }
  /** Em feriado e fim de semana o banco costuma lançar boleto e transferência só no próximo dia útil. */
  const late = () => { const t = U.today(), biz = MF.fisco.biz; if (biz(t) && biz(U.addDays(t, -1))) return ''; let d = t; while (!biz(d)) d = U.addDays(d, 1); return ` Pagamento feito em feriado ou fim de semana costuma entrar no extrato no próximo dia útil (${U.fmtDate(d).slice(0, 5)}).`; };
  const lastDay = s => s.transactions.filter(t => !t.planned && t.method !== 'cartao' && t.accountId).reduce((d, t) => t.date > d ? t.date : d, '');
  async function choose(key) {
    const s = S(), it = find(s, key); if (!it) return false; const best = candidates(s, it).slice(0, 6), sel = new Set(((it.l || {}).tx || []).filter(id => s.transactions.some(t => t.id === id))), man = { date: it.at || (it.due && it.due <= U.today() ? it.due : U.today()), v: it.l && !it.l.tx.length && U.isNum(it.l.v) ? it.l.v : it.v }; let q = '', all = false;
    const box = h('div', { class: 'pay' }), list = h('ul', { class: 'pay-l' }), foot = h('p', { class: 'muted' });
    const rows = () => { const base = all || q ? candidates(s, it, true) : best, L = q ? base.filter(c => U.norm(`${c.t.desc} ${c.t.nick || ''} ${U.brl(c.t.amount)}`).includes(q)) : base, extra = [...sel].filter(id => !L.some(c => c.t.id === id)).map(id => ({ t: s.transactions.find(t => t.id === id) })); return [...extra, ...L].slice(0, 30); };
    const sum = () => { const T = [...sel].map(id => s.transactions.find(t => t.id === id)), v = U.r2(U.sum(T, t => t.amount)); foot.textContent = T.length ? `${T.length > 1 ? `${T.length} pagamentos, ` : ''}${U.brl(v)} de ${U.brl(it.v)}${near(v, it.v, 0) ? '.' : v < it.v ? `. Faltam ${U.brl(it.v - v)}.` : `. São ${U.brl(v - it.v)} a mais (juros, multa ou valor diferente).`}` : ''; };
    const draw = () => { const L = rows(); list.replaceChildren(...L.map(c => { const t = c.t, id = 'pg-' + t.id, i = h('input', { type: 'checkbox', id, ...(sel.has(t.id) ? { checked: true } : {}) }); i.addEventListener('change', () => { if (i.checked) sel.add(t.id); else sel.delete(t.id); sum(); }); return h('li', null, i, h('label', { for: id }, h('span', null, h('b', null, nameOf(t)), h('small', null, `${U.fmtDate(t.date)}, ${accOf(s, t)}`)), h('b', { class: 'num' }, U.brl(t.amount)))); })); if (!L.length) list.replaceChildren(h('li', { class: 'muted' }, 'Nenhum lançamento encontrado.')); sum(); };
    const sr = h('input', { type: 'search', class: 'inp', placeholder: 'Buscar por nome ou valor', 'aria-label': 'Buscar pagamento' }); sr.addEventListener('input', () => { q = U.norm(sr.value); draw(); }); const last = lastDay(s);
    const more = btn('Ver todas as saídas do período', () => { all = true; more.remove(); draw(); }, 'sm ghost');
    box.append(h('p', null, h('b', null, U.brl(it.v)), it.due ? `, vence em ${U.fmtDate(it.due)}` : ', sem dia de vencimento'), h('p', { class: 'muted' }, best.length ? 'Marque o pagamento. Se foi em partes, marque mais de um.' : `Não achei um pagamento parecido no extrato${last ? ` (os bancos estão no app até ${U.fmtDate(last)})` : ''}.${late()} Procure abaixo ou marque sem extrato: quando ele chegar, o app tenta ligar sozinho.`), sr, list, more, foot,
      h('details', { class: 'pay-m' }, h('summary', null, 'Paguei em dinheiro ou por uma conta fora do app'), h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Dia'), UI.input('date', man.date, v => { man.date = v || U.today(); })), h('label', { class: 'fld' }, h('span', null, 'Valor pago'), UI.input('money', man.v, v => { man.v = v; }))))); draw();
    const r = await UI.modal(it.done ? `Pagamento de ${it.name}` : `Qual foi o pagamento de ${it.name}?`, box, [{ label: 'Cancelar', value: null }, ...(it.at ? [{ label: 'Não foi paga', value: 'undo' }] : []), { label: 'Marcar sem extrato', value: 'man' }, { label: 'Ligar pagamento', value: 'ok', cls: 'primary', validate: () => { if (sel.size) return true; UI.toast('Marque um pagamento da lista, ou use "Marcar sem extrato".', 'info'); return false; } }], { wide: true });
    if (!r) return false; const old = (it.l || {}).tx || [], refuse = st => { const no = old.filter(id => r === 'undo' || r === 'man' || !sel.has(id)); if (no.length) { st.payNo = st.payNo || {}; st.payNo[key] = [...new Set([...(st.payNo[key] || []), ...no])]; } if (r === 'ok' && st.payNo && st.payNo[key]) st.payNo[key] = st.payNo[key].filter(id => !sel.has(id)); };
    if (r === 'undo') { M(`Pagamento desmarcado: ${it.name}`, st => { refuse(st); undo(st, key); }); UI.toast(`${it.name} voltou para "a pagar".`, 'ok'); return true; }
    const T = r === 'ok' ? [...sel] : []; M(`${T.length ? 'Pagamento ligado' : 'Marcada como paga'}: ${it.name}`, st => { refuse(st); undo(st, key); const x = find(st, key); if (x) apply(st, x, st.transactions.filter(t => T.includes(t.id)), man); }); UI.toast(T.length ? say(it, s.transactions.filter(t => T.includes(t.id))) : `${it.name}: paga em ${U.fmtDate(man.date)}, sem extrato.`, 'ok'); return true;
  }
  const how = (s, it) => { const tx = it.x.revTax ? 'imposto da empresa, ' : ''; if (!it.done) return tx + (it.state === 'vencida' ? `venceu em ${U.fmtDate(it.due)}, sem pagamento encontrado` : it.due ? `vence em ${U.fmtDate(it.due)}` : 'sem dia de vencimento') + (it.variable && !U.isNum((it.x.actuals || {})[it.ym]) && it.v > 0 ? ' (valor previsto)' : '') + (it.parts ? `. ${MF.valor.explain(it)}` : ''); const T = ((it.l || {}).tx || []).map(id => s.transactions.find(t => t.id === id)).filter(Boolean); if (T.length) return `${T.map(t => `${nameOf(t)}, ${U.fmtDate(t.date)}, ${accOf(s, t)}`).join('; ')}${it.l.by === 'app' ? ' (achado pelo app)' : ''}`; return it.at ? `marcada por você em ${U.fmtDate(it.at)}, sem extrato ligado` : it.type === 'card' ? 'fatura paga' : 'a próxima parcela já é a do mês que vem'; };
  /** Botão de uma linha: "Paguei" ou "Paga". */
  function button(s, it) { if (!it) return h('span', { class: 'muted' }, '—'); return it.done ? btn(it.at ? `Paga ${it.at.slice(8, 10)}/${it.at.slice(5, 7)}` : 'Paga', () => it.at || it.type !== 'card' ? choose(it.key) : MF.app.go('cartoes'), 'sm ghost pay-ok', 'check') : btn('Paguei', () => pay(it.key), 'sm' + (it.state === 'vencida' ? ' pay-late' : '')); }
  /** Coluna "Paga em dez" para as tabelas de despesas, dívidas e consórcios. */
  function column(s, type) { const ym = U.ymNow(), by = new Map(items(s, ym).filter(i => i.type === type).map(i => [i.id, i])); return { key: '_pay', label: `Paga em ${U.ymLabel(ym).slice(0, 3)}?`, keep: true, sort: false, fmt: r => r.payroll ? h('span', { class: 'muted' }, 'em folha') : button(s, by.get(r.id)) }; }
  /** Quadro com tudo o que há para pagar no mês. */
  function card(s, types) {
    const ui = MF.uiState, cur = U.ymNow(), ym = ui.payYM || cur, L = items(s, ym).filter(i => !types || types.includes(i.type)), ok = L.filter(i => i.done), open = L.filter(i => !i.done), late = open.filter(i => i.state === 'vencida'), go = d => () => { ui.payYM = U.addM(ym, d); MF.app.render(); };
    if (!L.length && ym === cur) return null;
    return UI.card(`Pagamentos do mês · ${ok.length} de ${L.length} pagos`, [h('div', { class: 'btns' }, UI.monthBtn(-1, go(-1)), h('b', { class: 'month-lbl' }, U.ymLong(ym)), ym <= cur ? UI.monthBtn(1, go(1)) : null, btn('Ler guia ou boleto', () => MF.bills.read(), 'sm', 'file')),
      h('p', null, open.length ? h('span', null, 'Falta pagar ', h('b', null, U.brl(U.sum(open, i => i.v))), late.length ? `. ${late.length === 1 ? 'Uma já venceu' : `${late.length} já venceram`} sem pagamento encontrado.` : '.') : L.length ? 'Tudo pago neste mês.' : 'Nenhuma conta neste mês.'),
      h('p', { class: 'muted' }, 'Toque em "Paguei" e o app procura o pagamento nos seus extratos. O que não deixa dúvida ele liga sozinho. Para mudar o valor ou o vencimento do mês, toque no valor.'),
      h('ul', { class: 'pay-i' }, L.map(it => h('li', { class: it.state, 'data-pay': it.key }, h('div', null, h('b', null, it.name), h('small', null, how(s, it))), it.type === 'exp' ? h('button', { type: 'button', class: 'num pay-v', 'aria-label': `Ajustar o valor de ${it.name}`, on: { click: () => MF.bills.adjust(it.key) } }, it.v > 0 || it.l ? U.brl(it.l && it.l.v > 0 ? it.l.v : it.v) : 'Informar valor') : h('b', { class: 'num' }, U.brl(it.l && it.l.v > 0 ? it.l.v : it.v)), button(s, it))))], { icon: 'check', anchor: 'pagamentos' });
  }
  /** "Foi só isso": o que saiu do banco é o total do mês. */
  const settle = key => M('Pagamento do mês completo', st => { const l = link(st, key); if (l) l.full = true; });
  return { settle, items, candidates, sure, apply, undo, auto, pay, choose, column, card, find };
})();
