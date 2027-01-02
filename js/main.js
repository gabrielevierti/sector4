// Sector 4: ties together replay, telemetry and analysis
import { flagAt } from './flags.js';
import { Bcast } from './bcast.js';
import { $, el, esc, clamp, lerp, mod, smooth, fmtLap, fmtClock, sign, store, onDark, colorDist, upper } from './util.js';
import { t, gpName, fmtDate, nf } from './text.js';
import { loader, initHome } from './home.js';
import { loadRace, Path, EXT } from './race.js';
import { derive, lapTrace } from './physics.js';
import { initDash } from './analysis.js';
import { initHud } from './hud.js';
import { Sound } from './audio.js';
import { Creator } from './creator.js';
import { moments } from './moments.js';
import { ink } from './draw.js';
import { mixer } from './mixer.js';
import { bestLap } from './stints.js';
import { Pace, choose, phone, LEVELS } from './pace.js';

export const S = { race: null, path: null, view: null, t: 0, play: false, rate: 1, sel: [], A: null, B: null, ghost: null, gt: 0, paint: 'none', sound: new Sound(), radio: null, gapMode: store.get('gap', 'gap'), skipRed: store.get('skipred', true), laps: { A: 'cur', B: 'cur' }, hoverS: null };
export const colA = () => S.A ? onDark(S.A.col) : '#f1efe9';
export const colB = () => { if (!S.B) return '#8a8d92'; const a = colA(), b = onDark(S.B.col); return S.A && colorDist(a, b) < 70 ? '#f1efe9' : b; };
// the colour of each selected driver, always told apart from the others in the selection
const SPARE = ['#f1efe9', '#ffd166', '#c77dff', '#7fd4ff', '#a7e36b', '#ff9ec4']; export const colOf = d => { if (d === S.A) return colA(); if (d === S.B) return colB(); const i = S.sel.indexOf(d); if (i < 0 || S.sel.length > 6) return onDark(d.col); const used = [colA(), colB()]; for (let k = 2; k <= i; k++) { const c = onDark(S.sel[k].col), q = used.every(u => colorDist(u, c) >= 60) ? c : SPARE.find(x => used.every(u => colorDist(u, x) >= 60)) || c; used.push(q); } return used[i]; };
const bus = new EventTarget(); export const on = (e, f) => { const h = x => f(x.detail); bus.addEventListener(e, h); return () => bus.removeEventListener(e, h); }; export const emit = (e, d) => bus.dispatchEvent(new CustomEvent(e, { detail: d }));
const I = { pen: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg>', play: '<svg viewBox="0 0 24 24"><path d="M8 5.500v13l11-6.500z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></svg>', pl: '<svg viewBox="0 0 24 24"><path d="M6 5v14M19 6l-9 6 9 6z"/></svg>', nl: '<svg viewBox="0 0 24 24"><path d="M18 5v14M5 6l9 6-9 6z"/></svg>', b5: '<svg viewBox="0 0 24 24"><path d="M12 6l-7 6 7 6M19 6l-7 6 7 6"/></svg>', f5: '<svg viewBox="0 0 24 24"><path d="M5 6l7 6-7 6M12 6l7 6-7 6"/></svg>', rain: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .5-8A5.500 5.500 0 0 1 18 8.500a3.300 3.300 0 0 1-.5 6.500M9 18l-1 2.500M13 18l-1 2.500M17 18l-1 2.500"/></svg>' };
const creator = new Creator();
let index = [], raf = 0, prev = 0, dash, hud, uiT = 0, msgI = -1;

// ------------------------------------------------------------------ start-up and routing
async function boot() {
  try { const r = await fetch('data/index.json', { cache: 'no-cache' }); index = await r.json(); } catch { $('grid').innerHTML = `<p class="e">${t('err')}</p>`; return; }
  initHome(index, e => { location.hash = `${e.y}-${e.s}`; });
  addEventListener('hashchange', route); route();
}
function route() {
  const m = /^#(\d{4})-([a-z0-9-]+)(?:@(.*))?$/.exec(location.hash), e = m && find(+m[1], m[2]), at = m?.[3];
  if (e && S.race?.h.year === e.y && S.race.h.slug === e.s && S.view) { if (at) goAt(at); return; } if (e) openRace(e, at); else closeRace();
}
// a race, or one of the other sessions of its weekend: "dutch", "dutch-q"
export const SES = { fp1: 'Practice 1', fp2: 'Practice 2', fp3: 'Practice 3', sq: 'Sprint qualifying', s: 'Sprint', q: 'Qualifying' }, sesOf = e => ['fp1', 'sq', 's', 'fp2', 'fp3', 'q'].filter(k => e.ss?.[k]).sort((a, b) => (e.ss[a][4] || '').localeCompare(e.ss[b][4] || ''));
function find(y, s) { const e = index.find(x => x.y === y && x.s === s); if (e) return { ...e, base: e }; const q = /^(.+)-(fp1|fp2|fp3|sq|s|q)$/.exec(s), b = q && index.find(x => x.y === y && x.s === q[1] && x.ss?.[q[2]]); return b ? { ...b, s, kb: b.ss[q[2]][0], kind: q[2], base: b, d: b.ss[q[2]][4] || b.d } : null; }
function sessions(e) { const s = $('ses'), K = sesOf(e.base || e); s.replaceChildren(...[...K, ''].map(k => { const o = el('option', '', k ? SES[k] : 'Race'); o.value = k; return o; })); s.value = e.kind || ''; s.parentNode.classList.toggle('one', !K.length); s.disabled = !K.length; s.onchange = () => { location.hash = `${e.y}-${(e.base || e).s}${s.value ? '-' + s.value : ''}`; }; }
function closeRace() { creator.toggle(false); cancelAnimationFrame(raf); S.view?.dispose(); ink.end(); Object.assign(S, { view: null, race: null, path: null, play: false, ghost: null }); dash?.destroy(); hud?.destroy(); dash = hud = null; S.sound.ctx?.suspend(); $('race').hidden = true; $('home').hidden = false; document.title = 'Sector 4'; }

// place in the race written in the address: seconds, two drivers, camera
function goAt(a) { const [x, A, B, c, q] = a.split(':'), R = S.race; if (R.byCode[A]) setAB(R.byCode[A], R.byCode[B] || null); seek(+x || 0); const V = S.view; V.frame(S.t, .016, false, 1); setCam(CAMS.includes(c) ? c : 'tv'); V.snap = true; if (+q) setRate(+q); play(true); }
export async function linkNow() { const h = `${S.race.h.year}-${S.race.h.slug}@${S.t.toFixed(1)}:${S.A?.c || ''}:${S.B?.c || ''}:${S.cam || 'tv'}${S.rate !== 1 ? ':' + S.rate : ''}`; try { await navigator.clipboard.writeText((EXT === 'json' ? 'https://gabrielevierti.github.io/sector4/' : location.origin + location.pathname) + '#' + h); toast(t('copied')); } catch { toast('The clipboard is not available here'); } }
export function toast(x) { const T = $('toast'); T.textContent = x; T.style.removeProperty('--fc'); T.classList.add('on'); clearTimeout(T.h); T.h = setTimeout(() => T.classList.remove('on'), 2600); }
export function setRate(x) { S.rate = x; if (S.rateSel) { if (![...S.rateSel.options].some(o => +o.value === x)) return; S.rateSel.value = x; } }
async function openRace(e, at) {
  creator.toggle(false);
  cancelAnimationFrame(raf); S.view?.dispose(); dash?.destroy(); hud?.destroy(); dash = hud = null; S.view = null;
  $('home').hidden = true; $('race').hidden = false; scrollTo(0, 0); document.title = `${gpName(e.gp)} ${e.y}${e.kind ? ', ' + SES[e.kind] : ''}, Sector 4`;
  const L = $('load'); L.classList.remove('off'); S.ld?.end(); const ld = S.ld = loader(L, e), P = ld.msg;
  $('ttl').firstElementChild.textContent = `${gpName(e.gp)} ${e.y}`; $('ttl').lastElementChild.textContent = e.c; sessions(e); for (const k of ['rows', 'th', 'dA', 'dB', 'live', 'map', 'feed', 'dash', 'cams', 'ctl', 'lapc', 'wxc']) $(k).replaceChildren(); $('flag').className = ''; $('flag').textContent = '';
  try {
    const race = await loadRace(e, (p, n) => { ld.set(p * .9, `${t('loading')}, ${nf(n / 1048576, 1)} MB`); });
    if (!location.hash.startsWith(`#${e.y}-${e.s}`)) return;
    ld.set(1, t('building')); await new Promise(r => setTimeout(r, 260));
    S.race = race; S.path = new Path(race);
    const { View } = await import('./view.js');
    try { S.view = new View($('gl'), race, S.path, window.FORCEQ || quality()); S.sound.grid(race); newPace(S.view, !window.FORCEQ && asked() === 'auto'); } catch (x) { console.error(x); P.textContent = t('nogl'); return; }
    window.S = S; start(race, e); if (at) goAt(at); ld.end(); L.classList.add('off');
  } catch (x) { console.error(x); P.replaceChildren(t('err') + ' '); const b = el('button', 'bt', t('retry')); b.onclick = () => openRace(e); P.append(b); }
}
// a session opens with the cars in their garages, a few seconds before the first one comes out
const outOf = d => d.gar?.[0]?.[0] < 0 ? d.gar[0][1] : d.a * S.race.dt, firstOut = R => R.drivers.reduce((a, d) => (outOf(d) < outOf(a) ? d : a)), open0 = R => outOf(firstOut(R));
function start(race, e) {
  $('race').classList.toggle('timed', race.timed);
  Object.assign(S, { t: race.timed ? Math.max(0, open0(race) - 9) : race.from != null ? race.away - 50 : Math.max(0, race.lights - 5.8), play: true, rate: 1, ghost: null, gt: 0, paint: 'none', laps: { A: 'cur', B: 'cur' } }); msgI = -1; S.A = S.B = null; S.sel = [];
  const byGrid = [...race.drivers].sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99)); S.sel = [S.A = race.timed && firstOut(race) || byGrid[0]];
  $('race').classList.remove('clean'); mixer.apply(); layout();
  const V = S.view, sh = store.get('show', null); if (sh) Object.assign(V.show, sh); V.auto = store.get('turn', false); if (store.get('real', false)) setReal(true); V.onPick = (d, ev) => pick(d, ev.shiftKey || ev.metaKey || ev.ctrlKey ? 'B' : 'A', true); V.onMode = m => { S.cam = m; cams(); };
  setSel(S.sel); controls(); cams(); tower(); hud = initHud(); dash = initDash($('dash')); ink.begin(); $('race').classList.toggle('y26', S.race.era === 2026); legend(); layout(); V.overview(true); V.onLook = () => { if (!store.get('lk', 0)) { store.set('lk', 1); toast('Double tap to go back to the normal view'); } }; S.sound.quality ||= S.view.qn; S.sound.unlock(); $('back').setAttribute('aria-label', t('back')); prev = performance.now(); uiT = 0; loop(prev);
}

