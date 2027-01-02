/* =====================================================================
 * PRIVACIDADE E ACESSOS
 * • Onde ficam os dados, quem recebe o quê e por quanto tempo.
 * • Acessos recentes ao servidor, com aviso quando algo foge do normal.
 * • Exclusão definitiva da conta: servidor, cópia no GitHub e aparelho.
 * ===================================================================== */
MF.privacidade = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h, btn } = UI, S = () => MF.session.state, SEEN = 'mf:acessos-vistos';
  let found = null; // { fails, devs, at } do que ainda não foi visto neste aparelho
  const K = { login: e => [`"${e.name || 'Aparelho'}" entrou com usuário, senha e código`, 1], pair: e => [`"${e.name || 'Aparelho'}" foi autorizado com o código de instalação`, 1], 'login-fail': e => [e.n === 1 ? 'Uma tentativa de entrada recusada' : `${e.n} tentativas de entrada recusadas`, 2], 'pair-fail': e => [e.n === 1 ? 'Um código de instalação errado' : `${e.n} códigos de instalação errados`, 2], 'code-fail': e => [e.n === 1 ? 'Um código do Authenticator errado' : `${e.n} códigos do Authenticator errados`, 2], 'device-removed': e => [`"${e.name || 'Aparelho'}" perdeu o acesso`, 0], 'account-on': () => ['Entrada com Authenticator ativada', 0], 'account-off': () => ['Entrada com Authenticator desativada', 1], 'account-redo': () => ['Senha ou Authenticator da conta trocados', 1] };
  const when = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const seen = () => { try { return localStorage.getItem(SEEN) || ''; } catch (e) { return ''; } }, setSeen = v => { try { localStorage.setItem(SEEN, v); } catch (e) { } };
  /** O que pede atenção desde a última vez: 5 ou mais erros, ou aparelho novo/mudança na conta. */
  function odd(list, from) { const N = list.filter(e => (e.last || e.at) > from), fails = U.sum(N.filter(e => /^(login|pair)-fail$/.test(e.k)), e => e.n || 1), devs = N.filter(e => /^(login|pair|account-off|account-redo)$/.test(e.k)); return fails >= 5 || devs.length ? { fails, devs } : null; }
  /** Confere ao abrir o app, sem incomodar se o servidor não responder. */
  async function watch() {
    found = null; if (!S() || !MF.server.paired()) return;
    try { const r = await MF.server.req('/v1/events', { timeoutMs: 8000 }), L = r.events || []; if (!S()) return; if (!seen()) { setSeen(new Date().toISOString()); return; } found = odd(L, seen()); if (found && MF.app.render) MF.app.render(); } catch (e) { }
  }
  const nudge = () => found ? { k: 'acesso', t: found.devs.length ? (found.devs.length === 1 ? K[found.devs[0].k](found.devs[0])[0] : `${found.devs.length} novidades nos acessos à sua conta`) : `${found.fails} tentativas de entrada recusadas`, sub: 'Confira se foi você', act: ['Ver', () => open()] } : null;
  async function open() {
    const box = h('div', null, h('p', { class: 'muted' }, 'Consultando o servidor…')); let nav = false;
    MF.server.req('/v1/events').then(r => { setSeen(new Date().toISOString()); found = null; const L = r.events || [];
      UI.put(UI.clear(box), h('p', { class: 'muted' }, `Últimos ${r.days || 180} dias. O registro não guarda endereço de internet nem o que foi digitado.`), L.length ? h('ul', { class: 'fw-l' }, L.slice(0, 60).map(e => { const [t, lv] = (K[e.k] || (() => ['Outro acesso', 0]))(e); return h('li', { 'data-ev': e.k }, h('div', null, h('b', { class: lv === 2 ? 'neg' : '' }, t), h('small', null, when(e.last || e.at)))); })) : h('p', null, 'Nenhum acesso registrado ainda.'),
        h('p', null, h('b', null, 'Não reconhece algo? '), 'Remova o aparelho em "Aparelhos com acesso", troque a senha e refaça o Authenticator.'), btn('Ver aparelhos', () => { nav = true; box.closest('.modal').querySelector('footer button:last-child').click(); }, 'sm')); })
      .catch(e => UI.put(UI.clear(box), h('p', null, e.status === 404 ? 'O servidor ainda não tem essa função. Ele se atualiza sozinho de madrugada; volte amanhã.' : 'Não foi possível consultar o servidor: ' + e.message)));
    await UI.modal('Acessos recentes', box, [{ label: 'Fechar', value: true, cls: 'primary' }]); if (nav) MF.app.goTo('config', { anchor: 'aparelhos' }); else MF.app.render();
  }

  /* ------------------------------ exclusão ------------------------------ */
  async function erase() {
    const s = S(), srv = MF.server.paired(), sy = s.settings.sync || {}, gist = !!(sy.gistId && sy.token), where = ['os dados deste aparelho', ...(srv ? ['o cofre, as versões antigas, a conta e os acessos no servidor'] : []), ...(gist ? ['a cópia criptografada no GitHub'] : [])];
    const go = await UI.modal('Excluir conta e dados', h('div', null, h('p', null, h('b', null, 'Não há volta. '), 'Serão excluídos:'), h('ul', { class: 'plain' }, where.map(x => h('li', null, x))), h('p', null, 'O que você precisa resolver por fora:'), h('ul', { class: 'plain' }, ['Backups que você baixou: apague os arquivos.', 'Outros aparelhos: abra o app em cada um e exclua também.', 'Conexões com os bancos: encerre no Meu Pluggy ou no app de cada banco.'].map(x => h('li', null, x))), UI.note('Se pretende voltar, exporte um backup antes.', 'warn')), [{ label: 'Cancelar', value: false }, { label: 'Exportar backup', value: 'bk' }, { label: 'Continuar', value: 'go', cls: 'danger' }]);
    if (go === 'bk') { await MF.app.exportBackup(); return erase(); } if (go !== 'go') return false;
    const t = await UI.form('Confirmação final', [{ key: 'w', label: 'Digite EXCLUIR para confirmar', required: true, full: true }], {}, { submit: 'Excluir tudo' }); if (!t || String(t.w).trim().toUpperCase() !== 'EXCLUIR') { if (t) UI.toast('Nada foi excluído: a palavra não confere.', 'info'); return false; }
    const pw = await UI.askPassword('Sua senha', 'Digite a senha mestra para excluir.'); if (!pw) return false;
    try { await MF.session.verifyPassword(pw); } catch (e) { await UI.alertBox('Nada foi excluído', 'A senha não confere.'); return false; }
    // primeiro o que está longe: se falhar, nada local se perde e dá para tentar de novo
    if (srv) {
      try { let code; if ((await MF.server.account.status()).enabled) { code = await MF.devices.ask('Confirme com o código', 'Digite o código do Authenticator para excluir a conta no servidor.'); if (!code) return false; } await MF.server.req('/v1/erase', { method: 'POST', body: { confirm: 'EXCLUIR', code } }); }
      catch (e) { if (e.status !== 401) { await UI.alertBox('Nada foi excluído', e.status === 404 ? 'O servidor ainda não tem essa função. Ele se atualiza sozinho de madrugada; tente amanhã.' : e.message); return false; } if (!await UI.confirmBox('Este aparelho já não tem acesso ao servidor, então a parte do servidor não pode ser excluída por aqui. Excluir só o resto?', { danger: true, ok: 'Excluir o resto' })) return false; }
    }
    let left = ''; if (gist) { try { await MF.sync.removeRemote(sy); } catch (e) { left = ' A cópia criptografada no GitHub não pôde ser excluída: apague-a em gist.github.com.'; } }
    await MF.session.wipe(); try { Object.keys(localStorage).filter(k => k.startsWith('mf:')).forEach(k => localStorage.removeItem(k)); } catch (e) { }
    await UI.alertBox('Conta e dados excluídos', 'Este aparelho não guarda mais nada seu.' + left); location.reload(); return true;
  }

  /* ------------------------------- quadro ------------------------------- */
  const ROWS = [
    ['Este aparelho', 'Tudo o que você lança, criptografado com a sua senha.', 'Até você excluir.'],
    ['Servidor do app, em São Paulo', 'O mesmo cofre, já criptografado, para sincronizar. Nome dos aparelhos e registro de acessos. Sem a sua senha, ninguém lê o cofre.', 'Cofre e 30 versões antigas: até você excluir. Acessos: 180 dias.'],
    ['GitHub', 'Hospeda a página do app. Guarda uma cópia criptografada, se você escolheu sincronizar por lá.', 'Até você excluir.'],
    ['Pluggy, para conectar bancos', 'Saldos e lançamentos passam do banco para o aparelho, só se você conectar. O app lê e não movimenta dinheiro.', 'O servidor do app não guarda. A autorização termina quando você a encerra ou quando vence.'],
    ['Anthropic, para ler documentos', 'O PDF ou a foto que você escolher enviar para leitura por inteligência artificial. Ela pode errar: confira antes de salvar.', 'O servidor do app não guarda o arquivo.'],
    ['Cotações: brapi, CoinGecko e Banco Central', 'Só o código do ativo ou do índice consultado.', 'Nada seu é guardado pelo app nesses serviços.']];
  function card(s = S()) {
    const srv = MF.server.paired();
    return UI.card('Privacidade e seus dados', [h('p', null, 'Seus dados servem só para o app funcionar para você. Não há anúncios, venda de dados nem cookies de rastreamento.'),
      h('ul', { class: 'pv-l' }, ROWS.map(([a, b, c]) => h('li', null, h('b', null, a), h('p', null, b), h('small', null, c)))),
      h('p', { class: 'muted' }, 'Como em qualquer site, esses serviços veem o endereço de internet do aparelho que se conecta a eles.'),
      h('h3', null, 'Você pode, a qualquer momento'), h('ul', { class: 'plain' }, ['Ver e corrigir: tudo o que o app sabe aparece nas telas e pode ser editado.', 'Levar com você: exporte tabelas em CSV e um backup completo.', 'Retirar autorizações: desconecte os bancos e desligue a sincronização.', 'Excluir: apague a conta e os dados de uma vez.'].map(x => h('li', null, x))),
      h('div', { class: 'btns' }, srv ? btn('Ver acessos recentes', open, '', 'lock') : null, btn('Exportar backup', () => MF.app.exportBackup(), '', 'download'), (s.settings.server || {}).aiConsent ? btn('Retirar autorização da leitura por IA', () => { MF.app.mutate('Leitura por IA: autorização retirada', x => { delete x.settings.server.aiConsent; }, { noUndo: true }); UI.toast('Pronto. O app volta a perguntar antes do próximo envio.', 'ok'); }, 'ghost') : null, btn('Excluir conta e dados', erase, 'danger ghost', 'trash')),
      UI.formula('Programas de terceiros usados no app', ['pdf.js, da Mozilla (licença Apache 2.0): lê PDFs dentro do aparelho.', 'Fonte Spectral, da Production Type (licença SIL Open Font 1.1).', 'O restante do código é próprio. Todos os direitos reservados.'])], { icon: 'lock', anchor: 'privacidade' });
  }
  return { odd, watch, nudge, open, erase, card, _set: x => { found = x; } };
})();
