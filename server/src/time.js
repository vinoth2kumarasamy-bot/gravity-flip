// Leaderboard days, weeks, months and seasons follow Indian Standard Time.
const ist = (t) => new Date(t + 19800000);
export const istDay = (t = Date.now()) => ist(t).toISOString().slice(0, 10);
export function periods(t = Date.now()) {
  const d = ist(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, w = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate())); w.setUTCDate(w.getUTCDate() + 4 - (w.getUTCDay() || 7));
  const wk = Math.ceil(((w - Date.UTC(w.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7), p = (n) => String(n).padStart(2, '0');
  return { all: 'all', day: 'd' + istDay(t), week: `w${w.getUTCFullYear()}-${p(wk)}`, month: `m${y}-${p(m)}`, season: `s${y}-${Math.ceil(m / 3)}` };
}
