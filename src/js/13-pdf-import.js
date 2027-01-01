/* =====================================================================
 * IMPORTAÇÃO DE PDF — lê o texto no próprio aparelho (pdf.js, sem internet
 * depois de carregado), identifica o documento, mostra a conferência e grava
 * só com a confirmação do usuário. Cada importação pode ser desfeita.
 * ===================================================================== */
MF.pdfImport = (() => {
  const U = MF.util, UI = MF.ui, P = MF.pdfParse, { h } = UI;
  const S = () => MF.session.state;
  const VENDOR = 'vendor/pdfjs-6.2.108/';
  let lib = null;
  async function load() {
    if (lib) return lib;
    lib = await import(new URL(VENDOR + 'pdf.min.mjs', location.href).href);
    lib.GlobalWorkerOptions.workerSrc = new URL(VENDOR + 'pdf.worker.min.mjs', location.href).href;
    return lib;
  }
  /* PDF com senha (ex.: fatura do Itaú): a senha é pedida e usada só para abrir o arquivo NESTE aparelho.
   * Não é guardada no cofre nem enviada ao servidor; fica na memória só enquanto o arquivo está sendo lido. */
  const pwOf = new WeakMap();
  const isPwErr = e => e && (e.name === 'PasswordException' || /password/i.test(String(e.message)));
  async function openDoc(file) {
    const pdfjs = await load(); const bytes = new Uint8Array(await file.arrayBuffer());
    let password = pwOf.get(file), wrong = false;
    for (let tries = 0; tries < 4; tries++) {
      const task = pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
      try { const doc = await task.promise; if (password) pwOf.set(file, password); return { doc, task, encrypted: !!password }; }
      catch (e) {
        try { await task.destroy(); } catch (x) { }
        if (!isPwErr(e)) throw e;
        wrong = !!password;
        password = await UI.askPassword(wrong ? 'Senha incorreta' : 'PDF protegido por senha', (wrong ? 'A senha não abriu o arquivo. Tente de novo. ' : '') + `"${U.clean(file.name, 60)}" tem senha (a do banco, por exemplo). Ela é usada só para abrir o arquivo neste aparelho: não é guardada nem enviada.`);
        if (!password) { const c = new Error('cancelado'); c.cancelled = true; throw c; }
      }
    }
    const e = new Error('Senha incorreta'); e.cancelled = true; throw e;
  }
  /** PDF → páginas em linhas de texto. Nada sai do aparelho. */
  async function pages(file) {
    const { doc, task } = await openDoc(file);
    const out = [];
    try { for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); out.push({ rows: P.toRows(tc.items.map(t => ({ x: t.transform[4], y: t.transform[5], str: t.str }))) }); } }
    finally { try { await task.destroy(); } catch (e) { } }
    return out;
  }
  /** Páginas do PDF como imagens JPEG (para a IA ler um PDF com senha sem a senha sair do aparelho). */
  async function renderImages(file, maxPages = 12) {
    const { doc, task } = await openDoc(file); const out = [];
    try {
      for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
        const page = await doc.getPage(i); const v1 = page.getViewport({ scale: 1 }); const vp = page.getViewport({ scale: Math.min(2.5, 1600 / v1.width) });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)));
      }
    } finally { try { await task.destroy(); } catch (e) { } }
    return { images: out, total: doc.numPages };
  }
  /** Sem abrir o arquivo: o PDF declara criptografia (/Encrypt no trailer)? */
  async function isEncrypted(file) {
    const b = new Uint8Array(await file.arrayBuffer()); const dec = x => new TextDecoder('latin1').decode(x);
    if (/\/Encrypt\b/.test(dec(b.subarray(Math.max(0, b.length - 8192)))) || /\/Encrypt\b/.test(dec(b.subarray(0, Math.min(b.length, 4096))))) return true;
    const pdfjs = await load(); const task = pdfjs.getDocument({ data: b.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    try { await task.promise; return false; } catch (e) { return isPwErr(e); } finally { try { await task.destroy(); } catch (x) { } }
  }
  const NOT = 'Este PDF não é de um modelo que o app conhece. Mande o arquivo ao Claude, que ele gera um pacote de correções.';
  async function handle(file, opt = {}) {
    let pg; const t = UI.toast('Lendo o PDF no aparelho…', 'info', 2000);
    try { pg = await pages(file); } catch (e) { if (e.cancelled) return; console.warn(e); return UI.alertBox('Não foi possível ler o PDF', 'O arquivo pode estar danificado. ' + NOT); }
    const kind = P.detect(pg);
    if (kind === 'sem-texto') return MF.ia.offer(file, 'Este PDF é uma foto/digitalização (sem texto selecionável): os leitores do aparelho não leem imagens.');
    if (kind === 'contracheque') return reviewPayslip(file.name, P.payslip(pg));
    if (kind === 'mp-extrato') return MF.statements.run([file], opt);
    if (kind === 'itau') { const p = P.itau(pg); if (!p.items.length) return UI.alertBox('Nenhum lançamento encontrado', NOT); return MF.importer.reviewItau(file.name, p); }
    if (kind === 'bb-cdc') return reviewDebt(file.name, P.bbCdc(pg));
    if (kind === 'bb-ddc') return reviewDebt(file.name, P.bbDdc(pg));
    const hist = P.history(pg); if (hist) return MF.bills.history(hist);
    const bill = P.bill(pg); if (bill) return MF.bills.receive(bill);
    return MF.ia.offer(file, 'Os leitores do aparelho conhecem: guias de imposto e boletos com código de barras, contracheque da Justiça Federal, fatura do cartão Itaú, extrato do Mercado Pago e extratos de empréstimos do Banco do Brasil (extrato de operação e DDC). Este documento é de outro modelo.');
  }

  /* ------------------------------ contracheque ------------------------------ */
  const BEH = [['cresce', 'Cresce com reajuste'], ['fixo', 'Fixo'], ['proporcional', 'Proporcional ao salário'], ['ir', 'Imposto de renda'], ['emprestimo', 'Empréstimo (termina)']];
  const nice = d => U.norm(d) === d.toLowerCase() ? d : d.charAt(0) + d.slice(1).toLowerCase();
  function guessBehavior(it, s, prevItems, used) {
    const same = prevItems.map((x, i) => [x, i]).filter(([x, i]) => !used.has(i) && x.code === it.code);
    const pick = same.sort((a, b) => Math.abs(a[0].value - it.value) - Math.abs(b[0].value - it.value))[0];
    if (pick) { used.add(pick[1]); const x = pick[0]; return { desc: x.desc, behavior: x.behavior, debtId: x.debtId || '', taxable: x.taxable, deductible: x.deductible, known: true }; }
    const d = U.norm(it.desc).toUpperCase(); let behavior = 'fixo', taxable, deductible, debtId = '';
    if (it.type === 'R') { if (/AUX/.test(d)) taxable = false; else behavior = 'cresce'; }
    else if (/IMPOSTO DE RENDA|IRRF/.test(d)) behavior = 'ir';
    else if (/FUNPRESP/.test(d)) { behavior = 'proporcional'; deductible = true; }
    else if (/EMPRESTIMO|CONSIGN|FINANC/.test(d)) { behavior = 'emprestimo'; const db = s.debts.find(x => x.payroll && Math.abs((x.payment || 0) - it.value) < 0.02); debtId = db ? db.id : ''; }
    return { desc: nice(it.desc), behavior, debtId, taxable, deductible, known: false };
  }
  async function reviewPayslip(file, p) {
    const s = S(); if (!p.comp || !p.items.length) return UI.alertBox('Contracheque incompleto', 'Não encontrei a competência ou as rubricas. ' + NOT);
    const prev = s.payslips.filter(x => x.items && x.items.length && x.kind !== 'natalina').sort((a, b) => a.comp < b.comp ? 1 : -1)[0];
    const used = new Set(); const rows = p.items.map(it => ({ ...it, ...guessBehavior(it, s, prev ? prev.items : [], used) }));
    const existing = s.payslips.find(x => x.comp === p.comp && (p.kind === 'natalina') === (x.kind === 'natalina'));
    const opt = { prazo: false };
    const debtOpts = () => s.debts.map(d => [d.id, d.name]);
    const loans = rows.filter(r => r.type === 'D' && r.behavior === 'emprestimo' && r.debtId);
    const body = h('div', null,
      h('div', { class: 'kpis' }, UI.kpi(p.kind === 'natalina' ? 'Gratificação natalina' : 'Competência', U.ymLabel(p.comp), { sub: existing ? 'substitui o contracheque já cadastrado deste mês' : 'novo' }),
        UI.kpi('Bruto', UI.money(p.gross), { tone: 'green' }), UI.kpi('Descontos', UI.money(p.ded), { tone: 'red' }), UI.kpi('Líquido', UI.money(p.net), { tone: 'blue' })),
      UI.note(p.ok ? `Conferido: soma das rubricas = bruto (${U.brl(p.sumR)}) e descontos (${U.brl(p.sumD)}).` : `Atenção: a soma das rubricas (R ${U.brl(p.sumR)} / D ${U.brl(p.sumD)}) não bate com o rodapé (${U.brl(p.gross)} / ${U.brl(p.ded)}). Confira.`, p.ok ? 'info' : 'warn'),
      UI.table({ rows, compact: true, search: false, onEdit: (r, k, v) => { r[k] = v; }, columns: [{ key: 'code', label: 'Rubrica' }, { key: 'desc', label: 'Descrição', type: 'text', editable: true }, { key: 'type', label: 'R/D' }, { key: 'prazo', label: 'Prazo' }, { key: 'value', label: 'Valor', type: 'money' },
        { key: 'behavior', label: 'Na projeção', type: 'select', options: BEH, editable: true }, { key: 'debtId', label: 'Dívida', type: 'select', options: debtOpts, editable: r => r.behavior === 'emprestimo' }, { key: 'known', label: 'Origem', fmt: r => r.known ? 'como no mês anterior' : 'sugerido — confira' }] }),
      p.kind === 'natalina' ? UI.note('A gratificação natalina fica registrada no histórico e não substitui o salário mensal usado nas projeções.') : null,
      loans.length && p.kind !== 'natalina' ? h('label', { class: 'fld chk' }, UI.input('bool', false, v => { opt.prazo = v; }), h('span', null, `Atualizar as parcelas restantes dos consignados pelo prazo do contracheque (${loans.map(r => { const d = s.debts.find(x => x.id === r.debtId); return `${d ? d.name : '?'}: ${parseInt(r.prazo, 10)}`; }).join(' · ')})`)) : null);
    const ok = await UI.modal('Importar contracheque', body, [{ label: 'Cancelar', value: false }, { label: 'Importar', cls: 'primary', value: true }], { wide: true }); if (!ok) return;
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file);
    MF.app.mutate(`Importação: contracheque ${p.kind === 'natalina' ? 'gratificação natalina ' : ''}${U.ymLabel(p.comp)} (${file})`, st => {
      const old = st.payslips.find(x => x.comp === p.comp && (p.kind === 'natalina') === (x.kind === 'natalina'));
      const debtsPrev = [];
      const ps = { id: 'ps-' + U.uid(), comp: p.comp, payDay: (old || prev || {}).payDay || 22, prov: 'doc', importId: id, gross: p.gross, deductions: p.ded, net: p.net, ...(p.kind === 'natalina' ? { kind: 'natalina' } : {}),
        items: rows.map(r => { const o = { code: r.code, desc: r.desc, type: r.type, value: r.value, behavior: r.behavior }; if (r.behavior === 'emprestimo' && r.debtId) o.debtId = r.debtId; if (r.taxable === false) o.taxable = false; if (r.deductible) o.deductible = true; if (/^\d+$/.test(r.prazo)) o.prazo = +r.prazo; return o; }) };
      st.payslips = st.payslips.filter(x => x !== old); st.payslips.push(ps);
      if (opt.prazo) for (const r of loans) { const d = st.debts.find(x => x.id === r.debtId); const n = parseInt(r.prazo, 10); if (!d || !n) continue;
        debtsPrev.push({ id: d.id, fields: { remaining: d.remaining, nextDue: d.nextDue } }); d.remaining = n; d.nextDue = U.dateOf(p.comp, d.dueDay || ps.payDay); }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Contracheque', file, summary: `${p.kind === 'natalina' ? 'Gratificação natalina' : 'Folha'} ${U.ymLabel(p.comp)} · líquido ${U.brl(p.net)}`, payslip: { prev: old ? U.clone(old) : null }, debtsPrev });
    });
    UI.toast('Contracheque importado.', 'ok');
  }

  /* -------------------------- extrato de operação BB -------------------------- */
  const LABELS = { payment: ['Parcela', 'money'], nextDue: ['Próximo vencimento', 'date'], remaining: ['Parcelas restantes', 'int'], endYM: ['Última parcela', 'ym'], balance: ['Saldo devedor', 'money'], balanceDate: ['Saldo em', 'date'],
    remainingAtBalance: ['Parcelas na data do saldo', 'int'], rateMonthlyPct: ['Juros % a.m.', 'pct'], rateAnnualPct: ['Juros % a.a.', 'pct'], cetMonthlyPct: ['CET % a.m.', 'pct'], cetAnnualPct: ['CET % a.a.', 'pct'],
    contractDate: ['Data do contrato', 'date'], contractEnd: ['Vencimento final', 'date'], principal: ['Valor financiado', 'money'], released: ['Valor liberado', 'money'], totalInstallments: ['Total de parcelas', 'int'],
    totalNominal: ['Soma de todas as parcelas', 'money'], dueDay: ['Dia do débito', 'int'], payoffQuote: ['Valor para quitar hoje (banco)', 'money'], payoffQuoteDate: ['Cotação de quitação em', 'date'], contractRef: ['Contrato (final)', 'text'] };
  const show = (v, t) => v === null || v === undefined || v === '' ? '—' : t === 'money' ? U.brl(v) : t === 'date' ? U.fmtDate(v) : t === 'ym' ? U.ymLabel(v) : t === 'pct' ? String(v).replace('.', ',') + '%' : String(v);
  async function reviewDebt(file, p) {
    const s = S(); const f = p.fields;
    const find = () => s.debts.find(d => f.contractRef && d.contractRef === f.contractRef) || s.debts.find(d => f.contractDate && d.contractDate === f.contractDate)
      || s.debts.find(d => /bb|brasil/i.test((d.lender || '') + ' ' + d.name) && Math.abs((d.payment || 0) - (f.payment || 0)) < 0.02)
      || s.debts.find(d => U.isNum(f.payment) && Math.abs((d.payment || 0) - f.payment) < 0.02);
    let target = (find() || {}).id || ''; const box = h('div'); let rows;
    const draw = () => {
      const d = s.debts.find(x => x.id === target) || {}; UI.clear(box);
      rows = Object.keys(LABELS).filter(k => f[k] !== null && f[k] !== undefined).map(k => { const same = d[k] === f[k] || (U.isNum(d[k]) && U.isNum(f[k]) && Math.abs(d[k] - f[k]) < 0.005); return { k, label: LABELS[k][0], cur: show(d[k], LABELS[k][1]), nv: show(f[k], LABELS[k][1]), same, apply: !same }; });
      UI.put(box, UI.table({ rows, compact: true, search: false, onEdit: (r, k, v) => { r[k] = v; }, rowClass: r => r.same ? 'muted' : '', columns: [{ key: 'apply', label: 'Atualizar', type: 'bool', editable: r => !r.same }, { key: 'label', label: 'Campo' }, { key: 'cur', label: 'No app' }, { key: 'nv', label: 'No extrato' }] }));
    };
    const body = h('div', null, h('div', { class: 'form-inline' }, h('label', { class: 'fld' }, h('span', null, 'Dívida'), UI.input('select', target, v => { target = v; draw(); }, { allowEmpty: true, options: s.debts.map(d => [d.id, d.name]) })),
      h('div', null, h('b', null, f.modality || (p.kind === 'ia' ? 'Empréstimo' : 'Operação BB')), h('small', { class: 'd-block muted' }, `situação: ${p.status || '—'} · posição em ${U.fmtDate(f.balanceDate)}`))),
      p.late ? UI.note(`O extrato mostra ${p.late} parcela(s) em atraso.`, 'warn') : null, p.okEnd === false ? UI.note('Atenção: a última parcela do extrato não bate com próxima parcela + parcelas a vencer. Confira.', 'warn') : null, box,
      UI.note('Só os campos marcados são alterados. CPF, conta e número completo do contrato não são guardados.'));
    draw();
    const ok = await UI.modal(p.kind === 'ia' ? 'Atualizar dívida pelo extrato (lido por IA)' : p.kind === 'ddc' ? 'Atualizar dívida pelo extrato do banco (DDC)' : 'Atualizar dívida pelo extrato do BB', body, [{ label: 'Cancelar', value: false }, { label: 'Atualizar', cls: 'primary', value: true }], { wide: true }); if (!ok) return;
    if (!target) return UI.alertBox('Escolha a dívida', 'Selecione qual dívida do app corresponde a este extrato (ou cadastre-a antes).');
    const ch = rows.filter(r => r.apply && !r.same); if (!ch.length) return UI.toast('Nada a atualizar: tudo igual ao extrato.', 'info');
    const id = 'imp-' + U.uid(); await MF.session.snapshot('Antes de importar ' + file);
    MF.app.mutate(`Importação: extrato ${p.kind === 'ia' ? 'de empréstimo (IA)' : 'BB'} (${file})`, st => { const d = st.debts.find(x => x.id === target); const prevF = {};
      for (const r of ch) { prevF[r.k] = d[r.k]; d[r.k] = f[r.k]; } d.prov = 'doc'; if (d.endEstimated && ch.some(r => r.k === 'endYM')) { prevF.endEstimated = true; d.endEstimated = false; }
      (st.imports = st.imports || []).push({ id, at: new Date().toISOString(), kind: 'Extrato de dívida', file, summary: `${d.name}: ${ch.length} campos atualizados`, debtsPrev: [{ id: d.id, fields: prevF }] }); });
    UI.toast(`Dívida atualizada (${ch.length} campos).`, 'ok');
  }
  /** O aparelho reconhece este PDF (leitor local, sem IA)? */
  async function localKind(file) { const k = P.detect(await pages(file)); return ['contracheque', 'itau', 'bb-cdc', 'bb-ddc'].includes(k) ? k : null; }
  /** Extrato de conta em PDF que o aparelho lê sozinho. Só vale se os saldos fecharem; senão, null (vai para a IA). */
  async function localStatement(file) { const pg = await pages(file); if (P.detect(pg) !== 'mp-extrato') return null; const x = P.mpExtrato(pg), rc = MF.importer.reconcile(x.list, x.meta); return x.list.length && rc && rc.ok ? x : null; }
  return { handle, pages, load, reviewPayslip, reviewDebt, renderImages, isEncrypted, localKind, localStatement };
})();
