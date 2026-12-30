// Admin tools. Every route needs: admin role + a second-factor code given in this session, in the last 8 hours.
import { sha, checkTotp, open } from './crypto.js';
import { fail } from './errors.js';
export function makeAdmin({ cfg, db, runs, boards, replayer, stats, sec, note }) {
  const canon = (r) => JSON.stringify([r.actor, r.action, r.target, r.detail, new Date(r.at).toISOString()]);
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort());
  async function audit(d, actor, action, target, detail = {}) {
    await d.q('SELECT pg_advisory_xact_lock(74212)');
    const p = (await d.one('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1'))?.hash || 'start', at = new Date(), r = { actor, action, target, detail: sorted(detail), at };
    await d.q('INSERT INTO audit_log(actor,action,target,detail,at,prev_hash,hash) VALUES ($1,$2,$3,$4,$5,$6,$7)', [actor, action, target, r.detail, at, p, sha(p + canon(r))]);
  }
  const target = async (d, name) => { const t = await d.one('SELECT id,username,role FROM users WHERE lower(username)=lower($1) FOR UPDATE', [name]); if (!t) fail(404, 'not_found'); return t; };
  return {
    audit,
    async mfa(u, codeIn, ip) {
      const ok = await db.tx(async (d) => {
        const m = await d.one('SELECT * FROM admin_mfa WHERE user_id=$1 FOR UPDATE', [u.id]); if (!m) return false;
        const s = checkTotp(open(cfg.appKey, m.secret_enc), codeIn, Number(m.last_step)); if (!s) return false;
        await d.q('UPDATE admin_mfa SET last_step=$2 WHERE user_id=$1', [u.id, s]); await d.q('UPDATE sessions SET mfa_at=now() WHERE id=$1', [u.session_id]); await audit(d, u.username, 'admin_sign_in', null); return true;
      });
      if (!ok) { await sec('mfa_failed', u.id, ip, {}); fail(403, 'wrong_code'); }
      return { ok: true };
    },
    async overview() {
      const g = await db.one(`SELECT (SELECT count(*)::int FROM users) AS players,(SELECT count(*)::int FROM users WHERE NOT is_guest) AS registered,
        (SELECT count(*)::int FROM users WHERE created_at>now()-interval '1 day') AS new_24h,
        (SELECT count(DISTINCT user_id)::int FROM activity WHERE day=(now() AT TIME ZONE 'Asia/Kolkata')::date) AS dau,
        (SELECT count(DISTINCT user_id)::int FROM activity WHERE day>(now() AT TIME ZONE 'Asia/Kolkata')::date-30) AS mau,
        (SELECT count(*)::int FROM users WHERE last_seen>now()-interval '5 minutes') AS active_5min,
        (SELECT count(*)::int FROM runs WHERE at>now()-interval '1 day') AS runs_24h,
        (SELECT round(avg(play_ticks)/120.0/60,1)::float FROM activity WHERE day>(now() AT TIME ZONE 'Asia/Kolkata')::date-7) AS play_minutes_per_day,
        (SELECT count(*)::int FROM reports WHERE status='open') AS open_reports,(SELECT count(*)::int FROM appeals WHERE status='open') AS open_appeals,(SELECT count(*)::int FROM users WHERE rank_hold) AS on_hold`);
      const ret = await db.one(`WITH c AS (SELECT id,(created_at AT TIME ZONE 'Asia/Kolkata')::date AS d0 FROM users WHERE created_at>now()-interval '35 days')
        SELECT count(*) FILTER (WHERE d0<=(now() AT TIME ZONE 'Asia/Kolkata')::date-1)::int AS d1_of, count(*) FILTER (WHERE EXISTS(SELECT 1 FROM activity a WHERE a.user_id=c.id AND a.day=d0+1))::int AS d1,
        count(*) FILTER (WHERE d0<=(now() AT TIME ZONE 'Asia/Kolkata')::date-7)::int AS d7_of, count(*) FILTER (WHERE EXISTS(SELECT 1 FROM activity a WHERE a.user_id=c.id AND a.day=d0+7))::int AS d7 FROM c`);
      const days = await db.q(`SELECT to_char(day,'YYYY-MM-DD') AS day,count(*)::int AS players,sum(runs)::int AS runs FROM activity WHERE day>(now() AT TIME ZONE 'Asia/Kolkata')::date-14 GROUP BY day ORDER BY day`);
      return { ...g, retention: ret, days };
    },
    async security() {
      return { last_24h: await db.q(`SELECT kind,count(*)::int AS n,count(DISTINCT coalesce(ip_hash,''))::int AS networks FROM security_events WHERE at>now()-interval '1 day' GROUP BY kind ORDER BY n DESC`),
        recent: await db.q(`SELECT e.kind,u.username AS name,left(e.ip_hash,8) AS network,e.detail,e.at FROM security_events e LEFT JOIN users u ON u.id=e.user_id ORDER BY e.id DESC LIMIT 50`),
        flags: await db.q(`SELECT u.username AS name,u.rank_hold,sum(f.weight)::int AS points,array_agg(DISTINCT f.rule) AS rules,max(f.at) AS last FROM flags f JOIN users u ON u.id=f.user_id WHERE f.cleared_at IS NULL AND f.at>now()-interval '14 days' GROUP BY u.id ORDER BY points DESC LIMIT 50`) };
    },
    async health() {
      const t = process.hrtime.bigint(); await db.one('SELECT 1 AS x'); const ms = Number(process.hrtime.bigint() - t) / 1e6, m = process.memoryUsage();
      const s = await db.one(`SELECT pg_size_pretty(pg_database_size(current_database())) AS size,(SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database()) AS connections`);
      return { database_ms: +ms.toFixed(1), database_size: s.size, connections: s.connections, waiting_replays: replayer.depth(), memory_mb: Math.round(m.rss / 1048576), uptime_minutes: Math.round(process.uptime() / 60), requests: stats.total, errors: stats.errors, game_version: replayer.info.version };
    },
    search: (q) => db.q(`SELECT username AS name,is_guest,role,status,suspended_until,rank_hold,region,created_at,last_seen FROM users WHERE lower(username) LIKE lower($1)||'%' ORDER BY username LIMIT 30`, [q.replace(/[%_\\]/g, '\\$&')]),
    async player(name) {
      const u = await db.one('SELECT id,username AS name,is_guest,role,status,status_reason,suspended_until,rank_hold,region,created_at,last_seen FROM users WHERE lower(username)=lower($1)', [name]); if (!u) fail(404, 'not_found'); const id = u.id; delete u.id;
      return { ...u, runs: await db.q('SELECT id,board,score,cores,won,stage,ticks,ranked,hidden,held,at FROM runs WHERE user_id=$1 ORDER BY at DESC LIMIT 30', [id]), flags: await db.q('SELECT rule,weight,detail,cleared_at,at FROM flags WHERE user_id=$1 ORDER BY id DESC LIMIT 30', [id]), reports: await db.q('SELECT id,reason,status,at FROM reports WHERE target=$1 ORDER BY id DESC LIMIT 20', [id]) };
    },
    act: (admin, name, b) => db.tx(async (d) => {
      const t = await target(d, name); if (t.role === 'admin') fail(403, 'not_for_admins');
      if (b.action === 'suspend') { await d.q(`UPDATE users SET status='suspended',suspended_until=now()+make_interval(days=>$2),status_reason=$3 WHERE id=$1`, [t.id, b.days || 7, b.reason]); await note(d, t.id, `Your account is suspended for ${b.days || 7} days: ${b.reason}. You can send an appeal.`); }
      if (b.action === 'unsuspend') { await d.q(`UPDATE users SET status='active',suspended_until=NULL,status_reason=NULL WHERE id=$1`, [t.id]); await note(d, t.id, 'Your account is active again.'); }
      if (b.action === 'hold') await d.q('UPDATE users SET rank_hold=true WHERE id=$1', [t.id]);
      if (b.action === 'release') { await d.q('UPDATE users SET rank_hold=false WHERE id=$1', [t.id]); await d.q('UPDATE flags SET cleared_at=now() WHERE user_id=$1 AND cleared_at IS NULL', [t.id]); await d.q('UPDATE runs SET held=false WHERE user_id=$1', [t.id]); await runs.rebuild(d, t.id); await note(d, t.id, 'Your scores were checked and are back on the leaderboards.'); }
      if (b.action === 'hide_run' || b.action === 'show_run') { const r = await d.one('UPDATE runs SET hidden=$3 WHERE id=$1 AND user_id=$2 RETURNING id', [b.run, t.id, b.action === 'hide_run']); if (!r) fail(404, 'not_found'); await runs.rebuild(d, t.id); }
      if (b.action === 'sign_out') await d.q('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [t.id]);
      await audit(d, admin.username, b.action, t.username, { reason: b.reason, ...(b.days ? { days: b.days } : {}), ...(b.run ? { run: b.run } : {}) }); return { ok: true };
    }).then((r) => { boards.clear(); return r; }),
    queue: async () => ({ reports: await db.q(`SELECT r.id,t.username AS target,b.username AS by,r.reason,r.at FROM reports r JOIN users t ON t.id=r.target LEFT JOIN users b ON b.id=r.by_user WHERE r.status='open' ORDER BY r.id LIMIT 100`), appeals: await db.q(`SELECT a.id,u.username AS name,a.text,a.at,u.rank_hold,u.status FROM appeals a JOIN users u ON u.id=a.user_id WHERE a.status='open' ORDER BY a.id LIMIT 100`) }),
    closeReport: (admin, id, reason) => db.tx(async (d) => { const r = await d.one(`UPDATE reports SET status='closed' WHERE id=$1 AND status='open' RETURNING id`, [id]); if (!r) fail(404, 'not_found'); await audit(d, admin.username, 'close_report', String(id), { reason }); return { ok: true }; }),
    answerAppeal: (admin, id, accept, answer) => db.tx(async (d) => { const r = await d.one(`UPDATE appeals SET status=$2,answer=$3,closed_at=now() WHERE id=$1 AND status='open' RETURNING user_id`, [id, accept ? 'accepted' : 'rejected', answer]); if (!r) fail(404, 'not_found'); await note(d, r.user_id, `Your appeal was ${accept ? 'accepted' : 'not accepted'}: ${answer}`); await audit(d, admin.username, 'answer_appeal', String(id), { accept, answer }); return { ok: true }; }),
    async log() {
      const all = await db.q('SELECT * FROM audit_log ORDER BY id'); let p = 'start', broken = null;
      for (const r of all) { if (r.prev_hash !== p || r.hash !== sha(p + canon({ ...r, detail: sorted(r.detail) }))) { broken = r.id; break; } p = r.hash; }
      return { intact: broken === null, broken_at: broken, rows: all.slice(-100).reverse().map(({ id, actor, action, target: t, detail, at }) => ({ id, actor, action, target: t, detail, at })) };
    },
  };
}