// ------------------------------------------------------------------ state
// the selection: the first is the one you follow, the second the one compared with him, then as many as you like
export function setSel(L) {
  const V = S.view; S.sel = [...new Set(L.filter(Boolean))]; S.A = S.sel[0] || null; S.B = S.sel[1] || null; document.documentElement.style.setProperty('--a', colA()); document.documentElement.style.setProperty('--b', colB());
  if (V) { V.focus = S.A; const on = new Set(S.sel.slice(0, 6).map(d => d.c)); for (const k in V.trails) if (!on.has(k)) V.trail(k, false); for (const c of V.cars3) c.pin = S.sel.includes(c.d); for (const d of S.sel.slice(0, 6)) { V.trail(d.c, true); V.trails[d.c].m.material.uniforms.c.value.set(colOf(d)); } }
  rowCls(); if (S.race?.timed && V && !S.ghost && $('ctl').children.length) controls(); emit('ab');
}
export const setAB = (a, b) => setSel([a, b]);
export const addSel = d => { if (S.ghost) stopDuel(); const has = S.sel.includes(d); if (has && S.sel.length === 1) return; if (!has || d === S.B) S.laps.B = 'cur'; if (d === S.A) S.laps.A = 'cur'; setSel(has ? S.sel.filter(x => x !== d) : [...S.sel, d]); };
// a second click on the driver you follow lets him go: you stay where you are and turn freely over the track, with everybody in sight
function loose(on) { const V = S.view; S.loose = on; document.documentElement.classList.toggle('loose', on); if (on && V) { V.release(); S.cam = 'orbit'; cams(); } }
// a click chooses one driver and leaves the others; inside a selection it only changes who is followed. Shift, Cmd or the + add one more
export function pick(d, slot, fly) {
  if (slot === 'B') { addSel(d); return; } if (S.ghost) stopDuel();
  if (fly && S.sel.length === 1 && S.A === d && !S.loose && S.view && (S.view.mode !== 'orbit' || S.view.follow)) { loose(true); return; } if (S.loose) { loose(false); if (fly && S.view) S.view.mode = 'orbit'; }
  S.laps.A = 'cur'; setSel(S.sel.length > 1 && S.sel.includes(d) ? [d, ...S.sel.filter(x => x !== d)] : [d]); const V = S.view; if (fly) { if (V.mode === 'orbit') V.setFocus(d, true); else { V.snap = false; V.focus = d; } } emit('focus', d);
}
export function seek(x) { if (S.ghost) { S.gt = clamp(x, 0, S.ghost.dur); } else S.t = clamp(x, S.race.from || 0, S.race.dur - .1); S.say = performance.now(); uiT = 0; emit('seek'); }
export const lapStart = n => { const R = S.race; if (!R.timed) return R.lapStart[clamp(n, 1, R.nLaps)] ?? 0; const L = S.A.laps, i = clamp(n, 1, L.n.length) - 1; return L.pout[i] ?? L.t0[i] ?? 0; };
// in practice and qualifying laps are those of the driver you follow
export const lapNum = () => S.race.timed ? S.race.lapIndex(S.A, S.t) + 1 : S.race.lapNow(S.t);
export function play(v) { if (v && !S.ghost && S.t >= S.race.dur - 1) S.t = S.race.from || 0; S.play = v; if (!S.film) S.sound.hush(!v); const b = $('ctl').querySelector('.pl'); if (b) { b.innerHTML = v ? I.pause : I.play; b.setAttribute('aria-label', t(v ? 'pause' : 'play')); } }
// the actual lap chosen for side A or B
export function lapOf(k) {
  const d = S[k]; if (!d) return -1; const v = S.laps[k]; if (v === 'cur') return S.race.lapIndex(d, Math.min(S.t, d.end)); if (v === 'best') return Math.max(0, bestLap(d)); return d.laps.n.indexOf(+v);
}
export function lapOfD(d) { const i = S.sel.indexOf(d); if (i < 2) return lapOf(i ? 'B' : 'A'); const v = S.laps.B; if (v === 'cur') return S.race.lapIndex(d, Math.min(S.t, d.end)); return v === 'best' ? bestLap(d) : d.laps.n.indexOf(+v); }
// duel: any two laps started together
export function startDuel() {
  const a = lapOf('A'), b = S.B ? lapOf('B') : -1, R = S.race; if (a < 0) return; const mk = (d, li, car) => ({ d, li, car, tr: lapTrace(R, S.path, d, li) }); const g = [mk(S.A, a, S.A.i)]; if (b >= 0) g.push(mk(S.B, b, S.B.i)); if (g.some(x => !x.tr)) return;
  S.laps.A = String(S.A.laps.n[a]); if (S.B) S.laps.B = String(S.B.laps.n[b]); g.forEach(x => { x.t0 = x.d.laps.t0[x.li]; }); S.ghost = { g, dur: Math.max(...g.map(x => x.tr.time)) + .5 }; S.gt = 0; S.rate = Math.min(S.rate, 2); play(true); const V = S.view; if (V.mode === 'orbit' && !V.follow) V.setFocus(S.A, true); controls(); emit('ab');
}
export function stopDuel() { if (!S.ghost) return; S.t = S.ghost.g[0].t0 + S.gt; S.ghost = null; controls(); emit('ab'); }

