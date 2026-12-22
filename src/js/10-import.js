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
  /** Acha a linha de cabeçalho e as colunas (data, descrição, valor ou crédito/débito, identificador). */
  function parseStatement(rows) {
    const is = (h, re) => re.test(HN(h));
    const RE = { date: /^(data|date|release date|release_date|dt|data (da |de )?(transacao|movimentacao|lancamento|operacao)|data e hora)$/, desc: /(descricao|historico|detalhe|description|estabelecimento|title|identificacao)/, type: /(transaction_type|transaction type|tipo|natureza|operacao)$/,
      amount: /^(valor|amount|transaction_net_amount|transaction net amount|net_amount|valor liquido|valor da transacao|valor \(r\)|valor r)$/, credit: /^(credito|creditos|entrada|entradas|valor credito)$/, debit: /^(debito|debitos|saida|saidas|valor debito)$/, id: /^(reference_id|reference id|id|identificador|codigo|id da transacao|id da operacao)$/ };
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = rows[i] || []; const col = k => r.findIndex(h => is(h, RE[k]));
      const c = { date: col('date'), desc: col('desc'), type: col('type'), amount: col('amount'), credit: col('credit'), debit: col('debit'), id: col('id') };
      if (c.date < 0 || (c.amount < 0 && (c.credit < 0 || c.debit < 0))) continue;
      const out = [];
      for (const row of rows.slice(i + 1)) { if (!row) continue; const date = stmtDate(row[c.date]); if (!date) continue;
        let amt = c.amount >= 0 ? stmtNum(row[c.amount]) : (stmtNum(row[c.credit]) || 0) - Math.abs(stmtNum(row[c.debit]) || 0); if (amt === null || amt === 0) continue;
        const desc = [c.desc >= 0 ? row[c.desc] : '', c.type >= 0 && c.type !== c.desc ? row[c.type] : ''].map(x => String(x ?? '').trim()).filter(Boolean).join(' · ') || 'Lançamento';
        out.push({ date, amount: amt, desc: desc.slice(0, 140), fitid: c.id >= 0 ? String(row[c.id] ?? '').trim() : '' }); }
      if (out.length) return out;
    }
    return null;
  }

  /* ------------------------------- interface ------------------------------- */
  /** opts.accountId: extrato de uma conta já escolhida (ex.: conta da empresa). */
  async function open(opts = {}) {
    const f = await UI.pickFile('.pdf,.xlsx,.csv,.ofx,.qfx,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/*'); if (!f) return;
    const sheetTitle = 'Extrato em planilha — ' + f.name;
    try {
      if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name)) return MF.ia.offer(f, 'Fotos e imagens são lidas pela IA do seu servidor.');
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return MF.pdfImport.handle(f);
      if (/\.(ofx|qfx)$/i.test(f.name)) return reviewOFX(f.name, parseOFX(await f.text()), null, { accountId: opts.accountId });
      if (/\.csv$/i.test(f.name) || f.type === 'text/csv') { const l = parseStatement(parseCSV(await f.arrayBuffer())); if (l) return reviewOFX(f.name, l, sheetTitle, { accountId: opts.accountId }); return UI.alertBox('Não reconheci as colunas', 'Preciso de uma coluna de data e uma de valor (ou crédito e débito). Se o banco oferecer, baixe o extrato em OFX.'); }
      const sheets = await MF.xlsx.read(await f.arrayBuffer()); const d = detect(sheets);
      if (d.kind === 'itau') return reviewItau(f.name, parseItau(d));
      if (d.kind === 'nfse') return reviewNfse(f.name, parseNfse(d));
      for (const sh of sheets) { const l = parseStatement(sh.rows); if (l) return reviewOFX(f.name, l, sheetTitle, { accountId: opts.accountId }); }
      UI.alertBox('Formato não reconhecido', 'Consigo importar: extrato de conta em OFX ou em planilha CSV/Excel (Mercado Pago, PagBank e outros bancos), contracheque da Justiça Federal (PDF, inclusive gratificação natalina), fatura do Itaú (PDF ou XLSX), extrato de operação do BB — consignados e financiamentos (PDF), relatório de NFS-e (XLSX) e extratos bancários OFX. Em PDF: contracheque da JF, fatura Itaú e extratos de empréstimo do BB (inclusive DDC). Para outros arquivos, mande ao Claude que ele gera um pacote de correções.');
    } catch (e) { console.error(e); UI.alertBox('Não foi possível ler o arquivo', e.message + ' — você pode mandar o arquivo ao Claude, que gera um pacote de correções.'); }
  }
  const catOpts = () => S().categories.map(c => [c.id, c.name]);
  const sumOf = (rows, pred) => U.sum(rows.filter(pred), r => r.amount);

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
    const id = 'imp-' + U.uid(); const prevInv = U.clone(s.cardInvoices.find(v => v.cardId === cardId && v.ym === plan.ym) || null);
    await MF.session.snapshot('Antes de importar ' + file);
    let nTx = 0, nFut = 0;
    MF.app.mutate(`Importação: fatura ${U.ymLabel(plan.ym)} (${file})`, st => {
      const inv = st.cardInvoices.find(v => v.cardId === cardId && v.ym === plan.ym);
      const pv = p.source === 'banco' ? 'banco' : 'doc';
      if (U.isNum(p.total)) { if (inv) Object.assign(inv, { amount: p.total, dueDate: p.due || inv.dueDate, status: inv.status === 'paga' ? 'paga' : 'aberta', prov: pv, importId: id }); else st.cardInvoices.push({ id: 'inv-' + U.uid(), cardId, ym: plan.ym, amount: p.total, status: 'aberta', dueDate: p.due, prov: pv, importId: id }); }
      for (const r of plan.rows) {
        if (r.inc) { st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: r.amount, dir: 'saida', kind: 'despesa', method: 'cartao', cardId, category: r.category, scope: scopeCard(st, cardId), extId: r.extId, importId: id, prov: pv, note: r.k ? `parcela ${r.k}/${r.N}` : '' }); nTx++; }
        if (r.inc !== false && r.fut && !r.fut.exists) { st.cardItems.push({ id: U.uid(), ...r.fut.item, category: r.category, importId: id }); nFut++; }
      }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Fatura de cartão', file, summary: `${nTx} compras, ${nFut} parcelamentos novos, fatura ${U.ymLabel(plan.ym)}`, prevInvoice: prevInv, cardId, ym: plan.ym });
    });
    UI.toast(`Importado: ${nTx} compras e ${nFut} parcelamentos novos.`, 'ok', 5000);
  }

  async function reviewNfse(file, p) {
    const s = S(); const asReceived = { v: !!(s.settings && s.settings.nfAtPayment) };
    const existing = new Set(s.medEntries.map(e => e.nf).filter(Boolean));
    const body = h('div', null,
      UI.table({ rows: p.months, search: false, compact: true, columns: [{ key: 'ym', label: 'Mês', type: 'ym' }, { key: 'count', label: 'Notas válidas', type: 'int' }, { key: 'valid', label: 'Valor válido', type: 'money', sum: true }, { key: 'annulled', label: 'Anuladas (excluídas)', type: 'money' }, { key: 'tk', label: 'Ticket médio', type: 'money', get: r => r.count ? r.valid / r.count : null }] }),
      h('label', { class: 'fld chk' }, UI.input('bool', asReceived.v, v => { asReceived.v = v; }), h('span', null, 'Lançar cada nota como receita RECEBIDA (marque só se você emite a nota quando o paciente paga)')),
      UI.note('Nomes e CPF dos pacientes não são lidos nem guardados. Os totais mensais substituem o histórico fiscal desses meses.'));
    const ok = await UI.modal('Importar relatório de notas fiscais', body, [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true }); if (!ok) return;
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file); let nE = 0;
    const prevFiscal = U.clone(s.medFiscal);
    MF.app.mutate(`Importação: notas fiscais (${file})`, st => {
      st.settings.nfAtPayment = asReceived.v;
      for (const m of p.months) { const ex = st.medFiscal.find(x => x.ym === m.ym); const rec = { ym: m.ym, gross: U.r2(m.valid), count: m.count, annulled: U.r2(m.annulled), prov: 'doc', importId: id }; if (ex) Object.assign(ex, rec); else st.medFiscal.push(rec); }
      st.medFiscal.sort((a, b) => a.ym < b.ym ? -1 : 1);
      if (asReceived.v) for (const n of p.notes) if (!n.anulada && !existing.has(n.nf)) { st.medEntries.push({ id: U.uid(), date: n.date, gross: n.gross, status: 'recebido', type: 'consulta', source: 'NFS-e nº ' + n.nf, nf: n.nf, importId: id, prov: 'doc' }); nE++; }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Notas fiscais', file, summary: `${p.months.length} meses${nE ? `, ${nE} receitas lançadas` : ''}`, prevFiscal });
    });
    UI.toast(`Importado: ${p.months.length} meses${nE ? ` e ${nE} receitas` : ''}.`, 'ok', 5000);
  }

  async function reviewOFX(file, list, title, opt = {}) {
    if (!list.length) return UI.alertBox('Nada encontrado', 'O arquivo OFX não tem lançamentos reconhecíveis.');
    const s = S(); const fits = new Set(s.transactions.map(t => t.extId));
    const rows = list.map(t => { const extId = 'ofx:' + (t.fitid || [t.date, t.amount, norm(t.desc)].join('|')); const out = t.amount < 0;
      const dup = fits.has(extId) || (opt.loose && s.transactions.some(x => x.method !== 'cartao' && x.dir === (out ? 'saida' : 'entrada') && Math.abs(x.amount - Math.abs(t.amount)) < 0.005 && Math.abs(U.daysBetween(x.date, t.date)) <= 1));
      return { ...t, extId, dup, inc: !dup, amount: Math.abs(t.amount), dir: out ? 'saida' : 'entrada', kind: out ? 'despesa' : (/transf|ted|doc|pix receb/i.test(t.desc) ? 'transferencia' : 'receita'), category: out ? guessCategory(t.desc) : 'outros' }; });
    const acc = { v: opt.accountId && s.accounts.some(a => a.id === opt.accountId) ? opt.accountId : '' };
    const accSel = s.accounts.length ? h('label', { class: 'fld' }, h('span', null, 'De qual conta é este extrato?'), UI.input('select', acc.v, v => { acc.v = v; }, { options: [['', 'Não sei / não ligar a uma conta'], ...s.accounts.map(a => [a.id, `${a.name}${a.holder === 'pj' ? ' (empresa)' : ''}`])] }),
      h('small', { class: 'muted' }, 'Conta da empresa (PJ): os lançamentos entram como Profissional e não somam nos seus gastos pessoais.')) : null;
    const ok = await UI.modal(title || 'Importar extrato bancário (OFX)', h('div', null, accSel, UI.table({ rows, compact: true, onEdit: (r, k, v) => { r[k] = v; }, columns: [{ key: 'inc', label: 'Importar', type: 'bool', editable: true }, { key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Descrição' }, { key: 'dir', label: 'Tipo', type: 'select', options: [['saida', 'Saída'], ['entrada', 'Entrada']] }, { key: 'amount', label: 'Valor', type: 'money' }, { key: 'kind', label: 'Natureza', type: 'select', editable: true, options: [['despesa', 'Despesa'], ['receita', 'Receita'], ['transferencia', 'Transferência própria / acerto (não é renda)'], ['pagamento_fatura', 'Pagamento de fatura (não é despesa)']] }, { key: 'category', label: 'Categoria', type: 'select', options: catOpts, editable: true }] }),
      UI.note('Marque transferências entre suas contas, acertos com o(a) parceiro(a) e pagamentos de fatura com a natureza certa: assim não viram renda nem despesa em dobro.')), [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true });
    if (!ok) return;
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file); let n = 0;
    MF.app.mutate(`Importação: extrato OFX (${file})`, st => { for (const r of rows) if (r.inc) { st.transactions.push({ id: U.uid(), date: r.date, desc: r.desc, amount: U.r2(r.amount), dir: r.dir, kind: r.kind, method: 'transferencia', ...(acc.v ? { accountId: acc.v } : {}), category: r.category, scope: scopeOf(st, st.accounts.find(a => a.id === acc.v)), extId: r.extId, importId: id, prov: 'doc' }); n++; }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Extrato OFX', file, summary: `${n} lançamentos` }); });
    UI.toast(`Importados ${n} lançamentos.`, 'ok');
  }

  /** Desfaz uma importação inteira (remove o que ela criou e restaura o que ela alterou). */
  async function undo(id) {
    const s = S(); const imp = (s.imports || []).find(x => x.id === id); if (!imp) return;
    if (!(await UI.confirmBox(`Desfazer a importação "${imp.file}" (${imp.summary})?`, { ok: 'Desfazer importação', danger: true }))) return;
    await MF.session.snapshot('Antes de desfazer importação ' + imp.file);
    MF.app.mutate('Importação desfeita: ' + imp.file, st => {
      st.transactions = st.transactions.filter(t => t.importId !== id); st.cardItems = st.cardItems.filter(t => t.importId !== id); st.medEntries = st.medEntries.filter(t => t.importId !== id);
      st.cardInvoices = st.cardInvoices.filter(v => !(v.importId === id && !imp.prevInvoice));
      if (imp.prevInvoice) { const i = st.cardInvoices.findIndex(v => v.cardId === imp.cardId && v.ym === imp.ym); if (i >= 0) st.cardInvoices[i] = imp.prevInvoice; }
      if (imp.prevFiscal) st.medFiscal = imp.prevFiscal;
      if (imp.payslip) { st.payslips = st.payslips.filter(x => x.importId !== id); if (imp.payslip.prev) st.payslips.push(imp.payslip.prev); }
      for (const dp of imp.debtsPrev || []) { const d = st.debts.find(x => x.id === dp.id); if (d) for (const [k, v] of Object.entries(dp.fields)) { if (v === undefined) delete d[k]; else d[k] = v; } }
      st.imports = st.imports.filter(x => x.id !== id);
    });
  }
  return { open, undo, parseCSV, parseStatement, reviewItau, reviewOFX, guessCategory, parseOFX, parseItau, parseNfse, detect };
})();
