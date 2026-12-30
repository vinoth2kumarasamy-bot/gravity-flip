import { fail } from './errors.js';
const pair = (x, y) => (x < y ? [x, y] : [y, x]);
export function makeSocial({ db, note }) {
  return {
    list: (uid) => db.q(`SELECT u.username AS name,u.avatar,f.accepted_at IS NOT NULL AS friends,f.asked_by=$1 AS asked_by_me FROM friendships f JOIN users u ON u.id=CASE WHEN f.a=$1 THEN f.b ELSE f.a END WHERE f.a=$1 OR f.b=$1 ORDER BY u.username`, [uid]),
    /** Friends are added with a code, so nobody can be searched for or messaged by strangers. */
    async add(u, friendCode) {
      const o = await db.one('SELECT id FROM users WHERE friend_code=$1', [friendCode.toUpperCase()]); if (!o) fail(404, 'code_not_found'); if (o.id === u.id) fail(400, 'thats_you');
      return db.tx(async (d) => {
        const [a, b] = pair(u.id, o.id); await d.q('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [a + b]);
        if (await d.one('SELECT 1 AS x FROM blocks WHERE (user_id=$1 AND blocked=$2) OR (user_id=$2 AND blocked=$1)', [u.id, o.id])) fail(404, 'code_not_found');
        const n = await d.one('SELECT count(*)::int AS n FROM friendships WHERE a=$1 OR b=$1', [u.id]); if (n.n >= 200) fail(400, 'too_many_friends');
        const f = await d.one('SELECT * FROM friendships WHERE a=$1 AND b=$2', [a, b]);
        if (!f) { await d.q('INSERT INTO friendships(a,b,asked_by) VALUES ($1,$2,$3)', [a, b, u.id]); await note(d, o.id, `${u.username} sent you a friend request.`); return { state: 'asked' }; }
        if (!f.accepted_at && f.asked_by !== u.id) { await d.q('UPDATE friendships SET accepted_at=now() WHERE a=$1 AND b=$2', [a, b]); return { state: 'friends' }; }
        return { state: f.accepted_at ? 'friends' : 'asked' };
      });
    },
    async act(u, name, what) {
      const o = await db.one('SELECT id FROM users WHERE lower(username)=lower($1)', [name]); if (!o || o.id === u.id) fail(404, 'not_found'); const [a, b] = pair(u.id, o.id);
      if (what === 'accept') { const r = await db.one('UPDATE friendships SET accepted_at=now() WHERE a=$1 AND b=$2 AND accepted_at IS NULL AND asked_by<>$3 RETURNING a', [a, b, u.id]); if (!r) fail(404, 'not_found'); }
      if (what === 'remove' || what === 'block') await db.q('DELETE FROM friendships WHERE a=$1 AND b=$2', [a, b]);
      if (what === 'block') await db.q('INSERT INTO blocks(user_id,blocked) VALUES ($1,$2) ON CONFLICT DO NOTHING', [u.id, o.id]);
      if (what === 'unblock') await db.q('DELETE FROM blocks WHERE user_id=$1 AND blocked=$2', [u.id, o.id]);
      return { ok: true };
    },
    async report(u, name, reason) {
      const o = await db.one('SELECT id FROM users WHERE lower(username)=lower($1)', [name]); if (!o || o.id === u.id) fail(404, 'not_found');
      const n = await db.one(`SELECT count(*)::int AS n FROM reports WHERE by_user=$1 AND at>now()-interval '1 day'`, [u.id]); if (n.n >= 10) fail(429, 'try_later', { retryAfter: 86400 });
      await db.q('INSERT INTO reports(by_user,target,reason) VALUES ($1,$2,$3)', [u.id, o.id, reason]); return { ok: true };
    },
  };
}
