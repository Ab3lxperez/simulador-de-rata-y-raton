// Materiales: pelaje por capas (shell fur), pelos de guarda, piel, cola, orejas y ojos.
import * as THREE from 'three';
import { irisShader } from './ojos.js';

// Volumen 3D repetible con "hebras": R = altura de la hebra según la distancia a su eje, G = identificador.
// Al usar la posición de reposo como coordenada, el pelo no tiene costuras ni necesita UV.
export function strandVolume(N = 72, cells = 18) {
  const pts = [], c = N / cells, rnd = Math.random;
  for (let i = 0; i < cells ** 3; i++) pts.push(rnd(), rnd(), rnd(), .45 + .55 * rnd(), rnd());
  const data = new Uint8Array(N ** 3 * 2), R = 1.02;
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    const px = x / c, py = y / c, pz = z / c, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let best = 0, id = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) {
      const k = (((ix + a + cells) % cells) + cells * (((iy + b + cells) % cells) + cells * ((iz + d + cells) % cells))) * 5;
      const dx = ix + a + pts[k] - px, dy = iy + b + pts[k + 1] - py, dz = iz + d + pts[k + 2] - pz;
      const v = pts[k + 3] * (1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / R);
      if (v > best) { best = v; id = pts[k + 4]; }
    }
    data[o] = Math.min(255, best * 300); data[o + 1] = id * 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  Object.assign(t, { format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: 1 });
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

