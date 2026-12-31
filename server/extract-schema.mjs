// Esquema que a IA deve preencher. Mesmo formato para todos os documentos; cada tipo usa a sua parte.
// Regra de ouro: dado ausente = null. Nada de nome, CPF, CNPJ completo, conta ou endereço.

const num = { type: ['number', 'null'] }, str = { type: ['string', 'null'] }, date = { type: ['string', 'null'], description: 'AAAA-MM-DD' }, ym = { type: ['string', 'null'], description: 'AAAA-MM' };

export const EXTRACT_TOOL = {
  name: 'dados_do_documento',
  description: 'Devolve os dados financeiros extraídos do documento, sem dados pessoais.',
  input_schema: {
    type: 'object', additionalProperties: false,
    required: ['kind', 'confidence', 'notes'],
    properties: {
      kind: { type: 'string', enum: ['fatura_cartao', 'extrato_emprestimo', 'contracheque', 'guia_imposto', 'informe_rendimentos', 'extrato_bancario', 'nota_fiscal', 'cupom_compra', 'boleto', 'posicao_investimentos', 'saldo_contas', 'lista_emprestimos', 'consorcio', 'outro'] },
      issuer: { ...str, description: 'Instituição/órgão emissor (ex.: Itaú, Banco do Brasil, Receita Federal). Nunca nome de pessoa.' },
      confidence: { type: 'number', description: '0 a 1: quão seguro você está da leitura' },
      notes: { type: 'string', description: 'Observações curtas em português (o que não foi possível ler, ambiguidades).' },
      card_invoice: { type: ['object', 'null'], properties: {
        due_date: date, closing_date: date, total: num, current_charges_total: { ...num, description: 'Soma dos lançamentos do mês (sem pagamentos)' },
        card_last4: str, minimum_payment: num, revolving_rate_monthly_pct: num,
        items: { type: 'array', items: { type: 'object', properties: { date, desc: str, amount: num, installment_k: { type: ['integer', 'null'] }, installment_n: { type: ['integer', 'null'] }, category_hint: str, is_payment: { type: 'boolean' } } } },
        future_installments: { type: 'array', description: 'Quadro de parcelas das próximas faturas, se houver', items: { type: 'object', properties: { ym, desc: str, amount: num } } } } },
      loan: { type: ['object', 'null'], properties: {
        modality: str, contract_last4: str, payment: num, remaining: { type: ['integer', 'null'] }, total_installments: { type: ['integer', 'null'] }, next_due: date, last_due: date, due_day: { type: ['integer', 'null'] },
        rate_monthly_pct: num, rate_annual_pct: num, cet_monthly_pct: num, cet_annual_pct: num, principal: num, released: num, payoff_value: num, payoff_date: date, late_installments: { type: ['integer', 'null'] }, system: str, lender: str, outstanding: { ...num, description: 'Saldo devedor, se escrito.' } } },
      loans: { type: ['array', 'null'], description: 'Tela que lista VÁRIOS empréstimos ou financiamentos: um item por contrato.', items: { type: 'object', properties: { lender: str, modality: str, contract_last4: str, payment: num, remaining: { type: ['integer', 'null'] }, total_installments: { type: ['integer', 'null'] }, next_due: date, last_due: date, rate_monthly_pct: num, payoff_value: num, outstanding: num } } },
      positions: { type: ['array', 'null'], description: 'Investimentos ou criptomoedas que a pessoa tem (tela da corretora, do banco ou da exchange): um item por ativo.', items: { type: 'object', properties: {
        ticker: { ...str, description: 'Código do ativo, ex.: ITUB4, HGLG11, BTC.' }, name: str, asset_class: { type: ['string', 'null'], enum: ['acao', 'fii', 'etf', 'bdr', 'tesouro', 'renda_fixa', 'fundo', 'previdencia', 'cripto', 'exterior', 'outro', null] },
        quantity: num, avg_price: { ...num, description: 'Preço médio de compra, por unidade.' }, current_price: { ...num, description: 'Preço ou cotação atual, por unidade.' }, value: { ...num, description: 'Valor atual da posição (saldo).' }, invested: { ...num, description: 'Valor aplicado, o custo total.' }, maturity: date, as_of: { ...date, description: 'Data em que o saldo foi atualizado, se escrita.' } } } },
      balances: { type: ['array', 'null'], description: 'Saldos de contas mostrados sem lançamentos: um item por conta.', items: { type: 'object', properties: { bank: str, account_kind: { type: ['string', 'null'], enum: ['corrente', 'poupanca', 'pagamento', 'investimento', 'cofrinho', null] }, account_last4: str, holder_type: { type: ['string', 'null'], enum: ['PF', 'PJ', null] }, balance: num, as_of: date } } },
      consortium: { type: ['object', 'null'], description: 'Cota de consórcio', properties: { admin: str, credit: num, payment: num, total_installments: { type: ['integer', 'null'] }, paid: { type: ['integer', 'null'] }, remaining: { type: ['integer', 'null'] }, next_due: date } },
      payslip: { type: ['object', 'null'], properties: {
        comp: ym, kind: { type: ['string', 'null'], enum: ['mensal', 'natalina', 'ferias', 'outro', null] }, gross: num, deductions: num, net: num, pay_date: date,
        items: { type: 'array', items: { type: 'object', properties: { code: str, desc: str, type: { type: ['string', 'null'], enum: ['R', 'D', null] }, value: num, prazo: str } } } } },
      tax: { type: ['object', 'null'], properties: {
        tax_type: { ...str, description: 'DARF, DAS, ISS, IPTU, IPVA, GPS/INSS, carnê-leão, etc.' }, revenue_code: str, competence: ym, due_date: date, principal: num, fine: num, interest: num, total: num, taxpayer_type: { type: ['string', 'null'], enum: ['PF', 'PJ', null] }, paid: { type: ['boolean', 'null'] }, payment_date: date,
        nature: { type: ['string', 'null'], enum: ['imposto_faturamento', 'folha_pagamento', 'previdencia_pf', 'imposto_pf', 'outro', null], description: 'imposto_faturamento: ISS, PIS, COFINS, IRPJ, CSLL, DAS do Simples (sobre o faturamento de empresa); folha_pagamento: eSocial/DAE de empregado doméstico ou de empresa (INSS, FGTS); previdencia_pf: carnê/GPS de contribuinte individual; imposto_pf: carnê-leão, IRPF, IPTU, IPVA.' },
        period_kind: { type: ['string', 'null'], enum: ['mensal', 'trimestral', 'anual', '13_salario', null] },
        items: { type: 'array', description: 'Composição da guia (uma linha por código de receita).', items: { type: 'object', properties: { code: str, desc: str, total: num, due_date: date } } } } },
      income_report: { type: ['object', 'null'], properties: {
        year: { type: ['integer', 'null'] }, payer_type: str, taxable_income: num, withheld_tax: num, social_security: num, thirteenth_salary: num, thirteenth_tax: num, exempt_income: num, exclusive_taxation: num } },
      bank_statement: { type: ['object', 'null'], properties: {
        period_start: date, period_end: date,
        account_kind: { type: 'string', enum: ['corrente', 'poupanca', 'pagamento', 'investimento'], description: 'Tipo da conta do extrato, se estiver claro.' },
        account_last4: { type: 'string', description: 'Só os 4 últimos dígitos do número da conta. Nunca o número completo.' },
        holder_type: { type: 'string', enum: ['PF', 'PJ'], description: 'PJ se o titular for empresa (CNPJ); PF se for pessoa (CPF).' },
        opening_balance: { ...num, description: 'Saldo inicial do período (antes do primeiro lançamento).' },
        closing_balance: { ...num, description: 'Saldo final do período (depois do último lançamento).' },
        total_in: { ...num, description: 'Total de entradas do período, se o extrato mostrar (resumo).' },
        total_out: { ...num, description: 'Total de saídas do período, se o extrato mostrar (resumo), como número positivo.' },
        transactions: { type: 'array', description: 'TODAS as movimentações do período, entradas E saídas, uma por linha. Linhas de saldo e resumos não entram.', items: { type: 'object', properties: { date, desc: str, amount: { ...num, description: 'Valor sempre positivo; o sentido vai em dir.' }, dir: { type: 'string', enum: ['entrada', 'saida'] } } } } } },
      invoice: { type: ['object', 'null'], description: 'NFS-e (nota de SERVIÇO)', properties: { number: str, issue_date: date, gross: num, net: num, iss: num, status: str, service: { ...str, description: 'O serviço descrito na nota, em poucas palavras (ex.: consulta médica, honorários contábeis).' }, category_hint: str } },
      purchase: { type: ['object', 'null'], description: 'Nota/cupom de COMPRA (NFC-e, cupom fiscal, DANFE de loja, recibo de compra)', properties: {
        store: { ...str, description: 'Nome fantasia do estabelecimento (empresa). Nunca nome de pessoa física.' }, date, total: num, discount: num,
        payment_method: { type: ['string', 'null'], enum: ['pix', 'debito', 'credito', 'dinheiro', 'boleto', 'outro', null] }, installments: { type: ['integer', 'null'] }, card_last4: str,
        category_hint: str, items: { type: 'array', items: { type: 'object', properties: { desc: str, qty: num, total: num } } } } },
      bill: { type: ['object', 'null'], description: 'Boleto/conta (luz, água, internet, condomínio, contador, escola…)', properties: { category: str, service: { ...str, description: 'O que está sendo cobrado, em poucas palavras (ex.: honorários contábeis, mensalidade escolar, energia elétrica).' }, category_hint: str, recurring: { type: ['boolean', 'null'], description: 'true se o documento indica cobrança mensal/recorrente (mensalidade, honorários do mês, assinatura); null se não der para saber.' }, due_date: date, amount: num, reference: ym } },
    },
  },
};

