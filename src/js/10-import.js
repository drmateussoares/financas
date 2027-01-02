/* =====================================================================
 * IMPORTAÇÃO DE ARQUIVOS — processada 100% no aparelho (nada é enviado).
 * Suporta: fatura Itaú (XLSX "Fatura aberta"), livro de NFS-e/ISSQN (XLSX),
 * extrato bancário OFX. Fluxo: ler → identificar → extrair → sugerir
 * categorias → marcar duplicados → conferir/editar → confirmar → desfazer.
 * Nomes/CPF de pacientes NUNCA são lidos do relatório de notas.
 * ===================================================================== */
MF.xlsx = (() => {
  const td = new TextDecoder();
  /** Lê um .zip (formato do .xlsx) usando o descompressor nativo do navegador. */
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Arquivo não é um XLSX válido.');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('XLSX corrompido.');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      files[name] = { method, data: u8.subarray(start, start + csize) };
    }
    return async name => {
      const f = files[name]; if (!f) return null;
      if (f.method === 0) return td.decode(f.data);
      if (f.method !== 8) throw new Error('Compressão não suportada.');
      if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador não consegue abrir XLSX (atualize o iOS/navegador).');
      const out = await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      return td.decode(out);
    };
  }
  const xml = t => new DOMParser().parseFromString(t, 'application/xml');
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return 0; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const txt = el => [...el.getElementsByTagName('t')].map(t => t.textContent).join('');
  /** Retorna [{name, rows:[[valor,...]]}] — números como Number, textos como String. */
  async function read(buf) {
    const get = await unzip(buf);
    const ss = await get('xl/sharedStrings.xml'); const shared = ss ? [...xml(ss).getElementsByTagName('si')].map(txt) : [];
    const wb = xml(await get('xl/workbook.xml')); const rels = xml(await get('xl/_rels/workbook.xml.rels') || '<r/>');
    const target = {}; for (const r of rels.getElementsByTagName('Relationship')) target[r.getAttribute('Id')] = r.getAttribute('Target');
    const sheets = [];
    for (const sh of wb.getElementsByTagName('sheet')) {
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let path = (target[rid] || '').replace(/^\/?xl\//, '').replace(/^\//, ''); path = 'xl/' + path;
      const x = await get(path); if (!x) continue;
      const rows = [];
      for (const row of xml(x).getElementsByTagName('row')) {
        const r = []; const ri = Number(row.getAttribute('r')) - 1;
        for (const c of row.getElementsByTagName('c')) {
          const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]; let val = null;
          if (t === 's') val = v ? shared[Number(v.textContent)] : null;
          else if (t === 'inlineStr') val = txt(c);
          else if (t === 'str' || t === 'e') val = v ? v.textContent : null;
          else if (t === 'b') val = v ? v.textContent === '1' : null;
          else val = v ? Number(v.textContent) : null;
          r[colIdx(c.getAttribute('r'))] = val;
        }
        rows[ri >= 0 ? ri : rows.length] = r;
      }
      sheets.push({ name: sh.getAttribute('name'), rows: Array.from(rows, r => r || []) });
    }
    return sheets;
  }
  /** Número serial do Excel → 'AAAA-MM-DD' */
  const serialToISO = n => { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 864e5)); return d.toISOString().slice(0, 10); };
  const toISO = v => typeof v === 'number' ? (v > 20000 && v < 80000 ? serialToISO(v) : null) : MF.util.parseDateBR(String(v || '').trim().slice(0, 10));
  return { read, toISO };
})();

