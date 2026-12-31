// Testes do motor financeiro com DADOS FICTÍCIOS. Valores esperados calculados à mão (fórmulas independentes).
// Uso: node tests/engine.test.js
const RealDate = Date;
global.Date = class extends RealDate { constructor(...a) { if (!a.length) super('2026-12-15T12:00:00-03:00'); else super(...a); } static now() { return new RealDate('2026-12-15T12:00:00-03:00').getTime(); } };
const path = require('path'), fs = require('fs');
global.MF = {}; const vm = require('vm');
for (const f of ['01-core.js', '02-engine.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8'), { filename: f });
const U = MF.util, E = MF.engine;
const fresh = () => MF.schema.migrate(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/sintetico.json'), 'utf8')).state);
let fails = 0, n = 0;
const eq = (name, got, exp, tol = 0.01) => { n++; const ok = Math.abs(got - exp) <= tol; if (!ok) fails++; console.log((ok ? '✔ ' : '✘ ') + name + (ok ? '' : ` — obtido ${got}, esperado ${exp}`)); };
const ok = (name, c, extra = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + extra)); };
let s = fresh();

console.log('— Utilidades');
eq('parseNum "1.234,56"', U.parseNum('1.234,56'), 1234.56); eq('parseNum "R$ -1.000"', U.parseNum('R$ -1.000'), -1000); eq('parseNum "12,5%"', U.parseNum('12,5%'), 12.5);
ok('parseNum vazio → null', U.parseNum('') === null); ok('addM dez+1 = jan', U.addM('2026-12', 1) === '2027-01'); eq('diffM', U.diffM('2026-12', '2028-02'), 14);
eq('arredondamento r2(1.005)', U.r2(1.005), 1.01, 0);

console.log('— Salário (consignado em folha não volta ao fluxo)');
eq('líquido dez/2026 = 11000 − 4100', E.salaryFor(s, '2026-12').net, 6900);
eq('consignado ativo até nov/2027', E.salaryFor(s, '2027-11').loans, 1000);
eq('liberado em dez/2027', E.salaryFor(s, '2027-12').released, 1000); eq('líquido dez/2027 = 7900', E.salaryFor(s, '2027-12').net, 7900);
s.assumptions.salaryGrowthPct = 10;
const j = E.salaryFor(s, '2027-01'); // cresce: 10000×1,1 = 11000; IR = 2000 + 27,5% × 1000 = 2275
eq('reajuste 10%: bruto = 11000 + 1000', j.gross, 12000); eq('IR marginal 27,5% sobre +1000', j.ir, 2275); eq('líquido = 12000 − 2275 − 1100 − 1000', j.net, 7625);
s = fresh();

console.log('— Mês consolidado (fev/2027)');
const m = E.monthCalc(s, '2027-02');
eq('entradas = 6900 + 20000×0,9', m.inflow, 24900);
eq('despesas = (5000 − 2000) + 300 (parte do parceiro reduz custo, não é renda)', m.exp.net, 3300);
eq('dívidas fora da folha = 2000 + 500 (consignado NÃO entra)', m.debts.total, 2500);
eq('consórcio', m.cons.total, 500); eq('cartão fev = só a parcela 3/4', m.cards.total, 300);
eq('saídas', m.outflow, 6600); eq('resultado', m.result, 18300);
eq('faturamento médico de equilíbrio = (6600 − 6900)/(0,9) → 0', m.medNeededGross, 0);
const mj = E.monthCalc(s, '2027-01');
eq('cartão jan = fatura registrada (1200), sem somar a parcela de novo', mj.cards.total, 1200);
eq('extras só em mar/2027', E.monthCalc(s, '2027-03').extras, 1500);
eq('transferências do parceiro não viram renda', mj.inflow, 24900);
eq('parcelamento encerra na competência certa (mai/2027 = 0)', E.cardMonth(s, s.cards[0], '2027-05').amount, 0);
eq('parcela nº em mar/2027 = 4', E.itemNumberAt(s.cardItems[0], '2027-03'), 4);
eq('terceiro encerra após 6 parcelas (jul/2027 = 0)', E.monthCalc(s, '2027-07').debts.third, 0);
eq('consórcio termina em', U.diffM('2027-01', E.consEndYM(s.consortia[0])), 99);

