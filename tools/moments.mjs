#!/usr/bin/env node
// Adds to data/home.json what only the replay knows: overtakes, lead changes, stops, top speed and the moments worth watching.
// It uses the same code as the site, so the first page and the replay always agree. Only new or changed races are read.
//
//   node tools/moments.mjs [--all]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), D = path.join(root, 'data'), all = process.argv.includes('--all'), VER = 5;
globalThis.window ??= globalThis; globalThis.fetch = async u => { const b = fs.readFileSync(path.join(root, u)); return { ok: true, status: 200, headers: new Map(), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadRace, Path } = await import('../js/race.js'), { story } = await import('../js/events.js'), { highlights, moments } = await import('../js/moments.js');
const index = JSON.parse(fs.readFileSync(path.join(D, 'index.json'))), hp = path.join(D, 'home.json'), H = fs.existsSync(hp) ? JSON.parse(fs.readFileSync(hp)) : { races: {}, seasons: {}, next: [] }; let n = 0, bad = 0;
for (const e of index) {
  const k = `${e.y}-${e.s}`, o = (H.races[k] ||= {}); if (!all && o.v === VER && o.kb === e.kb) continue;
  try {
    const R = await loadRace(e), P = new Path(R), s = story(R, P), r = x => Math.round(x * 10) / 10; const lead = []; for (let l = 1; l <= R.nLaps; l++) { const d = R.drivers.find(d => { const i = d.laps.n.indexOf(l); return i >= 0 && d.laps.pos[i] === 1; }); if (d && lead[lead.length - 1] !== d.c) lead.push(d.c); }
    let vm = 0, vd = null; for (const d of R.drivers) for (let i = 0; i < d.n; i += 2) if (d.v[i] > vm && d.v[i] < 385) { vm = d.v[i]; vd = d; } const st = s.stop.filter(x => x.still > 1.5 && x.lane > 10 && !x.sc).sort((a, b) => a.still - b.still)[0]; let sc = 0; for (let l = 1; l <= R.nLaps; l++) if (/[467]/.test(R.status((R.lapStart[l] ?? 0) + 30))) sc++;
    Object.assign(o, { v: VER, kb: e.kb, ot: s.pass.filter(p => !p.lapd && p.k !== 'start').length, chg: Math.max(0, lead.length - 1), st: s.stop.length, fs: st ? [st.d.ln, r(st.still)] : null, vm: vd ? [vd.ln, Math.round(vm)] : null, scl: sc, m: highlights(R, P, 5).map(m => [Math.round(m.t - m.lead), m.k, m.title, m.text, m.lap, m.d?.c || '', m.q?.c || '', m.cam]) });
    const S = (H.seasons[e.y] ||= {}), C = (S.col ||= {}); for (const d of R.drivers) if (d.id) C[d.id] = [d.col, d.c, d.team]; n++;
  } catch (x) { bad++; console.log('skipped', k, x.message); }
}
if (n) fs.writeFileSync(hp, JSON.stringify(H)); console.log(n, 'races read,', bad, 'skipped,', Math.round(fs.statSync(hp).size / 1024), 'KB');