// ------------------------------------------------------------------ loop
// Every setting aims at sixty pictures a second: pace.js watches their time and sets how large the picture inside is
function newPace(V, auto) {
  S.eco = store.get('eco', false);
  const P = S.pace = new Pace(V, auto), L = () => store.get('learnt', 0); S.gap = [];
  const roof = () => { const r = store.get('roof', null); return r && Date.now() - r.at < 6e8 ? r.i : 3; };
  P.worse = ms => { const i = LEVELS.indexOf(V.qn); if (auto && i > 0) { store.set('learnt', Math.max(-3, L() - 1)); store.set('roof', { i: i - 1, at: Date.now() }); } if (ms > 34) V.lite(); }; // the setting below, from the next race
  P.better = () => { const i = LEVELS.indexOf(V.qn); if (auto && i < Math.min(phone() ? 2 : 3, roof()) && L() < 1) store.set('learnt', L() + 1); };
}
// moves the race on by dt seconds of the watcher. Gives the time to draw and, in a duel, where the two laps are
export function advance(dt) {
  const R = S.race;
  if (S.play) { if (S.ghost) { S.gt += dt * S.rate; if (S.gt > S.ghost.dur) S.gt = 0; } else { S.t += dt * S.rate; if (S.skipRed) for (const [a, b] of R.red) if (S.t > a + 50 && S.t < b - 6) S.t = b - 6; if (S.t >= R.dur - .2) { S.t = R.dur - .2; play(false); } } }
  let gh = null, tt = S.t; if (S.ghost) { gh = S.ghost.g.map(x => { const q = Math.min(S.gt, x.tr.time); let k = clamp(upper(x.tr.t, q) - 1, 0, x.tr.m - 1); const a = x.tr.t[k], b = x.tr.t[k + 1], u = b > a ? clamp((q - a) / (b - a), 0, 1) : 0, s = (k + u) * x.tr.step; return { d: x.d, li: x.li, car: x.car, s, t: x.t0 + q }; }); S.ghost.now = gh; tt = gh[0].t; }
  return [tt, gh];
}
for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove', 'input', 'click', 'resize']) addEventListener(e, () => { S.wake = performance.now(); }, { capture: true, passive: true });
function loop(now) {
  raf = requestAnimationFrame(loop); const R = S.race, V = S.view; if (!R || !V) return; const G = S.gap ||= []; G.push(now - (S.raf0 || now)); S.raf0 = now; if (G.length > 50) { S.nth = clamp(Math.floor(17.4 / Math.max(2, G.sort((a, b) => a - b)[12])), 1, 4); G.length = 0; }
  if (S.nth > 1 && !S.film && (S.sk = (S.sk || 0) + 1) % S.nth) return; // a screen of 120 or 144 pictures a second: one every two, at an even pace
  const eco = S.eco ? 2 : 1; if (eco > 1 && !S.film && (S.ek = (S.ek || 0) + 1) % 2) return; // battery saver: thirty pictures a second
  // nothing moves and nobody touches anything: the picture is already there, and a look now and then is enough
  if (!S.play && !S.film && !V.fly && !(V.auto && V.isAll) && now - (S.wake || 0) > 1500 && (V.realOn ? V.stillN > 78 : true) && (S.zz = (S.zz || 0) + 1) % 15) return;
  const dt = clamp((now - prev) / 1000, 0, .25); prev = now; if (S.film) return;
  const t0 = performance.now(), [tt, gh] = advance(dt);
  if (S.pace?.V === V && !document.hidden && !V.lock && !V.stillN) S.pace.tick(now, dt / eco);
  V.frame(tt, dt, S.play, S.rate, gh); S.cpu = (S.cpu || 5) * .95 + (performance.now() - t0) * .05; if (S.pace?.V === V && S.play) S.pace.probe(t0); ink.frame(); creator.after(); if (V.cur?.visible || S.hoverS != null) V.cursor(S.hoverS);
  S.sound.frame(V, R, tt, dt, S.play && !document.hidden, S.rate, gh); (S.bc ||= new Bcast($('stage'))).frame(S, tt, store.get('bc', true)); hud?.frame(tt, gh); dash?.frame(tt, gh, dt); scrub(); if (now - uiT > 180) { uiT = now; slow(tt); const q = $('perf'); if (q && S.pace) q.textContent = S.pace.info(S.cpu || 0); }
}
function slow(tt) {
  const R = S.race; if (!S.ghost) rows(tt); const st = R.status(tt), n = R.lapNow(tt), pre = R.pre(tt), done = tt >= R.flagT; const ck = R.timed ? R.clock(tt) : null, mm = ck && `${Math.floor(ck.left / 60)}:${String(Math.floor(ck.left % 60)).padStart(2, '0')}`; $('lapc').innerHTML = S.ghost ? `${t('duel')}` : ck ? `${ck.name || 'Practice'} <b>${mm}</b>` : `${t('lap')} <b>${n}</b><small>/${R.h.laps}</small>`;
  const F = $('flag'), ph = R.phase(tt); F.onclick ||= () => { S.say = performance.now(); uiT = 0; }; const k = pre && ph?.k !== 'lap0' ? 'grid0' : done || ck?.over ? 'done' : ph ? 'ph_' + ph.k : 'st' + st, c = pre ? '' : done || ck?.over ? 'sf' : ph ? ({ red: 's5', halt: 's5', grid: '', show: '', lap0: '', gap: 'sf' }[ph.k] ?? 's4') : 's' + st; banner(tt, ph); if (F.dataset.k !== k) { F.dataset.k = k; F.textContent = t(k); F.className = c; $('ml').className = c; } $('ml').textContent = pre ? t(ph?.k === 'lap0' ? 'ph_lap0' : 'grid0') : ck ? `${ck.name ? ck.name + ' ' : ''}${mm}` : `${t('lap')} ${n}/${R.h.laps}`; F.hidden = !!S.ghost;
  const w = R.weather(tt), wet = R.wet(tt), rain = w.rain > .4; const V = S.view, D = R.date(tt), off = R.h.gmt ? (/^-/.test(R.h.gmt) ? -1 : 1) * (([h, m]) => (+h * 3600 + +m * 60))(R.h.gmt.replace('-', '').split(':')) : 0, loc = D ? new Date(D.getTime() + off * 1000).toISOString().slice(11, 16) : null;
  $('wxc').innerHTML = `${loc ? `<span class="h" title="${t('local')}"><b>${loc}</b></span>` : ''}<span class="h">${t('air')} <b>${nf(w.air)}°</b></span><span class="h">${t('trk')} <b>${nf(w.trk)}°</b></span><span class="h" title="${t('wind')}"><svg viewBox="0 0 24 24" style="transform:rotate(${(w.wd + 180) | 0}deg)"><path d="M12 20V4M6 10l6-6 6 6"/></svg> <b>${nf(w.ws * 3.6)}</b> km/h</span>${rain ? `<span class="r">${I.rain} ${t('rain')}</span>` : wet > .3 ? `<span class="r">${t('wet')}</span>` : ''}`;
  if (!S.ghost) { const m = upper(R.msgT, tt) - 1; if (m !== msgI) { const M = R.h.msg[m], T = $('toast'); msgI = m; if (M && tt - M[0] < 12 && mineMsg(M)) { T.textContent = M[2]; T.style.setProperty('--fc', flagCol(M)); T.classList.add('on'); clearTimeout(T.h); T.h = setTimeout(() => T.classList.remove('on'), 6500); } else T.classList.remove('on'); } }
  if (!S.ghost && (S.laps.A === 'cur' || S.laps.B === 'cur')) { const k2 = (S.A ? lapOf('A') : '') + '|' + (S.B ? lapOf('B') : ''); if (k2 !== S.lapKey) { S.lapKey = k2; emit('lap'); } } emit('tick', tt);
}
// what is going on when nobody is racing: a red flag, the lap to the grid, the break between Q1 and Q2, a driver in his garage.
// One line on the picture with the time left, and a button that goes on to the next thing that moves
function banner(tt, ph) {
  const R = S.race, B = $('phase'), cd = x => { x = Math.max(0, Math.ceil(x)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; }; let a = '', b = '', to = null, c = '', go = 'Skip';
  if (S.ghost) ph = null; else if (ph) {
    const nx = R.ph[R.ph.indexOf(ph) + 1], grid = nx?.k === 'form' && R.ph.slice(R.ph.indexOf(nx)).some(p => p.k === 'grid');
    if (ph.k === 'red') { c = 's5'; a = 'Race stopped, red flag'; if (ph.last) b = 'It does not start again'; else { b = `${tt < ph.in1 ? 'Everyone slows down and goes back to the pit lane' : 'Cars wait in the pit lane'}, back on track in ${cd(ph.b - tt)}`; if (ph.b - tt > 20) to = ph.b - 6; } }
    else if (ph.k === 'show') { const w = R.away - tt; a = 'On the grid'; b = `${w > 44 ? 'Tyres in their blankets, mechanics at work' : w > 36 ? 'The blankets come off' : 'Everybody leaves the grid'}. ${R.sc0 ? 'Off behind the safety car' : 'Formation lap'} in ${cd(w)}`; to = R.zero - 7; go = 'To the start'; }
    else if (ph.k === 'lap0') { const w = R.zero - tt; a = w > 24 ? 'Formation lap' : 'Back on the grid'; b = `${w > 24 ? 'One slow lap to warm tyres and brakes (reconstructed)' : 'Everybody takes his place again'}. Lights out in ${cd(w)}`; if (w > 12) { to = R.zero - 7; go = 'To the start'; } }
    else if (ph.k === 'sc0') { c = 's4'; a = 'Race begins behind the safety car'; b = `Too wet to race yet: they drive in a queue. ${ph.roll ? 'Racing starts' : 'Standing start from the grid'} in ${cd((ph.roll ? ph.b : R.lights) - tt)}`; if (ph.b - tt > 25) { to = ph.b - (ph.roll ? 12 : 8); go = 'To the start'; } }
    else if (ph.k === 'form') { c = 's4'; a = ph.n ? 'Extra formation lap' : 'Formation lap'; b = `${ph.n ? 'The start was called off. ' : ''}Slow lap to the grid, standing start in ${cd(R.ph.find(p => p.k === 'grid' && p.a >= ph.b - .1)?.b - tt)}`; if (ph.b - tt > 30) { to = ph.b - 8; go = 'To the start'; } }
    else if (ph.k === 'grid') { a = ph.off ? 'On the grid, start called off' : 'Standing start'; b = ph.off ? `They go round once more in ${cd(ph.b - tt)}` : `Cars line up again, lights out in ${cd(ph.b - tt)}`; if (ph.b - tt > 15) { to = ph.b - 7; } }
    else if (ph.k === 'roll') { c = 's4'; a = 'Behind the safety car'; b = `Rolling start in about ${cd(ph.b - tt)}`; if (ph.b - tt > 40) { to = ph.b - 12; go = 'To the start'; } }
    else if (ph.k === 'gap') { a = `${ph.name} is over`; b = `${ph.next} starts in ${cd(ph.b - tt)}`; to = ph.b - 1; }
    else if (ph.k === 'halt') { c = 's5'; a = 'Session stopped, red flag'; b = `Starts again in ${cd(ph.b - tt)}`; if (ph.b - tt > 15) to = ph.b - 4; }
  } else if (!R.timed && flagAt(R, S.path, tt)) { // said when it begins, when it ends, after a jump and when the flag is pressed; in between the flag at the top is enough
    const q = flagAt(R, S.path, tt), st = R.status(tt), z = performance.now(), on = tt - q.a < 20 * Math.max(1, S.rate) || q.b - tt < 12 || z - (S.say || -1e9) < 12000; if (on) { c = 's4'; const e = cd(q.b - tt), w = q.why ? q.why + '. ' : ''; if (st === '4') { a = 'Safety car'; b = `${w}Nobody may overtake, racing again in ${e}`; if (q.b - tt > 45) { to = q.b - 12; go = 'To the restart'; } } else if (/[67]/.test(st)) { a = 'Virtual safety car'; b = `${w}Everyone keeps to a slower set pace, racing again in ${e}`; if (q.b - tt > 45) { to = q.b - 8; go = 'To the restart'; } } else { a = `Yellow flag${q.at ? ', ' + q.at.toLowerCase() : ''}`; b = `${w}${q.k > 2 && q.steps.some(x => x[0] > tt) ? 'The safety car is about to be called' : `Slow down there, no overtaking. Clear in ${e}`}`; } }
  } else if (R.timed && S.A && R.inPit(S.A, tt)) { const q = R.outAt(S.A, tt); if (q == null) { a = `${S.A.ln} is done`; b = 'No more laps in this session'; } else if (q - tt > 8) { a = `${S.A.ln} is in the garage`; b = `Out again in ${cd(q - tt)}`; to = q - 3; } }
  B.hidden = !a; if (!a) { B.dataset.k = ''; return; } const k = a + !!to; if (B.dataset.k !== k) { B.dataset.k = k; B.className = c; B.innerHTML = '<div><b></b><span></span></div><button type="button"></button>'; B.firstChild.firstChild.textContent = a; const q = B.lastChild; q.hidden = !to; q.textContent = go; q.onclick = () => { seek(B.to); play(true); }; } B.to = to; const s = B.firstChild.lastChild; if (s.textContent !== b) s.textContent = b;
}
// who a message of race control is about, and whether it concerns the drivers you follow: him, or the whole race
export const msgWho = m => m.who ||= S.race.drivers.filter(d => String(m[5]) === String(d.num) || new RegExp(`\\b${d.c}\\b`).test(m[2]));
export const mineMsg = m => { const w = msgWho(m); return w.length ? w.some(d => S.sel.includes(d)) : m[3] === 'RED' || m[3] === 'CHEQUERED' || /SAFETY CAR|VSC|RED FLAG|SUSPEND|RESUM|RAIN|PIT EXIT|PIT LANE|STANDING START|ROLLING|ABORTED|LAPPED CARS/.test(m[2]); };
export const flagCol = m => ({ RED: '#e23b2e', YELLOW: '#f4c20d', 'DOUBLE YELLOW': '#f4c20d', GREEN: '#35a85f', CLEAR: '#35a85f', BLUE: '#3b82f6', CHEQUERED: '#f1efe9', 'BLACK AND WHITE': '#c9c9c4' }[m[3]] || (/SAFETY CAR/.test(m[2]) ? '#f4c20d' : /PENALTY|INVESTIGAT/.test(m[2]) ? '#c77dff' : '#7d8186'));

// ------------------------------------------------------------------ standings
let rowEl = {}, ordNow = [];
function tower() {
  const T = $('th'), b = el('button'); b.type = 'button'; const lab = () => { b.textContent = t(S.gapMode); }; lab(); b.onclick = () => { S.gapMode = S.gapMode === 'gap' ? 'int' : 'gap'; store.set('gap', S.gapMode); lab(); uiT = 0; }; T.replaceChildren(el('span', '', t('tower')), b); const R = $('rows'); R.replaceChildren(); rowEl = {};
  for (const d of S.race.drivers) { const r = el('div', 'rw'); r.setAttribute('role', 'button'); r.tabIndex = 0; r.style.setProperty('--c', onDark(d.col)); r.innerHTML = `<span class="p"></span><i></i><span class="c">${esc(d.c)}</span><span class="g"></span><span class="y"><u></u></span><button class="v" type="button" title="Add to the selection, or take away" aria-label="Select ${esc(d.ln)} too"></button>`; r.title = `${d.fn} ${d.ln}, ${d.team}`; r.onclick = e => { if (e.target.closest('.v')) pick(d, 'B'); else pick(d, e.shiftKey || e.metaKey || e.ctrlKey ? 'B' : 'A', true); }; r.onkeydown = e => { if (e.key === 'Enter' && e.target === r) pick(d, 'A', true); }; R.append(r); rowEl[d.c] = { r, p: r.children[0], g: r.children[3], u: r.querySelector('u') }; }
  rowCls(); rows(S.t);
}
const TY = { HS: '#f58fc0', US: '#9a6ae0', SS: '#ff4b41', S: '#ff4b41', M: '#f2c51b', H: '#eceeef', SH: '#ff8b2b', I: '#3fae49', W: '#4f94ee' }; export const tyreCol = c => TY[c] || '#6b6e73';
function rows(tt) {
  const R = S.race, L = S.ord = ordNow = R.order(tt), mob = innerWidth <= 860, half = Math.ceil(L.length / 2), H = mob ? 34 : clamp(Math.floor(($('hud').offsetParent ? innerHeight - 74 - $('rows').getBoundingClientRect().top + scrollY - 10 : 600) / L.length), 19, 27); $('rows').style.height = (mob ? half : L.length) * H + 'px';
  L.forEach((o, i) => { const E = rowEl[o.d.c], d = o.d; if (!E) return; if (S.view) S.view.cars3[d.i].rank = i; if (E.i !== i || E.h !== H || E.m !== mob) { E.i = i; E.h = H; E.m = mob; E.r.style.transform = mob ? `translate(${i < half ? 0 : 100}%,${(i % half) * H}px)` : `translateY(${i * H}px)`; E.r.style.setProperty('--rh', H + 'px'); } const li = R.lapIndex(d, Math.min(tt, d.end)), c = d.laps.cmp[li], pit = !o.out && R.flag(d, tt) & 64 && tt < d.end; E.p.textContent = i + 1;
    const v = S.gapMode === 'gap' ? o.gap : o.int, ld = o.lapsDown; let tx = R.timed ? o.lt ? i === 0 || o.k !== L[0].k || isNaN(S.gapMode === 'gap' ? o.gap : o.int) ? fmtLap(o.lt) : '+' + (S.gapMode === 'gap' ? o.gap : o.int).toFixed(3) : 'No time' : o.out ? t('out') : pit ? null : i === 0 ? t('leader') : S.gapMode === 'gap' && ld > 0 ? `+${ld} ${t(ld > 1 ? 'lapds' : 'lapd')}` : v == null ? `+1 ${t('lapd')}` : tt < R.lights + 1.5 || Number.isNaN(v) ? '' : isFinite(v) && v < 500 ? '+' + v.toFixed(v < 100 ? 3 : 1) : `+1 ${t('lapd')}`; if (tx === null) { if (!E.pit) { E.g.innerHTML = `<span class="pt">${t('pit')}</span>`; E.pit = 1; E.tx = null; } } else if (E.tx !== tx) { E.g.textContent = tx; E.tx = tx; E.pit = 0; }
    const age = d.laps.life[li]; if (E.c !== c) { E.c = c; E.u.style.setProperty('--t', tyreCol(c)); E.u.textContent = (c || '')[0] || ''; } if (E.a !== age) { E.a = age; E.u.title = age != null ? `${age} ${t('age')}` : ''; } E.r.classList.toggle('out', o.out || !!o.el); if (R.timed) E.r.classList.toggle('box', R.inPit(d, tt)); });
}
export const order = () => ordNow;
function rowCls() { for (const k in rowEl) { const r = rowEl[k].r, d = S.sel.find(x => x.c === k); r.classList.toggle('A', S.A?.c === k); r.classList.toggle('B', !!d && d !== S.A); r.classList.toggle('one', S.sel.length === 1 && !!d); if (d) { const c = colOf(d), q = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); r.style.setProperty('--s', c); r.style.setProperty('--on', q[0] * .3 + q[1] * .59 + q[2] * .11 < 118 ? '#fff' : '#17181a'); } } }

