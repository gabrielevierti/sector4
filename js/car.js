// Procedural cars, one per rule era. A single geometry per era: colours, carbon, decals and panel gaps live in the shader.
// Team and season liveries as fields of colour, without logos or sponsors.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { clamp, lerp, smooth, hash } from './util.js';

// material ids used by the shader
const K = { carbon: 0, body: 1, A: 2, B: 3, C: 4, rubber: 5, helm: 6, metal: 7, glass: 8, light: 9, screen: 10, fw: 11, rw: 12, ep: 13, halo: 14, suit: 15, tcam: 16 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Water on the bodywork, as two small pictures that repeat: beads that stay where they are, and drops that run with the tail they leave.
// Red and green hold the slope, blue how much water there is. Being pictures they fade cleanly with distance instead of sparkling
let WTX = null; export function waterTex() {
  if (WTX) return WTX; let q = 9; const R = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }, mk = (W, H, f) => { const A = new Float32Array(W * H * 3); const put = (cx, cy, rx, ry, k) => { const x0 = Math.floor(cx - rx) - 1, x1 = Math.ceil(cx + rx) + 1, y0 = Math.floor(cy - ry) - 1, y1 = Math.ceil(cy + ry) + 1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = (x + .5 - cx) / rx, v = (y + .5 - cy) / ry, r = Math.hypot(u, v); if (r > 1.12) continue; const o = (((y % H) + H) % H * W + ((x % W) + W) % W) * 3, m = clamp((1.10 - r) / .22, 0, 1) * k; if (m < A[o + 2]) continue; const s = Math.min(1, r) ** 1.5 * m; A[o] = r ? u / r * s : 0; A[o + 1] = r ? v / r * s : 0; A[o + 2] = m; } }; f(put, R, W, H); const D = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { D[i * 4] = 127.5 + A[i * 3] * 127; D[i * 4 + 1] = 127.5 + A[i * 3 + 1] * 127; D[i * 4 + 2] = A[i * 3 + 2] * 255; D[i * 4 + 3] = 255; } const t = new THREE.DataTexture(D, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const beads = mk(512, 512, (put, R, W) => { const L = []; for (let k = 0; k < 5200 && L.length < 620; k++) { const r = 1.5 + 8.5 * R() ** 3.2, x = R() * W, y = R() * W; if (L.some(p => { const dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); return Math.hypot(Math.min(dx, W - dx), Math.min(dy, W - dy)) < (p[2] + r) * 1.15; })) continue; L.push([x, y, r]); const e = 1 + .22 * (R() - .5); put(x, y, r * e, r / e, 1); if (r > 5 && R() < .5) put(x + r * .55 * (R() - .5), y + r * .7, r * .72, r * .72, 1); } });
  const runs = mk(256, 1024, (put, R, W, H) => { for (let c = 0; c < 8; c++) { const n = 1 + (R() < .55); for (let k = 0; k < n; k++) { const x = (c + .32 + .36 * R()) * 32, y0 = (k / n + R() * .3) * H, r = 3.4 + 3.2 * R(), l = 90 + 260 * R(), w = 3 * R(); let y = 0; while (y < l) { const u = y / l, a = r * (.62 - .42 * u) * (.75 + .5 * R()); if (R() < .45 + .5 * (1 - u)) put(x + Math.sin(y * .035 + w) * 2.2 * u, y0 - r - y, a, a * (1.5 + 2.4 * R()), .85 - .35 * u); y += a * (1.4 + 3.2 * u * R()); } put(x, y0, r, r * 1.35, 1); } } });
  return WTX = { beads, runs };
}
export const WATER = `uniform float uWr,uFlo,uWtm; uniform sampler2D uBe,uRu;
      vec3 wsum(vec3 a, vec3 b){ return b.z>a.z?b:a; }
      float wh1(float x){ return fract(sin(x*78.233+4.1)*43758.5453); }
      // q: across, along (metres, towards the tail). The air pulls each file of drops in jerks: it holds, then it lets go
      vec3 water(vec2 q){ vec3 b=texture2D(uBe,q*vec2(3.1,3.1)).rgb, b2=texture2D(uBe,q.yx*4.9+.37).rgb; b.xy=(b.xy-.5)*2.; b2.xy=(b2.yx-.5)*2.; b2*=.8; vec3 o=wsum(b,b2)*smoothstep(.0,.35,uWr);
        for(int i=0;i<2;i++){ float g=i==0?3.9:6.1, sp=i==0?1.:1.5; vec2 u=vec2(q.x*g+float(i)*.41,0.); float c=floor(u.x*8.), h=wh1(mod(c,64.)+float(i)*70.), w=uFlo*sp*4.5+h*7., fs=(floor(w)+smoothstep(.5,1.,fract(w))-h*7.)/4.5; vec2 uv=vec2(u.x,(q.y-fs)*1.125+h), dx=dFdx(q), dy=dFdy(q); vec3 r=textureGrad(uRu,uv,vec2(dx.x*g,dx.y*1.125),vec2(dy.x*g,dy.y*1.125)).rgb; r.xy=(r.xy-.5)*2.; o=wsum(o,r*uWr); } return o; }
      `;

export const DIM = {
  2018: { f: 1.83, r: -1.83, wf: .305, wr: .405, rad: .335, rim: .178, half: 1.0 },
  2019: { f: 1.83, r: -1.83, wf: .305, wr: .405, rad: .335, rim: .178, half: 1.0 },
  2022: { f: 1.80, r: -1.80, wf: .305, wr: .405, rad: .360, rim: .240, half: 1.0 },
  2026: { f: 1.70, r: -1.70, wf: .280, wr: .375, rad: .3525, rim: .240, half: .95 }
};

// ------------------------------------------------------------------ geometry building blocks
function finish(P, I, id, ao) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  let vol = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  if (vol < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); }
  g.computeVertexNormals(); return tag(g, id, ao);
}
function tag(g, id, ao = 1) { const n = g.attributes.position.count, a = new Float32Array(n * 2), p = g.attributes.position; for (let i = 0; i < n; i++) { a[i * 2] = id; a[i * 2 + 1] = ao * lerp(.5, 1, smooth(.03, .42, p.getY(i))); } g.setAttribute('aP', new THREE.BufferAttribute(a, 2)); g.deleteAttribute('uv'); if (!g.index) { const I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); } return g; }
const hard = g => { const q = g.toNonIndexed(); q.computeVertexNormals(); const n = q.attributes.position.count, I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; q.setIndex(new THREE.BufferAttribute(I, 1)); return q; };
function skin(R, id, { caps = [1, 1], ao, closed = true } = {}) {
  const m = R[0].length, P = [], I = []; for (const r of R) for (const p of r) P.push(p.x, p.y, p.z);
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < (closed ? m : m - 1); j++) { const a = i * m + j, b = i * m + (j + 1) % m; I.push(a, a + m, b, b, a + m, b + m); }
  if (closed) [0, R.length - 1].forEach((e, k) => { if (!caps[k]) return; const o = e * m; for (let j = 1; j < m - 1; j++) k ? I.push(o, o + j, o + j + 1) : I.push(o, o + j + 1, o + j); }); return finish(P, I, id, ao);
}
// section: z, w half width, b bottom, t top, m height of the widest point, nt/nb roundness above/below, x centre
const herm = (a, b, c, d, u) => { const m1 = (c - a) / 2, m2 = (d - b) / 2, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * c + (u3 - u2) * m2; };
function rings(S, m, sub) {
  const Z = S.map(s => ({ nt: 2.4, nb: 2.6, x: 0, m: (s.b + s.t) / 2, ...s })), O = [], ks = ['w', 'b', 't', 'm', 'nt', 'nb', 'x'], at = (i, u) => { const p = q => Z[clamp(q, 0, Z.length - 1)], o = { z: lerp(p(i).z, p(i + 1).z, u) }; for (const k of ks) { const b = p(i)[k], c = p(i + 1)[k]; o[k] = clamp(herm(p(i - 1)[k], b, c, p(i + 2)[k], u), Math.min(b, c) - .012, Math.max(b, c) + .012); } return o; };
  for (let i = 0; i < Z.length - 1; i++) for (let k = 0; k < sub; k++) O.push(at(i, k / sub)); O.push(at(Z.length - 2, 1));
  return O.map(s => { const r = []; for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2 + 1e-4, c = Math.cos(a), q = Math.sin(a), e = 2 / (q > 0 ? s.nt : s.nb); r.push(V(s.x + s.w * Math.sign(c) * Math.abs(c) ** e, s.m + (q > 0 ? s.t - s.m : s.m - s.b) * Math.sign(q) * Math.abs(q) ** e, s.z)); } return r; });
}
const loft = (S, m, sub, id, o) => skin(rings(S, m, sub), id, o);
// hollow body: shell open at the front with a dark cavity
function duct(S, m, sub, id, inset, depth) { const R = rings(S, m, sub), f = R[0], c = f.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / f.length), k = (p, s, dz) => V(c.x + (p.x - c.x) * s, c.y + (p.y - c.y) * s, p.z + dz), lip = f.map(p => k(p, 1 - inset * .4, .012)), a = f.map(p => k(p, 1 - inset, 0)), b = f.map(p => k(p, .82 - inset, -depth)); return [skin([lip, ...R], id, { caps: [0, 1] }), skin([lip, a, b], K.rubber, { caps: [0, 1], ao: .35 })]; }
// wing along a path in the xy plane: f(u) -> {x, y, z, c chord, a incidence, t thickness}
const PROF = [[0, 0], [.03, .55], [.12, .95], [.3, 1], [.55, .74], [.8, .34], [1, .03], [.8, .06], [.55, .02], [.3, -.22], [.12, -.4], [.03, -.3]];
function wing(n, f, id, flat) {
  const R = []; for (let i = 0; i <= n; i++) { const u = i / n, s = f(u), a = f(Math.max(0, u - .004)), b = f(Math.min(1, u + .004)), tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = flat ? 0 : -ty / l, ny = flat ? 1 : tx / l, c = Math.cos(s.a), q = Math.sin(s.a), t = s.t ?? .014, cam = (s.k ?? .05); R.push(PROF.map(([p, h]) => { const up = p * s.c * q + (h * t - cam * s.c * 4 * p * (1 - p)) * c, bk = p * s.c * c - h * t * q; return V(s.x + nx * up, s.y + ny * up, s.z - bk); })); } return skin(R, id);
}
function plate(pts, x, th, id, bend) { const f = d => pts.map(([z, y]) => V(x + d + (bend ? bend(z, y) : 0), y, z)); const P = [], I = [], a = f(-th / 2), b = f(th / 2), n = pts.length, tri = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []); for (const p of [...a, ...b]) P.push(p.x, p.y, p.z); for (const [i, j, k] of tri) { I.push(i, j, k, n + i, n + k, n + j); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, n + i, j, j, n + i, n + j); } return tag(hard(finish(P, I, id)), id); }
// curved sheet: grid between leading and trailing edge (deflectors, endplates)
function sheet(rows, th, id) { const n = rows[0].length, front = rows, R = []; for (const r of front) { const o = []; for (const p of r) o.push(V(...p)); for (let i = r.length - 1; i >= 0; i--) o.push(V(r[i][0] + th, r[i][1], r[i][2])); R.push(o); } return skin(R, id); }
function slab(o, y0, y1, id) { const sh = o.map(([x, z]) => new THREE.Vector2(x, z)), tri = THREE.ShapeUtils.triangulateShape(sh, []), n = o.length, P = [], I = []; for (const y of [y0, y1]) for (const [x, z] of o) P.push(x, y, z); for (const [a, b, c] of tri) I.push(a, b, c, n + a, n + c, n + b); for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + i, j, n + j, n + i); } return tag(hard(finish(P, I, id)), id); }
function arm(a, b, w, h, id = K.carbon) { const R = [a, b].map((p, q) => { const o = []; for (let i = 0; i < 10; i++) { const t = i / 10 * 6.2832; o.push(V(p.x, p.y + Math.sin(t) * h, p.z + Math.cos(t) * w * (Math.cos(t) < 0 ? 1.25 : .75))); } return o; }); return skin(R, id); }
function tube(pts, r, seg, rad, id, sq = 1) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad); if (sq !== 1) { const p = g.attributes.position, c = new THREE.CatmullRomCurve3(pts); for (let i = 0; i <= seg; i++) { const q = c.getPointAt(i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setY(k, q.y + (p.getY(k) - q.y) * sq); } } g.computeVertexNormals(); } return tag(g, id); }
const cyl = (r0, r1, h, s, id, m) => tag(new THREE.CylinderGeometry(r0, r1, h, s).applyMatrix4(m), id);
const box = (w, h, d, x, y, z, id, rx = 0) => tag(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), id);
const mir = g => { const h = g.clone(), p = h.attributes.position, n = h.attributes.normal, I = h.index.array.slice(); for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } h.setIndex(new THREE.BufferAttribute(I, 1)); return h; };
const Mx = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));

