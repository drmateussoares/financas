// Open Finance (piloto) via Pluggy — uso pessoal pela Meu Pluggy.
// • As credenciais (client id/secret) ficam só em /etc/mfin/env (600). Os IDs das conexões (items) vêm do env
//   (PLUGGY_ITEMS, gravado pelo mfin-pluggy) e/ou do arquivo bank-items.json (600), editado pelo app (só id, rótulo e data).
// • O servidor busca os dados na Pluggy quando um aparelho pareado pede, normaliza, REMOVE dados pessoais
//   (CPF/CNPJ, titular, número completo de conta/cartão) e devolve. Nada é gravado em disco.
// • Só leitura: nenhuma rota de pagamento/transferência é usada.
const API = 'https://api.pluggy.ai';
const PERSONAL = /^(taxNumber|owner|document|cpf|cnpj|email|phoneNumbers?|birthDate|cardNumber|transferNumber|payeeMCC|paymentData|ipocCode|cnpjConsignee)$/i;

/** Quem está do outro lado: só o nome (para a pessoa reconhecer o Pix) e se é ela mesma. O CPF/CNPJ é comparado aqui e descartado. */
export function counterpart(t) {
  const p = t.paymentData; if (!p) return {}; const doc = x => String((x && x.documentNumber && (x.documentNumber.value || x.documentNumber)) || '').replace(/\D/g, ''), a = doc(p.payer), b = doc(p.receiver);
  const o = t.type === 'DEBIT' || (!t.type && t.amount < 0) ? p.receiver : p.payer, n = o && typeof o.name === 'string' ? o.name.trim().slice(0, 80) : '';
  const txt = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 100) : '', note = txt(p.reason), code = String((o && o.routingNumber) || '').replace(/\D/g, '');
  return { ...(n ? { party: n } : {}), ...(a && b && a === b ? { self: true } : {}), ...(note ? { note } : {}), ...(/^\d{1,3}$/.test(code) ? { bankCode: code } : {}) };
}
/** Texto original do banco, só quando diz algo além da descrição já tratada. */
const rawOf = t => { const a = String(t.description || '').trim(), b = String(t.descriptionRaw || '').replace(/\s+/g, ' ').trim(); return a && b && a.toLowerCase() !== b.toLowerCase() ? { raw: b.slice(0, 140) } : {}; };
/** Últimos 4 dígitos (para reconhecer a conta/cartão/contrato sem guardar o número). */
export const last4 = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : null; };

/** Remove campos pessoais em qualquer profundidade e mascara números longos em textos. */
const ID_KEY = /^(id|itemId|accountId|billId|connectorId)$/; // identificadores técnicos (UUID) — não são documentos nem cartões
export function scrub(x, key = '') {
  if (Array.isArray(x)) return x.map(v => scrub(v, key));
  if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) if (!PERSONAL.test(k)) o[k] = scrub(v, k); return o; }
  if (typeof x === 'string' && ID_KEY.test(key) && /^[0-9a-f-]{8,64}$/i.test(x)) return x; // um UUID com muitos dígitos seguidos não é número de cartão
  if (typeof x === 'string') return x.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[removido]').replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[removido]').replace(/\b(?:\d[ -]?){13,19}\b/g, '[removido]');
  return x;
}

export function parseItems(s) {
  // PLUGGY_ITEMS="uuid1=Itaú,uuid2=BB,uuid3" (o rótulo é opcional)
  return String(s || '').split(',').map(t => t.trim()).filter(Boolean).map(t => { const [id, ...l] = t.split('='); return { id: id.trim(), label: l.join('=').trim() || null }; }).filter(i => /^[0-9a-f-]{36}$/i.test(i.id));
}

