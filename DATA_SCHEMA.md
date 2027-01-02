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

## Esquema 2 (v1.21.0)
- `accounts[].holder` e `cards[].holder`: `'pf'` (pessoal) ou `'pj'` (empresa). Migração 1→2 marca tudo o que já existia como `'pf'`.
- `settings.pjInNetWorth` (padrão `false`): somar o caixa e os cartões da PJ às contas e ao patrimônio pessoais. Por padrão a PJ fica à parte; as faturas e parcelas dos cartões PJ não entram nas saídas pessoais; lançamentos de conta/cartão PJ entram com `scope: 'profissional'`.
- `transactions[].accountId` (opcional): conta de origem de um extrato (OFX ou banco).
- `bank.itemMeta[itemId]`: `{ institution, business, addedAt }` das conexões adicionadas pelo app.
- `bank.lastItems[]` ganhou `id`, `status`, `consentExpiresAt` e `entries[]` (resumo do que o banco informou: `kind`, `id` técnico, `name`, `value`) para a conferência banco × app.
- `meta.checksOk`: pontos da Saúde dos dados marcados como "Está certo assim" (`{ id: impressão digital }`; volta a aparecer se a situação mudar).
- `meta.movedToServerAt`: gravado ao trocar o GitHub pelo servidor; um aparelho que ainda está no GitHub e recebe esse aviso fica só para leitura.

## Acréscimos da v1.22.0 (sem mudança de versão do esquema)
- `bank.own`: `{ clientId, clientSecret, items: [{ id, label, institution, business, addedAt }], connectedAt }` — chaves do **Meu Pluggy da própria pessoa** ("Conectar Meu Pluggy"). Ficam só dentro do cofre cifrado; vão ao servidor a cada busca (`POST /v1/bank/with`), que as usa e descarta. Protegido contra pacotes de correção. Nunca registrar em auditoria, log ou teste com valores reais.

## Acréscimos da v1.24.0 (sem mudança de versão do esquema)
- `accounts[].pjBank` (opcional): `'mercadopago' | 'pagbank' | 'outro'` — banco da conta da empresa, usado só para mostrar o passo a passo do extrato.

## Acréscimos da v1.25.0 (sem mudança de versão do esquema)
- `transactions[].kind` ganha, nas contas da empresa: `medicina` (recebimento lançado em Medicina por esta importação), `ja_medicina` (já estava em Medicina), `imposto`, `taxa`. Nenhum deles conta como renda ou gasto pessoal.
- `transactions[].medEntryId` (opcional): o lançamento de Medicina correspondente.
- `imports[].accountPrev` (opcional): `{ id, had, balance, balanceDate, prov }` — saldo da conta antes da importação, para desfazer.

## Acréscimos da v1.26.0 (sem mudança de versão do esquema)
- `investments[].valueDate` (opcional): data em que o valor, a cotação ou a quantidade foi atualizado à mão. `accounts[].balanceDate` passa a ser gravado também na edição manual do saldo.

## Acréscimos da v1.26.1 (sem mudança de versão do esquema)
- `meta.checksOk['<ponto>#<item>']`: item conferido individualmente (valor = situação confirmada). Repetidos: `dups#<idA>+<idB>`.

## Acréscimos da v1.27.0 (sem mudança de versão do esquema)
- `accounts[].stmtKeys` (impressões do extrato: banco + 4 últimos dígitos) e `accounts[].stmtUntil` (último dia coberto por extrato).
- `transactions[].catOk`: natureza/categoria confirmada por você (usada para classificar os próximos). `transactions[].kind` ganha `ja_renda` (entrada que já está em Rendas; não soma) e `lucro` (v1.28: lucro da sua empresa recebido na conta pessoal; não soma, a renda já está em Medicina).
- `settings.stmtEvery` (7/15/30), `settings.codeEvery` ('0' | 'sempre' | '7' | '30'), `settings.server.codeAt` (deste aparelho).
- `imports[].accountNew`: conta criada pela importação (o desfazer a remove se ficar vazia).

## Pacotes de correções (`mfin-patch`)
Operações `set`, `merge`, `push`, `remove`; caminhos como `debts[id=sant].rateMonthlyPct`. **Protegidos** (recusados): `settings`, `meta`, `audit`, `schemaVersion`. Aplicação é atômica (simulada antes), registrada na auditoria e desfazível.

