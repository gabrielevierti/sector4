// What a drag does to a camera. On board and in the helmet it turns the head: pinch or wheel to get closer, double tap to go back.
// Any other camera is taken over: it becomes the free one that circles around the car, starting from the picture that was there.
import * as THREE from 'three';
import { clamp } from './util.js';

const IN = { helmet: 1, onboard: 1 }, UP = new THREE.Vector3(0, 1, 0);
export class Look {
  constructor(view, dom, first) {
    this.v = view; this.reset(); this.P = new Map(); let tap = 0, x0 = 0, y0 = 0, d0 = 0, moved = 0;
    const ok = () => view.mode !== 'orbit' && view.mode !== 'top' && view.focus && !view.hold && !view.fly, head = () => IN[view.mode], // with your own eyes: only there the drag turns a head
      free = () => { const inn = IN[view.sm]; this.reset(); view.setMode('orbit', !inn); return !inn; },
      // every other camera is let go as soon as you turn it: from where it is, it becomes yours, and the same gesture goes on
      take = e => { const L = [...this.P]; this.P.clear(); if (!free()) return; view.C.enabled = true; for (const [id, [x, y]] of L) dom.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, pointerType: e.pointerType, clientX: x, clientY: y, button: 0, buttons: 1, isPrimary: e.isPrimary, bubbles: false })); }, gap = () => { const [a, b] = [...this.P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    dom.addEventListener('pointerdown', e => { if (!ok() || e.button > 0) return; try { dom.setPointerCapture(e.pointerId); } catch { /* already gone */ } this.P.set(e.pointerId, [e.clientX, e.clientY]); if (this.P.size === 1) { x0 = e.clientX; y0 = e.clientY; moved = 0; } if (this.P.size === 2) d0 = gap() / this.t.z; });
    dom.addEventListener('pointermove', e => { const p = this.P.get(e.pointerId); if (!p || !ok()) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!head()) { moved = Math.max(moved, Math.hypot(dx, dy)); if (moved >= 6 || this.P.size === 2) take(e); return; } p[0] = e.clientX; p[1] = e.clientY; if (this.P.size === 2) { moved = 99; this.t.z = clamp(gap() / d0, ...this.range()); return; } moved = Math.max(moved, Math.hypot(e.clientX - x0, e.clientY - y0)); if (moved < 5) return; this.turn(dx / view.h, dy / view.h); if (first) { first(); first = null; } });
    const up = e => { if (!this.P.delete(e.pointerId)) return; if (moved < 8 && e.type === 'pointerup') { const n = performance.now(); if (n - tap < 330) { this.reset(true); tap = 0; } else tap = n; } }; dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up); dom.addEventListener('lostpointercapture', up);
    dom.addEventListener('wheel', e => { if (!ok()) return; e.preventDefault(); if (!head()) { if (free()) { view.C.enabled = true; dom.dispatchEvent(new WheelEvent('wheel', e)); } return; } this.t.z = clamp(this.t.z * Math.exp(-e.deltaY * .0012), ...this.range()); }, { passive: false });
  }
  range() { return IN[this.v.sm] ? [.75, 2.6] : this.v.sm === 'tv' ? [.5, 4] : [.35, 3.5]; }
  turn(dx, dy) {
    const t = this.t, m = this.v.sm, inn = IN[m], f = this.v.cam.fov * Math.PI / 180, k = inn || m === 'tv' ? f : 2.6; t.y += dx * k * (inn || m === 'tv' ? 1 : -1); t.p += dy * k * (inn || m === 'tv' ? 1 : .8);
    if (m === 'helmet') { t.y = clamp(t.y, -1.25, 1.25); t.p = clamp(t.p, -.55, .40); } else if (m === 'onboard') { t.p = clamp(t.p, -.9, .7); } else if (m === 'tv') { t.y = clamp(t.y, -1.6, 1.6); t.p = clamp(t.p, -.6, .6); } else t.p = clamp(t.p, -1.35, 1.35);
  }
  reset(soft) { this.t = { y: 0, p: 0, z: 1 }; if (soft && this.c) { const q = Math.PI * 2; this.c.y -= Math.round(this.c.y / q) * q; } else this.c = { y: 0, p: 0, z: 1 }; }
  get on() { const c = this.c; return Math.abs(c.y) + Math.abs(c.p) + Math.abs(c.z - 1) > 1e-4; }
  // before the camera of the view thinks: give it back the picture it had left
  before() { const s = this.s; if (!s) return; const c = this.v.cam; c.position.copy(s.p); c.quaternion.copy(s.q); c.fov = s.f; c.updateProjectionMatrix(); this.s = null; }
  step(dt) { const c = this.c, t = this.t, e = 1 - Math.exp(-dt * 16); c.y += (t.y - c.y) * e; c.p += (t.p - c.p) * e; c.z += (t.z - c.z) * e; }
  // after: turn it. The helmet turns its head by itself (helmet.js), because hands and wheel must stay where they are
  after(f, sh) {
    const v = this.v, m = v.sm, cam = v.cam, c = this.c; if (!f || !this.on && !sh || m === 'orbit' || m === 'top' || v.fly) return; this.s = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov };
    if (sh) { cam.rotateY(sh[0]); cam.rotateX(sh[1]); cam.rotateZ(sh[2]); } if (!this.on) { cam.updateMatrixWorld(); return; }
    if (IN[m] || m === 'tv') { cam.fov = clamp(2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) / c.z) * 180 / Math.PI, 2, 110); if (m !== 'helmet') { cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, c.y)); cam.rotateX(c.p); } }
    else {
      const p = new THREE.Vector3(f.x, f.y + .6, f.z), d = cam.position.clone().sub(p), fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), side = new THREE.Vector3().crossVectors(UP, d).normalize(), el = Math.asin(clamp(d.y / d.length(), -1, 1)), pi = clamp(el + c.p, .02, 1.50) - el, q = new THREE.Quaternion().setFromAxisAngle(UP, c.y).multiply(new THREE.Quaternion().setFromAxisAngle(side, -pi));
      d.applyQuaternion(q).multiplyScalar(1 / c.z); { const far = v.far() * .85; if (d.length() > far) { d.setLength(far); this.t.z = Math.max(this.t.z, c.z); } } const at = p.clone().add(d), gy = v.world.height(at.x, at.z) + .4; if (at.y < gy) at.y = gy; cam.position.copy(at); fw.applyQuaternion(q); const k = clamp(Math.abs(c.y) * 1.2 + Math.abs(c.p) * 1.5, 0, 1), to = p.clone().sub(at).normalize(); fw.lerp(to, k).normalize(); cam.up.copy(UP); cam.lookAt(at.x + fw.x, at.y + fw.y, at.z + fw.z);
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
