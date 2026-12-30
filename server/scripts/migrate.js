import { migrate } from '../src/db.js';
const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL; if (!url) { console.error('Set DATABASE_URL first.'); process.exit(1); }
const d = await migrate(url); console.log(d.length ? 'Applied: ' + d.join(', ') : 'Nothing to do, the database is up to date.');