// ------------------------------------------------------------------ controls
const CAMS = ['all', 'orbit', 'chase', 'onboard', 'helmet', 'front', 'side', 'tv', 'heli', 'top'];
export function setCam(m) { const V = S.view; if (m === 'all') V.overview(); else V.setMode(m); S.cam = m; cams(); }
function photo() { const v = !S.view.realOn; store.set('real', v); setReal(v); cams(); }
function setReal(v) { S.view.setReal(v); S.view.tune(store.get('gfx', {})); $('race').classList.toggle('real', !!v); }
function aero() { const V = S.view; if (!V) return; V.aero.set(!V.aero.on); if (V.aero.on && (S.cam === 'all' || V.isAll)) setCam('orbit'); cams(); }
function cams() { const C = $('cams'), k = S.cam || 'all'; C.replaceChildren(...CAMS.map(m => { const b = el('button', '', t('c_' + m)); b.type = 'button'; b.setAttribute('aria-pressed', m === k); b.onclick = () => setCam(m); return b; })); { const b = el('button', 'ae', 'Aero'); b.type = 'button'; b.title = 'Air flow, wakes, downforce and drag (F)'; b.setAttribute('aria-pressed', !!S.view?.aero?.on); b.onclick = aero; C.append(b); const q = el('button', 'ae', 'Photo'); q.type = 'button'; q.title = 'Photorealistic look (P)'; q.setAttribute('aria-pressed', !!S.view?.realOn); q.onclick = photo; C.append(q); } { const a = C.querySelector('[aria-pressed=true]'); if (a) C.scrollLeft = a.offsetLeft - 60; } }
function controls() {
  $('race').classList.toggle('duel', !!S.ghost);
  const C = $('ctl'), ic = (h, l, f, c = 'ico') => { const b = el('button', c); b.type = 'button'; b.innerHTML = h; b.setAttribute('aria-label', l); b.title = l; b.onclick = f; return b; }; const lapJ = k => { const n = lapNum(), s = lapStart(n); seek(lapStart(k < 0 && S.t - s > 2.5 ? n : n + k)); };
  const L = []; if (!S.ghost) L.push(ic(I.pl, t('prevl'), () => lapJ(-1))); L.push(ic(I.b5, t('b5'), () => seek((S.ghost ? S.gt : S.t) - 5)), ic(I.play, t('play'), () => play(!S.play), 'ico pl'), ic(I.f5, t('f5'), () => seek((S.ghost ? S.gt : S.t) + 5))); if (!S.ghost) L.push(ic(I.nl, t('nextl'), () => lapJ(1)));
  const tm = el('span', 'tm'); tm.id = 'tm'; const r = el('select'); r.setAttribute('aria-label', t('rate')); for (const x of [.1, .25, .5, 1, 2, 5, 10, 30]) { const o = el('option', '', nf(x, x < 1 ? (x === .25 ? 2 : 1) : 0) + '×'); o.value = x; r.append(o); } r.value = S.rate; r.onchange = () => { S.rate = +r.value; }; S.rateSel = r; L.push(tm, r, el('span', 'sp'));
  if (S.ghost) { const b = el('button', 'dx', t('duelx')); b.type = 'button'; b.onclick = stopDuel; L.push(b); } else { const g = el('select', 'gl'); g.setAttribute('aria-label', t('golap')); const o0 = el('option', '', t('golap')); o0.value = ''; g.append(o0); for (let n = 1; n <= (S.race.timed ? S.A.laps.n.length : S.race.nLaps); n++) { const o = el('option', '', `${t('lap')} ${n}${S.race.timed && S.A.laps.lt[n - 1] ? '  ' + fmtLap(S.A.laps.lt[n - 1]) : ''}`); o.value = n; g.append(o); } g.onchange = () => { if (g.value) seek(lapStart(+g.value)); g.value = ''; g.blur(); }; L.push(g); } { const p = ic(I.pen, 'Draw (D)', () => ink.toggle(), 'ico drb'); p.setAttribute('aria-pressed', ink.on); L.push(p); } C.replaceChildren(...L); play(S.play);
}
// ------------------------------------------------------------------ time bar
let base = null, bk = '';
function scrub() {
  const cv = $('scrub').firstElementChild, W = cv.clientWidth, H = cv.clientHeight; if (!W) return; const dpr = Math.min(2, devicePixelRatio || 1), R = S.race, dur = S.ghost ? S.ghost.dur : R.dur, l = 12, w = W - 24, X = v => l + v / dur * w, key = [W, H, S.ghost ? 'g' + S.ghost.g.map(g => g.d.c + g.li) : 'r', S.sel.map(d => d.c).join('+'), R.h.year, R.h.slug].join();
  if (key !== bk) { bk = key; base = document.createElement('canvas'); base.width = W * dpr; base.height = H * dpr; const g = base.getContext('2d'); g.scale(dpr, dpr); const y = 6, h = Math.min(13, H - 20); g.fillStyle = '#34373b'; g.fillRect(l, y, w, h); g.font = "500 11px 'Archivo Variable',sans-serif"; g.textAlign = 'center'; g.fillStyle = '#a3a6ab';
    if (!S.ghost) {
      R.h.status.forEach((s, i) => { const c = { 2: '#8a7420', 4: '#f4c20d', 5: '#e23b2e', 6: '#c9a21a', 7: '#c9a21a' }[s[1]]; if (!c) return; const e = R.h.status[i + 1]?.[0] ?? dur; g.fillStyle = c; g.fillRect(X(s[0]), y, Math.max(1.5, X(Math.min(e, dur)) - X(s[0])), h); });
      g.fillStyle = '#e23b2e'; if (!R.timed) for (const [a, b] of R.red) g.fillRect(X(a), y, X(b) - X(a), h);
      R.h.wx.forEach((q, i) => { if (!q[7]) return; const a = Math.max(0, q[0]), e = Math.min(dur, R.h.wx[i + 1]?.[0] ?? q[0] + 60); if (e > a) { g.fillStyle = '#4f94ee'; g.fillRect(X(a), y + h + 1, X(e) - X(a) + .5, 3); } });
      if (R.timed) { for (const [a, b, n] of R.seg) { g.fillStyle = 'rgba(241,239,233,.16)'; g.fillRect(X(a), y, X(b) - X(a), h); if (n) { g.fillStyle = '#c4c6c9'; g.fillText(n, X((a + b) / 2), y + h + 13); } } const L = S.A.laps, bi = bestLap(S.A); L.lt.forEach((x, i) => { if (!x || L.pin[i] != null || L.pout[i] != null || L.t0[i] == null || L.t1[i] == null) return; g.globalAlpha = i === bi ? 1 : .5; g.fillStyle = i === bi ? '#c77dff' : colA(); g.fillRect(X(L.t0[i]), y, Math.max(2, X(L.t1[i]) - X(L.t0[i])), h); g.globalAlpha = 1; }); }
      const N = R.timed ? 0 : R.nLaps, stp = Math.max(1, Math.ceil(N / (w / 34) / 5) * 5); for (let n = 1; n <= N; n++) { const s = R.lapStart[n]; if (s == null) continue; g.fillStyle = 'rgba(23,24,26,.75)'; g.fillRect(X(s) - .5, y, 1, n % 5 ? 4 : h); if (n === 1 || n % stp === 0) { g.fillStyle = '#a3a6ab'; g.fillText(n, X(s), y + h + 13); } }
      for (const m of moments(R, S.path)) if (m.k === 'crash' || m.k === 'spin' || m.k === 'touch') { const x = X(m.t), c = m.k === 'crash' ? '#ff5a4d' : '#ff9d47'; g.strokeStyle = c; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 2.6, y + 3.6); g.lineTo(x + 2.6, y + 9); g.moveTo(x + 2.6, y + 3.6); g.lineTo(x - 2.6, y + 9); g.stroke(); }
      if (!R.timed) for (const [d, c] of S.sel.slice(0, 4).map(d => [d, colOf(d)]).reverse()) d.laps.pin.forEach(p => { if (p != null) { g.fillStyle = c; g.beginPath(); g.moveTo(X(p), y + h - 1); g.lineTo(X(p) - 4, y - 5); g.lineTo(X(p) + 4, y - 5); g.fill(); } });
    } else { let lx = -99; const tr = S.ghost.g[0].tr; for (const [n, s] of R.T.corners) { const q = tr.t[clamp(Math.round(s / tr.step), 0, tr.m)]; g.fillStyle = 'rgba(23,24,26,.7)'; g.fillRect(X(q), y, 1, h); if (X(q) - lx < 17) continue; lx = X(q); g.fillStyle = '#a3a6ab'; g.fillText(n, X(q), y + h + 13); } } }
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0); g.scale(dpr, dpr); const v = S.ghost ? S.gt : S.t, x = X(v); g.fillStyle = 'rgba(241,239,233,.30)'; g.fillRect(l, 6, x - l, 3); g.fillStyle = '#f1efe9'; g.fillRect(x - 1.5, 1, 3, 23); g.beginPath(); g.arc(x, 12, 6.5, 0, 6.3); g.fill(); g.fillStyle = '#e23b2e'; g.beginPath(); g.arc(x, 12, 3, 0, 6.3); g.fill();
  const tm = $('tm'); if (tm) { const q = S.ghost ? fmtLap(S.gt, 2) : fmtClock(S.t - R.zero); if (tm.textContent !== q) tm.textContent = q; }
}
{ const s = $('scrub'), tip = $('stip'), at = e => { const r = s.getBoundingClientRect(), dur = S.ghost ? S.ghost.dur : S.race.dur; return clamp((e.clientX - r.left - 12) / (r.width - 24), 0, 1) * dur; }; let dn = false, was = false; const show = e => { const v = at(e), r = s.getBoundingClientRect(); tip.hidden = false; tip.textContent = S.ghost ? fmtLap(v, 2) : `${S.race.when(v)}, ${fmtClock(v - S.race.zero)}${{ 4: ', SC', 5: ', ' + t('redf'), 6: ', VSC' }[S.race.status(v)] || ''}`; const w = tip.offsetWidth; tip.style.transform = `translateX(${clamp(e.clientX - r.left - w / 2, 4, r.width - w - 4)}px)`; };
  s.onpointerdown = e => { if (!S.race) return; dn = true; was = S.play; S.play = false; s.setPointerCapture(e.pointerId); seek(at(e)); show(e); }; s.onpointermove = e => { if (!S.race) return; show(e); if (dn) seek(at(e)); }; s.onpointerup = s.onpointercancel = e => { if (dn) { dn = false; play(was); } if (e.pointerType !== 'mouse') tip.hidden = true; }; s.onpointerleave = () => { if (!dn) tip.hidden = true; }; }

