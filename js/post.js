// Image pipeline: the scene is rendered in linear light with antialiasing, the brightest parts bleed a little as in a real
// lens (bloom), then one tone curve, a light vignette and a trace of film grain.
import * as THREE from 'three';
import { TONE, NOISE } from './shaders.js';

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(R, q) {
    this.R = R; this.q = q; R.toneMapping = THREE.NoToneMapping; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri);
    const M = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
    this.down = M(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); vec3 s=texture2D(t,v+o*px*1.0).rgb; if(!(s.r+s.g+s.b<1e5)) s=vec3(0.); if(first>.5){ s=min(s,vec3(24.)); float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.85,2.2,l); } float k=1./(1.+max(s.r,max(s.g,s.b))*first); c+=s*k; w+=k; } gl_FragColor=vec4(c/w,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = M(`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v).rgb*4.; c+=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*2.; c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/16.*.92,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.fin = M(`varying vec2 v; uniform sampler2D t,b; uniform float bk,vg,gr,time,ln,lt,asp; ${NOISE} ${TONE}
      // drops on the glass of the camera: each bends the image behind it, stays a while and runs down
      vec3 drops(vec2 q, float n, float sp){ vec2 g=vec2(q.x*asp,q.y)*n; float col=floor(g.x); g.y+=h21(vec2(col,3.))*7.+lt*sp*(.3+h21(vec2(col,9.))); vec2 id=floor(g), f=fract(g)-.5; float h=h21(id+n), ph=fract(h*7.+lt*.11*(.6+h)); if(h>.30*ln+.04) return vec3(0.); vec2 o=(vec2(h21(id+5.),h21(id+8.))-.5)*.5; vec2 d=(f-o)*vec2(1.,.82); float r=(.10+.20*h21(id+2.))*smoothstep(0.,.12,ph)*(1.-smoothstep(.75,1.,ph)), l=length(d); return vec3(d/max(r,.01),1.-smoothstep(r*.86,r,l)); }
      void main(){ vec2 uv=v; float sh=0.; if(ln>.01){ vec3 a=drops(v,7.,.05), b2=drops(v+.37,13.,.02); vec3 dr=a.z>0.?a:b2; float e=dot(dr.xy,dr.xy); uv-=dr.xy*dr.z*(.020+.045*e)*vec2(1.,1.6); sh=dr.z*smoothstep(.45,1.,e); } vec3 c=texture2D(t,uv).rgb; if(!(c.r+c.g+c.b<1e5)){ c=texture2D(t,uv+vec2(.003,.004)).rgb; if(!(c.r+c.g+c.b<1e5)) c=vec3(.02); } c*=1.-.38*sh; if(bk>0.) c+=texture2D(b,uv).rgb*bk; vec2 q=v-.5; c*=1.-vg*smoothstep(.12,.62,dot(q,q)*1.25); c=toneC(c); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(vec3(.0031308),c)); float g=h21(gl_FragCoord.xy+fract(time)*61.)-.5; c+=g*(gr*(.35+c*(1.-c)*2.6)+.004); gl_FragColor=vec4(c,1.); }`, { t: { value: null }, b: { value: null }, bk: { value: q.bloom ? .34 : 0 }, vg: { value: .2 }, gr: { value: q.grain || 0 }, time: { value: 0 }, ln: { value: 0 }, lt: { value: 0 }, asp: { value: 1.7 } });
    this.mips = [];
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.free(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.q.msaa, depthBuffer: true }); let a = w, b = h;
    if (this.q.bloom) for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); if (Math.min(a, b) < 12) break; }
  }
  pass(m, to) { this.tri.material = m; this.R.setRenderTarget(to); this.R.render(this.scene, this.cam); }
  lens(k, dt) { const u = this.fin.uniforms; u.ln.value += (k - u.ln.value) * .1; u.lt.value += dt; }
  render(scene, cam, dt) {
    const R = this.R, d = R.getDrawingBufferSize(this.tmp ||= new THREE.Vector2()); this.size(d.x, d.y); R.setRenderTarget(this.rt); R.autoClear = true; R.render(scene, cam); const M = this.mips; R.shadowMap.autoUpdate = false;
    if (M.length) { let s = this.rt.texture, w = this.w, h = this.h; R.autoClear = false; M.forEach((m, i) => { this.down.uniforms.t.value = s; this.down.uniforms.px.value.set(1 / w, 1 / h); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, m); s = m.texture; w = m.width; h = m.height; }); for (let i = M.length - 1; i > 0; i--) { this.up.uniforms.t.value = M[i].texture; this.up.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.pass(this.up, M[i - 1]); } this.fin.uniforms.b.value = M[0].texture; }
    this.fin.uniforms.t.value = this.rt.texture; this.fin.uniforms.time.value += dt; this.fin.uniforms.asp.value = this.w / this.h; R.autoClear = true; this.pass(this.fin, null); R.shadowMap.autoUpdate = true;
  }
  free() { this.rt?.dispose(); this.mips.forEach(m => m.dispose()); this.mips = []; }
  dispose() { this.free(); for (const m of [this.down, this.up, this.fin]) m.dispose(); this.tri.geometry.dispose(); }
}