export const isItemId = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || '').trim());
export function createBank({ clientId, clientSecret, items = [], extraItems = async () => [], fetch, now = () => Date.now() }) {
  let key = null, keyAt = 0;
  const configured = () => !!(clientId && clientSecret);
  /** Todas as conexões: as do env (fixas) + as adicionadas pelo app, sem repetir. */
  async function allItems() { const extra = await extraItems(); const seen = new Set(items.map(i => i.id.toLowerCase())); return [...items.map(i => ({ ...i, source: 'servidor' })), ...extra.filter(i => isItemId(i.id) && !seen.has(i.id.toLowerCase()) && seen.add(i.id.toLowerCase())).map(i => ({ ...i, source: 'app' }))]; }
  async function apiKey() {
    if (key && now() - keyAt < 90 * 60e3) return key; // a chave da Pluggy vale ~2 h; renova antes
    const r = await fetch(API + '/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.apiKey) { const e = new Error('pluggy_auth_' + r.status); e.status = r.status === 401 || r.status === 403 ? 401 : 502; throw e; }
    key = j.apiKey; keyAt = now(); return key;
  }
  async function get(path, again = false) {
    const r = await fetch(API + path, { headers: { 'x-api-key': await apiKey(), 'content-type': 'application/json' } });
    if (r.status === 401 && !again) { key = null; return get(path, true); } // a chave temporária venceu: renova e tenta uma vez
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error('pluggy_' + r.status + ' ' + path.split('?')[0]); e.status = r.status; e.item = true; throw e; }
    return j;
  }
  /** Erro de um banco → texto e código para o app explicar o que fazer. As chaves só são "recusadas" quando o /auth recusa. */
  const itemError = e => !e.item && e.status === 401 ? ['auth', 'Credenciais da Pluggy recusadas.']
    : e.item && (e.status === 401 || e.status === 403) ? ['not_shared', 'A Pluggy não liberou esta conexão para as suas chaves (Conexões na API).']
    : e.status === 404 ? ['not_found', 'Banco não encontrado na Pluggy (confira o ID).'] : ['unavailable', 'Não foi possível buscar este banco agora.'];
  async function pages(path) { // paginação por página (accounts, bills, investments, loans)
    const out = []; for (let p = 1; p <= 20; p++) { const j = await get(path + (path.includes('?') ? '&' : '?') + `pageSize=500&page=${p}`); out.push(...(j.results || [])); if (!j.totalPages || p >= j.totalPages) break; } return out;
  }
  async function transactions(accountId, from) { // /v2/transactions com cursor (o /transactions antigo sai em 31/12/2026)
    const out = []; let next = `?accountId=${encodeURIComponent(accountId)}&dateFrom=${encodeURIComponent(from + 'T00:00:00.000Z')}`;
    for (let i = 0; i < 40 && next; i++) { const j = await get('/v2/transactions' + next); out.push(...(j.results || [])); next = j.next || null; }
    return out;
  }
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;

  /** Busca e normaliza tudo dos bancos configurados. from = AAAA-MM-DD (lançamentos desde). */
  async function sync(from) {
    const out = { fetchedAt: new Date(now()).toISOString(), from, items: [] };
    for (const it of await allItems()) {
      const item = { id: it.id, label: it.label, ok: true, error: null };
      try {
        const meta = await get('/items/' + encodeURIComponent(it.id));
        Object.assign(item, { institution: it.label || (meta.connector && meta.connector.name) || 'Banco', connectorId: meta.connector && meta.connector.id, status: meta.status || null, executionStatus: meta.executionStatus || null, consentExpiresAt: meta.consentExpiresAt || null, lastUpdatedAt: meta.lastUpdatedAt || null, products: meta.statusDetail ? Object.keys(meta.statusDetail).filter(k => meta.statusDetail[k] && meta.statusDetail[k].isUpdated === false) : [] });
        const accs = await pages('/accounts?itemId=' + encodeURIComponent(it.id));
        item.accounts = [];
        for (const a of accs) {
          const acc = { id: a.id, type: a.type, subtype: a.subtype || null, name: a.marketingName || a.name || null, last4: last4(a.number), balance: num(a.balance), currency: a.currencyCode || 'BRL', updatedAt: a.updatedAt || null };
          if (a.type === 'CREDIT' && a.creditData) { const c = a.creditData; acc.credit = { brand: c.brand || null, limit: num(c.creditLimit), available: num(c.availableCreditLimit), closeDate: day(c.balanceCloseDate), dueDate: day(c.balanceDueDate), minimumPayment: num(c.minimumPayment), status: c.status || null }; }
          if (a.type === 'BANK' && a.bankData) { const b = a.bankData; acc.bank = { autoInvested: num(b.automaticallyInvestedBalance), overdraftLimit: num(b.overdraftContractedLimit), overdraftUsed: num(b.overdraftUsedLimit) }; }
          const txs = await transactions(a.id, from);
          acc.transactions = txs.map(t => { const cm = t.creditCardMetadata || {}; return { id: t.id, date: day(t.date), desc: (t.description || t.descriptionRaw || '').trim(), amount: num(t.amount), type: t.type || null, status: t.status || null, category: t.category || null, merchant: t.merchant && t.merchant.name || null, ...counterpart(t), ...rawOf(t),
            card: t.creditCardMetadata ? { purchaseDate: day(cm.purchaseDate), k: Number.isInteger(cm.installmentNumber) ? cm.installmentNumber : null, N: Number.isInteger(cm.totalInstallments) ? cm.totalInstallments : null, totalAmount: num(cm.totalAmount), billId: cm.billId || null } : null }; });
          if (a.type === 'CREDIT') acc.bills = (await pages('/bills?accountId=' + encodeURIComponent(a.id))).map(b => ({ id: b.id, dueDate: day(b.dueDate), closeDate: day(b.billClosingDate), total: num(b.totalAmount), minimum: num(b.minimumPaymentAmount) }));
          item.accounts.push(acc);
        }
        const inv = await pages('/investments?itemId=' + encodeURIComponent(it.id)).catch(e => { item.products.push('investments'); return []; });
        item.investments = inv.map(v => ({ id: v.id, type: v.type || null, subtype: v.subtype || null, name: v.name || null, code: v.code || null, balance: num(v.balance), amount: num(v.amount), quantity: num(v.quantity), value: num(v.value), date: day(v.date), dueDate: day(v.dueDate), currency: v.currencyCode || 'BRL', status: v.status || null }));
        const loans = await pages('/loans?itemId=' + encodeURIComponent(it.id)).catch(e => { item.products.push('loans'); return []; });
        item.loans = loans.map(l => { const ins = l.installments || {}, pay = l.payments || {}; return { id: l.id, product: l.productName || null, type: l.type || null, contractLast4: last4(l.contractNumber), contractDate: day(l.contractDate), contractAmount: num(l.contractAmount), dueDate: day(l.dueDate), firstDue: day(l.firstInstallmentDueDate),
          total: Number.isInteger(ins.totalNumberOfInstallments) ? ins.totalNumberOfInstallments : null, paid: Number.isInteger(ins.paidInstallments) ? ins.paidInstallments : null, due: Number.isInteger(ins.dueInstallments) ? ins.dueInstallments : null, pastDue: Number.isInteger(ins.pastDueInstallments) ? ins.pastDueInstallments : null,
          outstanding: num(pay.contractOutstandingBalance), cet: num(l.CET), rates: (l.interestRates || []).map(r => ({ type: r.taxType || null, periodicity: r.taxPeriodicity || null, pre: num(r.preFixedRate), post: num(r.postFixedRate) })) }; });
      } catch (e) { const [code, msg] = itemError(e); item.ok = false; item.errorCode = code; item.error = msg; }
      out.items.push(item);
    }
    return scrub(out);
  }
  /** Confere uma conexão na Pluggy (antes de adicionar) — devolve só o necessário para mostrar ao usuário. */
  async function check(id) {
    try {
      const m = await get('/items/' + encodeURIComponent(id)); const c = m.connector || {};
      return { ok: true, id, institution: c.name || 'Banco', connectorId: c.id ?? null, business: /BUSINESS/i.test(c.type || '') || /\bPJ\b|empresa/i.test(c.name || ''), status: m.status || null, consentExpiresAt: m.consentExpiresAt || null };
    } catch (e) { return { ok: false, status: e.status || 502 }; }
  }
  /** Lista as conexões com o estado de cada uma na Pluggy. */
  async function list() { const all = await allItems(); const out = []; for (const it of all) { const c = await check(it.id); out.push({ id: it.id, label: it.label || null, source: it.source, addedAt: it.addedAt || null, ...(c.ok ? { institution: it.label || c.institution, business: c.business, status: c.status, consentExpiresAt: c.consentExpiresAt } : { institution: it.label || 'Banco', error: c.status === 404 ? 'Conexão não encontrada na Pluggy.' : c.status === 401 ? 'Credenciais da Pluggy recusadas.' : 'Não foi possível consultar agora.' }) }); } return out; }
  /** Confere só as credenciais (o /auth da Pluggy aceita?). */
  async function verify() { try { await apiKey(); return { ok: true }; } catch (e) { return { ok: false, status: e.status || 502 }; } }
  return { configured, sync, check, list, allItems, verify };
}
