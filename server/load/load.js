// Load test with pretend players. Each one does something about every 5 seconds, like a real person between runs:
// start a run, finish it (the server replays it), look at a board, save. 20,000 other players are already in the database.
import pg from 'pg'; import http from 'node:http'; import { spawn, execSync } from 'node:child_process'; import { randomUUID } from 'node:crypto'; import { readFileSync } from 'node:fs';
import { migrate } from '../src/db.js'; import { sha, token } from '../src/crypto.js'; import { humanRun, engine } from '../test/helpers.js';
const A = process.env.TEST_ADMIN_URL, PORT = 8098, ORIGIN = `http://127.0.0.1:${PORT}`, SECS = +(process.env.SECS || 25), STEPS = (process.env.USERS || '100,500,1000,2500').split(',').map(Number);
const c0 = new pg.Client({ connectionString: A }); await c0.connect(); await c0.query('CREATE DATABASE loadt'); await c0.end(); const url = A.replace(/\/postgres$/, '/loadt'); await migrate(url);
const db = new pg.Client({ connectionString: url }); await db.connect(); await db.query('SET search_path=gf');
await db.query(`INSERT INTO users(username,friend_code) SELECT 'P_'||i,'C'||i FROM generate_series(1,20000) i`); await db.query(`INSERT INTO board_best SELECT b.b,p.p,u.id,(random()*3000)::int,(random()*9000)::int,NULL,now() FROM users u,(VALUES ('T'),('L0'),('L1'),('S')) b(b),(VALUES ('all')) p(p)`); await db.query('ANALYZE');
const MAX = Math.max(...STEPS), toks = Array.from({ length: MAX }, () => token()); await db.query(`INSERT INTO sessions(user_id,access_hash,access_exp,expires_at) SELECT id,h,now()+interval '1 day',now()+interval '1 day' FROM (SELECT id,row_number() OVER () AS n FROM users LIMIT ${MAX}) u JOIN unnest($1::text[]) WITH ORDINALITY t(h,n) USING (n)`, [toks.map(sha)]);
const runs = []; for (let i = 0; i < 12; i++) runs.push(humanRun(i % 4, i + 1)); const boardUrls = ['T', 'L0', 'L1', 'S'].map((b) => '/api/v1/boards?board=' + b);
const srv = spawn('node', ['src/main.js'], { env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: url, APP_KEY: 'load-key-load-key-load-key-load-key!', PUBLIC_ORIGIN: ORIGIN, PORT, HOST: '127.0.0.1', LOAD: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity }); const cpu = () => { const f = readFileSync(`/proc/${srv.pid}/stat`, 'utf8').split(' '); return (+f[13] + +f[14]) / 100; }, mem = () => Math.round(+/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${srv.pid}/status`, 'utf8'))[1] / 1024);
const req = (m, p, t, b) => new Promise((ok) => { const s = process.hrtime.bigint(), d = b ? JSON.stringify(b) : null, r = http.request({ host: '127.0.0.1', port: PORT, method: m, path: p, agent, headers: { authorization: 'Bearer ' + t, 'x-gf': '1', ...(d ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(d) } : {}) } }, (x) => { let o = ''; x.on('data', (y) => (o += y)); x.on('end', () => ok({ ms: Number(process.hrtime.bigint() - s) / 1e6, s: x.statusCode, o })); }); r.on('error', () => ok({ ms: 0, s: 0, o: '' })); r.setTimeout(15000, () => r.destroy()); if (d) r.write(d); r.end(); });
for (let i = 0; i < 60; i++) { if ((await req('GET', '/readyz', 'x'.repeat(30))).s === 200) break; await new Promise((r) => setTimeout(r, 250)); }
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(0) : '-');
console.log(`Machine: ${execSync('nproc').toString().trim()} CPUs shared by server, database and test. ${SECS} s per step.`); console.log('players | req/s | p50 ms | p95 ms | p99 ms | failed | server CPU | memory | runs replayed');
for (const users of STEPS) {
  const T = [], end = Date.now() + SECS * 1000, c1 = cpu(), t1 = Date.now(); let bad = 0, fin = 0; const codes = {};
  await Promise.all(Array.from({ length: users }, async (_, i) => { const t = toks[i]; let k = i, ticket = null; await new Promise((r) => setTimeout(r, Math.random() * 5000));
    while (Date.now() < end) { let r; const run = runs[i % runs.length];
      if (k % 4 === 0) { r = await req('POST', '/api/v1/runs', t, { board: run.cfg.k }); try { ticket = JSON.parse(r.o).ticket; } catch {} }
      // finishing needs real playing time, so these are sent like offline runs: same replay work, not ranked
      else if (k % 4 === 1) { r = await req('POST', '/api/v1/runs/finish', t, { id: randomUUID(), ticket: null, v: engine.version, cfg: run.cfg, ev: run.ev, n: run.n, score: run.score }); if (r.s === 200) fin++; }
      else if (k % 4 === 2) r = await req('GET', boardUrls[i % 4], t); else r = await req('PUT', '/api/v1/save', t, { base: 0, data: { u: 5, s: [3, 2, 1] } });
      k++; T.push(r.ms); if (r.s !== 200) { bad++; codes[r.s] = (codes[r.s] || 0) + 1; } await new Promise((q) => setTimeout(q, 2500 + Math.random() * 5000)); } }));
  const sec = (Date.now() - t1) / 1000; T.sort((a, b) => a - b); console.log(`${users} | ${(T.length / sec).toFixed(0)} | ${pct(T, .5)} | ${pct(T, .95)} | ${pct(T, .99)} | ${bad} of ${T.length}${bad ? ' ' + JSON.stringify(codes) : ''} | ${Math.round((cpu() - c1) / sec * 100)}% of 1 core | ${mem()} MB | ${fin}`);
}
srv.kill('SIGTERM'); const code = await new Promise((r) => srv.on('exit', r)); console.log('clean stop:', code === 0 ? 'yes' : 'no, code ' + code); await db.end(); agent.destroy(); process.exit(0);