// ------------------------------------------------------------------ track colouring
const RAMP = [[44, 26, 120], [122, 28, 142], [196, 50, 118], [240, 104, 74], [252, 172, 52], [244, 240, 90]]; export const ramp = u => { u = clamp(u, 0, 1) * 5; const i = Math.min(4, u | 0), f = u - i; return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * f); };
export function paint(kind) {
  if (kind) S.paint = kind; const V = S.view, P = S.path, R = S.race, W = V.world, k = S.paint; if (k === 'none') { W.overlay(null); legend(); return; } const li = lapOf('A'), tr = S.A && li >= 0 ? lapTrace(R, P, S.A, li) : null, st = P.step, hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  if (k === 'drs') { W.overlay(i => R.T.drs.some(([a, b]) => mod(i * st - a, P.L) < mod(b - a, P.L)) ? [53, 168, 95, 255] : null); legend(); return; } if (k === 'grade') { W.overlay(i => { const s = clamp(P.tu[i] * 100 / 8, -1, 1); return [...(s > 0 ? [lerp(120, 252, s), lerp(120, 140, s), lerp(122, 40, s)] : [lerp(120, 60, -s), lerp(120, 150, -s), lerp(122, 250, -s)]), 255]; }); legend(); return; }
  if (!tr) { W.overlay(null); legend(); return; } const j = i => clamp(Math.round(i * st / tr.step), 0, tr.m);
  if (k === 'v') W.overlay(i => [...ramp((tr.v[j(i)] - 60) / 270), 255]); else if (k === 'gear') W.overlay(i => [...ramp((tr.gear[j(i)] - 1) / 7), 255]); else if (k === 'g') W.overlay(i => [...ramp(Math.abs(tr.ay[j(i)]) / 5), 255]);
  else if (k === 'pedal') W.overlay(i => { const q = j(i); return tr.brk[q] > 50 ? [226, 59, 46, 255] : tr.thr[q] > 95 ? [46, 168, 92, 255] : tr.thr[q] > 8 ? [178, 190, 70, 255] : [120, 122, 126, 255]; });
  else if (k === 'dom') { const lb = lapOf('B'), tb = S.B && lb >= 0 ? lapTrace(R, P, S.B, lb) : null; if (!tb) { W.overlay(null); legend(); return; } const n = 26, a = hx(colA()), b = hx(colB()), win = []; for (let q = 0; q < n; q++) { const x = Math.round(q / n * tr.m), y = Math.round((q + 1) / n * tr.m); win.push(tr.t[y] - tr.t[x] <= tb.t[y] - tb.t[x]); } W.overlay(i => [...(win[Math.min(n - 1, Math.floor(i / P.n * n))] ? a : b), 255]); }
  legend();
}
function legend() { const L = $('legend'), k = S.paint; if (k === 'none') { L.className = ''; return; } L.className = 'on'; const gr = `linear-gradient(90deg,${RAMP.map(c => `rgb(${c})`).join()})`, s = (c, x) => `<span style="--c:${c}"><i></i>${esc(x)}</span>`; const n = S.A && lapOf('A') >= 0 ? `${S.A.c}, ${t('lap').toLowerCase()} ${S.A.laps.n[lapOf('A')]}` : ''; L.innerHTML = { v: `${n}<span>60</span><div class="gr" style="background:${gr}"></div><span>330 km/h</span>`, gear: `${n}<span>1</span><div class="gr" style="background:${gr}"></div><span>8</span>`, g: `${n}<span>0</span><div class="gr" style="background:${gr}"></div><span>5 G</span>`, pedal: `${n}` + s('#2ea85c', t('full')) + s('#b2be46', 'Partial') + s('#e23b2e', t('brk')) + s('#787a7e', 'Coasting'), dom: s(colA(), S.A?.c) + (S.B ? s(colB(), S.B.c) : ''), drs: s('#35a85f', R0() ? t('p_drs') : 'No DRS zones in this race'), grade: `<span>−8%</span><div class="gr" style="background:linear-gradient(90deg,#3c96fa,#78787a,#fc8c28)"></div><span>+8%</span>` }[k] || ''; }
const R0 = () => S.race?.T.drs.length > 0;

