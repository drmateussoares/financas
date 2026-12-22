/* =====================================================================
 * SAÚDE DOS DADOS — o app se confere sozinho e explica em linguagem simples.
 * • Cada ponto diz o que aconteceu, por que importa e traz o botão que resolve.
 * • "Está certo assim": o app lembra e não pergunta de novo — a menos que a
 *   situação mude (a chave inclui os itens e valores envolvidos).
 * • Conferência banco × app: o que cada banco informou e onde isso está no app.
 * ===================================================================== */
MF.checks = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, E = MF.engine, { h } = UI;
  const S = () => MF.session.state;
  const DAY = 864e5;
  const ageDays = iso => iso ? Math.floor((Date.now() - new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso)) / DAY) : null;
  const fp = (...parts) => parts.map(p => typeof p === 'number' ? U.r2(p) : String(p ?? '')).join('|'); // impressão digital da situação

  /** Aparelho que ficou no GitHub depois que outro aparelho passou para o servidor: só leitura. */
  function readOnly(s = S()) {
    if (!s) return false; const sv = s.settings.server || {}, sy = s.settings.sync || {};
    return !!(s.meta && s.meta.movedToServerAt) && !(sv.token && sy.enabled && sy.provider === 'server');
  }

  /** Banco × app: para cada banco, o que ele informou e se está ligado a algo no app. */
  function bankRecon(s = S()) {
    const b = s.bank || {}, L = b.links || {}, IL = b.invLinks || {}, LL = b.loanLinks || {};
    const target = (e) => { const v = e.kind === 'inv' ? IL[e.id] : e.kind === 'loan' ? LL[e.id] : L[e.id]; return v && v !== 'ignore' ? v : null; };
    return (b.lastItems || []).filter(i => i.ok && (i.entries || []).length).map(i => {
      const rows = i.entries.map(e => ({ ...e, link: target(e) }));
      const vals = rows.filter(e => U.isNum(e.value) && e.kind !== 'loan');
      const linked = U.sum(vals.filter(e => e.link), e => e.value), loose = vals.filter(e => !e.link && Math.abs(e.value) >= 1);
      return { institution: i.institution, at: i.lastUpdatedAt, total: U.sum(vals, e => e.value), linked, loose, rows };
    });
  }

  /** Investimentos e contas que NÃO recebem atualização de banco nenhum (valor digitado). */
  function manualItems(s = S()) {
    const b = s.bank || {}, linkedInv = new Set(Object.values(b.invLinks || {}).filter(v => v && v.startsWith('inv:')).map(v => v.slice(4)));
    const linkedAcc = new Set(Object.values(b.links || {}).filter(v => v && v.startsWith('account:')).map(v => v.slice(8)));
    const inv = s.investments.filter(i => i.cls !== 'proventos' && !linkedInv.has(i.id) && !(i.ticker && /brapi|B3/.test(i.priceSource || '')) && E.invValue(i) > 0);
    const acc = s.accounts.filter(a => !linkedAcc.has(a.id) && U.isNum(a.balance) && a.balance !== 0);
    return { inv, acc };
  }

  /** Lista de pontos para conferir. level: 'alta' (mexe nos números) ou 'media'. */
  /** O que fazer quando um banco para de chegar, conforme o motivo que a Pluggy deu. */
  function connHelp(i) {
    const B = i.institution, when = s => `${s} Depois, toque em "Buscar agora" em Configurações → Bancos.`;
    if (i.errorCode === 'not_shared' || i.errorCode === 'not_found') return when(`As suas chaves funcionam, mas a Pluggy não liberou ${B} para elas. No Meu Pluggy (passport.pluggy.ai) → aba "Passaporte" → "Gerenciar credenciais" → "Conexões na API", marque ${B}. Se você reconectou ${B} na Carteira, ele pode ter ganhado um código novo: copie o código e adicione em "Bancos conectados" (e remova o antigo).`);
    if (i.errorCode === 'auth') return when('As chaves do Meu Pluggy foram recusadas: o Client Secret foi trocado ou revogado. No Meu Pluggy, gere um novo secret e cole em Configurações → Bancos → "Conectar Meu Pluggy".');
    if (i.status === 'LOGIN_ERROR') return when(`O banco pediu nova autorização. No Meu Pluggy → aba "Carteira", reconecte ${B} (a autorização é feita no app do banco).`);
    return when((i.error || 'O banco não respondeu.') + ' Os dados desse banco pararam de chegar. Se continuar, confira ' + B + ' no Meu Pluggy (aba "Carteira").');
  }
  function run(s = S()) {
    if (!s) return [];
    const out = [], ok = (s.meta && s.meta.checksOk) || {};
    const add = f => { if (ok[f.id] === f.key) return; out.push(f); };
    const bankOn = !!((s.settings.server || {}).token && s.bank && s.bank.lastSyncAt);

    if (readOnly(s)) add({ id: 'device', key: fp(s.meta.movedToServerAt), level: 'alta', title: 'Este aparelho está desatualizado', text: 'Seus outros aparelhos já sincronizam pelo servidor. Enquanto este não passar para o servidor, ele fica só para leitura (para não criar dados conflitantes).', fix: ['Passar para o servidor', () => MF.app.go('config')], noOk: true });

    { const b = s.bank || {}, names = []; // o mesmo item do app recebendo dados de 2+ itens do banco (vínculos antigos)
      for (const map of [b.links || {}, b.invLinks || {}]) { const c = {}; for (const v of Object.values(map)) if (v && v !== 'ignore') c[v] = (c[v] || 0) + 1;
        for (const [v, n] of Object.entries(c)) if (n > 1) { const [k, id] = v.split(':'); const x = (k === 'card' ? s.cards : k === 'account' ? s.accounts : k === 'inv' ? s.investments : []).find(y => y.id === id); names.push(x ? x.name : v); } }
      if (names.length) add({ id: 'links-dup', key: fp(...names), level: 'alta', title: `${names.length} item(ns) do app recebem dados de mais de um item do banco`, text: `${names.join(', ')}. Um sobrescreveria o outro — por isso o app parou de atualizar esses itens até você corrigir. Abra os vínculos: o app já sugere o destino certo para cada um.`, fix: ['Vincular de novo', () => MF.bank.link()], noOk: true }); }
    const dups = MF.dups ? MF.dups.scan(s) : [];
    if (dups.length) add({ id: 'dups', key: fp(...dups.map(d => d.keep.id + '>' + d.drop.id)), level: dups.some(d => d.sure) ? 'alta' : 'media', title: `${dups.length} possível(is) item(ns) repetido(s)`, text: 'Itens repetidos contam o mesmo dinheiro duas vezes (patrimônio, gastos ou dívidas). Confira lado a lado e junte só o que for de fato repetido.', fix: ['Conferir repetidos', () => MF.dups.review()] });

    if (bankOn) for (const r of bankRecon(s)) if (r.loose.length) add({ id: 'bank-loose:' + r.institution, key: fp(...r.loose.map(e => e.id + ':' + e.value)), level: 'alta', title: `${r.institution} informa ${r.loose.length} item(ns) que não estão no app`, text: `${r.loose.slice(0, 4).map(e => `${e.name} (${U.brl(e.value)})`).join(', ')}${r.loose.length > 4 ? '…' : ''}. Se você ainda tem isso, ligue ao item certo do app (ou crie um novo); se já vendeu/encerrou, marque "Está certo assim".`, fix: ['Vincular', () => MF.bank.link()] });

    if (bankOn) { const m = manualItems(s), old = [...m.inv.map(i => ({ n: i.name, d: i.priceDate || i.valueDate || null, v: E.invValue(i) })), ...m.acc.map(a => ({ n: a.name, d: a.balanceDate || null, v: a.balance }))].filter(x => x.d === null || ageDays(x.d) > 30);
      if (old.length) add({ id: 'manual', key: fp(...old.map(x => x.n + ':' + x.v)), level: 'media', title: `${old.length} valor(es) digitado(s) que nenhum banco atualiza`, text: `${old.slice(0, 5).map(x => `${x.n} (${x.d ? 'há ' + ageDays(x.d) + ' dias' : 'sem data'})`).join(', ')}${old.length > 5 ? '…' : ''}. Alguns títulos (ex.: um segundo Tesouro do mesmo tipo) não vêm pelo Open Finance: atualize o valor de vez em quando.`, fix: ['Abrir Investimentos', () => MF.app.go('investimentos')] }); }

    const noAvg = s.investments.filter(i => i.ticker && U.isNum(i.qty) && i.qty > 0 && !(U.isNum(i.avgPrice) && i.avgPrice > 0));
    if (noAvg.length) add({ id: 'avg', key: fp(...noAvg.map(i => i.id)), level: 'media', title: `${noAvg.length} ação(ões)/fundo(s) sem preço médio`, text: `${noAvg.map(i => i.ticker).join(', ')}: sem o preço médio o app não calcula seu ganho ou perda. Ele aparece na sua corretora (tela do ativo → "Preço médio").`, fix: ['Abrir Investimentos', () => MF.app.go('investimentos')] });

    const qtyOff = s.investments.filter(i => i.ticker && U.isNum(i.qty) && U.isNum(i.price) && U.isNum(i.value) && i.value > 0 && Math.abs(i.qty * i.price - i.value) / i.value > 0.03);
    if (qtyOff.length) add({ id: 'qty', key: fp(...qtyOff.map(i => i.id + ':' + i.qty)), level: 'media', title: `Quantidade × cotação não bate em ${qtyOff.length} ativo(s)`, text: `${qtyOff.map(i => `${i.ticker}: ${U.numMax(i.qty, 4)} × ${U.brl(i.price)} = ${U.brl(i.qty * i.price)}, mas o valor é ${U.brl(i.value)}`).join('; ')}. Confira a quantidade na corretora — na próxima cotação o app recalcula com ela.`, fix: ['Abrir Investimentos', () => MF.app.go('investimentos')] });

    for (const a of (MF.pj ? MF.pj.stale(s) : [])) add({ id: 'pj:' + a.id, key: fp(U.ymNow()), level: 'media', title: `${a.name}: sem extrato importado neste mês`, text: 'Contas da empresa não vêm pelo Meu Pluggy. Baixe o extrato no banco e importe — leva 1 minuto e mantém o caixa da empresa em dia.', fix: ['Importar extrato', () => MF.pj.importGuide(a)] });
    const inv = MF.bank && MF.bank.staleInvoices ? MF.bank.staleInvoices(s) : [];
    if (inv.length) add({ id: 'invoices', key: fp(...inv.map(v => v.id)), level: 'alta', title: `${inv.length} fatura(s) antiga(s) ainda "aberta(s)"`, text: 'Faturas já vencidas marcadas como abertas pesam no Mês a mês como se ainda fossem ser pagas. Se já foram pagas, marque como pagas.', fix: ['Marcar como pagas', () => MF.bank.closeStale()] });

    for (const i of ((s.bank || {}).lastItems || [])) {
      const left = i.consentExpiresAt ? Math.ceil((new Date(i.consentExpiresAt) - Date.now()) / DAY) : null;
      if (!i.ok || i.status === 'LOGIN_ERROR') add({ id: 'conn:' + i.institution, key: fp(i.error || i.status), level: 'alta', title: `${i.institution}: a conexão precisa de atenção`, text: connHelp(i), fix: ['Bancos conectados', () => MF.bank.manage()] });
      else if (left !== null && left <= 30) add({ id: 'consent:' + i.institution, key: fp(i.consentExpiresAt), level: left <= 7 ? 'alta' : 'media', title: `${i.institution}: autorização vence em ${Math.max(0, left)} dia(s)`, text: 'A autorização do Open Finance vale 12 meses. Renove no Meu Pluggy antes de vencer para os dados não pararem de chegar.', fix: ['Bancos conectados', () => MF.bank.manage()] });
    }

    const loans = ((s.bank || {}).lastItems || []).flatMap(i => (i.entries || []).filter(e => e.kind === 'loan' && e.noInstallments && U.isNum(e.value) && e.value > 0).map(e => ({ ...e, institution: i.institution })));
    if (loans.length) add({ id: 'overdraft', key: fp(...loans.map(e => e.id + ':' + U.r2(e.value))), level: 'media', title: `Uso de limite/cheque especial: ${U.brl(U.sum(loans, e => e.value))}`, text: `${loans.map(e => `${e.institution} — ${e.name}`).join(', ')}. Não é uma dívida com parcelas, mas costuma ter juros altos: vale cobrir o quanto antes.`, fix: null });
    return out.sort((a, b) => (a.level === 'alta' ? 0 : 1) - (b.level === 'alta' ? 0 : 1));
  }

  function markOk(f) { MF.app.mutate(`Saúde dos dados: "${f.title}" — está certo assim`, st => { st.meta.checksOk = { ...(st.meta.checksOk || {}), [f.id]: f.key }; }, { volatile: true }); }
  function resetOk() { MF.app.mutate('Saúde dos dados: voltar a perguntar tudo', st => { st.meta.checksOk = {}; }, { volatile: true }); }

  /** Quadro da Conferência: lista com o botão que resolve e o "Está certo assim". */
  function card(s = S()) {
    const list = run(s), dismissed = Object.keys((s.meta && s.meta.checksOk) || {}).length;
    const body = list.length ? h('ul', { class: 'chk-list' }, list.map(f => h('li', { class: 'chk-item ' + f.level },
      h('div', { class: 'chk-t' }, h('b', null, f.title), h('span', { class: 'chk-lv' }, f.level === 'alta' ? 'mexe nos números' : 'conferir')),
      h('p', null, f.text),
      h('div', { class: 'btns' }, f.fix ? UI.btn(f.fix[0], f.fix[1], 'sm primary') : null, f.noOk ? null : UI.btn('Está certo assim', () => markOk(f), 'sm ghost', 'check')))))
      : h('p', null, '✓ Tudo conferido: nenhum ponto pendente.');
    const recon = bankRecon(s);
    return UI.card('Saúde dos dados', [
      h('p', { class: 'muted' }, 'O app confere sozinho repetidos, valores desatualizados, faturas antigas e se o que cada banco informa está no app.'),
      body,
      recon.length ? UI.formula('Conferência banco × app', recon.map(r => `${r.institution}${r.at ? ` (dados de ${new Date(r.at).toLocaleDateString('pt-BR')})` : ''}: o banco informa ${U.brl(r.total)}; ${U.brl(r.linked)} estão ligados a itens do app${r.loose.length ? `; ${U.brl(U.sum(r.loose, e => e.value))} não estão (${r.loose.map(e => e.name).join(', ')})` : ' — tudo bate'}.`)) : null,
      dismissed ? h('div', { class: 'btns' }, UI.btn(`Voltar a perguntar ${dismissed} ponto(s) marcados como "certo assim"`, resetOk, 'sm ghost', 'undo')) : null], { icon: 'check', cls: 'saude' });
  }
  return { run, card, readOnly, bankRecon, manualItems, markOk };
})();
