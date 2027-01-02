# Changelog

## v1.57.0 (servidor 0.14.0) — 02/01/2027
- **Privacidade e seus dados** (Configurações): onde fica cada dado, quem recebe, por quanto tempo, e como levar, retirar autorização ou excluir.
- **Acessos recentes:** entradas, erros, aparelhos novos e mudanças na conta, por 180 dias, sem endereço de internet. O Painel avisa quando há 5 ou mais erros ou um aparelho novo.
- **Excluir conta e dados:** apaga servidor, cópia no GitHub e aparelho, com senha e código do Authenticator.
- **Correção de segurança no servidor:** o limite de tentativas passou a valer para cada endereço (atrás do proxy, todos dividiam o mesmo), e quem não sabe o usuário não consegue mais trancar a conta de fora.
- Documentos: CONFORMIDADE.md (40 pontos, com o que falta para vender) e PLANO_DE_INCIDENTES.md.

## v1.56.0 — 02/01/2027
- **Nome: Lobeira Finanças.** No menu, na entrada, na aba do navegador e na instalação. O ícone continua com "Lobeira" para não ser cortado.
- **Minhas contas em grupos que abrem e fecham:** contas fixas, contas variáveis, impostos e encargos, contas sazonais, futuras e encerradas, cada um com a quantidade e o total. O aparelho lembra o que ficou aberto.
- **Conta paga só em parte:** quando a conta tem salário, extra e passagem e o pagamento não cobre tudo, o total do mês continua inteiro, a linha mostra "Pago" e "Faltam", e o que falta entra no fluxo de caixa. "Foi só isso" encerra o mês com o valor do banco.
- **Linguagem objetiva no app inteiro**, com termos que têm tradução direta (lista em GLOSSARIO.md): Fluxo de caixa, Patrimônio e dívidas, Planejamento, Administração, Independência financeira, Gastos avulsos, Fontes pagadoras, Qualidade dos dados e outros. "Importar" traz um arquivo; "Juntar" une itens repetidos.
- Plural certo nas mensagens ("3 itens novos", e não "3 item(ns) novo(s)").

## v1.55.1 — 01/01/2027
- O menu do celular mostra o símbolo e o nome Lobeira no topo. Quem adicionar o app à tela de início agora recebe o nome "Lobeira" (antes, "Finanças").
- Perto de feriado e fim de semana, "Paguei" explica que o banco costuma lançar o pagamento só no próximo dia útil, com a data.

## v1.55.0 — 01/01/2027
- **Minhas contas em lista.** A tabela de despesas virou uma lista em grupos: mesmo valor todo mês, muda todo mês, impostos e guias, só em alguns meses e encerradas. Nome inteiro, vencimento, de onde veio a previsão e o valor do mês. Tocar abre a conta: meses anteriores, mudar dados, reajuste, separar, encerrar ou apagar. A tabela completa continua em "Editar em tabela".
- **Gastos do dia a dia com origem.** Cada mês abre a lista do que formou o número. Valores muito acima do habitual ficam à parte, fora da média, e podem ser marcados como parcela, transferência, investimento, fatura ou despesa da empresa. Parcela dividida com sócios e dinheiro que só mudou de conta não contam mais como gasto.
- **Histórico de faturas em PDF** (luz, água, gás): guarda o valor e a data de pagamento de cada mês na conta certa, só a partir do primeiro mês de uso.
- **Primeiro mês no Lobeira** (Configurações → Perfil, ou Despesas): o Painel e as médias começam nele. Nada é apagado; dívidas e compras parceladas continuam usando o que for anterior.
- **Saldo que não bate se resolve sozinho.** O app procura o lançamento que explica a diferença. Achou, ou a diferença é de até R$ 100: segue pelo saldo do banco, explica e não pede nada. Nenhum lançamento é criado. Diferença maior sem explicação continua avisando, com o botão para juntar o extrato.
- Nomes longos aparecem inteiros nas tabelas também no computador.

## v1.54.0 — 01/01/2027
- **Reajuste com histórico.** Ao mudar o valor de uma despesa fixa, o app pergunta a partir de quando vale: deste mês, de outro mês (agendado ou retroativo), só neste mês, ou correção de erro. Os meses que passaram guardam o valor da época. Dá para escolher o mês do reajuste anual, com aviso, e o app pergunta quando o banco mostra dois meses seguidos com valor diferente.
- **Valor fixo mais bônus ou comissão.** Uma despesa pode ter partes que variam: quantidade × valor, porcentagem ou valor livre, do próprio mês ou do anterior. O app descobre a quantidade pelo pagamento no banco, só quando a conta fecha; o que a pessoa informou não é trocado. Mês sem informação repete o último.
- **Empregada doméstica, diarista ou babá em partes.** Salário, extra igual todo mês e passagem por dia útil (pelo calendário, sem feriados nacionais), com a guia do eSocial em conta própria. Um aviso em Despesas abre a separação; os meses anteriores não mudam. Vários Pix para a mesma pessoa são ligados juntos quando a soma fecha.
- **Correção:** a guia do eSocial não é mais confundida com a despesa chamada "doméstica", que recebia o valor da guia no lugar do total.
- Tela única em Despesas → despesa → "Reajuste, bônus e comissão".

## v1.53.1 — 01/01/2027
- **Os meses anteriores não somem mais na virada.** O Painel vai do primeiro mês de uso (ou do extrato mais antigo) até o futuro. Mês fechado mostra o que aconteceu: o que entrou e saiu das contas, para onde foi, a renda e as contas pagas. Sem extrato, avisa em vez de estimar. "Mês a mês" também mostra os meses que passaram e o atual.
- **Perguntas mais claras.** Código do banco ("PIX-RECEB") não aparece mais como nome de pessoa; a conta diz se é poupança; cada linha traz o texto do banco. O app conta o que procurou e, se achar a saída do mesmo valor em outra conta sua, oferece essa resposta primeiro. Pix sem nome não são mais juntados numa pergunta só. Com o servidor 0.13.0, chegam também a mensagem do Pix, o banco de origem e o texto original, quando a conexão traz, inclusive para lançamentos já importados.

## v1.53.0 — 01/01/2027
- **Cofrinho no "Caminho do dinheiro".** Dinheiro guardado ou retirado aparece como "Cofrinhos (nome do banco)", e não mais como "Origem não identificada". Quando o texto do banco não diz, "Dizer de onde veio" mostra cada lançamento; uma resposta vale para os próximos iguais. Print da tela de cofrinhos atualiza o total deles sem mexer no saldo da conta (servidor 0.12.0).
- **O app reconhece qual serviço foi pago** pelos preços e palavras de cada tipo de recebimento, mesmo com a taxa da maquininha já descontada, e aplica a divisão certa. O que já estava lançado só muda com confirmação. Se dois serviços servem, não escolhe.
- **Divisões mais completas:** custos que saem antes de dividir (insumo, ponteira, sala) e imposto próprio por serviço. Em Rendas, "O que é seu em cada serviço" mostra entrada, imposto, taxa, parte dos outros e a sua.
- **Contas que variam repetem o último valor pago**, até o banco ou a guia trazer o valor do mês (antes, média de três meses). Guia que muda de valor é ligada ao pagamento quando só um serve. O boleto lido guarda quem emitiu, para achar o pagamento.
- **"Impostos e encargos: o que vem"** (Despesas): explica cada guia, o vencimento e quanto a lei daria com o faturamento. Regras com data: PIS e COFINS até as vendas de fevereiro de 2027, CBS e IBS de março em diante, presunção do IRPJ/CSLL conforme LC 224/2025 e LC 239/2026. Avisa do trimestral e da troca do PIS/COFINS.
- No celular, nomes em tabelas aparecem inteiros, e a seta não cobre mais o número em "Linhas".

## v1.52.0 — 31/12/2026
- **Previsão que aprende com a renda real** (Rendas → aba do trabalho). O app calcula a média líquida dos últimos 12 meses fechados, depois de impostos, taxas e parte de sócios, e usa as notas emitidas nos meses sem recebimento lançado. Mês atípico pode ser desmarcado. "Usar nas projeções" atualiza o cenário realista e, a partir de 4 meses, o conservador e o otimista.
- **Aviso de fechamento do ano:** entre janeiro e março, "Para fazer agora" sugere atualizar a previsão. Também avisa se a renda real se afastar 15% ou mais da prevista. Nada muda sem você tocar em "Usar".
- **"O que vem pela frente"** (Liberdade financeira): o mês em que cada parcela acaba, quanto libera só na sua parte, o total livre e como fica o seu mês, em média, a cada ano. O maior alívio aparece também no Painel.
- **Mudanças previstas:** renda ou custo futuro, com data para começar e terminar, entra em todas as projeções e na independência financeira.

## v1.51.0 — 31/12/2026
- **"Para fazer agora" no Painel.** Uma lista só, por urgência: contas que vencem hoje ou em até 7 dias, contas vencidas sem pagamento achado, pontos que mexem nos números e perguntas. Cada linha resolve ali. Sem pendências, diz "Tudo em dia" e mostra a próxima conta.
- **Independência financeira no Painel e em Liberdade financeira.** Quanto é necessário, quanto já está investido, em que mês você chega no ritmo de hoje e quanto guardar a mais para chegar em 10, 20 ou 30 anos. Se faltar uma premissa, o app pergunta; não inventa data.
- O necessário considera o seu custo de vida sem parcelas e sem custos do trabalho, e só vale com as dívidas pagas.
- Removido um texto com valor fixo em Metas → Reserva de emergência.

## v1.50.0 — 31/12/2026
- **Um print atualiza o lugar certo.** "Juntar documento ou print" agora lê investimentos (preço médio, quantidade, valor aplicado), criptomoedas, saldos de contas, empréstimos e consórcios. O app acha o item, mostra "era" e "vai ser" e grava só o que ficar marcado. Vários prints de uma vez abrem uma tela só. O que o banco conectado já atualiza vem desmarcado. Requer o servidor 0.11.0.
- **Conferência: "Ver o que é".** Mostra a conta que está fora do app, com tipo, saldo e últimos movimentos, e resolve ali mesmo. Em "Contas e cartões", cada conta também mostra os movimentos.
- Ação sem preço médio: botão para juntar o print direto do aviso.
- Diferença de centavos entre saldo e extrato não pede mais conferência (até R$ 0,99).
- **Menu em quatro grupos:** Dia a dia, O que tenho e devo, Meu futuro e Organizar.
- No celular: botões com pelo menos 44 px de altura, títulos sem corte e quadros sem espaço vazio. Em Investimentos, a carteira vem primeiro. Fórmulas e termos técnicos saíram da frente. O botão + não cobre mais o conteúdo.

## v1.49.0 — 30/12/2026
- **Painel com três saldos.** Em destaque, o total em todas as contas (bancos conectados e últimos extratos enviados, com a parte da empresa indicada). Abaixo, só os bancos conectados e o Livre agora, que continua com a mesma conta.
- O Livre agora negativo é explicado em palavras: quanto falta, até quando e quanto ainda deve entrar. Tocar em cada saldo mostra os detalhes.
- **"Juntar extrato ou print" no menu**, sempre no topo, e também no Painel. No computador, no alto da barra lateral.
- O quadro "Contas e bancos" mostra se há algo a conferir, sem repetir o total.

