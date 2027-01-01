/* =====================================================================
 * IMPOSTOS PELA LEI — o que é cada guia, quando vence e quanto deveria dar.
 * As regras têm data: cada competência usa a regra que valia nela.
 * Nada daqui altera um valor pago. A conta pela lei só entra na projeção
 * de um mês se a pessoa tocar em "Usar" (expense.est[mês]).
 * Quando a lei mudar: atualizar RULES, CHECKED e os testes de fisco.test.js.
 * ===================================================================== */
MF.fisco = (() => {
  'use strict';
  const U = MF.util, E = MF.engine, UI = MF.ui, { h, btn, card, note } = UI || {}, S = () => MF.session.state, M = (...a) => MF.app.mutate(...a);
  const CHECKED = '2026-12-31', BIG = 1250000, ADD = 60000;
  /* PIS/COFINS cumulativos até a competência fev/2027; CBS e IBS a partir de mar/2027 (acordo homologado no STF em 21/12/2026, ADIs 8053 e 8071,
   * ainda sujeito ao Plenário; CBS: Resolução do Senado 61/2026, 10,5% − 0,1). plus = acréscimo da presunção sobre o que passa de R$ 1,25 mi no trimestre
   * (LC 224/2025: 10%; LC 239/2026: 20%). A alíquota da CBS é fixada ano a ano: depois de 2027 o app não calcula até ser atualizado. */
  const RULES = [{ to: '2026-12', pis: 0.65, cofins: 3, plus: 10 }, { to: '2027-02', pis: 0.65, cofins: 3, plus: 20 }, { to: '2027-12', cbs: 10.4, ibs: 0.1, plus: 20 }], CBS_FROM = '2027-03';
  const ruleOf = ym => ym < '2026-01' ? null : RULES.find(r => ym <= r.to) || null;
  const CUTS = [['0', 'Sem redução'], ['30', '30%: profissão regulamentada'], ['60', '60%: saúde ou educação']], PRES = [['32', 'Serviços em geral: 32%'], ['8', 'Comércio, ou serviço hospitalar reconhecido: 8% e 12%']], REG = [['presumido', 'Lucro presumido'], ['simples', 'Simples Nacional ou MEI']];

  /* ------------------------------- datas ------------------------------- */
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), i = (19 * a + b - d - g + 15) % 30, k = c >> 2, l = (32 + 2 * e + 2 * k - i - c % 4) % 7, m = Math.floor((a + 11 * i + 22 * l) / 451), n = i + l - 7 * m + 114; return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`; }
  const FIX = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']), holiday = d => { if (FIX.has(d.slice(5))) return true; const p = easter(Number(d.slice(0, 4))); return [-48, -47, -2, 60].some(n => U.addDays(p, n) === d); };
  /** Só feriados nacionais por lei: carnaval e Corpus Christi são ponto facultativo. */
  const national = d => FIX.has(d.slice(5)) || d === U.addDays(easter(Number(d.slice(0, 4))), -2);
  const biz = d => { const w = U.weekday(d); return w !== 0 && w !== 6 && !holiday(d); }, shift = (d, n) => { while (!biz(d)) d = U.addDays(d, n); return d; };
  /** Vencimento legal no mês do pagamento. ISS muda de cidade para cidade: vale o dia da conta. */
  function due(n, pay) { return n === 'fed' ? shift(U.dateOf(pay, 25), -1) : n === 'ir' || n === 'cbs' ? shift(U.dateOf(pay, 31), -1) : n === 'esocial' ? shift(U.dateOf(pay, 20), -1) : n === 'das' ? shift(U.dateOf(pay, 20), 1) : null; }

  /* ------------------------------- conta ------------------------------- */
  const lines = s => s.expenses.filter(e => e.revTax && e.active !== false);
  const cfg = s => { const f = s.fisco || {}, W = E.workOf(s).preset; return { regime: f.regime || (lines(s).some(e => E.taxNature(e.name) === 'das') ? 'simples' : 'presumido'), cut: U.isNum(f.cut) ? f.cut : W === 'medicina' ? 60 : W === 'direito' ? 30 : 0, pres: f.pres === 8 ? 8 : 32, iss: U.isNum(f.iss) ? f.iss : null }; };
  /** Faturamento de um mês: notas emitidas; senão, o que o contador usou na guia do COFINS; senão, os recebimentos lançados. */
  function revenue(s, ym) {
    const n = (s.medFiscal || []).find(x => x.ym === ym && x.gross > 0); if (n) return { v: n.gross, src: 'notas emitidas' };
    const pay = U.addM(ym, 1), g = lines(s).map(e => (e.taxParts || {})[pay]).find(p => p && p.cofins > 0), r = ruleOf(ym); if (g && r && r.cofins) return { v: U.r2(g.cofins / r.cofins * 100), src: 'guia do PIS e COFINS' };
    const L = E.medEntriesOf(s, ym).filter(e => e.status === 'recebido' && e.taxPct !== 0); return L.length ? { v: U.r2(U.sum(L, e => e.gross)), src: 'recebimentos lançados', part: ym >= U.ymNow() } : null;
  }
  /** Alíquota do ISS: a informada ou a que sai das próprias guias (sempre entre 2% e 5%). */
  function issPct(s) { const c = cfg(s); if (c.iss !== null) return c.iss; const e = lines(s).find(x => E.taxNature(x.name) === 'iss'); if (!e) return null; for (const [pay, v] of Object.entries(e.actuals || {}).sort().reverse()) { const r = revenue(s, U.addM(pay, -1)); if (!r || !(v > 0) || r.src === 'recebimentos lançados') continue; const p = Math.round(v / r.v * 1e4) / 100; if (p >= 1.95 && p <= 5.05) return Math.round(p * 10) / 10; } return null; }
  /** IRPJ e CSLL do trimestre sobre o faturamento de cada um dos três meses. */
  function irpj(total, ym, pres = 32) {
    const r = ruleOf(ym); if (!r) return null; const over = Math.max(0, total - BIG), k = 1 + r.plus / 100, base = p => ((total - over) * p + over * p * k) / 100, bi = base(pres === 8 ? 8 : 32), bc = base(pres === 8 ? 12 : 32);
    return { irpj: U.r2(bi * 0.15 + Math.max(0, bi - ADD) * 0.1), csll: U.r2(bc * 0.09), v: U.r2(U.r2(bi * 0.15 + Math.max(0, bi - ADD) * 0.1) + U.r2(bc * 0.09)) };
  }
  const cbsPct = (r, cut) => (r.cbs + r.ibs) * (1 - cut / 100);
  /** Quanto a lei daria para a guia que vence em pay. null = falta dado ou regra. */
  function calc(s, n, pay) {
    const c = cfg(s); if (c.regime !== 'presumido') return null; const comp = U.addM(pay, -1), r = ruleOf(comp); if (!r) return null;
    if (n === 'ir') { const Q = [3, 2, 1].map(k => U.addM(pay, -k)), R = Q.map(m => revenue(s, m)), got = R.filter(Boolean); if (!got.length) return null; const t = U.r2(U.sum(got, x => x.v)), x = irpj(t, comp, c.pres); return { v: x.v, rev: t, miss: Q.filter((m, i) => !R[i]), part: got.some(y => y.part), how: `IRPJ ${U.brl(x.irpj)} e CSLL ${U.brl(x.csll)}`, src: [...new Set(got.map(y => y.src))].join(' e ') }; }
    const R = revenue(s, comp); if (!R) return null; const out = (p, how) => ({ v: U.r2(R.v * p / 100), rev: R.v, miss: [], part: !!R.part, how, src: R.src });
    if (n === 'iss') { const p = issPct(s); return p === null ? null : out(p, `${U.numMax(p, 2)}% de ISS`); }
    if ((n === 'fed' || n === 'cbs') && r.cofins) return out(r.pis + r.cofins, `PIS ${U.numMax(r.pis, 2)}% e COFINS ${r.cofins}%`);
    if (n === 'fed' || n === 'cbs') { const p = cbsPct(r, c.cut); return { ...out(p, `CBS e IBS de ${U.numMax(p, 2)}%, antes dos créditos`), cbs: true }; }
    return null;
  }
  /** Imposto da empresa sobre cada R$ 100 faturados, na competência. */
  function rate(s, ym = U.ymNow()) { const c = cfg(s), r = ruleOf(ym), i = issPct(s); if (c.regime !== 'presumido' || !r || i === null) return null; const x = irpj(100, ym, c.pres), ir = c.pres === 8 ? 8 * 0.15 + 12 * 0.09 : 32 * 0.24; void x; const f = r.cofins ? r.pis + r.cofins : cbsPct(r, c.cut); return { iss: i, fed: U.r2(f), ir: U.r2(ir), total: U.r2(i + f + ir) }; }
  /** Explicação curta de cada guia. */
  function what(s, n, pay) {
    const c = cfg(s), r = ruleOf(U.addM(pay, -1)), cbs = r && r.cbs;
    return n === 'iss' ? 'Imposto da cidade sobre serviços, de 2% a 5% do faturamento do mês anterior.' : n === 'das' ? 'Guia única do Simples: junta os impostos da empresa, conforme o faturamento dos últimos 12 meses.' : n === 'ir' ? `Imposto sobre o lucro do trimestre. No lucro presumido, a lei considera lucro ${c.pres === 8 ? '8% (IRPJ) e 12% (CSLL)' : '32%'} do faturamento.`
      : n === 'esocial' ? 'INSS e FGTS de quem trabalha na sua casa. É despesa pessoal, não é imposto da empresa. As guias que vencem em dezembro e janeiro costumam vir maiores por causa do 13º.' : n === 'fed' && !cbs ? 'PIS e COFINS sobre o faturamento do mês anterior. A mesma guia pode trazer INSS.' : 'CBS e IBS, que substituem PIS e COFINS a partir das vendas de março de 2027.';
  }

  /* ---------------------- troca do PIS/COFINS pela CBS ---------------------- */
  const swapPay = U.addM(CBS_FROM, 1), needSwap = s => cfg(s).regime === 'presumido' && !lines(s).some(e => E.taxNature(e.name) === 'cbs') ? lines(s).find(e => E.taxNature(e.name) === 'fed' && (!e.endYM || e.endYM >= swapPay)) || null : null;
  async function swap() {
    const s = S(), e = needSwap(s); if (!e) return false; const c = cfg(s), r = ruleOf(CBS_FROM), p = cbsPct(r, c.cut), last = [0, 1, 2, 3].map(k => revenue(s, U.addM(U.ymNow(), -k))).find(x => x && !x.part), v = last ? U.r2(last.v * p / 100) : 0;
    const ok = await UI.modal('PIS e COFINS dão lugar à CBS', h('div', null, h('p', null, `As vendas até fevereiro de 2027 ainda pagam PIS e COFINS: a última guia vence em ${U.fmtDate(due('fed', '2027-03'))}. As de março em diante pagam CBS e IBS, com a primeira guia em ${U.fmtDate(due('cbs', swapPay))}.`), h('p', null, `Alíquota usada: ${U.numMax(p, 2)}%${c.cut ? `, já com a redução de ${c.cut}%` : ''}, antes de descontar créditos.${v ? ` Com ${U.brl(last.v)} de faturamento, daria perto de ${U.brl(v)}.` : ''}`), h('p', { class: 'muted' }, `"${e.name}" fica até março e nasce a conta "CBS e IBS" em abril. A data de março vem de um acordo que o Plenário do STF ainda vai julgar. Confirme com o contador a redução que vale para você.`)), [{ label: 'Agora não', value: false }, { label: 'Preparar a troca', cls: 'primary', value: true }]);
    if (!ok) return false; M('PIS e COFINS trocados por CBS e IBS a partir de abril de 2027', st => { const o = st.expenses.find(x => x.id === e.id); o.endYM = '2027-03'; st.expenses.push({ id: U.uid(), name: 'CBS e IBS', amount: v, category: o.category, scope: 'profissional', partnerShare: 0, growth: 'nenhum', variable: true, revTax: 1, actuals: {}, dueDay: 31, dues: { [swapPay]: due('cbs', swapPay) }, months: [], active: true, startYM: swapPay, prov: 'inf' }); });
    UI.toast('Troca preparada. PIS e COFINS vão até março; CBS e IBS começam em abril.', 'ok', 6000); return true;
  }

  /* -------------------------------- tela -------------------------------- */
  /** A próxima guia em aberto de cada imposto: projeção do app ao lado da conta pela lei. */
  function rows(s) {
    const cur = U.ymNow(), out = [];
    for (const e of s.expenses) { const n = MF.bills.nat(e.name); if (e.active === false || !(e.revTax || n === 'esocial') || !n || n === 'contador') continue;
      for (let k = 0; k < 4; k++) { const pay = U.addM(cur, k); if (!E.expenseActive(e, pay) || s.paidMarks[`exp:${e.id}:${pay}`]) continue; const va = E.variableAmount(e, pay), law = e.revTax ? calc(s, n, pay) : null; out.push({ e, n, pay, v: va.value, basis: va.basis, real: va.real, law, due: (e.dues || {})[pay] || due(n, pay) || E.dueOf(e, pay) }); break; } }
    return out.sort((a, b) => String(a.due || '9') < String(b.due || '9') ? -1 : 1);
  }
  const usable = x => x.law && !x.real && !x.law.miss.length && !x.law.part && Math.abs(x.law.v - x.v) > Math.max(1, x.law.v * 0.02);
  async function setup() {
    const s = S(), c = cfg(s), i = issPct(s), v = await UI.form('Como a sua empresa paga imposto', [{ key: 'regime', label: 'Regime', type: 'select', options: REG, full: true }, { key: 'iss', label: 'ISS da sua cidade', type: 'pct', help: 'De 2% a 5%. Vazio: o app descobre pelas guias.' }, { key: 'pres', label: 'Lucro presumido sobre', type: 'select', options: PRES, help: 'O enquadramento hospitalar depende de requisitos: confirme com o contador.' }, { key: 'cut', label: 'Redução da CBS e do IBS (2027)', type: 'select', options: CUTS, full: true, help: 'Advogados, engenheiros, contadores e outras profissões regulamentadas têm 30%. Serviços de saúde e educação listados na lei, 60%.' }], { regime: c.regime, iss: c.iss ?? i, pres: String(c.pres), cut: String(c.cut) });
    if (!v) return false; if (U.isNum(v.iss) && (v.iss < 2 || v.iss > 5)) { UI.toast('O ISS fica entre 2% e 5%. Confira a alíquota.', 'err'); return false; } M('Regime de impostos da empresa', st => { st.fisco = { regime: v.regime, pres: Number(v.pres), cut: Number(v.cut), ...(U.isNum(v.iss) ? { iss: v.iss } : {}) }; }); return true;
  }
  const lucros = (s, ym) => { const off = E.pjAccountIds(s); return U.r2(U.sum(s.transactions.filter(t => t.kind === 'lucro' && t.dir === 'entrada' && !t.planned && !off.has(t.accountId) && U.ymOf(t.date) === ym), t => t.amount)); };
  function cardFor(s) {
    const L = rows(s); if (!L.length) return null; const T = rate(s), A = s.assumptions, big = lucros(s, U.ymNow()), co = L.some(x => x.e.revTax), old = U.daysBetween(CHECKED, U.today()) > 120, sw = co && needSwap(s);
    return card('Impostos e encargos: o que vem', [h('p', { class: 'muted' }, 'A projeção repete a última guia até o pagamento aparecer no banco. Ao lado, quanto a lei daria com o seu faturamento.'),
      h('ul', { class: 'fw-l fisco' }, L.map(x => h('li', { 'data-tax': x.n }, h('div', null, h('b', null, x.e.name), h('small', null, x.due ? `Vence em ${U.fmtDate(x.due)}. ` : '', what(s, x.n, x.pay)),
        x.law ? h('small', null, `Pela lei: ${U.brl(x.law.v)} (${x.law.how}), sobre ${U.brl(x.law.rev)} de ${x.law.src}${x.law.part ? ', com o mês ainda aberto' : ''}${x.law.miss.length ? `. Falta o faturamento de ${x.law.miss.map(U.ymLabel).join(' e ')}` : ''}.`) : x.e.revTax && x.n !== 'das' && cfg(s).regime === 'presumido' ? h('small', null, x.n === 'iss' && issPct(s) === null ? 'Informe a alíquota do ISS para o app calcular.' : 'Sem faturamento lançado para calcular pela lei.') : null,
        usable(x) ? h('div', { class: 'btns' }, btn(`Usar ${U.brl(x.law.v)} na projeção`, () => M(`${x.e.name}: projeção pela lei em ${U.ymLabel(x.pay)}`, st => { const e = st.expenses.find(y => y.id === x.e.id); e.variable = true; (e.est = e.est || {})[x.pay] = x.law.v; }), 'sm')) : null),
      h('div', { class: 'fw-v' }, h('b', { class: 'num' }, x.v > 0 ? U.brl(x.v) : 'sem valor'), h('small', null, x.v > 0 ? x.real ? 'valor da guia' : x.basis : 'a informar'))))),
      T && co ? h('p', null, `De cada R$ 100,00 faturados, a empresa paga ${U.brl(T.total)}: ISS ${U.brl(T.iss)}, PIS e COFINS ${U.brl(T.fed)}, IRPJ e CSLL ${U.brl(T.ir)}.`, Math.abs(T.total - (A.medTaxPct || 0)) >= 0.5 ? ` O app desconta ${U.numMax(A.medTaxPct || 0, 2)}% dos seus recebimentos.` : '') : null,
      T && co && Math.abs(T.total - (A.medTaxPct || 0)) >= 0.5 ? h('div', { class: 'btns' }, btn(`Descontar ${U.numMax(T.total, 2)}%`, () => M('Imposto sobre recebimentos pela lei', st => { st.assumptions.medTaxPct = T.total; }), 'sm')) : null,
      sw ? h('div', { class: 'banner info' }, h('span', null, h('b', null, 'Muda em março de 2027: '), 'PIS e COFINS acabam e entra a CBS.'), btn('Preparar a troca', () => swap(), 'sm primary')) : null,
      big >= 40000 ? note(`A empresa já passou ${U.brl(big)} de lucro para você neste mês. Acima de R$ 50.000,00 no mês, há retenção de 10% sobre o total (Lei 15.270/2025).`, 'warn') : null,
      co ? h('div', { class: 'btns' }, btn('Regime e alíquotas', () => setup(), 'sm ghost', 'settings')) : null,
      h('p', { class: 'muted' }, `Regras conferidas em ${U.fmtDate(CHECKED)}${old ? '. Já faz tempo: confirme com o contador' : ''}. É uma conferência; a guia do contador é a que vale.`)], { icon: 'file', anchor: 'fisco' });
  }
  function nudges(s) {
    const go = () => MF.app.goTo('despesas', { ui: { despTab: 'fixas' }, anchor: 'fisco' }), out = [], today = U.today();
    for (const x of rows(s)) if (x.n === 'ir' && !(x.v > 0) && x.due && U.daysBetween(today, x.due) >= 0 && U.daysBetween(today, x.due) <= 35) out.push({ k: 'fisco', t: 'IRPJ e CSLL do trimestre: reserve o valor', sub: `vence em ${U.fmtDate(x.due).slice(0, 5)}${x.law ? `; pela lei, perto de ${U.brl(x.law.v)}${x.law.part || x.law.miss.length ? ' até agora' : ''}` : ''}`, act: ['Ver', go] });
    if (today >= '2027-02-10' && needSwap(s)) out.push({ k: 'fisco', t: 'PIS e COFINS dão lugar à CBS', sub: 'vale para as vendas de março de 2027', act: ['Preparar', () => swap()] });
    return out;
  }
  return { CHECKED, RULES, holiday, national, biz, due, cfg, revenue, issPct, irpj, calc, rate, rows, needSwap, swap, setup, card: cardFor, nudges };
})();
