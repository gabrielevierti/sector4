// ESTIMATED channels: derived from real speed, path, elevation and weather with one car model per era.
// No team publishes these values: use them for relative comparisons, not as absolute measurements.
import { clamp, G, mod } from './util.js';

export const CARS = {
  2018: { m: 733, fuel: 105, wb: 3.65, tw: 1.62, cg: .30, cla: 4.7, cda: 1.32, front: .455, r: .335, mu: 1.72, w: 2.0 },
  2019: { m: 745, fuel: 110, wb: 3.65, tw: 1.62, cg: .30, cla: 5.0, cda: 1.36, front: .455, r: .335, mu: 1.75, w: 2.0 },
  2022: { m: 798, fuel: 110, wb: 3.60, tw: 1.62, cg: .29, cla: 5.1, cda: 1.30, front: .46, r: .360, mu: 1.72, w: 2.0 },
  2026: { m: 768, fuel: 75, wb: 3.40, tw: 1.55, cg: .29, cla: 3.7, cda: .98, front: .45, r: .355, mu: 1.70, w: 1.9 }
};
const STEER = 11.5;                                            // assumed steering wheel / road wheel ratio

export function airDensity(w) {                                // moist air: real temperature, pressure and humidity
  const T = w.air + 273.15, es = 6.1078 * 10 ** (7.5 * w.air / (w.air + 237.3)), pv = w.hum / 100 * es, pd = w.p - pv;
  return pd * 100 / (287.058 * T) + pv * 100 / (461.495 * T);
}
export function headwind(path, s, w) {                         // + = headwind, in m/s. wd = direction the wind comes from (degrees from north)
  const a = w.wd * Math.PI / 180, fe = Math.sin(a), fn = Math.cos(a), i = Math.round(mod(s, path.L) / path.step) % path.n;
  return w.ws * (fe * path.te[i] + fn * path.tn[i]);
}

// When the wings are open. Up to 2025 the feed says it (DRS), and only its flicker is taken out. From 2026 it says nothing: the wings open once on each straight where
// everyone is flat out, as in the zones of the regulations, and stay open until the driver brakes, lifts for good, or the zone ends.
export function wings(race, path) {
  if (race.wz) return race.wz; const n = path.n, st = path.step, dt = race.dt, Z = race.wz = [];
  if (race.era === 2026) {
    const al = new Float32Array(n), fl = new Float32Array(n); for (const d of race.drivers) for (let i = 0; i < d.n; i++) { const t = (d.a + i) * dt; if (t < race.lights + 90 || d.f[i] & 64 || +race.status(t) > 2) continue; const c = Math.round(mod(d.s[i], path.L) / st) % n; al[c]++; if (d.thr[i] > 90 && d.v[i] > 190 && !(d.f[i] & 16)) fl[c]++; }
    const w = Math.max(2, Math.round(18 / st)), ok = Array.from({ length: n }, (_, i) => { let a = 0, f = 0, k = 0; for (let j = -w; j <= w; j++) { const c = mod(i + j, n); a += al[c]; f += fl[c]; k += path.k[c]; } return a > 0 && f / a > .60 && Math.abs(k / (2 * w + 1)) < 1 / 520; });
    const gap = Math.round(45 / st), start = ok.indexOf(false); if (start >= 0) { let a = -1, last = -1; for (let q = 0; q <= n; q++) { const o = q < n && ok[(start + q) % n]; if (o) { if (a < 0) a = q; last = q; } else if (a >= 0 && (q - last > gap || q === n)) { if ((last - a) * st > 280) Z.push([mod((start + a) * st, path.L), (last - a) * st]); a = -1; } } }
  }
  const zone = s => { for (let i = 0; i < Z.length; i++) if (mod(s - Z[i][0], path.L) < Z[i][1]) return i; return -1; };
  for (const d of race.drivers) {
    const W = d.wing = new Uint8Array(d.n); if (race.era !== 2026) { const g = Math.round(.7 / dt); let a = -1, last = -1; for (let i = 0; i <= d.n; i++) { if (i < d.n && d.f[i] & 32) { if (a < 0) a = i; last = i; } else if (a >= 0 && (i - last > g || i === d.n)) { if (last - a >= g) W.fill(1, a, last + 1); a = -1; } } continue; }
    let was = -1, done = false, on = 0, low = 0, i0 = 0; const end = i => { if (on && (i - i0) * dt < 1.2) W.fill(0, i0, i); on = 0; };
    for (let i = 0; i < d.n; i++) { const z = zone(d.s[i]); if (z !== was) { end(i); done = false; was = z; low = 0; } if (z < 0) continue; const br = d.f[i] & 16, thr = d.thr[i]; low = thr < 45 ? low + dt : 0; if (on && (br || low > .5)) { end(i); done = true; } else if (!on && !done && !br && thr > 80 && d.v[i] > 170 && !(d.f[i] & 64) && +race.status((d.a + i) * dt) < 4) { on = 1; i0 = i; } W[i] = on; } end(d.n);
  }
  return Z;
}