const VERT_PARS = `
attribute vec3 _mask; attribute vec3 _comb;
uniform float uGas; uniform float uBreath, uFat, uS, uTime, uLen, uShells, uSub; uniform vec3 uIner; uniform vec4 uMusc;
varying vec3 vRest, vMask, vRestN; varying float vT; varying vec3 vHair;
vec3 cuerpo(vec3 p, vec3 n){                       // respiración y peso
  float z = p.z/uS, y = p.y/uS;
  float lomo = exp(-pow((z+.12)/.42, 2.)), panza = smoothstep(.10, .26, y)*smoothstep(.75, .25, y)*exp(-pow((z+.18)/.48, 2.));
  vec3 q = p/uS; float iz = step(0., q.x);          // hombros y muslos se tensan al empujar
  float hom = exp(-dot((q-vec3(sign(q.x)*.19,.50,.30))/vec3(.13,.17,.15), (q-vec3(sign(q.x)*.19,.50,.30))/vec3(.13,.17,.15)));
  float mus = exp(-dot((q-vec3(sign(q.x)*.27,.45,-.50))/vec3(.13,.20,.22), (q-vec3(sign(q.x)*.27,.45,-.50))/vec3(.13,.20,.22)));
  float ten = hom*mix(uMusc.y, uMusc.x, iz)+mus*mix(uMusc.w, uMusc.z, iz);
  float bamb = panza*(uIner.y*.10+uIner.x*sign(q.x)*.05);                       // la panza se bambolea
  float torso = smoothstep(.13, .34, y);            // manos y pies no engordan ni adelgazan
  // gordura: barriga que cuelga, papada, grupa y flancos. Delgadez: ijares hundidos, costillas, espinazo y caderas marcados
  float go = max(uFat, 0.), fl = max(-uFat, 0.), ex = max(uFat-1., 0.), lado = smoothstep(.05, .20, abs(q.x));
  float cuello = exp(-pow((z-.44)/.17, 2.))*smoothstep(.95, .55, y), grupa = exp(-pow((z+.62)/.24, 2.))*smoothstep(.10, .35, y), baja = panza*smoothstep(.60, .30, y);
  float ijar = lado*exp(-pow((z+.30)/.20, 2.)-pow((y-.56)/.20, 2.)), cost = lado*exp(-pow((z-.07)/.20, 2.)-pow((y-.62)/.17, 2.))*(.5+.5*sin(z*95.+y*14.)), esp = smoothstep(.055, .0, abs(q.x))*smoothstep(.70, .84, y)*(.7+.3*sin(z*70.))*exp(-pow((z+.15)/.50, 2.)), cad = exp(-dot((vec3(abs(q.x),q.yz)-vec3(.15,.80,-.46))/vec3(.06,.07,.09), (vec3(abs(q.x),q.yz)-vec3(.15,.80,-.46))/vec3(.06,.07,.09)));
  float hueso = -fl*(panza*.085+lomo*.060+lado*.026+ijar*.115+mus*.095+hom*.040+cuello*.050)+fl*(cost*.024+esp*.055+cad*.055);
  return n*uS*(uBreath*lomo*.016 + torso*uGas*(panza*.150+lomo*.050+hom*.030+mus*.030+cuello*.035) + torso*(go*(panza*.10+lomo*.035) + ex*(grupa*.055+cuello*.060+hom*.020-mus*.030) + hueso) + ten*.030 + bamb*(1.+go)) - vec3(0., min(ex*baja*.055, max(0., y-.10)*.5)*uS, 0.);
}`;
const PELT = `
uniform sampler2D uPelt; uniform vec3 uBelly; uniform float uS; uniform vec4 uCapa, uOjo; uniform float uHerida, uCana;     // negro, albino, tono, calidez
varying vec3 vRest, vMask, vRestN;
// detalle de la cara: cerco claro del ojo y folículos en hileras sobre el belfo (posición de reposo, en unidades de especie)
vec3 cara(vec3 c, vec3 r){ vec3 q = r/uS; float d = length(vec3(abs(q.x), q.yz)-uOjo.xyz)/uOjo.w; float l = dot(c, vec3(.3,.6,.1)), cl = 1.-uCapa.x*.8;
  c = mix(c, vec3(.44,.385,.33)*(.55+l*2.2), .62*cl*smoothstep(2.15, 1.45, d)*smoothstep(.98, 1.18, d)); c *= mix(1., .38, smoothstep(1.16, 1.02, d));
  float pad = smoothstep(.84, .92, q.z)*smoothstep(1.075, 1.03, q.z)*smoothstep(.47, .50, q.y)*smoothstep(.60, .565, q.y); vec2 g = vec2(q.z*30.8+floor(q.y*52.)*.5, q.y*52.); vec2 f = fract(g)-.5;
  return c*(1.-.55*pad*smoothstep(.30, .10, length(f*vec2(1.,.75)))); }
vec3 pelt(vec3 r){                                 // despliega la foto como una piel: raya dorsal en el centro
  vec3 q = r/uS; float a = abs(atan(q.x, q.y-.36))/3.14159;
  vec3 c = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)).rgb;
  vec3 d = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)*vec2(1.,2.7)+.37).rgb;
  c = mix(c, d, .4);
  float l = dot(c, vec3(.3,.6,.1)); c = mix(vec3(l)*vec3(1.10,.97,.90), c, .10+.62*uCapa.w)*uCapa.z;
  float dor = smoothstep(.50, .98, q.y-.10*smoothstep(.5,1.,q.z)); c *= mix(vec3(1.08,.945,.90), vec3(.64,.555,.545), dor*(1.-uCapa.y));      // lomo oscuro, flanco cálido
  c = mix(c, vec3(l)*vec3(.27,.245,.235), uCapa.x); c = mix(c, vec3(.74,.70,.64)*(.72+l*1.1), uCapa.y);
  if (uCana > .01) c = mix(c, vec3(.36,.345,.325)*(.55+l*2.4), uCana*(1.-uCapa.y)*(.30+.50*smoothstep(.55,.95,q.z)));                     // canas, sobre todo en la cara
  if (uHerida > .01) { float h = 0.; for (int i = 0; i < 4; i++) { vec3 o = i == 0 ? vec3(.30,.62,-.12) : i == 1 ? vec3(-.27,.70,.22) : i == 2 ? vec3(-.33,.56,-.45) : vec3(.20,.82,-.58); vec3 e = q-o; e.yz = mat2(.8,.6,-.6,.8)*e.yz; h = max(h, smoothstep(1., .35, length(e/vec3(.14,.040+.012*float(i),.13)))*step(float(i)*.24, uHerida)); } c = mix(c, vec3(.24,.020,.012), h*.95*min(1., uHerida*2.)); }
  return c;
}`;

