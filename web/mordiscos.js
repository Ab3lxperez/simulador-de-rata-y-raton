// Mordiscos de verdad: cada bocado es una esfera irregular que se resta de la comida, píxel a píxel.
// La piel se recorta dentro de los bocados y el hueco se dibuja con la pulpa. El tamaño de cada bocado sale de cuánto se ha comido.
import * as THREE from 'three';
const MAX = 96, N = 1500, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), reloj = { value: 0 };
export const tiempo = dt => { reloj.value += dt; };

// forma maciza de cada alimento (negativo = dentro), igual en JS y en el sombreador
const pow = Math.pow, exp = Math.exp, sq = x => Math.sqrt(Math.max(0, x)), H = Math.hypot, at = Math.atan2, sen = Math.sin, cs = Math.cos;
const FORMA = {
  queso: [(x, y, z) => Math.max(Math.abs(z) - .75 * (1.15 - x) / 2.15 - .06, -1.19 + .125 * (z / .75) ** 2 - x, Math.abs(y) - .565), `return max(max(abs(p.z)-.75*(1.15-p.x)/2.15-.06, -1.19+.125*p.z*p.z/.5625-p.x), abs(p.y)-.565);`],
  manzana: [(x, y, z) => { x -= .45; z += .4; const r = H(x, z); return Math.max(x, -z, Math.abs(y) - (.92 * sq(1 - r * r) - .28 * exp(-9 * r * r)), r - 1); }, `p.x -= .45; p.z += .4; float r = length(p.xz); return max(max(p.x, -p.z), max(abs(p.y)-(.92*sqrt(max(0.,1.-r*r))-.28*exp(-9.*r*r)), r-1.));`],
  nuez: [(x, y, z) => { z /= .7; const l = H(x, y, z) || 1e-5, a = at(z, x), u = y / l, w = x / l; return l - (1 + .10 * sen(a * 7 + u * 6) * cs(u * 8 + a * 3) + .05 * sen(a * 15 - u * 11) - .22 * exp(-w * w * 60) * (u > -.2)); }, `p.z /= .7; float l = max(length(p),1e-5), a = atan(p.z,p.x), u = p.y/l, w = p.x/l; return l-(1.+.10*sin(a*7.+u*6.)*cos(u*8.+a*3.)+.05*sin(a*15.-u*11.)-.22*exp(-w*w*60.)*step(-.2,u));`],
  pipas: [(X, Y, z) => { const x = Y, y = -X, u = y / 1.15, k = 1 - .42 * pow(Math.max(0, u), 1.5); return H(x / (.55 * k), z / (.30 * k), u) - 1; }, `float u = -p.x/1.15, k = 1.-.42*pow(max(0.,u),1.5); return length(vec3(p.y/(.55*k), p.z/(.30*k), u))-1.;`],
  pienso: [(X, Y, z) => { const x = Y, y = -X, k = 1 + .05 * sen(y * 13 + x * 7) * cs(z * 11), a = Math.max(0, Math.abs(y) - .5 * k); return H(x, a, z) - .52 * k; }, `float k = 1.+.05*sin(-p.x*13.+p.y*7.)*cos(p.z*11.), a = max(0., abs(p.x)-.5*k); return length(vec3(p.y,a,p.z))-.52*k;`],
  arandanos: [(x, y, z) => { const r = H(x, z); y /= .88; if (y > 0) y -= .08 * exp(-(((r - .34) / .08) ** 2)) - .16 * exp(-r * r * 16); return Math.max(r - 1, Math.abs(y) - sq(1 - r * r)); }, `float r = length(p.xz), y = p.y/.88, q = (r-.34)/.08; if (y > 0.) y -= .08*exp(-q*q)-.16*exp(-r*r*16.); return max(r-1., abs(y)-sqrt(max(0.,1.-r*r)));`] };
// pulpa: color, color al secarse, junto a la piel, rugosidad, grano y segundos que tarda en oscurecerse
const PULPA = { queso: [0xf3cf62, 0xd9a93c, 0xe0ac3a, .48, 9, 400], manzana: [0xf6efc9, 0xb98a4e, 0xdfe0a0, .30, 26, 110], nuez: [0xe9d3a6, 0xc9a873, 0x6e4a2a, .72, 14, 500], pipas: [0xf1ead8, 0xd8cbaa, 0x4a4640, .6, 12, 400], pienso: [0xb18a5a, 0x9a7548, 0x7d5d3a, .95, 18, 600], arandanos: [0xc3c78e, 0x6c4a68, 0x5a2f5c, .22, 12, 60] };

