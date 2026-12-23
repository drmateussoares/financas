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
    const compIn = h('input', { class: 'inp', type: 'text', 'aria-label': 'Nome da empresa no extrato', placeholder: 'ex.: Exemplo Serviços Ltda', value: (S().profile.companies || []).join('; '), maxlength: '300' });
    const choice = h('div', { class: 'pick-seg' }, Object.entries({ mercadopago: 'Mercado Pago', pagbank: 'PagBank', outro: 'Outro banco' }).map(([k, label]) => h('button', { type: 'button', class: 'pick-b' + (k === bank ? ' on' : ''), 'data-k': k, on: { click: e => { bank = k; e.currentTarget.parentNode.querySelectorAll('.pick-b').forEach(b => b.classList.toggle('on', b.dataset.k === k)); nameIn.value = k === 'outro' ? '' : BANKS[k].name + ' PJ'; if (k === 'outro') nameIn.focus(); } } }, label)));
    const body = h('div', null,
      h('p', null, 'Contas da empresa (CNPJ) não vêm pelo Meu Pluggy — ele só traz contas do seu CPF. Elas entram por extrato, que você baixa no banco e importa aqui (leva 1 minuto por mês).'),
      h('label', { class: 'fld' }, h('span', null, 'Banco da empresa'), choice),
      h('label', { class: 'fld' }, h('span', null, 'Nome da conta no app'), nameIn),
      h('label', { class: 'fld' }, h('span', null, 'Nome da empresa, como aparece no Pix (opcional)'), compIn, h('small', { class: 'muted' }, 'Pode ser bem diferente do seu nome. Com ele, o dinheiro que a empresa passa para você é reconhecido como lucro. Mais de uma: separe com ponto e vírgula.')),
      h('label', { class: 'fld' }, h('span', null, 'Saldo atual (opcional)'), balIn),
      h('p', { class: 'muted' }, 'O dinheiro da empresa fica à parte dos seus totais pessoais (dá para somar em Patrimônio → Empresa (PJ)).'));
    const ok = await UI.modal('Adicionar conta da empresa (PJ)', body, [{ label: 'Cancelar', value: false }, { label: 'Criar a conta', value: true, cls: 'primary' }], { wide: true });
    if (!ok) return;
    const name = nameIn.value.trim() || (BANKS[bank].name ? BANKS[bank].name + ' PJ' : 'Conta da empresa'); const bal = U.parseNum(balIn.value);
    const id = U.uid();
    MF.app.mutate(`Conta da empresa criada: ${name}`, st => { st.profile.companies = splitNames(compIn.value); st.accounts.push({ id, name, kind: 'conta', holder: 'pj', pjBank: bank, balance: U.isNum(bal) ? bal : 0, ...(U.isNum(bal) ? { balanceDate: U.today() } : {}) }); });
    const acc = S().accounts.find(a => a.id === id); if (acc) return importGuide(acc);
  }
  /** Contas da empresa sem extrato nos últimos 35 dias (para a Saúde dos dados). */
  const stale = (s = S()) => s.accounts.filter(a => a.holder === 'pj' && !a.stmtUntil && !s.transactions.some(t => t.accountId === a.id && U.daysBetween(t.date, U.today()) <= 35));
  return { wizard, splitNames, importGuide, stale, which };
})();
