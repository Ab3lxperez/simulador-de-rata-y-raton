// Procesado de cámara: oclusión y sombras de contacto en pantalla, profundidad de campo, viñeta y grano.
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = `precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uPI; uniform vec2 uPx; uniform float uNear, uFar;
  float zv(vec2 u){ float d = texture2D(tDepth, u).x; return uNear*uFar/((uFar-uNear)*d-uFar); }       // z de vista (negativo)
  vec3 pos(vec2 u){ float z = zv(u); vec4 p = uPI*vec4(u*2.-1., 0., 1.); return p.xyz/p.z*z; }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }`;
const MAXB = 14, DET = 3;                          // DET: animales más próximos cuyo historial sigue hueso a hueso
const HUESOS = [['hips', 0, -.06, -.12, .27], ['spine', 0, -.12, .05, .27], ['chest', 0, -.06, .05, .23], ['neck', 0, 0, 0, .19], ['head', 0, -.06, .18, .20], ['legUL', .04, -.10, .04, .17], ['legUR', -.04, -.10, .04, .17], ['legLL', 0, -.09, -.04, .10], ['legLR', 0, -.09, -.04, .10], ['armUL', .02, -.10, 0, .12], ['armUR', -.02, -.10, 0, .12]], NH = HUESOS.length;
const inv = new THREE.Matrix4(), dm = new THREE.Matrix4(), pt = new THREE.Vector3();
export class Camara {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const small = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.a = small(); this.b = small(); const hdr = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.h0 = hdr(); this.h1 = hdr(); this.b0 = hdr(); this.b1 = hdr(); this.b2 = hdr(); this.b3 = hdr(); this.n = 0; this.size = new THREE.Vector2();
    const U = this.U = { tDepth: { value: this.main.depthTexture }, tColor: { value: this.main.texture }, tAO: { value: null }, uPI: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 60 }, uFocus: { value: 5 }, uK: { value: 12 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uP: { value: new THREE.Matrix4() }, uH: { value: 1 }, uDir: { value: new THREE.Vector2() }, tHist: { value: null }, tSrc: { value: null }, tB1: { value: null }, tB2: { value: null }, uPrev: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uMix: { value: 1 }, uJit: { value: new THREE.Vector2() }, uPxA: { value: new THREE.Vector2() }, uRs: { value: 1 }, uBand: { value: new THREE.Vector2(1, 1) }, uNm: { value: 0 }, uBola: { value: Array.from({ length: MAXB }, () => new THREE.Vector4()) }, uMov: { value: Array.from({ length: MAXB }, () => new THREE.Vector4()) }, uGiro: { value: new Float32Array(MAXB) }, uHue: { value: Array.from({ length: DET * NH }, () => new THREE.Vector4()) }, uDel: { value: Array.from({ length: DET * NH * 3 }, () => new THREE.Vector4()) }, tComp: { value: null } };
    this.comp = hdr(); this.rs = 1; this.ant = new Map();
    const mk = (f, tm) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: !!tm });
    this.ao = mk(COMMON + `uniform mat4 uP; uniform vec3 uSun; uniform float uH;
      void main(){ vec3 p = pos(vUv); vec3 l = pos(vUv-vec2(uPx.x,0.)), r = pos(vUv+vec2(uPx.x,0.)), d = pos(vUv-vec2(0.,uPx.y)), u = pos(vUv+vec2(0.,uPx.y));
        vec3 dx = abs(l.z-p.z) < abs(r.z-p.z) ? p-l : r-p, dy = abs(d.z-p.z) < abs(u.z-p.z) ? p-d : u-p; vec3 n = normalize(cross(dx, dy));
        float R = clamp(-p.z*.055, .07, .42), px = R*uP[1][1]*.5/-p.z, j = ign(gl_FragCoord.xy), o = 0.;
        for (int i = 0; i < 16; i++) { float k = (float(i)+j)/16., an = float(i)*2.39996+j*6.2832; vec2 uv = vUv+vec2(cos(an)*uPx.x/uPx.y, sin(an))*px*sqrt(k); vec3 v = pos(uv)-p; float dd = length(v)+1e-4;
          o += max(0., dot(n, v)/dd-.10)*smoothstep(R*2., R*.4, dd); }
        o = 1.-clamp(o/16.*2.1, 0., 1.);
        float sh = 1., st = clamp(-p.z*.02, .012, .07); vec3 q = p+n*st*.35;                    // sombra de contacto: marcha corta hacia el sol
        for (int i = 1; i <= 9; i++) { vec3 s = q+uSun*st*(float(i)-.8+j)*.55; vec4 c = uP*vec4(s, 1.); vec2 uv = c.xy/c.w*.5+.5; float dz = zv(uv)-s.z; if (dz > st*.12 && dz < st*2.6) { sh = min(sh, .45+.055*float(i)); } }
        gl_FragColor = vec4(o, sh, 0., 1.); }`);
    this.blur = mk(COMMON + `uniform sampler2D tAO; uniform vec2 uDir; void main(){ float z = zv(vUv), w = 0.; vec2 s = vec2(0.); for (int i = -3; i <= 3; i++) { vec2 u = vUv+uDir*float(i); float k = exp(-float(i*i)*.12)*exp(-abs(zv(u)-z)/(-z*.012)); s += texture2D(tAO, u).xy*k; w += k; } gl_FragColor = vec4(s/w, 0., 1.); }`);
    // reconstrucción temporal: la escena se dibuja a resolución rs y se acumula a la nativa. Cada animal arrastra su propio historial,
    // así el pelo no deja estela al andar; el historial se lee con Catmull-Rom para que no se ablande fotograma a fotograma.
    this.taa = mk(COMMON + `uniform sampler2D tColor, tHist; uniform mat4 uPrev, uCW; uniform float uMix, uRs; uniform vec2 uJit, uPxA; uniform int uNm; uniform vec4 uBola[${MAXB}], uMov[${MAXB}]; uniform float uGiro[${MAXB}]; uniform vec4 uHue[${DET * NH}], uDel[${DET * NH * 3}];
      vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1e-3,1.-max(c.r,max(c.g,c.b))); }
      vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
      vec3 hist(vec2 uv){ vec2 p = uv/uPxA, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w = w1+w2, a = (c-1.)*uPxA, b = (c+w2/w)*uPxA, d = (c+2.)*uPxA;
        vec4 s = vec4(texture2D(tHist, vec2(b.x,a.y)).rgb, 1.)*w.x*w0.y+vec4(texture2D(tHist, vec2(a.x,b.y)).rgb, 1.)*w0.x*w.y+vec4(texture2D(tHist, b).rgb, 1.)*w.x*w.y+vec4(texture2D(tHist, vec2(d.x,b.y)).rgb, 1.)*w3.x*w.y+vec4(texture2D(tHist, vec2(b.x,d.y)).rgb, 1.)*w.x*w3.y; return max(vec3(0.), s.rgb/s.a); }
      void main(){ vec2 ip = (vUv-uJit)/uPx, ce = floor(ip)+.5; vec3 m1 = vec3(0.), m2 = vec3(0.), cu = vec3(0.); float zc = -1e9, ws = 0., rea = 0.; vec2 uz = vUv;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 q = ce+vec2(float(i),float(j)), u = q*uPx, d = q-ip; vec4 tc = texture2D(tColor, u); rea = max(rea, tc.a-1.); vec3 c = yc(tm(min(tc.rgb, vec3(14.)))); float w = exp(-2.9*dot(d,d)); cu += c*w; ws += w; m1 += c; m2 += c*c; float z = zv(u); if (z > zc) { zc = z; uz = u; } }
        cu /= ws; m1 /= 9.; vec3 sg = sqrt(max(vec3(0.), m2/9.-m1*m1)); vec2 dc = (ce-ip)/uRs; float conf = exp(-1.1*dot(dc,dc));
        vec3 W = (uCW*vec4(pos(uz), 1.)).xyz, Wp = W; float mejor = 1.; int an = -1; 
        for (int i = 0; i < ${MAXB}; i++) { if (i >= uNm) break; vec3 e = W-uBola[i].xyz; float R = uBola[i].w, q = length(e*vec3(1.,1.3,1.))/R; if (q < mejor && W.y > uMov[i].w+.05*R) { mejor = q; an = i; float cg = cos(uGiro[i]), s = sin(uGiro[i]); Wp = uBola[i].xyz+uMov[i].xyz+vec3(e.x*cg+e.z*s, e.y, -e.x*s+e.z*cg); } }
        if (an >= 0 && an < ${DET}) { vec4 s = vec4(0.); vec4 P = vec4(W, 1.); for (int i = 0; i < ${NH}; i++) { int b = an*${NH}+i; vec3 e = W-uHue[b].xyz; float w = exp(-dot(e,e)/(uHue[b].w*uHue[b].w)); s += vec4(dot(uDel[b*3],P), dot(uDel[b*3+1],P), dot(uDel[b*3+2],P), 1.)*w; } if (s.w > 1e-4) Wp = mix(Wp, s.xyz/s.w, smoothstep(1e-4, .01, s.w)); }
        vec4 q = uPrev*vec4(Wp, 1.); vec2 ph = q.xy/q.w*.5+.5+(vUv-uz);
        vec3 h = cu; float k = 1.; if (uMix < 1. && ph.x > 0. && ph.x < 1. && ph.y > 0. && ph.y < 1.) { h = yc(tm(hist(ph))); vec3 d = h-m1, e = abs(d)/(sg*1.25+1e-4); float f = max(e.x, max(e.y, e.z)); if (f > 1.) h = m1+d/f;
          k = clamp(uMix*mix(.25, 1.25, conf)+.05*clamp(f-1., 0., 4.), .02, .5); k = max(k, .34*clamp(rea, 0., 1.)); }
        gl_FragColor = vec4(itm(rg(mix(h, cu, k))), 1.); }`);
    // luz final por píxel (oclusión incluida) con la distancia en alfa: el desenfoque la lee de un solo golpe
    this.junta = mk(COMMON + `uniform sampler2D tHist, tAO; void main(){ vec2 u = vUv, a = texture2D(tAO, u).xy; float z0 = zv(u), zf = min(min(zv(u+vec2(uPx.x*3.,0.)), zv(u-vec2(uPx.x*3.,0.))), min(zv(u+vec2(0.,uPx.y*3.)), zv(u-vec2(0.,uPx.y*3.)))); a = mix(a, vec2(1.), smoothstep(.12, .6, z0-zf)); vec3 c = min(texture2D(tHist, u).rgb, vec3(12.)); gl_FragColor = vec4(c*pow(vec3(a.x), vec3(.92,1.04,1.16))*mix(1., a.y, .75), min(-z0, 60.)); }`);
    this.baja = mk(`precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -5; i <= 5; i++) { float k = exp(-float(i*i)*.11); s += min(texture2D(tSrc, vUv+uDir*float(i)).rgb, vec3(8.))*k; w += k; } gl_FragColor = vec4(s/w, 1.); }`);
    this.out = mk(`precision highp float; varying vec2 vUv; uniform sampler2D tComp, tB1, tB2; uniform vec2 uPxA, uBand; uniform float uEsc, uK, uTime;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
      float coc(float z){ float f = clamp(z, uBand.x, uBand.y); return min(uK*abs(z-f)/(z*f), 13.); }            // todo lo que cae en la banda está nítido
      void main(){ vec4 o = texture2D(tComp, vUv); float z = o.a, c0 = coc(z); vec3 c = o.rgb; float mx = c0;
        for (int i = 0; i < 6; i++) { float a = float(i)*1.0472; mx = max(mx, min(coc(texture2D(tComp, vUv+vec2(cos(a),sin(a))*uPxA*uEsc*5.).a), 13.)); }
        if (mx > .75) { float rad = .6, tot = 1.; vec3 s = c; float an = ign(gl_FragCoord.xy)*6.2832;
          for (int i = 0; i < 40; i++) { an += 2.39996; rad += .93/sqrt(rad); if (rad > 13.) break; vec4 q = texture2D(tComp, vUv+vec2(cos(an), sin(an))*uPxA*rad*uEsc); float cs = coc(q.a); if (q.a > z) cs = min(cs, c0*2.); float m = smoothstep(rad-.6, rad+.6, cs); s += mix(s/tot, q.rgb, m); tot += 1.; } c = s/tot; }
        // nitidez adaptada al contraste: marca cada pelo sin halos
        float en = 1.-smoothstep(.4, 1.4, c0); if (en > 0.) { vec3 n = texture2D(tComp, vUv+vec2(0.,uPxA.y)).rgb, e = texture2D(tComp, vUv+vec2(uPxA.x,0.)).rgb, w = texture2D(tComp, vUv-vec2(uPxA.x,0.)).rgb, b = texture2D(tComp, vUv-vec2(0.,uPxA.y)).rgb;
          const vec3 L = vec3(.25,.6,.15); float l0 = dot(o.rgb,L), l1 = dot(n,L), l2 = dot(e,L), l3 = dot(w,L), l4 = dot(b,L), mi = min(l0, min(min(l1,l2), min(l3,l4))), ma = max(l0, max(max(l1,l2), max(l3,l4)));
          float g = l0+(l0-(l1+l2+l3+l4)*.25)*.72; g = clamp(g, mi*.86, ma*1.10); c *= mix(1., (g+.002)/(l0+.002), en); }
        c = mix(c, texture2D(tB1, vUv).rgb*.55+texture2D(tB2, vUv).rgb*.45, .035); c = max(vec3(0.), c*1.05-.004); float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.10);
        vec2 q = vUv-.5; c *= 1.-dot(q,q)*.5;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (ign(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.012; }`, true); U.uEsc = { value: 1 };
  }
  escala(rs) { this.rs = rs; this.resize(true); }                       // rs: fracción de la resolución nativa a la que se dibuja la escena
  resize(solo) { this.r.getDrawingBufferSize(this.size); const { x: X, y: Y } = this.size, x = Math.round(X * this.rs), y = Math.round(Y * this.rs), U = this.U; this.sx = x; this.sy = y; this.main.setSize(x, y); this.a.setSize(x >> 1, y >> 1); this.b.setSize(x >> 1, y >> 1); U.uPx.value.set(1 / x, 1 / y); U.uRs.value = x / X; if (solo && this.n) return;
    this.h0.setSize(X, Y); this.h1.setSize(X, Y); this.comp.setSize(X, Y); this.b0.setSize(X >> 3, Y >> 3); this.b1.setSize(X >> 3, Y >> 3); this.b2.setSize(X >> 5, Y >> 5); this.b3.setSize(X >> 5, Y >> 5); this.n = 0; U.uPxA.value.set(1 / X, 1 / Y); U.uEsc.value = Y / 1080; }
  // movimiento rígido de cada animal desde el fotograma anterior (posición y giro)
  mover(L) { const U = this.U; let i = 0; const v = new Map(); for (const a of L) { const y = a.pos.y, p = this.ant.get(a) || { x: a.pos.x, y, z: a.pos.z, w: a.yaw }; const yo = { x: a.pos.x, y, z: a.pos.z, w: a.yaw, m: p.m }; v.set(a, yo); if (!a.group.visible || i >= MAXB) continue; const sw = a.sw; U.uBola.value[i].set(a.pos.x, y + .45 * sw, a.pos.z, 1.55 * sw); U.uMov.value[i].set(p.x - a.pos.x, p.y - y, p.z - a.pos.z, y); U.uGiro.value[i] = p.w - a.yaw;
      if (i < DET && !a.bones) { yo.m = null; for (let j = 0; j < NH; j++) U.uHue.value[i * NH + j].set(0, -99, 0, .01); } else if (i < DET) { a.group.updateMatrixWorld(true); const M = yo.m = p.m || HUESOS.map(() => null); HUESOS.forEach(([b, x, yy, z, r], j) => { const w = a.bones[b].matrixWorld, k = i * NH + j; pt.set(x, yy, z).multiplyScalar(a.s).applyMatrix4(w); U.uHue.value[k].set(pt.x, pt.y, pt.z, r * sw);
        dm.copy(M[j] || w).multiply(inv.copy(w).invert()); const e = dm.elements; for (let f = 0; f < 3; f++) U.uDel.value[k * 3 + f].set(e[f], e[f + 4], e[f + 8], e[f + 12]); (M[j] ||= new THREE.Matrix4()).copy(w); }); } else yo.m = null; i++; } U.uNm.value = i; this.ant = v; }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  render(scene, cam, banda, sun, t) {
    const { U, r } = this; const HA = (i, b) => { let f = 1, q = 0; while (i) { f /= b; q += f * (i % b); i = i / b | 0; } return q - .5; }, X = this.sx, Y = this.sy; cam.updateMatrixWorld(); const vp = (this.vp ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).clone(); this.k = (this.k || 0) % 32 + 1; const jx = HA(this.k, 2), jy = HA(this.k, 3); cam.setViewOffset(X, Y, jx, jy, X, Y); U.uJit.value.set(jx / X, -jy / Y);
    U.uPI.value.copy(cam.projectionMatrixInverse); U.uP.value.copy(cam.projectionMatrix); U.uNear.value = cam.near; U.uFar.value = cam.far; U.uBand.value.copy(banda); U.uSun.value.copy(sun); U.uTime.value = t;
    r.setRenderTarget(this.main); r.render(scene, cam); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.pass(this.ao, this.a); U.tAO.value = this.a.texture; U.uDir.value.set(2 / X, 0); this.pass(this.blur, this.b); U.tAO.value = this.b.texture; U.uDir.value.set(0, 2 / Y); this.pass(this.blur, this.a); U.tAO.value = this.a.texture;
    U.uCW.value.copy(cam.matrixWorld); U.uPrev.value.copy(this.prev || vp); U.uMix.value = this.n++ ? .085 : 1; U.tHist.value = this.h0.texture; this.pass(this.taa, this.h1); [this.h0, this.h1] = [this.h1, this.h0]; this.prev = vp; U.tHist.value = this.h0.texture;
    const des = (src, t1, t2) => { U.tSrc.value = src.texture; U.uDir.value.set(1.4 / t1.width, 0); this.pass(this.baja, t1); U.tSrc.value = t1.texture; U.uDir.value.set(0, 1.4 / t1.height); this.pass(this.baja, t2); }; des(this.h0, this.b0, this.b1); des(this.b1, this.b2, this.b3); U.tB1.value = this.b1.texture; U.tB2.value = this.b3.texture;
    this.pass(this.junta, this.comp); U.tComp.value = this.comp.texture; this.pass(this.out, null); r.shadowMap.autoUpdate = auto; cam.clearViewOffset();
  }
}
