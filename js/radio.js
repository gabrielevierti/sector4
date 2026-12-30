// Team radio in step with the race. A message starts at its own second of the replay and stays tied to it: pause the race and it pauses,
// scrub into the middle of it and it starts from there. Clips are fetched a little ahead, so they start on time.
// Choosing a driver plays his last message again. The panel on the picture shows who is talking to whom and the track of the clip.
import { el, clamp, onDark, $ } from './util.js';
import { t } from './text.js';
const AHEAD = 20, LATE = 25, mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function radioDesk(S, R, { url, mode, changed, blocked }) {
  const snd = S.sound, box = $('rdo'); let cur = null, done = null, prev = null, wait = [], probe = 0, was = false, dead = false, ft = 0, cv = null, tm = null;
  const list = () => S.radio || [], mine = r => mode() === 'all' || r[1] === S.A?.c || r[1] === S.B?.c, ready = () => !blocked && snd.on && snd.ctx?.state === 'running' && mode() !== 'off' && !S.ghost;
  const clip = r => snd.clip(url(r)).catch(e => { if (snd.ctx) r.bad = 1; throw e; });
  const stop = () => { if (!cur) return; done = cur.r; cur = null; snd.stopRadio(); panel(); changed(); };
  /** live: tied to the clock of the race; otherwise a replay from the start */
  async function play(r, live, off = 0) {
    const c = cur = { r, live, d: R.byCode[r[1]], paused: false }; panel(); changed();
    try { const k = await clip(r); if (cur !== c || dead) return; if (live && live !== 'late') off = Math.max(0, S.t - r[0]); if (off > k.dur - .2) { cur = null; panel(); changed(); return; } c.k = k; snd.playClip(k, c.d?.team, off); panel(); } catch { if (cur === c) { cur = null; panel(); changed(); } }
  }
  snd.onRadioEnd = () => { if (!cur) return; done = cur.r; cur = null; panel(); changed(); };
  // ---- called all the time with the clock of the race
  function tick(tt) {
    if (dead || !list().length) return; const rd = ready(), jump = prev == null || tt < prev - .05 || tt - prev > 3 || rd && !was, p0 = prev; was = rd; if (jump) probe = performance.now() + 4000; prev = tt; if (jump) { done = null; wait = []; }
    if (cur && !ready()) { stop(); return; }
    if (cur?.k && cur.live) {      // tied to the race
      const pos = snd.radioPos(); if (!S.play && !cur.paused) { cur.paused = true; cur.at = pos; snd.haltClip(); panel(); } else if (S.play && cur.paused) { cur.paused = false; snd.playClip(cur.k, cur.d?.team, cur.live === 'late' || S.rate !== 1 ? cur.at : Math.max(0, tt - cur.r[0]), true); panel(); }
      else if (jump) { const o = tt - cur.r[0]; if (o < 0 || o > cur.k.dur) { stop(); } else if (Math.abs(o - pos) > 1) snd.playClip(cur.k, cur.d?.team, o, true); }
    }
    if (!ready() || !S.play || S.rate > 2) return;
    for (const r of list()) { if (r[0] < tt - 1) continue; if (r[0] > tt + AHEAD) break; if (mine(r) && !r.bad) clip(r).catch(() => {}); }
    // a message that is on the air at this second: entered now, or in the middle of it after a jump
    const look = performance.now() < probe; for (const r of list()) { if (r[0] > tt) break; if (r[0] < tt - 60 || r === done || r === cur?.r || r.bad || !mine(r)) continue; const fresh = !jump && p0 != null && r[0] > p0, k = snd.known(url(r)); if (!fresh && look && !k) clip(r).catch(() => {}); if (!fresh && !(look && k && tt - r[0] < k.dur - .4)) continue; if (!cur || !cur.live || r[1] === S.A?.c && cur.r[1] !== r[1]) play(r, true); else wait.push(r); }
    if (!cur && wait.length) { const r = wait.shift(); if (tt - r[0] < LATE) play(r, 'late'); }
  }
  // ---- the driver you choose: what he is saying now, or his last message again
  function focus(d) { clearTimeout(ft); ft = setTimeout(async () => {
    if (dead || !ready() || !list().length) return; const L = list().filter(r => r[1] === d.c && r[0] <= S.t && !r.bad), r = L[L.length - 1]; if (cur && cur.r[1] !== d.c) stop(); if (!r || cur?.r === r) return;
    let k = null; try { k = await clip(r); } catch { return; } if (S.A !== d && S.B !== d) return; play(r, S.play && S.rate <= 1 && S.t - r[0] < k.dur - .5);
  }, 260); }
  // ---- the panel
  function panel() {
    box.classList.toggle('on', !!cur); if (!cur) return; const { d, r, live, k, paused } = cur; box.style.setProperty('--c', onDark(d.col)); cv = el('canvas'); tm = el('span', 'tm', k ? `0:00 / ${mmss(k.dur)}` : ''); const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Stop this message'); x.onclick = stop;
    const st = el('span', 'st' + (live && !paused ? ' now' : ''), paused ? 'Paused' : live ? 'Now' : `${t('lap')} ${R.lapNow(r[0])}, replay`), h = el('div', 'h'); h.append(el('b', '', d.ln), el('span', 'ar', '⇄'), el('span', 'tn', d.team), st); const b = el('div', 'b'); b.append(cv, tm, x); box.replaceChildren(el('i'), h, b); box.setAttribute('aria-label', `Team radio, ${d.ln} and ${d.team}`);
    cv.onclick = e => { if (!cur?.k) return; const q = cv.getBoundingClientRect(), o = clamp((e.clientX - q.left) / q.width, 0, .98) * cur.k.dur; if (cur.live && cur.live !== 'late') S.t = cur.r[0] + o; else snd.playClip(cur.k, cur.d?.team, o, true); };
  }
  /** called at every frame while a message plays */
  function frame() {
    if (!cur || !cv?.isConnected) return; const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!W) return; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); track(g, 0, 0, W, H, box.style.getPropertyValue('--c'), '#565b61');
    if (cur.k) tm.textContent = `${mmss(position())} / ${mmss(cur.k.dur)}`;
  }
  const position = () => !cur?.k ? 0 : cur.paused ? cur.at : clamp(snd.radioPos() ?? 0, 0, cur.k.dur);
  /** the track of the clip: the part already heard in the colour of the team, the bars around the needle move with the voice */
  function track(g, x, y, w, h, c, off) { const N = Math.max(24, Math.floor(w / 4.2)), pk = cur?.k?.peaks, u = cur?.k ? position() / cur.k.dur : 0, lv = cur?.k && !cur.paused ? Math.max(...(snd.levels(6) || [0])) : 0, bw = w / N; for (let i = 0; i < N; i++) { const p = i / N; let a = pk ? pk[Math.floor(p * pk.length)] : .12 + .06 * Math.sin(performance.now() / 160 + i * .7); if (Math.abs(p - u) < .02) a = Math.max(a, lv); const q = Math.max(2, a * h); g.fillStyle = p <= u ? c : off; g.fillRect(x + i * bw, y + (h - q) / 2, bw * .62, q); } }
  return { tick, frame, focus, stop, track, now: () => cur?.r || null, state: () => cur && { ...cur, pos: position(), lap: R.lapNow(cur.r[0]) }, toggle: r => { if (cur?.r === r) stop(); else { if (!snd.on) S.setSound?.(true); play(r, false); } }, end() { dead = true; clearTimeout(ft); cur = null; snd.stopRadio(); snd.onRadioEnd = null; box.classList.remove('on'); } };
}