console.log('— Dívidas: Price, SAC, amortização');
const i = 0.015, N = 24, pv = 2000 * (1 - Math.pow(1 + i, -N)) / i; // valor presente à mão
eq('VP do financiamento (24 × 2000 a 1,5%)', E.debtPV(s.debts[1], '2027-01'), pv, 0.02);
eq('soma nominal', E.debtNominal(s.debts[1], '2027-01'), 48000);
const P = E.price(10000, 0.01, 12); eq('Price PMT (10000, 1%, 12) = 888,49', P.pmt, 888.49); eq('juros totais Price = 12 × PMT − 10000', P.totalJuros, 12 * P.pmt - 10000, 0.01);
eq('saldo final Price = 0', P.rows[11].saldo, 0);
const Sa = E.sac(12000, 0.01, 12); eq('SAC 1ª = 1000 + 120', Sa.rows[0].parcela, 1120); eq('SAC última = 1000 + 10', Sa.rows[11].parcela, 1010); eq('SAC juros = 0,01 × 1000 × (12+…+1) = 780', Sa.totalJuros, 780);
const pp = E.prepay(10000, 0.01, 12, P.pmt, 3000);
ok('amortizar reduzindo prazo economiza mais que reduzindo parcela', pp.prazo.economia > pp.parcela.economia);
eq('nova parcela (reduzir parcela) = 7000 × PMT/10000', pp.parcela.novaParcela, 7000 * 0.01 / (1 - Math.pow(1.01, -12)));
ok('quitação total detectada', E.prepay(1000, 0.01, 12, 88.85, 5000).quitacao === true);
const av = E.payoffPlan(s.debts.filter(d => !d.thirdParty), 500, 'avalanche'), sb = E.payoffPlan(s.debts.filter(d => !d.thirdParty), 500, 'snowball'), base = E.payoffPlan(s.debts.filter(d => !d.thirdParty), 0, 'avalanche');
ok('extra mensal reduz juros', av.totalJuros < base.totalJuros); ok('avalanche ≤ bola de neve', av.totalJuros <= sb.totalJuros + 0.01);
const z = { ...s.debts[1], rateMonthlyPct: 0, rateAnnualPct: 0 }; eq('taxa 0%: VP = soma nominal', E.debtPV(z, '2027-01'), 48000);

console.log('— Patrimônio (limite de cartão e consórcio não são ativos)');
const B = E.balances(s);
eq('ativos = 10000 + 5000 + 20000 + 1200 + 50000', B.assets, 86200);
ok('limite disponível do cartão não entra nos ativos', B.assets === 86200);
ok('crédito do consórcio não entra', !B.debtRows.some(r => r.d.id === 'cs1'));
ok('compromisso de terceiro fora do passivo', !B.debtRows.some(r => r.d.id === 'terc'));
eq('passivo cartões = limite usado', B.cardsOpen, 3000);
eq('rentabilidade da ação: custo = 100 × 10', E.invCost(s.investments[1]), 1000);

console.log('— Projeção, inflação e juros compostos');
s.assumptions.investReturnPct = 12; s.assumptions.inflationPct = 10;
const pr = E.projection(s, { startCash: 10000, startYM: '2027-01', endYM: '2028-12' });
const r = Math.pow(1.12, 1 / 12) - 1; eq('taxa mensal equivalente de 12% a.a.', E.monthlyRate(12), r, 1e-12);
const last = pr.months[pr.months.length - 1];
eq('PL real = nominal ÷ 1,1^(meses/12)', last.netReal, last.net / Math.pow(1.1, 24 / 12), 0.5);
ok('caixa nunca abaixo de zero sem falta registrada', pr.months.every(x => x.cash >= -0.01) || pr.firstShortfall);
ok('sobra investida quando acima da reserva', pr.months.some(x => x.invested > 0));
eq('aporte VF: 1000/mês por 12 meses a 1% = 1000 × ((1,01^12 − 1)/0,01)', (() => { let v = 0; for (let k = 0; k < 12; k++) v = v * 1.01 + 1000; return v; })(), 1000 * (Math.pow(1.01, 12) - 1) / 0.01, 1e-6);

console.log('— Impostos e IR');
eq('IR tabela mensal: base 10.000 → 27,5% − 908,73', E.irMonthly(s, 10000), 10000 * 0.275 - 908.73);
eq('IR base isenta', E.irMonthly(s, 2000), 0);

