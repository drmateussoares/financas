# Do app pessoal a um produto comercial — plano

Este documento lista o que separa o "Meu Financeiro" de hoje (um app pessoal, de um usuário, sem servidor) de um produto que possa ser vendido. Ele é um roteiro, não um compromisso: cada etapa tem custo e precisa de decisão do dono.

## 1. Onde estamos

- **Arquitetura:** app estático (GitHub Pages) e cofre criptografado no aparelho. A sincronização usa o Gist do próprio usuário. Não há servidor nem contas.
- **Pontos fortes:** privacidade de verdade (nem o desenvolvedor consegue ler os dados), custo zero e funcionamento offline.
- **Limites para vender:**
  - a configuração exige token do GitHub;
  - não há cobrança;
  - não há suporte a vários usuários;
  - não há recuperação de senha;
  - várias funções são específicas do dono (JFDF, medicina, BB).

## 2. Decisões de base (antes de programar)

1. **Modelo de negócio:**
   - assinatura mensal ou anual;
   - versão gratuita com limites (freemium);
   - licença para assessores ou planejadores financeiros.
2. **Público:**
   - pessoa física no Brasil (servidores e profissionais liberais);
   - depois, outros países.
3. **Empresa:** CNPJ, contador e conta para receber. Termos de uso e política de privacidade escritos por advogado.

## 3. Técnica

| Item | Hoje | Para o produto |
|---|---|---|
| Contas e login | usuário local | login com e-mail ou Google/Apple, verificação em duas etapas; senha mestra separada para o cofre (criptografia de ponta a ponta mantida) |
| Sincronização | Gist do usuário | servidor próprio que guarda **só o cofre cifrado** (ex.: Supabase/Postgres ou Cloudflare R2), com versões e resolução de conflitos |
| Recuperação | só por backup | chave de recuperação impressa e/ou recuperação social; nunca o servidor com a chave |
| Cobrança | — | Stripe, Mercado Pago ou Pagar.me: assinatura, nota fiscal de serviço, período de teste |
| Cotações | brapi (token do usuário), CoinGecko | contrato de dados de mercado **para revenda** (a B3 e os provedores cobram licença para exibição comercial), servidor intermediário com cache (o token fica no servidor) |
| Bolsas EUA/Europa | — | provedor global (ex.: Twelve Data, Polygon, EODHD) com licença comercial; conversão de moedas |
| Idiomas | português | i18n: todos os textos em arquivos por idioma (pt-BR, en, es); datas, moedas e números por país |
| Regras por país | Brasil (IR, INSS, consignado) | camada de "regras locais" separada: impostos, inflação, juros básicos, previdência |
| Renda profissional | "medicina" | renda variável genérica com nome escolhido pelo usuário (consultório, autônomo, empresa) |
| Importadores | layouts do dono (JF, Itaú, BB) | Open Finance (agregador regulado: Pluggy, Belvo) **ou** importadores para os bancos mais usados; OFX/CSV genéricos |
| Testes e qualidade | testes automáticos + CI | + testes em Safari/iOS reais, testes de carga, monitoramento de erros (sem dados pessoais) |
| Segurança | revisão interna | auditoria externa (pentest), programa de divulgação de falhas, LGPD (encarregado/DPO, registro de tratamento, contrato com fornecedores) |
| Apps nas lojas | PWA | opcional: empacotar para App Store/Google Play (Capacitor), com Face ID nativo |

## 4. Regulação e responsabilidade

- **LGPD:**
  - dados financeiros pedem base legal, consentimento claro, exclusão a pedido e relatório de impacto;
  - a criptografia de ponta a ponta ajuda muito, porque o servidor não vê os dados.
- **Recomendação de investimentos:** o app não pode "recomendar" ativos sem registro na CVM (analista ou consultor). Simulações e educação financeira são permitidas, com avisos claros. O texto atual já segue essa linha.
- **Dados de mercado:** exibir cotações a clientes pagantes exige licença do provedor ou da bolsa. O plano gratuito da brapi é para uso pessoal.
- **Open Finance:** só por meio de instituição ou agregador autorizado.

Lista completa do que falta para vender, ponto a ponto: CONFORMIDADE.md.

## 5. Ordem sugerida

1. **Generalizar** (sem custo): textos e regras do dono viram configuração; i18n; renda profissional genérica; importadores OFX/CSV genéricos.
2. **Piloto fechado:** 10 a 30 usuários convidados, com sincronização em servidor próprio (cofre cifrado) e feedback.
3. **Empresa e jurídico:** CNPJ, termos, privacidade, LGPD.
4. **Cobrança e dados de mercado licenciados.**
5. **Lançamento no Brasil**; depois outros idiomas e bolsas.

## 6. Custos que aparecem (estimativas a confirmar)

- **Servidor/banco de dados:** começa gratuito ou barato; cresce com o número de usuários.
- **Dados de mercado com licença comercial:** costuma ser o maior custo recorrente.
- **Advogado** (termos/LGPD), **contador**, **pentest**.
- **Taxas do meio de pagamento** e das lojas de apps (se for para App Store e Google Play).
