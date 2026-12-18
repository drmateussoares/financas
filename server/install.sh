#!/usr/bin/env bash
# Instalação do servidor do Meu Financeiro num Ubuntu 24.04 (AWS Lightsail).
# Uso (no terminal do servidor):
#   curl -fsSL https://raw.githubusercontent.com/drmateussoares/financas/main/server/install.sh | sudo bash -s -- financas-api.drmateussoares.com
# Pode ser executado de novo sem problema (idempotente).
set -euo pipefail

DOMAIN="${1:-}"; DOMAIN="${DOMAIN//[$'\r\n\t ']/}"; REPO="https://github.com/drmateussoares/financas.git"
[ -n "$DOMAIN" ] || { echo "Informe o domínio. Ex.: sudo bash install.sh financas-api.drmateussoares.com"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "Rode com sudo."; exit 1; }
echo "==> Instalando para $DOMAIN"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends nodejs git caddy ufw unattended-upgrades ca-certificates curl
dpkg-reconfigure -f noninteractive unattended-upgrades || true   # atualizações de segurança automáticas

NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 18 ] || { echo "Node.js >= 18 é necessário (encontrado $NODE_MAJOR)."; exit 1; }

# usuário sem privilégios e pastas
id mfin >/dev/null 2>&1 || useradd --system --home /var/lib/mfin --shell /usr/sbin/nologin mfin
install -d -m 700 -o mfin -g mfin /var/lib/mfin
install -d -m 755 /opt/mfin
install -d -m 700 /etc/mfin
[ -f /etc/mfin/env ] || { printf 'ANTHROPIC_API_KEY=\nMFIN_ALLOWED_ORIGIN=https://drmateussoares.github.io\nMFIN_DATA_DIR=/var/lib/mfin\nPORT=8787\n' > /etc/mfin/env; chmod 600 /etc/mfin/env; }

# código: segue a branch main (que só muda com aprovação do dono)
if [ ! -d /opt/mfin/repo/.git ]; then git clone --quiet --branch main "$REPO" /opt/mfin/repo; fi
cd /opt/mfin/repo && git fetch --quiet origin main && git -c advice.detachedHead=false checkout --quiet origin/main
echo "==> Versão $(cat server/VERSION) ($(git rev-parse --short HEAD))"
node server/test.mjs >/tmp/mfin-test.log 2>&1 || { echo "Os testes do servidor falharam; veja /tmp/mfin-test.log"; exit 1; }

# serviço com isolamento
cat > /etc/systemd/system/mfin.service <<'EOF'
[Unit]
Description=Meu Financeiro — servidor
After=network-online.target
[Service]
User=mfin
Group=mfin
EnvironmentFile=/etc/mfin/env
ExecStart=/usr/bin/node /opt/mfin/repo/server/server.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ReadWritePaths=/var/lib/mfin
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
MemoryMax=400M
[Install]
WantedBy=multi-user.target
EOF

# HTTPS automático (Let's Encrypt) pelo Caddy
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
  encode gzip
  request_body {
    max_size 13MB
  }
  reverse_proxy 127.0.0.1:8787
  header {
    Strict-Transport-Security "max-age=31536000"
    X-Content-Type-Options nosniff
    Referrer-Policy no-referrer
    -Server
  }
  log {
    output discard
  }
}
EOF

# comandos de administração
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
if node server/test.mjs >/tmp/mfin-test.log 2>&1; then systemctl restart mfin; echo "Atualizado para $(cat server/VERSION)"; else git -c advice.detachedHead=false checkout --quiet "$CUR"; echo "Testes falharam; mantida a versão anterior"; fi
EOF
chmod 755 /usr/local/bin/mfin-codigo /usr/local/bin/mfin-chave /usr/local/bin/mfin-atualizar

# atualização automática diária (só versões marcadas)
cat > /etc/systemd/system/mfin-update.service <<'EOF'
[Unit]
Description=Atualiza o servidor do Meu Financeiro
[Service]
Type=oneshot
ExecStart=/usr/local/bin/mfin-atualizar
EOF
cat > /etc/systemd/system/mfin-update.timer <<'EOF'
[Unit]
Description=Atualização diária do Meu Financeiro
[Timer]
OnCalendar=*-*-* 04:30:00
RandomizedDelaySec=900
Persistent=true
[Install]
WantedBy=timers.target
EOF

# firewall: só SSH e HTTPS
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null

systemctl daemon-reload
systemctl enable --now mfin mfin-update.timer
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/mfin-caddy.log 2>&1 || { echo "Configuração do Caddy inválida; veja /tmp/mfin-caddy.log"; cat /tmp/mfin-caddy.log; exit 1; }
systemctl restart caddy
sleep 2
curl -fsS http://127.0.0.1:8787/health && echo
echo
echo "==> Pronto. Próximos passos:"
echo "   1) sudo mfin-chave      (cole a chave da API da IA)"
echo "   2) sudo mfin-codigo     (gera o código para parear cada aparelho no app)"
echo "   Teste no navegador: https://$DOMAIN/health"