export function derive(race, path, d) {
  if (d.est) return d.est; wings(race, path);
  const n = d.n, dt = race.dt, C = CARS[race.era], A = () => new Float32Array(n);
  const ax = A(), ay = A(), steer = A(), power = A(), bforce = A(), down = A(), drag = A(), grip = A(), hw = A(), slope = A(), work = A(), straight = new Uint8Array(n);
  const laps = race.h.laps || race.nLaps;
  let W = null, rho = 1.2;
  for (let i = 0; i < n; i++) {
    const t = (d.a + i) * dt;
    if (i % 100 === 0) { W = race.weather(t); rho = airDensity(W); }
    const v = d.v[i] / 3.6, s = d.s[i];
    // longitudinal acceleration: derivative of the measured speed, lightly smoothed
    const q = k => d.v[clamp(i + k, 0, n - 1)] / 3.6;
    const a = ((q(1) - q(-1)) * 2 + (q(2) - q(-2))) / (8 * dt);
    let al = 0; const k = path.kappa(s), sl = path.slope(s), h = headwind(path, s, W), va = Math.max(0, v + h); al = v * v * k;
    const m = C.m + C.fuel * clamp(1 - s / (laps * path.L), 0, 1);
    const open = d.wing[i];
    const cda = C.cda * (open ? (race.era === 2026 ? .62 : .80) : 1), cla = C.cla * (open ? (race.era === 2026 ? .55 : .82) : 1);
    const D = .5 * rho * va * va * cda, L = .5 * rho * va * va * cla, R = .013 * (m * G + L), g = m * G * sl;
    const F = m * a + D + R + g;                               // net force at the wheels
    // where GPS and speed disagree v²·curvature can blow up: soft limit at the model's grip
    const cap = C.mu * 1.06 * (G + L / m), q0 = Math.abs(al) / cap; if (q0 > .8) al = Math.sign(al) * cap * (.8 + .2 * Math.tanh((q0 - .8) / .2));
    ax[i] = a / G; ay[i] = al / G; slope[i] = sl * 100; hw[i] = h * 3.6; drag[i] = D; down[i] = L; straight[i] = open;
    power[i] = d.thr[i] > 5 && F > 0 && !(d.f[i] & 16) ? Math.min(F * v / 1000, 900) : 0;
    bforce[i] = d.f[i] & 16 || F < -3000 ? Math.max(0, -F) / 1000 : 0;
    steer[i] = v > 2 ? (Math.atan(C.wb * k) + .0011 * al) * 180 / Math.PI : 0;
    const use = Math.hypot(a + D / m * (a < 0 ? 0 : 1), al) * m / (C.mu * (m * G + L)); grip[i] = clamp(use * 100, 0, 130);
    // tyre work index: ground force times speed
    work[i] = Math.hypot(Math.abs(F), m * al) * v / 1e6;
  }
  return d.est = { ax, ay, steer, power, bforce, down, drag, grip, hw, slope, work, straight, STEER };
}
// vertical loads on the four wheels (kg equivalent)
export function wheelLoads(race, d, est, i) {
  const C = CARS[race.era], laps = race.h.laps || race.nLaps, m = C.m + C.fuel * race.fuel * (race.timed ? .6 : clamp(1 - d.s[i] / (laps * race.L), 0, 1)), L = est.down[i] / G;
  const lon = m * est.ax[i] * C.cg / C.wb, lat = m * est.ay[i] * C.cg / C.tw, f = (m + L) * C.front - lon, r = (m + L) * (1 - C.front) + lon;
  return [f / 2 - lat * .5, f / 2 + lat * .5, r / 2 - lat * .5, r / 2 + lat * .5].map(x => Math.max(0, x));   // front left, front right, rear left, rear right (left turn = +lat)
}

