// The few things that tell which circuit this is: Monaco's tunnel, the old banking of Monza, the big wheel of Suzuka. Dark volumes
// with light edges, like the drawing of the home page. Nothing else: the scene is about the cars and the track.
// Positions are measured from the corners in the data, so they hold when a layout changes; shapes are simplified.
// Tunnels and bridges also tell the sound where the echo is.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { mod } from './util.js';
import { FLOOR, RIM, flat } from './shaders.js';

const F32 = (a, n) => new THREE.Float32BufferAttribute(a, n), C = h => new THREE.Color(h);
// at: [corner, metres after it]; a, b: stretch of track; sd: side (1 left, -1 right, 0 inside of the lap); off: metres from the barrier
const LIST = {
  monaco: () => [{ k: 'tunnel', a: [8, 48], b: [10, -140], open: 1 }, { k: 'block', at: [6, 40], sd: -1, off: 5, w: 26, d: 14, h: 19 }, { k: 'block', at: [6, -44], sd: -1, off: 7, w: 24, d: 14, h: 23 }, { k: 'casino', at: [4, -28], sd: 1, off: 9 }],
  monza: () => [{ k: 'bank', at: [7, 640], w: 13 }, { k: 'stand', at: [0, -40], sd: 1, len: 150, rows: 12 }],
  'yas-marina': r => { const q = r.T.corners.length > 18 ? [18, 48] : [13, 58]; return [{ k: 'road', at: q, w: 30 }, { k: 'hotel', at: q, sd: 1 }, { k: 'hotel', at: q, sd: -1 }]; },
  'las-vegas': () => [{ k: 'foot', at: [12, 225] }, { k: 'foot', at: [12, 1130] }, { k: 'foot', at: [12, 1690] }, { k: 'ball', at: [7, 20], sd: 0, off: 74, r: 52 }],
  miami: () => [{ k: 'road', at: [13, -44], w: 12 }, { k: 'road', at: [15, 40], w: 12 }, { k: 'bowl', mid: 1, r: 92, h: 30 }],
  suzuka: () => [{ k: 'wheel', at: [18, -90], sd: 1, off: 46, r: 24 }, { k: 'stand', at: [0, -40], sd: 1, len: 180, rows: 14 }],
  'marina-bay': r => [{ k: 'wheel', at: [r.T.corners.length, -60], sd: -1, off: 60, r: 40 }],
  austin: () => [{ k: 'tower', at: [17, 10], sd: 0, off: 26, h: 60 }],
  shanghai: () => [{ k: 'wing', at: [0, -150] }, { k: 'wing', at: [0, 170] }],
  bahrain: () => [{ k: 'drum', at: [1, 60], sd: 1, off: 30, r: 9, h: 30 }],
  baku: () => [{ k: 'wall', a: [8, -10], b: [11, 20], sd: 1 }],
  'mexico-city': () => [{ k: 'stand', a: [12, 70], b: [14, 30], sd: 1, rows: 18 }, { k: 'stand', a: [12, 70], b: [14, 0], sd: -1, rows: 16 }],
  sirius: () => [{ k: 'bowl', at: [3, 0], sd: 0, off: 90, r: 44, h: 18 }], madring: () => [{ k: 'stand', at: [12, 30], sd: 0, len: 150, rows: 14, out: 1 }]
};

