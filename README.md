# Meu Financeiro

Sistema financeiro pessoal **offline-first**, **criptografado no aparelho** (AES-256-GCM, chave derivada da senha com PBKDF2-SHA256 600.000 iterações) e instalável como app (PWA) no iPhone e no computador.

- App publicado: GitHub Pages (raiz deste repositório).
- **Nenhum dado financeiro fica neste repositório.** Os dados vivem no IndexedDB de cada aparelho, cifrados; a sincronização opcional envia apenas o cofre cifrado para um Gist secreto do próprio usuário.

## Como funciona o repositório
| Pasta/arquivo | O que é |
|---|---|
| `src/` | **Código-fonte** (JS em módulos numerados, CSS, template HTML). É aqui que se edita. |
| `tools/build.py` | Gera os arquivos publicados (índice único com CSP por hash, service worker, manifest, ícones, `version.json`). |
| `index.html`, `sw.js`, `manifest.webmanifest`, `version.json`, ícones | **Gerados pelo build. Nunca edite à mão** (quebra o hash da CSP e o app deixa de abrir). |
| `tests/` | Testes do motor financeiro e de navegador, **somente com dados fictícios** (`tests/fixtures/sintetico.json`). |
| `*.md` | Documentação compartilhada entre pessoas e agentes (Claude, ChatGPT). Comece por `AGENTS.md`. |

## Desenvolvimento rápido
```bash
pip install pillow            # ícones do build
python3 tools/build.py        # gera os arquivos publicados
node tests/engine.test.js     # testes do motor financeiro
python3 -m http.server 8765 & # servidor local
npm i -D playwright && npx playwright install chromium
node tests/e2e.test.js && node tests/e2e-extra.test.js
```

## Uso no iPhone
Safari → abrir o endereço → Compartilhar → **Adicionar à Tela de Início**. O app da Tela de Início tem armazenamento próprio: faça o primeiro acesso por ele. Atualizações: botão **Atualizar app** (aparece sozinho quando há versão nova).

Documentação: [AGENTS](AGENTS.md) · [ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [DATA_SCHEMA](DATA_SCHEMA.md) · [FINANCIAL_RULES](FINANCIAL_RULES.md) · [TESTING](TESTING.md) · [CONTRIBUTING](CONTRIBUTING.md) · [ROADMAP](ROADMAP.md) · [CHANGELOG](CHANGELOG.md)
