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
        step('Abra o acesso para o Lobeira', h('p', null, 'Toque na aba "Passaporte", role até o fim e toque em "Gerenciar credenciais" (Acesso via API). Em "Conexões na API", marque todos os bancos.')),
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
    if (!(await UI.confirmBox('Desconectar o Meu Pluggy deste Lobeira? As chaves e a lista de conexões saem do seu cofre; os dados já trazidos continuam. (Para revogar de vez, gere um novo secret no Meu Pluggy.)', { ok: 'Desconectar', danger: true }))) return;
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
  const isSav = a => /saving/i.test(a.subtype || '') || /poupan/.test(U.norm(a.name || ''));
  function guess(a, s, used = new Set()) {
    const skip = /^(de|da|do|das|dos|sa|ltda|conta|corrente|cartao|credito|banco|meupluggy|visa|mastercard|master|black|infinite|platinum|gold|internacional|nacional)$/;
    const ws = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !skip.test(w));
    const own = ws(a.name), inst = ws(a.institution).filter(w => !own.includes(w));
    const list = (a.type === 'CREDIT' ? s.cards : s.accounts).filter(x => !x.potOf && !clash(a.name, x.name) && (a.type === 'CREDIT' || !isSav(a) || isSav(x) || x.kind === 'poupanca')), pre = a.type === 'CREDIT' ? 'card:' : 'account:';
    // pontos: final do número (10) > palavra do nome do produto (3 cada, ex.: "azul", "latam") > palavra do banco (1, ex.: "itau")
    const score = x => { const n = ws(x.name), raw = String(x.name || '') + ' ' + String(x.last4 || '');
      return (a.last4 && raw.includes(a.last4) ? 10 : 0) + 3 * own.filter(w => n.includes(w)).length + inst.filter(w => n.includes(w)).length; };
    const c = list.filter(x => !used.has(pre + x.id)).map(x => ({ x, p: score(x) })).filter(o => o.p > 0);
    if (!c.length) return 'ignore';
    const bal = o => a.type !== 'CREDIT' && U.isNum(a.balance) ? Math.abs((o.x.balance || 0) - a.balance) : 0;
    c.sort((m, n) => n.p - m.p || bal(m) - bal(n));
    return pre + c[0].x.id;
  }
  /** Programa ou parceiro do cartão. "LATAM Pass" e "Azul Infinite" são do mesmo banco e nunca são o mesmo cartão. */
  const BRANDS = ['latam', 'azul', 'smiles', 'gol', 'uniclass', 'personnalite', 'samsung', 'magalu', 'amazon', 'decolar', 'carrefour', 'extra', 'ponto', 'livelo', 'ipiranga', 'shell', 'marvel', 'pda', 'nubank'];
  const brands = t => { const w = new Set(U.norm(t || '').replace(/tudoazul/g, 'azul').split(/[^a-z]+/)); return BRANDS.filter(b => w.has(b)); };
  const clash = (a, b) => { const x = brands(a), y = brands(b); return x.length > 0 && y.length > 0 && !x.some(k => y.includes(k)); };
  /** Sem uso: nenhuma compra ou movimento no período e nada a pagar. Não entra e não pergunta. */
  const idle = a => !(a.transactions || []).some(t => U.isNum(t.amount) && Math.abs(t.amount) > 0) && (a.type === 'CREDIT' ? !(a.bills || []).some(b => b.total > 0) : Math.abs(a.balance || 0) <= 50);
  const plain = a => { const n = String(a.name || '').replace(/\bS\/?A\b/gi, '').trim(), same = !n || U.norm(n) === U.norm(a.institution) || U.norm(a.institution).startsWith(U.norm(n)) || U.norm(n).startsWith(U.norm(a.institution)) && n.split(' ').length <= 3; const T = a.type === 'CREDIT' ? 'Cartão' : /saving/i.test(a.subtype || '') ? 'Poupança' : 'Conta';
    const nice = n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)([a-zà-ú])/g, (m, x, y) => x + y.toUpperCase()) : n; return (same && a.type !== 'CREDIT' ? T : /^(conta|cartao|cartão|poupan)/i.test(n) ? nice : `${T} ${nice}`) + (a.last4 ? `, final ${a.last4}` : ''); };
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
  /** Liga sozinho o que é claro e conserta cartão trocado. Devolve frases do que corrigiu. */
  async function autoLinks(d) {
    const s = S(), L = { ...(cfg().links || {}) }, IL = { ...(cfg().invLinks || {}) }, LL = { ...(cfg().loanLinks || {}) }, notes = [], accs = allAccounts(d), wrong = [];
    const target = v => v && v.startsWith('card:') ? s.cards.find(c => 'card:' + c.id === v) : v && v.startsWith('account:') ? s.accounts.find(c => 'account:' + c.id === v) : null;
    for (const a of accs) { const x = target(L[a.id]); if (a.type === 'CREDIT' && x && clash(a.name, x.name)) { const right = accs.find(b => b !== a && b.type === 'CREDIT' && b.institution === a.institution && (!target(L[b.id]) || L[b.id] === L[a.id]) && brands(b.name).some(k => brands(x.name).includes(k))); wrong.push({ a, x, right, v: L[a.id] }); } }
    for (const w of wrong) { delete L[w.a.id]; if (w.right) L[w.right.id] = w.v; notes.push(w.right ? `“${w.x.name}” estava recebendo os dados de outro cartão (${plain(w.a).replace(/^Cartão /, '')}). Agora recebe do certo: ${plain(w.right).replace(/^Cartão /, '')}.` : `“${w.x.name}” estava recebendo os dados de outro cartão (${plain(w.a)}). Desliguei.`); }
    const used = new Set([...Object.values(L), ...Object.values(IL)].filter(v => v && v !== 'ignore'));
    const words = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length > 2);
    for (const a of accs) { if (L[a.id] || idle(a)) continue; const g = guess(a, s, used); if (g === 'ignore') continue; const x = target(g), peers = (a.type === 'CREDIT' ? s.cards : s.accounts.filter(y => !y.potOf)).filter(y => !used.has((a.type === 'CREDIT' ? 'card:' : 'account:') + y.id) && words(a.institution).some(w => words(y.name).includes(w)) && !clash(a.name, y.name)), rivals = accs.filter(b => b !== a && b.type === a.type && b.institution === a.institution && !L[b.id] && !idle(b));
      if ((a.last4 && String(x.name + ' ' + (x.last4 || '')).includes(a.last4)) || brands(a.name).some(k => brands(x.name).includes(k)) || (peers.length === 1 && !rivals.length && (x.holder === 'pj') === biz(a))) { L[a.id] = g; used.add(g); } }
    for (const v of allInvest(d)) { if (IL[v.id]) continue; const g = guessInv(v, s, used); if (g.sel !== 'ignore') { IL[v.id] = g.sel; used.add(g.sel); } }
    for (const l of allLoans(d)) { if (LL[l.id]) continue; const g = guessLoan(l, s); if (g.sel !== 'ignore') LL[l.id] = g.sel; }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b || {}); if (same(L, cfg().links) && same(IL, cfg().invLinks) && same(LL, cfg().loanLinks)) return notes;
    if (wrong.length) await MF.session.snapshot('Antes de corrigir cartões trocados');
    MF.app.mutate(wrong.length ? 'Bancos: contas e cartões corrigidos' : 'Bancos: contas e cartões ligados', st => { st.bank = { ...(st.bank || {}), links: L, invLinks: IL, loanLinks: LL };
      for (const w of wrong) { const ids = new Set((w.a.transactions || []).map(t => 'pluggy:' + t.id)), gone = st.transactions.filter(t => t.cardId === w.x.id && ids.has(t.extId)), imp = new Set(gone.map(t => t.importId)), desc = new Set(gone.map(t => t.desc)); // compras do outro cartão saem deste (voltam se você passar a acompanhar aquele)
        st.transactions = st.transactions.filter(t => !gone.includes(t)); st.cardItems = st.cardItems.filter(c => !(c.cardId === w.x.id && imp.has(c.importId) && desc.has(c.desc))); st.cardInvoices = st.cardInvoices.filter(v => v.src !== w.a.id); } }, { auto: true });
    return notes;
  }
  const bankIs = (a, inst) => { const b = MF.statements.bankOf; return b(a.name) ? b(a.name) === b(inst) : U.norm(a.name).includes(U.norm(inst)); };
  /** O que o banco trouxe, tem movimento e o app ainda não sabe onde colocar: vira pergunta. */
  function openItems(s = S()) {
    const b = s.bank || {}; if (!b.enabled || b.autoImport === false) return []; const L = b.links || {}, IL = b.invLinks || {}, out = [];
    const link = (id, v) => MF.app.mutate('Bancos: resposta sobre a conta', st => { st.bank.links = { ...(st.bank.links || {}), [id]: v }; }), used = new Set(Object.values(L));
    for (const i of b.lastItems || []) { if (!i.ok) continue; const inst = i.institution, invs = [];
      for (const e of i.entries || []) {
        if (e.kind === 'inv') { if (!IL[e.id] && e.value > 0) invs.push(e); continue; }
        if (!(e.kind === 'account' || e.kind === 'card') || L[e.id] || e.idle || e.n === undefined) continue; const card = e.kind === 'card', nm = e.plain || e.name, make = holder => () => create(e, inst, holder);
        const same = (card ? s.cards : s.accounts.filter(a => !a.potOf)).filter(x => bankIs(x, inst) && !used.has((card ? 'card:' : 'account:') + x.id) && !clash(e.name, x.name));
        out.push({ type: e.kind, id: e.id, title: card ? `${inst}: ${nm} é seu?` : `${inst}: ${nm} é sua?`, text: `${card ? 'Tem compras recentes' : `Saldo de ${U.brl(e.value)}`}, com ${e.n} lançamento(s), e ainda não está no app.`,
          options: [...same.map(x => ({ label: `É o mesmo que “${x.name}”`, act: () => link(e.id, (card ? 'card:' : 'account:') + x.id) })), ...(card ? [{ label: 'É meu, quero acompanhar', act: make('') }] : [{ label: 'É só minha', act: make('') }, { label: 'É conjunta', act: make('conj') }, { label: 'É de outra pessoa', act: make('outro') }]), { label: 'Não uso, deixar de fora', act: () => link(e.id, 'ignore') }] });
      }
      if (invs.length) out.push({ type: 'inv', id: i.id, title: `${inst}: ${invs.length === 1 ? 'um investimento que não está' : invs.length + ' investimentos que não estão'} no app`, text: invs.slice(0, 6).map(e => `${e.name} (${U.brl(e.value)})`).join(', ') + (invs.length > 6 ? '…' : '') + '.', options: [{ label: 'Adicionar ao meu patrimônio', act: () => addInv(invs) }, { label: 'Já estão no app com outro nome', act: () => { setTimeout(() => MF.bank.link(), 300); return false; } }, { label: 'Deixar de fora', act: () => MF.app.mutate('Bancos: investimentos fora', st => { st.bank.invLinks = { ...(st.bank.invLinks || {}) }; for (const e of invs) st.bank.invLinks[e.id] = 'ignore'; }) }] });
    }
    return out;
  }
  function create(e, inst, holder) {
    const a = (last ? allAccounts(last) : []).find(x => x.id === e.id) || { id: e.id, name: e.name, institution: inst, balance: e.value, type: e.kind === 'card' ? 'CREDIT' : 'BANK', transactions: [] };
    MF.app.mutate(`Bancos: ${plain(a)} adicionada`, st => { const id = U.uid(); st.bank.links = st.bank.links || {};
      if (e.kind === 'card') { st.cards.push(newCard(a, id)); st.bank.links[e.id] = 'card:' + id; } else { st.accounts.push(newAcc(a, id, holder, st.accounts)); st.bank.links[e.id] = 'account:' + id; } });
    if (last) { applySnapshot(last); MF.smart.importAll(last).catch(x => console.warn(x)); }
  }
  function addInv(list) {
    const D = (last ? allInvest(last) : []); MF.app.mutate(`Investimentos do banco adicionados (${list.length})`, st => { st.bank.invLinks = st.bank.invLinks || {}; for (const e of list) { const x = D.find(v => v.id === e.id) || { id: e.id, name: e.name, balance: e.value }, id = U.uid(); st.investments.push(newInv(x, id)); st.bank.invLinks[e.id] = 'inv:' + id; } });
  }
  /** Últimos movimentos de um item do banco, para a pessoa reconhecer o que é. */
  const peek = (a, n = 5) => { const T = ((a && a.transactions) || []).filter(t => t.date && U.isNum(t.amount)).slice().sort((x, y) => x.date < y.date ? 1 : -1).slice(0, n); return T.length ? h('ul', { class: 'bk-tx' }, T.map(t => h('li', null, h('span', null, h('small', { class: 'muted' }, U.fmtDate(String(t.date).slice(0, 10))), ' ' + U.clean(t.description || t.desc || 'Sem descrição', 60)), h('b', { class: 'num' }, U.brl(t.amount))))) : h('p', { class: 'muted' }, 'Nenhum movimento no período que o banco enviou.'); };
  /** Itens que o banco informa e estão fora do app: mostra o que é cada um e resolve ali mesmo. */
  async function resolve(inst, entries) {
    if (!last) { const t = UI.toast('Buscando os detalhes no banco…', 'info', 60000); try { await fetchData(); } catch (e) { /* sem conexão: mostra o que já se sabe */ } finally { t.remove(); } }
    const s = S(), A = last ? allAccounts(last) : [], V = last ? allInvest(last) : [], left = new Set(entries.map(e => e.id)), box = h('div', { class: 'bk' });
    const setL = (map, id, v, desc) => MF.app.mutate(desc, st => { st.bank[map] = { ...(st.bank[map] || {}), [id]: v }; }), sync = () => { if (last) { applySnapshot(last); MF.smart.importAll(last).catch(x => console.warn(x)); } };
    const secs = entries.map(e => { const inv = e.kind === 'inv', card = e.kind === 'card', x = (inv ? V : A).find(y => y.id === e.id), name = e.plain || e.name, sec = h('section', { class: 'bk-line' });
      const done = (t, f) => { f(); left.delete(e.id); sec.replaceChildren(h('b', null, name), h('span', { class: 'bk-st on' }, '✓ ' + t)); }, b = (label, t, f, c) => UI.btn(label, () => done(t, f), 'sm ' + (c || ''));
      const same = inv ? s.investments.filter(i => i.cls !== 'proventos') : (card ? s.cards : s.accounts.filter(a => !a.potOf)).filter(y => bankIs(y, inst) && !clash(e.name, y.name)), pre = inv ? 'inv:' : card ? 'card:' : 'account:', map = inv ? 'invLinks' : 'links';
      sec.append(...[h('b', null, name), h('p', null, card ? 'Cartão de crédito.' : inv ? `Investimento de ${U.brl(e.value)}${x && x.dueDate ? `, vence em ${U.fmtDate(x.dueDate)}` : ''}.` : `${e.sav ? 'Conta poupança' : 'Conta'} com saldo de ${U.brl(e.value)}${x && x.updatedAt ? ` em ${U.fmtDate(x.updatedAt.slice(0, 10))}` : ''}.`), inv ? null : h('h4', null, 'Últimos movimentos'), inv ? null : x ? peek(x) : h('p', { class: 'muted' }, 'Não consegui buscar os movimentos agora.'),
        h('h4', null, 'O que fazer com isto?'), h('div', { class: 'btns' }, inv ? b('Adicionar aos investimentos', 'Adicionado aos investimentos', () => addInv([e]), 'primary') : card ? b('É meu, acompanhar', 'Agora entra no app', () => create(e, inst, ''), 'primary') : [b('É minha, acompanhar', 'Agora soma no seu dinheiro', () => create(e, inst, ''), 'primary'), b('É conjunta', 'Conta conjunta: soma só a sua parte', () => create(e, inst, 'conj')), b('É de outra pessoa', 'Acompanhada, sem somar', () => create(e, inst, 'outro'))], b('Deixar de fora', 'Fica de fora', () => setL(map, e.id, 'ignore', `Bancos: ${name} fica de fora`))),
        same.length ? h('label', { class: 'fld' }, h('span', null, 'Já está no app com outro nome?'), UI.input('select', '', v => { if (v) done(`Ligado a “${same.find(y => y.id === v).name}”`, () => { setL(map, e.id, pre + v, `Bancos: ${name} ligado`); sync(); }); }, { options: [['', 'Escolha…'], ...same.map(y => [y.id, y.name])], label: `${name}: já está no app como` })) : null].filter(Boolean)); return sec; });
    box.append(...secs); await UI.modal(inst, box, [{ label: 'Fechar', value: true, cls: 'primary' }], { wide: true });
    // o que ficou de fora por escolha não volta a ser perguntado
    const st = S(), f = MF.checks.run(st).find(y => y.id === 'bank-loose:' + inst); if (f && !left.size) MF.checks.markOk(f); else MF.app.render();
  }
  const newCard = (a, id) => ({ id, holder: biz(a) ? 'pj' : 'pf', name: (a.institution + ' ' + (a.name || 'Cartão')).trim(), limit: a.credit && a.credit.limit, closingDay: a.credit && a.credit.closeDate ? Number(a.credit.closeDate.slice(8, 10)) : null, dueDay: a.credit && a.credit.dueDate ? Number(a.credit.dueDate.slice(8, 10)) : null, prov: 'banco', bankNew: true });
  const newAcc = (a, id, own, list) => { const role = MF.dups.roleOf((a.transactions || []).map(t => t.desc)); return { id, name: accName(a, role, list), kind: role === 'inv' ? 'corretora' : 'conta', holder: own || (biz(a) ? 'pj' : 'pf'), balance: a.balance, prov: 'banco', bankNew: true }; };
  const newInv = (x, id) => { const tk = MF.dups.ticker(x.code, x.name); return { id, name: x.name || x.subtype || 'Investimento', ...(tk ? { ticker: tk, qty: U.isNum(x.quantity) ? x.quantity : undefined } : {}), cls: x.type === 'EQUITY' || x.type === 'ETF' ? 'rv_br' : x.type === 'MUTUAL_FUND' ? 'fundos' : 'rf_pos', value: x.balance, invested: x.amount, maturity: x.dueDate, prov: 'banco', bankNew: true }; };
  async function link(d, onlyNew) {
    const s = S(); const L = { ...(cfg().links || {}) }, IL = { ...(cfg().invLinks || {}) }, LL = { ...(cfg().loanLinks || {}) };
    const accs = allAccounts(d).filter(a => !onlyNew || !L[a.id]), invs = allInvest(d).filter(v => !onlyNew || !IL[v.id]), loans = allLoans(d).filter(l => !onlyNew || !LL[l.id]);
    if (!accs.length && !invs.length && !loans.length) return true;
    const sel = {}, used = new Set();
    /** Uma linha por item: o que é, para onde vai e "Mudar". A caixa de opções só abre se você quiser. */
    const row = (id, text, opts, val, why, warn, o = {}) => {
      sel[id] = val; if (val && val !== 'ignore') used.add(val); const st = h('span', { class: 'bk-st' });
      const paint = v => { const t = (opts.find(x => x[0] === v) || ['', ''])[1].replace(/^(Conta|Cartão|Dívida): /, '').replace(/ \((?:empresa|R\$[^)]*)\)/g, '').replace(/ — R\$.*$/, ''); st.className = 'bk-st ' + (v === 'ignore' ? 'off' : /^new/.test(v) ? 'new' : 'on'); st.textContent = v === 'ignore' ? (o.idle ? 'Sem uso: fica de fora' : 'Fica de fora') : v === 'new:outro' ? 'De outra pessoa: não soma' : /^new/.test(v) ? 'Vai entrar no app' : `✓ Entra em “${t}”`; }; paint(val);
      return h('div', { class: 'bk-line' + (warn ? ' warn' : '') }, h('div', { class: 'bk-t' }, h('b', null, text), o.sub ? h('small', { class: 'muted' }, o.sub) : null, st), h('details', warn ? { open: true } : {}, h('summary', null, o.tx ? 'Ver movimentos ou mudar' : 'Mudar'), o.tx || null, h('label', { class: 'fld' }, h('span', null, `Onde “${text}” entra no app?`), UI.input('select', val, v => { sel[id] = v; paint(v); }, { options: opts, label: text }), why ? h('small', { class: warn ? 'warn-t' : 'muted' }, why) : null)));
    };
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
    const fixedWhy = 'Estava no mesmo lugar de outro item, ou num lugar que não existe mais. Confira esta sugestão.';
    const empty = !s.investments.some(i => i.prov !== 'banco' && i.cls !== 'proventos'), first = !Object.keys(cfg().links || {}).length;
    const aRow = a => { const p = accPlan[a.id], z = idle(a), v = p.v === 'ignore' && !L[a.id] && !z && !p.fixed && !(a.type === 'CREDIT' ? s.cards : s.accounts).some(x => bankIs(x, a.institution)) ? 'new' : p.v; const o = { idle: z, tx: peek(a), sub: a.type === 'CREDIT' ? (z ? 'Nenhuma compra no período' : `${(a.transactions || []).length} lançamento(s) no período`) : `Saldo ${U.brl(a.balance)}` };
      return row(a.id, plain(a), a.type === 'CREDIT' ? [['ignore', 'Deixar de fora'], ['new', 'Acompanhar como cartão novo'], ...s.cards.map(c => ['card:' + c.id, 'Cartão: ' + c.name + (c.holder === 'pj' ? ' (empresa)' : '')])]
        : [['ignore', 'Deixar de fora'], ['new', 'É só minha: criar no app'], ['new:conj', 'É conjunta: contar só a minha parte'], ['new:outro', 'É de outra pessoa: não somar'], ...s.accounts.filter(c => !c.potOf).map(c => ['account:' + c.id, `Conta: ${c.name}${c.holder === 'pj' ? ' (empresa)' : ''} (${U.brl(c.balance)})`])], v, p.fixed ? fixedWhy : '', p.fixed, o); };
    const iRow = v => { const p = invPlan[v.id], g = p.fixed ? { sel: p.v, why: fixedWhy, warn: true } : IL[v.id] && p.v === IL[v.id] ? { sel: p.v, why: '' } : { ...guessInv(v, s, new Set()), sel: p.v }; const zero = !(v.balance > 0);
      return row('inv:' + v.id, (v.name || v.subtype || 'Investimento') + (v.code && v.code !== v.name ? ` (${v.code})` : ''), [['ignore', 'Deixar de fora'], ['new', 'Adicionar como investimento novo'], ...s.investments.map(x => ['inv:' + x.id, `${x.name}${x.ticker ? ' (' + x.ticker + ')' : ''} — ${U.brl(invValue(x))}`])], g.sel === 'ignore' && empty && !zero && !IL[v.id] ? 'new' : g.sel, g.why, g.warn, { idle: zero, sub: U.brl(v.balance) }); };
    const lRow = l => { const g = LL[l.id] ? { sel: LL[l.id], why: '' } : guessLoan(l, s); return row('loan:' + l.id, `${l.product || 'Empréstimo'}${l.contractLast4 ? ', final ' + l.contractLast4 : ''}`, [['ignore', 'Deixar de fora'], ...s.debts.map(x => ['debt:' + x.id, 'Dívida: ' + x.name])], g.sel, g.why, false, { sub: `Saldo devedor ${U.brl(l.outstanding)}${l.total ? ` · ${l.paid || 0} de ${l.total} parcelas pagas` : ''}` }); };
    const fold = (t, L2, open) => L2.length ? h('details', { class: 'bk-fold', ...(open ? { open: true } : {}) }, h('summary', null, t), L2) : null;
    const body = h('div', { class: 'bk' },
      h('p', null, 'O app já ligou cada item ao lugar certo. Toque em “Ver movimentos ou mudar” para reconhecer uma conta ou trocar o lugar dela.'),
      ...[...new Set([...accs, ...invs, ...loans].map(x => x.institution))].map(n => { const A2 = accs.filter(a => a.institution === n), use = A2.filter(a => !idle(a) || (L[a.id] && L[a.id] !== 'ignore') || accPlan[a.id].fixed), off = A2.filter(a => !use.includes(a)), I2 = invs.filter(v => v.institution === n), bad = I2.filter(v => invPlan[v.id].fixed), good = I2.filter(v => !bad.includes(v)), LN = loans.filter(l => l.institution === n);
        return h('section', { class: 'bk-bank' }, h('h4', null, n), use.map(aRow), bad.map(iRow), fold(`${good.length} investimento(s), ${U.brl(U.sum(good, v => v.balance || 0))}`, good.map(iRow), first && good.length <= 3), fold(`${LN.length} empréstimo(s)`, LN.map(lRow), first), fold(`Sem uso: ${off.map(plain).join('; ')}`, off.map(aRow))); }));
    const ok = await UI.modal('Seus bancos no app', body, [{ label: 'Cancelar', value: false }, { label: 'Está certo', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return false;
    const dest = Object.values(sel).filter(v => v && v !== 'ignore' && !/^new/.test(v)), twice = dest.filter((v, i) => dest.indexOf(v) !== i);
    if (twice.length) { const names = [...new Set(twice)].map(v => { const [k, id] = v.split(':'); const x = (k === 'card' ? s.cards : k === 'account' ? s.accounts : k === 'inv' ? s.investments : s.debts).find(y => y.id === id); return x ? x.name : v; });
      if (!(await UI.confirmBox(`Estes itens do app foram escolhidos para mais de um item do banco: ${names.join(', ')}. A cada busca, um sobrescreveria o valor do outro. Volte e, em um deles, escolha acompanhar como novo ou deixar de fora.`, { ok: 'Salvar mesmo assim', cancel: 'Voltar e corrigir' }))) return link(d, onlyNew); }
    MF.app.mutate('Bancos: vínculos salvos', st => {
      st.bank = st.bank || {}; st.bank.links = st.bank.links || {}; st.bank.invLinks = st.bank.invLinks || {}; st.bank.loanLinks = st.bank.loanLinks || {};
      for (const a of accs) { let v = sel[a.id];
        if (v === 'new' && a.type === 'CREDIT') { const id = U.uid(); st.cards.push(newCard(a, id)); v = 'card:' + id; }
        if (/^new/.test(v) && a.type !== 'CREDIT') { const id = U.uid(); st.accounts.push(newAcc(a, id, v.slice(4), st.accounts)); v = 'account:' + id; }
        st.bank.links[a.id] = v; }
      for (const x of invs) { let v = sel['inv:' + x.id];
        if (v === 'new') { const id = U.uid(); st.investments.push(newInv(x, id)); v = 'inv:' + id; }
        st.bank.invLinks[x.id] = v; }
      for (const l of loans) st.bank.loanLinks[l.id] = sel['loan:' + l.id];
    });
    await MF.dups.review({ only: ['investments', 'accounts', 'cards'], quiet: true }); // pega cópias criadas sem querer
    return true;
  }

  /* ----------------------- atualização automática ----------------------- */
  /** Aplica o que é "foto do momento" (saldos, valores, faturas fechadas, saldo de empréstimo). Devolve um resumo. */
  /** Saldo e aplicação automática com o mesmo valor: é o mesmo dinheiro mostrado duas vezes pelo banco. Não precisa perguntar. */
  const sameAuto = (x, bal) => { if (x.autoMode || !U.isNum(x.autoInv) || !U.isNum(bal) || x.autoInv <= 0.005 || Math.abs(x.autoInv - bal) > 0.01) return false; x.autoMode = 'inclui'; x.autoBy = 'app'; return true; };
  function applySnapshot(d) {
    const L = cfg().links || {}, IL = cfg().invLinks || {}, LL = cfg().loanLinks || {}; const sum = { accounts: 0, cards: 0, invest: 0, loans: 0 };
    MF.app.mutate('Bancos: saldos e valores atualizados', st => {
      for (const a of allAccounts(d)) {
        const v = L[a.id] || ''; const when = (a.updatedAt || d.fetchedAt || '').slice(0, 10) || today();
        if (v.startsWith('account:') && Object.values(L).filter(x => x === v).length > 1) continue; // mesma conta do app para 2+ contas do banco: não sobrescreve um saldo com o outro
        if (v.startsWith('account:') && U.isNum(a.balance)) { const x = st.accounts.find(z => z.id === v.slice(8)); if (x) { const av = a.bank && U.isNum(a.bank.autoInvested) ? a.bank.autoInvested : null; if (av !== null) x.autoInv = av; sameAuto(x, a.balance); x.balance = U.r2(a.balance + (x.autoMode === 'soma' && av ? av : 0)); x.balanceDate = when; x.prov = 'banco'; sum.accounts++; } }
        if (v.startsWith('card:') && Object.values(L).filter(x => x === v).length > 1) continue; // mesmo cartão do app para 2+ cartões do banco: não mistura faturas (a Qualidade dos dados avisa)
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
        entries: i.ok ? [...(i.accounts || []).map(a => ({ kind: a.type === 'CREDIT' ? 'card' : 'account', id: a.id, ...(idle(a) ? { idle: true } : {}), ...(isSav(a) ? { sav: true } : {}), n: (a.transactions || []).length, name: label({ ...a, institution: i.institution }), plain: plain({ ...a, institution: i.institution }), value: a.type === 'CREDIT' ? null : a.balance })),
          ...(i.investments || []).map(v => ({ kind: 'inv', id: v.id, name: v.name || v.subtype || 'Investimento', value: v.balance })),
          ...(i.loans || []).map(l => ({ kind: 'loan', id: l.id, name: l.product || 'Empréstimo', value: l.outstanding, noInstallments: !l.total }))] : [] }));
    }, { noUndo: true, auto: true });
    return sum;
  }

  /** O saldo do banco já inclui o que está na aplicação automática? A resposta vale para as próximas buscas. */
  async function askAuto(id) {
    const a = S().accounts.find(x => x.id === id); if (!a) return; const sum = U.r2((a.balance || 0) + a.autoInv);
    const v = await UI.modal('Dinheiro aplicado automaticamente', h('div', null, h('p', null, `Em ${a.name}, o banco informou saldo de ${U.brl(a.balance)} e mais ${U.brl(a.autoInv)} na aplicação automática.`), h('p', null, 'Abra o aplicativo do banco. Quanto você tem disponível para usar agora?')), [{ label: `${U.brl(a.balance)} (já inclui)`, value: 'inclui' }, { label: `${U.brl(sum)} (é a soma)`, value: 'soma', cls: 'primary' }]);
    if (v !== 'inclui' && v !== 'soma') return;
    MF.app.mutate(`Aplicação automática de ${a.name}: ${v === 'soma' ? 'somada ao saldo' : 'já incluída no saldo'}`, st => { const x = st.accounts.find(y => y.id === id); x.autoMode = v; delete x.autoBy; if (v === 'soma') x.balance = sum; });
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
        const list = (a.transactions || []).filter(t => t.date && U.isNum(t.amount) && t.status !== 'PENDING').map(t => ({ date: t.date, desc: t.desc || 'Lançamento', bankCat: t.category || null, who: t.party || t.merchant || null, ...MF.smart.clues(t), self: !!t.self, fitid: 'pluggy:' + t.id, amount: t.amount !== 0 && t.type ? (t.type === 'DEBIT' ? -Math.abs(t.amount) : Math.abs(t.amount)) : t.amount }));
        const fresh = list.filter(t => !ext.has('ofx:' + t.fitid) && !near(x => x.method !== 'cartao' && MF.engine.isAuto(x.desc) === MF.engine.isAuto(t.desc) && x.dir === (t.amount < 0 ? 'saida' : 'entrada'), t.amount, t.date)); already += list.length - fresh.length; if (fresh.length) out.push({ kind: 'conta', name: (s.accounts.find(x => 'account:' + x.id === v) || {}).name || label(a), list: fresh, accountId: (L[a.id] || '').startsWith('account:') ? L[a.id].slice(8) : null });
      }
      if (v.startsWith('card:')) {
        const cardId = v.slice(5); const bills = new Map((a.bills || []).map(b => [b.id, b]));
        const groups = new Map();
        for (const t of a.transactions || []) {
          if (!t.date || !U.isNum(t.amount) || t.status === 'PENDING') continue;
          const b = t.card && t.card.billId ? bills.get(t.card.billId) : null; const key = b ? b.id : 'aberta';
          const amount = t.type === 'CREDIT' ? -Math.abs(t.amount) : Math.abs(t.amount);
          const it = { date: (t.card && t.card.purchaseDate) || t.date, desc: t.desc || 'Compra', catHint: MF.importer.guessCategory(t.desc || '') === 'compras' ? MF.smart.catFor(t.category) : null, amount, k: t.card && t.card.k, N: t.card && t.card.N, extId: 'pluggy:' + t.id };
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
      const bad = (d.items || []).filter(i => !i.ok), auto = cfg().autoImport !== false; let notes = [];
      if (!Object.keys(cfg().links || {}).length || (manual && !auto)) { const ok = await link(d, true); if (ok === false && manual) return; }
      if (auto) notes = await autoLinks(d);
      const sum = applySnapshot(d);
      if (auto) { const R = await MF.smart.importAll(d); MF.saldos.record(d); MF.saldos.settleNow(); MF.app.render(); if (bad.length) notes.push(`${bad.map(i => i.institution || i.label || 'Um banco').join(', ')}: não respondeu agora. Tento de novo na próxima busca.`); return await MF.smart.report(R, notes, manual); }
      const n = pending(d).reduce((a, g) => a + (g.list ? g.list.length : g.p.items.length), 0);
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
      h('p', null, list.length ? 'Bancos conectados ao Lobeira (os dados vêm uma vez por dia):' : 'Nenhum banco conectado ainda.'),
      list.length ? UI.table({ rows: list.map(i => ({ ...i, st: statusText(i), kind: i.business ? 'Empresa (PJ)' : 'Pessoa física', exp: i.consentExpiresAt ? U.fmtDate(i.consentExpiresAt.slice(0, 10)) : '—' })), search: false, compact: true,
        columns: [{ key: 'institution', label: 'Banco' }, { key: 'kind', label: 'Titular' }, { key: 'st', label: 'Situação' }, { key: 'exp', label: 'Autorização até' }],
        actions: r => r.source === 'app' ? UI.btn('Remover', e => { const x = e && e.currentTarget && e.currentTarget.closest('.overlay'); const c = x && x.querySelector('header button'); if (c) c.click(); remove(r); }, 'sm ghost danger', 'trash') : h('small', { class: 'muted' }, 'cadastrado no servidor') }) : null,
      h('p', { class: 'muted' }, 'A autorização do Open Finance vale 12 meses. Perto do fim, renove no Meu Pluggy — o app avisa.'));
    const r = await UI.modal('Bancos conectados', body, [{ label: 'Fechar', value: false }, { label: 'Adicionar banco', value: 'add', cls: 'primary' }], { wide: true });
    if (r === 'add') return addWizard();
  }
  async function remove(r) {
    if (!(await UI.confirmBox(`Remover a conexão "${r.institution}" do Lobeira? Os dados já trazidos continuam no app; só param de vir novos. (A autorização no banco continua no Meu Pluggy — revogue por lá se quiser.)`, { ok: 'Remover', danger: true }))) return manage();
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
        step(3, 'Libere a conexão para o Lobeira', h('p', null, 'Aba "Passaporte" → role até o fim → "Gerenciar credenciais". Em "Conexões na API", marque o banco novo (conexões novas não entram sozinhas) e toque em "Copiar" ao lado do itemId dele.')),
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
  const staleInvoices = (s = S()) => (s.cardInvoices || []).filter(v => v.prov === 'banco' && v.status === 'aberta' && !(U.isNum(v.amount) && Math.abs(v.amount) < 0.005) && v.dueDate && v.dueDate < U.addDays(today(), -10));
  /** only: id de uma fatura (sem ele, todas). */
  async function closeStale(only) {
    const l = staleInvoices().filter(v => !only || v.id === only); if (!l.length) return;
    if (!(await UI.confirmBox(`Marcar ${l.length} fatura(s) antiga(s) do banco como pagas? Elas já venceram e o app passa a usar só os lançamentos daqueles meses. Dá para desfazer.`, { ok: 'Marcar como pagas' }))) return;
    const ids = new Set(l.map(v => v.id));
    MF.app.mutate(`Faturas antigas do banco marcadas como pagas (${l.length})`, st => { for (const v of st.cardInvoices) if (ids.has(v.id)) v.status = 'paga'; });
  }
  return { resolve, openItems, sameAuto, autoLinks, plain, askAuto, ownOn, connectWizard, disconnectOwn, manage, addWizard, pickId, staleInvoices, closeStale, syncNow, paintBtn, start, link: () => last ? link(last, false) : fetchData().then(d => link(d, false)), review: () => review(), lastData: () => last, pending, applySnapshot, fetchData };
})();
