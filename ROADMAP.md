# Roadmap

Legenda: 🗓 Planejado · 🔧 Em desenvolvimento · ✅ Implementado · 🧪 Testado · ⏳ Aguardando aprovação · 🚀 Publicado

## Fase 1 — Segurança e privacidade
- 🚀 Privacidade, acessos recentes, exclusão da conta e plano de incidentes (v1.57.0)
- 💡 Antes de vender: coluna "Antes de vender" de CONFORMIDADE.md (jurídico, cobrança, contratos, dados separados por cliente, backup externo, teste de invasão)
- 🚀 Lobeira Finanças, grupos de contas e linguagem objetiva (v1.56.0)
- 💡 Tradução: tirar os textos do código para arquivos por idioma, seguindo GLOSSARIO.md
- 🚀 Minhas contas em lista, origem dos gastos, histórico de faturas e saldo que se resolve sozinho (v1.55.0)
- 🚀 Reajuste com histórico, bônus, comissão e empregada doméstica em partes (v1.54.0)
- 🚀 Meses passados no Painel e no Mês a mês; perguntas com conta, texto e pistas do banco (v1.53.1)
- 🚀 Cofrinho no caminho do dinheiro, serviço reconhecido pelo preço, divisão com custos e impostos pela lei (v1.53.0)
- 🚀 Previsão pela média real, parcelas que acabam e mudanças previstas (v1.52.0)
- 🚀 Painel com "Para fazer agora" e independência financeira (v1.51.0)
- 🚀 Print atualiza investimento, saldo, empréstimo e consórcio; Conferência mostra o que é cada item; menu em grupos (v1.50.0, servidor 0.11.0)
- 🚀 Painel com três saldos e atalho para juntar extrato no menu (v1.49.0)
- 🚀 Print do extrato: ano certo, só o que é novo, taxa real e botão na tela dos bancos (v1.48.0)
- 🚀 Guias e boletos separados, leitura sem IA e imposto sem contar em dobro (v1.47.0)
- 🚀 Menu lateral: toque confiável e opções legíveis (v1.46.1)
- 🚀 "Paguei": pagamento achado no extrato e parcela baixada (v1.46.0)
- 🚀 Quadros fechados ao abrir cada tela (v1.46.0)
- 🚀 Cópia vazia de conta juntada sozinha (v1.45.2)
- 🚀 Extrato do Mercado Pago em PDF lido no aparelho e sem conta repetida (v1.45.1)
- 🚀 Cofrinhos por destino, limite já coberto e contas de mesmo nome (v1.45.0)
- 🚀 Conferência não repete o que já foi respondido (v1.44.1)
- 🚀 Origem do dinheiro com poupança, acerto e texto livre (v1.44.0)
- 🚀 Perguntas com a conta e o texto do banco; extrato sem conta (v1.43.0)
- 🚀 Saldos em contas e conferência com os extratos (v1.42.0)
- 🚀 Livre agora e destino do dinheiro (v1.41.0)
- 🚀 Perguntas rápidas com lista, ida e volta e divisão (v1.40.0)
- 🚀 Tabelas que cabem na tela, salário e extras, preço médio pela carteira (v1.39.0)
- 🚀 Listas com páginas e filtros, quem me paga, caminho do dinheiro e carteira de Bitcoin (v1.37.0)
- 🚀 Extratos por período, sem repetir nem perguntar (v1.36.0)
- 🚀 Bancos organizados sozinhos, perguntas rápidas e sincronização sem falso conflito (v1.35.0)
- 🚀 Remover dados reais do repositório (LEIA-ME) e nomes do código (v1.3.0)
- ⏳ Saneamento do histórico (force push) — **aguarda autorização**
- 🚀 Auditoria de criptografia, sincronização, hospedagem (SECURITY.md)
- 🚀 Anti-clickjacking em JS; Enter nos formulários; clique duplo bloqueado
- 🚀 Código-fonte, build, testes sintéticos e documentação no repositório
- 🚀 CI no GitHub Actions (build/integridade, varredura de segredos, testes)
- 🗓 Proteção de branch na `main` (configuração do dono)

