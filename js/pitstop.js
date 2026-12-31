// Pit stops: the car goes up on its jacks, the four wheels come off, the new set goes on, the light turns green.
// When the car stops and leaves is real (its speed, five times a second), and so are the tyres. What happens in between is spread over that time.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { clamp, lerp, mod, smooth } from './util.js';
import { TYRE } from './view.js';

/** the stops of a driver: when he stands still in his box, lap, tyres before and after */
export function stopsOf(R, P, d) {
  if (d.psl) return d.psl; const o = [], L = d.laps; if (!P.pit) return d.psl = o;
  L.pin.forEach((p, i) => { const e = L.pout[i + 1]; if (p == null || e == null) return; const a = Math.max(1, Math.round((p - 2) / R.dt) - d.a), b = Math.min(d.n - 2, Math.round((e + 2) / R.dt) - d.a); let s = -1, best = null; for (let k = a; k <= b; k++) { const z = d.v[k] < 4; if (z && s < 0) s = k; if ((!z || k === b) && s >= 0) { if (!best || k - s > best[1] - best[0]) best = [s, k]; s = -1; } } if (!best) return;
    const [k0, k1] = best; let edge = (i, j) => { const u = d.v[i], w = d.v[j]; return clamp((u - 2) / Math.max(1, u - w), 0, 1); }, t0 = (d.a + k0 - 1 + edge(k0 - 1, k0)) * R.dt, t1 = (d.a + k1 - edge(k1, k1 - 1)) * R.dt, raw = t1 - t0; let dur = raw; if (raw < 1.2 || dur > 90 || R.red.some(([x, y]) => t0 < y && t1 > x)) return; if (dur < 1.9) { const g = (1.9 - dur) / 2; t0 -= g; t1 += g; dur = 1.9; } /* the record is 1.80 s: below it, it is only the resolution of the data */ o.push({ t0, t1, dur, lap: L.n[i], from: L.cmp[i], to: L.cmp[i + 1], lane: e - p, st: L.st[i] !== L.st[i + 1] || L.cmp[i] !== L.cmp[i + 1] }); }); return d.psl = o;
}
const at = (L, t, a = 0, b = 0) => { for (const q of L) if (t > q.t0 - a && t < q.t1 + b) return q; return null; };
// the four corners are never exactly together
const LATE = [0, .03, .05, .015];

