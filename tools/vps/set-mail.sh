#!/usr/bin/env bash
# Asks for your mail (SMTP) details one by one and saves them for Simrah. Paste each answer, press Enter.
# Run as root:  bash set-mail.sh      (add a path to test somewhere else:  ENVFILE=/tmp/x.env bash set-mail.sh)
set -euo pipefail
F="${ENVFILE:-/etc/simrah/simrah.env}"
[ -f "$F" ] || { echo "Not found: $F (run setup-ubuntu.sh first)"; exit 1; }
ask() { local v; read -r -p "$1 " v; printf '%s' "${v:-$2}"; }
echo "Mail settings (the same ones from cPanel). Press Enter to accept [the default]."
HOST=$(ask "Mail server (SMTP host), e.g. mail.haidar.com.ng:" "")
PORT=$(ask "Port [465]:" "465")
USER=$(ask "Mailbox / username, e.g. simrah@haidar.com.ng:" "")
read -r -s -p "Password (hidden as you paste): " PASS; echo
FROM=$(ask "Send from [Simrah <$USER>]:" "Simrah <$USER>")
[ -n "$HOST" ] && [ -n "$USER" ] && [ -n "$PASS" ] || { echo "Host, username and password are all needed. Nothing saved."; exit 1; }
tmp=$(mktemp); grep -v -E '^#? ?(SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|MAIL_FROM)=' "$F" > "$tmp" || true
{ cat "$tmp"; echo "SMTP_HOST=$HOST"; echo "SMTP_PORT=$PORT"; echo "SMTP_USER=$USER"; echo "SMTP_PASS=$PASS"; echo "MAIL_FROM=$FROM"; } > "$F"; rm -f "$tmp"; chmod 600 "$F"
echo "Saved. Restarting Simrah…"; systemctl restart simrah 2>/dev/null || echo "(restart it yourself: systemctl restart simrah)"
echo "Done. Send a test from Administration → People → Come-back emails → Send test."
