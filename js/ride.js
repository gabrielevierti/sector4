// How a car rides: every wheel follows its own piece of road (bumps, kerbs, banking), the body floats on the four of them and arrives a moment
// later, the arms of the suspension stay between the two. Also the hands of the driver: a wheel is never turned in one clean movement, it is
// moved in small steps, corrected at the limit and kicked by the road. Everything depends only on place and time, so it is the same going backwards.
import { clamp, lerp, mod, smooth } from './util.js';
const h1 = n => { const q = Math.sin(n * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
export const n1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (h1(i) + (h1(i + 1) - h1(i)) * u) * 2 - 1; };
// short bumps under one wheel, in metres; streets are rougher than circuits
const bump = (s, l, k) => (n1(s / 6.3 + Math.round(l) * 7.3) * .0065 + n1(s / 1.9 + Math.round(l) * 13.1) * .0032 + 2.2 * Math.max(0, n1(s / 27 + 5) - .72) * .03 * n1(s / 1.1)) * k;
const H = [0, 0, 0, 0];
// where a driver looks: at the inside of the corner that comes, then along its exit. Angle from the nose of the car, left is positive.
// Every point ahead pulls the eyes towards its inner edge, the more the tighter the road is there, so the look moves without steps
export function apex(P, c, vel) {
  const o = c.apo ||= {}, fe = c.dir.x, fn = -c.dir.z, L = Math.max(34, Math.min(130, vel * .42)), kt = q => P.kappa(q); let S = 0, W = 0;
  for (let d = 6; d <= L; d += 4) { const s = c.s + d, k = kt(s), a = Math.abs(k); if (a < 1 / 700) continue; P.at(s, k > 0 ? P.tab(P.wl, s) - .6 : -P.tab(P.wr, s) + .6, o); const de = o.e - c.x, dn = o.n + c.z, w = Math.min(a * 60, 1.2) ** 1.5 * (d < 16 ? (d - 2) / 14 : 1) * Math.exp(-d / 55); S += w * Math.atan2(fe * dn - fn * de, fe * de + fn * dn); W += w; }
  const y = S / (W + .10); return .52 * Math.tanh(y / .52);
}
export function ride(W, D, c, s, y, v, a, ay, rough, out = c.rd ||= { h: [0, 0, 0, 0], t: [0, 0, 0, 0], y: 0, p: 0, r: 0 }) {
  const hf = D.half - .16, wb = D.f - D.r, y0 = W.byAt(s, y), g = smooth(1, 14, v), at = (ds, k) => { const z = k < 2 ? D.f : D.r, l = y + (k % 2 ? -hf : hf), q = s + z + ds; return W.byAt(q, l) - y0 + bump(q, l, rough) * g; };
  let b = 0, p = 0, r = 0; const M = 4; for (let m = 0; m < M; m++) { const ds = -v * .034 * m; for (let k = 0; k < 4; k++) H[k] = at(ds, k); b += (H[0] + H[1] + H[2] + H[3]) / 4; p += (H[0] + H[1] - H[2] - H[3]) / 2 / wb; r += (H[0] - H[1] + H[2] - H[3]) / 2 / (2 * hf); if (!m) for (let k = 0; k < 4; k++) out.h[k] = H[k]; }
  b /= M; p /= M; r /= M; const q = clamp(v / 90, 0, 1); b -= .009 * q * q; // pressed down by the air
  out.p = clamp(-p, -.2, .2) + clamp(-a * .00075, -.012, .022); out.r = clamp(r, -.4, .4) - clamp(ay * .0008, -.022, .022); out.y = b - p * (D.f + D.r) / 2; out.k = (out.h[0] - out.h[1]) - r * 2 * hf;
  for (let k = 0; k < 4; k++) { const z = k < 2 ? D.f : D.r, x = k % 2 ? -hf : hf; out.t[k] = clamp(out.h[k] - (out.y - Math.sin(out.p) * z + Math.sin(out.r) * x), -.05, .05); } return out;
}
// the moment the hands have reached: they move, wait, move again
export const handT = t => { const T = .17, k = Math.floor(t / T), u = t / T - k, j = .25 * h1(k); return T * (k + smooth(j, j + .6, u)); };
// corrections of the steering wheel, in radians
export function hand(t, seed, v, ay, a, wet, kick) {
  const q = clamp(Math.abs(ay) / 32, 0, 1) * smooth(4, 18, v), z = seed * 31.7, slide = Math.max(0, n1(t * .83 + z) - .45) * q * (a > 1 ? 1 : .35); return ((q * (3.4 * n1(t * 3.3 + z) + 2.1 * n1(t * 7.9 + z)) + .8 * n1(t * 5.1 + z) * smooth(10, 60, v)) * (1 + wet * .9) - Math.sign(ay) * slide * 24 * Math.abs(n1(t * 2.7 + z))) * Math.PI / 180 + clamp(kick * 4.5, -.07, .07);
}
