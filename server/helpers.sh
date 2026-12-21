#!/usr/bin/env bash
# Comandos de administração do servidor do Meu Financeiro.
# Instalados pelo install.sh e reinstalados a cada atualização (mfin-atualizar), para que comandos novos cheguem sozinhos.
set -e

cat > /usr/local/bin/mfin-codigo <<'EOF'
#!/usr/bin/env bash
# Gera um código para parear um aparelho (notebook, iPhone, iPad).
sudo -u mfin env MFIN_DATA_DIR=/var/lib/mfin /usr/bin/node /opt/mfin/repo/server/server.mjs codigo
EOF

cat > /usr/local/bin/mfin-chave <<'EOF'
#!/usr/bin/env bash
# Grava a chave da API da IA sem mostrá-la na tela nem no histórico.
set -e
read -r -s -p "Cole a chave da API (não aparece na tela) e tecle Enter: " K; echo
[ -n "$K" ] || { echo "Nada colado."; exit 1; }
sudo sed -i '/^ANTHROPIC_API_KEY=/d' /etc/mfin/env
printf 'ANTHROPIC_API_KEY=%s\n' "$K" | sudo tee -a /etc/mfin/env >/dev/null
sudo chmod 600 /etc/mfin/env; unset K
sudo systemctl restart mfin && echo "Chave gravada e servidor reiniciado."
EOF

cat > /usr/local/bin/mfin-atualizar <<'EOF'
#!/usr/bin/env bash
# Atualiza quando a pasta server/ mudou na main — e só se os testes passarem.
set -e
cd /opt/mfin/repo && git fetch --quiet origin main
CUR=$(git rev-parse HEAD); NEW=$(git rev-parse origin/main)
[ "$CUR" != "$NEW" ] || exit 0
if git diff --quiet "$CUR" "$NEW" -- server/; then git -c advice.detachedHead=false checkout --quiet "$NEW"; exit 0; fi
git -c advice.detachedHead=false checkout --quiet "$NEW"
if node server/test.mjs >/tmp/mfin-test.log 2>&1 && node server/bank.test.mjs >>/tmp/mfin-test.log 2>&1 && { [ ! -f server/account.test.mjs ] || node server/account.test.mjs >>/tmp/mfin-test.log 2>&1; }; then
  [ -f server/helpers.sh ] && bash server/helpers.sh
  systemctl restart mfin; echo "Atualizado para $(cat server/VERSION)"
else git -c advice.detachedHead=false checkout --quiet "$CUR"; echo "Testes falharam; mantida a versão anterior"; fi
EOF

cat > /usr/local/bin/mfin-pluggy <<'EOF'
#!/usr/bin/env bash
# Open Finance (piloto, Meu Pluggy): grava Client ID, Client Secret e os IDs dos bancos (Item IDs)
# sem mostrar o segredo na tela nem no histórico. Nada disso vai para o GitHub.
set -e
echo "Dados do Dashboard da Pluggy (dashboard.pluggy.ai → sua aplicação de desenvolvimento)."
read -r -p "Client ID: " CID
read -r -s -p "Client Secret (não aparece na tela): " CS; echo
echo "IDs dos bancos (Item IDs da aplicação Demo), separados por vírgula."
echo "Opcional: um nome depois de '=' — ex.: 1111aaaa-...=Itau,2222bbbb-...=BB"
read -r -p "Item IDs: " ITEMS
CID=$(printf '%s' "$CID" | tr -d '[:space:]'); CS=$(printf '%s' "$CS" | tr -d '[:space:]'); ITEMS=$(printf '%s' "$ITEMS" | tr -d '\r\n\t')
if [ -z "$CID" ] || [ -z "$CS" ] || [ -z "$ITEMS" ]; then echo "Faltou algum dado; nada foi alterado."; exit 1; fi
sudo sed -i '/^PLUGGY_CLIENT_ID=/d;/^PLUGGY_CLIENT_SECRET=/d;/^PLUGGY_ITEMS=/d' /etc/mfin/env
printf 'PLUGGY_CLIENT_ID=%s\nPLUGGY_CLIENT_SECRET=%s\nPLUGGY_ITEMS=%s\n' "$CID" "$CS" "$ITEMS" | sudo tee -a /etc/mfin/env >/dev/null
sudo chmod 600 /etc/mfin/env; unset CS
sudo systemctl restart mfin && sleep 2 && echo "Pluggy configurada e servidor reiniciado. No app: Configurações → Bancos → Buscar agora."
EOF

chmod 755 /usr/local/bin/mfin-codigo /usr/local/bin/mfin-chave /usr/local/bin/mfin-atualizar /usr/local/bin/mfin-pluggy
