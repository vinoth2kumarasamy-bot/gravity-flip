// A small pool of worker threads. A replay that takes too long is stopped and its worker replaced.
import { Worker } from 'node:worker_threads';
export async function makeReplayer(html, size, maxQueue = 500) {
  let id = 0, closed = false; const queue = [], ws = []; const info = {};
  const pump = () => { for (const w of ws) if (w.ready && !w.job && queue.length) { const j = queue.shift(); w.job = j; j.t = setTimeout(() => { w.w.terminate(); }, 4000); w.w.postMessage({ id: j.id, cfg: j.cfg, ev: j.ev, n: j.n }); } };
  const spawn = (slot) => new Promise((ok, no) => {
    const s = { w: new Worker(new URL('./engine-worker.js', import.meta.url), { workerData: { html }, env: {}, resourceLimits: { maxOldGenerationSizeMb: 128 } }), ready: false, job: null }; ws[slot] = s;
    s.w.on('message', (m) => { if (m.ready) { s.ready = true; info.version = m.version; info.names = m.names; ok(); pump(); return; } const j = s.job; s.job = null; clearTimeout(j.t); if (m.err) j.no(new Error(m.err)); else j.ok(m.res); pump(); });
    s.w.on('error', no);
    s.w.on('exit', () => { if (s.job) { clearTimeout(s.job.t); s.job.no(new Error('replay_timeout')); s.job = null; } s.ready = false; if (!closed) spawn(slot).catch(() => {}); });
  });
  await Promise.all(Array.from({ length: size }, (_, i) => spawn(i)));
  return { info, depth: () => queue.length,
    run: (cfg, ev, n) => new Promise((ok, no) => { if (queue.length >= maxQueue) return no(Object.assign(new Error('busy'), { statusCode: 503, pub: 'busy' })); queue.push({ id: ++id, cfg, ev, n, ok, no }); pump(); }),
    close: async () => { closed = true; await Promise.all(ws.map((s) => s.w.terminate())); } };
}
