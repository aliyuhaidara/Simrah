# Moving Simrah to your Ubuntu 24.04 VPS

1. **Point the domain.** In your DNS, set an A record for the domain to the VPS IP (shown on the VPS page). Wait a few minutes.
2. **Log in** (TrueHost → your VPS → console, or `ssh root@<ip>` after adding an SSH key under Network → SSH Keys).
3. **Run the script** (copy `setup-ubuntu.sh` to the server first): `bash setup-ubuntu.sh your.domain you@email.com`
4. **Put the app there:** upload your current app folder (the files you run on cPanel, without `node_modules` and without `data`) to `/opt/simrah`, then `chown -R simrah:simrah /opt/simrah`. If it has a `package.json` with dependencies, run `cd /opt/simrah && sudo -u simrah npm install --omit=dev`.
5. **Move your data:** stop the old app (so the database isn't changing), then copy its `data` folder contents to `/var/lib/simrah` and `chown -R simrah:simrah /var/lib/simrah`.
6. **Settings:** `nano /etc/simrah/simrah.env` and add your SMTP and key settings (the same ones you had in cPanel's Environment variables).
7. **Start:** `systemctl start simrah` then check `systemctl status simrah` and `journalctl -u simrah -n 50`.
8. **Switch over:** once the site loads on the new domain/IP, change DNS for the live domain; keep the old host for a week as a fallback.

Updates: the in-app "Install an update" works as before; it restarts the app and the service brings it back (Restart=always).
Backups: `/var/backups/simrah` nightly (14 days). Also copy them off the server regularly.
