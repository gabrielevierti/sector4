// Canvas charts: stacked panels sharing one X axis, with zoom, crosshair and tooltip
import { clamp, el, upper } from './util.js';
const INK = '#f1efe9', MUT = '#9b9ea3', GRID = 'rgba(255,255,255,.075)', FONT = "'Archivo Variable', Archivo, system-ui, sans-serif";
export const ticks = (a, b, n) => { const r = (b - a) / Math.max(1, n), p = 10 ** Math.floor(Math.log10(r || 1)), f = r / p, s = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p, o = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) o.push(Math.abs(v) < 1e-9 ? 0 : v); return o; };

export class Chart {
  constructor(host, opt) {
    this.host = host; this.o = opt; this.cv = el('canvas', 'cv'); this.tip = el('div', 'tip'); this.tip.hidden = true; host.replaceChildren(this.cv, this.tip); this.x = null; this.hov = null; this.pan = null;
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(host); const c = this.cv; c.style.touchAction = 'pan-y'; c.tabIndex = 0;
    c.addEventListener('pointermove', e => this.move(e)); c.addEventListener('pointerleave', () => { if (!this.drag) this.leave(); }); c.addEventListener('pointerdown', e => { const p = this.pos(e); this.drag = { x: p.x, sx: this.inv(p.x), t: e.pointerType }; if (e.pointerType === 'mouse') c.setPointerCapture(e.pointerId); this.move(e); });
    c.addEventListener('pointerup', e => { const d = this.drag, p = this.pos(e); this.drag = null; if (d && Math.abs(p.x - d.x) > 14 && this.o.zoom !== false) { const a = Math.min(d.sx, this.inv(p.x)), b = Math.max(d.sx, this.inv(p.x)); this.x = [a, b]; this.o.onZoom?.(this.x); this.draw(); } else if (d) { const h = this.hit(p); this.o.onClick?.(this.inv(p.x), h, p); this.draw(); } }); c.addEventListener('pointercancel', () => { this.drag = null; this.draw(); });
    c.addEventListener('dblclick', () => this.reset()); c.addEventListener('wheel', e => { if (this.o.zoom === false || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const p = this.pos(e), q = this.inv(p.x), [a, b] = this.dom(), k = Math.exp(e.deltaY * .003); const na = q - (q - a) * k, nb = q + (b - q) * k; this.x = nb - na >= this.o.x[1] - this.o.x[0] ? null : [Math.max(this.o.x[0], na), Math.min(this.o.x[1], nb)]; this.o.onZoom?.(this.x); this.draw(); }, { passive: false });
    this.draw();
  }
  set(o) { Object.assign(this.o, o); this.draw(); }
  reset() { this.x = null; this.o.onZoom?.(null); this.draw(); }
  dom() { return this.x || this.o.x; }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  sx(v) { const [a, b] = this.dom(); return this.l + (v - a) / (b - a) * this.pw; }
  inv(x) { const [a, b] = this.dom(); return clamp(a + (x - this.l) / this.pw * (b - a), a, b); }
  hit(p) { const o = this.o; if (o.nearest) return o.nearest(this, p); return null; }
  leave() { this.hov = null; this.tip.hidden = true; this.o.onHover?.(null); this.draw(); }
  move(e) { const p = this.pos(e); if (p.x < this.l - 6 || p.x > this.l + this.pw + 6) return this.drag ? 0 : this.leave(); this.hov = p; const v = this.inv(p.x), h = this.hit(p); this.o.onHover?.(v, h); this.draw(); this.tooltip(v, h, p); }
  tooltip(v, h, p) { const n = this.o.tip?.(v, h); if (!n) { this.tip.hidden = true; return; } this.tip.replaceChildren(n); this.tip.hidden = false; const w = this.tip.offsetWidth, W = this.host.clientWidth, hh = this.tip.offsetHeight; let x = p.x + 16; if (x + w > W - 4) x = p.x - w - 16; this.tip.style.transform = `translate(${clamp(x, 2, Math.max(2, W - w - 2))}px,${clamp(p.y - hh / 2, 2, Math.max(2, this.H - hh - 2))}px)`; }
  mark(v) { this.mk = v; this.draw(); }
  draw() {
    const o = this.o, W = this.host.clientWidth; if (!W || !o.panels) return; const P = o.panels, H = o.fill ? Math.max(180, this.host.clientHeight) : P.reduce((a, p) => a + p.h, 0) + (o.top ?? 8) + 22; const dpr = Math.min(2.5, devicePixelRatio || 1), c = this.cv; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + 'px'; c.style.width = W + 'px'; } this.H = H;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); this.l = o.left ?? 44; this.pw = W - this.l - (o.right ?? 12); const [xa, xb] = this.dom(); let y = o.top ?? 8; const fh = o.fill ? (H - y - 22) / P.reduce((a, p) => a + p.h, 0) : 1; g.font = `500 11px ${FONT}`; g.textBaseline = 'middle';
    // vertical bands (flags, sectors)
    for (const b of o.bands || []) { const a = this.sx(Math.max(b.a, xa)), e = this.sx(Math.min(b.b, xb)); if (e > a) { g.fillStyle = b.c; g.fillRect(a, y, Math.max(1, e - a), H - 22 - y); } }
    this.py = [];
    for (const p of P) {
      const h = p.h * fh, t = y + (p.title ? 15 : 4), b = y + h - 5; let [lo, hi] = p.y || [Infinity, -Infinity]; if (!p.y) { for (const s of p.series) { const i0 = s.x ? Math.max(0, upper(s.x, xa) - 1) : Math.max(0, Math.floor(xa / s.step)), i1 = s.x ? Math.min(s.x.length, upper(s.x, xb) + 1) : Math.min(s.y.length, Math.ceil(xb / s.step) + 1); for (let i = i0; i < i1; i++) { const v = s.y[i]; if (v == null || !isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; } } if (!isFinite(lo)) { lo = 0; hi = 1; } if (p.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } const m = (hi - lo) * .07 || .5; lo -= p.zero && lo === 0 ? 0 : m; hi += m; }
      const sy = v => p.inv ? t + (v - lo) / (hi - lo) * (b - t) : b - (v - lo) / (hi - lo) * (b - t); this.py.push({ p, t, b, sy, lo, hi, iy: q => p.inv ? lo + (q - t) / (b - t) * (hi - lo) : lo + (b - q) / (b - t) * (hi - lo) });
      g.strokeStyle = GRID; g.lineWidth = 1; g.fillStyle = MUT; g.textAlign = 'right'; g.font = `500 11px ${FONT}`; let lq = -99; for (const v of p.ticks || ticks(lo, hi, Math.max(2, Math.round((b - t) / 34)))) { const q = Math.round(sy(v)) + .5; if (q < t - 1 || q > b + 1 || Math.abs(q - lq) < 11) continue; lq = q; g.beginPath(); g.moveTo(this.l, q); g.lineTo(this.l + this.pw, q); g.stroke(); g.fillText(p.fmt ? p.fmt(v) : v, this.l - 6, q); }
      if (p.title) { g.textAlign = 'left'; g.fillStyle = INK; g.font = `600 12px ${FONT}`; g.fillText(p.title, this.l + 2, y + 7); if (p.est) { const w = g.measureText(p.title).width; g.fillStyle = MUT; g.font = `500 11px ${FONT}`; g.fillText(p.est, this.l + w + 9, y + 7); } }
      g.save(); g.beginPath(); g.rect(this.l, t - 3, this.pw, b - t + 6); g.clip(); p.under?.(g, this, sy);
      for (const s of p.series) { g.strokeStyle = s.c; g.globalAlpha = s.a ?? 1; g.lineWidth = s.w ?? 1.8; g.lineJoin = 'round'; g.setLineDash(s.dash || []); const X = s.x, Y = s.y, n = Y.length; let i0 = X ? Math.max(0, upper(X, xa) - 2) : Math.max(0, Math.floor(xa / s.step) - 1), i1 = X ? Math.min(n, upper(X, xb) + 2) : Math.min(n, Math.ceil(xb / s.step) + 2); g.beginPath(); let pen = false; const sk = Math.max(1, Math.floor((i1 - i0) / (this.pw * 2.5))); for (let i = i0; i < i1; i += sk) { const v = Y[i]; if (v == null || !isFinite(v)) { pen = false; continue; } const px = this.sx(X ? X[i] : i * s.step), py = sy(v); if (!pen) { g.moveTo(px, py); pen = true; } else if (s.stepd) { g.lineTo(px, sy(Y[Math.max(i0, i - sk)])); g.lineTo(px, py); } else g.lineTo(px, py); } if (s.fill) { g.globalAlpha *= .9; } g.stroke(); g.setLineDash([]);
        if (s.dots) for (let i = i0; i < i1; i++) { const v = Y[i]; if (v == null || !isFinite(v)) continue; const px = this.sx(X[i]), py = sy(v); g.beginPath(); g.arc(px, py, s.r || 3.4, 0, 6.3); g.fillStyle = s.dots(i) || s.c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#1b1c1e'; g.stroke(); } g.globalAlpha = 1; }
      p.over?.(g, this, sy); g.restore(); y += h;
    }
    // X axis
    g.textAlign = 'center'; g.fillStyle = MUT; g.font = `500 11px ${FONT}`; const base = H - 12; if (o.xmarks) { let last = -99; for (const m of o.xmarks) { if (m.x < xa || m.x > xb) continue; const q = this.sx(m.x); g.strokeStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(Math.round(q) + .5, o.top ?? 8); g.lineTo(Math.round(q) + .5, H - 21); g.stroke(); if (q - last < 15) continue; last = q; g.fillStyle = m.c || INK; g.fillText(m.t, q, base); } } else for (const v of ticks(xa, xb, Math.max(3, this.pw / 70))) g.fillText(o.xfmt ? o.xfmt(v) : v, this.sx(v), base);
    // cursors
    const vl = (x, c, w = 1) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, o.top ?? 8); g.lineTo(x, H - 21); g.stroke(); }; if (this.mk != null && this.mk >= xa && this.mk <= xb) vl(this.sx(this.mk), 'rgba(255,255,255,.85)', 1.5);
    if (this.hov) { const x = clamp(this.hov.x, this.l, this.l + this.pw); vl(x, 'rgba(255,255,255,.45)'); if (this.drag && Math.abs(this.hov.x - this.drag.x) > 6 && o.zoom !== false) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(Math.min(x, this.drag.x), o.top ?? 8, Math.abs(x - this.drag.x), H - 30); } }
  }
  destroy() { this.ro.disconnect(); }
}

// friction circle (G-G)
export function ggPlot(cv, sets, max, lab) { const W = cv.clientWidth || 120, dpr = Math.min(2.5, devicePixelRatio || 1); if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = W * dpr; } const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, W); const c = W / 2, R = c - 11; g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1; for (let i = 2; i <= max; i += 2) { g.beginPath(); g.arc(c, c, R * i / max, 0, 6.3); g.stroke(); } g.beginPath(); g.moveTo(c - R, c); g.lineTo(c + R, c); g.moveTo(c, c - R); g.lineTo(c, c + R); g.stroke(); g.fillStyle = '#9b9ea3'; g.font = `500 10px ${FONT}`; g.textAlign = 'center'; g.fillText(lab[0], c, 9); g.fillText(lab[1], c, W - 2); for (const s of sets) { const n = s.p.length; s.p.forEach(([x, y], i) => { g.globalAlpha = s.flat ? .35 : ((i + 1) / n) ** 2 * .8; g.fillStyle = s.c; g.beginPath(); g.arc(c + clamp(x / max, -1, 1) * R, c + clamp(y / max, -1, 1) * R, s.flat ? 1.5 : i === n - 1 ? 5 : 2, 0, 6.3); g.fill(); }); g.globalAlpha = 1; } }