## v1.48.0 — 30/12/2026
- **Print do extrato:** o app usa o ano certo mesmo quando o print não mostra, avisa e deixa trocar. Antes, um ano lido errado impedia reconhecer o que já estava registrado.
- **O que é novo aparece em destaque** antes de importar, com a contagem do que já estava no app. Se não há nada novo, a tela diz isso.
- **Valor coberto no print** (por um botão flutuante, por exemplo) não é adivinhado: o app mostra qual lançamento já registrado considerou ou pede para digitar.
- **Taxa real do cartão:** no recebimento novo da empresa, informe quanto o cliente pagou; o app calcula a taxa e o imposto sobre o valor cheio. Se o atendimento já estava lançado, dá para ligar os dois sem repetir.
- **Botão "Juntar extrato ou print"** na tela dos bancos, para qualquer banco não conectado. A lista de contas que entram por extrato agora inclui as pessoais.
- Vários prints da mesma conta são lidos juntos, em uma leitura só. Print sem o nome do banco é reconhecido pelos lançamentos iguais.
- Pix de mesmo valor e dia para pessoas diferentes não é tratado como repetido também ao juntar extratos.

## v1.47.0 — 28/12/2026
- **Uma conta para cada guia ou boleto.** "Separar", em Despesas → Fixas, troca uma conta que juntava vários boletos por contas próprias, com modelos para Lucro presumido e Simples Nacional. Aproveita as guias já lidas, não repete conta já cadastrada, guarda a antiga até o mês passado e pode ser desfeita.
- **Imposto sobre o faturamento não é descontado duas vezes.** ISS, PIS, COFINS, IRPJ, CSLL e DAS aparecem nos pagamentos do mês e ligam ao banco, mas não somam nas despesas, porque a receita já é contada sem eles. Na Liquidez e no Livre agora, sai o imposto do que já foi recebido.
- **Valor e vencimento de cada mês:** em "Pagamentos do mês", toque no valor. O quadro agora mostra também o mês seguinte.
- **"Ler guia ou boleto"**: PDF ou números do código de barras, no próprio aparelho, sem IA e sem custo. Valor conferido pelos dígitos do código, que nunca é guardado. DARF, ISS, DAS, eSocial, contas de consumo e boletos de banco.
- Pagamento de imposto é reconhecido pelo nome de quem recebe (Receita Federal, prefeitura, secretaria de Fazenda) e deixa de contar como gasto.
- IRPJ e CSLL trimestrais são divididos pelos três meses que cobrem; enquanto faltar o valor, o mês não é dado como completo.
- Corrigido: a soma das despesas fixas incluía contas já encerradas e usava a estimativa inicial nas que variam.

## v1.46.1 — 28/12/2026
- **Menu lateral no celular:** a página de trás não rola mais com o menu aberto. Era isso que fazia alguns toques não abrirem a opção. Vale para todas as janelas do app.
- O destaque de "mouse em cima" não aparece mais em telas de toque, onde dava a impressão de opção escolhida.
- Opções do menu com cor de texto normal, área de toque maior e ícones destacados; a página atual é a única marcada. No computador, a barra lateral também ficou mais legível.

## v1.46.0 — 27/12/2026
- **Os quadros vêm fechados ao abrir uma tela ou trocar de aba**, para que todas as opções apareçam de uma vez. Enquanto você está na tela, o que abriu continua aberto.
- Quem chega por um atalho, pela Conferência ou pela busca encontra aberto só o quadro procurado.
- "Alertas e insights" e "Saúde dos dados" mostram a quantidade no título, mesmo fechados.
- **"Paguei" em cada conta.** Despesas fixas, dívidas, consórcios e faturas ganham um botão que procura o pagamento nos extratos (Pix, boleto, débito, transferência) e liga à conta do mês. Se houver dúvida, mostra os mais prováveis; dá para marcar mais de um, ou marcar sem extrato.
- O que não deixa dúvida (nome e valor) é ligado sozinho a cada extrato. O app aprende quem recebe cada conta, e tudo pode ser trocado ou desfeito.
- Parcela paga é baixada: o próximo vencimento anda e a quantidade restante diminui. A conta paga sai do Livre agora e não conta também como gasto variável.
- Quadro "Pagamentos do mês" em Despesas e em Dívidas, com o que falta pagar e o que venceu sem pagamento encontrado.
- Corrigido: "Ativa" aparecia desmarcada em despesas ativas; "Parte de…" somava também as contas sazonais.
- **Outras profissões:** recebimento que chega do extrato usa o primeiro tipo da área da pessoa, e não mais "consulta". Categoria e exemplos sem termos médicos em cofres novos.
- "Deixar todos os quadros sempre abertos" (Configurações → Aparência) continua valendo.

## v1.45.2 — 27/12/2026
- **Cópia vazia de uma conta é juntada sozinha** quando a outra, de mesmo nome e titular, tem extrato que confirma o saldo. O app guarda uma cópia antes, avisa e dá para desfazer. Nos outros casos, continua perguntando.
- Patrimônio: um só botão "Importar extrato" por conta. Se houver contas de mesmo nome, o aviso para juntar aparece ali mesmo.
- "Importar extrato" de uma conta com PDF do Mercado Pago já entra naquela conta, sem perguntar de novo qual é.

## v1.45.1 — 27/12/2026
- **Extrato do Mercado Pago em PDF é lido no próprio aparelho**, sem IA e sem custo. Só vale se saldo inicial, entradas, saídas e saldo final fecharem.
- **Importar extrato não cria mais conta repetida.** Se já existe conta desse banco e titular, o app usa a existente ou pergunta. Extrato sem nada novo nunca cria conta.
- **Juntar contas de mesmo nome** mostra de onde veio cada saldo e recomenda o que tem extrato que confirme, em vez de destacar o que não é zero.
- Cofrinhos: os nomes que aparecem no extrato viram sugestão de destino.

## v1.45.0 — 27/12/2026
- **Cofrinhos por destino:** dentro de cada cofrinho dá para separar o dinheiro por origem ou finalidade (ex.: venda de um serviço em sociedade, impostos, reserva). O que chega no extrato vai para o destino padrão, para o recebimento dividido de mesmo valor ou para o nome escrito pelo banco, e pode ser mudado um a um. É só controle: não muda saldo nem renda.
- **Cheque especial já coberto não é mais cobrado.** O banco pode demorar a baixar o valor do limite. Se a conta está positiva, o app entende que foi coberto. Se está negativa, o limite usado aparece junto da própria conta.
- **Duas contas com o mesmo nome** são apontadas na Conferência, com um botão para juntar e escolher o saldo certo. A cópia vazia não pede mais extrato.
- Liquidez: o nome das contas aparece inteiro e diz o que diferencia cada uma; "Dados de" volta a mostrar a hora da busca no banco.

## v1.44.1 — 27/12/2026
- **Conferência não repete mais o que já foi respondido.** Um item a menos na lista, uma pequena variação de valor (até 25% ou R$ 50) ou juntar duas contas repetidas não apagam mais a resposta. Com dois aparelhos alterados ao mesmo tempo, as respostas dos dois valem.
- **Menos perguntas:** saldo e aplicação automática com o mesmo valor são o mesmo dinheiro, e o app conclui isso sozinho. Fatura de R$ 0,00 não é mais apontada como aberta.
- Ao juntar contas ou investimentos, o app mantém os cofrinhos, o preço médio e a escolha sobre a aplicação automática.
- "Rever respostas" cabe na tela do iPhone e pede confirmação antes de apagar.

## v1.44.0 — 26/12/2026
- **"De onde vieram estes R$…?"** ganhou três respostas: **Da minha poupança ou de outra conta minha** (com a lista das suas contas), **Acerto de contas com outra pessoa** e **Outra coisa: escrever**. O texto aparece no Caminho do dinheiro.
- Ao escrever, o app reconhece poupança, banco e acerto. Se o acerto for com o(a) parceiro(a), oferece registrar em Casal, sem repetir um que já exista. Nada disso conta como renda.
- A pergunta explica por que o app não achou sozinho: diz qual poupança não chega pela conexão ou está fora do app. A resposta da última vez vira a primeira opção.
- **Pix de mesmo valor para pessoas diferentes não é mais apontado como repetido.** O app compara o nome de quem recebeu ou enviou e o horário, quando o banco informa. A mesma regra vale ao trazer extratos: um Pix não fica de fora só porque outro, de mesmo valor, já entrou naquele dia.
- Poupança que chega do banco não é mais confundida com a conta corrente do mesmo banco.

## v1.43.1 — 26/12/2026
- Duas contas do mesmo banco não aparecem mais com o mesmo nome: o app diz qual é pessoal, da empresa ou conjunta, qual está ligada ao banco, ou mostra o saldo.
- Lançamentos que vieram da conexão com o banco e ficaram sem conta são reconhecidos pelo nome e pelo final da conta. Se a corretora tem conta digital e de investimento, os próprios lançamentos dizem qual é. A pergunta não chama mais isso de "arquivo".

## v1.43.0 — 26/12/2026
- **"De onde vieram estes R$…?"** agora diz em qual conta entrou e o texto exato do banco. Se houver saída do mesmo valor em outra conta, em dias próximos, ela aparece como primeira opção.
- **Extrato antigo importado sem conta:** o app descobre a conta comparando os lançamentos, ou pelo nome do arquivo. Se não tiver certeza, faz uma pergunta só por arquivo, que resolve todos os lançamentos dele. O que já existe naquela conta não fica repetido.
- Ao passar de uma pergunta para outra, nenhuma opção parece já escolhida.

## v1.42.1 — 26/12/2026
- **Livre agora** passa a contar o dinheiro parado na conta de investimento da corretora, mostrado à parte. Ações, fundos e títulos continuam fora.
- Conta sem ligação com o banco, quando outra do mesmo banco já está ligada, é apontada como possível repetida no "Livre agora", em "Saldos em contas" e em Conferência, com botão para conferir. Nada é apagado sozinho.

## v1.42.0 — 26/12/2026
- **Saldos em contas**, no Painel: um toque mostra o saldo de cada conta, a data do dado, quais estão negativas, corretoras e empresa à parte.
- **Saldo × extrato:** a cada busca nos bancos, o app confere se a mudança do saldo é igual à soma dos lançamentos novos. Se não fechar, diz de quanto é a diferença e se falta entrada ou saída. Uma diferença de uma busca só não gera alerta, porque o banco pode mandar o saldo antes do lançamento.
- **Rendas e dívidas × extrato:** mostra se o salário caiu e se parcelas e faturas vencidas no mês saíram da conta. Só avisa; não muda nenhum número.
- Conta negativa e diferença que durou aparecem também em Conferência.
- Tabelas não se redesenham enquanto alguém digita nelas.

