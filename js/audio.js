// Sound. The engines are simulated by EAEngineSim (engine/): the gas in the cylinders and in the exhaust, at the revs and throttle
// of the data. Every car is a point in space: sound takes its time to arrive, so the pitch drops when a car goes by; walls send it
// back, a tunnel fills up with it. Plus crashes, tyres, wind, rain, and the team radio.
import { clamp, lerp, mod, smooth, rng } from './util.js';
import { wasmBytes, impulse } from '../engine/audio.js';
import { engineOf, SPEC } from '../engine/f1.js';

const C0 = 343, IDLE = 4200, coarse = () => matchMedia('(pointer:coarse)').matches;
function noiseLoop(ctx, tone = 0) { const n = ctx.sampleRate * 3 | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), R = rng(3 + tone * 10); let l = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; l += (w - l) * (tone ? .06 : 1); d[i] = tone ? l * 3.4 : w; } const k = 4000; for (let i = 0; i < k; i++) d[i] = lerp(d[n - k + i], d[i], i / k); return b; }
// a car against a barrier: the blow, the carbon breaking up, metal dragged along
function crashSound(ctx) { const sr = ctx.sampleRate, n = sr * 2.4 | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), R = rng(77); let l1 = 0, l2 = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = R() * 2 - 1; l1 += (w - l1) * .035; l2 += (w - l2) * .30; d[i] = l1 * 7 * Math.exp(-t * 9) + Math.sin(6.283 * (62 * t - 26 * t * t)) * 1.1 * Math.exp(-t * 8) + (w - l2) * 1.1 * Math.exp(-t * 15) + (w - l1) * .16 * Math.exp(-t * 2.1); } for (let k = 0; k < 90; k++) { const s = (R() ** 2.1 * 1.7 + .004) * sr | 0, f = 900 + R() * 5200, a = (.12 + R() * .55) * Math.exp(-s / sr * 1.5), len = (.004 + R() * .030) * sr; for (let i = 0; i < len * 5 && s + i < n; i++) d[s + i] += a * Math.sin(6.283 * f * i / sr) * Math.exp(-i / len) * (.6 + .4 * R()); } let p = 0; for (const x of d) p = Math.max(p, Math.abs(x)); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / p * 2.2) * .95; return b; }

