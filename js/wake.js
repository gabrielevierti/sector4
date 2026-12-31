// The air behind the cars, and what it is worth. MODEL: wake strength from the losses that F1 itself published for each generation of cars
// (a car of 2021 loses 35% of its downforce 20 m behind another and 46% at 10 m; one of 2022 4% and 18%). For 2026 the figures are a guess in between.
// What DRS and slipstream are worth on each straight is measured instead, on the real top speeds of the whole race.
import { clamp, mod, upper } from './util.js';
import { med } from './stints.js';

const LOSS = { 2018: [.46, .35], 2019: [.46, .35], 2022: [.18, .04], 2026: [.20, .10] };
/** the car whose wake a driver is in at a race time: metres, side offset, share of drag and of downforce lost */
export function tow(race, view, d, t) {
  const c = view.cars3[d.i]; if (!c?.vis || race.flag(d, t) & 64) return null; const P = view.path; let b = null, x = 95; for (const q of view.cars3) { if (q === c || !q.vis || race.flag(q.d, t) & 64) continue; const g = mod(q.s - c.s, P.L); if (g < x && g > 3) { x = g; b = q; } } if (!b) return null;
  const v = race.val(d, 'v', t), gap = Math.max(1, x - 5.5), side = Math.abs(view.Y[d.i] - view.Y[b.d.i]), w = 1.3 + gap * .035, in1 = Math.exp(-((side / w) ** 2)), [l10, l20] = LOSS[race.era], k = Math.log(l10 / l20) / 10;
  return { of: b.d, gap, side, in: in1, v, drag: v > 80 ? in1 * .42 / (1 + gap / 16) : 0, down: v > 80 ? in1 * Math.min(l10 * 1.15, l10 * Math.exp(-k * (gap - 10))) : 0 };
}
/** the straights of a circuit where it matters: from the exit of a corner to the braking point, with the DRS stretch if the race had one */
export function straights(race, P) {
  if (race.str) return race.str; const n = P.n, st = P.step, k = new Uint8Array(n), use = new Float32Array(n); for (let i = 0; i < n; i++) k[i] = Math.abs(P.kappa(i * st)) < 1 / 520 ? 1 : 0; let hit = 0;
  for (const d of race.drivers) for (let i = 0; i < d.n; i += 2) if (d.f[i] & 32) { use[Math.round(mod(d.s[i], P.L) / st) % n]++; hit++; }
  let s0 = 0; while (s0 < n && k[s0]) s0++; const L = []; for (let i = 0; i < n;) { const a = (s0 + i) % n; if (!k[a]) { i++; continue; } let m = 0; while (m < n && k[(a + m) % n]) m++; if (m * st > 330) L.push({ a: a * st, len: m * st }); i += m; }
  const top = Math.max(1, ...use); L.sort((a, b) => a.a - b.a); for (let i = 0; i < L.length && L.length > 1; i++) { const q = L[i], r = L[(i + 1) % L.length], g = mod(r.a - q.a - q.len, P.L); if (g < 70) { q.len += g + r.len; L.splice((i + 1) % L.length, 1); i = -1; } }
  // a circuit like Monaco has its DRS stretch on a bend
  if (hit > 200) for (let i = 0, x = -1; i <= n; i++) { const o = i < n && use[i] > top * .25; if (o && x < 0) x = i; else if (!o && x >= 0) { const a = x * st, len = (i - x) * st; x = -1; if (len > 120 && !L.some(q => mod(a + len / 2 - q.a, P.L) < q.len + 60)) L.push({ a, len: len + 60 }); } } for (const q of L) { let x = -1, y = -1; for (let j = 0; j * st < q.len + 60; j++) if (use[Math.round((q.a + j * st) / st) % n] > top * .12) { if (x < 0) x = j * st; y = j * st; } q.drs = hit > 200 && y - x > 120 ? [mod(q.a + x, P.L), y - x] : null; const c = race.T.corners.map(c => [mod(c[1] - q.a - q.len + 80, P.L), c[0]]).sort((a, b) => a[0] - b[0])[0]; q.to = c?.[1]; }
  return race.str = L.sort((a, b) => a.a - b.a);
}
/** every run down every straight: top speed, gap to the car ahead at the start of it, wing open or not */
export function runs(race, P) {
  if (race.runs) return race.runs; const L = straights(race, P), at = (d, S) => { const i = upper(d.s, S); if (i <= 0 || i >= d.n) return null; const a = d.s[i - 1], b = d.s[i]; return (d.a + i - 1 + (b > a ? (S - a) / (b - a) : 0)) * race.dt; }, out = L.map(() => []);
  L.forEach((q, j) => { const all = []; for (const d of race.drivers) for (let n = 0; n <= race.nLaps; n++) { const S = q.a + n * P.L, t = at(d, S); if (t == null || t < race.lights + 60 || t > d.end) continue; const e = at(d, S + q.len); if (e == null || e - t > 60) continue; const i0 = Math.round(t / race.dt) - d.a, i1 = Math.min(d.n - 1, Math.round(e / race.dt) - d.a + 4); let v = 0, o = 0, p = 0, thr = 0; for (let i = i0; i <= i1; i++) { if (d.v[i] > v) v = d.v[i]; if (d.f[i] & 32) o++; if (d.f[i] & 64) p = 1; if (d.thr[i] > 95) thr++; } if (p || race.status(t) > 1 || thr < (i1 - i0) * .45) continue; all.push({ d, t, v, open: o > 3, wet: race.wet(t) }); }
    all.sort((a, b) => a.t - b.t); all.forEach((r, i) => { r.gap = i ? r.t - all[i - 1].t : 99; r.of = i ? all[i - 1].d : null; if (r.wet < .15) out[j].push(r); }); });
  return race.runs = out;
}
/** medians of the top speed: alone, in the slipstream, with DRS */
export const worth = R => { const g = (f, m) => { const v = R.filter(f).map(r => r.v); return v.length >= m ? { v: med(v), n: v.length } : null; }; return { solo: g(r => !r.open && r.gap > 2.5, 3), tow: g(r => !r.open && r.gap < 1.0, 3), drs: g(r => r.open, 3) }; };
