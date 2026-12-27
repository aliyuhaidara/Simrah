#!/usr/bin/env bash
# Simrah on a fresh Ubuntu 24.04 VPS: Node 22, a self-restarting service, nginx, free HTTPS, firewall, nightly backups.
# Run as root:   bash setup-ubuntu.sh simrah.example.com you@example.com
# Then put the app files in /opt/simrah (see README.md), copy your data folder to /var/lib/simrah, and start it.
set -euo pipefail
DOMAIN="${1:?usage: setup-ubuntu.sh <domain> <email-for-https-certificate>}"; EMAIL="${2:?usage: setup-ubuntu.sh <domain> <email>}"
[ "$(id -u)" = 0 ] || { echo "Run as root"; exit 1; }

apt-get update -y && apt-get upgrade -y
apt-get install -y curl ca-certificates gnupg ufw nginx certbot python3-certbot-nginx sqlite3 unzip fail2ban unattended-upgrades

# Node 22 (the app needs >= 22.13)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# a service user, the app folder and the data folder (data lives outside the app so updates never touch it)
id simrah >/dev/null 2>&1 || useradd --system --home /opt/simrah --shell /usr/sbin/nologin simrah
mkdir -p /opt/simrah /var/lib/simrah /etc/simrah /var/backups/simrah
chown -R simrah:simrah /opt/simrah /var/lib/simrah

# settings file: edit /etc/simrah/simrah.env afterwards (SMTP, AI keys, Paystack…). Never put keys in chat.
if [ ! -f /etc/simrah/simrah.env ]; then
cat > /etc/simrah/simrah.env <<EOF
PORT=3000
HOST=127.0.0.1
DATA_DIR=/var/lib/simrah
APP_ORIGIN=https://$DOMAIN
# SMTP_HOST=mail.example.com
# SMTP_PORT=465
# SMTP_USER=simrah@example.com
# SMTP_PASS=
# MAIL_FROM=Simrah <simrah@example.com>
EOF
chmod 600 /etc/simrah/simrah.env
fi

cat > /etc/systemd/system/simrah.service <<'EOF'
[Unit]
Description=Simrah
After=network.target
[Service]
User=simrah
WorkingDirectory=/opt/simrah
EnvironmentFile=/etc/simrah/simrah.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=2
LimitNOFILE=65535
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable simrah

# nginx in front (large uploads, websockets/streams, long answers)
cat > /etc/nginx/sites-available/simrah <<EOF
server {
  listen 80; server_name $DOMAIN;
  client_max_body_size 200m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 300s; proxy_send_timeout 300s; proxy_buffering off;
  }
}
EOF
ln -sf /etc/nginx/sites-available/simrah /etc/nginx/sites-enabled/simrah; rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# firewall: SSH, web only (add 3478 later if you run your own call relay)
ufw allow OpenSSH; ufw allow 'Nginx Full'; ufw --force enable

# free HTTPS (the domain must already point at this server)
certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --no-eff-email --redirect -n || echo "HTTPS not issued yet: point the domain's A record at this server, then run: certbot --nginx -d $DOMAIN"

# nightly backup of the data folder (kept 14 days). Copy /var/backups/simrah off the server too.
cat > /usr/local/bin/simrah-backup <<'EOF'
#!/usr/bin/env bash
set -e
d=/var/backups/simrah/$(date +%F); mkdir -p "$d"
for f in /var/lib/simrah/*.db /var/lib/simrah/*.sqlite; do [ -f "$f" ] && sqlite3 "$f" ".backup '$d/$(basename "$f")'"; done
tar -czf "$d/files.tgz" --exclude='*.db*' --exclude='*.sqlite*' -C /var/lib/simrah . 2>/dev/null || true
find /var/backups/simrah -mindepth 1 -maxdepth 1 -mtime +14 -exec rm -rf {} +
EOF
chmod +x /usr/local/bin/simrah-backup
echo "17 2 * * * root /usr/local/bin/simrah-backup" > /etc/cron.d/simrah-backup

echo; echo "Done. Next: put the app in /opt/simrah, copy your data to /var/lib/simrah, then: systemctl start simrah"
