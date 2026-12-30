// Makes the first admin. Run it on the server: ADMIN_PASSWORD='...' npm run admin -- YourName
import { loadConfig } from '../src/config.js';
import { makeDb } from '../src/db.js';
import { hashPassword, newTotp, seal, code } from '../src/crypto.js';
const cfg = loadConfig(), db = makeDb(cfg), name = process.argv[2], pw = process.env.ADMIN_PASSWORD || '';
if (!/^[A-Za-z0-9_]{3,16}$/.test(name || '') || pw.length < 14) { console.error("Use: ADMIN_PASSWORD='at least 14 characters' npm run admin -- Name"); process.exit(1); }
const secret = newTotp();
await db.tx(async (d) => { const u = await d.one(`INSERT INTO users(username,pass_hash,is_guest,role,friend_code,show_on_boards) VALUES ($1,$2,false,'admin',$3,false) RETURNING id`, [name, await hashPassword(pw), code(8)]); await d.q('INSERT INTO admin_mfa(user_id,secret_enc) VALUES ($1,$2)', [u.id, seal(cfg.appKey, secret)]); });
console.log(`Admin ${name} created.\nAdd this key to an authenticator app now. It is shown only once:\n${secret}`); await db.end();