// ------------------------------------------------------------------ temperatures
// A MODEL, not a measurement: teams keep these numbers to themselves. Heat comes from the work of the rubber sliding on the road and of the
// brakes stopping the car, all from the real speed and path; it leaves with the air, whose real temperature is known, and into the road.
// Read them against each other (which wheel, which stint, which lap), not as absolute values. Surface of the tyres and carbon discs, in °C.
export function thermal(race, path, d) {
  if (d.heat) return d.heat; const E = derive(race, path, d), C = CARS[race.era], n = d.n, dt = race.dt, T = [0, 1, 2, 3].map(() => new Float32Array(n)), B = [0, 1].map(() => new Float32Array(n)), laps = race.h.laps || race.nLaps, cmpAt = i => d.laps.cmp[race.lapIndex(d, (d.a + i) * dt)] || 'M';
  const outs = d.laps.pout.map(x => x == null ? -1 : Math.round(x / dt) - d.a).filter(x => x > 0); let q = 0, W = null, cm = cmpAt(0), s = [70, 70, 70, 70], c = [72, 72, 72, 72], b = [320, 280];
  for (let i = 0; i < n; i++) {
    if (i % 50 === 0) { W = race.weather((d.a + i) * dt); cm = cmpAt(i); } if (q < outs.length && i >= outs[q]) { q++; cm = cmpAt(i + 60); s = [70, 70, 70, 70]; c = [72, 72, 72, 72]; }
    const v = d.v[i] / 3.6, wet = race.wet((d.a + i) * dt), m = C.m + C.fuel * clamp(1 - d.s[i] / (laps * path.L), 0, 1), L = wheelLoads(race, d, E, i), sum = L[0] + L[1] + L[2] + L[3] || 1, use = E.grip[i] / 100, F = m * G * Math.hypot(E.ax[i] + E.drag[i] / m / G * (E.ax[i] > 0 ? 1 : 0), E.ay[i]), slip = v * (.010 + .046 * use * use), soft = { HS: 1.10, US: 1.07, SS: 1.05, S: 1.05, M: 1, H: .95, SH: .92, I: .9, W: .85 }[cm] || 1;
    for (let k = 0; k < 4; k++) {
      const f = F * L[k] / sum * (k < 2 ? 1.06 : 1), heat = f * slip * .96 * soft + L[k] * G * .0042 * v, air = (12 + 1.15 * v) * (1 + 2.4 * wet) * (s[k] - W.air), road = (4 + .42 * v) * (1 + 3 * wet) * (s[k] - (wet > .4 ? W.air + 4 : W.trk)), in2 = 230 * (s[k] - c[k]);
      s[k] += (heat - air - road - in2) * dt / 1500; c[k] += (in2 + L[k] * G * .0075 * v - (14 + 1.0 * v) * (c[k] - W.air)) * dt / 9200; T[k][i] = s[k] = clamp(s[k], W.air, 190);
    }
    const P = E.bforce[i] * 1000 * v; for (let k = 0; k < 2; k++) { const h = P * (k ? .38 : .66) / 2, cool = (5 + .95 * v) * (b[k] - W.air) + 5.2e-9 * ((b[k] + 273) ** 4 - 293 ** 4); b[k] = clamp(b[k] + (h - cool) * dt / (k ? 1500 : 2300), W.air, 1250); B[k][i] = b[k]; }
  }
  return d.heat = { T, B };
}

