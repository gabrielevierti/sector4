// Sixty pictures a second. How strong the machine is gets measured once, and the setting is chosen from that; then, while it runs, the time of every picture is watched
// and the size of the picture that is drawn inside follows it. What is on screen always has all its dots: the missing ones are put back from the pictures before (post.js).
import { store, clamp } from './util.js';

export const LEVELS = ['low', 'mid', 'high', 'ultra'], phone = () => matchMedia('(pointer:coarse)').matches;
// [size of the side, what is given up: 1 light that bounces, 2 reflections by rays, 3 light in the air]. Small steps: a little of the size, then what is hard to notice while the car runs, and the rest of the size last, or the picture turns soft
const DESK = [[1, 0], [.94, 0], [.88, 0], [.83, 0], [.79, 0], [.79, 1], [.75, 1], [.75, 2], [.71, 2], [.71, 3], [.67, 3], [.63, 3], [.58, 3], [.54, 3], [.50, 3]];
// on a phone the other way round: first what the eye hardly notices on a small screen goes, one thing at a time, and the dots stay
const HAND = [[1, 0], [.95, 0], [.90, 0], [.90, 1], [.86, 1], [.86, 2], [.82, 2], [.82, 3], [.78, 3], [.74, 3], [.70, 3], [.66, 3], [.62, 3]], STEP = matchMedia('(pointer:coarse)').matches ? HAND : DESK;

// millions of steps of a noise, each thousandth of a second. Drawn out of sight; the answer waits for the card to have finished
export function measure() {
  const o = store.get('gpu', null); if (o && Date.now() - o.at < 12e8) return o.v; let v = 40; try {
    const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('webgl2', { powerPreference: 'high-performance' }), N = 512, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(a,0.,1.); }')); g.attachShader(p, sh(g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 o; uniform float s; void main(){ vec2 p=gl_FragCoord.xy*.013+s; float a=0.; for(int i=0;i<64;i++){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); a+=fract((q.x+q.y)*q.z); p=p*1.02+a*.001; } o=vec4(a/64.); }')); g.linkProgram(p); g.useProgram(p);
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, N, N); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, N, N); const u = g.getUniformLocation(p, 's'), b = new Uint8Array(4), go = n => { const a = performance.now(); for (let i = 0; i < n; i++) { g.uniform1f(u, i * .37); g.drawArrays(g.TRIANGLES, 0, 3); } g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); return performance.now() - a; }; go(1); let n = 2, ms = go(n); while (ms < 18 && n < 512) { n *= 2; ms = go(n); } v = n * N * N * 64 / 1e6 / Math.max(ms, .5); g.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* a middle value */ } store.set('gpu', { v, at: Date.now() }); return v;
}
// the setting that Auto takes. learnt: what the races seen so far have said
export function choose() { const v = measure(), T = phone() ? [18, 130, 1e9] : [20, 90, 600], k = T.findIndex(x => v < x); return LEVELS[clamp((k < 0 ? 3 : k) + store.get('learnt', 0), 0, phone() ? 2 : 3)]; }

