// Sound graph on the page side: four sources, a place to hear them in, a soft limiter.
import { WASM_BASE64 } from './core.wasm.js';

export const wasmBytes = () => { const s = atob(WASM_BASE64), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b.buffer; };

// Places to hear the engine in. wet and dry are gains; a tunnel gives back as much sound as the car puts in.
const PLACES = { dry: null, open: { len: 0.9, first: 75, bright: 0.22, wet: 0.025 }, garage: { len: 1.1, first: 5, bright: 0.6, wet: 0.17 }, tunnel: { make: tunnel, wet: 0.43, dry: 0.72 } };
const dice = seed => () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
function room(ctx, { len, first, bright }) {
  const n = Math.floor(len * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), rnd = dice(7 + c * 131), start = Math.floor(first * 0.001 * ctx.sampleRate * (1 + c * 0.13)); let lp = 0;
    for (let i = start; i < n; i++) { const t = (i - start) / (n - start); lp += (rnd() - lp) * (bright * (1 - 0.7 * t) + 0.02); d[i] = lp * Math.pow(1 - t, 2.2) * Math.exp(-4.2 * t); }
    [1, 1.7, 2.6, 3.9].forEach((k, j) => { const p = Math.floor(start * k * (1 + c * 0.05)); if (p < n) d[p] += 0.5 / (j + 1.3); });
  }
  return b;
}
// A road tunnel, 10.5 m wide and 6.2 m high, all concrete, heard from seven metres behind the car. For the first quarter of a second
// every bounce between walls, road and vault is followed one by one (the car is mirrored in each of them); by then there are
// hundreds, and they melt into a tail of more than four seconds, where the highs die first.
function tunnel(ctx) {
  const sr = ctx.sampleRate, n = Math.floor(5.6 * sr), b = ctx.createBuffer(2, n, sr), early = [new Float32Array(n), new Float32Array(n)], W = 10.5, H = 6.2, D = 7, c0 = 343, far = 0.25;
  const put = (c, t, g) => { const p = t * sr, k = Math.floor(p), f = p - k; if (k >= 0 && k + 1 < n) { early[c][k] += g * (1 - f); early[c][k + 1] += g * f; } }, jig = dice(991);
  for (let m = -9; m <= 9; m++) for (let k = -15; k <= 15; k++) {
    if (!m && !k) continue; const x = m * W + (m & 1 ? -2.3 : 2.3) - 1.9 + (Math.abs(m) > 1 ? jig() * 0.5 : 0), y = k * H + (k & 1 ? 2.6 : -2.6) + 1.7 + (Math.abs(k) > 1 ? jig() * 0.4 : 0), r = Math.hypot(D, x, y), t = (r - D) / c0; if (t > far) continue;
    const g = Math.pow(0.94, Math.abs(m) + Math.abs(k)) * D / r * Math.min(1, (far - t) / (far * 0.6)), side = x / r; put(0, t + side * 0.0003 + 0.0004, g * (1 - 0.55 * side)); put(1, t - side * 0.0003 + 0.0004, g * (1 + 0.55 * side));
  }
  const out = [0, 1].map(c => {
    const d = b.getChannelData(c), e = early[c], rnd = dice(17 + c * 977), k1 = 1 - Math.exp(-2 * Math.PI * 500 / sr), k2 = 1 - Math.exp(-2 * Math.PI * 1700 / sr), ks = 1 - Math.exp(-2 * Math.PI * 7500 / sr); let l1 = 0, l2 = 0, l3 = 0, s = 0, E = 0, Q = 0; const tail = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr, w = rnd(); l1 += (w - l1) * k1; l2 += (w - l2) * k2; l3 += (l2 - l3) * k2; s += (e[i] - s) * ks; e[i] = s; E += s * s;
      const grow = 1 - Math.exp(-t / 0.07), v = grow * (3.1 * l1 * Math.exp(-t * 6.91 / 5) + 1.7 * (l3 - l1) * Math.exp(-t * 6.91 / 4.3) + 0.9 * (w - l3) * Math.exp(-t * 6.91 / 1.9)) * Math.min(1, (n - i) / (0.5 * sr)); tail[i] = v; Q += v * v;
    }
    const a = 1 / Math.sqrt(E), z = 1.25 / Math.sqrt(Q); for (let i = 0; i < n; i++) d[i] = (e[i] * a + tail[i] * z) / 1.6; return d;
  });
  return out && b;
}// the same places for your own ConvolverNode (set normalize to false for the tunnel): 'open', 'garage', 'tunnel'
export const impulse = (ctx, place) => { const d = PLACES[place]; return d ? (d.make ? d.make(ctx) : room(ctx, d)) : null; };

