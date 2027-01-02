// Less to draw for the same picture. Big meshes are cut in pieces along the circuit, so that those out of sight cost nothing; in the buildings the triangles are put
// in order of size, and of a block far away only those that would cover more than a dot are drawn: the handle of a window is there when it can be seen.
import * as THREE from 'three';
import { farU } from './shaders.js';

const COARSE = matchMedia('(pointer:coarse)').matches, BINS = 40, bin = s => Math.max(0, Math.min(BINS - 1, Math.floor(20 - Math.log2(Math.max(s, 1e-4)) * 3))), low = b => Math.pow(2, (20 - b) / 3); // bin 0: over 100 m
function sphere(g, I) { const p = g.attributes.position.array; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const i of I) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } return new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + .01); }
// puts the triangles in order of size and remembers where each size ends
function order(m) {
  const g = m.geometry, I = g.index.array, p = g.attributes.position.array, n = I.length / 3, B = new Uint8Array(n), C = new Uint32Array(BINS + 1); if (!g.boundingSphere) g.computeBoundingSphere();
  for (let t = 0; t < n; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; const s = Math.sqrt(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)); C[(B[t] = bin(s)) + 1]++; }
  for (let b = 0; b < BINS; b++) C[b + 1] += C[b]; const at = C.slice(), J = new I.constructor(I.length); for (let t = 0; t < n; t++) { const o = at[B[t]]++ * 3; J[o] = I[t * 3]; J[o + 1] = I[t * 3 + 1]; J[o + 2] = I[t * 3 + 2]; } g.setIndex(new THREE.BufferAttribute(J, 1)); m.userData.ends = C; return m;
}
// the same mesh in pieces of `cell` metres, as children of it: the points are shared, only the lists of triangles are new
function split(m, cell) {
  const g = m.geometry, I = g.index ? g.index.array : null; if (!I || g.groups.length || Array.isArray(m.material)) return false; const p = g.attributes.position.array, by = new Map(); for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, k = Math.floor(p[a] / cell) * 4096 + Math.floor(p[a + 2] / cell); let L = by.get(k); if (!L) by.set(k, L = []); L.push(I[t], I[t + 1], I[t + 2]); } if (by.size < 2) return false;
  for (const L of by.values()) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(new I.constructor(L), 1)); q.boundingSphere = sphere(q, L); const c = new THREE.Mesh(q, m.material); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; c.layers.mask = m.layers.mask; c.customDepthMaterial = m.customDepthMaterial; c.onBeforeRender = m.onBeforeRender; c.userData.sl = 1; m.add(c); c.updateMatrixWorld(true); }
  m.frustumCulled = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1e7, 0), -1); return true; // the whole one is never in sight: only its pieces are
}
export class Slim {
  constructor() { this.L = []; this.n = 0; }
  // towns and stands arrive a little at a time, so it looks again now and then
  take(W) {
    this.W = W;    const key = o => o.material?.customProgramCacheKey?.() || '', A = []; W.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.sl && o.geometry?.index && !o.geometry.isInstancedBufferGeometry && !o.isSkinnedMesh) A.push(o); });
    for (const o of A) { const k = key(o), n = o.geometry.index.count / 3; if (k.startsWith('wall') || k.startsWith('deck')) { o.userData.sl = 1; if (n > 6000) split(o, 260); } else if ((k.startsWith('city') || k.startsWith('pit')) && n > 400) { o.userData.sl = 1; if (COARSE && o.castShadow) (W.casters ||= []).push(o); (this.q ||= []).push(o); } }
  }
  // dots: how many dots a metre covers at one metre of distance
  frame(cam, dots) { const Q = this.W?.casters, wide = farU.uFsK.value.x > .5; if (Q && (this.wd !== wide || this.qn !== Q.length)) { this.wd = wide; this.qn = Q.length; for (const o of Q) o.castShadow = !wide; } if (++this.n === 2 || this.n === 40 || this.n % 300 === 150) this.take(this.W); if (this.q?.length) { const o = this.q.shift(); if (o.geometry.index) this.L.push(order(o)); } const p = cam.position; for (const m of this.L) { const s = m.geometry.boundingSphere, d = Math.max(1, s.center.distanceTo(p) - s.radius), least = 1.3 * (this.f || 1) * d / dots, E = m.userData.ends; let b = 0; while (b < BINS - 1 && low(b) > least) b++; const n = E[b + 1] * 3; if (m.userData.n !== n) { m.userData.n = n; m.geometry.setDrawRange(0, n); } } }
}
