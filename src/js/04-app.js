/* =====================================================================
 * APP — telas de acesso, onboarding, navegação, salvamento automático,
 * desfazer, bloqueio por inatividade, backup, sincronização e atalhos.
 * ===================================================================== */
MF.views = MF.views || {};
MF.app = (() => {
  const U = MF.util, UI = MF.ui, { h, icon, btn, toast } = UI, S = MF.session;
  const root = () => document.getElementById('app');
  let route = 'painel', undo = [], saveTimer = null, syncTimer = null, lastActive = Date.now(), hiddenAt = null, idleTimer = null, saveState = 'ok', syncState = 'off';

  // [rota, nome, ícone, grupo]: agrupado pelo que a pessoa quer fazer
  const NAV = [
    ['painel', 'Painel', 'home', 'Dia a dia'], ['despesas', 'Despesas', 'expense', 'Dia a dia'], ['rendas', 'Rendas', 'income', 'Dia a dia'], ['cartoes', 'Cartões', 'card', 'Dia a dia'], ['liquidez', 'Fluxo de caixa', 'calendar', 'Dia a dia'], ['compartilhadas', 'Casal', 'users', 'Dia a dia'],
    ['investimentos', 'Investimentos', 'trend', 'Patrimônio e dívidas'], ['cripto', 'Criptomoedas', 'bitcoin', 'Patrimônio e dívidas'], ['dividas', 'Dívidas', 'bank', 'Patrimônio e dívidas'], ['patrimonio', 'Patrimônio', 'building', 'Patrimônio e dívidas'],
    ['liberdade', 'Independência financeira', 'trend', 'Planejamento'], ['metas', 'Metas', 'target', 'Planejamento'], ['mes', 'Mês a mês', 'grid', 'Planejamento'], ['projecoes', 'Projeções', 'chart', 'Planejamento'], ['simulador', 'Simulador de decisões', 'target', 'Planejamento'],
    ['conferencia', 'Conferência', 'check', 'Administração'], ['relatorios', 'Relatórios', 'file', 'Administração'], ['config', 'Configurações', 'settings', 'Administração'], ['ajuda', 'Ajuda e suporte', 'help', 'Administração'],
  ];
  /** Itens do menu com o nome de cada grupo antes do primeiro. */
  const grouped = make => NAV.flatMap((n, i) => [i === 0 || NAV[i - 1][3] !== n[3] ? h('div', { class: 'nav-g' }, n[3]) : null, make(n, i)]).filter(Boolean);
  const MOBILE_TABS = ['painel', 'mes', '__add', 'liquidez', '__more'];

  /* ----------------------------- ESTADO ------------------------------ */
  const st = () => S.state;
  /** Toda alteração passa por aqui: guarda desfazer, registra auditoria, salva e redesenha. */
  function mutate(desc, fn, opts = {}) {
    if (!S.state) return;
    // aparelho desatualizado (os outros já estão no servidor): só leitura para dados — ajustes técnicos (volatile) continuam
    if (!opts.volatile && MF.checks && MF.checks.readOnly(S.state)) { toast('Este aparelho está desatualizado e só para leitura. Passe para o servidor em Configurações → Servidor próprio → Entrar com minha conta.', 'warn', 8000); return; }
    if (!opts.noUndo) { undo.push({ desc, snap: JSON.stringify(S.state) }); if (undo.length > 30) undo.shift(); }
    fn(S.state);
    S.state.meta.updatedAt = new Date().toISOString();
    if (!opts.volatile && !opts.auto) S.state.meta.contentAt = S.state.meta.updatedAt; // mudança feita por você (não cotação automática)
    if (!opts.noAudit) { S.state.audit.push({ ts: S.state.meta.updatedAt, desc: U.clean(desc, 300), ...(opts.auto || opts.volatile ? { a: 1 } : {}) }); if (S.state.audit.length > 3000) S.state.audit.splice(0, S.state.audit.length - 3000); }
    scheduleSave();
    if (!opts.noRender) render();
  }
  function scheduleSave() {
    setSaveState('saving'); clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await S.save(); setSaveState('ok'); scheduleSync(); dailySnapshot(); }
      catch (e) { console.error(e); setSaveState('err'); toast('Erro ao salvar: ' + e.message, 'err', 6000); }
    }, 250);
  }
  async function dailySnapshot() { try { const h = await S.listSnapshots(); if (!h.length || U.ymOf(h[0].at) !== U.ymNow() || h[0].at.slice(0, 10) !== new Date().toISOString().slice(0, 10)) await S.snapshot('Cópia diária automática'); } catch (e) { } }
  async function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; await S.save(); setSaveState('ok'); } }
  function doUndo() {
    const u = undo.pop(); if (!u) { toast('Nada para desfazer.', 'info'); return; }
    const { sync, server } = S.state.settings; // a sincronização é deste aparelho e de agora: não volta no tempo (senão a nuvem reverteria o desfazer)
    S.state = JSON.parse(u.snap); S.state.settings.sync = sync; S.state.settings.server = server; S.state.meta.updatedAt = S.state.meta.contentAt = new Date().toISOString();
    S.state.audit.push({ ts: S.state.meta.updatedAt, desc: 'Desfeito: ' + u.desc });
    scheduleSave(); render(); toast('Desfeito: ' + u.desc, 'info');
  }
  function setSaveState(x) {
    saveState = x; const el = document.getElementById('save-ind'); if (!el) return;
    el.className = 'save-ind s-' + x;
    el.textContent = x === 'saving' ? 'Salvando…' : x === 'err' ? 'Erro ao salvar' : 'Salvo ✓';
    if (x === 'ok') el.title = 'Salvo e criptografado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  /* --------------------------- ATUALIZAÇÃO ------------------------------ */
  let updateInfo = null, swReg = null;
  /** Consulta version.json (sempre da rede). Retorna {build, version} se houver versão diferente da aberta. */
  async function checkUpdate(manual) {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const v = await r.json();
      updateInfo = v.build && v.build !== MF.BUILD ? v : null;
      showUpdateBtn();
      if (manual) toast(updateInfo ? `Nova versão disponível (v${v.version}).` : `Você já está na versão mais recente (v${MF.APP_VERSION}).`, updateInfo ? 'info' : 'ok');
      return updateInfo;
    } catch (e) { if (manual) toast('Não foi possível verificar agora (sem internet?).', 'err'); return null; }
  }
  function showUpdateBtn() {
    const el = document.getElementById('upd-btn'); if (el) el.style.display = updateInfo ? '' : 'none';
  }
  /** Salva tudo, atualiza o service worker e recarrega a página na versão nova. */
  async function applyUpdate() {
    toast('Atualizando…', 'info', 8000);
    try { await flushSave(); await S.snapshot('Antes de atualizar o app'); } catch (e) { }
    try { await S.remember(S.state.settings.rememberHours); } catch (e) { }
    try {
      if ('serviceWorker' in navigator) {
        const reg = swReg || await navigator.serviceWorker.getRegistration();
        if (reg) { await reg.update().catch(() => { }); }
      }
      if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
    } catch (e) { }
    S.lock();
    location.reload();  // com 'Manter conectado', volta sem pedir senha
  }

  /* ------------------------- OCULTAR VALORES ------------------------- */
  function applyHide() { let on = false; try { on = localStorage.getItem('mf:hide') === '1'; } catch (e) { } document.documentElement.classList.toggle('hide-values', on); }
  function toggleHide() { const on = !document.documentElement.classList.contains('hide-values'); try { localStorage.setItem('mf:hide', on ? '1' : '0'); } catch (e) { } applyHide(); toast(on ? 'Valores ocultos (toque no olho para mostrar).' : 'Valores visíveis.', 'info'); }

  /* ----------------------------- TEMA -------------------------------- */
  // Aparência: 'auto' (segue o aparelho), 'horario' (noturno entre night.from e night.to),
  // 'claro' (sempre diurno) ou 'escuro' (sempre noturno). A escolha é do usuário.
  const NIGHT_DEFAULT = { from: '18:00', to: '06:00' };
  const toMin = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; };
  function isNightAt(date, night) {
    const n = night || NIGHT_DEFAULT; let a = toMin(n.from), b = toMin(n.to);
    if (a == null) a = toMin(NIGHT_DEFAULT.from); if (b == null) b = toMin(NIGHT_DEFAULT.to);
    const t = date.getHours() * 60 + date.getMinutes();
    if (a === b) return false;
    return a < b ? (t >= a && t < b) : (t >= a || t < b);
  }
  function themeChoice() {
    if (S.state) return { t: S.state.settings.theme || 'auto', night: S.state.settings.themeNight || NIGHT_DEFAULT };
    let t = 'auto', night = NIGHT_DEFAULT;
    try { t = localStorage.getItem('mf:theme') || 'auto'; night = JSON.parse(localStorage.getItem('mf:themeNight') || 'null') || NIGHT_DEFAULT; } catch (e) { }
    return { t, night };
  }
  function applyTheme() {
    const { t, night } = themeChoice();
    const sysDark = !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    const dark = t === 'escuro' || (t === 'auto' && sysDark) || (t === 'horario' && isNightAt(new Date(), night));
    const changed = document.documentElement.dataset.theme !== (dark ? 'dark' : 'light');
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('mf:theme', t); localStorage.setItem('mf:themeNight', JSON.stringify(night)); } catch (e) { }
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', dark ? '#12161b' : '#f3f4f6');
    const tb = document.querySelector('[data-theme-btn]'); if (tb && changed) { tb.replaceChildren(icon(dark ? 'sun' : 'moon', 18)); }
    return dark;
  }
  setInterval(() => { if (themeChoice().t === 'horario') applyTheme(); }, 60000);
  function toggleTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    mutate('Tema alterado', s => { s.settings.theme = dark ? 'claro' : 'escuro'; }, { noAudit: true }); applyTheme();
    toast(`Modo ${dark ? 'diurno' : 'noturno'} fixado. Para voltar ao automático: Configurações → Aparência.`, 'info');
  }

  /* ------------------------- BLOQUEIO -------------------------------- */
  let rememberExp = null;  // enquanto válido, não bloqueia sozinho ("Manter conectado")
  const remembered = () => rememberExp && rememberExp > Date.now();
  function touch() { lastActive = Date.now(); }
  function startIdle() {
    clearInterval(idleTimer);
    idleTimer = setInterval(() => { const m = S.state && S.state.settings.autoLockMin; if (S.unlocked && !remembered() && m > 0 && Date.now() - lastActive > m * 60000) lockNow('Bloqueado por inatividade.', true); }, 10000);
  }
  /** auto = bloqueio automático (mantém o 'lembrar' para reabrir sem senha só se ainda válido? não: auto também exige senha). */
  async function lockNow(msg, auto) {
    closeUserMenu(false);
    if (!auto) { await S.forget(); rememberExp = null; } // primeiro esquece o "manter conectado" (recarregar logo em seguida não reabre sem senha)
    try { await flushSave(); } catch (e) { }
    clearInterval(idleTimer); S.lock(); gated = false; undo = []; UI.hideTip();
    document.querySelectorAll('.overlay').forEach(o => o.remove());
    showLogin(msg);
  }
  document.addEventListener('visibilitychange', () => {
    if (!S.unlocked) return;
    if (document.hidden) { hiddenAt = Date.now(); flushSave().catch(() => { }); }
    else if (hiddenAt) { const m = S.state.settings.lockOnHideMin; if (!remembered() && U.isNum(m) && m > 0 && Date.now() - hiddenAt >= m * 60000) lockNow('Bloqueado ao sair do app.', true); else { autoPull(); checkUpdate(false); } hiddenAt = null; }
  });
  /** Busca alterações do outro aparelho: ao voltar para o app e a cada 2 minutos (se a sincronização automática estiver ligada). */
  function autoPull() { const sy = !gated && S.unlocked && S.state && S.state.settings.sync; if (sy && sy.enabled && sy.auto && !document.hidden && !document.querySelector('.overlay')) syncNow(false); }
  setInterval(autoPull, 120000);
  setInterval(() => { if (S.unlocked && !document.hidden) checkUpdate(false); }, 10 * 60000);
  window.addEventListener('online', autoPull);
  ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(ev => window.addEventListener(ev, touch, { passive: true }));

  /* -------------------------- TELAS DE ACESSO ------------------------ */
  function authShell(...content) {
    const r = UI.clear(root()); r.className = 'auth';
    r.appendChild(h('div', { class: 'auth-card' }, h('div', { class: 'brand big' }, h('div', { class: 'logo' }, MF.brand.mark(56)), h('div', null, h('b', null, MF.brand.wordmark(30)), h('span', { class: 'brand-sub' }, 'Finanças'), h('small', null, 'Plante hoje. Viva livre.'))), ...content));
  }
  async function showLogin(msg) {
    applyTheme();
    const u = h('input', { class: 'inp', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Usuário' });
    const p = h('input', { class: 'inp', type: 'password', autocomplete: 'current-password', 'aria-label': 'Senha' });
    try { u.value = localStorage.getItem('mf:lastUser') || ''; } catch (e) { }
    const err = h('div', { class: 'auth-err', role: 'alert' }, msg || '');
    const go = h('button', { class: 'btn primary block', type: 'submit' }, icon('lock', 18), h('span', null, 'Entrar'));
    const f = h('form', { class: 'auth-form' }, h('label', { class: 'fld' }, h('span', null, 'Usuário'), u), h('label', { class: 'fld' }, h('span', null, 'Senha'), p), err, go,
      h('button', { type: 'button', class: 'linkish', on: { click: forgot } }, 'Esqueci a senha'));
    f.addEventListener('submit', async e => {
      e.preventDefault(); go.disabled = true; err.textContent = 'Derivando chave (PBKDF2, 600 mil iterações)…';
      try { await S.unlock(u.value, p.value); p.value = ''; try { localStorage.setItem('mf:lastUser', u.value.trim()); } catch (e) { } await S.remember(S.state.settings.rememberHours); enterChecked(true); }
      catch (ex) { err.textContent = ex.message; go.disabled = false; if (ex.wait) countdown(go, err, ex.wait); }
    });
    authShell(f);
    const sec = await S.getSec(); if (sec.lockUntil > Date.now()) countdown(go, err, sec.lockUntil - Date.now());
    (u.value ? p : u).focus();
  }
  function countdown(go, err, ms) {
    go.disabled = true; const end = Date.now() + ms;
    const t = setInterval(() => { const left = Math.ceil((end - Date.now()) / 1000); if (left <= 0) { clearInterval(t); go.disabled = false; err.textContent = 'Pode tentar novamente.'; } else err.textContent = `Muitas tentativas. Aguarde ${left} s.`; }, 500);
  }
  async function forgot() {
    const ok = await UI.modal('Esqueci a senha', h('div', null,
      h('p', null, 'Por segurança, não existe recuperação: seus dados são criptografados com uma chave derivada da senha e ninguém (nem este app) consegue lê-los sem ela.'),
      h('p', null, 'Se você tem um backup criptografado (ou a sincronização) com uma senha que lembra, pode apagar os dados deste aparelho e restaurar.')),
      [{ label: 'Voltar', value: false }, { label: 'Apagar este aparelho e recomeçar', value: true, cls: 'danger' }]);
    if (ok && await UI.confirmBox('Isto apaga TODOS os dados deste aparelho. Continuar?', { danger: true, ok: 'Apagar tudo' })) { await S.wipe(); onboarding(); }
  }

  /* ---------------------------- ONBOARDING --------------------------- */
  function onboarding() {
    applyTheme();
    const u = h('input', { class: 'inp', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
    const p1 = h('input', { class: 'inp', type: 'password', autocomplete: 'new-password' });
    const p2 = h('input', { class: 'inp', type: 'password', autocomplete: 'new-password' });
    const meter = h('div', { class: 'meter' }, h('i')); const mlab = h('small');
    p1.addEventListener('input', () => { const r = MF.crypto.strength(p1.value); meter.className = 'meter m' + r.score; mlab.textContent = `Força: ${r.label}${p1.value ? ` (~${r.bits} bits)` : ''}`; });
    const ack = h('input', { type: 'checkbox' });
    const err = h('div', { class: 'auth-err', role: 'alert' });
    const step1 = h('form', { class: 'auth-form' },
      h('button', { type: 'button', class: 'btn block acc-login', on: { click: accountLogin } }, icon('lock', 18), h('span', null, 'Já uso o Lobeira: entrar com minha conta')),
      h('small', { class: 'muted center d-block' }, 'Usuário, senha e o código do Authenticator — seus dados chegam atualizados.'),
      h('div', { class: 'or-sep', role: 'separator' }, h('span', null, 'ou crie um cofre novo')),
      h('h2', null, 'Bem-vindo! Vamos criar seu cofre'),
      h('p', { class: 'muted' }, 'Tudo fica criptografado neste aparelho (AES-256-GCM). A senha nunca é guardada; sem ela os dados são ilegíveis — inclusive para mim.'),
      h('label', { class: 'fld' }, h('span', null, 'Usuário'), u),
      h('label', { class: 'fld' }, h('span', null, 'Senha (mín. 10 caracteres — prefira uma frase)'), p1, meter, mlab),
      h('label', { class: 'fld' }, h('span', null, 'Confirme a senha'), p2),
      h('label', { class: 'fld chk' }, ack, h('span', null, 'Entendo que, se eu esquecer a senha, só consigo recuperar por um backup.')),
      err, h('button', { class: 'btn primary block', type: 'submit' }, 'Continuar'));
    step1.addEventListener('submit', e => {
      e.preventDefault(); err.textContent = '';
      if (!u.value.trim()) return err.textContent = 'Informe um usuário.';
      if (p1.value.length < 10) return err.textContent = 'A senha precisa ter pelo menos 10 caracteres.';
      if (MF.crypto.strength(p1.value).score < 2) return err.textContent = 'Senha fraca. Use uma frase com palavras e números.';
      if (p1.value !== p2.value) return err.textContent = 'As senhas não conferem.';
      if (!ack.checked) return err.textContent = 'Confirme que entendeu a regra de recuperação.';
      step2(u.value.trim(), p1.value);
    });
    authShell(step1); u.focus();
  }
  const guessDevice = () => MF.devices.guess();
  /** Aparelho novo: usuário + senha + código do Authenticator → token de aparelho → cofre cifrado → abre aqui com a senha. */
  function accountLogin() {
    const u = h('input', { class: 'inp', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Usuário' });
    const p = h('input', { class: 'inp', type: 'password', autocomplete: 'current-password', 'aria-label': 'Senha' });
    const c = h('input', { class: 'inp code-inp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]*', placeholder: '000000', 'aria-label': 'Código do Authenticator' });
    const url = h('input', { class: 'inp', value: MF.schema.defaults().settings.server.url, autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Endereço do servidor' });
    try { u.value = localStorage.getItem('mf:lastUser') || ''; } catch (e) { }
    const err = h('div', { class: 'auth-err', role: 'alert' });
    const go = h('button', { class: 'btn primary block', type: 'submit' }, icon('lock', 18), h('span', null, 'Entrar'));
    const f = h('form', { class: 'auth-form' }, h('h2', null, 'Entrar com minha conta'),
      h('p', { class: 'muted' }, 'Use o mesmo usuário e senha dos outros aparelhos e o código que aparece agora no app Authenticator.'),
      h('label', { class: 'fld' }, h('span', null, 'Usuário'), u), h('label', { class: 'fld' }, h('span', null, 'Senha'), p),
      h('label', { class: 'fld' }, h('span', null, 'Código de 6 dígitos do Authenticator'), c),
      h('details', { class: 'adv' }, h('summary', null, 'Avançado'), h('label', { class: 'fld' }, h('span', null, 'Servidor'), url)),
      err, go, h('button', { type: 'button', class: 'linkish', on: { click: onboarding } }, '← Voltar e criar um cofre novo'));
    f.addEventListener('submit', async e => {
      e.preventDefault(); err.className = 'auth-err'; err.textContent = '';
      const user = u.value.trim(), pass = p.value, code = c.value.replace(/\D/g, ''), base = url.value.trim().replace(/\/+$/, '');
      if (!user || !pass) return err.textContent = 'Informe usuário e senha.';
      if (code.length !== 6) return err.textContent = 'O código do Authenticator tem 6 dígitos.';
      go.disabled = true; err.className = 'auth-info'; err.textContent = 'Conferindo (derivando a chave, alguns segundos)…';
      try {
        const r = await MF.server.login(base, user, await MF.crypto.deriveAuth(pass, user), code, guessDevice());
        err.textContent = 'Baixando seu cofre criptografado…';
        const env = await MF.server.vaultWith(base, r.token);
        if (!env) throw new Error('Você entrou, mas ainda não há cofre no servidor. No aparelho principal, ative "Sincronizar pelo servidor".');
        let state; try { state = await S.openEnvelope(env, pass); } catch (x) { throw new Error('A conta conferiu, mas esta senha não abre o cofre do servidor (ele foi criptografado com outra senha?).'); }
        state.settings.server = { ...(state.settings.server || {}), url: base, token: r.token, deviceName: (r.device && r.device.name) || guessDevice(), pairedAt: new Date().toISOString(), codeAt: new Date().toISOString() };
        state.settings.sync = { ...(state.settings.sync || {}), enabled: true, provider: 'server', auto: true, salt: env.salt, etag: env.etag || null, lastRemoteUpdatedAt: env.updatedAt, lastSyncAt: state.meta.updatedAt };
        err.textContent = 'Abrindo o cofre neste aparelho…';
        await S.create(user, pass, state); p.value = '';
        try { localStorage.setItem('mf:lastUser', user); } catch (x) { }
        enter(); toast('Pronto: você entrou e seus dados estão atualizados.', 'ok', 6000);
      } catch (x) { err.className = 'auth-err'; err.textContent = x.message; go.disabled = false; c.value = ''; }
    });
    authShell(f); (u.value ? p : u).focus();
  }
  function step2(user, pass) {
    const err = h('div', { class: 'auth-err', role: 'alert' });
    const busy = t => { err.className = 'auth-info'; err.textContent = t; };
    const fail = e => { err.className = 'auth-err'; err.textContent = e.message || String(e); };
    const choice = (ic, title, text, fn) => h('button', { type: 'button', class: 'choice', on: { click: () => fn().catch(fail) } }, icon(ic, 24), h('div', null, h('b', null, title), h('small', null, text)));
    authShell(h('div', { class: 'auth-form' }, h('h2', null, 'De onde vêm seus dados?'),
      choice('upload', 'Carregar a base inicial', 'Arquivo .json de base inicial (gerado a partir dos seus documentos). Você revisa antes de confirmar.', async () => {
        const f = await UI.pickFile('.json,application/json'); if (!f) return;
        const j = JSON.parse(await f.text()); if (j.format !== 'mfin-seed') throw new Error('Este arquivo não é a base inicial.');
        busy('Criando cofre criptografado…'); const state = MF.schema.migrate({ ...MF.schema.defaults(), ...j.state, meta: { ...MF.schema.defaults().meta, ...j.state.meta } });
        await S.create(user, pass, state); try { localStorage.setItem('mf:lastUser', user); } catch (e) { }
        route = 'conferencia'; enter(); toast('Base carregada. Revise a conferência e confirme.', 'ok', 6000);
      }),
      choice('download', 'Restaurar um backup criptografado', 'Arquivo .json exportado por este app (outro aparelho ou cópia de segurança).', async () => {
        const f = await UI.pickFile('.json,application/json'); if (!f) return; const env = JSON.parse(await f.text());
        let pw = pass; let state;
        try { busy('Abrindo backup…'); state = await S.openEnvelope(env, pw); } catch (e) { pw = await UI.askPassword('Senha do backup', 'O backup foi criado com outra senha. Informe-a:'); if (!pw) return; state = await S.openEnvelope(env, pw); }
        busy('Criando cofre…'); await S.create(user, pass, state); enter(); toast('Backup restaurado.', 'ok');
      }),
      choice('cloud', 'Conectar à minha sincronização', 'Já usa o app em outro aparelho com sincronização (GitHub Gist)? Traga os dados de lá.', async () => {
        const v = await UI.form('Conectar sincronização', [{ key: 'token', label: 'Token do GitHub (escopo gist)', required: true }, { key: 'gistId', label: 'ID do Gist', required: true }]); if (!v) return;
        busy('Baixando cofre…'); const env = await MF.sync.fetchRemote(v); if (!env) throw new Error('Nenhum cofre encontrado nesse Gist.');
        let pw = pass, state; try { state = await S.openEnvelope(env, pw); } catch (e) { pw = await UI.askPassword('Senha da nuvem', 'O cofre da nuvem usa outra senha. Informe-a:'); if (!pw) return; state = await S.openEnvelope(env, pw); }
        state.settings.sync = { ...state.settings.sync, ...v, enabled: true, salt: env.salt, lastRemoteUpdatedAt: env.updatedAt, lastSyncAt: state.meta.updatedAt };
        await S.create(user, pass, state); await S.initSyncKey(pw === pass ? pass : pw); enter(); toast('Sincronizado com a nuvem.', 'ok');
      }),
      choice('plus', 'Começar vazio', 'Cadastrar tudo do zero.', async () => { busy('Criando cofre…'); const d0 = MF.schema.defaults(); d0.meta.neutral = true; await S.create(user, pass, d0); enter(); askWork(); }),
      err));
  }

  /** Primeira pergunta de um cofre novo: com o que a pessoa trabalha (dá para mudar depois). */
  async function askWork() {
    if (MF.devices && gated) return; const W = MF.engine.WORK;
    const v = await UI.form('Vamos deixar o app com a sua cara', [{ key: 'name', label: 'Como quer ser chamado(a)', full: true }, { key: 'w', label: 'Com o que você trabalha por conta própria', type: 'select', full: true, options: [['', 'Só salário, ou prefiro ver depois'], ...Object.entries(W).map(([k, w]) => [k, w.title])], help: 'O app passa a usar as palavras do seu trabalho. Mude quando quiser em Configurações → Meu trabalho.' }], { w: '' }, { submit: 'Começar' });
    if (v && (v.w || v.name)) mutate('Primeiros ajustes', s => { if (v.name) s.profile.name = U.clean(v.name, 80); if (v.w) s.work = { ...U.clone(W[v.w]), preset: v.w }; });
  }
  /* ----------------------------- SHELL ------------------------------- */
  let gated = false; // senha conferida, código do Authenticator ainda não: nada do app aparece nem responde
  function enterChecked(byPassword) {
    if (!MF.devices || !MF.devices.codeDue(byPassword)) return enter();
    gated = true; startIdle(); touch(); MF.devices.gate(authShell, { ok: () => { if (!S.unlocked) return; gated = false; enter(); }, cancel: () => lockNow('', true) });
  }
  function enter() {
    applyTheme(); applyHide(); startIdle(); touch();
    S.rememberedUntil().then(x => { rememberExp = x; }).catch(() => { }); setTimeout(() => MF.privacidade.watch(), 2500);
    const r = UI.clear(root()); r.className = 'shell';
    const navBtn = ([k, label, ic], i) => h('button', { type: 'button', class: 'nav-i' + (k === route ? ' on' : ''), dataset: { r: k }, title: i < 10 ? `${label} (tecla ${(i + 1) % 10})` : label, on: { click: () => go(k) } }, icon(ic, 20), h('span', null, label));
    const side = h('nav', { class: 'side', 'aria-label': 'Navegação' }, h('div', { class: 'brand' }, h('div', { class: 'logo' }, MF.brand.mark(40)), h('div', null, h('b', null, MF.brand.wordmark(23)), h('span', { class: 'brand-sub' }, 'Finanças'))), h('div', { class: 'side-act' }, btn('Importar documento', () => MF.statements.open(), 'sm', 'upload')), h('div', { class: 'nav-list' }, grouped(navBtn)),
      h('div', { class: 'side-foot' }, h('small', null, `v${MF.APP_VERSION} · esquema ${MF.schema.VERSION}`)));
    const top = h('header', { class: 'top' },
      h('button', { class: 'icon-btn only-m', type: 'button', 'aria-label': 'Menu', on: { click: openDrawer } }, icon('menu')),
      h('h1', { id: 'page-title' }, ''),
      h('div', { class: 'top-act' },
        h('button', { id: 'upd-btn', type: 'button', class: 'btn sm upd', style: { display: updateInfo ? '' : 'none' }, title: 'Há uma versão nova do app', on: { click: applyUpdate } }, icon('refresh', 16), h('span', null, 'Atualizar app')),
        h('span', { id: 'save-ind', class: 'save-ind s-ok' }, 'Salvo ✓'),
        h('button', { id: 'sync-ind', type: 'button', class: 'icon-btn', title: 'Sincronização', on: { click: () => syncNow(true) } }, icon('cloud', 18)),
        h('button', { id: 'bank-btn', type: 'button', class: 'icon-btn', title: 'Buscar dos bancos agora', 'aria-label': 'Buscar dos bancos agora', style: { display: 'none' }, on: { click: () => MF.bank.syncNow(true) } }, icon('bank', 19)),
        UI.iconBtn('help', 'Ajuda desta tela', () => MF.help.show(route), 'only-d'),
        UI.iconBtn('eye', 'Ocultar/mostrar valores', toggleHide),
        UI.iconBtn('undo', 'Desfazer (Ctrl/⌘+Z)', doUndo),
        h('button', { type: 'button', class: 'btn primary sm only-d', on: { click: quickAdd }, title: 'Novo lançamento (tecla N)' }, icon('plus', 16), h('span', null, 'Lançar')),
        (() => { const b = h('button', { type: 'button', class: 'avatar-btn', title: 'Sua conta e preferências', 'aria-label': 'Menu do usuário', 'aria-haspopup': 'menu', 'aria-expanded': 'false', on: { click: e => openUserMenu(e.currentTarget) } }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials())); b.setAttribute('data-user-btn', ''); return b; })()));
    const main = h('main', { id: 'main', tabindex: '-1' });
    const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Atalhos' }, MOBILE_TABS.map(k => {
      if (k === '__add') return h('button', { type: 'button', class: 'tb-add', 'aria-label': 'Novo lançamento', on: { click: quickAdd } }, icon('plus', 26));
      if (k === '__more') return h('button', { type: 'button', class: 'tb-i', on: { click: openDrawer } }, icon('more', 22), h('span', null, 'Mais'));
      const n = NAV.find(x => x[0] === k); return h('button', { type: 'button', class: 'tb-i' + (k === route ? ' on' : ''), dataset: { r: k }, on: { click: () => go(k) } }, icon(n[2], 22), h('span', null, n[1].split(' ')[0]));
    }));
    r.append(side, h('div', { class: 'content' }, top, main), tabbar);
    if (MF.market) try { MF.market.start(); } catch (e) { console.warn(e); }
    render(); setSaveState('ok'); setSyncState(st().settings.sync.enabled ? 'idle' : 'off');
    // primeiro recebe o que os outros aparelhos fizeram; só depois os ajustes automáticos (senão eles pareceriam mudança sua e gerariam conflito)
    const after = () => { if (!st() || gated) return; if (MF.hooks && MF.hooks.onEnter) try { MF.hooks.onEnter(); } catch (e) { console.warn(e); } if (MF.bank) try { MF.bank.start(); } catch (e) { console.warn(e); } };
    if (st().settings.sync.enabled && st().settings.sync.auto) Promise.race([syncNow(false), new Promise(r => setTimeout(r, 10000))]).then(after, after); else after();
    checkUpdate(false);
  }
  /* ------------------------- MENU DO USUÁRIO ------------------------- */
  // O círculo com as iniciais (canto superior direito) reúne o que é pessoal: perfil, aparência,
  // valores ocultos, backup, sincronização, segurança, configurações e bloquear.
  function userName() { let u = ''; try { u = localStorage.getItem('mf:lastUser') || ''; } catch (e) { } return { name: ((st() && st().profile && st().profile.name) || '').trim(), user: u }; }
  function initials() {
    const { name, user } = userName(); const w = (name || user || '?').split(/\s+/).filter(Boolean);
    return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
  }
  let userMenu = null;
  function closeUserMenu(focusBtn) {
    if (!userMenu) return; userMenu.remove(); userMenu = null;
    document.removeEventListener('pointerdown', onMenuOutside, true); document.removeEventListener('keydown', onMenuKey, true);
    const b = document.querySelector('[data-user-btn]'); if (b) { b.setAttribute('aria-expanded', 'false'); if (focusBtn) b.focus(); }
  }
  function onMenuOutside(e) { if (userMenu && !userMenu.contains(e.target) && !(e.target.closest && e.target.closest('[data-user-btn]'))) closeUserMenu(false); }
  function onMenuKey(e) {
    if (!userMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeUserMenu(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      const items = [...userMenu.querySelectorAll('[role=menuitem],[role=menuitemradio]')]; if (!items.length) return;
      const i = items.indexOf(document.activeElement);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      e.preventDefault(); items[n].focus();
    }
  }
  function goSection(title) {
    go('config');
    requestAnimationFrame(() => { const t = [...document.querySelectorAll('#main .card-h h3')].find(x => x.textContent.trim().startsWith(title)); if (t) { MF.folds.reveal(t); t.closest('.card').scrollIntoView({ block: 'start' }); } });
  }
  function openUserMenu(btn) {
    if (userMenu) { closeUserMenu(true); return; }
    const s = st(), t = s.settings.theme || 'auto', { name, user } = userName();
    const hidden = document.documentElement.classList.contains('hide-values');
    const item = (ic, label, fn, o = {}) => h('button', { type: 'button', role: 'menuitem', class: 'um-i' + (o.cls ? ' ' + o.cls : ''), title: o.title || null, on: { click: () => { closeUserMenu(false); fn(); } } }, icon(ic, 18), h('span', null, label));
    const setTheme = v => {
      mutate('Aparência', x => { x.settings.theme = v; if (v === 'horario' && !x.settings.themeNight) x.settings.themeNight = { from: '18:00', to: '06:00' }; }, { noAudit: true }); applyTheme();
      if (userMenu) userMenu.querySelectorAll('[data-theme-opt]').forEach(b => { const on = b.dataset.themeOpt === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    };
    const opt = (v, label, tip) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(t === v), title: tip, class: 'um-seg' + (t === v ? ' on' : ''), dataset: { themeOpt: v }, on: { click: () => setTheme(v) } }, label);
    userMenu = h('div', { class: 'user-menu', role: 'menu', 'aria-label': 'Menu do usuário' },
      h('div', { class: 'um-head' }, h('span', { class: 'avatar lg', 'aria-hidden': 'true' }, initials()),
        h('div', null, h('b', null, name || user || 'Você'), user ? h('small', null, 'Usuário: ' + user) : null)),
      h('div', { class: 'um-sec' }, h('span', { class: 'um-lab', id: 'um-ap' }, 'Aparência'),
        h('div', { class: 'um-segs', role: 'group', 'aria-labelledby': 'um-ap' },
          opt('auto', 'Aparelho', 'Segue o claro/escuro do aparelho'), opt('horario', 'Horário', 'Troca sozinho nos horários escolhidos'),
          opt('claro', 'Dia', 'Sempre diurno (marinho)'), opt('escuro', 'Noite', 'Sempre noturno (grafite)'))),
      h('div', { class: 'um-list' },
        item('users', 'Meu perfil', () => goSection('Perfil')),
        item('eye', hidden ? 'Mostrar valores' : 'Ocultar valores', toggleHide),
        item('download', 'Fazer backup agora', () => exportBackup()),
        item('cloud', 'Sincronização e servidor', () => goSection('Sincronização')),
        item('lock', 'Segurança e bloqueio automático', () => goSection('Segurança')),
        item('settings', 'Todas as configurações', () => go('config')),
        item('help', 'Ajuda e suporte', () => MF.help.show(route)),
        item('refresh', 'Verificar atualização', async () => { if (await checkUpdate(true)) applyUpdate(); })),
      h('div', { class: 'um-foot' },
        item('lock', 'Bloquear agora', () => lockNow('Bloqueado.'), { title: 'Bloquear agora (tecla B)', cls: 'danger' }),
        h('small', { class: 'um-ver' }, `${MF.APP_NAME} v${MF.APP_VERSION}`)));
    document.body.appendChild(userMenu);
    const r = btn.getBoundingClientRect();
    userMenu.style.top = Math.round(r.bottom + 8) + 'px'; userMenu.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onMenuOutside, true); document.addEventListener('keydown', onMenuKey, true);
    const first = userMenu.querySelector('.um-seg.on') || userMenu.querySelector('[role=menuitem]'); if (first) first.focus();
  }
  function openDrawer() {
    if (document.querySelector('.overlay.dr')) return; const prev = document.activeElement, onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); if (prev && prev.focus) prev.focus({ preventScroll: true }); } }, close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    const item = (on, ic, label, act) => h('button', { type: 'button', class: 'nav-i' + (on ? ' on' : ''), ...(on ? { 'aria-current': 'page' } : {}), on: { click: () => { close(); act(); } } }, icon(ic, 20), h('span', null, label));
    const d = h('nav', { class: 'drawer', 'aria-label': 'Menu' }, h('div', { class: 'brand' }, h('div', { class: 'logo' }, MF.brand.mark(40)), h('div', null, h('b', null, MF.brand.wordmark(23)), h('span', { class: 'brand-sub' }, 'Finanças'))), h('div', { class: 'dr-act' }, btn('Importar documento ou print', () => { close(); MF.statements.open(); }, 'primary', 'upload')), grouped(([k, label, ic]) => item(k === route, ic, label, () => go(k))), item(false, 'refresh', 'Atualizar app', async () => { if (await checkUpdate(true)) applyUpdate(); }),
      h('small', { class: 'muted', style: { padding: '8px 12px' } }, `Versão ${MF.APP_VERSION}`));
    const ov = h('div', { class: 'overlay dr', on: { click: e => { if (e.target === ov) close(); } } }, d); document.body.appendChild(ov); document.addEventListener('keydown', onKey, true); const cur = d.querySelector('.on'); if (cur) { d.scrollTop = Math.max(0, cur.offsetTop - d.clientHeight / 2); cur.focus({ preventScroll: true }); }
  }
  /* Ir ao item exato: a Conferência abre a tela, rola até a linha, destaca o campo e mostra a barra "Voltar à Conferência". */
  let target = null;
  /** o: { ids: [linhas], cell: 'coluna', anchor: 'quadro', ui: { aba… }, label, hint, back: seletor na Conferência } */
  function goTo(r, o = {}) {
    Object.assign(MF.uiState, o.ui || {}); if ((o.ids || []).length) Object.assign(MF.uiState, { txView: 'tudo', txG: null, txC: null }); go(r); target = { ...o, route: r }; markTarget(true);
  }
  const esc = v => (window.CSS && CSS.escape) ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&');
  function markTarget(scroll) {
    const t = target, main = document.getElementById('main'); if (!t || !main || t.route !== route) return;
    if (scroll && (t.ids || []).length) main.querySelectorAll('.tbl-wrap').forEach(w => w.showRow && w.showRow(t.ids));
    const rows = (t.ids || []).map(id => main.querySelector(`tr[data-row="${esc(id)}"]`)).filter(Boolean);
    let el = null;
    for (const tr of rows) { tr.classList.add('hit'); const td = t.cell && (tr.querySelector(`td[data-k="${esc(t.cell)}"]`) || (tr.nextElementSibling && tr.nextElementSibling.matches('.more') && tr.nextElementSibling.querySelector(`[data-k="${esc(t.cell)}"]`))); if (td) td.classList.add('hit-c'); el = el || td || tr; }
    const box = el ? null : t.anchor && main.querySelector(`[data-anchor="${esc(t.anchor)}"],[data-chk="${esc(t.anchor)}"]`);
    if (t.label && !main.querySelector('.hit-bar')) main.appendChild(h('div', { class: 'hit-bar', role: 'status' }, h('div', null, h('b', null, t.label), t.hint ? h('small', null, t.hint) : null),
      UI.btn('Voltar à Conferência', () => goTo('conferencia', { anchor: t.back || 'saude', fallback: 'saude' }), 'sm primary', 'undo'),
      UI.iconBtn('x', 'Fechar', () => { target = null; main.querySelectorAll('.hit,.hit-c').forEach(e => e.classList.remove('hit', 'hit-c')); const b = main.querySelector('.hit-bar'); if (b) b.remove(); })));
    if (!scroll) return;
    if (el) MF.folds.reveal(el);
    const dest = box || (!el && t.fallback && main.querySelector(`[data-anchor="${esc(t.fallback)}"]`));
    if (dest) MF.folds.reveal(dest);
    requestAnimationFrame(() => {
      if (el) el.scrollIntoView({ block: 'center', inline: 'center' });
      else if (dest) { dest.scrollIntoView({ block: 'start' }); dest.classList.add('flash'); setTimeout(() => dest.classList.remove('flash'), 1600); }
    });
  }
  function go(r) { target = null; route = r; MF.folds.fresh(); window.scrollTo(0, 0); render(); const m = document.getElementById('main'); if (m) m.focus({ preventScroll: true }); }

  /** Redesenha a tela atual preservando rolagem e foco (útil ao editar tabelas). */
  function render() {
    if (MF.bank && MF.bank.paintBtn) MF.bank.paintBtn();
    const main = document.getElementById('main'); if (!main || !S.state) return;
    const fields = [...main.querySelectorAll('input,select,textarea,button')]; const fi = fields.indexOf(document.activeElement);
    const y = window.scrollY;
    document.querySelectorAll('.nav-i,.tb-i').forEach(b => b.classList.toggle('on', b.dataset.r === route));
    const n = NAV.find(x => x[0] === route); { const el = document.getElementById('page-title'); el.textContent = n ? n[1] : ''; el.classList.toggle('long', !!n && n[1].length > 13); }
    document.title = (n ? n[1] + ' · ' : '') + MF.APP_NAME;
    UI.clear(main); UI.hideTip();
    { const sv = st().settings.server || {}, sy = st().settings.sync || {};
      // aparelho que ainda sincroniza pelo GitHub: se os outros já passaram ao servidor, os dados aqui podem estar velhos
      if (route !== 'config' && sy.enabled && sy.provider !== 'server') main.appendChild(h('div', { class: 'banner warn', style: { marginBottom: '14px' } }, icon('alert', 18), h('span', null, MF.checks && MF.checks.readOnly(st()) ? 'Este aparelho está desatualizado: seus outros aparelhos já usam o servidor. Ele fica só para leitura até você passá-lo para o servidor.' : 'Este aparelho sincroniza pelo GitHub. Se os seus outros aparelhos já usam o servidor, os dados aqui podem estar desatualizados — não edite antes de passar este também para o servidor.'), btn('Passar para o servidor', () => go('config'), 'sm primary', 'lock'))); }
    try { (MF.views[route] || MF.views.painel)(main); }
    catch (e) { console.error(e); main.appendChild(UI.note('Erro ao montar esta tela: ' + e.message + '. Seus dados estão salvos.', 'warn')); }
    MF.folds.apply(main, route);
    markTarget(false);
    window.scrollTo(0, y);
    if (fi >= 0) { const f2 = [...main.querySelectorAll('input,select,textarea,button')][fi]; if (f2 && f2.tagName !== 'BUTTON') f2.focus({ preventScroll: true }); }
  }

  /* ----------------------- LANÇAMENTO RÁPIDO ------------------------- */
  async function quickAdd() {
    if (!st()) return;
    const k = await UI.choose('Novo lançamento', [
      ['despesa', 'Despesa / gasto', 'expense'], ['medicina', MF.w('Receita médica'), 'income'], ['cartao', 'Compra no cartão', 'card'],
      ['casal', 'Despesa compartilhada', 'users'], ['extra', 'Receita extra', 'plus'], ['transfer', 'Acerto / transferência', 'refresh'], ['extratos', 'Importar documento ou print', 'bank'], ['importar', 'Importar arquivo (fatura, notas, extrato)', 'upload']]);
    if (k === 'extratos') return MF.statements.open();
    if (k === 'importar') return MF.importer.open();
    if (k && MF.forms[k]) MF.forms[k]();
  }

  /* ---------------------------- BACKUP ------------------------------- */
  async function exportBackup() {
    await flushSave();
    const env = await S.exportBackup(); const name = `meu-financeiro-backup-${U.today()}.json`;
    const text = JSON.stringify(env);
    const file = typeof File !== 'undefined' ? new File([text], name, { type: 'application/json' }) : null;
    let shared = false;
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      try { await navigator.share({ files: [file], title: 'Backup ' + MF.APP_NAME }); shared = true; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (!shared) UI.download(name, text);
    mutate('Backup criptografado exportado', s => { s.meta.lastBackupAt = new Date().toISOString(); });
    toast('Backup criptografado gerado. Guarde-o no iCloud Drive/Arquivos ou em um pendrive.', 'ok', 5000);
  }
  async function importBackup() {
    const f = await UI.pickFile('.json,application/json'); if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.format === 'mfin-seed') return importSeed(j);
      const pw = await UI.askPassword('Senha do backup', 'Digite a senha usada quando este backup foi criado.'); if (!pw) return;
      const ns = await S.openEnvelope(j, pw);
      const ok = await UI.confirmBox(`Substituir os dados atuais (alterados em ${U.fmtDate(st().meta.updatedAt)}) pelos do backup (alterados em ${U.fmtDate(j.updatedAt)})? Faça um backup do estado atual antes, se tiver dúvida.`, { ok: 'Substituir', danger: true });
      if (!ok) return;
      await S.snapshot('Antes de importar backup'); undo.push({ desc: 'Importar backup', snap: JSON.stringify(st()) });
      ns.settings.sync = { ...ns.settings.sync, ...st().settings.sync };
      await S.replaceState(ns); S.state.audit.push({ ts: new Date().toISOString(), desc: 'Backup importado (' + f.name + ')' }); scheduleSave(); render(); toast('Backup restaurado.', 'ok');
    } catch (e) { UI.alertBox('Não foi possível importar', e.message); }
  }
  async function importSeed(j) {
    const ok = await UI.confirmBox('Carregar a base inicial vai SUBSTITUIR os dados atuais por ela. Continuar?', { ok: 'Carregar base', danger: true }); if (!ok) return;
    mutate('Base inicial carregada', s => { const keep = s.settings; const ns = MF.schema.migrate({ ...MF.schema.defaults(), ...MF.util.clone(j.state) }); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, ns); s.settings = keep; s.meta.seedLoaded = true; });
  }

  /* --------------------------- SINCRONIZAÇÃO ------------------------- */
  function setSyncState(x, msg) {
    syncState = x; const el = document.getElementById('sync-ind'); if (!el) return;
    el.className = 'icon-btn sync-' + x; el.title = { off: 'Sincronização desativada (Configurações)', idle: 'Sincronizado', busy: 'Sincronizando…', err: 'Erro de sincronização: ' + (msg || ''), conflict: 'Conflito — toque para resolver' }[x] || '';
  }
  function scheduleSync() {
    const sy = st() && st().settings.sync; if (!sy || !sy.enabled || !sy.auto) return;
    clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(false), 4000);
  }
  let syncing = false, retried = false, again = false;
  async function syncNow(manual) {
    const s = st(); if (!s) return;
    if (!s.settings.sync.enabled) { if (manual) go('config'); return; }
    if (syncing) { again = true; return; } syncing = true; setSyncState('busy');
    try {
      await flushSave(); const base = st().meta.contentAt;
      const a = await MF.sync.analyze();
      if (a.action === 'push') { await MF.sync.push(); if (manual) toast('Enviado para a nuvem (criptografado).', 'ok'); }
      else if (a.action === 'none') { if (manual) toast('Tudo sincronizado.', 'ok'); }
      else if (a.action === 'pull' || a.action === 'first') { await pullRemote(a.remote, a.action === 'first' && st().meta.rev > 0, base); }
      else if (a.action === 'conflict') {
        const other = await MF.sync.openRemote(a.remote), D = syncDiff(s, other); let pick;
        if (!D.here.length) pick = 'pull'; else if (!D.there.length) pick = 'push'; // só um lado teve mudança feita por uma pessoa: não há o que perguntar
        else {
          const side = (t, at, L) => h('div', { class: 'conf-side' }, h('b', null, t), h('small', { class: 'muted d-block' }, `${L.length} mudança(s), a última em ${new Date(at).toLocaleString('pt-BR')}`), h('ul', { class: 'plain' }, L.slice(-4).reverse().map(x => h('li', null, x.desc)), L.length > 4 ? h('li', { class: 'muted' }, `e mais ${L.length - 4}`) : null)), last = L => L[L.length - 1].ts, newer = last(D.here) >= last(D.there);
          pick = await UI.modal('Você mexeu em dois aparelhos', h('div', null, h('p', null, 'Os dois têm mudanças feitas por você. Escolha qual fica valendo:'), side('Neste aparelho', last(D.here), D.here), side('No outro aparelho', last(D.there), D.there), h('p', { class: 'muted' }, 'A outra versão não se perde: fica guardada em Configurações → Versões anteriores dos dados ou no histórico do servidor.')),
            [{ label: 'Decidir depois', value: null }, { label: 'Usar o outro aparelho', value: 'pull', cls: newer ? '' : 'primary' }, { label: 'Usar este aparelho', value: 'push', cls: newer ? 'primary' : '' }]);
        }
        // respostas da Conferência dadas em qualquer um dos dois valem nos dois, seja qual for a versão escolhida
        const mineWas = { meta: { checksOk: { ...(s.meta.checksOk || {}) } }, accounts: s.accounts.map(x => ({ id: x.id, autoMode: x.autoMode, autoBy: x.autoBy })), audit: s.audit.slice() };
        const join = o => { if (st() && MF.checks.mergeAnswers(U.clone(st()), o)) mutate('Respostas dos dois aparelhos reunidas', x => { MF.checks.mergeAnswers(x, o); }, { auto: true, noUndo: true }); };
        if (pick === 'push') { await S.snapshot('Antes de enviar por cima do outro aparelho'); join(other); }
        if (pick === 'pull') { await pullRemote(a.remote, false, base); if (st() !== s) join(mineWas); } else if (pick === 'push') await MF.sync.push(); else { setSyncState('conflict'); syncing = false; return; }
      }
      if (st().meta.updatedAt !== st().settings.sync.lastSyncAt) again = true; // mudou enquanto enviava: manda de novo
      setSyncState('idle');
    } catch (e) {
      if (e.conflict && !retried) { retried = true; syncing = false; try { return await syncNow(manual); } finally { retried = false; } }
      if (e.needPassword) { const pw = await UI.askPassword('Senha da nuvem', 'A cópia da nuvem foi criada com outra senha (ex.: você trocou a senha em outro aparelho). Informe-a:'); if (pw) { syncing = false; try { const ns = await MF.sync.openRemote(await MF.sync.fetchRemote(st().settings.sync), pw); void ns; return syncNow(manual); } catch (e2) { setSyncState('err', e2.message); toast(e2.message, 'err'); } } }
      else { setSyncState('err', e.message); if (manual) toast('Sincronização: ' + (navigator.onLine ? e.message : 'sem internet — tudo continua salvo neste aparelho.'), 'err', 6000); }
    } finally { syncing = false; if (again) { again = false; scheduleSync(); } }
  }
  /** O que uma pessoa mudou em cada lado desde a última sincronização (ajuste automático não conta). */
  const AUTO = /^(Extratos: |Bancos: (saldos|lançamentos|contas e)|Fotografia mensal|Aplica(ções|ção) |Investimentos e transferências próprias|Cotaç|Indicador|Sincroniza|Servidor:|Código do Auth|Backup)/i;
  function syncDiff(mine, other) { const since = mine.settings.sync.lastSyncAt || '', f = x => (x.audit || []).filter(e => e.ts > since && !e.a && !AUTO.test(e.desc || '')); return { here: f(mine), there: f(other) }; }
  async function pullRemote(remote, ask, base) {
    if (ask && !(await UI.confirmBox(`Existe um cofre na nuvem (alterado em ${new Date(remote.updatedAt).toLocaleString('pt-BR')}). Substituir os dados deste aparelho por ele?`, { ok: 'Usar o da nuvem' }))) { await MF.sync.push(); return; }
    const ns = await MF.sync.openRemote(remote);
    await S.snapshot('Antes de receber dados da nuvem');
    if (base !== undefined && st().meta.contentAt !== base) { again = true; return; } // você editou enquanto os dados chegavam: decide de novo, sem apagar a edição
    undo.push({ desc: 'Recebido da nuvem', snap: JSON.stringify(st()) });
    await MF.sync.adopt(ns, remote); render(); toast('Atualizado com os dados da nuvem.', 'ok');
  }

  /* ----------------------------- ATALHOS ----------------------------- */
  let lastFieldBlur = 0;
  document.addEventListener('focusout', e => { if (/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) lastFieldBlur = Date.now(); }, true);
  document.addEventListener('keydown', e => {
    if (gated || !S.unlocked || document.querySelector('.overlay') || document.querySelector('.user-menu')) return;
    const typing = /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); doUndo(); return; }
    // Trocar de aba: Alt/Option + número (sozinho, um número digitado fora de um campo mudava de página)
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[0-9]$/.test(e.code || '')) { const k = Number(e.code.slice(5)); const i = k === 0 ? 9 : k - 1; if (NAV[i]) { e.preventDefault(); go(NAV[i][0]); } return; }
    // ignora atalhos de letra logo depois de sair de um campo (evita ações por digitação "escapada")
    if (typing || e.ctrlKey || e.metaKey || e.altKey || Date.now() - lastFieldBlur < 1500) return;
    if (false) { }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); quickAdd(); }
    else if (e.key === 'b' || e.key === 'B') lockNow('Bloqueado.');
    else if (e.key === '/') { const sb = document.querySelector('#main .tbl-search'); if (sb) { e.preventDefault(); MF.folds.reveal(sb); sb.focus(); } }
    else if (e.key === '?') MF.help.show(route);
  });

  /* ------------------------------ BOOT ------------------------------- */
  async function boot() {
    // Anti-clickjacking: GitHub Pages não permite o cabeçalho frame-ancestors/X-Frame-Options; recusa rodar dentro de outro site.
    try { if (window.top !== window.self) { document.body.textContent = 'Por segurança, o Lobeira não pode ser aberta dentro de outro site. Abra o endereço diretamente.'; return; } } catch (e) { document.body.textContent = 'Bloqueado por segurança.'; return; }
    applyTheme();
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    if (!globalThis.crypto || !crypto.subtle) { authShell(UI.note('Este navegador não oferece criptografia (Web Crypto). Abra o app por https:// (ex.: Netlify/GitHub Pages) ou em um navegador atualizado.', 'warn')); return; }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').then(reg => {
        swReg = reg;
        reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) checkUpdate(false); }); });
      }).catch(() => { });
    }
    if (await S.hasVault()) { if (await S.tryResume()) enterChecked(false); else showLogin(); } else onboarding();
  }
  window.addEventListener('pagehide', () => { if (S.unlocked) flushSave(); });

  return { NAV, syncDiff, boot, setRemember: async h => { await S.remember(h); rememberExp = await S.rememberedUntil(); }, rememberedUntil: () => rememberExp, mark: () => markTarget(false), checkUpdate, applyUpdate, mutate, render, go, goTo, get route() { return route; }, doUndo, exportBackup, importBackup, lockNow, applyTheme, isNightAt, syncNow, setSyncState, flushSave, quickAdd, NAV };
})();
