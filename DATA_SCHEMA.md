# Esquema de dados (versão 1)

Estado único (`MF.session.state`), cifrado inteiro no cofre. Principais coleções:

| Chave | Conteúdo |
|---|---|
| `profile` | nome, nascimento, mês de aposentadoria, nome do(a) parceiro(a) |
| `assumptions` | premissas (reajuste, crescimento médico, impostos, inflação, rentabilidade, cenários, tabela de IR, orçamento variável, reserva) |
| `payslips[]` | contracheques: `comp` (AAAA-MM), `items[]` {type R/D, value, behavior: cresce/fixo/proporcional/ir/emprestimo, debtId} |
| `medEntries[]`, `medFiscal[]`, `medBaseline` | receitas médicas lançadas, notas fiscais por mês, base de referência |
| `expenses[]` | despesas fixas: amount, dueDay, partnerShare, growth, months (sazonais), start/endYM; `variable` + `actuals {AAAA-MM: valor}` para conta mensal de valor variável (v1.12.0) |
| `taxPayments[]` | impostos da PJ sobre o faturamento pagos por guia: ym (competência), type, total, dueDate, paid, items[{code, desc, total}] (v1.12.0) |
| `bank{}` | Open Finance (piloto): enabled, auto, lastSyncAt, links {conta/cartão da Pluggy → `account:<id>`/`card:<id>`/`ignore`}, invLinks, loanLinks, lastItems (status por banco). Origem `prov: 'banco'` nos valores atualizados por ele (v1.14.0) |
| `taxMonths{}` | AAAA-MM → true/false: marca manual de mês de impostos completo/incompleto (v1.12.0) |
| `debts[]` | dívidas: payment, nextDue, remaining, endYM, payroll, thirdParty, taxas, CET, saldo informado, cotação de quitação |
| `consortia[]` | cotas de consórcio |
| `cards[]`, `cardInvoices[]`, `cardItems[]` | cartões, faturas registradas (prioridade sobre itens), parcelas (`n` de `total` na competência `ym`) e recorrências |
| `accounts[]`, `investments[]`, `crypto[]`, `cryptoOps[]`, `fx` | saldos, carteira, cripto e câmbio |
| `assets[]`, `nwHistory[]` | bens e fotografias mensais do patrimônio |
| `shared` | despesas compartilhadas e transferências do casal |
| `goals[]`, `notes[]`, `paidMarks{}`, `audit[]` | metas, lembretes, marcações de pago na liquidez, auditoria |
| `settings` | tema, bloqueio, backup, sincronização (token fica **dentro** do cofre cifrado) |

Campo `prov` em registros: `doc` (documento), `inf` (informado), `est` (estimado).

## Migrações
`MF.schema.VERSION` + `MF.schema.MIGRATIONS[n] = s => { …; s.schemaVersion = n+1; return s; }`. Regras: nunca apagar dados; testar a migração com a fixture antiga; dados de versão mais nova são recusados com mensagem.

## Pacotes de correções (`mfin-patch`)
Operações `set`, `merge`, `push`, `remove`; caminhos como `debts[id=sant].rateMonthlyPct`. **Protegidos** (recusados): `settings`, `meta`, `audit`, `schemaVersion`. Aplicação é atômica (simulada antes), registrada na auditoria e desfazível.

## Campos adicionados na v1.4.0 (sem mudança de versão do esquema — só acréscimos opcionais)
- `imports[]`: `{id, at, kind, file, summary, prevInvoice?, prevFiscal?, cardId?, ym?}` — registro de cada importação, usado para desfazer.
- `importId` e `extId` em `transactions`, `cardItems`, `medEntries`, `cardInvoices`: ligam o registro à importação e evitam duplicidade.
- `medFiscal[].count` e `medFiscal[].annulled`: nº de notas válidas e valor anulado do mês.
- `settings.rememberHours`, `settings.lockOnHideMin`, `meta.sessionDefaultsV2`.
- IndexedDB (fora do cofre): `remember` (CryptoKey não exportável + validade) e `history` (até 20 cópias cifradas).