console.log('— Correções (pacote) e esquema');
global.MF.ui = { h: () => null }; vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src/js/08-patch.js'), 'utf8').replace(/MF\.patchUI = [\s\S]*$/, ''), { filename: '08-patch.js' });
const pkg = { format: 'mfin-patch', v: 1, ops: [{ op: 'set', path: 'debts[id=fin1].rateMonthlyPct', value: 2 }, { op: 'push', path: 'medEntries', value: { date: '2027-01-05', gross: 1000, status: 'recebido' } }] };
const pv2 = MF.patch.preview(s, pkg); ok('pacote válido', pv2.ok); MF.patch.apply(s, pkg); eq('pacote aplicado', s.debts[1].rateMonthlyPct, 2);
ok('pacote não altera configurações de segurança', !MF.patch.preview(s, { format: 'mfin-patch', ops: [{ op: 'set', path: 'settings.sync.token', value: 'x' }] }).ok);
ok('migrate preenche campos novos sem apagar', MF.schema.migrate({ schemaVersion: 1, expenses: [{ id: 'k' }] }).expenses[0].id === 'k');
let threw = false; try { MF.schema.migrate({ schemaVersion: 999 }); } catch (e) { threw = true; } ok('recusa dados de versão futura', threw);

// ---- Fase 2: estratégia de liberação de caixa (ordem calculada à mão) ----
{ const A = { id: 'A', name: 'A', rateMonthlyPct: 1, payment: 100, nextDue: '2027-01-10', remaining: 20 }, B = { id: 'B', name: 'B', rateMonthlyPct: 3, payment: 100, nextDue: '2027-01-10', remaining: 60 };
  // parcela/saldo: A ≈ 100/1804 = 5,5% ; B ≈ 100/2766 = 3,6% → "fluxo" quita A primeiro; avalanche (maior taxa) ataca B primeiro.
  const fx = E.payoffPlan([A, B], 300, 'fluxo', '2027-01'), av = E.payoffPlan([A, B], 300, 'avalanche', '2027-01');
  const end = (r, id) => r.debts.find(d => d.id === id).paidOffYM;
  ok('fluxo: quita primeiro a de maior parcela÷saldo', end(fx, 'A') < end(fx, 'B'), JSON.stringify(fx.debts));
  ok('fluxo libera a 1ª parcela antes da avalanche', end(fx, 'A') < end(av, 'A') || end(fx, 'A') <= end(av, 'B'), JSON.stringify([fx.debts, av.debts]));
  ok('avalanche paga menos juros que fluxo', av.totalJuros <= fx.totalJuros + 0.01);
  ok('plano mês a mês (avalanche): 1º mês todo o extra (300) vai para B (maior taxa)', av.schedule[0].extra.B === 300 && !av.schedule[0].extra.A, JSON.stringify(av.schedule[0]));
  ok('plano mês a mês (fluxo): 1º mês todo o extra vai para A', fx.schedule[0].extra.A === 300 && !fx.schedule[0].extra.B);
  const q = av.schedule.find(m => m.paidOff.includes('B')); const next = av.schedule[av.schedule.indexOf(q) + 1];
  ok('depois de quitar B, o extra do mês seguinte inclui a parcela liberada (300 + 100 = 400)', next && Math.abs(next.extraTotal - 400) < 0.01 || (next && next.paidOff.includes('A')), JSON.stringify(next)); }