## Fase 2 — Confiabilidade
- 🚀 Histórico local de versões do cofre (20 cópias cifradas) + restauração (v1.4.0)
- 🚀 "Manter conectado neste aparelho" (chave não exportável, validade configurável); tempos de bloqueio configuráveis (v1.4.0)
- 🚀 Cópia automática antes de importação, correção, atualização e recebimento da nuvem (v1.4.0)
- 🗓 Revisão do cofre (contador de revisão) na sincronização; indicador de alterações pendentes
- 🗓 Testes WebKit (Safari) automatizados
- 🗓 Valores monetários em centavos inteiros nas somas críticas

## Fase 3
- 🚀 Simulador de decisões: empréstimo para quitar dívidas, quitar com investimentos, amortização extra, comparação com a mesma disciplina sem empréstimo (v1.6.0) — Automação
- 🚀 Importar OFX com detecção de duplicidade (FITID) e conferência (v1.4.0) · 🗓 CSV
- 🚀 Importar XLSX da fatura Itaú e relatório de NFS-e (sem nomes de pacientes), com desfazer (v1.4.0)
- 🚀 Importar PDF: contracheque JF (mensal e natalina), fatura Itaú, extrato de operação BB — pdf.js local (v1.5.0)
- 🚀 Previsão 30/60/90/365 dias, resumo semanal/mensal, "quanto posso gastar", confirmados × estimados (v1.4.0) · 🗓 conciliação previsto × realizado

## Fase 4 — Planejamento
- 🚀 Painel **Liberdade Financeira** (liberação por mês/ano, % comprometida, superávit estrutural, 25/50/75/100% investidos, impacto de nova dívida/quitação) (v1.4.0)
- 🚀 Estratégia "maior liberação de caixa" (v1.4.0) · 🗓 amortização recorrente
- 🚀 Ticket médio (v1.4.0) · 🗓 lucro, margem, sazonalidade, ponto de equilíbrio
- 🗓 Previdência e independência financeira (RPPS + Funpresp + Benefício Especial com parâmetros manuais e fontes oficiais)

## Fase 5 — Experiência premium
- 🗓 Face ID via WebAuthn PRF (com teste em iPhone real)
- 🚀 Ocultar valores (v1.4.0) · 🗓 dashboard personalizável, pesquisa global
- 🗓 Relatórios trimestrais/semestrais, XLSX
- 🗓 Notificações (limitações de Web Push no iOS: requer app instalado e servidor de push)

- 🚀 Simulador: quitar com investimentos agora/depois, amortização parcial, premissas da simulação (v1.7.0)
- 🚀 Receitas recorrentes sem nota; média real de gastos do dia a dia (v1.7.0)
- 🗓 Medicina: previsto × realizado mês a mês e crescimento sugerido a partir do histórico
- 🚀 Cotações automáticas B3 (brapi) e cripto; IPCA/CDI/Selic do Banco Central; premissas automáticas (v1.8.0)
- 🚀 Relatórios sem meses passados inventados; plano mês a mês do valor extra das dívidas (v1.8.0)
- 🗓 Bolsas EUA/Europa (provedor global) e conversão de moedas
- 🗓 Idiomas (i18n: pt-BR, en, es) e regras por país
- 🗓 Nome da renda profissional configurável em todas as telas (hoje "medicina" em parte delas)
- 🚀 Identidade visual: diurno marinho + champanhe, noturno grafite + azul petróleo; aparência à escolha (segue o aparelho, pelo horário, fixa) (v1.15.0)
- 🚀 Nome e marca: Lobeira — lobo-guará na lobeira (v1.16.0) · 🗓 registro no INPI (marca mista, classes 09, 36 e 42), domínios e perfis
- 🗓 Produto comercial — ver PRODUCT.md

