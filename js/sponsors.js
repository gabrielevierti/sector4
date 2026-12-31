// The names on the cars and on the walls: Sector 4 and the other projects of its author. Nobody else's brand.
import * as THREE from 'three';
import { drawLogo } from './util.js';
export const OWN = ['Sector 4', 'EAEngineSim', 'LearnMetal', 'Molten Engine', 'Quota', 'LineaMI', 'Ghisa', 'Gettone', 'Doppiando', 'Plastico', 'Glyph', 'er-studio', 'OpenG1', 'Minicompo', 'Scalo', 'Setaccio'];
const STY = ["850 italic %px 'Archivo Variable'", "800 %px 'Archivo Variable'", "700 %px 'Archivo Variable'"];
const font = (k, z) => STY[k % 3].replace('%', z) + ', Arial, sans-serif';
let T = null;
// one row each, white on black: the paint of the car decides the colour
export function atlas() {
  if (T) return T; const W = 1024, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H * 16; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H * 16); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center';
  OWN.forEach((n, i) => { if (!i) { const h = 104, d = document.createElement('canvas'); d.width = W; d.height = H; const w = drawLogo(d.getContext('2d'), 0, 12, h, '#fff'); if (w) { x.drawImage(d, (W - w) / 2, 0); return; } } let z = 104; x.font = font(i, z); const w = x.measureText(n).width; if (w > W - 40) { z *= (W - 40) / w; x.font = font(i, z); } x.fillText(n, W / 2, i * H + H / 2 + 6); });
  T = new THREE.CanvasTexture(c); T.anisotropy = 8; T.shared = true; return T;
}
// boards on the walls: eight looks, each twice on its strip
export const BOARDS = [['#121417', '#f1efe9', '#e23b2e', 0], ['#e9e6dd', '#17191c', '#e23b2e', 1], ['#1c2f55', '#f1efe9', '#e8b631', 2], ['#b3211d', '#f4f1ea', '#f4f1ea', 0], ['#0f5a4a', '#f1efe9', '#9fe3c0', 4], ['#f0b21d', '#17191c', '#17191c', 7], ['#e9e6dd', '#1c2f55', '#1c2f55', 9], ['#26282c', '#f1efe9', '#f0b21d', 8]];
export function boards(seed) {
  const W = 1024, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H * 8; const x = c.getContext('2d'); x.textBaseline = 'middle';
  BOARDS.forEach(([bg, fg, ac, n], k) => { const y = k * H, alt = 1 + (seed + k * 5) % (OWN.length - 1); x.fillStyle = bg; x.fillRect(0, y, W, H); [40, 552].forEach((x0, j) => { const id = n && j ? alt : n, t = OWN[id]; let w = id ? 0 : drawLogo(x, x0, y + 9, 46, fg); if (!w) { x.fillStyle = fg; x.font = font(id, 42); x.fillText(t, x0, y + H / 2 + 2); w = x.measureText(t).width; } if (w < 330) { x.fillStyle = ac; x.beginPath(); x.moveTo(x0 + w + 34, y + 47); x.lineTo(x0 + w + 82, y + 17); x.lineTo(x0 + w + 106, y + 17); x.lineTo(x0 + w + 58, y + 47); x.fill(); } }); });
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