// ------------------------------------------------------------------ per-lap analysis
// samples a lap on a common distance grid, starting from start/finish
export const CH = ['v', 'thr', 'brk', 'gear', 'rpm', 'drs', 'ax', 'ay', 'steer', 'power', 'bforce', 'down', 'grip', 'hw'];
const cache = new Map();
export function lapTrace(race, path, d, li, step = 5) {
  const key = race.h.year + race.h.slug + d.c + li; if (cache.has(key)) return cache.get(key);
  const Lp = d.laps, n0 = Lp.n[li], s0 = (n0 - 1) * path.L, m = Math.floor(path.L / step), e = derive(race, path, d), tr = { d, li, n: n0, step, m, t: new Float32Array(m + 1) };
  for (const c of CH) tr[c] = new Float32Array(m + 1);
  const t0 = Lp.t0[li] ?? race.timeAt(d, s0), t1 = Lp.t1[li] ?? t0 + 100;
  let i = clamp(Math.floor(t0 / race.dt) - d.a - 2, 0, d.n - 1); const iE = clamp(Math.ceil(t1 / race.dt) - d.a + 2, 0, d.n - 1);
  if (iE - i < 40) return null;
  let last = 0;
  for (let k = 0; k <= m; k++) {
    const s = s0 + k * step; while (i < iE && d.m[i + 1] < s) i++;
    const a = d.m[i], b = d.m[i + 1] ?? a, u = b > a ? clamp((s - a) / (b - a), 0, 1) : 0, j = Math.min(i + 1, d.n - 1), q = u < .5 ? i : j, L = (X) => X[i] + (X[j] - X[i]) * u;
    tr.t[k] = last = Math.max(last, (d.a + i + u) * race.dt - t0);
    tr.v[k] = L(d.v); tr.thr[k] = L(d.thr); tr.rpm[k] = L(d.rpm); tr.gear[k] = d.f[q] & 15; tr.brk[k] = d.f[q] & 16 ? 100 : 0; tr.drs[k] = d.f[q] & 32 ? 100 : 0;
    for (const c of ['ax', 'ay', 'steer', 'power', 'bforce', 'down', 'grip', 'hw']) tr[c][k] = L(e[c]);
  }
  // crossing times are interpolated: realign the total to the official lap time
  const lt = Lp.lt[li]; if (lt && last > 1 && Math.abs(last - lt) < 3) { const f = lt / last; for (let k = 0; k <= m; k++) tr.t[k] *= f; }
  tr.time = lt ?? last;
  // indicators inferred from the measured channels
  let lico = 0, clip = 0, full = 0, brk = 0, coast = 0, gears = 0, vmax = 0;
  for (let k = 1; k <= m; k++) {
    const dtk = tr.t[k] - tr.t[k - 1], hi = tr.thr[k] > 97, b = tr.brk[k] > 50; if (hi) full += dtk; if (b) brk += dtk;
    if (tr.thr[k] < 5 && !b) { coast += dtk; if (tr.v[k] > 180 && tr.ax[k] < -.15) lico += step; }
    if (hi && !b && tr.v[k] > 240 && Math.abs(tr.ay[k]) < .7 && tr.v[k] < tr.v[k - 1] - .02) clip += dtk;
    if (tr.gear[k] !== tr.gear[k - 1]) gears++; if (tr.v[k] > vmax) vmax = tr.v[k];
  }
  const T = tr.t[m] || 1; tr.stat = { full: full / T * 100, brk: brk / T * 100, coast: coast / T * 100, lico, clip, gears, vmax };
  let w = 0; for (let k = 1; k <= m; k++) w += Math.hypot(tr.ax[k], tr.ay[k]) * tr.v[k] / 3.6 * (tr.t[k] - tr.t[k - 1]); tr.stat.work = w / 1000;
  cache.set(key, tr); if (cache.size > 160) cache.delete(cache.keys().next().value);
  return tr;
}
// corner by corner: minimum speed, entry, braking point, back on throttle
export function cornerTable(race, path, tr) {
  const C = race.T.corners, st = tr.step, m = tr.m, out = [];
  C.forEach(([name, s], q) => {
    const c = Math.round(s / st), prev = q ? Math.round(C[q - 1][1] / st) : -Math.round((path.L - C[C.length - 1][1]) / st), next = q < C.length - 1 ? Math.round(C[q + 1][1] / st) : m + Math.round(C[0][1] / st);
    const a = Math.max(0, Math.round((prev + c) / 2)), b = Math.min(m, Math.round((next + c) / 2)); let mi = c, mv = 1e9;
    for (let k = Math.max(a, c - 16); k <= Math.min(b, c + 16); k++) if (tr.v[k] < mv) { mv = tr.v[k]; mi = k; }
    let bk = null; for (let k = mi; k > Math.max(0, mi - 60, prev < 0 ? 0 : prev - 4); k--) if (tr.brk[k] > 50) { let j = k; while (j > 0 && tr.brk[j - 1] > 50) j--; bk = j; break; }
    let gas = null; for (let k = mi; k < Math.min(m, mi + 80); k++) if (tr.thr[k] > 95) { gas = k; break; }
    let ay = 0; for (let k = Math.max(0, mi - 6); k <= Math.min(m, mi + 6); k++) ay = Math.max(ay, Math.abs(tr.ay[k]));
    out.push({ name, s, vmin: mv, vin: bk != null ? tr.v[bk] : tr.v[Math.max(0, c - 14)], brk: bk != null ? s - bk * st : null, gas: gas != null ? gas * st - s : null, ay, t: tr.t[b] - tr.t[a], a, b });
  });
  return out;
}
