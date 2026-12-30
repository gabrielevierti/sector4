// Race package loading and time model (positions, laps, gaps)
import { clamp, lerp, mod, upper, smooth, G } from './util.js';

export const EXT = window.DATA_EXT || 'bin';

async function fetchBytes(url, size, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  if (!r.body?.getReader) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onProgress?.(Math.min(.99, n / Math.max(size, 1)), n); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// some hosts only serve text: there the package travels as .json, 13 bits every two characters
function unwrap(u8) {
  if (u8[0] !== 0x5b) return u8; const [n, t] = JSON.parse(new TextDecoder().decode(u8)), o = new Uint8Array(n), D = new Uint8Array(128); let k = 0; for (let c = 33; c < 127; c++) if (c !== 34 && c !== 92 && c !== 39) D[c] = k++;
  let acc = 0, bits = 0, j = 0; for (let i = 0; i < t.length && j < n; i += 2) { acc |= (D[t.charCodeAt(i)] * 91 + D[t.charCodeAt(i + 1)]) << bits; bits += 13; while (bits >= 8 && j < n) { o[j++] = acc & 255; acc >>>= 8; bits -= 8; } } return o;
}
async function gunzip(u8) {
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return u8;            // already decompressed by the server
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const unzig = q => (q >>> 1) ^ -(q & 1);

export async function loadRace(entry, onProgress) {
  let raw = await fetchBytes(`data/${entry.y}/${entry.s}.${EXT}`, entry.kb * (EXT === 'json' ? 1262 : 1024), onProgress);
  raw = await gunzip(unwrap(raw));
  const hl = raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24;
  const h = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  let o = 4 + hl;
  for (const d of h.drivers) {
    const n = d.n, s = new Float64Array(n), lat = new Float32Array(n), v = new Float32Array(n), rpm = new Uint16Array(n), thr = new Uint8Array(n);
    const col = (w, f) => { for (let i = 0; i < n; i++) { let q = raw[o + i]; if (w > 1) q |= raw[o + n + i] << 8; if (w > 2) q |= raw[o + 2 * n + i] << 16; f(i, unzig(q)); } o += w * n; };
    let a = 0, b = 0, c = 0; col(2, (i, x) => { a += x; b += a; v[i] = b; });
    // progress: integral of speed (integer arithmetic, same as the builder) plus the GPS correction
    const W = i => 13 * v[i] + 7 * v[Math.min(i + 1, n - 1)]; let C = 0, pw = W(0); a = 0;
    col(3, (i, x) => { a += x; if (i) { const w = W(i); C += w + pw; pw = w; } s[i] = (d.s0 + a + Math.floor(C / 72)) / 10; });
    const d1 = (w, out, k) => { c = 0; col(w, (i, x) => { c += x; out[i] = c * k; }); };
    d1(2, lat, .1); d1(2, rpm, 50); d1(1, thr, 1); d.f = raw.slice(o, o + n); o += n;
    d.s = s; d.lat = lat; d.v = v; d.rpm = rpm; d.thr = thr;
  }
  return new Race(h);
}

export class Race {
  constructor(h) {
    this.h = h; this.dt = h.dt; this.dur = h.dur; this.T = h.track; this.L = h.track.L;
    this.drivers = h.drivers; this.byCode = {};
    this.lights = h.t0;                                        // moment the lights go out
    this.drivers.forEach((d, i) => {
      d.i = i; this.byCode[d.c] = d; d.col = '#' + d.col;
      const L = d.laps; d.nLaps = L.n.length;
      d.end = (d.a + d.n - 1) * this.dt;
      // monotonic progress, to find "when did it pass here"
      const m = new Float64Array(d.n); let q = -1e9; for (let i = 0; i < d.n; i++) { if (d.s[i] > q) q = d.s[i]; m[i] = q; } d.m = m;
      if (typeof d.pos !== 'number') { d.ptxt = d.pos ?? d.ptxt; d.pos = null; }  // DNF, DSQ, NC
      d.finished = !d.out;
    });
    // last official lap: finishing time
    for (const d of this.drivers) { const L = d.laps; d.fin = L.t1[L.n.length - 1] ?? d.end; }
    const win = this.drivers.find(d => d.pos === 1) || this.drivers[0];
    this.flagT = win.fin; this.nLaps = Math.max(...this.drivers.map(d => d.laps.n[d.laps.n.length - 1] || 0));
    const grid = this.drivers.map(d => d.s[Math.min(d.n - 1, 2)]).filter(x => x > -900 && x < 900).sort((a, b) => b - a);
    this.startS = grid.length ? grid[0] + 8 : 0;
    this.gridSide = {}; [...this.drivers].sort((a, b) => b.s[Math.min(b.n - 1, 2)] - a.s[Math.min(a.n - 1, 2)]).forEach((d, i) => { this.gridSide[d.c] = i % 2 ? -1 : 1; });
    this.stT = h.status.map(s => s[0]); this.wxT = h.wx.map(w => w[0]);
    this.msgT = h.msg.map(m => m[0]);
    this.buildLeader();
    this.buildWet();
    // technical regulations
    this.era = h.year >= 2026 ? 2026 : h.year >= 2022 ? 2022 : h.year >= 2019 ? 2019 : 2018;
    // red flag windows: from the red light to the real restart (cars moving again)
    this.red = [];
    h.status.forEach((s, i) => { if (s[1] === '5') {
      const t0 = s[0]; let t1 = null;
      for (let t = t0 + 60; t < this.flagT; t += 2) { let mv = 0, al = 0; for (const d of this.drivers) if (t < d.end) { al++; if (this.val(d, 'v', t) > 70) mv++; } if (al && mv > al * .5) { t1 = t; break; } }
      this.red.push([t0, t1 ?? h.status[i + 1]?.[0] ?? t0]);
    } });
  }
  idx(d, t) { return clamp(t / this.dt - d.a, 0, d.n - 1); }
  val(d, k, t) { const f = this.idx(d, t), i = f | 0, a = d[k]; return i + 1 < d.n ? a[i] + (a[i + 1] - a[i]) * (f - i) : a[i]; }
  // progress with cubic interpolation (smooth motion even in slow motion)
  prog(d, t) {
    const f = this.idx(d, t), i = f | 0, u = f - i, s = d.s;
    if (i + 1 >= d.n) {                                         // past the last sample: if finished, a slowing in-lap
      if (!d.finished) return s[d.n - 1];
      const q = clamp(t - d.end, 0, 9), v = d.v[d.n - 1] / 3.6; return s[d.n - 1] + v * (q - q * q / 18);
    }
    const p1 = s[i], p2 = s[i + 1], p0 = i ? s[i - 1] : p1, p3 = i + 2 < d.n ? s[i + 2] : p2;
    if (Math.abs(p2 - p1) > 40) return u < .5 ? p1 : p2;
    return p1 + .5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
  }
  flag(d, t) { return d.f[Math.round(this.idx(d, t))]; }
  // moment driver d reached progress s
  timeAt(d, s) {
    const m = d.m; if (s <= m[0]) return d.a * this.dt; if (s >= m[d.n - 1]) return Infinity;
    const j = upper(m, s) - 1, a = m[j], b = m[j + 1]; return (d.a + j + (b > a ? (s - a) / (b - a) : 0)) * this.dt;
  }
  lapIndex(d, t) { const T = d.laps.t0; let lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if ((T[m] ?? -1e9) <= t) lo = m + 1; else hi = m; } return Math.max(0, lo - 1); }
  lapNow(t) { return clamp(this.leadLap(t), 1, this.nLaps); }
  leadLap(t) { let m = 1; for (const d of this.drivers) { if (t > d.end + 1) continue; const k = d.laps.n[this.lapIndex(d, t)] || 1; if (k > m) m = k; } return m; }
  buildLeader() { this.lapStart = []; for (let n = 1; n <= this.nLaps; n++) { let m = Infinity; for (const d of this.drivers) { const j = d.laps.n.indexOf(n); if (j >= 0 && d.laps.t0[j] != null && d.laps.t0[j] < m) m = d.laps.t0[j]; } this.lapStart[n] = isFinite(m) ? m : null; } }
  isOut(d, t) { return t > d.end + 2 && !d.finished; }
  isHome(d, t) { return d.finished && t >= d.fin - .05; }
  // instant standings
  order(t) {
    const pre = t < this.lights + 1.5;
    const early = t < this.lights + 25, L = this.drivers.map(d => ({ d, s: this.prog(d, Math.min(t, d.end)) - (early && this.flag(d, Math.max(t, d.a * this.dt)) & 64 ? 3000 : 0), out: this.isOut(d, t), home: this.isHome(d, t) }));
    L.sort((a, b) => (a.out - b.out) || (a.home && b.home ? a.d.fin - b.d.fin + (b.d.nLaps - a.d.nLaps) * 1e4 : b.s - a.s));
    const act = L.filter(r => !r.out), lead = act[0];
    let prev = null;
    for (const r of act) {
      r.gap = r === lead || pre ? 0 : r.home && lead.home ? (r.d.nLaps < lead.d.nLaps ? null : r.d.fin - lead.d.fin) : t - this.timeAt(lead.d, r.s);
      if (r !== lead && t < this.lights + 60 && r.s <= lead.d.m[0] + 1) r.gap = NaN;
      r.lapsDown = r === lead ? 0 : Math.max(0, Math.floor((lead.s - r.s) / this.L));
      r.int = prev && !pre ? (r.home && prev.home ? (r.d.nLaps < prev.d.nLaps ? null : r.d.fin - prev.d.fin) : t - this.timeAt(prev.d, r.s)) : 0;
      if (prev && t < this.lights + 60 && r.s <= prev.d.m[0] + 1) r.int = NaN;
      prev = r;
    }
    L.forEach((r, i) => r.p = i + 1);
    return L;
  }
  status(t) { const i = upper(this.stT, t) - 1; return i < 0 ? '1' : this.h.status[i][1]; }
  weather(t) {
    const W = this.h.wx; if (!W.length) return { air: 22, trk: 30, hum: 50, p: 1013, ws: 0, wd: 0, rain: 0 };
    const i = clamp(upper(this.wxT, t) - 1, 0, W.length - 1), j = Math.min(i + 1, W.length - 1), a = W[i], b = W[j], u = j > i ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    const f = k => lerp(a[k] ?? 0, b[k] ?? a[k] ?? 0, u); let dw = mod((b[6] ?? 0) - (a[6] ?? 0) + 180, 360) - 180;
    return { air: f(1), trk: f(2), hum: f(3), p: f(4) || 1013, ws: f(5), wd: mod((a[6] ?? 0) + dw * u, 360), rain: f(7) };
  }
  // track wetness: rises with rain, falls as it dries (faster on a hot track with cars running)
  buildWet() {
    const n = Math.ceil(this.dur / 10) + 1; this.wetA = new Float32Array(n); let w = 0;
    const pre = this.h.wx.filter(x => x[0] < 0 && x[7]).length; w = clamp(pre * .3, 0, 1);
    const early = this.drivers.filter(d => /[IW]/.test(d.laps.cmp[0] || '')).length > this.drivers.length / 2; if (early) w = Math.max(w, .85);
    for (let i = 0; i < n; i++) {
      const x = this.weather(i * 10); w += x.rain > .4 ? .035 : -.0035 * clamp(x.trk / 25, .5, 2);
      // if almost everyone is on wet tyres the track is wet, if on slicks it is dry
      let wt = 0, al = 0; for (const d of this.drivers) { if (i * 10 > d.end) continue; al++; if (/[IW]/.test(d.laps.cmp[this.lapIndex(d, i * 10)] || '')) wt++; }
      if (al) { const q = wt / al; if (q > .6) w = Math.max(w, .55); if (q < .1) w = Math.min(w, .35); }
      this.wetA[i] = w = clamp(w, 0, 1);
    }
    this.anyWet = this.wetA.some(x => x > .3); this.anyRain = this.h.wx.some(x => x[7] && x[0] > -60 && x[0] < this.dur);
  }
  wet(t) { const f = clamp(t / 10, 0, this.wetA.length - 1.001), i = f | 0; return lerp(this.wetA[i], this.wetA[i + 1] ?? this.wetA[i], f - i); }
  date(t) { return this.h.utc ? new Date(Date.parse(this.h.utc + 'Z') + t * 1000) : null; }
}

// ------------------------------------------------------------------ track geometry
export class Path {
  constructor(race) {
    const T = race.T, n = this.n = T.n, r = race.h.geo?.rot || 0, c = Math.cos(r), s = Math.sin(r);
    this.L = T.L; this.step = T.L / n; this.rot = r;
    const E = this.E = new Float64Array(n), N = this.N = new Float64Array(n), U = this.U = new Float64Array(n);
    for (let i = 0; i < n; i++) { E[i] = T.x[i] * c - T.y[i] * s; N[i] = T.x[i] * s + T.y[i] * c; U[i] = T.z[i]; }
    this.toEN = (x, y) => [x * c - y * s, x * s + y * c];
    const te = this.te = new Float64Array(n), tn = this.tn = new Float64Array(n), tu = this.tu = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, x = E[b] - E[a], y = N[b] - N[a], m = Math.hypot(x, y) || 1; te[i] = x / m; tn[i] = y / m; tu[i] = (U[b] - U[a]) / m; }
    this.wl = Float64Array.from(T.wl); this.wr = Float64Array.from(T.wr); this.rl = Float64Array.from(T.rl);
    // curvature of the path (GPS line + computed racing line, if any)
    const px = new Float64Array(n), py = new Float64Array(n); for (let i = 0; i < n; i++) { px[i] = E[i] - tn[i] * this.rl[i]; py[i] = N[i] + te[i] * this.rl[i]; }
    this.k = this.curv(px, py, 3); this.kRef = this.curv(E, N, 2);
    this.box = { e0: Math.min(...E), e1: Math.max(...E), n0: Math.min(...N), n1: Math.max(...N), u1: Math.max(...U) };
    // pit lane
    if (T.pit) {
      const P = T.pit, m = P.x.length; this.pit = { E: [], N: [], U: P.z.slice(), s: [], lat: [] };
      for (let i = 0; i < m; i++) { const [e, q] = this.toEN(P.x[i], P.y[i]); this.pit.E.push(e); this.pit.N.push(q); }
      let last = null;
      for (let i = 0; i < m; i++) { const [s2, l] = this.project(this.pit.E[i], this.pit.N[i], last); last = s2; this.pit.s.push(s2); this.pit.lat.push(l); }
      for (let i = 1; i < m; i++) while (this.pit.s[i] < this.pit.s[i - 1] - this.L / 2) this.pit.s[i] += this.L;
      const span = (a, b) => mod(b - a, this.L);
      this.pit.ent = P.ent; this.pit.len = span(P.ent, P.ex); this.pit.stops = P.stops;
      const inn = this.pit.s.map((q, i) => span(P.ent, q) < this.pit.len ? this.pit.lat[i] : null).filter(q => q != null).sort((a, b) => a - b);
      const md = inn[inn.length >> 1] || 0; const lo = inn[Math.floor(inn.length * .2)], hi = inn[Math.floor(inn.length * .8)];
      /* in older seasons the GPS drops out in the pit lane (huge values or changing sides): the lane is then rebuilt */
      this.pit.real = Math.abs(md) > 5 && inn.length > 5 && Math.max(...inn.map(Math.abs)) < 60 && lo * hi > 0 && Math.abs(hi - lo) < 18; this.pit.side = Math.sign(md) || 1;
      if (!this.pit.real) {                                      // lane recorded "on top of" the track: move it to the inside of the circuit
        let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += E[i] * N[j] - E[j] * N[i]; } this.pit.side = A > 0 ? 1 : -1;
      }
      this.buildPitLat();
    }
  }
  buildPitLat() {
    // lateral offset of the pit lane as a function of s, with blends
    const P = this.pit, m = 200; P.tab = new Float32Array(m + 1); const pre = 90;
    P.t0 = P.ent - pre; P.tl = P.len + 2 * pre;
    for (let i = 0; i <= m; i++) {
      const x = i / m * P.tl, s = P.t0 + x, j = mod(Math.round(s / this.step), this.n);
      if (P.real) {
        let best = 1e9, v = 0; for (let k = 0; k < P.s.length; k++) { const q = Math.abs(mod(P.s[k] - s + this.L / 2, this.L) - this.L / 2); if (q < best) { best = q; v = P.lat[k]; } } P.tab[i] = v;
      } else {
        const w = P.side > 0 ? this.wl[j] : this.wr[j]; P.tab[i] = P.side * (w + 11) * smooth(0, pre * 1.6, x) * (1 - smooth(P.tl - pre * 1.6, P.tl, x));
      }
    }
    const t = P.tab.slice(); for (let i = 2; i < m - 1; i++) P.tab[i] = (t[i - 2] + 2 * t[i - 1] + 3 * t[i] + 2 * t[i + 1] + t[i + 2]) / 9;
  }
  pitLat(s) { const P = this.pit; if (!P) return 0; const x = mod(s - P.t0, this.L); if (x > P.tl) return 0; const f = x / P.tl * 200, i = Math.min(199, f | 0); return lerp(P.tab[i], P.tab[i + 1], f - i); }
  inPitZone(s) { const P = this.pit; return P ? mod(s - P.ent, this.L) < P.len : false; }
  curv(x, y, w) {
    const n = this.n, h = this.step, k = new Float32Array(n), o = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - w + n) % n, b = (i + w) % n, ax = x[i] - x[a], ay = y[i] - y[a], bx = x[b] - x[i], by = y[b] - y[i];
      k[i] = 2 * (ax * by - ay * bx) / Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(ax + bx, ay + by));
    }
    for (let i = 0; i < n; i++) o[i] = (k[(i + n - 2) % n] + 2 * k[(i + n - 1) % n] + 3 * k[i] + 2 * k[(i + 1) % n] + k[(i + 2) % n]) / 9;
    return o;
  }
  tab(a, s) { const f = mod(s, this.L) / this.step, i = f | 0, j = (i + 1) % this.n; return a[i % this.n] + (a[j] - a[i % this.n]) * (f - i); }
  kappa(s) { return this.tab(this.k, s); }
  slope(s) { return this.tab(this.tu, s); }
  // 3D position (east, north, elevation) and direction of travel
  at(s, lat, out) {
    const n = this.n, f = mod(s, this.L) / this.step, i = (f | 0) % n, u = f - (f | 0), a = (i + n - 1) % n, b = (i + 1) % n, c = (i + 2) % n;
    const cr = (A) => { const p0 = A[a], p1 = A[i], p2 = A[b], p3 = A[c]; return p1 + .5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))); };
    let te = this.te[i] + (this.te[b] - this.te[i]) * u, tn = this.tn[i] + (this.tn[b] - this.tn[i]) * u; const m = Math.hypot(te, tn) || 1; te /= m; tn /= m;
    out.e = cr(this.E) - tn * lat; out.n = cr(this.N) + te * lat; out.u = cr(this.U); out.te = te; out.tn = tn; out.tu = this.tu[i] + (this.tu[b] - this.tu[i]) * u;
    return out;
  }
  project(e, q, near) {
    const n = this.n; let bi = 0, bd = 1e18;
    const tst = i => { const d = (this.E[i] - e) ** 2 + (this.N[i] - q) ** 2; if (d < bd) { bd = d; bi = i; } };
    if (near == null) for (let i = 0; i < n; i++) tst(i); else { const c = Math.round(mod(near, this.L) / this.step); for (let k = -40; k <= 60; k++) tst(mod(c + k, n)); }
    const dx = e - this.E[bi], dy = q - this.N[bi]; return [bi * this.step + clamp(dx * this.te[bi] + dy * this.tn[bi], -this.step, this.step), this.te[bi] * dy - this.tn[bi] * dx];
  }
}

