# Meu Financeiro — guia de uso

## O que tem neste pacote

| Arquivo | Para que serve | Vai para a internet? |
|---|---|---|
| `index.html` | O app inteiro (HTML + CSS + JS num arquivo só) | Sim |
| `sw.js`, `manifest.webmanifest`, ícones | Faz o iPhone tratar o site como app e funcionar offline | Sim |
| `_headers`, `_redirects`, `robots.txt` | Cabeçalhos de segurança e bloqueios (Netlify) | Sim |
| `dados-iniciais-mateus.json` (enviado à parte) | Sua base inicial, **sem criptografia** | **NUNCA.** Importe uma vez e apague |

## 1. Colocar no ar (grátis, uns 5 minutos)

**Netlify (mais fácil)**
1. No computador, descompacte `meu-financeiro-site.zip` numa pasta.
2. Acesse **app.netlify.com/drop** e crie uma conta grátis.
3. Arraste a **pasta** descompactada para a página. Em segundos aparece um endereço como `https://nome-aleatorio.netlify.app`.
4. (Opcional) Em *Site configuration → Change site name*, troque por um nome que você lembre.
5. Para atualizar no futuro: *Deploys → arraste a pasta nova*. Seus dados não são afetados (eles ficam no aparelho, não no site).

**GitHub Pages (alternativa):** crie um repositório, envie os arquivos da pasta e ative *Settings → Pages*. Os arquivos `_headers` e `_redirects` só funcionam no Netlify.

**Sem internet:** dá para abrir o `index.html` direto no navegador do computador. Assim, o modo offline e a instalação no iPhone não funcionam. Prefira o endereço https.

## 2. Instalar no iPhone (vira um ícone igual ao de um app)
1. Abra o endereço no **Safari**.
2. Toque em **Compartilhar** (quadrado com seta) → **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone **Finanças**: tela cheia, barra inferior com o botão **+** para lançar rápido, funciona offline.
4. ⚠️ O app da Tela de Início tem armazenamento **separado** do Safari. Faça o primeiro acesso já pelo ícone.

## 3. Primeiro acesso
1. Crie usuário e senha. Use uma **frase longa** (ex.: `Cafe-Plantao-Tireoide-2027`). Não existe "esqueci a senha".
2. Escolha **Carregar a base inicial** e selecione `dados-iniciais-mateus.json`. No iPhone, ele precisa estar no app Arquivos/iCloud Drive.
3. Você cai na tela **Conferência**. Revise, corrija o que precisar nas abas e toque em **Revisei e confirmo**.
4. **Apague** o `dados-iniciais-mateus.json` do computador, do iCloud e de e-mails. Ele está em texto puro.

## 4. Usar nos dois aparelhos (iPhone + notebook)
Sem servidor, cada aparelho guarda sua própria cópia. Há duas formas de juntar:

**A) Sincronização automática (recomendada).** O app envia ao GitHub só o cofre já criptografado.
1. Crie uma conta em github.com.
2. Vá em *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate*. Em *Account permissions → Gists*, marque **Read and write**. Copie o token.
3. No notebook: *Configurações → Ativar sincronização*. Cole o token, deixe o ID vazio e confirme a senha. Anote o **ID do Gist** que aparece.
4. No iPhone, no primeiro acesso: crie usuário e senha (**a mesma senha**) → **Conectar à minha sincronização** → token + ID.
5. A partir daí cada alteração é enviada alguns segundos depois, e ao abrir o app ele busca a versão mais nova. Se você alterar os dois aparelhos offline ao mesmo tempo, o app mostra o conflito e você escolhe qual versão manter.

**B) Manual.** *Configurações → Exportar backup* num aparelho → *Importar backup* no outro (via iCloud Drive/AirDrop).

## 5. Backup (faça toda semana — o app lembra)
*Configurações → Exportar backup criptografado*. No iPhone, escolha **Salvar em Arquivos → iCloud Drive**. O arquivo é cifrado com a senha vigente na hora do backup. Para restaurar: *Importar backup* e digite a senha daquele backup.

## 6. Segurança: o que protege e o que não protege
**Como funciona.** A senha passa por PBKDF2-SHA256 com 600.000 iterações e salt aleatório. Isso gera uma chave AES-256-GCM que nunca sai da memória e nem pode ser exportada. Todo o conteúdo é cifrado com um IV novo a cada gravação. Sem a senha, o que fica no IndexedDB, no backup e no Gist é ilegível. A página tem Content-Security-Policy por hash: só o próprio código roda e só três destinos de rede são permitidos (CoinGecko, GitHub API, GitHub raw). Não há innerHTML com dados seus, não há bibliotecas externas e não há CDN.

**Limitações reais:**
- Não protege contra vírus/extensões no navegador, keylogger, ou alguém usando o aparelho com o app aberto e desbloqueado. O bloqueio automático reduz a janela, não elimina.
- O limite de tentativas vale só neste aparelho. Quem copiar o cofre pode tentar senhas offline, e aí **a força da senha é a defesa real**.
- Esqueceu a senha = dados perdidos, salvo backup com senha conhecida.
- Um site falso imitando este poderia capturar a senha. Sempre abra pelo ícone ou pelo endereço salvo.
- O token do GitHub fica dentro do cofre cifrado. Se ele vazar, alguém pode apagar/alterar o Gist (sem conseguir ler). Mantenha backups e revogue o token se suspeitar.