// ------------------------------------------------------------------ settings
$('set').onclick = () => { const M = $('menu'); if (!M.hidden) { M.hidden = true; return; } const V = S.view; if (!V) return; const ck = (k, v, f) => { const l = el('label', '', t(k)), i = el('input'); i.type = 'checkbox'; i.checked = v; i.onchange = () => f(i.checked); l.append(i); return l; }, sel = (k, v, o, f) => { const l = el('label', '', t(k)), s = el('select'); for (const [a, b] of o) { const q = el('option', '', b); q.value = a; s.append(q); } s.value = v; s.onchange = () => f(s.value); l.append(s); return l; }, sv = () => store.set('show', { labels: V.show.labels, corners: V.show.corners, trails: V.show.trails, big: V.show.big });
  const tool = (x, f) => { const b = el('button', 'bt', x); b.type = 'button'; b.onclick = () => { M.hidden = true; f(); }; return b; }, tools = el('div', 'tools'); tools.append(tool('Draw', () => ink.toggle()), tool('Record', () => creator.toggle()), ...(self === top ? [tool('Copy link', linkNow)] : []));
  const q0 = asked(); M.replaceChildren(tools, sel('paint', S.paint, ['none', 'v', 'pedal', 'gear', 'g', 'dom', 'drs', 'grade'].map(k => [k, t('p_' + k)]), v => paint(v)), ck('clean', $('race').classList.contains('clean'), v => { clean(v); M.hidden = true; }), ck('labels', V.show.labels, v => { V.show.labels = v; sv(); }), ck('corn', V.show.corners, v => { V.show.corners = v; sv(); }), ck('bcast', store.get('bc', true), v => store.set('bc', v)), ck('trails', V.show.trails, v => { V.show.trails = v; sv(); }), ck('big', V.show.big, v => { V.show.big = v; sv(); }), ck('spin', V.auto, v => { V.auto = v; store.set('turn', v); }), ck('skipred', S.skipRed, v => { S.skipRed = v; store.set('skipred', v); }), ck('real', !!store.get('real', false), v => { store.set('real', v); setReal(v); }), sel('qual', q0, [['auto', t('qa') + (q0 === 'auto' ? ` (${t({ low: 'ql', mid: 'qm', high: 'qh', ultra: 'qu' }[V.qn])})` : '')], ['low', t('ql')], ['mid', t('qm')], ['high', t('qh')], ['ultra', t('qu')]], v => { store.set('quality', v); if (v === 'ultra') store.set('real', true); reView(quality()); }), ck('eco', !!S.eco, v => { S.eco = v; store.set('eco', v); S.pace.T.length = 0; }), graphics(V), Object.assign(document.createElement('p'), { id: 'perf', className: 'perf' }), el('p', '', t('keys'))); M.hidden = false; };