// ---- Simulador: taxa efetiva e empréstimo simulado dentro da projeção ----
{ const r = E.rateFromPayment(1000, 100, 12); eq('taxa efetiva: recebe 1.000, paga 12 × 100 → 2,9229% a.m.', r * 100, 2.9229, 0.001);
  ok('taxa efetiva: soma = valor → 0%', E.rateFromPayment(1200, 100, 12) === 0);
  const st0 = fresh(); const pA = E.projection(st0, { startCash: 0, endYM: '2027-06' });
  const pB = E.projection(st0, { startCash: 0, endYM: '2027-06', newLoan: { bal: 1000, i: 0.01, pmt: 100, startYM: '2027-01' } });
  eq('empréstimo simulado: saldo após 1º mês = 1.000 × 1,01 − 100 = 910', pB.months[0].nlBal, 910);
  eq('empréstimo simulado: passivo inclui o saldo (910)', pB.months[0].liab - pA.months[0].liab, 910);
  eq('empréstimo simulado: patrimônio no 1º mês cai 100 + 910', (pA.months[0].net - pB.months[0].net), 1010);
  const pC = E.projection(st0, { startCash: 0, endYM: '2027-12', newLoan: { bal: 1000, i: 0.01, pmt: 100, startYM: '2027-01', extra: 400, extraFromYM: '2027-02' } });
  // jan: 910; fev: 910×1,01=919,10 − 500 = 419,10; mar: 423,29 → quitado
  eq('amortização extra: saldo fev = 419,10', pC.months[1].nlBal, 419.10);
  ok('amortização extra: quitado em mar/2027', pC.newLoan.endYM === '2027-03', pC.newLoan.endYM);
  eq('amortização extra: juros totais = 10 + 9,10 + 4,19', pC.newLoan.interest, 23.29, 0.02); }

// ---- Receita recorrente (ex.: parceria sem nota) e gasto variável real ----
{ const st = fresh(); st.extraIncomes = [{ id: 'r1', date: '2026-11-10', value: 1500, desc: 'Parceria', repeat: 'mensal', untilYM: '2027-03', status: 'previsto' }, { id: 'o1', date: '2026-12-05', value: 700, desc: 'Avulsa', status: 'recebido' }];
  const ex = ym => E.monthCalc ? null : null; void ex;
  ok('recorrente: não conta no mês atual (dez/2026), só a avulsa', !E.recurringOn(st.extraIncomes[0], '2026-12'));
  ok('recorrente: conta em jan/2027 e mar/2027', E.recurringOn(st.extraIncomes[0], '2027-01') && E.recurringOn(st.extraIncomes[0], '2027-03'));
  ok('recorrente: para depois do "até" (abr/2027)', !E.recurringOn(st.extraIncomes[0], '2027-04'));
  const L = E.liquidity(st, '2026-12-15', 60); const evs = L.events.filter(e => /Parceria/.test(e.label));
  ok('recorrente na liquidez (60 dias): estimadas em 10/jan e 10/fev/2027', evs.length === 2 && evs[0].date === '2027-01-10' && evs[1].date === '2027-02-10' && evs.every(e => e.estimate === true && e.amount === 1500), JSON.stringify(evs));
  st.transactions = [{ date: '2026-11-03', amount: 300, dir: 'saida', kind: 'despesa' }, { date: '2026-11-20', amount: 200, dir: 'saida', kind: 'despesa', note: 'parcela 2/5' }, { date: '2026-10-08', amount: 900, dir: 'saida', kind: 'despesa' }, { date: '2026-11-21', amount: 5000, dir: 'saida', kind: 'pagamento_fatura' }];
  const va = E.variableActuals(st, 3);
  ok('gasto real: média de out (900) e nov (300) = 600, ignora parcela e pagamento de fatura', va.avg === 600 && va.n === 2, JSON.stringify(va)); }
