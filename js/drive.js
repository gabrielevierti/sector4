// Revs, gear and speed of a car at any instant, rebuilt from samples that arrive five times a second.
// Speed is smooth, the ratio between revs and speed is fixed in every gear, so the revs follow from the speed and the only unknown is
// the moment of each gear change. It is worked out from the samples on both sides, then moved, inside what they allow, to the revs at
// which that car usually changes up. The dial on screen and the engine you hear both read this, so they cannot drift apart.
import { clamp, upper } from './util.js';
export const UP = .045, DOWN = .10;                            // seconds the revs take to reach the new gear, going up and going down
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const med = a => { if (!a.length) return 0; a.sort((p, q) => p - q); return a[a.length >> 1]; };

export class Drive {
  constructor(race, d) {
    this.R = race; this.d = d; const n = d.n, dt = race.dt, V = d.v, N = d.rpm, G = i => d.f[i] & 15;
    // ratio of each gear: revs per km/h
    const a = Array.from({ length: 9 }, () => []); for (let i = 40; i < n - 1; i += 2) { const g = G(i); if (g && g < 9 && V[i] > 60 && N[i] > 5000 && G(i - 1) === g && G(i + 1) === g) a[g].push(N[i] / V[i]); }
    const r = this.r = a.map(x => x.length < 10 ? 0 : med(x)); for (let g = 1; g < 9; g++) if (!r[g]) { const lo = r.findLastIndex((x, k) => x && k < g), hi = r.findIndex((x, k) => x && k > g); r[g] = lo > 0 && hi > 0 ? r[lo] * (r[hi] / r[lo]) ** ((g - lo) / (hi - lo)) : hi > 0 ? r[hi] * 1.24 ** (hi - g) : lo > 0 ? r[lo] / 1.17 ** (g - lo) : 0; }
    // slopes for a curve through the speeds that never overshoots
    const m = this.m = new Float32Array(n); for (let i = 1; i < n - 1; i++) { const p = V[i] - V[i - 1], q = V[i + 1] - V[i]; m[i] = p * q <= 0 ? 0 : 2 * p * q / (p + q); }
    // gear changes
    const T = [], F = [], O = []; for (let i = 1; i < n - 2; i++) {
      const x = G(i), y = G(i + 1); if (x === y || !x || !y || x > 8 || y > 8) continue; const c = Math.abs(y - x), busy = G(i - 1) !== x || G(i + 2) !== y; let ts = (i + .5) * dt;
      if (!busy && V[i] > 40) { const f = k => clamp((N[k] - V[k] * r[y]) / (V[k] * (r[x] - r[y]) || 1), 0, 1); ts = (i - 1) * dt + dt * ((f(i - 1) + f(i)) / 2 + (f(i) + f(i + 1)) / 2 + (f(i + 1) + f(i + 2)) / 2); ts = clamp(ts, (i - 1.1) * dt, (i + 1.35) * dt); }
      for (let k = 0; k < c; k++) { T.push(ts + (k - (c - 1) / 2) * .17); F.push(x + Math.sign(y - x) * k); O.push(x + Math.sign(y - x) * (k + 1)); }
    }
    this.T = T; this.F = F; this.O = O; this.g0 = n ? G(0) : 0;
    // usual revs of an upshift at full throttle, gear by gear
    const P = Array.from({ length: 9 }, () => []); T.forEach((q, k) => { if (O[k] > F[k] && d.thr[clamp(Math.round(q / dt), 0, n - 1)] > 90) P[F[k]].push(this.sp(q) * r[F[k]]); }); const U = this.up = P.map(x => x.length < 6 ? 0 : med(x));
    T.forEach((q, k) => { const g = F[k]; if (O[k] <= g || !U[g] || d.thr[clamp(Math.round(q / dt), 0, n - 1)] <= 90) return; let b = q, bd = 1e9; for (let s = -.11; s <= .111; s += .01) { const e = Math.abs(this.sp(q + s) * r[g] - U[g]) + Math.abs(s) * 900; if (e < bd) { bd = e; b = q + s; } } T[k] = b; }); // a gear taken and left again at once is a doubt of the samples, not something a driver did
    for (let k = T.length - 1; k > 0; k--) if (T[k] - T[k - 1] < .30 && F[k] === O[k - 1] && O[k] === F[k - 1]) { T.splice(k - 1, 2); F.splice(k - 1, 2); O.splice(k - 1, 2); k--; }
    // a real gearbox needs a moment between one gear and the next: changes too close are moved apart, half each
    for (let r = 0; r < 4; r++) for (let k = 1; k < T.length; k++) { const g = .125 - (T[k] - T[k - 1]); if (g > 0) { T[k - 1] -= g / 2; T[k] += g / 2; } } for (let k = 1; k < T.length; k++) if (T[k] < T[k - 1] + .06) T[k] = T[k - 1] + .06;
    // what the revs do beyond the ratio, such as wheelspin. Samples beside a gear change say nothing about it
    const e = this.e = new Float32Array(n); let q = 0; for (let i = 0; i < n; i++) { while (q < T.length && T[q] < i * dt - .22) q++; const near = q < T.length && Math.abs(T[q] - i * dt) < .22, g = G(i); if (near || !g || g > 8 || V[i] < 40) continue; const x = N[i] - V[i] * r[g]; e[i] = Math.abs(x) < 900 ? x : 0; }
  }
  // speed in km/h, `x` seconds from the first sample
  sp(x) { const V = this.d.v, f = clamp(x / this.R.dt, 0, this.d.n - 1.001), i = f | 0, u = f - i, a = V[i], b = V[i + 1] ?? a, c = b - a; return a + u * (this.m[i] + u * (3 * c - 2 * this.m[i] - (this.m[i + 1] || 0) + u * (this.m[i] + (this.m[i + 1] || 0) - 2 * c))); }
  /** state at race time t. w: revs the gearbox asks for, which jump at a gear change. rpm: revs of the engine, which take a moment to follow */
  at(t, o = {}) {
    const d = this.d, dt = this.R.dt, x = clamp(t - d.a * dt, 0, (d.n - 1.001) * dt), f = x / dt, i = f | 0, u = f - i, j = i + 1, L = A => A[i] + (A[j] - A[i]) * u, k = upper(this.T, x) - 1, raw = d.f[u < .5 ? i : j], g = raw & 15 ? (k >= 0 && x - this.T[k] < 60 ? this.O[k] : raw & 15) : 0, q = g && g < 9 ? g : 0;
    // the list of changes and the samples agree except right beside a change; far from one, the sample wins
    const gg = q && q !== (raw & 15) && Math.min(k >= 0 ? x - this.T[k] : 9, (this.T[k + 1] ?? 1e9) - x) > .3 ? raw & 15 : q;
    const v = this.sp(x), N = L(d.rpm), z = L(this.e); let w = gg ? v * this.r[gg] + z : N, rpm = w; const ss = gg ? Math.max(1 - sm(38, 62, v), sm(1.12, 1.25, N / Math.max(w, 1)) * (1 - sm(85, 120, v))) : 1, slip = ss > .5;   // clutch off the line, neutral, pit lane: it takes over little by little, the revs never jump
    if (ss > 0) w = rpm = w + (N - w) * ss; if (ss < 1 && k >= 0 && gg === this.O[k]) { const s = x - this.T[k], up = this.O[k] > this.F[k], D = up ? UP : DOWN; if (s < D) { const y = s / D, h = y * y * (3 - 2 * y); rpm = v * this.r[this.F[k]] * (1 - h) * (1 - ss) + w * (h + (1 - h) * ss); } }
    o.v = v; o.thr = clamp(L(d.thr), 0, 100); o.gear = gg; o.w = w; o.rpm = rpm; o.slip = slip; o.since = k >= 0 ? x - this.T[k] : 9; o.up = k >= 0 && this.O[k] > this.F[k]; o.brk = raw & 16 ? 1 : 0; return o;
  }
}
export const driveOf = (race, d) => d.drv ||= new Drive(race, d);
