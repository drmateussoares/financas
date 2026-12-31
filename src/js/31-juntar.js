/* =====================================================================
 * JUNTAR — um print ou documento atualiza o lugar certo.
 * Investimentos (preço médio, quantidade, aplicado), cripto, saldos de
 * contas, empréstimos e consórcios. Para cada item lido, o app acha o
 * correspondente, mostra "no app" × "no documento" e só grava o que a
 * pessoa deixar marcado. Nada é apagado; o que o banco conectado já
 * atualiza sozinho fica desmarcado.
 * ===================================================================== */
MF.join = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, D = MF.dups, { h } = UI, S = () => MF.session.state;
  const N = x => U.isNum(x) ? x : null, I = x => Number.isInteger(x) && x >= 0 ? x : null, T = (x, n = 80) => typeof x === 'string' && x.trim() ? U.clean(x.trim(), n) : null, day = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null, near = (a, b, tol) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * tol);
  const FMT = { money: v => U.brl(v), num: v => U.numMax(v, 8), int: v => String(v), date: v => U.fmtDate(v), ym: v => U.ymLabel(v), pct: v => U.numMax(v, 4) + '%' };
  const TYPE = { inv: ['investments', 'Investimento'], cripto: ['crypto', 'Criptomoeda'], acc: ['accounts', 'Conta'], pot: ['accounts', 'Cofrinhos'], debt: ['debts', 'Empréstimo ou financiamento'], cons: ['consortia', 'Consórcio'] };
  const CLS = { acao: 'rv_br', etf: 'rv_br', bdr: 'rv_br', fii: 'fii', fundo: 'fundos', previdencia: 'previdencia', exterior: 'rv_global', renda_fixa: 'rf_pos', tesouro: 'rf_pos' };
  const loansOf = r => [...(Array.isArray(r.loans) ? r.loans : []), ...(r.kind === 'extrato_emprestimo' && r.loan ? [r.loan] : [])];
  /** Este resultado é daqui? Extrato de empréstimo em PDF tem tela própria; print dele vem para cá. */
  function fits(r, photo) { if (!r) return false; const has = k => Array.isArray(r[k]) && r[k].length > 0; if (['extrato_bancario', 'fatura_cartao', 'contracheque', 'guia_imposto', 'boleto', 'nota_fiscal', 'cupom_compra', 'informe_rendimentos'].includes(r.kind)) return false; return has('positions') || has('balances') || has('loans') || (r.kind === 'consorcio' && !!r.consortium) || (!!photo && r.kind === 'extrato_emprestimo' && !!r.loan); }

  /* --------------------------- o que foi lido --------------------------- */
  /** Aplicado ÷ quantidade dá o preço médio com mais casas do que a tela mostra; só vale se bater com o que está escrito. */
  const avgOf = p => { const q = N(p.quantity), a = N(p.avg_price), v = N(p.invested); if (q > 0 && v > 0 && a > 0 && Math.abs(v / q - a) <= 0.0051) return Math.round(v / q * 1e6) / 1e6; return a > 0 ? a : null; };
  function itemsOf(r, name) {
    const out = [], bank = T(r.issuer, 40), today = U.today(), when = d => day(d) && d <= U.addDays(today, 1) && U.daysBetween(d, today) < 400 ? d : null;
    for (const p of r.positions || []) { const tk = D.ticker(p.ticker, p.name), nm = T(p.name) || T(p.ticker), cr = p.asset_class === 'cripto'; if (!nm && !tk) continue; const q = N(p.quantity), v = N(p.value), pr = N(p.current_price), inv = N(p.invested), a = avgOf(p), warn = (q > 0 && a > 0 && inv > 0 && !near(q * a, inv, 0.01)) || (q > 0 && pr > 0 && v > 0 && !near(q * pr, v, 0.01));
      out.push(cr ? { type: 'cripto', name: nm, sym: String(p.ticker || p.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), f: { qty: q, avgPriceBRL: a }, warn, file: name, bank }
        : { type: 'inv', name: tk && (!nm || U.norm(nm) === U.norm(tk)) ? tk : nm, tk, cls: CLS[p.asset_class] || (tk ? 'rv_br' : 'rf_pos'), f: { avgPrice: tk ? a : null, qty: tk ? q : null, invested: inv, price: tk ? pr : null, value: v, maturity: day(p.maturity) }, at: when(p.as_of) || today, warn, file: name, bank }); }
    for (const b of r.balances || []) if (N(b.balance) !== null && b.account_kind === 'cofrinho') out.push({ type: 'pot', name: ['Cofrinhos', T(b.bank, 40) || bank].filter(Boolean).join(', '), b, f: { balance: b.balance }, at: when(b.as_of) || today, file: name, bank: T(b.bank, 40) || bank });
    for (const b of r.balances || []) if (N(b.balance) !== null && b.account_kind !== 'cofrinho') out.push({ type: 'acc', name: [T(b.bank, 40) || bank || 'Conta', b.account_kind === 'poupanca' ? 'poupança' : '', /^\d{4}$/.test(b.account_last4 || '') ? 'final ' + b.account_last4 : ''].filter(Boolean).join(', '), b, f: { balance: b.balance }, at: when(b.as_of) || today, file: name, bank: T(b.bank, 40) || bank });
    for (const l of loansOf(r)) { const m = MF.ia.map.extrato_emprestimo({ loan: l }).fields, f = { payment: m.payment, remaining: m.remaining, nextDue: m.nextDue, endYM: m.endYM, balance: N(l.outstanding), payoffQuote: m.payoffQuote, rateMonthlyPct: m.rateMonthlyPct, totalInstallments: m.totalInstallments, contractRef: m.contractRef }; if (Object.entries(f).every(([k, v]) => k === 'contractRef' || v === null)) continue; const lender = T(l.lender, 40) || bank; out.push({ type: 'debt', name: [lender, m.modality].filter(Boolean).join(', ') || 'Empréstimo', lender, f, at: today, file: name, bank: lender }); }
    if (r.kind === 'consorcio' && r.consortium) { const c = r.consortium; out.push({ type: 'cons', name: ['Consórcio', T(c.admin, 40) || bank].filter(Boolean).join(' '), f: { payment: N(c.payment), remaining: I(c.remaining), paid: I(c.paid), total: I(c.total_installments), credit: N(c.credit), nextDue: day(c.next_due) }, at: today, file: name, bank: T(c.admin, 40) || bank }); }
    return out;
  }

  /* ----------------------------- onde entra ----------------------------- */
  const bankOf = t => MF.statements.bankOf(t || ''), only = L => L.length === 1 ? L[0] : null;
  function match(s, x) {
    if (x.type === 'inv') { const L = s.investments.filter(i => i.cls !== 'proventos'); if (x.tk) return only(L.filter(i => D.ticker(i.ticker, i.name) === x.tk)); const k = D.treasury(x.name), y = (x.f.maturity || '').slice(0, 4) || D.year(x.name);
      if (k) { const c = L.filter(i => D.treasury(i.name) === k && (!y || !D.year(i.name, i.maturity) || D.year(i.name, i.maturity) === y)); return only(c) || only(c.filter(i => N(x.f.value) !== null && near(E.invValue(i), x.f.value, 0.03))); }
      return only(L.filter(i => U.norm(i.name) === U.norm(x.name))) || only(L.filter(i => !i.ticker && x.f.value > 0 && near(E.invValue(i), x.f.value, 0.002))); }
    if (x.type === 'cripto') return only(s.crypto.filter(c => c.symbol === x.sym)) || only(s.crypto.filter(c => U.norm(c.name || '') === U.norm(x.name)));
    if (x.type === 'acc' || x.type === 'pot') { const g = MF.statements.pickAccount(s, { bank: bankOf(x.bank), savings: x.b.account_kind === 'poupanca', holder: x.b.holder_type === 'PJ' ? 'pj' : x.b.holder_type === 'PF' ? 'pf' : null, list: [], key: null }), l4 = /^\d{4}$/.test(x.b.account_last4 || '') ? only(s.accounts.filter(a => a.name.includes(x.b.account_last4) && (!bankOf(x.bank) || bankOf(a.name) === bankOf(x.bank)))) : null; return l4 || s.accounts.find(a => a.id === g.id) || null; }
    if (x.type === 'debt') { const f = x.f; return (f.contractRef && only(s.debts.filter(d => String(d.contractRef || '').endsWith(f.contractRef)))) || (f.payment > 0 && (only(s.debts.filter(d => near(d.payment || 0, f.payment, 0.0005))) || only(s.debts.filter(d => near(d.payment || 0, f.payment, 0.02) && bankOf(x.lender) && bankOf((d.lender || '') + ' ' + d.name) === bankOf(x.lender))))) || null; }
    return (x.f.payment > 0 && only(s.consortia.filter(c => near(c.payment || 0, x.f.payment, 0.02)))) || (x.f.credit > 0 && only(s.consortia.filter(c => near(c.credit || 0, x.f.credit, 0.02)))) || null;
  }
  const LABEL = { avgPrice: ['Preço médio', 'money'], qty: ['Quantidade', 'num'], invested: ['Valor aplicado', 'money'], price: ['Cotação', 'money'], value: ['Valor atual', 'money'], maturity: ['Vencimento', 'date'], avgPriceBRL: ['Preço médio', 'money'], balance: ['Saldo', 'money'], payment: ['Parcela', 'money'], remaining: ['Parcelas que faltam', 'int'], nextDue: ['Próximo vencimento', 'date'], endYM: ['Última parcela', 'ym'], payoffQuote: ['Valor para quitar', 'money'], rateMonthlyPct: ['Juros ao mês', 'pct'], totalInstallments: ['Total de parcelas', 'int'], contractRef: ['Final do contrato', null], paid: ['Parcelas pagas', 'int'], total: ['Total de parcelas', 'int'], credit: ['Carta de crédito', 'money'] };
  const linkedTo = (s, map, pre, id) => Object.values((s.bank || {})[map] || {}).includes(pre + id);
  /** O que muda no item escolhido. on = marcado para gravar; by = por que está desmarcado. */
  function diff(s, x, cur) {
    const fed = x.type === 'inv' ? linkedTo(s, 'invLinks', 'inv:', cur.id) : x.type === 'acc' ? linkedTo(s, 'links', 'account:', cur.id) : x.type === 'debt' ? linkedTo(s, 'loanLinks', 'debt:', cur.id) : false, quoted = x.type === 'inv' && cur.ticker && /brapi|B3|banco/.test(cur.priceSource || ''), out = [];
    for (const [k, v] of Object.entries(x.f)) { if (v === null || v === undefined || !LABEL[k]) continue; const old = cur[k], none = old === undefined || old === null || old === '';
      if (x.type === 'inv' && k === 'invested' && U.isNum(x.f.avgPrice) && none) continue; // com preço médio e quantidade, o aplicado já sai da conta
      if (x.type === 'inv' && x.tk && k === 'value' && (U.isNum(x.f.price) || U.isNum(cur.price))) continue; // quantidade × cotação
      if (!none && (old === v || (U.isNum(old) && U.isNum(v) && Math.abs(old - v) < (k === 'avgPrice' ? 0.00005 : 0.005)))) continue; if (k === 'avgPrice' && !none && Math.abs(old - v) < 0.005) continue;
      let by = ''; if (!none && fed && ['value', 'price', 'qty', 'balance', 'remaining'].includes(k)) by = 'o banco conectado já atualiza'; else if (!none && quoted && k === 'price') by = 'a cotação já é automática'; else if (x.type === 'cripto' && k === 'qty' && !none && (cur.watch || []).length) by = 'a carteira conectada já atualiza';
      if (by && (k === 'price' || k === 'value')) continue; // muda todo dia: não vale mostrar
      out.push({ k, old: none ? null : old, v, by, on: !by }); }
    return out;
  }
  const show = (k, v) => v === null || v === undefined ? 'vazio' : LABEL[k][1] ? FMT[LABEL[k][1]](v) : String(v);
  function makeNew(st, x) {
    const id = U.uid(), f = Object.fromEntries(Object.entries(x.f).filter(([, v]) => v !== null && v !== undefined));
    if (x.type === 'inv') { const value = U.isNum(f.value) ? f.value : f.qty > 0 && f.price > 0 ? U.r2(f.qty * f.price) : f.invested; const y = { id, name: x.name, ...(x.tk ? { ticker: x.tk } : {}), cls: x.cls, ...f, ...(U.isNum(value) ? { value } : {}), valueDate: x.at, prov: 'doc' }; if (x.tk && U.isNum(f.avgPrice) && U.isNum(f.qty)) delete y.invested; st.investments.push(y); }
    else if (x.type === 'cripto') st.crypto.push({ id, symbol: x.sym, name: x.name, cgId: '', qty: f.qty || 0, avgPriceBRL: U.isNum(f.avgPriceBRL) ? f.avgPriceBRL : null, ...(U.isNum(f.avgPriceBRL) ? { avgSrc: 'informado' } : {}), priceBRL: null, priceUSD: null, wallet: '', source: 'print' });
    else if (x.type === 'acc') st.accounts.push({ id, name: x.name, kind: x.b.account_kind === 'investimento' ? 'corretora' : x.b.account_kind === 'poupanca' ? 'poupanca' : 'conta', holder: x.b.holder_type === 'PJ' ? 'pj' : 'pf', balance: f.balance, balanceDate: x.at, prov: 'doc' });
    else if (x.type === 'debt') st.debts.push({ id, name: x.name, lender: x.lender || '', kind: /financ|imobili|veiculo/.test(U.norm(x.name)) ? 'financiamento' : 'emprestimo', payroll: false, system: 'price', active: true, endYM: null, ...f, ...(f.nextDue ? { dueDay: Number(f.nextDue.slice(8, 10)) } : {}), ...(U.isNum(f.balance) ? { balanceDate: x.at } : {}), prov: 'doc' });
    else st.consortia.push({ id, name: x.name, ...f, ...(f.nextDue ? { dueDay: Number(f.nextDue.slice(8, 10)) } : {}), prov: 'doc' });
    return id;
  }
  function put(st, x, id, ch) {
    if (x.type === 'pot') { const v = ch.find(c => c.k === 'balance'); if (v) { MF.pj.setPot(st, id, v.v); MF.pj.potFor(st, id).balanceDate = x.at; } return; }
    const y = st[TYPE[x.type][0]].find(z => z.id === id); if (!y) return;
    for (const c of ch) y[c.k] = c.v;
    if (x.type === 'inv') { if (U.isNum(y.qty) && U.isNum(y.price) && ch.some(c => c.k === 'qty' || c.k === 'price')) y.value = U.r2(y.qty * y.price); if (ch.some(c => ['value', 'price', 'qty'].includes(c.k))) y.valueDate = x.at; }
    if (x.type === 'cripto' && ch.some(c => c.k === 'avgPriceBRL')) y.avgSrc = 'informado';
    if (x.type === 'acc' && ch.some(c => c.k === 'balance')) y.balanceDate = x.at;
    if (x.type === 'debt') { if (ch.some(c => c.k === 'balance')) y.balanceDate = x.at; if (ch.some(c => c.k === 'payoffQuote')) y.payoffQuoteDate = x.at; if (y.endEstimated && ch.some(c => c.k === 'endYM')) y.endEstimated = false; }
  }
  /** Os cofrinhos de cada conta, pelo id da conta dona deles. */
  const potRows = s => s.accounts.filter(a => !a.potOf && a.holder !== 'outro').map(a => { const p = MF.pj.potFor(s, a.id); return { id: a.id, name: `Cofrinhos de ${MF.smart.accNick(s, a.id) || a.name}`, balance: p ? p.balance : null }; });
  /** O que falta para um item novo poder entrar sem inventar nada. */
  const lacks = x => x.type === 'debt' && !(x.f.payment > 0 && (x.f.remaining > 0 || x.f.endYM)) ? 'Faltam a parcela e quantas ainda vencem.' : x.type === 'cons' && !(x.f.payment > 0 && x.f.remaining > 0) ? 'Faltam a parcela e quantas ainda vencem.' : x.type === 'inv' && !(x.f.value > 0 || x.f.invested > 0 || (x.f.qty > 0 && x.f.price > 0)) ? 'Falta o valor.' : x.type === 'cripto' && !(x.f.qty > 0) ? 'Falta a quantidade.' : '';

  /* -------------------------------- tela -------------------------------- */
  async function open(reads) {
    const s = S(), L = []; for (const { name, r } of reads) for (const x of itemsOf(r, name)) { const twin = L.find(y => y.type === x.type && ((x.tk && y.tk === x.tk) || (x.sym && y.sym === x.sym))); if (twin && Object.entries(x.f).every(([k, v]) => v === null || twin.f[k] === null || twin.f[k] === undefined || twin.f[k] === v)) { for (const [k, v] of Object.entries(x.f)) if (v !== null) twin.f[k] = v; continue; } L.push(x); } // dois prints do mesmo ativo se completam
    const notes = reads.map(x => T(x.r.notes, 400)).filter(Boolean); if (!L.length) return UI.alertBox('Nada para atualizar', 'Não encontrei investimento, saldo, empréstimo ou consórcio neste documento. ' + notes.join(' '));
    const taken = new Set(); for (const x of L) { const m = match(s, x), k = m && x.type + m.id; x.to = m && !taken.has(k) ? m.id : (x.type === 'inv' && x.tk && !m && !lacks(x) && !s.investments.some(i => D.ticker(i.ticker, i.name) === x.tk)) ? 'new' : ''; if (x.to && x.to !== 'new') taken.add(k); }
    const box = h('div', { class: 'jn' }), foot = h('p', { class: 'bl-f', 'aria-live': 'polite' });
    const count = () => { const ch = U.sum(L, x => x.to && x.to !== 'new' ? x.ch.filter(c => c.on).length : 0), nw = L.filter(x => x.to === 'new').length, ask = L.filter(x => x.to === '').length; foot.textContent = [ch ? `${ch} ${ch === 1 ? 'informação será atualizada' : 'informações serão atualizadas'}` : '', nw ? `${nw} ${nw === 1 ? 'item novo' : 'itens novos'}` : '', ask ? `${ask} sem lugar escolhido, não ${ask === 1 ? 'entra' : 'entram'}` : ''].filter(Boolean).join('; ') || 'Tudo já está igual no app.'; };
    const draw = () => { box.replaceChildren(...L.map(x => { const col = x.type === 'pot' ? potRows(s) : s[TYPE[x.type][0]], cur = col.find(y => y.id === x.to), low = lacks(x); if (cur) { if (x.chFor !== x.to) { x.ch = diff(s, x, cur); x.chFor = x.to; } } else { x.ch = []; x.chFor = null; }
      const opts = [['', 'Escolha…'], ...(low || x.type === 'pot' ? [] : [['new', 'Adicionar como novo']]), ['skip', 'Não atualizar nada'], ...col.filter(y => y.cls !== 'proventos' && !y.potOf).map(y => [y.id, y.name + (y.ticker && y.ticker !== y.name ? ` (${y.ticker})` : '')])];
      return h('section', { class: 'jn-i', 'data-join': x.type }, h('div', { class: 'jn-h' }, h('div', null, h('b', null, x.name), h('small', { class: 'muted' }, TYPE[x.type][1])), h('label', { class: 'fld' }, h('span', null, 'Onde entra no app'), UI.input('select', x.to, v => { x.to = v || ''; draw(); }, { options: opts, label: `Onde entra ${x.name}` }))),
        x.warn ? UI.note('Os números lidos não fecham entre si. Compare com o print antes de gravar.', 'warn') : null,
        cur ? (x.ch.length ? h('ul', { class: 'jn-f' }, x.ch.map(c => h('li', null, h('label', null, UI.input('bool', c.on, v => { c.on = !!v; count(); }, { label: `${x.name}: ${LABEL[c.k][0]}` }), h('span', null, h('b', null, LABEL[c.k][0]), c.by ? h('small', { class: 'muted' }, c.by) : null)), h('span', { class: 'jn-v' }, h('small', { class: 'muted' }, c.old === null ? 'estava vazio' : `era ${show(c.k, c.old)}`), h('b', { class: 'num' }, show(c.k, c.v)))))) : h('p', { class: 'muted' }, 'Já está igual no app.'))
          : x.to === 'skip' ? null : h('ul', { class: 'jn-f' }, Object.entries(x.f).filter(([k, v]) => v !== null && v !== undefined && LABEL[k]).map(([k, v]) => h('li', null, h('span', null, LABEL[k][0]), h('b', { class: 'num' }, show(k, v))))),
        !cur && low && x.to !== 'skip' ? h('small', { class: 'muted' }, `Para adicionar como novo: ${low} Escolha um item que já existe ou envie um print mais completo.`) : null); })); count(); };
    draw(); const ok = await UI.modal('O que vai ser atualizado', h('div', { class: 'rev-body' }, box, notes.length ? h('details', null, h('summary', null, 'O que a leitura achou duvidoso'), notes.map(t => h('p', { class: 'muted' }, t))) : null, foot), [{ label: 'Cancelar', value: false }, { label: 'Atualizar', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return false; const W = L.filter(x => x.to === 'new' || (x.to && x.to !== 'skip' && x.ch.some(c => c.on))); if (!W.length) { UI.toast('Nada a atualizar.', 'info'); return true; }
    await MF.session.snapshot('Antes de atualizar por documento');
    MF.app.mutate(`Atualizado por documento: ${W.map(x => x.name).slice(0, 4).join(', ')}${W.length > 4 ? '…' : ''}`, st => { for (const x of W) if (x.to === 'new') makeNew(st, x); else put(st, x, x.to, x.ch.filter(c => c.on)); });
    UI.toast(W.length === 1 ? `${W[0].name}: atualizado.` : `${W.length} itens atualizados.`, 'ok', 6000); return true;
  }
  return { fits, itemsOf, match, diff, open };
})();
