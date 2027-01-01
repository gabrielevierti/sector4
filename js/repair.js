// The position of the cars comes from their telemetry. Now and then the feed has holes, and a car would be drawn hundreds of metres
// from where it was. The official sector times say so: at the end of a sector every car must be on the same line. The laps that
// fail this test are drawn again from a good lap of the same driver, stretched so that each sector takes exactly its official time.

// where the first two sectors end, as a share of the lap: measured on the races with a clean feed
const LINES = { 'hungaroring|4.38': [.3979, .7496] }, OFF = 55, med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function repair(h) {
  const dt = h.dt, L = h.track.L, at = (d, k, t) => { const f = Math.min(Math.max(t / dt - d.a, 0), d.n - 1), i = Math.min(f | 0, d.n - 2), a = d[k]; return a[i] + (a[i + 1] - a[i]) * (f - i); }, S = [];
  for (const d of h.drivers) { const l = d.laps; l.t0.forEach((t0, i) => { const a = l.s1[i], b = l.s2[i], c = l.s3[i], t1 = l.t1[i]; if (i < 1 || t0 == null || t1 == null || !a || !b || !c || Math.abs(a + b + c - (t1 - t0)) > .4 || t0 / dt < d.a || t1 / dt > d.a + d.n - 1) return; const p0 = at(d, 's', t0); S.push({ d, i, t0, t1, a, b, c, p0, x: at(d, 's', t0 + a) - p0, y: at(d, 's', t0 + a + b) - p0, z: at(d, 's', t1 - .001) - p0, in: l.pin[i] != null, out: i > 0 && l.pin[i - 1] != null || l.pout[i] != null }); }); }
  const C = S.filter(q => !q.in && !q.out && Math.abs(q.z - L) < 60); if (C.length < 40) return 0; const ln = LINES[h.circuitId + '|' + Math.round(h.len * 100) / 100], l1 = ln ? ln[0] * L : med(C.map(q => q.x)), l2 = ln ? ln[1] * L : med(C.map(q => q.y)), err = q => Math.max(q.out ? 0 : Math.abs(q.x - l1), q.in && q.out ? 0 : Math.abs(q.y - l2)), good = C.filter(q => err(q) < 28).sort((a, b) => a.t1 - a.t0 - b.t1 + b.t0); if (good.length < 6) return 0;
  // a race where almost nothing passes the test must at least agree on the lines: otherwise leave it as it is
  if (!ln && good.length < C.length * .5) return 0;
  let n = 0; const ref = new Map(), refOf = d => { if (!ref.has(d)) ref.set(d, good.find(q => q.d === d) || good.find(q => q.d.team === d.team) || good[0]); return ref.get(d); }, src = new Map(), cp = d => { if (!src.has(d)) src.set(d, { a: d.a, n: d.n, s: d.s.slice(), v: d.v.slice(), rpm: d.rpm.slice(), thr: d.thr.slice(), lat: d.lat.slice(), f: d.f.slice() }); return src.get(d); };
  for (const q of S) {
    if (err(q) < OFF || Math.abs(q.z - L) > 60) continue; const d = q.d, r = refOf(d); if (q.t1 - q.t0 > 1.3 * (r.t1 - r.t0)) continue; // laps to the grid, or behind the safety car: a slow lap is not a stretched fast one
    const R = cp(r.d), D = cp(d), T = [q.t0, q.t0 + q.a, q.t0 + q.a + q.b, q.t1], U = [r.t0, r.t0 + r.a, r.t0 + r.a + r.b, r.t1], X = [0, l1, l2, q.z], O = [0, q.x, q.y, q.z], Z = [0, r.x, r.y, r.z], pit = [q.out, false, q.in]; n++;
    for (let i = Math.max(0, Math.ceil(q.t0 / dt) - d.a); i < d.n && (i + d.a) * dt <= q.t1; i++) {
      const t = (i + d.a) * dt, k = t < T[1] ? 0 : t < T[2] ? 1 : 2, u = (t - T[k]) / (T[k + 1] - T[k]); if (pit[k]) { d.s[i] = D.s[i] + (X[k] - O[k]) * (1 - u) + (X[k + 1] - O[k + 1]) * u; continue; }
      const w = U[k] + u * (U[k + 1] - U[k]), g = (U[k + 1] - U[k]) / (T[k + 1] - T[k]), m = Math.min(Math.max(Math.round(w / dt - R.a), 0), R.n - 1), e = (at(R, 's', w) - r.p0 - Z[k]) / (Z[k + 1] - Z[k]); d.s[i] = q.p0 + X[k] + e * (X[k + 1] - X[k]); d.v[i] = at(R, 'v', w) * g; d.rpm[i] = Math.max(4000, at(R, 'rpm', w) * Math.min(1, .35 + .65 * g)); d.thr[i] = R.thr[m]; d.lat[i] = R.lat[m]; d.f[i] = R.f[m] & 63 | D.f[i] & 192;
    }
    (d.fix ||= new Set()).add(d.laps.n[q.i]);
  }
  return n;
}
