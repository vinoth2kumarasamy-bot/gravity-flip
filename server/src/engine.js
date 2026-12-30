// Runs the real game file without a screen, so a run can be replayed exactly. One copy per worker thread.
import vm from 'node:vm';
export function makeEngine(html, test = false) {
  const js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'then' ? undefined : () => {}), set: () => true });
  // a stand-in page element: accepts everything, shows nothing
  const noop = () => {};
  const el = () => { const o = { style: { setProperty: noop }, classList: { toggle: noop, add: noop, remove: noop }, width: 0, height: 0, textContent: '', innerHTML: '', getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }), getContext: (t) => (t === '2d' ? ctx2d : null), parentNode: { insertBefore: noop } };
    return new Proxy(o, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } }); };
  let day = [2026, 0, 1];
  class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(day[0], day[1], day[2], 12); } static now() { return new Date(day[0], day[1], day[2], 12).getTime(); } }
  const win = { innerWidth: 800, innerHeight: 400, devicePixelRatio: 1, addEventListener() {}, GF_TEST: test };
  const sb = { window: win, document: { documentElement: { classList: { toggle() {} } }, getElementById: el, querySelectorAll: () => [], addEventListener() {}, hidden: false, createElement: el }, navigator: {},
    localStorage: { getItem: () => null, setItem() {} }, requestAnimationFrame() {}, setTimeout() {}, setInterval() {}, clearTimeout() {}, Date: FixedDate };
  vm.createContext(sb); vm.runInContext(js, sb, { filename: 'game.js' });
  const B = win.GFB;
  return { gf: win.__GF, version: B.v, names: B.names(), replay(cfg, ev, n) { day = cfg.day.split('-').map(Number); day[1]--; return { ...B.replay(cfg, ev, n) }; } };
}
