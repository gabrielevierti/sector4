// Clouds with a body. A layer of air a kilometre thick is crossed by rays: at each step a block of noise says how much water there is, and from there more
// rays go to the sun to see how much light arrives. The result is a picture of the whole sky, made again a few rows at a time (clouds are slow), so the
// price of a frame is small on any machine. The same water, seen from the sun, gives the shadows that travel over the land.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { farU } from './shaders.js';

export const CSW = 9000; // metres of land in the picture of the shadows
// the block of noise: R, billows (several sizes of round cells over a soft field), G, finer cells that eat the edges. It repeats in every direction
let BLOCK = null;
function block() {
  if (BLOCK) return BLOCK; const N = 48, D = new Uint8Array(N * N * N * 2); let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const cells = n => { const P = new Float32Array(n * n * n * 3); for (let i = 0; i < P.length; i++) P[i] = R(); return (x, y, z) => { x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const i = ((X + a + n) % n + n * ((Y + b + n) % n) + n * n * ((Z + c + n) % n)) * 3, dx = X + a + P[i] - x, dy = Y + b + P[i + 1] - y, dz = Z + c + P[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const soft = n => { const V = new Float32Array(n * n * n); for (let i = 0; i < V.length; i++) V[i] = R(); return (x, y, z) => { x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), g = (a, b, c) => V[(X + a) % n + n * ((Y + b) % n) + n * n * ((Z + c) % n)]; return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v), lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v), w); }; };
  const s1 = soft(4), s2 = soft(9), c1 = cells(4), c2 = cells(8), c3 = cells(14); for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) { const a = x / N, b = y / N, c = z / N, p = s1(a, b, c) * .65 + s2(a, b, c) * .35, w1 = c1(a, b, c), w2 = c2(a, b, c), w3 = c3(a, b, c), w = w1 * .62 + w2 * .26 + w3 * .12; D[o] = 255 * clamp(p * .42 + w * .72 - .06, 0, 1); D[o + 1] = 255 * clamp(w2 * .55 + w3 * .45, 0, 1); }
  const t = new THREE.Data3DTexture(D, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; t.shared = true; return (BLOCK = t);
}
const FIELD = `precision highp sampler3D; uniform sampler3D nz; uniform float cov,wet; uniform vec2 dr; const float H0=1150., H1=2650.;
  float dens(vec3 p, float fine){ float h=(p.y-H0)/(H1-H0); if(h<=0.||h>=1.) return 0.; vec2 q=p.xz+dr; float big=texture(nz,vec3(q.x,900.,q.y)/21000.).r; float c=clamp(cov*1.04+(big-.5)*mix(1.5,.35,cov),0.,1.); float low=smoothstep(0.,.07,h), top=mix(1.-smoothstep(.10,.55+.45*c,h),1.-smoothstep(.55,.95,h),smoothstep(.6,1.,cov)); float n=texture(nz,vec3(q.x,p.y*1.35,q.y)/5200.).r; float d=n*low*top-(1.-c)*.92+.02; if(d<=0.) return 0.; if(fine>.5){ vec3 e=vec3(q.x,p.y,q.y)/1250.; d-=(1.-texture(nz,e).g)*.20*(1.-h*.5)*mix(1.,.5,cov); } return clamp(d*2.6,0.,1.); }`;
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
/** where a direction of the sky is in the picture */
export const CLOUDUV = 'vec2 cloudUV(vec3 d){ return d.xz/(1.+max(d.y,0.))*.5+.5; } vec4 cloudT(sampler2D t, vec2 q){ vec2 e=.8/vec2(textureSize(t,0)); return (texture2D(t,q+e*vec2(.4,1.))+texture2D(t,q+e*vec2(-1.,.4))+texture2D(t,q+e*vec2(-.4,-1.))+texture2D(t,q+e*vec2(1.,-.4)))*.19+texture2D(t,q)*.24; }';