export class PitCrew {
  constructor(view) {
    this.v = view; this.R = view.race; this.P = view.path; this.on = !!this.P.pit; if (!this.on) return; const S = view.scene, N = this.N = 3, Z = new THREE.Matrix4().makeScale(0, 0, 0); this.rigs = [];
    // the set of wheels that is not on the car: waiting before the change, parked after it
    this.w = [0, 1].map(r => { const w = view.wh[r], o = {}; for (const k of ['a', 'b', 'c']) { const m = o[k] = new THREE.InstancedMesh(w[k].geometry, w[k].material, N * 2); m.frustumCulled = false; m.castShadow = k !== 'b'; m.receiveShadow = k !== 'b'; S.add(m); for (let i = 0; i < N * 2; i++) { m.setMatrixAt(i, Z); if (k === 'b') m.setColorAt(i, new THREE.Color('#fff')); } } return o; });
    const st = (c, m = .3, r = .5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r }), B = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), C = (r, h, x, y, z, a = 'y') => { const g = new THREE.CylinderGeometry(r, r, h, 14); if (a === 'x') g.rotateZ(Math.PI / 2); if (a === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
    const jack = mergeGeometries([B(.50, .05, .10, 0, .12, 0), B(.07, .06, .62, 0, .10, .32, .06), B(.05, .05, 1.0, 0, .46, .98, -.72), C(.022, .54, 0, .80, 1.36, 'x'), C(.075, .05, .2, .075, .10, 'x'), C(.075, .05, -.2, .075, .10, 'x'), B(.42, .03, .03, 0, .075, .10)]), gun = mergeGeometries([C(.055, .24, 0, 0, 0, 'x'), C(.032, .10, -.16, 0, 0, 'x'), B(.045, .18, .06, .05, -.12, 0)]);
    const boom = mergeGeometries([B(5.6, .10, .12, 3.1, 2.62, 1.75), B(5.6, .10, .12, 3.1, 2.62, -1.75), B(.10, .10, 3.6, .55, 2.62, 0), B(.06, .06, 1.9, 0, 2.62, 2.7), B(.5, .06, .06, .28, 2.62, 1.8)]), lamp = B(.22, .46, .12, 0, 2.36, 3.6);
    for (let i = 0; i < N; i++) { const g = new THREE.Group(), jm = st('#b3261e'), gm = st('#c9ccd0', .8, .3), jf = new THREE.Mesh(jack, jm), jr = new THREE.Mesh(jack, jm), bm = new THREE.Mesh(boom, st('#2b2f34', .5)), lb = new THREE.Mesh(lamp, st('#0c0d0e')), l0 = new THREE.Mesh(new THREE.CircleGeometry(.07, 20).translate(0, 2.47, 3.665), new THREE.MeshBasicMaterial({ color: '#000' })), l1 = new THREE.Mesh(new THREE.CircleGeometry(.07, 20).translate(0, 2.26, 3.665), new THREE.MeshBasicMaterial({ color: '#000' })); jr.rotation.y = Math.PI; g.add(jf, jr, bm, lb, l0, l1);
      const guns = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(gun, gm), h = new THREE.Mesh(this.hg ||= new THREE.CylinderGeometry(.013, .013, 1, 6), this.hm ||= st('#d8b400', 0, .7)); g.add(m, h); return { m, h }; }); g.traverse(x => { if (x.isMesh && x !== l0 && x !== l1) x.castShadow = true; }); g.visible = false; S.add(g); this.rigs.push({ g, jf, jr, bm, l0, l1, guns, car: null }); }
    this.T = { m: new THREE.Matrix4(), b: new THREE.Matrix4(), e: new THREE.Euler(), c: new THREE.Color(), z: Z };
  }
  /** what is being done to a car right now. u runs from 0 to 1 while it stands still */
  now(d, t) { if (!this.on) return null; const q = at(stopsOf(this.R, this.P, d), t); if (!q) return null; const u = (t - q.t0) / q.dur; return { q, u, lift: .085 * smooth(.02, .13, u) * (1 - smooth(.84, .92, u)) }; }
  /** place of a wheel of the car: the old one going, then the new one coming. k: 0-3 front left, front right, rear left, rear right */
  wheel(p, k) { const u = clamp((p.u - LATE[k]) / .95, 0, 1); if (!p.q.st) return { x: 0, z: 0, y: -p.lift * .0, tilt: 0, nu: true }; if (u < .46) { const a = smooth(.17, .42, u); return { x: a * 1.18, z: -a * .62, y: a * -p.lift, tilt: 0, nu: false }; } const a = 1 - smooth(.48, .69, u); return { x: a * 1.12, z: a * .72, y: a * -p.lift, tilt: 0, nu: true }; }
  // the clock of the stop, for the car you follow
  clock(t) { const V = this.v, f = V.focus, q = f && at(stopsOf(this.R, this.P, f), t, 0, 4), E = this.ck ||= (() => { const e = document.createElement('div'); e.className = 'pitck'; e.hidden = true; V.lay.append(e); return e; })(); V.lay.classList.toggle('pitting', !!q); if (!q) { E.hidden = true; return; } const s = Math.min(t - q.t0, q.dur), done = t >= q.t1, N = { S: 'Soft', M: 'Medium', H: 'Hard', I: 'Intermediate', W: 'Wet', HS: 'Hypersoft', US: 'Ultrasoft', SS: 'Supersoft', SH: 'Superhard' }, b = c => `<i style="--c:${TYRE[c] || '#8b8f93'}"></i>${N[c] || ''}`; E.hidden = false; E.classList.toggle('done', done); E.innerHTML = `<b>≈ ${s.toFixed(1)} s</b><span>${q.st ? `${b(q.from)} → ${b(q.to)}` : 'No tyre change'}</span>`; }
  frame(t, cam) {
    if (!this.on) return; this.clock(t); const V = this.v, T = this.T, D = V.D, P = this.P, L = []; for (const c of V.cars3) { if (!c.vis || c.dist > 140) continue; const q = at(stopsOf(this.R, P, c.d), t, 2.6, 5); if (q) L.push({ c, q }); } L.sort((a, b) => a.c.dist - b.c.dist);
    this.rigs.forEach((r, i) => {
      const x = L[i], show = !!x; r.g.visible = show; for (const rr of [0, 1]) for (const sd of [0, 1]) for (const k of ['a', 'b', 'c']) if (!show) this.w[rr][k].setMatrixAt(i * 2 + sd, T.z); if (!show) return; const { c, q } = x, u = (t - q.t0) / q.dur, d = c.d, key = d.c + q.t0;
      if (r.key !== key) { r.key = key; const s = this.R.prog(d, (q.t0 + q.t1) / 2), y = V.lanes.base(d.i, (q.t0 + q.t1) / 2, s), o = P.at(s, y, {}), h = Math.atan2(o.te, -o.tn); r.g.position.set(o.e, o.u + .012, -o.n); r.g.rotation.set(0, h, 0); r.g.updateMatrixWorld(true); const out = P.pit.side > 0 ? 1 : -1; r.bm.scale.x = out; r.bm.position.x = out * .9; r.side = out; }
      const lift = .085 * smooth(.02, .13, u) * (1 - smooth(.84, .92, u)), jk = smooth(-.10, 0, u) * (1 - smooth(.90, 1.0, u)); r.jf.position.set(0, lift - .03, D.f + .95 + (1 - jk) * .1); r.jr.position.set(0, lift - .03, D.r - .72 - (1 - jk) * .55); r.jf.position.x = r.side * (1 - jk) * 1.9; r.jf.rotation.y = r.side * (1 - jk) * .9;
      r.l0.material.color.set(u < .93 ? '#ff2a1a' : '#1a0504').multiplyScalar(u < .93 ? 2.2 : 1); r.l1.material.color.set(u >= .93 ? '#2dff70' : '#04140a').multiplyScalar(u >= .93 ? 2 : 1);
      for (let k = 0; k < 4; k++) { const rr = k >> 1, sd = k & 1, hx = D.half - (rr ? D.wr : D.wf) / 2, sg = sd ? -1 : 1, z0 = rr ? D.r : D.f, uu = (u - LATE[k]) / .95, before = uu < .47, id = i * 2 + sd;
        // spare set: before the change the new wheel waits beside its corner, after it the old one lies there until the car has gone
        const px = hx + (before ? 1.12 : 1.18), pz = z0 + (before ? .72 : -.62); T.b.makeRotationFromEuler(T.e.set(0, 0, 0)); T.b.setPosition(sg * px, D.rad, pz); T.m.multiplyMatrices(r.g.matrixWorld, T.b); if (!q.st) T.m.copy(T.z); for (const a of ['a', 'b', 'c']) this.w[rr][a].setMatrixAt(id, T.m); this.w[rr].b.setColorAt(id, T.c.set(TYRE[before ? q.to : q.from] || '#8b8f93'));
        // wheel guns on their hoses, hanging from the boom
        const g = r.guns[k], on = q.st ? smooth(-.02, .05, uu) * (1 - smooth(.13, .20, uu)) + smooth(.66, .71, uu) * (1 - smooth(.80, .87, uu)) : 0, gx = hx + lerp(.92, .40, on), gy = lerp(1.15, D.rad + lift, on), gz = z0 + lerp(rr ? .55 : -.55, 0, on); g.m.position.set(sg * gx, gy, gz); g.m.rotation.set(on > .9 ? uu * 260 : 0, sd ? Math.PI : 0, 0); const len = 2.6 - gy; g.h.scale.set(1, len, 1); g.h.position.set(sg * gx, gy + len / 2, gz); }
    }); for (const o of this.w) { for (const k of ['a', 'b', 'c']) o[k].instanceMatrix.needsUpdate = true; o.b.instanceColor.needsUpdate = true; }
  }
}
/** tyres on the car at any moment, with the change made in the box and not at the end of the lap */
export function tyreAt(R, P, d, t, lap) { for (const q of stopsOf(R, P, d)) { const m = q.t0 + q.dur * .47; if (t > q.t0 - 70 && t < q.t1 + 70) return t < m ? q.from : q.to; } return d.laps.cmp[lap]; }
