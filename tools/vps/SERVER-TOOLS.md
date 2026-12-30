# Watchman and DocuSeal for the Haidar.com.ng apps

Do the Simrah move in README.md first (it sets up nginx and HTTPS). Then, on the same VPS, with at least 4 GB of memory:

    sudo bash install.sh sign.haidar.com.ng

## Opening DocuSeal to the web
Point `sign.haidar.com.ng` at the VPS. Create `/etc/nginx/sites-available/sign`:

    server {
        listen 80;
        server_name sign.haidar.com.ng;
        client_max_body_size 50m;
        location / {
            proxy_pass http://127.0.0.1:3010;
            proxy_set_header Host $host;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }

Then run:

    ln -s /etc/nginx/sites-available/sign /etc/nginx/sites-enabled/
    nginx -t && systemctl reload nginx
    certbot --nginx -d sign.haidar.com.ng

Open it straight away and create the first account: the first visitor becomes the owner.

## Watchman
Only programs on the same server can reach it: `http://127.0.0.1:8084/v2/search?name=NAME&type=person`. Never put it on the public internet.

## Not installed
**Marble** (transaction monitoring): Elastic License 2.0 does not allow offering it to others as a hosted service, which is how Haidar.com.ng sells its apps.

## Backups and updates
The Simrah nightly backup does not include these. Back up this folder, including `.env` and `data/`, after `docker compose stop`.
Update with `docker compose pull && docker compose up -d`.
