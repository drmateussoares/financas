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
  /** Histórico de faturas de uma concessionária (luz, água, gás): uma linha por mês. { kind, rows: [{ ym, v, paid }] } ou null. */
  function history(pages) {
    const L = pages.flatMap(p => p.rows || p).map(rowText), T = U.norm(L.join('\n')); if (!/historico/.test(T) || !/fatura|consumo|conta/.test(T)) return null; const iso = d => `${d.slice(6)}-${d.slice(3, 5)}-${d.slice(0, 2)}`, rows = [];
    for (const t of L) { const m = /^(0[1-9]|1[0-2])\/(20\d{2})\s.*?R\$\s*((?:\d{1,3}(?:\.\d{3})*|\d+),\d{2})(?:\s+(\d{2}\/\d{2}\/\d{4}))?\s*$/.exec(t); if (m) rows.push({ ym: `${m[2]}-${m[1]}`, v: Number(m[3].replace(/\./g, '').replace(',', '.')), paid: m[4] ? iso(m[4]) : null }); }
    return rows.length >= 2 ? { kind: /\bkwh\b|energia/.test(T) ? 'luz' : /\bm3\b|m³|agua|esgoto/.test(T) ? 'agua' : /\bgas\b/.test(T) ? 'gas' : null, rows: rows.sort((a, b) => a.ym < b.ym ? -1 : 1) } : null;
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

  /* ---------- guias e boletos: o código de barras traz o valor, com dígitos de conferência ---------- */
  const mod10 = d => { let t = 0, w = 2; for (let i = d.length - 1; i >= 0; i--) { const x = Number(d[i]) * w; t += x > 9 ? x - 9 : x; w = 3 - w; } return (10 - t % 10) % 10; };
  const sum11 = d => { let t = 0, w = 2; for (let i = d.length - 1; i >= 0; i--) { t += Number(d[i]) * w; w = w === 9 ? 2 : w + 1; } return t % 11; };
  const mod11 = d => { const r = sum11(d); return r < 2 ? 0 : 11 - r; }, bar11 = d => { const x = 11 - sum11(d); return x > 9 || x === 0 ? 1 : x; };
  /** Linha digitável (47 = boleto de banco, 48 = guia ou conta de consumo) → { v, due, seg } ou null se algum dígito não bate. */
  function payCode(txt) {
    const d = String(txt || '').replace(/\D/g, '');
    if (d.length === 48 && d[0] === '8') {
      const dv = /[67]/.test(d[2]) ? mod10 : /[89]/.test(d[2]) ? mod11 : null, B = [0, 12, 24, 36].map(i => d.slice(i, i + 12)); if (!dv || B.some(b => dv(b.slice(0, 11)) !== Number(b[11]))) return null;
      const bar = B.map(b => b.slice(0, 11)).join(''); if (dv(bar.slice(0, 3) + bar.slice(4)) !== Number(bar[3])) return null;
      return { type: 'guia', seg: d[1], v: /[68]/.test(d[2]) ? Number(bar.slice(4, 15)) / 100 : null, due: null };
    }
    if (d.length === 47) {
      const F = [[0, 9], [10, 20], [21, 31]]; if (F.some(([a, b]) => mod10(d.slice(a, b)) !== Number(d[b]))) return null;
      const bar = d.slice(0, 4) + d[32] + d.slice(33) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31); if (bar11(bar.slice(0, 4) + bar.slice(5)) !== Number(bar[4])) return null;
      const f = Number(d.slice(33, 37)), v = Number(d.slice(37)) / 100; // o contador de dias recomeçou em 1000 no dia 22/02/2025
      return { type: 'boleto', seg: null, v: v > 0 ? v : null, due: f >= 1000 ? U.addDays('2025-02-22', f - 1000) : null };
    }
    return null;
  }
  function findCode(rows) {
    for (const r of rows) for (const m of rowText(r).match(/\d[\d.\s-]{44,}\d/g) || []) { const d = m.replace(/\D/g, ''); for (const n of [48, 47]) for (let i = 0; i + n <= d.length; i++) { const c = payCode(d.slice(i, i + n)); if (c) return c; } }
    return null;
  }
  /** Guia de imposto, conta de consumo ou boleto. Só responde se achar um código de barras válido no documento. */
  function bill(pages) {
    const rows = pages.flatMap(p => p.rows), c = findCode(rows); if (!c) return null; const T = up(allText(pages)), g = re => { const m = re.exec(T); return m ? m[1] : null; };
    let due = c.due || brDate(g(/PAGAR ATE:?\s*(\d{2}\/\d{2}\/\d{4})/)) || brDate(g(/VENCIMENTO:?\s*(\d{2}\/\d{2}\/\d{4})/));
    if (!due) { const i = rows.findIndex(r => /VENCIMENTO/.test(up(rowText(r)))); if (i >= 0) for (let k = i; k < Math.min(rows.length, i + 4) && !due; k++) due = brDate(rowText(rows[k])); }
    const pm = new RegExp(`(${MESES.join('|')})\\s*(?:\\/|DE)\\s*(20\\d{2})`).exec(T), pn = /(?:\bPA:?|\bREF(?:ERENTE|ERENCIA)?\.?(?: A)?:?|COMPETENCIA:?|APURACAO:?)\s*(0[1-9]|1[0-2])\/(20\d{2})/.exec(T);
    const comp = pn ? `${pn[2]}-${pn[1]}` : pm ? `${pm[2]}-${String(MESES.indexOf(pm[1]) + 1).padStart(2, '0')}` : null;
    let issuer = null; const bi = rows.findIndex(r => /BENEFICIARIO|CEDENTE/.test(up(rowText(r)))); if (bi >= 0) for (const r of rows.slice(bi, bi + 3)) { const t = rowText(r).replace(/.*(benefici[aá]rio( final)?|cedente)\s*:?/i, '').replace(/(CPF\/CNPJ|CNPJ|CPF|Ag[eê]ncia).*$/i, '').replace(/[\d./-]{6,}/g, '').replace(/\s+\d{1,6}\s*$/, '').trim(); if (t.length > 4 && /[a-z]{3}/i.test(t)) { issuer = t.slice(0, 60); break; } }
    const items = []; for (const r of rows) { const m = /^\s*(\d{4})\s+(\D.*?)\s+((?:\d{1,3}(?:\.\d{3})*|\d+),\d{2})(?:\s|$)/.exec(rowText(r)); if (m && !items.some(x => x.code === m[1])) items.push({ code: m[1], v: Number(m[3].replace(/\./g, '').replace(',', '.')) }); } // composição da guia: código da receita e valor
    const pj = /PAGADOR[\s\S]{0,160}\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(T.replace(/^[\s\S]*BENEFICIARIO(?=[\s\S]*PAGADOR)/, ''));
    const is = re => re.test(T), t13 = is(/13.{0,3}\s*SALARIO|DECIMO TERCEIRO/), gov = c.type === 'guia' && /[15]/.test(c.seg);
    const [nature, name, kind] = is(/ESOCIAL/) && is(/ARRECADACAO/) && !is(/COFINS|IRPJ/) ? ['esocial', t13 ? 'eSocial 13º salário' : 'eSocial (empregada doméstica)', t13 ? 'once' : 'pf'] : gov && is(/SIMPLES NACIONAL/) ? ['das', 'DAS (Simples Nacional)', 'fat1'] : gov && is(/\bISS(QN)?\b/) ? ['iss', 'ISS', 'fat1']
      : gov && is(/\bCBS\b/) ? ['cbs', 'CBS e IBS', 'fat1'] : gov && is(/COFINS|\bPIS\b/) ? ['fed', 'PIS e COFINS (DARF)', 'fat1'] : gov && is(/IRPJ|CSLL/) ? ['ir', 'IRPJ e CSLL (DARF)', 'fat3'] : gov && is(/RECEITAS FEDERAIS|\bDARF\b/) ? ['darf', 'DARF', 'pro'] : is(/CONTAB/) ? ['contador', 'Contador', 'pro'] : [null, issuer || 'Boleto', pj ? 'pro' : 'pf'];
    return { ...c, due, comp, nature, name, kind, issuer: c.type === 'boleto' ? issuer : null, items, t13, inss: nature === 'fed' && is(/\bCP (SEGURADOS|PATRONAL|DESCONTADA)|PREVIDENCIARIA/) };
  }
  return { history, payCode, bill, mpExtrato, toRows, rowText, allText, detect, payslip, itau, bbCdc, bbDdc, num };
})();
