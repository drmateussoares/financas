# Instruções permanentes para agentes (Claude, ChatGPT e outros)

Leia este arquivo inteiro antes de qualquer alteração.

## Regras invioláveis
1. **Nunca publique dados reais** (valores, nomes, CPF, contas, documentos, tokens) em código, testes, docs, commits, issues ou PRs. Use apenas `tests/fixtures/sintetico.json` ou valores fictícios redondos.
2. **Edite só `src/`, `tools/`, `tests/`, `server/` e `*.md`.** Os arquivos da raiz (`index.html`, `sw.js`, `version.json`, ícones, `_headers`) são **gerados** por `python3 tools/build.py`. Editar `index.html` à mão quebra o hash da CSP e o app para de abrir.
3. **Nunca reduza a segurança do cofre** (AES-256-GCM, PBKDF2-SHA256 ≥ 600.000 iterações, IV aleatório por gravação, chave não exportável) nem afrouxe a CSP. Sem `innerHTML`/`eval` com dados.
4. **Preserve os dados dos usuários.** Mudança de formato → incremente `MF.schema.VERSION` e escreva a migração em `MF.schema.MIGRATIONS` (ver `DATA_SCHEMA.md`). Nunca apague campos existentes.
5. **Não invente números financeiros.** Dado ausente fica `null` e aparece como pendência.
6. **Trabalhe em branch** (`claude/<tema>` ou `chatgpt/<tema>`). `main` = produção (GitHub Pages publica a `main`). Merge em `main` só com aprovação explícita do dono.
7. **Antes de propor merge**: `python3 tools/build.py`, `node tests/engine.test.js`, testes de navegador; registre no `CHANGELOG.md`; atualize docs se a arquitetura mudar; atualize `ROADMAP.md`.
8. **Não sobrescreva trabalho de outro agente.** Antes de começar: `git fetch`, veja branches abertas e o `CHANGELOG.md`. Um agente por área por vez; o outro revisa.
9. Sem reescrita de histórico, force-push, mudança de hospedagem, serviços pagos ou alteração de configurações do repositório sem autorização explícita.
10. Arquivos da base inicial (`dados-iniciais*.json`), backups e pacotes de correção **nunca** entram no repositório (bloqueados no `.gitignore`).

## Fluxo de correções de dados
Correções de dados do usuário **não** passam pelo repositório: o agente gera um "pacote de correções" (`{"format":"mfin-patch",...}`), entregue fora do GitHub; o usuário cola em *Conferência → Aplicar correções do Claude*, vê antes → depois e confirma. Caminhos permitidos e protegidos: ver `DATA_SCHEMA.md`.

## Servidor (Fase B)
- Código em `server/` (Node ≥ 18, **sem dependências externas**). Testes: `node server/test.mjs` (IA simulada).
- O servidor instalado segue a `main` (atualiza sozinho quando `server/` muda e os testes passam). Merge na `main` = publicar no servidor: **só com aprovação do dono**. Incremente `server/VERSION` a cada mudança.
- Nunca grave no repositório a chave da IA nem tokens de aparelho. A chave fica em `/etc/mfin/env` (600) no servidor, gravada pelo dono com `sudo mfin-chave`.
- Open Finance (piloto): credenciais da Pluggy só em `/etc/mfin/env` (gravadas pelo dono com `sudo mfin-pluggy`). Os IDs das conexões (itemId — não são segredo) podem vir também de `bank-items.json` (600, no diretório de dados), editado pelo app em `/v1/bank/items` depois de conferido na Pluggy; esse arquivo guarda só id, rótulo e data. Só leitura — nunca usar rotas de pagamento/transferência. Remover dados pessoais no servidor (`server/bank.mjs` → `scrub`) e não gravar dados bancários em disco.
- "Conectar Meu Pluggy" (`POST /v1/bank/with`): o app envia as chaves do Meu Pluggy **da própria pessoa** (guardadas só no cofre dela) a cada pedido; o servidor usa durante o pedido e **não grava, não registra em log e não devolve** essas chaves. Não criar armazenamento delas no servidor.
- O servidor nunca recebe a senha do cofre: só o cofre já cifrado e, para leitura por IA, o arquivo enviado (não é gravado).
- Conta com Authenticator (`server/account.mjs`): o aparelho envia só a chave de ACESSO derivada da senha (PBKDF2, sal `lobeira-auth:v1:<usuário>`), nunca a senha; o servidor guarda hash scrypt + segredo TOTP em `account.json` (600). Não reduzir iterações, tolerância do TOTP (±1 passo), uso único do código nem o bloqueio progressivo.
