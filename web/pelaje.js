// Materiales: pelaje por capas (shell fur), pelos de guarda, piel, cola, orejas y ojos.
import * as THREE from 'three';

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
uniform float uBreath, uFat, uS, uTime, uLen, uShells;
varying vec3 vRest, vMask, vRestN; varying float vT; varying vec3 vHair;
vec3 cuerpo(vec3 p, vec3 n){                       // respiración y peso
  float z = p.z/uS, y = p.y/uS;
  float lomo = exp(-pow((z+.12)/.42, 2.)), panza = smoothstep(.75, .25, y)*exp(-pow((z+.18)/.48, 2.));
  return n*uS*(uBreath*lomo*.016 + uFat*(panza*.10+lomo*.035));
}`;
const PELT = `
uniform sampler2D uPelt; uniform vec3 uBelly; uniform float uS;
varying vec3 vRest, vMask, vRestN;
vec3 pelt(vec3 r){                                 // despliega la foto como una piel: raya dorsal en el centro
  vec3 q = r/uS; float a = abs(atan(q.x, q.y-.36))/3.14159;
  vec3 c = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)).rgb;
  vec3 d = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)*vec2(1.,2.7)+.37).rgb;
  c = mix(c, d, .4);
  return c;
}`;

export function makeMaterials(tex, S, look) {
  const U = { uBreath: { value: 0 }, uFat: { value: 0 }, uS: { value: S.scale }, uTime: { value: 0 }, uLen: { value: S.fur * S.scale },
    uShells: { value: 24 }, uPelt: { value: tex.pelt }, uBelly: { value: new THREE.Color(look.belly) }, uStrand: { value: tex.strand },
    uFreq: { value: look.freq }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSkin: { value: tex.skin }, uGain: { value: look.gain },
    uBlink: { value: 0 }, uEyeY: { value: new THREE.Vector2(0, 1) }, uWhisk: { value: 0 } };
  const inject = (m, v, f) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); v && (s.vertexShader = v(s.vertexShader)); f && (s.fragmentShader = f(s.fragmentShader)); }; m.customProgramCacheKey = () => m.name; return m; };
  const HAIR_SPEC = `
    { vec3 T = normalize(vHair), H = normalize(uSun + normalize(vViewPosition));
      float sp = sqrt(max(0., 1.-pow(dot(T,H),2.)));
      outgoingLight += (pow(sp, 60.)*.55 + pow(sp, 14.)*.16)*reflectedLight.directDiffuse*vMask.z*smoothstep(.2, 1., vT); }
    #include <opaque_fragment>`;

  // --- capas de pelo
  const fur = inject(new THREE.MeshStandardMaterial({ name: 'pelo', roughness: .82, metalness: 0, alphaToCoverage: true, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', `
      vRest = position; vMask = _mask; vRestN = normal; vT = 1.-float(gl_InstanceID)/(uShells-1.);
      float len = uLen*_mask.x; vec3 cb = normalize(_comb+1e-5);
      vec3 off = normal*(.92*vT-.34*vT*vT) + cb*(.18*vT+.95*vT*vT);
      vec3 transformed = position + cuerpo(position, normal) + off*len;
      vHair = normalize(normalMatrix*(normal*(.9-.7*vT)+cb*(.3+1.6*vT)));`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + `
      precision highp sampler3D; uniform sampler3D uStrand; uniform float uFreq, uGain, uShells; uniform vec3 uSun; varying float vT; varying vec3 vHair;`)
      .replace('#include <map_fragment>', `
      vec2 st = mix(texture(uStrand, vRest*uFreq*2.1).rg, texture(uStrand, vRest*uFreq).rg, smoothstep(.36, .62, vMask.x)); // pelo fino en la cara
      float thr = vT*.93, e = max(fwidth(st.r)*.75, .04);
      float cov = vT < .5/uShells ? 1. : smoothstep(thr-e, thr+e, st.r);
      cov *= smoothstep(.02, .07, vMask.x);
      if (cov < .12) discard;
      vec3 c = pelt(vRest); float lum = dot(c, vec3(.3,.6,.1));
      vec3 b = uBelly*(.75+.6*lum); c = mix(c*uGain, b, smoothstep(.15, .9, vMask.y+ (st.g-.5)*.35));
      c *= .52+.95*st.g;                                         // variación hebra a hebra
      c = mix(c, c*vec3(1.55,1.24,.80), smoothstep(.5,1.,vT)*smoothstep(.5,.75,st.g)*(1.-vMask.y)); // puntas ocres (agutí)
      c *= mix(.30, 1.12, smoothstep(0., .85, vT));              // raíz en sombra
      c *= mix(.58, 1., vMask.z);
      diffuseColor.rgb = c; diffuseColor.a = cov;`)
      .replace('#include <opaque_fragment>', HAIR_SPEC));

  // --- pelos de guarda
  const guard = inject(new THREE.MeshStandardMaterial({ name: 'guarda', roughness: .7, side: THREE.DoubleSide, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(_comb);')
      .replace('#include <begin_vertex>', `vRest = position; vMask = _mask; vRestN = _comb; vT = _mask.x; vHair = normalize(normalMatrix*vec3(0.,-.2,-1.));
      vec3 transformed = position + cuerpo(position, normalize(_comb));`),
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
    f => f.replace('#include <common>', '#include <common>\n' + PELT + TRI + 'float hSkin;')
      .replace('#include <map_fragment>', `vec3 sk = tri(vRest/uS*1.9, vRestN); hSkin = tri(vRest/uS*6., vRestN).g;
      sk = mix(vec3(dot(sk, vec3(.33))), sk, .8)*(.50+.62*hSkin); float pelo = smoothstep(.0, .22, vMask.x); vec3 q = vRest/uS;
      if (q.y > .60 && q.z > .45) pelo = max(pelo, .92);          // cerco del ojo oscuro
      vec3 und = mix(pelt(vRest)*.45, uBelly*.6, vMask.y);
      diffuseColor.rgb = mix(sk, und, pelo)*mix(.5, 1., vMask.z);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bump(normal, -vViewPosition, hSkin, .010*uS);'));

  const tail = new THREE.MeshStandardMaterial({ name: 'cola', map: tex.tail, bumpMap: tex.tail, bumpScale: 2.2, roughness: .62, color: look.tail });
  // --- oreja con translucidez
  const ear = inject(new THREE.MeshStandardMaterial({ name: 'oreja', map: tex.skin, bumpMap: tex.skin, bumpScale: 1.5, roughness: .6, color: look.ear, side: THREE.DoubleSide }), null,
    f => f.replace('#include <common>', '#include <common>\nuniform vec3 uSun;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n { float g = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, .62)*mix(.42, .80, smoothstep(0., .6, vMapUv.y)); }')
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb*vec3(1.,.42,.32)*pow(max(0., dot(-normal, uSun)), 1.5)*length(directLight.color)*.09;
      #include <opaque_fragment>`));
  // --- ojo con párpado
  const eye = inject(new THREE.MeshPhysicalMaterial({ name: 'ojo', color: 0x070505, roughness: .12, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.6 }),
    v => v.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = position;'),
    f => f.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform float uBlink; uniform vec2 uEyeY; float lid;')
      .replace('#include <map_fragment>', `float y = (vR.y-uEyeY.x)/uEyeY.y; lid = max(step(mix(1.1,-.12,uBlink), y), step(y, mix(-1.1,-.12,uBlink)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075,.05,.035), lid);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .8, lid);')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, totalDiffuse, lid);\n#include <opaque_fragment>'));
  const whisk = inject(new THREE.MeshStandardMaterial({ name: 'bigote', color: look.whisk, roughness: .35 }),
    v => v.replace('#include <common>', '#include <common>\nattribute vec3 _mask; uniform float uWhisk, uS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += uWhisk*_mask.x*_mask.x*.13*uS; transformed.y += uWhisk*_mask.x*.03*uS;'));
  return { U, pelo: fur, guarda: guard, piel: skin, cola: tail, oreja: ear, ojo: eye, bigote: whisk,
    una: new THREE.MeshStandardMaterial({ color: 0xd9bfae, roughness: .35 }), diente: new THREE.MeshStandardMaterial({ color: 0xe2a94e, roughness: .3 }) };
}
