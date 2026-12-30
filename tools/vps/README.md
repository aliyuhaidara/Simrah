# Haidar.com.ng server tools

Needs a Linux VPS with root access. 4 GB of memory or more is a sensible start.

    unzip haidar-vps-kit.zip && cd vps
    sudo bash install.sh sign.haidar.com.ng

## Opening DocuSeal to the web
Point `sign.haidar.com.ng` at the VPS, then make your web server pass that name to `http://127.0.0.1:3010` with HTTPS.
On cPanel or Nginx use a reverse proxy; with nothing else on ports 80 and 443, `caddy reverse-proxy --from sign.haidar.com.ng --to 127.0.0.1:3010` does it.
Open it straight away and create the first account: the first visitor becomes the owner.

## Watchman
Only programs on the same server can reach it: `http://127.0.0.1:8084/v2/search?name=NAME&type=person`. Never put it on the public internet.

## Not installed
- **Marble** (transaction monitoring): Elastic License 2.0 does not allow offering it to others as a hosted service, which is how Haidar.com.ng sells its apps.
  Its published compose file is also for development only. Ask the maker for terms first.

## Backups and updates
Back up this whole folder, including `.env` and `data/`. Stop with `docker compose stop` before copying.
Update with `docker compose pull && docker compose up -d`.
