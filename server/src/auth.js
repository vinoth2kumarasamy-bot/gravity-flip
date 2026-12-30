// Accounts and sessions. Tokens are random; only their hashes are stored, so a leaked database gives nobody a login.
import { token, sha, code, hashPassword, checkPassword } from './crypto.js';
import { fail } from './errors.js';
export const NAME = '^[A-Za-z0-9_]{3,16}$';
const RESERVED = /^(admin|administrator|moderator|mod|system|support|official|gravityflip|root|staff|anthropic|claude)\d*$/i;
const WEAK = new Set(['password', 'password1', 'password123', '1234567890', '12345678910', 'qwertyuiop', 'gravityflip', 'iloveyou12', 'abcdefghij', '0123456789', '1111111111']);

export function makeAuth({ cfg, db, sec }) {
  const cleanDevice = (s) => String(s || '').replace(/[^\x20-\x7e]/g, '').slice(0, 80);
  function checkNew(name, pw) {
    if (RESERVED.test(name)) fail(400, 'name_reserved');
    if (WEAK.has(pw.toLowerCase()) || pw.toLowerCase().includes(name.toLowerCase()) || new Set(pw).size < 4) fail(400, 'password_weak');
  }
  async function open(d, userId, device, mfa = false) {
    const access = token(), refresh = token();
    const s = await d.one(`INSERT INTO sessions(user_id,access_hash,access_exp,device,expires_at,mfa_at) VALUES ($1,$2,now()+make_interval(mins=>$3),$4,now()+make_interval(days=>$5),$6) RETURNING id`,
      [userId, sha(access), cfg.accessMin, cleanDevice(device), cfg.refreshDays, mfa ? new Date() : null]);
    await d.q('INSERT INTO refresh_tokens(hash,session_id) VALUES ($1,$2)', [sha(refresh), s.id]);
    // at most 10 devices: the least recently used one is signed out
    await d.q(`UPDATE sessions SET revoked_at=now() WHERE id IN (SELECT id FROM sessions WHERE user_id=$1 AND revoked_at IS NULL ORDER BY last_used DESC OFFSET 10)`, [userId]);
    return { access, refresh, session: s.id };
  }
  const note = (d, uid, text) => d.q('INSERT INTO notices(user_id,text) VALUES ($1,$2)', [uid, text]);
  const event = (d, uid, kind, ok, r) => d.q('INSERT INTO login_events(user_id,kind,ok,device,ip_hash) VALUES ($1,$2,$3,$4,$5)', [uid, kind, ok, cleanDevice(r.device), r.ip]);
  const newCodes = async (d, uid) => { await d.q('DELETE FROM recovery_codes WHERE user_id=$1', [uid]); const cs = Array.from({ length: 6 }, () => `${code(5)}-${code(5)}`); for (const c of cs) await d.q('INSERT INTO recovery_codes(user_id,code_hash) VALUES ($1,$2)', [uid, sha(uid + c)]); return cs; };

  // --- slower and slower after wrong passwords. Counted per account+network and, more loosely, per account, so a stranger cannot easily lock a player out
  async function throttled(keys) { const r = await db.one('SELECT max(until) AS u FROM login_throttle WHERE key = ANY($1) AND until > now()', [keys]); if (r?.u) fail(429, 'try_later', { retryAfter: Math.ceil((new Date(r.u) - Date.now()) / 1000) }); }
  async function failed(key, free) {
    await db.q(`INSERT INTO login_throttle(key,fails,until,at) VALUES ($1,1,now(),now())
      ON CONFLICT (key) DO UPDATE SET fails = CASE WHEN login_throttle.at < now()-interval '1 day' THEN 1 ELSE login_throttle.fails+1 END, at=now(),
      until = now() + CASE WHEN login_throttle.at < now()-interval '1 day' OR login_throttle.fails+1 <= $2 THEN interval '0' ELSE make_interval(secs => least(900, 2 ^ least(login_throttle.fails+1-$2, 10))) END`, [key, free]);
  }
  const keysOf = (name, ip) => [`a:${name.toLowerCase()}:${ip}`, `n:${name.toLowerCase()}`];

  return {
    note, open, newCodes,
    async guest(r) {
      return db.tx(async (d) => {
        for (let i = 0; i < 5; i++) {
          const u = await d.one(`INSERT INTO users(username,friend_code) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id`, [`Pilot_${code(7)}`, code(8)]);
          if (u) { await event(d, u.id, 'guest', true, r); return open(d, u.id, r.device); }
        }
        fail(503, 'busy');
      });
    },
    /** New account, or turns the signed-in guest into a permanent account without losing anything. */
    async register(r, user) {
      checkNew(r.username, r.password);
      if (user && !user.is_guest) fail(409, 'already_registered');
      const h = await hashPassword(r.password);
      try {
        return await db.tx(async (d) => {
          let id;
          if (user) { const u = await d.one('UPDATE users SET username=$2, pass_hash=$3, is_guest=false WHERE id=$1 AND is_guest RETURNING id', [user.id, r.username, h]); if (!u) fail(409, 'already_registered'); id = u.id; }
          else id = (await d.one('INSERT INTO users(username,pass_hash,is_guest,friend_code) VALUES ($1,$2,false,$3) RETURNING id', [r.username, h, code(8)])).id;
          await event(d, id, 'register', true, r);
          const codes = await newCodes(d, id);
          if (user) await d.q('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id]);
          return { ...(await open(d, id, r.device)), codes };
        });
      } catch (e) { if (e.code === '23505') fail(409, 'name_taken'); throw e; }
    },
    async login(r) {
      const keys = keysOf(r.username, r.ip); await throttled(keys);
      const u = await db.one('SELECT id,pass_hash,role FROM users WHERE lower(username)=lower($1)', [r.username]);
      const good = await checkPassword(r.password, u?.pass_hash);
      if (!good) {
        await failed(keys[0], 5); await failed(keys[1], 30);
        if (u) await event(db, u.id, 'login', false, r);
        await sec('login_failed', u?.id, r.ip, {});
        fail(401, 'wrong_login');
      }
      return db.tx(async (d) => {
        await d.q('DELETE FROM login_throttle WHERE key=$1', [keys[0]]);
        const known = await d.one(`SELECT 1 AS x FROM login_events WHERE user_id=$1 AND ok AND device=$2 LIMIT 1`, [u.id, cleanDevice(r.device)]);
        if (!known) await note(d, u.id, `New sign-in from: ${cleanDevice(r.device) || 'unknown device'}. If this was not you, change your password.`);
        await event(d, u.id, 'login', true, r); return open(d, u.id, r.device);
      });
    },
    async refresh(raw) {
      const h = sha(raw || '');
      const out = await db.tx(async (d) => {
        const t = await d.one(`SELECT t.*, s.user_id, s.revoked_at, s.expires_at FROM refresh_tokens t JOIN sessions s ON s.id=t.session_id WHERE t.hash=$1 FOR UPDATE OF s`, [h]);
        if (!t || t.revoked_at || new Date(t.expires_at) < new Date()) return null;
        if (t.used_at) {
          // the answer may have been lost on a weak network: one quick retry is allowed, if the new token was never used
          const nx = await d.one('SELECT used_at FROM refresh_tokens WHERE hash=$1', [t.next_hash]);
          const soon = Date.now() - new Date(t.used_at) < 30000;
          if (!soon || !nx || nx.used_at) { await d.q('UPDATE sessions SET revoked_at=now() WHERE id=$1', [t.session_id]); await note(d, t.user_id, 'A used sign-in key was tried again, so that device was signed out for safety.'); return { stolen: t.user_id }; }
          await d.q('DELETE FROM refresh_tokens WHERE hash=$1', [t.next_hash]);
        }
        const access = token(), refresh = token();
        await d.q('UPDATE refresh_tokens SET used_at=coalesce(used_at,now()), next_hash=$2 WHERE hash=$1', [h, sha(refresh)]);
        await d.q('INSERT INTO refresh_tokens(hash,session_id) VALUES ($1,$2)', [sha(refresh), t.session_id]);
        await d.q(`UPDATE sessions SET access_hash=$2, access_exp=now()+make_interval(mins=>$3), last_used=now() WHERE id=$1`, [t.session_id, sha(access), cfg.accessMin]);
        return { access, refresh };
      });
      if (out?.stolen) await sec('refresh_reuse', out.stolen, null, {});
      if (!out || out.stolen) fail(401, 'signed_out');
      return out;
    },
    /** One indexed lookup per request, so a revoked session or suspended account stops at once. */
    async who(raw) {
      if (!raw || raw.length > 100) return null;
      const u = await db.one(`SELECT u.*, s.id AS session_id, s.mfa_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.access_hash=$1 AND s.access_exp>now() AND s.revoked_at IS NULL AND s.expires_at>now()`, [sha(raw)]);
      if (u) { delete u.pass_hash; u.suspended = u.status === 'suspended' && (!u.suspended_until || new Date(u.suspended_until) > new Date()); }
      return u || null;
    },
    logout: (u) => db.q('UPDATE sessions SET revoked_at=now() WHERE id=$1', [u.session_id]),
    async recover(r) {
      const keys = keysOf('recover:' + r.username, r.ip); await throttled(keys); checkNew(r.username, r.password);
      const u = await db.one('SELECT id FROM users WHERE lower(username)=lower($1) AND NOT is_guest', [r.username]);
      const h = await hashPassword(r.password);
      const out = u && await db.tx(async (d) => {
        const c = await d.one('UPDATE recovery_codes SET used_at=now() WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL RETURNING 1 AS x', [u.id, sha(u.id + r.code.toUpperCase().trim())]);
        if (!c) return null;
        await d.q('UPDATE users SET pass_hash=$2 WHERE id=$1', [u.id, h]); await d.q('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [u.id]);
        await note(d, u.id, 'Your password was changed with a recovery code. All other devices were signed out.'); await event(d, u.id, 'recover', true, r);
        return open(d, u.id, r.device);
      });
      if (!out) { await failed(keys[0], 5); await failed(keys[1], 10); await sec('recover_failed', u?.id, r.ip, {}); fail(401, 'wrong_code'); }
      return out;
    },
    /** Password check for sensitive actions; counts towards the same slow-down as signing in. */
    async confirm(u, password, ip) {
      const keys = keysOf(u.username, ip); await throttled(keys);
      const row = await db.one('SELECT pass_hash FROM users WHERE id=$1', [u.id]);
      if (!(await checkPassword(password || '', row.pass_hash))) { await failed(keys[0], 5); fail(403, 'wrong_password'); }
    },
    async changePassword(u, next) {
      checkNew(u.username, next); const h = await hashPassword(next);
      await db.tx(async (d) => { await d.q('UPDATE users SET pass_hash=$2 WHERE id=$1', [u.id, h]); await d.q('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL', [u.id, u.session_id]); await note(d, u.id, 'Your password was changed. Other devices were signed out.'); });
    },
  };
}
