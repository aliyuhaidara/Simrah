#!/usr/bin/env bash
# Installs Watchman and DocuSeal on a fresh Linux VPS.  Use:  sudo ./install.sh [sign.yourdomain.com]
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
if ! command -v docker >/dev/null; then echo "Installing Docker from get.docker.com..."; curl -fsSL https://get.docker.com | sh; fi
docker compose version >/dev/null 2>&1 || { echo "Docker Compose is missing. Install the docker-compose-plugin package, then run this again."; exit 1; }
if [ ! -f .env ]; then
  umask 077
  { echo "POSTGRES_PASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"; echo "SIGN_HOST=${1:-}"; echo "INCLUDED_LISTS=us_ofac,us_csl,eu_csl,uk_csl,un_csl"; } > .env
  echo "Settings and a new database password were saved in $(pwd)/.env. Keep it private."
elif [ -n "${1:-}" ]; then sed -i "s|^SIGN_HOST=.*|SIGN_HOST=$1|" .env
fi
docker compose up -d
echo "Waiting for the services (the sanctions lists take a few minutes the first time)..."
ok=0; for _ in $(seq 60); do curl -sf -m 5 http://127.0.0.1:8084/v2/listinfo >/dev/null && ok=1 && break; sleep 5; done
[ "$ok" = 1 ] && echo "Watchman is answering on 127.0.0.1:8084" || echo "Watchman is not answering yet. Check:  docker compose logs watchman"
curl -s -m 10 -o /dev/null http://127.0.0.1:3010 && echo "DocuSeal is answering on 127.0.0.1:3010" || echo "DocuSeal is still starting. Check:  docker compose logs docuseal"
