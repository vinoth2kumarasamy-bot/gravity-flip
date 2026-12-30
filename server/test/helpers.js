import pg from 'pg';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { migrate } from '../src/db.js';
import { buildApp } from '../src/app.js';
import { makeEngine } from '../src/engine.js';
export const ORIGIN = 'https://game.test';
export const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
let n = 0;
export async function boot(over = {}) {
  const admin = process.env.TEST_ADMIN_URL; if (!admin) throw new Error('Use: npm test');
  const name = `t_${process.pid}_${++n}`, c = new pg.Client({ connectionString: admin }); await c.connect(); await c.query(`CREATE DATABASE ${name}`); await c.end();
  const dbUrl = admin.replace(/\/postgres$/, '/' + name); await migrate(dbUrl);
  const cfg = { prod: true, dbUrl, dbPool: 10, appKey: 'test-key-test-key-test-key-test-key!', origin: ORIGIN, trustProxy: 'loopback', workers: 2, accessMin: 15, refreshDays: 60, ticketHours: 6, limits: { net: 1e6, general: 1e6, auth: 1e6, runs: 1e6 }, log: false, ...over };
  const app = await buildApp(cfg); await app.ready(); return { app, cfg, db: app.gf.db, dbUrl };
}
let ip = 0;
/** A pretend phone: keeps its own cookie and short key, like the real page. */
export function phone(app, o = {}) {
  const p = { access: '', cookie: '', ip: o.ip || `10.${++ip >> 16 & 255}.${ip >> 8 & 255}.${ip & 255}`,
    async req(method, url, body, h = {}) {
      const r = await app.inject({ method, url: '/api/v1' + url, payload: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-gf': '1', origin: ORIGIN, 'x-forwarded-for': p.ip, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(p.access ? { authorization: 'Bearer ' + p.access } : {}), ...(p.cookie ? { cookie: p.cookie } : {}), ...h } });
      const sc = r.headers['set-cookie']; if (sc && !o.fixed) p.cookie = String(sc).split(';')[0]; let j = {}; try { j = r.json(); } catch {} if (j.access) p.access = j.access; return { s: r.statusCode, j, h: r.headers, raw: r.body };
    } };
  return p;
}
export const PW = 'correct horse 42';
export async function newPlayer(app, name) { const p = phone(app); const r = await p.req('POST', '/register', { username: name, password: PW, device: 'Test' }); if (r.s !== 200) throw new Error(name + ' ' + r.raw); p.name = name; p.codes = r.j.recoveryCodes; return p; }

// ---- honest runs: search a winning way through a level, then move each tap a little so it looks like a person
const E = makeEngine(html, true), GF = E.gf, today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const engine = E;
export const cfgFor = (k, x = {}) => ({ k, diff: 1, day: today(), boost: 0, pr: 0, pe: 0, pw: 0, ...x });
const memo = {};
export function solve(level) {
  if (memo[level]) return memo[level]; const G = 10; GF.start(level); let cur = [{ s: GF.snap(), path: null, t: 0 }], best = null;
  while (cur.length) {
    const next = new Map();
    for (const c of cur) for (const opt of [0, 1]) {
      GF.restore(c.s); let st = 'play', i = 0; for (; i < G; i++) { st = GF.step(i === 0 && opt === 1); if (st !== 'play') { i++; break; } }
      if (st === 'dead') continue; const path = opt ? { t: c.t, up: c.path } : c.path, sn = GF.snap(), got = sn.got.filter(Boolean).length;
      if (st === 'win') { if (!best || got > best.got) best = { got, path, n: c.t + i }; continue; }
      const key = `${sn.p.g}|${Math.round(sn.p.y / 4)}|${Math.round(sn.p.vy / 60)}|${sn.got.join('')}|${sn.fgd.join('')}|${sn.p.sl > 0}|${sn.p.mg > 0}|${sn.pug.join('')}`; if (!next.has(key)) next.set(key, { s: sn, path, t: c.t + G });
    }
    cur = [...next.values()]; if (cur.length > 300) { cur.sort((a, b) => b.s.got.filter(Boolean).length - a.s.got.filter(Boolean).length); cur = cur.slice(0, 300); }
  }
  if (!best) throw new Error('no way found for level ' + level); const taps = []; for (let q = best.path; q; q = q.up) taps.unshift(q.t); return memo[level] = { taps, n: best.n };
}
export function humanRun(level, seed = 1, x = {}) {
  const w = solve(level); let r = seed * 7919 % 2147483647 || 1; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647; let taps = w.taps.slice(); const cfg = cfgFor('L' + level, x);
  const tryIt = (t) => { const ev = t.map((q) => [q, 1]); const o = E.replay(cfg, ev, 60000); return { ev, o }; };
  for (let i = 0; i < taps.length; i++) for (let k = 0; k < 6; k++) { const t = taps.slice(); t[i] = Math.max(0, t[i] + Math.round((rnd() - 0.5) * 16)); if ((i && t[i] <= t[i - 1]) || (i < t.length - 1 && t[i] >= t[i + 1])) continue; if (t[i] !== taps[i] && tryIt(t).o.won) { taps = t; break; } }
  const f = tryIt(taps); return { cfg, ev: f.ev, n: f.o.n, score: f.o.score, cores: f.o.cores };
}
/** Sends a run like the real game does. The start time is moved back in the test database, so tests need not wait. */
export async function play(ctx, p, run, o = {}) {
  let ticket = null;
  if (!o.noTicket) { const s = await p.req('POST', '/runs', { board: run.cfg.k }); if (s.s !== 200) return s; ticket = s.j.ticket; if (!o.fast) await ctx.db.q(`UPDATE run_tickets SET created_at=created_at-make_interval(secs=>$2) WHERE id=$1`, [ticket, run.n / 120 + 2]); }
  const body = { id: randomUUID(), ticket, v: E.version, cfg: run.cfg, ev: run.ev, n: run.n, score: run.score, ...o.body }; const r = await p.req('POST', '/runs/finish', body); r.body = body; return r;
}
