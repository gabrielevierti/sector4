// The ordinary cars parked along the streets: a small hatchback, a saloon and an SUV. One skin, curved both ways, for each; windows, pillars, doors, lamps, grille, wheel
// arches and spokes are drawn by the shader in the car's own metres, so that their edges stay clean from any distance and the far version can be very light.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
// z from the tail to the nose, height, half width of the roof, half width of the body, height of the waist
const S = [
  [[-2.06, .66, .60, .73, .60], [-1.99, .99, .62, .82, .90], [-1.70, 1.25, .60, .87, .93], [-1.10, 1.45, .57, .89, .93], [-.30, 1.50, .585, .90, .92], [.42, 1.385, .585, .90, .91], [1.10, .97, .72, .89, .90], [1.72, .84, .70, .86, .80], [2.02, .64, .58, .75, .60]],
  [[-2.34, .70, .64, .75, .64], [-2.27, .99, .67, .84, .92], [-1.62, 1.05, .70, .89, .95], [-.98, 1.37, .57, .90, .94], [-.15, 1.44, .59, .91, .93], [.52, 1.32, .59, .91, .92], [1.22, .96, .74, .90, .90], [1.95, .82, .72, .86, .78], [2.30, .62, .60, .75, .58]],
  [[-2.24, .78, .72, .81, .72], [-2.19, 1.34, .69, .90, 1.05], [-1.96, 1.60, .67, .93, 1.07], [-1.10, 1.70, .67, .94, 1.07], [-.15, 1.71, .69, .94, 1.06], [.52, 1.57, .67, .94, 1.05], [1.14, 1.13, .79, .93, 1.02], [1.92, 1.00, .78, .90, .94], [2.24, .74, .68, .81, .70]]];
