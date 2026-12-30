// Race picker: each race is its real circuit, with the winner's trail
import { $, el, esc, store, onDark, fmtLap } from './util.js';
import { t, gpName, fmtDate, nf } from './text.js';
const cache = new Map(), path = p => { if (cache.has(p)) return cache.get(p); const q = p.split(' ').map(a => a.split(',').map(Number)), n = q.length, m = i => { const a = q[i % n], b = q[(i + 1) % n]; return ((a[0] + b[0]) / 2).toFixed(2) + ' ' + ((a[1] + b[1]) / 2).toFixed(2); }; let d = 'M' + m(0); for (let i = 1; i <= n; i++) d += 'Q' + q[i % n].join(' ') + ' ' + m(i); d += 'Z'; cache.set(p, d); return d; };
const svg = (e, extra = '') => `<svg viewBox="-54 -54 108 108" aria-hidden="true"><path class="trk b" d="${path(e.p)}"/><path class="trk i" d="${path(e.p)}"/>${extra}</svg>`;
const trail = (e, c, k = '') => `<path class="trk r ${k}" pathLength="100" style="--c:${onDark(c)}" d="${path(e.p)}"/>`;
const badges = e => (e.wet ? `<span class="wt">${t('wet')}</span>` : '') + (e.rf ? `<span class="rd" title="${t('redf')}">Red</span>` : '') + (e.sc ? `<span class="sf" title="${t('sc')}">SC</span>` : '');

export function initHome(index, open) {
  let year = store.get('year', null); const years = [...new Set(index.map(e => e.y))].sort((a, b) => b - a); if (!years.includes(year)) year = years[0];
  const last = index[index.length - 1];
  const draw = () => {
    $('tagline').textContent = t('tagline'); $('q').placeholder = t('search');
    $('hero').innerHTML = svg(last, last.win.map((w, i) => trail(last, i && last.win[i].team === last.win[0].team ? '#ffffff' : w.col, i ? 'r' + (i + 1) : '')).reverse().join('')) + `<div class="g"><span class="k">${t('latest')}</span><h1>${esc(gpName(last.gp))} ${last.y}</h1><span class="k">${esc(last.c)}, ${fmtDate(last.d)}</span><ol>${last.win.map((w, i) => `<li style="--c:${onDark(w.col)}">${i + 1}<i></i><b>${esc(w.fn)} ${esc(w.ln)}</b><span>${esc(w.team)}</span></li>`).join('')}</ol><button class="go" type="button">${t('open')}</button></div>`;
    $('hero').querySelector('.go').onclick = () => open(last);
    $('years').replaceChildren(...years.map(y => { const b = el('button', '', y); b.type = 'button'; b.setAttribute('aria-pressed', y === year); b.onclick = () => { year = y; store.set('year', y); $('q').value = ''; draw(); }; return b; }));
    list();
    $('foot').innerHTML = `<p>${t('unoff')}</p><p>Data: <a href="https://github.com/TracingInsights">TracingInsights</a> (Apache-2.0), <a href="https://github.com/f1db/f1db">F1DB</a> (CC BY 4.0), <a href="https://github.com/TUMFTM/racetrack-database">TUMFTM racetrack-database</a> (LGPL-3.0), <a href="https://github.com/bacinger/f1-circuits">f1-circuits</a> (MIT).</p>`;
    // written by the scheduled updater: absent where the data does not update by itself
    fetch('data/state.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(s => { if (s?.checked) $('foot').firstElementChild.append(` New races are added automatically, last check ${fmtDate(s.checked)} ${s.checked.slice(0, 4)}.`); }).catch(() => {});
  };
  const list = () => {
    const q = $('q').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), nrm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const L = q ? index.filter(e => q.split(/\s+/).every(w => nrm([e.gp, gpName(e.gp), e.c, e.pl, e.y, ...e.win.map(d => d.fn + ' ' + d.ln + ' ' + d.team + ' ' + d.c)].join(' ')).includes(w))).reverse() : index.filter(e => e.y === year);
    $('yearT').textContent = q ? `${L.length} ${t('races')}` : `${year}, ${L.length} ${t('races')}`;
    $('grid').innerHTML = L.length ? L.slice(0, 80).map(e => `<button type="button" data-k="${e.y}-${e.s}"><span class="f">${badges(e)}</span>${svg(e, e.win[0] ? trail(e, e.win[0].col) : '')}<b>${esc(gpName(e.gp))}${q ? ' ' + e.y : ''}</b><span class="m">${fmtDate(e.d)}, ${nf(e.len, 3)} km</span>${e.win[0] ? `<span class="w" style="--c:${onDark(e.win[0].col)}"><i></i>${esc(e.win[0].ln)}</span>` : ''}</button>`).join('') : `<p class="e">${t('none')}</p>`;
    for (const b of $('grid').querySelectorAll('button')) b.onclick = () => open(index.find(e => `${e.y}-${e.s}` === b.dataset.k));
  };
  $('q').oninput = list; draw(); return draw;
}
