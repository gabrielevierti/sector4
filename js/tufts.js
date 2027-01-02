// Threads of wool stuck on the car, as on the first laps of a new one: where the air follows the body they lie flat and still, where it has come away they shake and turn back.
// Each thread knows the surface it is glued to; the shader lays it along the air that arrives, with the speed, the angle of the car in the corner and how dirty the air is there.
// Behind every wheel a rake, a frame of thin wires with threads on it, shows what a turning tyre does to the air.
import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from './util.js';
import { DIM } from './car.js';

// how much the air has come away at a point of the body, 0 to 1
function dirty(D, x, y, z, n) {
  const X = Math.abs(x); let k = .05; k = Math.max(k, smooth(-.15, -.75, n.z) * .95); // faces that look backwards
  k = Math.max(k, .85 * smooth(.42, .62, X) * smooth(D.f - .05, D.f - .45, z) * smooth(D.f - 2.1, D.f - 1.0, z) * smooth(.72, .42, y)); // what the front wheels throw back
  k = Math.max(k, .55 * smooth(.18, .34, X) * smooth(-.9, -1.5, z) * smooth(.62, .46, y)); k = Math.max(k, .5 * smooth(.66, .80, y) * smooth(.10, -.2, z) * smooth(-1.2, -.5, z) * smooth(.06, .16, X)); // behind the cockpit
  if (z < D.r + .1 && X > .46 && y < .8) k = Math.max(k, .8); return clamp(k, 0, 1);
}
export class Tufts {
  constructor(hi, lo, era, K) {
    const D = this.D = DIM[era], g = hi.body, p = g.attributes.position, a = g.attributes.aP, I = g.index.array, R = rng(77), T = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), q = new THREE.Vector3(), cum = [], id = []; let s = 0;
    const skip = new Set([K.rubber, K.glass, K.light, K.screen, K.metal].map(v => Math.round(v)));
    for (let i = 0; i < I.length; i += 3) { const k = Math.floor(a.getX(I[i]) + .001); if (skip.has(k)) continue; A.fromBufferAttribute(p, I[i]); B.fromBufferAttribute(p, I[i + 1]); C.fromBufferAttribute(p, I[i + 2]); const ar = N.crossVectors(B.clone().sub(A), C.clone().sub(A)).length(); if (!(ar > 1e-9) || N.y / ar < -.45) continue; s += ar; cum.push(s); id.push(i); }
    const cell = .088, H = new Map(), key = (x, y, z) => Math.floor(x / cell) * 73856093 ^ Math.floor(y / cell) * 19349663 ^ Math.floor(z / cell) * 83492791, near = (x, y, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const t of H.get(key(x + i * cell, y + j * cell, z + k * cell)) || []) if ((t[0] - x) ** 2 + (t[1] - y) ** 2 + (t[2] - z) ** 2 < cell * cell) return true; return false; };
    const ms = new THREE.Mesh(lo.body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(); rc.far = .16; ms.updateMatrixWorld();
    for (let n = 0; n < 9000 && T.length < 1250; n++) {
      const v = R() * s; let l = 0, h = cum.length - 1; while (l < h) { const m = (l + h) >> 1; cum[m] < v ? l = m + 1 : h = m; } const i = id[l]; A.fromBufferAttribute(p, I[i]); B.fromBufferAttribute(p, I[i + 1]); C.fromBufferAttribute(p, I[i + 2]); let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
      q.copy(A).addScaledVector(B.clone().sub(A), u).addScaledVector(C.clone().sub(A), w); if (Math.abs(q.x) < .21 && q.z > -.34 && q.z < .52 && q.y > .36 || q.y < .07 || near(q.x, q.y, q.z)) continue; N.crossVectors(B.sub(A), C.sub(A)).normalize(); if (N.z > .93) continue;
      rc.set(q.clone().addScaledVector(N, .022), N); if (rc.intersectObject(ms).length) continue; const t = [q.x, q.y, q.z, N.x, N.y, N.z, dirty(D, q.x, q.y, q.z, N), R(), .092]; const k = key(q.x, q.y, q.z); H.get(k)?.push(t) || H.set(k, [t]); T.push(t);
    }
    // the rakes behind the wheels
    const W = [], wx = [D.half - D.wf / 2, D.half - D.wr / 2]; this.body = T.length; [[D.f, D.wf, wx[0]], [D.r, D.wr, wx[1]]].forEach(([z, w, x]) => { for (const sd of [1, -1]) { const zz = z - D.rad - .20, x0 = x - w * .5 - .10, x1 = x + w * .5 + .16, y0 = .10, y1 = D.rad * 2 + .14, nx = 7, ny = 8; for (let j = 0; j < ny; j++) { const y = lerp(y0, y1, j / (ny - 1)); W.push(sd * x0, y, zz, sd * x1, y, zz); for (let i = 0; i < nx; i++) { const xx = lerp(x0, x1, i / (nx - 1)), c = Math.abs(xx - x) / (w * .5), e = smooth(1.45, .80, c) * smooth(D.rad * 2 + .12, D.rad * 2 - .10, y), low = smooth(.34, .12, y) * smooth(1.9, 1., c); T.push([sd * xx, y, zz, 0, 0, 0, clamp(Math.max(e, low * .9) + .06, 0, 1), R(), .125]); } } for (const e of [x0, x1]) W.push(sd * e, y0, zz, sd * e, y1, zz); } });
    const SEG = 7, P = [], Q = []; for (let i = 0; i <= SEG; i++) P.push(i / SEG, -1, 0, i / SEG, 1, 0); for (let i = 0; i < SEG; i++) { const k = i * 2; Q.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(Q); const f = (k, n) => new THREE.InstancedBufferAttribute(new Float32Array(T.flatMap(t => t.slice(k, k + n))), n); G.setAttribute('r0', f(0, 3)); G.setAttribute('nn', f(3, 3)); G.setAttribute('e', f(6, 3)); G.instanceCount = T.length;
    this.u = { uT: { value: 0 }, uK: { value: 0 }, uW: { value: 0 }, uH: { value: 800 }, uS: { value: new THREE.Vector3(0, 1, 0) }, uL: { value: 1 } };
    this.m = new THREE.Mesh(G, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute vec3 r0,nn,e; uniform float uT,uK,uW,uH; uniform vec3 uS; varying vec3 c; varying float s,l;
      vec3 at(float u){ float d=e.x, ph=e.y*6.28319; vec3 n=nn, fs=normalize(vec3(uW,0.,-1.)); bool rk=dot(n,n)<.5; vec3 up=rk?vec3(0.,1.,0.):n; vec3 t=rk?fs:fs-n*dot(fs,n); t=normalize(t+vec3(1e-5)); vec3 b=normalize(cross(up,t));
        // gravity when the car is slow; then the air takes them
        vec3 dn=rk?vec3(0.,-1.,0.):vec3(0.,-1.,0.)+n*max(0.,n.y); dn=normalize(dn+t*.05+vec3(1e-4)); float k=smoothstep(.02,.30,uK); float fq=10.+18.*uK+7.*e.y;
        float sw=sin(uT*fq+ph-u*4.)*.65+sin(uT*fq*1.73+ph*2.3-u*7.)*.45, ro=sin(uT*(2.1+e.y*2.)+ph*3.)*.9; // separated air: it turns on itself and now and then goes the wrong way
        float an=d*d*ro*2.2+sw*(.05+1.05*d)*k; vec3 dir=normalize(mix(dn,t*cos(an)+b*sin(an),k)); float lf=(.06+.55*d*(.5+.5*sin(uT*fq*.9+ph*1.7)))*k; vec3 p=r0+up*(.005+u*u*lf*e.z)+dir*u*e.z*(1.-.12*d); p+=b*sin(u*9.-uT*fq*1.2+ph)*u*.0022*(1.+9.*d)*k; return p; }
      void main(){ float u=position.x; vec4 p=modelViewMatrix*vec4(at(u),1.), q=modelViewMatrix*vec4(at(u+.08),1.); vec3 n=normalize(cross(q.xyz-p.xyz,p.xyz)+vec3(1e-6)); float w=max(.0026*(1.-.35*u),-p.z*.62/uH); p.xyz+=n*position.y*w; s=position.y; float d=e.x; vec3 a=vec3(.90,.95,.20), m=vec3(1.,.42,.04), z=vec3(.95,.05,.10); c=d<.35?mix(a,m,smoothstep(.12,.35,d)*.7):mix(m,z,smoothstep(.35,.85,d)); vec3 up=dot(nn,nn)<.5?vec3(0.,1.,0.):nn; l=.50+.62*max(0.,dot(up,uS)); if(u<.07) c=vec3(.93); gl_Position=projectionMatrix*p; }`,
      fragmentShader: 'uniform float uL; varying vec3 c; varying float s,l; void main(){ gl_FragColor=vec4(c*l*uL*(.72+.38*sqrt(max(0.,1.-s*s))),1.); }' })); this.m.frustumCulled = false; this.m.renderOrder = 3;
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); this.w = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#8d959c', transparent: true, opacity: .55 })); this.w.frustumCulled = false; this.g = new THREE.Group(); this.g.add(this.m, this.w); this.n = T.length;
  }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); this.w.geometry.dispose(); this.w.material.dispose(); }
}
// the pressure on the four tyres: a skin just outside the rubber. High where the tread meets the air and in the wedge before the ground, low over the top and along the shoulders
export function tyreSkin(era, ramp) {
  const D = DIM[era], G = new THREE.Group(), M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec3 p,n; void main(){ p=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float uK; varying vec3 p,n; ${ramp}
    void main(){ float r=length(p.yz), a=atan(p.y,p.z), tr=smoothstep(.35,.9,abs(normalize(vec2(length(n.yz),n.x)).x)); // a: 0 towards the front, up positive
      float st=exp(-pow((a-.02)/.50,2.)), wd=exp(-pow((a+1.18)/.20,2.))*1.15, top=exp(-pow((a-1.45)/.62,2.)), back=smoothstep(1.9,2.6,abs(a)); float cp=.95*st+wd-1.05*top-.30*back; float sd=-.75*exp(-pow((a-.1)/.9,2.))*smoothstep(${(D.rad * .62).toFixed(3)},${(D.rad * .98).toFixed(3)},r)-.18; cp=mix(sd,cp,tr); float q=.5+.5*clamp(cp,-1.,1.); gl_FragColor=vec4(ramp(q)*.85,uK*(.30+.62*min(1.,abs(cp)*1.3))); }` }); G.M = M;
  for (const [z, w] of [[D.f, D.wf], [D.r, D.wr]]) { const r = D.rad + .004, h = w / 2, g = new THREE.LatheGeometry([[D.rim + .01, -h * .99], [r * .84, -h * 1.01], [r - .012, -h * .93], [r, -h * .72], [r, h * .72], [r - .012, h * .93], [r * .84, h * 1.01], [D.rim + .01, h * .99]].map(p => new THREE.Vector2(...p)), 72).rotateZ(-Math.PI / 2); for (const s of [1, -1]) { const m = new THREE.Mesh(g, M); m.position.set(s * (D.half - w / 2), D.rad, z); m.renderOrder = 5; G.add(m); } }
  return G;
}