## v1.41.0 — 26/12/2026
- **Livre agora:** o número principal do Painel passa a ser o que está nas contas menos o que vence até o próximo salário. O que já foi recebido não é somado de novo, e renda estimada só conta quando cair. "Ver a conta" mostra cada parcela. Conta que já saiu do banco não é descontada outra vez.
- O antigo "Saldo livre" passa a se chamar **Resultado do mês**: ganhos menos gastos do mês inteiro, sem dizer que o dinheiro está disponível.
- **Para onde foi o dinheiro**, em Rendas → Entradas: o que entrou nas contas em cada mês, para onde saiu e quanto sobrou. Meses fechados ficam como história.
- Perguntas rápidas avisam que a resposta não muda o saldo das contas.
- **Guardado em comum:** "Ver de onde veio" lista cada recebimento dividido, com valor, imposto e taxas, parte dos outros e a sua, e permite corrigir a divisão ali mesmo.
- Depósito escrito "Proventos" ou "Salário", de valor diferente e no mês em que o salário já caiu, conta como extra do emprego. Antes era tomado pelo próprio salário e não somava.
- **Salário e extras** do mesmo pagador aparecem somados num número só. Extras lançadas à mão, de outras fontes, continuam separadas.
- **Correção:** fatura marcada como paga continua valendo como gasto do mês, com o valor da fatura, e não volta a ser descontada nos próximos vencimentos.

## v1.40.0 — 26/12/2026
- **Perguntas rápidas com a lista completa:** quando a mesma pessoa ou empresa pagou várias vezes, aparecem todos os pagamentos, com data e valor. Marque os da mesma natureza e responda; os outros são perguntados em seguida.
- **Ida e volta:** se você enviou e recebeu o mesmo valor em poucos dias, o app avisa, deixa o pagamento separado e sugere que não é renda.
- **Dividir um pagamento:** dá para dizer que só uma parte é renda. O restante não entra nas contas.
- Respostas diferentes para a mesma pessoa não viram regra: o app passa a perguntar a cada pagamento novo (Configurações → Quem me paga). Resposta dada a um pagamento não é trocada por regra nenhuma.
- As respostas podem ser desfeitas na própria janela.

## v1.39.0 e servidor 0.10.0 — 25/12/2026
- **Tabelas que cabem na tela, no app inteiro:** cada coluna tem a largura do que contém. O que não couber sai da linha, do menos para o mais importante, e abre ao tocar na seta. No celular, a linha que ainda assim não couber vira um cartão.
- **Salário e extras:** 13º, férias e reembolsos de quem paga o seu salário entram ali, e não em "Outras receitas". O app reconhece o pagador pelo depósito do salário; se não achar, pergunta uma vez. Outros órgãos (ex.: perícia) continuam em "Outras receitas". Dá para corrigir em Rendas → Contracheque → "Quem paga meu salário".
- **Preço médio de Bitcoin e Ethereum:** estimado pelo histórico da carteira, com a cotação do dia em que cada parte entrou. Aparece como estimativa; o valor pago pode ser corrigido entrada por entrada. O que você digitou nunca é trocado, e se o histórico não fechar com o saldo o campo fica em branco.
- **Venda de cripto sem data** recebe a data do dinheiro que entrou no banco, quando há um único lançamento compatível, e a origem deixa de ser pergunta.
- **Adicionar moeda** pelo nome ou pela sigla: o app acha a cotação. Entradas antigas com o código errado são corrigidas.
- **Correção na sincronização:** uma mudança feita no instante do envio ou do recebimento podia ser dada como enviada e se perder. Agora ela continua pendente e vai no envio seguinte.
- Servidor 0.10.0: rota do histórico da carteira (mempool.space, blockstream.info, Blockscout) e cotação do dia (Binance, Mercado Bitcoin, Coinbase com o dólar do Banco Central). Não grava nem registra chave ou endereço.

## v1.38.0 e servidor 0.9.0 — 25/12/2026
- **Ethereum (só leitura):** com o endereço público (0x…), a quantidade é atualizada sozinha, como no Bitcoin. Conta o ETH da rede principal; staking, outras redes e outras moedas não entram.
- Botões para adicionar Bitcoin e Ethereum já com a cotação ligada.
- Carteira sem nenhum movimento não troca a sua quantidade por zero sem perguntar.
- A saída da carteira só completa uma venda da mesma moeda e de valor compatível com a cotação.
- Servidor 0.9.0: rota do Ethereum (publicnode, com onfinality de reserva). Não grava nem registra o endereço.

## v1.37.0 e servidor 0.8.0 — 25/12/2026
- **Listas com páginas:** 10, 20 ou 30 linhas, à sua escolha, com números de página e botão para as próximas. Vale para todas as listas do app.
- **Ordenar e filtrar:** tocar no título da coluna organiza por ela (de novo, inverte). Nos lançamentos e nas entradas dá para ver só um tipo, categoria, forma de pagamento ou conta, e o total acompanha. No celular há "Ordenar por" e cada lançamento vira uma linha curta que abre ao toque.
- **Despesas → Lançamentos** separa Gastos, Entradas, Entre contas e investimentos e Tudo, com gráficos por forma de pagamento e por categoria. Tocar numa barra filtra a lista.
- **Novos tipos de entrada:** Pix de outra pessoa (é renda, ou é acerto e não soma) e 13º, férias, reembolso ou extra do trabalho. Pix recebido de outra pessoa não é mais tratado como transferência própria.
- **Quem me paga** (Configurações): uma regra por pessoa ou empresa, inclusive "já vem livre de imposto e taxas". Corrige o que já entrou e vale para os próximos. Salário do mesmo pagador não soma em dobro.
- **Caminho do dinheiro:** mostra de onde saiu e para onde foi o dinheiro que só mudou de lugar. Quando um valor alto seu chega sem origem conhecida, o app pergunta uma vez; venda de cripto vai para Criptomoedas → Operações.
- Fatura paga no extrato é marcada como paga no cartão. Duas contas com o mesmo nome no mesmo banco passam a dizer qual é a de investimento e qual é a digital. Contas mostram a data dos dados do banco.
- **Bitcoin (só leitura):** com a chave pública da carteira, a quantidade é atualizada sozinha. Frase de recuperação e chave privada são recusadas no aparelho.
- Servidor 0.8.0: rota da carteira, consulta mempool.space (reserva: blockstream.info). Não grava nem registra a chave.

## v1.36.0 — 25/12/2026
- **Extratos com datas que se cruzam:** o app sabe que período de cada conta já foi trazido. Um extrato de 01/01 a 01/02 depois de outro de 10/12 a 10/01 acrescenta só o que é novo, sem perguntar, e diz o que reconheceu.
- Dentro do período já trazido, o mesmo valor com data deslocada em até 3 dias é reconhecido como o mesmo lançamento. Se faltava algum no extrato anterior, ele entra.
- **Repetidos antigos saem sozinhos** quando há certeza, com cópia de segurança e Desfazer. Sem certeza, o app mostra os pares e pergunta.
- Dois recebimentos iguais no mesmo extrato são dois pagamentos: acabou o aviso "confira se não é o mesmo" nesse caso.
- Avisa quando pode faltar um período entre dois extratos.

## v1.35.0 e servidor 0.7.0 — 25/12/2026
- **O app organiza sozinho o que vem dos bancos:** reconhece transferência entre contas suas, fatura, conta fixa, parcela, investimento, retirada da empresa e compra por categoria (inclusive com a categoria e a loja informadas pelo banco), importa e guarda. A conferência um por um virou opcional.
- **Perguntas rápidas:** só o que o app não tem como saber e que pesa no mês. Uma por pessoa ou loja, dizendo quem é, quando, de que conta saiu, quanto e o histórico. A resposta vale para os iguais, de antes e de depois.
- **Tela "Seus bancos no app"** no lugar de "Vincular bancos": por banco, com o que é cada item e para onde vai. Opções só ao tocar em "Mudar". Conta e cartão sem uso ficam de fora sem perguntar.
- **Cartões trocados:** cartões de parceiros diferentes do mesmo banco (ex.: LATAM e Azul) nunca são ligados um ao outro; ligação errada antiga é corrigida, com cópia de segurança.
- **Painel** mostra só perguntas e pontos importantes; as pendências ficam em Conferência.
- **Juntar extratos** pergunta só o que pesa, com a mesma explicação; o resto fica classificado.
- **Sincronização:** o app recebe a nuvem antes dos ajustes automáticos, e ajuste automático não conta como mudança sua. Se houver mudança real nos dois aparelhos, a tela mostra o que mudou em cada um.
- Servidor 0.7.0: envia o nome da outra parte do Pix e se é a mesma pessoa. O CPF/CNPJ é comparado no servidor e descartado.

## v1.34.0 — 24/12/2026
- **Contas da empresa visíveis em Configurações → Bancos:** quantos lançamentos entraram, de que data a que data, saldo e última importação, com "Importar extrato", "Ver lançamentos" e "Cofrinhos".
- **Cofrinhos, caixinhas e reservas:** o total guardado fica ligado à conta e entra no caixa dela. Extratos novos com dinheiro guardado ou retirado ajustam o total.
- **O mesmo extrato não entra duas vezes:** a busca por repetidos olha as outras contas da empresa no mesmo banco, e adicionar uma conta que já existe oferece usar a atual.
- **Correção do que já entrou em dobro:** aviso em Rendas → Entradas e na Conferência, com a lista dos pares antes de confirmar. Fica uma cópia, as contas repetidas viram uma e os ajustes são mantidos.
- Dois pagamentos reais de mesmo valor e dia contam como dois ao completar um extrato.

## v1.33.2 — 24/12/2026
- **Venda, resgate, amortização e compra de investimento não são renda nem gasto:** novo tipo "Venda ou resgate de investimento". Dividendos, juros sobre capital, cupons e rendimentos continuam somando. O que o app já tinha classificado errado é corrigido uma vez ao abrir, com cópia de segurança e Desfazer.
- **Pix de você para você:** o seu nome é reconhecido mesmo quando o banco corta o fim ("PESSOA DE EXEMP").
- **Repetidos:** o mesmo lançamento vindo do banco e de um extrato sem conta agora aparece em "Possíveis repetidos".

## v1.33.1 — 24/12/2026
- **Descobrir de quem é a conta:** na conferência dos lançamentos do banco, "Não reconhece estes lançamentos?" mostra final da conta, saldo, maiores pagamentos e transferências com o seu nome, e três respostas: só minha, conjunta, ou só a outra pessoa usa.
- **Aplicação automática do saldo** (BB Rende Fácil, Invest Fácil, Aplic Aut Mais, ContaMax…) não conta mais como receita nem despesa, e nem aparece na conferência: entra sozinha, sem somar. Ao abrir, o app corrige uma vez o que ele mesmo havia classificado errado (com cópia de segurança e Desfazer). O rendimento continua sendo renda.
- **Vaivém de nome desconhecido:** a mesma descrição entrando e saindo várias vezes da mesma conta é tratada como provável aplicação automática, para confirmar.
- **Na dúvida, não soma:** entrada a partir de R$ 1.000 que o app não reconhece só vira renda depois do seu "Sim"; senão fica "A confirmar".
- Corrigido: um pagamento real de mesmo valor e data de uma aplicação automática era tomado como repetido e ficava de fora. Avisos falsos de "o mesmo valor saiu da conta" pelo mesmo motivo também acabaram.
- O valor aplicado que o banco informa à parte aparece na Conferência, para somar ao saldo ou confirmar que já está incluído.