export function buildCar(era, lod) {
  const D = DIM[era], hi = lod > 0, m = hi ? 40 : 10, sub = hi ? 8 : 1, F = D.f, R = D.r, old = era < 2022, G = [], add = (...g) => G.push(...g), two = (...g) => { for (const q of g) G.push(q, mir(q)); };
  const nar = era === 2026 ? .93 : 1;
  // ---- chassis: nose, tub, open cockpit
  const nose = era === 2018 ? [{ z: F + 1.0, w: .06, b: .185, t: .30, nt: 2.2 }, { z: F + .93, w: .085, b: .18, t: .325 }, { z: F + .70, w: .115, b: .22, t: .40, nt: 2.6 }, { z: F + .42, w: .165, b: .27, t: .50, nt: 3 }, { z: F, w: .20, b: .32, t: .585, nt: 3.2 }]
    : era === 2019 ? [{ z: F + .98, w: .085, b: .175, t: .28, nt: 2.4 }, { z: F + .90, w: .115, b: .17, t: .315 }, { z: F + .66, w: .135, b: .215, t: .405, nt: 2.6 }, { z: F + .38, w: .165, b: .265, t: .505, nt: 3 }, { z: F, w: .20, b: .31, t: .585, nt: 3.2 }]
      : era === 2022 ? [{ z: F + 1.06, w: .075, b: .205, t: .265, nt: 2.2 }, { z: F + .98, w: .115, b: .195, t: .295 }, { z: F + .74, w: .14, b: .215, t: .375, nt: 2.5 }, { z: F + .42, w: .17, b: .255, t: .48, nt: 2.7 }, { z: F, w: .205, b: .29, t: .575, nt: 3 }]
        : [{ z: F + 1.0, w: .07, b: .175, t: .24, nt: 2.2 }, { z: F + .92, w: .105, b: .165, t: .275 }, { z: F + .70, w: .13, b: .195, t: .355, nt: 2.5 }, { z: F + .40, w: .16, b: .235, t: .465, nt: 2.7 }, { z: F, w: .195, b: .275, t: .56, nt: 3 }];
  add(loft([...nose, { z: 1.12, w: .255, b: .25, t: .625, nt: 3.2, nb: 3 }, { z: .72, w: .31 * nar, b: .19, t: .668, nt: 3.6, nb: 3.2 }, { z: .46, w: .345 * nar, b: .14, t: .672, nt: 3.8, nb: 3.6 }, { z: .34, w: .355 * nar, b: .12, t: .60, nt: 5, nb: 3.8 }, { z: -.05, w: .37 * nar, b: .09, t: .585, nt: 6, nb: 4 }, { z: -.42, w: .37 * nar, b: .08, t: .60, nt: 5, nb: 4 }, { z: -.62, w: .36 * nar, b: .08, t: .66, nt: 3.4, nb: 3.6 }, { z: -.95, w: .32 * nar, b: .08, t: .555, nt: 2.6, nb: 3.2 }, { z: -1.25, w: .25 * nar, b: .085, t: .43, nt: 2.2, nb: 3 }, { z: -1.6, w: .12, b: .09, t: .28, nt: 2, nb: 2.6 }], m, sub, K.body));
  // cockpit rim and headrest
  two(loft([{ z: .50, w: .045, b: .60, t: .672, x: .19, nt: 2.4 }, { z: .34, w: .055, b: .56, t: .69, x: .262 * nar, nt: 2.6 }, { z: .05, w: .062, b: .54, t: .705, x: .285 * nar, nt: 2.6 }, { z: -.22, w: .075, b: .54, t: .765, x: .262 * nar, nt: 2.4 }, { z: -.50, w: .095, b: .54, t: .805, x: .195, nt: 2.3 }, { z: -.80, w: .085, b: .50, t: .765, x: .165, nt: 2.2 }, { z: -1.10, w: .06, b: .42, t: .655, x: .115, nt: 2 }, { z: -1.45, w: .02, b: .36, t: .46, x: .05, nt: 2 }], hi ? 20 : 6, hi ? 6 : 1, K.body));
  add(loft([{ z: -.27, w: .20, b: .56, t: .70, nt: 4 }, { z: -.50, w: .20, b: .56, t: .80, nt: 3 }], hi ? 20 : 6, hi ? 4 : 1, K.rubber)); add(box(.50 * nar, .02, .74, 0, .585, -.04, K.rubber));
  // ---- engine cover, airbox, fin
  const ab = [{ z: -.40, w: .118, b: .735, t: .955, nt: 2.4, nb: 2.2 }, { z: -.52, w: .142, b: .62, t: .975, nt: 2.3, nb: 2.4 }, { z: -.78, w: .175 * nar, b: .32, t: .95, m: .50, nt: 1.7, nb: 2.6 }, { z: -1.15, w: .232 * nar, b: .18, t: .862, m: .40, nt: 1.42, nb: 2.6 }, { z: -1.55, w: .195 * nar, b: .18, t: .715, m: .36, nt: 1.45, nb: 2.5 }, { z: R - .08, w: .125 * nar, b: .22, t: .565, m: .36, nt: 1.7, nb: 2.3 }, { z: R - .40, w: .078, b: .28, t: .47, nt: 2.2 }, { z: R - .52, w: .055, b: .31, t: .44, nt: 2.2 }];
  if (hi) add(...duct(ab, m, sub, K.body, .17, .30)); else add(loft(ab, m, sub, K.body));
  if (hi) { add(box(.012, .17, .16, 0, .85, -.47, K.carbon)); add(loft([{ z: -.36, w: .055, b: .975, t: 1.045, nt: 2.6 }, { z: -.44, w: .062, b: .97, t: 1.055, nt: 2.6 }, { z: -.62, w: .03, b: .96, t: 1.01, nt: 2.2 }], 18, 4, K.tcam)); }
  add(plate(old ? [[-.80, .93], [-1.0, .985], [R - .20, .93], [R - .26, .55], [-1.35, .74]] : [[-.86, .93], [-1.08, .965], [R - .16, .83], [R - .24, .52], [-1.35, .74]], 0, .009, K.body));
  // ---- sidepods with hollow inlets
  const sp = old ? [{ z: .40, w: .165, b: .40, t: .60, x: .515, nt: 5.5, nb: 4.5 }, { z: .30, w: .20, b: .35, t: .615, x: .53, nt: 4.8, nb: 3 }, { z: 0, w: .242, b: .20, t: .608, m: .47, x: .53, nt: 4, nb: 1.7 }, { z: -.45, w: .245, b: .10, t: .55, m: .42, x: .495, nt: 3.2, nb: 1.6 }, { z: -.95, w: .20, b: .08, t: .41, m: .28, x: .40, nt: 2.6, nb: 1.8 }, { z: -1.45, w: .125, b: .085, t: .30, x: .30, nt: 2.2 }, { z: R + .05, w: .05, b: .095, t: .20, x: .23 }]
    : era === 2022 ? [{ z: .54, w: .195, b: .495, t: .608, x: .525, nt: 5.5, nb: 4 }, { z: .43, w: .235, b: .44, t: .628, x: .545, nt: 5, nb: 2.6 }, { z: .08, w: .28, b: .27, t: .618, m: .535, x: .55, nt: 4.4, nb: 1.35 }, { z: -.45, w: .295, b: .13, t: .54, m: .445, x: .535, nt: 3.8, nb: 1.3 }, { z: -.95, w: .265, b: .085, t: .395, m: .28, x: .475, nt: 3, nb: 1.7 }, { z: -1.40, w: .18, b: .085, t: .255, x: .385, nt: 2.5 }, { z: R + .02, w: .075, b: .095, t: .20, x: .31 }]
      : [{ z: .46, w: .16, b: .45, t: .595, x: .48, nt: 5.2, nb: 4 }, { z: .35, w: .20, b: .39, t: .612, x: .50, nt: 4.8, nb: 2.6 }, { z: 0, w: .238, b: .24, t: .60, m: .51, x: .505, nt: 4.2, nb: 1.4 }, { z: -.45, w: .242, b: .12, t: .515, m: .41, x: .475, nt: 3.6, nb: 1.35 }, { z: -.92, w: .20, b: .08, t: .37, m: .25, x: .40, nt: 2.9, nb: 1.7 }, { z: -1.35, w: .13, b: .08, t: .265, x: .32, nt: 2.1 }, { z: R + .02, w: .055, b: .09, t: .19, x: .255 }];
  two(...(hi ? duct(sp, 34, sub, K.body, .13, .34) : [loft(sp, m, sub, K.body)]));
  if (hi) two(tube([V(.36 * nar, .635, .30), V(.52, .66, .37), V(.70 * nar, .60, .36)], .013, 14, 8, K.carbon));                   // side impact bar
  // ---- floor, fences, diffuser
  const fw = era === 2026 ? .755 : .80, fl = old ? [[.22, 1.12], [.36, 1.0], [.46, .62], [fw - .04, .46], [fw, .34], [fw, -1.05], [fw - .10, -1.30], [.54, -1.42], [.50, R + .08], [.50, R - .30]] : [[.24, 1.12], [.46, .98], [fw - .06, .78], [fw, .55], [fw, -.95], [fw - .035, -1.2], [.60, -1.38], [.525, R + .05], [.525, R - .36]];
  add(slab([...fl, ...fl.slice().reverse().map(([x, z]) => [-x, z])], .045, .072, K.carbon)); add(box(.30, .018, 3.0, 0, .034, -.2, K.rubber));
  const df = [[R + .22, .075], [R - .05, .12], [R - .30, .215], [R - .56, .335]]; for (let i = 0; i < 3; i++) add(skin([[V(-.52, df[i][1], df[i][0]), V(.52, df[i][1], df[i][0]), V(.52, df[i][1] - .012, df[i][0]), V(-.52, df[i][1] - .012, df[i][0])], [V(-.52, df[i + 1][1], df[i + 1][0]), V(.52, df[i + 1][1], df[i + 1][0]), V(.52, df[i + 1][1] - .012, df[i + 1][0]), V(-.52, df[i + 1][1] - .012, df[i + 1][0])]], K.carbon));
  for (const x of hi ? [.13, .26, .39, .52] : [.52]) two(plate([[R + .10, .06], [R - .46, .10], [R - .55, .325], [R - .28, .205]], x, .009, K.carbon));
  if (!old && hi) { for (const [x, z, h, o] of [[.34, 1.06, .20, .02], [.44, 1.02, .22, .05], [.55, .95, .23, .08], [.66, .85, .20, .10]]) two(sheet([0, .33, .66, 1].map(u => [[x + o * u * u, .06, z - u * .34], [x + o * u * u * 1.4, .06 + h * .6, z - .03 - u * .34], [x + o * u * u * 1.6, .06 + h * (1 - .35 * u), z - .06 - u * .34]]), .008, K.carbon)); two(wing(14, u => ({ x: fw + .012, y: .115 + .012 * Math.sin(u * 3.1), z: lerp(.42, -.95, u), c: .05, a: .2, t: .008 }), K.carbon, true)); }
  if (old && hi) { for (const [x, z, h, o] of [[.40, 1.02, .34, .05], [.49, .95, .40, .07], [.58, .86, .43, .09], [.67, .76, .40, .10]]) two(sheet([0, .5, 1].map(u => [[x + o * u, .06, z - u * .20], [x + o * u * 1.3, .06 + h * .55, z - .05 - u * .20], [x + o * u * .8, .06 + h, z - .10 - u * .20]]), .008, K.carbon)); two(plate([[.62, .10], [.40, .10], [.36, .52], [.52, .58]], .775, .01, K.carbon, (z, y) => -.06 * smooth(.3, .58, y))); two(tube([V(.42, .46, .74), V(.60, .50, .68), V(.74, .44, .60)], .012, 10, 6, K.carbon)); }
  if (era === 2026) { two(sheet([0, .5, 1].map(u => [[.60 + .05 * u, .07, 1.02 - u * .32], [.645 + .05 * u, .24, 1.0 - u * .32], [.62 + .07 * u, .40, .95 - u * .30]]), .009, K.carbon)); two(plate([[.98, .20], [.66, .20], [.64, .225], [.96, .225]], .66, .10, K.carbon)); }
  // ---- front wing
  const hf = era === 2026 ? .90 : D.half - .02, z0 = F + (era === 2022 ? 1.10 : 1.05), nel = old ? 5 : era === 2022 ? 4 : 3, frontFlap = [], swp = q => (old ? .10 : .20) * q ** 1.7;
  for (let e = 0; e < nel; e++) {
    const g = e / (nel - 1), act = era === 2026 && e > 0, ob = [];
    const f = u => { const x = lerp(-hf, hf, u), q = Math.abs(x) / hf, k = old ? smooth(.13, .30, q) : smooth(.08, .42, q), roll = era === 2022 ? smooth(.90, 1, q) : 0; const y = old ? .072 + e * .036 * k + (e ? .012 : 0) + .012 * (1 - k) * g : .088 + (e ? .035 + e * .040 : 0) * lerp(.55, 1, k) + .045 * smooth(.3, .8, q) * (1 - .4 * g) + (era === 2022 ? .16 * roll * roll : 0) - .015 * (1 - q); const z = z0 - swp(q) - e * (old ? .092 : .112) * lerp(.85, 1, k) - (e ? .13 : 0); return { x, y, z, c: e === 0 ? (old ? .20 : .24) : lerp(.10, old ? .115 : .15, k) * (1 - .1 * g), a: (e === 0 ? .06 : .16 + .20 * g) * lerp(.3, 1, k), t: e ? .011 : .02, k: e ? .055 : .035 }; };
    const w = wing(hi ? 44 : 10, f, e === 0 ? K.carbon : e === nel - 1 ? K.fw : e % 2 ? K.fw : K.A, era !== 2022); (act ? frontFlap : G).push(w);
  }
  if (era === 2022) two(sheet([0, .35, .7, 1].map(u => [[hf + .005, .07, z0 - .16 - u * .52], [hf + .012, .18, z0 - .19 - u * .50], [hf - .015, .27 + .03 * u, z0 - .23 - u * .46], [hf - .075, .315 + .04 * u, z0 - .27 - u * .42]]), .010, K.ep)); else two(sheet([0, .35, .7, 1].map(u => [[hf, .055, z0 - .10 - u * .56], [hf + (old ? .012 : .004), .16, z0 - .14 - u * .53], [hf + (old ? .03 * u : 0), .235 + .055 * u, z0 - .20 - u * .47]]), .010, K.ep));
  two(box(old ? .10 : .13, .008, .50, hf - (old ? .03 : .045), .056, z0 - .40, K.carbon)); if (era === 2026 && hi) two(wing(4, u => ({ x: hf + .01 + .05 * u, y: .15 + .02 * u, z: z0 - .30, c: .22, a: .1, t: .007 }), K.carbon, true));
  if (era === 2018 && hi) two(wing(10, u => ({ x: lerp(.62, .97, u), y: .235 + .03 * u, z: z0 - .20 - .06 * u, c: .13, a: .34, t: .008 }), K.fw, true));
  if (hi) for (const s of era === 2022 ? [] : [.09]) two(plate([[z0 - .12, .10], [z0 - .36, .10], [F + .62, .25], [F + .84, .245]], s, .013, K.body));
  // ---- rear wing
  const zr = R - .26, top = { 2018: .865, 2019: .905, 2022: .905, 2026: .855 }[era], hw = { 2018: .475, 2019: .525, 2022: .485, 2026: .50 }[era];
  if (era === 2022) {
    // rolled-edge wing: one profile that curves down into the endplates
    const path = u => { const s = (u - .5) * 2, q = Math.abs(s), sg = Math.sign(s) || 1, L = [[0, .835], [.30, .85], [.40, .862], [.455, .845], [.482, .79], [.487, .70], [.480, .58], [.455, .46], [.42, .38]], p = q * (L.length - 1), i = Math.min(L.length - 2, p | 0), t = p - i, g = k => L[clamp(k, 0, L.length - 1)]; return [sg * herm(i ? g(i - 1)[0] : -g(1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0], t), herm(i ? g(i - 1)[1] : g(1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1], t), q]; };
    add(wing(hi ? 72 : 18, u => { const [x, y, q] = path(u), v = smooth(.36, .58, q); return { x, y: y - .02 * (1 - v), z: zr + .06 + .05 * v, c: lerp(.33, .42, v) * lerp(1, .72, smooth(.75, 1, q)), a: lerp(.20, .0, v), t: lerp(.02, .012, v), k: lerp(.07, .0, v) }; }, K.ep));
  } else {
    add(wing(hi ? 24 : 4, u => { const x = lerp(-hw, hw, u), q = Math.abs(x) / hw, d = era === 2026 ? 0 : .03 * smooth(.35, .75, q); return { x, y: top - .20 + d, z: zr + .07, c: era === 2026 ? .24 : .30, a: .22, t: .02, k: .085 }; }, K.carbon, true));
    if (era === 2026) add(wing(hi ? 18 : 4, u => ({ x: lerp(-hw, hw, u), y: top - .145, z: zr - .165, c: .13, a: .50, t: .012, k: .06 }), K.carbon, true));
    const ep = old ? [[zr + .10, top + .005], [zr - .36, top + .005], [zr - .37, top - .26], [zr - .29, top - .34], [zr - .31, .42], [zr - .06, .30], [zr + .03, .44], [zr + .09, top - .30]] : [[zr + .12, top + .01], [zr - .36, top + .01], [zr - .38, top - .22], [zr - .26, top - .36], [zr - .02, top - .36], [zr + .10, top - .24]];
    two(plate(ep, hw, .012, K.ep)); if (hi && old) for (let i = 0; i < 4; i++) two(box(.016, .008, .16, hw + .002, top - .05 - i * .028, zr - .02, K.rubber));
  }
  if (era !== 2026) { add(wing(hi ? 14 : 3, u => { const x = lerp(-.46, .46, u); return { x, y: .355 + (era === 2022 ? .20 * x * x : 0), z: zr + .14, c: .17, a: .30, t: .012, k: .06 }; }, K.carbon, true)); if (era === 2022) add(wing(hi ? 14 : 3, u => { const x = lerp(-.44, .44, u); return { x, y: .425 + .20 * x * x, z: zr - .01, c: .14, a: .52, t: .01, k: .06 }; }, K.carbon, true)); }
  // swan-neck pylon
  for (const x of old ? [-.07, .07] : [0]) add(tube([V(x, .40, R - .30), V(x, .66, R - .42), V(x, top + .035, R - .37), V(x, top + .02, R - .25), V(x, top - .13, R - .235)], .017, hi ? 24 : 6, hi ? 8 : 4, K.carbon));
  if (old && hi) add(wing(8, u => ({ x: lerp(-.30, .30, u), y: .915 - (era === 2018 ? 0 : .02), z: R - .06, c: .07, a: .25, t: .008 }), K.carbon, true));
  const lights = [box(.075, .135, .02, 0, .36, R - .86, K.light)]; if (era >= 2019 && hi) lights.push(...[1, -1].map(s => box(.010, .22, .012, s * (era === 2022 ? .475 : hw + .004), top - .22, zr - (era === 2022 ? .355 : .372), K.light))); add(...lights);
  // ---- rear end: crash structure, exhaust, gearbox
  add(loft([{ z: R - .20, w: .095, b: .20, t: .42 }, { z: R - .55, w: .07, b: .26, t: .42, nt: 3 }, { z: R - .85, w: .048, b: .29, t: .43, nt: 4, nb: 4 }], hi ? 20 : 6, hi ? 3 : 1, K.carbon));
  if (hi) { add(cyl(.058, .058, .22, 24, K.metal, Mx(0, .485, R - .52, Math.PI / 2 + .06))); add(cyl(.05, .05, .01, 20, K.rubber, Mx(0, .485 + .007, R - .633, Math.PI / 2))); two(cyl(.02, .02, .16, 12, K.metal, Mx(.085, .47, R - .50, Math.PI / 2))); }
  // ---- halo
  const hy = era === 2026 ? -.01 : 0, H = [V(.205, .73, -.52), V(.275, .82, -.42), V(.302, .895, -.22), V(.305, .925, 0), V(.27, .94, .22), V(.175, .95, .40), V(.06, .952, .485), V(0, .952, .495)]; const hp = [...H, ...H.slice(0, -1).reverse().map(p => V(-p.x, p.y, p.z))].map(p => V(p.x, p.y + hy, p.z));
  add(tube(hp, .028, hi ? 90 : 18, hi ? 12 : 5, K.halo, .82)); add(loft([{ z: 0, w: .017, b: -.045, t: .040 }, { z: -.10, w: .0135, b: -.050, t: .045 }, { z: -.4, w: .020, b: -.060, t: .055 }], hi ? 16 : 6, 1, K.halo).applyMatrix4(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, .62, .78), V(0, .78, -.62)).setPosition(0, .952 + hy, .50)).applyMatrix4(new THREE.Matrix4()));
  if (hi) add(wing(26, u => { const a = lerp(-1.05, 1.05, u); return { x: Math.sin(a) * .27, y: .988 + hy, z: .10 + Math.cos(a) * .40, c: .035, a: .5, t: .006 }; }, K.carbon, true));
  // ---- mirrors, antennas, nose cameras
  two(loft([{ z: .60, w: .055, b: .715, t: .765, x: .565, nt: 3 }, { z: .545, w: .098, b: .70, t: .782, x: .565, nt: 3.4, nb: 3.4 }, { z: .505, w: .10, b: .70, t: .783, x: .565, nt: 4, nb: 4 }], hi ? 20 : 6, hi ? 3 : 1, K.C)); two(box(.165, .058, .004, .565, .742, .503, K.glass)); if (hi) { two(arm(V(.31, .665, .52), V(.48, .725, .545), .022, .005)); two(arm(V(.60, .63, .42), V(.60, .70, .52), .018, .005)); add(cyl(.004, .004, .14, 6, K.carbon, Mx(0, .68, 1.0))); two(cyl(.004, .003, .11, 6, K.metal, Mx(.05, .60, F - .10, -.5))); two(loft([{ z: F + .34, w: .028, b: .455, t: .505, x: .215 }, { z: F + .20, w: .034, b: .45, t: .51, x: .235 }, { z: F + .10, w: .016, b: .47, t: .49, x: .235 }], 14, 3, K.carbon)); }
  // ---- cockpit: moulded seat, belts and steering wheel. Nobody in it: only the cars
  add(loft([{ z: .16, w: .185, b: .40, t: .455, nt: 3 }, { z: -.12, w: .20, b: .40, t: .47, nt: 3 }, { z: -.24, w: .205, b: .40, t: .60, nt: 3 }, { z: -.335, w: .195, b: .42, t: .735, nt: 3 }], hi ? 22 : 8, hi ? 4 : 1, K.rubber));
  if (hi) {
    two(tube([V(.085, .745, -.325), V(.092, .655, -.262), V(.085, .545, -.185), V(.045, .485, -.07)], .021, 16, 6, K.carbon, .35)); add(tag(new THREE.CylinderGeometry(.034, .034, .02, 18).applyMatrix4(Mx(0, .487, -.055, .3)), K.metal));
    const sw = Mx(0, .660, .325, .34), q = (g, id) => add(tag(g.applyMatrix4(sw), id)); q(new THREE.BoxGeometry(.20, .105, .022), K.carbon); two(tag(new THREE.CapsuleGeometry(.018, .085, 4, 10).rotateZ(-.12).translate(.122, .0, .0).applyMatrix4(sw), K.rubber)); q(new THREE.BoxGeometry(.095, .05, .004).translate(0, .014, -.0135), K.screen);
    add(loft([{ z: .47, w: .20, b: .655, t: .695, nt: 3 }, { z: .40, w: .205, b: .655, t: .715, nt: 3 }], 18, 2, K.glass));
  }
  // ---- suspension and brake ducts
  if (hi) {
    const hx = D.half - D.wf - .005, rx = D.half - D.wr - .005, y0 = D.rad, bx = .185;
    for (const [z1, y1, z2, y2, w, h] of [[F + .24, .50, F + .03, y0 + .135, .032, .008], [F - .30, .52, F - .03, y0 + .13, .032, .008], [F + .26, .30, F + .04, y0 - .145, .036, .009], [F - .30, .30, F - .04, y0 - .145, .036, .009], [F + .12, .335, F + .13, y0 - .02, .022, .007], [F - .04, old ? .58 : .55, F - .02, y0 - .10, .022, .009]]) two(arm(V(bx, y1, z1), V(hx, y2, z2), w, h, K.carbon + .2));
    for (const [z1, y1, z2, y2, w, h] of [[R + .46, .44, R + .04, y0 + .13, .034, .009], [R - .16, .46, R - .04, y0 + .13, .034, .009], [R + .44, .20, R + .05, y0 - .15, .040, .010], [R - .18, .22, R - .05, y0 - .15, .036, .010], [R - .05, .36, R - .10, y0 - .02, .020, .007], [R + .10, .52, R + .02, y0 - .10, .024, .010]]) two(arm(V(.13, y1, z1), V(rx, y2, z2), w, h, K.carbon + .3)); two(cyl(.026, .026, rx - .12, 14, K.metal + .3, Mx((rx + .12) / 2, y0 - .005, R, 0, 0, Math.PI / 2)));
    for (const [x, z, w, q] of [[hx, F, D.wf, .2], [rx, R, D.wr, .3]]) { two(cyl(D.rim * .90, D.rim * .90, .11, 32, K.carbon + q, Mx(x + .015, y0, z, 0, 0, Math.PI / 2))); two(sheet([0, .5, 1].map(u => [[x - .055 - .03 * u, y0 - .16, z + .16 - u * .15], [x - .07 - .03 * u, y0, z + .19 - u * .15], [x - .055 - .03 * u, y0 + .17, z + .15 - u * .15]]), .008, K.carbon + q)); }
    if (era === 2022) two(wing(10, u => ({ x: hx - .06 + u * .20, y: D.rad * 2 + .035 - .05 * u * u, z: F + .20, c: .34, a: -.12, t: .008, k: -.05 }), K.carbon, true));
  }
  // ---- moving parts
  const fc = { 2018: .215, 2019: .225, 2022: .205, 2026: .15 }[era], fy = { 2018: 0, 2019: 0, 2022: 0, 2026: 0 }[era], fhw = era === 2022 ? .405 : hw - .012;
  const flap = wing(hi ? 20 : 4, u => ({ x: lerp(-fhw, fhw, u), y: fy, z: 0, c: fc, a: era === 2026 ? .78 : .60, t: .013, k: .07 }), K.rw, true), flapPos = V(0, top - (era === 2026 ? .085 : era === 2022 ? .098 : .118), zr - (era === 2026 ? .272 : .232));
  { const a = era === 2026 ? .78 : .60, y = fc * Math.sin(a), z = -fc * Math.cos(a); flap.translate(0, -y, -z); flapPos.y += y; flapPos.z += z; }
  // actuator pod with its rod to the front edge of the flap
  if (hi) { const y = flapPos.y + .012, z = flapPos.z; G.push(loft([{ z: z + .30, w: .006, b: y - .004, t: y + .010 }, { z: z + .24, w: .020, b: y - .016, t: y + .026 }, { z: z + .13, w: .024, b: y - .020, t: y + .030 }, { z: z + .03, w: .010, b: y - .006, t: y + .014 }], 16, 5, K.carbon)); }
  const ok = G.filter(g => g.attributes.position.count); const body = mergeGeometries(ok); const ff = frontFlap.length ? mergeGeometries(frontFlap) : null;
  return { body, flap, flapPos, ff, ffPivot: V(0, .13, z0 - .30), dim: D, tri: (body.index.count + flap.index.count + (ff ? ff.index.count : 0)) / 3 };
}

