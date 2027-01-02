/* =====================================================================
 * CONTAS DA EMPRESA (PJ) — assistente guiado.
 * O Meu Pluggy só traz contas do CPF; as da empresa entram por extrato
 * (planilha CSV/Excel, OFX ou PDF lido pela IA). O assistente cria a conta
 * já como "Empresa (PJ)", explica onde baixar o extrato em cada banco e
 * abre a importação já ligada a essa conta.
 * ===================================================================== */
MF.pj = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI;
  const S = () => MF.session.state;
  const BANKS = {
    mercadopago: { name: 'Mercado Pago', how: ['Abra o aplicativo do Mercado Pago (não o do Mercado Livre: lá o extrato não oferece planilha) e entre na conta da empresa. No computador, use o site mercadopago.com.br.', 'Na área do saldo, toque em "Ir ao extrato". Na tela "Saldos e Extratos", toque em "Consultar transações".', 'Toque nos três pontos no canto de cima e escolha "Gerar extrato da conta".', 'Toque em "Gerar novo extrato", escolha o período (ex.: o mês passado) e o formato .csv ou PDF. Toque em "Gerar" e baixe o arquivo.', 'Volte aqui e escolha o arquivo. O PDF também é lido no próprio aparelho, sem custo: o app confere o saldo e avisa se faltar algum lançamento.'] },
    pagbank: { name: 'PagBank', how: ['No app ou no site do PagBank, entre na conta da empresa.', 'Abra "Extrato da conta", escolha o período e exporte/salve.', 'Se houver planilha (CSV/Excel) ou OFX, prefira; o PDF também serve se a leitura por IA do seu servidor estiver ligada.', 'Volte aqui e escolha o arquivo.'] },
    outro: { name: '', how: ['No aplicativo ou site do banco, abra o extrato da conta.', 'Procure "Exportar" e escolha OFX (às vezes aparece como "Money" ou "Quicken"); planilha CSV/Excel também serve.', 'Volte aqui e escolha o arquivo.'] }
  };
  const which = a => { const n = U.norm((a && a.name) || ''); return /mercado ?pago/.test(n) ? 'mercadopago' : /pag ?bank|pagseguro/.test(n) ? 'pagbank' : (a && a.pjBank) || 'outro'; };
  const bankName = a => (a.pjBank && a.pjBank !== 'outro' && BANKS[a.pjBank] ? BANKS[a.pjBank].name : null) || (MF.statements && MF.statements.bankOf(a.name)) || null;
  const mainAcc = s => s.accounts.filter(a => a.holder === 'pj' && !a.potOf);
  /** Outras contas da empresa que podem ser a mesma (mesmo banco) e contas que já não existem. Serve para não importar o mesmo extrato de novo. */
  function siblings(st, accId, bank) {
    const A = st.accounts.find(a => a.id === accId), pj = A ? A.holder === 'pj' : !!bank; if (!pj || (A && A.otherAcc)) return new Set(); const b = A ? bankName(A) : bank, ids = new Set(st.accounts.map(a => a.id));
    return new Set([...mainAcc(st).filter(a => a.id !== accId && !a.otherAcc && b && bankName(a) === b).map(a => a.id), ...st.transactions.map(t => t.accountId).filter(id => id && !ids.has(id))]);
  }
  /* ---------------- cofrinhos, caixinhas e reservas dentro da conta ---------------- */
  const potFor = (s, id) => s.accounts.find(a => a.potOf === id) || null;
  function setPot(st, accId, value) {
    const a = st.accounts.find(x => x.id === accId); if (!a) return; let p = potFor(st, accId);
    if (!p) { p = { id: U.uid(), name: `Cofrinhos · ${a.name}`, kind: a.kind || 'conta', potOf: accId }; st.accounts.splice(st.accounts.indexOf(a) + 1, 0, p); }
    p.holder = a.holder || 'pf'; if (U.isNum(a.myPct)) p.myPct = a.myPct; p.balance = U.r2(value); p.balanceDate = U.today();
  }
  /* Destinos: para que é o dinheiro dos cofrinhos. parts = [{ id, name, v, rule? }]; o que sobra do total fica "sem destino". O total nunca muda por causa dos destinos. */
  const partsOf = p => (p && p.parts) || [], partSum = L => U.r2(U.sum(L, x => x.v || 0)), signed = t => t.dir === 'saida' ? t.amount : -t.amount;
  const isPotTx = t => !t.planned && t.method !== 'cartao' && t.kind === 'transferencia' && (MF.importer.isPotMove(t.desc) || t.origin === 'cofre');
  /** Para qual destino vai um dinheiro guardado: o nome escrito no extrato, o recebimento dividido de mesmo valor ou o destino padrão. */
  function potDest(st, p, t) {
    const L = partsOf(p); if (!L.length) return null; const w = U.norm(t.desc || '').split(/[^a-z0-9]+/), byName = L.filter(x => { const k = U.norm(x.name).split(/[^a-z0-9]+/).filter(y => y.length > 3); return k.length && k.every(y => w.includes(y)); }); if (byName.length === 1) return byName[0].id;
    if (t.dir === 'saida') { const avg = E.medFeeAvgPct ? E.medFeeAvgPct(st) : 0, hit = new Set(); for (const e of st.medEntries) { if (e.status !== 'recebido' || !e.split || e.split.hold !== 'comum' || e.date > t.date || U.daysBetween(e.date, t.date) > 10) continue; const x = L.find(y => y.rule && y.rule === e.split.id); if (!x) continue; const N = E.entryNet(st, e, avg); if ([N.partners, N.full, e.gross].some(v => v > 0 && Math.abs(v - t.amount) <= Math.max(0.05, t.amount * 0.002))) hit.add(x.id); } if (hit.size === 1) return [...hit][0]; }
    return L.some(x => x.id === p.defPart) ? p.defPart : null;
  }
  const addPart = (L, id, v) => { const x = L.find(y => y.id === id); if (x) x.v = U.r2((x.v || 0) + v); };
  /** Tipos de recebimento divididos e divisões em comum, para sugerir como destino (ex.: venda de um serviço em sociedade). */
  /** Nomes dos cofrinhos que aparecem no extrato: "Dinheiro reservado Viagem" → Viagem. */
  const potNames = L => { const m = new Map(); for (const t of L) { const x = /dinheiro (?:reservado|retirado|guardado)\s*[·:-]?\s*(.{3,40})$/i.exec(String(t.desc || '').trim()), n = x && x[1].trim(); if (n && !/^(cofrinho|caixinha|reserva)s?$/i.test(n) && !m.has(U.norm(n))) m.set(U.norm(n), n); } return [...m.values()].slice(0, 6); };
  function potIdeas(s, mv = []) {
    const B = new Map(E.ledger(s).pots.map(x => [x.id, x.bal])), R = E.splitsOf(s).filter(r => r.hold === 'comum'), T = E.workOf(s).types.filter(t => t.split && R.some(r => r.id === t.split));
    return [...R.map(r => { const t = T.filter(x => x.split === r.id); return { name: t.length === 1 ? t[0].name : r.name, rule: r.id, bal: B.get(r.id) || 0 }; }), ...potNames(mv).map(name => ({ name })), { name: 'Impostos' }, { name: 'Minha reserva' }];
  }
  async function askPot(a) {
    const s0 = S(), p = potFor(s0, a.id), D = { v: p ? p.balance : null, parts: U.clone(partsOf(p)), def: (p && p.defPart) || '', tags: new Map() }, was = p ? p.balance : null;
    const from = U.addDays(U.today(), -365), mv = s0.transactions.filter(t => t.accountId === a.id && isPotTx(t) && t.date >= from).sort((x, y) => x.date < y.date ? 1 : -1), dest = t => D.tags.has(t.id) ? D.tags.get(t.id) : t.potPart || '';
    const el = h('div', { class: 'pot' }), left = h('div', { class: 'pot-left' }), inp = new Map();
    const paint = () => { const r = U.r2((D.v || 0) - partSum(D.parts)), bad = D.parts.some(x => x.v < -0.004); left.replaceChildren(h('span', null, r < -0.004 ? 'Os destinos passam do total em' : 'Sem destino'), h('b', { class: r < -0.004 ? 'neg' : '' }, U.brl(Math.abs(r)))); left.classList.toggle('warn-t', r < -0.004 || bad); };
    const draw = () => {
      const L = E.ledger(S()).pots, ideas = potIdeas(S(), mv).filter(i => !D.parts.some(x => (i.rule && x.rule === i.rule) || U.norm(x.name) === U.norm(i.name))), opts = [['', 'Sem destino'], ...D.parts.map(x => [x.id, x.name || 'Destino sem nome'])];
      const add = i => { const free = Math.max(0, U.r2((D.v || 0) - partSum(D.parts))); D.parts.push({ id: U.uid(), name: i.name, v: i.rule && i.bal > 0 ? U.r2(Math.min(i.bal, free)) : 0, ...(i.rule ? { rule: i.rule } : {}) }); if (D.parts.length === 1) D.def = D.parts[0].id; draw(); };
      el.replaceChildren(...[
        h('label', { class: 'fld' }, h('span', null, 'Total guardado hoje (R$)'), UI.input('money', D.v, v => { D.v = v; paint(); }, { label: 'Total guardado hoje' }), h('small', null, 'Some todos os cofrinhos, caixinhas ou reservas que aparecem no aplicativo do banco. Esse dinheiro fica fora do saldo do extrato.')),
        h('h4', null, 'Para que é esse dinheiro'), h('p', { class: 'muted' }, 'Separe o total por origem ou finalidade. É só um controle: não muda saldo nem renda.'),
        D.parts.length ? h('ul', { class: 'pot-l' }, D.parts.map((x, i) => { const g = x.rule && L.find(y => y.id === x.rule); return h('li', null, h('div', { class: 'pot-r' }, UI.input('text', x.name, v => { x.name = U.clean(v || '', 50).trim(); }, { label: 'Nome do destino', placeholder: 'ex.: Venda de equipamentos' }), UI.input('money', x.v, v => { x.v = v || 0; paint(); }, { label: `Valor de ${x.name || 'destino'}` }), UI.iconBtn('trash', `Tirar ${x.name || 'destino'}`, () => { D.parts.splice(i, 1); for (const t of mv) if (dest(t) === x.id) D.tags.set(t.id, ''); if (D.def === x.id) D.def = ''; draw(); }, 'del')),
          g && g.bal > 0.004 ? h('small', { class: 'muted' }, `Pelas suas divisões, ${U.brl(g.bal)} são de outras pessoas. ${x.v + 0.004 < g.bal ? `Aqui faltam ${U.brl(g.bal - x.v)} para cobrir essa parte.` : x.v - g.bal > 0.004 ? `O restante, ${U.brl(x.v - g.bal)}, é seu.` : 'O valor separado cobre essa parte.'}`) : null); })) : null, left,
        h('div', { class: 'btns' }, ...ideas.map(i => UI.btn(i.name, () => add(i), 'sm', 'plus')), UI.btn('Outro destino', () => add({ name: '' }), 'sm ghost', 'plus')),
        D.parts.length ? h('label', { class: 'fld' }, h('span', null, 'Dinheiro novo guardado entra em'), UI.input('select', D.def, v => { D.def = v; }, { options: opts, label: 'Destino padrão' }), h('small', null, 'Vale para os próximos extratos. Se algum for diferente, mude só ele na lista abaixo.')) : null,
        D.parts.length ? h('div', null, h('h4', null, 'Dinheiro guardado e retirado'), mv.length ? h('p', { class: 'muted' }, 'Ao mudar o destino, o valor passa de um lugar para o outro.') : h('p', { class: 'muted' }, 'Quando um extrato novo trouxer dinheiro guardado ou retirado, ele aparece aqui.'),
          mv.length ? h('ul', { class: 'pot-m' }, mv.slice(0, 60).map(t => h('li', null, h('div', null, h('b', null, `${t.dir === 'saida' ? 'Guardou' : 'Retirou'} ${U.brl(t.amount)}`), h('small', { class: 'muted' }, `${U.fmtDate(t.date)}: ${U.clean(t.desc, 60)}`)), UI.input('select', dest(t), v => { addPart(D.parts, dest(t), -signed(t)); addPart(D.parts, v, signed(t)); D.tags.set(t.id, v); draw(); }, { options: opts, label: `Destino de ${U.brl(t.amount)}` })))) : null) : null].filter(Boolean)); paint(); };
    draw();
    const r = await UI.modal(`Cofrinhos de ${a.name}`, el, [{ label: 'Cancelar', value: null }, { label: 'Salvar', cls: 'primary', value: true, validate: () => { if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); if (!U.isNum(D.v)) { UI.toast('Digite o total guardado hoje. Se não houver nada, digite 0.', 'info'); return false; } if (D.parts.some(x => !x.name)) { UI.toast('Dê um nome para cada destino.', 'info'); return false; } if (partSum(D.parts) > D.v + 0.004 || D.parts.some(x => x.v < -0.004)) { UI.toast(D.parts.some(x => x.v < -0.004) ? 'Um destino ficou negativo. Ajuste o valor dele.' : 'Os destinos passam do total. Ajuste os valores.', 'info'); return false; } return true; } }]);
    if (!r) return;
    MF.app.mutate(`Cofrinhos de ${a.name}: ${U.brl(D.v)}`, st => { const old = potFor(st, a.id), day = old && old.balance === D.v ? old.balanceDate : null; setPot(st, a.id, D.v); const q = potFor(st, a.id); if (day) q.balanceDate = day;
      if (D.parts.length) { q.parts = D.parts; if (D.def) q.defPart = D.def; else delete q.defPart; } else { delete q.parts; delete q.defPart; } const live = new Set(D.parts.map(x => x.id));
      for (const t of st.transactions) if (D.tags.has(t.id)) { if (D.tags.get(t.id)) t.potPart = D.tags.get(t.id); else delete t.potPart; } for (const t of st.transactions) if (t.potPart && t.accountId === a.id && !live.has(t.potPart)) delete t.potPart; });
    UI.toast(`Cofrinhos de ${a.name}: ${U.brl(D.v)}.`, 'ok');
  }
  /** Extrato novo com dinheiro guardado ou retirado depois do último valor informado: ajusta o total e o destino. */
  function movePots(st, accId, rows) {
    const p = potFor(st, accId); if (!p) return; const L = rows.filter(r => r.date > (p.balanceDate || '') && r.kind === 'transferencia' && MF.importer.isPotMove(r.desc)); if (!L.length) return;
    p.balance = Math.max(0, U.r2(p.balance + U.sum(L, signed))); p.balanceDate = L.map(r => r.date).sort().pop();
    if (!partsOf(p).length) return;
    for (const r of L) { const id = potDest(st, p, r); if (!id) continue; const x = p.parts.find(y => y.id === id), v = Math.max(-x.v, signed(r)); x.v = U.r2(x.v + v); const t = r.extId && st.transactions.find(y => y.extId === r.extId && y.accountId === accId); if (t) t.potPart = id; }
    for (const x of p.parts) { const over = U.r2(partSum(p.parts) - p.balance); if (over <= 0.004) break; if (x.id === p.defPart || p.parts.length === 1) x.v = Math.max(0, U.r2(x.v - over)); }
  }
  /** O que já foi trazido de cada conta da empresa: responde "os dados entraram?". */
  function status(s, a) {
    const T = s.transactions.filter(t => t.accountId === a.id && !t.planned), d = T.map(t => t.date).sort(), ids = new Set(T.map(t => t.importId)), imp = (s.imports || []).filter(x => ids.has(x.id)).pop();
    return { n: T.length, from: d[0], to: d[d.length - 1], at: imp ? imp.at : null, pot: potFor(s, a.id) };
  }
  /** Contas que não chegam pelo banco conectado: as da empresa e as pessoais. */
  const byHand = s => { const on = MF.statements.linked(s); return s.accounts.filter(a => !a.potOf && a.holder !== 'outro' && !on.has(a.id) && (a.holder === 'pj' || !/corretora|carteira|dinheiro/.test(a.kind || ''))); };
  const showTx = a => { const T = S().transactions.filter(t => t.accountId === a.id && !t.planned).sort((x, y) => x.date < y.date ? 1 : -1); return UI.modal(`Lançamentos de ${a.name} (${T.length})`, h('div', null, UI.table({ rows: T, compact: true, stack: true, search: true, columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Descrição' }, { key: 'amount', label: 'Valor', type: 'money', get: t => t.dir === 'saida' ? -t.amount : t.amount }, { key: 'kind', label: 'O que é', fmt: t => (MF.importer.natRow(a.holder === 'pj', t).find(k => k[0] === MF.importer.kindVal(t)) || ['', t.kind])[1] }] })), [{ label: 'Fechar', value: true, cls: 'primary' }], { wide: true }); };
  function list(s) {
    const L = byHand(s); if (!L.length) return null;
    return h('div', { class: 'pj-list' }, h('b', null, 'Contas que entram por extrato ou print'), L.map(a => { const x = status(s, a);
      return h('div', { class: 'pj-row', 'data-acc': a.id }, h('div', null, h('span', null, `${x.n ? '✓' : '⚠'} ${a.name} — `, x.n ? `${x.n} lançamento(s), de ${U.fmtDate(x.from)} a ${U.fmtDate(x.to)}` : h('b', { class: 'warn-t' }, 'conta criada, mas nenhum extrato foi importado ainda')),
        h('small', { class: 'muted d-block' }, [(() => { const C = MF.same.coverOf(s, new Set([a.id])), g = C.slice(1).map((p, i) => [C[i].to, p.from]).filter(([x1, y1]) => U.daysBetween(x1, y1) > 5).pop(); return g ? `pode faltar o extrato de ${U.fmtDate(U.addDays(g[0], 1))} a ${U.fmtDate(U.addDays(g[1], -1))}` : null; })(), `Saldo ${U.brl(a.balance)}${a.balanceDate ? ' em ' + U.fmtDate(a.balanceDate) : ''}`, x.pot ? `cofrinhos ${U.brl(x.pot.balance)}` : null, x.at ? `última importação em ${new Date(x.at).toLocaleString('pt-BR')}` : null].filter(Boolean).join(' · '))),
        h('div', { class: 'btns' }, UI.btn('Importar extrato', () => importGuide(a), 'sm', 'upload'), x.n ? UI.btn('Ver lançamentos', () => showTx(a), 'sm ghost', 'eye') : null, a.holder === 'pj' ? UI.btn('Cofrinhos', () => askPot(a), 'sm ghost') : null)); }));
  }
  /** Tela "como baixar o extrato" com o botão que já abre a importação ligada à conta. */
  function importGuide(acc) {
    const b = BANKS[which(acc)];
    const pick = UI.btn('Escolher arquivo ou prints', e => { const x = e && e.currentTarget && e.currentTarget.closest('.overlay'); const c = x && x.querySelector('header button'); if (c) c.click(); MF.statements.pick(acc.id); }, 'primary', 'upload');
    return UI.modal(`Extrato de ${acc.name}`, h('div', null,
      h('div', { class: 'btns' }, pick),
      h('p', null, 'O que já está no app é reconhecido e não entra de novo. Antes de gravar, você vê só o que é novo.'),
      h('details', null, h('summary', null, 'Como tirar o print'), h('ul', { class: 'plain' }, ['Abra o extrato no aplicativo do banco e role até ver os lançamentos novos.', 'Nenhum valor pode ficar atrás de um botão flutuante: role mais um pouco se precisar.', 'Se não couber em uma tela, tire vários prints e escolha todos de uma vez.'].map(t => h('li', null, t)))),
      h('details', null, h('summary', null, 'Como baixar o extrato completo'), h('ol', { class: 'wiz' }, b.how.map(t => h('li', { class: 'wiz-step' }, h('span', null, t))))),
      acc.holder === 'pj' ? h('p', { class: 'muted' }, 'Os lançamentos ficam ligados à empresa, sem somar nos seus gastos pessoais.') : null),
      [{ label: 'Fechar', value: false }], { wide: true });
  }
  /** "Empresa A Ltda; Empresa B" → lista sem repetidos. */
  const splitNames = v => [...new Set(String(v || '').split(/[;\n]+/).map(x => U.clean(x.trim(), 80)).filter(Boolean))].slice(0, 10);
  /** Assistente: banco → nome e saldo → criar a conta como PJ → como trazer o extrato. */
  async function wizard() {
    let bank = 'mercadopago';
    const nameIn = h('input', { class: 'inp', type: 'text', 'aria-label': 'Nome da conta', value: 'Mercado Pago PJ', maxlength: '60' });
    const balIn = h('input', { class: 'inp', type: 'text', inputmode: 'decimal', 'aria-label': 'Saldo atual', placeholder: 'ex.: 1.250,00 (pode deixar em branco)' });
    const potIn = h('input', { class: 'inp', type: 'text', inputmode: 'decimal', 'aria-label': 'Guardado em cofrinhos', placeholder: 'ex.: 500,00 (se não usa, deixe em branco)' });
    const compIn = h('input', { class: 'inp', type: 'text', 'aria-label': 'Nome da empresa no extrato', placeholder: 'ex.: Exemplo Serviços Ltda', value: (S().profile.companies || []).join('; '), maxlength: '300' });
    const choice = h('div', { class: 'pick-seg' }, Object.entries({ mercadopago: 'Mercado Pago', pagbank: 'PagBank', outro: 'Outro banco' }).map(([k, label]) => h('button', { type: 'button', class: 'pick-b' + (k === bank ? ' on' : ''), 'data-k': k, on: { click: e => { bank = k; e.currentTarget.parentNode.querySelectorAll('.pick-b').forEach(b => b.classList.toggle('on', b.dataset.k === k)); nameIn.value = k === 'outro' ? '' : BANKS[k].name + ' PJ'; if (k === 'outro') nameIn.focus(); } } }, label)));
    const body = h('div', null,
      h('p', null, 'Contas da empresa (CNPJ) não vêm pelo Meu Pluggy — ele só traz contas do seu CPF. Elas entram por extrato, que você baixa no banco e importa aqui (leva 1 minuto por mês).'),
      h('label', { class: 'fld' }, h('span', null, 'Banco da empresa'), choice),
      h('label', { class: 'fld' }, h('span', null, 'Nome da conta no app'), nameIn),
      h('label', { class: 'fld' }, h('span', null, 'Nome da empresa, como aparece no Pix (opcional)'), compIn, h('small', { class: 'muted' }, 'Pode ser bem diferente do seu nome. Com ele, o dinheiro que a empresa passa para você é reconhecido como lucro. Mais de uma: separe com ponto e vírgula.')),
      h('label', { class: 'fld' }, h('span', null, 'Saldo atual (opcional)'), balIn),
      h('label', { class: 'fld' }, h('span', null, 'Guardado em cofrinhos (opcional)'), potIn, h('small', { class: 'muted' }, 'O extrato do banco não inclui esse dinheiro no saldo.')),
      h('p', { class: 'muted' }, 'O dinheiro da empresa fica à parte dos seus totais pessoais (dá para somar em Patrimônio → Empresa (PJ)).'));
    const ok = await UI.modal('Adicionar conta da empresa (PJ)', body, [{ label: 'Cancelar', value: false }, { label: 'Criar a conta', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return;
    const name = nameIn.value.trim() || (BANKS[bank].name ? BANKS[bank].name + ' PJ' : 'Conta da empresa'); const bal = U.parseNum(balIn.value), pot = U.parseNum(potIn.value);
    const same = mainAcc(S()).filter(a => bank === 'outro' ? U.norm(a.name) === U.norm(name) : which(a) === bank); let other = false;
    if (same.length) {
      const r = await UI.modal('Você já tem esta conta', h('div', null, h('p', null, `"${same[0].name}" já está no app${status(S(), same[0]).n ? `, com ${status(S(), same[0]).n} lançamento(s)` : ''}.`), h('p', { class: 'muted' }, 'Para trazer lançamentos novos, use a conta que já existe. Criar outra repetiria os recebimentos.')), [{ label: 'Cancelar', value: false }, { label: 'É outra conta', value: 'new' }, { label: 'Usar a que já existe', value: 'use', cls: 'primary' }]);
      if (!r) return; other = r === 'new';
      if (r === 'use') { const a0 = same[0]; MF.app.mutate(`Conta da empresa: ${a0.name}`, st => { st.profile.companies = splitNames(compIn.value); const a = st.accounts.find(x => x.id === a0.id); if (U.isNum(bal)) { a.balance = bal; a.balanceDate = U.today(); } if (U.isNum(pot)) setPot(st, a.id, pot); }); return importGuide(S().accounts.find(a => a.id === a0.id)); }
    }
    const id = U.uid();
    MF.app.mutate(`Conta da empresa criada: ${name}`, st => { st.profile.companies = splitNames(compIn.value); st.accounts.push({ id, name, kind: 'conta', holder: 'pj', pjBank: bank, balance: U.isNum(bal) ? bal : 0, ...(U.isNum(bal) ? { balanceDate: U.today() } : {}), ...(other ? { otherAcc: true } : {}) }); if (U.isNum(pot)) setPot(st, id, pot); });
    const acc = S().accounts.find(a => a.id === id); if (acc) return importGuide(acc);
  }
  /** Contas com o mesmo nome: quase sempre a mesma, criada duas vezes. keep = a ligada ao banco ou a que tem mais lançamentos. */
  function sameName(s) {
    const link = new Set(Object.values((s.bank || {}).links || {})), n = a => s.transactions.filter(t => t.accountId === a.id).length, by = new Map(); for (const a of s.accounts) if (!a.potOf && a.holder !== 'outro' && !a.otherAcc) { const k = U.norm(a.name).trim(); if (!by.has(k)) by.set(k, []); by.get(k).push({ a, n: n(a), on: link.has('account:' + a.id) }); }
    return [...by.values()].filter(L => L.length > 1 && L.filter(x => x.on).length < 2).map(L => { L.sort((x, y) => (y.on - x.on) || (y.n - x.n) || ((y.a.balance || 0) !== 0) - ((x.a.balance || 0) !== 0)); return { keep: L[0], drop: L[1] }; });
  }
  /** De onde veio o saldo de uma conta. sure = há um extrato ou o banco por trás do número. */
  function balSource(x) {
    const a = x.a, d = String(a.balanceDate || a.stmtUntil || '').slice(0, 10); if (x.on) return { sure: true, d: '9999', t: 'saldo informado pelo banco conectado' };
    if (a.stmtUntil && a.prov === 'doc') return { sure: true, d, t: `saldo do extrato até ${U.fmtDate(d)}` }; if (a.prov === 'doc' && d) return { sure: true, d, t: `saldo do documento de ${U.fmtDate(d)}` };
    return { sure: false, d, t: d && (a.balance || 0) !== 0 ? `saldo anotado em ${U.fmtDate(d)}, sem extrato que confirme` : 'nenhum extrato confirma este saldo' };
  }
  async function joinSame(g) {
    const X = [g.keep, g.drop].map(x => ({ ...x, src: balSource(x) })), line = x => h('li', null, h('b', null, U.brl(x.a.balance)), `: ${x.src.t}. ${x.n ? `${x.n} lançamento(s)` : 'Nenhum lançamento'}, ${x.a.holder === 'pj' ? 'conta da empresa' : x.a.holder === 'conj' ? 'conta conjunta' : 'conta pessoal'}.`);
    const best = X.filter(x => x.src.sure).sort((a, b) => a.src.d < b.src.d ? 1 : -1)[0] || null, vals = g.keep.on ? [X[0]] : X.filter((x, i) => X.findIndex(y => (y.a.balance || 0) === (x.a.balance || 0)) === i), top = best || (vals.length === 1 ? vals[0] : null);
    const order = vals.slice().sort((a, b) => ((a.a.balance || 0) === (top && (top.a.balance || 0))) - ((b.a.balance || 0) === (top && (top.a.balance || 0))));
    const v = await UI.modal(`Juntar as contas "${g.keep.a.name}"`, h('div', null, h('p', null, 'Estas duas contas têm o mesmo nome:'), h('ul', { class: 'plain' }, X.map(line)), h('p', null, 'Ao juntar, os lançamentos das duas ficam numa conta só. ' + (vals.length === 1 ? 'Dá para desfazer.' : best ? `O saldo recomendado é ${U.brl(best.a.balance)}, porque tem ${best.on ? 'o banco' : 'um extrato'} que confirma.` : 'Nenhum dos dois saldos tem extrato que confirme. Veja no aplicativo do banco qual é o certo hoje.'))), [{ label: 'Cancelar', value: null }, ...order.map(x => ({ label: vals.length > 1 ? `Juntar com saldo de ${U.brl(x.a.balance)}` : 'Juntar', value: { x }, cls: top && (x.a.balance || 0) === (top.a.balance || 0) ? 'primary' : '' }))]);
    if (!v) return; const from = best && (best.a.balance || 0) === (v.x.a.balance || 0) ? best.a : v.x.a; await MF.session.snapshot('Antes de juntar contas com o mesmo nome');
    MF.app.mutate(`Contas juntadas: ${g.keep.a.name}`, st => { const get = { balance: from.balance || 0, balanceDate: from.balanceDate, prov: from.prov }; MF.dups.merge(st, 'accounts', g.keep.a.id, g.drop.a.id); const k = st.accounts.find(x => x.id === g.keep.a.id); if (!k) return; for (const [f, y] of Object.entries(get)) if (y !== undefined) k[f] = y; else delete k[f]; if (/\bpj\b/i.test(k.name)) k.holder = 'pj'; const p = potFor(st, k.id); if (p) p.holder = k.holder || 'pf'; }); UI.toast('Contas juntadas. Se algo saiu errado, toque em Desfazer.', 'ok', 8000);
  }
  /** Cópia vazia de uma conta (mesmo nome e titular, sem lançamento, cofrinho, banco nem extrato), quando a outra tem extrato que confirma o saldo: junta sozinho.
   *  Guarda uma cópia antes, avisa e dá para desfazer; se a pessoa desfizer ou já tiver dito "está certo assim", não junta de novo. */
  async function joinCopies() {
    let n = 0; for (let i = 0; i < 10 && S(); i++) {
      const s = S(), done = s.meta.joinDone || {}, ok = s.meta.checksOk || {}, id = g => [g.keep.a.id, g.drop.a.id].sort().join('+');
      const g = sameName(s).find(g => !done[id(g)] && !ok['samename:' + id(g)] && (g.keep.a.holder || 'pf') === (g.drop.a.holder || 'pf') && g.keep.n > 0 && balSource(g.keep).sure && g.drop.n === 0 && !g.drop.on && !balSource(g.drop).sure && g.drop.a.prov !== 'banco' && !potFor(s, g.drop.a.id)); if (!g) break;
      const gone = g.drop.a.balance || 0, bal = g.keep.a.balance || 0, k = id(g), name = g.keep.a.name; await MF.session.snapshot('Antes de juntar a cópia de uma conta'); if (!S()) return n;
      MF.app.mutate('Contas: marca de conferência', st => { st.meta.joinDone = { ...(st.meta.joinDone || {}), [k]: 1 }; }, { auto: true, noAudit: true, noUndo: true, noRender: true });
      MF.app.mutate(`Cópia vazia da conta ${name} juntada à original (saldo de ${U.brl(gone)} sem extrato retirado)`, st => { const a = st.accounts.find(x => x.id === g.keep.a.id), had = { balance: a.balance, balanceDate: a.balanceDate, prov: a.prov }; MF.dups.merge(st, 'accounts', g.keep.a.id, g.drop.a.id); for (const [f, v] of Object.entries(had)) if (v !== undefined) a[f] = v; else delete a[f]; }, { auto: true }); n++;
      UI.toast(`Havia duas contas "${name}". Juntei a cópia vazia à original, que tem o extrato. Saldo: ${U.brl(bal)}${Math.abs(gone) > 0.004 ? ` (os ${U.brl(gone)} da cópia não tinham extrato)` : ''}. Dá para desfazer.`, 'ok', 14000);
    }
    return n;
  }
  /** Contas da empresa sem extrato nos últimos 35 dias (para a Qualidade dos dados). */
  const stale = (s = S()) => s.accounts.filter(a => a.holder === 'pj' && !a.potOf && !a.stmtUntil && !s.transactions.some(t => t.accountId === a.id && U.daysBetween(t.date, U.today()) <= 35) && !sameName(s).some(g => g.drop.a.id === a.id));
  return { isPotTx, bankName, siblings, sameName, joinCopies, balSource, joinSame, potDest, partsOf, potFor, setPot, askPot, movePots, status, list, showTx, wizard, splitNames, importGuide, stale, which };
})();
