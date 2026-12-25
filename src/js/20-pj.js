/* =====================================================================
 * CONTAS DA EMPRESA (PJ) — assistente guiado.
 * O Meu Pluggy só traz contas do CPF; as da empresa entram por extrato
 * (planilha CSV/Excel, OFX ou PDF lido pela IA). O assistente cria a conta
 * já como "Empresa (PJ)", explica onde baixar o extrato em cada banco e
 * abre a importação já ligada a essa conta.
 * ===================================================================== */
MF.pj = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h } = UI;
  const S = () => MF.session.state;
  const BANKS = {
    mercadopago: { name: 'Mercado Pago', how: ['Abra o aplicativo do Mercado Pago (não o do Mercado Livre: lá o extrato não oferece planilha) e entre na conta da empresa. No computador, use o site mercadopago.com.br.', 'Na área do saldo, toque em "Ir ao extrato". Na tela "Saldos e Extratos", toque em "Consultar transações".', 'Toque nos três pontos no canto de cima e escolha "Gerar extrato da conta".', 'Toque em "Gerar novo extrato", escolha o período (ex.: o mês passado) e o formato .csv. Toque em "Gerar" e baixe o arquivo.', 'Volte aqui e escolha o arquivo no botão abaixo. Se só aparecer PDF, ele também serve: o app confere o saldo e avisa se faltar algum lançamento.'] },
    pagbank: { name: 'PagBank', how: ['No app ou no site do PagBank, entre na conta da empresa.', 'Abra "Extrato da conta", escolha o período e exporte/salve.', 'Se houver planilha (CSV/Excel) ou OFX, prefira; o PDF também serve se a leitura por IA do seu servidor estiver ligada.', 'Escolha o arquivo no botão abaixo.'] },
    outro: { name: '', how: ['No internet banking da empresa, abra o extrato da conta.', 'Procure "Exportar" e escolha OFX (às vezes aparece como "Money" ou "Quicken"); planilha CSV/Excel também serve.', 'Escolha o arquivo no botão abaixo.'] }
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
  async function askPot(a) {
    const p = potFor(S(), a.id), r = await UI.form(`Cofrinhos de ${a.name}`, [{ key: 'v', label: 'Total guardado hoje (R$)', type: 'money', required: true, full: true, help: 'Some todos os cofrinhos, caixinhas ou reservas que aparecem no aplicativo do banco. Esse dinheiro fica fora do saldo do extrato. Quando um extrato novo mostrar dinheiro guardado ou retirado, o app ajusta o total. O rendimento pode não aparecer: atualize o valor de vez em quando.' }], { v: p ? p.balance : null });
    if (!r || !U.isNum(r.v)) return; MF.app.mutate(`Cofrinhos de ${a.name}: ${U.brl(r.v)}`, st => setPot(st, a.id, r.v)); UI.toast(`Cofrinhos de ${a.name}: ${U.brl(r.v)}.`, 'ok');
  }
  /** Extrato novo com dinheiro guardado ou retirado depois do último valor informado: ajusta o total. */
  function movePots(st, accId, rows) {
    const p = potFor(st, accId); if (!p) return; const L = rows.filter(r => r.date > (p.balanceDate || '') && r.kind === 'transferencia' && MF.importer.isPotMove(r.desc)); if (!L.length) return;
    p.balance = Math.max(0, U.r2(p.balance + U.sum(L, r => r.dir === 'saida' ? r.amount : -r.amount))); p.balanceDate = L.map(r => r.date).sort().pop();
  }
  /** O que já foi trazido de cada conta da empresa: responde "os dados entraram?". */
  function status(s, a) {
    const T = s.transactions.filter(t => t.accountId === a.id && !t.planned), d = T.map(t => t.date).sort(), ids = new Set(T.map(t => t.importId)), imp = (s.imports || []).filter(x => ids.has(x.id)).pop();
    return { n: T.length, from: d[0], to: d[d.length - 1], at: imp ? imp.at : null, pot: potFor(s, a.id) };
  }
  const showTx = a => { const T = S().transactions.filter(t => t.accountId === a.id && !t.planned).sort((x, y) => x.date < y.date ? 1 : -1); return UI.modal(`Lançamentos de ${a.name} (${T.length})`, h('div', null, UI.table({ rows: T, compact: true, stack: true, search: true, columns: [{ key: 'date', label: 'Data', type: 'date' }, { key: 'desc', label: 'Descrição' }, { key: 'amount', label: 'Valor', type: 'money', get: t => t.dir === 'saida' ? -t.amount : t.amount }, { key: 'kind', label: 'O que é', fmt: t => (MF.importer.natRow(true, t).find(k => k[0] === MF.importer.kindVal(t)) || ['', t.kind])[1] }] })), [{ label: 'Fechar', value: true, cls: 'primary' }], { wide: true }); };
  function list(s) {
    const L = mainAcc(s); if (!L.length) return null;
    return h('div', { class: 'pj-list' }, h('b', null, 'Contas da empresa (entram por extrato)'), L.map(a => { const x = status(s, a);
      return h('div', { class: 'pj-row', 'data-acc': a.id }, h('div', null, h('span', null, `${x.n ? '✓' : '⚠'} ${a.name} — `, x.n ? `${x.n} lançamento(s), de ${U.fmtDate(x.from)} a ${U.fmtDate(x.to)}` : h('b', { class: 'warn-t' }, 'conta criada, mas nenhum extrato foi importado ainda')),
        h('small', { class: 'muted d-block' }, [(() => { const C = MF.same.coverOf(s, new Set([a.id])), g = C.slice(1).map((p, i) => [C[i].to, p.from]).filter(([x1, y1]) => U.daysBetween(x1, y1) > 5).pop(); return g ? `pode faltar o extrato de ${U.fmtDate(U.addDays(g[0], 1))} a ${U.fmtDate(U.addDays(g[1], -1))}` : null; })(), `Saldo ${U.brl(a.balance)}${a.balanceDate ? ' em ' + U.fmtDate(a.balanceDate) : ''}`, x.pot ? `cofrinhos ${U.brl(x.pot.balance)}` : null, x.at ? `última importação em ${new Date(x.at).toLocaleString('pt-BR')}` : null].filter(Boolean).join(' · '))),
        h('div', { class: 'btns' }, UI.btn('Importar extrato', () => importGuide(a), 'sm', 'upload'), x.n ? UI.btn('Ver lançamentos', () => showTx(a), 'sm ghost', 'eye') : null, UI.btn('Cofrinhos', () => askPot(a), 'sm ghost'))); }));
  }
  /** Tela "como baixar o extrato" com o botão que já abre a importação ligada à conta. */
  function importGuide(acc) {
    const b = BANKS[which(acc)];
    const pick = UI.btn('Escolher o arquivo do extrato', e => { const x = e && e.currentTarget && e.currentTarget.closest('.overlay'); const c = x && x.querySelector('header button'); if (c) c.click(); MF.importer.open({ accountId: acc.id }); }, 'primary', 'upload');
    return UI.modal(`Extrato de ${acc.name}`, h('div', null,
      h('ol', { class: 'wiz' }, b.how.map(t => h('li', { class: 'wiz-step' }, h('span', null, t)))),
      h('div', { class: 'btns' }, pick),
      h('p', { class: 'muted' }, 'Os lançamentos entram como "Profissional" e ligados a esta conta, sem somar nos seus gastos pessoais. Pode importar todo mês: o que já entrou não é duplicado.')),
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
  /** Contas da empresa sem extrato nos últimos 35 dias (para a Saúde dos dados). */
  const stale = (s = S()) => s.accounts.filter(a => a.holder === 'pj' && !a.potOf && !a.stmtUntil && !s.transactions.some(t => t.accountId === a.id && U.daysBetween(t.date, U.today()) <= 35));
  return { bankName, siblings, potFor, setPot, askPot, movePots, status, list, showTx, wizard, splitNames, importGuide, stale, which };
})();
