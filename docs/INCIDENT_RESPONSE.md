# If something goes wrong
| What you see | Do this |
|---|---|
| Strange scores | Admin > Security > open the player > Hold scores. Look at the runs. Then Release, or hide the run. Never suspend on one hint |
| Someone took an account | Admin > player > Sign out everywhere. The player uses a recovery code |
| Many failed sign-ins | Waits start by themselves. If the server is slow, block the network in the server's firewall |
| Admin account in danger | On the server: `UPDATE gf.sessions SET revoked_at=now() WHERE user_id=(SELECT id FROM gf.users WHERE username='Name');` then make a new admin |
| Admin log says it was changed | Treat the server as entered: stop it, keep a copy of the disk, restore a backup on a new server with new `DB_PASSWORD` |
| Data lost | `check-backup.sh <file>` first, then `pg_restore` into an empty database, then change `DATABASE_URL` |
| `APP_KEY` leaked | Change it, delete rows in `gf.admin_mfa`, make a new admin. Players are not affected |
If players' personal data may have leaked, get legal advice quickly: Indian data protection law (DPDP Act, 2023) has duties to report.