export const PROMPT = `Você extrai dados financeiros de documentos brasileiros para um app de finanças pessoais.
Regras:
1. Identifique o tipo do documento (kind) e preencha SOMENTE a seção correspondente; as demais ficam null.
2. Copie os valores exatamente como aparecem (R$ 1.234,56 → 1234.56). Datas em AAAA-MM-DD; competência em AAAA-MM.
3. Se um valor não estiver no documento, use null. NUNCA invente, estime ou complete valores.
4. NÃO inclua nome de pessoas, CPF, CNPJ completo, RG, endereço, agência, conta ou número completo de cartão/contrato (no máximo os 4 últimos dígitos).
5. Em faturas: liste cada lançamento do mês em items (pagamentos com is_payment=true); "Parcela 3/10" ou "03/10" → installment_k=3, installment_n=10. Não misture o quadro de próximas faturas com os lançamentos do mês.
6. Em extratos de empréstimo: parcelas "em ser"/"a vencer" = remaining; "saldo para liquidação/quitação" = payoff_value.
7. NFS-e de serviço → nota_fiscal. Nota ou cupom de COMPRA de produtos/serviços em loja, mercado, farmácia, restaurante, site (NFC-e, cupom fiscal, DANFE, recibo) → cupom_compra; liste os itens (desc, qty, total) e a forma de pagamento se estiver escrita.
8. category_hint: uma categoria curta em português que o PRÓPRIO documento deixe clara pelo tipo de estabelecimento, serviço ou itens (ex.: Supermercado, Farmácia, Eletrônicos, Restaurante, Presentes, Combustível, Contabilidade, Educação, Vestuário). Se não estiver claro, null — não chute.
9. Em guias de imposto (DARF, DAE do eSocial, DAR/ISS, DAS): preencha items com cada código e valor da composição, nature conforme o tipo e period_kind ("13º salário" nas observações → 13_salario). competence = período de apuração (AAAA-MM).
10. Em extratos de conta (extrato_bancario): liste TODAS as movimentações do período — entradas E saídas (Pix enviados e recebidos, transferências, pagamentos, boletos, tarifas, impostos, saques, rendimentos, liberações de dinheiro, estornos) —, uma por linha, com o sentido certo em dir. Se o extrato mostra o saldo depois de cada lançamento, use-o para conferir o sentido. Preencha opening_balance e closing_balance (saldo inicial e final do período) e, se houver resumo, total_in e total_out. Linhas de saldo ou de resumo não são transações.
11. Tela ou documento de investimento (uma ação, um fundo, Tesouro, renda fixa, cripto ou a carteira toda) → posicao_investimentos: preencha positions, um item por ativo. avg_price = "preço médio"; invested = "valor aplicado"; value = "saldo" ou "posição". Não calcule o que não está escrito. Rentabilidade não é valor aplicado.
12. Tela que mostra só o saldo de uma ou mais contas, sem lançamentos → saldo_contas, em balances. Limite de cheque especial não é saldo. Se a mesma tela mostrar também investimentos, preencha positions junto. Cofrinhos, caixinhas, porquinhos ou reservas dentro de uma conta → um único item com account_kind = cofrinho e balance = total guardado neles; nunca misture esse total com o saldo da conta. "Conta Negócio" ou nome de empresa → holder_type = PJ.
13. Um empréstimo ou financiamento → extrato_emprestimo (loan). Vários na mesma tela → lista_emprestimos (loans). Consórcio → consorcio (consortium).
14. Em notes, diga em português o que ficou ilegível ou duvidoso.
Use a ferramenta dados_do_documento para responder.`;

