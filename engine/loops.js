// Records short loops of an engine with the simulator, for the cars too far away to deserve a simulation of their own.
import { Sim } from './sim.js';
onmessage = async ({ data: m }) => {
  const sr = 44100, s = new Sim(await WebAssembly.compile(m.wasm), sr); s.load({ ...m.spec, params: { ...m.spec.params, cellMm: 62 } }); const sk = 1 - Math.exp(-2 * Math.PI * 900 / sr);
  const rest = ms => new Promise(r => setTimeout(r, ms)); // on a phone it works half of the time: the race comes first
  for (const rpm of m.rpms) for (const on of [1, 0]) { const T0 = performance.now();
    s.measure(rpm, { throttle: on ? 1 : .02, settle: 12, avg: 1 }); const cyc = 120 / rpm * sr, n = Math.round(Math.round(.75 * sr / cyc) * cyc), fade = 1400, d = new Float32Array(n + fade); let lp = 0, pk = 0;
    for (let i = 0; i < d.length;) { const c = Math.min(256, d.length - i); s.run(c); for (let j = 0; j < c; j++, i++) { let x = (s.out[0][j] + s.out[1][j]) * .5 + s.out[2][j] * .5 + s.out[3][j] * .3 + s.out[4][j] * .6; lp += (x - lp) * sk; d[i] = x + .35 * (x - lp); } }
    const o = d.slice(0, n); for (let i = 0; i < fade; i++) { const a = i / fade * Math.PI / 2; o[i] = d[i] * Math.sin(a) + d[n + i] * Math.cos(a); } for (const x of o) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < n; i++) o[i] *= .8 / pk; postMessage({ rpm, on, data: o, sr }, [o.buffer]); if (m.slow) await rest(Math.min(4000, (performance.now() - T0) * 1.5));
  } postMessage({ done: 1 });
};
