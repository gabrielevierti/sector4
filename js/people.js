// People who work: mechanics in the pits and on the grid. Each one is a handful of rounded parts placed by his joints: where he stands, how much he bends, what his hands hold.
// Elbows and knees follow by themselves, so a hand that holds a wheel stays on the wheel. Every part is one mesh drawn many times
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), WHITE = new THREE.Color('#e9e9e6');
const lathe = (pts, n, zk = 1, col = () => [1, 1, 1]) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).scale(1, 1, zk), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(col(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
const DK = [.05, .05, .055];
const PART = lite => { const n = lite ? 7 : 11; return {
  torso: lathe([[.001, -.06], [.11, -.05], [.150, .02], [.150, .16], [.136, .34], [.158, .62], [.176, .80], [.150, .94], [.075, 1.02], [.060, 1.10], [.001, 1.11]], n + 3, .66, (x, y) => y > .285 && y < .345 ? DK : Math.abs(x) > .135 && y > .36 && y < .9 ? [.30, .30, .32] : [1, 1, 1]),
  head: lathe([[.001, -.128], [.070, -.126], [.096, -.100], [.108, -.050], [.113, 0], [.110, .045], [.096, .088], [.068, .118], [.034, .131], [.001, .135]], n + 7, 1.14, (x, y, z) => z > .042 && y > -.055 && y < .05 ? [.02, .022, .03] : y < -.09 ? DK : [1, 1, 1]),
  uarm: lathe([[.001, -.10], [.050, -.06], [.060, .05], [.054, .5], [.046, 1], [.030, 1.07], [.001, 1.09]], n), farm: lathe([[.001, -.06], [.040, -.03], [.047, .12], [.040, .6], [.033, .98], [.001, 1.02]], n),
  hand: lathe([[.001, -.055], [.032, -.045], [.045, 0], [.040, .045], [.001, .066]], lite ? 6 : 8, .8, () => DK),
  thigh: lathe([[.001, -.10], [.075, -.06], [.088, .05], [.080, .4], [.062, 1], [.040, 1.06], [.001, 1.08]], n), shin: lathe([[.001, -.06], [.055, -.03], [.060, .18], [.050, .6], [.042, .96], [.001, 1.0]], n),
  boot: (() => { const g = new THREE.CapsuleGeometry(.046, .15, 2, lite ? 6 : 8).rotateX(Math.PI / 2).translate(0, .0, .055).scale(1, 1, 1), c = new Float32Array(g.attributes.position.count * 3).fill(.05); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g.index ? g : g; })() }; };

export class People {
  constructor(scene, max, lite) {
    this.max = max; this.n = 0; const G = PART(lite), two = { uarm: 2, farm: 2, hand: 2, thigh: 2, shin: 2, boot: 2 }, m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 }); this.P = {};
    for (const k in G) { const q = this.P[k] = new THREE.InstancedMesh(G[k], k === 'head' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .05 }) : m, max * (two[k] || 1)); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.setColorAt(0, WHITE); q.count = 0; q.frustumCulled = false; q.castShadow = !lite || k === 'torso' || k === 'thigh' || k === 'shin'; q.receiveShadow = true; scene.add(q); }
    this.t = { f: V(), l: V(), H: V(), C: V(), d: V(), a: V(), b: V(), c: V(), e: V(), y: V(), x: V(), z: V(), w: V(), m: new THREE.Matrix4(), q: new THREE.Matrix4() };
  }
  begin() { this.n = 0; }
  end() { const n = this.n; for (const k in this.P) { const q = this.P[k], c = n * (q.instanceMatrix.count / this.max); if (q.count || c) { q.instanceMatrix.needsUpdate = true; q.instanceColor.needsUpdate = true; } q.count = c; q.visible = c > 0; } }
  // a part from a to b, its front towards h
  bone(k, i, M, a, b, h, col, stretch = true) { const { y, x, z, m, q } = this.t; y.subVectors(b, a); const L = y.length() || 1e-4; y.divideScalar(L); z.copy(h).addScaledVector(y, -h.dot(y)); if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize(); x.crossVectors(y, z); const s = stretch ? L : 1; m.makeBasis(x, y, z); const e = m.elements; e[4] *= s; e[5] *= s; e[6] *= s; e[12] = a.x; e[13] = a.y; e[14] = a.z; const I = this.P[k]; I.setMatrixAt(i, q.multiplyMatrices(M, m)); I.setColorAt(i, col); }
  // the joint in the middle of a limb of two bones, on the side of p
  joint(a, b, l1, l2, p, o) { const { d, w } = this.t; d.subVectors(b, a); let L = d.length() || 1e-4; d.divideScalar(L); if (L > l1 + l2 - .004) { L = l1 + l2 - .004; b.copy(a).addScaledVector(d, L); } const q = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)); w.copy(p).addScaledVector(d, -p.dot(d)).normalize(); return o.copy(a).addScaledVector(d, q).addScaledVector(w, h); }
  /** M: frame in which the numbers are given. x, z: where he stands; a: where he faces; h: height of the hips; lean: bend forwards; hl, hr: what the hands reach;
      feet: [left, right] steps forwards; knee: the right one is on the ground; walk: phase of the stride; col, hat: suit and helmet */
  add(M, { x, z, y = 0, a = 0, h = .92, lean = .04, hl, hr, feet = [.06, -.06], wide = .12, knee, walk, amp = 1, look = 0, col = WHITE, hat = WHITE, tall = 1 }) {
    if (this.n >= this.max) return; const i = this.n++, { f, l, H, C, a: A, b: B, c: E, e: Q } = this.t; f.set(Math.sin(a), 0, Math.cos(a)); l.set(Math.cos(a), 0, -Math.sin(a)); const S = tall; h *= S; if (walk != null) h -= .018 * amp * (1 - Math.abs(Math.cos(walk)));
    H.set(x, y + h, z).addScaledVector(f, -Math.sin(lean) * .20); const sl = Math.sin(lean), cl = Math.cos(lean); C.copy(H).addScaledVector(f, sl * .50 * S).addScaledVector(UP, cl * .50 * S); this.bone('torso', i, M, H, C, f, col);
    { const k = lean * .45 + look; A.copy(C).addScaledVector(f, Math.sin(lean * .9) * .190 + .012).addScaledVector(UP, Math.cos(lean * .9) * .190); B.copy(A).addScaledVector(f, Math.sin(k)).addScaledVector(UP, Math.cos(k)); E.copy(f); this.bone('head', i, M, A, B, E, hat, false); }
    for (const s of [1, -1]) {
      const j = i * 2 + (s < 0 ? 1 : 0), t = s > 0 ? hl : hr; A.copy(C).addScaledVector(f, -sl * .06).addScaledVector(UP, -cl * .06).addScaledVector(l, s * .188 * S);
      if (t) B.set(t[0], t[1], t[2]); else { const w = walk != null ? Math.sin(walk + (s > 0 ? Math.PI : 0)) * .22 * amp : .05; B.copy(A).addScaledVector(UP, -.52 * S).addScaledVector(f, w + sl * .1).addScaledVector(l, s * .05); }
      Q.copy(UP).multiplyScalar(-.7).addScaledVector(f, -.55).addScaledVector(l, s * .55); this.joint(A, B, .295 * S, .275 * S, Q, E); this.bone('uarm', j, M, A, E, f, col); this.bone('farm', j, M, E, B, f, col); Q.copy(B).sub(E).normalize(); A.copy(B).addScaledVector(Q, .03); Q.add(A); this.bone('hand', j, M, A, Q, f, WHITE, false);
      const st = walk != null ? Math.sin(walk + (s > 0 ? 0 : Math.PI)) * .30 * amp : feet[s > 0 ? 0 : 1], up = walk != null ? Math.max(0, Math.cos(walk + (s > 0 ? 0 : Math.PI))) * .09 * amp : 0, kn = knee && s < 0; A.copy(H).addScaledVector(l, s * .092 * S).addScaledVector(UP, -.03); B.set(x, y + .085 + up, z).addScaledVector(l, s * wide).addScaledVector(f, st); if (kn) Q.copy(UP).multiplyScalar(-1).addScaledVector(f, .55); else Q.copy(f).addScaledVector(l, s * .22); this.joint(A, B, .435 * S, .425 * S, Q, E); if (E.y < y + .06) E.y = y + .06; this.bone('thigh', j, M, A, E, f, col); this.bone('shin', j, M, E, B, f, col); A.copy(B); A.y -= .032; Q.copy(A).add(UP); E.copy(f); if (kn) { Q.copy(A).addScaledVector(f, -.9).addScaledVector(UP, .45); } this.bone('boot', j, M, A, Q, E, WHITE, false);
    }
  }
  dispose() { for (const k in this.P) { this.P[k].geometry.dispose(); this.P[k].material.dispose(); } }
}
