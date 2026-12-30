// Thin wrapper around the WebAssembly core. The same file runs in the audio thread,
// in the dyno workers and in the Node tests.

export class Sim {
  constructor(bytes, sampleRate = 48000) {
    const mod = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
    this.x = new WebAssembly.Instance(mod, {}).exports;
    this.x.es_init();
    this.sr = sampleRate;
    this.mem = this.x.memory;
    this.names = {};
    for (let i = 0; i < this.x.es_param_count(); i++) this.names[this.str(this.x.es_param_name(i))] = i;
    this.tnames = [];
    for (let i = 0; i < this.x.es_tele_count(); i++) this.tnames.push(this.str(this.x.es_tele_name(i)));
    this.P = this.f32(this.x.es_params(), this.x.es_param_count());
    this.T = this.f32(this.x.es_tele(), this.tnames.length);
    this.C = this.f32(this.x.es_cyl(), 16 * 4);
    this.out = [0, 1, 2, 3, 4].map(c => this.f32(this.x.es_out(c), 512));
    this.scope = this.f32(this.x.es_scope(), 10 * 720);
  }
  f32(ptr, n) { return new Float32Array(this.mem.buffer, ptr, n); }
  str(ptr) { const m = new Uint8Array(this.mem.buffer); let s = ''; while (m[ptr]) s += String.fromCharCode(m[ptr++]); return s; }
  set(name, v) { const i = this.names[name]; if (i !== undefined) this.P[i] = v; }
  get(name) { return this.P[this.names[name]]; }
  // spec = { params: {name: value}, cyl: [{bank, fire, line, group}] }
  load(spec, keep = false) {
    for (const k in spec.params) this.set(k, spec.params[k]);
    this.set('ncyl', spec.cyl.length);
    spec.cyl.forEach((c, i) => this.C.set([c.bank, c.fire, c.line, c.group], i * 4));
    this.x.es_build(this.sr, keep ? 1 : 0);
  }
  run(n) { return this.x.es_run(n); }
  // An engine from the numbers of a data sheet: designed and matched to its power and torque by the core. Returns { params, cyl, error }.
  spec(d, layout, match = true) {
    layout.fire.forEach((f, i) => (this.C[i * 4 + 1] = f)); const q = this.f32(this.x.es_spec_in(), 24), kind = layout.kind.charCodeAt(0);
    q.set([d.displacement, d.bore, d.stroke, d.compression, d.redline, d.idle, d.power, d.powerAt, d.torque, d.torqueAt, d.torqueTo, d.boost, d.mass, d.topSpeed].map(v => +v || 0));
    q[14] = d.character ?? -1; q[15] = { turbo: 1, supercharged: 2 }[d.aspiration] || 0; q[16] = { e85: 1, diesel: 2, methanol: 3 }[d.fuel] || 0; q[17] = d.valves === 2 ? 2 : 4; q[18] = { quiet: 0, open: 2 }[d.exhaust] ?? 1; q[19] = { mid: 1, rear: 2 }[d.place] || 0; q[20] = d.individualThrottles === undefined ? -1 : d.individualThrottles ? 1 : 0; q[21] = d.crossover ?? -1;
    const error = this.x.es_spec(layout.n, kind, layout.v, layout.uneven || 0, 24000, match ? 1 : 0), params = {}, skip = new Set(['ncyl', 'cellMm']);
    for (const k in this.names) { if (k === 'throttle') break; if (!skip.has(k)) params[k] = +this.P[this.names[k]].toPrecision(6); }
    return { params, cyl: Array.from({ length: layout.n }, (_, i) => { const [bank, fire, line, group] = this.C.slice(i * 4, i * 4 + 4); return { bank, fire, line, group }; }), error: match && (d.power || d.torque) ? error : 0, character: +q[14].toFixed(2), boost: +q[11].toFixed(2), cc: q[0] };
  }
  // Adjusts what makers do not publish on an engine that is already designed. Returns only the numbers that changed.
  match(spec, d) {
    this.load(spec); const error = this.x.es_match(24000, d.power || 0, d.powerAt || 0, d.torque || 0, d.torqueAt || 0, d.torqueTo || 0), params = {};
    for (const k of ['headFlow', 'inDur', 'exDur', 'runLen', 'friction', 'thrDia', 'burnRate', 'boost', 'boostTop', 'boostFrom', 'turbArea', 'turboJ', 'compDia', 'scDisp']) { const v = +this.get(k).toPrecision(5); if (Math.abs(v - spec.params[k]) > 1e-4 * Math.abs(v)) params[k] = v; }
    return { params, error };
  }
  tele() { const o = {}; this.tnames.forEach((k, i) => (o[k] = this.T[i])); return o; }
  // pipes: list of [type, owner, cells], temperature per cell, pressure as 120 rows of cells
  pipes() {
    const h = this.f32(this.x.es_draw(), 2), np = h[0], nc = h[1], d = this.f32(this.x.es_draw(), 2 + np * 3 + nc);
    return { info: d.slice(2, 2 + np * 3), temp: d.slice(2 + np * 3), cells: nc };
  }
  waves(nc) {
    const src = this.f32(this.x.es_snap(), 120 * 1400), out = new Float32Array(120 * nc);
    for (let b = 0; b < 120; b++) out.set(src.subarray(b * 1400, b * 1400 + nc), b * nc);
    return out;
  }

  // Steady-state measurement at a fixed speed, as on an engine dyno.
  measure(rpm, { throttle = 1, settle = 10, avg = 6, first = false } = {}) {
    this.set('mode', 2); this.set('holdRpm', rpm); this.set('throttle', throttle); this.set('clutchIn', 1); this.set('ignition', 1); this.set('starter', 0);
    this.x.es_set_speed(rpm);
    const forced = this.get('forced');
    const block = 256, cyc = 120 / rpm;
    let need = settle + (first ? (forced === 1 ? 30 : 6) : 0) + (forced === 1 ? 22 : forced ? 10 : 0);
    let steps = Math.max(need * cyc, forced === 1 ? 0.35 : 0.06) * this.sr;
    for (; steps > 0; steps -= block) if (this.run(block) < 0) return null;
    const acc = {}, keys = ['torque', 'bmep', 've', 'map', 'boost', 'egt', 'pmax', 'bsfc', 'knock', 'retard', 'ca50', 'adv', 'residual', 'air', 'fuelFlow', 'fmep', 'collP', 'turboRpm', 'lambda', 'misfire'];
    keys.forEach(k => (acc[k] = 0));
    const idx = keys.map(k => this.tnames.indexOf(k)), ci = this.tnames.indexOf('cycles');
    let last = this.T[ci], n = 0, guard = (avg + 3) * cyc * this.sr + 4096;
    while (n < avg && guard > 0) {
      if (this.run(64) < 0) return null;
      guard -= 64;
      if (this.T[ci] !== last) { last = this.T[ci]; n++; keys.forEach((k, i) => (acc[k] += this.T[idx[i]])); }
    }
    if (!n) return null;
    keys.forEach(k => (acc[k] /= n));
    acc.rpm = rpm; acc.power = acc.torque * rpm * Math.PI / 30 / 1000;
    return acc;
  }
}
