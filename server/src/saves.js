// Cloud save. The file from the phone is never trusted: only known fields pass, each forced into its valid range.
// It keeps the player's own game. Rankings never read it: they use the server's own replays.
const N = 50, SHOTS = 20;
const int = (v, lo, hi, d = 0) => { v = Math.floor(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const num = (v, lo, hi, d = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const DAY = /^\d{4}-\d\d-\d\d$/;
const pick = (o, re, f, max) => Object.fromEntries(Object.keys(obj(o)).filter((k) => re.test(k)).sort().slice(-max).map((k) => [k, f(o[k])]));
const LV = /^([0-9]|[1-4][0-9])$/;
export function cleanSave(x) {
  x = obj(x); const a = (v) => (Array.isArray(v) ? v : []), m = obj(x.meta), p = obj(x.pip), st = obj(x.st), dc = obj(x.dc), dna = obj(x.dna), sv = obj(x.sv);
  const inc = (v) => a(v).slice(0, 300).map((t) => num(t, 0, 600));
  return {
    u: int(x.u, 1, N, 1), s: Array.from({ length: N }, (_, i) => int(a(x.s)[i], 0, 3)), b: Array.from({ length: N }, (_, i) => int(a(x.b)[i], 0, 1e6)),
    sk: int(x.sk, 0, 7), ach: pick(x.ach, /^[a-z0-9]{2,10}$/, () => 1, 60), sec: pick(x.sec, LV, () => 1, N), sv: { b: int(sv.b, 0, 1e7), st: int(sv.st, 0, 9999) },
    st: { fz: int(st.fz, 0, 1e7), ru: int(st.ru, 0, 1e7), gm: int(st.gm, 0, 1e7), w: pick(st.w, LV, () => 1, N) },
    dc: { b: int(dc.b, 0, 1e6), s: int(dc.s, 0, 9999), l: DAY.test(dc.l) ? dc.l : '', w: int(dc.w, 0, 1e5), h: pick(dc.h, DAY, (v) => int(v, 0, 1e6), 30) },
    meta: { dust: int(m.dust, 0, 1e7), days: int(m.days, 0, 1e5), last: DAY.test(m.last) ? m.last : '', ph: pick(m.ph, /^(dawn|day|dusk|night)$/, (v) => (DAY.test(v) ? v : ''), 4), pa: pick(m.pa, /^(dawn|day|dusk|night)$/, () => 1, 4), chest: int(m.chest, 0, 1e6), wins: int(m.wins, 0, 1e6), wg: int(m.wg, 0, 1e6), read: int(m.read, 0, 100) },
    pip: { xp: int(p.xp, 0, 1e6), mood: num(p.mood, 0, 100, 70), t: int(p.t, 0, 4e12), pet: int(p.pet, 0, 4e12) },
    chest: { n: int(obj(x.chest).n, 0, 4e12) }, inv: { boost: int(obj(x.inv).boost, 0, 999) },
    dna: { fl: num(dna.fl, 0, 1e8), t: num(dna.t, 0, 1e8), runs: int(dna.runs, 0, 1e7), d: int(dna.d, 0, 1e7), iv: inc(dna.iv).slice(-80) },
    sh: Object.fromEntries(Object.entries(obj(x.sh)).filter(([k, g]) => /^(L([0-9]|[1-4][0-9])|D\d{4}-\d\d-\d\d)$/.test(k) && g && Array.isArray(g.f)).slice(0, 57).map(([k, g]) => [k, { x: int(g.x, 0, 1e5), f: inc(g.f), z: a(g.z).slice(0, 40).filter((e) => Array.isArray(e) && (e[1] === 'f' || e[1] === 'r')).map((e) => [num(e[0], 0, 600), e[1]]) }])),
  };
}
const mx = Math.max, un = (a, b) => ({ ...a, ...b });
const mxo = (a, b, max = 30) => { const o = { ...a }; for (const k in b) o[k] = mx(o[k] || 0, b[k]); return Object.fromEntries(Object.entries(o).sort().slice(-max)); };
/** Two devices played apart: keep the best of both. Things that can be spent come from the newer copy, so they are not doubled. */
export function mergeSave(old, neu) {
  const later = neu.dc.l >= old.dc.l ? neu.dc : old.dc;
  return { ...neu, u: mx(old.u, neu.u), s: old.s.map((v, i) => mx(v, neu.s[i])), b: old.b.map((v, i) => mx(v, neu.b[i])), ach: un(old.ach, neu.ach), sec: un(old.sec, neu.sec),
    sv: { b: mx(old.sv.b, neu.sv.b), st: mx(old.sv.st, neu.sv.st) }, st: { fz: mx(old.st.fz, neu.st.fz), ru: mx(old.st.ru, neu.st.ru), gm: mx(old.st.gm, neu.st.gm), w: un(old.st.w, neu.st.w) },
    dc: { ...later, b: mx(old.dc.b, neu.dc.b), w: mx(old.dc.w, neu.dc.w), h: mxo(old.dc.h, neu.dc.h) },
    meta: { ...neu.meta, days: mx(old.meta.days, neu.meta.days), pa: un(old.meta.pa, neu.meta.pa), chest: mx(old.meta.chest, neu.meta.chest), wins: mx(old.meta.wins, neu.meta.wins), wg: mx(old.meta.wg, neu.meta.wg), read: mx(old.meta.read, neu.meta.read) },
    pip: { ...neu.pip, xp: mx(old.pip.xp, neu.pip.xp) }, dna: neu.dna.runs >= old.dna.runs ? neu.dna : old.dna,
    sh: Object.fromEntries([...new Set([...Object.keys(old.sh), ...Object.keys(neu.sh)])].slice(0, 57).map((k) => [k, (old.sh[k]?.x || 0) > (neu.sh[k]?.x || 0) ? old.sh[k] : neu.sh[k] || old.sh[k]])) };
}
export function makeSaves({ db }) {
  async function store(d, uid, rev, data) {
    await d.q(`INSERT INTO saves(user_id,rev,data) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET rev=$2,data=$3,at=now()`, [uid, rev, data]);
    // a copy at most every 10 minutes, the newest 20 are kept
    const last = await d.one('SELECT at FROM save_versions WHERE user_id=$1 ORDER BY rev DESC LIMIT 1', [uid]);
    if (!last || Date.now() - new Date(last.at) > 600000) { await d.q('INSERT INTO save_versions(user_id,rev,data,at) VALUES ($1,$2,$3,now())', [uid, rev, data]); await d.q('DELETE FROM save_versions WHERE user_id=$1 AND rev NOT IN (SELECT rev FROM save_versions WHERE user_id=$1 ORDER BY rev DESC LIMIT $2)', [uid, SHOTS]); }
  }
  const lock = (d, uid) => d.q('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [uid]);
  return {
    get: async (uid) => (await db.one('SELECT rev,data,at FROM saves WHERE user_id=$1', [uid])) || { rev: 0, data: null },
    put: (uid, base, raw) => db.tx(async (d) => {
      await lock(d, uid); const cur = await d.one('SELECT rev,data FROM saves WHERE user_id=$1', [uid]); const neu = cleanSave(raw);
      const data = cur ? mergeSave(cleanSave(cur.data), neu) : neu, rev = (cur?.rev || 0) + 1; await store(d, uid, rev, data);
      return { rev, merged: !!cur && cur.rev !== base, data };
    }),
    versions: (uid) => db.q('SELECT rev,at FROM save_versions WHERE user_id=$1 ORDER BY rev DESC', [uid]),
    restore: (uid, rev) => db.tx(async (d) => {
      await lock(d, uid); const v = await d.one('SELECT data FROM save_versions WHERE user_id=$1 AND rev=$2', [uid, rev]); if (!v) return null;
      const cur = await d.one('SELECT rev FROM saves WHERE user_id=$1', [uid]); const n = (cur?.rev || 0) + 1, data = cleanSave(v.data); await store(d, uid, n, data); return { rev: n, data };
    }),
  };
}
