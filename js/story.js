// Race story: everything that happened, one line each, with a button that takes the replay there with the right camera
import { S, pick, seek, stopDuel, setAB, setCam, play, setRate } from './main.js';
import { el, esc, store, onDark, fmtClock } from './util.js';
import { moments, highlights } from './moments.js';
import { ico, KIND } from './home.js';
import { t } from './text.js';

// takes the replay a few seconds before a moment, with its drivers selected. watch: keeps the speed of the moment for slow motion
export function goMoment(m) { const R = S.race; if (S.ghost) stopDuel(); if (m.d) setAB(m.d, m.q || (S.B !== m.d ? S.B : S.A)); const V = S.view; S.moment = m; seek(m.t - (m.lead ?? 4)); V.focus = m.d || V.focus; setCam(m.cam || 'tv'); V.snap = true; if (m.cam === 'orbit' && m.d) V.setFocus(m.d, true); setRate(m.rate || 1); play(true); if (document.scrollingElement.scrollTop > 200) scrollTo({ top: 0, behavior: 'smooth' }); }
const F = [['top', 'Highlights'], ['pass', 'Overtakes'], ['stop', 'Pit stops'], ['cut', 'Undercuts'], ['crash', 'Incidents'], ['odd', 'Odd moments']], IN = { crash: ['crash', 'spin', 'touch', 'inc', 'halt'], pass: ['pass'], stop: ['stop'], cut: ['cut'], odd: ['odd'] };
export function storyPanel(pane, btn) {
  const R = S.race, M = moments(R, S.path); let f = store.get('stf', 'top'), who = 'all', first = store.get('stl1', false), lim = 40; const top = el('div', 'tb'), box = el('div', 'ls st'), nt = el('p', 'nt'); const cnt = k => k === 'top' ? '' : ` ${M.filter(m => IN[k].includes(m.k) && (k !== 'pass' || m.how !== 'start')).length}`;
  const rowOf = m => { const b = el('button', 'mo'); b.type = 'button'; b.style.setProperty('--c', m.d ? onDark(m.d.col) : '#8a8d92'); b.innerHTML = `${ico(m.k)}<em>${t('lap')} ${m.lap}</em><i></i><b>${esc(m.title)}</b><span>${esc(m.text)}</span><u>${fmtClock(m.t - R.lights)}</u>`; b.title = KIND[m.k]; b.onclick = () => goMoment(m); return b; };
  function draw() {
    let L = f === 'top' ? highlights(R, S.path, 14) : M.filter(m => IN[f].includes(m.k)); if (f === 'pass' && !first) L = L.filter(m => m.how !== 'start'); if (who === 'ab') L = L.filter(m => [m.d, m.q].some(d => d && (d === S.A || d === S.B)));
    box.replaceChildren(...L.slice(0, lim).map(rowOf)); if (L.length > lim) { const b = btn(`Show ${Math.min(80, L.length - lim)} more of ${L.length}`, () => { lim += 80; draw(); }); b.classList.add('wide'); box.append(b); } if (!L.length) box.append(el('p', 'nt', 'Nothing of this kind in this race.'));
    nt.textContent = { top: 'Picked by position, speed and how late in the race they happen.', pass: 'Changes of position on track between two running cars. Speeds and tyres are those of the moment. Which side the pass was made on is not in the data.', stop: 'Time standing still is worked out from the speed of the car, about 0.2 s either way.', cut: 'Undercut: stops first and comes out ahead. Overcut: stays out longer and comes out ahead.', crash: 'When, where and how fast come from the data. The path of a car off the track, its rotation and the damage are reconstructed. Collisions are those named by the stewards or by the official results.', odd: 'Things that do not fit: a big climb on the first lap, a sudden slow lap, a very long stint, team mates swapping places.' }[f];
  }
  for (const [k, l] of F) { const b = btn(l + cnt(k), () => { f = k; lim = 40; store.set('stf', k); for (const x of top.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', x === b); l1.hidden = f !== 'pass'; draw(); }); b.dataset.f = k; b.setAttribute('aria-pressed', f === k); top.append(b); }
  const l1 = btn('First lap too', () => { first = !first; store.set('stl1', first); l1.setAttribute('aria-pressed', first); draw(); }); l1.setAttribute('aria-pressed', first); l1.hidden = f !== 'pass'; const ab = btn('Selected drivers only', () => { who = who === 'ab' ? 'all' : 'ab'; ab.setAttribute('aria-pressed', who === 'ab'); draw(); }); ab.setAttribute('aria-pressed', false); top.append(el('span', 'sp'), l1, ab); pane.append(top, box, nt); draw(); return { ab: () => { if (who === 'ab') draw(); } };
}
