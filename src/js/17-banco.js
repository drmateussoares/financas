/* =====================================================================
 * BANCOS — Open Finance (PILOTO, uso pessoal via Meu Pluggy)
 * O servidor busca nos bancos (só leitura), remove dados pessoais e entrega aqui.
 * • Automático (uma vez por dia): saldos das contas, valores dos investimentos,
 *   total das faturas FECHADAS dos cartões, saldo/parcelas dos empréstimos vinculados.
 * • Para conferir: lançamentos novos (conta e cartão) — mesma tela das importações,
 *   sem duplicar o que já veio por PDF, OFX ou digitação.
 * • Nada é vinculado sem você escolher; o que não estiver vinculado é ignorado.
 * ===================================================================== */
MF.bank = (() => {
  const U = MF.util, UI = MF.ui, { h } = UI;
  const S = () => MF.session.state;
  let last = null, running = false;
  const cfg = () => S().bank || {};
  const today = () => U.today();
  const ago = d => U.addDays(today(), -d);

  /* ------------------------------ busca ------------------------------ */
  async function fetchData() {
    const from = cfg().lastSyncAt ? ago(45) : ago(90);
    last = await MF.server.req('/v1/bank?from=' + from, { timeoutMs: 180000 });
    return last;
  }
  const allAccounts = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.accounts || []).map(a => ({ ...a, institution: i.institution, itemId: i.id })));
  const allInvest = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.investments || []).map(v => ({ ...v, institution: i.institution })));
  const allLoans = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.loans || []).map(l => ({ ...l, institution: i.institution })));
  const label = a => `${a.institution} · ${a.name || (a.type === 'CREDIT' ? 'Cartão' : 'Conta')}${a.last4 ? ' ••' + a.last4 : ''}`;

  /* ------------------------------ vínculos ------------------------------ */
  function guess(a, s) {
    const n = U.norm(a.name || '') + ' ' + U.norm(a.institution || '');
    const words = n.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !/^(conta|corrente|cartao|credito|banco|meupluggy)$/.test(w));
    const hit = list => list.find(x => words.some(w => U.norm(x.name).includes(w)));
    if (a.type === 'CREDIT') { const c = hit(s.cards); return c ? 'card:' + c.id : 'new'; }
    const c = hit(s.accounts); return c ? 'account:' + c.id : 'new';
  }
  async function link(d, onlyNew) {
    const s = S(); const L = { ...(cfg().links || {}) }, IL = { ...(cfg().invLinks || {}) }, LL = { ...(cfg().loanLinks || {}) };
    const accs = allAccounts(d).filter(a => !onlyNew || !L[a.id]), invs = allInvest(d).filter(v => !onlyNew || !IL[v.id]), loans = allLoans(d).filter(l => !onlyNew || !LL[l.id]);
    if (!accs.length && !invs.length && !loans.length) return true;
    const sel = {}, row = (id, text, opts, val) => { sel[id] = val; return h('label', { class: 'fld' }, h('span', null, text), UI.input('select', val, v => { sel[id] = v; }, { options: opts })); };
    const body = h('div', null,
      h('p', null, 'Escolha onde cada item dos bancos entra no app. O que ficar como "Ignorar" não é usado. Dá para mudar depois em Configurações → Bancos → Vincular de novo.'),
      accs.length ? h('h4', null, 'Contas e cartões') : null,
      ...accs.map(a => a.type === 'CREDIT'
        ? row(a.id, `${label(a)} — limite ${U.brl(a.credit && a.credit.limit)}`, [['ignore', 'Ignorar'], ['new', 'Criar cartão novo'], ...s.cards.map(c => ['card:' + c.id, 'Cartão: ' + c.name])], L[a.id] || guess(a, s))
        : row(a.id, `${label(a)} — saldo ${U.brl(a.balance)}`, [['ignore', 'Ignorar'], ['new', 'Criar conta nova'], ...s.accounts.map(c => ['account:' + c.id, 'Conta: ' + c.name])], L[a.id] || guess(a, s))),
      invs.length ? h('h4', null, 'Investimentos') : null,
      ...invs.map(v => { const g = s.investments.find(x => (v.code && U.norm(x.ticker || '') === U.norm(v.code)) || U.norm(x.name) === U.norm(v.name || '')); return row('inv:' + v.id, `${v.institution} · ${v.name || v.subtype || 'Investimento'} — ${U.brl(v.balance)}`, [['ignore', 'Ignorar'], ['new', 'Criar investimento novo'], ...s.investments.map(x => ['inv:' + x.id, x.name])], IL[v.id] || (g ? 'inv:' + g.id : 'new')); }),
      loans.length ? h('h4', null, 'Empréstimos') : null,
      ...loans.map(l => { const g = s.debts.find(x => l.contractLast4 && String(x.contractRef || '').endsWith(l.contractLast4)); return row('loan:' + l.id, `${l.institution} · ${l.product || 'Empréstimo'}${l.contractLast4 ? ' ••' + l.contractLast4 : ''} — saldo ${U.brl(l.outstanding)}`, [['ignore', 'Ignorar'], ...s.debts.map(x => ['debt:' + x.id, 'Dívida: ' + x.name])], LL[l.id] || (g ? 'debt:' + g.id : 'ignore')); }));
    const ok = await UI.modal('Vincular bancos ao app', body, [{ label: 'Cancelar', value: false }, { label: 'Salvar vínculos', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return false;
    MF.app.mutate('Bancos: vínculos salvos', st => {
      st.bank = st.bank || {}; st.bank.links = st.bank.links || {}; st.bank.invLinks = st.bank.invLinks || {}; st.bank.loanLinks = st.bank.loanLinks || {};
      for (const a of accs) { let v = sel[a.id];
        if (v === 'new' && a.type === 'CREDIT') { const id = U.uid(); st.cards.push({ id, name: (a.institution + ' ' + (a.name || 'Cartão')).trim(), limit: a.credit && a.credit.limit, closingDay: a.credit && a.credit.closeDate ? Number(a.credit.closeDate.slice(8, 10)) : null, dueDay: a.credit && a.credit.dueDate ? Number(a.credit.dueDate.slice(8, 10)) : null, prov: 'banco' }); v = 'card:' + id; }
        if (v === 'new' && a.type !== 'CREDIT') { const id = U.uid(); st.accounts.push({ id, name: label(a), kind: 'conta', balance: a.balance, prov: 'banco' }); v = 'account:' + id; }
        st.bank.links[a.id] = v; }
      for (const x of invs) { let v = sel['inv:' + x.id];
        if (v === 'new') { const id = U.uid(); st.investments.push({ id, name: x.name || x.subtype || 'Investimento', cls: x.type === 'EQUITY' || x.type === 'ETF' ? 'rv_br' : x.type === 'MUTUAL_FUND' ? 'fundos' : 'rf_pos', value: x.balance, invested: x.amount, maturity: x.dueDate, prov: 'banco' }); v = 'inv:' + id; }
        st.bank.invLinks[x.id] = v; }
      for (const l of loans) st.bank.loanLinks[l.id] = sel['loan:' + l.id];
    });
    return true;
  }

  /* ----------------------- atualização automática ----------------------- */
  /** Aplica o que é "foto do momento" (saldos, valores, faturas fechadas, saldo de empréstimo). Devolve um resumo. */
  function applySnapshot(d) {
    const L = cfg().links || {}, IL = cfg().invLinks || {}, LL = cfg().loanLinks || {}; const sum = { accounts: 0, cards: 0, invest: 0, loans: 0 };
    MF.app.mutate('Bancos: saldos e valores atualizados', st => {
      for (const a of allAccounts(d)) {
        const v = L[a.id] || ''; const when = (a.updatedAt || d.fetchedAt || '').slice(0, 10) || today();
        if (v.startsWith('account:') && U.isNum(a.balance)) { const x = st.accounts.find(z => z.id === v.slice(8)); if (x) { x.balance = a.balance; x.balanceDate = when; x.prov = 'banco'; sum.accounts++; } }
        if (v.startsWith('card:')) { const cardId = v.slice(5);
          for (const b of a.bills || []) { if (!b.dueDate || !U.isNum(b.total) || (b.closeDate && b.closeDate > today())) continue; const ym = b.dueDate.slice(0, 7);
            const inv = st.cardInvoices.find(z => z.cardId === cardId && z.ym === ym);
            if (inv) { if (inv.amount !== b.total || inv.prov !== 'banco') { Object.assign(inv, { amount: b.total, dueDate: b.dueDate, prov: 'banco' }); sum.cards++; } }
            else { st.cardInvoices.push({ id: 'inv-' + U.uid(), cardId, ym, amount: b.total, status: 'aberta', dueDate: b.dueDate, prov: 'banco' }); sum.cards++; } } }
      }
      for (const x of allInvest(d)) { const v = IL[x.id] || ''; if (!v.startsWith('inv:') || !U.isNum(x.balance)) continue; const i = st.investments.find(z => z.id === v.slice(4)); if (i) { i.value = x.balance; i.priceDate = (x.date || today()); i.priceSource = 'banco'; i.prov = 'banco'; sum.invest++; } }
      for (const l of allLoans(d)) { const v = LL[l.id] || ''; if (!v.startsWith('debt:')) continue; const x = st.debts.find(z => z.id === v.slice(5)); if (!x) continue;
        if (U.isNum(l.outstanding)) { x.balance = l.outstanding; x.balanceDate = today(); }
        if (Number.isInteger(l.total) && Number.isInteger(l.paid) && l.total >= l.paid) x.remaining = l.total - l.paid;
        x.prov = 'banco'; sum.loans++; }
      st.bank = st.bank || {}; st.bank.lastSyncAt = new Date().toISOString(); st.bank.lastItems = (d.items || []).map(i => ({ institution: i.institution || i.label || 'Banco', ok: i.ok, error: i.error || null, lastUpdatedAt: i.lastUpdatedAt || null }));
    }, { noUndo: true });
    return sum;
  }

  /* ----------------------- novidades para conferir ----------------------- */
  function pending(d) {
    const s = S(), L = cfg().links || {}, ext = new Set(s.transactions.map(t => t.extId)); const out = [];
    // já lançado por PDF/extrato/digitação com outra descrição? (mesmo valor, data ±2 dias, mesmo cartão/conta)
    const near = (pred, amount, date) => s.transactions.some(t => pred(t) && Math.abs(t.amount - Math.abs(amount)) < 0.005 && Math.abs(U.daysBetween(t.date, date)) <= 2);
    for (const a of allAccounts(d)) {
      const v = L[a.id] || '';
      if (v.startsWith('account:')) {
        const list = (a.transactions || []).filter(t => t.date && U.isNum(t.amount) && t.status !== 'PENDING').map(t => ({ date: t.date, desc: t.desc || 'Lançamento', fitid: 'pluggy:' + t.id, amount: t.amount !== 0 && t.type ? (t.type === 'DEBIT' ? -Math.abs(t.amount) : Math.abs(t.amount)) : t.amount }));
        const fresh = list.filter(t => !ext.has('ofx:' + t.fitid) && !near(x => x.method !== 'cartao' && x.dir === (t.amount < 0 ? 'saida' : 'entrada'), t.amount, t.date)); if (fresh.length) out.push({ kind: 'conta', name: label(a), list: fresh });
      }
      if (v.startsWith('card:')) {
        const cardId = v.slice(5); const bills = new Map((a.bills || []).map(b => [b.id, b]));
        const groups = new Map();
        for (const t of a.transactions || []) {
          if (!t.date || !U.isNum(t.amount) || t.status === 'PENDING') continue;
          const b = t.card && t.card.billId ? bills.get(t.card.billId) : null; const key = b ? b.id : 'aberta';
          const amount = t.type === 'CREDIT' ? -Math.abs(t.amount) : Math.abs(t.amount);
          const it = { date: (t.card && t.card.purchaseDate) || t.date, desc: t.desc || 'Compra', amount, k: t.card && t.card.k, N: t.card && t.card.N, extId: 'pluggy:' + t.id };
          if (ext.has(it.extId) || (it.amount > 0 && near(x => x.method === 'cartao' && x.cardId === cardId, it.amount, it.date))) continue;
          if (!groups.has(key)) groups.set(key, { bill: b, items: [] }); groups.get(key).items.push(it);
        }
        for (const [, g] of groups) {
          const closed = g.bill && (!g.bill.closeDate || g.bill.closeDate <= today());
          const charges = g.items.filter(i => i.amount > 0);
          out.push({ kind: 'cartao', name: label(a) + (g.bill && g.bill.dueDate ? ' · fatura ' + U.ymLabel(g.bill.dueDate.slice(0, 7)) : ' · fatura em aberto'),
            p: { due: g.bill ? g.bill.dueDate : (a.credit && a.credit.dueDate) || null, total: closed ? g.bill.total : null, current: null, items: g.items, sum: U.r2(U.sum(charges, i => i.amount)), ok: null, cardId, extPrefix: 'pluggy-cartao', loose: true, source: 'banco' } });
        }
      }
    }
    return out;
  }
  async function review(d) {
    const list = pending(d || last); if (!list.length) return UI.toast('Nenhum lançamento novo dos bancos.', 'ok');
    for (const g of list) {
      if (g.kind === 'conta') await MF.importer.reviewOFX(g.name, g.list, `Lançamentos novos do banco — ${g.name}`, { loose: true });
      else await MF.importer.reviewItau(g.name, g.p);
    }
    MF.app.render();
  }

  /* ------------------------------ orquestração ------------------------------ */
  async function syncNow(manual) {
    if (running) return; if (!MF.server.paired()) return manual && UI.alertBox('Servidor não pareado', 'Pareie este aparelho em Configurações → Servidor próprio.');
    running = true; const t = manual ? UI.toast('Buscando dados dos bancos…', 'info', 120000) : null;
    try {
      const d = await fetchData(); if (t) t.remove();
      const bad = (d.items || []).filter(i => !i.ok);
      if (manual || !Object.keys(cfg().links || {}).length) { const ok = await link(d, true); if (ok === false && manual) return; }
      const sum = applySnapshot(d); const n = pending(d).reduce((a, g) => a + (g.list ? g.list.length : g.p.items.length), 0);
      MF.app.render();
      const msg = `Bancos atualizados: ${sum.accounts} saldo(s), ${sum.invest} investimento(s), ${sum.cards} fatura(s), ${sum.loans} empréstimo(s).` + (bad.length ? ` Com problema: ${bad.map(i => i.institution || i.label || 'banco').join(', ')}.` : '');
      if (n) { const go = manual ? true : await UI.confirmBox(`${msg} Há ${n} lançamento(s) novo(s) para conferir. Conferir agora?`, { ok: 'Conferir agora' }); if (go) await review(d); else UI.toast(msg, 'ok', 6000); }
      else UI.toast(msg + ' Nenhum lançamento novo.', 'ok', 6000);
    } catch (e) { if (t) t.remove(); if (manual) UI.alertBox('Não foi possível buscar os bancos', e.message); else console.warn('bancos:', e.message); }
    finally { running = false; }
  }
  /** Uma vez por dia, ao abrir o app (o servidor da Pluggy também atualiza uma vez por dia). */
  function start() {
    const b = cfg(); if (!b.enabled || b.auto === false || !MF.server.paired()) return;
    const lastAt = b.lastSyncAt ? Date.parse(b.lastSyncAt) : 0; if (Date.now() - lastAt < 20 * 3600e3) return;
    setTimeout(() => syncNow(false), 4000);
  }
  return { syncNow, start, link: () => last ? link(last, false) : fetchData().then(d => link(d, false)), review: () => review(), lastData: () => last, pending, applySnapshot, fetchData };
})();
