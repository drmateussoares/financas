/* ==========================================================================
 * AJUDA E SUPORTE — guia de uso para quem nunca usou o app + "Contato".
 * O guia é texto fixo (nenhum dado da pessoa); o contato monta um e-mail que a
 * própria pessoa envia, com versão do app e aparelho — nunca dados financeiros.
 * ========================================================================== */
MF.help = (() => {
  const U = MF.util, UI = MF.ui, { h, icon, btn, card } = UI;
  const ui = MF.uiState = MF.uiState || {};

  /* page: tela que o tópico explica (botão "Abrir esta tela" e ajuda da tela atual). */
  const TOPICS = [
    { id: 'comecar', title: 'Primeiros passos: como o Lobeira funciona', page: 'painel', steps: [
      'Seus dados ficam num cofre criptografado. Só a sua senha mestra abre o cofre: nem nós conseguimos ler o que está nele.',
      'O app nunca inventa valores. O que não foi informado fica vazio, e cada número mostra de onde veio (digitado, documento, banco).',
      'Comece pelo Painel: ele resume o mês (entradas, saídas, quanto sobra) e o seu patrimônio. Toque num quadro para abrir a tela correspondente.',
      'Para ir a qualquer tela, use o menu ☰ no canto de cima (no celular) ou a lista à esquerda (no computador).',
      'Errou alguma coisa? O botão de desfazer (seta curva, no alto da tela) volta a última alteração.'] },
    { id: 'aparelhos', title: 'Usar no iPhone, iPad e computador (com o código do Authenticator)', page: 'config', steps: [
      'No iPhone ou iPad: abra o endereço do app no Safari, toque em Compartilhar (quadrado com seta para cima) → "Adicionar à Tela de Início" → "Adicionar". Depois, abra sempre pelo ícone do Lobeira.',
      'No computador: abra o mesmo endereço no navegador (Chrome, Edge ou Safari) e, se quiser, salve nos favoritos.',
      'Para ter os mesmos dados em todos os aparelhos, ative a sincronização pelo servidor em Configurações → "Servidor próprio" e crie seu usuário.',
      'Em cada aparelho novo, toque em "Entrar com minha conta" e digite usuário, senha e o código de 6 números do app Authenticator do celular.',
      'O código muda a cada 30 segundos. Se ele for recusado, confira se a hora do celular está no automático (Ajustes → Geral → Data e Hora → "Ajustar Automaticamente").'] },
    { id: 'seguranca', title: 'Senha mestra, bloqueio e segurança', page: 'config', steps: [
      'Guarde a senha mestra num lugar seguro. Sem ela, ninguém consegue abrir o cofre, nem nós.',
      'O app se bloqueia sozinho depois de um tempo sem uso. Você escolhe esse tempo em Configurações → "Segurança".',
      'Para bloquear na hora: toque nas suas iniciais (canto de cima) → "Bloquear agora". No computador, aperte a tecla B.',
      'O olho no alto da tela esconde e mostra os valores (útil em público).',
      'Configurações → "Aparelhos com acesso": veja quem pode sincronizar, remova um aparelho perdido e, se quiser, peça o código do Authenticator também para abrir o app.',
      'Configurações → "Privacidade e seus dados": veja onde fica cada dado, confira os acessos recentes e, se quiser, exclua a conta.',
      'Nunca digite a senha do banco, CVV ou número completo de cartão em lugar nenhum do Lobeira. O app não pede isso.'] },
    { id: 'lancar', title: 'Lançar um gasto, uma receita ou um acerto', page: 'despesas', steps: [
      'No computador, clique em "+ Lançar" (alto da tela). No celular, toque no + da barra de baixo.',
      'Escolha o tipo: Despesa/gasto, Receita médica, Compra no cartão (com parcelas), Despesa compartilhada, Receita extra, Acerto/transferência ou Importar arquivo.',
      'Preencha os campos e toque em "Salvar". Campos com * são obrigatórios.',
      'Para corrigir depois, abra a tela do lançamento (Despesas, Rendas, Cartões…) e toque no valor ou no texto: a maioria das tabelas se edita ali mesmo. A lixeira exclui.'] },
    { id: 'rendas', title: 'Rendas: salário, medicina e impostos', page: 'rendas', steps: [
      'Salário: importe o contracheque em PDF (Lançar → Importar arquivo). O app lê bruto, descontos e líquido.',
      'Medicina: lance cada recebimento pelo valor BRUTO (o que o paciente pagou) e a forma de pagamento. O app desconta o imposto e a taxa da maquininha.',
      'Imposto: enquanto não houver guia, o app usa a porcentagem das Premissas (ex.: 8%). Ao importar as guias do mês (DAS, ou ISS + federais), o valor real das guias substitui a porcentagem daquele mês, sem descontar duas vezes.',
      'Cada boleto em uma conta: Despesas → Fixas e recorrentes → "Separar". No quadro "Pagamentos do mês", toque no valor para ajustar o mês, em "Paguei" para ligar ao banco e em "Ler guia ou boleto" para preencher pelo PDF ou pelo código de barras.',
      'Receitas extras (ex.: parcerias) entram em "Receita extra" e podem se repetir todo mês.'] },
    { id: 'trabalho', title: 'Deixar o app com a sua cara: trabalho, divisões e acertos', page: 'config', steps: [
      'Configurações → "Meu trabalho": escolha um modelo (saúde, direito, beleza, consultoria, aulas, vendas, criação, transporte…) e mude os nomes como quiser. O app passa a usar as suas palavras.',
      'Em "Tipos de recebimento", crie os seus: mensalidade, pacote, comissão, palestra, o que fizer sentido.',
      'Só uma parte é sua? Em "Divisões com outras pessoas", crie uma regra: porcentagem ou valor fixo, antes ou depois do imposto, com quantas pessoas quiser. Ligue a regra a um tipo e ela passa a valer sozinha.',
      'Um caso isolado? Em Rendas → Entradas, na coluna "Divisão", escolha "Dividir só este…".',
      'Rendas → Acertos mostra quanto você deve repassar a cada um e quanto está guardado para um gasto em comum. Quando pagar, toque em "Repassei".',
      'Dívida ou consórcio dividido: em Dívidas, preencha "Minha parte %". Só a sua parte entra nas saídas e no patrimônio.'] },
    { id: 'despesas', title: 'Despesas fixas e gastos avulsos', page: 'despesas', steps: [
      'Despesas → "Fixas": contas que se repetem (aluguel, energia, contador). Marque "Varia" nas que mudam de valor e informe o valor real de cada mês.',
      'Despesas → "Lançamentos": escolha Gastos, Entradas, Entre contas ou Tudo. Toque no título de uma coluna para ordenar, ou numa barra do gráfico para ver só aquele grupo.',
      'Quem te paga sempre: Configurações → "Fontes pagadoras". Diga uma vez o que é e se já vem livre de imposto.',
      'Escolha a categoria certa: é ela que alimenta o orçamento e os relatórios. Dá para criar categorias novas ao lançar.',
      'Uma conta paga por boleto pode ser lida por foto ou PDF (Lançar → Importar arquivo).'] },
    { id: 'casal', title: 'Casal: dividir contas e registrar acertos', page: 'compartilhadas', steps: [
      'Partes fixas: numa despesa fixa, informe a parte do(a) parceiro(a) (ex.: aluguel). Ela aparece em Casal todo mês.',
      'Para corrigir, toque no valor (Total, "Eu" ou a parte dele(a)): mudar uma parte ajusta a outra. O lápis abre a ficha completa; a lixeira deixa de dividir ou exclui a despesa.',
      'Compras divididas: Lançar → "Despesa compartilhada", com quem pagou e a sua porcentagem.',
      'Quando ele(a) transferir, toque em "Registrar acerto": o acerto abate o saldo pendente e não conta como renda.'] },
    { id: 'importar', title: 'Importar documentos: PDF, foto ou planilha', page: 'conferencia', steps: [
      'Lançar → "Importar arquivo" e escolha o documento: fatura, contracheque, guia de imposto, nota fiscal, boleto, extrato (PDF, foto, OFX ou planilha CSV/Excel).',
      'Alguns modelos são lidos no próprio aparelho. Os outros vão, se você aceitar, para a leitura por IA do seu servidor.',
      'Sempre aparece uma tela de conferência antes de gravar. Nada é gravado sem você tocar em "Importar".',
      'Em extratos, o app confere saldo inicial + entradas − saídas = saldo final e avisa se faltou algo.',
      'Importou errado? Menu ☰ → Conferência → "Importações feitas" → "Desfazer" na linha da importação.'] },
    { id: 'extratos', title: 'Importar extratos: atualizar tudo de uma vez', page: 'liquidez', steps: [
      'Baixe no app ou no site de cada banco o extrato do período. Prefira OFX (às vezes aparece como "Money") ou planilha CSV/Excel; PDF também serve.',
      'No Lobeira: Lançar → "Importar extratos do banco" (ou Fluxo de caixa → Contas → "Importar extratos") e escolha todos os arquivos de uma vez, de qualquer banco, pessoais e da empresa.',
      'O app descobre de que conta é cada um. Se não souber, você escolhe a conta ou cria uma nova.',
      'Transferências entre as suas contas, pagamento de fatura, aplicações e salário já cadastrado são reconhecidos e não contam duas vezes. Na conta da empresa, recebimentos vão para Rendas → Medicina.',
      'Dinheiro que a sua empresa passou para você: em "O que é", escolha "Lucros da minha empresa". É isento e não soma de novo, porque a renda já conta nas consultas em Medicina. Paciente que pagou direto na conta pessoal: escolha "Recebimento de paciente".',
      'Pix recusado ou devolvido: o app reconhece e anula com a saída de mesmo valor. Nenhuma opção serve? Escolha "Outro: escrever o que é…".',
      'Conta conjunta ou que é de outra pessoa: em Rendas → Entradas → "Titularidade das contas", escolha a opção certa. Conta de outra pessoa não soma em nada.',
      'Para conferir o total de "Entradas do mês", toque nele no Painel: abre a lista item por item.',
      'Classificou errado e já importou? Despesas → Lançamentos → coluna "O que é".',
      'Responda só as dúvidas: os iguais vêm agrupados, e o app lembra da resposta nos próximos extratos.',
      'Pode repetir períodos sem medo: o que já entrou não é duplicado. Escolha também de quanto em quanto tempo quer ser lembrado.',
      'Conta que já vem pelo banco conectado não precisa de extrato.'] },
    { id: 'perguntas', title: 'Perguntas rápidas: o que são e quando aparecem', page: 'painel', steps: [
      'O app organiza sozinho o que vem dos bancos. Quando não tem como saber o que é um valor que pesa no mês, ele pergunta.',
      'As perguntas aparecem no topo do Painel. Cada uma diz quem é, quando foi, de que conta saiu e quanto você já pagou ou recebeu daquela pessoa.',
      'Uma resposta vale para todos os iguais, de antes e de depois. "Não sei agora" guarda a pergunta.',
      'Dinheiro que entrou e o app não reconhece não soma na sua renda até você responder.',
      'Prefere conferir um por um? Configurações → Bancos → Mais opções.'] },
    { id: 'periodos', title: 'Extratos com datas repetidas', page: 'config', steps: [
      'Pode mandar extratos que se cruzam. Se um vai até 10/01 e o outro começa em 01/01, o app reconhece os dias em comum e acrescenta só o que é novo.',
      'Dois pagamentos iguais no mesmo dia continuam sendo dois, quando o extrato mostra os dois.',
      'Se faltar um período entre dois extratos, o app avisa quais dias.'] },
    { id: 'cofrinhos', title: 'Cofrinhos, caixinhas e reservas do banco', page: 'liquidez', steps: [
      'O saldo do extrato não inclui o dinheiro que está em cofrinho. Por isso ele é informado à parte.',
      'Fluxo de caixa → Contas → "Cofrinhos", na linha da conta (ou Configurações → Bancos, se for da empresa). Digite o total guardado hoje.',
      'Quando um extrato novo mostrar dinheiro guardado ou retirado, o app ajusta o total. O rendimento não vem no extrato: atualize o valor de vez em quando.',
      'Guardar e retirar não contam como gasto nem renda.'] },
    { id: 'de-quem', title: 'Conta conjunta ou de outra pessoa apareceu no meu app', page: 'liquidez', steps: [
      'Alguns bancos entregam todas as contas em que o seu CPF aparece, inclusive a conjunta que só a outra pessoa usa.',
      'Na conferência dos lançamentos, toque em "Não reconhece estes lançamentos?" e compare o final da conta e os pagamentos com o aplicativo do banco.',
      'Só a outra pessoa usa? Escolha essa opção: nada da conta soma na sua renda, nos seus gastos nem no seu patrimônio, e ela para de pedir conferência.',
      'Usada pelos dois? Escolha "Conjunta" e ajuste a sua parte (%) em Fluxo de caixa → Contas.',
      'Mudou de ideia? Fluxo de caixa → Contas → "De quem é".'] },
    { id: 'bancos', title: 'Conectar bancos (Open Finance pelo Meu Pluggy)', page: 'config', steps: [
      'No navegador, entre em passport.pluggy.ai e crie sua conta gratuita do Meu Pluggy.',
      'Na aba "Carteira", toque em "+ Adicionar conexão" e conecte seus bancos (a autorização é feita no app do próprio banco).',
      'Na aba "Passaporte" → "Gerenciar credenciais" → "Acesso via API": copie o Client ID e gere o Client Secret. Marque os bancos em "Conexões na API".',
      'No Lobeira: Configurações → "Bancos — Open Finance (piloto)" → "Conectar Meu Pluggy". Cole as duas chaves e os códigos dos bancos e toque em conferir.',
      'Depois, diga a qual conta ou cartão do app cada conta do banco corresponde ("vínculos"). As chaves ficam só no seu cofre criptografado.',
      'Para atualizar quando quiser, toque no ícone de banco no topo da tela. Ele aparece depois que há um banco conectado.',
      'O Meu Pluggy conecta só contas do seu CPF. Contas de empresa entram por extrato (veja "Conta da empresa").'] },
    { id: 'pj', title: 'Conta da empresa (PJ)', page: 'liquidez', steps: [
      'Fluxo de caixa → Contas → "Conta da empresa (PJ)": escolha o banco, informe o saldo e toque em "Criar a conta".',
      'Todo mês, toque em "Importar extrato" na linha da conta e siga o passo a passo do banco. Prefira o extrato em planilha (.csv).',
      'Os recebimentos de pacientes são conferidos com Rendas → Medicina: o que já está lá não soma de novo; o que falta entra lá.',
      'Em Configurações → Perfil → "Suas empresas", escreva a razão social como aparece no Pix, mesmo que seja bem diferente do seu nome. O app passa a reconhecer os lucros que ela transfere para você.',
      'O saldo da conta é atualizado pelo saldo final do extrato. O dinheiro da empresa fica fora dos seus totais pessoais (dá para somar em Patrimônio).'] },
    { id: 'cartoes', title: 'Cartões e faturas', page: 'cartoes', steps: [
      'Cadastre o cartão com limite e dia de vencimento. Compras parceladas geram as parcelas futuras sozinhas.',
      'Importe a fatura (PDF ou planilha) todo mês: o app compara com o que você lançou e mostra o que é novo.',
      'Pagar a fatura não é despesa nova (as compras já contaram). No extrato, marque como "Pagamento de fatura".'] },
    { id: 'dividas', title: 'Dívidas, empréstimos e consórcios', page: 'dividas', steps: [
      'Cadastre parcela, parcelas restantes e taxa de juros. Sem a taxa, o app não calcula quitação: um extrato do banco resolve (importe o PDF).',
      'O app mostra quando cada dívida termina e quanto você economizaria quitando antes.',
      'Consórcios ficam na mesma tela, com taxa de administração e reajuste.'] },
    { id: 'invest', title: 'Investimentos, criptomoedas e patrimônio', page: 'investimentos', steps: [
      'Cadastre cada investimento com quantidade e preço médio. Ações, FIIs e criptomoedas têm cotação automática; Tesouro e CDBs, você atualiza com o valor do extrato da corretora.',
      'Patrimônio soma contas, investimentos e bens, menos dívidas.',
      'Se dois investimentos parecerem repetidos, a Conferência sugere juntar. Confira antes: títulos com vencimentos diferentes são investimentos diferentes.'] },
    { id: 'planejar', title: 'Planejar: Mês a mês, Projeções, Independência financeira e Simulador', page: 'mes', steps: [
      'Mês a mês: o que entra e sai em cada mês, com o que já é real e o que é previsão.',
      'Projeções e Independência financeira: quanto o patrimônio pode crescer e quando a renda dos investimentos cobre seus gastos. Tudo depende das Premissas, que você pode mudar.',
      'Simulador de decisões: teste uma compra, um empréstimo ou uma quitação antes de decidir.'] },
    { id: 'conferir', title: 'Conferir os dados: Qualidade dos dados e repetidos', page: 'conferencia', steps: [
      'Conferência → "Qualidade dos dados" lista o que falta ou parece errado (ex.: taxa de juros não informada, conta sem extrato no mês).',
      'Toque em cada ponto para ir direto ao lugar de corrigir, ou em "Está certo assim" quando estiver certo.',
      'Repetidos: o app sugere lançamentos que parecem duplicados. Só junte o que for mesmo a mesma coisa.'] },
    { id: 'backup', title: 'Backup, versões anteriores e desfazer', page: 'config', steps: [
      'Com a sincronização pelo servidor ligada, seus dados já ficam guardados (criptografados) fora do aparelho.',
      'Configurações → "Backup": baixa um arquivo criptografado com todos os dados, para guardar onde quiser.',
      'Configurações → "Versões anteriores dos dados": o app guarda cópias antes de operações importantes (importações, junções). Dá para voltar a uma delas.'] },
    { id: 'problemas', title: 'Problemas comuns', page: null, steps: [
      'O app não mostra a versão nova: feche o app por completo e abra de novo. Ou toque nas suas iniciais → "Verificar atualização".',
      'O código do Authenticator não funciona: ponha a hora do celular no automático e use o código atual (ele muda a cada 30 segundos).',
      'Os valores sumiram (aparecem ••••): toque no olho no alto da tela.',
      'Importei um arquivo errado: Conferência → "Importações feitas" → "Desfazer".',
      'Um banco parou de atualizar: a autorização no Open Finance vence. Reconecte o banco no Meu Pluggy e toque em "Buscar agora" em Configurações → Bancos.',
      'Não achou a resposta? Use o "Contato" no fim desta página.'] },
    { id: 'atalhos', title: 'Atalhos de teclado (computador)', page: null, steps: [
      'Alt/Option + 1 a 9 e 0: vai para as telas, na ordem do menu.', 'N: novo lançamento.', 'B: bloquear agora.', '/: buscar na tabela da tela.', 'Ctrl/⌘ + Z: desfazer.', '?: abre esta ajuda.'] },
  ];
  const topicFor = page => TOPICS.find(t => t.page === page);
  const nav = page => (MF.app.NAV || []).find(x => x[0] === page);

  /* ---------------- contato ---------------- */
  const RISKY = [/\b(?:\d[ .-]?){13,19}\b/, /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, /senha\s*[:=]/i, /\bcvv\b/i, /\btoken\b/i, /client.?secret/i];
  const deviceInfo = () => { const ua = navigator.userAgent || ''; const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad|Macintosh.*Mobile/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'outro';
    const app = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches ? 'app instalado' : 'navegador'; return `${dev} · ${app}`; };
  function compose(kind, text, withInfo, page) {
    const subject = `[${MF.APP_NAME}] ${kind}: ${U.clean(text.replace(/\s+/g, ' '), 60)}`;
    const body = [text.trim(), '', ...(withInfo ? ['—', `Versão do app: ${MF.APP_VERSION}`, `Aparelho: ${deviceInfo()}`, page ? `Tela: ${(nav(page) || [, page])[1]}` : null] : [])].filter(x => x !== null).join('\n');
    return { subject, body };
  }
  function contactCard(fromPage) {
    const st = { kind: 'Dúvida', text: '', info: true };
    const area = h('textarea', { class: 'inp help-msg', rows: 5, placeholder: 'Conte o que aconteceu ou o que você quer saber. Se for um erro: em que tela, o que você tocou e o que apareceu.', 'aria-label': 'Sua mensagem' });
    area.addEventListener('input', () => { st.text = area.value; });
    const check = () => {
      if (st.text.trim().length < 10) { UI.toast('Escreva um pouco mais sobre a dúvida.', 'err'); return null; }
      if (RISKY.some(re => re.test(st.text))) { UI.alertBox('Tire os dados sensíveis', 'A mensagem parece ter número de cartão, CPF, senha ou chave de acesso. Apague essa parte antes de enviar: nunca precisamos dela para ajudar.'); return null; }
      return compose(st.kind, st.text, st.info, fromPage);
    };
    const email = MF.SUPPORT_EMAIL;
    return card('Contato', h('div', { class: 'rev-body' },
      h('p', null, 'Não achou a resposta acima, encontrou um erro ou tem uma ideia? Escreva para nós.'),
      h('label', { class: 'fld' }, h('span', null, 'Assunto'), UI.input('select', st.kind, v => { st.kind = v; }, { options: [['Dúvida', 'Dúvida'], ['Problema', 'Algo não funciona'], ['Sugestão', 'Sugestão'], ['Outro', 'Outro']], label: 'Assunto' })),
      h('label', { class: 'fld' }, h('span', null, 'Mensagem'), area),
      h('label', { class: 'chk' }, UI.input('bool', st.info, v => { st.info = v; }), ' Incluir a versão do app e o tipo de aparelho (ajuda a resolver mais rápido)'),
      UI.note('Nunca escreva senhas, códigos, chaves ou números de cartão ou conta. Seus dados financeiros não são enviados: só o que você escrever.', 'warn'),
      h('div', { class: 'btns' },
        email ? btn('Enviar por e-mail', () => { const m = check(); if (!m) return; location.href = `mailto:${email}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`; }, 'primary', 'mail') : null,
        btn('Copiar a mensagem', async () => { const m = check(); if (!m) return; try { await navigator.clipboard.writeText(`${m.subject}\n\n${m.body}`); UI.toast(email ? `Copiada. Se o e-mail não abrir, cole numa mensagem para ${email}.` : 'Mensagem copiada.', 'ok'); } catch (e) { UI.alertBox('Não deu para copiar', 'Selecione o texto e copie manualmente.'); } }, email ? 'ghost' : 'primary', 'file')),
      email ? h('small', { class: 'muted' }, `O botão abre o seu app de e-mail com a mensagem pronta para ${email}. Você confere e envia.`) : null), { icon: 'mail' });
  }

  /* ---------------- tela ---------------- */
  function topicCard(t, open) {
    const d = h('details', { class: 'help-topic', id: 'ajuda-' + t.id, ...(open ? { open: true } : {}) },
      h('summary', null, h('span', null, MF.w(t.title))),
      h('ol', { class: 'steps' }, t.steps.map(x => h('li', null, MF.w(x)))),
      t.page && nav(t.page) ? h('div', { class: 'btns' }, btn(`Abrir: ${nav(t.page)[1]}`, () => MF.app.go(t.page), 'sm ghost')) : null);
    return d;
  }
  function view(root) {
    const from = ui.helpFrom || null; const focus = ui.helpTopic || (from && (topicFor(from) || {}).id) || null; ui.helpTopic = null;
    let q = ''; const list = h('div', { class: 'help-list' });
    const draw = () => {
      const n = U.norm(q.trim()); const rows = n ? TOPICS.filter(t => U.norm(MF.w(t.title + ' ' + t.steps.join(' '))).includes(n)) : TOPICS;
      list.replaceChildren(...(rows.length ? rows.map(t => topicCard(t, !!n || t.id === focus)) : [h('p', { class: 'muted' }, 'Nada encontrado. Tente outra palavra ou escreva para nós no fim da página.')]));
    };
    const search = h('input', { type: 'search', class: 'inp', placeholder: 'Buscar na ajuda (ex.: banco, senha, imposto, divisão, fatura)', 'aria-label': 'Buscar na ajuda' });
    search.addEventListener('input', () => { q = search.value; draw(); });
    draw();
    root.appendChild(card('Como usar o Lobeira', h('div', { class: 'rev-body' }, h('p', null, 'Guia rápido de cada parte do app, em passos simples. Toque num assunto para abrir.'), h('label', { class: 'search help-search' }, icon('search', 16), search), list), { icon: 'help' }));
    root.appendChild(contactCard(from));
    if (focus) requestAnimationFrame(() => { const el = document.getElementById('ajuda-' + focus); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); });
  }
  MF.views.ajuda = view;
  /** Abre a ajuda no assunto da tela em que a pessoa está. */
  function show(page) { ui.helpFrom = page && page !== 'ajuda' ? page : null; ui.helpTopic = null; MF.app.go('ajuda'); }
  return { TOPICS, show, compose, topicFor };
})();
