/* =====================================================================
 * QUADROS QUE ABREM AO TOQUE — cada tela vira um menu: títulos um embaixo
 * do outro; tocar abre o quadro completo, tocar de novo fecha.
 * • Configurações: tudo fechado. Outras telas: o principal aberto, o resto fechado.
 * • O app lembra, neste aparelho, o que você deixou aberto ou fechado (só um código do
 *   título e 0/1, fora do cofre: nenhum dado seu).
 * • Impressão sempre sai com todos os quadros abertos.
 * ===================================================================== */
MF.folds = (() => {
  const U = MF.util, UI = MF.ui, { h, icon } = UI, KEY = 'mf:quadros', ALL = 'mf:quadros-abertos';
  /** Quantos quadros (de cima para baixo) já vêm abertos em cada tela; false = tela em sequência, não dobra. */
  const OPEN = { config: 0, painel: 2, simulador: false, ajuda: false }, KEEP = { despesas: /^(resumo do mes|lancamentos do mes|despesas fixas|orcamento|calendario|categorias)/, rendas: /^(outras receitas do banco|medicina$|medicina |de quem e cada conta|rendimentos|lancamentos|receitas extra|funpresp|simulador de impostos)/, painel: /^(saude financeira|o que entrou)/, mes: /^(linha do tempo|entradas|saidas)/, conferencia: /^(saude dos dados|pendencias)/ };
  const ABOUT = [[/^seguranca/, 'Senha, bloqueio automático e manter conectado'], [/^meu trabalho/, 'Sua área, suas palavras e tipos de recebimento'], [/^quem me paga/, 'Uma regra por pessoa ou empresa: o que é e se já vem sem imposto'], [/^divisoes/, 'Sócios, comissões e o que não é seu'], [/^backup/, 'Guardar uma cópia e restaurar'], [/^sincronizacao/, 'Manter os aparelhos com os mesmos dados'], [/^versoes anteriores/, 'Voltar os dados a um momento anterior'], [/^versao do app/, 'Ver e instalar atualização'],
    [/^aparencia/, 'Diurno, noturno e quadros da tela'], [/^perfil/, 'Seu nome, suas empresas e parceiro(a)'], [/^usar no iphone/, 'Pôr o ícone na tela de início'], [/^atalhos/, 'Teclas para usar no computador'], [/^servidor proprio/, 'Leitura de documentos por IA e sincronização'],
    [/^conta e acesso/, 'Usuário, senha e código de 6 dígitos'], [/^bancos/, 'Conectar, buscar e vincular suas contas'], [/^aparelhos/, 'Ver, renomear e remover aparelhos']];
  let mem = {}; try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { mem = {}; }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { } };
  const always = () => { try { return localStorage.getItem(ALL) === '1'; } catch (e) { return false; } };
  const setAlways = v => { try { if (v) localStorage.setItem(ALL, '1'); else localStorage.removeItem(ALL); } catch (e) { } };
  const code = t => { let x = 5381; for (const c of t) x = ((x * 33) ^ c.codePointAt(0)) >>> 0; return x.toString(36); };
  function set(card, on, save) {
    const b = card.querySelector(':scope > .card-h .fold-b'); if (!b) return;
    card.classList.toggle('shut', !on); b.setAttribute('aria-expanded', String(on)); if (save) { mem[card.dataset.fold] = on ? 1 : 0; keep(); }
  }
  /** Abre o quadro que contém este elemento (para quem chega por um atalho ou pela Conferência). */
  function reveal(el) { for (let c = el && el.closest('.card'); c; c = c.parentElement && c.parentElement.closest('.card')) if (c.classList.contains('shut')) set(c, true, true); }
  function apply(main, route) {
    const n0 = OPEN[route] === undefined ? 1 : OPEN[route]; if (n0 === false || always()) return;
    const cards = [...main.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card') && c.querySelector(':scope > .card-h h3')); if (cards.length < 2) return;
    cards.forEach((c, i) => {
      const h3 = c.querySelector(':scope > .card-h h3'), body = c.querySelector(':scope > .card-b'), name = U.norm(h3.textContent).trim();
      const base = name.split(/ · |[(0-9]/)[0].trim() || name, about = route === 'config' && (ABOUT.find(a => a[0].test(name)) || [])[1];
      c.dataset.fold = code(route + '|' + base); c.classList.add('fold'); body.id = 'q-' + i;
      const b = h('button', { type: 'button', class: 'fold-b', 'aria-controls': body.id }, h('span', { class: 'fold-t' }, ...h3.childNodes), icon('chev', 18)); h3.replaceChildren(b);
      if (about) h3.after(h('small', { class: 'fold-s' }, about));
      const m = mem[c.dataset.fold]; set(c, m === undefined ? (KEEP[route] ? KEEP[route].test(base) || (route === 'rendas' && base === U.norm(MF.w('Medicina'))) : i < n0) : !!m, false);
      c.querySelector(':scope > .card-h').addEventListener('click', e => { if (!e.target.closest('.card-actions')) set(c, c.classList.contains('shut'), true); });
    });
    const all = on => () => { cards.forEach(c => set(c, on, false)); for (const c of cards) mem[c.dataset.fold] = on ? 1 : 0; keep(); };
    const top = cards[0].parentElement === main ? cards[0] : [...main.children].find(x => x.contains(cards[0])); // fora da grade, para não ocupar o lugar de um quadro
    if (cards.length > 2) top.before(h('div', { class: 'fold-all no-print' }, h('button', { type: 'button', class: 'linkbtn', on: { click: all(true) } }, 'Abrir todos'), h('button', { type: 'button', class: 'linkbtn', on: { click: all(false) } }, 'Fechar todos')));
  }
  return { apply, reveal, always, setAlways };
})();
