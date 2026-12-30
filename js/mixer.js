// Volumes: everything, engines, team radio, the rest. For those who talk over a race, or want to hear one car only
import { S, toast } from './main.js';
import { $, el, store } from './util.js';
import { MIX } from './audio.js';
import { HOSTED } from './hud.js';
const ICO = { on: '<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6L7 10zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 10v4h3l5 4V6L7 10zM16 10l5 5M21 10l-5 5"/></svg>' };
export const mixer = {
  vol: { all: .9, eng: .9, radio: 1, amb: .8, ...store.get('mix', {}) }, off: store.get('mixoff', {}), solo: store.get('solo', false),
  value(k) { return this.off[k] ? 0 : this.vol[k]; },
  apply() { const s = S.sound; s.setMix(Object.fromEntries(MIX.map(([k]) => [k, this.value(k)]))); s.solo = this.solo; store.set('mix', this.vol); store.set('mixoff', this.off); store.set('solo', this.solo); this.icon(); },
  icon() { const m = this.value('all') === 0; for (const b of document.querySelectorAll('#snd,.mxb')) { b.innerHTML = m ? ICO.off : ICO.on; b.setAttribute('aria-label', m ? 'Sound is off. Volumes' : 'Volumes'); b.title = 'Volumes (M mutes)'; } },
  mute(k = 'all', v = !this.off[k]) { this.off[k] = v; if (!v && this.vol[k] < .05) this.vol[k] = .8; this.apply(); if (this.box && !this.box.hidden) this.draw(); if (k === 'all') toast(v ? 'Sound off' : 'Sound on'); S.sound.unlock(); },
  toggle(at) { const B = this.box ||= $('mixer'); if (!B.hidden) { B.hidden = true; return; } S.sound.unlock(); B.hidden = false; this.draw(); const r = at.getBoundingClientRect(), up = r.top > innerHeight / 2, w = B.offsetWidth; B.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; B.style.top = (up ? r.top - B.offsetHeight - 8 : r.bottom + 8) + 'px'; },
  draw() {
    this.box.replaceChildren(...MIX.map(([k, l]) => { const w = el('div', 'mr' + (k === 'all' ? ' top' : '')), b = el('button', 'ico'), r = el('input'), p = el('span', 'pc'); b.type = 'button'; const v = this.value(k), set = () => { const v = this.value(k); b.innerHTML = v ? ICO.on : ICO.off; b.setAttribute('aria-label', `${v ? 'Mute' : 'Unmute'}: ${l}`); r.value = Math.round(v * 100); r.style.setProperty('--v', Math.round(v * 100) + '%'); p.textContent = v ? Math.round(v * 100) + '%' : 'off'; }; r.type = 'range'; r.min = 0; r.max = 100; r.setAttribute('aria-label', l); r.oninput = () => { this.vol[k] = r.value / 100; this.off[k] = false; this.apply(); set(); }; b.onclick = () => { this.off[k] = !!this.value(k); if (!this.off[k] && this.vol[k] < .05) this.vol[k] = .8; this.apply(); set(); }; w.append(b, el('label', '', l), r, p); set(); return w; }));
    const c = (l, v, f) => { const w = el('label', 'ck', l), i = el('input'); i.type = 'checkbox'; i.checked = v; i.onchange = () => f(i.checked); w.prepend(i); return w; }; this.box.append(c('Only the engine of the car I follow', this.solo, v => { this.solo = v; this.apply(); }));
    if (HOSTED) this.box.append(el('p', 'nt', 'Engine sound and team radio play on the site itself, gabrielevierti.github.io/sector4: this preview cannot run them.')); else { const w = el('label', 'ck', 'Radio messages of'), s = el('select'); for (const [v, x] of [['ab', 'the drivers I select'], ['all', 'every driver'], ['off', 'nobody']]) { const o = el('option', '', x); o.value = v; s.append(o); } s.value = store.get('radio', 'ab'); s.onchange = () => S.setRadio?.(s.value); w.append(s); this.box.append(w); }
  }
};
document.addEventListener('pointerdown', e => { const B = $('mixer'); if (B && !B.hidden && !e.target.closest('#mixer,#snd,.mxb')) B.hidden = true; });
