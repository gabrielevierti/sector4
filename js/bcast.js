// Graphics of a television broadcast over the cameras that would carry them: who is on the picture, from which team, the cars around him and the lap.
// Our own drawing, nobody's brand. All numbers are those of the replay.
import { el, esc, onDark, lum, fmtLap } from './util.js';
import { t } from './text.js';
const ON = { helmet: 1, onboard: 1, tv: 1, heli: 1, front: 1, side: 1 };
export class Bcast {
  constructor(stage) { this.o = el('div'); this.o.id = 'bc'; this.o.hidden = true; this.o.setAttribute('aria-hidden', 'true'); this.o.innerHTML = '<div class="bcn"><i></i><div><p></p><span></span></div><em></em></div><div class="bcb"></div>'; stage.append(this.o); this.n = this.o.querySelector('.bcn'); this.b = this.o.querySelector('.bcb'); }
  // on: allowed by the settings
  frame(S, tt, on) {
    const V = S.view, d = V?.focus, m = V?.mode, show = !!(on && d && ON[m] && !V.fly && !S.ghost && tt > S.race.lights - 8); if (this.o.hidden === show) { this.o.hidden = !show; document.getElementById('race').classList.toggle('bcast', show); } if (!show) return; const R = S.race, now = performance.now(), key = d.c + m;
    if (key !== this.key) { if (d !== this.d) { this.d = d; const c = onDark(d.col); this.n.style.setProperty('--c', c); this.n.style.setProperty('--i', lum(c) > .32 ? '#111' : '#fff'); this.n.querySelector('p').innerHTML = `${esc(d.fn || '')} <b>${esc((d.ln || d.c).toUpperCase())}</b>`; this.n.querySelector('span').textContent = d.team; this.n.querySelector('em').textContent = d.num ?? ''; } this.key = key; this.t0 = now; this.n.classList.remove('in'); void this.n.offsetWidth; this.n.classList.add('in'); }
    this.n.classList.toggle('gone', now - this.t0 > 5200); if (now - (this.last || 0) < 240) return; this.last = now; const L = R.order(tt), i = L.findIndex(q => q.d === d); if (i < 0) { this.b.innerHTML = ''; return; } const a = Math.max(0, Math.min(i - 1, L.length - 3)), g = q => q.int == null || !isFinite(q.int) ? '' : '+' + q.int.toFixed(q.int < 10 ? 3 : 1); this.b.hidden = m !== 'tv' && m !== 'heli';
    if (!this.b.hidden) this.b.innerHTML = (R.timed ? `<header><b>${R.when(tt)}</b></header>` : `<header>${t('lap')} <b>${R.lapNow(tt)}</b>/${R.h.laps}</header>`) + L.slice(a, a + 3).map((q, k) => `<div class="${q.d === d ? 'me' : ''}" style="--c:${onDark(q.d.col)}"><s>${a + k + 1}</s><i></i><b>${q.d.c}</b><u>${q.out ? 'OUT' : R.timed ? q.lt ? a + k === 0 ? fmtLap(q.lt) : '+' + (q.gap || 0).toFixed(3) : '–' : a + k === 0 ? 'Leader' : g(q)}</u></div>`).join('');
  }
}
