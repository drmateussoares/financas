# Servidor do Meu Financeiro (Fase B)

## Para que serve

- **Ler qualquer PDF ou foto com IA:** faturas, extratos, guias de imposto, informes de rendimentos e boletos.
  - Os leitores locais do app continuam sendo a primeira opção.
  - A IA é usada só quando o app não reconhece o documento e você aceita.
- **Sincronizar o cofre entre aparelhos**, substituindo o Gist do GitHub. O servidor recebe só o cofre **já criptografado**; ele não conhece a sua senha.
- No futuro: avisos de vencimento, login de outros usuários e Open Finance.

## Como funciona a segurança

- HTTPS obrigatório, com certificado automático (Caddy + Let's Encrypt).
- Só o site do app (`drmateussoares.github.io`) pode chamar o servidor (CORS).
- Cada aparelho é pareado com um código gerado no servidor. Fica guardado só o *hash* do token, e o pareamento fecha ao atingir 5 aparelhos.
- O arquivo enviado para leitura **não é gravado**. O registro do servidor anota só método, caminho, status e tempo, sem conteúdo nem IP.
- CPF, CNPJ e números de cartão que escaparem na resposta da IA são removidos antes de voltar ao app.
- A chave da IA fica em `/etc/mfin/env` (permissão 600). Ela é gravada com `sudo mfin-chave`, sem aparecer na tela.
- O serviço roda com usuário próprio, sem privilégios e isolado (systemd).
- Firewall com só as portas 22, 80 e 443 abertas, e atualizações de segurança automáticas do Ubuntu.
- O servidor só instala o que está na `main` (que só muda com a aprovação do dono), e só depois de os testes passarem.
- Nenhuma dependência externa de Node.js.

## Custos

| Item | Custo |
|---|---|
| Lightsail Linux, 1 GB, IPv4 (São Paulo) | US$ 7 por mês |
| Snapshot automático diário (opcional) | cerca de US$ 1 por mês |
| IA (Anthropic): Haiku 5.5, e Sonnet 5.5 quando a conferência falha | centavos por documento; pelo uso estimado, US$ 0,10 a 2 por mês |

## Instalação (passo a passo para o dono)

1. **Criar o servidor** no Lightsail:
   - região **São Paulo**;
   - **Linux/Unix → somente SO → Ubuntu 24.04 LTS**;
   - plano **US$ 7** (IPv4 público, 1 GB);
   - nome `meu-financeiro`.
2. **Reservar um IP fixo:** em Rede → criar IP estático e anexá-lo ao servidor.
3. **Firewall do Lightsail:** em Rede → IPv4, deixe SSH (22) e adicione HTTPS (443) e HTTP (80).
4. **DNS:** no painel do domínio `drmateussoares.com`, crie o registro `A` para `financas-api` apontando para o IP fixo.
5. **Instalar:** no Lightsail, clique em "Conectar usando SSH" e cole:
   ```
   curl -fsSL https://raw.githubusercontent.com/drmateussoares/financas/main/server/install.sh | sudo bash -s -- financas-api.drmateussoares.com
   ```
6. **Gravar a chave da IA:**
   - no Claude Console, crie a chave (Chaves → Criar chave, nome `meu-financeiro-servidor`);
   - no servidor, rode `sudo mfin-chave` e cole a chave quando pedir.
7. **Parear os aparelhos:** rode `sudo mfin-codigo`. No app, vá em Configurações → Servidor e digite o código. Repita para cada aparelho.
8. **Testar:** abra `https://financas-api.drmateussoares.com/health`. A resposta deve ser `{"ok":true,"ai":true}`.

## Manutenção

- **Atualizar:** é automático, todo dia às 04:30, quando a pasta `server/` muda na `main`, e só se os testes passarem. Para forçar: `sudo mfin-atualizar`.
- **Ver se está rodando:** `systemctl status mfin`.
- **Trocar a chave da IA:** gere outra no Console, rode `sudo mfin-chave` e apague a antiga no Console.

## Open Finance (piloto, Meu Pluggy)
- Conecte os bancos em **meu.pluggy.ai**. No **dashboard.pluggy.ai**: adicione o conector *MeuPluggy* em *Customize*, crie uma *Development Application* (Client ID e Client Secret) e, na aplicação *Demo*, autorize a Meu Pluggy uma vez por banco; copie cada *Item ID*.
- No servidor: `sudo mfin-pluggy` (o segredo não aparece na tela). Fica só em `/etc/mfin/env` (600).
- Rota `GET /v1/bank?from=AAAA-MM-DD` (aparelho pareado): só leitura; remove CPF/CNPJ, titular e números completos; não grava nada.
- Rota `POST /v1/btc` (aparelho pareado): saldo público de Bitcoin a partir de chave pública (zpub/ypub/xpub) ou endereço; recusa chave privada e frase; não grava nem registra; 12 consultas por hora.
- Rota `POST /v1/eth` (aparelho pareado): saldo público de ETH (rede principal) por endereço 0x; mesmas regras.
- Rota `POST /v1/wallet-history` (aparelho pareado): `{ coin: btc|eth, keys }` devolve entradas e saídas com a cotação do dia em reais; mesmas regras, nada gravado.
- A Meu Pluggy atualiza os dados uma vez por dia; para forçar, reconecte o banco em meu.pluggy.ai.
- Comandos de administração ficam em `server/helpers.sh` e são reinstalados a cada `mfin-atualizar`.
