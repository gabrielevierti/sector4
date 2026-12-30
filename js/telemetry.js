// Full live telemetry: measured and estimated values of the two drivers, side by side
import { S, colA, colB, tyreCol, pick } from './main.js';
import { el, esc, clamp, lerp, fmtLap, upper } from './util.js';
import { t, nf } from './text.js';
import { derive, wheelLoads } from './physics.js';
import { ggPlot } from './charts.js';

const WHEEL = `<svg viewBox="0 0 100 100"><g class="wh" style="transform-origin:50px 50px"><path d="M16 34Q18 24 30 24H70Q82 24 84 34L90 58Q90 74 76 74L68 68H32L24 74Q10 74 10 58Z" fill="#2b2e32" stroke="#6b6e73" stroke-width="3"/><rect x="36" y="32" width="28" height="15" rx="2" fill="#101113"/><rect class="led" x="36" y="26.500" width="28" height="2.600" rx="1" fill="#3a3d41"/><circle cx="27" cy="42" r="3.600" fill="#e23b2e"/><circle cx="73" cy="42" r="3.600" fill="#3fae49"/><circle cx="27" cy="54" r="3" fill="#f2c51b"/><circle cx="73" cy="54" r="3" fill="#4f94ee"/><circle cx="43" cy="57" r="4" fill="#101113" stroke="#6b6e73"/><circle cx="57" cy="57" r="4" fill="#101113" stroke="#6b6e73"/><rect x="48" y="20" width="4" height="7" fill="#f1efe9"/></g></svg>`;
const CARW = `<svg viewBox="0 0 100 100"><path d="M46 8h8l4 26 5 14v24l-6 16H43l-6-16V48l5-14z" fill="#33363a"/><path d="M22 12h56v5H22zM28 88h44v6H28z" fill="#33363a"/>${[[12, 20, 0], [74, 20, 1], [10, 64, 2], [74, 64, 3]].map(([x, y, i]) => `<rect class="w${i}" x="${x}" y="${y}" width="${i < 2 ? 14 : 16}" height="24" rx="3" fill="#5a5d62"/>`).join('')}</svg>`;

export function initTele(H) {
  const NM = { S: 'Soft', M: 'Medium', H: 'Hard', I: 'Intermediate', W: 'Wet', HS: 'Hypersoft', US: 'Ultrasoft', SS: 'Supersoft', SH: 'Superhard' }; let cards = [], key = '', T0 = null, tick = 0;
  const card = k => { const d = S[k]; if (!d) return null; const c = k === 'A' ? colA() : colB(), W = el('section'); W.style.setProperty('--c', c); W.innerHTML = `<div class="dh"><i></i><div><b>${esc(d.fn)} ${esc(d.ln)}</b><span>${esc(d.team)}</span></div><span class="n">${esc(d.num)}</span></div><div class="tri"><figure><canvas class="gg"></canvas><b class="gv"></b>G <span class="es">${t('est')}</span></figure><figure>${WHEEL}<b class="wv"></b>${t('wheel')} <span class="es">${t('est')}</span></figure><figure>${CARW}<b class="lv"></b>${t('loads')} <span class="es">${t('est')}</span></figure></div>`; return { W, d, c, k, q: s => W.querySelector(s), gg: [], v: [] }; };
  const build = () => { key = `${S.A?.c}|${S.B?.c}`; cards = [card('A'), card('B')].filter(Boolean); T0 = el('table', 'kv ab'); H.replaceChildren(...cards.map(c => c.W), T0); }; build();
  return { frame(tt, gh) {
    if (`${S.A?.c}|${S.B?.c}` !== key) build(); const R = S.race, P = S.path, slow = ++tick % 8 === 0 || !S.play || tick < 3;
    for (const C of cards) {
      const d = C.d, g = gh?.find((x, n) => x.d === d && n === (C.k === 'A' ? 0 : 1)) || null, T = g ? g.t : tt, E = derive(R, P, d), over = T > d.end, f = R.idx(d, T), i = f | 0, u = f - i, j = Math.min(i + 1, d.n - 1), L = A => A[i] + (A[j] - A[i]) * u, rpm = over ? 0 : L(d.rpm), bf = L(E.bforce);
      const ax = over ? 0 : L(E.ax), ay = over ? 0 : L(E.ay), st = over ? 0 : L(E.steer); C.q('.wh').style.transform = `rotate(${(-st * E.STEER).toFixed(1)}deg)`; C.q('.wv').textContent = `${nf(Math.abs(st * E.STEER))}°`; C.q('.led').setAttribute('fill', rpm > 11500 ? '#c77dff' : rpm > 10800 ? '#e23b2e' : rpm > 9800 ? '#3fae49' : '#3a3d41');
      C.gg.push([ay, ax]); if (C.gg.length > 46) C.gg.shift(); ggPlot(C.q('.gg'), [{ p: C.gg, c: C.c }], 6, ['brake', 'accel']); C.q('.gv').textContent = nf(Math.hypot(ax, ay), 1);
      const wl = wheelLoads(R, d, E, i), mx = 1500; wl.forEach((w, n) => { const k = clamp(w / mx, 0, 1); C.q('.w' + n).setAttribute('fill', `rgb(${lerp(70, 252, k) | 0},${lerp(74, 150, k) | 0},${lerp(80, 40, k) | 0})`); }); C.q('.lv').textContent = nf(wl.reduce((a, b) => a + b, 0)) + ' kg';
      if (slow) { const li = g ? g.li : R.lapIndex(d, Math.min(T, d.end)), Lp = d.laps, c = Lp.cmp[li], hw = L(E.hw); C.v = [[t('tyre'), `<span class="sw" style="--c:${tyreCol(c)};border-radius:50%"></span>${NM[c] || '–'} ${Lp.life[li] ?? ''}`], [t('rpm'), nf(rpm)], [t('slope'), nf(E.slope[i], 1) + '%'], null, [t('steer'), nf(Math.abs(st), 1) + '°'], [t('ax'), nf(ax, 1)], [t('ay'), nf(Math.abs(ay), 1)], [t('power'), nf(Math.round(L(E.power) / 5) * 5) + ' kW'], [t('bforce'), nf(bf, 1) + ' kN'], [t('down'), nf(Math.round(L(E.down) / 98.1) * 10) + ' kg'], [t('drag'), nf(L(E.drag) / 1000, 1) + ' kN'], [t('grip'), nf(L(E.grip)) + '%'], [t('hw'), (hw < 0 ? '−' : '') + nf(Math.abs(hw), 1) + ' km/h']]; }
    }
    if (slow && cards[0]?.v.length) { const n = cards.length + 1, hd = x => `<tr class="hd"><td>${x}</td>${cards.map(c => `<td><span class="sw" style="--c:${c.c}"></span>${c.d.c}</td>`).join('')}</tr>`; T0.innerHTML = '<tbody>' + hd(t('meas')) + cards[0].v.map((r, k) => r ? `<tr><td>${r[0]}</td>${cards.map(c => `<td>${c.v[k]?.[1] ?? ''}</td>`).join('')}</tr>` : hd(t('est')[0].toUpperCase() + t('est').slice(1))).join('') + '</tbody>'; }
  } };
}
