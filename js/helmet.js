// The view from inside the helmet: where the head is, what it sees, the visor, the drops on it, the mirrors. Driver, wheel and cockpit are those of driver.js.
// Everything here is drawn in a second pass on top of the scene, in the frame of the car. Hands turn with the steering estimated from speed and curvature;
// lights, gears and numbers on the wheel come from the telemetry.
import { handT, apex } from './ride.js';
import * as THREE from 'three';
import { clamp, lerp, mod, smooth, fmtLap } from './util.js';
import { nf } from './text.js';
import { derive } from './physics.js';
import { driveOf } from './drive.js';
import { Drops } from './drops.js';
import { Driver, hurry } from './driver.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), EYE = V(.080, .746, -.050);
// a wheel can only be turned so far without letting go of it
export const soft = a => .92 * Math.tanh(a / .92);
const TC = { S: '#ff4b3e', M: '#ffd23c', H: '#f2f3f4', I: '#43d17a', W: '#4aa3ff' };

export class Helmet {
  constructor(view) { this.v = view; this.cam = new THREE.PerspectiveCamera(60, 1, .03, 4); this.ready = false; }
  // called when the parts exist (see View.crew): puts the scene together, still out of sight
  build(kit) {
    const S = this.scene = new THREE.Scene(), v = this.v, D = this.D = new Driver(kit, true); S.add(D.o); this.un = D.un; this.sun = new THREE.DirectionalLight('#fff', 3); S.add(this.sun, this.sun.target); this.sky = new THREE.HemisphereLight('#cfd8e4', '#26272a', .5); S.add(this.sky); this.scene.environment = v.scene.environment;
    // ---- the two mirrors show what is behind
    this.mir = [1, -1].map(sd => { const rt = new THREE.WebGLRenderTarget(448, 160, { type: THREE.HalfFloatType, samples: 2 }), g = new THREE.PlaneGeometry(.163, .056).rotateY(Math.PI), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: rt.texture, color: '#c9ced4' })); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); m.position.set(.565 * sd, .742, .4985); (this.mg ||= new THREE.Group()).add(m); S.add(this.mg); const c = new THREE.PerspectiveCamera(15, 2.8, .25, 1500); return { sd, rt, c, m }; }); this.mk = 0;
  }
  hurry() { if (!this.ready) hurry(); }
  // what the head does: it leans with the corner, dips under braking, trembles with speed, and looks where the road goes
  pose(f, d, t, cam) {
    const v = this.v, R = v.race, P = v.path, E = derive(R, P, d), i = clamp(R.idx(d, t), 0, d.n - 2), i0 = Math.floor(i), u = i - i0, at = A => { let s = 0, w = 0; for (let k = -2; k <= 3; k++) { const j = clamp(i0 + k, 0, d.n - 1), g = Math.exp(-((k - u) ** 2) / 2.2); s += A[j] * g; w += g; } return s / w; }, vel = R.val(d, 'v', t), q = smooth(60, 330, vel), ax = clamp(at(E.ax) / 2, -3, 1), ay = clamp(at(E.ay) / 2, -3, 3);
    { const [pt, pr, pb, pl] = v.pad || [0, 0, 0, 0]; this.asp = (v.w - pl - pr) / Math.max(80, v.h - pt - pb); } // on a tall screen the head turns a little to the wheel
    let yaw = f.dir ? apex(P, f, vel) : 0; if (yaw > .40) yaw = .40; this.yw = yaw; const rnd = (a, b) => Math.sin(t * a) * .6 + Math.sin(t * b + 1.3) * .4;
    const lk = v.look0?.c || { y: 0, p: 0 }; const e = V(EYE.x + ay * .0035, EYE.y - .002 * Math.abs(ay) + q * .0009 * rnd(83, 131), EYE.z - ax * .0045), a = new THREE.Euler(.172 - ax * .010 + q * .0016 * rnd(71, 113), Math.PI - .058 - .22 * smooth(1.15, .55, this.asp || 1.7) + yaw * .86, .112 - ay * .034 + q * .0010 * rnd(57, 97), 'YXZ'); a.y += lk.y; a.x -= lk.p; a.x = -a.x; this.rl = ay * .034 + .128; this.loc = { e, q: new THREE.Quaternion().setFromEuler(a) }; f.o.updateMatrixWorld(true); cam.position.copy(e).applyMatrix4(f.hi.matrixWorld); cam.quaternion.copy(f.o.quaternion).multiply(f.hi.quaternion).multiply(this.loc.q); const [pt, , pb] = v.pad || [0, 0, 0, 0], H = v.h / Math.max(80, v.h - (pt + pb) * .92), fov = Math.min(this.asp < .9 ? 92 : 84, 2 * Math.atan(Math.max(.425, .775 / this.asp) * (.97 + .09 * (v.vk || 0)) * H) * 180 / Math.PI); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  frame(f, d, t) {
    const v = this.v, R = v.race, E = this.E ||= {}, S = this.scene, w = v.world; driveOf(R, d).at(t, E); const c = this.cam; c.position.copy(this.loc.e); c.quaternion.copy(this.loc.q); { const e = c.projectionMatrix.copy(v.cam.projectionMatrix).elements, n = .03, a = 4; e[10] = -(a + n) / (a - n); e[14] = -2 * a * n / (a - n); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } c.updateMatrixWorld(); { const [pt, pr, pb, pl] = v.pad || [0, 0, 0, 0]; { const s = (this.sv ||= new THREE.Vector3()).copy(w.sun.position).sub(w.sun.target.position).normalize(), nt = w.night || 0, vi = (1 - nt) * smooth(1.2, 6, w.sun.intensity) * (1 - .9 * (f.tn || 0)); s.transformDirection(v.cam.matrixWorldInverse); const z = -s.z, e = v.cam.projectionMatrix.elements, H = v.post.fin.uniforms; H.hs.value.set((s.x * e[0] / Math.max(.15, z) - e[8]) * .5 + .5, (s.y * e[5] / Math.max(.15, z) - e[9]) * .5 + .5, vi * smooth(-.1, .5, z), nt); H.hd.value = f.s; }
      v.post.fin.uniforms.hl.value = -this.rl * 1.15 - this.yw * .14; v.post.fin.uniforms.hr.value.set(.5 + (pl - pr) / 2 / v.w, .485 + (pb - pt) / 2 / v.h, 1 - (pl + pr) / v.w * .5, 1 - (pt + pb) / v.h * .80); }
    const ea = derive(R, v.path, d), i = clamp(R.idx(d, t), 0, d.n - 2), i0 = Math.floor(i), hi = clamp(R.idx(d, handT(t)), 0, d.n - 2), h0 = Math.floor(hi), st = lerp(ea.steer[h0], ea.steer[h0 + 1], hi - h0) * ea.STEER * Math.PI / 180 * (v.cars3[f.d.i].ps?.skid ? -.6 : 1) + (f.hand || 0), sh = clamp(1 - (f.tn || 0) * .75, .2, 1); { const U = v.post.fin.uniforms, li = R.lapIndex(d, t), ag = d.laps.life?.[li] ?? 0, st0 = d.laps.stint?.[li]; void st0; U.hg.value = clamp(ag / 28, 0, 1); } const D = this.D; 
    { const s = E.brk ? 1 : 0, dl = clamp(Math.abs(t - (this.lt ?? t)) * 14, 0, 1); this.lt = t; this.kb = (this.kb ?? s) + (s - (this.kb ?? s)) * (dl || 1); D.set(soft(st), this.kb, E.thr / 100); }
    D.shift(E.since, E.up);
    this.un.uWr.value = clamp(Math.max(w.u.uRain.value * 1.3, w.u.uWet.value * .6), 0, 1); D.wdm.visible = this.un.uWr.value > .02; D.wd.uniforms.t.value = mod(t, 2000); D.wd.uniforms.L.value = clamp(w.sun.intensity * .3 + .25, .3, 1.2); { // water on the visor, moved by the race clock: it stops with the replay
      const U = v.post.fin.uniforms, rn = clamp(w.u.uRain.value * 1.6, 0, 1) * (1 - (f.tn || 0)), on = this.un.uWr.value > .02, h = U.hr.value; U.dk.value = on ? 1 : 0; if (on) { this.dr ||= new Drops(); const dt = this.dt0 == null || this.dd !== d ? 0 : t - this.dt0; if (dt < 0 || dt > 2 || this.dd !== d) this.dr.fill = true; const i1 = clamp(i0, 0, d.n - 1); this.dr.step(clamp(dt, 0, .12), Math.max(rn, this.un.uWr.value * .12), R.val(d, 'v', t), ea.ax[i1], ea.ay[i1], clamp(v.w * h.z / (v.h * h.w), .8, 3)); U.dr.value = this.dr.tex; } this.dt0 = t; this.dd = d; }
    // light of the scene, brought into the frame of the car
    const iq = (this.iq ||= new THREE.Quaternion()).copy(f.o.quaternion).invert(); this.sun.position.copy(w.sun.position).sub(w.sun.target.position).normalize().applyQuaternion(iq).multiplyScalar(3); this.sun.color.copy(w.sun.color); const rl = v.realOn; this.sun.intensity = w.sun.intensity * sh * (rl ? .40 : .55); this.sky.intensity = (rl ? .24 : .34) * sh; S.environment = v.scene.environment; S.environmentIntensity = (v.scene.environmentIntensity ?? 1) * sh * (rl ? .42 : .6); S.environmentRotation.setFromQuaternion(iq);
    if (this.tm !== d) { this.tm = d; D.dress(f); } D.lights(E.rpm, t); const key = Math.floor(t * 12); if (key !== this.sk || d !== this.sd) { this.sk = key; this.sd = d; this.screen(d, t, E, ea.ax[i0], ea.ay[i0]); }
  }
  rear(f) { // one mirror every second frame, in turn, and only what can be told apart in a palm of glass
    if (!this.ready || this.v.isLite || (this.rk = (this.rk || 0) + 1) % 2) return; const v = this.v, R = v.R, m = this.mir[this.mk ^= 1], u = v.world.u, k = u.uRK?.value; m.c.position.set(.565 * m.sd, .80, .30).applyMatrix4(f.o.matrixWorld); m.c.quaternion.copy(f.o.quaternion).multiply((this.mq ||= new THREE.Quaternion()).setFromEuler(new THREE.Euler(-.035, m.sd * .10, 0, 'YXZ'))); m.c.updateMatrixWorld(); const a = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; if (u.uRK) u.uRK.value = 0; R.setRenderTarget(m.rt); R.autoClear = true; { const W = v.world, H = this.hid ||= [...(W.stacks || []).map(q => q.M), ...(W.edge3 || []).map(q => q.M), ...(W.pitM || []), W.pitG, W.real?.tw].filter(Boolean), on = []; for (const q of [...H, ...(v.men || []).map(q => q.o)]) if (q.visible) { q.visible = false; on.push(q); } R.render(v.scene, m.c); for (const q of on) q.visible = true; } R.setRenderTarget(null); R.shadowMap.autoUpdate = a; if (u.uRK) u.uRK.value = k;
  }
  screen(d, t, E, ax, ay) {
    const R = this.v.race, li = R.lapIndex(d, t), g = R.flag(d, t), F = +R.status(t), o = R.order(t), p = o.findIndex(q => (q.d || q) === d), a = p > 0 ? o[p - 1].d || o[p - 1] : null, L = d.laps, last = li > 0 ? L.t?.[li - 1] ?? (L.t0[li] - L.t0[li - 1]) : null, gp = p > 0 ? o[p].int : null, cmp = String(L.cmp?.[li] || '')[0]?.toUpperCase();
    this.D.screen({ flag: F === 5 ? '#d92d2d' : F > 1 ? '#e6b800' : null, pit: g & 64, gear: E.gear, v: nf(R.val(d, 'v', t)), lap: String(L.n[li] ?? ''), pos: p < 0 ? '–' : 'P' + (p + 1), last: last > 0 && last < 600 ? fmtLap(last) : '–', gn: a ? 'AHEAD ' + a.c : 'AHEAD', gap: gp != null && isFinite(gp) ? '+' + gp.toFixed(3) : '–', gc: '#f2f3f4', rpm: nf(Math.round(E.rpm / 50) * 50), hot: E.rpm > 11500, age: String(L.life?.[li] ?? '–'), tc: TC[cmp] || '#f2f3f4', wn: R.era === 2026 ? 'WING' : 'DRS', wing: d.wing?.[Math.floor(R.idx(d, t))], g: Math.hypot(ax, ay).toFixed(1).replace('NaN', '0'), thr: E.thr / 100, brk: E.brk, note: F === 5 ? 'RED FLAG' : F === 4 ? 'SAFETY CAR' : F === 6 || F === 7 ? 'VIRTUAL SAFETY CAR' : F > 1 ? 'YELLOW FLAG' : g & 64 ? 'PIT LIMITER' : d.c + '  ' + (d.ln || '').toUpperCase() });
  }
  dispose() { this.dr?.dispose(); this.D?.dispose(); this.mir?.forEach(m => { m.rt.dispose(); m.m.geometry.dispose(); }); }
}
