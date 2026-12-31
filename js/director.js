// The gallery of a broadcast: who chooses the picture when the camera is TV. A shot stays until it has told something; trackside cameras
// take turns with the helicopter and the cameras on the car, and nothing is cut to that could not stay on air for a few seconds.
import { mod } from './util.js';
const PLAN = ['tv', 'heli', 'tv', 'onboard', 'tv', 'heli', 'tv', 'front', 'tv', 'tv', 'onboard'], LAST = { heli: 9, onboard: 8, front: 5.5 }, MIN = 4.2, MAX = 13;
export class Director {
  constructor(V) { this.V = V; this.off(); }
  off() { this.D = null; this.n = 0; this.V.shot = null; }
  /** seconds a trackside camera still sees a car that is at s and goes at v (m/s); 0 when it does not see it */
  left(c, s, v) { const L = this.V.path.L, p = mod(s - c.a, L); return p < c.len ? (c.len - p) / v : 0; }
  // f: the followed car, t: race time. True when the picture has just been changed
  frame(f, t, rate) {
    const V = this.V; if (V.mode !== 'tv' || !f) { if (this.D || V.shot) this.off(); return false; }
    const k = Math.max(.1, rate), v = Math.max(16, V.race.val(f.d, 'v', t) / 3.6), D = this.D, s = f.s, lost = !D || D.d !== f.d || t < D.now - .01 || t - D.now > 2.5 * Math.max(1, k); // moved along the race, or somebody else is followed
    if (lost) this.n = 0; const age = D ? (t - D.t) / k : 0, seen = D?.kind === 'tv' ? this.left(D.cam, s, v) : 1; if (D) D.now = t;
    if (!lost && (D.kind === 'tv' ? seen > 0 && age < MAX : age < D.dur)) return false;
    const hurt = f.ps && f.ps.e.k !== 'touch', in1 = q => V.world.places.inside(mod(s + v * q, V.path.L)), tun = [0, 3, 6].some(q => { const a = in1(q * Math.min(k, 3)); return a.k > .5 && a.long; });
    const best = m => { let b = null, bk = m; for (const c of V.tv) { if (c === D?.cam && !lost) continue; const l = Math.min(this.left(c, s, v) / k, 9); if (l > bk) { bk = l; b = c; } } return b; };
    let kind = PLAN[this.n % PLAN.length], cam = null; if (hurt) kind = 'tv';
    if (kind === 'tv') { cam = best(lost ? 2 : MIN); if (!cam) { if (!lost && D.kind !== 'tv' && age < D.dur + 4 && !(D.kind === 'heli' && tun)) return false; kind = D?.kind === 'heli' || this.was === 'heli' && !lost ? 'onboard' : 'heli'; } else this.n++; } else this.n++;
    if (kind === 'heli' && tun) kind = 'onboard'; if (kind === D?.kind && kind !== 'tv' && !lost) kind = kind === 'onboard' ? tun ? 'front' : 'heli' : 'onboard'; if (hurt && kind !== 'tv') kind = 'heli';
    const j = this.j = ((this.j || 0) + 1) % 7; if (kind !== 'tv') this.was = kind; this.D = { d: f.d, kind, cam, t, now: t, dur: (LAST[kind] || 0) * (.9 + .05 * j) };
    V.shot = kind; V.shotN = (V.shotN || 0) + 1; if (cam) V.tvc = cam; V.tvH = { sd: j & 1 ? 1 : -1, h: [46, 34, 62][j % 3], b: [38, 30, 26][j % 3] }; V.snap = true; V.look0.reset(); return true;
  }
}