## v1.33.0 — 24/12/2026
- **O app se molda a qualquer trabalho** (Configurações → Meu trabalho): modelos por profissão, nome da área, como chamar quem paga e tipos de recebimento próprios. As telas, avisos e a Ajuda usam essas palavras; os dados da pessoa nunca são alterados. Cofre novo pergunta a área no início.
- **Divisões com outras pessoas:** regras com porcentagem ou valor fixo, sobre o valor cheio, depois da taxa ou depois do imposto, com até 8 pessoas ou empresas, exemplo ao vivo e ligação com um tipo de recebimento. Também dá para dividir um recebimento só.
- **Rendas → Acertos:** quanto repassar a cada um, o que está guardado para um gasto em comum e acertos avulsos.
- Mudar uma regra não altera o passado, a não ser em "Aplicar aos já lançados".
- **Dívidas e consórcios com "Minha parte %":** só essa parte entra em saídas, projeções e patrimônio.
- Aba Funpresp só para quem usa; textos que falavam da situação de uma pessoa foram retirados.
- A divisão de tecnologias da 1.31 continua com a mesma conta, agora como regra editável.

## v1.32.0 — 2026-12-24
- **Novo desenho ("extrato privado")**, nos dois modos. Painel com um número principal (Saldo livre), entradas e saídas em barras na mesma escala e os demais indicadores em linhas finas, no lugar das sete caixas coloridas.
- **Noturno:** grafite em camadas, texto claro quente e destaque azul de geada; cores de sinal suaves, usadas só quando informam.
- **Diurno:** papel frio, marinho e champanhe.
- Números e títulos na fonte Spectral (licença OFL, embutida: funciona sem internet e fica igual em iPhone, Mac e Windows). Só a regra de fontes da CSP mudou (`font-src data:`).
- Positivo em verde e negativo em terracota, em tons suaves, em todos os saldos e indicadores; o que é só informação fica neutro.
- Gráficos em tons minerais nos dois modos; as cores gravadas nos dados não mudam.
- Corrigido: "Abrir todos/Fechar todos" ocupava o lugar de um quadro no Painel do computador; setas do mês padronizadas.

## v1.31.0 — 2026-12-24
- **Corrigido:** retiradas de cofrinho/reserva e venda de dólar do Mercado Pago entravam como consulta. Agora são transferência; um botão corrige as que já entraram.
- **Reclassificar em Rendas → Entradas:** nome editável e "O que é" em cada recebimento (consulta, implante, tecnologia…), ou tirar da renda sem apagar do extrato, ou juntar com o que já foi lançado.
- **Parte dos sócios** (`medEntries[].myPct`): em Tecnologia conta só a sua parte, depois do imposto e da taxa (padrão 50%, em Medicina → Cenários e premissas). A parte dos sócios aparece separada e não soma na sua renda.
- **Avisos com resposta:** "Está certo" (não volta mais) e "É o mesmo" (conta uma vez, com a taxa real). Reconhece o recebimento do extrato, já sem a taxa, igual ao lançado à mão pelo valor cheio.
- Texto genérico da maquininha ("Liberação de dinheiro") não é mais aprendido como regra na conta da empresa.
- Relatórios do realizado usam a Medicina líquida (antes, o valor bruto).

## v1.30.0 — 2026-12-24
- **Rendas → Entradas (nova aba):** tudo o que forma "Entradas do mês", item por item, com correção na hora. O número do Painel agora abre essa lista. Itens suspeitos (devolução, transferência, possível consulta em dobro) vêm primeiro, com o motivo.
- **Pix recusado, estorno e devolução:** reconhecidos sozinhos; a volta anula a saída de mesmo valor, sem virar renda nem gasto. Saúde dos dados corrige os que já tinham entrado como receita.
- **"Outro: escrever o que é…"** em "O que é", com escolha de somar ou não (`transactions[].kindNote`).
- **De quem é a conta:** só minha, conjunta (com a minha parte em %), de outra pessoa (não soma nada) ou da empresa. Na vinculação, na conferência, em Liquidez e em Rendas → Entradas.
- **Corrigido:** "Gasto real" somava parcelas e contas fixas pagas pelo banco, o que contaria em dobro em "Usar como orçamento".
- Testes: `tests/e2e-detalhe.test.js`.

## v1.29.2 — 2026-12-24
- **Corrigido:** entrada do banco classificada como "Outra receita" agora soma em "Entradas do mês" (Painel, Mês a mês e Relatórios do mês atual). Antes só aparecia nos relatórios de meses passados. Salário e receita extra marcados assim por engano não somam em dobro.
- **Painel → "O que entrou no mês":** mostra o que soma, o que entrou no banco e não soma, e o motivo. "Ver" abre os lançamentos para corrigir.
- "Medicina (estimativa)" aparece quando não há consulta lançada no mês e o valor é só previsão.
- **Saúde dos dados:** avisa quando os lucros recebidos da empresa passam da renda lançada em Medicina (provável consulta faltando).

## v1.29.1 — 2026-12-24
- **Contas repetidas do banco:** o app reconhece quando a busca criou uma cópia de uma conta que você já tinha com outro nome (ex.: "XP — conta digital" e "XP · XP ••3198"). Distingue digital de investimento pelo nome, tipo e lançamentos, e propõe juntar, sem perder lançamentos nem a ligação com o banco.
- Depois de reconectar um banco, o código antigo não impede mais a conta juntada de atualizar.
- Liquidez → Contas: botão **"É repetida?"** para juntar à mão.
- Conta criada pela busca ganha nome que diz o que é e nunca repete um nome existente. Nos seletores, nomes iguais mostram o saldo.
- **Os dois lados da transferência** entre contas são reconhecidos e explicados na conferência do banco.
- Testes: `tests/e2e-contas.test.js`.

## v1.29.0 — 2026-12-23
- **Botão de banco no topo**, em todas as telas: um toque faz "Buscar dos bancos agora". Só aparece com banco conectado; pulsa durante a busca. No celular, o aviso "Salvo ✓" virou só "✓" para dar espaço.
- **Suas empresas** (Configurações → Perfil, e no cadastro da conta PJ): razão social como aparece no extrato, mesmo sem relação com o nome do titular. Reconhece nome cortado pelo banco. Da empresa para você = lucro; de você para a empresa = transferência.
- **Quadros que abrem ao toque** em todo o app (`03c-quadros.js`): Configurações vira um menu, com uma linha explicando cada quadro; nas outras telas, o principal vem aberto e o resto fechado. Lembra a escolha neste aparelho, tem "Abrir todos/Fechar todos", e atalhos e Conferência abrem o quadro certo. Impressão sai completa. Quem preferir liga "sempre abertos" em Aparência. O Simulador, que é uma sequência, não dobra.
- Extrato da empresa: Pix do próprio titular ou de outra empresa dele não vira recebimento de paciente.

## v1.28.0 — 2026-12-23
- **Lançamentos do banco: entradas com opções de entrada.** "O que é" agora mostra só o que faz sentido: numa entrada, Lucros da minha empresa (isento), Recebimento de paciente (lança em Medicina), Já está em Rendas, Outra receita ou Transferência. A categoria de gasto só aparece em despesas.
- **Lucros da empresa** (`kind: 'lucro'`): não somam como renda, porque a renda já conta em Medicina. O total do ano aparece em Relatórios. Pix de empresa com o nome do titular e transferência conta da empresa → conta pessoal são reconhecidos sozinhos.
- Pagamento ao banco que emite um cartão cadastrado vem como provável fatura, pedindo confirmação. Parcela de dívida ou consórcio cadastrado e financiamentos vão para Dívidas.
- A escolha feita nessa tela é lembrada nas próximas buscas e vale para os iguais da lista (exceto recebimento de paciente).
- No celular, a conferência do banco e dos extratos vira cartões, sem rolar para o lado.
- Despesas → Lançamentos: coluna "O que é", para corrigir depois de importado.
- Corrigido: receita extra já lançada em Rendas não era reconhecida no extrato.
- Testes: `tests/e2e-entradas.test.js`.

## v1.27.0 + servidor 0.6.0 — 2026-12-23
- **Juntar extratos**: vários arquivos de uma vez (OFX, CSV, Excel, PDF ou foto), de bancos diferentes, pessoais e da empresa. Descobre banco e conta (código do banco, formato, nome; aprende pelo número da conta), confere os saldos, não repete o que já está no app e atualiza o saldo. Uma conferência só, com as dúvidas agrupadas por descrição; a resposta é lembrada nos próximos extratos.
- Reconhece transferências entre as próprias contas (inclusive empresa → pessoal), pagamento de fatura, aplicação/resgate, salário do contracheque, receita extra e Medicina: nada conta em dobro. Dois pagamentos reais iguais no mesmo dia continuam sendo dois.
- Corrigido: na planilha do Mercado Pago (valor já líquido), os recebimentos novos em Medicina tinham a taxa da maquininha descontada outra vez. Agora entram com taxa zero.
- Lembrete de juntar extratos (7, 15 ou 30 dias) na Saúde dos dados. Contas que vêm do banco conectado não são cobradas.
- **Aparelhos com acesso** (Configurações): lista com último acesso, nome e "Remover" (pede o código). Desparear também tira o acesso no servidor.
- **Código do Authenticator para abrir o app** (opcional): sempre que a senha for pedida, a cada 7 ou a cada 30 dias. Sem internet, abre se um código foi conferido ali há menos de 7 dias.
- Servidor 0.6.0: `/v1/devices`, `/v1/devices/name`, `/v1/devices/remove`, `/v1/account/verify`; gravação de aparelhos em fila (um removido não volta por acesso simultâneo); a leitura de extrato informa tipo da conta, 4 últimos dígitos e PF/PJ.
- Inclui tudo da 1.26.1 (não publicada separadamente).
- Testes: `server/devices.test.mjs`, `tests/e2e-lote.test.js`, `tests/e2e-aparelhos.test.js`.

## v1.26.1 — entra junto na v1.27.0
- **Conferência item a item**: cada repetido tem "Conferir este" (compara só aquele par: "É o mesmo", "São diferentes" ou "Agora não") e "Não é repetido"; faturas antigas têm "Marcar como paga" e "Está certo assim" por item; valores digitados, preço médio e quantidade também se confirmam um a um. Os botões do quadro inteiro continuam, agora com "(todos)" e "Todos estão certos". Um item confirmado só volta se o valor dele mudar.
- Corrigido: "Está certo assim" e as conexões do Meu Pluggy eram gravados como mudança secundária e podiam se perder quando outro aparelho sincronizava. Agora contam como alteração sua.
- Corrigido: "Desfazer" restaurava também os carimbos de sincronização antigos; com a sincronização ligada, a nuvem podia trazer de volta o que tinha sido desfeito.
- Aparelho já pareado com o servidor, mas ainda sincronizando pelo GitHub: o aviso agora aparece em todas as telas (antes, só em Configurações, com a nuvem verde).

