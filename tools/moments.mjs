#!/usr/bin/env node
// Adds to data/home.json what only the replay knows: overtakes, lead changes, stops, top speed and the moments worth watching.
// It uses the same code as the site, so the first page and the replay always agree. Only new or changed races are read.
//
//   node tools/moments.mjs [--all]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), D = path.join(root, 'data'), all = process.argv.includes('--all'), VER = 6;
globalThis.window ??= globalThis; globalThis.fetch = async u => { const b = fs.readFileSync(path.join(root, u)); return { ok: true, status: 200, headers: new Map(), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { sunPos } = await import('../js/env.js');
// weather and light: air and track at the start, wind, share of the race in the rain, local time, and sixteen moments of sky
const sky = R => { const t0 = R.lights, t1 = R.flagT || R.dur, w = R.weather(t0), N = 16, r = Math.round, off = R.h.gmt ? (/^-/.test(R.h.gmt) ? -1 : 1) * (([h, m]) => +h * 60 + +m)(R.h.gmt.replace('-', '').split(':')) : null, D = R.date(t0); let s = '', wet = 0, ws = 0, a1 = 0, k1 = 0; for (let i = 0; i < 60; i++) { const x = R.weather(t0 + (i + .5) / 60 * (t1 - t0)); wet += x.rain > .4; ws += x.ws; a1 = Math.max(a1, x.air); k1 = Math.max(k1, x.trk); } for (let i = 0; i < N; i++) { const t = t0 + (i + .5) / N * (t1 - t0), x = R.weather(t), d = R.date(t), g = R.h.geo, alt = g && d ? sunPos(d, g.lat, g.lon).alt : 40, cov = .18 + (x.hum - 35) / 130 + x.rain * .55 + R.wet(t) * .28; const rn = [.05, .3, .5, .7, .95].some(q => R.weather(t0 + (i + q) / N * (t1 - t0)).rain > .4); s += rn ? alt < -4 ? 'S' : 'R' : alt < -5 ? 'N' : alt < 1 ? 'T' : alt < 13 ? 'G' : cov > .72 ? 'C' : cov > .48 ? 'P' : 'D'; } return { a: r(w.air), k: r(w.trk), a1: r(a1), k1: r(k1), h: r(w.hum), w: r(ws / 60 * 3.6), r: r(wet / 60 * 100), t: D && off != null ? new Date(D.getTime() + off * 6e4).toISOString().slice(11, 16) : null, s }; };
const { loadRace, Path } = await import('../js/race.js'), { story } = await import('../js/events.js'), { highlights, moments } = await import('../js/moments.js');
const index = JSON.parse(fs.readFileSync(path.join(D, 'index.json'))), hp = path.join(D, 'home.json'), H = fs.existsSync(hp) ? JSON.parse(fs.readFileSync(hp)) : { races: {}, seasons: {}, next: [] }; let n = 0, bad = 0;
for (const e of index) {
  const k = `${e.y}-${e.s}`, o = (H.races[k] ||= {}); if (!all && o.v === VER && o.kb === e.kb) continue;
  try {
    const R = await loadRace(e), P = new Path(R), s = story(R, P), r = x => Math.round(x * 10) / 10; const lead = []; for (let l = 1; l <= R.nLaps; l++) { const d = R.drivers.find(d => { const i = d.laps.n.indexOf(l); return i >= 0 && d.laps.pos[i] === 1; }); if (d && lead[lead.length - 1] !== d.c) lead.push(d.c); }
    let vm = 0, vd = null; for (const d of R.drivers) for (let i = 0; i < d.n; i += 2) if (d.v[i] > vm && d.v[i] < 385) { vm = d.v[i]; vd = d; } const st = s.stop.filter(x => x.still > 1.5 && x.lane > 10 && !x.sc).sort((a, b) => a.still - b.still)[0]; let sc = 0; for (let l = 1; l <= R.nLaps; l++) if (/[467]/.test(R.status((R.lapStart[l] ?? 0) + 30))) sc++;
    Object.assign(o, { wx: sky(R), v: VER, kb: e.kb, ot: s.pass.filter(p => !p.lapd && p.k !== 'start').length, chg: Math.max(0, lead.length - 1), st: s.stop.length, fs: st ? [st.d.ln, r(st.still)] : null, vm: vd ? [vd.ln, Math.round(vm)] : null, scl: sc, m: highlights(R, P, 5).map(m => [Math.round(m.t - m.lead), m.k, m.title, m.text, m.lap, m.d?.c || '', m.q?.c || '', m.cam]) });
    const S = (H.seasons[e.y] ||= {}), C = (S.col ||= {}); for (const d of R.drivers) if (d.id) C[d.id] = [d.col, d.c, d.team]; n++;
  } catch (x) { bad++; console.log('skipped', k, x.message); }
}
if (n) fs.writeFileSync(hp, JSON.stringify(H)); console.log(n, 'races read,', bad, 'skipped,', Math.round(fs.statSync(hp).size / 1024), 'KB');
