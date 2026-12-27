/* =====================================================================
 * LEITURA DE PDF — funções puras (sem interface), testáveis em Node.
 * Recebem as páginas já convertidas em linhas: [{ rows: [{ y, items:[{x,str}] }] }].
 * Cada leitor conhece UM layout. Documento desconhecido → null.
 * ===================================================================== */
MF.pdfParse = (() => {
  const U = MF.util;
  const MONEY = /^-?\d{1,3}(?:\.\d{3})*,\d{2}$/;
  const num = s => { s = String(s || '').replace(/^R\$\s*/, '').trim(); if (!/^-?[\d.]+,\d{2}$/.test(s)) return null; return Number(s.replace(/\./g, '').replace(',', '.')); };
  const brDate = s => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
  const MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const up = s => U.norm(s).toUpperCase();

  /** Agrupa itens de texto (x, y, str) em linhas, de cima para baixo. */
  function toRows(items, tol = 2.5) {
    const sorted = items.filter(i => String(i.str).trim()).sort((a, b) => b.y - a.y || a.x - b.x); const rows = [];
    for (const it of sorted) { const r = rows.find(r => Math.abs(r.y - it.y) <= tol); if (r) r.items.push(it); else rows.push({ y: it.y, items: [it] }); }
    for (const r of rows) r.items.sort((a, b) => a.x - b.x);
    return rows.sort((a, b) => b.y - a.y);
  }
  const rowText = r => r.items.map(i => String(i.str).trim()).join(' ').replace(/\s+/g, ' ').trim();
  const allText = pages => pages.map(p => p.rows.map(rowText).join('\n')).join('\n');

  function detect(pages) {
    const t = up(allText(pages));
    if (t.length < 40) return 'sem-texto';
    if (/DEMONSTRATIVO DE PAGAMENTO|CONTRACHEQUE:/.test(t) && /JUSTICA FEDERAL|JFDF|PODER JUDICIARIO/.test(t) && /RUBRICA|BRUTO/.test(t)) return 'contracheque';
    if (/ITAU/.test(t) && /TOTAL DESTA FATURA/.test(t) && /LANCAMENTOS/.test(t)) return 'itau';
    if (/EXTRATO DE CONTA/.test(t) && /MERCADO PAGO/.test(t) && /ID DA OPERACAO/.test(t) && /SALDO INICIAL/.test(t)) return 'mp-extrato';
    if (/EXTRATO DE OPERACAO/.test(t) && /CREDITO DIRETO AO CONSUMIDOR/.test(t) && /SALDO DEVEDOR/.test(t)) return 'bb-cdc';
    if (/DDC - DOCUMENTO DESCRITIVO DE CREDITO/.test(t) && /CRONOGRAMA DE PRESTACOES/.test(t)) return 'bb-ddc';
    return null;
  }

  /* ---------------------- contracheque (JF / TRF1) ---------------------- */
  const RUB = /^(\d{6}) (.+?) (\d{1,4}) (?:(\d{2}\/\d{4}) )?([RD]) (\S+) (-?[\d.]+,\d{2})$/;
  function payslip(pages) {
    const rows = pages.flatMap(p => p.rows); const t = up(allText(pages));
    const natalina = /GRATIFICACAO NATALINA/.test(t) && !/FOLHA ORDINARIA/.test(t);
    let comp = null;
    const m = new RegExp(`(${MESES.join('|')})\\/(\\d{4})`).exec(t);
    if (m) comp = `${m[2]}-${String(MESES.indexOf(m[1]) + 1).padStart(2, '0')}`;
    if (natalina) { const y = /NATALINA (\d{4})/.exec(t); if (y) comp = `${y[1]}-11`; }
    const items = [];
    for (const r of rows) { const x = RUB.exec(rowText(r)); if (!x) continue;
      items.push({ code: x[1], desc: x[2].trim(), seq: x[3], ref: x[4] || null, type: x[5], prazo: x[6], value: num(x[7]) }); }
    let gross = null, ded = null, net = null;
    const hi = rows.findIndex(r => /BRUTO/.test(up(rowText(r))) && /DESCONTOS/.test(up(rowText(r))) && /LIQUIDO/.test(up(rowText(r))));
    if (hi >= 0) for (let k = hi + 1; k < Math.min(rows.length, hi + 4); k++) { const v = rows[k].items.map(i => num(i.str)).filter(U.isNum); if (v.length >= 3) { [gross, ded, net] = v.slice(-3); break; } }
    const sumR = U.r2(U.sum(items.filter(i => i.type === 'R'), i => i.value)), sumD = U.r2(U.sum(items.filter(i => i.type === 'D'), i => i.value));
    const pay = /(\d{2}\/\d{2}\/\d{4})/.exec(rows.slice(0, 12).map(rowText).join(' '));
    return { kind: natalina ? 'natalina' : 'mensal', comp, items, gross, ded, net, sumR, sumD, ok: U.isNum(gross) && Math.abs(sumR - gross) < 0.02 && Math.abs(sumD - ded) < 0.02, printed: pay ? brDate(pay[1]) : null };
  }

  /* --------------------------- fatura Itaú (PDF) --------------------------- */
  const ITAU_CAT = { supermercado: 'mercado', restaurante: 'lazer', saude: 'saude', vestuario: 'vestuario', viagem: 'lazer', educacao: 'educacao', transporte: 'transporte', hobby: 'lazer', diversao: 'lazer', farmacia: 'saude', veiculos: 'transporte', casa: 'casa' };
  function itau(pages) {
    const flat = allText(pages); const T = up(flat);
    const g = (re, txt = flat) => { const m = re.exec(txt); return m ? m[1] : null; };
    const due = brDate(g(/Vencimento:\s*(\d{2}\/\d{2}\/\d{4})/i));
    const issued = brDate(g(/Emiss[aã]o:\s*(\d{2}\/\d{2}\/\d{4})/i)) || due;
    const totalRow = pages.flatMap(p => p.rows).find(r => /TOTAL DESTA FATURA/.test(up(rowText(r))));
    const total = totalRow ? num(totalRow.items.map(i => i.str).filter(s => MONEY.test(String(s).trim())).slice(-1)[0]) : null;
    const curRow = pages.flatMap(p => p.rows).find(r => /^LANCAMENTOS ATUAIS/.test(up(rowText(r)).replace(/^L /, '')));
    const current = curRow ? num(curRow.items.map(i => String(i.str).trim()).filter(s => MONEY.test(s)).slice(-1)[0]) : null;
    const [iy, im] = issued ? issued.split('-').map(Number) : [new Date().getFullYear(), 12];
    const yearOf = (dd, mm) => (mm > im ? iy - 1 : iy) + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    const items = []; let mode = null;
    for (const pg of pages) {
      const xs = pg.rows.flatMap(r => r.items.map(i => i.x)); const maxX = Math.max(...xs, 600);
      const split = maxX > 450 ? 340 : 1e9; // duas colunas
      for (const side of [0, 1]) {
        const col = pg.rows.map(r => ({ y: r.y, items: r.items.filter(i => side ? i.x >= split : i.x < split) })).filter(r => r.items.length);
        for (let k = 0; k < col.length; k++) {
          const toks = col[k].items.map(i => String(i.str).trim()).filter(Boolean); const line = up(toks.join(' '));
          if (/^PAGAMENTOS EFETUADOS/.test(line)) { mode = null; continue; }
          if (/^LANCAMENTOS: (COMPRAS E SAQUES|PRODUTOS E SERVICOS)/.test(line)) { mode = 'take'; continue; }
          if (/^COMPRAS PARCELADAS|^ENCARGOS COBRADOS|^CREDIARIO|^LIMITES|^TOTAL DOS LANCAMENTOS|^RESUMO/.test(line)) { mode = null; continue; }
          if (mode !== 'take') continue;
          const dm = /^(\d{2})\/(\d{2})$/.exec(toks[0] || ''); if (!dm) continue;
          const vi = toks.findIndex((s, j) => j > 0 && MONEY.test(s)); if (vi < 2) continue;
          let desc = toks.slice(1, vi).join(' ').replace(/\s+/g, ' ').trim(); let kN = null;
          const pm = /^(.*?)\s*(\d{2})\/(\d{2})$/.exec(desc); if (pm && +pm[3] > 1 && +pm[2] <= +pm[3]) { desc = pm[1].trim(); kN = [+pm[2], +pm[3]]; }
          let hint = null; const nx = col[k + 1]; if (nx) { const nt = nx.items.map(i => String(i.str).trim()); if (!/^\d{2}\/\d{2}$/.test(nt[0]) && !nt.some(s => MONEY.test(s))) hint = U.norm(nt[0] || '').split(' ')[0]; }
          items.push({ date: yearOf(+dm[1], +dm[2]), desc, amount: num(toks[vi]), k: kN ? kN[0] : null, N: kN ? kN[1] : null, catHint: hint && ITAU_CAT[hint] || null });
        }
      }
    }
    const sum = U.r2(U.sum(items, i => i.amount));
    return { due, total, current, items, sum, ok: U.isNum(current) ? Math.abs(sum - current) < 0.02 : null, source: 'pdf', hasPayments: /PAGAMENTOS EFETUADOS/.test(T) };
  }

  /* -------------------- extrato de operação BB (CDC) -------------------- */
  function bbCdc(pages) {
    const kv = {};
    for (const r of pages.flatMap(p => p.rows)) { const t = rowText(r); const m = /^([A-Za-zÀ-ú. ()%/]+?)\.*:\s*(.*)$/.exec(t); if (m) kv[U.norm(m[1]).replace(/[^a-z0-9]/g, '')] = m[2].trim(); }
    const g = k => kv[k] || null;
    const tx = /([\d,]+)%\s*a\.m\.\s*([\d,]+)%\s*a\.a\./.exec(g('taxadejuros') || '');
    const pct = s => { const v = String(s || '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(v) ? Number(v) : null; };
    const op = /(\d{4,})/.exec(g('operacao') || '');
    const end = brDate(g('datadevencimento'));
    const f = {
      contractRef: op ? '…' + op[1].slice(-4) : null, modality: (g('modalidade') || '').replace(/^\d+\s*/, '') || null,
      contractDate: brDate(g('datadocontrato')), rateMonthlyPct: tx ? pct(tx[1]) : null, rateAnnualPct: tx ? pct(tx[2]) : null,
      totalInstallments: parseInt(g('qtprestacoes'), 10) || null, dueDay: parseInt(g('diadodebito'), 10) || null,
      released: num(g('vlsolicitado')), principal: num(g('vlfinanciado')), contractEnd: end, endYM: end ? end.slice(0, 7) : null,
      cetMonthlyPct: pct(g('custoefetam')), cetAnnualPct: pct(g('custoefetaa')), totalNominal: num(g('vltotalparcelas')),
      remaining: parseInt(g('qtparcelasemser'), 10) || null, nextDue: brDate(g('proximovencimento')), payment: num(g('vlproxprestacao')) ?? num(g('vlbaseprestacao')),
      balance: num(g('saldodevedor')), balanceDate: brDate(g('posicaoem')),
    };
    f.remainingAtBalance = f.remaining;
    return { fields: f, status: g('situacaooperacao'), ok: U.isNum(f.balance) && U.isNum(f.remaining) };
  }
  /* ------------- DDC — Documento Descritivo de Crédito (BB, consignado/CDC) -------------
   * Página costuma vir girada: cada linha do PDF traz pares "rótulo | valor". Lemos só os campos
   * financeiros; nome, CPF, agência, conta e número completo do contrato NÃO são guardados. */
  const DDC = { 'descricao da modalidade': 'modality', 'n.o do contrato': 'contract', 'data do contrato': 'contractDate', 'primeiro vencimento': 'firstDue', 'ultimo vencimento': 'lastDue',
    'data do proximo vencimento': 'nextDue', 'dia do debito': 'dueDay', 'sistema de pagamento': 'system', 'prazo': 'term', 'qtd parcelas da operacao': 'total', 'qtde. de parcelas em ser': 'remaining',
    'qtde. de parcelas em atraso': 'late', 'valor da parcela': 'payment', 'soma das prestacoes': 'totalNominal', 'valor solicitado': 'released', 'valor financiado': 'principal', 'valor dos tributos': 'taxes',
    'custo efetivo total-cet a.m.': 'cetM', 'custo efetivo total-cet a.a.': 'cetA', 'taxa de juros a.m': 'rateM', 'taxa de juros nominal a.a': 'rateNomA', 'taxa de juros efetiva a.a.': 'rateA',
    'saldo liquidacao antecipada': 'payoff', 'posicao': 'position', 'situacao da operacao': 'status', 'valor total pago': 'paid', 'valor dos juros totais': 'interestPaid' };
  const lbl = x => U.norm(String(x || '')).replace(/º/g, 'o').replace(/\s+/g, ' ').trim();
  function bbDdc(pages) {
    const kv = {};
    for (const r of pages.flatMap(p => p.rows)) { const it = r.items.map(i => String(i.str).trim()).filter(Boolean);
      for (let k = 0; k < it.length - 1; k++) { const key = DDC[lbl(it[k])]; if (key && !(key in kv) && !DDC[lbl(it[k + 1])]) kv[key] = it[k + 1]; } }
    const pct = v => { const x = Number(String(v || '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
    const int = v => { const x = parseInt(v, 10); return Number.isFinite(x) ? x : null; };
    const pos = brDate(kv.position), end = brDate(kv.lastDue);
    const f = {
      contractRef: kv.contract && /\d{4,}/.test(kv.contract) ? '…' + kv.contract.replace(/\D/g, '').slice(-4) : null,
      modality: kv.modality || null, contractDate: brDate(kv.contractDate), rateMonthlyPct: pct(kv.rateM), rateAnnualPct: pct(kv.rateA),
      cetMonthlyPct: pct(kv.cetM), cetAnnualPct: pct(kv.cetA), totalInstallments: int(kv.total || kv.term), dueDay: int(kv.dueDay),
      released: num(kv.released), principal: num(kv.principal), contractEnd: end, endYM: end ? end.slice(0, 7) : null, totalNominal: num(kv.totalNominal),
      remaining: int(kv.remaining), nextDue: brDate(kv.nextDue), payment: num(kv.payment),
      payoffQuote: num(kv.payoff), payoffQuoteDate: pos, balance: num(kv.payoff), balanceDate: pos,
    };
    f.remainingAtBalance = f.remaining;
    // conferência interna: prazo − parcelas a vencer = parcelas pagas; última parcela = próxima + (restantes − 1)
    const okEnd = f.nextDue && f.endYM && f.remaining ? U.addM(U.ymOf(f.nextDue), f.remaining - 1) === f.endYM : null;
    return { fields: f, status: kv.status || null, late: int(kv.late) || 0, system: kv.system || null, ok: U.isNum(f.payment) && U.isNum(f.remaining) && okEnd !== false, okEnd, kind: 'ddc' };
  }
  /* ---------------------- extrato do Mercado Pago (PDF) ---------------------- */
  /** Cada lançamento tem um número de operação; a descrição pode ocupar várias linhas em volta dele. Não guarda CPF/CNPJ nem o número da conta. */
  function mpExtrato(pages) {
    const t = allText(pages), g = re => { const m = re.exec(t); return m ? m[1] : null; }, val = s => { const n = num(String(s || '').replace(/\s/g, '')); return U.isNum(n) ? n : null; }, D = s => { const m = /(\d{2})-(\d{2})-(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
    const V = '(R\\$\\s*-?\\s*[\\d.]+,\\d{2})', top = k => val(g(new RegExp(k + '\\s*:?\\s*' + V, 'i'))), list = [];
    for (const p of pages) {
      const A = []; for (const r of p.rows) { const s = rowText(r), m = /(?:^|\s)(\d{6,})\s+(R\$\s*-?\s*[\d.]+,\d{2})\s+(R\$\s*-?\s*[\d.]+,\d{2})\s*$/.exec(s); if (!m) continue; const at = r.items.find(i => String(i.str).includes(m[1])); A.push({ y: r.y, x: at ? at.x : 200, id: m[1], amount: val(m[2]), bal: val(m[3]), date: null, d: [] }); }
      if (!A.length) continue; const yMax = Math.max(...A.map(a => a.y)) + 40;
      for (const r of p.rows) { if (r.y > yMax) continue; const a = A.reduce((b, c) => Math.abs(c.y - r.y) < Math.abs(b.y - r.y) ? c : b); if (Math.abs(a.y - r.y) > 26) continue;
        for (const i of r.items) { if (i.x >= a.x - 2) continue; let s = String(i.str).trim(); if (!s) continue; const d = /^(\d{2}-\d{2}-\d{4})\s*/.exec(s); if (d && Math.abs(a.y - r.y) < 5) { if (!a.date) a.date = D(d[1]); s = s.slice(d[0].length); } if (s && !/^(Data|Descri\S*)$/i.test(s)) a.d.push([r.y, i.x, s]); } }
      for (const a of A) if (a.date && U.isNum(a.amount) && a.amount !== 0) list.push({ date: a.date, amount: a.amount, desc: a.d.sort((x, y) => y[0] - x[0] || x[1] - y[1]).map(x => x[2]).join(' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Lançamento', fitid: a.id, bal: a.bal });
    }
    const per = /De\s+(\d{2}-\d{2}-\d{4})\s+a[lo]?\s+(\d{2}-\d{2}-\d{4})/i.exec(t), doc = (g(/CPF\/CNPJ:\s*([\d./-]+)/i) || '').replace(/\D/g, ''), acc = (g(/Conta:\s*([\d-]+)/) || '').replace(/\D/g, '');
    return { list, holder: doc.length === 14 ? 'pj' : doc.length === 11 ? 'pf' : null, last4: acc.slice(-4) || null, meta: { opening: top('Saldo inicial'), closing: top('Saldo final'), totalIn: top('Entradas'), totalOut: (v => U.isNum(v) ? Math.abs(v) : null)(top('Sa[ií]das')), periodEnd: per ? D(per[2]) : null, source: 'pdf' } };
  }
  return { mpExtrato, toRows, rowText, allText, detect, payslip, itau, bbCdc, bbDdc, num };
})();
