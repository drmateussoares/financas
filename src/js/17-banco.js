/* =====================================================================
 * BANCOS — Open Finance (PILOTO, uso pessoal via Meu Pluggy)
 * O servidor busca nos bancos (só leitura), remove dados pessoais e entrega aqui.
 * • Automático (uma vez por dia): saldos das contas, valores dos investimentos,
 *   total das faturas FECHADAS dos cartões, saldo/parcelas dos empréstimos vinculados.
 * • Para conferir: lançamentos novos (conta e cartão) — mesma tela das importações,
 *   sem duplicar o que já veio por PDF, OFX ou digitação.
 * • Nada é vinculado sem você escolher; o que não estiver vinculado é ignorado.
 * ===================================================================== */
MF.bank = (() => {
  const U = MF.util, UI = MF.ui, { h } = UI;
  const S = () => MF.session.state;
  let last = null, running = false;
  const cfg = () => S().bank || {};
  const today = () => U.today();
  const ago = d => U.addDays(today(), -d);

  /* ------------------------------ busca ------------------------------ */
  async function fetchData() {
    const from = cfg().lastSyncAt ? ago(45) : ago(90);
    // "Conectar Meu Pluggy": usa as credenciais da própria pessoa (no cofre cifrado); senão, as do servidor
    last = ownOn() ? await withOwn({ action: 'sync', from }) : await MF.server.req('/v1/bank?from=' + from, { timeoutMs: 180000 });
    return last;
  }
  /* ----------------------- Conectar Meu Pluggy (da pessoa) ----------------------- */
  const own = () => cfg().own || null;
  const ownOn = () => { const o = own(); return !!(o && o.clientId && o.clientSecret); };
  /** Pedido ao servidor com as credenciais da pessoa: o servidor usa só durante o pedido e não grava nada. */
  const withOwn = (body, o = own()) => MF.server.req('/v1/bank/with', { method: 'POST', timeoutMs: 180000, body: { clientId: o.clientId, clientSecret: o.clientSecret, items: (o.items || []).map(i => ({ id: i.id, label: i.label || null })), ...body } });
  const credInput = (label, ph) => h('input', { class: 'inp', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label, placeholder: ph });
  /** Assistente: criar conta no Meu Pluggy → ativar "Acesso via API" → colar Client ID e Client Secret. */
  const PASSPORT = 'https://passport.pluggy.ai';
  /** Botão "Colar": lê a área de transferência (o navegador pede permissão na hora). Sem permissão, explica como colar à mão. */
  const pasteBtn = (input, after) => UI.btn('Colar', async () => {
    try { const t = await navigator.clipboard.readText(); if (!t) throw new Error('vazio'); input.value = t.trim(); input.dispatchEvent(new Event('input')); if (after) after(t); }
    catch (e) { input.focus(); UI.toast('Toque e segure dentro do campo e escolha "Colar".', 'info', 5000); }
  }, 'sm', 'download');
  /** Assistente único: Carteira → conectar bancos; Passaporte → Gerenciar credenciais → copiar Client ID, secret e os itemId. */
  async function connectWizard(pre = {}) {
    if (!MF.server.paired()) return UI.alertBox('Servidor não conectado', 'Primeiro conecte este aparelho ao servidor: Configurações → Servidor próprio → Entrar com minha conta.');
    const idIn = credInput('Client ID', 'cole o Client ID'), secIn = credInput('Client Secret', 'cole o secret gerado'), itIn = h('textarea', { class: 'inp', rows: '3', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Códigos das conexões (itemId)', placeholder: 'cole aqui o itemId de cada banco (um por linha)' });
    idIn.value = pre.clientId || ''; itIn.value = pre.items || '';
    const got = h('small', { class: 'muted d-block' }, '');
    const ids = () => [...new Set((itIn.value.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) || []).map(x => x.toLowerCase()))].filter(x => x !== idIn.value.trim().toLowerCase() && x !== secIn.value.trim().toLowerCase());
    const upd = () => { const n = ids().length; got.textContent = n ? `✓ ${n} conexão(ões) reconhecida(s)` : ''; };
    itIn.addEventListener('input', upd); upd();
    // "Colar" nas conexões ACRESCENTA (um banco de cada vez)
    const addPaste = UI.btn('Colar', async () => { try { const t = await navigator.clipboard.readText(); if (!pickId(t)) throw new Error('x'); itIn.value = (itIn.value.trim() + '\n' + t.trim()).trim(); upd(); } catch (e) { itIn.focus(); UI.toast('Toque e segure dentro do campo e escolha "Colar".', 'info', 5000); } }, 'sm', 'download');
    const step = (title, ...kids) => h('li', { class: 'wiz-step' }, h('b', null, title), ...kids);
    const row = (...k) => h('div', { class: 'paste-row' }, ...k);
    const body = h('div', null,
      h('p', null, 'Leva uns 5 minutos, uma vez só (as chaves chegam sozinhas aos seus outros aparelhos). É mais fácil no computador.'),
      h('ol', { class: 'wiz' },
        step('Abra o Meu Pluggy', h('p', null, 'Toque em "Abrir minha Carteira" e entre (ou crie sua conta grátis com o seu e-mail).'), h('a', { class: 'btn sm', href: PASSPORT, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir o Meu Pluggy ↗')),
        step('Conecte seus bancos', h('p', null, 'Na aba "Carteira", toque em "+ Adicionar conexão", escolha o banco e autorize no aplicativo do banco. Repita para cada banco (até 5 grátis).'), h('small', { class: 'muted d-block' }, 'Só contas do seu CPF: contas de empresa (CNPJ) aparecem como "titular diferente" — para a PJ, importe o extrato OFX.')),
        step('Abra o acesso para a Lobeira', h('p', null, 'Toque na aba "Passaporte", role até o fim e toque em "Gerenciar credenciais" (Acesso via API). Em "Conexões na API", marque todos os bancos.')),
        step('Copie e cole aqui', h('label', { class: 'fld' }, h('span', null, 'Client ID (aparece no topo de "Acesso via API")'), row(idIn, pasteBtn(idIn))),
          h('label', { class: 'fld' }, h('span', null, 'Client Secret (toque em "Gerar novo secret" e copie — só aparece uma vez)'), row(secIn, pasteBtn(secIn))),
          h('label', { class: 'fld' }, h('span', null, 'Bancos: em cada um, toque em "Copiar" ao lado do itemId e aqui em "Colar"'), row(itIn, addPaste), got))),
      h('p', { class: 'muted' }, 'As chaves ficam só no seu cofre criptografado; a cada busca o servidor as usa e descarta. Nunca cole a senha do banco aqui.'));
    secIn.type = 'password';
    const ok = await UI.modal('Conectar Meu Pluggy', body, [{ label: 'Cancelar', value: false }, { label: 'Conferir e conectar', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return;
    const o = { clientId: idIn.value.trim(), clientSecret: secIn.value.trim(), items: [] }, want = ids(), again = () => connectWizard({ clientId: o.clientId, items: itIn.value });
    if (!o.clientId || !o.clientSecret) { await UI.alertBox('Faltou uma das chaves', 'Cole o Client ID e o Client Secret (os dois ficam em Passaporte → Gerenciar credenciais).'); return again(); }
    const t = UI.toast('Conferindo na Pluggy…', 'info', 120000); const bad = [];
    try { await withOwn({ action: 'check' }, o);
      for (const id of want) { try { const r = await withOwn({ action: 'check', itemId: id }, o); o.items.push({ id, label: null, institution: r.item.institution, business: !!r.item.business, addedAt: new Date().toISOString() }); } catch (e) { bad.push(id.slice(0, 8) + '…'); } }
    } catch (e) { t.remove(); await UI.alertBox('A Pluggy não aceitou as chaves', e.message); return again(); }
    t.remove();
    const prev = (own() || {}).items || []; for (const x of prev) if (!o.items.some(y => y.id === x.id)) o.items.push(x);
    MF.app.mutate('Bancos: Meu Pluggy conectado', st => { st.bank = { ...(st.bank || {}), enabled: true, own: { ...o, connectedAt: new Date().toISOString() } }; st.bank.itemMeta = { ...(st.bank.itemMeta || {}) }; for (const x of o.items) st.bank.itemMeta[x.id] = { institution: x.institution, business: x.business, addedAt: x.addedAt }; });
    const names = o.items.map(x => x.institution).join(', ');
    if (bad.length) await UI.alertBox('Algumas conexões não foram aceitas', `Estas não foram encontradas: ${bad.join(', ')}. No Meu Pluggy, confira se estão marcadas em "Conexões na API" e adicione depois em "Bancos conectados" → "Adicionar banco".`);
    if (!o.items.length) { if (await UI.confirmBox('✓ Chaves conferidas. Agora falta colar o itemId de pelo menos um banco.', { ok: 'Adicionar banco' })) return addWizard(); return; }
    if (await UI.confirmBox(`✓ Meu Pluggy conectado: ${names}. Buscar os dados agora e escolher onde cada conta entra no app?`, { ok: 'Buscar agora' })) await syncNow(true);
  }
  async function disconnectOwn() {
    if (!(await UI.confirmBox('Desconectar o Meu Pluggy desta Lobeira? As chaves e a lista de conexões saem do seu cofre; os dados já trazidos continuam. (Para revogar de vez, gere um novo secret no Meu Pluggy.)', { ok: 'Desconectar', danger: true }))) return;
    MF.app.mutate('Bancos: Meu Pluggy desconectado', st => { if (st.bank) delete st.bank.own; });
    UI.toast('Meu Pluggy desconectado.', 'ok');
  }

  const allAccounts = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.accounts || []).map(a => ({ ...a, institution: i.institution, itemId: i.id })));
  /** Conta/cartão de empresa: conexão marcada como PJ no Meu Pluggy ou nome com PJ/Empresa. */
  const biz = a => !!(((cfg().itemMeta || {})[a.itemId] || {}).business) || /\bPJ\b|empresa/i.test((a.institution || '') + ' ' + (a.name || ''));
  const allInvest = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.investments || []).map(v => ({ ...v, institution: i.institution })));
  const allLoans = d => (d.items || []).filter(i => i.ok).flatMap(i => (i.loans || []).map(l => ({ ...l, institution: i.institution })));
  const label = a => `${a.institution} · ${a.name || (a.type === 'CREDIT' ? 'Cartão' : 'Conta')}${a.last4 ? ' ••' + a.last4 : ''}`;

  /** Nome de conta nova: diz se é a digital ou a de investimento e nunca repete um nome que já existe. */
  const accName = (a, role, list) => { const base = label(a) + (role === 'inv' ? ' — conta investimento' : role === 'cc' ? ' — conta digital' : ''); let n = base, i = 2; while (list.some(x => x.name === n)) n = `${base} (${i++})`; return n; };

  /* ------------------------------ vínculos ------------------------------ */
  /* Palpites de vínculo. Regra: sem correspondência clara → "Ignorar" (nunca criar novo sozinho);
     o mesmo destino não é sugerido para dois itens do banco; empate → saldo/valor mais próximo. */
  function guess(a, s, used = new Set()) {
    const skip = /^(de|da|do|das|dos|sa|ltda|conta|corrente|cartao|credito|banco|meupluggy|visa|mastercard|master|black|infinite|platinum|gold|internacional|nacional)$/;
    const ws = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !skip.test(w));
    const own = ws(a.name), inst = ws(a.institution).filter(w => !own.includes(w));
    const list = a.type === 'CREDIT' ? s.cards : s.accounts, pre = a.type === 'CREDIT' ? 'card:' : 'account:';
    // pontos: final do número (10) > palavra do nome do produto (3 cada, ex.: "azul", "latam") > palavra do banco (1, ex.: "itau")
    const score = x => { const n = ws(x.name), raw = String(x.name || '') + ' ' + String(x.last4 || '');
      return (a.last4 && raw.includes(a.last4) ? 10 : 0) + 3 * own.filter(w => n.includes(w)).length + inst.filter(w => n.includes(w)).length; };
    const c = list.filter(x => !used.has(pre + x.id)).map(x => ({ x, p: score(x) })).filter(o => o.p > 0);
    if (!c.length) return 'ignore';
    const bal = o => a.type !== 'CREDIT' && U.isNum(a.balance) ? Math.abs((o.x.balance || 0) - a.balance) : 0;
    c.sort((m, n) => n.p - m.p || bal(m) - bal(n));
    return pre + c[0].x.id;
  }
  const invValue = i => U.isNum(i.value) ? i.value : (U.isNum(i.qty) && U.isNum(i.price) ? i.qty * i.price : 0);
  /** Investimento do banco → investimento do app: código (ITUB4) no código ou no nome; Tesouro pelo tipo (NTN-B=IPCA+, LFT=Selic, LTN=Prefixado) e vencimento; nome igual. Zerado → Ignorar. */
  function guessInv(v, s, used = new Set()) {
    if (!(U.isNum(v.balance) && v.balance > 0)) return { sel: 'ignore', why: 'valor zero — posição encerrada (vendida ou vencida)' };
    const D = MF.dups, free = s.investments.filter(x => !used.has('inv:' + x.id));
    const t = D.ticker(v.code, v.name);
    if (t) { const c = free.filter(x => D.ticker(x.ticker, x.name) === t); if (c.length) return { sel: 'inv:' + c[0].id, why: 'mesmo código ' + t }; }
    const k = D.treasury(v.name, v.subtype, v.code);
    if (k) { let c = free.filter(x => D.treasury(x.name) === k); const y = v.dueDate ? v.dueDate.slice(0, 4) : null;
      if (c.length > 1 && y) { const cy = c.filter(x => D.year(x.name, x.maturity) === y); if (cy.length) c = cy; }
      if (c.length > 1) c.sort((x, z) => Math.abs(invValue(x) - v.balance) - Math.abs(invValue(z) - v.balance));
      if (c.length) return { sel: 'inv:' + c[0].id, why: 'Tesouro ' + k + (y ? ' ' + y : '') }; }
    const c = free.find(x => U.norm(x.name) === U.norm(v.name || '')); if (c) return { sel: 'inv:' + c.id, why: 'mesmo nome' };
    return { sel: 'ignore', why: 'sem correspondente claro no app — escolha um ou "Criar investimento novo"' };
  }
  /** Empréstimo: cheque especial/limite (sem parcelas) não é dívida a vincular. */
  function guessLoan(l, s) {
    if (!l.total && /cheque|especial|dias sem juros|limite|rotativo|adiantamento/i.test(l.product || '')) return { sel: 'ignore', why: 'parece cheque especial ou limite (sem parcelas) — não é uma dívida contratada' };
    const g = s.debts.find(x => l.contractLast4 && String(x.contractRef || '').endsWith(l.contractLast4));
    return g ? { sel: 'debt:' + g.id, why: 'mesmo final de contrato' } : { sel: 'ignore', why: '' };
  }
  async function link(d, onlyNew) {
    const s = S(); const L = { ...(cfg().links || {}) }, IL = { ...(cfg().invLinks || {}) }, LL = { ...(cfg().loanLinks || {}) };
    const accs = allAccounts(d).filter(a => !onlyNew || !L[a.id]), invs = allInvest(d).filter(v => !onlyNew || !IL[v.id]), loans = allLoans(d).filter(l => !onlyNew || !LL[l.id]);
    if (!accs.length && !invs.length && !loans.length) return true;
    const sel = {}, used = new Set(), row = (id, text, opts, val, why, warn) => { sel[id] = val; if (val && val !== 'ignore') used.add(val); return h('label', { class: 'fld' + (warn ? ' fld-warn' : '') }, h('span', null, text), UI.input('select', val, v => { sel[id] = v; }, { options: opts }), why ? h('small', { class: warn ? 'warn-t' : 'muted' }, why) : null); };
    // Vínculos salvos antes (versões antigas adivinhavam pior): destino que não existe mais, ou o MESMO destino para
    // vários itens do banco, é refeito. Fica com o destino o item que a sugestão atual também escolheria; os outros ganham sugestão nova.
    const exists = v => !v || v === 'ignore' || v === 'new' || (v.startsWith('card:') ? s.cards.some(c => 'card:' + c.id === v) : v.startsWith('account:') ? s.accounts.some(c => 'account:' + c.id === v) : v.startsWith('inv:') ? s.investments.some(c => 'inv:' + c.id === v) : v.startsWith('debt:') ? s.debts.some(c => 'debt:' + c.id === v) : true);
    const plan = (list, saved, fresh) => {
      const cnt = {}; for (const x of list) { const v = saved[x.id]; if (v && v !== 'ignore' && exists(v)) cnt[v] = (cnt[v] || 0) + 1; }
      const out = {}, taken = new Set(Object.keys(cnt).filter(v => cnt[v] === 1));
      for (const x of list) { const v = saved[x.id]; if (v && exists(v) && (v === 'ignore' || cnt[v] === 1)) out[x.id] = { v }; }
      const confl = list.filter(x => saved[x.id] && saved[x.id] !== 'ignore' && cnt[saved[x.id]] > 1);
      for (const x of confl) { const v = saved[x.id]; if (!taken.has(v) && fresh(x, new Set()) === v) { taken.add(v); out[x.id] = { v }; } } // o "dono" natural fica
      for (const x of list) if (!out[x.id]) { const g = fresh(x, taken); if (g && g !== 'ignore') taken.add(g); out[x.id] = { v: g, fixed: !!saved[x.id] }; }
      return out;
    };
    const accPlan = plan(accs, L, (a, u) => guess(a, s, u)), invPlan = plan(invs, IL, (v, u) => guessInv(v, s, u).sel);
    const fixedWhy = '⚠ estava no mesmo destino de outro item (ou num item que não existe mais) — confira esta sugestão nova';
    const body = h('div', null,
      h('p', null, 'Escolha onde cada item dos bancos entra no app. O que ficar como "Ignorar" não é usado. Dá para mudar depois em Configurações → Bancos → Vincular de novo.'),
      accs.length ? h('h4', null, 'Contas e cartões') : null,
      ...accs.map(a => a.type === 'CREDIT'
        ? row(a.id, `${label(a)} — limite ${U.brl(a.credit && a.credit.limit)}`, [['ignore', 'Ignorar'], ['new', 'Criar cartão novo'], ...s.cards.map(c => ['card:' + c.id, 'Cartão: ' + c.name + (c.holder === 'pj' ? ' (empresa)' : '')])], accPlan[a.id].v, accPlan[a.id].fixed ? fixedWhy : '', accPlan[a.id].fixed)
        : row(a.id, `${label(a)} — saldo ${U.brl(a.balance)}`, [['ignore', 'Ignorar'], ['new', 'Criar conta nova (só minha)'], ['new:conj', 'Criar conta conjunta (conto só a minha parte)'], ['new:outro', 'É de outra pessoa (só acompanhar, não soma)'], ...s.accounts.map(c => ['account:' + c.id, `Conta: ${c.name}${c.holder === 'pj' ? ' (empresa)' : ''} (${U.brl(c.balance)})`])], accPlan[a.id].v, accPlan[a.id].fixed ? fixedWhy : '', accPlan[a.id].fixed)),
      invs.length ? h('h4', null, 'Investimentos') : null,
      ...invs.map(v => { const p = invPlan[v.id], g = p.fixed ? { sel: p.v, why: fixedWhy, warn: true } : IL[v.id] && p.v === IL[v.id] ? { sel: p.v, why: '' } : { ...guessInv(v, s, new Set()), sel: p.v }; return row('inv:' + v.id, `${v.institution} · ${v.name || v.subtype || 'Investimento'}${v.code && v.code !== v.name ? ' (' + v.code + ')' : ''} — ${U.brl(v.balance)}`, [['ignore', 'Ignorar'], ['new', 'Criar investimento novo'], ...s.investments.map(x => ['inv:' + x.id, `${x.name}${x.ticker ? ' (' + x.ticker + ')' : ''} — ${U.brl(invValue(x))}`])], g.sel, g.why, g.warn); }),
      loans.length ? h('h4', null, 'Empréstimos') : null,
      ...loans.map(l => { const g = LL[l.id] ? { sel: LL[l.id], why: '' } : guessLoan(l, s); return row('loan:' + l.id, `${l.institution} · ${l.product || 'Empréstimo'}${l.contractLast4 ? ' ••' + l.contractLast4 : ''} — saldo ${U.brl(l.outstanding)}${l.total ? ` · ${l.paid || 0}/${l.total} parcelas` : ' · sem parcelas'}`, [['ignore', 'Ignorar'], ...s.debts.map(x => ['debt:' + x.id, 'Dívida: ' + x.name])], g.sel, g.why); }));
    const ok = await UI.modal('Vincular bancos ao app', body, [{ label: 'Cancelar', value: false }, { label: 'Salvar vínculos', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return false;
    const dest = Object.values(sel).filter(v => v && v !== 'ignore' && !/^new/.test(v)), twice = dest.filter((v, i) => dest.indexOf(v) !== i);
    if (twice.length) { const names = [...new Set(twice)].map(v => { const [k, id] = v.split(':'); const x = (k === 'card' ? s.cards : k === 'account' ? s.accounts : k === 'inv' ? s.investments : s.debts).find(y => y.id === id); return x ? x.name : v; });
      if (!(await UI.confirmBox(`Estes itens do app foram escolhidos para mais de um item do banco: ${names.join(', ')}. A cada busca, um sobrescreveria o valor do outro. Volte e escolha "Criar … novo" ou "Ignorar" para um deles.`, { ok: 'Salvar mesmo assim', cancel: 'Voltar e corrigir' }))) return link(d, onlyNew); }
    MF.app.mutate('Bancos: vínculos salvos', st => {
      st.bank = st.bank || {}; st.bank.links = st.bank.links || {}; st.bank.invLinks = st.bank.invLinks || {}; st.bank.loanLinks = st.bank.loanLinks || {};
      for (const a of accs) { let v = sel[a.id];
        if (v === 'new' && a.type === 'CREDIT') { const id = U.uid(); st.cards.push({ id, holder: biz(a) ? 'pj' : 'pf', name: (a.institution + ' ' + (a.name || 'Cartão')).trim(), limit: a.credit && a.credit.limit, closingDay: a.credit && a.credit.closeDate ? Number(a.credit.closeDate.slice(8, 10)) : null, dueDay: a.credit && a.credit.dueDate ? Number(a.credit.dueDate.slice(8, 10)) : null, prov: 'banco', bankNew: true }); v = 'card:' + id; }
        if (/^new/.test(v) && a.type !== 'CREDIT') { const own = v.slice(4); const id = U.uid(); const role = MF.dups.roleOf((a.transactions || []).map(t => t.desc)); st.accounts.push({ id, name: accName(a, role, st.accounts), kind: role === 'inv' ? 'corretora' : 'conta', holder: own || (biz(a) ? 'pj' : 'pf'), balance: a.balance, prov: 'banco', bankNew: true }); v = 'account:' + id; }
        st.bank.links[a.id] = v; }
      for (const x of invs) { let v = sel['inv:' + x.id];
        if (v === 'new') { const id = U.uid(); const tk = MF.dups.ticker(x.code, x.name); st.investments.push({ id, name: x.name || x.subtype || 'Investimento', ...(tk ? { ticker: tk, qty: U.isNum(x.quantity) ? x.quantity : undefined } : {}), cls: x.type === 'EQUITY' || x.type === 'ETF' ? 'rv_br' : x.type === 'MUTUAL_FUND' ? 'fundos' : 'rf_pos', value: x.balance, invested: x.amount, maturity: x.dueDate, prov: 'banco', bankNew: true }); v = 'inv:' + id; }
        st.bank.invLinks[x.id] = v; }
      for (const l of loans) st.bank.loanLinks[l.id] = sel['loan:' + l.id];
    });
    await MF.dups.review({ only: ['investments', 'accounts', 'cards'], quiet: true }); // pega cópias criadas sem querer
    return true;
  }

  /* ----------------------- atualização automática ----------------------- */
  /** Aplica o que é "foto do momento" (saldos, valores, faturas fechadas, saldo de empréstimo). Devolve um resumo. */
  function applySnapshot(d) {
    const L = cfg().links || {}, IL = cfg().invLinks || {}, LL = cfg().loanLinks || {}; const sum = { accounts: 0, cards: 0, invest: 0, loans: 0 };
    MF.app.mutate('Bancos: saldos e valores atualizados', st => {
      for (const a of allAccounts(d)) {
        const v = L[a.id] || ''; const when = (a.updatedAt || d.fetchedAt || '').slice(0, 10) || today();
        if (v.startsWith('account:') && Object.values(L).filter(x => x === v).length > 1) continue; // mesma conta do app para 2+ contas do banco: não sobrescreve um saldo com o outro
        if (v.startsWith('account:') && U.isNum(a.balance)) { const x = st.accounts.find(z => z.id === v.slice(8)); if (x) { const av = a.bank && U.isNum(a.bank.autoInvested) ? a.bank.autoInvested : null; if (av !== null) x.autoInv = av; x.balance = U.r2(a.balance + (x.autoMode === 'soma' && av ? av : 0)); x.balanceDate = when; x.prov = 'banco'; sum.accounts++; } }
        if (v.startsWith('card:') && Object.values(L).filter(x => x === v).length > 1) continue; // mesmo cartão do app para 2+ cartões do banco: não mistura faturas (a Saúde dos dados avisa)
        if (v.startsWith('card:')) { const cardId = v.slice(5);
          for (const b of a.bills || []) { if (!b.dueDate || !U.isNum(b.total) || (b.closeDate && b.closeDate > today()) || b.dueDate < U.addDays(today(), -40)) continue; /* só a fatura fechada mais recente: o histórico já pago não é reescrito */ const ym = b.dueDate.slice(0, 7);
            const inv = st.cardInvoices.find(z => z.cardId === cardId && z.ym === ym);
            if (inv) { if (inv.amount !== b.total || inv.prov !== 'banco') { Object.assign(inv, { amount: b.total, dueDate: b.dueDate, prov: 'banco', src: a.id }); sum.cards++; } }
            else { st.cardInvoices.push({ id: 'inv-' + U.uid(), cardId, ym, amount: b.total, status: 'aberta', dueDate: b.dueDate, prov: 'banco', src: a.id }); sum.cards++; } } }
      }
      for (const x of allInvest(d)) { const v = IL[x.id] || ''; if (!v.startsWith('inv:') || !U.isNum(x.balance) || Object.values(IL).filter(y => y === v).length > 1) continue; const i = st.investments.find(z => z.id === v.slice(4)); if (i) { i.value = x.balance; if (i.ticker && U.isNum(x.quantity)) { i.qty = x.quantity; if (x.quantity > 0) i.price = U.r2(x.balance / x.quantity); } i.priceDate = (x.date || today()); i.priceSource = 'banco'; i.prov = 'banco'; sum.invest++; } }
      for (const l of allLoans(d)) { const v = LL[l.id] || ''; if (!v.startsWith('debt:')) continue; const x = st.debts.find(z => z.id === v.slice(5)); if (!x) continue;
        if (U.isNum(l.outstanding)) { x.balance = l.outstanding; x.balanceDate = today(); }
        if (Number.isInteger(l.total) && Number.isInteger(l.paid) && l.total >= l.paid) x.remaining = l.total - l.paid;
        x.prov = 'banco'; sum.loans++; }
      st.bank = st.bank || {}; st.bank.lastSyncAt = new Date().toISOString(); st.bank.lastItems = (d.items || []).map(i => ({ id: i.id, institution: i.institution || i.label || 'Banco', ok: i.ok, error: i.error || null, ...(i.errorCode ? { errorCode: i.errorCode } : {}), status: i.status || null, lastUpdatedAt: i.lastUpdatedAt || null, consentExpiresAt: i.consentExpiresAt || null,
        // resumo do que o banco informou (para a conferência "banco × app"): só nome, valor e o id técnico do item
        entries: i.ok ? [...(i.accounts || []).map(a => ({ kind: a.type === 'CREDIT' ? 'card' : 'account', id: a.id, name: label({ ...a, institution: i.institution }), value: a.type === 'CREDIT' ? null : a.balance })),
          ...(i.investments || []).map(v => ({ kind: 'inv', id: v.id, name: v.name || v.subtype || 'Investimento', value: v.balance })),
          ...(i.loans || []).map(l => ({ kind: 'loan', id: l.id, name: l.product || 'Empréstimo', value: l.outstanding, noInstallments: !l.total }))] : [] }));
    }, { noUndo: true });
    return sum;
  }

  /** O saldo do banco já inclui o que está na aplicação automática? A resposta vale para as próximas buscas. */
  async function askAuto(id) {
    const a = S().accounts.find(x => x.id === id); if (!a) return; const sum = U.r2((a.balance || 0) + a.autoInv);
    const v = await UI.modal('Dinheiro aplicado automaticamente', h('div', null, h('p', null, `Em ${a.name}, o banco informou saldo de ${U.brl(a.balance)} e mais ${U.brl(a.autoInv)} na aplicação automática.`), h('p', null, 'Abra o aplicativo do banco. Quanto você tem disponível para usar agora?')), [{ label: `${U.brl(a.balance)} (já inclui)`, value: 'inclui' }, { label: `${U.brl(sum)} (é a soma)`, value: 'soma', cls: 'primary' }]);
    if (v !== 'inclui' && v !== 'soma') return;
    MF.app.mutate(`Aplicação automática de ${a.name}: ${v === 'soma' ? 'somada ao saldo' : 'já incluída no saldo'}`, st => { const x = st.accounts.find(y => y.id === id); x.autoMode = v; if (v === 'soma') x.balance = sum; });
  }

  /* ----------------------- novidades para conferir ----------------------- */
  function pending(d) {
    const s = S(), L = cfg().links || {}, ext = new Set(s.transactions.map(t => t.extId)); const out = [];
    // já lançado por PDF/extrato/digitação com outra descrição? (mesmo valor, data ±2 dias, mesmo cartão/conta)
    let already = 0;
    const near = (pred, amount, date) => s.transactions.some(t => pred(t) && Math.abs(t.amount - Math.abs(amount)) < 0.005 && Math.abs(U.daysBetween(t.date, date)) <= 2);
    for (const a of allAccounts(d)) {
      const v = L[a.id] || '';
      if (v.startsWith('account:') && (s.accounts.find(x => 'account:' + x.id === v) || {}).holder === 'outro') continue; // conta de outra pessoa: nada a conferir
      if (v.startsWith('account:')) {
        const list = (a.transactions || []).filter(t => t.date && U.isNum(t.amount) && t.status !== 'PENDING').map(t => ({ date: t.date, desc: t.desc || 'Lançamento', fitid: 'pluggy:' + t.id, amount: t.amount !== 0 && t.type ? (t.type === 'DEBIT' ? -Math.abs(t.amount) : Math.abs(t.amount)) : t.amount }));
        const fresh = list.filter(t => !ext.has('ofx:' + t.fitid) && !near(x => x.method !== 'cartao' && MF.engine.isAuto(x.desc) === MF.engine.isAuto(t.desc) && x.dir === (t.amount < 0 ? 'saida' : 'entrada'), t.amount, t.date)); already += list.length - fresh.length; if (fresh.length) out.push({ kind: 'conta', name: (s.accounts.find(x => 'account:' + x.id === v) || {}).name || label(a), list: fresh, accountId: (L[a.id] || '').startsWith('account:') ? L[a.id].slice(8) : null });
      }
      if (v.startsWith('card:')) {
        const cardId = v.slice(5); const bills = new Map((a.bills || []).map(b => [b.id, b]));
        const groups = new Map();
        for (const t of a.transactions || []) {
          if (!t.date || !U.isNum(t.amount) || t.status === 'PENDING') continue;
          const b = t.card && t.card.billId ? bills.get(t.card.billId) : null; const key = b ? b.id : 'aberta';
          const amount = t.type === 'CREDIT' ? -Math.abs(t.amount) : Math.abs(t.amount);
          const it = { date: (t.card && t.card.purchaseDate) || t.date, desc: t.desc || 'Compra', amount, k: t.card && t.card.k, N: t.card && t.card.N, extId: 'pluggy:' + t.id };
          if (ext.has(it.extId) || (it.amount > 0 && near(x => x.method === 'cartao' && x.cardId === cardId, it.amount, it.date))) { already++; continue; }
          if (!groups.has(key)) groups.set(key, { bill: b, items: [] }); groups.get(key).items.push(it);
        }
        for (const [, g] of groups) {
          const closed = g.bill && (!g.bill.closeDate || g.bill.closeDate <= today());
          const charges = g.items.filter(i => i.amount > 0); if (!charges.length) continue; // só pagamento/estorno: nada a conferir
          out.push({ kind: 'cartao', name: label(a) + (g.bill && g.bill.dueDate ? ' · fatura ' + U.ymLabel(g.bill.dueDate.slice(0, 7)) : ' · fatura em aberto'),
            p: { due: g.bill ? g.bill.dueDate : (a.credit && a.credit.dueDate) || null, total: closed ? g.bill.total : null, current: null, items: g.items, sum: U.r2(U.sum(charges, i => i.amount)), ok: null, cardId, extPrefix: 'pluggy-cartao', loose: true, source: 'banco' } });
        }
      }
    }
    out.already = already; return out;
  }
  async function review(d) {
    const list = pending(d || last), dup = list.already ? ` ${list.already} lançamento(s) dos bancos já estavam no app (por PDF, extrato ou digitação) e foram deixados de fora.` : '';
    if (!list.length) return UI.toast('Nenhum lançamento novo dos bancos.' + dup, 'ok', 8000);
    const go = await UI.modal('Lançamentos novos dos bancos', h('div', null, h('p', null, `Há ${list.length} grupo(s) para conferir, um por vez:` + dup),
      h('ul', null, list.map(g => h('li', null, g.name + (g.kind === 'conta' ? ` — ${g.list.length} lançamento(s)` : ` — ${g.p.items.filter(i => i.amount > 0).length} compra(s)`)))),
      h('small', { class: 'muted' }, 'O que você deixar de importar volta a aparecer na próxima conferência.')), [{ label: 'Agora não', value: false }, { label: 'Conferir', value: true, cls: 'primary' }]);
    if (!go) return;
    for (const [i, g] of list.entries()) {
      const tag = `${i + 1} de ${list.length} · `;
      if (g.kind === 'conta') await MF.importer.reviewOFX(g.name, g.list, tag + `Lançamentos novos do banco — ${g.name}`, { loose: true, accountId: g.accountId });
      else await MF.importer.reviewItau(tag + g.name, g.p);
    }
    MF.app.render();
  }

  /* ------------------------------ orquestração ------------------------------ */
  /** Botão de banco no topo: aparece quando há banco conectado; pulsa durante a busca. */
  function paintBtn() {
    const el = document.getElementById('bank-btn'); if (!el || !S()) return; const b = cfg();
    el.style.display = MF.server.paired() && b.enabled !== false && (ownOn() || b.enabled || Object.keys(b.links || {}).length) ? '' : 'none';
    el.classList.toggle('sync-busy', running); el.setAttribute('aria-busy', String(running));
    el.title = running ? 'Buscando dos bancos…' : 'Buscar dos bancos agora' + (b.lastSyncAt ? ` (última busca: ${new Date(b.lastSyncAt).toLocaleString('pt-BR')})` : '');
  }
  async function syncNow(manual) {
    if (running) return manual && UI.toast('A busca nos bancos já está em andamento.', 'info'); if (!MF.server.paired()) return manual && UI.alertBox('Servidor não pareado', 'Pareie este aparelho em Configurações → Servidor próprio.');
    running = true; paintBtn(); const t = manual ? UI.toast('Buscando dados dos bancos…', 'info', 120000) : null;
    try {
      const d = await fetchData(); if (t) t.remove();
      const bad = (d.items || []).filter(i => !i.ok);
      if (manual || !Object.keys(cfg().links || {}).length) { const ok = await link(d, true); if (ok === false && manual) return; }
      const sum = applySnapshot(d); const n = pending(d).reduce((a, g) => a + (g.list ? g.list.length : g.p.items.length), 0);
      MF.app.render();
      const msg = `Bancos atualizados: ${sum.accounts} saldo(s), ${sum.invest} investimento(s), ${sum.cards} fatura(s), ${sum.loans} empréstimo(s).` + (bad.length ? ` Com problema: ${bad.map(i => i.institution || i.label || 'banco').join(', ')}.` : '');
      if (n) { const go = manual ? true : await UI.confirmBox(`${msg} Há ${n} lançamento(s) novo(s) para conferir. Conferir agora?`, { ok: 'Conferir agora' }); if (go) await review(d); else UI.toast(msg, 'ok', 6000); }
      else UI.toast(msg + ' Nenhum lançamento novo.', 'ok', 6000);
    } catch (e) { if (t) t.remove();
      if (manual && e.status === 503 && !ownOn()) { if (await UI.confirmBox('Para buscar os dados dos bancos, conecte primeiro a sua conta do Meu Pluggy (gratuita). Leva uns 5 minutos.', { ok: 'Conectar Meu Pluggy' })) return connectWizard(); return; }
      if (manual) UI.alertBox('Não foi possível buscar os bancos', e.message); else console.warn('bancos:', e.message); }
    finally { running = false; paintBtn(); }
  }
  /** Uma vez por dia, ao abrir o app (o servidor da Pluggy também atualiza uma vez por dia). */
  function start() {
    const b = cfg(); if (!b.enabled || b.auto === false || !MF.server.paired()) return;
    const lastAt = b.lastSyncAt ? Date.parse(b.lastSyncAt) : 0; if (Date.now() - lastAt < 20 * 3600e3) return;
    setTimeout(() => syncNow(false), 4000);
  }
  /* ------------------------- conexões (Meu Pluggy) ------------------------- */
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  /** Tira o ID da conexão de qualquer texto colado (ex.: "itemId: 8f3e…"). */
  const pickId = t => { const m = String(t || '').match(UUID); return m ? m[0].toLowerCase() : null; };
  const statusText = i => i.error ? '⚠ ' + i.error : i.status === 'UPDATED' ? '✓ atualizado' : i.status === 'LOGIN_ERROR' ? '⚠ precisa reconectar no Meu Pluggy' : i.status === 'OUTDATED' ? '⚠ desatualizado' : i.status === 'UPDATING' ? '… atualizando' : (i.status || '—');
  /** Lista as conexões do servidor e permite adicionar/remover — sem terminal. */
  async function manage() {
    if (!MF.server.paired()) return UI.alertBox('Servidor não conectado', 'Primeiro conecte este aparelho ao servidor: Configurações → Servidor próprio → Entrar com minha conta.');
    const t = UI.toast('Consultando as conexões…', 'info', 60000); let list;
    try { list = ownOn() ? ((await withOwn({ action: 'list' })).items || []).map(i => ({ ...i, source: 'app' })) : ((await MF.server.req('/v1/bank/items', { timeoutMs: 60000 })).items || []); } catch (e) { t.remove(); return UI.alertBox('Não foi possível consultar as conexões', e.message); }
    t.remove();
    const body = h('div', null,
      h('p', null, list.length ? 'Bancos conectados à Lobeira (os dados vêm uma vez por dia):' : 'Nenhum banco conectado ainda.'),
      list.length ? UI.table({ rows: list.map(i => ({ ...i, st: statusText(i), kind: i.business ? 'Empresa (PJ)' : 'Pessoa física', exp: i.consentExpiresAt ? U.fmtDate(i.consentExpiresAt.slice(0, 10)) : '—' })), search: false, compact: true,
        columns: [{ key: 'institution', label: 'Banco' }, { key: 'kind', label: 'Titular' }, { key: 'st', label: 'Situação' }, { key: 'exp', label: 'Autorização até' }],
        actions: r => r.source === 'app' ? UI.btn('Remover', e => { const x = e && e.currentTarget && e.currentTarget.closest('.overlay'); const c = x && x.querySelector('header button'); if (c) c.click(); remove(r); }, 'sm ghost danger', 'trash') : h('small', { class: 'muted' }, 'cadastrado no servidor') }) : null,
      h('p', { class: 'muted' }, 'A autorização do Open Finance vale 12 meses. Perto do fim, renove no Meu Pluggy — o app avisa.'));
    const r = await UI.modal('Bancos conectados', body, [{ label: 'Fechar', value: false }, { label: 'Adicionar banco', value: 'add', cls: 'primary' }], { wide: true });
    if (r === 'add') return addWizard();
  }
  async function remove(r) {
    if (!(await UI.confirmBox(`Remover a conexão "${r.institution}" da Lobeira? Os dados já trazidos continuam no app; só param de vir novos. (A autorização no banco continua no Meu Pluggy — revogue por lá se quiser.)`, { ok: 'Remover', danger: true }))) return manage();
    if (ownOn()) { MF.app.mutate('Bancos: conexão removida', st => { st.bank.own.items = (st.bank.own.items || []).filter(i => i.id !== r.id); }); UI.toast('Conexão removida.', 'ok'); }
    else try { await MF.server.req('/v1/bank/items/' + encodeURIComponent(r.id), { method: 'DELETE' }); UI.toast('Conexão removida.', 'ok'); } catch (e) { UI.alertBox('Não foi possível remover', e.message); }
    return manage();
  }
  /** Assistente: conectar no Meu Pluggy → copiar o ID da conexão → colar aqui. O servidor confere na Pluggy antes de gravar. */
  async function addWizard(prefill) {
    const idIn = h('input', { class: 'inp', type: 'text', inputmode: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', 'aria-label': 'ID da conexão', value: prefill || '' });
    const nameIn = h('input', { class: 'inp', type: 'text', placeholder: 'ex.: Itaú PJ, Nubank', 'aria-label': 'Nome para mostrar (opcional)', maxlength: '60' });
    const hint = h('small', { class: 'muted d-block' }, '');
    idIn.addEventListener('input', () => { const id = pickId(idIn.value); hint.textContent = idIn.value.trim() ? (id ? '✓ ID reconhecido: ' + id : 'Ainda não parece um ID da conexão (8-4-4-4-12 letras e números).') : ''; });
    const step = (n, title, ...kids) => h('li', { class: 'wiz-step' }, h('b', null, title), ...kids);
    const body = h('div', null,
      h('ol', { class: 'wiz' },
        step(1, 'Abra o Meu Pluggy', h('p', null, 'Toque em "Abrir minha Carteira" e entre com a sua conta.'), h('a', { class: 'btn sm', href: PASSPORT, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir o Meu Pluggy ↗')),
        step(2, 'Conecte o banco lá', h('p', null, 'Na aba "Carteira", toque em "+ Adicionar conexão", escolha o banco e autorize no aplicativo do banco (Open Finance oficial).')),
        step(3, 'Libere a conexão para a Lobeira', h('p', null, 'Aba "Passaporte" → role até o fim → "Gerenciar credenciais". Em "Conexões na API", marque o banco novo (conexões novas não entram sozinhas) e toque em "Copiar" ao lado do itemId dele.')),
        step(4, 'Cole o ID aqui', h('label', { class: 'fld' }, h('span', null, 'ID da conexão (itemId)'), h('div', { class: 'paste-row' }, idIn, pasteBtn(idIn)), hint), h('label', { class: 'fld' }, h('span', null, 'Nome para mostrar (opcional)'), nameIn))),
      h('p', { class: 'muted' }, 'O ID não é senha: ele só identifica a conexão. A Lobeira nunca vê a senha do banco.'));
    const ok = await UI.modal('Adicionar banco', body, [{ label: 'Cancelar', value: false }, { label: 'Conferir e adicionar', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return;
    const id = pickId(idIn.value);
    if (!id) { await UI.alertBox('ID não reconhecido', 'Copie de novo o ID da conexão no Meu Pluggy ("Acesso via API"). Ele tem o formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.'); return addWizard(idIn.value); }
    const t = UI.toast('Conferindo na Pluggy…', 'info', 60000); let r;
    if (ownOn() && (own().items || []).some(i => i.id === id)) { t.remove(); return UI.alertBox('Já adicionada', 'Essa conexão já está na sua lista.'); }
    try { r = ownOn() ? await withOwn({ action: 'check', itemId: id }) : await MF.server.req('/v1/bank/items', { method: 'POST', body: { itemId: id, label: nameIn.value.trim() || undefined }, timeoutMs: 60000 }); }
    catch (e) { t.remove(); await UI.alertBox('Não foi possível adicionar', e.message); return addWizard(idIn.value); }
    t.remove(); const it = r.item || {};
    if (ownOn()) MF.app.mutate('Bancos: conexão do Meu Pluggy adicionada', st => { st.bank.own.items = [...(st.bank.own.items || []), { id: it.id, label: nameIn.value.trim() || null, institution: it.institution, business: !!it.business, addedAt: new Date().toISOString() }]; });
    MF.app.mutate('Bancos: conexão adicionada', st => { st.bank = { ...(st.bank || {}), enabled: true }; st.bank.itemMeta = { ...(st.bank.itemMeta || {}), [it.id]: { institution: it.institution, business: !!it.business, addedAt: new Date().toISOString() } }; });
    const go = await UI.confirmBox(`✓ ${it.institution}${it.business ? ' (empresa)' : ''} conectado. Buscar os dados agora e escolher onde cada conta entra no app?`, { ok: 'Buscar agora' });
    if (go) await syncNow(true);
  }

  /** Faturas antigas registradas pelo banco (versões até 1.18) que ficaram "abertas" depois de vencidas há mais de 10 dias. */
  const staleInvoices = (s = S()) => (s.cardInvoices || []).filter(v => v.prov === 'banco' && v.status === 'aberta' && v.dueDate && v.dueDate < U.addDays(today(), -10));
  /** only: id de uma fatura (sem ele, todas). */
  async function closeStale(only) {
    const l = staleInvoices().filter(v => !only || v.id === only); if (!l.length) return;
    if (!(await UI.confirmBox(`Marcar ${l.length} fatura(s) antiga(s) do banco como pagas? Elas já venceram e o app passa a usar só os lançamentos daqueles meses. Dá para desfazer.`, { ok: 'Marcar como pagas' }))) return;
    const ids = new Set(l.map(v => v.id));
    MF.app.mutate(`Faturas antigas do banco marcadas como pagas (${l.length})`, st => { for (const v of st.cardInvoices) if (ids.has(v.id)) v.status = 'paga'; });
  }
  return { askAuto, ownOn, connectWizard, disconnectOwn, manage, addWizard, pickId, staleInvoices, closeStale, syncNow, paintBtn, start, link: () => last ? link(last, false) : fetchData().then(d => link(d, false)), review: () => review(), lastData: () => last, pending, applySnapshot, fetchData };
})();
