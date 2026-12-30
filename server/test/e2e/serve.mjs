// A local server for browser tests: temporary database, http, no real data.
import pg from 'pg'; import { migrate } from '../../src/db.js'; import { buildApp } from '../../src/app.js';
const A = process.env.TEST_ADMIN_URL, port = +process.env.E2E_PORT || 8099, c = new pg.Client({ connectionString: A }); await c.connect(); await c.query('CREATE DATABASE e2e'); await c.end();
const dbUrl = A.replace(/\/postgres$/, '/e2e'); await migrate(dbUrl);
const app = await buildApp({ prod: false, dbUrl, dbPool: 10, appKey: 'e2e-key-e2e-key-e2e-key-e2e-key-e2e!', origin: `http://127.0.0.1:${port}`, trustProxy: '', workers: 2, accessMin: 15, refreshDays: 60, ticketHours: 6, limits: { net: 5000, general: 5000, auth: 500, runs: 500 }, log: false });
await app.listen({ port, host: '127.0.0.1' }); console.log('ready', dbUrl); process.on('SIGTERM', async () => { await app.close(); process.exit(0); });
