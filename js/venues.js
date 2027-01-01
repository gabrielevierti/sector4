// The big buildings one zooms in on, each at its real place and with its real size: the stadium inside the Miami circuit, the arena on Yas Island,
// the sphere of screens in Las Vegas. Shapes and contents are our own: what the sphere shows is made for this site.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { lerp, clamp, rng } from './util.js';
import { NOISE, TONE, FLOOR, realU } from './shaders.js';

const C = h => new THREE.Color(h), F32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
// x, z: centre in the world; a, b: half sizes; h: height; ry: how it is turned
export const VENUES = {
  miami: { k: 'bowl', x: -158, z: -2, a: 118, b: 104, h: 47, ry: -.546 },
  'yas-marina': { k: 'arena', x: -114, z: 1160, a: 92, b: 70, h: 30, ry: .5 },
  'las-vegas': { k: 'sphere', x: 415, z: -512, a: 79, b: 79, h: 112, ry: 0 }
};
export const inVenue = (v, x, z, m = 0) => { const X = x - v.x, Z = z - v.z, c = Math.cos(v.ry), s = Math.sin(v.ry), u = (X * c - Z * s) / (v.a + m), w = (X * s + Z * c) / (v.b + m); return u ** 4 + w ** 4 < 1; };

// outline between an ellipse and a rectangle with round corners
const sup = (a, b, n, t) => { const c = Math.cos(t), s = Math.sin(t), e = 2 / n; return [Math.sign(c) * Math.abs(c) ** e * a, Math.sign(s) * Math.abs(s) ** e * b]; };
class Mesh3 {
  constructor() { this.P = []; this.K = []; this.U = []; this.I = []; }
  v(x, y, z, c, u = 0, w = 0) { this.P.push(x, y, z); this.K.push(c.r, c.g, c.b); this.U.push(u, w); return this.P.length / 3 - 1; }
  quad(a, b, c, d, col, uv) { const q = [a, b, c, d].map((p, i) => this.v(...p, col, ...(uv ? uv[i] : [0, 0]))); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  // a surface that goes round: rows = [half a, half b, squareness, height, colour]
  ring(rows, N, uv) { for (let r = 1; r < rows.length; r++) { const A = rows[r - 1], B = rows[r]; for (let i = 0; i < N; i++) { const t0 = i / N * 6.28319, t1 = (i + 1) / N * 6.28319, p = (R, t) => { const [x, z] = sup(R[0], R[1], R[2], t); return [x, R[3], z]; }, a = p(A, t0), b = p(A, t1), c = p(B, t1), d = p(B, t0); const l = Math.hypot(b[0] - a[0], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); this.quad(d, c, b, a, B[4], uv ? [[i * uv, h / 9], [i * uv + l / 9, h / 9], [i * uv + l / 9, 0], [i * uv, 0]] : null); } } return this; }
  box(w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); this.add(g.translate(x, y, z), col); return this; }
  add(g, col) { const p = g.attributes.position, k = this.P.length / 3; for (let i = 0; i < p.count; i++) this.v(p.getX(i), p.getY(i), p.getZ(i), col); const I = g.index; for (let i = 0; i < (I ? I.count : p.count); i++) this.I.push(k + (I ? I.getX(i) : i)); return this; }
  // from a to b, a bar or a cable
  bar(a, b, r, col, n = 5) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(.5); return this.add(g.translate(A.x, A.y, A.z), col); }
  geo() { let g = new THREE.BufferGeometry(); g.setAttribute('position', F32(this.P, 3)); g.setAttribute('color', F32(this.K, 3)); g.setAttribute('uv', F32(this.U, 2)); g.setIndex(this.I); g = g.toNonIndexed(); g.computeVertexNormals(); return g; }
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .7, ...o });
// a stand full of people seen from some way off: rows of seats, most of them taken
function people(cols, full) { const c = document.createElement('canvas'), n = 256; c.width = c.height = n; const x = c.getContext('2d'), R = rng(77), sk = ['#e2b18f', '#c68a62', '#8a5a3c', '#f0c7a5'], cl = ['#f4f4f2', '#1f2328', '#d8342c', '#f08a1c', '#2d62b8', '#f2d02c', '#3aa17e', '#d7d9dc', '#ef6f9a', '#8c9299']; x.fillStyle = cols[0]; x.fillRect(0, 0, n, n); for (let j = 0; j < 16; j++) { const y = j * 16; x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y + 13, n, 3); for (let i = 0; i < 28; i++) { const X = i * n / 28; if (R() > full) { x.fillStyle = cols[1 + (R() * (cols.length - 1) | 0)]; x.fillRect(X + 1, y + 4, 7, 9); continue; } x.fillStyle = cl[R() * cl.length | 0]; x.fillRect(X + 1, y + 6, 7.5, 9); x.fillStyle = sk[R() * 4 | 0]; x.beginPath(); x.arc(X + 4.7 + R(), y + 4, 2.7, 0, 7); x.fill(); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

const MAKE = {
  // a bowl of two rings of seats under a square white canopy that hangs from four masts, one at each corner
  bowl(v, put) {
    const { a, b, h } = v, N = 120, W = C('#b9bebe'), G = C('#878d90'), D = C('#3d4448'), T = C('#1d8f96'), g = new Mesh3(), s = new Mesh3(), f = new Mesh3(), gl = new Mesh3();
    // field, its frame, the two stands
    const ia = 64, ib = 42; { const nL = 20; for (let i = 0; i < nL; i++) { const x0 = lerp(-52, 52, i / nL), x1 = lerp(-52, 52, (i + 1) / nL); f.quad([x0, .25, 25], [x1, .25, 25], [x1, .25, -25], [x0, .25, -25], C(i % 2 ? '#3c7a35' : '#468a3d')); f.quad([x0 - .09, .28, 25], [x0 + .09, .28, 25], [x0 + .09, .28, -25], [x0 - .09, .28, -25], C('#dfe6df')); } for (const q of [-1, 1]) { f.quad([q * 52, .26, 25], [q * 58, .26, 25], [q * 58, .26, -25], [q * 52, .26, -25], T); } f.ring([[ia + 2, ib + 2, 5, .2, C('#77807f')], [1, 1, 5, .2, C('#77807f')]], 40); }
    g.ring([[ia, ib, 5, 0, G], [ia, ib, 5, 2.6, G]], N); s.ring([[ia, ib, 5, 2.6, W], [92, 72, 4.6, 16, W]], N, .31); g.ring([[92, 72, 4.6, 16, D], [92, 72, 4.6, 20, D], [90, 70, 4.6, 20.5, W]], N); s.ring([[90, 70, 4.6, 20.5, W], [a - 6, b - 6, 4.2, 37, W]], N, .31);
    // gangways
    for (let i = 0; i < 44; i++) { const t = i / 44 * 6.28319, p = (q, y) => { const [x, z] = sup(...q, t); return [x, y + .12, z]; }; g.bar(p([ia, ib, 5], 2.6), p([92, 72, 4.6], 16), .55, G, 4); g.bar(p([90, 70, 4.6], 20.5), p([a - 6, b - 6, 4.2], 37), .5, G, 4); }
    // outside: a glazed base, white ramps and floors that stand out, slender columns
    gl.ring([[a - 9, b - 9, 4.2, -4, C('#4c6a74')], [a - 9, b - 9, 4.2, 36, C('#5d7d88')]], N); for (const [y, o] of [[6, 0], [13.5, 1.5], [21, 3], [29, 4.5]]) g.ring([[a - 9, b - 9, 4.2, y, W], [a - 3 + o, b - 3 + o, 4.2, y, W], [a - 3 + o, b - 3 + o, 4.2, y + 1.5, W], [a - 3.6 + o, b - 3.6 + o, 4.2, y + 1.5, W]], N); g.ring([[a - 6, b - 6, 4.2, 37, W], [a + 3, b + 3, 4.2, 37, W], [a + 3, b + 3, 4.2, 39, W], [a - 6, b - 6, 4.2, 38.6, W]], N);
    for (let i = 0; i < 64; i++) { const t = i / 64 * 6.28319, [x, z] = sup(a + .5, b + .5, 4.2, t), [x1, z1] = sup(a + 3.4, b + 3.4, 4.2, t); g.bar([x, -4, z], [x1, 38, z1], .55, W, 6); }
    // the canopy: an inner edge that is square, thin, a little higher inside, light comes through it. Trusses under it
    const ro = new Mesh3(), A = a + 10, B = b + 10; ro.ring([[A, B, 9, h - 3.2, W], [A, B, 9, h - 1.8, W], [lerp(A, 76, .5), lerp(B, 54, .5), 9, h + .4, C('#bcc1c0')], [76, 54, 10, h + 2.2, C('#bcc1c0')], [76, 54, 10, h + .6, G], [lerp(A, 76, .5), lerp(B, 54, .5), 9, h - 1.6, C('#d5dad9')], [A, B, 9, h - 3.2, W]], 96);
    for (let i = 0; i < 48; i++) { const t = (i + .5) / 48 * 6.28319, [x, z] = sup(A - 1, B - 1, 9, t), [X, Z] = sup(77, 55, 10, t); ro.bar([x, h - 1.4, z], [X, h + 2.5, Z], .22, G, 4); } for (const q of [-1, 1]) { ro.box(150, 1.1, 1.1, 0, h + 1.6, q * 55, G); ro.box(1.1, 1.1, 106, q * 77, h + 1.6, 0, G); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = [sx * (A - 7), 0, sz * (B - 7)], top = [sx * (A - 9), h + 42, sz * (B - 9)]; g.bar([m[0], -4, m[2]], top, 1.25, W, 10); g.bar([m[0] + sx * 7, -4, m[2]], top, .7, W, 8); g.bar([m[0], -4, m[2] + sz * 7], top, .7, W, 8); for (const [x, z] of [[sx * 76, sz * 54], [sx * 24, sz * 54], [sx * 76, sz * 10], [sx * 90, sz * 42], [sx * 64, sz * 82]]) g.bar(top, [x, h + 1.8, z], .17, G, 4); g.add(new THREE.SphereGeometry(1, 8, 6).translate(...top), C('#d33')); }
    // screens above the corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(22, 9, 1, sx * 76, 31, sz * 54, C('#15181a'), -sx * sz * .85);
    put(g, std()); put(f, std({ roughness: .95 })); put(s, std({ map: people(['#4d5457', '#1b8a90', '#e06a1c', '#23969c'], .84), roughness: .95 })); put(gl, std({ roughness: .18, metalness: .35 })); put(ro, std({ roughness: .55 }));
  },
  // an oval hall behind a skin of bronze blades that lean and open over the entrances, under a low roof in three shells
  arena(v, put) {
    const { a, b, h } = v, N = 110, S = C('#dccfb8'), Z = C('#a9855a'), Z2 = C('#c9a676'), W = C('#eee9df'), g = new Mesh3(), gl = new Mesh3(), m = new Mesh3(), R = rng(5);
    gl.ring([[a - 9, b - 9, 2.3, -3, C('#4b5a60')], [a - 6, b - 6, 2.3, h * .74, C('#647a82')]], N); for (const y of [5.5, 11, 16.5]) gl.ring([[a - 9 + y * .12, b - 9 + y * .12, 2.3, y, W], [a - 6.6 + y * .12, b - 6.6 + y * .12, 2.3, y, W], [a - 6.6 + y * .12, b - 6.6 + y * .12, 2.3, y + .5, W]], N);
    for (let i = 0; i < 168; i++) { const t = i / 168 * 6.28319, en = Math.max(0, Math.cos(t * 2 + .6)) ** 3, y0 = 1.2 + 8.5 * en, tw = .05 * Math.sin(t * 3), K = 7; let pv = null; for (let k = 0; k <= K; k++) { const u = k / K, y = lerp(y0, h + .8, u), o = -4 + 7.5 * Math.sin(u * 2.3) * (1 - .22 * u) + 1.5 * en, p = sup(a + o, b + o, 2.3, t + tw * u), q = sup(a + o - 1.8, b + o - 1.8, 2.3, t + tw * u), c = [[p[0], y, p[1]], [q[0], y, q[1]]]; if (pv) m.quad(pv[0], c[0], c[1], pv[1], i % 3 ? Z : Z2); pv = c; } }
    for (const [u, r] of [[.2, .34], [.52, .3], [.97, .5]]) { const o = -4 + 7.5 * Math.sin(u * 2.3) * (1 - .22 * u); m.ring([[a + o, b + o, 2.3, lerp(2, h + .8, u), Z2], [a + o, b + o, 2.3, lerp(2, h + .8, u) + r, Z2], [a + o - 1.9, b + o - 1.9, 2.3, lerp(2, h + .8, u) + r, Z2]], N); }
    // the roof: three shells, one above the other, with a line of glass between them and ribs on top
    const sh = [[1, .74, h - .5, h + 2.6], [.70, .42, h + 3.7, h + 5.8], [.38, .02, h + 6.8, h + 7.8]]; sh.forEach(([r0, r1, y0, y1], k) => { const A = a - 3, B = b - 3; g.ring([[A * r0, B * r0, 2.3, y0 - 1, S], [A * r0, B * r0, 2.3, y0, W], [A * (r0 + r1) / 2, B * (r0 + r1) / 2, 2.3, lerp(y0, y1, .62), W], [A * r1, B * r1, 2.3, y1, W]], N); if (k < 2) gl.ring([[A * (r1 + .005), B * (r1 + .005), 2.3, y1, C('#7fa3ae')], [A * sh[k + 1][0], B * sh[k + 1][0], 2.3, sh[k + 1][2] - 1, C('#7fa3ae')]], N); for (let i = 0; i < 56 >> k; i++) { const t = i / (56 >> k) * 6.28319, p = sup(A * r0, B * r0, 2.3, t), q = sup(A * (r0 + r1) / 2, B * (r0 + r1) / 2, 2.3, t), w = sup(A * r1, B * r1, 2.3, t); g.bar([p[0], y0 + .1, p[1]], [q[0], lerp(y0, y1, .62) + .1, q[1]], .16, S, 4); g.bar([q[0], lerp(y0, y1, .62) + .1, q[1]], [w[0], y1 + .1, w[1]], .16, S, 4); } });
    // the steps in front, the lights along them
    g.ring([[a + 15, b + 15, 2.3, -2, S], [a + 15, b + 15, 2.3, .5, S], [a + 9, b + 9, 2.3, .5, S], [a + 9, b + 9, 2.3, 1, S], [a - 9, b - 9, 2.3, 1, S]], N); for (let i = 0; i < 40; i++) { const [x, z] = sup(a + 12, b + 12, 2.3, i / 40 * 6.28319); g.box(.25, 3.4, .25, x, 2, z, C('#6b665c')); } void R;
    put(g, std({ roughness: .6 })); put(m, std({ roughness: .38, metalness: .55 })); put(gl, std({ roughness: .14, metalness: .4, emissive: '#ffcf96', emissiveIntensity: 0 }), true);
  }
};

// white words on black, to run around the sphere
function words() { const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 192); x.fillStyle = '#fff'; x.font = '800 128px Archivo, "Helvetica Neue", Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('LAS VEGAS', 512, 100); x.fillText('LIGHTS OUT', 1536, 100); x.fillRect(1010, 30, 28, 132); x.fillRect(0, 30, 14, 132); x.fillRect(2034, 30, 14, 132); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }
// what the sphere of Las Vegas shows, one thing after another: a helmet that looks for the cars, a tyre that rolls, the chequered flag, a planet, fireworks.
// Everything is worked out from the direction on the ball, so there is no seam anywhere
function sphere(W, v, y0) {
  const u = { ...realU(W.u), uTime: W.u.uTime, uNight: W.u.uNight, uLook: { value: new THREE.Vector3(0, 0, 1) }, uCol: { value: C('#ff7a1a') }, tTx: { value: words() } }, r = v.a, cy = v.h - r;
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `varying vec3 vN,vW; uniform vec3 uLook,uCol; uniform sampler2D tTx; uniform float uTime,uNight; ${NOISE} ${TONE} ${FLOOR}
    float ss(float a,float b,float x){ return smoothstep(a,b,x); } float aa; float ed(float d){ return clamp(.5-d/max(aa,1e-4),0.,1.); }
    // a helmet seen from close: lacquer, two bands with a fine line, vents, carbon at the chin, and the visor with the lights of the straight running over it
    vec3 helmet(vec3 n,float t){ vec3 f=normalize(uLook), rt=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,rt); vec3 q=vec3(dot(n,rt),dot(n,up),dot(n,f)); float az=atan(q.x,q.z), el=asin(clamp(q.y,-1.,1.)); vec3 k1=uCol*uCol*.9+uCol*.1, c=k1*(.35+.75*ss(-.6,.8,q.y));
      float cv=el-.62-.22*cos(az*1.5); c=mix(c,vec3(.006,.008,.014),ed(-cv)); c=mix(c,vec3(.90),ed(abs(cv)-.020)); c=mix(c,k1,ed(abs(cv-.060)-.010)); float st=abs(q.x)-.060-.05*q.y; c=mix(c,vec3(.88),ed(st)*step(0.,cv)); c=mix(c,k1,ed(abs(st-.045)-.012)*step(0.,cv));
      float sw=el+.10*az*sign(az)+.20*sin(abs(az)*1.5-.9)-.02; if(abs(az)>1.1){ c=mix(c,vec3(.90),ed(abs(sw)-.085)); c=mix(c,vec3(.006,.008,.014),ed(abs(sw+.14)-.030)); }
      for(int i=0;i<3;i++){ vec2 e=vec2(abs(az)-.20-.14*float(i),el-.70-.03*float(i)); c=mix(c,vec3(.0),ed(max(abs(e.x)-.045,abs(e.y+e.x*.3)-.016))); } float ch=el+.40+.05*cos(az*3.); vec2 wv=vec2(az*60.,el*60.); float cb=step(1.,mod(floor(wv.x)+floor(wv.y),2.)); c=mix(c,vec3(.014)+.020*cb,ed(ch)); c=mix(c,vec3(.0),ed(max(abs(az)-.30,abs(el+.52)-.035))); c=mix(c,vec3(.9),ed(abs(ch)-.010));
      float vz=max(abs(el-.06)-.285*(1.-.13*az*az),abs(az)-1.28); vec3 vs=mix(vec3(.004,.006,.014),vec3(.016,.010,.040),ss(-.2,.35,el)); vs+=.10*mix(vec3(1.,.28,.04),vec3(.25,.10,.9),ss(-.9,.9,az+.3*sin(t*.2)))*ss(.02,.33,el);
      { float y=el-.085, pz=1./max(abs(y)+.035,.02); float X=az*pz, Z=pz*.9+t*2.4; if(y<0.){ vs+=vec3(.035,.036,.040)*ss(3.2,2.9,abs(X)); vs+=vec3(.85)*ss(.10,.02,abs(abs(X)-2.9))*.5; vs+=vec3(.9)*ss(.10,.03,abs(X))*step(.55,fract(Z*.35))*.35; vs+=k1*1.2*ss(.5,.2,abs(abs(X)-3.5))*step(.5,fract(Z*.8))*.6; } else { float lz=fract(Z*.5); vs+=vec3(1.,.96,.88)*ss(.55,.1,abs(abs(X)-3.3))*ss(.30,.05,abs(lz-.5))*1.3; } vs+=vec3(1.,.72,.42)*ss(.045,.0,abs(y))*.30; }
      c=mix(c,vs,ed(vz)); c=mix(c,vec3(.0),ed(abs(vz)-.020)); c=mix(c,vec3(.55),ed(abs(vz-.030)-.005)); { vec2 e=vec2(abs(az)-1.36,el-.06); c=mix(c,vec3(.05),ed(length(e)-.085)); c=mix(c,vec3(.60),ed(abs(length(e)-.060)-.010)); c=mix(c,vec3(.25),ed(length(e)-.022)); }
      float sp=max(dot(q,normalize(vec3(-.45,.72,.55))),0.); c*=.62+.5*ss(-.9,.7,q.y); c+=vec3(.9)*pow(sp,60.)*.5+vec3(.10)*pow(sp,6.); return c; }
    vec3 tyre(vec3 n,float t){ vec3 f=normalize(uLook), rt=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,rt); vec2 q=vec2(dot(n,rt),dot(n,up)); float z=dot(n,f), r=length(q), a=atan(q.y,q.x)-t*1.1*sign(z); vec3 c=vec3(.028)*(1.+.35*vn(vec2(r*40.,3.))); float gr=min(abs(fract(r*7.)-.5),.5); c*=mix(.72,1.,ss(.0,.12,gr)); float pa=a/6.28318*2., bd=abs(r-.80)-.050, seg=abs(fract(pa)-.5)-.30; c=mix(c,uCol*1.15,ed(max(bd,seg*.9))); c=mix(c,uCol*1.15,ed(max(abs(r-.69)-.008,seg*.9)));
      float rim=r-.56; float sp=abs(fract(a/6.28318*10.)-.5); vec3 rc=mix(vec3(.02,.022,.026),vec3(.30,.32,.36),ss(.20,.30,sp)*ss(.10,.2,r)); rc=mix(rc,vec3(.6,.62,.66),ed(abs(r-.53)-.014)); rc=mix(rc,uCol,ed(r-.085)); c=mix(c,rc,ed(rim)); return c*(.75+.5*max(0.,dot(n,normalize(vec3(.3,.8,.2))))); }
    vec3 flag(vec3 n,float t){ vec3 p=n*5.2+vec3(.35*sin(n.y*4.+t*1.1),.30*sin(n.x*4.+t*.9),.35*sin(n.z*3.-t)); vec3 g=sin(p*1.9); float k=g.x*g.y*g.z, w=fwidth(k)+1e-4; float s=clamp(.5+k/w,0.,1.); vec3 c=mix(vec3(.006),vec3(.80),s)*(.55+.45*sin(n.y*5.+n.x*3.+t*1.3)*.5+.3); float el=asin(clamp(n.y,-1.,1.)), b=abs(el-.05)-.20; c=mix(c,vec3(.004),ed(b)); c=mix(c,uCol*uCol,ed(abs(b)-.014)); vec2 uv=vec2(fract(atan(n.x,n.z)/6.28318*3.+t*.035),(el-.05)/.40+.5); c=mix(c,vec3(1.1),textureLod(tTx,uv,0.).r*ed(b)); return c; }
    vec3 planet(vec3 n,float t){ float a=t*.10; vec3 q=vec3(n.x*cos(a)-n.z*sin(a),n.y,n.x*sin(a)+n.z*cos(a)); float e=0.,w=.55; vec3 p=q*1.7+3.; for(int i=0;i<5;i++){ e+=w*(vn(p.xy+p.z*1.7)+vn(p.yz+p.x*1.3))*.5; p=p*2.07+1.3; w*=.5; } vec3 c=mix(vec3(.01,.07,.22),vec3(.03,.30,.42),ss(.35,.53,e)); vec3 ld=mix(vec3(.16,.34,.10),vec3(.62,.50,.28),ss(.56,.72,e)); c=mix(c,ld,ss(.535,.55,e)); c=mix(c,vec3(.95),ss(.80,.9,abs(q.y)+.08*e)); float cl=vn(q.xy*4.+q.z*3.+t*.05)*vn(q.yz*7.-t*.04); c=mix(c,vec3(1.),ss(.30,.55,cl)*.8); return c*(.35+.85*ss(-.3,.7,dot(n,normalize(vec3(.6,.5,.3))))); }
    vec3 fire(vec3 n,float t){ vec3 c=mix(vec3(.01,.012,.04),vec3(.06,.02,.12),n.y*.5+.5); for(int i=0;i<7;i++){ float k=float(i), T=t*.45+k*.37, id=floor(T), f=fract(T); vec3 o=normalize(vec3(h21(vec2(id,k))-.5,.10+.55*h21(vec2(id,k+9.)),h21(vec2(id,k+4.))-.5)); float d=acos(clamp(dot(n,o),-1.,1.)); vec3 s=normalize(cross(o,vec3(0.,1.,.01))), q=cross(o,s); float a=atan(dot(n,s),dot(n,q))/6.28318*26., R=.05+.52*(1.-exp(-f*3.2)); float ray=ss(.30,.0,abs(fract(a)-.5))*(1.-ss(R*.93,R*1.02,d))*ss(R*.35,R*.9,d); vec3 h=.55+.45*cos(6.28*(h21(vec2(id+3.,k))+vec3(0.,.33,.67))); c+=h*ray*(1.-f)*2.0+h*ss(.10,.0,d)*ss(.14,.0,f)*3.; } return c; }
    vec3 show(float k,vec3 n,float t){ return k<.5?helmet(n,t):k<1.5?fire(n,t):k<2.5?tyre(n,t):k<3.5?flag(n,t):planet(n,t); }
    void main(){ vec3 n=normalize(vN); aa=length(fwidth(n))*1.1; float T=uTime/16., k=mod(floor(T),5.), f=fract(T); vec3 c=show(k,n,uTime); if(f>.93){ float w=ss(.93,1.,f), y=n.y*.5+.5; c=mix(c,show(mod(k+1.,5.),n,uTime),ss(y-.06,y+.06,w*1.12)); }
      float d=length(cameraPosition-vW), px=d*.0011; /* the lamps themselves, when one is close */ vec2 g=vec2(atan(n.x,n.z)*${(r).toFixed(1)}*max(.2,sqrt(1.-n.y*n.y)),asin(clamp(n.y,-1.,1.))*${r.toFixed(1)})/.9; float dt=length(fract(g)-.5); c*=mix(1.,1.45*ss(.46,.22,dt),ss(.34,.12,px)*.55); vec3 e=normalize(cameraPosition-vW); c*=mix(.16,1.05,uNight)*(.80+.20*max(0.,dot(n,e))); c+=vec3(.05)*(1.-uNight); gl_FragColor=vec4(air(c*1.15,vW),1.); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 72, 48), m); o.position.set(v.x, y0 + cy, v.z); o.frustumCulled = false;
  // what it looks at: the car you follow, or the leader, turning its head slowly
  const to = new THREE.Vector3(); o.onBeforeRender = () => { const c = W.eyeOn; if (c) { to.set(c.x - v.x, 0, c.z - v.z).normalize(); to.y = -.10; u.uLook.value.lerp(to, .05).normalize(); if (c.col) u.uCol.value.lerp(c.col, .05); } }; u.uLook.value.set(-v.x, -60, -v.z).normalize(); return o;
}

export function buildVenues(W, real) {
  const v = VENUES[W.race.h.circuitId]; if (!v) return; let y0 = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; y0 = Math.min(y0, W.ground(v.x + Math.cos(a) * v.a * .9, v.z + Math.sin(a) * v.b * .9)); } y0 += .2; W.venues = [{ ...v, y0 }];
  const cs = 7; for (let x = v.x - v.a - 14; x < v.x + v.a + 14; x += 3.5) for (let z = v.z - v.b - 14; z < v.z + v.b + 14; z += 3.5) if (inVenue(v, x, z, 12)) real.occ.add(Math.floor(x / cs) * 100003 + Math.floor(z / cs));
  if (v.k === 'sphere') { real.g.add(sphere(W, v, y0)); const M = new Mesh3(), D = C('#25282b'); M.ring([[60, 60, 2, -3, D], [60, 60, 2, 3, D], [72, 72, 2, 7, D], [74, 74, 2, 7.6, D], [50, 50, 2, 9, D]], 60); const o = new THREE.Mesh(M.geo(), std()); o.position.set(v.x, y0, v.z); real.g.add(o); return; }
  const night = []; MAKE[v.k](v, (m, mat, lit) => { const o = new THREE.Mesh(m.geo(), mat); o.position.set(v.x, y0, v.z); o.rotation.y = v.ry; o.castShadow = o.receiveShadow = true; real.g.add(o); if (lit) o.onBeforeRender = () => { mat.emissiveIntensity = .05 + .55 * W.u.uNight.value; }; }); void night; void clamp; void mergeGeometries;
}