// ------------------------------------------------------------------ wheels
export function wheelGeo(era, rear, lod) {
  const D = DIM[era], w = (rear ? D.wr : D.wf) / 2, r = D.rad, ri = D.rim, seg = lod ? 72 : 16, L2 = (a, b) => new THREE.Vector2(a, b);
  const P = [L2(ri, -w * .80), L2(ri + .008, -w * .90), L2(lerp(ri, r, .25), -w * .965), L2(lerp(ri, r, .5), -w * .995), L2(lerp(ri, r, .72), -w * .985), L2(r - .030, -w * .93), L2(r - .013, -w * .86), L2(r - .004, -w * .74), L2(r, -w * .45), L2(r, w * .45), L2(r - .004, w * .74), L2(r - .013, w * .86), L2(r - .030, w * .93), L2(lerp(ri, r, .72), w * .985), L2(lerp(ri, r, .5), w * .995), L2(lerp(ri, r, .25), w * .965), L2(ri + .008, w * .90), L2(ri, w * .80)];
  const tyre = new THREE.LatheGeometry(P, seg).rotateZ(-Math.PI / 2); tyre.deleteAttribute('uv');
  // rim
  const G = [], col = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([q.r, q.g, q.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); G.push(g.index ? g.toNonIndexed() : g); }, disc = (pts, c) => { const g = new THREE.LatheGeometry(pts.map(p => L2(...p)), seg).rotateZ(-Math.PI / 2); for (const s of [0, 1]) { const q = g.clone(); if (s) q.rotateY(Math.PI); col(q, c); } };
  disc([[ri + .012, w * .90], [ri + .004, w * .92], [ri - .010, w * .88], [ri - .014, w * .70]], '#6a6d72');
  if (era >= 2022) {
    disc([[ri - .012, w * .74], [ri * .82, w * .80], [ri * .50, w * .83], [ri * .30, w * .74], [.045, w * .70]], '#15171a');
    if (lod) for (let k = 0; k < 10; k++) for (const s of [1, -1]) { const g = new THREE.BoxGeometry(.004, ri * .44, .010).translate(0, ri * .66, 0).rotateX(k / 10 * Math.PI * 2).translate(s * w * .815, 0, 0); col(g, '#33363a'); }
  } else {
    disc([[ri - .012, w * .30], [ri * .2, w * .22], [.02, w * .22]], '#0b0c0d'); const n = 14; if (lod) for (let k = 0; k < n; k++) for (const s of [1, -1]) { const g = new THREE.BoxGeometry(.020, ri * .78, .017).translate(0, ri * .60, 0).rotateZ(s * .13).rotateX(k / n * Math.PI * 2 + (k % 2) * .06).translate(s * w * .60, 0, 0); col(g, '#54575c'); }
    disc([[.055, w * .62], [.045, w * .70], [.02, w * .70]], '#3c3f43');
  }
  if (lod) for (const s of [1, -1]) { col(new THREE.CylinderGeometry(.030, .036, .035, 12).rotateZ(Math.PI / 2).translate(s * w * .76, 0, 0), '#c9ccd0'); col(new THREE.CylinderGeometry(.018, .018, .012, 12).rotateZ(Math.PI / 2).translate(s * w * .84, 0, 0), s > 0 ? '#c02a22' : '#2f62c4'); }
  const rim = mergeGeometries(G); rim.computeVertexNormals();
  // compound marking: arcs on the sidewall
  const a = lerp(ri, r, .36), b = lerp(ri, r, .60), ring = mergeGeometries([1, -1].map(s => { const g = new THREE.RingGeometry(a, b, lod ? 96 : 24, 1).rotateY(s * Math.PI / 2).translate(s * (w * .998 + .0015), 0, 0); return g; }));
  const disk = new THREE.RingGeometry(ri * .45, ri * .84, 40, 1).rotateY(Math.PI / 2).translate(w * .1, 0, 0);
  return { tyre, rim, ring, disk };
}
let markT; export function markTexture() {
  if (markT) return markT; const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), k = S / 2; x.translate(k, k); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; const R1 = k * .985, R0 = k * .74; x.lineWidth = k * .045;
  for (const q of [0, 1]) { x.beginPath(); x.arc(0, 0, k * .955, q * Math.PI + .42, q * Math.PI + Math.PI - .42); x.stroke(); x.lineWidth = k * .10; x.beginPath(); x.arc(0, 0, k * .83, q * Math.PI + 1.02, q * Math.PI + Math.PI - 1.02); x.stroke(); x.lineWidth = k * .045; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = q * Math.PI + s * (.10 + i * .075); x.beginPath(); x.arc(0, 0, k * .86, a, a + .035); x.lineWidth = k * .16; x.stroke(); x.lineWidth = k * .045; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return markT = t;
}