export function makeMaterials(tex, S, look) {
  const U = { uBreath: { value: 0 }, uFat: { value: 0 }, uHerida: { value: 0 }, uCana: { value: 0 }, uPudre: { value: new THREE.Vector4() }, uCad: { value: new THREE.Vector4() }, uGas: { value: 0 }, uS: { value: S.scale }, uTime: { value: 0 }, uLen: { value: S.fur * S.scale }, uSub: { value: 1 }, uFot: { value: 0 }, uOjo: { value: new THREE.Vector4(1, 9, 9, .05) },
    uShells: { value: 24 }, uPelt: { value: tex.pelt }, uBelly: { value: new THREE.Color(look.belly) }, uStrand: { value: tex.strand },
    uFreq: { value: look.freq }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSkin: { value: tex.skin }, uGain: { value: look.gain }, uIner: { value: new THREE.Vector3() }, uMusc: { value: new THREE.Vector4() }, uCapa: { value: new THREE.Vector4(0, 0, 1, .5) }, uPelaje: { value: 1 },
    uWid: { value: .0021 * S.scale }, uPix: { value: .001 }, uWhisk: { value: 0 } };
  U.uVenas = { value: tex.venas };
  // descomposición: el pelo se cae a mechones, la piel verdea, se oscurece, se seca y se abre
  const pudre = (s, pelo) => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vPd;\nvoid main() {\n vPd = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vPd; uniform vec4 uPudre, uCad; float hPd(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.72)))*43758.55); }
      float nPd(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hPd(i),hPd(i+vec3(1,0,0)),f.x),mix(hPd(i+vec3(0,1,0)),hPd(i+vec3(1,1,0)),f.x),f.y),mix(mix(hPd(i+vec3(0,0,1)),hPd(i+vec3(1,0,1)),f.x),mix(hPd(i+vec3(0,1,1)),hPd(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main() { float nP = 0.; if (uCad.x+uPudre.z > 0.) { vec3 pp = vPd/${S.scale.toFixed(3)}; nP = nPd(pp*7.)*.62+nPd(pp*21.)*.26+${pelo ? 'hPd(floor(pp*160.))' : 'nPd(pp*60.)'}*.12; if (nP*.86+.02 < ${pelo ? 'uPudre.x' : 'uPudre.y'}) discard; }`)
      .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(roughnessFactor, .16, uCad.z*.85*smoothstep(.30, .60, nP));\n#include <lights_physical_fragment>').replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uCad.x+uPudre.z > 0.) { vec3 g = gl_FragColor.rgb; float bajo = smoothstep(-.10, .22, vPd.x*uCad.w/${S.scale.toFixed(3)});
          ${pelo ? 'g *= 1.-.45*uCad.z*smoothstep(.35, .65, nP+.25*bajo);' : `{ float lg = dot(g, vec3(.3,.6,.1)); g = mix(g, mix(lg*vec3(1.08,1.02,.90), lg*vec3(.86,.42,.62), bajo), uCad.x*.75);      /* livideces: la sangre baja, lo alto palidece */
            float v1 = abs(nPd(vPd/${S.scale.toFixed(3)}*13.)-.5), v2 = abs(nPd(vPd/${S.scale.toFixed(3)}*29.+7.)-.5), red = max(smoothstep(.055, .0, v1), .6*smoothstep(.06, .0, v2)); g = mix(g, lg*vec3(.40,.50,.36), red*uCad.y*.8); g *= 1.-.30*uCad.z; }`} float l = dot(g, vec3(.3,.6,.1)), w = smoothstep(.25, .75, nP); g = mix(g, l*${pelo ? 'vec3(.80,.80,.62)' : 'vec3(.80,.92,.52)'}, uPudre.z*${pelo ? '.45' : '(.45+.45*w)'}); g = mix(g, l*${pelo ? 'vec3(.72,.60,.46)' : 'vec3(.70,.43,.24)*(.45+.75*w)'}, uPudre.w*${pelo ? '.6' : '.92'}); ${pelo ? '' : 'g *= mix(1., .35, smoothstep(.10, .0, nP*.86+.02-uPudre.y)*step(.01, uPudre.y));'} gl_FragColor.rgb = g; }`); };
  const inject = (m, v, f) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); v && (s.vertexShader = v(s.vertexShader)); f && (s.fragmentShader = f(s.fragmentShader)); if (m.name !== 'ojo') pudre(s, /hebra|guarda|pelo|capa|bigote/.test(m.name)); }; m.customProgramCacheKey = () => m.name; return m; };
  // Dispersión en la fibra (Marschner simplificado): R = brillo blanco, TRT = brillo teñido, TT = luz que atraviesa a contraluz
  const HAIR_SPEC = `
    { vec3 T = normalize(vHair), Vv = normalize(vViewPosition), A = diffuseColor.rgb; float tl = dot(T,uSun), tv = dot(T,Vv), sl = sqrt(max(1e-3,1.-tl*tl)), sv = sqrt(max(1e-3,1.-tv*tv));
      float h = (asin(clamp(tl,-1.,1.))+asin(clamp(tv,-1.,1.)))*.5, cp = clamp((dot(uSun,Vv)-tl*tv)/(sl*sv), -1., 1.);
      float R = exp(-pow((h+.07)/.11, 2.))*sqrt(.5+.5*cp), TRT = exp(-pow((h-.10)/.20, 2.))*smoothstep(-.2, 1., cp), TT = exp(-pow((h+.03)/.16, 2.))*pow(max(0., -cp), 5.);
      vec3 lc = directLight.color*(vMask.z*smoothstep(.1, .9, vT));
      float cara = smoothstep(-.35, .35, dot(normalize(vNormal), uSun));
      outgoingLight += lc*(R*.060*cara + TRT*.30*cara*A + TT*.95*sqrt(A)*.35);
      float w = max(0., (dot(normalize(vNormal), uSun)+.45)/1.45)-max(0., dot(normalize(vNormal), uSun)); outgoingLight += lc*A*w*.28; }
    #include <opaque_fragment>`;

  // --- capas de pelo
  const fur = inject(new THREE.MeshStandardMaterial({ name: 'pelo', roughness: .82, metalness: 0, alphaToCoverage: true, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', `
      vRest = position; vMask = _mask; vRestN = normal; vT = 1.-float(gl_InstanceID)/(uShells-1.);
      float len = uLen*uSub*_mask.x; vec3 cb = normalize(_comb+1e-5);
      vec3 off = normal*(.92*vT-.34*vT*vT) + cb*(.18*vT+.95*vT*vT);
      vec3 transformed = position + cuerpo(position, normal) + (off+uIner*vT*vT*.8)*len;
      vHair = normalize(normalMatrix*(normal*(.9-.7*vT)+cb*(.3+1.6*vT)));`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + `
      precision highp sampler3D; uniform sampler3D uStrand; uniform float uFreq, uGain, uShells, uSub; uniform vec3 uSun; varying float vT; varying vec3 vHair;`)
      .replace('#include <map_fragment>', `
      vec2 st = mix(texture(uStrand, vRest*uFreq*2.1).rg, texture(uStrand, vRest*uFreq).rg, smoothstep(.36, .62, vMask.x)); // pelo fino en la cara
      float thr = vT*.93, e = max(fwidth(st.r)*.75, .04);
      float cov = vT < .5/uShells ? 1. : smoothstep(thr-e, thr+e, st.r);
      cov *= smoothstep(.02, .07, vMask.x);
      if (cov < .12) discard;
      vec3 c = pelt(vRest); float lum = dot(c, vec3(.3,.6,.1));
      vec3 b = uBelly*(.75+.6*lum); c = mix(c*uGain, b, smoothstep(.15, .9, vMask.y+ (st.g-.5)*.35));
      c *= .52+.95*st.g;                                         // variación hebra a hebra
      c = mix(c, c*vec3(1.55,1.24,.80), smoothstep(.5,1.,vT)*smoothstep(.5,.75,st.g)*(1.-vMask.y)*(1.-max(uCapa.x,uCapa.y))); // puntas ocres (agutí)
      c *= mix(.30, 1.12, smoothstep(0., .85, vT))*mix(.62, .70, smoothstep(.9, 1., uSub));              // raíz en sombra
      c *= mix(.58, 1., vMask.z);
      diffuseColor.rgb = c; diffuseColor.a = cov;`)
      .replace('#include <opaque_fragment>', HAIR_SPEC));

  // --- pelos de guarda
  const guard = inject(new THREE.MeshStandardMaterial({ name: 'guarda', roughness: .7, side: THREE.DoubleSide, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(_comb);')
      .replace('#include <begin_vertex>', `vRest = position; vMask = _mask; vRestN = _comb; vT = _mask.x; vHair = normalize(normalMatrix*vec3(0.,-.2,-1.));
      vec3 transformed = position + cuerpo(position, normalize(_comb)) + uIner*vT*vT*uLen;`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + 'uniform float uGain; uniform vec3 uSun; varying float vT; varying vec3 vHair;')
      .replace('#include <map_fragment>', `vec3 c = pelt(vRest); c = mix(c*uGain*vec3(1.,.92,.8), uBelly*.95, smoothstep(.2,.8,vMask.y));
      diffuseColor.rgb = c*mix(.35, 1.15, vT)*mix(.5,1.,vMask.z);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', HAIR_SPEC));

  // --- piel desnuda (patas, trufa) y subpelo
  const TRI = `uniform sampler2D uSkin; vec3 tri(vec3 p, vec3 n){ n = pow(abs(n), vec3(4.)); n /= n.x+n.y+n.z;
      return texture2D(uSkin,p.yz).rgb*n.x+texture2D(uSkin,p.xz).rgb*n.y+texture2D(uSkin,p.xy).rgb*n.z; }
    vec3 bump(vec3 N, vec3 P, float h, float k){ vec3 dx = dFdx(P), dy = dFdy(P), r1 = cross(dy,N), r2 = cross(N,dx); float d = dot(dx,r1);
      vec3 g = sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-k*g); }`;
  const skin = inject(new THREE.MeshStandardMaterial({ name: 'piel', roughness: .55, envMapIntensity: .8 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', `vRest = position; vMask = _mask; vRestN = normal;
      vec3 transformed = position + cuerpo(position, normal);`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + TRI + 'float hSkin, hFino, desn; uniform vec3 uSun; uniform float uPelaje;')
      .replace('#include <map_fragment>', `vec3 sk = tri(vRest/uS*1.9, vRestN); hSkin = tri(vRest/uS*6., vRestN).g;
      hFino = tri(vRest/uS*19., vRestN).g; sk = mix(vec3(dot(sk, vec3(.33))), sk, .92)*(.46+.42*hSkin+.24*hFino); float pelo = smoothstep(.0, .22, vMask.x); vec3 q = vRest/uS;
      if (q.y > .60 && q.z > .45) pelo = max(pelo, .92); pelo *= uPelaje;          // cerco del ojo oscuro
      float arr = q.y < .10 ? .5+.5*sin(q.z*170.+sin(q.x*60.)*1.2) : .5; hSkin += (arr-.5)*.22+hFino*.5; sk *= .90+.16*arr; desn = 1.-pelo;   // pliegues de los dedos
      sk = mix(sk, vec3(.46,.225,.205)*(.62+.5*hFino), smoothstep(1.06, 1.12, q.z)*.85); sk *= 1.-.62*exp(-pow(q.x/.0055, 2.))*smoothstep(1.02, 1.07, q.z)*smoothstep(.585, .555, q.y); sk *= vec3(1.04,.93,.90);
      vec3 und = mix(pelt(vRest)*.34, uBelly*.6, vMask.y);
      diffuseColor.rgb = mix(sk, und, pelo)*mix(.5, 1., vMask.z);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bump(normal, -vViewPosition, hSkin, .011*uS);')
      .replace('#include <roughnessmap_fragment>', 'float trufa = smoothstep(1.05, 1.10, vRest.z/uS); float roughnessFactor = mix(mix(.72, .50, hFino), .16+.16*hFino, trufa*desn);')
      .replace('#include <opaque_fragment>', `{ float nl = dot(normal, uSun); vec3 w = vec3(.50,.20,.12), wr = max(vec3(0.), (nl+w)/((1.+w)*(1.+w)))-max(0., nl);   // la luz se dispersa bajo la piel y sale rojiza
        outgoingLight += desn*diffuseColor.rgb*directLight.color*(max(vec3(0.), wr)*.32+vec3(.085,.022,.014)*pow(max(0.,-nl), 1.4)*vMask.z); }
      #include <opaque_fragment>`));

  // cola: anillos de escamas solapadas con relieve
  const tail = inject(new THREE.MeshStandardMaterial({ name: 'cola', map: tex.tail, roughness: .46, color: look.tail, envMapIntensity: .8 }), null,
    f => f.replace('#include <common>', `#include <common>
      uniform vec3 uSun; uniform vec4 uCapa; float hEsc; vec3 bump(vec3 N, vec3 P, float h, float k){ vec3 dx = dFdx(P), dy = dFdy(P), r1 = cross(dy,N), r2 = cross(N,dx); float d = dot(dx,r1); return normalize(abs(d)*N-k*sign(d)*(dFdx(h)*r1+dFdy(h)*r2)); }
      float h1(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23)))*43758.5); }`)
      .replace('#include <map_fragment>', `float L = vMapUv.y/${S.tailRep}., fila = L*mix(150., 190., L), id = floor(fila); vec2 g = vec2(vMapUv.x*24.+mod(id, 2.)*.5+.15*sin(id*2.1), fila), c = fract(g)-.5; float r1 = h1(vec2(floor(g.x), id));
        float borde = max(abs(c.x)*1.0, length(vec2(c.x*.75, c.y+.12))), esc = 1.-smoothstep(.30, .50, borde), nit = clamp(1.6-fwidth(fila)*1.3, 0., 1.); hEsc = (esc*(.75+.25*(c.y+.5)))*nit;
        float lomo = .5+.5*sin(vMapUv.x*6.2832); vec3 osc = mix(vec3(.30,.175,.135), vec3(.155,.098,.080), lomo), cla = mix(vec3(.60,.40,.325), vec3(.40,.275,.220), lomo);
        vec3 k = mix(osc*.38, cla*(.80+.75*r1*r1+.25*r1), mix(.62, esc, nit)); k = mix(k, vec3(.66,.42,.36)*(.7+.4*esc), max(uCapa.y, 0.)); diffuseColor.rgb = k*.56;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bump(normal, -vViewPosition, hEsc, .0075*${S.scale});'.replace('${S.scale}', S.scale.toFixed(3)))
      .replace('#include <opaque_fragment>', `{ float nl = dot(normal, uSun); outgoingLight += diffuseColor.rgb*directLight.color*vec3(.12,.04,.025)*max(0., .6-abs(nl)); }\n#include <opaque_fragment>`));
  // --- oreja con translucidez
  const ear = inject(new THREE.MeshStandardMaterial({ name: 'oreja', map: tex.skin, bumpMap: tex.skin, bumpScale: 1.5, roughness: .6, color: look.ear, side: THREE.DoubleSide }), null,
    f => f.replace('#include <common>', '#include <common>\nuniform vec3 uSun; uniform sampler2D uVenas; float vena;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n { float g = dot(diffuseColor.rgb, vec3(.33)); vec2 e = vec2((vMapUv.x-.5)*2., 1.-vMapUv.y); float canal = min(1., 1.25*exp(-pow(e.x-.04, 2.)/.030-pow(e.y-.31, 2.)/.020)), rr = length(vec2(e.x, e.y*2.-1.)); diffuseColor.rgb = mix(vec3(g)*vec3(1.12,.98,.86), diffuseColor.rgb, .30)*vec3(.96,.93,.84)*mix(.66, .98, smoothstep(0., .6, e.y))*mix(1., .05, canal)*mix(vec3(1.), vec3(.62,.50,.45), smoothstep(.80, 1., rr)*.8); vena = texture2D(uVenas, vec2(vMapUv.x, 1.-vMapUv.y)).r; diffuseColor.rgb *= mix(vec3(1.), vec3(.86,.52,.52), vena*.75); }')
      .replace('#include <opaque_fragment>', `float nl = dot(normal, uSun); vec3 tras = directLight.color+vec3(.10)*directLight.color.r;
      outgoingLight += diffuseColor.rgb*tras*(vec3(.27,.105,.050)*pow(max(0., -nl), .8)*(1.-.65*vena)+vec3(.05,.02,.012)*max(0., 1.-abs(nl)));
      #include <opaque_fragment>`));
  // --- ojo con párpado
  const eye = irisShader(new THREE.MeshPhysicalMaterial({ name: 'ojo', color: 0xffffff, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 4.5 }), U);

  // --- hebras individuales
  const hebra = inject(new THREE.MeshStandardMaterial({ name: 'hebra', roughness: .85, side: THREE.DoubleSide, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS + 'attribute vec2 aTira; attribute vec4 aRnd, aMech; uniform float uWid, uPix; varying vec4 vRnd; varying float vCov; varying vec3 vMech;')
      .replace('#include <beginnormal_vertex>', `vec3 n0 = normalize(normal), cb = normalize(_comb+1e-5); vec3 rq = position/uS; float t = aTira.x, vello = step(1.5, _mask.y);
        float guarda = step(.93, aRnd.x)*(1.-vello), hm = fract(aMech.w*57.31), hn = fract(aMech.w*91.73);            // uno de cada catorce es pelo de guarda: largo, oscuro y suelto
        vec3 mech = vec3(fract(aMech.w*13.7), hm, hn)-.5;
        vec3 dir = cb+mech*mix(.50, .15, vello)+(aRnd.xyz-.5)*mix(mix(.34, .60, guarda), .9, vello); dir -= n0*dot(dir, n0);
        float ln = uLen*_mask.x*mix((.60+.62*aRnd.w)*(.86+.28*hn)*mix(1., 1.55, guarda), 1., vello), lev = mix(mix(.70, 1.05, guarda)*(.65+.8*hm), .8, vello);
        vec3 junta = (aMech.xyz-n0*dot(aMech.xyz, n0))*mix(.20+.55*fract(aRnd.y*5.3), .10, guarda)*smoothstep(.12, .45, _mask.x)*t*(1.6-.6*t);
        vec3 off = (n0*(.86*t-.42*t*t)*lev+dir*(.26*t+.82*t*t))*ln+junta; vec3 objectNormal = normalize((n0*(.86-.84*t)*lev+dir*(.26+1.64*t))*ln+junta);
        vMech = vec3(length(aMech.xyz)/(.045*uS), aMech.w, guarda);`)
      .replace('#include <normal_vertex>', `vHair = normalize(transformedNormal); vec3 nS = n0;
        #ifdef USE_SKINNING
          nS = (skinMatrix*vec4(n0, 0.)).xyz;
        #endif
        transformedNormal = normalMatrix*nS+(vec3(fract(aMech.w*23.1), fract(aMech.w*37.7), fract(aMech.w*71.3))-.5)*.42*(1.-vello)*smoothstep(.15, .5, _mask.x); vNormal = normalize(transformedNormal);`)
      .replace('#include <begin_vertex>', 'vRest = position; vMask = _mask; vRestN = n0; vT = t; vRnd = aRnd; vec3 transformed = position+cuerpo(position, n0)+off+uIner*t*t*ln*(1.-vello);')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 sd = normalize(cross(vHair, normalize(mvPosition.xyz))); float w = uWid*mix(.62, 1., smoothstep(.2, .6, _mask.x))*mix(mix(1., 1.35, vMech.z), .55, vello)*(1.-.80*t*t), mn = -mvPosition.z*uPix*.62, ww = max(w, mn); vCov = w/ww; mvPosition.xyz += sd*aTira.y*ww; gl_Position = projectionMatrix*mvPosition; }`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + 'uniform float uGain, uFot; uniform vec3 uSun; varying float vT, vCov; varying vec3 vHair, vMech; varying vec4 vRnd;')
      .replace('#include <map_fragment>', `vec3 c;
        if (vMask.y > 1.5) c = vec3(.42,.33,.27); else { vec3 qo = vRest/uS;
          vec3 ft = pelt(vRest); c = ft*uGain*(.66+.55*vRnd.y)*(.90+.18*fract(vMech.y*7.7)); float liso = max(uCapa.x, uCapa.y), negro = step(.72, vRnd.z)*(1.-uCapa.y);                    // agutí: base gris, banda ocre, punta oscura
          vec3 ag = mix(c*vec3(.42,.40,.40), c*vec3(1.56,1.38,1.19), smoothstep(.36,.62,vT)*(1.-smoothstep(.84,1.,vT))); negro = max(negro*.75, vMech.z); ag = mix(ag, ag*.34, max(negro*.8, smoothstep(.86,1.,vT)*(1.-uCapa.y))); ag = mix(ag, c, liso);
          float bl = smoothstep(.15, .85, vMask.y+(vRnd.x-.5)*.4); c = mix(ag, uBelly*(.72+.5*vRnd.y), bl); vec3 qq = vRest/uS; c = mix(c, vec3(.50,.46,.425)*(.7+.5*vRnd.y), smoothstep(.80,.96,qq.z)*smoothstep(.545,.485,qq.y)*.65*(1.-uCapa.x)); c = cara(c, vRest);      // barbilla clara
          c *= mix(mix(.50, .20, smoothstep(.2, .5, vMask.x)), 1.14, smoothstep(.02, .72, vT))*mix(.55, 1., vMask.z)*mix(1.05, .84, clamp(vMech.x, 0., 1.)*(1.-vMech.z)); }
        diffuseColor.rgb = c; diffuseColor.a = clamp(vCov*1.05, .0, 1.)*(vMask.y > 1.5 ? .5 : 1.); { float d = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))+uFot*.61803399+vRnd.x*7.31+vRnd.z*3.17); if (diffuseColor.a < max(.20, d*.98+.01)) discard; diffuseColor.a = 1.; }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', HAIR_SPEC));
  const whisk = inject(new THREE.MeshStandardMaterial({ name: 'bigote', color: look.whisk, roughness: .35 }),
    v => v.replace('#include <common>', '#include <common>\nattribute vec3 _mask; uniform float uWhisk, uS, uPix;').replace('#include <project_vertex>', `#include <project_vertex>
 { mvPosition.xyz += normalize(transformedNormal)*(-mvPosition.z*uPix)*mix(.56, .20, _mask.x); gl_Position = projectionMatrix*mvPosition; }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed -= normal*uS*.0023*(1.-_mask.x);\n transformed.z += uWhisk*_mask.x*_mask.x*.13*uS; transformed.y += uWhisk*_mask.x*.03*uS;'));
  return { U, pelo: fur, guarda: guard, piel: skin, cola: tail, oreja: ear, ojo: eye, hebra, bigote: whisk,
    dedo: skin, una: new THREE.MeshStandardMaterial({ color: 0xb08a74, roughness: .35 }), diente: new THREE.MeshStandardMaterial({ color: 0xe2a94e, roughness: .3 }) };
}
