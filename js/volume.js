// The disturbed air as one body: a volume that starts behind the front wheels, runs along the car, closes behind it and is carried away for the length of three cars.
// For each pixel the shader walks through it and adds up how much energy the air has lost there. No cuts, no planes: from any side it is the same thing.
// The shape is a drawing from the rules of a simple flow (tyres, bodywork, diffuser, wing tips), not a CFD simulation.
import * as THREE from 'three';
import { clamp, rng, smooth } from './util.js';
import { DIM } from './car.js';

const X = 3.1, Y = 2.7, Z0 = 2.2, Z1 = -17.5;
let NT = null; // soft noise, 32 cells a side, that repeats: two channels to push the air sideways, one for its texture
function noise() { if (NT) return NT; const n = 32, a = new Uint8Array(n ** 3 * 4), R = rng(5); for (let i = 0; i < a.length; i++) a[i] = R() * 255; NT = new THREE.Data3DTexture(a, n, n, n); NT.minFilter = NT.magFilter = THREE.LinearFilter; NT.wrapS = NT.wrapT = NT.wrapR = THREE.RepeatWrapping; NT.needsUpdate = true; return NT; }

export class Volume {
  constructor(view, era, ramp) {
    const D = DIM[era], f = v => v.toFixed(3), cf = D.half - D.wf / 2, cr = D.half - D.wr / 2, up = era === 2022 ? 1.15 : .8; this.v = view;
    this.u = { uT: { value: 0 }, uK: { value: 0 }, uB: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, tN: { value: noise() }, tD: { value: null } };
    this.M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, defines: { N: { low: 22, mid: 28, high: 34 }[view.qn] || 28 }, vertexShader: 'varying vec3 p; varying vec4 c; void main(){ p=position; c=gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `precision highp sampler3D; uniform sampler3D tN; uniform sampler2D tD; uniform float uT,uK; uniform vec2 uB; uniform vec3 uC,uF; varying vec3 p; varying vec4 c; ${ramp}
      float sq(float a){ return a*a; }
      // one tyre: a trail as tall as the wheel that widens, and the jet squeezed out along the ground
      float tyre(vec3 q,float z,float cx,float w,float k){ float s=z-q.z; if(s<0.) return 0.; float b=smoothstep(0.,.30,s), x=abs(q.x)-cx-.05*min(s,2.5); float l=.95*exp(-pow(abs(x)/(w*(.56+.11*min(s,4.))),2.6)-pow(abs(q.y-${f(D.rad * .98)}-.015*s)/(${f(D.rad)}*(1.+.03*s)),3.)); l+=.55*exp(-sq((x-.24)/(.15+.03*s))-sq((q.y-.07)/(.12+.02*s))); return l*b*exp(-s*k); }
      float air(vec3 q){
        float s=max(0.,-2.1-q.z); q.x-=uB.x*sq(q.z+1.)*step(q.z,-1.); q.y-=uB.y*q.z*step(q.z,-1.); // it lies along the road the car has just covered
        vec3 w=texture(tN,vec3(q.xy*.055,q.z*.024+uT*.16)).rgb-.5; q.xy+=w.xy*(.10+.085*min(s,9.)); q.y=max(q.y,.0);
        float l=.62*tyre(q,${f(D.f - D.rad * .72)},${f(cf)},${f(D.wf)},.30)+tyre(q,${f(D.r - D.rad * .72)},${f(cr)},${f(D.wr)},.085);
        if(q.z<-1.9){ float g=1.+.10*s, b=smoothstep(0.,.9,s), r=${f(.085 * up)}*s*exp(-s*.10), y=q.y-.50-r; l+=.80*b*exp(-pow(abs(q.x)/(.60*g),2.4)-pow(abs(y)/(.40*g),2.4))*exp(-s*.065); // body and diffuser
          float t=smoothstep(.1,.7,s); vec2 a=vec2(abs(q.x)-.46+.012*s,q.y-.90-r*.9); l+=.85*t*exp(-dot(a,a)/(.018*g*g))*exp(-s*.075); } // the two tips of the wing
        return l; }
      void main(){
        vec3 d=normalize(p-uC), i=1./(d+vec3(1e-6)), a=(vec3(-${f(X)},0.,${f(Z1)})-uC)*i, b=(vec3(${f(X)},${f(Y)},${f(Z0)})-uC)*i, lo=min(a,b), hi=max(a,b); float t0=max(max(lo.x,lo.y),max(lo.z,.25)), t1=min(hi.x,min(hi.y,hi.z));
        t1=min(t1,texture2D(tD,c.xy/c.w*.5+.5).r/max(.05,dot(d,uF))); if(t1<=t0) discard;
        float h=(t1-t0)/float(N), t=t0+h*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), A=0.; vec3 C=vec3(0.);
        for(int n=0;n<N;n++){ vec3 q=uC+d*t; float l=air(q); if(l>.05){ float fl=texture(tN,vec3(q.xy*.16,q.z*.030+uT*.34)).b; l*=.80+.40*fl; float e=smoothstep(.10,.34,l)*smoothstep(${f(Z1)},${f(Z1 + 9.5)},q.z); float k=(1.-exp(-h*e*(.55+1.9*l)))*(1.-A); C+=ramp(l*.98)*(.72+.34*smoothstep(0.,1.1,q.y))*k; A+=k; if(A>.97) break; } t+=h; }
        if(A<.004) discard; gl_FragColor=vec4(C/A,A*uK); }` });
    this.m = new THREE.Mesh(new THREE.BoxGeometry(X * 2, Y, Z0 - Z1).translate(0, Y / 2, (Z0 + Z1) / 2), this.M); this.m.frustumCulled = false; this.m.renderOrder = 5;
    // the cars drawn apart, only as distance: the walk stops where it meets one
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.u.tD.value = this.rt.texture; this.S = new THREE.Scene(); this.S.matrixWorldAutoUpdate = true;
    const dm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 e=modelViewMatrix*vec4(position,1.); z=-e.z; gl_Position=projectionMatrix*e; }', fragmentShader: 'varying float z; void main(){ gl_FragColor=vec4(z,0.,0.,1.); }' }), W = [[D.f, D.wf, cf], [D.r, D.wr, cr]];
    this.C = [0, 1, 2, 3].map(k => { const o = new THREE.Group(); o.add(new THREE.Mesh(k ? view.gc.lo.body : view.gc.hi.body, dm)); for (const [z, w, x] of W) for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(D.rad, D.rad, w, k ? 20 : 48).rotateZ(Math.PI / 2), dm); m.position.set(s * x, D.rad, z); o.add(m); } this.S.add(o); return o; });
  }
  frame(F, k, ph) {
    const V = this.v, u = this.u, o = F.o, P = V.path, q = this.q ||= new THREE.Quaternion(), a = this.a ||= new THREE.Vector3(), e = this.e ||= {}; u.uT.value = ph;  q.copy(o.quaternion).invert(); u.uC.value.copy(V.cam.position).sub(o.position).applyQuaternion(q); V.cam.getWorldDirection(u.uF.value).applyQuaternion(q);
    P.at(F.s - 12, V.Y[F.d.i], e); a.set(e.e, e.u, -e.n).sub(o.position).applyQuaternion(q); u.uB.value.set(clamp(a.x / 121, -.011, .011), clamp(a.y / a.z, -.08, .08) || 0);
    const c = u.uC.value; u.uK.value = k * (1 - .66 * smooth(-4, -9, c.z) * smooth(4, 1.2, Math.abs(c.x))); // seen from behind it is deep: lighter, so that the car stays in sight
    const inn = Math.abs(c.x) < X + .2 && c.y < Y + .2 && c.y > -.2 && c.z < Z0 + .2 && c.z > Z1 - .2, sd = inn ? THREE.BackSide : THREE.FrontSide; if (this.M.side !== sd) { this.M.side = sd; this.M.depthTest = !inn; this.M.needsUpdate = true; }
    const L = V.cars3.filter(x => x !== F && x.vis && x.o.position.distanceToSquared(o.position) < 900).sort((x, y) => x.dist - y.dist); this.C.forEach((m, i) => { const x = i ? L[i - 1] : F; m.visible = !!x; if (x) { m.position.copy(x.o.position); m.quaternion.copy(x.o.quaternion); } });
    const R = V.R, w = Math.max(2, R.domElement.width), h = Math.max(2, R.domElement.height); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h); const t0 = R.getRenderTarget(), cc = R.getClearColor(this.cc ||= new THREE.Color()).clone(), ca = R.getClearAlpha(), ac = R.autoClear; R.autoClear = true; R.setClearColor(this.far ||= new THREE.Color().setRGB(9000, 0, 0, THREE.LinearSRGBColorSpace), 1); R.setRenderTarget(this.rt); R.render(this.S, V.cam); R.setRenderTarget(t0); R.setClearColor(cc, ca); R.autoClear = ac;
  }
}
