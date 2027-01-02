/* =====================================================================
 * QUADROS QUE ABREM AO TOQUE — cada tela vira um menu: títulos um embaixo
 * do outro; tocar abre o quadro completo, tocar de novo fecha.
 * • Ao entrar numa tela ou trocar de aba, tudo vem fechado: dá para ver de uma vez
 *   todas as opções. Quem chega por um atalho encontra aberto só o quadro procurado.
 * • Enquanto você está na tela, o que abriu continua aberto (mesmo depois de editar
 *   ou trocar o mês). Nada disso é gravado.
 * • Impressão sempre sai com todos os quadros abertos.
 * ===================================================================== */
MF.folds = (() => {
  const U = MF.util, UI = MF.ui, { h, icon } = UI, KEY = 'mf:quadros', ALL = 'mf:quadros-abertos';
  /** Telas em sequência (passo a passo), que não dobram. */
  const FLAT = new Set(['simulador', 'ajuda']);
  const ABOUT = [[/^seguranca/, 'Senha, bloqueio automático e manter conectado'], [/^meu trabalho/, 'Sua área, suas palavras e tipos de recebimento'], [/^fontes pagadoras/, 'Uma regra por pessoa ou empresa: o que é e se já vem sem imposto'], [/^divisoes/, 'Sócios, comissões e o que não é seu'], [/^backup/, 'Guardar uma cópia e restaurar'], [/^sincronizacao/, 'Manter os aparelhos com os mesmos dados'], [/^versoes anteriores/, 'Voltar os dados a um momento anterior'], [/^versao do app/, 'Ver e instalar atualização'],
    [/^aparencia/, 'Diurno, noturno e quadros da tela'], [/^perfil/, 'Seu nome, suas empresas e parceiro(a)'], [/^usar no iphone/, 'Pôr o ícone na tela de início'], [/^atalhos/, 'Teclas para usar no computador'], [/^servidor proprio/, 'Leitura de documentos por IA e sincronização'],
    [/^conta e acesso/, 'Usuário, senha e código de 6 dígitos'], [/^bancos/, 'Conectar, buscar e vincular suas contas'], [/^aparelhos/, 'Ver, renomear e remover aparelhos'], [/^privacidade/, 'Onde ficam os dados, acessos recentes e exclusão']];
  let mem = {}, here = ''; try { localStorage.removeItem(KEY); } catch (e) { } // versões antigas gravavam o que ficou aberto
  /** Entrou numa tela: começa com tudo fechado. */
  const fresh = () => { mem = {}; here = ''; };
  const always = () => { try { return localStorage.getItem(ALL) === '1'; } catch (e) { return false; } };
  const setAlways = v => { try { if (v) localStorage.setItem(ALL, '1'); else localStorage.removeItem(ALL); } catch (e) { } };
  const code = t => { let x = 5381; for (const c of t) x = ((x * 33) ^ c.codePointAt(0)) >>> 0; return x.toString(36); };
  function set(card, on, save) {
    const b = card.querySelector(':scope > .card-h .fold-b'); if (!b) return;
    card.classList.toggle('shut', !on); b.setAttribute('aria-expanded', String(on)); if (save) { mem[card.dataset.fold] = on; }
  }
  /** Abre o quadro que contém este elemento (para quem chega por um atalho ou pela Conferência). */
  function reveal(el) { for (let c = el && el.closest('.card'); c; c = c.parentElement && c.parentElement.closest('.card')) if (c.classList.contains('shut')) set(c, true, true); }
  function apply(main, route) {
    if (FLAT.has(route) || always()) return;
    const at = [route, ...[...main.querySelectorAll('.tabs')].filter(t => !t.closest('.card')).flatMap(t => [...t.querySelectorAll('.tab')].map((b, i) => b.classList.contains('on') ? i : '').filter(x => x !== ''))].join('|'); if (at !== here) { mem = {}; here = at; }
    const cards = [...main.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card') && c.querySelector(':scope > .card-h h3')); if (cards.length < 2) return;
    cards.forEach((c, i) => {
      const h3 = c.querySelector(':scope > .card-h h3'), body = c.querySelector(':scope > .card-b'), name = U.norm(h3.textContent).trim();
      const base = name.split(/ · |[(0-9]/)[0].trim() || name, about = route === 'config' && (ABOUT.find(a => a[0].test(name)) || [])[1];
      c.dataset.fold = code(route + '|' + base); c.classList.add('fold'); body.id = 'q-' + i;
      const b = h('button', { type: 'button', class: 'fold-b', 'aria-controls': body.id }, h('span', { class: 'fold-t' }, ...h3.childNodes), icon('chev', 18)); h3.replaceChildren(b);
      if (about) h3.after(h('small', { class: 'fold-s' }, about));
      set(c, !!mem[c.dataset.fold], false);
      c.querySelector(':scope > .card-h').addEventListener('click', e => { if (!e.target.closest('.card-actions')) set(c, c.classList.contains('shut'), true); });
    });
    const all = on => () => { cards.forEach(c => set(c, on, false)); for (const c of cards) mem[c.dataset.fold] = on; };
    const top = cards[0].parentElement === main ? cards[0] : [...main.children].find(x => x.contains(cards[0])); // fora da grade, para não ocupar o lugar de um quadro
    if (cards.length > 2) top.before(h('div', { class: 'fold-all no-print' }, h('button', { type: 'button', class: 'linkbtn', on: { click: all(true) } }, 'Abrir todos'), h('button', { type: 'button', class: 'linkbtn', on: { click: all(false) } }, 'Fechar todos')));
  }
  return { apply, fresh, reveal, always, setAlways };
})();
