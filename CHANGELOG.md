# Changelog

## Não publicado — v1.3.0 (branch `claude/fase1-seguranca`)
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