// details of the picture, one by one: they hold whatever the quality is
function graphics(V) {
  const g = store.get('gfx', {}), D = el('details', 'gfx'), put = (k, v) => { g[k] = v; store.set('gfx', g); V.tune(g); }, row = (n, c) => { const l = el('label', '', n); l.append(c); return l; }, ck = (n, k) => { const i = el('input'); i.type = 'checkbox'; i.checked = g[k] !== false; i.onchange = () => put(k, i.checked); return row(n, i); }, sel = (n, k, d, o) => { const s = el('select'); for (const [a, b] of o) { const q = el('option', '', b); q.value = a; s.append(q); } s.value = g[k] ?? d; s.onchange = () => put(k, +s.value); return row(n, s); };
  D.open = store.get('gfxo', false); D.ontoggle = () => store.set('gfxo', D.open); D.append(el('summary', '', 'Graphics, in detail'), sel('Motion blur', 'blur', 1, [[0, 'Off'], [.5, 'Light'], [1, 'Normal'], [2, 'Strong']]), ck('Blurred background on TV', 'dof'), ck('Glow of the lights', 'glow'), ck('Film grain', 'grain'), sel('People', 'people', 1, [[1, 'Full'], [.5, 'Half'], [.2, 'Few'], [0, 'None']]), ck('Balloons, flags, marshals', 'life')); return D;
}
document.addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu,#set')) $('menu').hidden = true; });
// what the watcher asked for (Auto unless another is taken from the menu), and the setting it stands for
function asked() { return store.get('quality', 'auto'); }
function quality() { const q = asked(); return q === 'auto' ? choose() : q; }
async function reView(q) { const { View } = await import('./view.js'), o = S.view, sh = o.show, cam = S.cam, au = o.auto; o.dispose(); const V = S.view = new View($('gl'), S.race, S.path, q); newPace(V, asked() === 'auto'); V.show = sh; V.auto = au; if (store.get('real', false)) setReal(true); layout(); V.onPick = (d, ev) => pick(d, ev.shiftKey || ev.metaKey || ev.ctrlKey ? 'B' : 'A', true); V.onMode = m => { S.cam = m; cams(); }; setSel(S.sel); paint(); if (cam && cam !== 'all') { V.frame(S.t, .016, false, 1); setCam(cam); } }
$('back').onclick = () => { location.hash = ''; };
if (self !== top) $('share').hidden = true;                    // inside another page the address cannot be shared
$('share').onclick = linkNow; $('mk').onclick = () => creator.toggle();
addEventListener('keydown', e => { if (!S.race || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key; if (k === ' ') { if (e.target.tagName === 'BUTTON' && !e.target.closest('#ctl,#cams')) return; e.preventDefault(); play(!S.play); } else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); const d = k === 'ArrowLeft' ? -1 : 1; if (e.shiftKey && !S.ghost) seek(lapStart(lapNum() + d)); else seek((S.ghost ? S.gt : S.t) + 5 * d); } else if (/^[1-9]$/.test(k)) setCam(CAMS[+k - 1]); else if (k === 'h' || k === 'H') clean(); else if (k === 'm' || k === 'M') mixer.mute(); else if (k === 'd' || k === 'D') ink.toggle(); else if (k === 'f' || k === 'F') aero(); else if (k === 'p' || k === 'P') photo(); else if (k === 'c' || k === 'C') creator.toggle(); else if (k === 'Escape') { $('menu').hidden = $('mixer').hidden = true; if (creator.on) creator.toggle(false); else if (S.ghost) stopDuel(); } });
// ------------------------------------------------------------------ layout, sound
$('snd').onclick = () => mixer.toggle($('snd')); mixer.icon(); for (const b of document.querySelectorAll('.drb')) b.onclick = () => ink.toggle(); ink.save = () => creator.quick();
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (S.race && S.sound.on) S.sound.unlock(); }, { passive: true });
const guard = () => S.sound.guard(!!S.race && !document.hidden && (S.play || S.film)); setInterval(guard, 350); for (const e of ['visibilitychange', 'focus', 'pageshow']) addEventListener(e, guard); navigator.mediaDevices?.addEventListener?.('devicechange', guard);
export function clean(v = !$('race').classList.contains('clean')) { $('race').classList.toggle('clean', v); layout(); if (S.cam === 'all') S.view.overview(); }
$('unclean').onclick = () => clean(false);
// margins of the free area, and floating stage when scrolling to the charts
export function layout() {
  { const mob = innerWidth <= 860, C = $('cams'), T = $('time'); if (mob && C.parentNode !== T) T.prepend(C); else if (!mob && C.parentNode === T) $('toast').before(C); }
  const V = S.view, st = $('stage'); if (!S.race) return; const desk = innerWidth > 860, tp = $('top').getBoundingClientRect(), pip = desk && tp.bottom < innerHeight * .42; if (!pip) $('stage').classList.remove('shut'); if (pip !== st.classList.contains('pip')) { st.classList.toggle('pip', pip); V?.resize(); } if (!V) return; if (creator.on) { creator.fit(); ink.fit(); return; } ink.fit(); if (pip) V.setPad(0, 0, 0, 0); else if (!desk) V.setPad(34, 0, 0, 0); else if ($('race').classList.contains('clean')) V.setPad(0, 0, 0, 0); else V.setPad(92, $('side').offsetWidth + 20, $('hud').offsetHeight + 14, $('tower').offsetWidth + 20);
}
addEventListener('scroll', layout, { passive: true }); addEventListener('resize', () => { layout(); uiT = 0; }); $('px').onclick = e => { e.stopPropagation(); $('stage').classList.add('shut'); }; $('stage').addEventListener('click', () => { if ($('stage').classList.contains('pip')) scrollTo({ top: 0, behavior: 'smooth' }); });
boot();
