#!/usr/bin/env bash
# Open Finance (Meu Pluggy / Pluggy Passport): grava Client ID, Client Secret e os IDs dos bancos (itemId)
# em /etc/mfin/env (600). O segredo não aparece na tela nem no histórico. Nada disso vai para o GitHub.
# Pede cada dado separadamente, repete se chegar vazio, mostra o que recebeu (mascarado) e testa na Pluggy antes de gravar.
# Instalado como /usr/local/bin/mfin-pluggy pelo helpers.sh.
set -e
ENVFILE="${MFIN_ENV:-/etc/mfin/env}"
PLUGGY_AUTH_URL="${PLUGGY_AUTH_URL:-https://api.pluggy.ai/auth}"
limpa() { local v="$1"; v="${v//$'\e[200~'/}"; v="${v//$'\e[201~'/}"; printf '%s' "$v" | tr -cd 'A-Za-z0-9._-'; }
mask() { local v="$1"; if [ ${#v} -le 8 ]; then printf '%s' "$v"; else printf '%s…%s' "${v:0:4}" "${v: -4}"; fi; }
echo "Dados do Meu Pluggy → \"Acesso via API\". Cole cada um com o botão \"Paste into terminal\"."
echo
while :; do
  read -r -p "1) Client ID (o código abaixo de \"Client ID\"): " CID || true; CID=$(limpa "$CID")
  if [ ${#CID} -ge 20 ]; then echo "   ✓ Client ID recebido: $(mask "$CID")"; break; fi
  echo "   ✗ Não chegou um Client ID válido. Cole de novo."
done
while :; do
  read -r -s -p "2) Client Secret (o código de visualização única; não aparece na tela): " CS || true; echo; CS=$(limpa "$CS")
  if [ ${#CS} -ge 16 ]; then echo "   ✓ Client Secret recebido (${#CS} caracteres, termina em …${CS: -2})"; break; fi
  if [ -z "$CS" ]; then echo "   ✗ Não chegou nada. Se o Chrome perguntar sobre a área de transferência, clique em Permitir e cole de novo."
  else echo "   ✗ Chegaram só ${#CS} caracteres; parece incompleto. Copie o secret inteiro e cole de novo."; fi
done
ITEMS=""; N=0
echo "3) Bancos: cole o itemId de um banco por vez (botão Copiar ao lado de \"itemId\")."
while :; do
  read -r -p "   itemId do banco $((N+1)) (ou só Enter para terminar): " ID || true; ID=$(limpa "$ID")
  if [ -z "$ID" ]; then
    if [ $N -ge 1 ]; then break; fi
    echo "   ✗ Informe pelo menos um banco."; continue
  fi
  if [ ${#ID} -lt 20 ]; then echo "   ✗ Esse itemId parece incompleto. Cole de novo."; continue; fi
  read -r -p "   Nome desse banco (ex.: Itau, XP): " NOME || true
  NOME=$(printf '%s' "$NOME" | tr -cd 'A-Za-z0-9 ._-' | sed 's/^ *//;s/ *$//')
  N=$((N+1)); ITEMS="${ITEMS:+$ITEMS,}$ID${NOME:+=$NOME}"; echo "   ✓ Banco $N: ${NOME:-sem nome} ($(mask "$ID"))"
done
echo
echo "Conferindo na Pluggy…"
if PLUGGY_CID="$CID" PLUGGY_CS="$CS" PLUGGY_URL="$PLUGGY_AUTH_URL" node -e 'fetch(process.env.PLUGGY_URL,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({clientId:process.env.PLUGGY_CID,clientSecret:process.env.PLUGGY_CS})}).then(r=>r.json().then(j=>process.exit(r.ok&&j.apiKey?0:1))).catch(()=>process.exit(2))' 2>/dev/null; then
  echo "   ✓ A Pluggy aceitou o Client ID e o Client Secret."
else
  echo "   ✗ A Pluggy NÃO aceitou essa combinação de Client ID e Client Secret. Nada foi gravado."
  echo "     Confira o Client ID e, se preciso, gere um novo secret no Meu Pluggy e rode sudo mfin-pluggy de novo."
  unset CS; exit 1
fi
sudo sed -i '/^PLUGGY_CLIENT_ID=/d;/^PLUGGY_CLIENT_SECRET=/d;/^PLUGGY_ITEMS=/d' "$ENVFILE"
printf 'PLUGGY_CLIENT_ID=%s\nPLUGGY_CLIENT_SECRET=%s\nPLUGGY_ITEMS=%s\n' "$CID" "$CS" "$ITEMS" | sudo tee -a "$ENVFILE" >/dev/null
sudo chmod 600 "$ENVFILE"; unset CS
sudo systemctl restart mfin && sleep 2 && echo "✓ Pluggy configurada com $N banco(s) e servidor reiniciado. No app: Configurações → Bancos → Buscar agora."
