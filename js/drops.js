// Rain on the visor, simulated. Every drop has a mass and sticks to the plastic until the forces on it (its weight, the air that climbs over the
// helmet, the G of the car) beat the surface tension that holds it: small ones stay, big ones run. While it runs it leaves water behind, wipes the
// mist it crosses and swallows the drops it meets. The result is a small picture (slope of the water, and how much of it) that post.js bends light with.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const R = Math.random;
// one drop: red and green hold the slope of its surface, alpha its thickness. Slightly irregular, heavier on one side
function sprite(n, k) { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), D = x.createImageData(n, n), p = R() * 6, q = R() * 6; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i + .5) / n * 2 - 1, v = (j + .5) / n * 2 - 1, a = Math.atan2(v, u), w = 1 - .10 * k * (Math.sin(a * 2 + p) + .6 * Math.sin(a * 3 + q)) - .08 * k, r = Math.hypot(u, v) / w, h = Math.max(0, 1 - r * r), o = (j * n + i) * 4, s = Math.min(1, r) ** 1.6; D.data[o] = 128 + 127 * (r ? u / Math.hypot(u, v) * s : 0); D.data[o + 1] = 128 - 127 * (r ? v / Math.hypot(u, v) * s : 0); D.data[o + 2] = 255; D.data[o + 3] = 255 * Math.pow(h, .75); } x.putImageData(D, 0, 0); return c; }

