import { EngineHost } from './host.js';
class EAEngineSim extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.h = new EngineHost(o.processorOptions.wasm, sampleRate, (m, t) => this.port.postMessage(m, t), !!o.processorOptions.light);
    this.port.onmessage = e => this.h.message(e.data);
    this.port.postMessage({ t: 'ready', names: this.h.sim.tnames });
  }
  process(_, out) { this.h.process(out[0], out[1][0], out[2][0], out[3][0]); return true; }
}
registerProcessor('eaenginesim', EAEngineSim);