export class Pace {
  constructor(V, auto) { this.V = V; this.auto = auto; this.T = []; this.C = {}; this.k = 0; this.born = this.t = performance.now(); this.hold = this.born + 3500; this.half = 0; this.mode = this.key(); this.set(this.saved()); if (this.k >= STEP.length - 2) V.trim(); }
  key() { const V = this.V; return `pace3:${V.qn}:${V.realOn ? 1 : 0}:${V.mode === 'helmet' ? 'h' : V.keen ? 't' : 'o'}`; }
  saved() { return clamp(Math.round(+store.get(this.key(), phone() ? 5 : 2)) || 0, 0, STEP.length - 1); }
  set(k) { this.k = k; const [s, e] = STEP[k], V = this.V; V.setEase(e); if (V.scale !== s) { V.scale = s; V.inner(); } this.T.length = 0; this.gl = []; this.gpu = null; }
  // How long the card works on a picture, asked to it once every forty: a phone that works all the time gets hot, and a hot phone is slowed down by its own system.
  // So on a phone there is always some room left, and the picture grows only while there is
  probe(t0) {
    if (this.asking || (this.pn = (this.pn || 0) + 1) % 40) return; const g = this.V.R.getContext(); let s; try { s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); } catch { return; } if (!s) return; this.asking = true; const C = this.ch ||= new MessageChannel(), k = this.k;
    C.port1.onmessage = () => { const q = performance.now() - t0, r = g.isContextLost() ? g.WAIT_FAILED : g.clientWaitSync(s, 0, 0); if (r === g.TIMEOUT_EXPIRED && q < 120) { q < 4 ? setTimeout(() => C.port2.postMessage(0), 2) : C.port2.postMessage(0); return; } this.asking = false; if (r === g.WAIT_FAILED) return; g.deleteSync(s); if (k !== this.k) return; const L = this.gl ||= []; L.push(q); if (L.length > 3) L.shift(); this.gpu = L.slice().sort((a, b) => a - b)[L.length >> 1]; }; C.port2.postMessage(0);
  }
  // dt: seconds since the picture before
  tick(now, dt) {
    const ms = dt * 1000; this.ms = (this.ms || ms) + (Math.min(ms, 120) - (this.ms || ms)) * .05; const K = this.key(), last = STEP.length - 1; if (K !== this.mode) { this.mode = K; this.set(this.C[K]?.k ?? this.saved()); this.hold = Math.max(this.hold, now + 700); }
    // c: what is known of this camera. top: the step that was too much, until: when it may be tried again
    const c = this.C[K] ||= { top: -1, until: 0, rest: 45000, up: -1e9 }; c.k = this.k;
    if (now < this.hold || ms > 180) return; const T = this.T; T.push(ms); const n = T.length; if (n < 30) return; const S = T.slice().sort((a, b) => a - b), med = S[n >> 1], avg = T.reduce((a, b) => a + b, 0) / n, late = T.reduce((a, b) => a + (b > 21 ? 1 : 0), 0) / n; this.fps = 1000 / avg;
    if (med > 19 || late > .25) { // slower than sixty, and not for a single late picture
      // a phone that saves energy gives thirty, whatever there is to draw: then the picture comes back. If that makes it slower still it was not that, and it is not tried again
      const even = T.reduce((a, b) => a + (b > 31 && b < 36 ? 1 : 0), 0) / n > .85; if (this.half && !even && now - this.half < 60000) this.no = true;
      const same = this.tries >= 2 && Math.abs(med - this.f0) < 1.5, V = this.V;
      // fewer dots and no faster: it is the number of things, or the processor. Those go down, and the dots come back
      if ((V.tn || 0) < 2 && !this.half && (same || this.tries >= 3 && avg > this.f0 * .86 || this.k === last)) { V.thin((V.tn || 0) + 1); this.set(Math.max(this.k > 7 ? 5 : 0, this.k - 3)); this.f0 = avg; this.tries = 1; this.hold = now + 500; this.t = now; return; }
      if (even && !this.no && (same || this.k === last || this.half && this.k <= 3)) { V.thin(0); this.tries = 0; this.bad = 0; this.half = now; this.set(Math.min(3, this.k)); this.hold = now + 20000; return; }
      if (now - c.up < 8000) { c.top = this.k; c.until = now + c.rest; c.rest = Math.min(c.rest * 2, 600000); } // the last step up was one too many: it stays where it was, for long
      if (this.k < last) { if (!this.tries) this.f0 = med; this.tries = (this.tries || 0) + 1; this.set(Math.min(last, this.k + (now - c.up < 8000 ? 1 : avg > 32 ? 5 : avg > 23 ? 3 : 2))); this.hold = now + 300; this.t = now; this.keep = now + 8000; }
      else { this.bad = (this.bad || 0) + avg * n; T.length = 0; if (this.bad > 8000 && avg > 21) { this.bad = 0; this.worse?.(avg); } } return;
    }
    if (n < 120) return; T.length = 0; this.tries = 0; this.bad = 0; if (this.keep && now > this.keep) { this.keep = 0; store.set(K, this.k); }
    if (this.V.tn && this.k <= 4 && late < .02 && now - this.t > 15000 && now > (this.tu || 0)) { this.V.thin(this.V.tn - 1); this.t = now; this.tu = now + 90000; this.hold = now + 300; return; }
    const ph = phone(), lap = !ph && /Mac/.test(navigator.platform || ''), G = this.gpu; /* a laptop without a fan gets warm in the same way: a third of the time is left to the card to rest */ if ((ph && G > 14 || lap && G > 12.5) && this.gl.length > 2 && this.k < STEP.length - 1) { c.top = this.k; c.until = now + 120000; this.set(this.k + 1); this.t = now; this.hold = now + 300; this.keep = now + 8000; return; }
    if (this.k > 0 && late < .03 && now - this.t > (ph ? 8000 : 4000) && (G == null || G < (ph ? 10.5 : lap ? 9 : 14.5)) && (this.k - 1 !== c.top || now > c.until)) { this.t = c.up = now; this.set(this.k - 1); this.hold = now + 300; this.keep = now + 9000; } else if (this.k === 0 && late < .02) { this.good = (this.good || 0) + 120; if (this.good > 5400) { this.good = -1e9; this.better?.(); } }
  }
  info(cpu) { const V = this.V, p = V.post, I = V.R.info.render; return `${Math.round(1000 / (this.ms || 16.7))} fps · ${p.w}×${p.h} of ${V.R.domElement.width}×${V.R.domElement.height} · step ${this.k}/${STEP.length - 1}${V.tn ? ' · thin ' + V.tn : ''}${V.isLite ? ' · light' : ''}${this.half ? ' · 30 fps screen' : ''} · card ${this.gpu ? this.gpu.toFixed(0) : '–'} ms · script ${cpu.toFixed(1)} ms · score ${Math.round(store.get('gpu', {})?.v || 0)}`; }
}
