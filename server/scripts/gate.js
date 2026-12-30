// Build gate: stops a release when something unsafe is about to be published. Run: npm run gate
import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { makeEngine } from '../src/engine.js';
const root = new URL('../../', import.meta.url).pathname, sh = (c) => execSync(c, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); let bad = 0;
const check = (n, f) => { try { const r = f(); if (r) { bad++; console.log('STOP  ' + n + ': ' + r); } else console.log('ok    ' + n); } catch (e) { bad++; console.log('STOP  ' + n + ': ' + (e.stdout || e.message).toString().slice(0, 500)); } };
const files = sh('git ls-files -co --exclude-standard').trim().split('\n').filter((f) => !/\.(png|dump)$/.test(f)), read = (f) => readFileSync(root + f, 'utf8');
const SECRET = [/-----BEGIN [A-Z ]*PRIVATE KEY/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bsk-[A-Za-z0-9_-]{24,}/, /\bAIza[\w-]{35}\b/, /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\./, /postgres(ql)?:\/\/[^:\s'"`$]+:[^@\s'"`$]+@/];
check('no keys or passwords in the files', () => files.filter((f) => SECRET.some((r) => r.test(read(f)))).join(', '));
check('no keys or passwords in the history', () => { const h = execSync('git log -p --all --no-color -- . ":!*.png"', { cwd: root, encoding: 'utf8', maxBuffer: 2e8 }); return SECRET.filter((r) => r.test(h.replaceAll(/^.*const SECRET = .*$/gm, ''))).map(String).join(', '); });
check('no private files in git', () => files.filter((f) => /(^|\/)(\.env|.*\.(pem|key|jks|keystore|p12))$/.test(f)).join(', '));
check('every script can be read by Node', () => { for (const f of files.filter((x) => /^server\/.*\.(js|mjs)$/.test(x))) sh(`node --check ${f}`); });
check('no known security holes in add-ons', () => { execSync('npm audit --audit-level=moderate', { cwd: root + 'server', stdio: 'pipe' }); });
check('add-on versions are fixed', () => { JSON.parse(read('server/package-lock.json')); });
check('test tools are not open in the game', () => (/window\.__GF=/.test(read('index.html').replace('if(window.GF_TEST)window.__GF=', '')) ? '__GF is public' : ''));
check('server code never runs text as code', () => files.filter((f) => /^server\/(src|public)\//.test(f) && /\beval\(|new Function\(/.test(read(f))).join(', '));
check('player names are never put in the page as HTML', () => (/innerHTML/.test(read('server/public/online.js')) || /innerHTML/.test(read('server/public/admin.html')) ? 'innerHTML used' : ''));
check('database text is never built from input', () => files.filter((f) => /^server\/src\//.test(f) && /\$\{(q|b|p|req|body)\.(body|query|params)/.test(read(f))).join(', '));
check('game and server versions match', () => { const v = makeEngine(read('index.html')).version, w = JSON.parse(read('server/package.json')).version; return v === w ? '' : `${v} and ${w}`; });
console.log(bad ? `\n${bad} problem(s). Do not release.` : '\nAll checks passed.'); process.exit(bad ? 1 : 0);
