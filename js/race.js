// Race package loading and time model (positions, laps, gaps)
import { repair } from './repair.js';

const SHOW = 8; // seconds on the grid before the formation lap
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
  // plans of the real buildings (tools/buildings.py); without them the scene makes its own
  const city = fetch(`data/city/${entry.cid}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
  const land = fetch(`data/land/${entry.cid}.json`).then(r => r.ok ? r.json() : null).catch(() => null);      // sea, lakes and hills (tools/land.py)
  const road = fetch(`data/road/${entry.cid}.json`).then(r => r.ok ? r.json() : null).catch(() => null);      // streets, woods, parks, lamps (tools/roads.py)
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
  // lat and lon are those of the zero of the positions sent by the cars; the track in the file is moved to have its middle there. What is on the map goes with the track
  if (h.geo && h.off && !h.geo.mid) { const g = h.geo, c = Math.cos(g.rot), s = Math.sin(g.rot), [a, b] = h.off; h.geo = { ...g, lat: g.lat + (a * s + b * c) / 110574, lon: g.lon + (a * c - b * s) / (111320 * Math.cos(g.lat / 57.29578)), mid: 1 }; }
  h.slug = entry.s; if (h.kind && h.kind !== 's') garages(h);
  h.fixed = h.kind && h.kind !== 's' ? 0 : repair(h);
  const r = new Race(h); r.city = await city; r.land = await land; r.road = await road; return r;
}

// The source numbers every bend of Madrid, 26 of them; the circuit has 22 turns and a 5A. Matched by length, angle and direction with the figures of the
// organisers: turn 12 is the long banked one, 547 metres to the right
const CORNERS = { madring: [['1', 428.7], ['2', 520], ['3', 1328], ['4', 1507.9], ['5', 1540.9], ['5A', 1576.8], ['6', 1834.7], ['7', 1876.6], ['8', 1939.6], ['9', 2041.5], ['10', 2212.4], ['11', 2305.3], ['12', 2737], ['13', 3168.7], ['14', 3426.5], ['15', 3708.3], ['16', 3936.1], ['17', 4172.9], ['18', 4373.8], ['19', 4715.5], ['20', 4763.5], ['21', 4865.4], ['22', 5171.2]] };
// Practice and qualifying: the data of a driver starts when he is already at the end of the pit lane. What comes before is known all the same: he was in
// his garage. Here that time is written in front of the data, with the drive from the garage to the first known place, and the long stays in the garage are listed
const SHUT = 14;
function garages(h) {
  const dt = h.dt, T = h.track, L = T.L, pit = T.pit; if (!pit) return; const st = pit.stops ||= {}, md = (a, b) => mod(a - b, L), len = md(pit.ex, pit.ent), mid = a => a.sort((x, y) => x - y)[a.length >> 1];
  for (const d of h.drivers) { const q = []; for (let i = 20; i < d.n - 20; i += 5) if (d.f[i] & 64 && d.v[i] < 1 && d.v[i - 20] < 1 && md(d.s[i], pit.ent) < len) q.push(mod(d.s[i], L)); d.box = q.length > 4 ? mid(q) : st[d.c]; }
  const mate = d => h.drivers.find(x => x !== d && x.team === d.team && x.box != null)?.box; let k = 0; for (const d of h.drivers) d.box ??= mate(d) ?? mod(pit.ent + len * (.3 + .04 * k++), L);
  // two cars of a team stand side by side, half a garage each
  const by = {}; for (const d of h.drivers) (by[d.team] ||= []).push(d); for (const D of Object.values(by)) { D.sort((a, b) => (a.num || 0) - (b.num || 0)); const m = mid(D.map(d => md(d.box, pit.ent))); D.forEach((d, i) => { const r = md(d.box, pit.ent); d.box = mod(pit.ent + (Math.abs(r - m) < 8 ? m : r), L); d.bay = D.length > 1 ? (i - (D.length - 1) / 2) * 5.6 : 0; }); }
  for (const d of h.drivers) {
    const n0 = d.a; if (n0 > 2) {
      const D = md(d.s[0], d.box), ok = D > 4 && D < len + 200, v1 = Math.max(3, d.v[0] / 3.6), Tm = Math.min(n0 * dt - .6, ok ? D / 13 + 3.5 : 0), N = d.n + n0, nw = (A, K) => { const o = new K(N); o.set(A, n0); return o; }, s = nw(d.s, Float64Array), lat = nw(d.lat, Float32Array), v = nw(d.v, Float32Array), rpm = nw(d.rpm, Uint16Array), thr = nw(d.thr, Uint8Array), f = nw(d.f, Uint8Array), s0 = d.s[0] - (ok ? D : 0), at = x => { const u = clamp((x - (n0 * dt - Tm)) / Math.max(.1, Tm), 0, 1); return s0 + (ok ? D * u * u * (3 - 2 * u) + v1 * Tm * u * u * (u - 1) * smooth(0, 60, D) : 0); };
      let top = -1e9; for (let i = 0; i < n0; i++) { s[i] = Math.max(top, Math.min(d.s[0], at(i * dt))); top = s[i]; } for (let i = 0; i < n0; i++) { const w = (s[i + 1] - s[Math.max(0, i - 1)]) / (i ? 2 * dt : dt) * 3.6; v[i] = Math.round(w); f[i] = 64 | (w > 1 ? w > 45 ? 2 : 1 : 0); rpm[i] = w > 1 ? 4200 + 60 * w : 0; thr[i] = w > 1 && i && v[i] >= v[i - 1] ? 22 : 0; }
      Object.assign(d, { s, lat, v, rpm, thr, f, n: N, a: 0 });
    }
    // when he is inside: standing still in the pit lane for a while
    const o = d.gar = []; let a = -1; for (let i = 0; i <= d.n; i++) { const z = i < d.n && d.f[i] & 64 && d.v[i] < 1.5; if (z && a < 0) a = i; if (!z && a >= 0) { if ((i - a) * dt > 22 || a === 0) o.push([a === 0 ? -1e3 : a * dt, i === d.n ? 1e6 : i * dt]); a = -1; } }
  }
}
export class Race {
  constructor(h) {
    this.h = h; this.dt = h.dt; this.dur = h.dur; this.T = h.track; this.L = h.track.L; if (CORNERS[h.circuitId]) h.track.corners = CORNERS[h.circuitId];
    this.drivers = h.drivers; this.byCode = {};
    this.zero = this.lights = h.t0;                            // moment the lights go out
    // practice and qualifying: no start, no race order, what counts is the best lap. Each part (Q1, Q2, Q3) is [from, to, name]
    this.timed = !!h.kind && h.kind !== 's'; this.seg = h.seg?.length ? h.seg : this.timed ? [[h.t0, h.dur - 1, '']] : null; if (this.timed) this.lights = -60;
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
    this.flagT = this.timed ? this.seg[this.seg.length - 1][1] : win.fin; this.nLaps = Math.max(...this.drivers.map(d => d.laps.n[d.laps.n.length - 1] || 0));
    const grid = this.drivers.map(d => d.s[Math.min(d.n - 1, 2)]).filter(x => x > -900 && x < 900).sort((a, b) => b - a);
    this.startS = grid.length ? grid[0] + 8 : 0;
    this.gridSide = {}; [...this.drivers].sort((a, b) => b.s[Math.min(b.n - 1, 2)] - a.s[Math.min(a.n - 1, 2)]).forEach((d, i) => { this.gridSide[d.c] = i % 2 ? -1 : 1; });
    this.stT = h.status.map(s => s[0]); this.wxT = h.wx.map(w => w[0]);
    this.msgT = h.msg.map(m => m[0]);
    this.buildLeader();
    this.buildWet();
    // technical regulations
    this.era = h.year >= 2026 ? 2026 : h.year >= 2022 ? 2022 : h.year >= 2019 ? 2019 : 2018;
    this.fuel = this.timed ? /q/.test(h.kind) ? .07 : .3 : h.kind === 's' ? .36 : 1;
    this.starts = this.timed ? [] : [{ t: this.lights, s: this.startS, side: this.gridSide }]; this.red = []; this.ph = [];
    this.stay(); if (this.timed) this.parts(); else h.status.forEach((x, i) => { if (x[1] === '5' && !this.red.some(([a, b]) => x[0] < b)) this.stopped(x[0], h.status[i + 1]?.[0]); });
    this.slow0(); this.slots(); if (this.rows[0] && Math.abs(this.rows[0].t - this.zero) < 1) { this.away = this.sc0 ? this.zero : this.formation(); this.from = this.away - SHOW; if (this.away < this.zero) this.ph.unshift({ k: 'lap0', a: this.away, b: this.zero - 5.6 }); this.ph.unshift({ k: 'show', a: this.from - 1, b: this.away }); } // the grid before the start
  }
  // The formation lap is not in the public data, which starts a few seconds before the lights. Here it is rebuilt and written in front of the real samples: the cars leave the grid one by one,
  // go round in a queue at the pace of a slow lap of this race, weave to warm the tyres (lanes.js) and come back to the very places they start from. Returns when the first one moves
  formation() {
    const L = this.L, dt = this.dt, E0 = Math.round(this.zero / dt) - Math.round(8 / dt), D = this.drivers.filter(d => d.a <= this.zero / dt + 12 && this.rows[0].side[d.c] && d.n > 400), A = D.filter(d => d.finished); if (!D.length || !A.length) return this.zero; const r = A[0], n = Math.ceil(L / 10), ref = new Float32Array(n), cnt = new Uint8Array(n), med = a => a.sort((x, y) => x - y)[a.length >> 1];
    { const b = r.laps.lt.map((x, i) => [x, i]).filter(x => x[0] && x[1] > 1).sort((x, y) => x[0] - y[0])[0]; if (!b) return this.zero; const t0 = r.laps.t0[b[1]], t1 = r.laps.t1[b[1]]; for (let t = t0; t < t1; t += .1) { const k = Math.floor(mod(this.prog(r, t), L) / 10) % n; ref[k] = Math.max(ref[k], this.val(r, 'v', t) / 3.6); cnt[k] = 1; } for (let k = 0; k < 2 * n; k++) if (!cnt[k % n]) ref[k % n] = ref[(k + n - 1) % n]; }
    // what the field holds: most of the speed of a fast lap in the bends, far less on the straights
    const V = ref.map(v => Math.min(v * .70, 24 + v * .28, 46)), lim = new Float32Array(n * 2); for (let k = 0; k < n * 2; k++) lim[k] = V[k % n]; for (let p = 0; p < 2; p++) { for (let k = 1; k < n * 2; k++) lim[k] = Math.min(lim[k], Math.sqrt(lim[k - 1] ** 2 + 2 * 3.2 * 10)); for (let k = n * 2 - 2; k >= 0; k--) lim[k] = Math.min(lim[k], Math.sqrt(lim[k + 1] ** 2 + 2 * 4.0 * 10)); } const pace = s => { const f = mod(s, L) / 10, i = Math.floor(f) % n; return lerp(lim[i], lim[(i + 1) % n], f - Math.floor(f)); };
    const Q = [...D].sort((a, b) => b.s[0] - a.s[0]), runs = Q.map((d, k) => { const s1 = d.s[0], s0 = s1 - L, S = []; let s = s0, v = 0, q = 0; const wait = 1.2 + k * .95; while (q < 400) { S.push([s, v]); q += dt; if (q < wait) continue; const left = s1 - s; if (left < .05) break; const go = s - s0, want = Math.min(pace(s), Math.sqrt(2 * 1.9 * Math.max(0, left)), 5 + go * .55), a = clamp((want - v) / dt, -6, 3.4); v = Math.max(left > .3 ? .5 : .12, v + a * dt); s = Math.min(s1, s + v * dt); } S.push([s1, 0]); return S; });
    const T = Math.max(...runs.map(x => x.length)), idle = Math.round(18 / dt), A0 = E0 - T - Math.ceil((SHOW + 3) / dt); // first sample written
    // gears and engine speed as in the race, at the same speed
    const ratios = r => { const G = Array.from({ length: 9 }, () => []); for (let i = 0; i < r.n; i += 7) { const g = r.f[i] & 15; if (g > 0 && g < 9 && r.v[i] > 60) G[g].push(r.rpm[i] / r.v[i]); } const K = G.map(x => x.length > 5 ? med(x) : 0), TY = [0, 112, 87, 75, 63, 53, 46, 40, 34]; for (let g = 1; g < 9; g++) if (!G[g] || G[g].length <= 5) { let q = 0; for (let k = 1; k < 9; k++) if (G[k].length > 5 && (!q || Math.abs(k - g) < Math.abs(q - g))) q = k; K[g] = q ? K[q] * TY[g] / TY[q] : TY[g]; } return K; }; // each car its own; a gear the race hardly uses still has its ratio
    for (const d of this.drivers) { if (d.a > this.zero / dt + 12) continue; const N = d.a - A0, k = Q.indexOf(d), S = k >= 0 ? runs[k] : [[d.s[0], 0]], M = d.n + N, nw = (A, C) => { const o = new C(M); o.set(A, N); return o; }, s = nw(d.s, Float64Array), lat = nw(d.lat, Float32Array), v = nw(d.v, Float32Array), rpm = nw(d.rpm, Uint16Array), thr = nw(d.thr, Uint8Array), f = nw(d.f, Uint8Array), i0 = E0 - T - A0, K = ratios(d), pf = d.f[0] & 64;
      for (let i = 0; i < N; i++) s[i] = S[clamp(i - i0, 0, S.length - 1)][0]; for (let p = 0; p < 3; p++) { const A = s.slice(0, N), W = 2; for (let i = W; i < N; i++) { let x = 0; for (let q = -W; q <= W; q++) x += A[Math.min(N - 1, i + q)]; s[i] = x / (2 * W + 1); } } // a foot moves the pedal gently: no steps in the speed
      for (let i = 0; i < N; i++) { const j = i - i0, sp = q => q < 1 || q > N - 2 ? 0 : (s[q + 1] - s[q - 1]) / (2 * dt), y = sp(i), w = y < .05 ? 0 : y * 3.6, ac = (sp(i + 1) - sp(i - 1)) / (2 * dt); v[i] = w; lat[i] = k >= 0 ? 0 : d.lat[0]; let g = 0; if (w > 2) { g = i && f[i - 1] & 15 || 1; while (g < 8 && w * K[g] > 9300) g++; while (g > 1 && w * K[g - 1] < 8200) g--; } f[i] = pf | g | (ac < -1.5 ? 16 : 0); rpm[i] = j < -idle ? 0 : g ? clamp(w * (K[g] || 100), 4600, 11500) : 4500; thr[i] = w > 2 ? clamp(13 + w * .03 + ac * 11, 0, 55) : 0; }
      Object.assign(d, { s, lat, v, rpm, thr, f, n: M, a: A0 }); const m = d.m = new Float64Array(M); let q = -1e9; for (let i = 0; i < M; i++) { if (s[i] > q) q = s[i]; m[i] = q; } }
    return (E0 - T) * dt;
  }
  // Some races begin behind the safety car, because of the rain: the clock starts when the first car moves, but nobody is racing. They drive in a queue for a few laps, then either they
  // stop on the grid for a standing start or they are let go. The status sent by race control does not say it, the speed of the field and the messages do
  slow0() {
    if (this.timed) return; const D = this.drivers, z = this.zero, H = this.h, said = H.msg.some(m => m[0] > z + 20 && m[0] < z + 1200 && /^(STANDING START|ROLLING START)|PITS: (STANDING|ROLLING) START/.test(m[2])) || H.msg.some(m => m[0] > z - 900 && m[0] < z + 60 && /START(ED)? BEHIND (THE )?SAFETY CAR/.test(m[2]) && !/FORMATION/.test(m[2])); if (H.status.some(x => x[1] === '5' && x[0] < z + 240) && !/belgian/.test(H.slug)) return;
    const med = a => { a.sort((x, y) => x - y); return a[a.length >> 1] || 0; }, A = D.filter(d => d.end > z + 400), q = []; for (let t = z + 15; t < z + 75; t += 2) for (const d of A) if (!(this.flag(d, t) & 64)) q.push(this.val(d, 'v', t)); const lt = (D.find(d => d.pos === 1) || D[0]).laps.lt.filter(Boolean).sort((a, b) => a - b), k = med(q) / (this.L / (lt[lt.length >> 2] || 90) * 3.6); if (!(said && k < .78 || k < .45 && !H.status.some(x => x[1] === '4' && x[0] < z + 150))) return;
    const all = t => D.filter(d => t < d.end && t >= d.a * this.dt), part = (t, f) => { const L = all(t); return L.length ? L.filter(f).length / L.length : 0; }, run = t => part(t, d => this.val(d, 'v', t) > 15), n = this.starts.length, late = this.ph.splice(0); this.starts[0].sc = true; this.again(z, all, part, run, this.flagT, true); this.ph.push(...late); const st = this.starts.splice(n); this.starts.splice(1, 0, ...st); const last = this.ph.filter(p => p.k === 'sc0' || p.k === 'form' || p.k === 'grid').filter(p => !late.includes(p)).pop(); if (last) { this.sc0 = [z, last.b, !!last.roll]; if (!last.roll) this.lights = last.b; }
  }
  // A red flag, told by the cars themselves: they come back slowly and stop in the pit lane, wait, go out again behind the safety car,
  // and then either take their places on the grid for a second standing start or are let go at speed
  stopped(a, next) {
    const D = this.drivers, all = t => D.filter(d => t < d.end && t >= d.a * this.dt), part = (t, f) => { const L = all(t); return L.length ? L.filter(f).length / L.length : 0; }, still = t => part(t, d => this.val(d, 'v', t) < 6), run = t => part(t, d => this.val(d, 'v', t) > 15), end = this.flagT;
    let t = a + 20; while (t < end && still(t) < .7) t += 1; const in1 = t; while (t < end && !(run(t) > .4 && run(t + 10) > .4)) t += 1;
    if (t >= end - 5) { this.red.push([a, Math.max(a, Math.min(end, this.dur))]); this.ph.push({ k: 'red', a, b: end, in1, last: true }); return; }
    const out = t; this.red.push([a, out]); this.ph.push({ k: 'red', a, b: out, in1 }); this.again(out, all, part, run, end);
  }
  // what follows, read from the cars: laps in a queue and a standing start, or a start at speed
  again(out, all, part, run, end, sc) {
    const t00 = this.ph.length; let t, from = out, n = 0;
    const grid = t => part(t, d => this.val(d, 'v', t) < 6 && !(this.flag(d, t) & 64)) > .62; t = out + 15; if (sc) while (t < end && run(t) < .6) t += 1;
    for (;;) {
      const lim = from + (n ? 420 : 600); while (t < lim && t < end && !(grid(t) && grid(t + 3))) t += 1; if (t >= lim || t >= end) break; const g0 = t; while (t < end && run(t) < .5) t += 1;
      let go = t; for (const d of all(t)) for (let q = t - 8; q < t; q += .2) if (this.val(d, 'v', q) > 2.5 && this.val(d, 'v', q + .6) > 9 && !(this.flag(d, q) & 64)) { go = Math.min(go, q - .2); break; }
      this.ph.push({ k: sc && !n ? 'sc0' : 'form', a: from, b: g0, n }, { k: 'grid', a: g0, b: go }); from = go; n++; t += 20;
    }
    if (n) { // the last time they stood still is the start that counts; the ones before were called off
      const L = all(from).filter(d => !(this.flag(d, from) & 64)).sort((x, y) => this.prog(y, from) - this.prog(x, from)), side = {}; L.forEach((d, i) => { side[d.c] = i % 2 ? -1 : 1; }); this.starts.push({ t: from, s: this.prog(L[0], from) + 8, side }); for (const p of this.ph) if (p.k === 'grid' && p.a > out && p.b !== from) p.off = true; return;
    }
    const med = t => { const V = all(t).map(d => this.val(d, 'v', t)).sort((x, y) => x - y); return V[V.length >> 1] || 0; }, S = []; for (let q = this.lights + 300; q < end; q += 7) { const v = med(q); if (v > 90) S.push(v); } const ref = S.reduce((x, y) => x + y, 0) / Math.max(1, S.length); t = out + 30; while (t < end && t < out + 1200) { let m = 0; for (let q = 0; q < 30; q += 3) m += med(t + q) / 10; if (m > ref * .86) break; t += 2; }
    this.ph.push({ k: sc ? 'sc0' : 'roll', a: out, b: t, roll: true }); void t00;
  }
  // Public positions are corrected now and then, also while a car stands still: it would slide with its wheels locked. Where the speed is zero
  // the car stays where it is, and the correction is spread over the metres it drives before and after
  hold(d, i0, i1, T, far) {
    const s = d.s, dt = this.dt, a = T - s[i0], b = T - s[i1], run = (i, k, e) => { const D = Math.max(far || 40, Math.abs(e) * 4); let q = 0; const J = []; for (let j = i + k, n = 0; j >= 0 && j < d.n && q < D && n < 90 / dt; j += k, n++) { const st = d.v[j] / 3.6 * dt; if (d.v[j] < 1 && q > 25) break; q += st; J.push([j, q]); } for (const [j, x] of J) s[j] += e * (1 - smooth(0, 1, x / Math.max(q, .01))); };
    if (Math.abs(a) > .02) run(i0, -1, a); if (Math.abs(b) > .02) run(i1, 1, b); for (let i = i0; i <= i1; i++) s[i] = T; d.held = true;
  }
  peaks(d) { let q = -1e9; for (let i = 0; i < d.n; i++) { if (d.s[i] > q) q = d.s[i]; d.m[i] = q; } d.held = false; }
  stay() { for (const d of this.drivers) { let a = -1; for (let i = 0; i <= d.n; i++) { const z = i < d.n && d.v[i] < 1; if (z && a < 0) a = i; if (!z && a >= 0) { const b = i - 1; if ((b - a) * this.dt > 1.5 && Math.abs(d.s[b] - d.s[a]) > .3) this.hold(d, a, b, d.s[(a + b) >> 1]); a = -1; } } if (d.held) this.peaks(d); } }
  // a stretch where the positions make no sense (a lap lost, a car left standing half way round) is driven again from the speed alone, between two sure points
  redrive(d, i0, s0, i1, s1) { let q = 0; const A = new Float64Array(i1 - i0 + 1); for (let i = i0 + 1; i <= i1; i++) { q += (d.v[i] + d.v[i - 1]) / 7.2 * this.dt; A[i - i0] = q; } if (q < 50 || s1 <= s0) return; for (let i = i0; i <= i1; i++) d.s[i] = s0 + (s1 - s0) * A[i - i0] / q; d.held = true; }
  // The grid, for the start, for every second start and for those called off: each car in a box of its own, eight metres from the next, left and right in turn
  slots() {
    this.rows = []; if (this.timed || !this.starts.length) return; const L = this.L, near = (x, y) => x - Math.round((x - y) / L) * L, first = this.starts[0], off = this.ph.filter(p => p.k === 'grid' && p.off).map(p => ({ t: p.b, off: true })), G = [...this.starts.map(x => ({ t: x.t, st: x })), ...off].sort((a, b) => a.t - b.t), C0 = this.startS - 8;
    for (const g of G) { const A = this.drivers.filter(d => g.t < d.end && g.t >= d.a * this.dt - .5 && !(this.flag(d, g.t) & 64) && this.val(d, 'v', g.t - .6) < 25); if (A.length < 2) continue; const X = A.map(d => this.prog(d, g.t)).sort((x, y) => x - y), md = X[X.length >> 1], bad = g.st === first ? [] : A.filter(d => { const x = this.prog(d, g.t); return this.val(d, 'v', g.t) < 1.5 && (Math.abs(near(x, md) - md) >= 260 || d.lost && x < md - L * .6); }); let Q = A.filter(d => !bad.includes(d)).map(d => ({ d, x: this.prog(d, g.t) })).map(q => ({ ...q, y: near(q.x, md) })).filter(q => Math.abs(q.y - md) < 260).sort((a, b) => b.y - a.y); if (!Q.length) continue; for (const d of bad) { const y = Q[Q.length - 1].y - 8; Q.push({ d, x: y, y, bad: true }); }
      let c = near(C0, Q[0].y); if (g.st !== first && Math.abs(c - Q[0].y) > 45) c = Q[0].y; const M = Math.max(26, Q.length + 6), n = Q.length, cost = Array.from({ length: n + 1 }, () => new Float64Array(M + 1).fill(1e9)), from = Array.from({ length: n + 1 }, () => new Int16Array(M + 1)); cost[0].fill(0); const sh = (() => { let b = 0, e = 1e9; for (let o = -24; o <= 24; o += 1) { let s = 0; for (const q of Q) { const r = (c + o - q.y) / 8; s += Math.abs(r - Math.round(r)) * 8; } s += Math.abs(o) * .4; if (s < e) { e = s; b = o; } } return b; })();
      for (let i = 1; i <= n; i++) { let b = 1e9, w = 0; for (let k = 1; k <= M; k++) { if (cost[i - 1][k - 1] < b) { b = cost[i - 1][k - 1]; w = k - 1; } cost[i][k] = b + Math.abs(Q[i - 1].y - (c + sh - 8 * (k - 1))); from[i][k] = w; } } let k = 0, b = 1e9; for (let j = 1; j <= M; j++) if (cost[n][j] < b) { b = cost[n][j]; k = j; } for (let i = n; i > 0; i--) { Q[i - 1].k = k - 1; k = from[i][k]; }
      const side = {}; for (const { d, x, y, k, bad } of Q) { side[d.c] = k % 2 ? -1 : 1; let i = clamp(Math.round(g.t / this.dt - d.a) - 2, 0, d.n - 1); for (let j = 0; d.v[i] >= 3 && j < 20 / this.dt && i > 0; j++) i--; if (d.v[i] >= 3) continue; let a = i, e = i; while (a > 0 && d.v[a - 1] < 1.5) a--; while (e < d.n - 1 && d.v[e + 1] < 1.5) e++; if (bad) { const T = c - 8 * k; let p = a - 1, t1 = d.laps.t0.find(t => t > g.t + 60), q = t1 == null ? -1 : Math.round(t1 / this.dt - d.a); while (p > 0 && d.v[p] >= 1) p--; if (p > 0 && T > d.s[p]) this.redrive(d, p, d.s[p], a, T); for (let j = a; j <= e; j++) d.s[j] = T; if (q > e && q < d.n && d.s[q] > T) this.redrive(d, e, T, q, d.s[q]); d.lost = d.held = true; continue; } this.hold(d, a, e, c - 8 * k + (x - y), 90); } this.rows.push({ t: g.t, s: c + 8, side, off: !!g.off }); if (g.st) { g.st.s = c + 8; g.st.side = side; if (g.st === first) this.gridSide = { ...this.gridSide, ...side }; } }
    for (const d of this.drivers) if (d.held) this.peaks(d);
  }
  // the grid a moment belongs to, the called-off ones too
  rowOf(t) { let b = null; for (const r of this.rows) if (t < r.t + 45 && (r.t < this.zero + 60 || t > r.t - 70)) { b = r; break; } return b; }
  // the start a moment belongs to, if any: from the cars taking their places until they are well away
  startOf(t) { let b = null; for (const s of this.starts) if (t < s.t + 45 && (s.t < this.zero + 60 || t > s.t - 70)) { b = s; break; } return b; }
  phase(t) { for (const p of this.ph) if (t >= p.a && t < p.b) return p; return null; }
  // ---- timed sessions
  parts() {
    const Q = this.seg; for (const d of this.drivers) { const L = d.laps, o = d.tl = []; L.lt.forEach((x, i) => { if (!x || L.de[i] || L.pin[i] != null || L.pout[i] != null || L.t1[i] == null || L.t0[i] == null) return; let k = Q.findIndex(q => L.t0[i] < q[1]); if (k < 0) k = Q.length - 1; o.push({ t: L.t1[i], lt: x, k, i }); }); o.sort((a, b) => a.t - b.t); d.reach = d.rch ?? Math.max(0, ...o.map(x => x.k)); }
    Q.forEach((q, k) => { const n = Q[k + 1]; if (n) { this.red.push([q[1] + 60, n[0]]); this.ph.push({ k: 'gap', a: q[1] + 1, b: n[0], name: q[2], next: n[2] }); } });
    for (const x of this.h.status) if (x[1] === '5') { const i = this.h.status.indexOf(x), e = this.h.status[i + 1]?.[0] ?? this.flagT; this.ph.push({ k: 'halt', a: x[0], b: e }); }
  }
  part(t) { let k = 0; while (k + 1 < this.seg.length && t >= this.seg[k + 1][0]) k++; return k; }
  clock(t) { const q = this.seg[this.part(t)], x = q[1] - t; return { name: q[2], left: t < q[0] ? q[1] - q[0] : Math.max(0, x), over: x <= 0, soon: t < q[0] }; }
  when(t) { if (!this.timed) return `Lap ${this.lapNow(t)}`; const c = this.clock(t), m = Math.floor(c.left / 60), s = Math.floor(c.left % 60); return `${c.name ? c.name + ' ' : ''}${c.over ? 'over' : `${m}:${String(s).padStart(2, '0')} left`}`; }
  // best time of a driver in a part, among the laps already finished
  bestAt(d, k, t) { let b = null; for (const x of d.tl) { if (x.t > t) break; if (x.k === k && (!b || x.lt < b.lt)) b = x; } return b; }
  // how far inside his garage a car is: 0 in the lane, 1 in its place, nose out
  garage(d, t) { if (!d.gar) return 0; for (const [a, b] of d.gar) if (t > a && t < b) return smooth(a + 4, a + SHUT, t) * (1 - smooth(b - 5.5, b - .1, t)); return 0; }
  inPit(d, t) { return t < d.a * this.dt || t > d.end || !!(this.flag(d, t) & 64); }
  // when a driver who is in the garage goes out again (null: no more)
  outAt(d, t) { if (t < d.a * this.dt) return d.a * this.dt; for (let q = t; q < d.end; q += .4) if (!(this.flag(d, q) & 64)) return q; return null; }
  orderT(t) {
    const k = this.part(t), L = this.drivers.map(d => { let kk = Math.min(k, d.reach), b = null; for (let q = kk; q >= 0 && !b; q--) { b = this.bestAt(d, q, t); if (q < k && !b) continue; if (!b && q === k) break; kk = q; } return { d, b, k: kk, el: d.reach < k, s: this.prog(d, Math.min(t, d.end)), out: false, home: false, lapsDown: 0 }; });
    if (t > this.dur - 2) L.sort((a, b) => (a.d.pos ?? 99) - (b.d.pos ?? 99)); else L.sort((a, b) => b.k - a.k || (a.b?.lt ?? 1e9) - (b.b?.lt ?? 1e9) || (a.d.pos ?? 99) - (b.d.pos ?? 99)); const lead = L[0]; let prev = null;
    for (const r of L) { r.lt = r.b?.lt ?? null; r.gap = r === lead ? 0 : r.lt && lead.lt && r.k === lead.k ? r.lt - lead.lt : NaN; r.int = r === lead ? 0 : prev && r.lt && prev.lt && prev.k === r.k ? r.lt - prev.lt : NaN; prev = r; } L.forEach((r, i) => r.p = i + 1); return L;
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
    if (this.away < this.zero && t < this.zero) t = this.zero + this.dt; // before the start the order is the one of the grid
    if (this.timed) return this.orderT(t);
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
  // on the grid, waiting for the lights
  pre(t) { return t < this.lights && !(this.sc0 && t >= this.sc0[0]); }
  status(t) { if (this.sc0 && t >= this.sc0[0] && t < this.sc0[1]) return '4'; const i = upper(this.stT, t) - 1; return i < 0 ? '1' : this.h.status[i][1]; }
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
