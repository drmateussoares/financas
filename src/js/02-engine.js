/* =====================================================================
 * MOTOR DE CÁLCULO — funções puras (sem DOM). Toda fórmula usada na tela
 * está aqui e é descrita no app ("Como calculamos").
 * ===================================================================== */
MF.engine = (() => {
  const U = MF.util;
  const pctv = p => (U.isNum(p) ? p : 0) / 100;
  const monthlyRate = annualPct => U.isNum(annualPct) ? Math.pow(1 + annualPct / 100, 1 / 12) - 1 : 0;
  /** Quantos "janeiros de reajuste" ocorreram depois de `fromYM` (exclusive) até `ym` (inclusive), não antes de `startYM`. */
  function yearSteps(fromYM, ym, startYM) {
    if (!fromYM || ym <= fromYM) return 0;
    let k = 0; let y = Number(fromYM.slice(0, 4)) + (fromYM.slice(5) === '01' ? 0 : 1);
    for (; ; y++) { const j = `${y}-01`; if (j > ym) break; if (j > fromYM && (!startYM || j >= startYM)) k++; }
    return k;
  }

  /* ----------------------------- DÍVIDAS ----------------------------- */
  const debtStartYM = d => d.nextDue ? U.ymOf(d.nextDue) : null;
  function debtEndYM(d) {
    const s = debtStartYM(d); const e = d.endYM || ((s && U.isNum(d.remaining)) ? U.addM(s, d.remaining - 1) : null);
    // simEndYM: só em simulações (quitação/amortização num mês futuro)
    return d.simEndYM && (!e || d.simEndYM < e) ? d.simEndYM : e;
  }
  function debtRemainingFrom(d, ym) {
    const s = debtStartYM(d), e = debtEndYM(d); if (!s || !e) return U.isNum(d.remaining) ? d.remaining : null;
    if (ym > e) return 0; return U.diffM(ym < s ? s : ym, e) + 1;
  }
  const debtActive = (d, ym) => { if (d.active === false) return false; const s = debtStartYM(d), e = debtEndYM(d); return !!s && !!e && ym >= s && ym <= e; };
  const debtRate = d => U.isNum(d.rateMonthlyPct) ? d.rateMonthlyPct / 100 : (U.isNum(d.rateAnnualPct) ? monthlyRate(d.rateAnnualPct) : null);
  const debtCET = d => U.isNum(d.cetAnnualPct) ? d.cetAnnualPct : (U.isNum(d.cetMonthlyPct) ? (Math.pow(1 + d.cetMonthlyPct / 100, 12) - 1) * 100 : (U.isNum(d.rateAnnualPct) ? d.rateAnnualPct : null));
  const annuityFactor = (i, n) => i === 0 ? n : (1 - Math.pow(1 + i, -n)) / i;
  /** Valor presente das parcelas restantes à taxa contratual (estimativa do saldo devedor). */
  function debtPV(d, ym = U.ymNow()) {
    const i = debtRate(d), n = debtRemainingFrom(d, ym);
    if (i === null || !U.isNum(n) || !U.isNum(d.payment)) return null;
    return U.r2(d.payment * annuityFactor(i, n));
  }
  const debtNominal = (d, ym = U.ymNow()) => { const n = debtRemainingFrom(d, ym); return U.isNum(n) && U.isNum(d.payment) ? U.r2(n * d.payment) : null; };

  /** Tabela Price: parcela constante PMT = PV·i / (1 − (1+i)^−n) */
  function price(pv, i, n) {
    const pmt = i === 0 ? pv / n : pv * i / (1 - Math.pow(1 + i, -n));
    const rows = []; let bal = pv;
    for (let k = 1; k <= n; k++) {
      const juros = bal * i; let amort = pmt - juros; if (k === n) amort = bal;
      bal = bal - amort; rows.push({ k, parcela: amort + juros, juros, amort, saldo: Math.max(0, bal) });
    }
    return { pmt, rows, totalJuros: U.sum(rows, r => r.juros), totalPago: U.sum(rows, r => r.parcela) };
  }
  /** SAC: amortização constante A = PV/n; juros sobre o saldo. */
  function sac(pv, i, n) {
    const A = pv / n, rows = []; let bal = pv;
    for (let k = 1; k <= n; k++) { const juros = bal * i; bal -= A; rows.push({ k, parcela: A + juros, juros, amort: A, saldo: Math.max(0, bal) }); }
    return { pmt: rows[0] ? rows[0].parcela : 0, rows, totalJuros: U.sum(rows, r => r.juros), totalPago: U.sum(rows, r => r.parcela) };
  }
  /** Amortização extraordinária E hoje, comparando reduzir prazo x reduzir parcela (sistema Price). */
  function prepay(pv, i, n, pmt, E) {
    const base = { totalPago: pmt * n, juros: pmt * n - pv };
    const pv2 = Math.max(0, pv - E);
    if (pv2 <= 0.005) return { base, quitacao: true, economia: pmt * n - pv };
    // reduzir prazo: mesma parcela, n' = −ln(1 − PV'·i/PMT)/ln(1+i)
    const nPrazo = i === 0 ? pv2 / pmt : -Math.log(1 - pv2 * i / pmt) / Math.log(1 + i);
    const nInt = Math.ceil(nPrazo - 1e-9);
    const sched = price(pv2, i, nInt); // parcela levemente diferente; usamos fluxo exato abaixo
    let bal = pv2, pagoPrazo = 0;
    for (let k = 1; k <= nInt; k++) { const j = bal * i; const p = Math.min(pmt, bal + j); pagoPrazo += p; bal = bal + j - p; }
    const pmtParcela = i === 0 ? pv2 / n : pv2 * i / (1 - Math.pow(1 + i, -n));
    return {
      base, quitacao: false,
      prazo: { novasParcelas: nInt, mesesEconomizados: n - nInt, totalPago: pagoPrazo + E, economia: pmt * n - (pagoPrazo + E) },
      parcela: { novaParcela: pmtParcela, reducaoMensal: pmt - pmtParcela, totalPago: pmtParcela * n + E, economia: pmt * n - (pmtParcela * n + E) },
      _sched: sched,
    };
  }
  /** Avalanche (maior taxa primeiro) x Bola de neve (menor saldo primeiro). Parcelas liberadas viram aporte extra. */
  function payoffPlan(debts, extra, method, startYM = U.ymNow()) {
    let ds = debts.map(d => ({ id: d.id, name: d.name, i: debtRate(d), bal: debtPV(d, startYM), pmt: d.payment, paidOffYM: null, juros: 0 }))
      .filter(d => d.i !== null && U.isNum(d.bal) && d.bal > 0);
    const order = method === 'avalanche' ? (a, b) => b.i - a.i : method === 'fluxo' ? (a, b) => b.pmt / b.bal - a.pmt / a.bal : (a, b) => a.bal - b.bal;
    let ym = startYM, totalJuros = 0, guard = 0; const schedule = [];
    while (ds.some(d => d.bal > 0.005) && guard++ < 600) {
      let pool = extra; const before = Object.fromEntries(ds.map(d => [d.id, d.bal]));
      for (const d of ds) if (d.bal > 0.005) { const j = d.bal * d.i; d.juros += j; totalJuros += j; d.bal += j; const p = Math.min(d.pmt, d.bal); d.bal -= p; if (d.bal <= 0.005) { d.bal = 0; d.paidOffYM = ym; pool += d.pmt - p; } }
      for (const d of ds) if (d.bal <= 0.005 && d.paidOffYM && d.paidOffYM !== ym) pool += d.pmt; // parcelas liberadas
      const targets = ds.filter(d => d.bal > 0.005).sort(order);
      const alloc = {};
      for (const t of targets) { if (pool <= 0) break; const p = Math.min(pool, t.bal); t.bal -= p; pool -= p; alloc[t.id] = (alloc[t.id] || 0) + p; if (t.bal <= 0.005) { t.bal = 0; t.paidOffYM = ym; } }
      schedule.push({ ym, extra: alloc, extraTotal: U.sum(Object.values(alloc), v => v), unused: Math.max(0, pool), paidOff: ds.filter(d => d.paidOffYM === ym && before[d.id] > 0.005).map(d => d.id), bal: Object.fromEntries(ds.map(d => [d.id, d.bal])) });
      ym = U.addM(ym, 1);
    }
    return { method, totalJuros, months: guard, schedule, debts: ds.map(d => ({ id: d.id, name: d.name, paidOffYM: d.paidOffYM, juros: d.juros, pmt: d.pmt })) };
  }

  /* ----------------------------- SALÁRIO ----------------------------- */
  const latestPayslip = (s, ym) => {
    const withItems = s.payslips.filter(p => p.items && p.items.length && p.kind !== 'natalina').sort((a, b) => a.comp < b.comp ? 1 : -1);
    return withItems.find(p => !ym || p.comp <= ym) || withItems[withItems.length - 1] || null;
  };
  /** Holerite projetado: rubricas que "crescem" recebem o reajuste anual; empréstimos somem quando a dívida termina;
   *  IR ajustado pela alíquota marginal sobre o aumento da base tributável. */
  function salaryFor(s, ym) {
    const p = latestPayslip(s, ym); if (!p) return { gross: 0, deductions: 0, net: 0, loans: 0, released: 0, payDay: 22, comp: null, g: 1 };
    const A = s.assumptions;
    const k = yearSteps(p.comp, ym, A.salaryGrowthStartYM);
    const g = Math.pow(1 + pctv(A.salaryGrowthPct), k);
    let gross = 0, ded = 0, loans = 0, released = 0, deltaTax = 0, irBase = 0;
    for (const it of p.items) {
      const v = Number(it.value) || 0;
      if (it.type === 'R') { const val = it.behavior === 'cresce' ? v * g : v; gross += val; if (it.behavior === 'cresce' && it.taxable !== false) deltaTax += v * (g - 1); }
      else {
        if (it.behavior === 'emprestimo') {
          const d = s.debts.find(x => x.id === it.debtId);
          const active = !d || debtActive(d, ym) || (ym < (debtStartYM(d) || ym));
          if (active) { ded += v; loans += v; } else released += v;
        } else if (it.behavior === 'proporcional') { ded += v * g; if (it.deductible) deltaTax -= v * (g - 1); }
        else if (it.behavior === 'ir') irBase += v;
        else ded += v;
      }
    }
    const ir = irBase + Math.max(0, deltaTax) * pctv(A.irMarginalPct);
    ded += ir;
    return { gross: U.r2(gross), deductions: U.r2(ded), net: U.r2(gross - ded), loans: U.r2(loans), released: U.r2(released), ir: U.r2(ir), payDay: p.payDay || 22, comp: p.comp, g };
  }

  /* ---------------------------- MEDICINA ----------------------------- */
  const medEntriesOf = (s, ym) => s.medEntries.filter(e => U.ymOf(e.date) === ym && e.status !== 'cancelado');
  /* ---- taxa da maquininha (cartão/Pix) ----
   * Tabela em assumptions.cardFees (% sobre o bruto): pix, debito, credito1 (à vista), credito2a6, credito7a12.
   * Cada recebimento pode informar method (pix/dinheiro/debito/credito/transferencia/convenio), installments e feePct (sobrepõe).
   * Sem forma de pagamento informada (ex.: importado das notas), usa a taxa média. */
  const FEE_FREE = new Set(['dinheiro', 'transferencia', 'convenio']);
  function feeTablePct(s, method, n) {
    const F = (s.assumptions || {}).cardFees || {};
    if (FEE_FREE.has(method)) return 0;
    if (method === 'pix') return U.isNum(F.pix) ? F.pix : 0;
    if (method === 'debito') return U.isNum(F.debito) ? F.debito : null;
    if (method === 'credito') { const k = Number(n) || 1; const v = k <= 1 ? F.credito1 : k <= 6 ? F.credito2a6 : F.credito7a12; return U.isNum(v) ? v : null; }
    return null;
  }
  /** Taxa média (% do bruto) para meses projetados e recebimentos sem forma de pagamento: média ponderada dos últimos 6 meses lançados; senão, a premissa. */
  function medFeeAvgPct(s) {
    const A = s.assumptions || {}; if (A.medCardFeeAuto === false && U.isNum(A.medCardFeeAvgPct)) return { pct: A.medCardFeeAvgPct, src: 'premissa' };
    const from = U.addM(U.ymNow(), -6); let g = 0, f = 0;
    for (const e of s.medEntries || []) { if (e.status === 'cancelado' || !e.method || U.ymOf(e.date) < from) continue; const p = U.isNum(e.feePct) ? e.feePct : feeTablePct(s, e.method, e.installments); if (p === null) continue; g += e.gross || 0; f += (e.gross || 0) * p; }
    if (g > 0) return { pct: f / g, src: 'histórico (6 meses)' };
    return { pct: U.isNum(A.medCardFeeAvgPct) ? A.medCardFeeAvgPct : 0, src: U.isNum(A.medCardFeeAvgPct) ? 'premissa' : 'não informada' };
  }
  function entryFeePct(s, e, avg) { if (U.isNum(e.feePct)) return e.feePct; if (e.method) { const t = feeTablePct(s, e.method, e.installments); if (t !== null) return t; } return (avg || medFeeAvgPct(s)).pct; }
  /* ------------------- trabalho: palavras, tipos e divisões de cada pessoa ------------------- */
  const T = (...L) => L.map(([id, name, split]) => ({ id, name, ...(split ? { split } : {}) }));
  /** Modelos por profissão: só ponto de partida, tudo é editável. m = "um/uma": gênero do serviço. */
  const WORK = {
    medicina: { title: 'Medicina e saúde', area: 'Medicina', one: 'paciente', many: 'pacientes', act: 'consulta', acts: 'consultas', types: T(['consulta', 'Consulta'], ['acompanhamento', 'Acompanhamento'], ['implante', 'Implante hormonal'], ['tecnologia', 'Tecnologia', 'sp-socios'], ['procedimento', 'Procedimento'], ['pericia', 'Perícia'], ['plantao', 'Plantão'], ['outro', 'Outro']) },
    direito: { title: 'Direito', area: 'Advocacia', one: 'cliente', many: 'clientes', act: 'atendimento', acts: 'atendimentos', types: T(['honorarios', 'Honorários'], ['exito', 'Honorários de êxito'], ['mensalidade', 'Assessoria mensal'], ['audiencia', 'Audiência'], ['outro', 'Outro']) },
    beleza: { title: 'Beleza e estética', area: 'Beleza', one: 'cliente', many: 'clientes', act: 'atendimento', acts: 'atendimentos', types: T(['servico', 'Serviço'], ['pacote', 'Pacote'], ['produto', 'Venda de produto'], ['outro', 'Outro']) },
    consultoria: { title: 'Consultoria e tecnologia', area: 'Consultoria', one: 'cliente', many: 'clientes', act: 'projeto', acts: 'projetos', types: T(['projeto', 'Projeto'], ['mensalidade', 'Mensalidade'], ['hora', 'Hora técnica'], ['outro', 'Outro']) },
    aulas: { title: 'Aulas e cursos', area: 'Aulas', one: 'aluno', many: 'alunos', act: 'aula', acts: 'aulas', types: T(['aula', 'Aula'], ['mensalidade', 'Mensalidade'], ['curso', 'Curso ou material'], ['outro', 'Outro']) },
    vendas: { title: 'Comércio e vendas', area: 'Vendas', one: 'cliente', many: 'clientes', act: 'venda', acts: 'vendas', types: T(['produto', 'Produto'], ['servico', 'Serviço'], ['comissao', 'Comissão'], ['outro', 'Outro']) },
    criacao: { title: 'Arte e criação de conteúdo', area: 'Criação', one: 'cliente', many: 'clientes', act: 'trabalho', acts: 'trabalhos', types: T(['publicidade', 'Publicidade'], ['plataforma', 'Plataformas'], ['cache', 'Cachê'], ['venda', 'Venda'], ['outro', 'Outro']) },
    transporte: { title: 'Transporte e entregas', area: 'Corridas', one: 'aplicativo ou cliente', many: 'aplicativos e clientes', act: 'corrida', acts: 'corridas', types: T(['corrida', 'Corridas'], ['entrega', 'Entregas'], ['gorjeta', 'Gorjetas'], ['outro', 'Outro']) },
    outro: { title: 'Outro trabalho', area: 'Trabalho próprio', one: 'cliente', many: 'clientes', act: 'serviço', acts: 'serviços', types: T(['servico', 'Serviço'], ['produto', 'Produto'], ['mensalidade', 'Mensalidade'], ['comissao', 'Comissão'], ['outro', 'Outro']) },
  };
  /** Trabalho da pessoa. Quem já usava o app antes desta opção continua em Medicina; cofre novo começa neutro. */
  const workOf = s => s.work && Array.isArray(s.work.types) ? s.work : { ...(s.meta && s.meta.neutral ? WORK.outro : WORK.medicina), preset: s.meta && s.meta.neutral ? 'outro' : 'medicina' };
  const workTypes = s => workOf(s).types.map(t => [t.id, t.name]);
  /** Tipo de um recebimento que chega do extrato sem tipo: o primeiro da profissão da pessoa. */
  const baseType = s => { const T = workOf(s).types; return T.some(t => t.id === 'consulta') ? 'consulta' : (T[0] || { id: 'outro' }).id; };
  const techPct = s => { const v = (s.assumptions || {}).medTechPct; return U.isNum(v) ? U.clamp(v, 0, 100) : 50; };
  /** Regras de divisão. Sem nenhuma gravada, só o modelo da Medicina tem uma pronta. */
  const splitsOf = s => Array.isArray(s.splits) ? s.splits : workOf(s).preset === 'medicina' ? [{ id: 'sp-socios', name: 'Dividido com sócios', base: 'liquido', hold: 'comum', parts: [{ who: 'Sócios', mode: 'pct', v: 100 - techPct(s) }] }] : [];
  /** Guarda no recebimento uma cópia da regra: mudar a regra depois não altera o passado. */
  function setSplit(st, e, r) {
    const x = r && typeof r === 'object' ? r : splitsOf(st).find(q => q.id === r); delete e.myPct; delete e.split; if (!x || !x.parts.length) return;
    e.split = U.clone({ ...(x.id ? { id: x.id } : {}), name: x.name, base: x.base, hold: x.hold, parts: x.parts, ...((x.costs || []).length ? { costs: x.costs } : {}) });
    if (x.base === 'liquido' && !(x.costs || []).length && x.parts.every(p => p.mode === 'pct')) e.myPct = U.r2(100 - U.sum(x.parts, p => p.v)); // aparelhos com a versão anterior leem este campo
  }
  function setType(st, e, id) { const t = workOf(st).types.find(x => x.id === id), was = workOf(st).types.find(x => x.id === e.type); e.type = id; if (t && t.split) setSplit(st, e, t.split); else if (!e.split || (was && was.split && e.split.id === was.split)) setSplit(st, e, null); }
  /** Parte de cada um num recebimento. Ninguém recebe mais do que sobra depois do imposto e da taxa.
   *  costs = custos do serviço (insumo, ponteira, sala) que saem antes de dividir; reduzem só a base da divisão, porque o pagamento deles já aparece como gasto. */
  function sharesOf(e, g, tax, fee) {
    const left = Math.max(0, g - tax - fee), sp = e.split || (U.isNum(e.myPct) && e.myPct < 100 ? { base: 'liquido', hold: 'comum', name: 'Dividido com sócios', parts: [{ who: 'Sócios', mode: 'pct', v: 100 - U.clamp(e.myPct, 0, 100) }] } : null); if (!sp) return [];
    const cost = U.sum((sp.costs || []).filter(c => U.isNum(c.v)), c => c.mode === 'pct' ? g * c.v / 100 : c.v), pool = (sp.base === 'bruto' ? g : sp.base === 'taxa' ? g - fee : g - tax - fee) - cost, L = (sp.parts || []).filter(p => U.isNum(p.v)).map(p => ({ who: p.who, v: p.mode === 'fixo' ? p.v : Math.max(0, pool) * p.v / 100 })), t = U.sum(L, p => p.v), k = t > left && t > 0 ? left / t : 1;
    return L.map(p => ({ who: p.who, v: p.v * k }));
  }
  /** Líquido = bruto − imposto − taxa − parte dos outros. O que é dos outros não é renda da pessoa. */
  function entryNet(s, e, avg, taxK = 1) {
    const g = e.gross || 0, tt = e.type && !U.isNum(e.taxPct) ? workOf(s).types.find(t => t.id === e.type) : null, tax = g * (U.isNum(e.taxPct) ? e.taxPct / 100 : tt && U.isNum(tt.taxPct) ? tt.taxPct / 100 : pctv((s.assumptions || {}).medTaxPct)) * taxK, fee = g * entryFeePct(s, e, avg) / 100;
    const full = g - tax - fee, shares = sharesOf(e, g, tax, fee), partners = U.sum(shares, x => x.v); return { tax, fee, full, shares, partners, net: full - partners };
  }
  /** Acertos: quanto é de cada pessoa (recebimentos "a repassar" + acertos avulsos) e o que está guardado em comum. bal > 0 = você deve. */
  function ledger(s) {
    const P = new Map(), pots = new Map(), avg = medFeeAvgPct(s), per = w => { const k = U.norm(w).trim(); if (!P.has(k)) P.set(k, { who: w, due: 0, paid: 0, bal: 0 }); return P.get(k); }, names = new Map(splitsOf(s).map(r => [r.id, r.name]));
    const tk = new Map(), kOf = ym => { if (!tk.has(ym)) { const r = pjTaxMonth(s, ym); let k = 1; if (r && r.complete) { const t = U.sum(medEntriesOf(s, ym), e => entryNet(s, e, avg).tax); k = t > 0 ? r.total / t : 1; } tk.set(ym, k); } return tk.get(ym); };
    for (const e of s.medEntries) { if (e.status !== 'recebido') continue; const N = entryNet(s, e, avg, kOf(U.ymOf(e.date))), L = N.shares; if (!L.length) continue; const hold = e.split ? e.split.hold : 'comum';
      if (hold === 'repassar') for (const x of L) { const p = per(x.who); p.due += x.v; p.bal += x.v; }
      else if (hold === 'comum') { const id = (e.split && e.split.id) || 'sp-socios'; if (!pots.has(id)) pots.set(id, { id, name: names.get(id) || (e.split && e.split.name) || 'Dividido com sócios', in: 0, used: 0, list: [] }); const q = pots.get(id), v = U.sum(L, x => x.v); q.in += v; q.list.push({ id: e.id, date: e.date, gross: e.gross || 0, cost: U.r2(N.tax + N.fee), others: U.r2(v), mine: U.r2(N.net) }); } }
    for (const a of s.settlements || []) { if (a.kind === 'uso') { if (!pots.has(a.rule)) pots.set(a.rule, { id: a.rule, name: a.who, in: 0, used: 0, list: [] }); pots.get(a.rule).used += a.amount || 0; continue; }
      const p = per(a.who), v = a.amount || 0; if (a.kind === 'pago') { p.paid += v; p.bal -= v; } else if (a.kind === 'recebido') p.bal += v; else if (a.kind === 'devo') p.bal += v; else p.bal -= v; }
    const r = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, U.isNum(v) ? U.r2(v) : v]));
    return { people: [...P.values()].map(r).sort((a, b) => Math.abs(b.bal) - Math.abs(a.bal)), pots: [...pots.values()].map(p => r({ ...p, bal: p.in - p.used })) };
  }
  /** Dívidas e consórcios divididos com alguém contam só pela parte da pessoa (minha parte %, padrão 100). */
  const mine = (L, keys) => (L || []).map(d => { if (!U.isNum(d.myPct) || d.myPct >= 100) return d; const k = Math.max(0, d.myPct) / 100, c = { ...d }; for (const f of keys) if (U.isNum(c[f])) c[f] = c[f] * k; return c; });
  const myDebts = s => mine(s.debts, ['payment', 'balance', 'payoffQuote']), myCons = s => mine(s.consortia, ['payment', 'credit']);
  /* ------------------- impostos da PJ pagos por guia (competência) -------------------
   * Mês "completo" = tem a guia municipal (ISS) e a federal (PIS/COFINS/IRPJ/CSLL), ou um DAS do Simples,
   * ou foi marcado por você. Só então o valor real substitui a porcentagem da premissa naquele mês. */
  const FED = /pis|cofins|irpj|csll|darf|\bcbs\b/i;
  /** Tipo do imposto pelo nome: das (Simples), iss, ir (IRPJ/CSLL), fed (PIS/COFINS/DARF) ou null. */
  const taxNature = t => { const n = U.norm(t || ''); return /^das\b|\bdas$|\bdas (do )?(mei|simples)|simples nacional/.test(n) ? 'das' : /\biss(qn)?\b/.test(n) ? 'iss' : /pis\b|cofins/.test(n) ? 'fed' : /irpj|csll/.test(n) ? 'ir' : /\bcbs\b/.test(n) ? 'cbs' : /darf|impostos? federa/.test(n) && !/inss/.test(n) ? 'fed' : null; };
  /* Contas marcadas como imposto sobre o faturamento (expense.revTax = quantos meses a guia cobre: 1 ou 3).
   * A guia de um mês é do faturamento do(s) mês(es) anterior(es). Não somam nas despesas: a receita já é contada sem elas. */
  const taxMonthsOf = (e, payYM) => { const n = Number(e.revTax) || 1; return Array.from({ length: n }, (_, k) => U.addM(payYM, -(n - k))); };
  const taxLines = s => (s.expenses || []).filter(e => e.revTax);
  /** Guias lidas ou digitadas + valores reais das contas de imposto, sem contar a mesma guia duas vezes. */
  function taxGuides(s) {
    const base = s.taxPayments || [], out = [...base], nat = t => taxNature([t.type, ...(t.items || []).map(i => i.desc)].join(' '));
    for (const e of taxLines(s)) for (const [pm, v] of Object.entries(e.actuals || {})) { if (!(v > 0)) continue; const ms = taxMonthsOf(e, pm), n = taxNature(e.name);
      for (const ym of ms) { const val = U.r2(v / ms.length); if (base.some(t => t.ym === ym && (Math.abs(t.total - val) < 0.005 || Math.abs(t.total - v) < 0.005 || (n && nat(t) === n)))) continue; out.push({ id: `exp:${e.id}:${pm}:${ym}`, ym, type: e.name, total: val, dueDate: (e.dues || {})[pm] || null, paid: !!(s.paidMarks || {})[`exp:${e.id}:${pm}`], items: [], from: e.id }); } }
    return out;
  }
  function pjTaxMonth(s, ym) {
    const list = taxGuides(s).filter(t => t.ym === ym); if (!list.length) return null;
    const total = U.r2(U.sum(list, t => t.total || 0)); const kinds = list.map(t => [t.type, ...(t.items || []).map(i => i.desc)].join(' '));
    const auto = list.some(t => /\bdas\b|simples/i.test(t.type || '')) || (kinds.some(k => /\biss/i.test(k)) && kinds.some(k => FED.test(k)));
    // imposto trimestral cadastrado e ainda sem valor: o mês não está completo
    const waits = taxLines(s).filter(e => e.active !== false && Number(e.revTax) === 3 && !list.some(t => t.from === e.id || (taxNature(e.name) && taxNature([t.type, ...(t.items || []).map(i => i.desc)].join(' ')) === taxNature(e.name)))).map(e => e.name);
    const flag = (s.taxMonths || {})[ym]; const complete = flag === true || (flag !== false && auto && !waits.length);
    return { ym, total, list, complete, auto: auto && !waits.length, waits };
  }
  /** Alíquota efetiva real: impostos pagos ÷ faturamento (notas emitidas) nos meses completos. */
  function pjEffectiveTax(s, months = 12) {
    const fisc = Object.fromEntries((s.medFiscal || []).map(x => [x.ym, x.gross]));
    const yms = [...new Set(taxGuides(s).map(t => t.ym))].sort();
    const rows = yms.map(ym => { const m = pjTaxMonth(s, ym); const ents = medEntriesOf(s, ym).filter(e => e.taxPct !== 0); const gross = U.isNum(fisc[ym]) ? fisc[ym] : ents.length ? U.sum(ents, e => e.gross) : null; return { ym, tax: m.total, complete: m.complete, auto: m.auto, gross, pct: gross ? U.r2(m.total / gross * 100) : null, grossSource: U.isNum(fisc[ym]) ? 'notas' : ents.length ? 'lançamentos' : null, items: m.list }; });
    const use = rows.filter(r => r.complete && r.gross).slice(-months);
    const g = U.sum(use, r => r.gross), t = U.sum(use, r => r.tax);
    return { rows, months: use.length, pct: g ? U.r2(t / g * 100) : null };
  }
  function medFor(s, ym, scenario, startYM) {
    const A = s.assumptions, tax = pctv(A.medTaxPct);
    const ents = medEntriesOf(s, ym);
    const avg = medFeeAvgPct(s);
    if (ents.length) {
      const gross = U.sum(ents, e => e.gross); const parts = ents.map(e => entryNet(s, e, avg)); const fee = U.sum(parts, x => x.fee);
      const real = pjTaxMonth(s, ym); const t = real && real.complete ? real.total : U.sum(parts, x => x.tax);
      // com guias reais, o imposto da parte dos sócios acompanha o valor pago de verdade
      const tp = U.sum(parts, x => x.tax), k = tp > 0 ? t / tp : 1, partners = U.sum(ents, e => entryNet(s, e, avg, k).partners);
      return { gross, tax: t, fee, partners, net: gross - t - fee - partners, source: 'lançado', taxSource: real && real.complete ? 'guias' : 'premissa', received: U.sum(ents.filter(e => e.status === 'recebido'), e => e.gross) };
    }
    const sc = scenario || A.medScenario || 'real';
    let base = A.medScenarios[sc];
    if (!U.isNum(base)) base = sc === 'real' ? s.medBaseline.monthlyGross : null;
    if (!U.isNum(base)) return { gross: 0, tax: 0, fee: 0, net: 0, source: 'sem dado' };
    const k = yearSteps(startYM || U.ymNow(), ym, null);
    const gross = base * Math.pow(1 + pctv(A.medGrowthPct), k); const fee = gross * avg.pct / 100;
    return { gross, tax: gross * tax, fee, net: gross * (1 - tax) - fee, source: 'cenário ' + sc };
  }
  /** Receita recorrente (ex.: parcerias sem nota): vale como previsão só para meses FUTUROS; o mês atual usa os lançamentos reais. */
  const recurringOn = (e, ym) => e.repeat === 'mensal' && e.status !== 'cancelado' && ym > U.ymNow() && ym >= U.ymOf(e.date) && (!e.untilYM || ym <= e.untilYM);
  /** Mudanças futuras que a pessoa prevê (renda nova ou custo novo por mês). Só valem para meses futuros. */
  const plansFor = (s, ym) => ym <= U.ymNow() ? 0 : U.sum(((s.assumptions || {}).plans || []).filter(p => p.on !== false && U.isNum(p.v) && p.fromYM && ym >= p.fromYM && (!p.untilYM || ym <= p.untilYM)), p => p.v);
  const extrasFor = (s, ym) => plansFor(s, ym) + extrasOnly(s, ym);
  /** Extras avulsas: nos meses futuros, a média real (se a pessoa escolheu usar) ou o que já está lançado, o que for maior. */
  const extrasOnly = (s, ym) => { const one = U.sum(s.extraIncomes.filter(e => e.repeat !== 'mensal' && U.ymOf(e.date) === ym && e.status !== 'cancelado'), e => e.value), avg = (s.assumptions || {}).extraAvg; return U.sum(s.extraIncomes.filter(e => e.repeat === 'mensal' && recurringOn(e, ym)), e => e.value) + (ym > U.ymNow() && U.isNum(avg) ? Math.max(one, avg) : one); };

  /* ---------------------------- DESPESAS ----------------------------- */
  function growthPct(s, kind) {
    const A = s.assumptions;
    return kind === 'aluguel' ? (U.isNum(A.rentAdjPct) ? A.rentAdjPct : A.inflationPct) : kind === 'profissional' ? (U.isNum(A.profCostGrowthPct) ? A.profCostGrowthPct : A.inflationPct) : kind === 'nenhum' ? 0 : A.inflationPct;
  }
  const expenseActive = (e, ym) => e.active !== false && (!e.startYM || ym >= e.startYM) && (!e.endYM || ym <= e.endYM) && (!e.months || !e.months.length || e.months.includes(Number(ym.slice(5))));
  /** Conta mensal de valor variável (guias, energia…): valor real do mês, se houver; senão, a estimativa pela lei que a pessoa
   *  escolheu (est); senão, o último valor pago; sem nenhum, o valor digitado. A guia doméstica que vence em dezembro e janeiro
   *  traz 13º: só vale de base para os outros meses se não houver outra. */
  function variableAmount(e, ym) {
    const act = e.actuals || {}; if (U.isNum(act[ym])) return { value: act[ym], real: true, basis: 'real' };
    if (U.isNum((e.est || {})[ym])) return { value: e.est[ym], real: false, basis: 'calculado pela lei' };
    const keys = Object.keys(act).filter(k => U.isNum(act[k])).sort(), plain = /esocial|empregad|domestic/.test(U.norm(e.name || '')) && !/-(01|12)$/.test(ym) ? keys.filter(k => !/-(01|12)$/.test(k)) : [], K = plain.length ? plain : keys, last = K.filter(k => k < ym).pop() || K[0];
    if (last) return { value: act[last], real: false, basis: `igual a ${U.ymLabel(last)}` };
    return { value: Number(e.amount) || 0, real: false, basis: 'estimativa inicial' };
  }
  /* ---- valor fixo com histórico (rates), valor de um mês só (only) e parte que varia (vars: bônus, comissão) ---- */
  const ratesOf = e => (e.rates || []).length ? e.rates.slice().sort((a, b) => a.from < b.from ? -1 : 1) : [{ from: '2000-01', v: Number(e.amount) || 0 }];
  const rateOf = (e, ym) => { const L = ratesOf(e); return L.filter(r => r.from <= ym).pop() || L[0]; };
  /** Novo valor a partir de um mês. Os meses anteriores guardam o que valia neles; reajustes já agendados para depois continuam. */
  function setRate(e, v, from) {
    const L = ratesOf(e).filter(r => r.from !== from); L.push({ from, v: U.r2(v) }); L.sort((a, b) => a.from < b.from ? -1 : 1); if (L[0].from > '2000-01') L[0].from = '2000-01';
    e.rates = L.filter((r, i) => !i || r.v !== L[i - 1].v); if (e.rates.length < 2) delete e.rates, e.amount = L[0].v; else e.amount = rateOf(e, U.ymNow()).v;
  }
  /** Conserta um valor digitado errado: troca o que vale naquele mês, desde quando ele começou. */
  function fixRate(e, v, ym = U.ymNow()) { if (!(e.rates || []).length) { e.amount = U.r2(v); return; } const r = rateOf(e, ym).from; e.rates = e.rates.map(x => x.from === r ? { ...x, v: U.r2(v) } : x); e.amount = rateOf(e, U.ymNow()).v; }
  /** Quando chega o mês de um reajuste agendado, o valor atual acompanha. */
  function syncRates(s) { let n = 0; for (const e of s.expenses) if ((e.rates || []).length) { const v = rateOf(e, U.ymNow()).v; if (e.amount !== v) { e.amount = v; n++; } } return n; }
  /** Valor de uma parte que varia: quantidade × valor, % de um total ou valor direto. */
  /** Dias de trabalho de um mês: segunda a sexta (week 5) ou a sábado (6), sem os feriados nacionais. Pontos facultativos contam como dia útil. */
  function workDays(ym, week = 5) { let n = 0; for (let d = 1; d <= U.daysInMonth(ym); d++) { const x = U.dateOf(ym, d), w = U.weekday(x); if (w !== 0 && (w !== 6 || week === 6) && !(MF.fisco && MF.fisco.national(x))) n++; } return n; }
  const steady = p => p.mode === 'fixo' || p.mode === 'dias', partYM = (p, ym) => p.lag ? U.addM(ym, -1) : ym;
  /** O que uma parte vale sem ninguém informar: o fixo de sempre ou os dias do calendário. */
  const steadyAt = (p, ym) => { const q = p.mode === 'dias' ? workDays(partYM(p, ym), p.week) : 1; return { q, v: U.r2(q * (Number(p.unit) || 0)) }; };
  const partVal = (p, q) => !U.isNum(q) ? 0 : U.r2(p.mode === 'un' || p.mode === 'dias' ? q * (Number(p.unit) || 0) : p.mode === 'pct' ? q * (Number(p.unit) || 0) / 100 : q);
  /** Bônus e comissões de um mês. Mês sem informação repete a última quantidade informada, pelo valor de hoje. */
  function partsAt(e, ym) {
    let v = 0, real = true; const L = e.variable ? [] : (e.vars || []).filter(p => p.active !== false && !(steady(p) && p.from && ym < p.from)).map(p => { const m = p.m || {}, x = m[ym]; if (x) { v += x.v; return { p, q: x.q, v: x.v, real: true, auto: !!x.auto }; } if (steady(p)) { const y = steadyAt(p, ym); v += y.v; return { p, ...y, real: true, calc: true }; } const k = Object.keys(m).filter(y => y < ym).sort().pop(), w = k ? partVal(p, m[k].q) : 0; v += w; real = false; return { p, q: k ? m[k].q : null, v: w, real: false, from: k || null }; });
    return { v: U.r2(v), real: !!L.length && real, list: L };
  }
  /** Dia de vencimento no mês: o da guia, se ela trouxe outro; senão, o dia de sempre. */
  const dueOf = (e, ym) => (e.dues || {})[ym] || (e.dueDay ? U.dateOf(ym, e.dueDay) : null);
  /** taxes = impostos sobre o faturamento: há o que pagar, mas não entram na soma (a receita já é contada sem eles). */
  /** Quantas vezes o mês do reajuste (1 a 12) passou entre dois meses. */
  const anniv = (from, ym, m) => { if (ym <= from) return 0; const c = y => Number(y.slice(0, 4)) - (Number(y.slice(5)) < m ? 1 : 0); return Math.max(0, c(ym) - c(from)); };
  /** Quanto falta de uma despesa em partes que foi paga só em parte. 0 = nada falta. */
  function restOf(s, e, ym, base) { const pl = (s.payLinks || {})[`exp:${e.id}:${ym}`]; return pl && pl.v > 0 && !pl.full && base - pl.v > 0.01 && Math.abs(pl.v - (base - (Number(e.partnerShare) || 0))) > 0.02 ? U.r2(base - pl.v) : 0; }
  function expensesFor(s, ym, startYM) {
    let gross = 0, partner = 0; const items = [], taxes = [];
    for (const e of s.expenses) {
      if (!expenseActive(e, ym)) continue;
      const rt = rateOf(e, ym), st0 = startYM || U.ymNow(), fr = rt.from > st0 ? rt.from : st0, once = e.only || {}, parts = partsAt(e, ym); // a previsão de reajuste conta a partir do último valor conhecido
      const f = Math.pow(1 + pctv(growthPct(s, e.growth)), e.adjM ? anniv(fr, ym, e.adjM) : yearSteps(fr, ym, null));
      const va = e.variable ? variableAmount(e, ym) : null;
      const pl = (s.payLinks || {})[`exp:${e.id}:${ym}`], base = (U.isNum(once[ym]) ? once[ym] : rt.v * f) + parts.v, own = base - (Number(e.partnerShare) || 0) * f; // pago com valor um pouco diferente: vale o que saiu do banco
      const rest = !va && parts.list.length ? restOf(s, e, ym, base) : 0, g = va ? va.value : rest ? base : pl && pl.v > 0 && (Math.abs(pl.v - base) <= base * 0.3 || parts.list.length) && !(own < base && Math.abs(pl.v - own) < 0.02) ? pl.v : base, p = (Number(e.partnerShare) || 0) * (va ? 1 : f);
      if (e.revTax) { taxes.push({ e, gross: g, partner: 0, net: g, ...(va ? { real: va.real, basis: va.basis } : {}) }); continue; }
      gross += g; partner += p; items.push({ e, gross: g, partner: p, net: g - p, ...(parts.list.length ? { fixed: U.r2(base - parts.v), parts, rest } : {}), ...(va ? { real: va.real, basis: va.basis } : {}) });
    }
    return { gross, partner, net: gross - partner, items, taxes };
  }
  function debtsOutFor(s, ym) {
    let own = 0, third = 0; const items = [];
    // No mês corrente, a parcela já paga (vencimento antes do "próximo vencimento") ainda conta para o mês fechar certo.
    const paidThisMonth = (start, ym) => ym === U.ymNow() && start === U.addM(ym, 1);
    for (const d of myDebts(s)) { if (d.payroll || !(debtActive(d, ym) || (d.active !== false && paidThisMonth(debtStartYM(d), ym) && !d.newDebt))) continue; if (d.thirdParty) third += d.payment; else own += d.payment; items.push({ d, amount: d.payment }); }
    return { own, third, total: own + third, items };
  }
  const consStartYM = c => c.nextDue ? U.ymOf(c.nextDue) : null;
  const consEndYM = c => c.endYM || (consStartYM(c) && U.isNum(c.remaining) ? U.addM(consStartYM(c), c.remaining - 1) : null);
  function consortiaFor(s, ym, startYM) {
    let total = 0; const items = [];
    for (const c of myCons(s)) {
      const a = consStartYM(c), b = consEndYM(c); if (c.active === false || !a || ym > b) continue;
      if (ym < a && !(ym === U.ymNow() && a === U.addM(ym, 1))) continue;
      const v = c.payment * Math.pow(1 + pctv(s.assumptions.consorcioAdjPct), yearSteps(startYM || U.ymNow(), ym, null));
      total += v; items.push({ c, amount: v });
    }
    return { total, items };
  }

  /* ----------------------------- CARTÕES ----------------------------- */
  /** Meses em que um item parcelado ainda cobra. item.ym = competência da parcela item.n */
  const itemLastYM = it => it.recurring ? (it.endYM || '9999-12') : U.addM(it.ym, (it.total || 1) - (it.n || 1));
  const itemInMonth = (it, ym) => it.recurring ? (ym >= it.ym && ym <= itemLastYM(it)) : (ym >= it.ym && ym <= itemLastYM(it));
  const itemNumberAt = (it, ym) => it.recurring ? null : (it.n || 1) + U.diffM(it.ym, ym);
  /** Compromisso do cartão no mês: a fatura registrada (se houver) tem prioridade; senão soma das parcelas/recorrências.
   *  Assim nunca somamos a mesma compra duas vezes. */
  function cardMonth(s, card, ym) {
    const inv = s.cardInvoices.find(v => v.cardId === card.id && v.ym === ym && (v.status !== 'paga' || U.isNum(v.amount))); // a fatura paga continua sendo o gasto do mês; só não vence de novo
    const items = s.cardItems.filter(it => it.cardId === card.id && itemInMonth(it, ym));
    const itemsSum = U.sum(items, it => it.amount);
    if (inv) return { amount: inv.amount, source: 'fatura', invoice: inv, paid: inv.status === 'paga', items, itemsSum };
    return { amount: itemsSum, source: items.length ? 'parcelas' : 'nada', items, itemsSum };
  }
  function cardsFor(s, ym) {
    const by = pfCards(s).map(c => ({ card: c, ...cardMonth(s, c, ym) })); // fatura do cartão da empresa é paga pela PJ
    return { total: U.sum(by, x => x.amount), by };
  }
  function cardReconcile(s, card, fromYM = U.ymNow()) {
    let invoices = 0, items = 0, combined = 0; let ym = fromYM;
    for (let k = 0; k < 60; k++, ym = U.addM(ym, 1)) {
      const m = cardMonth(s, card, ym);
      if (m.invoice && (m.invoice.status === 'aberta' || ym > fromYM || m.invoice.status === 'prevista')) invoices += m.invoice.amount;
      items += m.itemsSum; combined += m.amount;
    }
    const used = U.isNum(card.used) ? card.used : null;
    return { used, invoices, items, combined, diff: used === null ? null : U.r2(used - combined) };
  }

  /* ------------------------- MÊS CONSOLIDADO ------------------------- */
  /** Entradas do extrato pessoal no mês (até o mês atual: o futuro é previsão, não extrato). */
  const bankIns = (s, ym) => { if (ym > U.ymNow()) return []; const pj = offAccountIds(s); return s.transactions.filter(t => !t.planned && t.dir === 'entrada' && U.ymOf(t.date) === ym && t.method !== 'cartao' && !pj.has(t.accountId)); };
  /** Soma só a sua parte (conta conjunta conta pela porcentagem). */
  const sumMine = (s, list) => { const sh = accShare(s); return U.sum(list, t => t.amount * sh(t.accountId)); };
  /** "Outra receita" vinda do banco: soma nas entradas do mês. O que já está em Rendas ou Medicina tem outra classificação e não entra aqui. */
  const bankIncome = (s, ym) => U.r2(sumMine(s, bankIns(s, ym).filter(t => inKind(s, ym, t) === 'receita' && !isJob(s, t))));
  /** 13º, férias, reembolso: veio de quem paga o seu salário. Soma em "Salário e extras", não em "Outras receitas". */
  const jobTx = (s, ym) => bankIns(s, ym).filter(t => inKind(s, ym, t) === 'receita' && isJob(s, t)), jobIncome = (s, ym) => U.r2(sumMine(s, jobTx(s, ym)));
  /** Quem pagou, numa forma comparável. Órgãos públicos aparecem com muitos nomes no extrato (sigla, seção, tribunal). */
  const BODIES = [['justica do trabalho', /justica do trabalho|\btrt\b|\btrt ?\d|tribunal (regional|superior) do trabalho|\btst\b/], ['justica federal', /justica federal|\btrf\b|\btrf ?\d|tribunal regional federal|secao judiciaria|\bjf ?[a-z]{2}\b/], ['justica eleitoral', /justica eleitoral|\btre\b|\btre ?[a-z]{2}\b|tribunal (regional|superior) eleitoral/], ['justica militar', /justica militar|tribunal militar/], ['tribunal de justica', /tribunal de justica|justica estadual|\btj ?[a-z]{2,3}\b/], ['tribunal de contas', /tribunal de contas|\btc[ue]\b/], ['ministerio publico', /ministerio publico|\bmp[fteu]\b/]];
  const PUBLIC = /\btribunal|justica (federal|estadual|do trabalho|eleitoral|militar)|ministerio|secretaria (de|da)|\bprefeitura|governo d|universidade federal|tesouro nacional|camara (dos|municipal)|senado federal|ordem bancaria/;
  const norm1 = d => U.norm(d || '').replace(/[^a-z0-9]+/g, ' ').trim();
  function payKey(d) { const n = norm1(d), b = BODIES.find(x => x[1].test(n)); if (b) return b[0]; const k = MF.smart ? MF.smart.partyKey(String(d || '')) : ''; return k.includes(' ') && !/^(ordem bancaria|credito salario|folha pagamento|salario|proventos|recebimento)/.test(k) ? k : ''; }
  const JOBN = 'Extra do trabalho', empCache = new WeakMap();
  /** Quem paga o salário: o que você informou, ou o nome que aparece nos depósitos iguais ao líquido do contracheque. */
  function employers(s, base) {
    const c = base ? null : empCache.get(s); if (c && c.at === s.meta.updatedAt && c.n === s.transactions.length) return c.v; const v = new Set(), add = d => { const k = payKey(d); if (k) v.add(k); };
    if (s.profile.employer) add(s.profile.employer); if (!base) for (const p of s.payers || []) if (p.as === 'extra') add(p.name);
    for (const t of s.transactions) if (t.dir === 'entrada' && !t.planned) { if (t.kindNote === JOBN && t.catOk) { if (!base) add(t.who || t.desc); } else if ((t.kind === 'ja_renda' || t.kind === 'receita') && s.payslips.some(p => { const n = U.isNum(p.net) ? p.net : p.items && p.items.length ? U.sum(p.items, i => i.type === 'R' ? i.value : -i.value) : 0; return n > 0 && Math.abs(n - t.amount) <= 1 && Math.abs(monthsApart(p.comp, U.ymOf(t.date))) <= 1; })) add(t.who || t.desc); }
    if (base) return v; empCache.set(s, { at: s.meta.updatedAt, n: s.transactions.length, v }); return v;
  }
  const monthsApart = (a, b) => { const [y, m] = a.split('-').map(Number), [z, n] = b.split('-').map(Number); return (z - y) * 12 + n - m; };
  function isJob(s, t) { if (t.kind !== 'receita' || (t.kindNote && t.kindNote !== JOBN)) return false; if (t.kindNote === JOBN && t.catOk) return true; if (t.catOk && t.notJob) return false; if (invKind(t.desc, t.dir)) return false; const k = payKey(t.who || t.desc); return !!k && employers(s).has(k); }
  /** Trava contra soma em dobro: salário ou receita extra marcados como "Outra receita" já estão no total. */
  /** O salário deste mês já caiu num outro depósito? Então este, de valor diferente, é 13º, férias ou reembolso. */
  const paidSalary = (s, ym, t) => { const n = salaryFor(s, ym).net; return n > 0 && Math.abs(n - t.amount) > Math.max(1, n * 0.005) && s.transactions.some(x => x.id !== t.id && x.dir === 'entrada' && !x.planned && U.ymOf(x.date) === ym && Math.abs(x.amount - n) <= Math.max(1, n * 0.005)); };
  function inKind(s, ym, t) {
    if (t.kind !== 'receita' || (t.catOk && t.kindNote)) return t.kind; const net = salaryFor(s, ym).net, near = v => U.isNum(v) && v > 0 && Math.abs(v - t.amount) <= Math.max(0.01, v * 0.005);
    if (net > 0 && (near(net) || /\b(salario|proventos|remuneracao|folha de pagamento)\b/.test(U.norm(t.desc || '')) && !paidSalary(s, ym, t))) return 'ja_renda';
    return s.extraIncomes.some(e => e.repeat !== 'mensal' && e.status !== 'cancelado' && near(e.value) && Math.abs(U.daysBetween(e.date, t.date)) <= 5) ? 'ja_renda' : 'receita';
  }
  /** De onde vêm as entradas do mês e o que entrou no banco sem somar (com o motivo). */
  function incomeBreakdown(s, ym) {
    const m = monthCalc(s, ym), I = bankIns(s, ym), ofK = k => I.filter(t => inKind(s, ym, t) === k), real = m.med.source === 'lançado', in_ = [], out = [];
    const nMed = medEntriesOf(s, ym).length;
    const job = jobIncome(s, ym), other = U.r2(m.extras - job); // salário e extras vêm da mesma fonte pagadora: um número só
    if (m.sal.net || job) in_.push({ n: job ? 'Salário e extras' : 'Salário', v: U.r2(m.sal.net + job), why: job ? `salário ${U.brl(m.sal.net)} + 13º, férias ou reembolsos ${U.brl(job)}` : 'do contracheque, em Rendas' });
    if (m.med.net) in_.push({ n: MF.w('Medicina'), v: m.med.net, est: !real, why: real ? `${nMed} recebimento(s) lançado(s), já sem impostos e taxas${m.med.partners > 0.5 ? ` e sem ${U.brl(m.med.partners)} de outras pessoas` : ''}` : MF.w('estimativa: ainda não há consulta lançada neste mês') });
    if (other > 0.004) in_.push({ n: 'Outras extras', v: other, why: 'lançadas em Rendas → Extras' });
    if (m.bankIn) in_.push({ n: 'Outras receitas do banco', v: m.bankIn, why: 'classificadas como "Outra receita"', ids: ofK('receita').filter(t => !isJob(s, t)).map(t => t.id) });
    for (const [k, n, why] of [['lucro', 'Lucros da sua empresa', MF.w('a renda já conta em Medicina, consulta por consulta')], ['medicina', MF.w('Pagamentos de pacientes'), MF.w('já somados acima, em Medicina')], ['ja_renda', 'Já está em Rendas', 'salário ou receita já somados acima'], ['terceiro', 'Pix de outras pessoas', 'rateios, acertos e devoluções de terceiros. Se algum for renda, mude'], ['transferencia', 'Entre contas suas', 'dinheiro seu que só mudou de conta'], ['investimento', 'Vendas e resgates de investimentos', 'era seu e só virou saldo. Dividendos, juros e rendimentos continuam somando'], ['estorno', 'Pix recusados e devoluções', 'dinheiro seu que voltou'], ['neutro', 'Outros que você descreveu', 'você disse que não somam']]) {
      const L = ofK(k); if (L.length) out.push({ k, n, v: U.r2(sumMine(s, L)), why, ids: L.map(t => t.id) }); }
    return { total: m.inflow, in: in_, out };
  }
  /** Receitas do banco que merecem conferência, com o motivo: { idDoLançamento: texto }. */
  const BACK = /\b(rejeitad|recusad|devolvid|devoluc|estorn|cancelad)/;
  /** Recebimento importado (sem a taxa) que pode ser o mesmo que você lançou à mão pelo valor cheio: Map(idImportado → lançado à mão). */
  function netTwins(s, ym) {
    const all = s.medEntries.filter(e => e.status !== 'cancelado'), link = new Set(s.transactions.map(t => t.medEntryId).filter(Boolean)), hand = all.filter(e => !e.importId && !link.has(e.id)), used = new Set(), out = new Map();
    for (const e of all.filter(e => e.importId && !e.flagOk && U.ymOf(e.date) === ym).sort((a, b) => a.date < b.date ? -1 : 1)) {
      const c = hand.filter(m => !used.has(m.id) && m.gross > 0 && e.gross / m.gross >= 0.84 && e.gross / m.gross < 0.9995 && Math.abs(U.daysBetween(m.date, e.date)) <= 3).sort((a, b) => Math.abs(U.daysBetween(a.date, e.date)) - Math.abs(U.daysBetween(b.date, e.date)) || b.gross / 1 - a.gross / 1)[0];
      if (c) { used.add(c.id); out.set(e.id, c); }
    }
    return out;
  }
  /* Aplicação automática do saldo parado (BB Rende Fácil, Invest Fácil, Aplic Aut Mais, ContaMax…): o banco aplica e resgata sozinho.
     É o mesmo dinheiro indo e voltando; só o rendimento é renda. */
  const AUTOINV = /\brende facil|\binvest ?facil|\baplic(acao)? ?aut|\bresg(ate)? ?aut|\baut ?mais\b|\bconta ?max\b/;
  const isAuto = d => { const n = U.norm(d || ''); return AUTOINV.test(n) && !/rendiment|juros|\brend pago/.test(n); };
  /**
   * Lançamento de investimento pelo texto: 'renda' (dividendo, JCP, juros, cupom, rendimento) ou 'principal'
   * (venda, resgate, amortização, vencimento, compra: patrimônio que virou saldo, ou o contrário). null = não é de investimento.
   */
  function invKind(d, dir) {
    const n = U.norm(d || ''); if (isAuto(d) || /bolsa (familia|de estudo|estudant|auxilio|atleta|capes|cnpq|pesquisa)|\bfinanciamento|\bemprestimo|consorcio/.test(n)) return null;
    const asset = /\bcdb\b|\brdb\b|\blci\b|\blca\b|\bcri\b|\bcra\b|debenture|tesouro direto|tesouro (selic|ipca|prefixado|renda|educa)|\bntn|\blft\b|\bltn\b|\bbolsa\b|\bpregao\b|\bacoes\b|\bcotas?\b|\bfii\b|\betfs?\b|\bfundos?\b|renda fixa|\bativos?\b|\btitulos?\b/.test(n);
    const back = /amortizac|\bresgate|venciment|\bvenda|\bcompra|operac\w* em bolsa|liquidac|nota de (corretagem|negociacao)/.test(n);
    if (dir === 'entrada' && !back && (/dividendo|\bjcp\b|juros (s\/?|sobre) ?(o )?capital|\bcupo[mn]/.test(n) || (asset && /rendiment|\bjuros\b|\bprovento/.test(n)))) return 'renda';
    if (/operac\w* em bolsa|nota de (corretagem|negociacao)|\bpregao\b/.test(n) || (asset && (back || /\baplicac/.test(n)))) return 'principal';
    return null;
  }
  /** Vaivém de nome desconhecido: a mesma descrição entra e sai várias vezes da MESMA conta, em volumes parecidos, sem ser Pix, compra ou pagamento. */
  const sweepKey = d => { const n = U.norm(d || ''); return /\bpix\b|\bted\b|\bdoc\b|transf|pag|pgto|compra|boleto|deposito|saque|estorn|devol|liberacao|venda|receb|tarifa|salario|provento|ordem|rendiment|juros/.test(n) ? '' : n.replace(/[^a-z ]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' '); };
  function sweepKeys(list) {
    const m = new Map(), out = new Set(); for (const t of list) { const k = sweepKey(t.desc); if (k.length < 5) continue; const x = m.get(k) || { entrada: 0, saida: 0, ni: 0, no: 0 }; x[t.dir] += t.amount; x[t.dir === 'saida' ? 'no' : 'ni']++; m.set(k, x); }
    for (const [k, x] of m) if (x.ni >= 2 && x.no >= 2 && Math.min(x.entrada, x.saida) >= 1000 && Math.max(x.entrada, x.saida) <= 3 * Math.min(x.entrada, x.saida)) out.add(k); return out;
  }
  function incomeFlags(s, ym) {
    const f = {}, near = (a, b, d) => Math.abs(U.daysBetween(a, b)) <= d, eq = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.005;
    const outs = s.transactions.filter(t => !t.planned && t.dir === 'saida' && t.method !== 'cartao' && !isAuto(t.desc));
    for (const t of bankIns(s, ym).filter(t => inKind(s, ym, t) === 'receita')) {
      if (BACK.test(U.norm(t.desc || ''))) { f[t.id] = 'parece Pix recusado ou devolução: não é receita'; continue; }
      if (s.medEntries.some(e => e.status !== 'cancelado' && eq(e.gross, t.amount) && near(e.date, t.date, 3))) { f[t.id] = MF.w('mesmo valor de um recebimento em Medicina: pode estar em dobro'); continue; }
      const o = outs.find(x => eq(x.amount, t.amount) && near(x.date, t.date, 3)); if (o) { const a = s.accounts.find(x => x.id === o.accountId); f[t.id] = `o mesmo valor saiu ${a ? 'de "' + a.name + '"' : 'de uma conta'} em ${U.fmtDate(o.date)}: transferência ou devolução?`; }
    }
    const E = medEntriesOf(s, ym); E.forEach((e, i) => { if (e.flagOk) return; const d = E.find((x, j) => j < i && eq(x.gross, e.gross) && near(x.date, e.date, 1) && !(x.importId && x.importId === e.importId)); if (d) f[e.id] = 'mesmo valor e dia de outro recebimento: confira se não é o mesmo'; });
    for (const [id, m] of netTwins(s, ym)) if (!f[id]) f[id] = `pode ser "${m.source || 'recebimento'}" de ${U.fmtDate(m.date)} (${U.brl(m.gross)}), que você lançou à mão, já sem a taxa`;
    for (const t of s.transactions) if (t.flagOk) delete f[t.id];
    return f;
  }
  /** Lucros recebidos no mês acima do que há lançado em Medicina: provável consulta faltando. null = nada a apontar. */
  function profitGap(s, ym) {
    const lucro = sumMine(s, bankIns(s, ym).filter(t => t.kind === 'lucro')); if (!lucro) return null;
    const med = medFor(s, ym), net = med.source === 'lançado' ? med.net : 0, gap = U.r2(lucro - net); return gap > Math.max(50, lucro * 0.02) ? { lucro: U.r2(lucro), net: U.r2(net), gap } : null;
  }
  function monthCalc(s, ym, scenario, startYM) {
    const sal = salaryFor(s, ym), med = medFor(s, ym, scenario, startYM), extras = extrasFor(s, ym) + jobIncome(s, ym), bankIn = bankIncome(s, ym);
    const exp = expensesFor(s, ym, startYM), debts = debtsOutFor(s, ym), cons = consortiaFor(s, ym, startYM), cards = cardsFor(s, ym);
    const A = s.assumptions;
    const variable = A.includeVariableBudget && U.isNum(A.variableBudget) ? A.variableBudget * Math.pow(1 + pctv(A.inflationPct), yearSteps(startYM || U.ymNow(), ym, null)) : 0;
    const inflow = sal.net + med.net + extras + bankIn;
    const outflow = exp.net + debts.total + cons.total + cards.total + variable;
    const result = inflow - outflow;
    const tax = pctv(A.medTaxPct);
    const medNeededGross = Math.max(0, (outflow - sal.net - extras - bankIn) / (1 - tax - medFeeAvgPct(s).pct / 100));
    return { ym, sal, med, extras, bankIn, exp, debts, cons, cards, variable, inflow, outflow, result, medNeededGross, partnerShare: exp.partner };
  }

  /* --------------------- SALDOS / PATRIMÔNIO ATUAL ------------------- */
  const CLASSES = { rv_br: 'Ações Brasil', rv_global: 'Renda variável global', fii: 'FIIs', fundos: 'Fundos', rf_ipca: 'Renda fixa IPCA+', rf_pos: 'Renda fixa pós (Selic/CDI)', rf_pre: 'Renda fixa prefixada', previdencia: 'Previdência', proventos: 'Proventos a receber' };
  const invValue = i => U.isNum(i.value) ? i.value : (U.isNum(i.qty) && U.isNum(i.price) ? i.qty * i.price : 0);
  const invCost = i => U.isNum(i.invested) ? i.invested : (U.isNum(i.qty) && U.isNum(i.avgPrice) ? i.qty * i.avgPrice : null);
  function cryptoValueBRL(c, s) {
    if (U.isNum(c.priceBRL)) return c.qty * c.priceBRL;
    if (U.isNum(c.priceUSD) && U.isNum(s.fx.usdbrl)) return c.qty * c.priceUSD * s.fx.usdbrl;
    return null;
  }
  /** Contas/cartões pessoais (PF). Os da empresa (PJ) ficam fora das contas pessoais, a menos que você peça para somar. */
  const isPJ = x => !!x && x.holder === 'pj';
  const pfCards = s => s.cards.filter(c => !isPJ(c));
  function balances(s) {
    const withPJ = !!(s.settings && s.settings.pjInNetWorth), sh = accShare(s), mine = s.accounts.filter(a => isPJ(a) ? withPJ : sh(a.id) > 0).map(a => isPJ(a) ? a : { ...a, balance: (a.balance || 0) * sh(a.id) });
    const bank = U.sum(mine.filter(a => a.kind !== 'corretora'), a => a.balance);
    const broker = U.sum(mine.filter(a => a.kind === 'corretora'), a => a.balance);
    const pjCash = U.sum(s.accounts.filter(isPJ), a => a.balance), pjCardsOpen = U.sum(s.cards.filter(isPJ), c => U.isNum(c.used) ? c.used : 0);
    const invest = U.sum(s.investments, invValue);
    const cryptoVals = s.crypto.map(c => cryptoValueBRL(c, s));
    const crypto = U.sum(cryptoVals.filter(U.isNum)); const cryptoUnknown = cryptoVals.some(v => v === null);
    const funpresp = U.isNum(s.funpresp.balance) ? s.funpresp.balance : 0;
    const physical = U.sum(s.assets, a => a.value);
    const debtRows = myDebts(s).filter(d => !d.thirdParty && d.active !== false).map(d => {
      const pv = debtPV(d), nominal = debtNominal(d);
      const informed = U.isNum(d.balance) ? d.balance : null;
      const used = pv !== null ? pv : (informed !== null ? informed : nominal);
      return { d, pv, nominal, informed, used, basis: pv !== null ? 'valor presente estimado' : informed !== null ? 'saldo informado' : 'soma nominal das parcelas' };
    });
    const debt = U.sum(debtRows, r => r.used || 0);
    const cardsOpen = U.sum(s.cards.filter(c => withPJ || !isPJ(c)), c => U.isNum(c.used) ? c.used : 0);
    const assets = bank + broker + invest + crypto + funpresp + physical;
    const liabilities = debt + cardsOpen;
    return { pjCash, pjCardsOpen, pjIncluded: withPJ, bank, broker, cash: bank + broker, invest, crypto, cryptoUnknown, funpresp, physical, debt, debtRows, cardsOpen, assets, liabilities, net: assets - liabilities };
  }

  /* --------------------------- LIQUIDEZ ------------------------------ */
  const isBiz = iso => { const w = U.weekday(iso); return w !== 0 && w !== 6; };
  function bizDays(ym) { const n = U.daysInMonth(ym); let c = 0; for (let d = 1; d <= n; d++) if (isBiz(U.dateOf(ym, d))) c++; return c; }
  /** Calendário diário de caixa: saldo inicial (contas) + recebimentos − pagamentos previstos. */
  function liquidity(s, fromDate = U.today(), days = 62) {
    const toDate = U.addDays(fromDate, days - 1);
    const months = []; for (let ym = U.ymOf(fromDate); ym <= U.ymOf(toDate); ym = U.addM(ym, 1)) months.push(ym);
    const ev = []; const add = (date, key, label, amount, kind, meta = {}) => {
      if (date < fromDate || date > toDate) return; if (s.paidMarks[key]) return;
      ev.push({ date, key, label, amount, kind, ...meta });
    };
    const startYM = U.ymOf(fromDate), gotNow = medEntriesOf(s, startYM), gotAll = U.sum(gotNow, e => e.gross || 0), gotShare = gotAll > 0 ? U.sum(gotNow.filter(e => e.status === 'recebido'), e => e.gross || 0) / gotAll : 0;
    const taxCash = !!(s.settings && s.settings.pjInNetWorth) || !s.accounts.some(isPJ); // empresa com conta própria fora do saldo: o imposto sai de lá
    for (const ym of months) {
      const last = U.dateOf(ym, 31);
      const EX = expensesFor(s, ym, startYM);
      for (const x of EX.items) if (x.rest > 0 && s.paidMarks[`exp:${x.e.id}:${ym}`]) add(dueOf(x.e, ym) || last, `exp:${x.e.id}:${ym}:resto`, `${x.e.name} (o que falta)`, -x.rest, 'despesa', { nodate: !dueOf(x.e, ym), scope: x.e.scope }); else add(dueOf(x.e, ym) || last, `exp:${x.e.id}:${ym}`, x.e.name, -x.gross, 'despesa', { nodate: !dueOf(x.e, ym), scope: x.e.scope });
      // imposto do faturamento que já caiu na conta (cheio): o dinheiro ainda vai sair. O que falta receber já entra líquido.
      if (taxCash) for (const x of EX.taxes) { const ms = taxMonthsOf(x.e, ym), k = U.sum(ms, m => m < startYM ? 1 : m === startYM ? gotShare : 0) / ms.length, v = U.r2(x.gross * k); if (v > 0) add(dueOf(x.e, ym) || last, `exp:${x.e.id}:${ym}`, x.e.name, -v, 'imposto', { nodate: !dueOf(x.e, ym), scope: x.e.scope }); }
      const partner = EX.partner;
      if (partner > 0) add(U.dateOf(ym, s.assumptions.partnerSettlementDay || 22), `partner:${ym}`, `Acerto ${s.profile.partnerName || 'parceiro(a)'} — parte fixa`, partner, 'reembolso');
      for (const d of myDebts(s)) if (!d.payroll && debtActive(d, ym)) { const dt = U.dateOf(ym, d.dueDay || 1); if (!d.nextDue || dt >= d.nextDue) add(dt, `debt:${d.id}:${ym}`, d.name, -d.payment, 'divida'); }
      for (const x of consortiaFor(s, ym, startYM).items) add(U.dateOf(ym, x.c.dueDay || 10), `cons:${x.c.id}:${ym}`, x.c.name, -x.amount, 'divida');
      for (const c of pfCards(s)) {
        const m = cardMonth(s, c, ym); if (!m.amount || m.paid) continue;
        const due = m.invoice && m.invoice.dueDate ? m.invoice.dueDate : (c.dueDay ? U.dateOf(ym, c.dueDay) : last);
        add(due, `card:${c.id}:${ym}`, `Fatura ${c.name}`, -m.amount, 'cartao', { nodate: !(m.invoice && m.invoice.dueDate) && !c.dueDay });
      }
      const sal = salaryFor(s, ym); if (sal.net) add(U.dateOf(ym, sal.payDay), `sal:${ym}`, 'Salário líquido', sal.net, 'renda');
      for (const e of s.extraIncomes) {
        if (e.repeat === 'mensal') { if (recurringOn(e, ym)) add(U.dateOf(ym, Number(e.date.slice(8, 10)) || 10), `extra:${e.id}:${ym}`, e.desc + ' (recorrente, estimado)', e.value, 'renda', { estimate: true }); continue; }
        if (U.ymOf(e.date) === ym && e.status !== 'cancelado' && e.status !== 'recebido') add(e.date, `extra:${e.id}`, e.desc + (e.status === 'previsto' ? ' (previsto)' : ''), e.value, 'renda');
      }
      const ents = medEntriesOf(s, ym);
      if (ents.length) { const avg = medFeeAvgPct(s); for (const e of ents) if (e.status !== 'recebido') add(e.date, `med:${e.id}`, MF.w`Medicina: ${e.source || e.type || 'receita'} (prevista)`, entryNet(s, e, avg).net, 'renda'); }
      else {
        const m = medFor(s, ym, null, startYM);
        if (m.net > 0) {
          if (s.assumptions.medDistribution === 'fim') add(last, `medbase:${ym}`, MF.w('Medicina (estimativa do mês)'), m.net, 'renda', { estimate: true });
          else { const bd = bizDays(ym); for (let d = 1; d <= U.daysInMonth(ym); d++) { const dt = U.dateOf(ym, d); if (isBiz(dt)) add(dt, `medbase:${ym}:${d}`, MF.w('Medicina (média diária estimada)'), m.net / bd, 'renda', { estimate: true, spread: true }); } }
        }
      }
      const A = s.assumptions;
      if (A.includeVariableBudget && U.isNum(A.variableBudget) && A.variableBudget > 0) { const n = U.daysInMonth(ym); for (let d = 1; d <= n; d++) add(U.dateOf(ym, d), `var:${ym}:${d}`, 'Gastos variáveis (orçamento diário)', -A.variableBudget / n, 'variavel', { estimate: true, spread: true }); }
    }
    for (const t of s.transactions) if (t.planned && t.date >= fromDate && t.date <= toDate) add(t.date, `tx:${t.id}`, t.desc + ' (planejado)', t.dir === 'entrada' ? t.amount : -t.amount, 'planejado');
    ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.amount - b.amount);
    const B = balances(s); let bank = B.bank, total = B.cash;
    const out = []; let firstNegBank = null, firstNegTotal = null, minTotal = Infinity, minBank = Infinity;
    for (let d = fromDate; d <= toDate; d = U.addDays(d, 1)) {
      const evs = ev.filter(e => e.date === d);
      const inflow = U.sum(evs.filter(e => e.amount > 0), e => e.amount), outflow = -U.sum(evs.filter(e => e.amount < 0), e => e.amount);
      const startTotal = total; bank += inflow - outflow; total += inflow - outflow;
      if (bank < 0 && !firstNegBank) firstNegBank = d; if (total < 0 && !firstNegTotal) firstNegTotal = d;
      minTotal = Math.min(minTotal, total); minBank = Math.min(minBank, bank);
      out.push({ date: d, start: startTotal, inflow, outflow, end: total, endBank: bank, events: evs });
    }
    const nextYM = U.addM(U.ymOf(fromDate), 1);
    const sumRange = (a, b, sign) => U.sum(ev.filter(e => e.date >= a && e.date <= b && Math.sign(e.amount) === sign), e => Math.abs(e.amount));
    const need10 = (ym) => { const a = U.dateOf(ym, 1), b = U.dateOf(ym, 10); return { ym, out: sumRange(a, b, -1), in: sumRange(a, b, 1), net: sumRange(a, b, -1) - sumRange(a, b, 1) }; };
    const eom = out.find(x => x.date === U.dateOf(U.ymOf(fromDate), 31));
    return { days: out, events: ev, start: B, firstNegBank, firstNegTotal, minTotal, minBank, need10: need10(nextYM), endOfMonth: eom ? eom.end : null };
  }

  /** Livre agora: o que está de verdade nas contas, menos o que vence até o próximo salário. Renda já recebida não entra
   *  como parcela: ela já está no saldo do banco ou já foi gasta. Renda estimada também não: só conta quando cair. */
  const paidTx = s => { const u = new Set(); for (const l of Object.values(s.payLinks || {})) for (const id of l.tx || []) u.add(id); return u; };
  function freeNow(s, today = U.today()) { const done = paidTx(s);
    const L = liquidity(s, today, 46), sal = L.events.find(e => /^sal:/.test(e.key) && e.date > today), until = sal ? U.addDays(sal.date, -1) : U.addDays(today, 29), off = offAccountIds(s), used = new Set();
    const outs = s.transactions.filter(t => t.dir === 'saida' && !t.planned && t.method !== 'cartao' && !off.has(t.accountId) && !done.has(t.id) && t.date <= today && t.date >= U.addDays(today, -20)), words = x => U.norm(x || '').split(/[^a-z]+/).filter(w => w.length >= 5);
    /** Conta que venceria nos próximos dias, mas já saiu do banco: não desconta de novo. */
    const paid = e => { const v = -e.amount, card = /^card:/.test(e.key), exp = /^exp:/.test(e.key); if (e.spread || e.nodate && !card && !exp) return false; const x = exp && s.expenses.find(y => e.key.startsWith('exp:' + y.id + ':'));
      const t = outs.find(y => !used.has(y.id) && U.daysBetween(y.date, e.date) <= 20 && Math.abs(y.amount - v) <= Math.max(0.01, v * (exp ? 0.05 : 0.01)) && (card ? y.kind === 'pagamento_fatura' : exp ? (y.kind === 'despesa' || (x && x.revTax && y.kind === 'imposto')) && (words(x && x.name).some(w => U.norm(y.desc || '').includes(w)) || (x && y.category === x.category && Math.abs(y.amount - v) <= v * 0.01)) : y.kind === 'despesa')); if (t) used.add(t.id); return !!t; };
    const E1 = L.events.filter(e => e.date <= until), due = E1.filter(e => e.amount < 0 && !e.spread && !paid(e)).map(e => ({ date: e.date, label: e.label, v: -e.amount })), daily = U.r2(-U.sum(E1.filter(e => e.amount < 0 && e.spread), e => e.amount)), wait = U.r2(U.sum(E1.filter(e => e.amount > 0), e => e.amount));
    const bank = L.start.cash, dueSum = U.r2(U.sum(due, x => x.v)); return { bank: U.r2(bank), due, dueSum, daily, wait, until, salary: sal ? sal.date : null, free: U.r2(bank - dueSum - daily) };
  }

  /* --------------------------- PROJEÇÃO ------------------------------ */
  /** Taxa mensal efetiva (custo efetivo) de um empréstimo Price: recebe pv líquido, paga n × pmt. */
  function rateFromPayment(pv, pmt, n) {
    if (!(pv > 0 && pmt > 0 && n > 0) || pmt * n <= pv) return pmt * n === pv ? 0 : null;
    let lo = 0, hi = 1; for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; const v = pmt * (1 - Math.pow(1 + m, -n)) / m; if (v > pv) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /** Gastos variáveis reais: despesas lançadas (cartão à vista/Pix/débito), por mês, dos últimos meses completos. Parcelas e despesas fixas não entram. */
  /** Primeiro mês de uso, quando a pessoa o escolheu. null = ainda não escolheu. */
  const startYM = s => /^\d{4}-\d{2}$/.test((s.meta || {}).startYM || '') ? s.meta.startYM : null;
  /** Gasto avulso × valores altos. Um valor é alto quando foge muito do habitual; a pessoa pode mudar (t.spend = 'dia' | 'unico'). */
  function splitSpend(tx) { const A = tx.map(t => t.amount).sort((a, b) => a - b), mid = A.length ? A[Math.floor(A.length / 2)] : 0, cut = Math.max(1500, mid * 20), big = t => t.spend === 'unico' || (t.spend !== 'dia' && t.amount >= cut); return { day: tx.filter(t => !big(t)), big: tx.filter(big), cut }; }
  function variableActuals(s, months = 3) {
    const cur = U.ymNow(); const out = [], off = offAccountIds(s), sh = accShare(s), bills = paidTx(s);
    // parcelas e contas fixas pagas pelo banco já estão nas previsões: aqui fica só o dia a dia
    const near = (a, b, p) => U.isNum(b) && b > 0 && Math.abs(a - b) <= Math.max(0.01, b * p), inst = [...s.debts.flatMap(d => U.isNum(d.myPct) && d.myPct > 0 && d.myPct < 100 ? [d.payment, d.payment * d.myPct / 100, d.payment / (d.myPct / 100)] : [d.payment]), ...s.consortia.map(c => c.payment)], start = startYM(s), own = t => t.method !== 'cartao' && !!MF.smart && !!MF.smart.mirror && (MF.importer.ownName(s, MF.smart.who(t)) === 'eu' || !!MF.smart.mirror(s, t)); // dinheiro que só mudou de conta não é gasto
    const dayToDay = (tx, ym) => { const fixed = s.expenses.filter(e => expenseActive(e, ym)).map(e => ({ c: e.category, w: U.norm(e.name || '').split(/[^a-z]+/).filter(w => w.length >= 5), v: e.variable ? variableAmount(e, ym).value : rateOf(e, ym).v + partsAt(e, ym).v }));
      return tx.filter(t => { if (t.category === 'dividas' || (t.method !== 'cartao' && ['outros', 'compras'].includes(t.category || 'outros') && inst.some(p => near(t.amount, p, 0.01)))) return false; if (t.method === 'cartao') return true; const n = U.norm(t.desc || ''), i = fixed.findIndex(x => near(t.amount, x.v, 0.1) && (x.w.some(w => n.includes(w)) || (x.c === t.category && near(t.amount, x.v, 0.02)))); if (i < 0) return true; fixed.splice(i, 1); return false; }); };
    for (let k = months; k >= 1; k--) { const ym = U.addM(cur, -k); if (start && ym < start) continue;
      const tx = dayToDay(s.transactions.filter(t => !t.planned && !bills.has(t.id) && U.ymOf(t.date) === ym && t.dir === 'saida' && t.kind === 'despesa' && !/parcela \d+\/\d+/.test(t.note || '') && t.scope !== 'profissional' && !off.has(t.accountId) && !own(t)), ym), z = splitSpend(tx), sum = L => U.r2(U.sum(L, t => t.amount * sh(t.accountId)));
      out.push({ ym, total: sum(z.day), big: sum(z.big), count: tx.length, day: z.day, high: z.big }); }
    const withData = out.filter(m => m.count > 0);
    return { months: out, avg: withData.length ? U.r2(U.sum(withData, m => m.total) / withData.length) : null, n: withData.length };
  }
  function projection(s, opt = {}) {
    const A = s.assumptions, cur = U.ymNow();
    const startYM = opt.startYM || U.addM(cur, 1);
    const endYM = opt.endYM || s.profile.retireYM || U.addM(startYM, 12 * 20);
    const scenario = opt.scenario || A.medScenario || 'real';
    const B = balances(s);
    let cash = U.isNum(opt.startCash) ? opt.startCash : B.cash;
    let invest = B.invest; const crypto = B.crypto; let funp = B.funpresp;
    const ri = monthlyRate(A.investReturnPct), rc = monthlyRate(A.cashReturnPct), rf = monthlyRate(A.funprespReturnPct), rinf = monthlyRate(A.inflationPct), rdep = monthlyRate(U.isNum(A.vehicleDepreciationPct) ? -A.vehicleDepreciationPct : 0);
    const reserve = U.isNum(A.emergencyTarget) ? A.emergencyTarget : 0;
    const noSim = d => { if (!d.simEndYM) return d; const c = { ...d }; delete c.simEndYM; return c; };
    const ds = myDebts(s).filter(d => !d.thirdParty && d.active !== false).map(d => ({ d, full: noSim(d), i: debtRate(d), bal: debtPV(noSim(d), startYM) }));
    let physical = U.sum(s.assets.filter(a => a.kind !== 'veiculo'), a => a.value), vehicles = U.sum(s.assets.filter(a => a.kind === 'veiculo'), a => a.value);
    const fpBase = (s.funpresp.ownContribution || 0) + (s.funpresp.sponsorContribution || 0);
    const months = []; let firstSurplus = null, totalWithdraw = 0, firstShortfall = null, t = 0;
    // empréstimo simulado (opcional): { bal, i, pmt, startYM, extra, extraFromYM, sweep }
    const NL = opt.newLoan ? { ...opt.newLoan, interest: 0, paid: 0, extraPaid: 0, endYM: null } : null;
    for (let ym = startYM; ym <= endYM; ym = U.addM(ym, 1), t++) {
      const m = monthCalc(s, ym, scenario, startYM);
      // caixa: rende (se premissa), recebe resultado
      cash *= 1 + rc; invest *= 1 + ri;
      cash += m.result; let withdraw = 0, invested = 0, nlPay = 0;
      for (const ev of opt.cashEvents || []) if (ev.ym === ym) cash += ev.amount;
      if (NL && NL.bal > 0.005 && ym >= NL.startYM) {
        const j = NL.bal * NL.i; NL.interest += j; NL.bal += j;
        let pay = Math.min(NL.pmt, NL.bal);
        if (!NL.sweep && NL.extra > 0 && ym >= (NL.extraFromYM || NL.startYM)) { const x = Math.min(NL.extra, NL.bal - pay); pay += x; NL.extraPaid += x; }
        NL.bal -= pay; NL.paid += pay; cash -= pay; nlPay = pay;
        if (NL.sweep && NL.bal > 0.005 && cash > reserve && ym >= (NL.extraFromYM || NL.startYM)) { const x = Math.min(cash - reserve, NL.bal); NL.bal -= x; NL.paid += x; NL.extraPaid += x; cash -= x; nlPay += x; }
        if (NL.bal <= 0.005) { NL.bal = 0; NL.endYM = ym; }
      }
      if (cash < 0) { const need = -cash; withdraw = Math.min(need, invest); invest -= withdraw; cash += withdraw; totalWithdraw += withdraw; if (cash < -0.01 && !firstShortfall) firstShortfall = ym; }
      else if (cash > reserve) { invested = cash - reserve; invest += invested; cash = reserve; }
      if (m.result > 0 && !firstSurplus) firstSurplus = ym;
      // previdência complementar
      if (s.funpresp.startYM && ym >= s.funpresp.startYM) funp = funp * (1 + rf) + fpBase * m.sal.g;
      // dívidas: amortiza pela Price quando taxa conhecida; senão saldo nominal restante
      let liab = NL ? NL.bal : 0;
      for (const x of ds) {
        const simDone = x.d.simEndYM && ym > x.d.simEndYM; // quitada na simulação (o valor saiu do caixa neste mês)
        if (simDone) { x.bal = 0; continue; }
        if (x.i !== null && U.isNum(x.bal)) { if (debtActive(x.full, ym)) { x.bal = Math.max(0, x.bal * (1 + x.i) - x.d.payment); if (U.diffM(ym, debtEndYM(x.full)) <= 0) x.bal = 0; } liab += x.bal; }
        else liab += debtNominal(x.full, U.addM(ym, 1)) || 0;
      }
      vehicles *= 1 + rdep;
      const assets = cash + invest + crypto + funp + physical + vehicles;
      const net = assets - liab;
      const deflator = Math.pow(1 + rinf, t + 1);
      months.push({ ym, ...pick(m), cash, invest, funp, liab, assets, net, netReal: net / deflator, withdraw, invested, deflator, nlPay, nlBal: NL ? NL.bal : null });
    }
    const last = months[months.length - 1];
    return { scenario, startYM, endYM, months, firstSurplus, firstShortfall, totalWithdraw, final: last, newLoan: NL };
  }
  const pick = m => ({ salary: m.sal.net, loansPayroll: m.sal.loans, released: m.sal.released, medGross: m.med.gross, medNet: m.med.net, medSource: m.med.source, extras: m.extras, expenses: m.exp.net, partner: m.partnerShare, debts: m.debts.total, consortia: m.cons.total, cards: m.cards.total, variable: m.variable, inflow: m.inflow, outflow: m.outflow, result: m.result, medNeededGross: m.medNeededGross });

  /* ---------------------------- MARCOS ------------------------------- */
  function milestones(s) {
    const L = [];
    for (const d of myDebts(s)) { const e = debtEndYM(d); if (e && d.active !== false) L.push({ ym: e, freeFrom: U.addM(e, 1), label: `Fim: ${d.name}`, amount: d.payment, kind: d.payroll ? 'folha' : 'divida', estimated: !!d.endEstimated }); }
    for (const c of myCons(s)) { const e = consEndYM(c); if (e) L.push({ ym: e, freeFrom: U.addM(e, 1), label: `Fim: ${c.name}`, amount: c.payment, kind: 'consorcio', estimated: true }); }
    for (const it of s.cardItems) if (!it.recurring && (it.total || 1) > 1 && !isPJ(s.cards.find(c => c.id === it.cardId))) { const card = s.cards.find(c => c.id === it.cardId); L.push({ ym: itemLastYM(it), freeFrom: U.addM(itemLastYM(it), 1), label: `Fim parcelamento: ${it.desc} (${card ? card.name : 'cartão'})`, amount: it.amount, kind: 'cartao' }); }
    return L.filter(x => x.ym >= U.ymNow()).sort((a, b) => a.ym < b.ym ? -1 : 1);
  }

  /* ----------------------- SAÚDE FINANCEIRA -------------------------- */
  function health(s, m, B) {
    const lin = (v, bad, good) => U.clamp((v - bad) / (good - bad), 0, 1) * 100;
    const grossIncome = m.sal.gross + m.med.gross - (m.med.partners || 0) + m.extras;
    const debtService = m.sal.loans + m.debts.own + m.cons.total;
    const essentials = m.exp.net + m.debts.total + m.cons.total;
    const limit = U.sum(pfCards(s), c => c.limit || 0), used = U.sum(pfCards(s), c => c.used || 0);
    const invTotal = U.sum(s.investments, invValue) + B.crypto;
    const byClass = {}; for (const i of s.investments) byClass[i.cls] = (byClass[i.cls] || 0) + invValue(i);
    if (B.crypto) byClass.cripto = B.crypto;
    const maxShare = invTotal ? Math.max(...Object.values(byClass)) / invTotal : 1;
    const savings = m.inflow ? m.result / m.inflow : 0;
    const C = [
      { k: 'Taxa de poupança', v: U.pct(savings), score: lin(savings, -0.10, 0.20), w: 25, f: 'resultado do mês ÷ entradas líquidas. 0 pts em −10%, 100 pts em +20%.' },
      { k: 'Comprometimento com dívidas', v: U.pct(grossIncome ? debtService / grossIncome : 0), score: lin(grossIncome ? debtService / grossIncome : 1, 0.50, 0.15), w: 25, f: '(consignados em folha + parcelas próprias + consórcios) ÷ renda bruta. 100 pts até 15%, 0 pts em 50%.' },
      { k: 'Reserva de emergência', v: (essentials ? (B.cash / essentials).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—') + ' meses', score: lin(essentials ? B.cash / essentials : 0, 0, 6), w: 20, f: 'saldo em contas ÷ despesas essenciais mensais (fixas líquidas + parcelas). 100 pts com 6 meses.' },
      { k: 'Uso do limite dos cartões', v: U.pct(limit ? used / limit : 0), score: lin(limit ? used / limit : 0, 0.60, 0.10), w: 10, f: 'limite utilizado ÷ limite total. 100 pts até 10%, 0 pts em 60%.' },
      { k: 'Patrimônio líquido / ativos', v: U.pct(B.assets ? B.net / B.assets : 0), score: lin(B.assets ? B.net / B.assets : 0, 0, 0.5), w: 10, f: 'patrimônio líquido ÷ ativos totais. 100 pts com 50% ou mais.' },
      { k: 'Diversificação', v: 'maior classe ' + U.pct(maxShare), score: lin(maxShare, 0.9, 0.4), w: 10, f: 'participação da maior classe nos investimentos. 100 pts até 40%, 0 pts em 90%.' },
    ];
    const score = Math.round(U.sum(C, c => c.score * c.w) / U.sum(C, c => c.w));
    const label = score >= 80 ? 'Excelente' : score >= 65 ? 'Boa' : score >= 50 ? 'Atenção' : score >= 35 ? 'Frágil' : 'Crítica';
    return { score, label, components: C };
  }

  /* -------------------------- IMPOSTOS ------------------------------- */
  function irMonthly(s, base) {
    const tb = s.assumptions.irTable; if (!U.isNum(base) || base <= 0) return 0;
    for (const f of tb) if (f.upTo === null || base <= f.upTo) return Math.max(0, base * f.rate / 100 - f.deduct);
    return 0;
  }
  function cryptoTax(s) {
    const byMonth = {};
    for (const o of s.cryptoOps) {
      if (o.type !== 'venda') continue; const ym = o.date ? U.ymOf(o.date) : 'sem data';
      const m = byMonth[ym] || (byMonth[ym] = { ym, sales: 0, gain: 0, gainKnown: true, foreign: false, ops: [] });
      m.sales += o.grossBRL || 0; m.ops.push(o); if (o.foreign) m.foreign = true;
      const c = s.crypto.find(x => U.norm(x.symbol || '') === U.norm(o.symbol || '')); if (c && c.avgSrc === 'estimado') m.est = true;
      if (c && U.isNum(c.avgPriceBRL) && U.isNum(o.qty)) m.gain += (o.grossBRL || 0) - (o.feeBRL || 0) - o.qty * c.avgPriceBRL; else m.gainKnown = false;
    }
    return Object.values(byMonth).map(m => {
      const exempt = !m.foreign && m.sales <= 35000;
      const tax = m.gainKnown && m.gain > 0 && !exempt ? m.gain * 0.15 : null;
      return { ...m, exempt, tax };
    });
  }

  /* --------------------------- INSIGHTS ------------------------------ */
  function insights(s) {
    const out = []; const ym = U.ymNow(); const m = monthCalc(s, ym); const B = balances(s); const nx = monthCalc(s, U.addM(ym, 1));
    const push = (level, text, why) => out.push({ level, text, why });
    if (nx.cards.total && nx.inflow) push(nx.cards.total / nx.inflow > 0.15 ? 'warn' : 'info', `Os cartões já têm ${U.brl(nx.cards.total)} comprometidos em ${U.ymLabel(nx.ym)} — ${U.pct(nx.cards.total / nx.inflow)} das entradas líquidas previstas.`, MF.w('Faturas registradas ou soma das parcelas de cada cartão ÷ (salário líquido + medicina após impostos + extras).'));
    const ess = m.exp.net + m.debts.total + m.cons.total;
    if (ess) push(B.cash / ess >= 3 ? 'good' : 'warn', `O saldo em contas cobre ${(B.cash / ess).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses de despesas essenciais.`, `Saldo em contas ${U.brl(B.cash)} ÷ despesas essenciais ${U.brl(ess)}/mês.`);
    if (U.isNum(s.assumptions.emergencyTarget)) { const gap = s.assumptions.emergencyTarget - B.cash; push(gap > 0 ? 'warn' : 'good', gap > 0 ? `Faltam ${U.brl(gap)} para a meta de reserva de ${U.brl(s.assumptions.emergencyTarget)}.` : `Meta de reserva de ${U.brl(s.assumptions.emergencyTarget)} atingida.`, 'Meta definida em Premissas ÷ saldo em contas.'); }
    if (m.result < 0) push('bad', MF.w`Neste mês as saídas previstas superam as entradas em ${U.brl(-m.result)}. Faturamento médico de equilíbrio: ${U.brl(m.medNeededGross)} (antes dos impostos).`, MF.w('(saídas − salário líquido − extras) ÷ (1 − alíquota da medicina).'));
    for (const d of myDebts(s)) {
      const pv = debtPV(d), nom = debtNominal(d);
      if (pv !== null && nom !== null && !d.thirdParty && nom - pv > 1000) push('info', `Quitar hoje "${d.name}" (≈ ${U.brl(pv)}) evitaria cerca de ${U.brl(nom - pv)} em juros futuros — confirme o valor exato com o banco.`, `Soma das ${debtRemainingFrom(d, ym)} parcelas restantes (${U.brl(nom)}) − valor presente à taxa de ${U.num(d.rateMonthlyPct)}% a.m.`);
    }
    const wk = U.addDays(U.today(), 7);
    const L = liquidity(s, U.today(), 8).events.filter(e => e.amount < 0 && !e.spread && e.date <= wk);
    if (L.length) push('warn', `Vencem nos próximos 7 dias: ${L.slice(0, 5).map(e => `${e.label} (${U.fmtDate(e.date)}, ${U.brl(-e.amount)})`).join('; ')}${L.length > 5 ? '…' : ''}.`, 'Calendário de liquidez.');
    const spent = spentByCategory(s, ym);
    for (const [cat, b] of Object.entries(s.budgets)) if (U.isNum(b) && b > 0 && (spent[cat] || 0) > b) { const c = s.categories.find(x => x.id === cat); push('bad', `Orçamento estourado em ${c ? c.name : cat}: ${U.brl(spent[cat])} de ${U.brl(b)}.`, 'Lançamentos do mês na categoria ÷ orçamento.'); }
    const mm = medMonthly(s); const keys = Object.keys(mm).sort();
    if (keys.length >= 4) { const lastK = keys[keys.length - 1]; const prev = keys.slice(-7, -1); const avg = U.sum(prev, k => mm[k]) / prev.length; if (mm[lastK] < avg * 0.85) push('warn', MF.w`A renda médica de ${U.ymLabel(lastK)} (${U.brl(mm[lastK])}) ficou ${U.pct(1 - mm[lastK] / avg)} abaixo da média dos meses anteriores (${U.brl(avg)}).`, MF.w('Lançamentos de medicina por mês vs. média móvel.')); }
    const inv = U.sum(s.investments, invValue) + B.crypto;
    const byClass = {}; for (const i of s.investments) byClass[i.cls] = (byClass[i.cls] || 0) + invValue(i);
    for (const [k, v] of Object.entries(byClass)) if (inv && v / inv > 0.5) push('warn', `Concentração: ${CLASSES[k] || k} representa ${U.pct(v / inv)} dos investimentos.`, 'Valor da classe ÷ total investido (inclui cripto).');
    const sorted = s.investments.filter(i => invValue(i) > 0).sort((a, b) => invValue(b) - invValue(a));
    if (sorted[0] && inv && invValue(sorted[0]) / inv > 0.15) push('info', `Maior posição individual: ${sorted[0].ticker || sorted[0].name} com ${U.pct(invValue(sorted[0]) / inv)} da carteira.`, 'Valor do ativo ÷ total investido.');
    const ms = milestones(s).filter(x => x.amount >= 2000).slice(0, 2);
    for (const x of ms) push('good', `A partir de ${U.ymLabel(x.freeFrom)} você libera ${U.brl(x.amount)}/mês (${x.label.replace('Fim: ', '')}).`, 'Mês seguinte ao da última parcela.');
    for (const c of s.cards) if (c.limit && c.used / c.limit > 0.5) push('warn', `Cartão ${c.name} com ${U.pct(c.used / c.limit)} do limite em uso.`, 'Limite utilizado ÷ limite total.');
    return out;
  }
  /** Movimentos que não são gasto nem renda pessoal: transferências, faturas e, na conta da empresa, o que já está em Medicina. */
  const NEUTRAL = new Set(['transferencia', 'pagamento_fatura', 'medicina', 'ja_medicina', 'ja_renda', 'lucro', 'imposto', 'taxa', 'estorno', 'neutro', 'investimento', 'terceiro']);
  /** Quanto de cada conta é seu: 1 = tudo; conjunta = sua porcentagem (50% se não informada); de outra pessoa ou da empresa = 0. */
  const accShare = s => { const m = new Map(s.accounts.map(a => [a.id, a.holder === 'pj' || a.holder === 'outro' ? 0 : a.holder === 'conj' ? U.clamp(U.isNum(a.myPct) ? a.myPct : 50, 0, 100) / 100 : 1])); return id => m.has(id) ? m.get(id) : 1; };
  /** Contas cujos lançamentos não entram na sua renda nem nos seus gastos: da empresa e de outra pessoa. */
  const offAccountIds = s => new Set(s.accounts.filter(a => isPJ(a) || a.holder === 'outro').map(a => a.id));
  /** Lucros que a sua empresa passou para as suas contas pessoais no ano (informativo: a renda já conta em Medicina). */
  const profitsReceived = (s, y) => U.r2(U.sum(s.transactions.filter(t => !t.planned && t.kind === 'lucro' && t.dir === 'entrada' && String(t.date).slice(0, 4) === String(y)), t => t.amount * accShare(s)(t.accountId)));
  /** Contas da empresa: o que entra e sai nelas não é renda nem gasto pessoal (a renda fica em Medicina). */
  const pjAccountIds = s => new Set(s.accounts.filter(isPJ).map(a => a.id));
  function spentByCategory(s, ym) {
    const out = {}, pj = offAccountIds(s), sh = accShare(s); for (const t of s.transactions) if (!t.planned && t.dir === 'saida' && U.ymOf(t.date) === ym && !NEUTRAL.has(t.kind) && !pj.has(t.accountId)) out[t.category] = (out[t.category] || 0) + t.amount * (U.isNum(t.myPct) ? t.myPct / 100 : sh(t.accountId));
    return out;
  }
  function medMonthly(s, field = 'gross', statuses = ['recebido']) {
    const o = {}; for (const e of s.medEntries) if (statuses.includes(e.status)) { const k = U.ymOf(e.date); o[k] = (o[k] || 0) + (e[field] || 0); } return o;
  }
  function movingAvg(map, ym, n) { const ks = []; for (let k = 0; k < n; k++) ks.push(U.addM(ym, -k)); const v = ks.filter(k => map[k] !== undefined).map(k => map[k]); return v.length ? U.sum(v) / v.length : null; }

  /* ------------------------- PENDÊNCIAS ------------------------------ */
  /** Datas com ano fora de 1900–2199 (ex.: "0002-03-31", gravadas por digitação interrompida). */
  const NAV = { goals: 'metas', debts: 'dividas', consortia: 'dividas', cardItems: 'cartoes', cardInvoices: 'cartoes', transactions: 'despesas', extraIncomes: 'rendas', medEntries: 'rendas', expenses: 'despesas', payslips: 'rendas', investments: 'investimentos', assets: 'patrimonio' };
  function badDates(s) {
    const out = []; const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v);
    for (const [col, nav] of Object.entries(NAV)) for (const it of s[col] || []) for (const [k, v] of Object.entries(it || {})) {
      if (!isDate(v)) continue; const y = Number(v.slice(0, 4)); if (y >= 1900 && y <= 2199) continue;
      out.push({ col, id: it.id, key: k, value: v, where: `${it.name || it.desc || it.id || col} (${k})`, nav });
    }
    return out;
  }
  function missing(s) {
    const L = []; const add = (area, text, nav, to) => L.push({ area, text, nav, ...(to ? { to } : {}) }); // to: linha, coluna e aba para abrir no lugar certo
    const at = (x, cell, ui) => ({ ids: [x.id], cell, ...(ui ? { ui } : {}) });
    for (const b of badDates(s)) add('Datas', `${b.where}: data com ano inválido (${b.value}) — corrija`, b.nav, at(b, b.key, { transactions: { despTab: 'lanc', txMonth: b.value.slice(0, 7) }, expenses: { despTab: 'fixas' }, extraIncomes: { rendasTab: 'extras' }, medEntries: { rendasTab: 'medicina' }, payslips: { rendasTab: 'holerite' } }[b.col]));
    for (const d of myDebts(s)) {
      // Com taxa + parcelas restantes o app calcula saldo, juros e antecipações sozinho: extrato mensal não é exigido.
      const hasRate = U.isNum(d.rateMonthlyPct) || U.isNum(d.rateAnnualPct) || U.isNum(d.cetMonthlyPct) || U.isNum(d.cetAnnualPct);
      if (!hasRate) add('Dívidas', `${d.name}: taxa de juros não informada (um extrato ou o contrato resolve)`, 'dividas', at(d, 'rateMonthlyPct'));
      if (!hasRate && !U.isNum(d.balance) && !U.isNum(d.payoffQuote) && !d.thirdParty) add('Dívidas', `${d.name}: sem taxa nem saldo devedor — não dá para calcular quitação`, 'dividas', at(d, 'rateMonthlyPct'));
      if (d.endEstimated) add('Dívidas', `${d.name}: data final estimada — confirmar`, 'dividas', at(d, 'remaining'));
    }
    for (const c of s.cards) { if (!c.dueDay) add('Cartões', `${c.name}: dia de vencimento não informado`, 'cartoes', at(c, 'dueDay')); if (!c.closingDay) add('Cartões', `${c.name}: dia de fechamento não informado`, 'cartoes', at(c, 'closingDay')); const r = cardReconcile(s, c); if (r.diff !== null && Math.abs(r.diff) > 1) add('Cartões', `${c.name}: limite utilizado (${U.brl(r.used)}) difere dos compromissos registrados (${U.brl(r.combined)}) em ${U.brl(r.diff)} — conciliar fatura`, 'cartoes', at(c, 'used')); }
    for (const i of s.investments) if (i.cls !== 'proventos' && i.qty && !U.isNum(i.avgPrice) && !U.isNum(i.invested)) add('Investimentos', `${i.ticker || i.name}: preço médio não informado`, 'investimentos', at(i, 'avgPrice'));
    if (Object.values(s.allocTargets).every(v => !U.isNum(v))) add('Investimentos', 'Metas de alocação por classe não definidas', 'investimentos', { anchor: 'alocacao' });
    for (const c of s.crypto) { if (!U.isNum(c.avgPriceBRL)) add('Cripto', `${c.symbol}: preço médio de aquisição não informado`, 'cripto', at(c, 'avgPriceBRL')); if (!U.isNum(c.priceBRL)) add('Cripto', `${c.symbol}: cotação em reais não disponível (atualize as cotações)`, 'cripto', at(c, 'priceBRL')); }
    for (const o of s.cryptoOps) if (!o.date) add('Cripto', `Operação "${o.note || o.symbol}" sem data — necessária para apuração mensal`, 'cripto', at(o, 'date'));
    if (!U.isNum(s.funpresp.balance)) add('Funpresp', 'Saldo individual da Funpresp-Jud não confirmado por extrato', 'rendas', { ui: { rendasTab: 'funpresp' } });
    if (s.funpresp.startYM && !U.isNum(s.funpresp.specialBenefit)) add('Funpresp', 'Valor do Benefício Especial não informado', 'rendas', { ui: { rendasTab: 'funpresp' } });
    for (const c of s.consortia) { if (!U.isNum(c.adminFeePct)) add('Consórcios', `${c.name}: taxa de administração não informada`, 'dividas', at(c, 'adminFeePct')); if (!c.adjIndex) add('Consórcios', `${c.name}: índice de reajuste não informado`, 'dividas', at(c, 'adjIndex')); }
    for (const a of s.assets) if (!U.isNum(a.value)) add('Patrimônio', `${a.name}: valor de mercado não informado`, 'patrimonio', at(a, 'value'));
    const A = s.assumptions;
    if (!U.isNum(A.inflationPct)) add('Premissas', 'Inflação anual não definida (projeções reais = nominais)', 'projecoes', { anchor: 'premissas' });
    if (!U.isNum(A.investReturnPct)) add('Premissas', 'Rentabilidade anual dos investimentos não definida (projeção usa 0%)', 'projecoes', { anchor: 'premissas' });
    if (!U.isNum(A.funprespReturnPct) && s.funpresp.startYM) add('Premissas', 'Rentabilidade da Funpresp não definida (projeção usa 0%)', 'projecoes', { anchor: 'premissas' });
    const lastMed = Object.keys(medMonthly(s, 'gross', ['recebido', 'previsto'])).sort().pop();
    if (!lastMed || lastMed < U.addM(U.ymNow(), -1)) add(MF.w('Medicina'), MF.w('Receitas médicas efetivamente recebidas dos últimos meses ainda não lançadas'), 'rendas', { ui: { rendasTab: 'medicina' } });
    for (const n of s.notes || []) if (n.open) add(n.area || 'Geral', n.text, n.nav);
    return L;
  }

  return { startYM, splitSpend, ratesOf, rateOf, setRate, fixRate, syncRates, partVal, partsAt, workDays, steady, steadyAt, partYM, plansFor, taxNature, taxMonthsOf, taxGuides, dueOf, paidSalary, freeNow, jobTx, jobIncome, isJob, payKey, employers, PUBLIC, isPJ, pjAccountIds, offAccountIds, accShare, bankIns, inKind, isAuto, invKind, sweepKey, sweepKeys, incomeFlags, netTwins, WORK, workOf, workTypes, baseType, splitsOf, setSplit, setType, ledger, myDebts, myCons, techPct, BACK, bankIncome, incomeBreakdown, profitGap, profitsReceived, NEUTRAL, feeTablePct, medFeeAvgPct, entryFeePct, entryNet, badDates, variableActuals, recurringOn, rateFromPayment, yearSteps, monthlyRate, debtStartYM, debtEndYM, debtRemainingFrom, debtActive, debtRate, debtCET, debtPV, debtNominal, annuityFactor, price, sac, prepay, payoffPlan, latestPayslip, salaryFor, medFor, medEntriesOf, variableAmount, pjTaxMonth, pjEffectiveTax, extrasFor, expensesFor, expenseActive, debtsOutFor, consortiaFor, consStartYM, consEndYM, itemLastYM, itemInMonth, itemNumberAt, cardMonth, cardsFor, cardReconcile, monthCalc, balances, invValue, invCost, cryptoValueBRL, CLASSES, liquidity, bizDays, projection, milestones, health, irMonthly, cryptoTax, insights, spentByCategory, medMonthly, movingAvg, missing };
})();

