// Os testes antigos conferem o conteúdo dos quadros: abre todos (mesma opção de Configurações → Aparência).
// O comportamento de abrir e fechar tem teste próprio: e2e-quadros.test.js.
module.exports = chromium => { const launch = chromium.launch.bind(chromium);
  chromium.launch = async o => { const b = await launch(o), nc = b.newContext.bind(b);
    b.newContext = async x => { const c = await nc(x); await c.addInitScript(() => { try { localStorage.setItem('mf:quadros-abertos', '1'); if (!localStorage.getItem('mf:teste-lista')) localStorage.setItem('mf:despesas-tabela', '1'); if (!localStorage.getItem('mf:linhas')) localStorage.setItem('mf:linhas', '1000'); } catch (e) { } new MutationObserver(() => document.querySelectorAll('.bk details:not([data-x]), .bk-more:not([data-x])').forEach(d => { d.dataset.x = '1'; d.open = true; })).observe(document, { childList: true, subtree: true }); }); return c; }; return b; }; };
