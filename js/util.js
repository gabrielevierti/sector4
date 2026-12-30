// small shared helpers
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mod = (a, n) => ((a % n) + n) % n;
export const G = 9.80665;

// first index with arr[i] > x
export function upper(arr, x, lo = 0, hi = arr.length) {
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= x) lo = m + 1; else hi = m; }
  return lo;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtLap(s, dec = 3) {
  if (s == null || !isFinite(s)) return '–';
  const m = Math.floor(s / 60), r = s - m * 60;
  return m ? `${m}:${r.toFixed(dec).padStart(dec ? 3 + dec : 2, '0')}` : r.toFixed(dec);
}
export function fmtClock(s) {
  const neg = s < 0; s = Math.abs(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = Math.floor(s) % 60;
  return (neg ? '−' : '') + (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(q).padStart(2, '0');
}
export const sign = (x, d = 3) => { const v = Math.abs(x).toFixed(d); return (+v === 0 ? '±' : x > 0 ? '+' : '−') + v; };

export function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
export function lum(h) { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }
// team colour readable on a dark background
export function onDark(h) {
  let [r, g, b] = hexRgb(h); let k = 0;
  const toHex = () => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  while (lum(toHex()) < .13 && k++ < 14) { r += (255 - r) * .13; g += (255 - g) * .13; b += (255 - b) * .13; }
  return toHex();
}
export function colorDist(a, b) { const x = hexRgb(a), y = hexRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
export const store = { get(k, d) { try { const v = localStorage.getItem('sector4.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('sector4.' + k, JSON.stringify(v)); } catch { /* storage not available */ } } };
// the logo of the page drawn on a canvas, `h` high, with letters in `ink`; returns its width
let LOGO; export function drawLogo(g, x, y, h, ink) { const v = document.querySelector('.logo svg'); if (!v) return 0; const b = v.viewBox.baseVal; LOGO ||= [...v.querySelectorAll('path')].map(p => [p.getAttribute('fill'), new Path2D(p.getAttribute('d'))]); const k = h / b.height; g.save(); g.translate(x, y); g.scale(k, k); g.translate(-b.x, -b.y); for (const [c, p] of LOGO) { g.fillStyle = c === 'currentColor' ? ink : c; g.fill(p); } g.restore(); return b.width * k; }
export const logoRatio = () => { const b = document.querySelector('.logo svg')?.viewBox.baseVal; return b ? b.width / b.height : 0; };