const COMUN = `uniform vec4 uBoc[${MAX}]; uniform int uNB; varying vec3 vSol;
  float borde(vec3 n, vec4 b){ return b.w*(1.+.07*sin(n.x*7.+b.x*40.)*sin(n.y*9.+b.y*31.+n.z*5.)+.028*sin((n.x+n.z*.6+n.y*.3)*36.)); }
  float hueco(vec3 p, vec4 b){ vec3 d = p-b.xyz; float l = length(d); if (l > b.w*1.12) return l-b.w; return l-borde(d/max(l,1e-5), b); }`;
const RUIDO = `float hM(vec3 p){ p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float nM(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hM(i),hM(i+vec3(1,0,0)),f.x),mix(hM(i+vec3(0,1,0)),hM(i+vec3(1,1,0)),f.x),f.y),mix(mix(hM(i+vec3(0,0,1)),hM(i+vec3(1,0,1)),f.x),mix(hM(i+vec3(0,1,1)),hM(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
function recorta(m, U, sombra) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSol;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSol = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n ${COMUN}\n uniform vec3 uPulpa;`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n float bM = 9.; for (int i = 0; i < ${MAX}; i++) { if (i >= uNB) break; bM = min(bM, hueco(vSol, uBoc[i])); if (bM < 0.) discard; }`);
    if (!sombra) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(uPulpa*.72, diffuseColor.rgb, smoothstep(.0, .045, bM));'); };
  m.customProgramCacheKey = () => 'boc' + (sombra ? 's' : 'p'); return m;
}
const esfera = new THREE.SphereGeometry(1, 30, 20);
function pulpa(id, U) {
  const [c, seco, piel, rug, grano, tarda] = PULPA[id], m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rug, side: THREE.BackSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uSeco: { value: new THREE.Color(seco) }, uPiel: { value: new THREE.Color(piel) }, uT: reloj });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n ${COMUN}\n attribute vec4 iB; attribute vec2 iE; varying vec2 vE;`).replace('#include <begin_vertex>', 'vec3 transformed = iB.xyz + position*borde(position, iB); vSol = transformed; vE = iE;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n ${COMUN}\n ${RUIDO}\n uniform vec3 uPulpa, uSeco, uPiel; uniform float uT; varying vec2 vE; float solido(vec3 p){ ${FORMA[id][1]} }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n float sM = solido(vSol); if (sM > .012) discard; int yo = int(vE.x+.5); for (int i = 0; i < ${MAX}; i++) { if (i >= uNB) break; if (i != yo && hueco(vSol, uBoc[i]) < -.006) discard; }`)
      .replace('#include <map_fragment>', `float gM = nM(vSol*${grano.toFixed(1)}), g2 = nM(vSol*${(grano * 3.1).toFixed(1)}+7.); float ox = 1.-exp(-max(0., uT-vE.y)/${tarda.toFixed(1)}); vec3 pM = mix(uPulpa, uSeco, ox*(.55+.45*gM)); diffuseColor.rgb = mix(uPiel, pM, smoothstep(.0, .10, -sM))*(.84+.20*gM+.10*g2);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal = normalize(normal + .34*vec3(nM(vSol*${(grano * 1.7).toFixed(1)})-.5, nM(vSol*${(grano * 1.7).toFixed(1)}+3.)-.5, nM(vSol*${(grano * 1.7).toFixed(1)}+9.)-.5));`); };
  m.customProgramCacheKey = () => 'pulpa' + id; return m;
}