/* ------------------------------------------------------------------
 * PALAVRAS — os textos do app nascem com "Medicina / paciente / consulta" e saem com as palavras da pessoa.
 * MF.w('texto') ou MF.w`texto ${dado}`: só o texto fixo muda; o que vem dentro de ${} (dados da pessoa) nunca é tocado.
 * ------------------------------------------------------------------ */
MF.w = (() => {
  const BASE = { area: 'Medicina', one: 'paciente', many: 'pacientes', act: 'consulta', acts: 'consultas' }, cache = new Map(); let sig = '';
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1), low = t => t.charAt(0).toLowerCase() + t.slice(1);
  // artigos antes de "consulta(s)" quando o serviço é masculino (atendimento, projeto…)
  const MASC = { a: 'o', as: 'os', da: 'do', das: 'dos', na: 'no', nas: 'nos', uma: 'um', nenhuma: 'nenhum', alguma: 'algum', numa: 'num', ultima: 'último', cada: 'cada' };
  const masc = w => !/(a|ão|gem|ade|as|ões|ns|ades)$/i.test(w) || /(ema|oma)$/i.test(w);
  function conv(t, W) {
    const pre = (m, art, n) => { const word = n ? W.acts : W.act; if (!art) return word; const k = art.toLowerCase(), g = masc(W.act) ? (MASC[k] || k) : k; return (art[0] === art[0].toUpperCase() && art[0] !== art[0].toLowerCase() ? cap(g) : g) + ' ' + word; };
    return t.replace(/Receitas médicas efetivamente recebidas (.*) lançadas/g, 'Valores efetivamente recebidos $1 lançados').replace(/Receita médica/g, 'Recebimento').replace(/receita médica/g, 'recebimento').replace(/Faturamento médico/g, 'Faturamento').replace(/faturamento médico/g, 'faturamento')
      .replace(/\b([Dd])a medicina\b/g, '$1o trabalho').replace(/\b([Nn])a medicina\b/g, '$1o trabalho').replace(/\b([Àà]|ao?) medicina\b/g, 'o trabalho').replace(/\bmedicina\b/g, low(W.area)).replace(/\bMedicina\b/g, W.area)
      .replace(/(?:\b([Aa]s?|[Dd]as?|[Nn]as?|[Uu]ma|[Nn]enhuma|[Aa]lguma|[Nn]uma|[Cc]ada) )?\bconsulta(s)?\b( lançada| paga| por consulta)?/g, (m, art, n, adj) => { const b = pre(m, art, n); return adj === ' por consulta' ? `${W.act} por ${W.act}` : b + (adj ? (masc(W.act) ? adj.replace(/a$/, 'o') : adj) : ''); })
      .replace(/\bConsulta(s)?( paga)?/g, (m, n, adj) => cap(n ? W.acts : W.act) + (adj ? (masc(W.act) ? ' pago' : adj) : '')).replace(/\bpacientes\b/g, W.many).replace(/\bpaciente\b/g, W.one).replace(/\bPacientes\b/g, cap(W.many)).replace(/\bPaciente\b/g, cap(W.one))
      .replace(/\bmédic([oa]s?)\b/g, 'profissional');
  }
  return (t, ...v) => {
    const st = MF.session && MF.session.state, W = st ? MF.engine.workOf(st) : BASE, same = Object.keys(BASE).every(k => W[k] === BASE[k]);
    const one = x => { if (same || !x) return x; const g = Object.keys(BASE).map(k => W[k]).join('|'); if (g !== sig) { cache.clear(); sig = g; } if (!cache.has(x)) cache.set(x, conv(x, W)); return cache.get(x); };
    return typeof t === 'string' ? one(t) : t.reduce((o, q, i) => o + (i ? String(v[i - 1]) : '') + one(q), '');
  };
})();
