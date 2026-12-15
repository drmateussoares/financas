# Arquitetura

**Aplicação estática** (sem servidor próprio), um único `index.html` gerado com HTML+CSS+JS inline, publicada no GitHub Pages.

## Módulos (`src/js`, carregados nesta ordem)
| Arquivo | Responsabilidade |
|---|---|
| `01-core.js` | `MF.util` (formatação pt-BR, datas, CSV), `MF.crypto` (PBKDF2/AES-GCM), `MF.idb` (IndexedDB com fallback localStorage), `MF.schema` (versão/migrações), `MF.session` (cofre, backup), `MF.sync` (Gist) |
| `02-engine.js` | `MF.engine`: **funções puras** de cálculo (salário, medicina, despesas, dívidas, Price/SAC, cartões, liquidez diária, projeção, saúde financeira, insights, pendências) |
| `03-ui.js` | `MF.ui`: DOM seguro (`h()` com `textContent`), modais, formulários, tabela editável, gráficos SVG próprios |
| `04-app.js` | `MF.app`: login, onboarding, navegação, `mutate()` (desfazer + auditoria + salvamento), bloqueio, backup, sincronização, atualização |
| `05..07-views-*.js`, `09-mes.js` | Telas |
| `08-patch.js` | Pacotes de correções (pré-visualização, aplicação atômica, caminhos protegidos) |

## Fluxo de dados
Toda alteração → `MF.app.mutate(descrição, fn)` → snapshot para desfazer → auditoria → `session.save()` (cifra o estado inteiro com IV novo) → IndexedDB → (opcional) push do envelope cifrado ao Gist.

## Build e CSP
`tools/build.py` concatena `src/js/*.js` em ordem, calcula SHA-256 do JS e do CSS e grava a CSP em `<meta>`: `script-src 'self' 'sha256-…'`, `style-src 'sha256-…'`, `connect-src 'self'` + CoinGecko + GitHub API. Gera `sw.js` (cache versionado), `version.json` (usado pelo botão *Atualizar app*) e `_headers` (só tem efeito em Netlify/Cloudflare Pages — ver SECURITY).

## Decisões
- **Sem dependências externas** em produção (gráficos, criptografia e UI próprios) para reduzir cadeia de suprimentos.
- **Arquivo único** pela portabilidade (pode ser aberto localmente) e pela CSP por hash. Modularização é feita no código-fonte (`src/`), não no publicado.
- **Offline-first**; servidor só para sincronização opcional de cofre cifrado.