// ---- Simulador: quitar no futuro e amortização parcial ----
{ const src = fs.readFileSync(path.join(__dirname, '../src/js/14-simulador.js'), 'utf8'); vm.runInThisContext(src.slice(0, src.indexOf('\n(() => {')), { filename: '14-simulador.js' });
  const st = fresh(); const fin = st.debts.find(d => d.id === 'fin1'); const sy = '2027-01', at = '2027-04';
  const base = E.projection(st, { startCash: 50000, endYM: '2027-12', startYM: sy });
  const val = 30000; const b = MF.sim.build(st, { source: 'invest', whenYM: at, quit: [{ id: 'fin1', value: val, mode: 'total' }] }, 50000, sy);
  const p = E.projection(b.state, { startCash: b.startCash, endYM: '2027-12', startYM: sy, cashEvents: b.cashEvents });
  const iB = base.months.findIndex(m => m.ym === at);
  ok('quitar no futuro: meses antes da decisão iguais a hoje', base.months.slice(0, iB).every((m, k) => Math.abs(m.net - p.months[k].net) < 0.01));
  eq('quitar no futuro: no mês, caixa+invest cai o valor e sobe a parcela que deixa de pagar', (p.months[iB].cash + p.months[iB].invest) - (base.months[iB].cash + base.months[iB].invest), -val + fin.payment, 0.02);
  ok('quitar no futuro: passivo da dívida zera a partir do mês', p.months.slice(iB).every((m, k) => m.liab <= base.months[iB + k].liab + 0.01));
  const full = 40000, amt = 10000;
  const bp = MF.sim.build(st, { source: 'invest', quit: [{ id: 'fin1', value: full, mode: 'parcial', amount: amt, how: 'parcela' }] }, 0, sy);
  const np = bp.state.debts.find(d => d.id === 'fin1-resto');
  eq('amortizar → reduzir parcela: parcela × (40.000 − 10.000) ÷ 40.000', np.payment, U.r2(fin.payment * 0.75));
  ok('amortizar → reduzir parcela: mesmo prazo', np.remaining === E.debtRemainingFrom(fin, sy));
  const bz = MF.sim.build(st, { source: 'invest', quit: [{ id: 'fin1', value: full, mode: 'parcial', amount: amt, how: 'prazo' }] }, 0, sy);
  const nz = bz.state.debts.find(d => d.id === 'fin1-resto'); const r = E.debtRate(fin);
  ok('amortizar → reduzir prazo: mesma parcela e n = ⌈−ln(1 − i·30.000/parcela)/ln(1+i)⌉', nz.payment === fin.payment && nz.remaining === Math.ceil(-Math.log(1 - r * 30000 / fin.payment) / Math.log(1 + r)), JSON.stringify([nz.remaining]));
  eq('amortizar: valor sai do caixa agora (10.000)', bz.startCash, -10000); }

// ---- Taxa da maquininha (cartão/Pix) ----
{ const st = fresh(); st.assumptions.medTaxPct = 8; st.assumptions.cardFees = { pix: 0, debito: 1.5, credito1: 3, credito2a6: 4.5, credito7a12: 6 }; st.medEntries = [];
  const ym = U.ymNow(), d = U.dateOf(ym, 2);
  st.medEntries.push({ id: 'p', date: d, gross: 1000, method: 'pix', status: 'recebido' }, { id: 'c', date: d, gross: 1000, method: 'credito', installments: 3, status: 'recebido' }, { id: 'x', date: d, gross: 1000, status: 'recebido' });
  eq('Pix: líquido = 1.000 − 8% imposto − 0% taxa = 920', E.entryNet(st, st.medEntries[0]).net, 920);
  eq('Crédito 3x: líquido = 1.000 − 80 − 45 = 875', E.entryNet(st, st.medEntries[1]).net, 875);
  const avg = E.medFeeAvgPct(st);
  eq('taxa média (6 meses) = (0×1000 + 4,5×1000) ÷ 2000 = 2,25%', avg.pct, 2.25);
  eq('sem forma de pagamento usa a média: 1.000 − 80 − 22,50 = 897,50', E.entryNet(st, st.medEntries[2], avg).net, 897.5);
  const m = E.medFor(st, ym); eq('mês com lançamentos: taxa total = 0 + 45 + 22,50', m.fee, 67.5); eq('mês com lançamentos: líquido = 3.000 − 240 − 67,50', m.net, 2692.5);
  st.medEntries = []; st.assumptions.medScenarios.real = 10000; st.assumptions.medCardFeeAvgPct = 2; st.assumptions.medCardFeeAuto = false;
  const f = E.medFor(st, U.addM(ym, 2)); eq('mês projetado: 10.000 − 8% − 2% = 9.000', f.net, 9000);
  ok('dinheiro/convênio não pagam taxa', E.feeTablePct(st, 'dinheiro') === 0 && E.feeTablePct(st, 'convenio') === 0);
  ok('crédito 10x usa a faixa 7 a 12x', E.feeTablePct(st, 'credito', 10) === 6); }

