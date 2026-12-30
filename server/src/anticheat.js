// Anti-cheat rules. Two layers:
//  1. HARD: the run is replayed with the real game code. An impossible or altered run is simply refused. No opinion needed.
//  2. SOFT: hints that a real, valid run may come from a bot. Hints only add points for a person to look at.
// To add a rule: add one function to SOFT. It gets the run and returns null or { w: points, d: details }.
const taps = (r) => r.ev.filter((e) => e[1] === 1).map((e) => e[0]);
export const SOFT = {
  // people cannot tap faster than about 14 times a second again and again
  tap_speed(r) { const t = taps(r); let n = 0; for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] < 8) n++; return n >= 5 ? { w: 25, d: { fast: n } } : null; },
  // simple bots decide on a fixed clock: nearly every gap is a multiple of the same number of steps
  fixed_clock(r) { const t = taps(r); if (t.length < 14) return null; for (const m of [12, 10, 9, 8, 6, 5]) { let k = 0; for (let i = 1; i < t.length; i++) if ((t[i] - t[i - 1]) % m === 0) k++; if (k >= (t.length - 1) * 0.95) return { w: 30, d: { every: m, taps: t.length } }; } return null; },
  // the phone reported a different score than the real one
  claimed_score(r) { return Math.abs(r.claimed - r.score) > 1 ? { w: 20, d: { claimed: r.claimed, real: r.score } } : null; },
};
export const LIMIT = 60; // points in 14 days, from at least two different rules, before scores are held for review
export async function assess(d, run) {
  const hits = Object.entries(SOFT).map(([rule, f]) => ({ rule, r: f(run) })).filter((x) => x.r);
  for (const h of hits) await d.q('INSERT INTO flags(user_id,run_id,rule,weight,detail) VALUES ($1,$2,$3,$4,$5)', [run.user, run.id, h.rule, h.r.w, h.r.d]);
  return hits.length;
}
/** Holds new scores off the boards for review. Playing goes on as normal, the player is told and can appeal. Never a ban. */
export async function review(d, user) {
  const s = await d.one(`SELECT coalesce(sum(w),0)::int AS pts, count(*)::int AS kinds FROM (SELECT rule, least(40,sum(weight)) AS w FROM flags WHERE user_id=$1 AND cleared_at IS NULL AND at>now()-interval '14 days' GROUP BY rule) x`, [user]);
  if (s.pts < LIMIT || s.kinds < 2) return false;
  const u = await d.one('UPDATE users SET rank_hold=true WHERE id=$1 AND NOT rank_hold RETURNING id', [user]);
  if (u) await d.q('INSERT INTO notices(user_id,text) VALUES ($1,$2)', [user, 'Your new scores are waiting for a check by a person before they show on the leaderboards. You can keep playing, and you can send an appeal.']);
  return true;
}