MF.importer = (() => {
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI;
  const S = () => MF.session.state;
  const norm = s => U.norm(s).replace(/[^a-z0-9]/g, '');
  /** Escopo pelo titular: conta/cartão da empresa (PJ) → profissional. */
  const scopeOf = (st, x) => (x && x.holder === 'pj') ? 'profissional' : 'pessoal';
  const scopeCard = (st, cardId) => scopeOf(st, st.cards.find(c => c.id === cardId));
  /* ------------------------ categorização por palavras ------------------------ */
  const RULES = [
    ['impostos', /\biof\b|imposto|darf|tribut/], ['mercado', /hortifruti|supermerc|big box|sendas|carrefour|assai|atacad|pao de acucar|mercado|padaria|acougue|oba /],
    ['assinaturas', /apple\.com|spotify|netflix|globo|youtube|google one|smiles|uber \*?one|itau avisa|chatai|openai|amazon prime|disney|hbo|deezer|icloud|canva|oreate/],
    ['transporte', /uber|99\*|99 |posto|combust|estaciona|allpark|park|lava rapido|pedagio|tokio marine|seguro auto|localiza|movida/],
    ['saude', /drogasil|drogaria|farmac|rd saude|pliemed|laborat|clinica|hospital|plantao saude/], ['pets', /petz|pet shop|cobasi|veterin/],
    ['educacao', /faculdade|medx|whitebook|libano|curso|escola|livraria|medcof/], ['vestuario', /renner|zara|reserva|milon|riachuelo|c&a|hering|nike|decathlon|esporte/],
    ['lazer', /restaurante|pizzaria|bar |bar e|ifd\*|ifood|cafe|gelateria|gurume|bistro|hotel|latam|azul|gol linhas|airbnb|booking|cinema|ingresso/],
  ];
  const guessCategory = desc => { const d = ' ' + U.norm(desc) + ' '; for (const [c, re] of RULES) if (re.test(d)) return S().categories.some(x => x.id === c) ? c : 'outros'; return 'compras'; };

  /* ------------------------------ detecção ------------------------------ */
  const findCell = (rows, pred) => { for (let r = 0; r < rows.length; r++) for (let c = 0; c < (rows[r] || []).length; c++) if (pred(rows[r][c])) return [r, c]; return null; };
  const isTxt = re => v => typeof v === 'string' && re.test(U.norm(v));
  function detect(sheets) {
    for (const sh of sheets) {
      const hdr = sh.rows.findIndex(r => r && r.some(isTxt(/^lancamento$/)) && r.some(isTxt(/^parcelamento$/)) && r.some(isTxt(/^valor$/)));
      if (hdr >= 0) return { kind: 'itau', sheet: sh, hdr };
    }
    const nf = sheets.filter(sh => sh.rows.some(r => r && r.some(isTxt(/^dt\.? emissao$/)) && r.some(isTxt(/^valor doc/))));
    if (nf.length) return { kind: 'nfse', sheets: nf };
    return { kind: 'desconhecido' };
  }

  /* --------------------------- fatura Itaú (XLSX) --------------------------- */
  function parseItau(d) {
    const rows = d.sheet.rows, H = rows[d.hdr].map(v => U.norm(v || ''));
    const ci = name => H.findIndex(x => x === name);
    const cD = ci('data'), cL = ci('lancamento'), cP = ci('parcelamento'), cV = ci('valor'), cF = H.findIndex(x => /numero final|final/.test(x));
    let due = null, total = null;
    const v = findCell(rows, isTxt(/^vencimento$/)); if (v && rows[v[0] + 1]) due = MF.xlsx.toISO(rows[v[0] + 1][v[1]]);
    const t = findCell(rows, isTxt(/^valor( \(parcial\))?$/)); if (t && t[0] < d.hdr && rows[t[0] + 1]) total = U.parseNum(rows[t[0] + 1][t[1]]);
    const items = [];
    for (let r = d.hdr + 1; r < rows.length; r++) {
      const row = rows[r] || []; const desc = String(row[cL] ?? '').trim(); const val = U.parseNum(row[cV]);
      if (/^(sub)?total\b/i.test(U.norm(desc)) || U.norm(row.map(x => x ?? '').join(' ')).includes('subtotal')) break;
      if (!desc || val === null || !MF.xlsx.toISO(row[cD])) continue;
      const m = /parcela\s+(\d+)\s+de\s+(\d+)/i.exec(String(row[cP] || ''));
      items.push({ date: MF.xlsx.toISO(row[cD]), desc, amount: U.r2(val), k: m ? +m[1] : null, N: m ? +m[2] : null, final: cF >= 0 ? String(row[cF] || '').slice(-4) : '' });
    }
    return { due, total, items };
  }
  function planItau(p, cardId) {
    const s = S(); const ym = p.due ? U.ymOf(p.due) : U.ymNow();
    const rows = p.items.map(it => {
      const pay = it.amount < 0;
      const extId = it.extId || (p.extPrefix || 'itau') + ':' + [it.date, norm(it.desc), it.amount, it.k || 0, it.N || 0].join('|');
      // banco (Open Finance): a mesma compra pode ter vindo antes pelo PDF com outra descrição → mesma data (±2 dias) e valor no mesmo cartão
      const dupTx = s.transactions.find(t => t.extId === extId || (t.date === it.date && Math.abs(t.amount - it.amount) < 0.005 && norm(t.desc) === norm(it.desc)) || (p.loose && t.method === 'cartao' && t.cardId === cardId && Math.abs(t.amount - it.amount) < 0.005 && Math.abs(U.daysBetween(t.date, it.date)) <= 2));
      let fut = null;
      if (it.k && it.N && it.k < it.N) {
        const ex = s.cardItems.find(ci => ci.cardId === cardId && !ci.recurring && Math.abs(ci.amount - it.amount) < 0.011 && (ci.total || 1) === it.N && E.itemNumberAt(ci, ym) === it.k);
        fut = ex ? { exists: true, desc: ex.desc } : { exists: false, item: { cardId, desc: it.desc, amount: it.amount, n: it.k + 1, total: it.N, ym: U.addM(ym, 1), scope: scopeCard(s, cardId), category: guessCategory(it.desc), prov: 'doc' } };
      }
      // compra já lançada pela foto da nota (cupom) → usa a categoria escolhida lá
      const rc = !pay && s.cardItems.find(ci => ci.fromReceipt && ci.cardId === cardId && Math.abs(ci.amount - it.amount) < 0.011 && ci.purchaseDate && Math.abs(U.daysBetween(ci.purchaseDate, it.date)) <= 4);
      return { ...it, extId, pay, inc: !pay && !dupTx, dup: !!dupTx, category: rc ? rc.category : it.catHint && s.categories.some(c => c.id === it.catHint) ? it.catHint : guessCategory(it.desc), fromReceipt: !!rc, fut, status: pay ? 'pagamento (ignorado)' : dupTx ? 'já importado' : it.k ? `parcela ${it.k}/${it.N}` : 'à vista' };
    });
    return { ym, rows };
  }

  /* --------------------------- livro de NFS-e (XLSX) --------------------------- */
  function parseNfse(d) {
    const notes = [];
    for (const sh of d.sheets) {
      const rows = sh.rows; const hi = rows.findIndex(r => r && r.some(isTxt(/^dt\.? emissao$/)));
      const H = rows[hi].map(v => U.norm(v || ''));
      const cD = H.findIndex(x => /^dt\.? emissao$/.test(x)), cN = H.findIndex(x => /^n.? doc/.test(x)), cOp = H.findIndex(x => /natureza/.test(x)), cV = H.findIndex(x => /^valor doc/.test(x));
      // Colunas de nome/CPF do tomador NÃO são lidas.
      for (let r = hi + 1; r < rows.length; r++) {
        const row = rows[r] || []; const date = MF.xlsx.toISO(row[cD]); const val = U.parseNum(row[cV]);
        if (!date || val === null) continue;
        notes.push({ date, nf: String(row[cN] ?? ''), op: String(row[cOp] ?? ''), gross: U.r2(val), anulada: /anulad|cancelad/i.test(String(row[cOp] ?? '')) });
      }
    }
    const byYM = {}; for (const n of notes) { const k = U.ymOf(n.date); const m = byYM[k] || (byYM[k] = { ym: k, valid: 0, annulled: 0, count: 0 }); if (n.anulada) m.annulled += n.gross; else { m.valid += n.gross; m.count++; } }
    return { notes, months: Object.values(byYM).sort((a, b) => a.ym < b.ym ? -1 : 1) };
  }

  /* --------------------------------- OFX --------------------------------- */
  function parseOFX(text) {
    const out = []; const blocks = text.split(/<STMTTRN>/i).slice(1);
    for (const b of blocks) {
      const body = b.split(/<\/STMTTRN>/i)[0]; const f = {}; let m; const re = /<(\w+)>([^<\r\n]*)/g;
      while ((m = re.exec(body))) f[m[1].toUpperCase()] = m[2].trim();
      const dt = (f.DTPOSTED || '').slice(0, 8); const amt = U.parseNum((f.TRNAMT || '').replace(',', '.').includes('.') ? Number((f.TRNAMT || '').replace(',', '.')) : f.TRNAMT);
      if (dt.length !== 8 || amt === null) continue;
      out.push({ date: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`, amount: amt, fitid: f.FITID || '', desc: f.MEMO || f.NAME || f.TRNTYPE || 'Lançamento' });
    }
    return out;
  }

  /* --------------- extrato em planilha (CSV/Excel: Mercado Pago, PagBank, outros) --------------- */
  const HN = v => U.norm(String(v ?? '')).replace(/[^a-z0-9_ ]/g, ' ').replace(/\s+/g, ' ').trim();
  /** Lê um CSV (; ou , como separador; aspas; UTF-8 ou Windows-1252). */
  function parseCSV(buf) {
    let t = new TextDecoder('utf-8').decode(buf); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(buf);
    t = t.replace(/^\uFEFF/, '');
    const lines = t.split(/\r?\n/).filter(l => l.trim()); const head = lines.slice(0, 40).join('\n');
    const sep = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length / 2 ? ';' : (head.match(/\t/g) || []).length > 3 ? '\t' : ',';
    return lines.map(l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(x => x.trim()); });
  }
  const stmtDate = v => {
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return d.toISOString().slice(0, 10); } // data serial do Excel
    const x = String(v ?? '').trim(); let m;
    if ((m = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
    if ((m = x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return null;
  };
  const stmtNum = v => { if (typeof v === 'number') return v; let x = String(v ?? '').trim().replace(/R\$\s?/g, '').replace(/\s/g, ''); if (!x) return null;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(x)) x = x.replace(/,/g, ''); else if (/^-?\d+\.\d{1,2}$/.test(x)) { /* já é decimal com ponto */ } else return U.parseNum(x);
    const n = Number(x); return isFinite(n) ? n : null; };
  /** Bloco de resumo antes da tabela (ex.: INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE do Mercado Pago). */
  function statementSummary(rows) {
    const K = { opening: /^(initial_balance|initial balance|saldo inicial|saldo anterior)$/, closing: /^(final_balance|final balance|saldo final|saldo atual)$/, totalIn: /^(credits|creditos|entradas|total de entradas)$/, totalOut: /^(debits|debitos|saidas|total de saidas)$/ };
    for (let i = 0; i < Math.min(rows.length - 1, 40); i++) {
      const r = (rows[i] || []).map(HN); const ci = Object.fromEntries(Object.entries(K).map(([k, re]) => [k, r.findIndex(x => re.test(x))]));
      if (ci.opening < 0 && ci.closing < 0) continue;
      const v = rows[i + 1] || []; const o = {};
      for (const [k, j] of Object.entries(ci)) if (j >= 0) { const n = stmtNum(v[j]); if (n !== null) o[k] = k === 'totalOut' ? Math.abs(n) : n; }
      if (U.isNum(o.opening) || U.isNum(o.closing)) return o;
    }
    return {};
  }
  /** Acha a linha de cabeçalho e as colunas (data, descrição, valor ou crédito/débito, identificador). */
  function parseStatement(rows) {
    const is = (h, re) => re.test(HN(h));
    const RE = { date: /^(data|date|release date|release_date|dt|data (da |de )?(transacao|movimentacao|lancamento|operacao)|data e hora)$/, desc: /(descricao|historico|detalhe|description|estabelecimento|title|identificacao)/, type: /(transaction_type|transaction type|tipo|natureza|operacao)$/,
      amount: /^(valor|amount|transaction_net_amount|transaction net amount|net_amount|valor liquido|valor da transacao|valor \(r\)|valor r)$/, credit: /^(credito|creditos|entrada|entradas|valor credito)$/, debit: /^(debito|debitos|saida|saidas|valor debito)$/, id: /^(reference_id|reference id|id|identificador|codigo|id da transacao|id da operacao)$/, bal: /^(saldo|partial_balance|partial balance|saldo parcial|saldo apos|saldo do dia|balance)$/ };
    const summary = statementSummary(rows);
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = rows[i] || []; const col = k => r.findIndex(h => is(h, RE[k]));
      const c = { date: col('date'), desc: col('desc'), type: col('type'), amount: col('amount'), credit: col('credit'), debit: col('debit'), id: col('id'), bal: col('bal') };
      if (c.date < 0 || (c.amount < 0 && (c.credit < 0 || c.debit < 0))) continue;
      const out = [];
      for (const row of rows.slice(i + 1)) { if (!row) continue; const date = stmtDate(row[c.date]); if (!date) continue;
        let amt = c.amount >= 0 ? stmtNum(row[c.amount]) : (stmtNum(row[c.credit]) || 0) - Math.abs(stmtNum(row[c.debit]) || 0); if (amt === null || amt === 0) continue;
        const desc = [c.desc >= 0 ? row[c.desc] : '', c.type >= 0 && c.type !== c.desc ? row[c.type] : ''].map(x => String(x ?? '').trim()).filter(Boolean).join(' · ') || 'Lançamento';
        out.push({ date, amount: amt, desc: desc.slice(0, 140), fitid: c.id >= 0 ? String(row[c.id] ?? '').trim() : '', bal: c.bal >= 0 ? stmtNum(row[c.bal]) : null }); }
      if (out.length) {
        // saldos: o resumo do topo (Mercado Pago) ou o saldo depois de cada lançamento
        const first = out[0], last = out[out.length - 1], end = out.reduce((m, t) => t.date > m ? t.date : m, first.date);
        const byRow = U.isNum(first.bal) && U.isNum(last.bal) ? { opening: U.r2(first.bal - first.amount), closing: last.bal } : {};
        out.meta = { opening: summary.opening ?? byRow.opening ?? null, closing: summary.closing ?? byRow.closing ?? null, totalIn: summary.totalIn ?? null, totalOut: summary.totalOut ?? null, periodEnd: end, source: 'planilha', ...(c.amount >= 0 && /net_amount|net amount|liquido/.test(HN(r[c.amount])) ? { net: true } : {}) }; // net: o valor já vem sem a taxa da maquininha
        for (const t of out) delete t.bal;
        return out;
      }
    }
    return null;
  }

  /* ------------------------------- interface ------------------------------- */
  let ctx = null;
  /** Conta escolhida antes de um PDF seguir para a leitura por IA (vale por 20 minutos, uma vez). */
  const takeAccount = () => { const c = ctx; ctx = null; return c && Date.now() - c.at < 20 * 60e3 ? c.accountId : null; };
  /** opts.accountId: extrato de uma conta já escolhida (ex.: conta da empresa). */
  async function open(opts = {}) {
    ctx = opts.accountId ? { accountId: opts.accountId, at: Date.now() } : null; // o PDF pode seguir para a IA: guarda a conta escolhida
    const f = opts.file || await UI.pickFile('.pdf,.xlsx,.csv,.ofx,.qfx,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/*'); if (!f) return;
    const sheetTitle = 'Extrato em planilha — ' + f.name;
    try {
      if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name)) return MF.ia.offer(f, 'Fotos e imagens são lidas pela IA do seu servidor.');
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return MF.pdfImport.handle(f, { accountId: opts.accountId });
      if (/\.(ofx|qfx)$/i.test(f.name)) return reviewOFX(f.name, parseOFX(await f.text()), null, { accountId: opts.accountId });
      if (/\.csv$/i.test(f.name) || f.type === 'text/csv') { const l = parseStatement(parseCSV(await f.arrayBuffer())); if (l) return reviewOFX(f.name, l, sheetTitle, { accountId: opts.accountId, statement: l.meta }); return UI.alertBox('Não reconheci as colunas', 'Preciso de uma coluna de data e uma de valor (ou crédito e débito). Se o banco oferecer, baixe o extrato em OFX.'); }
      const sheets = await MF.xlsx.read(await f.arrayBuffer()); const d = detect(sheets);
      if (d.kind === 'itau') return reviewItau(f.name, parseItau(d));
      if (d.kind === 'nfse') return reviewNfse(f.name, parseNfse(d));
      for (const sh of sheets) { const l = parseStatement(sh.rows); if (l) return reviewOFX(f.name, l, sheetTitle, { accountId: opts.accountId, statement: l.meta }); }
      UI.alertBox('Formato não reconhecido', 'Consigo importar: extrato de conta em OFX ou em planilha CSV/Excel (Mercado Pago, PagBank e outros bancos), contracheque da Justiça Federal (PDF, inclusive gratificação natalina), fatura do Itaú (PDF ou XLSX), extrato de operação do BB — consignados e financiamentos (PDF), relatório de NFS-e (XLSX) e extratos bancários OFX. Em PDF: contracheque da JF, fatura Itaú e extratos de empréstimo do BB (inclusive DDC). Para outros arquivos, mande ao Claude que ele gera um pacote de correções.');
    } catch (e) { console.error(e); UI.alertBox('Não foi possível ler o arquivo', e.message + ' — você pode mandar o arquivo ao Claude, que gera um pacote de correções.'); }
  }
  const catOpts = () => S().categories.map(c => [c.id, c.name]);
  const sumOf = (rows, pred) => U.sum(rows.filter(pred), r => r.amount);

  /** Grava as compras de uma fatura (com ou sem a tela de conferência). */
  function commitCard(st, p, cardId, id, file, plan = planItau(p, cardId)) {
    const inv = st.cardInvoices.find(v => v.cardId === cardId && v.ym === plan.ym), prevInv = U.clone(inv || null), pv = p.source === 'banco' ? 'banco' : 'doc'; let nTx = 0, nFut = 0;
    if (U.isNum(p.total)) { if (inv) Object.assign(inv, { amount: p.total, dueDate: p.due || inv.dueDate, status: inv.status === 'paga' ? 'paga' : 'aberta', prov: pv, importId: id }); else st.cardInvoices.push({ id: 'inv-' + U.uid(), cardId, ym: plan.ym, amount: p.total, status: 'aberta', dueDate: p.due, prov: pv, importId: id }); }
    for (const r of plan.rows) {
      if (r.inc) { st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: r.amount, dir: 'saida', kind: 'despesa', method: 'cartao', cardId, category: r.category, scope: scopeCard(st, cardId), extId: r.extId, importId: id, prov: pv, note: r.k ? `parcela ${r.k}/${r.N}` : '' }); nTx++; }
      if (r.inc !== false && r.fut && !r.fut.exists) { st.cardItems.push({ id: U.uid(), ...r.fut.item, category: r.category, importId: id }); nFut++; }
    }
    if (nTx || nFut || U.isNum(p.total)) (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Fatura de cartão', file, summary: `${nTx} compras, ${nFut} parcelamentos novos, fatura ${U.ymLabel(plan.ym)}`, prevInvoice: prevInv, cardId, ym: plan.ym });
    return { nTx, nFut };
  }
  async function reviewItau(file, p) {
    const s = S(); if (!s.cards.length) return UI.toast('Cadastre o cartão antes.', 'err');
    const byIssuer = p.issuer ? U.norm(p.issuer).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !/^(banco|cartao|credito|bank|s\.?a)$/.test(w)) : [];
    const forced = p.cardId && s.cards.find(c => c.id === p.cardId);
    let cardId = (forced || (byIssuer.length && s.cards.find(c => byIssuer.some(w => U.norm(c.name).includes(w)))) || (!p.issuer && s.cards.find(c => /ita[uú]/i.test(c.name))) || s.cards[0]).id;
    const box = h('div'); let plan;
    const draw = () => {
      plan = planItau(p, cardId); UI.clear(box);
      const r = plan.rows; const newFut = r.filter(x => x.fut && !x.fut.exists);
      UI.put(box, 
        h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Cartão'), UI.input('select', cardId, v => { cardId = v; draw(); }, { options: s.cards.map(c => [c.id, c.name]) })),
          h('div', null, h('b', null, `Fatura de ${U.ymLabel(plan.ym)}`), h('small', { class: 'd-block muted' }, `vencimento ${U.fmtDate(p.due)} · total ${U.brl(p.total)}`))),
        h('div', { class: 'kpis' }, UI.kpi('Compras a registrar', String(r.filter(x => x.inc).length), { sub: U.brl(sumOf(r, x => x.inc)) }), UI.kpi('Já importadas', String(r.filter(x => x.dup).length), { sub: 'ignoradas (duplicadas)' }), UI.kpi('Parcelamentos novos', String(newFut.length), { sub: 'parcelas futuras criadas' })),
        UI.table({ rows: r, compact: true, search: r.length > 12, onEdit: (row, k, v) => { row[k] = v; }, columns: [{ key: 'inc', label: 'Importar', type: 'bool', editable: x => !x.pay }, { key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Lançamento' }, { key: 'status', label: 'Tipo' }, { key: 'amount', label: 'Valor', type: 'money' }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts, editable: x => !x.pay }] }),
        p.ok === true || p.ok === false ? UI.note(p.ok ? `Conferido: a soma dos lançamentos lidos (${U.brl(p.sum)}) bate com o total de lançamentos da fatura (${U.brl(p.current)}).` : `Atenção: a soma dos lançamentos lidos (${U.brl(p.sum)}) difere do total da fatura (${U.brl(p.current)}). Confira a lista antes de importar.`, p.ok ? 'info' : 'warn') : null,
        UI.note('O que acontece: a fatura do mês é registrada (é ela que entra nas projeções); cada compra vira um lançamento para comparar com o orçamento (não soma de novo nas projeções); compras parceladas novas geram as parcelas futuras automaticamente. Pagamentos de fatura são ignorados.'));
    };
    draw();
    const ok = await UI.modal('Importar fatura do cartão', box, [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true }); if (!ok) return;
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file); let nTx = 0, nFut = 0;
    MF.app.mutate(`Importação: fatura ${U.ymLabel(plan.ym)} (${file})`, st => { ({ nTx, nFut } = commitCard(st, p, cardId, id, file, plan)); });
    UI.toast(`Importado: ${nTx} compras e ${nFut} parcelamentos novos.`, 'ok', 5000);
  }

  async function reviewNfse(file, p) {
    const s = S(); const asReceived = { v: !!(s.settings && s.settings.nfAtPayment) };
    const existing = new Set(s.medEntries.map(e => e.nf).filter(Boolean));
    const body = h('div', null,
      UI.table({ rows: p.months, search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'count', label: 'Notas válidas', type: 'int' }, { key: 'valid', label: 'Valor válido', type: 'money', sum: true }, { key: 'annulled', label: 'Anuladas (excluídas)', type: 'money' }, { key: 'tk', label: 'Ticket médio', type: 'money', get: r => r.count ? r.valid / r.count : null }] }),
      h('label', { class: 'fld chk' }, UI.input('bool', asReceived.v, v => { asReceived.v = v; }), h('span', null, MF.w('Lançar cada nota como receita RECEBIDA (marque só se você emite a nota quando o paciente paga)'))),
      UI.note(MF.w('Nomes e CPF dos pacientes não são lidos nem guardados. Os totais mensais substituem o histórico fiscal desses meses.')));
    const ok = await UI.modal('Importar relatório de notas fiscais', body, [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true }); if (!ok) return;
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file); let nE = 0;
    const prevFiscal = U.clone(s.medFiscal);
    MF.app.mutate(`Importação: notas fiscais (${file})`, st => {
      st.settings.nfAtPayment = asReceived.v;
      for (const m of p.months) { const ex = st.medFiscal.find(x => x.ym === m.ym); const rec = { ym: m.ym, gross: U.r2(m.valid), count: m.count, annulled: U.r2(m.annulled), prov: 'doc', importId: id }; if (ex) Object.assign(ex, rec); else st.medFiscal.push(rec); }
      st.medFiscal.sort((a, b) => a.ym < b.ym ? -1 : 1);
      if (asReceived.v) for (const n of p.notes) if (!n.anulada && !existing.has(n.nf)) { st.medEntries.push({ id: U.uid(), date: n.date, gross: n.gross, status: 'recebido', type: MF.engine.baseType(st), source: 'NFS-e nº ' + n.nf, nf: n.nf, importId: id, prov: 'doc' }); nE++; }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Notas fiscais', file, summary: `${p.months.length} meses${nE ? `, ${nE} receitas lançadas` : ''}`, prevFiscal });
    });
    UI.toast(`Importado: ${p.months.length} meses${nE ? ` e ${nE} receitas` : ''}.`, 'ok', 5000);
  }

  /* ---- natureza: conta pessoal × conta da empresa (PJ) ---- */
  const NAT_PF_OUT = [['despesa', 'Despesa'], ['transferencia', 'Entre contas minhas ou acerto (não é gasto)'], ['investimento', 'Investi: compra ou aplicação (não é gasto)'], ['pagamento_fatura', 'Pagamento de fatura (as compras já contam)']];
  const TAXO = ['imposto', 'Imposto da minha empresa (já descontado da receita)'], hasTax = () => { const s = MF.session.state; return !!s && ((s.expenses || []).some(e => e.revTax) || (s.taxPayments || []).length > 0 || (s.transactions || []).some(t => t.kind === 'imposto')); };
  const NAT_PF_IN = [['lucro', 'Lucros da minha empresa (isento)'], ['medicina', 'Recebimento de paciente → lançar em Medicina'], ['ja_renda', 'Já está em Rendas (salário etc.), não soma de novo'], ['x:extra', '13º, férias, reembolso ou extra do trabalho (é renda)'], ['receita', 'Outra receita (dividendo, rendimento…)'], ['x:pix', 'Pix de outra pessoa: é renda minha'], ['terceiro', 'Pix de outra pessoa: acerto ou rateio (não é renda)'], ['investimento', 'Venda ou resgate de investimento (não é renda)'], ['transferencia', 'Entre contas minhas (não é renda)']];
  const NAT_PJ_IN = [['medicina', 'Recebimento de paciente → lançar em Medicina'], ['ja_medicina', 'Já está em Medicina (não soma de novo)'], ['transferencia', 'Transferência / aporte (não é renda)'], ['receita', 'Outra receita da empresa']];
  const NAT_PJ_OUT = [['despesa', 'Despesa da empresa'], ['imposto', 'Imposto (DAS, DARF, ISS) — já descontado em Medicina'], ['taxa', 'Taxa da maquininha — já descontada em Medicina'], ['transferencia', 'Transferência para você / outra conta (não é despesa)'], ['pagamento_fatura', 'Pagamento de fatura (não é despesa)']];
  /** Opções de "O que é" conforme a conta (pessoal ou empresa) e o sentido: entrada nunca mostra opção de gasto, e vice-versa. */
  const natFor = (pj, dir) => [...(pj ? (dir === 'saida' ? NAT_PJ_OUT : NAT_PJ_IN) : dir === 'saida' ? NAT_PF_OUT : NAT_PF_IN).map(([k, t]) => [k, MF.w(t)]), ...(!pj && dir === 'saida' && hasTax() ? [TAXO] : []), BACKK(dir), ASK];
  /** Opções comuns no fim da lista: dinheiro que voltou e texto livre. */
  const BACKK = dir => ['estorno', dir === 'saida' ? 'Pix recusado ou devolvido (o dinheiro voltou)' : 'Pix recusado, estorno ou devolução (não é renda)'], ASK = ['escrever', 'Outro: escrever o que é…'];
  /** Opções de "O que é" para uma linha: inclui o texto que você escreveu, se houver. */
  const natRow = (pj, r) => [...natFor(pj, r.dir), ...(r.kindNote ? [['custom', `“${r.kindNote}”${r.kind === 'neutro' ? ' (não soma)' : ''}`]] : [])];
  const kindVal = r => r.kindNote === 'Extra do trabalho' || (r.kind === 'receita' && !r.kindNote && MF.session.state && MF.engine.isJob(MF.session.state, r)) ? 'x:extra' : r.kindNote ? 'custom' : r.kind;
  /** Resolve a escolha. "Outro" pergunta o que é e se soma. Devolve { kind, kindNote } ou null (desistiu). */
  async function askKind(r, v) {
    if (v === 'x:extra') return { kind: 'receita', kindNote: 'Extra do trabalho' }; if (v === 'x:pix') return { kind: 'receita', kindNote: 'Pix de outra pessoa' };
    if (v === 'custom') return { kind: r.kind, kindNote: r.kindNote }; if (v !== 'escrever') return { kind: v, kindNote: '' };
    const out = r.dir === 'saida', f = await UI.form('O que é este lançamento?', [{ key: 't', label: 'Escreva com as suas palavras', required: true, full: true, placeholder: out ? 'ex.: presente para um amigo' : 'ex.: devolução de caução' },
      { key: 'soma', label: out ? 'Conta como gasto seu?' : 'Conta como renda sua?', type: 'select', options: [['nao', 'Não, não soma'], ['sim', out ? 'Sim, soma nos gastos' : 'Sim, soma nas entradas']] }], { t: r.kindNote || '', soma: 'nao' });
    return f ? { kind: f.soma === 'sim' ? (out ? 'despesa' : 'receita') : 'neutro', kindNote: U.clean(f.t, 60).trim() } : null;
  }
  /** Dinheiro seu saindo ou entrando em cofrinho, reserva ou conta em dólar do próprio banco: não é venda nem consulta. */
  const OWNMOVE = /dinheiro (retirado|reservado|guardado)|\bcofrinho|\bcaixinha|\bporquinho|\bmeli ?dolar|\breserva (de|por) /;
  const isAuto = d => MF.engine.isAuto(d);
  /** Aplicação automática já importada como renda ou gasto. onlyMine: só o que o app decidiu sozinho (não mexe no que você escolheu). */
  const badAuto = (st, onlyApp) => st.transactions.filter(t => !t.planned && !t.flagOk && !(onlyApp && t.catOk) && t.method !== 'cartao' && (t.kind === 'receita' || t.kind === 'despesa' || !t.kind) && isAuto(t.desc));
  /** Vaivém de nome desconhecido, já importado: só sugere, a pessoa confirma. */
  function badSweep(st) { const out = []; for (const a of st.accounts) { const L = st.transactions.filter(t => t.accountId === a.id && !t.planned && t.method !== 'cartao'), K = MF.engine.sweepKeys(L); if (K.size) out.push(...L.filter(t => !t.catOk && !t.flagOk && (t.kind === 'receita' || t.kind === 'despesa') && !isAuto(t.desc) && K.has(MF.engine.sweepKey(t.desc)))); } return out; }
  const toMove = (st, ids) => { for (const t of st.transactions) if (ids.has(t.id)) { t.kind = 'transferencia'; t.category = 'outros'; delete t.kindNote; } };
  const idsOf = L => new Set(L.map(t => t.id));
  function fixAuto(L = badAuto(S())) { if (!L.length) return; const inn = U.sum(L.filter(t => t.dir === 'entrada'), t => t.amount), out = U.sum(L.filter(t => t.dir === 'saida'), t => t.amount), ids = idsOf(L);
    MF.app.mutate(`Aplicações automáticas fora da renda e dos gastos (${L.length})`, st => toMove(st, ids), { auto: true });
    UI.toast(`Aplicação automática do banco: ${U.brl(inn)} saíram das entradas e ${U.brl(out)} dos gastos. Nada foi apagado; se preciso, toque em Desfazer.`, 'ok', 10000); }
  /** Dinheiro que já era seu, contado como renda ou gasto: venda/resgate/compra de investimento e transferência com o seu próprio nome. */
  function badMoves(st, onlyApp) {
    const off = MF.engine.pjAccountIds(st), out = [];
    for (const t of st.transactions) { if (t.planned || t.flagOk || (onlyApp && t.catOk) || t.method === 'cartao' || off.has(t.accountId) || !(t.kind === 'receita' || t.kind === 'despesa')) continue;
      if (MF.engine.invKind(t.desc, t.dir) === 'principal') out.push({ t, to: 'investimento' });
      else if (t.dir === 'entrada' && /\bpix\b|transf|\bted\b|\bdoc\b/.test(U.norm(t.desc || '')) && ownName(st, t.desc) === 'eu') out.push({ t, to: 'transferencia' }); }
    return out;
  }
  function fixMoves(onlyApp) { const L = badMoves(S(), onlyApp); if (!L.length) return; const to = new Map(L.map(x => [x.t.id, x.to])), v = d => U.brl(U.sum(L.filter(x => x.t.dir === d), x => x.t.amount)), inn = L.some(x => x.t.dir === 'entrada'), out = L.some(x => x.t.dir === 'saida');
    MF.app.mutate(`Investimentos e transferências próprias fora da renda e dos gastos (${L.length})`, st => { for (const t of st.transactions) if (to.has(t.id)) { t.kind = to.get(t.id); t.category = 'outros'; delete t.kindNote; } });
    UI.toast(`Venda de investimento e transferência sua não são renda: ${[inn ? v('entrada') + ' saíram das entradas' : '', out ? v('saida') + ' saíram dos gastos' : ''].filter(Boolean).join(' e ')}. Nada foi apagado; se preciso, toque em Desfazer.`, 'ok', 12000); }
  /** Uma vez, ao abrir: corrige sozinho o que o próprio app tinha classificado errado, com cópia de segurança antes. */
  async function autoFixOnce() { const s = S(); if (!s || ((s.meta || {}).autoInvFix && s.meta.autoMoveFix)) return;
    if (badAuto(s, true).length || badMoves(s, true).length) { await MF.session.snapshot('Antes de corrigir aplicações e vendas de investimentos'); if (!S()) return; if (!S().meta.autoInvFix) fixAuto(badAuto(S(), true)); if (!S().meta.autoMoveFix) fixMoves(true); }
    MF.app.mutate('Aplicações e investimentos conferidos', st => { st.meta.autoInvFix = true; st.meta.autoMoveFix = true; }, { auto: true, noAudit: true, noUndo: true, noRender: true }); }
  /** Já lançados como recebimento de paciente antes desta versão. */
  const isPotMove = d => { const n = U.norm(d || ''); return OWNMOVE.test(n) && !/rendiment/.test(n); };
  const badOwn = st => { const L = new Map(st.transactions.filter(t => t.medEntryId).map(t => [t.medEntryId, t])); return st.medEntries.filter(e => e.importId && !e.flagOk && OWNMOVE.test(U.norm((L.get(e.id) || e).desc || e.source || ''))); };
  /**
   * Muda o que um recebimento de Medicina é. v: tipo de recebimento (E.workTypes), ou 'x:transferencia' | 'x:estorno' | 'x:receita' (sai de Medicina)
   * ou 'x:igual' (é o mesmo que keepId: fica um só, com a taxa real).
   */
  function reclassMed(st, id, v, keepId) {
    const e = st.medEntries.find(x => x.id === id); if (!e) return; const T = st.transactions.filter(t => t.medEntryId === id);
    if (!v.startsWith('x:')) { e.typeOk = true; return MF.engine.setType(st, e, v); }
    if (v === 'x:igual') { const k = st.medEntries.find(x => x.id === keepId); if (!k || k === e) return; if (k.gross > e.gross && e.gross > 0) k.feePct = U.r2((1 - e.gross / k.gross) * 100); for (const t of T) { t.kind = 'ja_medicina'; t.medEntryId = k.id; } }
    else for (const t of T) { t.kind = v.slice(2); t.catOk = true; delete t.medEntryId; }
    st.medEntries = st.medEntries.filter(x => x.id !== id);
  }
  function fixOwn() { const L = badOwn(S()); if (!L.length) return;
    MF.app.mutate(`Cofrinhos e reservas retirados da renda (${L.length})`, st => { for (const e of badOwn(st)) reclassMed(st, e.id, 'x:transferencia'); });
    UI.toast(`${L.length} corrigido(s): ${U.brl(U.sum(L, e => e.gross))} saíram da renda. Se algo saiu errado, toque em Desfazer.`, 'ok', 7000); }
  /** Pix recusado/estorno: marca a volta e a saída que ela anula (na mesma lista ou já no app). */
  function pairBacks(st, rows, accId) {
    const used = new Set(), eq = (x, r) => x.dir === 'saida' && Math.abs(x.amount - r.amount) < 0.005 && x.date <= r.date && U.daysBetween(x.date, r.date) <= 5, gap = (x, r) => Math.abs(U.daysBetween(x.date, r.date));
    for (const r of rows) if (r.dir === 'entrada' && !r.dup && MF.engine.BACK.test(U.norm(r.desc || ''))) {
      Object.assign(r, { kind: 'estorno', category: 'outros', medId: null, medHint: '', doubt: false, hint: 'dinheiro que voltou: não é renda' }); delete r.pairTx;
      const p = rows.filter(x => eq(x, r) && !x.dup && !used.has(x)).sort((a, b) => gap(a, r) - gap(b, r))[0];
      if (p) { used.add(p); Object.assign(p, { kind: 'estorno', category: 'outros', doubt: false, hint: 'não se concluiu: o dinheiro voltou' }); r.hint = 'anula a saída de mesmo valor: nada soma'; continue; }
      const t = accId && st.transactions.filter(x => x.accountId === accId && x.kind === 'despesa' && eq(x, r) && !used.has(x)).sort((a, b) => gap(a, r) - gap(b, r))[0];
      if (t) { used.add(t); r.pairTx = t.id; r.hint = 'anula uma saída que já está no app: nada soma'; }
    }
  }
  /** Ao importar, a saída anulada deixa de contar como gasto (guarda o que era, para desfazer a importação). */
  const applyPair = (st, r, impId) => { const t = r.pairTx && r.kind === 'estorno' && st.transactions.find(x => x.id === r.pairTx); if (t) { t.pairPrev = t.kind; t.pairImport = impId; t.kind = 'estorno'; } };
  /** Já importados como receita antes desta versão. */
  const badBacks = st => st.transactions.filter(t => t.dir === 'entrada' && t.kind === 'receita' && !t.kindNote && !t.planned && MF.engine.BACK.test(U.norm(t.desc || '')));
  function fixBacks() { const n = badBacks(S()).length; if (!n) return;
    MF.app.mutate(`Pix recusados e devoluções corrigidos (${n})`, st => { for (const t of badBacks(st)) { const o = st.transactions.filter(x => x.dir === 'saida' && x.kind === 'despesa' && x.accountId === t.accountId && Math.abs(x.amount - t.amount) < 0.005 && x.date <= t.date && U.daysBetween(x.date, t.date) <= 5).sort((a, b) => a.date < b.date ? 1 : -1)[0]; t.kind = 'estorno'; t.catOk = true; if (o) o.kind = 'estorno'; } });
    UI.toast(`${n} corrigido(s): não somam mais como receita. Se algo saiu errado, toque em Desfazer.`, 'ok', 7000); }
  const payMethod = d => { const n = U.norm(d || ''); return /\bpix\b/.test(n) ? 'pix' : /debito/.test(n) ? 'debito' : /credito|cartao|visa|master|elo\b|amex|hiper/.test(n) ? 'credito' : null; };
  /** Recebimento já lançado em Medicina? Mesmo valor bruto (ou o bruto menos a taxa da maquininha) em até 7 dias. */
  function medMatch(st, r, used) {
    const E = MF.engine; let best = null;
    for (const e of st.medEntries) {
      if (used.has(e.id) || e.status === 'cancelado' || !U.isNum(e.gross)) continue;
      const dd = Math.abs(U.daysBetween(e.date, r.date)); if (dd > 7) continue;
      const fee = E && E.entryFeePct ? E.entryFeePct(st, e) / 100 : 0;
      const hit = Math.abs(e.gross - r.amount) < 0.01 || Math.abs(e.gross * (1 - fee) - r.amount) <= Math.max(0.05, e.gross * 0.01);
      if (hit && (!best || dd < best.dd)) best = { e, dd };
    }
    return best && best.e;
  }
  /** Descrição sem números, para reconhecer "o mesmo lugar" de um mês para o outro. */
  const descKey = d => U.norm(d || '').replace(/\d+/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  /** O que você já decidiu antes para a mesma descrição (só decisões suas ou categorias específicas; nunca o "não sei" automático). */
  function learnedMap(st, pj) {
    const PJ = new Set(st.accounts.filter(a => a.holder === 'pj').map(a => a.id)), m = new Map();
    for (const t of [...st.transactions].sort((a, b) => a.date < b.date ? -1 : 1)) {
      if (t.solo || t.method === 'cartao' || PJ.has(t.accountId) !== pj || /medicina|ja_renda|estorno/.test(t.kind) || isAuto(t.desc) || MF.engine.BACK.test(U.norm(t.desc || ''))) continue;
      if (!t.catOk && (t.dir === 'entrada' || t.kind !== 'despesa' || ['compras', 'outros'].includes(t.category))) continue;
      const k = descKey(t.desc);
      if (pj && t.dir === 'entrada' && /^(liberacao|venda|recebimento|pagamento|pix|transferencia|credito|deposito)\b/.test(k) && !OWNMOVE.test(k)) continue; // texto genérico da maquininha: cada pagamento é um caso, não se aprende pela descrição
      if (k.length >= 4) m.set(t.dir + '|' + k, { kind: t.kind, category: t.category, ok: !!t.catOk, note: t.kindNote || '' });
    }
    return m;
  }
  /** Entrada em conta pessoal que já está em Rendas: salário (líquido do contracheque), receita extra ou recebimento de Medicina. */
  function incomeMatch(st, r) {
    const near = (a, b, d) => Math.abs(U.daysBetween(a, b)) <= d;
    const ps = st.payslips.find(x => U.isNum(x.net) && Math.abs(x.net - r.amount) <= 1 && [0, 1, -1].some(k => U.addM(x.comp, k) === U.ymOf(r.date))); if (ps) return `salário de ${U.ymLabel(ps.comp)}`;
    const ex = (st.extraIncomes || []).find(x => x.status === 'recebido' && x.date && Math.abs((x.value ?? 0) - r.amount) < 0.01 && near(x.date, r.date, 7)); if (ex) return 'receita extra já lançada';
    const me = st.medEntries.find(x => x.status !== 'cancelado' && U.isNum(x.gross) && Math.abs(x.gross - r.amount) < 0.01 && near(x.date, r.date, 3)); if (me) return MF.w`Medicina ${U.fmtDate(me.date)}`;
    return st.payslips.length && /salario|vencimentos|proventos|folha de pag/.test(U.norm(r.desc)) && !MF.engine.paidSalary(st, U.ymOf(r.date), r) ? 'salário' : null;
  }
  /** Nome da empresa sem a parte jurídica (Ltda, S/A, ME…), para comparar com o extrato. */
  const coreName = t => U.norm(t || '').replace(/[^a-z0-9]+/g, ' ').replace(/( (ltda|eireli|slu|epp|mei|me|s a|sa|s s|ss))+\s*$/, '').trim();
  const companyNames = st => [...new Set(((st.profile && st.profile.companies) || []).map(coreName).filter(x => x.length >= 4))];
  /** A descrição traz o nome desta empresa? Aceita o nome cortado no fim, como muitos bancos fazem (pelo menos 10 letras e metade do nome). */
  function hasCompany(desc, core) {
    const n = ' ' + U.norm(desc || '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; if (n.includes(' ' + core + ' ')) return true;
    const t = n.trimEnd(); for (let k = core.length - 1; k >= Math.max(10, Math.ceil(core.length / 2)); k--) if (t.endsWith(' ' + core.slice(0, k).trimEnd())) return true; return false;
  }
  /**
   * De quem é o nome na descrição: 'empresa', 'eu' ou null.
   * Empresa: nome cadastrado em Configurações → Perfil → Suas empresas (pode ser totalmente diferente do seu) ou o seu nome + Ltda, clínica, instituto…
   */
  function ownName(st, desc) {
    if (companyNames(st).some(c => hasCompany(desc, c))) return 'empresa';
    const T = U.norm((st.profile && st.profile.name) || '').split(/[^a-z]+/).filter(x => x.length >= 3), n = U.norm(desc || ''), w = new Set(n.split(/[^a-z]+/)), last = n.split(/[^a-z]+/).filter(Boolean).pop() || '';
    if (T.length < 2 || !w.has(T[0]) || !T.slice(1).some(x => w.has(x) || (last.length >= 3 && x.startsWith(last)))) return null; // o banco costuma cortar o fim do nome
    return /\bltda\b|\beireli\b|\bslu\b|\bs\/?s\b|\binstituto\b|\bclinica\b|\bconsultorio\b|servicos medicos|\bsociedade\b/.test(n) ? 'empresa' : 'eu';
  }
  /** Saída que é parcela cadastrada (dívida ou consórcio): mesmo valor, com folga de 1% para reajuste. */
  function installmentMatch(st, r) {
    const x = [...(st.debts || []).filter(d => !d.payroll), ...(st.consortia || [])].find(d => U.isNum(d.payment) && d.payment > 0 && d.remaining !== 0 && Math.abs(d.payment - r.amount) <= Math.max(0.01, d.payment * 0.01));
    return x ? x.name : null;
  }
  /** Pagamento ao banco que emite um cartão seu (sem ser Pix): provável fatura. */
  function issuerCard(st, r) {
    const bank = MF.statements && MF.statements.bankOf, n = U.norm(r.desc || ''); if (!bank || !/^(pagamento|pagto|pgto|pag)\b/.test(n) || /\bpix\b/.test(n)) return null;
    const b = bank(r.desc); return (b && st.cards.find(c => bank(c.name) === b)) || null;
  }
  /** O outro lado de uma transferência entre as suas contas que já está no app (saiu de uma, entrou na outra). */
  const otherSide = (st, r, accId) => !accId || !/transf|\bpix\b|\bted\b/.test(U.norm(r.desc || '')) ? null : st.transactions.find(t => t.accountId && t.accountId !== accId && !t.planned && t.dir && t.dir !== r.dir && ['transferencia', 'lucro'].includes(t.kind) && Math.abs(t.amount - r.amount) < 0.005 && Math.abs(U.daysBetween(t.date, r.date)) <= 1) || null;
  /** Nome da conta nos seletores; nomes iguais ganham o saldo para dar para distinguir. */
  const HOLD = [['pf', 'Só minha'], ['conj', 'Conjunta (conto só a minha parte)'], ['outro', 'De outra pessoa (não soma nada)'], ['pj', 'Da minha empresa (PJ)']];
  const accLabel = (list, a) => a.name + (a.holder === 'pj' ? ' (empresa)' : a.holder === 'conj' ? ' (conjunta)' : a.holder === 'outro' ? ' (de outra pessoa)' : '') + (list.filter(x => x.name === a.name).length > 1 ? ` — ${U.brl(a.balance)}` : '');
  function classify(st, rows, accId, opt = {}) {
    const A = st.accounts.find(a => a.id === accId), pj = opt.pj ?? !!(A && A.holder === 'pj');
    const linked = new Set(st.transactions.map(t => t.medEntryId).filter(Boolean)); const used = opt.used || new Set(); for (const x of linked) used.add(x);
    const sib = accId && MF.pj ? MF.pj.siblings(st, accId) : new Set(), mine = accId ? st.transactions.filter(t => t.accountId === accId || sib.has(t.accountId)) : [], known = learnedMap(st, pj), sweeps = MF.engine.sweepKeys([...mine, ...rows.filter(r => !mine.some(x => x.extId && x.extId === r.extId))]);
    // cada lançamento do app "gasta" uma linha só do extrato: dois pagamentos reais iguais no mesmo dia continuam sendo dois
    const already = new Set(); if (!opt.keepDup) { const spent = new Set(), pass = f => { for (const r of rows) if (!already.has(r)) { const x = mine.find(t => !spent.has(t) && f(t, r)); if (x) { spent.add(x); already.add(r); } } }, eq = (x, r) => !r.dup0 && x.dir === r.dir && isAuto(x.desc) === isAuto(r.desc) && Math.abs(x.amount - r.amount) < 0.005 && !MF.smart.distinct(x, r);
      pass((x, r) => x.extId && x.extId === r.extId); pass((x, r) => eq(x, r) && x.date === r.date); pass((x, r) => eq(x, r) && Math.abs(U.daysBetween(x.date, r.date)) <= 1); const had = MF.same.inside(mine); pass((x, r) => eq(x, r) && had(r.date) && Math.abs(U.daysBetween(x.date, r.date)) <= 3 && !(x.extId && !x.extId.includes('|') && r.extId && !r.extId.includes('|'))); }
    for (const r of rows) {
      const out = r.dir === 'saida', n = U.norm(r.desc || '');
      r.hint = ''; r.doubt = false; r.kindNote = '';
      r.dup = opt.keepDup ? !!r.dup : !!r.dup0 || already.has(r);
      r.inc = !r.dup; r.medId = null; r.medHint = '';
      const L = known.get(r.dir + '|' + descKey(r.desc));
      r.auto = isAuto(r.desc); if (r.auto) { r.kind = 'transferencia'; r.category = 'outros'; r.hint = 'aplicação automática do banco: o saldo parado vai e volta, não é gasto nem renda'; continue; }
      if (!(L && L.ok) && sweeps.has(MF.engine.sweepKey(r.desc))) { r.kind = 'transferencia'; r.category = 'outros'; r.doubt = !r.dup; r.hint = 'entra e sai várias vezes desta conta: parece aplicação automática. Se não for, mude em "O que é"'; continue; }
      if (!pj) {
        r.taxPct = undefined; r.payer = false; r.kind = out ? 'despesa' : (/transf|\bted\b|\bdoc\b|\bpix\b/.test(n) ? 'terceiro' : 'receita'); r.category = out ? guessCategory(r.desc) : 'outros';
        const side = r.dup ? null : otherSide(st, r, accId);
        if (side) { const o = st.accounts.find(a => a.id === side.accountId); r.kind = !out && o && o.holder === 'pj' ? 'lucro' : 'transferencia'; r.category = 'outros'; r.hint = `outro lado da mesma transferência${o ? `, que já está em "${o.name}"` : ''}: pode importar, não soma duas vezes`; continue; }
        const iv = MF.engine.invKind(r.desc, r.dir);
        if (iv === 'renda') { r.kind = 'receita'; r.category = 'outros'; r.hint = 'ganho do investimento (dividendo, juros ou rendimento): conta como renda'; continue; }
        if (iv === 'principal') { r.kind = 'investimento'; r.category = 'outros'; r.hint = out ? 'compra ou aplicação: não é gasto, vira patrimônio' : 'venda, resgate ou amortização: já era seu, não é renda'; continue; }
        if (/\baplicac|\bresgate|\bcdb\b|\blci\b|\blca\b|tesouro direto|\bbolsa\b|poupanca|conta (de )?investimento/.test(n) || OWNMOVE.test(n)) { r.kind = 'transferencia'; r.hint = 'investimento: não é gasto nem renda'; continue; }
        if (out && (/(pag|pgto|pagto|deb).*(fatura|cartao)|\bfatura\b/.test(n) || st.cardInvoices.some(v => U.isNum(v.amount) && v.dueDate && Math.abs(v.amount - r.amount) < 0.01 && Math.abs(U.daysBetween(v.dueDate, r.date)) <= 7))) { r.kind = 'pagamento_fatura'; r.hint = 'fatura: as compras já contaram'; continue; }
        const inc = out ? null : incomeMatch(st, r); if (inc) { r.kind = 'ja_renda'; r.hint = inc; continue; }
        const py = out || !MF.money ? null : MF.money.payerOf(st, r); if (py && py.as === 'varia') { r.kind = 'terceiro'; r.doubt = true; r.varia = true; r.hint = `${py.name}: você pediu para perguntar a cada pagamento`; continue; }
        if (py) { const k = MF.money.KIND[py.as]; r.kind = k.kind; r.kindNote = k.kindNote || ''; r.taxPct = k.taxPct; r.hint = `regra de quem me paga: ${py.name}`; r.payer = true;
          if (k.kind === 'medicina') { const m = r.dup ? null : medMatch(st, r, used); if (m) { used.add(m.id); r.kind = 'ja_medicina'; r.medId = m.id; } } continue; }
        if (L) { r.kind = L.kind; r.kindNote = L.note; r.category = L.category; r.hint = 'como você classificou antes'; continue; }
        const own = ownName(st, r.desc);
        if (own === 'empresa' && !out) { r.kind = 'lucro'; r.hint = MF.w('veio da sua empresa: a renda já conta em Medicina'); continue; }
        if (own === 'empresa') { r.kind = 'transferencia'; r.hint = 'para a sua empresa: não é gasto'; continue; }
        if (own === 'eu') { r.kind = 'transferencia'; r.hint = 'entre as suas contas (seu nome)'; continue; }
        if (out) {
          const hasDiv = st.categories.some(c => c.id === 'dividas'), inst = installmentMatch(st, r);
          if (inst && hasDiv && ['compras', 'outros'].includes(r.category)) { r.category = 'dividas'; r.hint = `parcela: ${inst}`; continue; }
          if (hasDiv && /consorcio|financiamento|emprestimo|sociedade de credito/.test(n)) { r.category = 'dividas'; r.hint = 'financiamento ou consórcio'; continue; }
          const c = issuerCard(st, r); if (c) { r.kind = 'pagamento_fatura'; r.category = 'outros'; r.doubt = !(MF.smart && MF.smart.bankCat(r.bankCat)); r.hint = `parece a fatura do ${c.name}${r.doubt ? ': confira' : ''}`; continue; }
        }
        if (!out && (MF.engine.PUBLIC.test(n) || MF.engine.isJob(st, { ...r, kind: 'receita', catOk: false }))) { r.kind = 'receita'; r.hint = MF.engine.isJob(st, r) ? 'de quem paga o seu salário: soma em Salário e extras' : 'pago por órgão público, fora do contracheque: conta como renda'; continue; }
        r.doubt = out ? ['compras', 'outros'].includes(r.category) : !/rendimento|estorno|juros/.test(n); continue;
      }
      r.category = out ? guessCategory(r.desc) : 'outros';
      if (L && L.ok) { r.kind = L.kind; r.kindNote = L.note; r.category = L.category; r.hint = 'como você classificou antes'; continue; }
      if (OWNMOVE.test(n)) { r.kind = 'transferencia'; r.hint = 'seu dinheiro em cofrinho ou reserva: não é renda nem gasto'; continue; }
      if (/\bpix\b|transf|\bted\b|\bdoc\b/.test(n) && ownName(st, r.desc)) { r.kind = 'transferencia'; r.hint = out ? 'para você ou outra empresa sua' : 'veio de você ou de outra empresa sua'; continue; }
      if (out) { r.kind = /\bdas\b|darf|simples nacional|imposto|receita federal|\biss\b|tributo/.test(n) ? 'imposto' : /tarifa|taxa|comiss|\bmdr\b/.test(n) ? 'taxa' : /transfer|pix enviado|\bted\b|\bdoc\b|saque|retirada/.test(n) ? 'transferencia' : 'despesa'; if (r.kind === 'imposto') r.category = 'impostos'; r.doubt = r.kind === 'transferencia' || (r.kind === 'despesa' && ['compras', 'outros'].includes(r.category)); continue; }
      if (/rendimento|transfer|aporte|deposito|\bted\b|\bdoc\b|estorno|devolu/.test(n)) { r.kind = /rendimento/.test(n) ? 'receita' : 'transferencia'; continue; }
      const m = r.dup ? null : medMatch(st, r, used);
      if (m) { used.add(m.id); r.kind = 'ja_medicina'; r.medId = m.id; r.medHint = `✓ ${U.fmtDate(m.date)} · ${U.brl(m.gross)}`; }
      else { r.kind = 'medicina'; r.method = payMethod(r.desc); r.medHint = 'novo'; }
    }
    if (MF.smart) MF.smart.enrich(st, rows, pj);
    pairBacks(st, rows, accId);
    return pj;
  }
  /** Conferência do extrato: saldo inicial + entradas − saídas = saldo final (ou os totais do resumo). */
  function reconcile(list, stm) {
    if (!stm) return null;
    const tin = U.r2(U.sum(list.filter(t => t.amount > 0), t => t.amount)), tout = U.r2(U.sum(list.filter(t => t.amount < 0), t => -t.amount));
    const has = U.isNum(stm.opening) && U.isNum(stm.closing);
    const calc = has ? U.r2(stm.opening + tin - tout) : null; const diff = has ? U.r2(stm.closing - calc) : null;
    const inOk = !U.isNum(stm.totalIn) || Math.abs(stm.totalIn - tin) <= 0.05, outOk = !U.isNum(stm.totalOut) || Math.abs(stm.totalOut - tout) <= 0.05;
    const ok = has ? Math.abs(diff) <= 0.05 && inOk && outOk : (U.isNum(stm.totalIn) || U.isNum(stm.totalOut)) ? inOk && outOk : null;
    return { tin, tout, calc, diff, ok, has, inOk, outOk, stm };
  }
  function reconBox(rc) {
    if (!rc) return null; const { stm } = rc;
    if (rc.ok === null) return UI.note(`O extrato não informa saldo inicial e final: não dá para conferir se todos os lançamentos foram lidos. Lidos: entradas ${U.brl(rc.tin)} · saídas ${U.brl(rc.tout)}.`, 'warn');
    if (rc.ok) return UI.note(rc.has ? `Conferido: saldo inicial ${U.brl(stm.opening)} + entradas ${U.brl(rc.tin)} − saídas ${U.brl(rc.tout)} = saldo final ${U.brl(stm.closing)}. Todos os lançamentos foram lidos.` : `Conferido com o resumo do extrato: entradas ${U.brl(rc.tin)} · saídas ${U.brl(rc.tout)}.`, 'ok');
    const parts = [];
    if (rc.has) parts.push(`saldo inicial ${U.brl(stm.opening)} + entradas ${U.brl(rc.tin)} − saídas ${U.brl(rc.tout)} = ${U.brl(rc.calc)}, mas o extrato diz saldo final ${U.brl(stm.closing)} (diferença de ${U.brl(Math.abs(rc.diff))})`);
    if (!rc.inOk) parts.push(`entradas lidas ${U.brl(rc.tin)} × ${U.brl(stm.totalIn)} no resumo`);
    if (!rc.outOk) parts.push(`saídas lidas ${U.brl(rc.tout)} × ${U.brl(stm.totalOut)} no resumo`);
    return UI.note(`A conta do extrato NÃO fecha: ${parts.join('; ')}. Faltaram lançamentos na leitura. Não importe assim: baixe o extrato em planilha (.csv ou .xlsx), que é lido no aparelho, linha por linha, sem IA.`, 'warn');
  }

  async function reviewOFX(file, list, title, opt = {}) {
    if (!list.length) return UI.alertBox('Nada encontrado', 'O arquivo não tem lançamentos reconhecíveis.');
    const s = S(); const fits = new Set(s.transactions.map(t => t.extId));
    const rows = list.map(t => { const extId = 'ofx:' + (t.fitid || [t.date, t.amount, norm(t.desc)].join('|')); const out = t.amount < 0;
      const dup0 = fits.has(extId) || (opt.loose && s.transactions.some(x => x.method !== 'cartao' && x.dir === (out ? 'saida' : 'entrada') && isAuto(x.desc) === isAuto(t.desc) && !MF.smart.distinct(x, t) && Math.abs(x.amount - Math.abs(t.amount)) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 1));
      return { ...t, extId, dup0, amount: Math.abs(t.amount), dir: out ? 'saida' : 'entrada' }; });
    const stm = opt.statement && (U.isNum(opt.statement.closing) || U.isNum(opt.statement.opening) || U.isNum(opt.statement.totalIn) || U.isNum(opt.statement.totalOut)) ? opt.statement : null;
    const rc = reconcile(list, stm);
    const acc = { v: opt.accountId && s.accounts.some(a => a.id === opt.accountId) ? opt.accountId : '' }; const bal = { v: true }; let pj = false;
    const box = h('div', { class: 'rev-body' });
    const reclass = () => { pj = classify(s, rows, acc.v); for (const r of rows) delete r.catOk; };
    /** Sua escolha vale também para os iguais desta lista que você ainda não mexeu, e fica lembrada para os próximos. */
    const choose = (r, k, v) => { for (const x of rows) if (x === r || (!['medicina', 'estorno'].includes(v) && !['medicina', 'estorno'].includes(r.kind) && !x.catOk && !x.dup && x.kind !== 'ja_medicina' && x.dir === r.dir && descKey(x.desc) === descKey(r.desc))) { x[k] = v; x.doubt = false; x.hint = 'você escolheu'; if (x !== r) { x.kind = r.kind; x.kindNote = r.kindNote; } if (x.kind === 'medicina' && !x.method) x.method = payMethod(x.desc); if (x === r) x.catOk = true; }
      if (k === 'kind' && v === 'estorno') { const p = rows.find(x => x !== r && !x.catOk && !x.dup && x.dir !== r.dir && x.kind !== 'estorno' && Math.abs(x.amount - r.amount) < 0.005 && Math.abs(U.daysBetween(x.date, r.date)) <= 5); if (p) Object.assign(p, { kind: 'estorno', kindNote: '', doubt: false, hint: 'par do que você marcou: nada soma' }); } };
    /** "Não reconheço": pistas para descobrir de qual conta (e de quem) são os lançamentos. */
    const whose = (A, setHold) => {
      const last4 = (/••(\d{4})/.exec(title || '') || /••(\d{4})/.exec(A.name || '') || [])[1], real = rows.filter(r => !isAuto(r.desc)), day = r => U.fmtDate(r.date).slice(0, 5);
      const out = real.filter(r => r.dir === 'saida' && r.kind === 'despesa').sort((a, b) => b.amount - a.amount).slice(0, 3), mine = real.filter(r => /^outro lado/.test(r.hint || '') || ownName(s, r.desc) === 'eu').slice(0, 2);
      const li = r => h('li', null, `${day(r)} · ${r.desc} · ${U.brl(r.amount)}`);
      return h('details', { class: 'whose' }, h('summary', null, 'Não reconhece estes lançamentos? Descubra de quem é a conta'),
        h('p', null, 'Tudo o que aparece nesta janela é de uma conta só. Compare com o aplicativo do banco:'),
        h('ul', null,
          last4 ? h('li', null, h('b', null, `Número da conta terminando em ${last4}`), `, contando o dígito (${last4.slice(0, 3)}-${last4.slice(3)}). Agência não entra.`) : null,
          U.isNum(A.balance) ? h('li', null, `Saldo que o banco informou: ${U.brl(A.balance)}${A.balanceDate ? ' em ' + U.fmtDate(A.balanceDate) : ''}.`) : null),
        out.length ? [h('p', null, 'Você fez estes pagamentos?'), h('ul', null, out.map(li))] : null,
        mine.length ? [h('p', null, 'Seu nome aparece aqui. Veja se foi você quem fez, ou se é dinheiro que passou entre você e outra pessoa:'), h('ul', null, mine.map(li))] : null,
        h('p', null, 'Então, a conta é:'), h('div', { class: 'btns' }, UI.btn('Só minha', () => setHold('pf'), 'sm'), UI.btn('Conjunta, usamos os dois', () => setHold('conj'), 'sm'), UI.btn('Só a outra pessoa usa', () => setHold('outro'), 'sm')));
    };
    const draw = () => {
      const A = s.accounts.find(a => a.id === acc.v);
      const natOpts = r => natRow(pj, r);
      const cols = [{ key: 'inc', label: 'Importar', type: 'bool', editable: true }, { key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Descrição' }, { key: 'dir', label: 'Tipo', type: 'select', options: [['saida', 'Saída'], ['entrada', 'Entrada']] }, { key: 'amount', label: 'Valor', type: 'money' },
        { key: 'kind', label: 'O que é', type: 'select', editable: true, keep: true, get: kindVal, options: natOpts }];
      if (pj) cols.push({ key: 'medHint', keep: true, label: MF.w('Em Medicina'), fmt: r => r.dir === 'entrada' && (r.kind === 'medicina' || r.kind === 'ja_medicina') ? (r.kind === 'ja_medicina' ? (r.medHint && r.medHint !== 'novo' ? r.medHint : 'já lançado') : 'será lançado') : '' });
      // categoria só existe para gasto: entrada, transferência e fatura não têm categoria a escolher
      cols.push({ key: 'category', label: 'Categoria do gasto', cls: 'opt', type: 'select', options: catOpts, editable: r => r.dir === 'saida' && r.kind === 'despesa', fmt: () => '' });
      cols.push({ key: 'hint', label: 'Por quê', cls: 'opt', fmt: r => r.dup ? 'já está no app' : r.doubt ? h('b', { class: 'warn-t' }, r.hint || 'confira') : r.hint || '' });
      const nDoubt = rows.filter(r => r.inc && r.doubt).length, nAuto = rows.filter(r => r.auto && !r.dup);
      const setHold = v => { MF.app.mutate(`Conta ${A.name}: titular`, st => { const a = st.accounts.find(x => x.id === A.id); if (a) a.holder = v; }); reclass(); draw(); };
      const own = A ? h('div', { class: 'own-box' }, h('label', { class: 'fld' }, h('span', null, 'De quem é esta conta?'), UI.input('select', A.holder || 'pf', setHold, { options: HOLD, label: 'De quem é esta conta?' }),
        A.holder === 'outro' ? h('small', { class: 'warn-t' }, 'Nada desta conta soma na sua renda, nos seus gastos nem no seu patrimônio. Pode fechar em "Cancelar": a escolha já foi salva e ela não volta a pedir conferência.') : A.holder === 'conj' ? h('small', { class: 'muted' }, `Conta ${U.numMax(U.isNum(A.myPct) ? A.myPct : 50, 2)}% como sua. Mude a porcentagem em Fluxo de caixa → Contas.`) : null),
        A.holder === 'outro' ? null : whose(A, setHold)) : null;
      const balRow = A && stm && U.isNum(stm.closing) ? h('label', { class: 'chk' }, UI.input('bool', bal.v, v => { bal.v = v; }), ` Atualizar o saldo de "${A.name}" para ${U.brl(stm.closing)} (saldo final do extrato${stm.periodEnd ? ' em ' + U.fmtDate(stm.periodEnd) : ''}; hoje no app: ${U.isNum(A.balance) ? U.brl(A.balance) : 'não informado'})`) : null;
      const nMed = rows.filter(r => r.dir === 'entrada' && r.kind === 'ja_medicina').length;
      box.replaceChildren(own || '', reconBox(rc) || '', balRow || '',
        pj ? UI.note(MF.w`Recebimentos de pacientes contam uma vez só, em Rendas → Medicina (com o imposto e a taxa da maquininha). ${nMed ? `Os já lançados (${nMed}) não somam de novo; ` : ''}os novos entram lá. Impostos e taxas pagos pela conta não são descontados outra vez.`) : '',
        nDoubt ? UI.note(`${nDoubt === 1 ? '1 lançamento precisa' : nDoubt + ' lançamentos precisam'} da sua confirmação: veja os marcados em "Por quê". O que você escolher fica lembrado.`, 'warn') : '',
        nAuto.length ? UI.note(`${nAuto.length} movimentação(ões) da aplicação automática do banco (o saldo parado que vai e volta) entram sozinhas no extrato, sem somar na renda nem nos gastos. Não precisa conferir.`, 'ok') : '',
        UI.table({ rows: rows.filter(r => !r.auto || r.dup), compact: true, stack: true, search: rows.length > 15, onEdit: async (r, k, v) => { if (k === 'inc') { r.inc = v; return; } if (k === 'kind') { const a = await askKind(r, v); if (a) { r.kindNote = a.kindNote; choose(r, 'kind', a.kind); } } else choose(r, k, v); draw(); }, columns: cols }),
        UI.note(pj ? MF.w('Saídas da conta da empresa não entram nos seus gastos pessoais. Transferências para a sua conta pessoal também não são renda: a renda já está em Medicina.') : MF.w('Lucros da sua empresa são isentos e não somam de novo: a renda já conta nas consultas, em Rendas → Medicina. Se alguma consulta ainda não está lá, importe o extrato da conta da empresa. Transferências próprias, acertos com o(a) parceiro(a) e pagamento de fatura também não viram renda nem gasto.')));
    };
    const accSel = s.accounts.length ? h('label', { class: 'fld' }, h('span', null, 'De qual conta é este extrato?'), UI.input('select', acc.v, v => { acc.v = v; reclass(); draw(); }, { options: [['', 'Não sei / não ligar a uma conta'], ...s.accounts.map(a => [a.id, accLabel(s.accounts, a)])] }),
      h('small', { class: 'muted' }, MF.w('Conta da empresa (PJ): os lançamentos ficam fora dos seus gastos pessoais e os recebimentos de pacientes são conferidos com Rendas → Medicina.'))) : null;
    reclass(); draw();
    for (;;) {
      const ok = await UI.modal(title || 'Importar extrato bancário (OFX)', h('div', null, accSel, box), [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true });
      if (!ok) return;
      if (rc && rc.ok === false && !(await UI.confirmBox('A conta deste extrato não fecha: faltaram lançamentos na leitura. Importar mesmo assim só o que foi lido?', { ok: 'Importar mesmo assim', cancel: 'Voltar' }))) continue;
      break;
    }
    // Na dúvida, não soma: entrada grande que ninguém confirmou não vira renda sozinha
    const big = pj ? [] : rows.filter(r => r.inc && r.doubt && r.dir === 'entrada' && r.kind === 'receita' && r.amount >= 1000);
    if (big.length) { const yes = await UI.modal('Isto é renda sua?', h('div', null, h('p', null, `${big.length === 1 ? 'Esta entrada é grande' : 'Estas entradas são grandes'} e o app não sabe o que ${big.length === 1 ? 'é' : 'são'}:`), h('ul', null, big.slice(0, 8).map(r => h('li', null, `${U.fmtDate(r.date)} · ${r.desc} · ${U.brl(r.amount)}`)), big.length > 8 ? h('li', null, `e mais ${big.length - 8}`) : null), h('p', null, 'Se deixar para depois, elas ficam guardadas em Rendas → Entradas como "A confirmar", sem somar.')), [{ label: 'Confirmar depois', value: false }, { label: 'Sim, é renda', value: true, cls: 'primary' }]);
      if (!yes) for (const r of big) { r.kind = 'neutro'; r.kindNote = 'A confirmar'; } }
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file); let n = 0, nMed = 0, prev = null;
    MF.app.mutate(`Importação: extrato (${file})`, st => {
      const A = st.accounts.find(a => a.id === acc.v); const scope = scopeOf(st, A);
      for (const r of rows) if (r.inc) {
        let medId = r.kind === 'ja_medicina' ? r.medId : null;
        if (r.kind === 'medicina' && r.dir === 'entrada') { medId = U.uid(); st.medEntries.push({ id: medId, date: r.date, gross: U.r2(r.amount), status: 'recebido', type: MF.engine.baseType(st), ...(r.method ? { method: r.method } : {}), ...((stm && stm.net) || !pj ? { feePct: 0 } : {}), ...(U.isNum(r.taxPct) ? { taxPct: r.taxPct } : {}), ...(r.payer ? { payer: true } : {}), source: U.clean(r.desc, 60), importId: id, prov: 'doc' }); nMed++; }
        st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: U.r2(r.amount), dir: r.dir, kind: r.kind, method: 'transferencia', ...(acc.v ? { accountId: acc.v } : {}), category: r.category, scope, extId: r.extId, importId: id, prov: 'doc', ...(r.catOk ? { catOk: true } : {}), ...(r.kindNote ? { kindNote: r.kindNote } : {}), ...(medId ? { medEntryId: medId } : {}) }); applyPair(st, r, id); n++; }
      if (A && MF.pj) MF.pj.movePots(st, A.id, rows.filter(r => r.inc));
      if (A && stm && U.isNum(stm.closing) && bal.v) { prev = { id: A.id, had: ['balance', 'balanceDate', 'prov'].filter(k => k in A), balance: A.balance, balanceDate: A.balanceDate, prov: A.prov }; A.balance = U.r2(stm.closing); A.balanceDate = stm.periodEnd || U.today(); A.prov = 'doc'; }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Extrato', file, summary: `${n} lançamentos${nMed ? MF.w`, ${nMed} em Medicina` : ''}${prev ? ', saldo atualizado' : ''}`, ...(prev ? { accountPrev: prev } : {}) }); });
    UI.toast(`Importados ${n} lançamentos${nMed ? MF.w` (${nMed} recebimentos novos em Medicina)` : ''}${prev ? '; saldo da conta atualizado' : ''}${rows.some(r => r.dup) ? `; ${rows.filter(r => r.dup).length} já estavam no app` : ''}.`, 'ok', 8000);
  }

  /** Desfaz uma importação inteira (remove o que ela criou e restaura o que ela alterou). */
  async function undo(id) {
    const s = S(); const imp = (s.imports || []).find(x => x.id === id); if (!imp) return;
    if (!(await UI.confirmBox(`Desfazer a importação "${imp.file}" (${imp.summary})?`, { ok: 'Desfazer importação', danger: true }))) return;
    await MF.session.snapshot('Antes de desfazer importação ' + imp.file);
    MF.app.mutate('Importação desfeita: ' + imp.file, st => {
      for (const t of st.transactions) if (t.pairImport === id) { t.kind = t.pairPrev; delete t.pairPrev; delete t.pairImport; }
      st.transactions = st.transactions.filter(t => t.importId !== id); st.cardItems = st.cardItems.filter(t => t.importId !== id); st.medEntries = st.medEntries.filter(t => t.importId !== id);
      st.cardInvoices = st.cardInvoices.filter(v => !(v.importId === id && !imp.prevInvoice));
      if (imp.prevInvoice) { const i = st.cardInvoices.findIndex(v => v.cardId === imp.cardId && v.ym === imp.ym); if (i >= 0) st.cardInvoices[i] = imp.prevInvoice; }
      if (imp.prevFiscal) st.medFiscal = imp.prevFiscal;
      if (imp.accountPrev && !st.imports.slice(st.imports.indexOf(st.imports.find(x => x.id === id)) + 1).some(x => x.accountPrev && x.accountPrev.id === imp.accountPrev.id)) { // só a importação mais recente da conta devolve o saldo antigo
        const p = imp.accountPrev, a = st.accounts.find(x => x.id === p.id); if (a) for (const k of ['balance', 'balanceDate', 'prov', ...(imp.accountPrev.had.includes('stmtUntil') || a.stmtUntil ? ['stmtUntil', 'stmtKeys'] : [])]) { if (p.had.includes(k)) a[k] = p[k]; else delete a[k]; } }
      if (imp.payslip) { st.payslips = st.payslips.filter(x => x.importId !== id); if (imp.payslip.prev) st.payslips.push(imp.payslip.prev); }
      for (const dp of imp.debtsPrev || []) { const d = st.debts.find(x => x.id === dp.id); if (d) for (const [k, v] of Object.entries(dp.fields)) { if (v === undefined) delete d[k]; else d[k] = v; } }
      if (imp.accountNew && !st.transactions.some(t => t.accountId === imp.accountNew)) st.accounts = st.accounts.filter(a => a.id !== imp.accountNew);
      st.imports = st.imports.filter(x => x.id !== id);
    });
  }
  return { incomeMatch, open, undo, classify, descKey, scopeOf, payMethod, reconBox, accLabel, HOLD, natFor, natRow, kindVal, askKind, applyPair, badBacks, fixBacks, isPotMove, badOwn, fixOwn, badAuto, badSweep, badMoves, fixMoves, fixAuto, autoFixOnce, reclassMed, ownName, takeAccount, reconcile, parseCSV, parseStatement, reviewItau, commitCard, reviewOFX, guessCategory, parseOFX, parseItau, parseNfse, detect };
})();
