# Regras e fórmulas financeiras

Todas as fórmulas estão em `src/js/02-engine.js` e são explicadas no app ("Como calculamos").

## Antiduplicidade (invariantes testadas em `tests/engine.test.js`)
- **Consignado em folha** já sai do salário líquido; não entra nas saídas. Ao terminar, volta ao líquido no mês seguinte à última parcela.
- **Cartão**: se há fatura registrada no mês, usa a fatura; senão, soma parcelas/recorrências. O pagamento da fatura não é lançado como despesa.
- **Parte do(a) parceiro(a)** reduz o custo da despesa; nunca é renda. Transferências/acertos não são renda.
- **Limite de cartão** não é ativo; **carta de consórcio não contemplada** não é ativo nem caixa; **compromisso de terceiro** sai do caixa mas não entra no passivo.
- **Faturamento médico** (notas) ≠ recebido; projeções usam a base/cenários, nunca a soma das notas. Notas anuladas não contam.
- Vendas de investimentos e transferências entre contas próprias não são renda.

## Fórmulas
- Price: `PMT = PV·i / (1 − (1+i)^−n)`; SAC: `A = PV/n`, juros sobre saldo.
- Valor presente das parcelas restantes (saldo estimado): `PMT · (1 − (1+i)^−n) / i` (taxa 0 → soma nominal).
- Amortização extra: reduzir prazo `n' = −ln(1 − PV'·i/PMT)/ln(1+i)`; reduzir parcela `PMT' = PV'·i/(1 − (1+i)^−n)`.
- Taxa mensal equivalente: `(1+a)^(1/12) − 1`. Valor real: `nominal / (1+inflação)^(t/12)`.
- Reajustes anuais aplicados a cada janeiro (`yearSteps`). IR projetado: IR atual + alíquota marginal × aumento da base tributável.
- Faturamento médico de equilíbrio: `(saídas − salário líquido − extras) / (1 − alíquota)`.
- Liquidez diária: saldo inicial (contas) + entradas − saídas por data; medicina sem lançamentos distribuída nos dias úteis.
- Saúde financeira: média ponderada de 6 componentes (poupança 25, dívida 25, reserva 20, cartão 10, PL/ativos 10, diversificação 10).

## Tributação
Tabelas (IR mensal, alíquota PJ, cripto) são **editáveis** e devem ser conferidas anualmente com contador. Cripto: regra nacional (isenção até R$ 35 mil/mês em exchanges no Brasil; 15%–22,5% acima) e Lei 14.754/2023 para exterior — conferir a cada ano.
