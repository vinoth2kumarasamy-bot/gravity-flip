import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeDb } from './db.js';
import { mac } from './crypto.js';
import { ApiError, fail } from './errors.js';
import { makeAuth, NAME } from './auth.js';
import { makeSaves } from './saves.js';
import { makeReplayer } from './replayer.js';
import { makeRuns, BOARD } from './runs.js';
import { makeBoards } from './boards.js';
import { makeSocial } from './social.js';
import { makeAdmin } from './admin.js';

const ROOT = new URL('../../', import.meta.url), PUB = new URL('../public/', import.meta.url);
const S = (o = {}) => ({ type: 'string', ...o }), O = (p, req = Object.keys(p)) => ({ type: 'object', additionalProperties: false, properties: p, required: req });
const name = S({ pattern: NAME }), pass = S({ minLength: 10, maxLength: 128 }), dev = S({ maxLength: 120 }), uuid = S({ pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' }), text = (n) => S({ minLength: 3, maxLength: n });

export async function buildApp(cfg) {
  const db = makeDb(cfg), html = readFileSync(new URL('index.html', ROOT), 'utf8');
  const replayer = await makeReplayer(html, cfg.workers), stats = { total: 0, errors: 0 };
  const app = Fastify({ logger: cfg.log ? { level: 'info', redact: ['req.headers.authorization', 'req.headers.cookie'], serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0] }) } } : false,
    trustProxy: cfg.trustProxy || false, bodyLimit: 16384, requestTimeout: 15000, connectionTimeout: 20000, keepAliveTimeout: 30000,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false, allErrors: false } } });
  const ipHash = (r) => mac(cfg.appKey, 'ip:' + r.ip).slice(0, 32); // addresses are never stored in readable form
  const sec = (kind, uid, ip, detail) => db.q('INSERT INTO security_events(kind,user_id,ip_hash,detail) VALUES ($1,$2,$3,$4)', [kind, uid || null, ip || null, detail || {}]).catch(() => {});
  const auth = makeAuth({ cfg, db, sec }), saves = makeSaves({ db }), runs = makeRuns({ cfg, db, replayer, sec }), boards = makeBoards({ db }), social = makeSocial({ db, note: auth.note });
  const admin = makeAdmin({ cfg, db, runs, boards, replayer, stats, sec, note: auth.note });

  // ---- request limits: a refilling allowance per visitor (network) and per player
  const buckets = new Map(), told = new Map();
  function allow(key, perMin) {
    const now = Date.now(); let b = buckets.get(key); if (!b) { if (buckets.size > 200000) buckets.clear(); b = { n: perMin, t: now }; buckets.set(key, b); }
    b.n = Math.min(perMin, b.n + (now - b.t) * perMin / 60000); b.t = now; if (b.n < 1) return false; b.n--; return true;
  }
  const sweep = setInterval(() => { const old = Date.now() - 120000; for (const [k, b] of buckets) if (b.t < old) buckets.delete(k); told.clear(); }, 60000); sweep.unref();
  function limit(req, kind, id) { if (allow(kind + ':' + id, cfg.limits[kind])) return; if (!told.has(id)) { told.set(id, 1); sec('rate_limited', req.user?.id, ipHash(req), { kind }); } fail(429, 'slow_down', { retryAfter: 10 }); }

  app.addHook('onRequest', async (req, rep) => {
    stats.total++;
    rep.headers({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()' });
    if (cfg.prod) rep.header('strict-transport-security', 'max-age=31536000');
    if (!req.url.startsWith('/api/')) return;
    rep.header('cache-control', 'no-store');
    limit(req, 'net', ipHash(req));
    // other websites cannot act for a signed-in player: changes need our own origin and our own header
    if (req.method !== 'GET') { const o = req.headers.origin; if ((o && o !== cfg.origin) || req.headers['x-gf'] !== '1') { sec('cross_site', null, ipHash(req), {}); fail(403, 'cross_site'); } }
  });
  app.setErrorHandler((e, req, rep) => {
    if (e instanceof ApiError || e.pub) { if (e.extra?.retryAfter) rep.header('retry-after', e.extra.retryAfter); return rep.code(e.statusCode).send({ error: e.pub, ...e.extra }); }
    if (e.validation) return rep.code(400).send({ error: 'bad_request', field: e.validation[0].instancePath || e.validation[0].params?.missingProperty || '' });
    if (e.statusCode && e.statusCode < 500) return rep.code(e.statusCode).send({ error: 'bad_request' });
    stats.errors++; req.log.error({ err: { message: e.message, code: e.code, stack: e.stack } }, 'failed'); return rep.code(500).send({ error: 'server_error' });
  });
  app.setNotFoundHandler((q, rep) => rep.code(404).send({ error: 'not_found' }));

  // ---- who is asking
  const bearer = (r) => (/^Bearer ([\w-]{20,100})$/.exec(r.headers.authorization || '') || [])[1];
  const seen = new Map();
  const player = async (req) => {
    const u = await auth.who(bearer(req)); if (!u) fail(401, 'sign_in'); req.user = u; limit(req, 'general', u.id);
    if ((seen.get(u.id) || 0) < Date.now() - 60000) { if (seen.size > 100000) seen.clear(); seen.set(u.id, Date.now()); await db.q('UPDATE users SET last_seen=now() WHERE id=$1', [u.id]); }
  };
  const active = async (req) => { await player(req); if (req.user.suspended) fail(403, 'suspended', { until: req.user.suspended_until, reason: req.user.status_reason }); };
  const isAdmin = async (req) => { await player(req); if (req.user.role !== 'admin') { sec('admin_refused', req.user.id, ipHash(req), {}); fail(404, 'not_found'); } if (req.user.suspended) fail(404, 'not_found'); };
  const mfa = async (req) => { await isAdmin(req); if (!req.user.mfa_at || Date.now() - new Date(req.user.mfa_at) > 8 * 3600000) fail(403, 'second_factor'); };
  const slow = async (req) => limit(req, 'auth', ipHash(req));

  // the long-lived key sits in a cookie that page scripts cannot read; the short one is kept in memory by the page
  const COOKIE = cfg.prod ? '__Host-gf' : 'gf';
  const setCookie = (rep, v) => rep.header('set-cookie', `${COOKIE}=${v || ''}; Path=/; HttpOnly; SameSite=Strict${cfg.prod ? '; Secure' : ''}; Max-Age=${v ? cfg.refreshDays * 86400 : 0}`);
  const getCookie = (req) => { for (const p of (req.headers.cookie || '').split(/; */)) if (p.startsWith(COOKIE + '=')) return p.slice(COOKIE.length + 1); return ''; };
  const signedIn = (rep, s, extra = {}) => { setCookie(rep, s.refresh); return { access: s.access, expiresIn: cfg.accessMin * 60, ...extra }; };
  const who = (req, b = {}) => ({ ...b, ip: ipHash(req) });
  const A = '/api/v1', on = (m, url, pre, schema, h) => app.route({ method: m, url: A + url, onRequest: [].concat(pre), schema, handler: h });
  const body = (p, req) => ({ body: O(p, req) }), none = undefined;

  app.get('/healthz', async () => ({ ok: true }));
  app.get('/readyz', async (q, rep) => { try { await db.one('SELECT 1 AS x'); return { ok: true }; } catch { return rep.code(503).send({ ok: false }); } });

  // ---- accounts
  on('POST', '/guest', slow, body({ device: dev }), async (q, r) => signedIn(r, await auth.guest(who(q, q.body))));
  on('POST', '/register', slow, body({ username: name, password: pass, device: dev }), async (q, r) => { const t = bearer(q); let u = null; if (t) { u = await auth.who(t); if (!u) fail(401, 'sign_in'); if (u.suspended) fail(403, 'suspended'); } const s = await auth.register(who(q, q.body), u); return signedIn(r, s, { recoveryCodes: s.codes }); });
  on('POST', '/login', slow, body({ username: name, password: S({ minLength: 1, maxLength: 128 }), device: dev }), async (q, r) => signedIn(r, await auth.login(who(q, q.body))));
  on('POST', '/refresh', slow, none, async (q, r) => { try { return signedIn(r, await auth.refresh(getCookie(q))); } catch (e) { if (e.pub === 'signed_out') setCookie(r, ''); throw e; } });
  on('POST', '/recover', slow, body({ username: name, password: pass, code: S({ pattern: '^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$' }), device: dev }), async (q, r) => signedIn(r, await auth.recover(who(q, q.body))));
  on('POST', '/logout', player, none, async (q, r) => { await auth.logout(q.user); setCookie(r, ''); return { ok: true }; });
  on('GET', '/me', player, none, async (q) => { const u = q.user; return { username: u.username, guest: u.is_guest, admin: u.role === 'admin' || undefined, avatar: u.avatar, region: u.region, showOnBoards: u.show_on_boards, friendCode: u.friend_code, since: u.created_at, suspended: u.suspended ? { until: u.suspended_until, reason: u.status_reason } : null, scoresOnHold: u.rank_hold,
    verified: await db.one('SELECT count(*)::int AS levels, coalesce(sum(cores),0)::int AS cores FROM progress WHERE user_id=$1', [u.id]), notices: await db.q('SELECT id,text,at,read_at IS NOT NULL AS read FROM notices WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [u.id]) }; });
  on('PATCH', '/me', active, body({ avatar: { type: 'integer', minimum: 0, maximum: 7 }, region: { anyOf: [S({ pattern: '^[A-Z]{2}(-[A-Z]{2})?$' }), { type: 'null' }] }, showOnBoards: { type: 'boolean' } }, []), async (q) => { const b = q.body, u = q.user; await db.q('UPDATE users SET avatar=$2,region=$3,show_on_boards=$4 WHERE id=$1', [u.id, b.avatar ?? u.avatar, b.region === undefined ? u.region : b.region, b.showOnBoards ?? u.show_on_boards]); return { ok: true }; });
  on('POST', '/me/notices/read', player, none, async (q) => { await db.q('UPDATE notices SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [q.user.id]); return { ok: true }; });
  on('POST', '/me/password', [slow, player], body({ current: S({ maxLength: 128 }), next: pass }), async (q) => { if (q.user.is_guest) fail(400, 'guest'); await auth.confirm(q.user, q.body.current, ipHash(q)); await auth.changePassword(q.user, q.body.next); return { ok: true }; });
  on('POST', '/me/recovery-codes', [slow, player], body({ password: S({ maxLength: 128 }) }), async (q) => { if (q.user.is_guest) fail(400, 'guest'); await auth.confirm(q.user, q.body.password, ipHash(q)); return { recoveryCodes: await db.tx((d) => auth.newCodes(d, q.user.id)) }; });
  on('GET', '/me/sessions', player, none, async (q) => ({ sessions: await db.q('SELECT id,device,created_at,last_used,id=$2 AS current FROM sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY last_used DESC', [q.user.id, q.user.session_id]), history: await db.q('SELECT kind,ok,device,at FROM login_events WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [q.user.id]) }));
  on('DELETE', '/me/sessions/:id', player, { params: O({ id: uuid }) }, async (q) => { const r = await db.one('UPDATE sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id', [q.params.id, q.user.id]); if (!r) fail(404, 'not_found'); return { ok: true }; });
  on('GET', '/me/export', player, none, async (q) => { const id = q.user.id; return { profile: await db.one('SELECT username,avatar,region,created_at FROM users WHERE id=$1', [id]), save: (await saves.get(id)).data, runs: await db.q('SELECT board,score,cores,won,ticks,at FROM runs WHERE user_id=$1 ORDER BY at', [id]), signIns: await db.q('SELECT kind,ok,device,at FROM login_events WHERE user_id=$1 ORDER BY id', [id]) }; });
  on('POST', '/me/delete', [slow, player], body({ password: S({ maxLength: 128 }), confirm: { const: 'DELETE' } }, ['confirm']), async (q, r) => { if (q.user.role === 'admin') fail(403, 'not_for_admins'); if (!q.user.is_guest) await auth.confirm(q.user, q.body.password, ipHash(q)); await db.q('DELETE FROM users WHERE id=$1', [q.user.id]); boards.clear(); setCookie(r, ''); return { ok: true }; });
  on('POST', '/me/appeal', player, body({ text: text(1000) }), async (q) => { if (!q.user.suspended && !q.user.rank_hold) fail(400, 'nothing_to_appeal'); try { await db.q('INSERT INTO appeals(user_id,text) VALUES ($1,$2)', [q.user.id, q.body.text]); } catch (e) { if (e.code === '23505') fail(409, 'already_sent'); throw e; } return { ok: true }; });

  // ---- save and runs
  on('GET', '/save', player, none, (q) => saves.get(q.user.id));
  app.route({ method: 'PUT', url: A + '/save', onRequest: active, bodyLimit: 262144, schema: body({ base: { type: 'integer', minimum: 0 }, data: { type: 'object' } }), handler: (q) => saves.put(q.user.id, q.body.base, q.body.data) });
  on('GET', '/save/versions', player, none, async (q) => ({ versions: await saves.versions(q.user.id) }));
  on('POST', '/save/restore', active, body({ rev: { type: 'integer', minimum: 1 } }), async (q) => (await saves.restore(q.user.id, q.body.rev)) || fail(404, 'not_found'));
  const lim = async (q) => limit(q, 'runs', q.user.id);
  on('POST', '/runs', [active, lim], body({ board: S({ pattern: BOARD }) }), (q) => runs.start(q.user, q.body.board));
  app.route({ method: 'POST', url: A + '/runs/finish', onRequest: [active, lim], bodyLimit: 65536, handler: (q) => runs.finish(q.user, q.body, ipHash(q)), schema: body({ id: uuid, ticket: { anyOf: [uuid, { type: 'null' }] }, v: S({ maxLength: 20 }), score: { type: 'integer' }, n: { type: 'integer', minimum: 1, maximum: 120 * 60 * 20 },
    cfg: O({ k: S({ pattern: BOARD }), diff: { enum: [0, 1, 2] }, day: S({ pattern: '^\\d{4}-\\d\\d-\\d\\d$' }), boost: { enum: [0, 1] }, pr: { enum: [0, 8] }, pe: { enum: [0, 25] }, pw: { enum: [0, 0.4] } }),
    ev: { type: 'array', maxItems: 4000, items: { type: 'array', minItems: 2, maxItems: 2, items: [{ type: 'integer', minimum: 0, maximum: 200000 }, { type: 'integer', minimum: 1, maximum: 4 }], additionalItems: false } } }) });
  on('GET', '/boards', active, { querystring: { type: 'object', additionalProperties: false, properties: { board: S({ pattern: BOARD.replace('S|', 'S|T|') }), period: { enum: ['all', 'day', 'week', 'month', 'season'] }, scope: { enum: ['all', 'region', 'friends'] }, offset: S({ pattern: '^\\d{1,5}$' }) }, required: ['board'] } },
    (q) => boards.list(q.user, { board: q.query.board, period: q.query.period || 'all', scope: q.query.scope || 'all', offset: Math.min(10000, +(q.query.offset || 0)), limit: 25 }));
  on('GET', '/boards/history', active, none, async (q) => ({ rows: await boards.history(q.user.id) }));

  // ---- friends and safety
  on('GET', '/friends', active, none, async (q) => ({ code: q.user.friend_code, friends: await social.list(q.user.id) }));
  on('POST', '/friends', [slow, active], body({ code: S({ pattern: '^[A-Za-z0-9]{8}$' }) }), (q) => social.add(q.user, q.body.code));
  on('POST', '/friends/act', active, body({ name, what: { enum: ['accept', 'remove', 'block', 'unblock'] } }), (q) => social.act(q.user, q.body.name, q.body.what));
  on('POST', '/reports', active, body({ name, reason: text(300) }), (q) => social.report(q.user, q.body.name, q.body.reason));

  // ---- admin
  on('POST', '/admin/mfa', [slow, isAdmin], body({ code: S({ pattern: '^\\d{6}$' }) }), (q) => admin.mfa(q.user, q.body.code, ipHash(q)));
  for (const k of ['overview', 'security', 'health', 'queue', 'log']) on('GET', '/admin/' + k, mfa, none, () => admin[k]());
  on('GET', '/admin/players', mfa, { querystring: O({ q: S({ pattern: '^\\w{1,16}$' }) }) }, async (q) => ({ rows: await admin.search(q.query.q) }));
  on('GET', '/admin/players/:name', mfa, { params: O({ name }) }, (q) => admin.player(q.params.name));
  on('POST', '/admin/players/:name', mfa, { params: O({ name }), ...body({ action: { enum: ['suspend', 'unsuspend', 'hold', 'release', 'hide_run', 'show_run', 'sign_out'] }, reason: text(300), days: { type: 'integer', minimum: 1, maximum: 365 }, run: uuid }, ['action', 'reason']) }, (q) => admin.act(q.user, q.params.name, q.body));
  on('POST', '/admin/reports/:id', mfa, { params: O({ id: S({ pattern: '^\\d{1,15}$' }) }), ...body({ reason: text(300) }) }, (q) => admin.closeReport(q.user, +q.params.id, q.body.reason));
  on('POST', '/admin/appeals/:id', mfa, { params: O({ id: S({ pattern: '^\\d{1,15}$' }) }), ...body({ accept: { type: 'boolean' }, answer: text(300) }) }, (q) => admin.answerAppeal(q.user, +q.params.id, q.body.accept, q.body.answer));

  // ---- the game itself and the admin page: a fixed list of files, nothing else can be reached
  const page = (src) => { const hs = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`); return { src, etag: `"${createHash('sha256').update(src).digest('hex').slice(0, 24)}"`, csp: `default-src 'none'; script-src 'self' ${hs.join(' ')}; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` }; };
  const file = (url, type, src, csp) => { const etag = `"${createHash('sha256').update(src).digest('hex').slice(0, 24)}"`; app.get(url, async (q, r) => { r.header('etag', etag).header('cache-control', 'no-cache').type(type); if (csp) r.header('content-security-policy', csp); if (q.headers['if-none-match'] === etag) return r.code(304).send(); return src; }); };
  const game = page(html.replace('</body>', '<script src="/online.js" defer></script></body>')), adm = page(readFileSync(new URL('admin.html', PUB), 'utf8'));
  file('/', 'text/html; charset=utf-8', game.src, game.csp); file('/admin', 'text/html; charset=utf-8', adm.src, adm.csp);
  file('/online.js', 'text/javascript; charset=utf-8', readFileSync(new URL('online.js', PUB)));
  for (const [f, t] of [['manifest.json', 'application/manifest+json'], ['sw.js', 'text/javascript; charset=utf-8'], ['icon-192.png', 'image/png'], ['icon-512.png', 'image/png']]) file('/' + f, t, readFileSync(new URL(f, ROOT)));

  // ---- cleaning: old tickets, sessions, logs
  const clean = () => Promise.all([db.q(`DELETE FROM run_tickets WHERE created_at<now()-interval '2 days'`), db.q(`DELETE FROM sessions WHERE expires_at<now() OR revoked_at<now()-interval '30 days'`), db.q(`DELETE FROM refresh_tokens WHERE used_at<now()-interval '7 days'`), db.q(`DELETE FROM login_events WHERE at<now()-interval '180 days'`), db.q(`DELETE FROM security_events WHERE at<now()-interval '90 days'`), db.q(`DELETE FROM login_throttle WHERE at<now()-interval '2 days'`), db.q(`DELETE FROM users WHERE is_guest AND last_seen<now()-interval '365 days'`)]).catch((e) => app.log.error({ err: e.message }, 'cleaning failed'));
  const cl = setInterval(clean, 3600000); cl.unref();
  app.addHook('onClose', async () => { clearInterval(sweep); clearInterval(cl); await replayer.close(); await db.end(); });
  app.decorate('gf', { db, replayer, admin, clean });
  return app;
}