## v1.26.0 + servidor 0.5.2 — 2026-12-22
- **Conferência leva ao lugar exato**: na Saúde dos dados, o quadrado inteiro virou botão e cada ponto lista os itens envolvidos (fatura, investimento, conta, lançamento…). Tocar num item abre a tela certa (inclusive aba e mês), rola até a linha, destaca o campo a corrigir e mostra uma barra com o que fazer e "Voltar à Conferência" (volta ao mesmo ponto). O mesmo vale para "Pendências e divergências". No Painel, "pontos para conferir" e "dados pendentes" abrem já no quadro correspondente.
- Corrigido: atualizar à mão o valor de um investimento ou o saldo de uma conta agora grava a data; antes o aviso "sem data" continuava mesmo depois de atualizado.
- **Bancos: motivo certo quando um banco para de chegar.** Antes, qualquer recusa num banco aparecia como "Credenciais da Pluggy recusadas", mesmo com as chaves funcionando. Agora o servidor separa: chaves recusadas no login da Pluggy (gerar novo secret) × banco não liberado para as chaves ("Conexões na API" desmarcada ou banco reconectado com código novo) × banco não encontrado × indisponível. A Saúde dos dados mostra o passo a passo de cada caso.
- Servidor 0.5.2: se a chave temporária da Pluggy vencer no meio da busca, renova e tenta de novo uma vez (antes, o banco aparecia como recusado).
- **Casal editável**: em "Partes fixas", Total, "Eu" e a parte do(a) parceiro(a) se corrigem tocando no valor (mudar uma parte ajusta a outra; a parte dele(a) nunca passa do total). Despesa de valor variável: o Total corrige o valor real do mês. O lápis abre a ficha completa (nome, total, parte, vencimento, "dividir até"); a lixeira oferece "Parar de dividir" (a despesa continua em Despesas) ou "Excluir a despesa". Botão "Registrar acerto de R$ X" já com o saldo pendente.
- No celular, as tabelas do Casal viram cartões (rótulo à esquerda, valor à direita, lápis e lixeira visíveis), em vez de esconder colunas à direita (nova opção `stack` da tabela).
- **Ajuda e suporte** (menu ☰, ícone "?" no computador, tecla ?): 18 assuntos em passos simples — primeiros passos, aparelhos e Authenticator, segurança, lançar, rendas e impostos, despesas, casal, importar documentos, bancos (Meu Pluggy), conta PJ, cartões, dívidas, investimentos, planejamento, conferência, backup, problemas comuns e atalhos —, com busca e botão para abrir a tela de cada assunto. A ajuda abre no assunto da tela em que a pessoa está.
- **Fale com a gente**: assunto + mensagem, com versão do app e tipo de aparelho (opcional). Barra mensagem com número de cartão, CPF, senha ou chave. Envia por e-mail (abre o app de e-mail com a mensagem pronta) quando `MF.SUPPORT_EMAIL` estiver definido; sempre dá para copiar.
- Conta da empresa: passo a passo do Mercado Pago com os menus do app ("Ir ao extrato" → "Consultar transações" → três pontos → "Gerar extrato da conta" → .csv) e o aviso de usar o app do Mercado Pago, não o do Mercado Livre.
- Testes: `tests/e2e-ajuda.test.js` (25).

## v1.25.0 + servidor 0.5.1 — 2026-12-22
- **Extrato conferido antes de importar**: o app confere saldo inicial + entradas − saídas = saldo final (e os totais do resumo, quando o extrato tem). Se a leitura deixou lançamentos de fora (ex.: a IA trouxe só as entradas), aparece "A conta do extrato NÃO fecha", com a diferença, e o app pede confirmação antes de importar — sugerindo a planilha (.csv/.xlsx), lida no aparelho, sem IA.
- **Saldo da conta pelo extrato**: opção "Atualizar o saldo de <conta> para R$ X (saldo final do extrato)", marcada por padrão. A planilha do Mercado Pago traz o saldo no resumo do topo; outras planilhas, pela coluna de saldo. Desfazer a importação devolve o saldo anterior.
- **Conta da empresa × Rendas → Medicina (sem renda nem imposto em dobro)**: no extrato de uma conta PJ, cada recebimento é comparado com Medicina (mesmo valor bruto, ou bruto menos a taxa da maquininha, em até 7 dias). Os que já estão lá ficam "Já está em Medicina" (não somam de novo) e mostram a qual lançamento correspondem; os novos viram lançamentos em Medicina (bruto, recebido, forma de pagamento pela descrição), onde o imposto continua pela porcentagem ou pelas guias, como antes. Nas saídas: "Imposto" e "Taxa da maquininha" não são descontados outra vez; "Transferência para você" não é despesa.
- O que entra e sai numa conta da empresa não conta como renda nem gasto pessoal (relatórios do mês e gasto por categoria).
- O PDF mandado pelo botão "Importar extrato" de uma conta já chega à revisão com a conta escolhida.
- Servidor 0.5.1: a IA é instruída a listar todas as entradas E saídas, o saldo inicial e final e os totais; a conferência automática checa saldo e totais (se não fecha, o modelo mais forte relê). Limite de resposta 16 mil tokens (extratos longos).
- Testes: `tests/e2e-extrato.test.js` (17); `server/test.mjs` +3.

## v1.24.0 — 2026-12-22
- **Conta da empresa (PJ) guiada**: botão "Conta da empresa (PJ)" em Liquidez diária → Contas, em Configurações → Bancos e em Patrimônio (que agora convida "Tem empresa (CNPJ)?"). O assistente explica por que a PJ não vem pelo Meu Pluggy, deixa escolher o banco (Mercado Pago, PagBank ou outro), cria a conta já como Empresa (PJ) com o saldo informado e mostra, passo a passo, onde baixar o extrato naquele banco — com o botão "Escolher o arquivo do extrato", que abre a importação já ligada à conta.
- Cada conta PJ ganha o botão **Importar extrato** (na tabela de contas e em Patrimônio → Empresa). A Saúde dos dados lembra quando uma conta da empresa está sem extrato no mês.
- **Extrato em planilha (CSV/Excel)**: novo leitor genérico (Mercado Pago, PagBank e outros) — acha o cabeçalho mesmo depois de um bloco de saldos, aceita `;` ou `,`, números `1.234,56` ou `1,234.56`, datas `dd/mm/aaaa`, `dd-mm-aaaa`, `aaaa-mm-dd` e datas do Excel, coluna única de valor ou Crédito/Débito, e usa o identificador da transação para não duplicar. Planilhas sem data/valor são recusadas (nada é inventado).
- Repetidos: títulos do Tesouro com **vencimentos diferentes** (ex.: IPCA+ 2035 × 2045) não são mais sugeridos como repetidos (antes era a v1.23.1, não publicada).
- Testes: `tests/e2e-pj.test.js` (15) com extrato fictício no formato do Mercado Pago; `e2e-dups` +1.

## v1.23.0 — publicado em 21/12/2026
- **Vínculos repetidos corrigidos**: vínculos salvos por versões antigas que mandavam dois itens do banco para o mesmo item do app (ex.: cartões LATAM e XP gravados no cartão Azul) agora são refeitos ao abrir "Vincular de novo": fica com o destino quem de fato combina, e os outros ganham sugestão nova, marcada em amarelo para conferir. O aviso ao salvar diz quais itens estão repetidos e oferece "Voltar e corrigir".
- **Proteção**: enquanto houver destino repetido, a busca diária não sobrescreve saldos, faturas nem valores desses itens (um não apaga mais o outro). A Saúde dos dados mostra o problema com o botão "Vincular de novo". Faturas vindas do banco passam a guardar de qual cartão do banco vieram.
- **Assistente "Conectar Meu Pluggy" refeito** com os nomes reais das telas (passport.pluggy.ai: "Abrir minha Carteira", aba "Carteira" → "+ Adicionar conexão", aba "Passaporte" → "Gerenciar credenciais", "Conexões na API", "Copiar"): tudo numa tela só — Client ID, secret e os códigos de todos os bancos —, com botão **Colar** em cada campo (lê o que foi copiado; o celular pede permissão). Reconhece os códigos mesmo colados com texto em volta, guarda o que já foi colado se algo der errado e confere chaves e bancos de uma vez. Avisa do limite de 5 conexões grátis e que contas de CNPJ não aparecem no Meu Pluggy.
- Testes: `e2e-meupluggy` refeito para o assistente único, `e2e-dups` +5 (vínculos repetidos).

## v1.22.0 + servidor v0.5.0 — publicado em 21/12/2026
- **Conectar Meu Pluggy** (Configurações → Bancos): cada pessoa usa a **própria conta gratuita** do Meu Pluggy. Assistente em 4 passos (criar a conta, conectar os bancos lá, ativar "Acesso via API", colar Client ID e Client Secret); o app confere na Pluggy antes de aceitar e, em seguida, já abre "Adicionar banco". Sem terminal e sem depender das credenciais do dono do servidor.
- As duas chaves ficam **só dentro do cofre criptografado** da pessoa (sincronizam cifradas entre os aparelhos dela). A cada busca, o servidor as usa e descarta: não grava, não registra em log, não devolve. Ficam fora do histórico de alterações e protegidas contra pacotes de correção. **Desconectar** apaga as chaves do cofre.
- Com o Meu Pluggy conectado, "Bancos conectados", "Adicionar banco" e "Remover" usam as conexões **da pessoa** (guardadas no cofre dela, não no servidor). Sem ele, continua valendo a configuração do servidor (`sudo mfin-pluggy`).
- Buscar os bancos sem nenhuma conexão: em vez de erro técnico, o app explica e oferece "Conectar Meu Pluggy".
- Servidor 0.5.0: rota `POST /v1/bank/with` (conferir chaves, conferir conexão, listar, buscar) com limite por hora; `/health` informa `bankWith`. Testes: `server/bank-with.test.mjs` (13) e `tests/e2e-meupluggy.test.js` (16). Correção de teste: espera as gravações pendentes antes de conferir os arquivos do servidor.

