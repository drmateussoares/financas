# Conformidade: os 40 pontos

Revisão de 02/01/2027. O que está "Pronto" vale para o uso atual, pessoal. A última coluna é o que falta para vender. Este documento não substitui a análise de um advogado.

| # | Ponto | Situação | Hoje | Antes de vender |
|---|---|---|---|---|
| 1 | Login seguro | Pronto | Senha mestra, usuário e código do Authenticator para aparelho novo. | Entrada por e-mail ou Google/Apple, com recuperação de acesso. |
| 2 | Controle de acesso | Pronto | Cada aparelho tem acesso próprio, que pode ser removido. | Separar os dados de cada cliente no servidor (hoje ele atende uma pessoa só). |
| 3 | Dado criptografado | Pronto | AES-256-GCM no aparelho; o servidor só recebe o cofre fechado. | - |
| 4 | Cadeado no endereço | Pronto | HTTPS no site e no servidor. | Hospedagem própria que aplique os cabeçalhos do `_headers`. |
| 5 | Senha embaralhada | Pronto | A senha nunca sai do aparelho; o servidor guarda só um resumo (scrypt) da chave de acesso. | - |
| 6 | Banco protegido | Pronto | Arquivos só do usuário do serviço, servidor isolado e com firewall. | Banco de dados com isolamento por cliente. |
| 7 | Formulário protegido | Pronto | Nada digitado vira código: sem `innerHTML` nem `eval`, CSP restrita, conferido a cada mudança. | - |
| 8 | Limite de tentativas | Pronto | Por endereço e por conta, com espera crescente. Corrigido na 0.14.0: atrás do proxy, todos dividiam o mesmo limite, e um estranho podia trancar a conta. | - |
| 9 | API fechada | Pronto | Só aparelho autorizado e só a origem do app. | - |
| 10 | Pacote atualizado | Pronto | Uma única biblioteca externa (pdf.js), sem falha conhecida em 02/01/2027. O sistema do servidor recebe correções de segurança sozinho. | Alerta automático de versões com falha. |
| 11 | Política de privacidade | Em parte | Quadro "Privacidade e seus dados" no app. | Texto jurídico revisado por advogado, público e com data. |
| 12 | Base legal | Comercialização | Uso pessoal, sem clientes. | Registro das operações: dado, finalidade, base da LGPD e prazo. Consentimento é só uma das bases. |
| 13 | Só o dado necessário | Pronto | CPF, CNPJ, número de cartão e dados de pacientes não são guardados. | Repetir a análise no cadastro de clientes. |
| 14 | Motivo de cada dado | Pronto | Explicado no quadro de privacidade. | - |
| 15 | Consentimento | Pronto | Pedido antes da leitura por IA e da conexão com bancos; pode ser retirado. | Guardar data e versão do texto aceito. |
| 16 | Aviso de cookies | Não se aplica | O app não usa cookies de rastreamento. | Necessário se o site de vendas usar medição ou anúncios. |
| 17 | Direitos do usuário | Pronto | Ver, corrigir, exportar, retirar autorização e excluir pelo app. | Canal de atendimento e prazo de resposta. |
| 18 | Excluir conta | Pronto | Exclui servidor, GitHub e aparelho, com senha e código. | Conferir o que a lei fiscal manda guardar (notas, cobranças). |
| 19 | Prazo para guardar | Pronto | Acessos: 180 dias. Cofre: 30 versões, até a exclusão. | Prazos para nota, cobrança e atendimento. |
| 20 | Contrato com fornecedor | Comercialização | Contas pessoais na AWS, Pluggy e Anthropic. | Contratos de tratamento de dados, plano comercial da Pluggy, licença comercial de cotações e fim do uso do GitHub Pages, que não permite uso comercial. |
| 21 | Termos de uso | Comercialização | - | Escritos por advogado. |
| 22 | Preço claro | Comercialização | - | Preço final antes do cadastro. |
| 23 | Cobrança sem surpresa | Comercialização | - | Aviso antes de renovar e no fim do teste. |
| 24 | Cancelamento fácil | Comercialização | - | Cancelar pelo app, sem falar com ninguém. |
| 25 | Regra de reembolso | Comercialização | - | Arrependimento em 7 dias nas compras pela internet (art. 49 do CDC). |
| 26 | CNPJ e contato | Comercialização | - | No rodapé, nos termos e na loja de aplicativos. |
| 27 | Propaganda honesta | Comercialização | Simulações já avisam que nada é garantido. | Não prometer rendimento nem independência financeira em prazo certo. |
| 28 | Depoimento de verdade | Comercialização | - | Só de clientes reais, com autorização por escrito. |
| 29 | Licença de uso | Pronto | Licenças de terceiros listadas no app. | Registrar a marca no INPI e decidir se o código continua público. |
| 30 | Aviso de que é IA | Pronto | O app avisa quando a leitura é por IA, que ela pode errar e pede conferência. | Acompanhar o PL 2.338/2023, ainda sem votação final em 02/01/2027. |
| 31 | Backup automático | Em parte | 30 versões no servidor, 20 no aparelho e lembrete de backup. | Cópia diária fora do servidor, criptografada, com teste de restauração. |
| 32 | Registro de acesso | Pronto | Acessos recentes em Configurações, sem endereço de internet. | Empresa precisa guardar data, hora e endereço por 6 meses (Marco Civil, art. 15). |
| 33 | Alerta de invasão | Pronto | Aviso no Painel para 5 ou mais erros de entrada ou aparelho novo. | Aviso por e-mail ou notificação e monitoramento do servidor. |
| 34 | Plano de emergência | Pronto | PLANO_DE_INCIDENTES.md. | Simulação uma vez por ano. |
| 35 | Aviso de vazamento | Em parte | Roteiro no plano de incidentes. | Comunicar a ANPD e os clientes em 3 dias úteis quando houver risco relevante (Resolução 15/2024; prazo em dobro para pequeno porte) e guardar o registro por 5 anos. |
| 36 | Teste de segurança | Em parte | Testes automáticos a cada mudança, inclusive de acesso, limite e exclusão. | Teste de invasão por empresa independente antes de vender. |
| 37 | Revisão do código | Em parte | Regras conferidas automaticamente e publicação só com aprovação. | Revisão por desenvolvedor independente. |
| 38 | Poucos administradores | Pronto | Um administrador. | Acesso individual e com código para cada pessoa da equipe. |
| 39 | Correção de falha | Pronto | Site publicado no mesmo dia; servidor se atualiza de madrugada. | Canal para receber avisos de falha. |
| 40 | Auditoria geral | Em parte | Esta revisão, de 02/01/2027. | Revisão jurídica e técnica externa antes do lançamento e uma vez por ano. |
