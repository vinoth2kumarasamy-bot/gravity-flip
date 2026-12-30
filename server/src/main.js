import { loadConfig } from './config.js';
import { buildApp } from './app.js';
const cfg = loadConfig(), app = await buildApp(cfg);
await app.listen({ port: cfg.port, host: cfg.host });
let going = false; // finish open requests before stopping
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { if (going) return; going = true; const t = setTimeout(() => process.exit(1), 15000); t.unref(); await app.close(); process.exit(0); });