## v1.21.0 + servidor v0.4.0 — publicado em 21/12/2026
- **Adicionar banco pelo app** (Configurações → Bancos → **Bancos conectados** → **Adicionar banco**): assistente em 4 passos — abre o Meu Pluggy, você conecta o banco lá (Open Finance oficial), libera a conexão em "Acesso via API" e cola na Lobeira só o ID da conexão (o app reconhece o ID mesmo no meio de outro texto). O servidor confere na Pluggy antes de gravar; nada de terminal. A lista mostra cada banco, se é pessoa física ou empresa, a situação e até quando vale a autorização; dá para remover o que foi adicionado pelo app.
- **Contas e cartões da empresa (PJ)**: coluna **Titular** (Pessoal/Empresa) em Contas e Cartões; conexões de empresa criam contas/cartões já como PJ. O caixa e os cartões da PJ ficam à parte dos seus totais pessoais (o Painel mostra "empresa R$ … (à parte)"); em **Patrimônio → Empresa (PJ)** há a opção de somar. Faturas e parcelas de cartão PJ não entram nas saídas pessoais; lançamentos de conta/cartão PJ entram como **Profissional**. Importação de extrato OFX pergunta de qual conta é.
- **Saúde dos dados** (topo da Conferência; o Painel mostra "N ponto(s) para conferir"): repetidos; o que um banco informa e não está ligado a nada no app; valores digitados que nenhum banco atualiza; ações sem preço médio; quantidade × cotação que não bate; faturas antigas "abertas"; conexão com erro ou autorização perto de vencer; uso de cheque especial. Cada ponto tem o botão que resolve e **Está certo assim** (o app lembra — e volta a perguntar se a situação mudar). Inclui a **conferência banco × app** por instituição.
- **Aparelho desatualizado só para leitura**: ao trocar o GitHub pelo servidor, o app deixa um aviso (cifrado) no GitHub; um aparelho esquecido lá passa a ficar só para leitura até entrar pela conta — sem criar dados conflitantes. Ajustes técnicos (tema, conexão) continuam liberados.
- Servidor 0.4.0: rotas `/v1/bank/items` (listar/adicionar/remover), `bank-items.json` (600, só id/rótulo/data), CORS com DELETE, `consentExpiresAt` nos dados dos bancos. Correção: IDs técnicos (UUID com muitos dígitos) não são mais confundidos com número de cartão na limpeza de dados pessoais.
- Esquema de dados 2 (migração automática; ver `DATA_SCHEMA.md`).
- Testes: `server/bank-items.test.mjs` (17), `tests/e2e-saude.test.js` (31), motor +10 (PJ), `e2e-servidor` +2, ajustes em `e2e-dups`.

## v1.20.0 — publicado em 21/12/2026
- **Painel clicável**: cada quadro abre a tela que explica o número — Patrimônio líquido → Patrimônio; Entradas → Rendas; Saídas, Saldo livre e Taxa de poupança → Mês a mês; Endividamento → Dívidas; Em contas → Liquidez diária, já rolando até a lista de contas (que pisca para mostrar onde está). Funciona com mouse, toque e teclado (Enter), com uma seta discreta "›" no canto e descrição para leitor de tela. Os quadros das outras telas continuam como estavam.
- **Aparelho que já tem a Lobeira entra pela conta**: em Configurações → Servidor próprio, o botão **Entrar com minha conta (Authenticator)** conecta o aparelho com usuário, senha e código — sem código de terminal e sem apagar o app. Em seguida o app pergunta qual cofre fica (o do servidor ou o deste aparelho); a versão anterior fica guardada.
- **Aviso em todas as telas** quando o aparelho ainda sincroniza pelo GitHub (os dados podem estar desatualizados se os outros já usam o servidor), com o botão **Passar para o servidor**.
- **Repetidos**: dois lançamentos que o próprio banco (ou o mesmo extrato/PDF) lista separados — como duas cotas de consórcio pagas no mesmo dia — aparecem desmarcados, com a explicação "o banco mostra como dois lançamentos — confira".
- Lembrete de backup some enquanto o aparelho sincroniza pelo servidor (que guarda as 30 versões anteriores); volta se a sincronização parar por mais de 3 dias.
- Testes: `tests/e2e-painel.test.js` novo (computador e celular), `e2e-conta` com o aparelho antigo entrando pela conta no servidor de verdade, `e2e-dups` com o caso das duas cotas.

## v1.19.0 — publicado em 21/12/2026
- **Vínculos do Open Finance mais seguros** (o que gerou cópias na 1ª busca real):
  - sem correspondência clara, o padrão agora é **Ignorar** — o app nunca cria conta, cartão ou investimento novo sozinho;
  - posição **zerada** (ex.: ação vendida) vem como Ignorar, com o motivo;
  - **cheque especial/limite** (empréstimo sem parcelas) vem como Ignorar e não vira dívida;
  - investimentos pelo **código** (ITUB4) e Tesouro pelo **tipo + vencimento** (NTN-B → IPCA+, LFT → Selic, LTN → Prefixado);
  - contas e cartões pelo **final do número** e pelo **nome do produto** antes do nome do banco (Itaú LATAM ≠ Itaú Azul); contas de mesmo nome (duas da XP) desempatam pelo saldo mais próximo e **nunca** recebem o mesmo destino;
  - cada opção mostra o valor atual do item no app; aviso antes de salvar se dois itens do banco apontarem para o mesmo destino;
  - ações: **quantidade e preço** vêm do banco, para a cotação não recalcular com a quantidade antiga.
- **Conferência → Repetidos (duplicidades)**: procura investimentos, contas, cartões, dívidas e lançamentos repetidos; mostra lado a lado, marca só os de alta confiança e junta tudo numa alteração (Desfazer volta). Ao juntar, lançamentos, faturas e vínculos dos bancos passam para o item que fica. Não junta itens que recebem dados de itens diferentes do banco, nem títulos do Tesouro diferentes.
- Faturas: o banco registra só a fatura fechada mais recente (o histórico já pago não é mais regravado como "aberta"). As que ficaram abertas nas versões anteriores aparecem na Conferência com o botão **Marcar como pagas**.
- Lançamentos novos do banco: resumo antes de conferir (grupos e quantos já estavam no app), títulos "1 de N" e grupos de cartão sem compras (só o pagamento) deixam de aparecer.
- Sincronização: aviso quando o aparelho está pareado com o servidor mas ainda sincroniza pelo GitHub (os aparelhos deixariam de se encontrar), com botão para passar ao servidor.
- Ao passar para o servidor com um cofre já existente lá: mostra a data de cada um e deixa escolher **Usar o do servidor** ou **Enviar os deste aparelho** (antes só havia a primeira opção). Nada se perde: o servidor guarda as 30 versões anteriores. `e2e-servidor` ampliado (69 verificações).
- Teste novo `tests/e2e-dups.test.js` (26 verificações, dados fictícios) no CI; `e2e-bancos` ajustado.

## Servidor v0.3.1 — publicado em 21/12/2026
- **`sudo mfin-pluggy` mais à prova de erro**: pede cada dado separadamente e repete o que chegar vazio ou incompleto; remove espaços e marcas invisíveis de colagem; mostra o que recebeu (Client ID mascarado, só o tamanho e o fim do secret, cada banco com nome); pede os bancos um por vez (não precisa montar a linha no Bloco de Notas); **confere na Pluggy** se Client ID + Client Secret são aceitos antes de gravar (se não forem, nada é gravado).
- O comando agora mora em `server/mfin-pluggy.sh` (instalado pelo `helpers.sh`) e tem teste próprio (`server/pluggy-cmd.test.mjs`, 12 verificações com uma Pluggy simulada).

## v1.18.0 + servidor v0.3.0 — publicado em 20/12/2026
- **Entrar com minha conta** (aparelho novo ou reinstalado): usuário + senha + código de 6 dígitos do app Authenticator. O aparelho recebe um acesso próprio, baixa o cofre ainda criptografado e o abre com a senha — os dados chegam atualizados, sem backup em arquivo. Já entra sincronizando pelo servidor.
- **Configurações → Conta e acesso com Authenticator**: ativar (mostra QR code e a chave para digitar sem câmera; confirma com o primeiro código), refazer (novo celular ou nova senha; pede o código atual) e desativar. Ativar passa este aparelho a sincronizar pelo servidor.
- Segurança: a senha nunca sai do aparelho. Dela se deriva uma chave de ACESSO (PBKDF2-SHA256, 600 mil iterações, sal "lobeira-auth:v1:<usuário>") diferente da chave do cofre; o servidor guarda só um hash scrypt dela e o segredo TOTP (RFC 6238). Códigos aceitos com tolerância de ±30 s e uso único; 5 erros bloqueiam por 15 min (dobra a cada série); limite de 20 tentativas por hora por endereço.
- QR code gerado no próprio app (`src/js/03b-qr.js`, sem bibliotecas), conferido com leitor de QR.
- Servidor 0.3.0: `server/account.mjs`, rotas `/v1/login` e `/v1/account*`; `/health` informa `login` e a versão. Testes: `server/account.test.mjs` (34, incluindo vetores da RFC 6238) e `tests/e2e-conta.test.js` (20, com o servidor real: notebook ativa, aparelho novo entra, mudança volta ao notebook, senha nunca enviada).
- Cartão "Usar no iPhone ou iPad como app" atualizado (Lobeira, Entrar com minha conta, aviso sobre apagar o ícone).

## v1.17.0 — publicado em 20/12/2026
- **Menu do usuário** no canto superior direito: um círculo com as iniciais (do nome do Perfil ou do usuário) abre um menu com a aparência (Aparelho, Horário, Dia, Noite), Meu perfil, Ocultar/mostrar valores, Fazer backup agora, Sincronização e servidor, Segurança e bloqueio automático, Todas as configurações, Verificar atualização e **Bloquear agora** (a tecla B continua funcionando).
- A barra de cima ficou mais limpa: o botão de lua/sol e o cadeado foram para o menu.
- Acessível: abre e fecha pelo teclado (setas, Home/End, Esc devolve o foco ao botão), fecha ao clicar fora e respeita "reduzir movimento".
- **Barras de rolagem finas e discretas**, que acompanham o modo diurno, o noturno e o menu lateral escuro (antes, a barra padrão do Windows destoava).
- Teste `e2e-tema` ampliado (27 verificações) e testes antigos ajustados para bloquear pelo menu.

## v1.16.0 — publicado em 20/12/2026
- **Nova marca: Lobeira.** O lobo-guará, com as cores reais (pelagem ruiva, crina e focinho pretos, gola creme), dentro da lobeira madura — a fruta-do-lobo, com a coroa em estrela do cálice. Lema: *Plante hoje. Viva livre.*
- Nome do app, título da aba, nome na tela inicial do iPhone (manifest) e mensagens passam a usar "Lobeira".
- Símbolo e logotipo desenhados em vetor no próprio app (`src/js/03a-marca.js`, montados pelo DOM, sem imagens nem fontes externas). O logotipo é a Lora SemiBold convertida em contornos (licença OFL); o pingo do "i" é a coroa da lobeira.
- Ícones novos (app, tela inicial e versão adaptável do Android) e favicon (aba do navegador), gerados a partir de `src/brand/`.
- Pesquisa no INPI (busca exata "LOBEIRA", 20/12/2026): nenhum registro nas classes 09, 36 e 42.
- Sem mudança de funcionamento nem de dados (o formato do backup é o mesmo; o campo `app` do backup passa a dizer "Lobeira").