const nube = {}; function puntos(id) { if (nube[id]) return nube[id]; const L = [], f = FORMA[id][0]; while (L.length < N) { const x = Math.random() * 3 - 1.5, y = Math.random() * 3 - 1.5, z = Math.random() * 3 - 1.5; if (f(x, y, z) < 0) L.push(V(x, y, z)); } return nube[id] = L; }
// deja el alimento listo para que lo muerdan
export function prepara(o, id) {
  const U = { uBoc: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uNB: { value: 0 }, uPulpa: { value: new THREE.Color(PULPA[id][0]) } }, prof = recorta(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), U, true);
  for (const m of o.children) { if (id === 'manzana') m.position.x += .85; m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.updateMatrix(); if (!m.material.userData.boc) { recorta(m.material, U); m.material.userData.boc = 1; } m.customDepthMaterial = prof; }
  const g = new THREE.InstancedBufferGeometry(); g.index = esfera.index; g.setAttribute('position', esfera.attributes.position); g.setAttribute('normal', esfera.attributes.normal); g.setAttribute('uv', esfera.attributes.uv);
  const iB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), iE = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); g.setAttribute('iB', iB); g.setAttribute('iE', iE); g.instanceCount = 0;
  const c = new THREE.Mesh(g, pulpa(id, U)); c.frustumCulled = false; c.receiveShadow = true; c.raycast = () => { }; o.add(c); o.userData.boc = { U, g, iB, iE, vivos: puntos(id).slice(), B: U.uBoc.value, n: 0 }; return o;
}
const l0 = V(), u0 = V(), q0 = new THREE.Quaternion();
// arranca de la comida lo que falte hasta f.left, por el lado de w (boca, en el mundo). Devuelve si ha saltado un trozo
export function muerde(f, w, min = 1 / 90) {
  const b = f.o.userData.boc; if (!b) return false; const k = b.vivos.length - Math.ceil(Math.max(0, f.left) * N); if (k < N * min || !b.vivos.length) return false;
  l0.copy(w).sub(f.o.position).applyQuaternion(q0.copy(f.o.quaternion).invert()).divideScalar(f.o.scale.x); let c = null, d = 1e9; for (const p of b.vivos) { const e = p.distanceToSquared(l0); if (e < d) { d = e; c = p; } }
  const r = Math.cbrt(k / N * .55), C = V().copy(c); u0.copy(l0).sub(c); if (u0.lengthSq() > 1e-6) C.addScaledVector(u0.normalize(), r * .3); let i = b.n;
  if (i >= MAX) { i = 0; for (let j = 1; j < MAX; j++) if (C.distanceTo(b.B[j]) - b.B[j].w < C.distanceTo(b.B[i]) - b.B[i].w) i = j; C.set(b.B[i].x, b.B[i].y, b.B[i].z); }
  const D = b.vivos.map(p => p.distanceTo(C)).sort((x, y) => x - y), R = Math.max(D[Math.min(k, D.length) - 1] + 1e-4, i < b.n ? b.B[i].w : 0); b.vivos = b.vivos.filter(p => p.distanceTo(C) > R);
  b.B[i].set(C.x, C.y, C.z, R); b.iB.setXYZW(i, C.x, C.y, C.z, R); b.iE.setXY(i, i, reloj.value); b.iB.needsUpdate = b.iE.needsUpdate = true; b.n = Math.max(b.n, i + 1); b.U.uNB.value = b.g.instanceCount = b.n; f.drop = baja(f); return true;
}
// cuánto ha bajado el punto más bajo: para que lo que queda siga apoyado
export function baja(f) { const b = f.o.userData.boc; if (!b?.n) return 0; const m = L => { let y = 9; for (const p of L) y = Math.min(y, l0.copy(p).applyQuaternion(f.o.quaternion).y); return y; }; return Math.max(0, m(b.vivos) - m(puntos(f.def.id))) * f.o.scale.x; }
// superficie que queda en una dirección (local): las hormigas entran en los huecos
export function hondo(o, d, r) { const b = o.userData.boc; if (!b?.n) return r; for (let k = 0; k < 3; k++) for (let i = 0; i < b.n; i++) { const c = b.B[i], h = d.x * c.x + d.y * c.y + d.z * c.z, cc = c.x * c.x + c.y * c.y + c.z * c.z, q = h * h - cc + c.w * c.w; if (q > 0) { const s = Math.sqrt(q); if (r > h - s && r < h + s) r = Math.max(.06, h - s); } } return r; }
// partida recuperada: bocados repartidos hasta igualar lo que quedaba
export function rehaz(f) { const L = f.left; for (let x = 1; x > L + .01;) { x = Math.max(L, x - .05); f.left = x; muerde(f, l0.set(Math.random() - .5, Math.random(), Math.random() - .5).normalize().multiplyScalar(f.def.size * 2).add(f.o.position).clone(), 0); } f.left = L; }
