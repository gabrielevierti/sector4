// Where each car is across the road. Public data snaps every car to one line, so running side by side has to be rebuilt.
// It is worked out half a minute at a time as a small simulation: cars follow the racing line, pull out before they reach the one
// ahead, stay on their side while they are alongside (decided once for the race, from the side of the grid they start on), and
// come back when there is room. They never enter each other and never jump
// from one place to another. The result is kept, so a moment looks the same however you get there, forwards or backwards.
import { clamp, lerp, mod, smooth } from './util.js';

const H = .1, C = 30, WARM = 6, TAIL = 1.6, N0 = Math.round((C + TAIL) / H) + 3;
export class Lanes {
  // pose(i, t, y): place of a car that is spinning, crashed or parked, or null
  constructor(race, path, pose) { this.R = race; this.P = path; this.pose = pose; this.n = race.drivers.length; this.map = new Map(); this.key = race.drivers.map((d, i) => race.gridSide[d.c] * 1000 + (i * 7919 % 97) + i / 100); }
  // place without other cars around: racing line, pit lane, garage, grid
  base(i, t, s) {
    const R = this.R, P = this.P, d = R.drivers[i], rl = P.tab(P.rl, s), fl = R.flag(d, t) & 64; let raw = R.val(d, 'lat', t); if (Math.abs(raw) > 60) raw = 0;
    if (fl && P.pit) { let y = Math.abs(raw) > 3 && P.pit.real ? raw : P.pitLat(s); const box = P.pit.stops[d.c], v = R.val(d, 'v', t); if (box != null) { const q = Math.abs(mod(s - box + P.L / 2, P.L) - P.L / 2); y += P.pit.side * 3.6 * (1 - smooth(4, 26, q)) * (1 - smooth(25, 70, v)); } return y; }
    let y = raw !== 0 && R.flag(d, t - .2) & 64 | R.flag(d, t + .2) & 64 ? raw : rl; const pz = P.pit ? P.pitLat(s) : 0;
    if (pz && Math.abs(pz) > 1) { let p = 0; for (let k = 1; k <= 18; k++) if (R.flag(d, t + k * .2) & 64 || R.flag(d, t - k * .2) & 64) { p = smooth(0, 1, 1 - (k - 1) / 18); break; } y = lerp(y, pz, p); }
    const st = R.rowOf(t); if (st) { const g = st.s + 40, own = (d.gs ||= new Map()); if (!own.has(st)) own.set(st, R.prog(d, st.t)); const go = (1 - smooth(g, g + 330, s)) * (st === R.rows[0] ? 1 : smooth(160, 30, own.get(st) - s)); if (go > 0 && st.side[d.c]) { const a = P.tab(P.wl, s), b = P.tab(P.wr, s); y = lerp(y, (a - b) / 2 + st.side[d.c] * Math.min(3.1, (a + b) / 4), go); } }
    return y;
  }
  chunk(c) {
    let m = this.map.get(c); if (m) return m; const R = this.R, P = this.P, n = this.n, L = P.L, D = R.drivers, W = Math.round(WARM / H), K = N0 + W, off = new Float32Array(N0 * n), back = new Float32Array(N0 * n), o = new Float32Array(n), bk = new Float32Array(n), s = new Float64Array(n), sv = new Float32Array(n), rl = new Float32Array(n), want = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n), pit = new Uint8Array(n), fix = new Uint8Array(n), old = new Float32Array(n), v = new Float32Array(n), side = new Int8Array(n * n), alive = new Uint8Array(n), cross = this.key, st = R.rowOf((c + .5) * C), L0 = st ? st.t : -1e9, s0 = st ? D.map(d => R.prog(d, L0)) : null, off1 = t => t > L0 - 12 && t < L0 + 15 || st && st === R.rows[0] && t < L0 + 15, slope = (i, t, x, v) => pit[i] ? 99 : off1(t) ? v * .085 * smooth(9, 75, x - s0[i]) : .05 + v * .30; // how fast a car can move across: as much as its nose can turn. Off the grid it goes straight, then bends little by little
    for (let k = 0; k < K; k++) {
      const t = c * C + (k - W) * H, first = k === 0, pr = [];
      for (let i = 0; i < n; i++) { const d = D[i], x = R.prog(d, t); alive[i] = t <= d.end + 1 && !(R.garage(d, t) > .25) ? 1 : 0; sv[i] = (R.prog(d, t + .3) - x) / .3; s[i] = x; v[i] = Math.max(0, sv[i]); rl[i] = P.tab(P.rl, x); pit[i] = R.flag(d, t) & 64 ? 1 : 0; const y = this.base(i, t, x), q = this.pose && alive[i] ? this.pose(i, t, y) : null; fix[i] = q ? 1 : 0; want[i] = (q ? q.y : y) - rl[i]; lo[i] = -P.tab(P.wr, x) + .8; hi[i] = P.tab(P.wl, x) - .8; old[i] = o[i]; if (first || fix[i]) o[i] = want[i]; else { const g = pit[i] || Math.abs(want[i]) > .5 && t < L0 + 40 ? 5 : 1.5, mx = (pit[i] ? 6 : 3.4) * smooth(.5, 14, v[i]) * H; const sl = slope(i, t, x, v[i]) * H; o[i] += clamp((want[i] - o[i]) * (1 - Math.exp(-H * g)), -Math.min(mx, sl), Math.min(mx, sl)); } }
      // the queue in the pit lane: one behind the other, a length apart, in the order they came
      for (let i = 0; i < n; i++) if (!first) bk[i] += clamp(-bk[i], -3 * H, 3 * H) * (v[i] > 1 || !pit[i] ? 1 : 0); for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j || !pit[i] || !pit[j] || !alive[i] || !alive[j] || v[i] > 14 || v[j] > 14) continue; const q = mod(s[i] - bk[i] - s[j] + bk[j] + L / 2, L) - L / 2; if (Math.abs(q) >= 6.3 || Math.abs(rl[i] + o[i] - rl[j] - o[j]) > 2.1) continue; const id = i * n + j; let a = side[id]; if (!a) { a = q > .4 || Math.abs(q) <= .4 && i < j ? 1 : -1; side[id] = a; side[j * n + i] = -a; } if (a > 0) bk[j] += Math.min(6.3 - q, first || k < W ? 99 : 7 * H); }
      // pairs close to each other now or in the next second
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const id = i * n + j; if (!alive[i] || !alive[j] || pit[i] && pit[j] || fix[i] && fix[j]) { if (!(pit[i] && pit[j])) side[id] = 0; continue; } const q = mod(s[i] - s[j] + L / 2, L) - L / 2, dv = clamp(v[i] - v[j], -30, 30), q1 = q + dv * 1.35, aq = q * q1 < 0 ? 0 : Math.min(Math.abs(q), Math.abs(q1)); if (Math.abs(q) > 40 || aq > 15) { side[id] = 0; continue; } const ob = fix[i] || fix[j], now = Math.abs(q), need = ob ? 3.6 * (1 - smooth(6, 16, aq)) : Math.max(2.22 * (1 - smooth(5.9, 11, now)), 2.0 * (1 - smooth(5.6, 9.5, aq)) * smooth(34, 9, now)); if (need < .03) continue;
        let sg = side[id]; const dy = rl[i] + o[i] - rl[j] - o[j]; if (!sg) { if (ob) { const a = fix[i] ? i : j, b = a === i ? j : i, ya = rl[a] + o[a], room = hi[b] - ya > ya - lo[b] ? 1 : -1; sg = b === i ? room : -room; if (Math.abs(dy) > 2) sg = Math.sign(dy); } else sg = cross[i] > cross[j] ? 1 : -1; side[id] = sg; } pr.push([i, j, need, sg, now < 6.4 ? 1 : 0]); }
      const bef = o.slice(); for (let r = 0; r < 24 && pr.length; r++) { let mv = 0; if (r === 9) for (let i = 0; i < n; i++) { lo[i] -= 1.2; hi[i] += 1.2; } for (const [i, j, need, sg] of pr) { const d = (rl[i] + o[i] - rl[j] - o[j]) * sg; if (d >= need - .005) continue; const e = (need - d) * (r > 5 ? 1.2 : 1); mv = 1; const a = fix[i] || pit[i] ? 0 : fix[j] || pit[j] ? 1 : .5; o[i] += sg * e * a; o[j] -= sg * e * (1 - a); } for (let i = 0; i < n; i++) if (!fix[i] && !pit[i]) o[i] = clamp(o[i], Math.min(lo[i] - rl[i], want[i], bef[i]), Math.max(hi[i] - rl[i], want[i], bef[i])); if (!mv) break; }
      if (!first && k > 8) { const hard = new Uint8Array(n); for (const p of pr) if (p[4]) hard[p[0]] = hard[p[1]] = 1; for (let i = 0; i < n; i++) if (!fix[i]) { const mx = Math.min((hard[i] ? 6.5 : 4.2) * H, (off1(t) && !pit[i] ? v[i] * (.19 * smooth(2, 26, s[i] - s0[i]) + .4 * smooth(50, 170, s[i] - s0[i])) : slope(i, t, s[i], v[i]) * 1.6) * H); o[i] = clamp(o[i], old[i] - mx, old[i] + mx); } }
      if (k >= W) { off.set(o, (k - W) * n); back.set(bk, (k - W) * n); }
    }
    // no sudden moves: the same gentle filter in both directions of time
    for (const A of [off, back]) for (let r = 0; r < 3; r++) { for (let i = 0; i < n; i++) { let p = A[i]; for (let k = 1; k < N0 - 1; k++) { const id = k * n + i, x = A[id]; A[id] = (p + 2 * x + A[id + n]) / 4; p = x; } } }
    m = { off, back }; this.map.set(c, m); if (this.map.size > 90) this.map.delete(this.map.keys().next().value); return m;
  }
  // fills Y with the lateral place of every car, and moves S back where cars queue
  at(t, S, Y) {
    const c = Math.floor(t / C), x = t - c * C, n = this.n, P = this.P, read = (m, u, k, i) => { const f = clamp(u / H, 0, N0 - 1.001), a = f | 0, w = f - a, A = m[k], p1 = A[a * n + i], p2 = A[(a + 1) * n + i], p0 = a ? A[(a - 1) * n + i] : p1, p3 = a + 2 < N0 ? A[(a + 2) * n + i] : p2; return p1 + .5 * w * (p2 - p0 + w * (2 * p0 - 5 * p1 + 4 * p2 - p3 + w * (3 * (p1 - p2) + p3 - p0))); };
    const m = this.chunk(c), q = x < TAIL ? this.chunk(c - 1) : null, e = q ? smooth(0, TAIL, x) : 1; for (let i = 0; i < n; i++) { let o = read(m, x, 'off', i), b = read(m, x, 'back', i); if (q) { o = lerp(read(q, x + C, 'off', i), o, e); b = lerp(read(q, x + C, 'back', i), b, e); } let y = P.tab(P.rl, S[i]) + o; S[i] -= b; if (this.wall && !(this.R.flag(this.R.drivers[i], t) & 64)) { const a = 1.3 - this.wall(S[i], -1), z = this.wall(S[i], 1) - 1.3; y = a < z ? clamp(y, a, z) : (a + z) / 2; } Y[i] = y; } return Y; // never into a barrier
  }
  // prepares the next half minute while there is time
  ahead(t) { const c = Math.floor(t / C); if (t - c * C > C * .4 && !this.map.has(c + 1)) this.chunk(c + 1); }
}
