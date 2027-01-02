/* =====================================================================
 * APARELHOS COM ACESSO + CÓDIGO DO AUTHENTICATOR NO DIA A DIA
 * • Lista os aparelhos autorizados no servidor, com o último acesso, e remove.
 * • Opcional: pedir o código do Authenticator também para abrir o app.
 *   É uma barreira do app: quem abre o cofre continua sendo a senha.
 * ===================================================================== */
MF.devices = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h, btn } = UI;
  const S = () => MF.session.state;
  const DAY = 864e5, OFFLINE_DAYS = 7;
  const OPTS = [['0', 'Não pedir (só em aparelho novo)'], ['sempre', 'Sempre que a senha for pedida'], ['7', 'A cada 7 dias'], ['30', 'A cada 30 dias']];
  const guess = () => { const ua = navigator.userAgent || ''; return /iPhone/.test(ua) ? 'iPhone' : (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) ? 'iPad' : /Android/.test(ua) ? 'Celular Android' : /Windows/.test(ua) ? 'Computador Windows' : /Macintosh/.test(ua) ? 'Mac' : 'Computador'; };
  const codeInput = () => h('input', { class: 'inp code-inp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]*', 'aria-label': 'Código de 6 dígitos', placeholder: '000000' });
  const verify = code => MF.server.req('/v1/account/verify', { method: 'POST', body: { code } });
  const stamp = () => MF.app.mutate('Código do Authenticator conferido', x => { x.settings.server = { ...x.settings.server, codeAt: new Date().toISOString() }; }, { volatile: true, noAudit: true, noUndo: true, noRender: true });
  async function ask(title, text) {
    const i = codeInput(); const ok = await UI.modal(title, h('div', null, h('p', null, text), h('label', { class: 'fld' }, h('span', null, 'Código de 6 dígitos do Authenticator'), i)), [{ label: 'Cancelar', value: false }, { label: 'Confirmar', value: true, cls: 'primary' }]);
    return ok ? i.value.replace(/\D/g, '') : null;
  }
  const since = () => { const t = Date.parse(((S().settings.server || {}).codeAt) || ''); return Number.isFinite(t) ? Date.now() - t : Infinity; };

  /** O código é devido agora? byPassword: a pessoa acabou de digitar a senha (e não "manter conectado"). */
  function codeDue(byPassword) {
    const s = S(); if (!s || !MF.server.paired()) return false; const v = String(s.settings.codeEvery || '0');
    if (v === 'sempre') return !!byPassword; const d = Number(v); return d > 0 && since() > d * DAY;
  }
  /** Tela do código, depois da senha e antes de mostrar qualquer dado. */
  function gate(shell, { ok, cancel }) {
    const i = codeInput(), err = h('div', { class: 'auth-err', role: 'alert' }), extra = h('div'), go = h('button', { class: 'btn primary block', type: 'submit' }, 'Continuar');
    const f = h('form', { class: 'auth-form' }, h('h2', null, 'Código do Authenticator'), h('p', { class: 'muted' }, 'A senha conferiu. Agora digite o código de 6 dígitos que aparece na linha Lobeira do app Authenticator.'),
      h('label', { class: 'fld' }, h('span', null, 'Código de 6 dígitos'), i), err, go, extra, h('button', { type: 'button', class: 'linkish', on: { click: cancel } }, '← Voltar e bloquear'));
    i.addEventListener('input', () => { if (i.value.replace(/\D/g, '').length === 6 && !go.disabled) f.requestSubmit(); });
    f.addEventListener('submit', async e => {
      e.preventDefault(); const c = i.value.replace(/\D/g, ''); if (c.length !== 6) { err.textContent = 'O código tem 6 dígitos.'; return; }
      go.disabled = true; err.textContent = '';
      try { await verify(c); stamp(); return ok(); }
      catch (x) {
        i.value = ''; go.disabled = false; i.focus();
        if (x.status === 401) err.textContent = 'Este aparelho foi removido da sua conta. Use outro aparelho autorizado.';
        else if (x.status === 400) { MF.app.mutate('Código no dia a dia desligado: a conta não está mais ativa', s => { s.settings.codeEvery = '0'; }, { noRender: true }); return ok(); }
        else if (x.status && x.status !== 404 && x.status < 500) err.textContent = x.message;
        else { // sem internet ou servidor fora do ar: não prende a pessoa fora dos próprios dados
          const left = OFFLINE_DAYS - since() / DAY; err.textContent = 'Não consegui falar com o servidor para conferir o código.';
          UI.put(UI.clear(extra), left > 0 ? [h('button', { type: 'button', class: 'btn block', on: { click: ok } }, 'Abrir sem conferir'), h('small', { class: 'muted d-block' }, `Permitido porque um código foi conferido neste aparelho há menos de ${OFFLINE_DAYS} dias.`)]
            : [h('p', { class: 'muted' }, `Faz mais de ${OFFLINE_DAYS} dias que nenhum código é conferido aqui: conecte à internet e tente de novo. Se o servidor não voltar, você ainda pode guardar seus dados:`), h('button', { type: 'button', class: 'btn block', on: { click: () => MF.app.exportBackup() } }, 'Baixar backup criptografado')]);
        }
      }
    });
    shell(f); i.focus();
  }
  async function setEvery(v) {
    const cur = String(S().settings.codeEvery || '0'); if (v === cur) return;
    try {
      const st = await MF.server.account.status();
      if (!st.enabled) { await UI.alertBox('Ative primeiro o Authenticator', 'Em "Conta e acesso com Authenticator", toque em "Ativar entrada com Authenticator". Depois volte aqui.'); return MF.app.render(); }
      const c = await ask('Confirme com o código', v === '0' ? 'Para deixar de pedir o código no dia a dia, digite o código atual.' : 'Digite o código atual para confirmar que o seu Authenticator está funcionando.'); if (!c) return MF.app.render();
      await verify(c);
    } catch (e) {
      if (e.status || v !== '0') { await UI.alertBox('Não foi possível mudar', e.status === 404 ? 'O servidor ainda não tem essa função: atualize-o (sudo mfin-atualizar no terminal do Lightsail).' : e.message); return MF.app.render(); }
      if (!(await UI.confirmBox('O servidor não respondeu, então não dá para conferir o código. Desligar mesmo assim?', { ok: 'Desligar' }))) return MF.app.render();
    }
    MF.app.mutate(v === '0' ? 'Segurança: código do Authenticator só em aparelho novo' : 'Segurança: código do Authenticator no dia a dia', x => { x.settings.codeEvery = v; x.settings.server = { ...x.settings.server, codeAt: new Date().toISOString() }; });
    UI.toast(v === '0' ? 'O código volta a ser pedido só em aparelho novo.' : 'Pronto. Vale para todos os seus aparelhos.', 'ok', 6000);
  }

  const ago = iso => { if (!iso) return 'nunca'; const m = Math.floor((Date.now() - Date.parse(iso)) / 6e4); return m < 2 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} dia(s)`; };
  async function removeOne(d) {
    if (!(await UI.confirmBox(`Remover o acesso de "${d.name}"? Ele para de receber dados novos na hora e só volta a entrar com usuário, senha e código. O que já está nele continua criptografado com a sua senha.`, { ok: 'Remover', danger: true }))) return;
    let code; const st = await MF.server.account.status().catch(() => ({})); if (st.enabled) { code = await ask('Confirme com o código', `Para remover "${d.name}", digite o código do Authenticator.`); if (!code) return; }
    try { await MF.server.req('/v1/devices/remove', { method: 'POST', body: { id: d.id, code } }); UI.toast(`"${d.name}" foi removido.`, 'ok'); MF.app.render(); } catch (e) { UI.alertBox('Não foi possível remover', e.message); }
  }
  async function rename(d) {
    const v = await UI.form('Nome deste aparelho', [{ key: 'name', label: 'Nome', required: true, full: true }], { name: /^(Computador|aparelho|Celular)$/.test(d.name) ? guess() : d.name }); if (!v) return;
    try { const r = await MF.server.req('/v1/devices/name', { method: 'POST', body: { name: v.name } }); MF.app.mutate('Nome deste aparelho', x => { x.settings.server.deviceName = r.name; }, { volatile: true }); } catch (e) { UI.alertBox('Não foi possível mudar o nome', e.message); }
  }
  function card(s = S()) {
    if (!MF.server.paired()) return null;
    const box = h('div', null, h('p', { class: 'muted' }, 'Consultando o servidor…'));
    MF.server.req('/v1/devices').then(r => { const l = [...r.devices].sort((a, b) => (b.current - a.current) || String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')));
      UI.put(UI.clear(box), h('ul', { class: 'dev-list' }, l.map(d => h('li', null, h('div', null, h('b', null, d.name), d.current ? UI.badge('este aparelho') : null, h('small', { class: 'muted d-block' }, `último acesso: ${ago(d.lastSeen)}${d.createdAt ? ' · autorizado em ' + new Date(d.createdAt).toLocaleDateString('pt-BR') : ''}`)),
        d.current ? btn('Mudar nome', () => rename(d), 'sm ghost', 'edit') : btn('Remover', () => removeOne(d), 'sm ghost danger', 'trash')))),
        l.length > 1 ? h('small', { class: 'muted' }, 'Não reconhece algum, ou perdeu um aparelho? Remova-o e depois troque a senha.') : null); })
      .catch(e => UI.put(UI.clear(box), h('p', { class: 'muted' }, e.status === 404 ? 'O servidor ainda não tem essa função: atualize-o (sudo mfin-atualizar no terminal do Lightsail).' : e.status === 401 ? 'Este aparelho não tem mais acesso ao servidor. Toque em "Desparear este aparelho" e entre de novo com a sua conta.' : 'Não foi possível consultar o servidor: ' + e.message)));
    return UI.card('Aparelhos com acesso', [box,
      h('label', { class: 'fld' }, h('span', null, 'Pedir o código do Authenticator também para abrir o app'), UI.input('select', String(s.settings.codeEvery || '0'), setEvery, { options: OPTS }),
        h('small', null, 'Vale para todos os aparelhos e precisa de internet. É uma barreira a mais do app; quem criptografa os dados continua sendo a senha.'))], { icon: 'lock', anchor: 'aparelhos' });
  }
  /** Tira o acesso deste aparelho também no servidor (melhor esforço). */
  async function forgetThis() { try { const r = await MF.server.req('/v1/devices', { timeoutMs: 8000 }); const me = r.devices.find(d => d.current); if (me) await MF.server.req('/v1/devices/remove', { method: 'POST', body: { id: me.id }, timeoutMs: 8000 }); return true; } catch (e) { return false; } }
  return { ask, card, gate, codeDue, forgetThis, guess, setEvery };
})();
