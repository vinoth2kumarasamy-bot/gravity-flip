// A run is a list of taps, not a score. The server replays the taps with the real game and works out the score itself.
import { sha } from './crypto.js';
import { fail } from './errors.js';
import { assess, review } from './anticheat.js';
import { periods, istDay } from './time.js';
export const BOARD = '^(L([0-9]|[1-4][0-9])|S|D\\d{4}-\\d\\d-\\d\\d)$';
const near = (day, t = Date.now()) => { const a = Date.parse(day + 'T00:00:00Z'), b = Date.parse(istDay(t) + 'T00:00:00Z'); return Number.isFinite(a) && Math.abs(a - b) <= 864e5; };
export function makeRuns({ cfg, db, replayer, sec }) {
  async function putBest(d, board, uid, score, ticks, runId, at, ps) {
    for (const p of ps) await d.q(`INSERT INTO board_best(board,period,user_id,score,ticks,run_id,at) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (board,period,user_id) DO UPDATE SET score=$4,ticks=$5,run_id=$6,at=$7 WHERE ($4 > board_best.score) OR ($4 = board_best.score AND $5 < board_best.ticks)`, [board, p, uid, score, ticks, runId, at]);
  }
  // the "Total" board: the sum of a player's best verified score on every level
  const total = (d, uid) => d.q(`INSERT INTO board_best(board,period,user_id,score,ticks,run_id,at) SELECT 'T','all',$1,sum(score),sum(ticks),NULL,now() FROM board_best WHERE user_id=$1 AND period='all' AND board LIKE 'L%' HAVING count(*)>0
      ON CONFLICT (board,period,user_id) DO UPDATE SET score=excluded.score,ticks=excluded.ticks,at=CASE WHEN board_best.score=excluded.score THEN board_best.at ELSE now() END`, [uid]);
  /** Builds a player's places again from their visible runs. Used after a moderator hides or shows runs. */
  async function rebuild(d, uid) {
    await d.q('DELETE FROM board_best WHERE user_id=$1', [uid]);
    for (const r of await d.q('SELECT id,board,score,ticks,at FROM runs WHERE user_id=$1 AND ranked AND NOT hidden AND NOT held ORDER BY at', [uid])) await putBest(d, r.board, uid, r.score, r.ticks, r.id, r.at, Object.values(periods(+new Date(r.at))));
    await total(d, uid);
  }
  return {
    rebuild,
    async start(u, board) {
      if (board[0] === 'D' && !near(board.slice(1))) fail(400, 'wrong_day');
      const n = await db.one(`SELECT count(*)::int AS n FROM run_tickets WHERE user_id=$1 AND created_at>now()-interval '1 hour'`, [u.id]); if (n.n >= 1200) fail(429, 'try_later', { retryAfter: 600 });
      return { ticket: (await db.one('INSERT INTO run_tickets(user_id,board) VALUES ($1,$2) RETURNING id', [u.id, board])).id };
    },
    async finish(u, b, ip) {
      if (b.v !== replayer.info.version) fail(409, 'update_game', { version: replayer.info.version });
      const c = b.cfg; if (!near(c.day) || (c.k[0] === 'D' && c.k.slice(1) !== c.day)) fail(400, 'wrong_day');
      if (c.boost && c.k[0] !== 'L') fail(400, 'bad_run');
      for (let i = 1; i < b.ev.length; i++) if (b.ev[i][0] < b.ev[i - 1][0]) fail(400, 'bad_run');
      // the same request sent twice (weak network) gets the same answer and is never counted twice
      const again = async () => { const o = await db.one('SELECT * FROM runs WHERE id=$1', [b.id]); if (!o) return null; if (o.user_id !== u.id) fail(409, 'bad_run'); return { score: o.score, cores: o.cores, won: o.won, stage: o.stage, ranked: o.ranked, repeat: true }; };
      const old = await again(); if (old) return old;
      let t = null;
      if (b.ticket) {
        t = await db.one('SELECT * FROM run_tickets WHERE id=$1 AND user_id=$2', [b.ticket, u.id]);
        if (!t || t.board !== c.k) { await sec('bad_ticket', u.id, ip, {}); fail(400, 'bad_ticket'); }
        if (t.used_at) { await sec('ticket_replay', u.id, ip, {}); fail(409, 'ticket_used'); }
        const lived = (Date.now() - new Date(t.created_at)) / 1000, need = b.n / 120;
        // a run cannot end sooner than it takes to play it (3 seconds are allowed for a slow start request)
        if (lived < need * 0.97 - 3) { await db.q('UPDATE run_tickets SET used_at=now() WHERE id=$1', [t.id]); await sec('too_fast', u.id, ip, { lived, need }); fail(422, 'too_fast'); }
        if (lived > cfg.ticketHours * 3600) t = null; // too old for the boards; still fine as progress
      }
      const r = await replayer.run(c, b.ev, b.n);
      if (r.bad) { if (t) await db.q('UPDATE run_tickets SET used_at=now() WHERE id=$1', [t.id]); await sec('run_refused', u.id, ip, { why: r.bad, board: c.k }); fail(422, 'run_refused', { why: r.bad }); }
      const hash = sha(JSON.stringify([c.k, c.diff, b.ev, b.n])), now = new Date();
      try {
        return await db.tx(async (d) => {
          const me = await d.one('SELECT rank_hold FROM users WHERE id=$1 FOR UPDATE', [u.id]);
          let ranked = !!t;
          if (t && !(await d.one('UPDATE run_tickets SET used_at=now() WHERE id=$1 AND used_at IS NULL RETURNING id', [t.id]))) fail(409, 'ticket_used');
          // exactly the same taps as an earlier run, to 1/120 second: a copied recording (very short runs can match by chance)
          if (ranked && b.ev.length >= 8 && await d.one('SELECT 1 AS x FROM runs WHERE inputs_hash=$1 LIMIT 1', [hash])) { ranked = false; await d.q(`INSERT INTO flags(user_id,run_id,rule,weight,detail) VALUES ($1,$2,'copied_run',30,'{}')`, [u.id, b.id]); }
          await d.q('INSERT INTO runs(id,user_id,board,cfg,inputs,inputs_hash,score,cores,gems,stage,ticks,won,ranked,held,at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)', [b.id, u.id, c.k, c, JSON.stringify(b.ev), hash, r.score, r.cores, r.gems, r.stage, b.n, r.won, ranked, me.rank_hold, now]);
          await assess(d, { id: b.id, user: u.id, ev: b.ev, n: b.n, score: r.score, claimed: b.score, cfg: c }); await review(d, u.id);
          if (r.won && c.k[0] === 'L') await d.q('INSERT INTO progress(user_id,level,cores) VALUES ($1,$2,$3) ON CONFLICT (user_id,level) DO UPDATE SET cores=greatest(progress.cores,$3)', [u.id, +c.k.slice(1), r.cores]);
          if (ranked && !me.rank_hold) { await putBest(d, c.k, u.id, r.score, b.n, b.id, now, Object.values(periods(+now))); if (c.k[0] === 'L') await total(d, u.id); }
          await d.q('INSERT INTO activity(user_id,day,runs,play_ticks) VALUES ($1,$2,1,$3) ON CONFLICT (user_id,day) DO UPDATE SET runs=activity.runs+1, play_ticks=activity.play_ticks+$3', [u.id, istDay(), b.n]);
          return { score: r.score, cores: r.cores, won: r.won, stage: r.stage, ranked: ranked && !me.rank_hold, held: me.rank_hold };
        });
      } catch (e) { if (e.code === '23505') { const o = await again(); if (o) return o; } throw e; }
    },
  };
}