export class Audio {
  constructor(on) { this.on = on; this.queue = []; this.ctx = null; this.place = 'open'; this.echo = 1; this.volume = 0.8; this.muted = false; }
  // must be called from a tap or a key press
  async start() {
    if (this.ctx) { if (this.ctx.state !== 'running') await this.ctx.resume(); return; }
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only on iOS */ }
    const ctx = this.ctx = new C({ latencyHint: 'interactive' });
    const resume = ctx.resume();
    const bus = this.bus = ctx.createGain(), hp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), out = this.out = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 28; hp.Q.value = 0.6;
    const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) * 5)); } sh.curve = curve; sh.oversample = '2x'; bus.gain.value = 0.92;
    const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 95; low.Q.value = 0.5; this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.conv = ctx.createConvolver(); this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 4096; this.analyser.smoothingTimeConstant = 0.72;
    bus.connect(hp); hp.connect(this.dry); this.dry.connect(sh); hp.connect(low); low.connect(this.conv); this.conv.connect(this.wet); this.wet.connect(sh); sh.connect(out); out.connect(this.analyser); out.connect(ctx.destination);
    this.setPlace(this.place); this.setVolume(this.volume);
    const wasm = wasmBytes();
    try {
      await ctx.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
      const node = new AudioWorkletNode(ctx, 'eaenginesim', { numberOfInputs: 0, numberOfOutputs: 4, outputChannelCount: [2, 1, 1, 1], processorOptions: { wasm } });
      node.port.onmessage = e => this.receive(e.data);
      node.onprocessorerror = () => this.on({ t: 'error' });
      for (let i = 0; i < 4; i++) node.connect(bus, i);
      this.node = node; this.send = (m, t) => node.port.postMessage(m, t);
    } catch (err) {                                   // no worklets here: simulate on the page itself
      console.warn('AudioWorklet not available, using a script processor', err);
      const { EngineHost } = await import('./host.js');
      const h = new EngineHost(wasm, ctx.sampleRate, m => this.receive(m)), sp = ctx.createScriptProcessor(2048, 0, 2), a = new Float32Array(2048), b = new Float32Array(2048), c = new Float32Array(2048);
      sp.onaudioprocess = e => { const l = e.outputBuffer.getChannelData(0), r = e.outputBuffer.getChannelData(1); a.fill(0); b.fill(0); c.fill(0); l.fill(0); r.fill(0); h.process([l, r], a, b, c); for (let i = 0; i < l.length; i++) { const m = a[i] + b[i] + c[i]; l[i] += m; r[i] += m; } };
      sp.connect(bus); this.node = sp; this.send = m => h.message(m); this.fallback = true;
      this.receive({ t: 'ready', names: h.sim.tnames });
    }
    await resume;
    this.queue.forEach(m => this.send(m)); this.queue = [];
  }
  receive(m) { if (m.t === 'ready') this.names = m.names; this.on(m); }
  post(m) { if (this.send) this.send(m); else { if (m.t === 'load') this.queue = this.queue.filter(q => q.t !== 'load'); this.queue.push(m); } }
  // where you are, and how much of it you want to hear (1 = as built)
  setPlace(p, echo = this.echo) {
    const d = PLACES[p], fresh = p !== this.place || !this.built; this.place = p; this.echo = echo; if (!this.ctx) return; const t = this.ctx.currentTime;
    if (d && fresh) { this.conv.normalize = !d.make; this.conv.buffer = d.make ? d.make(this.ctx) : room(this.ctx, d); this.built = true; }
    const w = d ? d.wet * echo : 0, y = d && d.dry ? Math.min(1, d.dry * (1.18 - 0.18 * echo)) : 1; this.wet.gain.setTargetAtTime(w, t, 0.05); this.dry.gain.setTargetAtTime(y, t, 0.05);
  }
  setVolume(v, muted = this.muted) { this.volume = v; this.muted = muted; if (this.out) this.out.gain.setTargetAtTime(muted ? 0 : v * v * 1.15, this.ctx.currentTime, 0.03); }
}

export function wav(chunks, sr, channels = 2) {
  const n = chunks.reduce((a, c) => a + c.length, 0), b = new ArrayBuffer(44 + n * 2), v = new DataView(b), s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * channels * 2, true); v.setUint16(32, channels * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44; for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, c[i])) * 32767, true);
  return new Uint8Array(b);
}

// a plain zip file without compression
export function zip(files) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = d => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = table[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const parts = [], dir = []; let at = 0, dirLen = 0;
  for (const [name, data] of files) {
    const nm = new TextEncoder().encode(name), c = crc(data);
    const head = (sig, extra) => { const h = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); h.setUint32(0, sig, true); let o = 4; if (sig !== 0x04034b50) { h.setUint16(o, 20, true); o += 2; } h.setUint16(o, 20, true); h.setUint16(o + 6, 0, true); h.setUint16(o + 8, 0x5c21, true); h.setUint32(o + 10, c, true); h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true); h.setUint16(o + 22, nm.length, true); if (extra !== undefined) h.setUint32(42, extra, true); return new Uint8Array(h.buffer); };
    const l = head(0x04034b50), d = head(0x02014b50, at); parts.push(l, nm, data); dir.push(d, nm); at += l.length + nm.length + data.length; dirLen += d.length + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
