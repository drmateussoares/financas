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
  const MAX_BYTES = 8 * 1024 * 1024, MAX_PAGES = 12;
  const KIND = { fatura_cartao: 'Fatura de cartão', extrato_emprestimo: 'Extrato de empréstimo/financiamento', contracheque: 'Contracheque', guia_imposto: 'Guia de imposto (DARF, DAS, ISS…)', informe_rendimentos: 'Informe de rendimentos', extrato_bancario: 'Extrato bancário', nota_fiscal: 'Nota fiscal de serviço', cupom_compra: 'Nota / cupom de compra', boleto: 'Boleto / conta', posicao_investimentos: 'Investimentos', saldo_contas: 'Saldos de contas', lista_emprestimos: 'Empréstimos', consorcio: 'Consórcio', outro: 'Outro documento' };
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const iso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const ymOk = v => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? v : null;
  const txt = v => typeof v === 'string' && v.trim() ? v.trim() : null;

  /* ------------------------------ entrada ------------------------------ */
  async function open() {
    const fs = await UI.pickFiles('application/pdf,.pdf,image/*'); if (!fs || !fs.length) return;
    return read(fs);
  }
  /** Chamado quando os leitores do aparelho não reconhecem o arquivo. */
  async function offer(file, why) {
    if (!MF.server.paired()) return UI.alertBox('Documento não reconhecido', `${why} Para ler qualquer PDF ou foto, pareie este aparelho com o seu servidor em Configurações → Servidor próprio. Enquanto isso, você pode mandar o arquivo ao Claude, que gera um pacote de correções.`);
    const ok = await UI.confirmBox(`${why} Quer que a IA do seu servidor leia o documento? Você confere tudo antes de gravar.`, { ok: 'Ler com IA' });
    if (ok) return read(file, { skipLocal: true });
  }
  /** Fotos: um documento pode ter várias páginas — junta todas numa leitura só (até 12). */
  async function collectPages(imgs) {
    const list = [...imgs];
    for (;;) {
      if (list.length >= MAX_PAGES) return list.slice(0, MAX_PAGES);
      const ch = await UI.modal('Páginas do documento', h('div', null, h('p', null, `${list.length} ${list.length > 1 ? 'fotos prontas' : 'foto pronta'}: ${list.map(f => U.clean(f.name || 'foto', 24)).join(', ')}.`),
        h('p', { class: 'muted' }, 'O documento tem mais páginas (fatura, extrato, nota longa)? Adicione as fotos que faltam — elas são lidas juntas, como um documento só.')),
        [{ label: 'Cancelar', value: false }, { label: 'Adicionar página', value: 'add' }, { label: 'Ler agora', value: 'go', cls: 'primary' }]);
      if (!ch) return null;
      if (ch === 'go') return list;
      const more = await UI.pickFiles('image/*'); if (more && more.length) list.push(...more.filter(isImage));
    }
  }

  /* --------------------------- preparo do arquivo --------------------------- */
  const isImage = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name);
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  function blobToB64(blob) {
    return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
  }
  /** Foto → JPEG de até 2400 px (o iPhone fotografa em HEIC; a IA aceita JPG/PNG/WEBP). Várias páginas: até 2000 px cada. */
  async function toJpeg(file, max = 2400) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('Não consegui abrir esta imagem. Tire um print da tela ou salve como JPG e tente de novo.'); }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Não consegui converter a imagem.');
    return blob;
  }
  /** Monta o envio: PDF comum vai inteiro; PDF com senha vira imagens das páginas (a senha não sai do aparelho); fotos viram JPEG. */
  async function prepare(list, encrypted) {
    if (list.length === 1 && isPdf(list[0]) && !encrypted) { const f = list[0]; if (f.size > MAX_BYTES) throw new Error('O PDF passa de 8 MB. Envie só as páginas necessárias.'); return { mime: 'application/pdf', data: await blobToB64(f) }; }
    let blobs;
    if (list.length === 1 && isPdf(list[0])) { const r = await MF.pdfImport.renderImages(list[0], MAX_PAGES); blobs = r.images; if (r.total > MAX_PAGES) UI.toast(`O PDF tem ${r.total} páginas; vão as ${MAX_PAGES} primeiras.`, 'info', 5000); }
    else blobs = await Promise.all(list.map(f => toJpeg(f, list.length > 1 ? 2000 : 2400)));
    const files = await Promise.all(blobs.map(async b => ({ mime: 'image/jpeg', data: await blobToB64(b) })));
    if (files.reduce((a, f) => a + f.data.length, 0) > 11 * 1024 * 1024) throw new Error('As páginas ficaram grandes demais juntas. Envie menos páginas por vez.');
    return files.length === 1 ? files[0] : { files };
  }

  /* ------------------------------ leitura ------------------------------ */
  async function consent() {
    const sv = S().settings.server || {}; if (sv.aiConsent) return true;
    const ok = await UI.modal('Leitura por IA — antes da primeira vez', h('div', null,
      h('p', null, 'O documento vai deste aparelho para o seu servidor (AWS, São Paulo) e dele para a IA da Anthropic, que devolve só os números.'),
      h('ul', { class: 'plain' }, ['O arquivo não é gravado no servidor.', 'A Anthropic não usa esses dados para treinar modelos.', 'CPF, CNPJ e número de cartão são removidos da resposta.', 'Nada entra nas suas contas sem você conferir e confirmar.', 'Custo: centavos de dólar por documento, descontados dos créditos da sua conta da IA.'].map(t => h('li', null, t))),
      UI.note(MF.w('Evite enviar documentos com dados de pacientes: eles não são necessários para as finanças.'), 'warn')),
    [{ label: 'Cancelar', value: false }, { label: 'Entendi, continuar', cls: 'primary', value: true }]);
    if (ok) { MF.app.mutate('Leitura por IA autorizada neste aparelho', x => { x.settings.server.aiConsent = true; }, { volatile: true }); await MF.app.flushSave(); }
    return !!ok;
  }
  async function read(input, opt = {}) {
    if (!MF.server.paired()) return UI.alertBox('Servidor não pareado', 'Pareie este aparelho em Configurações → Servidor próprio.');
    let list = (Array.isArray(input) ? input : [input]).filter(Boolean);
    const pdfs = list.filter(isPdf), imgs = list.filter(isImage);
    if (pdfs.length && (pdfs.length > 1 || imgs.length)) return UI.alertBox('Um documento por vez', 'Envie um PDF sozinho, ou as fotos das páginas de um mesmo documento.');
    if (!pdfs.length && !imgs.length) return UI.alertBox('Arquivo não aceito', 'Envie um PDF ou fotos (JPG, PNG, HEIC).');
    let encrypted = false;
    if (pdfs.length) {
      encrypted = await MF.pdfImport.isEncrypted(pdfs[0]);
      if (encrypted && !opt.skipLocal) {
        // abre com a senha aqui; se for um modelo que o aparelho lê (ex.: fatura do Itaú), nem precisa de IA
        let k; try { k = await MF.pdfImport.localKind(pdfs[0]); } catch (e) { if (e.cancelled) return; return UI.alertBox('Não foi possível abrir o PDF', 'O arquivo pode estar danificado.'); }
        if (k) { UI.toast('Este documento o aparelho lê sozinho — sem IA e sem custo.', 'ok', 4000); return MF.pdfImport.handle(pdfs[0]); }
      }
      list = pdfs;
    } else { list = await collectPages(imgs); if (!list) return; }
    if (!(await consent())) return;
    let res, payload; const t = UI.toast(list.length > 1 ? `Lendo ${list.length} páginas com IA… pode levar até 2 minutos.` : 'Lendo com IA… pode levar até 1 minuto.', 'info', 240000);
    try { payload = await prepare(list, encrypted); res = await MF.server.extract({ ...payload, hint: tip() }); }
    catch (e) { if (e.cancelled) return; return UI.alertBox('Não foi possível ler com IA', e.message); }
    finally { if (t) t.remove(); }
    const name = list.length > 1 ? `${list.length} páginas (${U.clean(list[0].name || 'foto', 30)}…)` : list[0].name;
    if (!pdfs.length && (res.result || {}).kind === 'extrato_bancario') return MF.statements.fromPhoto(name, res.result, MF.importer.takeAccount());
    if (MF.join.fits(res.result, !pdfs.length)) return MF.join.open([{ name, r: res.result, check: res.check }]);
    return route(name, { ...(res.result || {}), old: !res.reads }, res.check || { ok: true, issues: [] }, res.model);
  }

  /** Lê um arquivo sem abrir telas (envio em lote). Devolve { result, check, model }. */
  async function readQuiet(file) {
    const L = Array.isArray(file) ? file : [file], payload = await prepare(L, L.length === 1 && isPdf(L[0]) && await MF.pdfImport.isEncrypted(L[0])); const res = await MF.server.extract({ ...payload, hint: tip() });
    return { result: { ...(res.result || {}), old: !res.reads }, check: res.check || { ok: true, issues: [] }, model: res.model };
  }
  /** O print do banco quase nunca mostra o ano: sem saber que dia é hoje, a IA chuta. */
  const tip = () => `Hoje é ${U.fmtDate(U.today())}. Ano não impresso: use o mais recente até hoje. Valor coberto ou cortado: amount null. Linha repetida em dois prints: conte uma vez.`;
  /** hidden = true: devolve também as linhas cujo valor não aparece (amount 0, hidden), para a pessoa completar. */
  const statementOf = (r, hidden) => { const b = r.bank_statement || {}; return { list: map.extrato_bancario(r, hidden), meta: { opening: num(b.opening_balance), closing: num(b.closing_balance), totalIn: num(b.total_in), totalOut: num(b.total_out) === null ? null : Math.abs(num(b.total_out)), periodEnd: iso(b.period_end), source: 'ia' },
    bank: txt(r.issuer), last4: /^\d{4}$/.test(b.account_last4 || '') ? b.account_last4 : null, savings: b.account_kind === 'poupanca', holder: b.holder_type === 'PJ' ? 'pj' : b.holder_type === 'PF' ? 'pf' : null }; };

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

  /* ------------------------------ categoria ------------------------------ */
  // sugestão da IA (só quando o documento deixa claro) → categoria existente; senão, categoria nova pré-preenchida (você pode trocar)
  const SYN = [[/supermerc|mercado|hortifrut|padaria|acougue|atacad/, 'mercado'], [/farmac|drogar|remedio|medicament/, 'saude'], [/saude|clinica|laborat|hospital|dentist|medic/, 'saude'],
    [/restaurant|lanchonet|\bbar\b|delivery|ifood|cafe|pizz|lazer|cinema|viagem|hotel/, 'lazer'], [/combust|posto|gasolin|uber|transporte|estaciona|pedagio|oficina|automov/, 'transporte'],
    [/energia|eletric|\bluz\b|agua|saneam|internet|telefon|celular|\bgas\b|contas/, 'contas'], [/escola|curso|faculd|educac|livr/, 'educacao'], [/vestu|roupa|calcad|moda/, 'vestuario'],
    [/\bpets?\b|veterin|racao/, 'pets'], [/impost|tribut|darf|\bdas\b|\biss\b|iptu|ipva/, 'impostos'], [/aluguel|condomin|moradia/, 'moradia'], [/assinatur|streaming/, 'assinaturas'], [/limpeza|diarista|funcionari/, 'casa']];
  const sameRoot = (a, b) => a.length >= 5 && b.length >= 5 && a.slice(0, 6) === b.slice(0, 6);
  function matchCategory(hint, text) {
    const cats = S().categories; const hn = U.norm(hint || '');
    if (hn) {
      const ex = cats.find(c => U.norm(c.name) === hn || c.id === hn); if (ex) return { category: ex.id, label: ex.name };
      for (const [re, id] of SYN) if (re.test(hn) && cats.some(c => c.id === id)) { const c = cats.find(x => x.id === id); return { category: id, label: c.name }; }
      const part = cats.find(c => c.id !== 'outros' && c.kind !== 'entrada' && hn.length >= 4 && U.norm(c.name).split(/[^a-z0-9]+/).some(w => hn.split(/[^a-z0-9]+/).some(x => sameRoot(w, x))));
      if (part) return { category: part.id, label: part.name };
      const nice = String(hint).trim().replace(/\s+/g, ' ').slice(0, 40); return { category: 'outros', newCategory: nice.charAt(0).toUpperCase() + nice.slice(1), label: nice + ' (nova)' };
    }
    const g = text ? MF.importer.guessCategory(text) : 'outros'; const c = cats.find(x => x.id === g); return { category: g, label: c ? c.name : g };
  }

  /* -------------------- conta fixa mensal ou só este boleto -------------------- */
  const words = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^(servicos?|prestados?|pagamento|boleto|mensal|referente|conta|ltda|eireli|cod)$/.test(w));
  function similarFixed(name, amount, dueDay) {
    const ws = words(name); let best = null;
    for (const e of S().expenses.filter(x => x.active !== false)) {
      let sc = 0; const ew = words(e.name);
      if (ws.some(w => ew.some(x => sameRoot(w, x)))) sc += 2;
      if (amount !== null && U.isNum(e.amount) && Math.abs(e.amount - amount) <= Math.max(1, amount * 0.02)) sc += 1.5;
      if (dueDay && e.dueDay && Math.abs(e.dueDay - dueDay) <= 3) sc += 0.5;
      if (sc >= 2 && (!best || sc > best.sc)) best = { e, sc };
    }
    return best && best.e;
  }
  /** Pergunta se é conta mensal (despesa fixa) ou só este boleto; evita duplicar despesa fixa existente. */
  async function fixedOrOnce({ name, amount, dueDate, category, newCategory, scope, recurring, variableHint, note }) {
    const dueDay = iso(dueDate) ? Number(dueDate.slice(8, 10)) : null; const sim = similarFixed(name, amount, dueDay);
    const body = h('div', null,
      h('p', null, recurring ? 'O documento indica uma cobrança recorrente.' : 'Como esta conta entra nas suas finanças?'),
      h('ul', { class: 'plain' }, h('li', null, h('b', null, 'Conta fixa mensal: '), 'entra todo mês nas projeções e na liquidez (ex.: contador, escola, internet). Se o valor muda todo mês (impostos de folha, energia), marque "O valor muda todo mês": o app guarda o valor real de cada mês e usa a média das últimas guias para os próximos.'),
        h('li', null, h('b', null, 'Só este boleto: '), 'uma despesa avulsa, nesta data.')),
      sim ? UI.note(`Já existe a despesa fixa "${sim.name}" (${U.brl(sim.amount)}${sim.dueDay ? ', dia ' + sim.dueDay : ''}). Se for a mesma conta, atualize em vez de criar outra — assim ela não conta duas vezes.`, 'warn') : null);
    const btns = [{ label: 'Cancelar', value: false }, { label: 'Só este boleto', value: 'once', cls: recurring || sim ? '' : 'primary' }];
    if (sim) btns.push({ label: 'Nova conta fixa', value: 'fixed' }, { label: `Atualizar "${U.clean(sim.name, 22)}"`, value: 'upd', cls: 'primary' });
    else btns.push({ label: 'Conta fixa mensal', value: 'fixed', cls: recurring ? 'primary' : '' });
    const ch = await UI.modal('Conta fixa ou avulsa?', body, btns);
    if (!ch) return null;
    if (ch === 'upd') {
      const ym = iso(dueDate) ? dueDate.slice(0, 7) : U.ymNow();
      const v = await UI.form(`Atualizar a despesa fixa "${sim.name}"`, [{ key: 'amount', label: `Valor ${U.ymLabel(ym)}`, type: 'money', required: true }, { key: 'variable', label: 'O valor muda todo mês (guarda o real de cada mês; próximos = média das últimas 3)', type: 'bool', full: true }, { key: 'dueDay', label: 'Dia de vencimento', type: 'day' }], { amount: amount ?? sim.amount, dueDay: dueDay || sim.dueDay, variable: sim.variable || !!variableHint });
      if (!v) return null;
      MF.app.mutate(`Despesa fixa atualizada pelo documento: ${sim.name}`, st => { const e = st.expenses.find(x => x.id === sim.id); if (!e) return; if (v.variable) { e.variable = true; e.actuals = { ...(e.actuals || {}), [ym]: v.amount }; e.growth = 'nenhum'; } else { e.variable = false; e.amount = v.amount; } if (v.dueDay) e.dueDay = v.dueDay; e.prov = 'doc'; });
      UI.toast(v.variable ? `"${sim.name}": ${U.brl(v.amount)} registrado como valor real de ${U.ymLabel(ym)}. Os próximos meses usam a média das últimas guias.` : `"${sim.name}" atualizada: ${U.brl(v.amount)}${v.dueDay ? ', dia ' + v.dueDay : ''}.`, 'ok', 6000); return 'upd';
    }
    if (ch === 'fixed') return (await MF.forms.despesaFixa({ name, amount, dueDay, category, ...(newCategory ? { newCategory } : {}), scope, variable: !!variableHint, actualYM: iso(dueDate) ? dueDate.slice(0, 7) : U.ymNow(), startYM: iso(dueDate) ? dueDate.slice(0, 7) : U.ymNow(), growth: 'nenhum', prov: 'doc', note }, 'Nova despesa fixa (lida por IA)')) ? 'fixed' : null;
    return 'once';
  }

  /* --------------- imposto sobre o faturamento da PJ: imposto pago, não despesa --------------- */
  async function pjTax(name, r, t, comp, total, items) {
    if (!comp || total === null) return UI.alertBox('Guia incompleta', 'A IA não encontrou a competência ou o total desta guia. ' + (txt(r.notes) || ''));
    const s = S(); const type = txt(t.tax_type) || 'Imposto';
    const dup = (s.taxPayments || []).find(x => x.ym === comp && Math.abs(x.total - total) < 0.005);
    if (dup) return UI.alertBox('Guia já registrada', MF.w`Esta guia (${dup.type}, ${U.brl(dup.total)}, competência ${U.ymLabel(comp)}) já está em Rendas → Medicina → Impostos da PJ.`);
    const ch = await UI.modal('Imposto sobre o faturamento da PJ', h('div', null,
      h('p', null, `Esta guia é imposto sobre o faturamento da sua PJ (${type}, competência ${U.ymLabel(comp)}, ${U.brl(total)}).`),
      UI.note(MF.w('Ela não entra como despesa: a receita da Medicina já sai líquida dos impostos (premissa de ') + U.numMax(s.assumptions.medTaxPct, 2) + '%). Lançar como despesa contaria duas vezes. O app registra o valor pago, calcula a alíquota real e, quando o mês tiver a guia municipal e a federal (ou o DAS), usa o valor real no lugar da porcentagem.', 'info')),
    [{ label: 'Cancelar', value: false }, { label: 'Lançar como despesa mesmo assim', value: 'exp' }, { label: 'Registrar imposto da PJ', value: 'tax', cls: 'primary' }]);
    if (!ch) return;
    if (ch === 'exp') return MF.forms.despesa({ date: iso(t.payment_date) || iso(t.due_date) || U.today(), amount: total, desc: `${type} · comp. ${U.ymLabel(comp)}`, category: 'impostos', method: 'boleto', scope: 'profissional', planned: !(t.paid === true || iso(t.payment_date)), note: 'lido por IA', prov: 'doc' });
    MF.app.mutate(`Imposto da PJ registrado: ${type} ${U.ymLabel(comp)} ${U.brl(total)}`, st => { (st.taxPayments = st.taxPayments || []).push({ id: U.uid(), ym: comp, type, total, dueDate: iso(t.due_date), paid: t.paid === true || !!iso(t.payment_date), items, prov: 'doc' }); MF.bills.fill(st, comp, type, items, total, iso(t.due_date)); });
    const m = MF.engine.pjTaxMonth(S(), comp); const row = MF.engine.pjEffectiveTax(S()).rows.find(x => x.ym === comp);
    const kinds = m.list.map(x => [x.type, ...(x.items || []).map(i => i.desc)].join(' '));
    const missing = m.complete ? '' : kinds.some(k => /\biss/i.test(k)) ? ' Falta a guia federal (DARF: PIS/COFINS) para fechar o mês.' : ' Falta a guia municipal (ISS) para fechar o mês.';
    UI.toast(`Imposto de ${U.ymLabel(comp)} registrado: ${U.brl(m.total)} no mês.` + (m.complete && row && row.pct !== null ? ` Alíquota real: ${U.numMax(row.pct, 2)}% do faturamento.` : '') + missing, 'ok', 8000);
  }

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
    extrato_bancario(r, hidden) {
      const b = r.bank_statement || {};
      return (b.transactions || []).filter(t => iso(t.date) && (num(t.amount) || hidden) && txt(t.desc)).map(t => num(t.amount) ? { date: t.date, desc: t.desc.trim(), fitid: '', amount: t.dir === 'saida' ? -Math.abs(t.amount) : Math.abs(t.amount) } : { date: t.date, desc: t.desc.trim(), fitid: '', amount: 0, hidden: true, out: t.dir === 'saida' });
    },
  };

  async function route(name, r, chk, model) {
    const s = S(); if (MF.join.fits(r)) return MF.join.open([{ name, r, check: chk }]);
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
      const b = r.bank_statement || {}; const accountId = MF.importer.takeAccount();
      const statement = { opening: num(b.opening_balance), closing: num(b.closing_balance), totalIn: num(b.total_in), totalOut: num(b.total_out) === null ? null : Math.abs(num(b.total_out)), periodEnd: iso(b.period_end), source: 'ia' };
      const nIn = list.filter(t => t.amount > 0).length, nOut = list.length - nIn;
      if (!(await summary(name, r, chk, model, [['Período', iso(b.period_start) && iso(b.period_end) ? `${U.fmtDate(b.period_start)} a ${U.fmtDate(b.period_end)}` : null], ['Saldo inicial', brl(b.opening_balance)], ['Saldo final', brl(b.closing_balance)], ['Lançamentos', `${list.length} (${nIn} entradas, ${nOut} saídas)`]]))) return;
      return MF.importer.reviewOFX(name, list, 'Importar extrato bancário (lido por IA)', { accountId, statement });
    }
    if (r.kind === 'guia_imposto') {
      const t = r.tax || {}; const total = num(t.total) ?? num(t.principal);
      const items = (t.items || []).filter(i => (txt(i.desc) || txt(i.code)) && num(i.total) !== null).map(i => ({ code: txt(i.code) || '', desc: txt(i.desc) || '', total: i.total }));
      const kindTxt = [t.tax_type, ...items.map(i => i.desc)].join(' ');
      const pjRevenue = t.nature === 'imposto_faturamento' || (!t.nature && t.taxpayer_type === 'PJ' && /\biss|pis|cofins|irpj|csll|\bdas\b|simples/i.test(kindTxt));
      const is13 = t.period_kind === '13_salario', payroll = t.nature === 'folha_pagamento';
      const comp = ymOk(t.competence) || (iso(t.due_date) ? U.addM(t.due_date.slice(0, 7), -1) : null);
      const NAT = { imposto_faturamento: 'Imposto sobre o faturamento (PJ)', folha_pagamento: 'Encargos de empregado (INSS/FGTS)', previdencia_pf: 'Previdência (contribuinte individual)', imposto_pf: 'Imposto de pessoa física', outro: 'Outro' };
      if (!(await summary(name, r, chk, model, [['Tipo', txt(t.tax_type)], ['Natureza', NAT[t.nature] || null], ['Competência', is13 ? '13º salário' + (comp ? ' ' + comp.slice(0, 4) : '') : comp ? U.ymLabel(comp) : null], ['Vencimento', dt(t.due_date)],
        ['Composição', items.length ? items.map(i => `${U.clean(i.desc || i.code, 40)} ${U.brl(i.total)}`).join(' · ') : null], ['Multa + juros', num(t.fine) || num(t.interest) ? brl((t.fine || 0) + (t.interest || 0)) : null], ['Total', brl(total)], ['Pago em', dt(t.payment_date)]], 'Continuar'))) return;
      if (pjRevenue) return pjTax(name, r, t, comp, total, items);
      const paidAlready = t.paid === true || !!iso(t.payment_date);
      const base = payroll ? (is13 ? 'Encargos do 13º (empregado)' : 'Encargos de empregado (INSS/FGTS)') : [txt(t.tax_type) || 'Imposto', txt(t.revenue_code) ? 'cód. ' + t.revenue_code : null].filter(Boolean).join(' · ');
      const category = payroll && s.categories.some(c => c.id === 'casa') ? 'casa' : 'impostos';
      const scope = t.taxpayer_type === 'PJ' ? 'profissional' : 'pessoal';
      if (!paidAlready && !is13 && t.period_kind !== 'anual') { const how = await fixedOrOnce({ name: base, amount: total, dueDate: t.due_date, category, scope, recurring: t.period_kind === 'mensal' || payroll, variableHint: true, note: 'lido por IA' }); if (how !== 'once') return; }
      const desc = [base, is13 ? (comp ? comp.slice(0, 4) : '') : comp ? 'comp. ' + U.ymLabel(comp) : null].filter(Boolean).join(' · ');
      const dup = s.transactions.find(x => total !== null && Math.abs(x.amount - total) < 0.005 && (x.date === t.payment_date || x.date === t.due_date));
      if (dup && !(await UI.confirmBox(`Já existe "${dup.desc}" de ${U.brl(dup.amount)} em ${U.fmtDate(dup.date)}. Lançar de novo?`, { ok: 'Lançar mesmo assim' }))) return;
      return MF.forms.despesa({ date: iso(t.payment_date) || iso(t.due_date) || U.today(), amount: total, desc, category, method: 'boleto', scope, planned: !paidAlready, note: [txt(r.issuer), 'lido por IA'].filter(Boolean).join(' · '), prov: 'doc' });
    }
    if (r.kind === 'boleto') {
      const b = r.bill || {};
      const what = txt(b.service) || txt(b.category); const cat = matchCategory(b.category_hint, [what, r.issuer].filter(Boolean).join(' '));
      if (!(await summary(name, r, chk, model, [['Conta', what], ['Vencimento', dt(b.due_date)], ['Valor', brl(b.amount)], ['Referência', ymOk(b.reference) ? U.ymLabel(b.reference) : null], ['Categoria sugerida', cat.label], ['Cobrança mensal?', b.recurring === true ? 'sim, pelo documento' : b.recurring === false ? 'não' : null]], 'Continuar'))) return;
      const base = what ? what.charAt(0).toUpperCase() + what.slice(1) : (txt(r.issuer) || 'Conta');
      const nt = [txt(r.issuer), 'lido por IA'].filter(Boolean).join(' · ');
      const how = await fixedOrOnce({ name: base, amount: num(b.amount), dueDate: b.due_date, category: cat.category, newCategory: cat.newCategory, scope: 'pessoal', recurring: b.recurring === true, variableHint: cat.category === 'contas', note: nt });
      if (how !== 'once') return;
      const desc = [base, ymOk(b.reference) ? U.ymLabel(b.reference) : null].filter(Boolean).join(' · ');
      return MF.forms.despesa({ date: iso(b.due_date) || U.today(), amount: num(b.amount), desc, category: cat.category, ...(cat.newCategory ? { newCategory: cat.newCategory } : {}), method: 'boleto', planned: true, note: nt, prov: 'doc' });
    }
    if (r.kind === 'nota_fiscal') {
      const n = r.invoice || {};
      if (!(await summary(name, r, chk, model, [['Número', txt(n.number)], ['Serviço', txt(n.service)], ['Emissão', dt(n.issue_date)], ['Valor bruto', brl(n.gross)], ['ISS', brl(n.iss)], ['Situação', txt(n.status)]], 'Continuar'))) return;
      const side = await UI.modal('Esta nota é…', h('p', null, 'Uma nota que você emitiu (você prestou o serviço e recebe) ou um serviço que você contratou e pagou (ex.: contador)?'), [{ label: 'Cancelar', value: false }, { label: 'Serviço que paguei (despesa)', value: 'paid' }, { label: MF.w('Emiti — receita médica'), value: 'mine', cls: 'primary' }]);
      if (!side) return;
      if (side === 'paid') {
        const what0 = txt(n.service) || txt(r.issuer) || 'Serviço'; const what = what0.charAt(0).toUpperCase() + what0.slice(1);
        const cat = matchCategory(n.category_hint, what + ' ' + (r.issuer || ''));
        const nt = [txt(n.number) ? 'NFS-e nº ' + n.number : null, 'lida por IA'].filter(Boolean).join(' · ');
        const how = await fixedOrOnce({ name: what, amount: num(n.gross), dueDate: n.issue_date, category: cat.category, newCategory: cat.newCategory, scope: 'pessoal', recurring: false, note: nt });
        if (how !== 'once') return;
        return MF.forms.despesa({ date: iso(n.issue_date) || U.today(), amount: num(n.gross), desc: what, category: cat.category, ...(cat.newCategory ? { newCategory: cat.newCategory } : {}), method: 'pix', note: nt, prov: 'doc' });
      }

      if (txt(n.number) && s.medEntries.some(e => String(e.nf || '') === String(n.number)) && !(await UI.confirmBox(`A nota ${n.number} já está lançada. Lançar de novo?`, { ok: 'Lançar mesmo assim' }))) return;
      return MF.forms.medicina({ date: iso(n.issue_date) || U.today(), gross: num(n.gross), status: s.settings.nfAtPayment ? 'recebido' : 'previsto', note: txt(n.number) ? `NFS-e nº ${n.number} (lida por IA)` : 'NFS-e (lida por IA)', ...(txt(n.number) ? { nf: String(n.number) } : {}), prov: 'doc' });
    }
    if (r.kind === 'cupom_compra') {
      const pu = r.purchase || {}; const total = num(pu.total);
      if (total === null) return UI.alertBox('Nota sem total', 'A IA não encontrou o valor total desta compra. ' + (txt(r.notes) || ''));
      const items = (pu.items || []).filter(i => txt(i.desc)); const store = txt(pu.store) || txt(r.issuer) || 'Compra';
      const cat = matchCategory(pu.category_hint, [store, ...items.slice(0, 8).map(i => i.desc)].join(' '));
      const PAY = { pix: 'Pix', debito: 'Débito', credito: 'Crédito', dinheiro: 'Dinheiro', boleto: 'Boleto', outro: 'Outro' };
      if (!(await summary(name, r, chk, model, [['Estabelecimento', store], ['Data', dt(pu.date)], ['Total', brl(total)], ['Desconto', brl(pu.discount)], ['Pagamento', PAY[pu.payment_method] || null], ['Parcelas', Number.isInteger(pu.installments) ? String(pu.installments) : null], ['Itens', items.length ? items.slice(0, 6).map(i => i.desc).join(', ') + (items.length > 6 ? ` e mais ${items.length - 6}` : '') : null], ['Categoria sugerida', cat.label]], 'Lançar'))) return;
      const note = U.clean([items.length ? 'Itens: ' + items.slice(0, 12).map(i => i.desc).join(', ') : null, 'lido por IA'].filter(Boolean).join(' · '), 300);
      const date = iso(pu.date) || U.today();
      const dup = s.transactions.find(t => t.date === date && Math.abs(t.amount - total) < 0.005) || s.cardItems.find(c => c.fromReceipt && c.purchaseDate === date && Math.abs(c.amount * (c.total || 1) - total) < 0.02);
      if (dup && !(await UI.confirmBox(`Já existe "${dup.desc}" de ${U.brl(dup.amount)} nesta data. Lançar de novo?`, { ok: 'Lançar mesmo assim' }))) return;
      if (pu.payment_method === 'credito' && s.cards.length) {
        const n = Number.isInteger(pu.installments) && pu.installments > 1 ? pu.installments : 1;
        UI.toast('Compra no crédito: entra na fatura do cartão. Quando você importar a fatura, ela usa esta categoria e não conta de novo.', 'info', 7000);
        return MF.forms.cartao({ date, desc: store, amount: U.r2(total / n), total: n, category: cat.category, ...(cat.newCategory ? { newCategory: cat.newCategory } : {}), fromReceipt: true, firstYM: U.addM(date.slice(0, 7), 1) });
      }
      const method = { pix: 'pix', debito: 'debito', dinheiro: 'dinheiro', boleto: 'boleto' }[pu.payment_method] || 'pix';
      return MF.forms.despesa({ date, amount: total, desc: store, category: cat.category, ...(cat.newCategory ? { newCategory: cat.newCategory } : {}), method, note, prov: 'doc' });
    }
    if (r.kind === 'informe_rendimentos') {
      const i = r.income_report || {};
      const rows = [['Ano-calendário', Number.isInteger(i.year) ? String(i.year) : null], ['Fonte pagadora', txt(i.payer_type) || txt(r.issuer)], ['Rendimentos tributáveis', brl(i.taxable_income)], ['IR retido', brl(i.withheld_tax)], ['Previdência oficial', brl(i.social_security)], ['13º salário', brl(i.thirteenth_salary)], ['IR sobre o 13º', brl(i.thirteenth_tax)], ['Rendimentos isentos', brl(i.exempt_income)], ['Tributação exclusiva', brl(i.exclusive_taxation)]];
      if (!(await summary(name, r, chk, model, rows, 'Guardar nos lembretes'))) return;
      const text = `Informe de rendimentos ${rows[0][1] || ''} — ${rows[1][1] || 'fonte pagadora'}: ` + rows.slice(2).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(' · ');
      MF.app.mutate('Informe de rendimentos guardado (IA)', st => { (st.notes = st.notes || []).push({ area: 'Imposto de renda', text: U.clean(text, 600), open: true }); });
      return UI.toast('Informe guardado em Conferência → Lembretes da base.', 'ok', 5000);
    }
    return UI.alertBox('Documento não identificado', 'A IA não reconheceu um documento financeiro que o app saiba registrar. ' + (r.old ? 'Para ler investimentos, saldos, empréstimos e consórcios, o seu servidor precisa da versão 0.11.0. Ele se atualiza sozinho às 4h30; depois disso, envie de novo. ' : '') + (txt(r.notes) ? 'Observação: ' + r.notes : ''));
  }
  return { open, offer, read, readQuiet, statementOf, consent, route, map, KIND, matchCategory, similarFixed };
})();
