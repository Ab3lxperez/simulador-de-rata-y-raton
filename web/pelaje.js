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
uniform float uBreath, uFat, uS, uTime, uLen, uShells; uniform vec3 uIner; uniform vec4 uMusc;
varying vec3 vRest, vMask, vRestN; varying float vT; varying vec3 vHair;
vec3 cuerpo(vec3 p, vec3 n){                       // respiración y peso
  float z = p.z/uS, y = p.y/uS;
  float lomo = exp(-pow((z+.12)/.42, 2.)), panza = smoothstep(.75, .25, y)*exp(-pow((z+.18)/.48, 2.));
  vec3 q = p/uS; float iz = step(0., q.x);          // hombros y muslos se tensan al empujar
  float hom = exp(-dot((q-vec3(sign(q.x)*.19,.50,.30))/vec3(.13,.17,.15), (q-vec3(sign(q.x)*.19,.50,.30))/vec3(.13,.17,.15)));
  float mus = exp(-dot((q-vec3(sign(q.x)*.27,.45,-.50))/vec3(.13,.20,.22), (q-vec3(sign(q.x)*.27,.45,-.50))/vec3(.13,.20,.22)));
  float ten = hom*mix(uMusc.y, uMusc.x, iz)+mus*mix(uMusc.w, uMusc.z, iz);
  float bamb = panza*(uIner.y*.10+uIner.x*sign(q.x)*.05);                       // la panza se bambolea
  return n*uS*(uBreath*lomo*.016 + uFat*(panza*.10+lomo*.035) + ten*.030 + bamb);
}`;
const PELT = `
uniform sampler2D uPelt; uniform vec3 uBelly; uniform float uS; uniform vec4 uCapa;     // negro, albino, tono, calidez
varying vec3 vRest, vMask, vRestN;
vec3 pelt(vec3 r){                                 // despliega la foto como una piel: raya dorsal en el centro
  vec3 q = r/uS; float a = abs(atan(q.x, q.y-.36))/3.14159;
  vec3 c = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)).rgb;
  vec3 d = texture2D(uPelt, vec2(.5+a*.62, q.z*.55)*vec2(1.,2.7)+.37).rgb;
  c = mix(c, d, .4);
  float l = dot(c, vec3(.3,.6,.1)); c = mix(vec3(l), c, .55+.75*uCapa.w)*uCapa.z;
  c = mix(c, vec3(l)*vec3(.27,.245,.235), uCapa.x); c = mix(c, vec3(.74,.70,.64)*(.72+l*1.1), uCapa.y);
  return c;
}`;

export function makeMaterials(tex, S, look) {
  const U = { uBreath: { value: 0 }, uFat: { value: 0 }, uS: { value: S.scale }, uTime: { value: 0 }, uLen: { value: S.fur * S.scale },
    uShells: { value: 24 }, uPelt: { value: tex.pelt }, uBelly: { value: new THREE.Color(look.belly) }, uStrand: { value: tex.strand },
    uFreq: { value: look.freq }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSkin: { value: tex.skin }, uGain: { value: look.gain }, uIner: { value: new THREE.Vector3() }, uMusc: { value: new THREE.Vector4() }, uCapa: { value: new THREE.Vector4(0, 0, 1, .5) }, uPelaje: { value: 1 },
    uWid: { value: .0021 * S.scale }, uPix: { value: .001 }, uWhisk: { value: 0 } };
  U.uVenas = { value: tex.venas };
  const inject = (m, v, f) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); v && (s.vertexShader = v(s.vertexShader)); f && (s.fragmentShader = f(s.fragmentShader)); }; m.customProgramCacheKey = () => m.name; return m; };
  // Dispersión en la fibra (Marschner simplificado): R = brillo blanco, TRT = brillo teñido, TT = luz que atraviesa a contraluz
  const HAIR_SPEC = `
    { vec3 T = normalize(vHair), Vv = normalize(vViewPosition), A = diffuseColor.rgb; float tl = dot(T,uSun), tv = dot(T,Vv), sl = sqrt(max(1e-3,1.-tl*tl)), sv = sqrt(max(1e-3,1.-tv*tv));
      float h = (asin(clamp(tl,-1.,1.))+asin(clamp(tv,-1.,1.)))*.5, cp = clamp((dot(uSun,Vv)-tl*tv)/(sl*sv), -1., 1.);
      float R = exp(-pow((h+.07)/.11, 2.))*sqrt(.5+.5*cp), TRT = exp(-pow((h-.10)/.20, 2.))*smoothstep(-.2, 1., cp), TT = exp(-pow((h+.03)/.16, 2.))*pow(max(0., -cp), 5.);
      vec3 lc = directLight.color*(vMask.z*smoothstep(.1, .9, vT));
      float cara = smoothstep(-.35, .35, dot(normalize(vNormal), uSun));
      outgoingLight += lc*(R*.030*cara + TRT*.30*cara*A + TT*.95*sqrt(A)*.35);
      float w = max(0., (dot(normalize(vNormal), uSun)+.45)/1.45)-max(0., dot(normalize(vNormal), uSun)); outgoingLight += lc*A*w*.28; }
    #include <opaque_fragment>`;

  // --- capas de pelo
  const fur = inject(new THREE.MeshStandardMaterial({ name: 'pelo', roughness: .82, metalness: 0, alphaToCoverage: true, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', `
      vRest = position; vMask = _mask; vRestN = normal; vT = 1.-float(gl_InstanceID)/(uShells-1.);
      float len = uLen*_mask.x; vec3 cb = normalize(_comb+1e-5);
      vec3 off = normal*(.92*vT-.34*vT*vT) + cb*(.18*vT+.95*vT*vT);
      vec3 transformed = position + cuerpo(position, normal) + (off+uIner*vT*vT*.8)*len;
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
      c = mix(c, c*vec3(1.55,1.24,.80), smoothstep(.5,1.,vT)*smoothstep(.5,.75,st.g)*(1.-vMask.y)*(1.-max(uCapa.x,uCapa.y))); // puntas ocres (agutí)
      c *= mix(.30, 1.12, smoothstep(0., .85, vT));              // raíz en sombra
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
      vec3 und = mix(pelt(vRest)*.45, uBelly*.6, vMask.y);
      diffuseColor.rgb = mix(sk, und, pelo)*mix(.5, 1., vMask.z);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bump(normal, -vViewPosition, hSkin, .011*uS);')
      .replace('#include <roughnessmap_fragment>', 'float trufa = smoothstep(1.02, 1.08, vRest.z/uS); float roughnessFactor = mix(mix(.72, .50, hFino), .26, trufa*desn);')
      .replace('#include <opaque_fragment>', `{ float nl = dot(normal, uSun); vec3 w = vec3(.50,.20,.12), wr = max(vec3(0.), (nl+w)/((1.+w)*(1.+w)))-max(0., nl);   // la luz se dispersa bajo la piel y sale rojiza
        outgoingLight += desn*diffuseColor.rgb*directLight.color*(max(vec3(0.), wr)*.32+vec3(.085,.022,.014)*pow(max(0.,-nl), 1.4)*vMask.z); }
      #include <opaque_fragment>`));

  const tail = new THREE.MeshStandardMaterial({ name: 'cola', map: tex.tail, bumpMap: tex.tail, bumpScale: 2.2, roughness: .62, color: look.tail });
  // --- oreja con translucidez
  const ear = inject(new THREE.MeshStandardMaterial({ name: 'oreja', map: tex.skin, bumpMap: tex.skin, bumpScale: 1.5, roughness: .6, color: look.ear, side: THREE.DoubleSide }), null,
    f => f.replace('#include <common>', '#include <common>\nuniform vec3 uSun; uniform sampler2D uVenas; float vena;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n { float g = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, .62)*mix(.42, .80, smoothstep(0., .6, vMapUv.y)); vena = texture2D(uVenas, vMapUv).r; diffuseColor.rgb *= mix(vec3(1.), vec3(.86,.52,.52), vena*.75); }')
      .replace('#include <opaque_fragment>', `float nl = dot(normal, uSun); vec3 tras = directLight.color+vec3(.10)*directLight.color.r;
      outgoingLight += diffuseColor.rgb*tras*(vec3(.30,.095,.060)*pow(max(0., -nl), .9)*(1.-.65*vena)+vec3(.05,.02,.012)*max(0., 1.-abs(nl)));
      #include <opaque_fragment>`));
  // --- ojo con párpado
  const eye = irisShader(new THREE.MeshPhysicalMaterial({ name: 'ojo', color: 0xffffff, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 4.5 }), U);

  // --- hebras individuales
  const hebra = inject(new THREE.MeshStandardMaterial({ name: 'hebra', roughness: .85, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: .75 }),
    v => v.replace('#include <common>', '#include <common>\n' + VERT_PARS + 'attribute vec2 aTira; attribute vec4 aRnd; uniform float uWid, uPix; varying vec4 vRnd; varying float vCov;')
      .replace('#include <beginnormal_vertex>', `vec3 n0 = normalize(normal), cb = normalize(_comb+1e-5); vec3 rq = position/uS; float t = aTira.x, vello = step(1.5, _mask.y);
        vec3 mech = sin(rq.yzx*vec3(31.,27.,37.)+sin(rq.zxy*19.)*1.7)+.6*sin(rq.zxy*vec3(83.,71.,77.));         // mechones
        vec3 dir = cb+mech*.17*(1.-vello)+(aRnd.xyz-.5)*mix(.42, .9, vello); dir -= n0*dot(dir, n0);
        float ln = uLen*_mask.x*mix(.70+.62*aRnd.w*aRnd.w+step(.94, aRnd.x)*.45, 1., vello); float lev = mix(1., .8, vello);
        vec3 off = (n0*(.92*t-.40*t*t)*lev+dir*(.18*t+.92*t*t))*ln; vec3 objectNormal = normalize(n0*(.92-.80*t)*lev+dir*(.18+1.84*t));`)
      .replace('#include <normal_vertex>', `vHair = normalize(transformedNormal); vec3 nS = n0;
        #ifdef USE_SKINNING
          nS = (skinMatrix*vec4(n0, 0.)).xyz;
        #endif
        transformedNormal = normalMatrix*nS; vNormal = normalize(transformedNormal);`)
      .replace('#include <begin_vertex>', 'vRest = position; vMask = _mask; vRestN = n0; vT = t; vRnd = aRnd; vec3 transformed = position+cuerpo(position, n0)+off+uIner*t*t*ln*(1.-vello);')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 sd = normalize(cross(vHair, normalize(mvPosition.xyz))); float w = uWid*mix(.62, 1., smoothstep(.2, .6, _mask.x))*mix(1., .55, vello)*(1.-.75*t*t), mn = -mvPosition.z*uPix*.62, ww = max(w, mn); vCov = w/ww; mvPosition.xyz += sd*aTira.y*ww; gl_Position = projectionMatrix*mvPosition; }`),
    f => f.replace('#include <common>', '#include <common>\n' + PELT + 'uniform float uGain; uniform vec3 uSun; varying float vT, vCov; varying vec3 vHair; varying vec4 vRnd;')
      .replace('#include <map_fragment>', `vec3 c;
        if (vMask.y > 1.5) c = vec3(.42,.33,.27); else {
          vec3 ft = pelt(vRest); c = ft*uGain*(.62+.75*vRnd.y); float liso = max(uCapa.x, uCapa.y), negro = step(.80, vRnd.z)*(1.-uCapa.y);                    // agutí: base gris, banda ocre, punta oscura
          vec3 ag = mix(c*.62, c*vec3(1.34,1.20,.98), smoothstep(.38,.62,vT)*(1.-smoothstep(.80,.98,vT))); ag = mix(ag, ag*.34, max(negro*.8, smoothstep(.86,1.,vT)*(1.-uCapa.y))); ag = mix(ag, c, liso);
          float bl = smoothstep(.15, .85, vMask.y+(vRnd.x-.5)*.4); c = mix(ag, uBelly*(.72+.5*vRnd.y), bl); c *= mix(.42, 1.08, smoothstep(0., .6, vT))*mix(.58, 1., vMask.z); }
        diffuseColor.rgb = c; diffuseColor.a = clamp(vCov*1.05, .0, 1.)*(vMask.y > 1.5 ? .5 : 1.); if (diffuseColor.a < .05) discard;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', HAIR_SPEC));
  const whisk = inject(new THREE.MeshStandardMaterial({ name: 'bigote', color: look.whisk, roughness: .35 }),
    v => v.replace('#include <common>', '#include <common>\nattribute vec3 _mask; uniform float uWhisk, uS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed -= normal*uS*.0023*(1.-_mask.x);\n transformed.z += uWhisk*_mask.x*_mask.x*.13*uS; transformed.y += uWhisk*_mask.x*.03*uS;'));
  return { U, pelo: fur, guarda: guard, piel: skin, cola: tail, oreja: ear, ojo: eye, hebra, bigote: whisk,
    una: new THREE.MeshStandardMaterial({ color: 0xd9bfae, roughness: .35 }), diente: new THREE.MeshStandardMaterial({ color: 0xe2a94e, roughness: .3 }) };
}