## Campos adicionados na v1.4.0 (sem mudança de versão do esquema — só acréscimos opcionais)
- `imports[]`: `{id, at, kind, file, summary, prevInvoice?, prevFiscal?, cardId?, ym?}` — registro de cada importação, usado para desfazer.
- `importId` e `extId` em `transactions`, `cardItems`, `medEntries`, `cardInvoices`: ligam o registro à importação e evitam duplicidade.
- `medFiscal[].count` e `medFiscal[].annulled`: nº de notas válidas e valor anulado do mês.
- `settings.rememberHours`, `settings.lockOnHideMin`, `meta.sessionDefaultsV2`.
- IndexedDB (fora do cofre): `remember` (CryptoKey não exportável + validade) e `history` (até 20 cópias cifradas).
- `profile.companies` (v1.29, opcional): nomes das empresas do titular, como aparecem no extrato. Fica só no cofre.
- `accounts[].holder` (v1.30): `pf`, `pj`, `conj` (conjunta; `myPct` = sua parte, padrão 50) ou `outro` (de outra pessoa; não soma em nada).
- `transactions[].kind` (v1.30): `estorno` (dinheiro que voltou, ou a saída que ele anula) e `neutro` (não soma); `kindNote` = texto escrito por você; `pairPrev`/`pairImport` = para desfazer a anulação.
- `medEntries[].myPct` (v1.31): minha parte (%) do líquido; ausente = 100. `medEntries[].flagOk`/`transactions[].flagOk`: aviso conferido por você. `assumptions.medTechPct`: minha parte padrão em tecnologias (50 se ausente).
- v1.33: `work` = { preset, area, one, many, act, acts, types: [{ id, name, split? }] }; `splits` = [{ id, name, base: bruto|taxa|liquido, hold: repassar|comum|direto, parts: [{ who, mode: pct|fixo, v }] }]; `medEntries[].split` = cópia da regra na época; `settlements` = [{ id, date, who, kind: pago|recebido|devo|meDevem|uso, amount, note, rule? }]; `debts[].myPct` e `consortia[].myPct` = minha parte (%), ausente = 100. Os nomes internos `medEntries`/`medicina` valem para qualquer trabalho.
- v1.33.1: `accounts[].autoInv` = valor em aplicação automática informado pelo banco; `accounts[].autoMode` = inclui|soma; `meta.autoInvFix` = correção única já feita; `kind: neutro` com `kindNote: A confirmar` = entrada grande ainda sem confirmação (não soma).
- v1.33.2: `transactions[].kind: investimento` = venda, resgate, amortização ou compra (não soma); `meta.autoMoveFix` = correção única já feita.
- v1.34: `accounts[].potOf` = id da conta a que pertence o total em cofrinhos (conta própria, somada no caixa do mesmo titular); `accounts[].otherAcc: true` = a pessoa confirmou que é outra conta no mesmo banco.
- v1.35: `transactions[].ask: true` = o app não soube o que é (vira pergunta se pesar no mês); `transactions[].who` = nome da outra parte informado pelo banco; `bank.autoImport: false` = conferir um por um; `bank.lastItems[].entries[]` ganha `plain`, `n` e `idle`; `audit[].a: 1` = mudança automática.
- v1.36: `imports[].from/to` = período do extrato; `meta.sameDone` = extratos repetidos já corrigidos sozinhos (se a pessoa desfizer, o app passa a perguntar).
- v1.37: `payers[]` = { id, name, as: liquido|bruto|extra|receita|lucro|terceiro|transferencia }; `transactions[].kind: terceiro` (acerto de outra pessoa, não soma), `.nick` = nome escolhido (o texto do banco fica em `desc`), `.origin` = cripto|invest|conta|empresa|cofre, `.originSkip`; `medEntries[].payer: true` = criado por regra; `crypto[].watch` = chaves públicas, `.watchAt`; `cryptoOps[].txId`; `cardInvoices[].paidTx`; `meta.thirdFix` = correção única já feita. Preferência de linhas por página fica no aparelho (`mf:linhas`).
- v1.39: `profile.employer` = quem paga o salário ('—' = nenhum dos sugeridos); `transactions[].notJob` = você disse que não é do emprego; `meta.jobFix`; `crypto[].hist` = [{ id, ts, date, d, p }] (entradas e saídas, com a cotação do dia), `.histAt`, `.histQty`, `.paid` = { id: valor pago }, `.avgSrc` = estimado|informado.
- v1.40: `payers[].as: varia` = perguntar a cada pagamento; `transactions[].solo` = resposta dada só para este lançamento (regra não altera), `.part` = parte do valor que é renda (o recebimento em `medEntries` tem esse valor).
- v1.42: `accounts[].recon` = { at, v, mode, seen[] } ponto de partida da conferência saldo × extrato (`seen` = data, direção e valor dos lançamentos já conhecidos), `.reconAt` = última leitura do banco, `.reconOk` = última vez que fechou, `.reconOff` = desde quando não fecha.
- v1.43: `transactions[].noAcc` = extrato de conta que não está no app (não pergunta de novo).
- v1.44: `transactions[].origin` aceita também `outro`; `.originName` = nome da origem mostrado no Caminho do dinheiro; `.originNote` = anotação livre; `bank.lastItems[].entries[].sav` = poupança. Campos opcionais, sem migração.
- v1.44.1: `accounts[].autoBy: 'app'` = o app concluiu sozinho que a aplicação automática já está no saldo. Campo opcional, sem migração.
- v1.45: cofrinho (`accounts[]` com `potOf`) pode ter `parts[]` = { id, name, v, rule? } (rule = divisão em `splits`) e `defPart` = destino padrão; `transactions[].potPart` = destino do dinheiro guardado ou retirado. Campos opcionais, sem migração.
- v1.45.2: `meta.joinDone` = pares de contas de mesmo nome já tratados pelo app (não junta de novo depois de desfazer). Campo opcional, sem migração.
- v1.46: `payLinks[chave]` = { tx: [ids], v, by, act?, adv?, inv? } liga o pagamento à conta do mês (chave igual à de `paidMarks`, que continua guardando o dia); `payNo[chave]` = lançamentos recusados; `payee` em despesas, dívidas e consórcios = quem costuma receber. Campos opcionais, sem migração.
- v1.47: em `expenses[]`, campos opcionais, sem migração: `revTax` = 1 (mensal) ou 3 (trimestral), imposto sobre o faturamento, fora da soma das despesas, com `actuals[mês do pagamento]` valendo para o(s) mês(es) anterior(es); `dues[mês]` = vencimento daquele mês quando difere de `dueDay`; `single` = não sugerir separar. `payLinks[chave].kinds` = tipo que o lançamento tinha antes de virar `imposto`. O código de barras não é gravado.
- v1.48: importação por print usa `importId` com prefixo `imp-foto-`: não conta como período completo já trazido nem atualiza `stmtUntil`. Sem campo novo e sem migração.
- v1.51: `assumptions.fiMonthly` = quanto a pessoa quer por mês na independência (ausente = soma das contas pessoais), `.fiOther` = renda que continua sem trabalhar, `.fiDrawPct` = retirada anual em % (ausente = 4). Campos opcionais, sem migração.
- v1.52: `assumptions.plans[]` = { id, name, v (por mês, negativo = custo), fromYM, untilYM?, on } mudanças previstas; `.extraAvg` = média de extras avulsas usada nos meses futuros; `.fcSkip[]` = meses fora da média; `.fcAt`, `.fcN` = quando e com quantos meses a previsão foi atualizada; `.fcAsk` = último aviso visto. Campos opcionais, sem migração.
- v1.53: `work.types[]` ganha `prices[]`, `words[]` e `taxPct`; `medEntries[].typeOk` = tipo escolhido pela pessoa, `.svc` = já examinado, `.svcBy` = por que o app escolheu; `splits[].costs[]` (e a cópia em `medEntries[].split`) = { name, mode: fixo|pct, v }; `expenses[].est[mês]` = estimativa pela lei escolhida, `.taxParts[mês]` = { pis, cofins, irpj, csll } lidos da guia, `.issuer` = quem emitiu o boleto; `fisco` = { regime, iss?, pres, cut }. Campos opcionais, sem migração.
- v1.53.1: `transactions[].raw` = texto original do banco, `.note` = mensagem do Pix, `.fromBank` = banco do outro lado. Opcionais, só informação.
- v1.56: `payLinks[].full` (o valor do banco é o total do mês, mesmo sem cobrir todas as partes). Opcional, sem migração.
- v1.55: `meta.startYM` (primeiro mês de uso escolhido), `transactions[].spend` = 'dia' | 'unico' (dentro ou fora da média do dia a dia), `accounts[].reconNote` = { at, diff, text } (diferença de saldo resolvida sozinha). Opcionais, sem migração.
- v1.54: `expenses[].rates[]` = { from, v, split? } (histórico do valor fixo; `amount` = o de hoje), `.only[mês]`, `.adjM` (mês do reajuste), `.adjOk`/`.adjNo` (avisos dispensados), `.vars[]` = { id, name, mode: un|pct|livre|dias|fixo, unit, lag, week (5|6), from (dias e fixo), m: { mês do pagamento: { q, v, auto? } } }; `payLinks[].bon` = o que desfazer. Opcionais, sem migração.
