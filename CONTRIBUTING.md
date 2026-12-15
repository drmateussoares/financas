# Como colaborar (pessoas e agentes)

1. `git fetch --all`; leia `AGENTS.md`, `CHANGELOG.md`, `ROADMAP.md` e as branches abertas.
2. Crie uma branch: `claude/<tema>` ou `chatgpt/<tema>`. Um tema por branch; não mexa no tema aberto por outro agente.
3. Edite `src/` (nunca os arquivos gerados), rode `python3 tools/build.py` e os testes.
4. Commit em português, claro. Atualize `CHANGELOG.md` (seção *Não publicado*) e o `ROADMAP.md`.
5. Abra pull request (ou peça ao dono para abrir) descrevendo: o que mudou, testes, impacto nos dados, riscos, como reverter.
6. **Merge na `main` = publicação**: só com aprovação explícita do dono.
7. Outro agente revisa o PR antes do merge sempre que possível.
