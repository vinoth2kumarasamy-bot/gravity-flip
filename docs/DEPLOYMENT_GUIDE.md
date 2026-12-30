# Putting it online (nothing is deployed yet)
**These steps are written but not tried on a real server.**

## Costs (prices read on 30 Dec 2026; rupees are rough, at about 90 per dollar, without tax)
| Choice | Per month | Good for |
|---|---|---|
| Oracle "Always Free" Arm server | ₹0 | A trial. Halved in 2026 to 2 CPUs/12 GB; often no free machine in Mumbai or Hyderabad; idle machines may be taken back |
| Render free | ₹0 | Not suitable: sleeps after 15 minutes, and its free database is deleted after 30 days |
| Supabase free | ₹0 | Your 2 free projects are both in use |
| DigitalOcean Bangalore, 1 GB / 2 GB | $6 / $12, about ₹550 / ₹1,100 | First real players. Weekly backups add 20% |
Also a web address (domain), roughly ₹1,000 a year.

## Steps
1. Get a server with Docker, and point your domain to its address.
2. Copy the project there. In `deploy/`, make a file `.env` with three lines: `DOMAIN=play.yourname.in`, `DB_PASSWORD=` and `APP_KEY=`, the last two each filled with the output of `openssl rand -hex 32`. Keep a copy of `APP_KEY` in a safe place; without it admin codes stop working.
3. `cd deploy && docker compose up -d --build`
4. Open `https://play.yourname.in/readyz`. It should say `{"ok":true}`.
5. Make the admin: `docker compose exec -e ADMIN_PASSWORD='14+ characters' game node scripts/create-admin.js YourName`. Add the key it prints to an authenticator app.
6. Backups: run `server/scripts/backup.sh` every day (cron) and copy the files to another place. Once a month run `check-backup.sh`.
7. **Check the proxy setting:** sign in from two different networks, then look at Admin > Security. The "network" values must differ. If they are the same, correct `TRUST_PROXY`.

## New version / going back
Change the version in `index.html` (`GV`) and `server/package.json` together, run `npm run gate && npm test && npm run e2e`, take a backup, then `docker compose up -d --build`. To go back, check out the earlier version and do the same. Database files only add things.
