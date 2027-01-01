// Trackside TV cameras. Each one covers a stretch of the lap and stands where it can really see the cars there:
// walls, buildings, tunnels and the other parts of the circuit are all checked before a place is chosen.
import * as THREE from 'three';
import { clamp, mod } from './util.js';
export function tvSpots(world, P, race) {
  const all = race.T.corners.map(c => c[1]), K = [...all]; for (let i = 0; i < K.length; i++) { const a = K[i], b = K[(i + 1) % K.length] + (i === K.length - 1 ? P.L : 0), m = Math.floor((b - a) / 420); for (let k = 1; k <= m; k++) all.push(mod(a + (b - a) * k / (m + 1), P.L)); }
  for (const t of world.places.tun || []) { all.push(mod(t.s0 + 60, P.L), mod(t.s1 - 25, P.L)); if (t.long) for (let x = 172, n = mod(t.s1 - t.s0, P.L); x < n - 125; x += 111) all.push(mod(t.s0 + x, P.L)); }
   all.sort((a, b) => a - b); const S = []; for (const s of all) if (!S.length || s - S[S.length - 1] >= 110) S.push(s);
  const ray = new THREE.Raycaster(), solid = [...(world.places.solid || []), ...(world.pitM || [])], A = new THREE.Vector3(), D = new THREE.Vector3(), o = {}; for (const m of solid) { m.updateMatrixWorld(); m.geometry.computeBoundingSphere(); }
  // the circuit itself: a body from the floor up to the asphalt, with a wall more than a metre high along both edges
  let net = false; const track = (a, b) => { net = false; const len = a.distanceTo(b), n = Math.max(2, Math.ceil((len - 7) / 3)); for (let k = 0; k < n; k++) { const u = k * 3 / len, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u, sh = world.standTop?.get(Math.floor(x / 4) * 100003 + Math.floor(z / 4)); if (sh != null && y < sh) return true; { const F = world.real?.fine?.get(Math.floor(x / 2.5) * 100003 + Math.floor(z / 2.5)); if (F && y < world.ground(x, z) + F + .5) return true; } const [j, d] = world.nearest(x, -z, 2); if (j < 0) continue; const L = (x - P.E[j]) * P.tn[j] * -1 + (-z - P.N[j]) * P.te[j], h = L > 0 ? P.wl[j] + world.runL[j] : P.wr[j] + world.runR[j]; if (d > h + 1.5) continue; const top = P.U[j] + (d > h - 1.2 ? 1.35 : -.2), low = world.bridge[j] === 1 ? P.U[j] - 1.5 : -1e9; if (y < top && y > low) return true; if (d > h - 1.2 && y > P.U[j] && y < P.U[j] + 4.2 && world.fenced?.(j, L > 0 ? 1 : -1)) net = true; } return false; };
  const sees = (c, s) => { P.at(s, P.tab(P.rl, s), o); A.set(o.e, o.u + .35, -o.n); if (track(c, A)) return false; const d = c.distanceTo(A); ray.set(c, D.copy(A).sub(c).divideScalar(d)); ray.far = d - 1.5; return !ray.intersectObjects(solid, false).length; };
  return S.map((s, n) => {
    const from = S[(n + S.length - 1) % S.length] + 70, len = mod(s + 70 - from, P.L) || P.L, W = []; for (let k = 0; k < 9; k++) W.push(mod(from + len * (k + .5) / 9, P.L));
    let best = null; const i0 = mod(Math.round(s / P.step), P.n), sd0 = world.kS[i0] > 0 ? -1 : 1, h0 = 6.4 + n % 3 * 1.9, tun = world.places.inside(s).k > .5, C = [];
    if (tun) for (const ds of [0, 20, -20]) for (const sd of [sd0, -sd0]) C.push([ds, sd, 4.3, -.9]); for (const [h, w] of [[h0, 1.7], [h0 + 5, 1.7], [12, .5], [17, 0], [25, 4]]) for (const sd of [sd0, -sd0]) for (const ds of h < 13 ? [0, -35, 30] : [0, -45]) C.push([ds, sd, h, w]);
    for (const [ds, sd, h, w] of C) { const q = mod(s + ds, P.L), i = mod(Math.round(q / P.step), P.n), a = world.p3(i, sd * ((sd > 0 ? P.wl[i] : P.wr[i]) + world.run(i, sd) + w)), p = new THREE.Vector3(a[0], (w < 0 ? P.U[i] : Math.max(a[1], P.U[i])) + h, a[2]); const v = W.reduce((k, x) => k + (sees(p, x) ? net ? .45 : 1 : 0), 0) / W.length; if (!best || v > best.v + .08) best = { s, p, v }; if (v === 1) break; }
    // the stretch of road this camera sees without a break: a metres of the lap where it begins, len how long it is
    { const [j] = world.nearest(best.p.x, -best.p.z, 3), q = (j < 0 ? s : j * P.step); let a = 0, b = 0, miss = 0; for (let k = 0; k <= 26; k++) { if (sees(best.p, mod(q - k * 18, P.L))) { a = k * 18; miss = 0; } else if (++miss > 1) break; } miss = 0; for (let k = 1; k <= 11; k++) { if (sees(best.p, mod(q + k * 18, P.L))) { b = k * 18; miss = 0; } else if (++miss > 1) break; } best.a = mod(q - a, P.L); best.len = a + b; }
    return best;
  });
}