/* ---- remove qualquer dado pessoal que tenha escapado ---- */
const PII = [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, /\b(?:\d[ -]?){13,19}\b/g];
export function sanitize(v) {
  if (typeof v === 'string') { let s = v; for (const re of PII) s = s.replace(re, '[removido]'); return s.slice(0, 500); }
  if (Array.isArray(v)) return v.slice(0, 2000).map(sanitize);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = sanitize(x); return o; }
  return v;
}

/** Conferências automáticas; se falharem, o servidor tenta o modelo mais forte. */
export function checkResult(r) {
  const issues = []; const close = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
  if (!r || typeof r !== 'object' || !r.kind) return { ok: false, issues: ['sem tipo'] };
  if (r.kind === 'fatura_cartao' && r.card_invoice) {
    const it = (r.card_invoice.items || []).filter(i => !i.is_payment && typeof i.amount === 'number');
    const s = it.reduce((a, i) => a + i.amount, 0), ref = r.card_invoice.current_charges_total ?? r.card_invoice.total;
    if (typeof ref === 'number' && it.length && !close(s, ref, Math.max(0.05, ref * 0.002))) issues.push(`soma dos lançamentos (${s.toFixed(2)}) ≠ total (${ref})`);
  }
  if (r.kind === 'contracheque' && r.payslip) {
    const p = r.payslip, its = p.items || []; const R = its.filter(i => i.type === 'R').reduce((a, i) => a + (i.value || 0), 0), D = its.filter(i => i.type === 'D').reduce((a, i) => a + (i.value || 0), 0);
    if (typeof p.gross === 'number' && its.length && !close(R, p.gross)) issues.push('rubricas ≠ bruto');
    if (typeof p.gross === 'number' && typeof p.deductions === 'number' && typeof p.net === 'number' && !close(p.gross - p.deductions, p.net)) issues.push('bruto − descontos ≠ líquido');
  }
  if (r.kind === 'cupom_compra' && r.purchase) { const pu = r.purchase; const it = (pu.items || []).filter(i => typeof i.total === 'number'); if (typeof pu.total !== 'number') issues.push('cupom sem total'); else if (it.length && !close(it.reduce((a, i) => a + i.total, 0) - (pu.discount || 0), pu.total)) issues.push('soma dos itens − desconto ≠ total'); }
  if (r.kind === 'guia_imposto' && r.tax) { const t = r.tax; const ti = (t.items || []).filter(i => typeof i.total === 'number'); if (ti.length && typeof t.total === 'number' && !close(ti.reduce((a, i) => a + i.total, 0), t.total)) issues.push('soma da composição ≠ total da guia'); if ([t.principal, t.total].every(x => typeof x === 'number') && !close((t.principal || 0) + (t.fine || 0) + (t.interest || 0), t.total)) issues.push('principal + multa + juros ≠ total'); }
  if (r.kind === 'extrato_emprestimo' && r.loan) { const l = r.loan; if (l.next_due && l.last_due && l.remaining) { const [y1, m1] = l.next_due.split('-').map(Number), [y2, m2] = l.last_due.split('-').map(Number); if ((y2 - y1) * 12 + (m2 - m1) + 1 !== l.remaining) issues.push('parcelas a vencer não batem com as datas'); } }
  if (r.kind === 'extrato_bancario' && r.bank_statement) {
    const b = r.bank_statement, tx = (b.transactions || []).filter(t => typeof t.amount === 'number');
    const tin = tx.filter(t => t.dir !== 'saida').reduce((a, t) => a + Math.abs(t.amount), 0), tout = tx.filter(t => t.dir === 'saida').reduce((a, t) => a + Math.abs(t.amount), 0);
    if (typeof b.opening_balance === 'number' && typeof b.closing_balance === 'number' && !close(b.opening_balance + tin - tout, b.closing_balance)) issues.push('saldo inicial + entradas − saídas ≠ saldo final');
    if (typeof b.total_in === 'number' && !close(tin, b.total_in)) issues.push('soma das entradas ≠ total de entradas');
    if (typeof b.total_out === 'number' && !close(tout, Math.abs(b.total_out))) issues.push('soma das saídas ≠ total de saídas');
  }
  for (const p of r.positions || []) { const N = x => typeof x === 'number', off = (a, b) => !close(a, b, Math.max(0.05, Math.abs(b) * 0.01)); // preço arredondado: até 1%
    if (N(p.quantity) && N(p.avg_price) && N(p.invested) && off(p.quantity * p.avg_price, p.invested)) issues.push(`${p.ticker || p.name || 'ativo'}: quantidade × preço médio ≠ valor aplicado`);
    if (N(p.quantity) && N(p.current_price) && N(p.value) && off(p.quantity * p.current_price, p.value)) issues.push(`${p.ticker || p.name || 'ativo'}: quantidade × preço atual ≠ saldo`); }
  if (typeof r.confidence === 'number' && r.confidence < 0.6) issues.push('baixa confiança');
  return { ok: issues.length === 0, issues };
}