## v1.15.0 — publicado em 20/12/2026
- **Novo visual de marca**, com os modos que já existiam (claro, escuro e automático, que segue o iPhone):
  - **Diurno — marinho + champanhe**: fundo marfim, menu lateral marinho, botões marinho, destaque champanhe (logo, item ativo do menu, botão "+").
  - **Noturno — grafite + azul petróleo**: fundo grafite, destaque azul petróleo, texto escuro sobre os botões (contraste adequado).
  - Títulos, nomes dos cartões e números dos indicadores em serifada do sistema (New York no iPhone/Mac; Georgia/Palatino no Windows) — sem baixar fontes; números com algarismos tabulares.
  - Ganho/perda em verde e vermelho mais sóbrios; fim do roxo e dos gradientes.
  - Ícone do app: marinho com a linha de tendência champanhe; cor da barra do navegador acompanha o modo.
- **Aparência à escolha do usuário** (Configurações → Aparência), com 4 opções: *Automático — segue o aparelho* (padrão; acompanha o claro/escuro do iPhone, iPad ou computador), *Automático — pelo horário* (noturno a partir de 18:00 e diurno a partir de 06:00, ajustáveis), *Sempre diurno* e *Sempre noturno*. O botão de lua/sol no topo fixa um modo na hora e avisa como voltar ao automático. A escolha vale já na tela de senha.
- Botão de calendário dos campos de data acompanha o modo noturno (antes ficava branco).
- Novo teste de navegador `tests/e2e-tema.test.js` (19 verificações), incluído no CI.
- Sem mudança no formato dos dados (campo novo `settings.themeNight`, preenchido com o padrão).

## v1.14.0 + servidor v0.2.0 — 20/12/2026 — PILOTO
- **Bancos — Open Finance (piloto, uso pessoal via Meu Pluggy)**: Configurações → "Bancos — Open Finance (piloto)".
  - 1ª busca: você vincula cada conta, cartão, investimento e empréstimo do banco a um item do app (ou cria novo / ignora). Sugestões por nome, código e final do contrato.
  - Automático (uma vez por dia ao abrir o app, ou "Buscar agora"): saldo das contas, valor dos investimentos, total das faturas **fechadas** e saldo devedor/parcelas restantes dos empréstimos vinculados (origem "banco").
  - Para conferir: lançamentos novos da conta (tela do extrato) e do cartão, por fatura (tela da fatura, com parcelas futuras). O que já veio por PDF/extrato/digitação com outra descrição (mesmo valor, data ±2 dias, mesma conta/cartão) não aparece de novo; lançamentos pendentes ficam de fora.
  - "Ver dados recebidos": diagnóstico do que chegou de cada banco (para validarmos o piloto com dados reais).
- **Servidor v0.2.0**: rota `GET /v1/bank` (aparelho pareado; 20/hora): busca na Pluggy (auth com chave temporária reaproveitada; `/items`, `/accounts`, **`/v2/transactions`** com cursor — o `/transactions` antigo sai em 31/12/2026 —, `/bills`, `/investments`, `/loans`), só leitura, período máx. 365 dias, **remove dados pessoais** (CPF/CNPJ, titular, número completo de conta/cartão/contrato → só 4 últimos dígitos, dados do pagador) e **não grava nada**. Um banco com erro não derruba os outros. `/health` informa `bank`.
  - Comando novo `sudo mfin-pluggy` (Client ID, Client Secret sem eco, Item IDs). Comandos de administração movidos para `server/helpers.sh` e reinstalados a cada `mfin-atualizar` (que agora roda também `server/bank.test.mjs`).
- Testes: `server/bank.test.mjs` (22, Pluggy simulada com dados pessoais fictícios para provar a remoção), `tests/e2e-bancos.test.js` (19 no navegador).

## v1.13.0 + servidor v0.1.6 — 20/12/2026
- **PDF com senha** (ex.: fatura do Itaú): o app pede a senha e abre o arquivo **no aparelho** (senha errada → pede de novo). A senha não é guardada no cofre nem enviada ao servidor.
  - Modelo que o aparelho conhece (fatura Itaú, contracheque JF, extratos BB) → leitor local, sem IA e sem custo — inclusive se você escolher "Ler documento com IA".
  - Outro modelo → as páginas viram imagens no aparelho (até 12) e só as imagens vão para a IA; o PDF trancado nunca sai.
- **Várias fotos = um documento**: escolha várias fotos de uma vez ou fotografe página por página ("Adicionar página" / "Ler agora"); a IA lê todas juntas (até 12 páginas).
- Servidor v0.1.6: `/v1/extract` aceita `files: [{ mime, data }, …]` (até 12 imagens) e avisa a IA que são páginas do mesmo documento.
- Fixture fictício `tests/fixtures/fatura-itau-ficticia-senha.pdf` (senha de teste 1234). Testes: +3 no servidor, +12 no navegador.

## v1.12.0 + servidor v0.1.5 — 19/12/2026
- **Conta mensal de valor variável** (eSocial/encargos de empregado, energia, água…): marque "O valor muda todo mês". O app guarda o valor real de cada mês (`actuals`) e, para os meses seguintes, usa a média das últimas 3 guias (ou a estimativa digitada, se ainda não houver guia). Despesas → Fixas ganhou as colunas "Varia", "Real <mês>" e "Próximos meses". Lendo a guia do mês seguinte, "Atualizar" registra o valor real daquele mês sem criar outra conta.
- **Impostos da PJ sobre o faturamento (ISS, PIS, COFINS, IRPJ, CSLL, DAS) não viram despesa**: a receita médica já sai líquida da alíquota. A guia é registrada como imposto pago na competência; Rendas → Medicina → **Impostos da PJ (guias pagas)** mostra impostos ÷ faturamento (alíquota efetiva real) e oferece usar a média como premissa. Em mês completo (guia municipal + federal, ou DAS — ou marcado à mão), o imposto real substitui a porcentagem.
- Guia de **13º** vai direto para lançamento avulso (a pagar).
- Servidor v0.1.5: a IA informa a natureza da guia (faturamento × folha × PF), o período (mensal, trimestral, anual, 13º) e a composição (código, descrição, valor); conferência automática da composição.
- Testes: +12 no motor, +3 no servidor, +14 no navegador.

## v1.11.0 + servidor v0.1.4 — 19/12/2026
- **Conta fixa mensal ou só este boleto?** Boletos, guias de imposto ainda não pagas e notas de serviço pagas perguntam como entram nas finanças. "Conta fixa mensal" cria a despesa fixa (entra todo mês na projeção e na liquidez); se já existir uma parecida (nome, valor, vencimento), o app mostra e oferece **atualizar** em vez de duplicar.
- **Categoria nova na hora**: os formulários de despesa, despesa fixa e compra no cartão têm "…ou crie uma categoria nova" (ex.: Contador, Eletrônicos, Presentes). A IA sugere a categoria quando o documento deixa claro; se ela já existir, é usada; senão vem pré-preenchida como nova, e você pode trocar.
- **Nota/cupom de compra por foto** (NFC-e, cupom fiscal, DANFE, recibo): estabelecimento, data, total, desconto, forma de pagamento, parcelas, itens e categoria. Débito/Pix/dinheiro → despesa; crédito → compra no cartão (parcelas), e a fatura importada depois usa a mesma categoria sem contar a compra de novo (a fatura tem prioridade no mês).
- **Nota fiscal de serviço**: pergunta se você emitiu (receita médica) ou pagou (despesa, ex.: contador).
- Servidor v0.1.4: esquema da IA com `cupom_compra`, `category_hint`, `service` e `recurring`; conferência automática do cupom (itens − desconto = total).
- Testes: +9 no motor (categorias e detecção de conta fixa), +3 no servidor, +11 no navegador.

## v1.10.0 + servidor v0.1.3 — 19/12/2026
- **Configurações → Servidor próprio**: testar conexão, parear o aparelho com o código do `sudo mfin-codigo` (o token fica dentro do cofre cifrado), desparear.
- **Ler documento com IA** (PDF ou foto; foto vira JPEG de até 2400 px no aparelho): resumo da leitura (tipo, emissor, confiança, conferência automática, observações; campo ausente = "não consta") e depois a conferência de sempre:
  fatura de qualquer cartão → mesma tela da fatura Itaú (cartão escolhido pelo emissor); extrato de empréstimo → atualização da dívida campo a campo; contracheque → tela do contracheque; extrato bancário → tela do OFX; DARF/guias → despesa (planejada se não paga); boleto/conta → despesa planejada; nota fiscal → receita médica; informe de rendimentos → lembrete.
- PDFs que os leitores do aparelho não conhecem (e PDFs digitalizados) e fotos escolhidas em "Importar" passam a **oferecer a leitura por IA**. Primeira vez em cada aparelho: explicação e confirmação.
- **Sincronização pelo servidor** (opcional, no lugar do Gist): o mesmo envelope cifrado, com controle de versão (If-Match/etag) para nunca sobrescrever outro aparelho; o que é do aparelho (pareamento, forma de sincronizar) não é copiado dos outros.
- **Fim do conflito falso**: atualizações automáticas de cotações/indicadores não contam como alteração sua; se só elas diferem, o app recebe a versão da nuvem sem perguntar.
- Servidor v0.1.3: aceita o envelope do app (`iv` + `ct`), recusa cofre com dados abertos.
- CSP: `connect-src` inclui `https://financas-api.drmateussoares.com`.
- Testes: +17 no motor (sincronização e mapeamento da IA, sem inventar valores), +3 no servidor, novo `tests/e2e-servidor.test.js` (32 verificações no navegador com servidor simulado, incluindo o que sai do aparelho).

## servidor v0.1.2 — 18/12/2026
- Gravações do servidor em fila, com nome temporário único: duas gravações simultâneas (ex.: "último acesso" do aparelho) não disputam mais o mesmo arquivo. Era isso que fazia um teste falhar de vez em quando no servidor real (sobrava um `.tmp` no momento da conferência).
- O instalador ignora o `\r` e espaços que a caixa "Paste into terminal" acrescenta ao domínio.
- Testes: +2 (gravações concorrentes sem `.tmp`; filtro do domínio); 10 execuções seguidas sem falha.

## servidor v0.1.1 — 18/12/2026
- Corrige o Caddyfile gerado pelo instalador: blocos abertos e fechados na mesma linha (`request_body { … }`, `log { … }`) eram recusados pelo Caddy 2.6 do Ubuntu, e o HTTPS não subia.
- O instalador agora roda `caddy validate` antes de reiniciar o Caddy e mostra o erro, se houver.
- Testes: +2 em `server/test.mjs` (formato do Caddyfile e validação antes do reinício).

## v1.9.0 — 18/12/2026
- **Taxa da maquininha nos ganhos da medicina**: tabela de taxas (Pix, débito, crédito à vista, 2–6x, 7–12x) em Rendas → Medicina; cada recebimento tem forma de pagamento e parcelas (e pode sobrepor a taxa). Líquido = bruto − imposto − taxa.
- Meses projetados e recebimentos sem forma de pagamento (ex.: importados das notas) usam a **taxa média**: calculada sozinha dos últimos 6 meses de lançamentos com forma de pagamento, ou a premissa digitada (com "voltar ao automático").
- Lucro efetivo da medicina, liquidez diária, projeções e "faturamento de equilíbrio" passam a descontar a taxa.
- Testes: +10 no motor (valores à mão) e +3 no navegador.

