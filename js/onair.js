// The race being run right now, on the first page: when it starts, who leads and on which lap.
// The calendar decides when to look; the order comes from a public ESPN feed that has no contract behind it:
// if it does not answer, the page still says that the race is on. Positions in 3D are not public while a race is run.
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard', MIN = 6e4, H1 = 36e5;
export const start = x => Date.parse(`${x.d}T${x.t || '12:00'}:00Z`);
const same = (a, b) => a.y === b.y && a.r === b.r;
/** what the first page should show now: the race under way (or just run and not yet in the archive), and the next one */
export function now(next, index, t = Date.now()) {
  const L = (next || []).filter(x => !index.some(e => same(e, x))), on = L.find(x => t > start(x) - 45 * MIN && t < start(x) + 72 * H1);
  return { on, next: L.find(x => x !== on && start(x) > t - 45 * MIN) };
}
/** order and lap from the feed, or null when it speaks of another race */
export function read(j, x) {
  for (const e of j?.events || []) for (const c of e.competitions || []) {
    const d = Date.parse(c.startDate || c.date); if (!/race/i.test(c.type?.abbreviation || c.type?.text || '') && String(c.type?.id) !== '3' || /sprint/i.test(c.type?.abbreviation || c.type?.text || '') || !(Math.abs(d - start(x)) < 8 * H1)) continue;
    return { state: c.status?.type?.state, lap: +c.status?.period || 0, note: c.status?.type?.description || '', order: [...(c.competitors || [])].sort((a, b) => a.order - b.order).map(q => q.athlete?.displayName || '').filter(Boolean) };
  } return null;
}
/** keeps `draw(info)` up to date until the returned function is called */
export function follow(x, draw, blocked) {
  let dead = false, id = 0, last = null, okT = 0; const step = async () => {
    if (dead) return; const t = Date.now(), s = start(x), look = !blocked && !document.hidden && t > s - 10 * MIN && t < s + 5 * H1 && last?.state !== 'post';
    if (look) try { const r = await fetch(FEED, { cache: 'no-store' }), q = r.ok ? read(await r.json(), x) : null; if (q) { last = q; okT = Date.now(); } } catch { /* no answer: the page says only that the race is on */ }
    if (dead) return; const st = last && (last.state === 'post' || Date.now() - okT < 3 * MIN) ? last : null, phase = st?.state === 'post' || t > s + 3.5 * H1 && st?.state !== 'in' ? 'done' : t < s && st?.state !== 'in' ? 'soon' : 'live';
    draw({ phase, mins: Math.max(1, Math.round((s - t) / MIN)), lap: phase === 'live' ? st?.lap : 0, order: st && st.state !== 'pre' ? st.order : [] }); id = setTimeout(step, look ? 15e3 : MIN);
  }; const vis = () => { if (!document.hidden) { clearTimeout(id); step(); } }; document.addEventListener('visibilitychange', vis); step(); return () => { dead = true; clearTimeout(id); document.removeEventListener('visibilitychange', vis); };
}
