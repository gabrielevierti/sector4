// Revs, gear and speed of a car at any instant, rebuilt from samples that arrive five times a second.
// Speed is smooth, the ratio between revs and speed is fixed in every gear, so the revs follow from the speed and the only unknown is
// the moment of each gear change. It is worked out from the samples on both sides, then moved, inside what they allow, to the revs at
// which that car usually changes up. The dial on screen and the engine you hear both read this, so they cannot drift apart.
import { clamp, upper } from './util.js';
export const UP = .045, DOWN = .13;                            // seconds the revs take to reach the new gear, going up and going down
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
    // the formation lap has no telemetry: there the revs are exactly speed times ratio. n0: first real sample
    const n0 = this.n0 = race.away < race.zero ? clamp(Math.round(race.zero / dt) - d.a, 0, n) : 0;
    // gear changes
    const T = [], F = [], O = []; for (let i = 1; i < n - 2; i++) {
      const x = G(i), y = G(i + 1); if (x === y || !x || !y || x > 8 || y > 8) continue; const c = Math.abs(y - x), busy = G(i - 1) !== x || G(i + 2) !== y; let ts = (i + .5) * dt;
      if (i < n0) { const q = y > x ? 9300 / r[x] : V[i + 1], z = V[i + 1] - V[i]; ts = (i + (y > x && z > .1 ? clamp((q - V[i]) / z, .05, .95) : .5)) * dt; } else if (!busy && V[i] > 40) { const f = k => clamp((N[k] - V[k] * r[y]) / (V[k] * (r[x] - r[y]) || 1), 0, 1); ts = (i - 1) * dt + dt * ((f(i - 1) + f(i)) / 2 + (f(i) + f(i + 1)) / 2 + (f(i + 1) + f(i + 2)) / 2); ts = clamp(ts, (i - 1.1) * dt, (i + 1.35) * dt); }
      for (let k = 0; k < c; k++) { T.push(ts + (k - (c - 1) / 2) * .17); F.push(x + Math.sign(y - x) * k); O.push(x + Math.sign(y - x) * (k + 1)); }
    }
    this.T = T; this.F = F; this.O = O; this.g0 = n ? G(0) : 0;
    // usual revs of an upshift at full throttle, gear by gear
    const P = Array.from({ length: 9 }, () => []); T.forEach((q, k) => { if (O[k] > F[k] && d.thr[clamp(Math.round(q / dt), 0, n - 1)] > 90) P[F[k]].push(this.sp(q) * r[F[k]]); }); const U = this.up = P.map(x => x.length < 6 ? 0 : med(x));
    T.forEach((q, k) => { const g = F[k]; if (O[k] <= g || !U[g] || d.thr[clamp(Math.round(q / dt), 0, n - 1)] <= 90) return; let b = q, bd = 1e9; for (let s = -.11; s <= .111; s += .01) { const e = Math.abs(this.sp(q + s) * r[g] - U[g]) + Math.abs(s) * 900; if (e < bd) { bd = e; b = q + s; } } T[k] = b; }); // a gear taken and left again at once is a doubt of the samples, not something a driver did
    for (let k = T.length - 1; k > 0; k--) if (T[k] - T[k - 1] < .30 && F[k] === O[k - 1] && O[k] === F[k - 1]) { T.splice(k - 1, 2); F.splice(k - 1, 2); O.splice(k - 1, 2); k--; }
    // a real gearbox needs a moment between one gear and the next: changes too close are moved apart, half each
    for (let r = 0; r < 4; r++) for (let k = 1; k < T.length; k++) { const g = .125 - (T[k] - T[k - 1]); if (g > 0) { T[k - 1] -= g / 2; T[k] += g / 2; } } for (let k = 1; k < T.length; k++) if (T[k] < T[k - 1] + .06) T[k] = T[k - 1] + .06;
    // The box refuses a gear that would take the engine beyond what it bears: when the samples put a downshift too early, it waits for the car to be slow enough, and the
    // ones after it follow at the pace of a hand on the paddle. B: where the samples had it
    this.B = T.slice(); const top = this.top = clamp(med(U.filter(x => x)) || 11900, 11500, 12300), lim = top - 250; for (let k = 0; k < T.length; k++) { if (O[k] >= F[k]) continue; const end = Math.min(T[k] + 1.1, k + 1 < T.length && O[k + 1] > F[k + 1] ? T[k + 1] - .12 : 1e9); let q = k && O[k - 1] < F[k - 1] ? Math.max(T[k], Math.min(T[k - 1] + .17, end)) : T[k]; while (q < end && this.sp(q) * r[O[k]] > lim) q += .02; T[k] = Math.max(T[k], Math.min(q, end)); } for (let k = 1; k < T.length; k++) if (T[k] < T[k - 1] + .06) T[k] = T[k - 1] + .06;
    // what the revs do beyond the ratio, such as wheelspin. Samples beside a gear change say nothing about it
    const e = this.e = new Float32Array(n); let q = 0; for (let i = 0; i < n; i++) { while (q < T.length && T[q] < i * dt - .22) q++; const near = q < T.length && Math.abs(T[q] - i * dt) < .22, g = G(i); if (i < n0 || near || !g || g > 8 || V[i] < 40) continue; const x = N[i] - V[i] * r[g]; e[i] = Math.abs(x) < 900 ? x : 0; }
  }
  // speed in km/h, `x` seconds from the first sample
  sp(x) { const V = this.d.v, f = clamp(x / this.R.dt, 0, this.d.n - 1.001), i = f | 0, u = f - i, a = V[i], b = V[i + 1] ?? a, c = b - a; return a + u * (this.m[i] + u * (3 * c - 2 * this.m[i] - (this.m[i + 1] || 0) + u * (this.m[i] + (this.m[i + 1] || 0) - 2 * c))); }
  /** state at race time t. w: revs the gearbox asks for, which jump at a gear change. rpm: revs of the engine, which take a moment to follow */
  at(t, o = {}) {
    const d = this.d, dt = this.R.dt, x = clamp(t - d.a * dt, 0, (d.n - 1.001) * dt), f = x / dt, i = f | 0, u = f - i, j = i + 1, L = A => A[i] + (A[j] - A[i]) * u, k = upper(this.T, x) - 1, raw = d.f[u < .5 ? i : j], g = raw & 15 ? (k >= 0 && x - this.T[k] < 60 ? this.O[k] : raw & 15) : 0, q = g && g < 9 ? g : 0;
    // the list of changes and the samples agree except right beside a change; far from one, the sample wins
    const gg = q && q !== (raw & 15) && Math.min(k >= 0 ? x - this.T[k] : 9, (this.T[k + 1] ?? 1e9) - x) > .3 && !(x > (this.B[k + 1] ?? 1e9) - .3) ? raw & 15 : q;
    const v = this.sp(x), lap0 = gg && f < this.n0 - 1, N = lap0 ? Math.hypot(v * this.r[gg], 4300 * (1 - sm(20, 62, v))) : L(d.rpm), z = L(this.e); let w = gg ? v * this.r[gg] + z : N, rpm = w; const ss = gg ? Math.max(1 - sm(38, 62, v), sm(1.12, 1.25, N / Math.max(w, 1)) * (1 - sm(85, 120, v))) : 1, slip = ss > .5;   // clutch off the line, neutral, pit lane: it takes over little by little, the revs never jump
    if (ss > 0) w = rpm = w + (N - w) * ss; if (ss < 1 && k >= 0 && gg === this.O[k]) { const s = x - this.T[k], up = this.O[k] > this.F[k], D = up ? UP : DOWN; if (s < D) { const y = s / D, h = y * y * (3 - 2 * y); rpm = v * this.r[this.F[k]] * (1 - h) * (1 - ss) + w * (h + (1 - h) * ss); } }
    const cap = y => y > this.top ? this.top + 450 * Math.tanh((y - this.top) / 450) : y; w = cap(w); rpm = cap(rpm); o.v = v; o.load = 0; o.thr = clamp(L(d.thr), 0, 100); o.gear = gg; o.w = w; o.rpm = rpm; o.slip = slip; o.since = k >= 0 ? x - this.T[k] : 9; o.up = k >= 0 && this.O[k] > this.F[k]; o.brk = raw & 16 ? 1 : 0; o.lim = null; const st = v < 110 ? this.R.startOf(t) : null; if (st && t < st.t + 9 && (st === this.R.starts[0] && !(this.R.away < this.R.zero && v >= 3 && t < st.t) || t > st.t || t > st.t - 25 && v < 3)) this.launch(t, v, N, o, st); return o;
  }
  // The start. On the grid the engine ticks over in neutral; as the lights come on each driver, in his own time, takes first and brings the revs up to where his car wants
  // to the launch limit, which is where the telemetry of that start has them. Foot down, the electronics cut the spark a dozen times a second to hold them there (lim). Lights
  // out: the clutch is let go to the biting point, the revs fall on it, the tyres are on the edge of spinning, and it closes as the speed of the car catches up
  launch(t, v, N, o, st) {
    if (this.st !== st) { this.st = st; this.hold = this.bite = null; } const R = this.R, q = t - st.t, h = this.h ||= ((x => [x % 101 / 101, x % 67 / 67, x % 37 / 37])((this.d.i + 3) * 7919 + R.h.year)), i0 = clamp(Math.round((st.t - this.d.a * R.dt) / R.dt), 0, this.d.n - 1); if (this.hold == null) { this.hold = clamp(Math.max(...Array.from({ length: 5 }, (_, k) => this.d.rpm[Math.min(i0 + k, this.d.n - 1)] || 0)) || 10800, 10000, 12100); this.go = .6; for (let k = 0; k < 20; k++) if (this.d.v[Math.min(i0 + k, this.d.n - 1)] > 1) { this.go = clamp((k - 1) * R.dt, .18, 1.2); break; } this.grid = this.d.v[i0] < 3; } o.lim = null; if (!this.grid) return;
    const H = this.hold, t1 = R.era === 2026 ? -5.3 + h[0] * 1.3 : -4.5 + h[0] * 1.4, n1 = Math.sin(t * (21 + 5 * h[1]) + h[2] * 9), n2 = Math.sin(t * (8.3 + 3 * h[2]) + h[0] * 7), n3 = Math.sin(t * (47 + 9 * h[0]));
    if (q < this.go) { const idle = 4150 + 350 * h[1] + 45 * n2 + 30 * n1, up = q - t1, k = sm(0, .55 + .25 * h[2], up), blip = R.era === 2026 ? 0 : 2600 * Math.exp(-(((q - t1 + 1.1) / .13) ** 2)) * (h[1] > .4 ? 1 : 0), at = k > .97, hz = 11.5 + 2.5 * h[2], p = (t * hz + h[0] + .06 * n1) % 1, c = (p + 1) % 1, cut = at && c > .56, saw = c < .56 ? c / .56 : 1 - (c - .56) / .44; o.w = o.rpm = idle * (1 - k) + k * (H + (at ? 330 * (saw - .62) + 25 * n2 : 0)) + blip; o.gear = up > -.25 ? 1 : 0; o.lim = at ? cut ? 0 : 1 : null; o.load = at ? cut ? .01 : 1 : .10 + .80 * k * (1 - k) * 2 + .5 * k + blip / 6000; o.slip = true; o.since = 9; return; }
    const r1 = this.r[1] || 110, s = q - this.go, sync = v * r1, bite = this.bite ||= clamp(Math.min(...Array.from({ length: 14 }, (_, k) => this.d.rpm[Math.min(i0 + 1 + k, this.d.n - 1)] || 9e3)), 5000, 7800), fall = bite + (H - bite) * Math.exp(-s / .30), soft = (a, b) => (a + b + Math.hypot(a - b, 900)) / 2 - 225, e = sm(.6, 1.05, sync / Math.max(fall, 1)), spin = 1 + (.07 + .05 * h[1]) * Math.exp(-(((s - 1.3) / .8) ** 2)) * (1 + .35 * n3);
    if (o.gear > 1 || sync > 1.02 * o.rpm && s > 1.2) { o.load = Math.max(.7, o.thr / 100); return; } // the clutch is closed: from here on it is the gearbox
    const y0 = soft(fall, sync), y = y0 + (Math.max(y0, N) - y0) * sm(1.1, 2, s); o.w = o.rpm = Math.min(y * spin + 90 * n1 * (1 - e), this.top); o.slip = e < .95; o.load = clamp(.45 + s * .28, .45, 1); o.gear = 1; o.kick = Math.max(0, o.rpm / r1 / 3.6 - v / 3.6) * clamp(s * 6, 0, 1) * Math.exp(-s * 1.1) * .35;
  }
}
export const driveOf = (race, d) => d.drv ||= new Drive(race, d);