export class Drops {
  constructor() { this.L = []; this.acc = 0; this.mist = 0; this.sp = [0, 1, 2, 3, 4].map(i => sprite(64, i ? 1 : .3)); this.c = document.createElement('canvas'); this.m = document.createElement('canvas'); this.tex = null; this.t = null; }
  size(asp) { const H = 288, W = Math.round(clamp(H * asp, 200, 760) / 8) * 8; if (this.c.width === W && this.tex) return; this.c.width = this.m.width = W; this.c.height = this.m.height = H; this.x = this.c.getContext('2d'); this.y = this.m.getContext('2d'); this.tex?.dispose(); const t = this.tex = new THREE.CanvasTexture(this.c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; this.L.length = 0; this.fill = true; }
  // rain 0..1, v km/h, ax ay in G, dt seconds of race. Unit of length: half the height of the visor (about 5 cm)
  // lens: the small flat window of a camera on the car. The air comes straight at it and runs off towards the edges, and takes the water with it
  step(dt, rain, v, ax, ay, asp, lens = false, wx = 0) {
    this.size(asp); const L = this.L, A = asp, w2 = (v / 100) ** 2, H = this.c.height / 2, y = this.y; if (this.fill) { this.fill = false; for (let i = 0; i < 260 * rain * A; i++) this.dot(R() * 2 * A - A, R() * 2 - 1, .003 + R() ** 3 * .009); for (let i = 0; i < 26 * rain * A; i++) this.add((R() * 2 - 1) * A, R() * 2 - 1, .010 + .018 * R() ** 2); }
    // what falls on it: the faster the car, the more it meets, and the finer it is broken
    this.acc += dt * rain * (10 + v * .16) * A; let n = Math.min(40, this.acc | 0); this.acc -= n; while (n-- > 0) { const u = R(), X = (R() * 2 - 1) * A, Y = R() * 2 - 1; if (u < .80) this.dot(X, Y, .0025 + R() ** 2 * .008); else this.add(X, Y, (.009 + .024 * R() ** 2.4) * lerp(1, .72, clamp(v / 300, 0, 1)) * (lens ? 1.35 : 1)); }
    // mist dries slowly, faster in the wind
    this.mist += dt * (.012 + (lens ? 1.1 : .05) * clamp(v / 300, 0, 1)); if (this.mist > .02) { y.globalCompositeOperation = 'destination-out'; y.fillStyle = `rgba(0,0,0,${Math.min(.3, this.mist)})`; y.fillRect(0, 0, this.m.width, this.m.height); y.globalCompositeOperation = 'source-over'; this.mist = 0; }
    const N = Math.max(1, Math.ceil(dt / .02)), h = dt / N; for (let s = 0; s < N; s++) for (let i = L.length - 1; i >= 0; i--) { const d = L[i];
      // weight, inertia, and the air: still where it hits, faster and faster towards the rim, upwards over the shell
      const fx = lens ? w2 * 1.7 * (d.x + .12 * Math.sign(d.x || 1)) + wx * (.3 + w2 * .25) - ay * .55 : w2 * .62 * d.x / A - ay * .55, fy = lens ? -1 + w2 * 1.7 * (d.y + .30) : -1 + w2 * (.40 + .55 * (d.y + .35)) * .8 - ax * .12, F = Math.hypot(fx, fy); d.k -= h; if (d.k < 0) { d.k = .08 + R() * .5; d.g = .55 + R() ** 2 * 1.5; d.b = (R() - .5) * .7; }
      const pin = (lens ? .34 : .60) * d.g * (.021 / d.r) ** (lens ? 1.5 : 2) * (d.u > .02 ? .55 : 1), go = F > pin ? Math.min(lens ? 5.5 : 3.6, (lens ? 1.5 : 1.0) * (d.r / .022) ** 1.7 * (F - pin)) : 0; d.u += (go - d.u) * Math.min(1, h * (go > d.u ? 7 : 16)); if (d.u < .004) { d.u = 0; d.r -= h * .0004 * (1 + w2); if (d.r < .006) { this.dot(d.x, d.y, d.r); L.splice(i, 1); } continue; }
      const q = Math.atan2(fy, fx) + d.b * Math.min(1, .5 / d.u + .15), px = d.x, py = d.y; d.x += Math.cos(q) * d.u * h; d.y += Math.sin(q) * d.u * h; const l = Math.hypot(d.x - px, d.y - py); d.a = q; d.l += l; this.wipe(px, py, d.x, d.y, d.r);
      // water left behind: beads, now and then one big enough to be a drop of its own
      if (d.l > d.n) { d.l = 0; d.n = d.r * (.9 + R() * 2.2); const c = d.r * (.14 + .26 * R()); d.r = Math.cbrt(Math.max(1e-9, d.r ** 3 - c ** 3 * .9)); const bx = px - Math.cos(q) * d.r * .7 + (R() - .5) * d.r * .5, by = py - Math.sin(q) * d.r * .7 + (R() - .5) * d.r * .5; if (c > .0072) this.add(bx, by, c); else this.dot(bx, by, c); }
      if (Math.abs(d.x) > A + .1 || Math.abs(d.y) > 1.1 || d.r < .005) L.splice(i, 1); }
    // two drops that touch become one
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.u && !a.f) continue; for (let j = L.length - 1; j >= 0; j--) { if (j === i) continue; const b = L[j], dx = b.x - a.x, dy = b.y - a.y, s = (a.r + b.r) * .78; if (dx * dx + dy * dy > s * s || b.r > a.r) continue; const ma = a.r ** 3, mb = b.r ** 3, m = ma + mb; a.x = (a.x * ma + b.x * mb) / m; a.y = (a.y * ma + b.y * mb) / m; a.r = Math.min(.052, Math.cbrt(m)); a.w = .5; L.splice(j, 1); if (j < i) i--; } a.f = 0; } if (L.length > 240) L.splice(0, L.length - 240);
    this.draw(dt); void H;
  }
  add(x, y, r) { this.L.push({ x, y, r, u: 0, a: -1.57, k: 0, g: 1, b: 0, l: 0, n: r * 2, w: .6, f: 1, s: 1 + (R() * 4 | 0), t: R() * 6.28 }); }
  dot(x, y, r) { const S = this.m.height / 2, X = this.m.width / 2 + x * S, Y = S - y * S, q = Math.max(1.1, r * S * 1.5); this.y.drawImage(this.sp[0], X - q, Y - q, q * 2, q * 2); }
  wipe(x0, y0, x1, y1, r) { const S = this.m.height / 2, c = this.m.width / 2, y = this.y; y.globalCompositeOperation = 'destination-out'; y.lineCap = 'round'; y.strokeStyle = 'rgba(0,0,0,.92)'; y.lineWidth = r * S * 1.9; y.beginPath(); y.moveTo(c + x0 * S, S - y0 * S); y.lineTo(c + x1 * S, S - y1 * S); y.stroke(); y.globalCompositeOperation = 'source-over'; }
  draw(dt) {
    const x = this.x, S = this.c.height / 2, c = this.c.width / 2; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.c.width, this.c.height); x.drawImage(this.m, 0, 0);
    for (const d of this.L) { d.w *= Math.exp(-dt * 7); const q = d.r * S * 1.45, st = 1 + Math.min(.95, d.u * .55), X = c + d.x * S, Y = S - d.y * S;
      // it lengthens along its path with a thin tail; when two meet it trembles for a moment
      if (d.u > .02) { const ca = Math.cos(d.a), sa = -Math.sin(d.a), tl = Math.min(6, 1.2 + d.u * 3.2); for (let i = 1; i <= 6; i++) { const u = i / 6, s = q * (.62 - .50 * u); x.globalAlpha = .75 * (1 - u) + .18; x.drawImage(this.sp[0], X - ca * q * tl * u - s, Y - sa * q * tl * u - s, s * 2, s * 2); } x.globalAlpha = 1; }
      const wb = 1 + .16 * d.w * Math.sin(d.w * 40), a = d.u > .02 ? -d.a : 1.57, W = q * st * wb, Hh = q / Math.sqrt(st) / wb; x.drawImage(this.sp[d.s], X - (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * Hh), Y - (Math.abs(Math.sin(a)) * W + Math.abs(Math.cos(a)) * Hh), 2 * (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * Hh), 2 * (Math.abs(Math.sin(a)) * W + Math.abs(Math.cos(a)) * Hh)); }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex?.dispose(); }
}
