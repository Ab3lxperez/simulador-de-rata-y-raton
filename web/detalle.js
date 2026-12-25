// Detalle del entorno: penumbra física, luz de ventana, tronco con corteza, barro cocido y serrín que se aparta al pisarlo.
import * as THREE from 'three';
const rnd = (a, b) => a + Math.random() * (b - a);

// Sombras con penumbra variable: nítidas junto al contacto y difusas con la distancia (solo el sol proyecta sombra)
const L_Z = 64, ANG = .075;
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/, `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      { vec2 asp = vec2(1./max(shadowRadius, 1.)); float gir = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832, zb = 0., nb = 0.;
        for (int i = 0; i < 6; i++) { float a = gir+float(i)*2.39996, r = sqrt((float(i)+.5)/6.)*.30; float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy+vec2(cos(a), sin(a))*r*asp)); if (d < shadowCoord.z) { zb += d; nb += 1.; } }
        if (nb > 0.) { float pen = clamp((shadowCoord.z-zb/nb)*${L_Z}.*${ANG}, .010, .34); shadow = 0.;
          for (int i = 0; i < 11; i++) { float a = gir+float(i)*2.39996, r = sqrt((float(i)+.5)/11.)*pen; shadow += texture2DCompare(shadowMap, shadowCoord.xy+vec2(cos(a), sin(a))*r*asp, shadowCoord.z-r*.006); } shadow /= 11.; } }
    #elif defined( SHADOWMAP_TYPE_VSM )`);

// marco de ventana invisible que recorta la luz del sol
export function ventana() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), W = 9.4, H = 6.4, put = (w, h, x, y) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, 0); o.castShadow = true; o.frustumCulled = false; g.add(o); };
  put(4, 16, -W / 2 - 2, 0); put(4, 16, W / 2 + 2, 0); put(20, 4, 0, H / 2 + 2); put(20, 4, 0, -H / 2 - 2); put(.34, H, 0, 0); put(W, .22, 0, .7); return g;
}

// ruido de valor en 2D/3D
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
export function ruido(x, y, z = 0) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), L = (a, b, t) => a + (b - a) * t, c = (a, b, d) => h3(i + a, j + b, k + d); return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w); }
const fbm = (x, y, z = 0, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * ruido(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= .5; } return s; };

