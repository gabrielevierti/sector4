// The names on the cars and on the walls: Sector 4, the other projects of its author, and a dozen companies that do not exist, invented for this site
// so that a grid looks like a grid. Nobody else's brand, and none that imitates one.
import * as THREE from 'three';
import { drawLogo } from './util.js';
export const OWN = ['Sector 4', 'EAEngineSim', 'LearnMetal', 'Molten Engine', 'Quota', 'LineaMI', 'Ghisa', 'Gettone', 'Doppiando', 'Plastico', 'Glyph', 'er-studio', 'OpenG1', 'Minicompo', 'Scalo', 'Setaccio',
  'Korvane', 'Pelluma', 'Ostrelio', 'Brimvale', 'Zentuvo', 'Nordhask', 'Lumeque', 'Vescari', 'Arkadrel', 'Tovanti', 'Miralde', 'Quellor'];
export const MINE = 16; // the first ones are his
// three names for a team: two of his projects and an invented company between them, then three small ones
export const namesOf = h => { const n = OWN.length - MINE, a = 1 + h % (MINE - 1), b = 1 + (h + 7) % (MINE - 1), i = k => MINE + (h + k) % n; return [a, i(0), b, i(3), i(5), i(8)]; };
// Every project has its own mark: a symbol in a square of side 1 and a way of writing the name. x: canvas, already scaled; one ink only
const P = Math.PI * 2, dot = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, P); x.fill(); }, ring = (x, a, b, r, w, f = 0, t = P) => { x.lineWidth = w; x.beginPath(); x.arc(a, b, r, f, t); x.stroke(); }, poly = (x, L) => { x.beginPath(); L.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); }, line = (x, w, L) => { x.lineWidth = w; x.beginPath(); L.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); }, bar = (x, a, b, w, h, r = 0) => { x.beginPath(); if (r && x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); x.fill(); };
// t: text, w: weight, i: slant, k: width of the letters, s: space between them, h: height of the text, m: symbol
const MARK = {
  1: { t: 'EAEngineSim', w: 850, i: 1, k: .94, s: -.01, h: .80, m: x => { bar(x, .16, .08, .68, .34, .06); x.globalCompositeOperation = 'destination-out'; bar(x, .16, .17, .68, .035); bar(x, .16, .25, .68, .035); x.globalCompositeOperation = 'source-over'; poly(x, [[.42, .40], [.58, .40], [.66, .70], [.34, .70]]); ring(x, .5, .78, .13, .09); } },
  2: { t: 'LearnMetal', w: 760, k: 1, s: -.02, h: .76, m: x => { poly(x, [[.05, .92], [.05, .10], [.27, .10], [.5, .48], [.73, .10], [.95, .10], [.95, .92], [.74, .92], [.74, .44], [.5, .82], [.26, .44], [.26, .92]]); } },
  3: { t: 'MOLTEN', w: 900, k: 1.18, s: .05, h: .66, m: x => { x.beginPath(); x.moveTo(.52, .02); x.bezierCurveTo(.60, .30, .92, .42, .90, .68); x.bezierCurveTo(.88, .92, .68, .99, .5, .99); x.bezierCurveTo(.28, .99, .10, .88, .10, .66); x.bezierCurveTo(.10, .46, .26, .42, .30, .24); x.bezierCurveTo(.40, .34, .42, .40, .43, .48); x.bezierCurveTo(.54, .36, .55, .18, .52, .02); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(.52, .56); x.bezierCurveTo(.70, .68, .68, .90, .5, .90); x.bezierCurveTo(.32, .90, .32, .74, .52, .56); x.fill(); x.globalCompositeOperation = 'source-over'; } },
  4: { t: 'Quota.', w: 830, k: 1.04, s: -.03, h: .84, m: x => { ring(x, .5, .5, .41, .10); line(x, .10, [[.22, .60], [.40, .60], [.5, .44], [.60, .60], [.78, .60]]); dot(x, .5, .24, .055); } },
  5: { t: 'LineaMI', w: 720, k: 1, s: 0, h: .78, m: x => { line(x, .13, [[.06, .80], [.36, .80], [.64, .22], [.94, .22]]); for (const [a, b] of [[.20, .80], [.80, .22]]) { dot(x, a, b, .17); x.globalCompositeOperation = 'destination-out'; dot(x, a, b, .085); x.globalCompositeOperation = 'source-over'; } } },
  6: { t: 'GHISA', w: 900, k: .86, s: .01, h: .92, m: x => { bar(x, .30, .43, .40, .14); for (const [a, h] of [[.18, .72], [.05, .46], [.70, .72], [.84, .46]]) bar(x, a, .5 - h / 2, .11, h, .03); } },
  7: { t: 'Gettone', w: 800, k: 1.02, s: -.01, h: .80, m: x => { dot(x, .5, .5, .46); x.globalCompositeOperation = 'destination-out'; ring(x, .5, .5, .35, .045); bar(x, .43, .27, .14, .46, .07); x.globalCompositeOperation = 'source-over'; } },
  8: { t: 'Doppiando', w: 740, k: 1, s: -.02, h: .78, m: x => { for (const [a, h] of [[.06, .26], [.23, .58], [.40, .92], [.57, .64], [.74, .84], [.90, .34]]) bar(x, a - .045, .5 - h / 2, .10, h, .05); } },
  9: { t: 'plastico', w: 860, k: 1.06, s: -.03, h: .84, m: x => { for (const [y, w] of [[.86, .46], [.64, .36], [.42, .25], [.22, .13]]) { x.lineWidth = .085; x.beginPath(); x.ellipse(.5, y - .04, w, w * .34, 0, 0, Math.PI); x.stroke(); } dot(x, .5, .13, .07); } },
  10: { t: 'Glyph', w: 780, k: 1.04, s: -.01, h: .80, m: x => { const G = ['01110', '10000', '10111', '10001', '01110']; G.forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') bar(x, .06 + i * .18, .06 + j * .18, .155, .155, .03); })); } },
  11: { t: 'er-studio', w: 640, k: 1.04, s: 0, h: .78, m: x => { x.lineWidth = .09; for (const a of [.07, .55]) { x.beginPath(); if (x.roundRect) x.roundRect(a, .33, .38, .34, .13); else x.rect(a, .33, .38, .34); x.stroke(); } line(x, .08, [[.45, .44], [.55, .44]]); line(x, .08, [[.07, .42], [.0, .32]]); line(x, .08, [[.93, .42], [1., .32]]); } },
  12: { t: 'OpenG1', w: 800, k: 1.08, s: 0, h: .78, m: x => { ring(x, .5, .5, .39, .15, .75, P - .45); bar(x, .5, .43, .40, .14); } },
  13: { t: 'MINICOMPO', w: 860, i: 1, k: .92, s: .02, h: .70, m: x => { ring(x, .22, .72, .15, .085); ring(x, .78, .72, .15, .085); bar(x, .20, .34, .52, .28, .07); line(x, .08, [[.72, .62], [.66, .10], [.84, .10]]); } },
  14: { t: 'Scalo', w: 820, k: 1.02, s: -.02, h: .84, m: x => { bar(x, .14, .28, .72, .64, .10); x.lineWidth = .075; x.strokeRect(.36, .10, .28, .20); x.globalCompositeOperation = 'destination-out'; poly(x, [[.30, .62], [.5, .42], [.70, .62], [.60, .70], [.5, .60], [.40, .70]]); x.globalCompositeOperation = 'source-over'; } },
  15: { t: 'SETACCIO', w: 700, k: 1.02, s: .06, h: .66, m: x => { const N = 5; for (let j = 0; j < N; j++) for (let i = 0; i < N - j; i++) dot(x, .12 + i * .19 + j * .095, .14 + j * .18, .072 - j * .004); } },
  // ---- invented: oil, bank, watches, insurance, phones, tools, software, coffee, airline, drink, fashion, data centres
  16: { t: 'KORVANE', w: 880, k: 1.10, s: .03, h: .68, m: x => { poly(x, [[.06, .10], [.34, .10], [.34, .90], [.06, .90]]); poly(x, [[.42, .50], [.70, .10], [.96, .10], [.68, .50], [.96, .90], [.70, .90]]); } },
  17: { t: 'pelluma', w: 680, k: 1.02, s: -.01, h: .82, m: x => { ring(x, .5, .5, .40, .11, .6, P - .9); ring(x, .5, .5, .20, .11, 3.6, P + 2.2); dot(x, .88, .26, .075); } },
  18: { t: 'Ostrelio', w: 480, k: 1.12, s: .05, h: .74, m: x => { ring(x, .5, .5, .43, .05); for (let i = 0; i < 12; i++) { const a = i / 12 * P, r = i % 3 ? .34 : .28; line(x, i % 3 ? .035 : .06, [[.5 + Math.cos(a) * r, .5 + Math.sin(a) * r], [.5 + Math.cos(a) * .40, .5 + Math.sin(a) * .40]]); } line(x, .06, [[.5, .5], [.66, .36]]); line(x, .045, [[.5, .5], [.40, .26]]); } },
  19: { t: 'Brimvale', w: 760, k: .98, s: -.01, h: .80, m: x => { poly(x, [[.02, .88], [.34, .22], [.52, .58], [.64, .38], [.98, .88]]); x.globalCompositeOperation = 'destination-out'; bar(x, 0, .70, 1, .055); x.globalCompositeOperation = 'source-over'; } },
  20: { t: 'zentuvo', w: 860, k: 1.14, s: -.02, h: .74, m: x => { for (const [a, r] of [[.20, .12], [.48, .17], [.82, .22]]) dot(x, a, .74 - r * .9, r * .78); bar(x, .06, .80, .88, .08, .04); } },
  21: { t: 'NORDHASK', w: 800, k: .88, s: .02, h: .80, m: x => { for (const q of [0, 1]) poly(x, q ? [[.54, .50], [.98, .28], [.98, .50], [.54, .72]] : [[.02, .50], [.46, .28], [.46, .50], [.02, .72]]); bar(x, .455, .06, .09, .88); } },
  22: { t: 'Lumeque', w: 620, k: 1.04, s: 0, h: .82, m: x => { for (let i = 0; i < 4; i++) bar(x, .08 + i * .22, .86 - .18 - i * .18, .16, .18 + i * .18, .08); } },
  23: { t: 'VESCARI', w: 720, i: 1, k: 1, s: .05, h: .72, m: x => { x.beginPath(); x.ellipse(.5, .5, .30, .45, .5, 0, P); x.fill(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = .09; x.beginPath(); x.moveTo(.70, .12); x.bezierCurveTo(.40, .34, .64, .62, .30, .90); x.stroke(); x.globalCompositeOperation = 'source-over'; } },
  24: { t: 'arkadrel', w: 560, k: 1.14, s: .02, h: .80, m: x => { poly(x, [[.02, .62], [.98, .14], [.70, .52]]); poly(x, [[.30, .80], [.98, .14], [.56, .88]]); } },
  25: { t: 'TOVANTI', w: 900, i: 1, k: 1.02, s: 0, h: .78, m: x => { for (const a of [0, .26, .52]) poly(x, [[.20 + a, .08], [.46 + a, .08], [.26 + a, .92], [a, .92]]); } },
  26: { t: 'miralde', w: 420, k: 1.10, s: .07, h: .84, m: x => { x.lineWidth = .05; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(.5, .5, .44, .15, i * P / 8, 0, P); x.stroke(); } } },
  27: { t: 'Quellor', w: 780, k: 1, s: -.01, h: .80, m: x => { for (let j = 0; j < 3; j++) { bar(x, .08, .10 + j * .29, .84, .21, .05); x.globalCompositeOperation = 'destination-out'; dot(x, .78, .205 + j * .29, .045); bar(x, .18, .185 + j * .29, .34, .04); x.globalCompositeOperation = 'source-over'; } } }
};
/** draws the mark of project `id` with its left edge at x0, centred on y, h high; returns its width. Drawn aside first, so that what is cut out of a symbol stays cut */
export function lockup(g, id, x0, y, h, ink, dry) {
  if (!id) { const b = h * .92; if (dry) { const c = document.createElement('canvas'); c.width = c.height = 4; return drawLogo(c.getContext('2d'), 0, 0, b, ink) || h * 5; } const w = drawLogo(g, x0, y - b / 2, b, ink); if (w) return w; g.fillStyle = ink; g.font = `850 italic ${h * .8}px 'Archivo Variable', Arial, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(OWN[0], x0, y); return g.measureText(OWN[0]).width; }
  const M = MARK[id], c = document.createElement('canvas'), z = h * M.h, f = `${M.w} ${M.i ? 'italic ' : ''}${z.toFixed(1)}px 'Archivo Variable', Arial, sans-serif`; let x = c.getContext('2d'); x.font = f; const L = [...M.t]; let tw = 0; const pos = L.map((q, i) => { const p = tw; tw = x.measureText(M.t.slice(0, i + 1)).width + (i + 1) * M.s * z; return p; }); tw *= M.k; const mk = h * .86, gap = h * .24, w = mk + gap + tw; if (dry) return w;
  c.width = Math.ceil(w + h * .2); c.height = Math.ceil(h * 1.1); x = c.getContext('2d'); x.fillStyle = x.strokeStyle = ink; x.lineCap = 'butt'; x.lineJoin = 'miter'; x.save(); x.translate(0, (c.height - mk) / 2); x.scale(mk, mk); M.m(x); x.restore(); x.save(); x.translate(mk + gap, c.height / 2 + z * .355); x.scale(M.k, 1); x.font = f; x.textBaseline = 'alphabetic'; L.forEach((q, i) => x.fillText(q, pos[i], 0)); x.restore(); g.drawImage(c, x0, y - c.height / 2); return w;
}
let T = null; export const SIZE = [];
// one row each, white on black: the paint of the car decides the colour
export function atlas() {
  if (T) return T; const W = 1024, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H * OWN.length; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H * OWN.length);
  OWN.forEach((n, i) => { let h = 112; const w = lockup(x, i, 0, 0, h, '#fff', true); if (w > W - 24) h *= (W - 24) / w; const q = lockup(x, i, 0, 0, h, '#fff', true); lockup(x, i, (W - q) / 2, i * H + H / 2, h, '#fff'); SIZE[i] = Math.min(1, q / W); });
  T = new THREE.CanvasTexture(c); T.anisotropy = 8; T.shared = true; return T;
}
// boards on the walls: eight looks, each twice on its strip
export const BOARDS = [['#121417', '#f1efe9', '#e23b2e', 0], ['#e9e6dd', '#17191c', '#e23b2e', 1], ['#1c2f55', '#f1efe9', '#e8b631', 2], ['#b3211d', '#f4f1ea', '#f4f1ea', 0], ['#0f5a4a', '#f1efe9', '#9fe3c0', 4], ['#f0b21d', '#17191c', '#17191c', 7], ['#e9e6dd', '#1c2f55', '#1c2f55', 9], ['#26282c', '#f1efe9', '#f0b21d', 8]];
export function boards(seed) {
  const W = 1024, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H * 8; const x = c.getContext('2d'); x.textBaseline = 'middle';
  BOARDS.forEach(([bg, fg, ac, n], k) => { const y = k * H, alt = 1 + (seed + k * 5) % (OWN.length - 1); x.fillStyle = bg; x.fillRect(0, y, W, H); [40, 552].forEach((x0, j) => { const id = n && j ? alt : n; const w = lockup(x, id, x0, y + H / 2, 46, fg); if (w < 330) { x.fillStyle = ac; x.beginPath(); x.moveTo(x0 + w + 34, y + 47); x.lineTo(x0 + w + 82, y + 17); x.lineTo(x0 + w + 106, y + 17); x.lineTo(x0 + w + 58, y + 47); x.fill(); } }); });
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