export class Sound {
  constructor() { this.on = true; this.vol = 1; this.slots = []; this.lastT = null; }
  // must be called inside a user gesture
  unlock() {
    if (!this.on) return; if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ } try { this.ctx = new A({ latencyHint: coarse() ? 'balanced' : 'interactive' }); } catch { return; } this.build(); }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  enable(v) { this.on = v; if (v) this.unlock(); else { this.stopRadio(); this.ctx?.suspend().catch(() => {}); } }
  // the sound as a track, for the recordings
  stream() { this.unlock(); if (!this.ctx?.createMediaStreamDestination) return null; if (!this.tap) { this.tap = this.ctx.createMediaStreamDestination(); this.out.connect(this.tap); } return this.tap.stream; }
  gain(v = 1) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filter(type, f, q = .7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  loop(buf, to, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * buf.duration * .9); return s; }
  // a point in space around the listener
  point(hr, ref = 9, roll = 1.05) { const p = this.ctx.createPanner(); p.panningModel = hr ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 4000; return p; }
  move(p, x, y, z, k = .03) { const T = this.ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, T, k); p.positionY.setTargetAtTime(y, T, k); p.positionZ.setTargetAtTime(z, T, k); } else p.setPosition(x, y, z); }
  build() {
    const c = this.ctx, hr = !coarse(); this.hr = hr; this.master = c.createDynamicsCompressor(); this.master.threshold.value = -9; this.master.ratio.value = 14; this.master.attack.value = .003; this.master.release.value = .18; this.out = this.gain(.9); this.master.connect(this.out); this.out.connect(c.destination);
    this.eng = this.gain(0); this.eng.connect(this.master); this.noise = noiseLoop(c); 
    // echo: the open air of a circuit, and a tunnel (both from EAEngineSim)
    this.send = this.gain(1); const mk = (p, norm) => { const v = c.createConvolver(); v.normalize = norm; v.buffer = impulse(c, p); const g = this.gain(0), hp = this.filter('highpass', p === 'tunnel' ? 95 : 160, .5); this.send.connect(hp); hp.connect(v); v.connect(g); g.connect(this.eng); return g; }; this.air = mk('open', true); this.tun = mk('tunnel', false);
    this.real = coarse() ? 2 : (navigator.hardwareConcurrency || 4) >= 8 ? 4 : 3; const far = coarse() ? 3 : 5; for (let i = 0; i < this.real + far; i++) this.slots.push(this.slot(i)); this.loops = []; this.start().catch(e => console.warn('engine sound', e.message));
    this.rain = this.gain(0); const rf = this.filter('highpass', 1500); this.loop(this.noise, rf); rf.connect(this.rain); this.rain.connect(this.master);
    this.wind = this.gain(0); this.wf = this.filter('bandpass', 500, .6); this.loop(this.noise, this.wf); this.wf.connect(this.wind); this.wind.connect(this.eng);
    // tyres sliding: two bands of noise around a wavering note
    this.sk = this.gain(0); this.skP = this.point(hr, 7); for (const [f, q, g] of [[1080, 9, 1.4], [1540, 12, .9], [620, 4, .5]]) { const b = this.filter('bandpass', f, q), a = this.gain(g); this.loop(this.noise, b, .9 + g * .1); b.connect(a); a.connect(this.sk); } this.sk.connect(this.skP); this.skP.connect(this.eng);
    this.crash = crashSound(c);
    // radio: narrow band, a little crushed, over a bed of static
    this.rg = this.gain(1); this.an = c.createAnalyser(); this.an.fftSize = 256; const hp = this.filter('highpass', 330, .8), lp = this.filter('lowpass', 3500, .8), pk = this.filter('peaking', 1700, .9), ws = c.createWaveShaper(), cv = new Float32Array(1025); pk.gain.value = 4; for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.7) / Math.tanh(1.7); } ws.curve = cv; this.rIn = this.rg; this.rg.connect(hp); hp.connect(lp); lp.connect(pk); pk.connect(ws); ws.connect(this.an); this.an.connect(this.out); this.hiss = this.gain(0); const h2 = this.filter('bandpass', 2600, .5); this.loop(this.noise, h2); h2.connect(this.hiss); this.hiss.connect(this.an);
  }
  // one car: [simulation or loops] -> mix -> time the sound takes to arrive -> air -> position. The nearest also bounce off the walls
  slot(i) {
    const c = this.ctx, real = i < this.real, o = { i, real, car: null, mix: this.gain(0), dly: c.createDelay(2.4), lp: this.filter('lowpass', 16000, .3), pan: this.point(this.hr && i < 3), dist: 0, spec: null, fade: 0, taps: [] }; o.mix.connect(o.dly); o.dly.connect(o.lp); o.lp.connect(o.pan); o.pan.connect(this.eng); o.snd = this.gain(i < 2 ? .5 : .18); o.lp.connect(o.snd); o.snd.connect(this.send);
    if (i < 2) for (const sd of [1, -1]) { const t = { sd, dly: c.createDelay(2.6), lp: this.filter('lowpass', 3200, .4), g: this.gain(0), pan: this.point(false) }; o.mix.connect(t.dly); t.dly.connect(t.lp); t.lp.connect(t.g); t.g.connect(t.pan); t.pan.connect(this.eng); o.taps.push(t); }
    if (!real) { o.L = {}; } return o;
  }
  async start() {
    const c = this.ctx, wasm = wasmBytes(); this.stems = [];
    // the loops for the cars far away, recorded once by the same simulator
    try { const w = new Worker(new URL('../engine/loops.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: m }) => { if (m.done) { w.terminate(); return; } const b = c.createBuffer(1, m.data.length, m.sr); b.copyToChannel(m.data, 0); this.loops.push({ rpm: m.rpm, on: m.on, b }); if (this.loops.length === 6) this.wire(); }; w.onerror = e => { console.warn('engine loops', e.message); w.terminate(); }; w.postMessage({ wasm, spec: SPEC[(this.year || 2025) >= 2026 ? 'v6e' : 'v6h'], rpms: [7000, 9300, 11600] }); } catch (e) { console.warn('engine loops', e); }
    try { await c.audioWorklet.addModule(new URL('../engine/worklet.js', import.meta.url)); for (const o of this.slots) if (o.real) { const n = o.node = new AudioWorkletNode(c, 'eaenginesim', { numberOfInputs: 0, numberOfOutputs: 4, outputChannelCount: [2, 1, 1, 1], processorOptions: { wasm, light: true } }); o.st = [0, 1, 2, 3].map(k => { const g = this.gain([.9, .5, .3, .5][k]); n.connect(g, k); g.connect(o.mix); return g; }); n.port.postMessage({ t: 'quality', v: o.i === 0 ? 1 : 2 }); } this.ready = true; } catch (e) { console.warn('engine simulation not available, using loops', e); this.real = 0; for (const o of this.slots) { o.real = false; o.L ||= {}; } this.wire(); }
  }
  wire() { if (this.loops.length < 6) return; for (const o of this.slots) if (!o.real && !o.src) o.src = this.loops.map(l => { const g = this.gain(0), s = this.loop(l.b, g); g.connect(o.mix); return { ...l, s, g }; }); }
  // rpm/speed ratio of each gear, from the data: keeps gear shifts crisp despite the 5 Hz samples
  ratios(d) { if (d.gr) return d.gr; const a = Array.from({ length: 9 }, () => []); for (let i = 40; i < d.n; i += 3) { const g = d.f[i] & 15; if (g && g < 9 && d.v[i] > 70 && d.rpm[i] > 5000 && (d.f[i - 1] & 15) === g && (d.f[i + 1] & 15) === g) a[g].push(d.rpm[i] / d.v[i]); } return d.gr = a.map(x => { if (x.length < 12) return 0; x.sort((p, q) => p - q); return x[x.length >> 1]; }); }
  engine(race, d, tt, ps) { const v = race.val(d, 'v', tt), thr = race.val(d, 'thr', tt) / 100, f = race.flag(d, tt), ge = f & 15, r = this.ratios(d)[ge]; let rpm = r && v > 45 ? v * r : race.val(d, 'rpm', tt); rpm = clamp(rpm || 0, IDLE, 12900); const dead = ps && (ps.e.k === 'crash' && ps.dmg || ps.e.k === 'halt' && tt > ps.e.tr) || tt > d.end + 6; return { v, thr: dead ? 0 : thr, rpm: ps?.skid ? Math.max(IDLE, rpm * .72) : rpm, ge, dead }; }

  frame(V, race, t, dt, play, rate, gh) {
    const c = this.ctx; if (!c || !this.on || c.state !== 'running') { this.lastT = t; return; } const T = c.currentTime, set = (p, v, k = .03) => p.setTargetAtTime(v, T, k), duck = this.rs ? .34 : 1, spd = rate <= 1.01 ? 1 : rate <= 2 ? .75 : rate <= 5 ? .35 : .12, W = V.world, P = V.path, cam = V.cam, e = cam.matrixWorld.elements; this.year = race.h.year; set(this.eng.gain, play ? .82 * duck * spd * this.vol : 0, .06); const rn = W.u.uRain.value; set(this.rain.gain, rn > .05 && V.near ? .030 * rn * duck : 0, .4);
    // the listener is the camera
    { const l = c.listener, fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6]; if (l.positionX) { set(l.positionX, e[12], .02); set(l.positionY, e[13], .02); set(l.positionZ, e[14], .02); set(l.forwardX, fx, .03); set(l.forwardY, fy, .03); set(l.forwardZ, fz, .03); set(l.upX, ux, .03); set(l.upY, uy, .03); set(l.upZ, uz, .03); } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(fx, fy, fz, ux, uy, uz); } }
    const L = []; for (const q of V.cars3) { if (!q.vis) continue; const p = q.o.position, d = Math.hypot(p.x - e[12], p.y - e[13], p.z - e[14]); if (d < 900) L.push({ q, d }); } const foc = V.focus && V.cars3[V.focus.i]; L.sort((a, b) => (a.d - (a.q === foc ? 60 : 0)) - (b.d - (b.q === foc ? 60 : 0)));
    // the nearest cars get a simulation each, the others the loops. A car keeps its place until it is clearly out
    const keep = (from, to, list) => { const S = this.slots.slice(from, to), used = new Set(); for (const o of S) if (o.car && list.some(x => x.q === o.car)) used.add(o.car); else if (o.car) o.car = null; for (const x of list) { if (used.has(x.q)) continue; const o = S.find(s => !s.car); if (!o) break; o.car = x.q; o.fresh = true; } }; const nr = this.real; if (nr) { const cur = new Set(this.slots.slice(0, nr).map(o => o.car)); const A = L.slice(0, nr), B = L.slice(nr); for (let i = 0; i < A.length; i++) if (!cur.has(A[i].q)) { const j = B.findIndex(x => cur.has(x.q) && x.d < A[i].d * 1.2 + 3); if (j >= 0) [A[i], B[j]] = [B[j], A[i]]; } keep(0, nr, A); keep(nr, this.slots.length, B.slice(0, this.slots.length - nr)); } else keep(0, this.slots.length, L.slice(0, this.slots.length));
    const slow = rate < 1 ? Math.max(.34, rate ** .42) : 1, lst = P && W.places ? this.where(V, foc) : { k: 0, long: 0 };
    for (const o of this.slots) {
      const q = o.car; if (!q || !q.vis) { set(o.mix.gain, 0, .04); continue; } const g = gh?.find(x => x.car === q.d.i), d = g ? g.d : q.d, tt = g ? g.t : t, E = this.engine(race, d, tt, q.ps), p = q.o.position, dx = p.x - e[12], dy = p.y - e[13], dz = p.z - e[14], D = Math.hypot(dx, dy, dz), onb = V.mode === 'onboard' && q.d === V.focus;
      if (o.real && o.node) { const id = q.d.team + race.h.year; if (o.spec !== id) { o.spec = id; const sp = engineOf(q.d.team, race.h.year); o.bo = sp.bo; o.node.port.postMessage({ t: 'load', spec: { params: sp.params, cyl: sp.cyl }, keep: false, live: { throttle: E.thr, ignition: 1, starter: 0, mode: 3, holdRpm: E.rpm } }); } o.node.port.postMessage({ t: 'set', v: { mode: 3, holdRpm: E.rpm, throttle: E.thr, ignition: E.dead ? 0 : 1 } }); if (o.sl !== slow) { o.sl = slow; o.node.port.postMessage({ t: 'speed', v: slow }); } }
      else if (o.src) { const r = E.rpm, on = smooth(.05, .6, E.thr), lo = r < 9300 ? 7000 : 9300, hi = lo === 7000 ? 9300 : 11600, u = clamp((r - lo) / (hi - lo), 0, 1); for (const s of o.src) { const w = (s.rpm === lo ? Math.cos(u * 1.5708) : s.rpm === hi ? Math.sin(u * 1.5708) : 0) * (s.on ? on : (1 - on) * .55); set(s.g.gain, w, .025); set(s.s.playbackRate, r / s.rpm * slow, .012); } }
      // behind the car you hear the exhaust, in front the turbo and the intake
      const back = q.dir ? (-dx * q.dir.x - dz * q.dir.z) / Math.max(1, D) : 0; if (o.st) { set(o.st[0].gain, onb ? .62 : .80 - .30 * back, .06); set(o.st[1].gain, onb ? .85 : .40 + .25 * Math.max(0, back), .06); set(o.st[2].gain, onb ? .5 : .30 * smooth(22, 4, D), .06); set(o.st[3].gain, (onb ? 1.1 : .55 + .35 * Math.max(0, back)) * (o.bo || 1), .06); }
      const px = onb ? e[12] - q.dir.x * 1.6 : p.x, py = onb ? e[13] - .3 : p.y + .4, pz = onb ? e[14] - q.dir.z * 1.6 : p.z, lvl = (o.real ? 1.0 : .62) * (E.dead ? 0 : 1) * (onb ? .85 : 1);
      // delay and its slope: moving away stretches the sound, coming closer squeezes it
      const dl = onb ? .004 : Math.min(2.3, D / C0), jump = o.fresh || Math.abs(D - o.dist) > 28 || rate > 2.1; this.place(o.pan, px, py, pz, jump); this.slide(o.dly.delayTime, o, 'v', dl, dt, jump); set(o.mix.gain, o.fresh ? 0 : lvl, o.fresh ? .005 : .05); set(o.lp.frequency, onb ? 9000 : clamp(17000 * Math.exp(-D / 260), 650, 17000), .06);
      if (o.taps.length) { const j = mod(Math.round((q.s || 0) / P.step), P.n), y = V.Y[q.d.i] || 0, nx = -P.tn[j], nz = -P.te[j]; for (const tp of o.taps) { const wall = (tp.sd > 0 ? P.wl[j] - y : P.wr[j] + y) + W.run(j, tp.sd), ty = W.barrier(j, tp.sd), refl = [.60, .30, .10][ty], X = p.x + nx * tp.sd * wall * 2, Z = p.z + nz * tp.sd * wall * 2, d2 = Math.hypot(X - e[12], p.y - e[13], Z - e[14]); this.place(tp.pan, X, p.y, Z, jump); this.slide(tp.dly.delayTime, tp, 'v', Math.min(2.5, d2 / C0), dt, jump); set(tp.g.gain, D < 260 ? refl * (1 - .5 * lst.k) : 0, .08); set(tp.lp.frequency, [4600, 3400, 1500][ty], .1); } }
      o.dist = D; o.fresh = false;
    }
    // place: open circuit, walls of a town, tunnel
    const str = W.env.street; set(this.tun.gain, lst.k * (lst.long ? .62 : .26), .09); set(this.air.gain, (str ? .34 : .16) * (1 - lst.k * .8), .2);
    // wind and road noise on board, tyres when a car slides
    if (foc && foc.vis) { const v = race.val(foc.d, 'v', t), onb = V.mode === 'onboard'; set(this.wind.gain, play ? (onb ? .20 : V.mode === 'chase' ? .06 : .0) * (v / 300) ** 2 : 0, .1); set(this.wf.frequency, 260 + v * 3.2, .1); }
    const sl = V.cars3.filter(q => q.vis && q.ps?.skid && race.val(q.d, 'v', t) > 14).sort((a, b) => a.dist - b.dist)[0]; if (sl) this.place(this.skP, sl.x, sl.y, sl.z, this.skC !== sl); this.skC = sl; set(this.sk.gain, sl && play ? .55 * smooth(10, 120, race.val(sl.d, 'v', t)) : 0, .05);
    // the blow, at the right moment and only when time runs forwards
    if (play && rate <= 2 && this.lastT != null && t > this.lastT && t - this.lastT < 1 && V.crash) for (const x of V.crash.live || []) { const at = x.k === 'crash' ? x.ti : x.k === 'touch' ? x.t : null; if (at != null && at > this.lastT && at <= t) this.bang(V.crash.at(x, at), x.k === 'crash' ? clamp(x.ph.hit / 170, .5, 1.1) : .28, slow, e); } this.lastT = t;
  }
  // tunnel around the listener or around the car it follows
  where(V, f) { const c = V.cam.position, [b, d] = V.world.nearest(c.x, -c.z, 1), pl = V.world.places, a = b >= 0 && d < 14 ? pl.inside(b * V.path.step) : { k: 0, long: 0 }; const y = b >= 0 ? c.y - V.path.U[b] : 99; if (y > 7) a.k = 0; if (f && f.vis && f.dist < 40) { const q = pl.inside(f.s); if (q.k > a.k) return q; } return a; }
  place(p, x, y, z, jump) { if (jump && p.positionX) { const T = this.ctx.currentTime; for (const [a, v] of [[p.positionX, x], [p.positionY, y], [p.positionZ, z]]) { a.cancelScheduledValues(T); a.setValueAtTime(v, T); } } else this.move(p, x, y, z, .025); }
  slide(par, o, k, v, dt, jump) { const T = this.ctx.currentTime, h = .12; if (jump || o[k] == null || !dt) { par.cancelScheduledValues(T); par.setValueAtTime(v, T); o[k] = v; o.sl2 = 0; return; } const rate = clamp((v - o[k]) / dt, -.42, .42); o.sl2 = (o.sl2 || 0) + (rate - (o.sl2 || 0)) * Math.min(1, dt * 16); o[k] = v; const cur = par.value; par.cancelScheduledValues(T); par.setValueAtTime(cur, T); par.linearRampToValueAtTime(Math.max(0, cur + clamp(v + o.sl2 * h - cur, -.42 * h * 1.6, .42 * h * 1.6)), T + h); }
  bang(o, k, sl, e) { const c = this.ctx, s = c.createBufferSource(), g = this.gain(k * 1.5), p = this.point(this.hr, 14, .9), d = c.createDelay(2.5); s.buffer = this.crash; s.playbackRate.value = (.88 + Math.random() * .2) * Math.max(.4, sl); d.delayTime.value = Math.min(2.4, Math.hypot(o.e - e[12], -o.n - e[14]) / C0); this.place(p, o.e, o.u + .5, -o.n, true); s.connect(g); g.connect(d); d.connect(p); p.connect(this.eng); p.connect(this.send); s.start(); s.onended = () => setTimeout(() => { for (const n of [g, d, p]) n.disconnect(); }, 2600); }

  // ---- radio
  // two short notes when the channel opens, a pair for each team, so the ear learns who is talking; one low note when it closes
  chirp(team, end) { const c = this.ctx, T = c.currentTime + .02, h = [...(team || '')].reduce((k, x) => (k * 339 + x.charCodeAt(0)) % 9973, 7) % 42, N = [880, 988, 1109, 1245, 1319, 1480, 1661], i = h % 7, q = Math.floor(h / 7), a = N[i], b = N[q + (q >= i ? 1 : 0)], L = end ? [[a * .5, 0, .09]] : [[a, 0, .085], [b, .105, .13]]; for (const [f, w, d] of L) { const o = c.createOscillator(), g = this.gain(0); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, T + w); g.gain.linearRampToValueAtTime(.16, T + w + .006); g.gain.setValueAtTime(.16, T + w + d - .02); g.gain.linearRampToValueAtTime(0, T + w + d); o.connect(g); g.connect(this.rg); o.start(T + w); o.stop(T + w + d + .02); } }
  // a clip, decoded once: the sound, its length, its level and the outline of the voice for the panel
  known(url) { return this.clips?.get(url)?.v || null; }
  clip(url) {
    const M = this.clips ||= new Map(), q = M.get(url); if (q) return q.p; if (!this.ctx) this.unlock(); if (!this.ctx) return Promise.reject(new Error('audio')); const o = {}; M.set(url, o); if (M.size > 24) M.delete(M.keys().next().value);
    o.p = (async () => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const b = await this.ctx.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0), N = 120, peaks = new Float32Array(N); let top = .05, mx = .01; for (let i = 0; i < d.length; i += 7) top = Math.max(top, Math.abs(d[i])); for (let k = 0; k < N; k++) { const a = Math.floor(k / N * d.length), e = Math.floor((k + 1) / N * d.length); let q = 0, n = 0; for (let i = a; i < e; i += 5) { q += d[i] * d[i]; n++; } peaks[k] = Math.sqrt(q / Math.max(1, n)); mx = Math.max(mx, peaks[k]); } for (let k = 0; k < N; k++) peaks[k] = Math.min(1, .06 + .94 * (peaks[k] / mx) ** .8); return (o.v = { b, dur: b.duration, gain: clamp(.85 / top, .5, 4), peaks }); })(); o.p.catch(() => M.delete(url)); return o.p;
  }
  /** plays a clip from `off` seconds; the tone of the team opens it, unless it goes on from a pause */
  playClip(k, team, off = 0, on = false) { this.haltClip(); const c = this.ctx, open = !on && off < .4, T = c.currentTime + (open ? .30 : .02), s = c.createBufferSource(); this.rg.gain.value = k.gain; if (open) this.chirp(team); this.hiss.gain.setTargetAtTime(.035, c.currentTime, .02); s.buffer = k.b; s.connect(this.rIn); s.onended = () => { if (this.rs !== s) return; this.rs = null; this.chirp(team, true); this.hiss.gain.setTargetAtTime(0, c.currentTime + .1, .05); this.onRadioEnd?.(); }; s.start(T, clamp(off, 0, k.dur - .05)); this.rs = s; this.r0 = T - off; }
  /** seconds into the clip */
  radioPos() { return this.rs ? Math.max(0, this.ctx.currentTime - this.r0) : null; }
  haltClip() { const s = this.rs; this.rs = null; if (this.hiss) this.hiss.gain.setTargetAtTime(0, this.ctx.currentTime, .03); if (s) { s.onended = null; try { s.stop(); } catch { /* already stopped */ } } }
  stopRadio() { this.haltClip(); }
  levels(n) { if (!this.an || !this.rs) return null; const a = this.buf ||= new Uint8Array(128); this.an.getByteFrequencyData(a); const o = []; for (let i = 0; i < n; i++) { let m = 0; const q = 2 + Math.floor(i / n * 42), e = 2 + Math.floor((i + 1) / n * 42); for (let j = q; j <= e; j++) m = Math.max(m, a[j]); o.push(m / 255); } return o; }
}
