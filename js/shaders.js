// GLSL shared by the whole scene: noise, tone curve, ground colour.
// Everything is rendered in linear light and goes through one tone curve in post.js. "Flat" colours (map, labels, lines)
// are written through the inverse of that curve, so they reach the screen exactly as designed.
import * as THREE from 'three';

export const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
export const TONE = `vec3 toneC(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 flatC(vec3 y){ y=clamp(y,0.,.98); return (.03-.59*y-sqrt(max(-1.0127*y*y+1.3702*y+.0009,0.)))/(4.86*y-5.02); }`;
export const glc = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`; };
export const BG = '#17181a', RIM = '#5d6268';

// ground colour at a point, fading into the horizon; and the same fade for what stands on it
export const FLOOR = `uniform vec3 uHz; uniform vec2 uFog; uniform float uReal,uVis; uniform vec3 uHaze; vec3 floorC(vec3 w){ return mix(${glc(BG)},uHz,smoothstep(uFog.x,uFog.y,distance(w.xz,cameraPosition.xz))); }
vec3 air(vec3 c, vec3 w){ if(uReal>.5) return mix(c,uHaze,1.-exp(-pow(distance(w,cameraPosition)/uVis,1.15))); return mix(c,flatC(uHz),smoothstep(uFog.x*1.1,uFog.y*1.1,distance(w.xz,cameraPosition.xz))*.85); }`;

// flat materials of three.js: with defines.FLAT the colour skips the tone curve
{ const C = THREE.ShaderChunk; C.common += '\n' + TONE + '\n'; C.tonemapping_fragment = '#ifdef FLAT\n gl_FragColor.rgb=flatC(gl_FragColor.rgb);\n#endif'; }
export const flat = m => { m.defines = { ...(m.defines || {}), FLAT: 1 }; m.toneMapped = false; return m; };

// photorealistic look: what the ground is beyond the barriers, lit. ds: distance from the track
export const REALG = `uniform sampler2D tGr,tMa,uWood; uniform vec4 uWoodB; uniform vec3 uSunD,uSunR,uAmb,uGt; uniform float uDry,uNight,uCity,uWet; vec3 realP(vec3 w, vec2 tp, vec3 n, float ds){ vec2 p=w.xz; float d=distance(w,cameraPosition); vec3 k=vec3(.0433,.0555,.0159), t=mix(texture2D(tGr,tp*.43).rgb/k,vec3(1.),smoothstep(30.,160.,d)*.8), t2=texture2D(tGr,tp*.031+.3).rgb/k; vec3 m=texture2D(tMa,p*.0043).rgb, m2=texture2D(tMa,p*.00061+.2).rgb;
  float dr=clamp(uDry*.75+(m.r-.5)*.5+(m2.r-.5)*.8,0.,1.); vec3 c=mix(vec3(.048,.064,.021),vec3(.128,.108,.052),dr)*mix(vec3(1.),t,.38)*mix(vec3(1.),t2,.18);
  { vec2 q=mat2(.86,.51,-.51,.86)*(p+(vec2(vn(p*.004),vn(p*.004+7.))-.5)*60.)/vec2(210.,140.), id=floor(q); float h=h21(id+3.), far=smoothstep(130.,320.,ds)*(1.-uCity)*(1.-uGt.x); vec3 f=h<.35?vec3(.105,.098,.040):h<.6?vec3(.052,.078,.020):h<.8?vec3(.145,.125,.062):vec3(.085,.062,.040); f*=.85+.3*m.r; vec2 e=abs(fract(q)-.5); float hd=smoothstep(.485,.497,max(e.x,e.y)); f=mix(f,vec3(.022,.034,.012),hd); c=mix(c,f*mix(vec3(1.),t,.3),far*.8); }
  c=mix(c,vec3(.335,.262,.172)*(.80+.4*vn(p*.02)+.12*(vn(p*.35)-.5)),uGt.x); { vec2 q=p/vec2(46.,38.)+.13, e=abs(fract(q)-.5); float rd=smoothstep(.375,.39,max(e.x,e.y)), h=h21(floor(q)+5.); vec3 b=mix(vec3(.155,.148,.138),vec3(.060,.075,.030)*mix(vec3(1.),t,.5),step(.72,h)); b=mix(b,vec3(.072,.073,.076),rd)*(.86+.18*vn(p*.09)+.10*vn(p*1.3)); c=mix(c,b,uCity*smoothstep(1.,6.,ds)); } vec2 b=(p-uWoodB.xy)/uWoodB.z; if(uWoodB.w>.5&&b.x>0.&&b.x<1.&&b.y>0.&&b.y<1.){ float o=texture2D(uWood,b).r; c=mix(c,vec3(.020,.026,.011),smoothstep(.08,.75,o)*.85); }
  c*=1.-.35*uWet; float nl=max(dot(n,uSunD),0.); float dk=mix(1.,.015+smoothstep(190.,8.,ds)*.8,uNight); vec3 o=c*(uSunR*.318*nl+uAmb)*dk; return air(o,w); } vec3 realG(vec3 w, vec3 n, float ds){ return realP(w,w.xz,n,ds); }`;
export const realU = u => ({ uHz: u.uHz, uFog: u.uFog, uReal: u.uReal, uVis: u.uVis, uHaze: u.uHaze, tGr: u.tGr, tMa: u.tMa, uWood: u.uWood, uWoodB: u.uWoodB, uSunD: u.uSunD, uSunR: u.uSunR, uAmb: u.uAmb, uGt: u.uGt, uDry: u.uDry, uNight: u.uNight, uCity: u.uCity, uWet: u.uWet });