## Fase B — Servidor próprio (Lightsail, São Paulo)
- 🚀 Trabalho personalizável, divisões e acertos para qualquer usuário (v1.33.0)
- 🚀 Novo desenho, etapa 1: cores, tipografia, Painel (v1.32.0)
- 🚀 Reclassificar recebimentos, parte dos sócios, avisos com resposta (v1.31.0)
- 🚀 Entradas item por item, Pix recusado, texto livre, conta conjunta ou de outra pessoa (v1.30.0)
- 🚀 Receitas do banco nas entradas do mês e quadro "O que entrou" (v1.29.2)
- 🚀 Contas repetidas do banco e os dois lados da transferência (v1.29.1)
- 🚀 Botão de banco no topo e cadastro das suas empresas; quadros que abrem ao toque (v1.29.0)
- 🚀 Entradas do banco com opções de renda e lucros da empresa (v1.28.0)
- 🚀 Juntar extratos em lote, aparelhos com acesso e código no dia a dia (v1.27.0)
- 🚀 Casal editável, Ajuda e suporte, passo a passo do Mercado Pago (v1.26.0)
- 🚀 Extrato conferido (saldo inicial + entradas − saídas = final), saldo da conta pelo extrato e recebimentos da PJ conferidos com Medicina (v1.25.0)
- 🚀 Conta da empresa (PJ) guiada + extrato em planilha CSV/Excel (v1.24.0)
- 🚀 Vínculos repetidos corrigidos + assistente com as telas reais e botão Colar (v1.23.0)
- ⏳ Botão "Conectar com Meu Pluggy" (app parceiro) — depende de resposta da Pluggy
- 🚀 Conectar Meu Pluggy — chaves da própria pessoa no cofre (v1.22.0 / servidor 0.5.0)
- ⏳ Planos: ligação com os bancos como recurso do plano mais caro
- 🚀 Adicionar banco pelo app + PJ + Saúde dos dados + aparelho só leitura (v1.21.0 / servidor 0.4.0)
- ⏳ Conectar banco dentro do app (Pluggy Connect) — depende do plano comercial da Pluggy
- 🚀 Painel clicável + aparelho antigo entra pela conta + aviso de aparelho no GitHub (v1.20.0)
- 🚀 Vínculos inteligentes do Open Finance + Repetidos (duplicidades) + faturas antigas do banco (v1.19.0)
- 🚀 Entrar com minha conta: usuário + senha + Authenticator, cofre chega criptografado e abre no aparelho (v1.18.0 / servidor 0.3.0) · 🗓 revogar aparelho pelo app, lista de aparelhos conectados
- 🚀 Servidor: pareamento por código, leitura por IA (Haiku → Sonnet), cofre cifrado com etag/histórico, HTTPS (servidor v0.1.0–0.1.2)
- 🚀 App ↔ servidor: Configurações → Servidor próprio (pareamento), "Ler documento com IA" (PDF e foto) com conferência por tipo, oferta automática para PDFs não reconhecidos, sincronização pelo servidor (v1.10.0 + servidor v0.1.3)
- 🚀 Sincronização: cotações automáticas não abrem mais "conflito" (v1.10.0)
- 🚀 Conta fixa × avulsa na leitura por IA, categoria nova na hora, nota/cupom de compra por foto (v1.11.0 + servidor v0.1.4)
- 🚀 Conta mensal de valor variável; impostos da PJ pelas guias com alíquota efetiva real (v1.12.0 + servidor v0.1.5)
- 🚀 PDF com senha aberto no aparelho; várias fotos num documento só (v1.13.0 + servidor v0.1.6)
- 🚀 Open Finance (piloto pessoal, Meu Pluggy): saldos/investimentos/faturas/empréstimos automáticos + lançamentos para conferir (v1.14.0 + servidor v0.2.0)
- 🗓 Open Finance comercial: avaliar custo (Pluggy/Belvo/intermediários), regras do BC para receptores de dados, plano pago
- 🗓 Primeiro acesso de um aparelho novo direto pelo servidor (hoje: pelo Gist ou backup, depois pareia)
- 🗓 Revogar aparelho pelo app; painel de uso/custo da IA
