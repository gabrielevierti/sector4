// A Formula 1 car in the audio thread. EAEngineSim runs in its game mode: the gearbox asks for revs, the engine answers through a clutch,
// with the spark cut of an upshift and the blip of a downshift. Revs, gear and throttle come from the page as a short stretch of the
// future, stamped with the clock of the audio, so a slow picture never disturbs the sound and the two stay in step.
import { EngineHost } from './host.js';
export class Car {
  constructor(wasm, sr, post) { this.h = new EngineHost(wasm, sr, post, true); this.sr = sr; this.q = null; this.next = null; this.load = 0; this.g = 0; this.a = 0; this.b = 0; this.c = 0; this.k = 0; this.rpmI = -1; this.thrI = -1; this.kers = .5; this.dead = 0; this.R = [0, 0].map(() => ({ e: 0, h: 0, l: 0, d: 0, m: 0, b: 0 })); this.ph = 0; this.j = 1; this.jt = 1; this.sd = 7; this.cy = 0; this.i1 = 0; this.i2 = 0; this.ie = 0; this.im = 0; this.in1 = 0; this.in2 = 0; }
  rnd() { this.sd = (this.sd * 1664525 + 1013904223) >>> 0; return this.sd / 2147483648 - 1; }
  // No silencer: every explosion a little different from the one before, the pressure waves so strong that they tear, the roar of the gas that
  // comes out with each of them. x: one side of the exhaust, open: throttle
  // The airbox above the head of the driver: a short pipe that rings around 380 and 900 Hz, excited by every intake stroke, with the rush of the air
  airbox(inn, ex, rpm, open) { const n = inn.length, sr = this.sr, f1 = 330 + rpm * .012, a1 = 2 * .9915 * Math.cos(6.283 * f1 / sr), kn = 1 - Math.exp(-6.283 * 2100 / sr), kh = 1 - Math.exp(-6.283 * 420 / sr), g = .10 + .90 * open; for (let i = 0; i < n; i++) { const x = (ex[0][i] + ex[1][i]) * .5, w = this.rnd(); this.ie += (Math.abs(x) - this.ie) * .06; this.in1 += (w - this.in1) * kn; this.in2 += (this.in1 - this.in2) * kh; this.im += (this.ie - this.im) * .0012; const e = (this.ie - this.im) * (1 + .5 * w), y = e * .10 + a1 * this.i1 - .983 * this.i2; this.i2 = this.i1; this.i1 = y; inn[i] = inn[i] * 6 + (Math.tanh(y * 2.4) * .34 + (this.in1 - this.in2) * (.05 + this.ie) * .9) * g; } }
  raw(ex, rpm, open) {
    const n = ex[0].length, sr = this.sr, dp = rpm / 60 * 3 / sr, up = 1 - Math.exp(-1 / (sr * .00012)), dn = 1 - Math.exp(-1 / (sr * .0011)), kh = 1 - Math.exp(-6.283 * 1100 / sr), kl = 1 - Math.exp(-6.283 * 3600 / sr), kb = 1 - Math.exp(-6.283 * 190 / sr), kj = 1 - Math.exp(-1 / (sr * .0006)), dr = 2.2 + 3.8 * open, am = open ** 1.2;
    for (let i = 0; i < n; i++) {
      this.ph += dp; if (this.ph >= 1) { this.ph -= 1; this.cy = (this.cy + 1) % 6; this.jt = 1 + (.06 + .13 * open) * this.rnd() + [.16, -.10, .03, -.17, .12, -.04][this.cy] * (.5 + .5 * open); } this.j += (this.jt - this.j) * kj; const w = this.rnd();
      for (let c = 0; c < 2; c++) {
        const r = this.R[c], x = ex[c][i] * this.j, a = Math.abs(x); r.e += (a - r.e) * (a > r.e ? up : dn); r.h += (w - r.h) * kh; r.l += (w - r.h - r.l) * kl; r.m += (r.l - r.m) * kl; r.b += (x - r.b) * kb;
        const t = Math.tanh(x * dr + .32 * open) - Math.tanh(.32 * open); r.d += (t - r.d) * .0008; ex[c][i] = x * .50 + (t - r.d) * (.17 + .05 * open) + r.b * .80 * am + r.m * r.e * (2.3 * am + .15);
      }
    }
  }
  message(m) { if (m.t === 'path') { if (m.now) this.q = m, this.next = null; else this.next = m; } else if (m.t === 'car') { this.kers = m.kers; if (m.seed) this.sd = m.seed; } else if (m.t === 'idle') this.idle = m.v; else this.h.message(m); }
  /** out: exhaust [left, right], intake, block and gearbox, turbo, electric motor. T: time of the first sample on the audio clock */
  process(out, T) {
    if (this.idle) return;                                       // nobody is listening to this engine: costs nothing
    const h = this.h, ex = out[0], n = ex[0].length; if (this.next && T >= this.next.T0) { this.q = this.next; this.next = null; } const q = this.q; let th = 0, w = 420, reg = 0;
    if (q && h.ready) { const f = Math.min(q.n - 1.001, Math.max(0, (T - q.T0) / q.dt)), i = f | 0, u = f - i, j = i + 1, g = q.G[u < .5 ? i : j]; w = q.G[i] === q.G[j] ? q.W[i] + (q.W[j] - q.W[i]) * u : q.W[u < .5 ? i : j]; th = q.K[i] + (q.K[j] - q.K[i]) * u; reg = q.B[u < .5 ? i : j]; this.dead = q.I[u < .5 ? i : j] ? 0 : 1; const s = h.sim; s.set('driveW', w); s.set('gearNo', g); s.set('throttle', th); s.set('ignition', this.dead ? 0 : 1); }
    h.process(ex, out[1][0], out[2][0], out[3][0]); if (!h.ready) return;
    if (this.rpmI < 0) { this.rpmI = h.sim.tnames.indexOf('rpm'); this.thrI = h.sim.tnames.indexOf('thr'); }
    // the simulator evens out its loudness for headphones: put back the step between full throttle and a closed one
    const rpm = h.sim.T[this.rpmI] || 0, open = Math.max(th, Math.min(1, h.sim.T[this.thrI] || 0)), want = this.dead ? 0 : (.20 + .80 * open ** .8) * (.55 + .45 * Math.min(1.1, rpm / 11500)), k = 1 - Math.exp(-n / this.sr / (want > this.load ? .012 : .045)), g0 = this.load; this.load += (want - this.load) * k; const st = (this.load - g0) / n;
    for (const c of [ex[0], ex[1], out[1][0], out[2][0], out[3][0]]) for (let i = 0, g = g0; i < n; i++, g += st) c[i] *= g;
    if (!this.dead) { this.airbox(out[1][0], ex, rpm, open); this.raw(ex, rpm, Math.min(1, open * 1.02)); }
    // the electric motor: geared to the crank, under power the exhaust covers it, it is heard when it brakes the car
    const el = out[4]?.[0]; if (el) { const f0 = rpm / 60 * 12.6 / this.sr, lv = this.dead ? 0 : this.kers * (reg ? .55 : .02 * open) * Math.min(1, rpm / 6000), kk = 1 - Math.exp(-n / this.sr / .05), a0 = this.k; this.k += (lv - this.k) * kk; const da = (this.k - a0) / n; for (let i = 0, a = a0; i < n; i++, a += da) { this.a += f0; this.b += f0 * 2.02; this.c += f0 * .3333; this.a -= this.a | 0; this.b -= this.b | 0; this.c -= this.c | 0; el[i] = a * (.55 * Math.sin(6.28318 * this.a + .5 * Math.sin(6.28318 * this.c)) + .30 * Math.sin(6.28318 * this.b) + .12 * Math.sin(6.28318 * this.c)); } }
  }
}
if (globalThis.registerProcessor) registerProcessor('f1car', class extends AudioWorkletProcessor { constructor(o) { super(); this.car = new Car(o.processorOptions.wasm, sampleRate, () => {}); this.port.onmessage = e => this.car.message(e.data); } process(_, out) { this.car.process(out, currentTime); return true; } });