// windscreen top and bottom, rear glass top and bottom, side glass at the back (waist, roof), pillar between the doors, pillar behind them, height of the lamps before and behind, radius of the wheel
const T = [[.44, 1.09, -1.22, -1.93, -1.52, -1.16, -.34, -9, .67, .83, .325], [.54, 1.21, -1.02, -1.60, -1.34, -.96, -.22, -1.12, .66, .83, .33], [.54, 1.13, -2.00, -2.18, -1.93, -1.82, -.20, -1.16, .84, 1.00, .365]];
const spl = (g, t) => { const i = clamp(Math.floor(t), 0, g.length - 2), u = t - i, q = j => g[clamp(j, 0, g.length - 1)], a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); return b.map((v, k) => v + .5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + u * (3 * (v - c[k]) + d[k] - a[k])))); };
export function auto(k, fine) {
  const P = [], K = [], I = [], U = fine ? Array.from({ length: 19 }, (_, i) => i / 2) : [0, 1, 2, 3.2, 4, 5, 6, 6.7, 7.6, 9], n = fine ? 30 : 14, M = U.length * 2 - 1, V = (x, y, z, m, a = 0, b = 0) => { P.push(x, y, z); K.push(m, a, b); return P.length / 3 - 1; };
  const half = ([z, h, wt, wb, bl]) => { const b = Math.min(bl, h - .02), r = [[wb * .85, .20], [wb * .97, .27], [wb, .46], [wb * 1.002, lerp(.46, b, .62)], [wb * .965, b], [lerp(wb * .965, wt, .52) + .012, lerp(b, h, .52)], [wt, h - .05], [wt * .91, h - .008], [wt * .5, h + .018], [0, h + .026]]; return U.map(u => [...spl(r, u), z, u / 9]); };
  const A = []; for (let i = 0; i <= n; i++) A.push(half(spl(S[k], i / n * 8))); const end = (q, s, dz) => q.map(([x, y, z, m]) => [x * s, .47 + (y - .47) * s, z + dz, m]); A.unshift(end(A[0], .74, -.070), end(A[0], .92, -.040)); A.push(end(A[A.length - 1], .92, .040), end(A[A.length - 1], .74, .070));
  for (const r of A) { for (const [x, y, z, m] of r) V(x, y, z, m); for (const [x, y, z, m] of r.slice(0, -1).reverse()) V(-x, y, z, m); }
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + 1, c = a + M, d = c + 1; I.push(a, b, c, b, d, c); } for (const [o, f] of [[0, 1], [(A.length - 1) * M, 0]]) for (let j = 1; j < M - 1; j++) f ? I.push(o, o + j + 1, o + j) : I.push(o, o + j, o + j + 1);
  const put = (g, m, uv) => { const z = P.length / 3, p = g.attributes.position; for (let i = 0; i < p.count; i++) V(p.getX(i), p.getY(i), p.getZ(i), m, uv ? g.attributes.uv.getX(i) * 2 - 1 : 0, uv ? g.attributes.uv.getY(i) * 2 - 1 : 0); for (const v of g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i)) I.push(v + z); }, zf = S[k][8][0], zr = S[k][0][0], R = T[k][10], w = S[k][4][3];
  for (const z of [zr + .80, zf - .84]) for (const x of [-1, 1]) { const q = new THREE.LatheGeometry([[R * .68, .10], [R * .74, .112], [R * .93, .105], [R, .075], [R, -.10]].map(p => new THREE.Vector2(...p)), fine ? 22 : 12).rotateZ(-Math.PI / 2 * x).translate(x * (w - .096), R, z); put(q, -1); put(new THREE.CircleGeometry(R * .70, fine ? 22 : 12).rotateY(x * Math.PI / 2).translate(x * (w - .012), R, z), -2, true); }
  const my = [.97, .95, 1.14][k], mz = T[k][1] - .30; for (const x of [-1, 1]) { put(new THREE.SphereGeometry(1, fine ? 14 : 7, fine ? 8 : 5).scale(.105, .066, .070).translate(x * (w + .085), my, mz), 2); put(new THREE.BoxGeometry(.10, .02, .04).translate(x * (w + .0), my - .035, mz), -1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function autoMaterial(k) {
  const m = new THREE.MeshStandardMaterial({ roughness: .26, metalness: .12, side: THREE.DoubleSide }), t = T[k], f = v => v.toFixed(3), zf = S[k][8][0], zr = S[k][0][0]; m.customProgramCacheKey = () => 'auto' + k;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 k; varying vec3 vK, vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=k; vC=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vK, vC; float aR=.26, aM=.12; float bx(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 c=diffuseColor.rgb, p=vC; float ax=abs(p.x), m=vK.x*9., px=length(fwidth(p))*.7+.0006;
        #define ON(d) (1.-smoothstep(-px,px,d))
        if(vK.x<-1.5){ float r=length(vK.yz), a=atan(vK.z,vK.y), w=fwidth(r)+.02, q=abs(fract(a/6.28319*5.)-.5)*6.28319/5.; float sp=1.-smoothstep(-.03,.03,abs(abs(q)-.12*(1.2-r)-.10)*r-.075); float al=max(max(sp*step(r,.95),smoothstep(.86-w,.86,r)),1.-smoothstep(.20,.20+w,r)); al*=1.-smoothstep(.985,1.,r); c=mix(vec3(.010),vec3(.36,.37,.385),al); aR=mix(.9,.34,al); aM=.5*al; }
        else if(vK.x<-.5){ c=vec3(.016); aR=.88; aM=0.; }
        else if(vK.x<1.5){
          float u=clamp((m-4.)*.5,0.,1.), z1=mix(${f(t[1] - .13)},${f(t[0] - .05)},u), z2=mix(${f(t[4])},${f(t[5])},u), hh=.40;
          // glass all around: sides, windscreen, back; black pillars between them, a thin frame
          float sd=bx(vec2(p.z-(z1+z2)*.5,(u-.5)*hh),vec2((z1-z2)*.5-.02,hh*.5-.030),.045); float side=ON(sd)*step(3.9,m)*step(m,6.2), fr=ON(sd-.016)*step(3.9,m)*step(m,6.2);
          float top=smoothstep(6.45,6.55,m), ws=top*ON(abs(p.z-(${f((t[0] + t[1]) / 2)}))-${f((t[1] - t[0]) / 2 - .03)}), rs=top*ON(abs(p.z-(${f((t[2] + t[3]) / 2)}))-${f((t[2] - t[3]) / 2 - .05)});
          float pil=max(ON(abs(p.z-(${f(t[6])}))-.045),ON(abs(p.z-(${f(t[7])}))-.030)), gl=max(side*(1.-pil),max(ws,rs)); c=mix(c,vec3(.012),max(fr,side)); aR=mix(aR,.45,max(fr,side)); c=mix(c,vec3(.016,.020,.023),gl); aR=mix(aR,.045,gl); aM=mix(aM,0.,gl);
          // doors, handles, the fold along the side
          float low=smoothstep(.9,1.1,m)*(1.-smoothstep(3.9,4.05,m))*step(.5,ax); float se=max(max(ON(abs(p.z-(${f(t[1] - .36)}))-.0035),ON(abs(p.z-(${f(t[6])}))-.0035)),ON(abs(p.z-(${f(t[4] + .18)}))-.0035))*low; float fade=.007/(.007+px*.5); c*=1.-.75*se*fade;
          float ha=0.; ha=max(ON(bx(vec2(p.z-(${f(t[6] + .20)}),m-3.55),vec2(.085,.085),.05)),ON(bx(vec2(p.z-(${f(t[4] + .36)}),m-3.55),vec2(.085,.085),.05)))*low; c=mix(c,c*.55+.02,ha*.8); c*=1.-.10*smoothstep(.06,0.,abs(m-2.35))*low;
          // below: sills and bumpers in black plastic, arches
          float sill=ON(p.y-${k === 2 ? '.36' : '.275'}-.05*step(${f(zf - .25)},p.z)); c=mix(c,vec3(.018),sill); aR=mix(aR,.75,sill);
          float w1=length(p.zy-vec2(${f(zr + .80)},${f(t[10])})), w2=length(p.zy-vec2(${f(zf - .84)},${f(t[10])})), wa=min(w1,w2)-${f(t[10] + .045)}; float ar=ON(wa)*step(m,3.9); ${k === 2 ? 'float tr=ON(wa-.055)*step(m,3.9); c=mix(c,vec3(.018),tr); aR=mix(aR,.8,tr);' : ''} c=mix(c,vec3(.004),ar); aR=mix(aR,1.,ar); aM*=1.-ar;
          // the face: grille, lamps with a dark housing and a bright line, plate. The tail: red lamps, plate
          if(p.z>${f(zf - .34)}){ vec2 q=vec2(ax-.53,p.y-${f(t[8])}-.10*(ax-.5)); float l=bx(q,vec2(.185,.058),.05), e=ON(l); c=mix(c,vec3(.05,.053,.058),e); aR=mix(aR,.05,e); float li=max(ON(length(q-vec2(-.05,0.))-.040),ON(length(q-vec2(.06,.0))-.038)); c=mix(c,vec3(.62,.66,.70),li*.8); c=mix(c,vec3(.85),ON(bx(q-vec2(0.,-.044),vec2(.15,.007),.006)));
            if(p.z>${f(zf - .10)}){ float g=ON(bx(vec2(p.x,p.y-.40),vec2(.52,.085),.05)), g2=ON(bx(vec2(p.x,p.y-${f(t[8] - .02)}),vec2(.27,.040),.03)); g=max(g,g2); float bar=smoothstep(.3,.5,abs(fract(p.y*38.)-.5))*(1.-smoothstep(.2,.7,fwidth(p.y*38.))); c=mix(c,vec3(.010+.03*bar),g); aR=mix(aR,.5,g); float pl=ON(bx(vec2(p.x,p.y-.43),vec2(.255,.055),.01)); c=mix(c,vec3(.72),pl); c=mix(c,vec3(.03),pl*step(.45,fract(p.x*21.))*step(abs(p.y-.43),.026)*step(abs(p.x),.20)*(1.-smoothstep(.1,.4,fwidth(p.x*21.)))); } }
          if(p.z<${f(zr + .30)}){ vec2 q=vec2(ax-.60,p.y-${f(t[9])}); float l=bx(q,vec2(.20,.070),.045), e=ON(l); c=mix(c,vec3(.24,.008,.008),e); aR=mix(aR,.08,e); c=mix(c,vec3(.50,.03,.02),ON(abs(bx(q,vec2(.15,.040),.03))-.008)); c=mix(c,vec3(.45),ON(bx(q-vec2(-.06,0.),vec2(.035,.018),.01))*.8); if(p.z<${f(zr + .08)}){ float pl=ON(bx(vec2(p.x,p.y-.56),vec2(.255,.055),.01)); c=mix(c,vec3(.72),pl); } }
          c*=mix(.55,1.,smoothstep(.20,.62,p.y)); }
        diffuseColor.rgb=c; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=aR;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=aM;'); }; return m;
}
