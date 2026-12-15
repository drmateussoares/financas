# Testes

**Somente dados fictícios** (`tests/fixtures/sintetico.json`, gerado por `make_fixture.py`).

| Teste | Cobre |
|---|---|
| `node tests/engine.test.js` | utilidades, salário/folha, mês consolidado, antiduplicidade, Price/SAC/amortização, avalanche × bola de neve, patrimônio, projeção real × nominal, IR, pacotes de correção, migração |
| `node tests/e2e.test.js` | criar cofre, carregar base, todas as telas, edição/salvamento, desfazer, **cofre ilegível no IndexedDB**, decifrar com a senha (prova AES-GCM), IV novo por gravação, backup cifrado, bloqueio, senha errada + atraso progressivo, persistência após recarregar, troca de senha, restaurar backup antigo, celular, ausência de erros JS/CSP |
| `node tests/e2e-extra.test.js` | Mês a mês, seletor de meses, Enter nos formulários, pacotes de correção (erro, protegido, válido, desfazer), botão Atualizar app, anti-clickjacking, celular |

Variáveis: `PORT` (padrão 8765), `CHROME_PATH`, `PLAYWRIGHT_PATH`. Servir a raiz: `python3 -m http.server 8765`.

## O que é testado onde
- **Automatizado (Chromium)**: tudo acima.
- **Simulação de iPhone**: viewport/UA do iPhone 13 no Chromium — **não** substitui Safari real.
- **Dispositivo real**: validado manualmente pelo dono (instalação PWA, sincronização entre iPhone e notebook em 15/12/2026). WebKit automatizado: pendente (ver ROADMAP).

## Fase 2
`node tests/e2e-fase2.test.js` — manter conectado, histórico de versões, ocultar valores, Liberdade Financeira, liquidez, importadores (arquivos fictícios gerados por `tests/fixtures/make_import_fixtures.py`) e desfazer.

## PDF (v1.5.0)
`node tests/pdf.test.mjs` — leitores de PDF em Node, usando a cópia local do pdf.js. `node tests/e2e-pdf.test.js` — importação no navegador. PDFs fictícios gerados por `tests/fixtures/make_pdf_fixtures.py` (reportlab), no mesmo layout dos documentos reais, com valores inventados.