**Como subir o nível:** veja a seção 8.

## 7. Atualizar o app sem perder dados
Os dados têm **versão de esquema** (hoje: 1) e o código traz migrações (`MF.schema.MIGRATIONS`). Uma versão nova converte seus dados automaticamente ao abrir. Antes de qualquer atualização, faça um backup. Para publicar, basta arrastar a pasta nova para o Netlify. No iPhone, feche e abra o app (ele avisa quando há versão nova).

## 8. Migrar para backend (Supabase/Firebase) com 2FA
O desenho recomendado mantém a **criptografia de ponta a ponta**: o servidor guarda só o cofre cifrado e nunca a senha nem a chave.
1. **Supabase**: crie o projeto, ative *Auth* com e-mail + **MFA TOTP** (Google Authenticator) ou passkeys.
2. Crie a tabela `cofres (user_id uuid pk references auth.users, updated_at timestamptz, envelope jsonb)` com **Row Level Security**: `user_id = auth.uid()` para select/insert/update.
3. No app, troque `MF.sync.fetchRemote/pushRemote` (≈40 linhas em `01-core.js`) por chamadas `supabase.from('cofres')`, mantendo o mesmo envelope `mfin-backup`. O resto do app não muda.
4. A senha de login do Supabase (com 2FA) deve ser **diferente** da senha do cofre. Assim, mesmo um vazamento do servidor não revela os dados.
5. Firebase é equivalente: Auth com MFA, Firestore com regra `request.auth.uid == userId` e um documento por usuário com o envelope.
6. Extras: WebAuthn/passkey para desbloqueio local, log de acessos no servidor e histórico de versões do cofre (para desfazer sincronizações).

## 9. Testes feitos antes da entrega
- **Motor de cálculo (Node):**
  - O holerite de dez/2026 reproduz exatamente R$ 18.083,33 / 10.571,03 / 7.512,30.
  - O resumo da base reproduz −R$ 4.551,94 de resultado e R$ 35.993,41 de faturamento de equilíbrio.
- **Amortização conferida com exemplo manual** (R$ 10.000, 1% a.m., 12 meses):
  - Price: PMT R$ 888,49, juros da 1ª parcela R$ 100,00, amortização R$ 788,49, juros totais R$ 661,85.
  - SAC: 1ª parcela R$ 933,33, última R$ 841,67, juros R$ 650,00.
  - Com amortização extra de R$ 3.000, reduzir prazo economiza mais que reduzir parcela.
- **Conferência dos extratos BB:**
  - O valor presente das 45 parcelas do veículo a 1,65% a.m. dá R$ 137.295,96, contra R$ 137.298,39 do banco.
  - O BB1 dá R$ 61.282,07, contra R$ 61.326,56.
  - As datas finais calculadas batem: nov/2029, mar/2033 e jul/2030 (com as parcelas 68–71 antecipadas).
- **Cartões:**
  - O limite usado do Mercado Pago (R$ 19.317,28) bate exatamente com as parcelas.
  - O da Unicred (R$ 1.291,07) bate com jan–mai/2027.
  - O do Itaú diverge em R$ 10.061,14, sinalizado para conciliar.
- **No navegador (Chrome real, computador e iPhone 13 simulado):**
  - criação de conta; rejeição de senha curta; todas as 15 abas e sub-abas sem erro; edição com indicador "Salvo"; lançamento rápido; desfazer;
  - o IndexedDB não contém texto legível;
  - o cofre foi decifrado de fora (Node) com a senha, provando o AES-256-GCM;
  - o IV muda a cada gravação; o backup é cifrado e abre com a senha;
  - "Bloquear agora" funciona; o atraso progressivo começa após 3 senhas erradas;
  - os dados persistem após recarregar a página;
  - a troca de senha recriptografa tudo; um backup antigo é importado com a senha antiga;
  - no celular não há rolagem horizontal; nenhum erro de JavaScript/CSP.
- **Não testado aqui** (precisa de internet/conta): a chamada real à CoinGecko e ao GitHub Gist. O código trata falhas e o modo offline mantém o último valor.

## 10. Próximas melhorias (roteiro)
1. Importar automaticamente extrato OFX/CSV do banco e fatura do cartão (conciliação por valor/data).
2. Importar a nota de corretagem/posição da XP em PDF/CSV com preço médio.
3. Desbloqueio por Face ID (WebAuthn/passkey) mantendo a senha como chave mestra.
4. Backend Supabase com 2FA e histórico de versões (seção 8).
5. Carnê-leão/PJ completo (fator R, Simples × Presumido) e DARF de cripto com custo médio automático pelas operações.
6. Notificações de vencimento (Web Push no iPhone, iOS 16.4+, com o app instalado).
7. Metas com aportes automáticos simulados a partir do primeiro mês superavitário.
