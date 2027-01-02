# Plano de incidentes

Use se houver acesso estranho, aparelho perdido, chave exposta ou suspeita de invasão. Anote a hora de cada passo.

## 1. Conter (na hora)
- **Aparelho perdido ou acesso estranho:** no app, Configurações → "Aparelhos com acesso" → Remover. Depois, trocar a senha mestra e refazer o Authenticator.
- **Chave da Pluggy exposta:** gerar outra no Meu Pluggy e cadastrar com `sudo mfin-pluggy`.
- **Chave da IA exposta:** revogar no console da Anthropic e cadastrar outra com `sudo mfin-chave`.
- **Conta do GitHub invadida:** trocar a senha, encerrar as sessões, revogar tokens e conferir as últimas publicações na `main`.
- **Servidor invadido:** parar a instância no Lightsail (sem apagar, para preservar as provas). O app continua abrindo nos aparelhos.

## 2. Entender
- O que foi acessado, de quando a quando, e por onde. Ver "Acessos recentes" no app e os registros do servidor.
- O cofre estava criptografado? Alguém pode ter a senha?

## 3. Recuperar
- Criar um servidor novo com `server/install.sh`, autorizar os aparelhos de novo e sincronizar a partir de um aparelho confiável.
- Se os dados foram alterados, voltar a uma versão anterior do cofre ou a um backup.

## 4. Avisar (quando houver clientes)
- Risco ou dano relevante: comunicar a ANPD e as pessoas afetadas em 3 dias úteis (Resolução CD/ANPD 15/2024; em dobro para agentes de pequeno porte). Falar com o advogado no primeiro dia.
- Dizer, em linguagem simples: o que houve, quais dados, o risco, o que foi feito e o que a pessoa deve fazer.

## 5. Registrar
- Data, causa, dados, pessoas afetadas, medidas e decisão sobre comunicar ou não. Guardar por 5 anos, mesmo sem comunicação. Nunca neste repositório, que é público.
- Corrigir a causa e criar um teste automático para ela não voltar.
