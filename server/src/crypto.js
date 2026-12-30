import { randomBytes, createHash, createHmac, scrypt, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
const kdf = promisify(scrypt);
export const token = (n = 32) => randomBytes(n).toString('base64url');
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const mac = (key, s) => createHmac('sha256', key).update(s).digest('hex');
// scrypt, N=2^15 r=8 p=3 (an OWASP-listed setting, 32 MB each). At most 4 at once, so a login flood cannot use up the memory
const P = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
let busy = 0; const wait = [];
async function gated(fn) {
  if (busy >= 4) { if (wait.length > 200) throw Object.assign(new Error('busy'), { statusCode: 503, pub: 'busy' }); await new Promise((r) => wait.push(r)); } else busy++;
  try { return await fn(); } finally { const n = wait.shift(); if (n) n(); else busy--; }
}
export const hashPassword = (pw) => gated(async () => { const s = randomBytes(16); return `s1$${s.toString('base64')}$${(await kdf(pw.normalize('NFKC'), s, 32, P)).toString('base64')}`; });
const DUMMY = `s1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`;
/** Takes the same time for a missing account, so names cannot be discovered by timing. */
export const checkPassword = (pw, stored) => gated(async () => {
  const [, s, h] = (stored || DUMMY).split('$'); const got = await kdf(pw.normalize('NFKC'), Buffer.from(s, 'base64'), 32, P);
  return timingSafeEqual(got, Buffer.from(h, 'base64')) && !!stored;
});
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const code = (n) => Array.from(randomBytes(n), (b) => ALPHA[b & 31]).join('');
const k32 = (key) => createHash('sha256').update('mfa:' + key).digest();
export function seal(key, txt) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k32(key), iv); const b = Buffer.concat([c.update(txt, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64'); }
export function open(key, s) { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', k32(key), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
// authenticator-app codes (RFC 6238)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotp() { const b = randomBytes(20); let bits = '', o = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) o += B32[parseInt(bits.slice(i, i + 5), 2)]; return o; }
export function totp(secret, step) {
  let bits = ''; for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const k = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))), m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', k).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
/** Returns the matching time step (newer than `last`, so a code works only once), or 0. */
export function checkTotp(secret, given, last, now = Date.now()) { const s = Math.floor(now / 30000); for (const d of [0, -1, 1]) if (s + d > last && timingSafeEqual(Buffer.from(totp(secret, s + d)), Buffer.from(given))) return s + d; return 0; }
