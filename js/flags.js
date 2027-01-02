// Why the flag is out. Race control says which marshal post waves it; here it becomes a sentence: what happened, where, how long it lasts.
// Who is to blame comes from what the cars did (events.js) and, when nothing is found there, from the messages
import { story, place } from './events.js';
import { mod } from './util.js';

const N = d => d.ln, cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
/** the stretches with a flag or a safety car, those a few seconds apart taken as one: { a, b, k: 2 yellow, 4 safety car, 6 virtual, steps, why, at } */
export function neutral(R, P) {
  if (R.neu) return R.neu; const o = R.neu = [], H = R.h.status; if (R.timed) return o; let g = null;
  H.forEach(([t, x], i) => { const e = H[i + 1]?.[0] ?? R.dur; if (x === '1' || x === '5') { if (g && (x === '5' || e - t > 6)) { o.push(g); g = null; } return; } if (R.sc0 && e <= R.sc0[1]) return; (g ||= { a: t, steps: [] }).b = e; g.steps.push([t, e, x === '7' ? '6' : x]); }); if (g) o.push(g);
  const E = story(R, P); for (const q of o) {
    q.k = q.steps.some(s => s[2] === '4') ? 4 : q.steps.some(s => s[2] === '6') ? 6 : 2; const c = []; for (const x of E.crash) if (x.t > q.a - 40 && x.t < q.a + 25) c.push([Math.abs(x.t - q.a + 4) - 14, `${N(x.d)} ${x.crash ? 'crashes' : 'stops'} ${/^the/.test(place(R, x.s)) ? 'on' : 'at'} ${place(R, x.s)}`, x.s]); for (const x of E.spin) if (x.t > q.a - 22 && x.t < q.a + 10) c.push([Math.abs(x.t - q.a + 4), `${N(x.d)} ${x.full ? 'spins' : 'goes off'} ${/^the/.test(place(R, x.s)) ? 'on' : 'at'} ${place(R, x.s)}`, x.s]);
    c.sort((a, b) => a[0] - b[0]); const M = R.h.msg.filter(m => m[0] > q.a - 6 && m[0] < Math.min(q.b, q.a + 120)), T = M.map(m => /(MARSHALS|RECOVERY VEHICLE|DEBRIS|INCIDENT|CAR \d+ \(\w+\) (?:STOPPED|OFF TRACK)[^.]*?).*?TURN (\d+)/.exec(m[2])).find(Boolean), S = R.h.msg.filter(m => /YELLOW/.test(m[3] || '') && m[4] && m[0] > q.a - 3 && m[0] < q.a + 6).map(m => m[4]), ms = S.length && R.T.msec?.find?.(x => x[0] === Math.max(...S));
    if (c.length) { q.why = c[0][1]; q.at = place(R, c[0][2]); } else if (T) { q.at = `turn ${T[2]}`; q.why = `${/MARSH/.test(T[1]) ? 'Marshals on the track' : /RECOV/.test(T[1]) ? 'A recovery vehicle on the track' : /DEBRIS/.test(T[1]) ? 'Debris on the track' : 'An incident'} at turn ${T[2]}`; } else if (ms) { q.at = place(R, mod(ms[1], R.L)); q.why = `Trouble ${/^the/.test(q.at) ? 'on' : 'at'} ${q.at}`; } else if (S.length) q.at = `marshal post ${Math.max(...S)}`;
    if (!q.why && q.k > 2 && R.wet(q.a) > .45) q.why = 'Too much water on the track';
    if (q.at) q.at = cap(q.at.replace(/^the /, ''));
  } return o;
}
export const flagAt = (R, P, t) => neutral(R, P).find(q => t >= q.a && t < q.b) || null;