// medio tronco: corteza agrietada por fuera, madera lisa por dentro y anillos en los cortes
export function tronco(low) {
  const NA = low ? 90 : 210, NZ = low ? 40 : 96, Z0 = -1.45, Z1 = 1.25, P = [], C = [], I = [], col = new THREE.Color();
  const corteza = (a, z) => { const u = a * 5.2 + .5 * fbm(a * 3, z * 1.2, 2), g = Math.abs(ruido(u * 1.5, z * .85, 1) * 2 - 1), f = Math.abs(ruido(u * 3.6, z * 1.9, 7) * 2 - 1); return Math.min(1, Math.pow(g, .55) * .75 + f * .35); };
  const cara = (f, na, nz, flip) => { const b = P.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= na; i++) f(i / na, j / nz); for (let j = 0; j < nz; j++) for (let i = 0; i < na; i++) { const k = b + j * (na + 1) + i, q = [k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1]; I.push(...(flip ? q.reverse() : q)); } };
  const v = (a, r, z, h, s, l) => { P.push(Math.cos(a) * r, Math.sin(a) * r - .05, z); col.setHSL(h, s, l); C.push(col.r, col.g, col.b); }, borde = z => Math.min(1, Math.min(z - Z0, Z1 - z) / .05);
  cara((u, w) => { const a = u * Math.PI, z = Z0 + w * (Z1 - Z0), k = corteza(a, z), m = fbm(a * 4, z * 2.5, 5), musgo = THREE.MathUtils.smoothstep(fbm(a * 2.2, z * 1.4, 11), .50, .62) * k; v(a, 1.335 + .105 * k * borde(z) + .02 * m, z, .068 + .10 * musgo, .30 + .10 * m, (.045 + .20 * k * (.55 + .9 * m)) * (1 - .25 * musgo)); }, NA, NZ, true);
  cara((u, w) => { const a = u * Math.PI, z = Z0 + w * (Z1 - Z0), f = fbm(a * 26, z * .7, 3); v(a, 1.245 + .012 * f, z, .078, .42, .13 + .20 * f); }, low ? 60 : 130, low ? 10 : 30, false);
  for (const [z, fl] of [[Z0, true], [Z1, false]]) cara((u, w) => { const a = u * Math.PI, ext = 1.335 + .02 * fbm(a * 4, z * 2.5, 5), r = 1.245 + (ext - 1.245) * w, an = .5 + .5 * Math.sin((r + .02 * fbm(a * 3, 1)) * 260), gr = fbm(a * 40, 3, 1); v(a, r, z + (fl ? -1 : 1) * .006 * gr, .085, .42, .26 + .13 * an + .10 * gr - .16 * Math.pow(w, 6)); }, NA, low ? 5 : 14, fl);
  for (const a of [0, Math.PI]) cara((u, w) => { v(a, 1.245 + .11 * u, Z0 + w * (Z1 - Z0), .08, .4, .2); }, 1, 2, a > 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide, envMapIntensity: .7 })); o.castShadow = o.receiveShadow = true; return grano(o, .010, 34);
}
// microrrelieve procedural en espacio de objeto: evita superficies lisas de plástico
export function grano(o, amp, freq, tinte = .25) {
  o.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vO; float hh(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float gra(vec3 p){ return vn(p*${freq.toFixed(1)})*.5+vn(p*${(freq * 2.7).toFixed(1)})*.32+vn(p*${(freq * 6.1).toFixed(1)})*.18; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float gg = gra(vO); diffuseColor.rgb *= ${(1 - tinte).toFixed(3)}+${(2 * tinte).toFixed(3)}*gg;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hx = dFdx(gg)*${amp.toFixed(4)}, hy = dFdy(gg)*${amp.toFixed(4)}; vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(abs(dt)*normal-sign(dt)*(hx*r1+hy*r2)); }`); };
  o.material.customProgramCacheKey = () => 'grano' + amp + freq + tinte; return o;
}
// color del barro: horneado irregular y velos de sales minerales
export function barro() { const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, X = Math.cos(a) * 2.2, Z = Math.sin(a) * 2.2, Y = j / n * 5, m = fbm(X + 5, Y + 3, Z + 5), s = THREE.MathUtils.smoothstep(fbm(X * 1.7 + 20, Y * 1.2, Z * 1.7 + 9), .50, .66), k = .78 + .42 * m, q = (j * n + i) * 4, mot = Math.random() < .012 ? .72 : 1; d.data[q] = (168 * k * (1 - s * .5) + 205 * s * .5) * mot; d.data[q + 1] = (92 * k * (1 - s * .5) + 180 * s * .5) * mot; d.data[q + 2] = (62 * k * (1 - s * .5) + 155 * s * .5) * mot; d.data[q + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

// virutas que las patas y los cuerpos apartan; queda la huella
export function serrin(chips, piso, HALF) {
  const n = chips.count, M = chips.instanceMatrix.array, CEL = .3, NX = Math.ceil(HALF.x * 2 / .3), NZ = Math.ceil(HALF.z * 2 / .3), celdas = Array.from({ length: NX * NZ }, () => []), id = (x, z) => Math.min(NZ - 1, Math.max(0, (z + HALF.z) / CEL | 0)) * NX + Math.min(NX - 1, Math.max(0, (x + HALF.x) / CEL | 0));
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) celdas[id(M[i * 16 + 12], M[i * 16 + 14])].push(i);
  return function pisar(x, z, r, dx = 0, dz = 0) {
    let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = id(x + i * CEL, z + j * CEL), L = celdas[c]; for (let q = L.length - 1; q >= 0 && k < 24; q--) { const o = L[q] * 16, X = M[o + 12] - x, Z = M[o + 14] - z, d = Math.hypot(X, Z) || 1e-4; if (d > r) continue; const f = (r - d) * rnd(.4, .9);
      M[o + 12] = Math.max(.07 - HALF.x, Math.min(HALF.x - .07, M[o + 12] + X / d * f + dx * r * .3)); M[o + 14] = Math.max(.07 - HALF.z, Math.min(HALF.z - .07, M[o + 14] + Z / d * f + dz * r * .3)); M[o + 13] = piso(M[o + 12], M[o + 14]) + rnd(.004, .012); for (const e of [1, 5, 9]) M[o + e] *= .75;      // se aplasta y se desplaza
      chips.instanceMatrix.addUpdateRange(o, 16); k++; const nc = id(M[o + 12], M[o + 14]); if (nc !== c) { celdas[nc].push(L[q]); L.splice(q, 1); } } }
    if (k) chips.instanceMatrix.needsUpdate = true;
  };
}
// superficie del agua: pequeñas ondas
export function ondas() { const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = j / n * 6.2832, v = 128 + 38 * (Math.sin(a * 3 + Math.sin(b * 2) * 1.3) + Math.sin(b * 4 + Math.sin(a * 3)) * .8 + Math.sin(a * 5 + b * 6) * .5), q = (j * n + i) * 4; d.data[q] = d.data[q + 1] = d.data[q + 2] = v; d.data[q + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
