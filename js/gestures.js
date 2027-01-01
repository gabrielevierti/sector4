// What the hands of a driver do besides steering. Some gestures follow the data: the limiter as the car crosses the line of the pit lane, the wing as it opens,
// the radio when a message of his is heard. The others (brake balance before a corner, engine maps, a drink) are invented, where a driver would have the time for them:
// on a straight, flat out, with nothing else to do. Always the same for the same lap.
import { clamp, hash, rng } from './util.js';
import { driveOf } from './drive.js';

const PRESS = .62, TURN = 1.25;
export function gesturesOf(R, P, d) {
  const key = (globalThis.S?.radio?.length || 0) + 1; if (d.ges?.key === key) return d.ges; const L = [], n = d.n, dt = R.dt, t0 = d.a * dt, Q = rng(hash(d.c + R.h.slug + R.h.year)), wing = R.era === 2026 ? 'WING' : 'DRS'; let bb = 55 + Math.floor(Q() * 8) * .5, st = 3 + Math.floor(Q() * 4), en = 5; const shifts = driveOf(R, d).T;
  const add = (t, o) => L.push({ t, len: o.k === 'turn' ? TURN : PRESS, ...o });
  // from the data
  for (let i = 1; i < n; i++) { const a = d.f[i - 1], b = d.f[i], t = t0 + i * dt; if (!(a & 64) && b & 64 && d.v[i] > 50 || a & 64 && !(b & 64) && d.v[i] > 50) add(t - .25, { k: 'press', n: 'PIT', s: b & 64 ? 'PIT LIMITER ON' : 'PIT LIMITER OFF', w: 3 }); if (d.wing && d.wing[i] && !d.wing[i - 1] && d.v[i] > 120) add(t - .28, { k: 'press', n: wing, s: wing + ' OPEN', w: 2 }); }
  for (const r of globalThis.S?.radio || []) if (r[1] === d.c) add(r[0] - .3, { k: 'press', n: 'RADIO', s: 'RADIO', w: 2 });
  // the straights of every lap: from full throttle to the next braking
  const real = [...L]; let a = -1, lap = 0, ln = 0; for (let i = 1; i < n; i++) { const on = d.thr[i] > 96 && d.v[i] > 205 && !(d.f[i] & 80); if (on && a < 0) a = i; if (!on && a >= 0) { const len = (i - a) * dt, t1 = t0 + i * dt, li = R.lapIndex(d, t1); if (li !== lap) { lap = li; ln = 0; } ln++; if (len > 2.6 && !real.some(q => q.t > t1 - len - 1 && q.t < t1 + .4)) { const r = Q(); if (len > 6.5 && li % 3 === (d.i % 3) && r < .55) { const up = Q() < .5 ? 1 : -1, en1 = Q() < .35; if (en1) { en = clamp(en + up, 1, 12); add(t1 - len * .5, { k: 'turn', n: 'ENGINE', d: up, s: 'ENGINE ' + en }); } else { st = clamp(st + up, 1, 12); add(t1 - len * .5, { k: 'turn', n: 'STRAT', d: up, s: 'STRAT ' + st }); } } else if (len > 5 && li % 6 === (d.i % 6) && ln === 2) add(t1 - len * .55, { k: 'press', n: 'DRINK', s: 'DRINK' }); else if (r < .42) { const up = bb > 59 ? -1 : bb < 53 ? 1 : Q() < .5 ? 1 : -1; bb += up * .5; add(t1 - 1.5, { k: 'press', n: up > 0 ? 'BB FRONT' : 'BB REAR', s: `BRAKE BALANCE ${bb.toFixed(1)}` }); } } a = -1; } }
  // the same hand cannot do two things, and not while it changes gear: then a moment later
  L.sort((x, y) => x.t - y.t); const o = []; for (const g of L) { const p = o[o.length - 1]; if (p && g.t < p.t + p.len + .1) { if ((g.w || 0) > (p.w || 0)) o.pop(); else continue; } o.push(g); } void shifts; { const C = {}; for (const g of o) if (g.k === 'turn') { g.at = C[g.n] || 0; C[g.n] = g.at + g.d; } } o.key = key; return d.ges = o;
}
/** the gesture of this moment, with how far it is (u), and for a while what the display says about it */
export function gestureAt(R, P, d, t) { const L = gesturesOf(R, P, d); let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].t <= t) lo = m + 1; else hi = m; } const g = L[lo - 1]; if (!g) return null; const x = t - g.t; return x < g.len ? { ...g, u: x / g.len, note: x > g.len * .4 ? g.s : null } : x < g.len + 1.5 ? { done: true, note: g.s } : null; }
