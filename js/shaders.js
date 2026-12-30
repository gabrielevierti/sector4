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
export const FLOOR = `uniform vec3 uHz; uniform vec2 uFog; vec3 floorC(vec3 w){ return mix(${glc(BG)},uHz,smoothstep(uFog.x,uFog.y,distance(w.xz,cameraPosition.xz))); }
vec3 air(vec3 c, vec3 w){ return mix(c,flatC(uHz),smoothstep(uFog.x*1.1,uFog.y*1.1,distance(w.xz,cameraPosition.xz))*.85); }`;

// flat materials of three.js: with defines.FLAT the colour skips the tone curve
{ const C = THREE.ShaderChunk; C.common += '\n' + TONE + '\n'; C.tonemapping_fragment = '#ifdef FLAT\n gl_FragColor.rgb=flatC(gl_FragColor.rgb);\n#endif'; }
export const flat = m => { m.defines = { ...(m.defines || {}), FLAT: 1 }; m.toneMapped = false; return m; };
