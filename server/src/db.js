import pg from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
pg.types.setTypeParser(20, Number); // bigint counts
export function makeDb(cfg) {
  const pool = new pg.Pool({ connectionString: cfg.dbUrl, max: cfg.dbPool, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
    options: '-c search_path=gf -c statement_timeout=5000 -c lock_timeout=3000 -c idle_in_transaction_session_timeout=10000' });
  pool.on('error', () => {});
  const q = (t, p) => pool.query(t, p).then((r) => r.rows);
  const one = async (t, p) => (await q(t, p))[0];
  async function tx(fn) {
    const c = await pool.connect();
    const d = { q: (t, p) => c.query(t, p).then((r) => r.rows) }; d.one = async (t, p) => (await d.q(t, p))[0];
    try { await c.query('BEGIN'); const r = await fn(d); await c.query('COMMIT'); return r; }
    catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  }
  return { q, one, tx, pool, end: () => pool.end() };
}
/** Applies new files from migrations/ in order, each once, each inside a transaction. */
export async function migrate(url) {
  const c = new pg.Client({ connectionString: url }); await c.connect(); const done = [];
  try {
    await c.query('CREATE SCHEMA IF NOT EXISTS gf'); await c.query('SELECT pg_advisory_lock(74211)');
    await c.query('CREATE TABLE IF NOT EXISTS gf.migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    const dir = new URL('../migrations/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      if ((await c.query('SELECT 1 FROM gf.migrations WHERE name=$1', [f])).rowCount) continue;
      await c.query('BEGIN');
      try { await c.query(readFileSync(new URL(f, dir), 'utf8')); await c.query('INSERT INTO gf.migrations(name) VALUES ($1)', [f]); await c.query('COMMIT'); done.push(f); }
      catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  } finally { await c.end(); }
  return done;
}
