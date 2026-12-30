import { periods } from './time.js';
import { fail } from './errors.js';
export function makeBoards({ db }) {
  const cache = new Map(); // public first pages only, 5 seconds
  const VIS = `u.show_on_boards AND NOT (u.status='suspended' AND (u.suspended_until IS NULL OR u.suspended_until>now()))`;
  return {
    clear: () => cache.clear(),
    async list(u, { board, period, scope, offset, limit }) {
      const p = periods()[period]; if (board === 'T' && period !== 'all') fail(400, 'total_is_all_time');
      if (scope === 'region' && !u.region) fail(400, 'no_region');
      const key = scope === 'friends' ? null : [board, p, scope === 'region' ? u.region : '', offset, limit].join('|'), hit = key && cache.get(key);
      let rows;
      if (hit && hit.t > Date.now()) rows = hit.rows;
      else {
        const w = [`b.board=$1`, `b.period=$2`, VIS], a = [board, p];
        if (scope === 'region') { a.push(u.region); w.push(`u.region=$${a.length}`); }
        if (scope === 'friends') { a.push(u.id); w.push(`(b.user_id=$${a.length} OR b.user_id IN (SELECT CASE WHEN a=$${a.length} THEN b ELSE a END FROM friendships WHERE accepted_at IS NOT NULL AND (a=$${a.length} OR b=$${a.length})))`); }
        a.push(limit, offset);
        // same score: the quicker run wins, then the earlier one
        rows = await db.q(`SELECT u.username AS name,u.avatar,u.region,b.score,b.ticks,b.user_id AS uid FROM board_best b JOIN users u ON u.id=b.user_id WHERE ${w.join(' AND ')} ORDER BY b.score DESC,b.ticks,b.at,b.user_id LIMIT $${a.length - 1} OFFSET $${a.length}`, a);
        if (key) { if (cache.size > 2000) cache.clear(); cache.set(key, { t: Date.now() + 5000, rows }); }
      }
      const mine = scope === 'all' ? await db.one(`SELECT b.score,b.ticks,(SELECT count(*)::int+1 FROM (SELECT 1 FROM board_best x JOIN users u ON u.id=x.user_id WHERE x.board=b.board AND x.period=b.period AND ${VIS} AND (x.score>b.score OR (x.score=b.score AND (x.ticks<b.ticks OR (x.ticks=b.ticks AND x.at<b.at)))) LIMIT 1000) z) AS rank FROM board_best b WHERE b.board=$1 AND b.period=$2 AND b.user_id=$3`, [board, p, u.id]) : null;
      return { board, period: p, rows: rows.map((r, i) => ({ rank: offset + i + 1, name: r.name, avatar: r.avatar, region: r.region, score: r.score, seconds: +(r.ticks / 120).toFixed(2), me: r.uid === u.id })), mine: mine ? { ...mine, more: mine.rank > 1000 } : null };
    },
    history: (uid) => db.q(`SELECT period,board,score FROM board_best WHERE user_id=$1 AND period<>'all' AND (period LIKE 's%' OR period LIKE 'm%') ORDER BY period DESC, score DESC LIMIT 60`, [uid]),
  };
}