// ------------------------------------------------------------------ liveries
// field: [nz, ny, n|x|, d0, d1, colour, {z:[a,b], y:[a,b], s: fade}]
const INF = 99, W = '#f1f2f2', N = '#0d0e10';
const L = {
  fer18: { a: '#b80f1d', c: [[1, .4, 0, -1.02, -.52, W, { y: [.55, 2] }]], fw: '#b80f1d', rw: N, ep: '#b80f1d', ha: '#b80f1d', m: '#b80f1d', r: .42 },
  fer22: { a: '#c30d1c', c: [[0, 1, 0, -1, .235, N], [1, 1.2, 0, -.40, -.33, N, { z: [-2, .2], y: [.2, .6] }]], fw: N, rw: '#c30d1c', ep: '#c30d1c', ha: N, m: '#c30d1c', r: .45 },
  fer25: { a: '#c8101f', c: [[1, .5, 0, -.92, -.40, W, { y: [.50, 2] }], [0, 1, 0, -1, .22, N]], fw: '#c8101f', rw: W, ep: '#c8101f', ha: '#c8101f', m: '#c8101f', r: .34 },
  fer26: { a: '#c8101f', c: [[.10, 1, 0, .69, INF, W, { z: [-2.4, .62] }], [0, 1, 0, -1, .20, N]], fw: '#c8101f', rw: W, ep: '#c8101f', ha: W, m: '#c8101f', r: .30 },
  mer18: { a: '#c3c9cd', c: [[1, .3, 0, -INF, -1.15, '#24272b', { s: .5 }], [1, 1.5, 0, -.10, -.04, '#00b5a0', { z: [-1.7, .6], y: [.18, .62] }]], fw: '#00b5a0', rw: '#24272b', ep: '#c3c9cd', ha: '#c3c9cd', m: '#c3c9cd', met: .55, r: .30 },
  mer20: { a: '#111315', c: [[1, 1.5, 0, -.10, -.045, '#00d2be', { z: [-1.8, .7], y: [.18, .62] }], [1, .2, 0, -INF, -1.55, '#3a3e43', { s: .5 }]], fw: '#00d2be', rw: N, ep: '#111315', ha: '#111315', m: '#c0171f', r: .30 },
  mer24: { a: '#101214', c: [[1, .15, 0, 1.05, INF, '#c6ccd0', { s: .95 }], [1, 1.35, 0, .28, .335, '#00d2be', { z: [-2, 1.2], y: [.15, .64] }]], fw: '#c6ccd0', rw: N, ep: '#101214', ha: '#101214', m: '#101214', met: .4, r: .28 },
  mer26: { a: '#c4cace', c: [[1, .3, 0, -INF, -.35, '#0f1113', { s: .75 }], [1, 1.35, 0, -.02, .035, '#00d7c4', { z: [-2, 1.0], y: [.13, .62] }], [1, 1.35, 0, .10, .125, '#00d7c4', { z: [-2, 1.0], y: [.13, .60] }]], fw: '#c4cace', rw: '#0f1113', ep: '#0f1113', ha: '#0f1113', m: '#c4cace', met: .5, r: .27 },
  rbr: { a: '#101b3f', c: [[1, 0, 0, 1.98, INF, '#f2b705', { y: [.0, 2] }], [.42, 1, 0, .195, .285, '#c91432', { z: [-1.9, -.62], y: [.42, 2] }], [.42, 1, 0, .285, .315, '#f2b705', { z: [-1.9, -.62], y: [.42, 2] }], [1, 1.1, 0, -.52, -.47, '#c91432', { z: [-1.6, .5], y: [.12, .5] }]], fw: '#c91432', rw: '#101b3f', ep: '#101b3f', ha: '#101b3f', m: '#101b3f', r: .56, cc: .25 },
  rbr26: { a: '#15327f', c: [[1, 0, 0, 1.92, INF, '#f2b705'], [.42, 1, 0, .195, .285, '#d11638', { z: [-1.9, -.62], y: [.42, 2] }], [.42, 1, 0, .285, .312, W, { z: [-1.9, -.62], y: [.42, 2] }], [1, 1.1, 0, -.50, -.455, W, { z: [-1.6, .5], y: [.12, .5] }]], fw: '#d11638', rw: '#15327f', ep: '#15327f', ha: '#15327f', m: '#15327f', met: .2, r: .27 },
  mcl18: { a: '#f47a00', c: [[1, .5, 0, -INF, -.72, '#1c5fc4', { y: [.18, 2] }], [1, .5, 0, -.72, -.69, N, { y: [.18, 2] }]], fw: '#1c5fc4', rw: '#f47a00', ep: '#1c5fc4', ha: '#f47a00', m: '#f47a00', r: .32 },
  mcl22: { a: '#f57600', c: [[.22, 1, 0, -1, .335, '#141618', { z: [-2.3, 1.05] }], [.22, 1, 0, .335, .352, '#2fa9dc', { z: [-2.3, 1.05] }], [1, -.6, 0, -INF, -2.05, '#141618']], fw: '#141618', rw: '#f57600', ep: '#141618', ha: '#141618', m: '#2fa9dc', r: .33 },
  mcl24: { a: '#ff7a00', c: [[.20, 1, 0, -1, .30, '#141618', { z: [-2.3, 1.25] }], [1, .9, 0, -.12, .10, '#141618', { y: [.44, .60] }], [1, 0, 0, 1.55, 1.72, '#141618', { y: [.0, .46] }], [1, -.5, 0, -INF, -2.0, '#141618']], fw: '#141618', rw: '#ff7a00', ep: '#141618', ha: '#141618', m: '#ff7a00', r: .30 },
  ast21: { a: '#00483f', c: [[.10, 1, 0, .262, .275, '#e0219b', { z: [-1.8, 1.0] }], [0, 1, 0, -1, .22, N]], fw: '#00483f', rw: '#00483f', ep: '#00483f', ha: '#00483f', m: '#e0219b', met: .35, r: .28 },
  ast22: { a: '#00493f', c: [[.10, 1, 0, .255, .272, '#c8e600', { z: [-1.8, 1.05] }], [0, 1, 0, -1, .215, N], [1, .7, 0, -INF, -1.75, N]], fw: '#c8e600', rw: '#00493f', ep: N, ha: '#00493f', m: '#c8e600', met: .3, r: .29 },
  alp21: { a: '#0a3aa8', c: [[1, .8, 0, -INF, -1.15, N, { s: .25 }], [1, .8, 0, .95, 1.02, W], [1, .8, 0, 1.02, 1.09, '#d8232f']], fw: '#d8232f', rw: '#0a3aa8', ep: N, ha: N, m: '#0a3aa8', met: .35, r: .28 },
  alp22: { a: '#0b45b8', c: [[1, .75, 0, -INF, -.78, '#f56bbb', { y: [.2, 2], s: .0 }], [0, 1, 0, -1, .235, N], [1, 0, 0, 1.98, INF, '#f56bbb']], fw: '#f56bbb', rw: '#f56bbb', ep: '#0b45b8', ha: N, m: '#f56bbb', met: .3, r: .28 },
  ren: { a: '#f5cb00', c: [[1, .8, 0, -INF, -.55, N, { s: .0 }], [0, 1, 0, -1, .28, N]], fw: N, rw: '#f5cb00', ep: N, ha: N, m: '#f5cb00', r: .34 },
  wil18: { a: '#eef0f2', c: [[1, .8, 0, -INF, -.72, '#1a2a5e'], [1, .8, 0, -.72, -.66, '#c8202c'], [1, .8, 0, -.66, -.58, '#5fb4e0']], fw: '#1a2a5e', rw: '#eef0f2', ep: '#1a2a5e', ha: '#eef0f2', m: '#1a2a5e', r: .32 },
  wil20: { a: '#eef1f4', c: [[1, .9, 0, -INF, -.20, '#0e5fc4', { s: .12 }], [0, 1, 0, -1, .22, N]], fw: '#0e5fc4', rw: '#0e5fc4', ep: '#0e5fc4', ha: '#0e5fc4', m: '#0e5fc4', r: .30 },
  wil22: { a: '#071a55', c: [[1, 1.1, 0, -.42, -.16, '#1f6fe5', { z: [-1.9, .7], y: [.18, .62] }], [1, 1.1, 0, -.16, -.13, '#e5202f', { z: [-1.9, .7], y: [.18, .62] }], [1, 0, 0, 2.05, INF, '#1f6fe5']], fw: '#1f6fe5', rw: '#071a55', ep: '#071a55', ha: N, m: '#1f6fe5', met: .2, r: .30 },
  wil26: { a: '#0c2f8f', c: [[1, 1.1, 0, -.50, -.10, N, { z: [-1.9, .7], y: [.14, .60] }], [1, 1.1, 0, -.10, -.06, W, { z: [-1.9, .7], y: [.14, .60] }], [1, 0, 0, 1.95, INF, W]], fw: '#3b93f5', rw: '#0c2f8f', ep: '#0c2f8f', ha: N, m: '#3b93f5', met: .25, r: .27 },
  tor: { a: '#1330a0', c: [[.42, 1, 0, .16, .27, '#d5142e', { z: [-1.9, -.55], y: [.40, 2] }], [1, .4, 0, 1.75, INF, '#c7ced6'], [0, 1, 0, -1, .22, '#c7ced6']], fw: '#d5142e', rw: '#1330a0', ep: '#c7ced6', ha: '#1330a0', m: '#d5142e', met: .45, r: .26 },
  alt: { a: '#182739', c: [[.30, 1, 0, -1, .30, W, { z: [-2.3, 1.3], y: [.17, 2] }], [1, 0, 0, 1.92, INF, W]], fw: W, rw: '#182739', ep: W, ha: '#182739', m: W, r: .48, cc: .5 },
  rb24: { a: '#1539c9', c: [[1, .8, 0, .72, INF, W, { y: [.0, .52] }], [1, 1.2, 0, -.55, -.42, '#e0162b', { z: [-1.6, .5], y: [.14, .58] }]], fw: W, rw: '#1539c9', ep: '#1539c9', ha: '#1539c9', m: W, met: .3, r: .27 },
  rb25: { a: '#eef1f4', c: [[1, .9, 0, -INF, -1.02, '#1539c9', { s: .0 }], [1, .9, 0, -1.02, -.97, '#e0162b'], [1, 1.2, 0, -.05, .02, '#1539c9', { z: [-1.4, .8], y: [.14, .58] }]], fw: '#1539c9', rw: '#eef1f4', ep: '#eef1f4', ha: '#1539c9', m: '#1539c9', r: .28 },
  haa18: { a: '#d9dcde', c: [[1, .7, 0, -INF, -.70, '#1b1d1f'], [1, .7, 0, -.70, -.65, '#cc1427'], [0, 1, 0, -1, .24, '#1b1d1f']], fw: '#cc1427', rw: '#1b1d1f', ep: '#1b1d1f', ha: '#1b1d1f', m: '#cc1427', r: .34 },
  haa19: { a: '#17181a', c: [[1, .8, 0, -.80, -.72, '#b98f45'], [1, .8, 0, 1.70, 1.76, '#b98f45'], [.1, 1, 0, .25, .265, '#b98f45', { z: [-1.6, 1] }]], fw: '#b98f45', rw: '#17181a', ep: '#17181a', ha: '#17181a', m: '#b98f45', r: .32 },
  haa22: { a: '#e9ebec', c: [[1, .8, 0, -INF, -.62, '#17191b'], [1, .8, 0, -.62, -.56, '#d5152c'], [0, 1, 0, -1, .235, '#17191b'], [1, 0, 0, 1.98, INF, '#17191b']], fw: '#d5152c', rw: '#17191b', ep: '#e9ebec', ha: '#17191b', m: '#d5152c', r: .31 },
  sau18: { a: '#f0f1f1', c: [[1, .75, 0, -INF, -.55, '#9c0f22'], [0, 1, 0, -1, .21, N]], fw: '#9c0f22', rw: '#f0f1f1', ep: '#9c0f22', ha: '#f0f1f1', m: '#9c0f22', r: .30 },
  alf22: { a: '#a50f24', c: [[1, -.4, 0, -INF, -1.10, W], [0, 1, 0, -1, .25, N], [1, 0, 0, 1.9, INF, W]], fw: W, rw: '#a50f24', ep: '#a50f24', ha: W, m: W, r: .30 },
  alf23: { a: '#a50f24', c: [[1, .8, 0, -INF, -.48, N, { s: .0 }], [0, 1, 0, -1, .27, N]], fw: N, rw: '#a50f24', ep: N, ha: N, m: '#a50f24', r: .30 },
  kick: { a: '#0f1112', c: [[.25, 1, 0, -1, .285, '#0be31d', { z: [-1.8, 1.0], y: [.155, 2] }], [1, 0, 0, 2.0, INF, '#0be31d'], [1, .8, 0, -.78, -.70, '#0be31d', { y: [.5, 2] }]], fw: '#0be31d', rw: '#0be31d', ep: '#0f1112', ha: '#0f1112', m: '#0be31d', r: .30 },
  audi: { a: '#aeb2b5', c: [[1, .8, 0, -INF, -.70, '#e3123a'], [1, .8, 0, -.70, -.38, '#141517'], [0, 1, 0, -1, .225, '#141517']], fw: '#141517', rw: '#e3123a', ep: '#141517', ha: '#141517', m: '#e3123a', met: .75, r: .30 },
  cad: { a: '#eceded', split: '#101113', c: [[1, .8, 0, -1.02, -.94, '#b99a5b', { y: [.45, 2] }]], fw: '#9b9ea2', rw: '#101113', ep: '#9b9ea2', ha: '#101113', m: '#eceded', met: .12, r: .29 },
  pink: { a: '#ee86c0', c: [[1, .8, 0, -.85, -.62, W], [0, 1, 0, -1, .23, '#1d3f8f']], fw: W, rw: '#ee86c0', ep: '#ee86c0', ha: '#ee86c0', m: '#1d3f8f', r: .31 }
};
export function liveryOf(team, year, col) {
  const y = year - 2000, k = /Ferrari/.test(team) ? (y <= 21 ? 'fer18' : y <= 24 ? 'fer22' : y === 25 ? 'fer25' : 'fer26') : /Mercedes/.test(team) ? (y <= 19 || y === 22 ? 'mer18' : y <= 21 || y === 23 ? 'mer20' : y <= 25 ? 'mer24' : 'mer26') : /Red Bull/.test(team) ? (y >= 26 ? 'rbr26' : 'rbr') : /McLaren/.test(team) ? (y <= 21 ? 'mcl18' : y === 22 ? 'mcl22' : 'mcl24') : /Aston/.test(team) ? (y === 21 ? 'ast21' : 'ast22') : /Alpine/.test(team) ? (y === 21 ? 'alp21' : 'alp22') : /Renault/.test(team) ? 'ren' : /Williams/.test(team) ? (y <= 19 ? 'wil18' : y <= 21 ? 'wil20' : y <= 25 ? 'wil22' : 'wil26') : /Toro/.test(team) ? 'tor' : /Tauri/.test(team) ? 'alt' : /Racing Bulls/.test(team) ? 'rb25' : /^RB/.test(team) ? 'rb24' : /Haas/.test(team) ? (y === 19 ? 'haa19' : y === 18 || y === 20 ? 'haa18' : 'haa22') : /Kick/.test(team) || (/Sauber/.test(team) && y >= 24) ? 'kick' : /Alfa/.test(team) ? (y <= 21 ? 'sau18' : y === 22 ? 'alf22' : 'alf23') : /Sauber/.test(team) ? 'sau18' : /Audi/.test(team) ? 'audi' : /Cadillac/.test(team) ? 'cad' : /Force|Racing Point/.test(team) ? 'pink' : null;
  return k ? L[k] : { a: col, c: [[0, 1, 0, -1, .22, N]], fw: col, rw: col, ep: N, ha: N, m: col, r: .32 };
}
// decal: number and surname, drawn on a canvas and projected in the shader
function decal(num, name, dark) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 384; const x = c.getContext('2d'); x.scale(.75, .75); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; let nf = 380; const sn = () => { x.font = `850 italic ${nf}px 'Archivo Variable', Arial, sans-serif`; }; sn(); const nw = x.measureText(num).width; if (nw > 420) { nf *= 420 / nw; sn(); } x.fillText(num, 250, 272); let f = 150; x.font = `800 ${f}px 'Archivo Variable', Arial, sans-serif`; const w = x.measureText(name).width; if (w > 480) f *= 480 / w; x.font = `800 ${f}px 'Archivo Variable', Arial, sans-serif`; x.fillText(name, 768, 256); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export const PAINT = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);} float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
export function carMaterial(d, year, era, phys, second) {
  const lv = liveryOf(d.team, year, d.col), C = h => new THREE.Color(h), M = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, h = hash(d.c), hue = (h % 360) / 360, D = DIM[era];
  const mat = new M({ roughness: .35, metalness: 0, side: THREE.DoubleSide, ...(phys ? { clearcoat: 1, clearcoatRoughness: .05 } : {}) }); const n = 7, cA = [], cB = [], cC = []; for (let i = 0; i < n; i++) { const q = lv.c[i]; if (!q) { cA.push(new THREE.Vector4(0, 0, 0, 1e3)); cB.push(new THREE.Vector4(0, 0, 0, 0)); cC.push(new THREE.Vector4(0, 0, 0, 0)); continue; } const o = q[6] || {}, c = C(q[5]); cA.push(new THREE.Vector4(q[0], q[1], q[2], q[3])); cB.push(new THREE.Vector4(q[4], (o.z || [-9, 9])[0], (o.z || [-9, 9])[1], o.s || 0)); cC.push(new THREE.Vector4(c.r, c.g, c.b, 0)); cA[i].y0 = (o.y || [-9, 9]); }
  const u = mat.userData.u = { cA: { value: cA }, cB: { value: cB }, cC: { value: cC }, cY: { value: cA.map(q => new THREE.Vector2(...(q.y0 || [-9, 9]))) }, uA: { value: C(lv.a) }, uSplit: { value: lv.split ? C(lv.split) : C(lv.a) }, uFW: { value: C(lv.fw) }, uRW: { value: C(lv.rw) }, uEP: { value: C(lv.ep) }, uHA: { value: C(lv.ha) }, uM: { value: C(lv.m) }, uH1: { value: new THREE.Color().setHSL(hue, .78, .46) }, uH2: { value: new THREE.Color().setHSL((hue + .42) % 1, .25, .92) }, uFin: { value: new THREE.Vector4(lv.r ?? .32, lv.met || .04, lv.cc ?? 1, D.f) }, uDec: { value: decal(d.num, (d.ln || d.c).toUpperCase(), 0) }, uRL: { value: 0 }, uS: { value: 0 }, uSw: { value: 0 }, uDirt: { value: 0 }, uTC: { value: C(second ? '#f0d000' : '#0b0c0d') }, uNose: { value: ({ 2018: .46, 2019: .47, 2022: .44, 2026: .425 })[era] } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aP; varying vec3 vO; varying vec3 vNo; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vNo=normal; vP=aP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vO; varying vec3 vNo; varying vec2 vP; uniform vec4 cA[${n}],cB[${n}],cC[${n}]; uniform vec2 cY[${n}]; uniform vec3 uA,uSplit,uFW,uRW,uEP,uHA,uM,uH1,uH2; uniform vec4 uFin; uniform sampler2D uDec; uniform vec3 uTC; uniform float uRL,uS,uSw,uDirt,uNose; ${PAINT}
      float gC,gR,gM,gE; float st(float e,float x){ float w=fwidth(x)*.75+1e-5; return smoothstep(e-w,e+w,x); }
      float ln(float x,float w){ float f=fwidth(x); return (1.-smoothstep(w,w+f*1.2,abs(x)))*(1.-smoothstep(.004,.02,f)); }
      vec4 weave(vec3 p,vec3 n){ vec3 a=abs(n); vec2 q=a.y>a.x&&a.y>a.z?p.xz:a.x>a.z?p.zy:p.xy; q*=95.; float fd=1.-smoothstep(.25,1.1,fwidth(q.x)+fwidth(q.y)); vec2 i=floor(q); float t=step(.5,fract((i.x+i.y*1.)*.25+.01)); vec2 f=fract(q); float s=t>.5?sin(f.y*3.14):sin(f.x*3.14); return vec4(vec3(mix(.020,mix(.012,.034,t)*(.6+.6*s),fd)),mix(.42,mix(.30,.52,t),fd)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p=vO, nn=normalize(vNo); if(uDmg>.5&&p.z>uFin.w+.74+.22*sin(p.x*9.+1.)+.10*sin(p.x*31.)&&p.y<.42) discard; float id=floor(vP.x+.5), ax=abs(p.x); if(uFP>.5&&id>7.5&&id<8.5&&p.z>.34&&ax<.3&&p.y<.74) discard; if(uFP>.5&&(id>9.5&&id<10.5||abs(p.z-.325)<.09&&ax<.155&&p.y>.592&&p.y<.75&&(id<.5||id>4.5&&id<5.5))) discard; gC=0.; gR=.5; gM=0.; gE=0.; vec3 c=vec3(.02);
      vec4 wv=weave(p,nn);
      if(id<.5||id>4.5&&id<5.5){ c=wv.rgb*.8; gR=wv.a+.08; gC=mix(.45,.12,smoothstep(.5,.95,nn.y)*step(p.y,.30)); if(id>4.5){ c=vec3(.012); gR=.85; gC=0.; } }
      else if(id<1.5){ c=mix(uSplit,uA,st(0.,p.x)); for(int i=0;i<${n};i++){ if(cA[i].w>900.) continue; float q=cA[i].x*p.z+cA[i].y*p.y+cA[i].z*ax, s=cB[i].w; float m=s>.001?(cA[i].w<-50.?1.-smoothstep(cB[i].x-s,cB[i].x,q):smoothstep(cA[i].w-s,cA[i].w,q)):st(cA[i].w,q)*(1.-st(cB[i].x,q)); m*=st(cB[i].y,p.z)*(1.-st(cB[i].z,p.z))*st(cY[i].x,p.y)*(1.-st(cY[i].y,p.y)); if(s>.001) m=mix(m,step(h31(floor(p*260.)),m),.35*(1.-smoothstep(.3,1.,fwidth(p.z)*260.))); c=mix(c,cC[i].rgb,m); }
        float cb=1.-st(.150,p.y); c=mix(c,wv.rgb,cb); gR=mix(uFin.x,wv.a,cb); gM=uFin.y*(1.-cb); gC=mix(uFin.z,.5,cb);
        if(uFP>.5&&ax<.232&&p.z>-.62&&p.z<.475&&p.y<.715){ c=vec3(.011); gC=0.; gR=.9; gM=0.; }
        // panel gaps, louvres, fasteners
        float g=max(max(ln(p.z-(uFin.w+.18),.0016),ln(p.z-.80,.0016)),max(ln(p.z+.74,.0016)*step(.2,p.y),ln(p.z+1.62,.0016))); g=max(g,ln(p.y-.335-.05*p.z,.0014)*step(p.z,.5)*step(-1.5,p.z)*step(.3,ax)); c*=1.-.85*g; gC*=1.-g;
        float lv=smoothstep(0.,.02,p.z+1.33)*smoothstep(0.,.02,-.86-p.z)*step(.25,nn.y)*smoothstep(.0,.015,ax-.27)*smoothstep(0.,.015,.50-ax); float ls=smoothstep(.40,.46,abs(fract((p.z+ax*.55)/.052)-.5)*2.); lv*=(1.-ls)*(1.-smoothstep(.01,.03,fwidth(p.z))); c=mix(c,vec3(.004),lv); gC*=1.-lv; gR=mix(gR,.9,lv);
        // number and name
        vec2 uv=vec2((p.x/.225+.5)*.5,(-(p.z-(uFin.w+uNose))/.245)+.5); float dn=step(.55,nn.y)*step(abs(p.x),.1125)*step(abs(p.z-(uFin.w+uNose)),.12); float dm=dn>.5?texture2D(uDec,vec2(uv.x,uv.y)).r:0.;
        float sg=p.x>0.?-1.:1.; vec2 q1=vec2((p.z+1.37)*sg/.30+.5,(p.y-.735-(p.z+1.37)*.17)/.30+.5); if(abs(nn.x)>.45&&q1.x>0.&&q1.x<1.&&q1.y>0.&&q1.y<1.&&p.y>.56) dm=max(dm,texture2D(uDec,vec2(q1.x*.5,q1.y)).r);
        vec2 q2=vec2((p.z+.30)*sg/.50+.5,(.575-ax)/.25+.5); if(nn.y>.45&&ax>.42&&p.y>.36&&p.y<.66&&q2.x>.01&&q2.x<.99&&q2.y>0.&&q2.y<1.) dm=max(dm,texture2D(uDec,vec2(.5+q2.x*.5,q2.y)).r);
        float lu=dot(c,vec3(.3,.6,.1)); c=mix(c,lu>.30?vec3(.012):vec3(.88),dm); gM*=1.-dm; }
      else if(id<2.5){ c=uA; gR=uFin.x; gC=uFin.z; gM=uFin.y; } else if(id<3.5){ c=cC[0].rgb; gR=.35; gC=.8; } else if(id<4.5){ c=uM; gR=.32; gC=1.; }
      else if(id<6.5){ float an=atan(p.x,p.z+.13), hy=p.y-.775; c=mix(uH1,uH2,st(.0,sin(an*2.+hy*18.)*.5+hy*3.)); c=mix(c,vec3(.02),st(.080,hy)*(1.-st(.092,hy))); c=mix(c,uH2,1.-st(-.075,hy)); gR=.16; gC=1.; }
      else if(id<7.5){ c=vec3(.50,.47,.44); gR=.30; gM=1.; } else if(id<8.5){ c=vec3(.03,.032,.04); gR=.04; gM=.75; gC=1.; }
      else if(id<9.5){ c=vec3(.10,.004,.004); float led=step(.25,fract(p.y*70.))*step(.25,fract(p.x*70.+.5)); gE=uRL*(.35+.65*led); gR=.3; }
      else if(id<10.5){ c=vec3(.01); gE=-1.; gR=.1; } else if(id<11.5){ c=uFW; gR=.30; gC=1.; float e=1.-st(.0,1.); } else if(id<12.5){ c=uRW; gR=.30; gC=1.; vec2 q=vec2(-p.x/.62+.5,(p.y+.128)/.155); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&nn.z<.2){ float m=texture2D(uDec,vec2(.5+q.x*.5,.5+(q.y-.5)*.40)).r; c=mix(c,dot(c,vec3(.3,.6,.1))>.30?vec3(.012):vec3(.88),m); } } else if(id<13.5){ c=uEP; gR=uFin.x; gC=uFin.z; gM=uFin.y; if(p.z>1.&&abs(nn.x)>.6){ float g=p.x>0.?-1.:1.; vec2 q=vec2((p.z-uFin.w-.60)*g/.17+.5,(p.y-.155)/.17+.5); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float m=texture2D(uDec,vec2(q.x*.5,q.y)).r; c=mix(c,dot(c,vec3(.3,.6,.1))>.30?vec3(.012):vec3(.88),m); } } } else if(id<14.5){ c=uHA; gR=.34; gC=.8; } else if(id>15.5){ c=uTC; gR=.4; gC=.5; } else { c=mix(uA,vec3(.75),.12)*.55; gR=.8; }
      wtr=vec3(0.); if(uWr>.02&&id>.5&&id<14.5&&abs(id-5.)>.5){ vec3 an=abs(nn); float tp=smoothstep(.50,.62,an.y); vec3 w1=tp>0.?water(vec2(p.x,-p.z)):vec3(0.), w2=tp<1.?water(vec2(-p.y+uFlo*0.,-p.z)):vec3(0.); wtr=vec3(w1.x,0.,-w1.y)*tp+vec3(0.,-w2.x,-w2.y)*(1.-tp); float wm=mix(w2.z,w1.z,tp); gR=mix(gR,min(gR,.20),uWr*.75); gC=mix(gC,1.,uWr*.85); gR=mix(gR,.05,wm); c*=1.-.12*uWr-.16*wm*(.5+.5*wtr.y); }
      c*=vP.y; float dst=vn3(p*vec3(7.,9.,5.))*uDirt*(1.-smoothstep(.1,.55,p.y)); c=mix(c,vec3(.10,.095,.085),dst*.55); gR=mix(gR,.8,dst*.7); gC*=1.-dst*.8;
      // hairlines in the lacquer, and what a race leaves on it: specks where the air hits, faint streaks along the car, dust of the brakes behind the wheels
      if(id>.5&&id<14.5&&abs(id-5.)>.5){ float px=length(fwidth(p)), fd=1.-smoothstep(.0015,.006,px); float hl=smoothstep(.80,.93,vn3(p.yxz*vec3(310.,250.,7.)))+smoothstep(.84,.95,vn3(vec3(p.x*9.,p.y*270.,p.z*230.+p.x*60.))); gR+=.10*hl*fd; c+=c*.05*hl*fd; float sp=smoothstep(.79,.86,vn3(p*vec3(118.,118.,96.)))*smoothstep(.02,.5,nn.z+.25)*(1.-smoothstep(.003,.012,px)); float sr=smoothstep(.55,.95,vn3(vec3(p.x*31.,p.y*31.,p.z*1.5)))*.5+.5*vn3(p*vec3(5.,6.,3.)); c=mix(c,vec3(.020,.018,.016),clamp(sp*uDirt*.55+sr*uDirt*.10,0.,1.)); gR+=uDirt*(.035+.10*sr); gC*=1.-uDirt*.16*sr; } diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gR;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=gM;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif(gE>0.) totalEmissiveRadiance+=vec3(3.4,.10,.05)*gE; if(gE<0.) totalEmissiveRadiance+=vec3(.12,.5,.38)*(.4+.6*step(.5,fract(vO.x*60.)));
      // track lights sliding over the bodywork
      { vec3 vd=normalize(vViewPosition), rv=reflect(-vd,normalize(normal)); vec3 rw=inverseTransformDirection(rv,viewMatrix); float up=max(rw.y,0.); vec3 ro=rw; float al=(uS+dot(ro.xz,uDirv)*14./max(up,.12))/34.; float bd=smoothstep(.40,.47,abs(fract(al)-.5)*1.)*smoothstep(.12,.55,up); totalEmissiveRadiance+=vec3(1.,.97,.92)*bd*uSw*max(gC,gM)*(.05+.95*pow(1.-clamp(dot(normalize(normal),vd),0.,1.),3.)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('uniform float uRL', 'uniform vec2 uDirv; uniform float uRL'); sh.uniforms.uDirv = u.uDirv; sh.uniforms.uSh = u.uSh; sh.uniforms.uDmg = u.uDmg; sh.uniforms.uFP = u.uFP; sh.uniforms.uWr = u.uWr; sh.uniforms.uFlo = u.uFlo; sh.uniforms.uWtm = u.uWtm; sh.uniforms.uSus = u.uSus; sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 wnv=vE1*wtr.x+vE2*wtr.y+vE3*wtr.z; if(uWr>.02) normal=normalize(normal+wnv*' + (phys ? '.28' : '.5') + ');').replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>' + (phys ? '\nif(uWr>.02) clearcoatNormal=normalize(clearcoatNormal+wnv*.75);' : '')); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uSus; varying vec3 vE1,vE2,vE3;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float sq=fract(aP.x); if(sq>.1&&sq<.4){ vec2 st2=sq<.25?uSus.xy:uSus.zw; transformed.y+=(position.x>0.?st2.x:st2.y)*smoothstep(.13,.60,abs(position.x)); } } vE1=normalMatrix*vec3(1.,0.,0.); vE2=normalMatrix*vec3(0.,1.,0.); vE3=normalMatrix*vec3(0.,0.,1.);'); { const w = waterTex(); sh.uniforms.uBe = { value: w.beads }; sh.uniforms.uRu = { value: w.runs }; } sh.fragmentShader = sh.fragmentShader.replace('uniform float uRL', `uniform float uSh,uDmg,uFP; vec3 wtr; varying vec3 vE1,vE2,vE3; ${WATER} uniform float uRL`).replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight*uSh,vec3(3.2));\n#include <opaque_fragment>');
    if (phys) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=saturate(gC);');
  };
  u.uDirv = { value: new THREE.Vector2(0, 1) }; u.uSh = { value: 1 }; u.uDmg = { value: 0 }; u.uFP = { value: 0 }; u.uWr = { value: 0 }; u.uFlo = { value: 0 }; u.uWtm = { value: 0 }; u.uSus = { value: new THREE.Vector4() }; mat.customProgramCacheKey = () => 'car' + (phys ? 1 : 0); return mat;
}
