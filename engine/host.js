// Runs the simulation in real time and turns it into sound. Used by the audio worklet and,
// where worklets are not allowed, by a script processor on the main thread.
import { Sim } from './sim.js';

const now = () => (globalThis.performance ? performance.now() : Date.now()), CELL = [32, 62, 95], SAVE = [1, 3, 6], LOUD = 0.56, AIR = 0.35, KNEE = 2.6;
const clip = x => Math.max(-1, Math.min(1, x));

export class EngineHost {
  constructor(bytes, sampleRate, post, light = false) {
    this.light = light; this.watch = false;      // light: for games. watch: the page is showing the inside of a cylinder or the waves
    this.sim = new Sim(bytes, sampleRate); this.sim.x.es_watch(0); this.sr = sampleRate; this.post = post;
    this.mix = { ex: 1, in: 0.7, me: 0.45, bo: 1 }; this.speed = 1; this.level = 1; this.fade = 0; this.ready = false; this.pending = null;
    this.buf = [0, 1, 2, 3, 4].map(() => new Float32Array(4096)); this.w = 0; this.rd = 0;     // ring of simulated samples
    this.tTele = 0; this.tWave = 0; this.busy = 0; this.rec = null; this.quality = 0; this.div = 1; this.wantQ = -1; this.load = 0; this.cost = 0;
    this.lp = [0, 0, 0, 0, 0]; this.shelf = 1 - Math.exp(-2 * Math.PI * 900 / sampleRate); this.up = 43 / sampleRate; this.dn = 1.3 / sampleRate; this.peak = 1; this.best = 1; this.forget = Math.exp(-0.4 / sampleRate); this.rel = Math.exp(-5 / sampleRate); this.auto = 0;
  }
  message(m) {
    if (m.t === 'load') { this.pending = m; if (!this.ready) this.apply(); }
    else if (m.t === 'set') { for (const k in m.v) this.sim.set(k, m.v[k]); if (m.retune) this.sim.x.es_retune(); }
    else if (m.t === 'mix') Object.assign(this.mix, m.v);
    else if (m.t === 'watch') { this.watch = !!m.v && !this.light; this.sim.x.es_watch(this.watch ? 1 : 0); this.tWave = 0; }
    else if (m.t === 'speed') this.speed = m.v;
    else if (m.t === 'quality') { this.wantQ = m.v; this.setQuality(m.v < 0 ? this.fit() : m.v); }       // -1: decide by itself
    else if (m.t === 'rec') { if (m.on) this.rec = []; else { this.post({ t: 'rec', chunks: this.rec || [], sr: this.sr }); this.rec = null; } }
  }
  apply() {
    const m = this.pending; this.pending = null;
    m.spec.params.cellMm = CELL[this.quality]; this.sim.sr = this.sr / this.div;
    this.sim.load(m.spec, m.keep && this.ready); if (m.live) for (const k in m.live) this.sim.set(k, m.live[k]);
    this.ready = true; this.best = this.sim.x.es_loudest(); this.fade = 0; this.tWave = 0; this.work = m.spec.cyl.length; if (this.wantQ < 0) this.setQuality(this.fit());
    this.post({ t: 'loaded', id: m.id, cells: this.sim.x.es_cells() });
  }
  // 0 is full quality; 1 and 2 simulate at a half and a third of the output rate with longer cells
  setQuality(q) {
    if (q === this.quality || !this.ready) { this.quality = q; return; }
    this.quality = q; this.div = q + 1; this.sim.sr = this.sr / this.div; this.sim.set('cellMm', CELL[q]);
    this.sim.x.es_build(this.sim.sr, 1); this.w = this.rd = 0; for (const b of this.buf) b.fill(0);
    this.post({ t: 'quality', q });
  }
  fit() { const c = this.cost * (this.work || 4); return c < 0.6 ? 0 : c / SAVE[1] < 0.6 ? 1 : 2; }     // best quality this device can keep up with
  step(n) {                                    // simulate n samples into the ring
    if (this.sim.run(n) < 0) { this.post({ t: 'reset' }); if (this.sim.get('ignition') > 0.5) this.sim.x.es_set_speed(this.sim.get('idle')); }      // numbers out of range: start again from idle
    const o = this.sim.out, W = this.w & 4095;
    for (let c = 0; c < 5; c++) { const b = this.buf[c], s = o[c]; for (let i = 0; i < n; i++) b[(W + i) & 4095] = s[i]; }
    this.w += n;
  }
  // ex: [left, right], the others mono. bo is the turbo or the supercharger
  process(ex, inn, me, bo) {
    const n = inn.length;
    if (!this.ready) return;
    const t0 = now();
    if (this.pending && this.fade < 0.02) this.apply();
    const sp = this.speed / this.div, quiet = this.speed < 0.04 ? 0 : 1, mx = this.mix, [b0, b1, b2, b3, b4] = this.buf, lp = this.lp, sk = this.shelf;
    if (this.w - this.rd > 2000 || this.rd > this.w) this.rd = Math.max(0, this.w - 4);
    const fadeTo = this.pending ? 0 : quiet, fk = this.pending ? 0.012 : 0.0012;
    const R = this.rec ? new Float32Array(n * 2) : null;
    for (let i = 0; i < n; i++) {
      while (this.w - this.rd < 5) this.step(sp < 0.3 ? 8 : 64);
      const k = Math.floor(this.rd), f = this.rd - k, a = k & 4095, c = (k + 1) & 4095, d = (k + 2) & 4095, e = (k + 3) & 4095;
      const w0 = ((-0.5 * f + 1) * f - 0.5) * f, w1 = (1.5 * f - 2.5) * f * f + 1, w2 = ((-1.5 * f + 2) * f + 0.5) * f, w3 = (0.5 * f - 0.5) * f * f;     // cubic, through four samples
      let l = (b0[a] * w0 + b0[c] * w1 + b0[d] * w2 + b0[e] * w3) * mx.ex, r = (b1[a] * w0 + b1[c] * w1 + b1[d] * w2 + b1[e] * w3) * mx.ex;
      let q = (b2[a] * w0 + b2[c] * w1 + b2[d] * w2 + b2[e] * w3) * mx.in, m = (b3[a] * w0 + b3[c] * w1 + b3[d] * w2 + b3[e] * w3) * mx.me, u = (b4[a] * w0 + b4[c] * w1 + b4[d] * w2 + b4[e] * w3) * mx.bo;
      this.rd += sp;
      lp[0] += (l - lp[0]) * sk; lp[1] += (r - lp[1]) * sk; lp[2] += (q - lp[2]) * sk; lp[3] += (m - lp[3]) * sk; lp[4] += (u - lp[4]) * sk;                                      // small speakers need help above 900 Hz
      l += (l - lp[0]) * AIR; r += (r - lp[1]) * AIR; q += (q - lp[2]) * AIR; m += (m - lp[3]) * AIR; u += (u - lp[4]) * AIR;
      // slow automatic gain: a race engine is a hundred times louder than one at idle, headphones are not. It knows how loud this
      // engine can get, and keeps half of the real difference between idle, lifting off and full throttle.
      // The peak follower keeps the loudest moments just below full scale, so nothing gets clipped at high revs.
      const x = Math.max(Math.abs(l + q + m + u), Math.abs(r + q + m + u)) + 0.02;
      if (!(x < 1e7)) { lp.fill(0); this.level = this.peak = 1; ex[0][i] = ex[1][i] = inn[i] = me[i] = bo[i] = 0; continue; }
      this.level += (x - this.level) * (x > this.level ? this.up : this.dn);
      // a single crack several times louder than the rest would push everything else down: round it off, as an ear or a microphone does
      const over = x / (this.level * KNEE), q4 = over * over * over * over, round = q4 > 0.004 ? 1 / Math.sqrt(Math.sqrt(1 + q4)) : 1, xr = x * round;
      this.peak = xr > this.peak ? xr : this.peak * this.rel;
      if (!(i & 15)) { this.best = Math.max(this.best * this.forget, this.level); this.auto = LOUD / Math.sqrt(this.level * this.best); }
      this.fade += (fadeTo - this.fade) * fk;
      const g = Math.min(this.auto, 0.86 / this.peak) * this.fade * round;
      ex[0][i] = l * g; ex[1][i] = r * g; inn[i] = q * g; me[i] = m * g; bo[i] = u * g;
      if (R) { R[2 * i] = clip(ex[0][i] + inn[i] + me[i] + bo[i]); R[2 * i + 1] = clip(ex[1][i] + inn[i] + me[i] + bo[i]); }
    }
    if (R) this.rec.push(R);
    const dt = n / this.sr; this.busy += now() - t0; this.tLoad = (this.tLoad || 0) + dt;
    if (this.tLoad > 0.5) {
      this.load = this.busy / 1000 / this.tLoad; this.busy = 0; this.tLoad = 0;
      if (this.speed === 1) this.cost = this.load / this.work * SAVE[this.quality];                  // share of one core per cylinder at full quality
      if (this.wantQ < 0 && this.speed === 1 && this.quality < 2 && this.load > 0.7) this.setQuality(this.quality + 1);
    }
    this.tTele += dt; this.tWave -= dt;
    if (this.tTele > (this.light ? this.sim.get('mode') > 3.5 ? 0.007 : 0.03 : 0.016)) { this.tTele = 0; const T = this.sim.T.slice(); this.post({ t: 'tele', T, load: this.load }, [T.buffer]); }
    if (this.watch && this.tWave <= 0) {
      this.tWave = 0.16; const p = this.sim.pipes(), w = this.sim.waves(p.cells), s = this.sim.scope.slice();
      this.post({ t: 'wave', info: p.info, temp: p.temp, cells: p.cells, waves: w, scope: s }, [p.info.buffer, p.temp.buffer, w.buffer, s.buffer]);
    }
  }
}