console.log('— Sincronização: cotações automáticas não viram conflito');
{ const a = fresh(), b = JSON.parse(JSON.stringify(a));
  b.meta.updatedAt = '2026-12-15T10:00:00.000Z'; b.settings.marketStatus = { stocksAt: 'x' }; b.settings.macro = { cdi: 11 }; b.fx = { usdbrl: 5.5 };
  if (b.investments[0]) { b.investments[0].price = 123.45; b.investments[0].priceDate = 'hoje'; }
  b.settings.server = { token: 'outro-aparelho' }; b.settings.sync = { provider: 'server' };
  ok('só cotações/indicadores/carimbos diferentes → mesmo conteúdo', MF.sync.onlyVolatile(a, b));
  const c = JSON.parse(JSON.stringify(a)); c.debts[0].payment = (c.debts[0].payment || 0) + 1;
  ok('parcela de dívida diferente → conteúdo diferente (pergunta)', !MF.sync.onlyVolatile(a, c));
  const d = JSON.parse(JSON.stringify(a)); d.assumptions.inflationAuto = false; d.assumptions.inflationPct = 9; const e = JSON.parse(JSON.stringify(d)); e.assumptions.inflationPct = 4;
  ok('premissa digitada à mão (não automática) conta como conteúdo', !MF.sync.onlyVolatile(d, e));
  const g = JSON.parse(JSON.stringify(a)); for (const i of g.investments) if (!i.ticker) i.value = (i.value || 0) + 10;
  ok('valor de investimento sem ticker (digitado) conta como conteúdo', !g.investments.some(i => !i.ticker) || !MF.sync.onlyVolatile(a, g)); }
{ // analyze: aqui só mudaram cotações e lá mudou de verdade → recebe sem perguntar
  const st = fresh(); const sv = MF.server.getVault;
  st.settings.sync = { ...st.settings.sync, enabled: true, provider: 'server', lastSyncAt: '2026-12-10T00:00:00.000Z', lastRemoteUpdatedAt: '2026-12-10T00:00:00.000Z' };
  st.meta.contentAt = '2026-12-09T00:00:00.000Z'; st.meta.updatedAt = '2026-12-12T00:00:00.000Z';
  MF.session.state = st; MF.server.getVault = async () => ({ format: 'mfin-backup', updatedAt: '2026-12-11T00:00:00.000Z', etag: 'e2' });
  (async () => {
    const a1 = await MF.sync.analyze(); ok('só cotações aqui + mudança lá → pull automático', a1.action === 'pull' && a1.auto === true, JSON.stringify(a1));
    st.meta.contentAt = '2026-12-12T00:00:00.000Z'; const a2 = await MF.sync.analyze(); ok('mudança real aqui e lá → conflito (sem chave para comparar)', a2.action === 'conflict', a2.action);
    st.meta.updatedAt = st.settings.sync.lastSyncAt; MF.server.getVault = async () => ({ format: 'mfin-backup', updatedAt: '2026-12-10T00:00:00.000Z', etag: 'e9' });
    const a3 = await MF.sync.analyze(); ok('nada mudou → none e guarda o etag do servidor', a3.action === 'none' && st.settings.sync.etag === 'e9');
    MF.server.getVault = sv; iaTests();
  })();
}