// Displayed lateral offset. Public data snaps every car to a single line: here the racing line,
// side-by-side running and the grid are rebuilt. It is a pure function of time, so replays are consistent.
export function lateralField(race, path, t, S, out) {
  const D = race.drivers, n = D.length, side = race.gridSide;
  for (let i = 0; i < n; i++) {
    const d = D[i], s = S[i], fl = race.flag(d, t); let raw = race.val(d, 'lat', t), y; if (Math.abs(raw) > 60) raw = 0;
    if (fl & 64 && path.pit) {
      y = Math.abs(raw) > 3 && path.pit.real ? raw : path.pitLat(s);
      const box = path.pit.stops[d.c], v = race.val(d, 'v', t);
      if (box != null) { const q = Math.abs(mod(s - box + path.L / 2, path.L) - path.L / 2); y += path.pit.side * 3.6 * (1 - smooth(4, 26, q)) * (1 - smooth(25, 70, v)); }
    } else if (raw !== 0) y = raw;
    else {
      y = path.tab(path.rl, s);
      const pz = path.pit ? path.pitLat(s) : 0;                  // blends into and out of the pits
      if (pz && Math.abs(pz) > 1) {
        const near = Math.min(4, Math.max(0, 4)); let p = 0; for (let k = 1; k <= near; k++) if (race.flag(d, t + k) & 64 || race.flag(d, t - k) & 64) { p = 1 - (k - 1) / near; break; }
        y = lerp(y, pz, p);
      }
      const g = race.startS + 40, go = 1 - smooth(g, g + 330, s); // staggered grid
      if (go > 0 && t < race.lights + 40) { const c = (path.tab(path.wl, s) - path.tab(path.wr, s)) / 2; y = lerp(y, c + side[d.c] * Math.min(3.1, (path.tab(path.wl, s) + path.tab(path.wr, s)) / 4), go); }
    }
    out[i] = y;
  }
  // side by side: cars less than ~14 m apart spread out
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const q = Math.abs(mod(S[i] - S[j] + path.L / 2, path.L) - path.L / 2); if (q > 13 || t > D[i].end + 1 || t > D[j].end + 1) continue;
    if ((race.flag(D[i], t) ^ race.flag(D[j], t)) & 64) continue;
    const dy = out[i] - out[j], need = 2.35 * (1 - smooth(5.2, 13, q)); if (Math.abs(dy) >= need) continue;
    const sg = Math.abs(dy) > .4 ? Math.sign(dy) : ((i * 7 + j * 13) % 2 ? 1 : -1), push = (need - Math.abs(dy)) / 2; out[i] += sg * push; out[j] -= sg * push;
  }
  for (let i = 0; i < n; i++) { if (race.flag(D[i], t) & 64) continue; const s = S[i], raw = race.val(D[i], 'lat', t); if (raw !== 0 && Math.abs(raw) <= 60) continue; out[i] = clamp(out[i], -path.tab(path.wr, s) + .9, path.tab(path.wl, s) - .9); }
  return out;
}
