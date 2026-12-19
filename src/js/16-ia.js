/* =====================================================================
 * LEITURA POR IA — para documentos que os leitores do aparelho não conhecem
 * (outros bancos, DARF, guias, boletos, informes, fotos). O arquivo vai ao
 * SEU servidor, que pede à IA só os números e devolve sem dados pessoais.
 * Nada é gravado sem passar pela mesma conferência das outras importações.
 * Regra: o que a IA não leu fica vazio — o app nunca completa valores.
 * ===================================================================== */
MF.ia = (() => {
  const U = MF.util, UI = MF.ui, { h } = UI;
  const S = () => MF.session.state;
  const MAX_BYTES = 8 * 1024 * 1024;
  const KIND = { fatura_cartao: 'Fatura de cartão', extrato_emprestimo: 'Extrato de empréstimo/financiamento', contracheque: 'Contracheque', guia_imposto: 'Guia de imposto (DARF, DAS, ISS…)', informe_rendimentos: 'Informe de rendimentos', extrato_bancario: 'Extrato bancário', nota_fiscal: 'Nota fiscal', boleto: 'Boleto / conta', outro: 'Outro documento' };
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const iso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const ymOk = v => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? v : null;
  const txt = v => typeof v === 'string' && v.trim() ? v.trim() : null;

  /* ------------------------------ entrada ------------------------------ */
  async function open() {
    const f = await UI.pickFile('application/pdf,.pdf,image/*'); if (!f) return;
    return read(f);
  }
  /** Chamado quando os leitores do aparelho não reconhecem o arquivo. */
  async function offer(file, why) {
    if (!MF.server.paired()) return UI.alertBox('Documento não reconhecido', `${why} Para ler qualquer PDF ou foto, pareie este aparelho com o seu servidor em Configurações → Servidor próprio. Enquanto isso, você pode mandar o arquivo ao Claude, que gera um pacote de correções.`);
    const ok = await UI.confirmBox(`${why} Quer que a IA do seu servidor leia o documento? Você confere tudo antes de gravar.`, { ok: 'Ler com IA' });
    if (ok) return read(file);
  }

  /* --------------------------- preparo do arquivo --------------------------- */
  const isImage = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name);
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  function blobToB64(blob) {
    return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
  }
  /** Foto → JPEG de até 2400 px (o iPhone fotografa em HEIC; a IA aceita JPG/PNG/WEBP). */
  async function toJpeg(file) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('Não consegui abrir esta imagem. Tire um print da tela ou salve como JPG e tente de novo.'); }
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Não consegui converter a imagem.');
    return blob;
  }
  async function prepare(file) {
    if (isPdf(file)) { if (file.size > MAX_BYTES) throw new Error('O PDF passa de 8 MB. Envie só as páginas necessárias.'); return { mime: 'application/pdf', data: await blobToB64(file) }; }
    if (isImage(file)) { const j = await toJpeg(file); if (j.size > MAX_BYTES) throw new Error('A imagem ficou grande demais.'); return { mime: 'image/jpeg', data: await blobToB64(j) }; }
    throw new Error('Envie um PDF ou uma foto (JPG, PNG, HEIC).');
  }

  /* ------------------------------ leitura ------------------------------ */
  async function consent() {
    const sv = S().settings.server || {}; if (sv.aiConsent) return true;
    const ok = await UI.modal('Leitura por IA — antes da primeira vez', h('div', null,
      h('p', null, 'O documento vai deste aparelho para o seu servidor (AWS, São Paulo) e dele para a IA da Anthropic, que devolve só os números.'),
      h('ul', { class: 'plain' }, ['O arquivo não é gravado no servidor.', 'A Anthropic não usa esses dados para treinar modelos.', 'CPF, CNPJ e número de cartão são removidos da resposta.', 'Nada entra nas suas contas sem você conferir e confirmar.', 'Custo: centavos de dólar por documento, descontados dos créditos da sua conta da IA.'].map(t => h('li', null, t))),
      UI.note('Evite enviar documentos com dados de pacientes: eles não são necessários para as finanças.', 'warn')),
    [{ label: 'Cancelar', value: false }, { label: 'Entendi, continuar', cls: 'primary', value: true }]);
    if (ok) { MF.app.mutate('Leitura por IA autorizada neste aparelho', x => { x.settings.server.aiConsent = true; }, { volatile: true }); await MF.app.flushSave(); }
    return !!ok;
  }
  async function read(file) {
    if (!MF.server.paired()) return UI.alertBox('Servidor não pareado', 'Pareie este aparelho em Configurações → Servidor próprio.');
    if (!(await consent())) return;
    let res; const t = UI.toast('Lendo com IA… pode levar até 1 minuto.', 'info', 180000);
    try { const { mime, data } = await prepare(file); res = await MF.server.extract(mime, data); }
    catch (e) { return UI.alertBox('Não foi possível ler com IA', e.message); }
    finally { if (t) t.remove(); }
    return route(file.name, res.result || {}, res.check || { ok: true, issues: [] }, res.model);
  }

  /* ---------------------- resumo da leitura (1ª conferência) ---------------------- */
  async function summary(name, r, chk, model, rows, next = 'Conferir e importar') {
    const body = h('div', null,
      h('div', { class: 'kpis' }, UI.kpi('Documento', KIND[r.kind] || r.kind), UI.kpi('Emissor', txt(r.issuer) || '—'), UI.kpi('Confiança da leitura', num(r.confidence) === null ? '—' : Math.round(r.confidence * 100) + '%', { tone: (r.confidence || 0) >= 0.8 ? 'green' : 'red' })),
      rows && rows.length ? UI.table({ rows: rows.map(([k, v]) => ({ k, v: v === null || v === undefined || v === '' ? '— (não consta)' : v })), compact: true, search: false, columns: [{ key: 'k', label: 'Campo' }, { key: 'v', label: 'Lido' }] }) : null,
      chk.ok ? UI.note('Conferência automática: os totais batem.', 'info') : UI.note('Atenção — a conferência automática encontrou: ' + (chk.issues || []).join('; ') + '. Confira com o documento antes de gravar.', 'warn'),
      txt(r.notes) ? UI.note('Observação da IA: ' + r.notes, 'info') : null,
      h('small', { class: 'muted' }, `${name} · lido por ${model || 'IA'} · campos vazios ficam vazios (nada é estimado).`));
    return UI.modal('Leitura por IA', body, [{ label: 'Cancelar', value: false }, { label: next, cls: 'primary', value: true }], { wide: true });
  }
  const brl = v => num(v) === null ? null : U.brl(v);
  const dt = v => iso(v) ? U.fmtDate(v) : null;

  /* ----------------------- mapeamento para as telas do app ----------------------- */
  const map = {
    fatura_cartao(r) {
      const c = r.card_invoice || {};
      const items = (c.items || []).filter(i => iso(i.date) && num(i.amount) !== null && txt(i.desc)).map(i => ({ date: i.date, desc: i.desc.trim(), amount: i.is_payment ? -Math.abs(i.amount) : i.amount, k: Number.isInteger(i.installment_k) ? i.installment_k : null, N: Number.isInteger(i.installment_n) ? i.installment_n : null }));
      const charges = items.filter(i => i.amount > 0); const sum = U.r2(U.sum(charges, i => i.amount)); const current = num(c.current_charges_total);
      return { due: iso(c.due_date), total: num(c.total), current, items, sum, ok: current === null ? null : Math.abs(sum - current) < 0.02, issuer: txt(r.issuer), extPrefix: 'ia-cartao', source: 'ia' };
    },
    extrato_emprestimo(r) {
      const l = r.loan || {};
      const fields = { modality: txt(l.modality), contractRef: txt(l.contract_last4), payment: num(l.payment), remaining: Number.isInteger(l.remaining) ? l.remaining : null, nextDue: iso(l.next_due), endYM: iso(l.last_due) ? l.last_due.slice(0, 7) : null,
        dueDay: Number.isInteger(l.due_day) ? l.due_day : null, rateMonthlyPct: num(l.rate_monthly_pct), rateAnnualPct: num(l.rate_annual_pct), cetMonthlyPct: num(l.cet_monthly_pct), cetAnnualPct: num(l.cet_annual_pct), principal: num(l.principal), released: num(l.released),
        totalInstallments: Number.isInteger(l.total_installments) ? l.total_installments : null, payoffQuote: num(l.payoff_value), payoffQuoteDate: iso(l.payoff_date) };
      let okEnd = null; if (fields.nextDue && fields.endYM && fields.remaining) okEnd = U.addM(fields.nextDue.slice(0, 7), fields.remaining - 1) === fields.endYM;
      return { kind: 'ia', fields, late: Number.isInteger(l.late_installments) && l.late_installments > 0 ? l.late_installments : 0, okEnd, status: null };
    },
    contracheque(r) {
      const p = r.payslip || {};
      const items = (p.items || []).filter(i => (i.type === 'R' || i.type === 'D') && num(i.value) !== null && txt(i.desc)).map(i => ({ code: txt(i.code) || '', desc: i.desc.trim(), type: i.type, value: i.value, prazo: txt(i.prazo) || '' }));
      const sumR = U.r2(U.sum(items.filter(i => i.type === 'R'), i => i.value)), sumD = U.r2(U.sum(items.filter(i => i.type === 'D'), i => i.value));
      const gross = num(p.gross), ded = num(p.deductions), net = num(p.net);
      return { comp: ymOk(p.comp), kind: p.kind === 'natalina' ? 'natalina' : undefined, items, gross, ded, net, sumR, sumD, ok: gross !== null && ded !== null && Math.abs(sumR - gross) < 0.02 && Math.abs(sumD - ded) < 0.02 };
    },
    extrato_bancario(r) {
      const b = r.bank_statement || {};
      return (b.transactions || []).filter(t => iso(t.date) && num(t.amount) !== null && txt(t.desc)).map(t => ({ date: t.date, desc: t.desc.trim(), fitid: '', amount: t.dir === 'saida' ? -Math.abs(t.amount) : Math.abs(t.amount) }));
    },
  };

  async function route(name, r, chk, model) {
    const s = S();
    if (r.kind === 'fatura_cartao') {
      const p = map.fatura_cartao(r);
      if (!p.items.length && p.total === null) return UI.alertBox('Fatura sem dados', 'A IA não encontrou lançamentos nem total nesta fatura. ' + (txt(r.notes) || ''));
      if (!(await summary(name, r, chk, model, [['Vencimento', dt(p.due)], ['Total da fatura', brl(p.total)], ['Lançamentos lidos', String(p.items.filter(i => i.amount > 0).length)], ['Soma dos lançamentos', brl(p.sum)]]))) return;
      return MF.importer.reviewItau(name, p);
    }
    if (r.kind === 'extrato_emprestimo') {
      const p = map.extrato_emprestimo(r); const f = p.fields;
      if (!(await summary(name, r, chk, model, [['Modalidade', f.modality], ['Parcela', brl(f.payment)], ['Parcelas a vencer', f.remaining], ['Próximo vencimento', dt(f.nextDue)], ['Valor para quitar', brl(f.payoffQuote)]]))) return;
      return MF.pdfImport.reviewDebt(name, p);
    }
    if (r.kind === 'contracheque') {
      const p = map.contracheque(r);
      if (!p.comp || !p.items.length) return UI.alertBox('Contracheque incompleto', 'A IA não encontrou a competência ou as rubricas. ' + (txt(r.notes) || ''));
      if (!(await summary(name, r, chk, model, [['Competência', U.ymLabel(p.comp)], ['Bruto', brl(p.gross)], ['Descontos', brl(p.ded)], ['Líquido', brl(p.net)], ['Rubricas', String(p.items.length)]]))) return;
      return MF.pdfImport.reviewPayslip(name, p);
    }
    if (r.kind === 'extrato_bancario') {
      const list = map.extrato_bancario(r);
      if (!list.length) return UI.alertBox('Extrato sem lançamentos', 'A IA não encontrou lançamentos neste extrato. ' + (txt(r.notes) || ''));
      const b = r.bank_statement || {};
      if (!(await summary(name, r, chk, model, [['Período', iso(b.period_start) && iso(b.period_end) ? `${U.fmtDate(b.period_start)} a ${U.fmtDate(b.period_end)}` : null], ['Saldo final', brl(b.closing_balance)], ['Lançamentos', String(list.length)]]))) return;
      return MF.importer.reviewOFX(name, list, 'Importar extrato bancário (lido por IA)');
    }
    if (r.kind === 'guia_imposto') {
      const t = r.tax || {}; const total = num(t.total) ?? num(t.principal);
      if (!(await summary(name, r, chk, model, [['Tipo', txt(t.tax_type)], ['Código da receita', txt(t.revenue_code)], ['Competência', ymOk(t.competence) ? U.ymLabel(t.competence) : null], ['Vencimento', dt(t.due_date)], ['Principal', brl(t.principal)], ['Multa', brl(t.fine)], ['Juros', brl(t.interest)], ['Total', brl(t.total)], ['Pago em', dt(t.payment_date)]], 'Lançar como despesa'))) return;
      const desc = [txt(t.tax_type) || 'Imposto', txt(t.revenue_code) ? 'cód. ' + t.revenue_code : null, ymOk(t.competence) ? 'comp. ' + U.ymLabel(t.competence) : null].filter(Boolean).join(' · ');
      const dup = s.transactions.find(x => x.category === 'impostos' && total !== null && Math.abs(x.amount - total) < 0.005 && (x.date === t.payment_date || x.date === t.due_date));
      if (dup && !(await UI.confirmBox(`Já existe "${dup.desc}" de ${U.brl(dup.amount)} em ${U.fmtDate(dup.date)}. Lançar de novo?`, { ok: 'Lançar mesmo assim' }))) return;
      return MF.forms.despesa({ date: iso(t.payment_date) || iso(t.due_date) || U.today(), amount: total, desc, category: 'impostos', method: 'boleto', scope: t.taxpayer_type === 'PJ' ? 'profissional' : 'pessoal', planned: t.paid === true || iso(t.payment_date) ? false : true, note: [txt(r.issuer), 'lido por IA'].filter(Boolean).join(' · '), prov: 'doc' });
    }
    if (r.kind === 'boleto') {
      const b = r.bill || {};
      if (!(await summary(name, r, chk, model, [['Conta', txt(b.category)], ['Vencimento', dt(b.due_date)], ['Valor', brl(b.amount)], ['Referência', ymOk(b.reference) ? U.ymLabel(b.reference) : null]], 'Lançar como despesa'))) return;
      const desc = [txt(b.category) || txt(r.issuer) || 'Conta', ymOk(b.reference) ? U.ymLabel(b.reference) : null].filter(Boolean).join(' · ');
      return MF.forms.despesa({ date: iso(b.due_date) || U.today(), amount: num(b.amount), desc, category: MF.importer.guessCategory(desc + ' ' + (r.issuer || '')), method: 'boleto', planned: true, note: [txt(r.issuer), 'lido por IA'].filter(Boolean).join(' · '), prov: 'doc' });
    }
    if (r.kind === 'nota_fiscal') {
      const n = r.invoice || {};
      if (!(await summary(name, r, chk, model, [['Número', txt(n.number)], ['Emissão', dt(n.issue_date)], ['Valor bruto', brl(n.gross)], ['ISS', brl(n.iss)], ['Situação', txt(n.status)]], 'Lançar como receita médica'))) return;
      if (txt(n.number) && s.medEntries.some(e => String(e.nf || '') === String(n.number)) && !(await UI.confirmBox(`A nota ${n.number} já está lançada. Lançar de novo?`, { ok: 'Lançar mesmo assim' }))) return;
      return MF.forms.medicina({ date: iso(n.issue_date) || U.today(), gross: num(n.gross), status: s.settings.nfAtPayment ? 'recebido' : 'previsto', note: txt(n.number) ? `NFS-e nº ${n.number} (lida por IA)` : 'NFS-e (lida por IA)', ...(txt(n.number) ? { nf: String(n.number) } : {}), prov: 'doc' });
    }
    if (r.kind === 'informe_rendimentos') {
      const i = r.income_report || {};
      const rows = [['Ano-calendário', Number.isInteger(i.year) ? String(i.year) : null], ['Fonte pagadora', txt(i.payer_type) || txt(r.issuer)], ['Rendimentos tributáveis', brl(i.taxable_income)], ['IR retido', brl(i.withheld_tax)], ['Previdência oficial', brl(i.social_security)], ['13º salário', brl(i.thirteenth_salary)], ['IR sobre o 13º', brl(i.thirteenth_tax)], ['Rendimentos isentos', brl(i.exempt_income)], ['Tributação exclusiva', brl(i.exclusive_taxation)]];
      if (!(await summary(name, r, chk, model, rows, 'Guardar nos lembretes'))) return;
      const text = `Informe de rendimentos ${rows[0][1] || ''} — ${rows[1][1] || 'fonte pagadora'}: ` + rows.slice(2).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ');
      MF.app.mutate('Informe de rendimentos guardado (IA)', st => { (st.notes = st.notes || []).push({ area: 'Imposto de renda', text: U.clean(text, 600), open: true }); });
      return UI.toast('Informe guardado em Conferência → Lembretes da base.', 'ok', 5000);
    }
    return UI.alertBox('Documento não identificado', 'A IA não reconheceu um documento financeiro que o app saiba registrar. ' + (txt(r.notes) ? 'Observação: ' + r.notes : ''));
  }
  return { open, offer, read, route, map, KIND };
})();
