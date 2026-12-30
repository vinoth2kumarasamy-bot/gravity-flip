// All settings come from environment variables. Nothing secret is ever written in the code.
const need = (k) => { const v = process.env[k]; if (!v) throw new Error(`Missing setting ${k}. See docs/DEPLOYMENT_GUIDE.md`); return v; };
export function loadConfig(over = {}) {
  const prod = (process.env.NODE_ENV || 'production') === 'production';
  const c = {
    prod,
    port: +(process.env.PORT || 8080),
    host: process.env.HOST || '0.0.0.0',
    dbUrl: over.dbUrl || need('DATABASE_URL'),
    dbPool: +(process.env.DB_POOL || 10),
    // 32+ random characters; encrypts admin second-factor secrets and hashes network addresses
    appKey: over.appKey || need('APP_KEY'),
    // exact public address, for example https://play.example.com . Used to refuse requests from other sites
    origin: over.origin || need('PUBLIC_ORIGIN'),
    // addresses of the proxy in front, for example "10.0.0.0/8" or "loopback,uniquelocal". Empty = no proxy.
    // Wrong here means every player looks like one visitor, so check it after deploying (guide, step 7)
    trustProxy: process.env.TRUST_PROXY || '',
    workers: +(process.env.REPLAY_WORKERS || 2),
    accessMin: 15, refreshDays: 60, ticketHours: 6,
    // requests per minute: "net" per network, "general" per player. In India thousands of phones can share one mobile address, so "net" is high
    limits: process.env.NODE_ENV === 'test' && process.env.LOAD ? { net: 1e9, general: 1e9, auth: 1e9, runs: 1e9 } : { net: 12000, general: 240, auth: 60, runs: 60 },
    log: true,
    ...over,
  };
  if (c.appKey.length < 32) throw new Error('APP_KEY must have at least 32 characters');
  if (c.prod && !c.origin.startsWith('https://')) throw new Error('PUBLIC_ORIGIN must start with https:// in production');
  return c;
}