export class Clouds {
  // o: n side of the picture, st steps of a ray, li steps towards the sun, fr frames for a new sky
  constructor(sky, o) {
    this.o = o; const v = x => ({ value: x }), M = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL1 && undefined }), rt = (n, t) => new THREE.WebGLRenderTarget(n, n, { type: t || THREE.HalfFloatType, depthBuffer: false }); this.R = [rt(o.n), rt(o.n), rt(o.n)]; this.S = rt(256, THREE.UnsignedByteType);
    this.u = { nz: v(block()), cov: v(.3), wet: v(0), dr: v(new THREE.Vector2()), sd: sky.rSd, sc: sky.rSc, ze: sky.rZe, ho: sky.rHo, gl2: sky.rGl, ni: sky.rNi };
    this.m = M(`varying vec2 v; ${FIELD} uniform vec3 sd,sc,ze,ho,gl2; uniform float ni; float hash(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec2 q=v*2.-1.; float r2=dot(q,q); if(r2>1.03){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec3 d=normalize(vec3(2.*q.x,1.-r2,2.*q.y)); d.y=max(d.y,.004); d=normalize(d);
        const float E=1.1e6; float a=E*d.y, t0=sqrt(a*a+2.*E*H0+H0*H0)-a, t1=sqrt(a*a+2.*E*H1+H1*H1)-a; t1=min(t1,t0+14000.); float far=exp(-t0/30000.); if(far<.02){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        float st=(t1-t0)/float(${o.st}), t=t0+st*hash(gl_FragCoord.xy), T=1.; vec3 L=vec3(0.); vec3 s=normalize(vec3(sd.x,max(sd.y,.05),sd.z)); float m=dot(d,s), ph=mix(.75/(12.566*pow(max(1.25-1.*m,1e-3),1.5))*6.,.35/(12.566*pow(max(1.16+.8*m,1e-3),1.5))*6.,.35)+.10;
        for(int i=0;i<${o.st};i++){ vec3 p=d*t; p.y=sqrt((E+d.y*t)*(E+d.y*t)+t*t*(1.-d.y*d.y))-E; float n=dens(p,1.); if(n>.004){ float od=0., g=70.; vec3 z=p; for(int k=0;k<${o.li};k++){ z+=s*g; od+=dens(z,k<2?1.:0.)*g; g*=1.75; } float x=n*.0105*mix(1.,1.7,wet), be=exp(-od*.0068)*.72+exp(-od*.0016)*.28, pw=1.-.55*exp(-n*9.); float h=(p.y-H0)/(H1-H0); vec3 li=sc*be*ph*pw*(1.-ni)*1.05+(ze*1.25+ho*.42)*mix(.38,1.,h)*mix(1.,.55,cov*cov)+gl2*.22*(1.-h); li*=mix(1.,.58,wet); float dT=exp(-x*st); L+=T*li*(1.-dT); T*=dT; if(T<.012) break; } t+=st; }
        L*=far; T=mix(1.,T,far); gl_FragColor=vec4(L,T); }`, this.u);
    this.ms = M(`varying vec2 v; ${FIELD} uniform vec3 sd; void main(){ vec2 g=(v-.5)*${CSW}.; vec3 s=normalize(vec3(sd.x,max(sd.y,.18),sd.z)); float o=0.; for(int i=0;i<10;i++){ float h=mix(H0,H1,(float(i)+.5)/10.); o+=dens(vec3(g.x,h,g.y)+vec3(s.xz/s.y*h,0.).xzy*vec3(1.,0.,1.),0.); } gl_FragColor=vec4(vec3(exp(-o*.62)),1.); }`, this.u);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.row = 0; this.k = 0; this.a = 0; this.b = 1; this.c = 2; this.sky = sky;
  }
  draw(R, m, rt, y0, y1) { const old = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; this.tri.material = m; rt.scissorTest = true; rt.scissor.set(0, y0, rt.width, y1 - y0); R.setRenderTarget(rt); R.render(this.sc, this.cam); R.setRenderTarget(old); R.autoClear = ac; }
  // s: how the weather is. t: seconds that pass, for the wind
  set(cov, wet, t, wx, wz) { const u = this.u, lt = u.sc.value, k = lt.r + lt.g + lt.b + u.ni.value * 6; if (this.ok && Math.abs(k - this.lk) > 1.2) this.ok = false; /* a jump in the race: another light */ if (!this.ok || this.row === 0) this.lk = k; this.next = { cov: clamp(cov, .04, 1), wet, x: t * (9 + wx * 2.2), z: t * (4 + wz * 2.2) }; if (this.ok && Math.hypot(this.next.x - u.dr.value.x, this.next.z - u.dr.value.y) > 900 || Math.abs(u.cov.value - this.next.cov) > .3) this.ok = false; }
  apply() { const n = this.next, u = this.u; if (!n) return; u.cov.value = n.cov; u.wet.value = n.wet; u.dr.value.set(n.x, n.z); }
  frame(R) {
    if (!this.next) return; const N = this.o.n, sk = this.sky; if (!this.ok) { this.apply(); this.draw(R, this.m, this.R[this.a], 0, N); this.draw(R, this.m, this.R[this.b], 0, N); this.draw(R, this.ms, this.S, 0, 256); this.ok = true; this.row = 0; this.k = 0; this.apply(); }
    const h = Math.ceil(N / this.o.fr); if (this.row === 0) this.apply(); this.draw(R, this.m, this.R[this.c], this.row, Math.min(N, this.row + h)); this.row += h; this.k = Math.min(1, this.row / N); sk.tCa.value = this.R[this.a].texture; sk.tCb.value = this.R[this.b].texture; sk.uCk.value = this.k; if (this.row >= N) { this.row = 0; [this.a, this.b, this.c] = [this.b, this.c, this.a]; this.draw(R, this.ms, this.S, 0, 256); sk.tCa.value = this.R[this.a].texture; sk.tCb.value = this.R[this.b].texture; sk.uCk.value = 0; }
    farU.tCs.value = this.S.texture;
  }
  dispose() { farU.tCs.value = null; farU.uCs.value.w = 0; for (const r of [...this.R, this.S]) r.dispose(); this.m.dispose(); this.ms.dispose(); this.tri.geometry.dispose(); }
}
