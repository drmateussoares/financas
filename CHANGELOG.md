# Changelog

## Não publicado — v1.6.0 (branch `claude/simulador`)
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