export class Places {
  constructor(W) {
    this.W = W; const P = W.P, id = W.race.h.circuitId, K = W.race.T.corners, cs = ([c, d]) => mod((c ? (K.find(q => q[0] === String(c)) || K[0])[1] : W.race.startS) + d, P.L); this.tun = [];
    this.L = (LIST[id]?.(W.race) || []).map(q => ({ ...q, s: q.at ? cs(q.at) : 0, s0: q.a ? cs(q.a) : 0, s1: q.b ? cs(q.b) : 0, sd: (q.sd || this.inner()) * (q.out ? -1 : 1) }));
    // the crossover of a figure-of-eight track is a tunnel too, for those who pass below
    { const n = P.n; let a = -1; for (let i = 0; i <= n; i++) { const on = i < n && W.bridge[i] === 2; if (on && a < 0) a = i; if (!on && a >= 0) { this.tun.push({ s0: a * P.step - 6, s1: i * P.step + 6, k: .55, l: 0 }); a = -1; } } }
    for (const q of this.L) { if (q.k === 'tunnel') this.tun.push({ s0: q.s0, s1: q.s1, k: 1, l: 1, long: 1 }); else if (q.w) this.tun.push({ s0: q.s - q.w / 2, s1: q.s + q.w / 2, k: .6, l: q.w > 20 ? .3 : 0 }); }
    W.u.uTn.value.forEach((v, i) => { const t = this.tun[i]; t ? v.set(t.s0, t.s1, t.k, t.l) : v.set(-1e6, -1e6, 0, 0); });
  }
  // side of the track that is inside the lap
  inner() { const P = this.W.P; if (this.in) return this.in; let A = 0; for (let i = 0; i < P.n; i++) { const j = (i + 1) % P.n; A += P.E[i] * P.N[j] - P.E[j] * P.N[i]; } return (this.in = A > 0 ? 1 : -1); }
  build() { this.V = []; this.E = []; for (const q of this.L) if (q.k === 'tunnel') this.tunnel(q); else if (q.k === 'foot' || q.k === 'road' || q.k === 'bank') this.over(q); else this.mark(q); this.models(); }
  // a landmark: solid shapes and the lines that draw their edges
  put(g, x, y, z, ry = 0, lines = 24) { g.rotateY(ry); g.translate(x, y, z); if (g.attributes.uv) g.deleteAttribute('uv'); if (lines) this.E.push(new THREE.EdgesGeometry(g, lines)); this.V.push(g.index ? g.toNonIndexed() : g); }
  mark(q) {
    const W = this.W, P = W.P, o = {}, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), side = (s, sd, l) => { const j = mod(Math.round(s / P.step), P.n); P.at(s, sd * ((sd > 0 ? P.wl[j] : P.wr[j]) + W.run(j, sd) + 1.5 + l), o); return { x: o.e, y: o.u, z: -o.n, ry: Math.atan2(o.te, -o.tn), j }; };
    let c; if (q.mid) { c = { x: W.cx, z: W.cz, ry: 0 }; c.y = W.ground(c.x, c.z) + 3; } else if (q.at) c = side(q.s, q.sd, (q.off || 0) + (q.d || 0) / 2); const base = 7;
    if (q.k === 'block') { this.put(B(q.d, q.h + base, q.w), c.x, c.y + (q.h - base) / 2, c.z, c.ry); for (let y = 3.4; y < q.h - 1; y += 3.4) this.put(B(q.d + 1.3, .22, q.w + .6), c.x, c.y + y, c.z, c.ry); }
    else if (q.k === 'casino') { c = side(q.s, q.sd, q.off + 8); this.put(B(16, 13 + base, 34), c.x, c.y + (13 - base) / 2, c.z, c.ry); this.put(B(17, .5, 35), c.x, c.y + 13.2, c.z, c.ry); for (const k of [-13, 13]) { const x = c.x + Math.sin(c.ry) * k, z = c.z + Math.cos(c.ry) * k; this.put(B(5, 7, 5), x, c.y + 16.5, z, c.ry); this.put(new THREE.ConeGeometry(3.4, 5, 4, 1).rotateY(Math.PI / 4), x, c.y + 22.5, z, c.ry); } }
    else if (q.k === 'hotel') { for (let f = 0; f < 6; f++) this.put(B(24 - f * 1.5, 2.7, 58 - f * 5), c.x + Math.sin(c.ry) * 0, c.y + 1.4 + f * 3.4, c.z, c.ry); c = side(q.s, q.sd, 15); }
    else if (q.k === 'ball') { const y0 = c.y + q.r * .52; this.put(new THREE.SphereGeometry(q.r, 64, 36, 0, 6.2832, 0, 2.2), c.x, y0, c.z, 0, 0); const L = []; for (let k = 1; k < 12; k++) { const a = k / 12 * 2.2, R = Math.sin(a) * q.r * 1.006, y = Math.cos(a) * q.r * 1.006; for (let i = 0; i < 72; i++) for (const u of [i, i + 1]) L.push(c.x + Math.cos(u / 72 * 6.2832) * R, y0 + y, c.z + Math.sin(u / 72 * 6.2832) * R); } const g = new THREE.BufferGeometry(); g.setAttribute('position', F32(L, 3)); this.E.push(g); }
    else if (q.k === 'bowl') { this.put(new THREE.CylinderGeometry(q.r, q.r * .92, q.h, 40, 1, true).scale(1, 1, .82), c.x, c.y + q.h / 2 - 2, c.z, c.ry, 0); this.put(new THREE.RingGeometry(q.r * .62, q.r * 1.04, 40).rotateX(-Math.PI / 2).scale(1, 1, .82), c.x, c.y + q.h - 2, c.z, c.ry, 10); }
    else if (q.k === 'wheel') { const y = c.y + q.r + 5; this.put(new THREE.TorusGeometry(q.r, .32, 5, 60), c.x, y, c.z, c.ry + Math.PI / 2, 0); this.put(new THREE.TorusGeometry(q.r * .93, .16, 4, 60), c.x, y, c.z, c.ry + Math.PI / 2, 0); const L = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, u = Math.cos(a) * q.r, v = Math.sin(a) * q.r, X = Math.sin(c.ry), Z = Math.cos(c.ry); L.push(c.x, y, c.z, c.x + X * u, y + v, c.z + Z * u); this.put(B(1.5, 1.7, 1.9), c.x + X * u * 1.05, y + v * 1.05, c.z + Z * u * 1.05, c.ry, 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', F32(L, 3)); this.E.push(g); for (const k of [-1, 1]) this.put(B(.7, q.r + 12, .7).rotateX(k * .30), c.x + Math.sin(c.ry) * k * q.r * .16, c.y + q.r / 2 - 1, c.z + Math.cos(c.ry) * k * q.r * .16, c.ry); }
    else if (q.k === 'tower') { for (const k of [-2.2, 2.2]) this.put(B(1.6, q.h + base, 1.6), c.x + Math.cos(c.ry) * k, c.y + (q.h - base) / 2, c.z - Math.sin(c.ry) * k, c.ry); this.put(new THREE.CylinderGeometry(7, 5.4, 3, 18), c.x, c.y + q.h, c.z, c.ry, 30); const L = []; for (let i = 0; i < 11; i++) { const u = (i - 5) * 1.25, X = Math.cos(c.ry) * u, Z = -Math.sin(c.ry) * u; let px = c.x + X, py = c.y + q.h + 3, pz = c.z + Z; for (let k = 1; k <= 14; k++) { const t = k / 14, f = t ** 2.4 * 30, x = c.x + X * (1 + t * .8) + Math.sin(c.ry) * f, y = c.y + (q.h + 3) * (1 - t ** 1.25), z = c.z + Z * (1 + t * .8) + Math.cos(c.ry) * f; L.push(px, py, pz, x, y, z); px = x; py = y; pz = z; } } const g = new THREE.BufferGeometry(); g.setAttribute('position', F32(L, 3)); this.E.push(g); }
    else if (q.k === 'drum') { this.put(new THREE.CylinderGeometry(q.r, q.r, q.h + base, 26), c.x, c.y + (q.h - base) / 2, c.z, 0, 30); for (let y = 4; y < q.h; y += 3.6) this.put(new THREE.CylinderGeometry(q.r + 1.1, q.r + 1.1, .3, 26), c.x, c.y + y, c.z, 0, 30); this.put(new THREE.ConeGeometry(q.r * .9, 5, 26), c.x, c.y + q.h + 2.5, c.z, 0, 30); }
    else if (q.k === 'wing') { const j = mod(Math.round(q.s / P.step), P.n), a = P.wl[j] + W.run(j, 1), b = P.wr[j] + W.run(j, -1); P.at(q.s, (a - b) / 2, o); const ry = Math.atan2(o.te, -o.tn); this.put(B(a + b + 50, 4, 18), o.e, o.u + 24, -o.n, ry); this.put(B(a + b + 58, .5, 22), o.e, o.u + 26.6, -o.n, ry); for (const [sd, l] of [[1, a], [-1, b]]) { const k = side(q.s, sd, 14); this.put(B(8, 29, 8), k.x, k.y + 8, k.z, k.ry); } }
    else if (q.k === 'wall') { const n = Math.max(2, Math.round(mod(q.s1 - q.s0, P.L) / 9)); for (let i = 0; i < n; i++) { const k = side(q.s0 + (i + .5) * 9, q.sd, 2.2); this.put(B(1.8, 9 + base, 9.4), k.x, k.y + (9 - base) / 2, k.z, k.ry, i % 3 ? 0 : 24); for (const u of [-3, 0, 3]) this.put(B(1.8, .9, 1.6), k.x + Math.sin(k.ry) * u, k.y + 9.4, k.z + Math.cos(k.ry) * u, k.ry, 0); if (i % 6 === 2) this.put(new THREE.CylinderGeometry(3.2, 3.6, 12 + base, 14), k.x, k.y + (12 - base) / 2, k.z, 0, 40); } }
    else if (q.k === 'stand') { const L = q.len || mod(q.s1 - q.s0, P.L), a = q.len ? q.s - L / 2 : q.s0, m = Math.round(L / 10), R = q.rows, dp = .8, up = .46, ps = [], ln = [], pt = (s, l, y) => { const k = side(s, q.sd, 1 + l); return [k.x, k.y + y, k.z]; }; let pv = null; for (let i = 0; i <= m; i++) { const s = a + i / m * L, row = []; row.push(pt(s, 0, -6), pt(s, 0, 1.6)); for (let r = 0; r < R; r++) row.push(pt(s, (r + 1) * dp, 1.6 + r * up), pt(s, (r + 1) * dp, 1.6 + (r + 1) * up)); row.push(pt(s, R * dp + .4, 2.8 + R * up), pt(s, R * dp + .6, -6)); if (pv) for (let r = 0; r < row.length - 1; r++) { ps.push(...pv[r], ...pv[r + 1], ...row[r], ...pv[r + 1], ...row[r + 1], ...row[r]); if (r === 1 || r === row.length - 3 || (r > 1 && r < row.length - 3 && r % 6 === 1)) ln.push(...pv[r], ...row[r]); } if (i === 0 || i === m) for (let r = 0; r < row.length - 1; r++) { ln.push(...row[r], ...row[r + 1]); if (r) ps.push(...row[0], ...row[r], ...row[r + 1]); } pv = row; } const g = new THREE.BufferGeometry(); g.setAttribute('position', F32(ps, 3)); g.computeVertexNormals(); this.V.push(g); const e = new THREE.BufferGeometry(); e.setAttribute('position', F32(ln, 3)); this.E.push(e); }
  }
  models() {
    if (!this.V.length) return; const W = this.W, u = { uHz: W.u.uHz, uFog: W.u.uFog, uReal: W.u.uReal, uVis: W.u.uVis, uHaze: W.u.uHaze }, m = new THREE.MeshStandardMaterial({ color: '#33373c', roughness: .72, metalness: .05, side: THREE.DoubleSide }); for (const g of this.V) for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; ${FLOOR}`).replace('#include <opaque_fragment>', 'outgoingLight=air(outgoingLight,vW);\n#include <opaque_fragment>'); };
    const M = new THREE.Mesh(mergeGeometries(this.V), m); M.castShadow = M.receiveShadow = true; const E = this.E.map(g => { for (const k in g.attributes) if (k !== 'position') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }), L = new THREE.LineSegments(mergeGeometries(E), flat(new THREE.LineBasicMaterial({ color: RIM, transparent: true, opacity: .75 }))); W.scene.add(M, L); (W.rims ||= []).push(L); (W.plain ||= []).push(m); (W.bigs ||= []).push(M); this.V = this.E = null;
  }
  box(L, w, h, d, s, lat, y, col, o = {}) { const P = this.W.P, q = {}; P.at(s, lat, q); const g = new THREE.BoxGeometry(w, h, d); if (o.rz) g.rotateZ(o.rz); g.rotateY(Math.atan2(q.te, -q.tn) + (o.ry || 0)); g.translate(q.e, q.u + y, -q.n); g.deleteAttribute('uv'); const c = C(col), k = g.attributes.position.count, a = new Float32Array(k * 3); for (let i = 0; i < k; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); }
  mesh(L, m) { if (!L.length) return; const M = new THREE.Mesh(mergeGeometries(L), m || (this.std ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }))); M.castShadow = M.receiveShadow = true; this.W.scene.add(M); (this.solid ||= []).push(M); return M; }

  // ---- a road tunnel with its lamps; on the side of the sea it opens between pillars
  tunnel(q) {
    const W = this.W, P = W.P, st = 3, n = Math.ceil(mod(q.s1 - q.s0, P.L) / st), H = 5.6, ps = [], A = [], I = [], lamp = [], sol = [], o = {}, half = (s, sd) => { const j = mod(Math.round(s / P.step), P.n); return (sd > 0 ? P.wl : P.wr)[j] + W.run(j, sd) + .5; }, pt = (s, l, y) => { P.at(s, l, o); return [o.e, o.u + y, -o.n]; };
    for (let i = 0; i <= n; i++) { const s = q.s0 + i * st, a = half(s, 1), b = half(s, -1), prof = [[-b, 0], [-b, H - .7], [-b + .8, H], [a - .8, H], [a, H - .7], [a, q.open ? 3.9 : 0]]; prof.forEach(([l, y], k) => { ps.push(...pt(s, l, y)); A.push(s, k, y, l); }); if (i < n) for (let k = 0; k < 5; k++) { const c = i * 6 + k, d = c + 6; I.push(c, c + 1, d, c + 1, d + 1, d); }
      if (i < n && i % 2 === 0) for (const l of [-b * .45, a * .45]) this.box(lamp, .32, .07, 2.3, s + 1.5, l, H - .06, '#fff'); if (q.open && i % 3 === 0) this.box(sol, .55, H, .55, s, a + .35, H / 2, '#55595e'); if (i < n) { this.box(sol, a + b + 9, 1.3, st + .25, s + st / 2, (a - b) / 2 - 1.5, H + .72, '#3a3e43'); } }
    if (q.open) for (let i = 0; i < n; i++) this.box(sol, .35, 1.1, st + .1, q.s0 + (i + .5) * st, half(q.s0 + i * st, 1) + .3, .55, '#4a4d51');
    for (const s of [q.s0 - .3, q.s1 + .3]) { const a = half(s, 1), b = half(s, -1); this.box(sol, a + b + 14, 2.8, .7, s, (a - b) / 2 - 2, H + 1.5, '#474b50'); this.box(sol, 5, H + 2, .7, s, -b - 2.6, H / 2 + .4, '#474b50'); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', F32(ps, 3)); g.setAttribute('q', F32(A, 4)); g.setIndex(I); g.computeVertexNormals();
    const m = W.surface('varying vec4 vQ;', ['attribute vec4 q;', 'vQ=q;'], '', `gi(vW.xz); float s=vQ.x, y=vQ.z; float n=vn(vec2(s*.35,y*1.7))*.6+vn(vec2(s*2.1,y*6.))*.4; vec3 c=vec3(.23,.225,.215)*(.72+.42*n); c*=1.-.5*(1.-smoothstep(.0,.04,abs(fract(s/6.)-.5)))*(1.-smoothstep(.2,1.4,fwidth(s))); float tl=step(y,3.1)*step(.6,y); c=mix(c,vec3(.34,.335,.32)*(.9+.12*n),tl*.8); c=mix(c,vec3(.55,.06,.05),tl*(1.-smoothstep(.0,.1,abs(y-3.02)-.05))); rgh=mix(.85,.42,tl); diffuseColor.rgb=c;`, 'outgoingLight=lampLight(outgoingLight,diffuseColor.rgb,vQ.x,1.); outgoingLight=air(outgoingLight,vW);', { key: 'tunnel', mat: { side: THREE.DoubleSide } }); const M = new THREE.Mesh(g, m); M.receiveShadow = M.castShadow = true; W.scene.add(M); (this.solid ||= []).push(M);
    this.mesh(sol); const L = new THREE.Mesh(mergeGeometries(lamp), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 4.7, 3.9) })); W.scene.add(L);
  }
  // ---- things that pass over the track: a deck between two walls, no more
  over(q) {
    const W = this.W, P = W.P, s = q.s, j = mod(Math.round(s / P.step), P.n), a = P.wl[j] + W.run(j, 1) + 1.2, b = P.wr[j] + W.run(j, -1) + 1.2, mid = (a - b) / 2, wd = a + b, L = [], C1 = '#4a4d51', C2 = '#5a5e63';
    if (q.k === 'foot') { const H = 6.4; this.box(L, wd + 6, .45, 4.2, s, mid, H, C2); for (const z of [-1, 1]) { this.box(L, wd + 6, 1.5, .1, s + z * 2.1, mid, H + .9, '#474d54'); this.box(L, wd + 6, .12, .16, s + z * 2.1, mid, H + 1.7, C2); } for (const l of [a + 1.4, -b - 1.4]) this.box(L, 1.0, H, 2.4, s, l, H / 2, C1); }
    else { const ry = q.k === 'bank' ? .32 : q.w > 20 ? 0 : .18, H = 6; this.box(L, wd + 14, 1.3, q.w, s, mid, H + .7, C1, { ry }); for (const z of [-1, 1]) this.box(L, wd + 14, .9, .3, s + z * (q.w / 2 - .2), mid, H + 1.8, C2, { ry }); for (const l of [a + 2.4, -b - 2.4]) this.box(L, 4.8, H, q.w - .6, s, l, H / 2, '#3c4044', { ry }); if (q.k === 'bank') this.box(L, wd - 1, .7, .1, s - 6.7, mid, H + .7, '#c9c7c0', { ry }); }
    this.mesh(L);
  }
  // how deep inside a tunnel a point of the track is: 0 outside, 1 inside. long: a real tunnel, not a short bridge
  inside(s) { s = mod(s, this.W.P.L); let k = 0, long = 0; for (const t of this.tun) { const a = mod(s - t.s0, this.W.P.L), len = mod(t.s1 - t.s0, this.W.P.L); if (a < len) { const e = Math.min(1, Math.min(a, len - a) / (t.long ? 14 : 5) + .15) * t.k; if (e > k) { k = e; long = t.long || 0; } } } return { k, long }; }
}