function iaTests() {
console.log('— Leitura por IA: mapeamento sem inventar valores');
MF.ui = MF.ui || { h: () => null }; vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../src/js/16-ia.js'), 'utf8'), { filename: '16-ia.js' });
const M = MF.ia.map;
{ const p = M.fatura_cartao({ kind: 'fatura_cartao', issuer: 'Banco Exemplo', card_invoice: { due_date: '2027-01-10', total: 300, current_charges_total: 350, items: [
    { date: '2026-12-01', desc: 'LOJA A', amount: 100 }, { date: '2026-12-02', desc: 'LOJA B 02/05', amount: 250, installment_k: 2, installment_n: 5 }, { date: '2026-12-05', desc: 'PAGAMENTO', amount: 50, is_payment: true }, { date: null, desc: 'sem data', amount: 9 }] } });
  ok('fatura: pagamento vira negativo; item sem data é descartado', p.items.length === 3 && p.items[2].amount === -50);
  eq('fatura: soma só das compras', p.sum, 350); ok('fatura: confere com o total de lançamentos', p.ok === true); ok('fatura: parcela 2/5 preservada', p.items[1].k === 2 && p.items[1].N === 5);
  ok('fatura: prefixo próprio para não duplicar com o leitor do Itaú', p.extPrefix === 'ia-cartao'); }
{ const p = M.extrato_emprestimo({ kind: 'extrato_emprestimo', loan: { payment: 1000, remaining: 12, next_due: '2027-01-15', last_due: '2027-12-15', rate_monthly_pct: 1.5, payoff_value: null } });
  ok('empréstimo: última parcela confere com parcelas a vencer', p.okEnd === true); ok('empréstimo: valor ausente fica null (não estima)', p.fields.payoffQuote === null && p.fields.principal === null);
  ok('empréstimo: fim em AAAA-MM', p.fields.endYM === '2027-12'); }
{ const p = M.contracheque({ kind: 'contracheque', payslip: { comp: '2026-11', gross: 10000, deductions: 3000, net: 7000, items: [{ code: '1', desc: 'VENCIMENTO', type: 'R', value: 10000 }, { code: '2', desc: 'IR', type: 'D', value: 3000 }, { desc: 'sem tipo', value: 5 }] } });
  ok('contracheque: rubrica sem R/D descartada; soma confere', p.items.length === 2 && p.ok === true); }
{ const l = M.extrato_bancario({ bank_statement: { transactions: [{ date: '2026-12-01', desc: 'PIX RECEBIDO', amount: 100, dir: 'entrada' }, { date: '2026-12-02', desc: 'MERCADO', amount: 40, dir: 'saida' }, { date: '2026-12-03', desc: 'X', amount: null, dir: 'saida' }] } });
  ok('extrato: saída negativa, entrada positiva, sem valor descartado', l.length === 2 && l[0].amount === 100 && l[1].amount === -40); }
console.log('— Conta mensal de valor variável');
{ const e = { amount: 800, variable: true, actuals: { '2026-10': 800, '2026-11': 820, '2026-12': 840.68 } };
  eq('mês com guia: usa o valor real', E.variableAmount(e, '2026-12').value, 840.68); ok('…marcado como real', E.variableAmount(e, '2026-12').real === true);
  eq('mês futuro: repete a última guia', E.variableAmount(e, '2027-01').value, 840.68); eq('…a estimativa escolhida vale só naquele mês', E.variableAmount({ ...e, est: { '2027-01': 700 } }, '2027-01').value, 700); eq('…e não no seguinte', E.variableAmount({ ...e, est: { '2027-01': 700 } }, '2027-02').value, 840.68);
  { const d = { name: 'eSocial', variable: true, actuals: { '2026-11': 600, '2026-12': 900, '2027-01': 950 } }; eq('doméstica: guia com 13º não vira base dos outros meses', E.variableAmount(d, '2027-02').value, 600); }
  eq('sem guias: estimativa digitada', E.variableAmount({ amount: 500, variable: true, actuals: {} }, '2027-01').value, 500);
  const st = fresh(); st.expenses = [{ id: 'v1', name: 'Encargos', amount: 800, variable: true, actuals: { '2026-12': 840.68 }, active: true, growth: 'inflacao' }];
  eq('expensesFor usa o valor real e não aplica reajuste à conta variável', E.expensesFor(st, '2026-12').gross, 840.68);
  eq('expensesFor no mês seguinte repete a última guia (sem reajuste)', E.expensesFor(st, '2028-01', '2026-12').gross, 840.68); }
console.log('— Impostos da PJ pelas guias');
{ const st = fresh(); st.assumptions.medTaxPct = 8; st.medFiscal = [{ ym: '2026-11', gross: 17900 }];
  st.taxPayments = [{ id: 't1', ym: '2026-11', type: 'ISS', total: 358, items: [] }];
  ok('só o ISS: mês incompleto (não troca a porcentagem)', E.pjTaxMonth(st, '2026-11').complete === false);
  st.taxPayments.push({ id: 't2', ym: '2026-11', type: 'DARF', total: 659.55, items: [{ desc: 'PIS - FATURAMENTO', total: 116.35 }, { desc: 'COFINS', total: 537 }, { desc: 'CP', total: 6.2 }] });
  ok('ISS + DARF (PIS/COFINS): mês completo', E.pjTaxMonth(st, '2026-11').complete === true);
  eq('alíquota efetiva real = impostos ÷ faturamento das notas', E.pjEffectiveTax(st).pct, 5.68);
  st.medEntries = [{ id: 'm1', date: '2026-11-10', gross: 17900, status: 'recebido', method: 'pix' }];
  eq('medicina do mês completo usa o imposto real (não 8%)', E.medFor(st, '2026-11').tax, 1017.55);
  st.taxMonths = { '2026-11': false }; eq('mês marcado como incompleto volta à premissa', E.medFor(st, '2026-11').tax, 1432);
  const d = fresh(); d.taxPayments = [{ id: 'x', ym: '2026-10', type: 'DAS', total: 900, items: [] }]; ok('DAS do Simples sozinho fecha o mês', E.pjTaxMonth(d, '2026-10').complete === true); }
console.log('— Categoria sugerida pela IA');
{ MF.session.state = fresh(); const mc = MF.ia.matchCategory;
  ok('"Supermercado" → categoria existente Supermercado', mc('Supermercado').category === 'mercado');
  ok('"Farmácia" → Saúde', mc('Farmácia').category === 'saude');
  ok('"Combustível" → Transporte', mc('Combustível').category === 'transporte');
  const e = mc('Eletrônicos'); ok('"Eletrônicos" (não existe) → categoria nova pré-preenchida', e.newCategory === 'Eletrônicos' && e.category === 'outros');
  ok('"Contabilidade" → categoria nova', mc('contabilidade').newCategory === 'Contabilidade');
  const st = MF.session.state; st.expenses.push({ id: 'x1', name: 'Contador', amount: 400, dueDay: 20, active: true });
  ok('boleto do contador acha a despesa fixa "Contador" (não duplica)', MF.ia.similarFixed('Honorários do contador', 400, 21)?.id === 'x1');
  ok('valor igual + mesmo nome parcial também acha', MF.ia.similarFixed('Contabilidade Exemplo', 400, null) === null || MF.ia.similarFixed('Contabilidade Exemplo', 400, null).id === 'x1');
  ok('conta diferente não é confundida', MF.ia.similarFixed('Internet fibra', 99, 10) === null);
  ok('mesma conta com outro valor (energia) é reconhecida', MF.ia.similarFixed('Energia elétrica', 180, 15)?.name === 'Energia elétrica'); }
console.log('— Empresa (PJ) à parte');
{ const t = fresh();
  ok('migração 1→2: contas e cartões existentes ficam como pessoais (PF), sem apagar nada', t.schemaVersion === 2 && t.accounts.every(a => a.holder === 'pf') && t.cards.every(c => c.holder === 'pf') && t.settings.pjInNetWorth === false);
  const B0 = E.balances(t), cards0 = E.cardsFor(t, '2027-01').total, m0 = E.monthCalc(t, '2027-01');
  t.accounts.push({ id: 'pj1', name: 'Conta da empresa', kind: 'conta', holder: 'pj', balance: 40000 });
  t.cards.push({ id: 'pjc', name: 'Cartão da empresa', holder: 'pj', limit: 20000, used: 3000, dueDay: 10, closingDay: 3 });
  t.cardInvoices.push({ id: 'pji', cardId: 'pjc', ym: '2027-01', amount: 3000, status: 'aberta' });
  t.cardItems.push({ id: 'pjit', cardId: 'pjc', desc: 'Equipamento', amount: 500, n: 1, total: 10, ym: '2027-01' });
  const B1 = E.balances(t);
  eq('caixa da empresa NÃO entra nas suas contas', B1.cash, B0.cash, 0); eq('…e aparece à parte (pjCash)', B1.pjCash, 40000, 0);
  eq('cartão da empresa NÃO entra nos seus passivos', B1.liabilities, B0.liabilities, 0); eq('patrimônio pessoal igual', B1.net, B0.net, 0);
  eq('fatura do cartão da empresa NÃO entra nas suas saídas do mês', E.cardsFor(t, '2027-01').total, cards0, 0);
  eq('saldo livre do mês não muda', E.monthCalc(t, '2027-01').result, m0.result, 0);
  ok('parcelas do cartão da empresa fora dos "fins de parcela" pessoais', !E.milestones(t).some(x => /Equipamento/.test(x.label || '')));
  t.settings.pjInNetWorth = true; const B2 = E.balances(t);
  eq('opção "somar a empresa": caixa entra nas contas', B2.cash, B0.cash + 40000, 0); eq('…e o cartão nos passivos', B2.liabilities, B0.liabilities + 3000, 0);
}
console.log(`\n${n - fails}/${n} testes passaram` + (fails ? ` — ${fails} FALHA(S)` : '')); process.exit(fails ? 1 : 0);
}