## servidor v0.1.0 — 18/12/2026
- `server/`: servidor sem dependências (Node ≥ 18): pareamento de aparelhos por código, leitura de PDF/imagem por IA (Haiku → Sonnet se a conferência falhar), cofre cifrado com controle de conflito e histórico, CORS só para o app, limite de uso, remoção de CPF/CNPJ/cartão da resposta, nada do arquivo é gravado.
- `server/install.sh`: instalação idempotente no Ubuntu 24.04 (Lightsail) com HTTPS automático (Caddy), serviço isolado (systemd), firewall, atualizações de segurança, comandos `mfin-chave`, `mfin-codigo`, `mfin-atualizar` e atualização diária a partir da `main` (só quando `server/` muda e os testes passam).
- Testes: `server/test.mjs` (24, IA simulada), no CI.

## v1.8.1 — 17/12/2026
- **Novo leitor de PDF: DDC — Documento Descritivo de Crédito** (extrato de empréstimo/consignado do Banco do Brasil, inclusive com página girada): parcela, parcelas a vencer, próximo e último vencimento, dia do débito, taxa a.m./a.a., CET, valor financiado/solicitado, soma das parcelas e **valor para quitar hoje** (cotação do banco, com data). Confere internamente se próximo vencimento + parcelas a vencer bate com o último vencimento; avisa parcelas em atraso. Nome, CPF, agência, conta e número completo do contrato não são guardados.
- Reconhece a dívida também pelo valor da parcela (ex.: consignado de terceiro pago por você).
- Testes: +5 de PDF (DDC fictício) e +1 no navegador.

## v1.8.0 — 16/12/2026
- **Cotações automáticas da B3** (ações, FIIs, BDRs, ETFs) via brapi.dev com token gratuito do usuário (guardado no cofre, mostrado mascarado): 1×/dia ao abrir, opção a cada 30 min no pregão, ou manual. Sem token, só os ativos de teste da brapi.
- **Criptomoedas** atualizadas sozinhas a cada ~10 min com o app aberto (CoinGecko).
- **Indicadores do Brasil** (Banco Central/SGS): IPCA 12 meses, CDI e Selic, atualizados toda semana. Premissas automáticas: inflação = IPCA, caixa = CDI, rentabilidade dos investimentos = média ponderada da carteira (renda fixa ≈ CDI; renda variável = premissa do usuário). Digitar um valor fixa a premissa; "voltar ao automático" religa.
- Atualizações automáticas não entram no desfazer nem no histórico e não redesenham a tela enquanto se digita.
- **Relatórios**: meses passados mostram só o que foi registrado (contracheques, receitas recebidas, lançamentos) — nada estimado; mês atual e futuros são previsão a partir do saldo de hoje.
- **Dívidas**: plano mês a mês de quanto do valor extra vai para cada dívida (avalanche, bola de neve, liberação de caixa); textos explicando "só as parcelas" e "amortizar rende (garantido)"; plural correto ("1 parcela restante").
- Extrato do banco não vira pendência mensal: com taxa e parcelas restantes o app calcula saldo e quitação; pendência só se faltar a taxa.
- "parcelas em ser" (jargão do extrato) → "parcelas a vencer" nas anotações existentes.
- Correção: a palavra "null" aparecia na tela de dívidas (e podia aparecer em outras telas) — novo `UI.put` ignora vazios.
- "Crescimento medicina" → "Crescimento da renda profissional" nas premissas.
- CSP: `connect-src` inclui brapi.dev e api.bcb.gov.br.
- Testes: `tests/e2e-mercado.test.js` (serviços externos simulados) e +3 no motor; os testes de navegador simulam os serviços externos.
- `PRODUCT.md`: plano para transformar o app em produto comercial.
- Rendimento esperado da renda variável começa em 8% a.a. (ajustável de 0 a 100%).
- Correção: ao abrir um formulário, o cursor não é mais puxado para o primeiro campo se você já começou a digitar em outro.

## v1.7.1 — 16/12/2026
- **Correção — datas**: os campos de data e de mês/ano nativos do navegador gravavam a cada tecla (o navegador considera "0001" um ano válido enquanto se digita), redesenhavam a tela e perdiam o foco; os números seguintes iam para os atalhos e trocavam de página. Cada navegador (Chrome, Safari, iPad) se comportava diferente.
  - Agora todo campo de data é um campo de texto com máscara **dd/mm/aaaa** (mês/ano: **mm/aaaa**): só números, as barras entram sozinhas, teclado numérico no iPhone/iPad.
  - Grava só ao sair do campo ou com Enter, e apenas datas reais com ano entre 1900 e 2199; data incompleta ou inexistente (ex.: 31/02) é recusada, o campo pisca em vermelho e volta ao valor anterior.
  - Botão de calendário ao lado abre o seletor nativo do aparelho, quando disponível.
- **Atalhos**: trocar de aba agora é **Alt/Option + número** (número sozinho fora de um campo não troca mais de página); atalhos de letra são ignorados logo após sair de um campo.
- Conferência aponta datas já gravadas com ano inválido.
- Teste novo: `tests/e2e-datas.test.js` (digitação tecla a tecla, inclusive a sequência relatada, em tela de computador e de iPad).

## v1.7.0 — 16/12/2026
- **Simulador**: quitar com investimentos **agora ou num mês futuro** ("esperar e fazer em…"); **amortização parcial** (reduzir parcela ou prazo); premissas só da simulação (rendimento esperado dos investimentos, gastos do dia a dia); gráfico do saldo de investimentos; alertas de reserva abaixo do mínimo e de falta de dinheiro; aviso quando o rendimento não está definido (0% favorece quitar).
- **Receitas recorrentes** (ex.: parcerias sem nota fiscal): entram como estimativa nos meses futuros; o mês corrente usa o que foi lançado.
- **Gastos do dia a dia**: o app calcula a média real dos últimos meses a partir das faturas/extratos importados e oferece "usar como orçamento"; texto explicando o que entra.
- **Notas fiscais**: o app lembra a escolha "lançar como recebida" na importação.
- Motor: `simEndYM`, `cashEvents`, `variableActuals`, `recurringOn`; correção do passivo em quitações simuladas no futuro.
- Testes: +12 no motor (total 84), simulador e2e ampliado.

## v1.6.0 — 15/12/2026
- **Simulador de decisões** (nova aba): novo empréstimo (valor recebido, parcelas, parcela → custo efetivo calculado) ou uso de investimentos/caixa; escolha das dívidas a quitar (valor de quitação editável); forma de pagar o novo (só parcela, extra fixo ou toda a sobra acima da reserva). Compara hoje × decisão (déficit do ano, menor saldo de investimentos, mês em que sai do vermelho, patrimônio em 3 datas, juros) e, quando há amortização extra, também × "mesma disciplina sem o novo empréstimo". Nada é gravado.
- Motor: `rateFromPayment` e empréstimo simulado (`newLoan`) dentro da projeção, com amortização extra fixa ou automática.
- Testes: 8 novos no motor (valores calculados à mão) e `tests/e2e-simulador.test.js`.

## v1.5.0 — 15/12/2026
- **Importação de PDF no aparelho** (pdf.js 6.2.108, Apache-2.0, cópia fixa em `src/vendor/`, carregada só ao importar e guardada para uso offline):
  - contracheque da Justiça Federal (mensal e gratificação natalina): rubricas, bruto/descontos/líquido conferidos com o rodapé, comportamento de cada rubrica copiado do mês anterior (pelo código) ou sugerido, opção de atualizar o prazo dos consignados;
  - fatura do Itaú em PDF: compras das duas colunas, ignora pagamentos e "próximas faturas", ano deduzido da emissão, categoria do banco aproveitada, soma conferida com o total;
  - extrato de operação do Banco do Brasil (consignados e financiamentos): taxas, CET, parcelas restantes, saldo devedor, término — mostra "no app × no extrato" e só altera os campos marcados; guarda apenas o final do nº do contrato.
- Gratificação natalina não substitui mais o contracheque mensal usado nas projeções.
- Testes: `tests/pdf.test.mjs` (16) e `tests/e2e-pdf.test.js` (15) com PDFs fictícios no mesmo layout.

## v1.4.0 — 15/12/2026
- **Sessão**: "Manter conectado neste aparelho" (padrão 12 h; chave AES como CryptoKey **não exportável** no IndexedDB, nunca a senha). Bloqueio por inatividade e ao sair: padrão 30 min, configuráveis (inclui "Nunca"). "Bloquear agora" desconecta. Atualizar o app não pede senha.
- **Histórico de versões do cofre**: até 20 cópias cifradas no aparelho (diária + antes de importar, aplicar correções, receber da nuvem, atualizar); restauração em Configurações.
- **Importação no aparelho**: fatura Itaú (XLSX), livro de NFS-e (XLSX, sem nomes/CPF de pacientes, anuladas excluídas), extrato OFX; categorias sugeridas, duplicados detectados, parcelas futuras criadas, conferência antes de gravar, desfazer por importação.
- **Liberdade Financeira** (nova aba): compromissos por mês e ano, liberação acumulada, % da renda comprometida, superávit estrutural, investir 25/50/75/100% do liberado, impacto de nova dívida ou quitação.
- **Liquidez**: 30/60/90/365 dias, resumo semanal/mensal, "posso gastar a mais sem comprometer", "falta para não ficar negativo", confirmados × estimados.
- **Dívidas**: estratégia "maior liberação de caixa primeiro". **Medicina**: ticket médio. **Privacidade**: botão para ocultar valores.
- **Testes**: `tests/e2e-fase2.test.js` (29 verificações) e 3 testes novos do motor; arquivos de importação fictícios em `tests/fixtures/`.

## v1.3.0 — 15/12/2026
- **Privacidade**: removido `LEIA-ME.md` (continha valores financeiros reais usados como exemplo de teste); textos do app sem nomes de pessoas; `_redirects` removido (sem efeito no GitHub Pages).
- **Segurança**: proteção anti-clickjacking em JavaScript (GitHub Pages não permite `frame-ancestors`/`X-Frame-Options`); botões de modal contra clique duplo; Enter envia formulários.
- **Repositório**: código-fonte (`src/`), build (`tools/build.py`), testes com dados fictícios (`tests/`), documentação para colaboração entre agentes, `.gitignore` bloqueando arquivos de dados.
- **CI**: GitHub Actions roda build + verificação de integridade + testes.

## v1.2.0 — 15/12/2026
Botão *Atualizar app* (verificação automática via `version.json`), seletor de todos os meses no Painel, `connect-src 'self'`.
## v1.1.0 — 15/12/2026
Aba *Mês a mês*; *Aplicar correções do Claude* (pacotes `mfin-patch`).
## v1.0.1 — 15/12/2026
Ícone de sincronização; busca automática de alterações de outro aparelho.
## v1.0.0 — 15/12/2026
Versão inicial: cofre cifrado, 15 módulos, PWA, sincronização opcional via Gist.
