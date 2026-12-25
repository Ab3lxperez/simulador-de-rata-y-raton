// Procesado de cámara: oclusión y sombras de contacto en pantalla, profundidad de campo, viñeta y grano.
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = `precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uPI; uniform vec2 uPx; uniform float uNear, uFar;
  float zv(vec2 u){ float d = texture2D(tDepth, u).x; return uNear*uFar/((uFar-uNear)*d-uFar); }       // z de vista (negativo)
  vec3 pos(vec2 u){ float z = zv(u); vec4 p = uPI*vec4(u*2.-1., 0., 1.); return p.xyz/p.z*z; }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }`;
export class Camara {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const small = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.a = small(); this.b = small(); const hdr = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.h0 = hdr(); this.h1 = hdr(); this.b0 = hdr(); this.b1 = hdr(); this.b2 = hdr(); this.b3 = hdr(); this.n = 0; this.size = new THREE.Vector2();
    const U = this.U = { tDepth: { value: this.main.depthTexture }, tColor: { value: this.main.texture }, tAO: { value: null }, uPI: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 60 }, uFocus: { value: 5 }, uK: { value: 13 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uP: { value: new THREE.Matrix4() }, uH: { value: 1 }, uDir: { value: new THREE.Vector2() }, tHist: { value: null }, tSrc: { value: null }, tB1: { value: null }, tB2: { value: null }, uPrev: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uMix: { value: 1 }, uJit: { value: new THREE.Vector2() } };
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
    // acumulación temporal: cada fotograma desplaza el muestreo una fracción de píxel y se funde con el historial reproyectado
    this.taa = mk(COMMON + `uniform sampler2D tColor, tAO, tHist; uniform mat4 uPrev, uCW; uniform float uMix; uniform vec2 uJit;
      vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1e-3,1.-max(c.r,max(c.g,c.b))); }
      vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
      void main(){ vec3 m1 = vec3(0.), m2 = vec3(0.), c0; float zc = -1e9; vec2 uz = vUv;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 u = vUv+vec2(float(i),float(j))*uPx; vec3 c = min(texture2D(tColor, u).rgb, vec3(14.)); if (i == 0 && j == 0) c0 = c; c = yc(tm(c)); m1 += c; m2 += c*c; float z = zv(u); if (z > zc) { zc = z; uz = u; } }
        m1 /= 9.; vec3 sg = sqrt(max(vec3(0.), m2/9.-m1*m1)); vec3 pv = pos(uz); vec4 q = uPrev*(uCW*vec4(pv, 1.)); vec2 ph = q.xy/q.w*.5+.5+(vUv-uz);
        vec3 c = yc(tm(c0)), h = c; float k = 1.; if (uMix < 1. && ph.x > 0. && ph.x < 1. && ph.y > 0. && ph.y < 1.) { h = yc(tm(texture2D(tHist, ph).rgb)); vec3 d = h-m1, e = abs(d)/(sg*1.15+1e-4); float f = max(e.x, max(e.y, e.z)); if (f > 1.) h = m1+d/f; k = clamp(uMix+.05*max(0., f-1.)+.35*min(1., length((ph-vUv)/uPx)*.02), uMix, .5); }
        gl_FragColor = vec4(itm(rg(mix(h, c, k))), 1.); }`);
    this.baja = mk(`precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -5; i <= 5; i++) { float k = exp(-float(i*i)*.11); s += min(texture2D(tSrc, vUv+uDir*float(i)).rgb, vec3(8.))*k; w += k; } gl_FragColor = vec4(s/w, 1.); }`);
    this.out = mk(COMMON + `uniform sampler2D tHist, tAO, tB1, tB2; uniform float uFocus, uK, uTime;
      float coc(float z){ return min(uK*abs(z-uFocus)/(z*uFocus), 15.); }
      vec3 col(vec2 u){ vec2 a = texture2D(tAO, u).xy; { float z0 = zv(u), zf = min(min(zv(u+vec2(uPx.x*3.,0.)), zv(u-vec2(uPx.x*3.,0.))), min(zv(u+vec2(0.,uPx.y*3.)), zv(u-vec2(0.,uPx.y*3.)))); a = mix(a, vec2(1.), smoothstep(.12, .6, z0-zf)); } vec3 c = min(texture2D(tHist, u).rgb, vec3(12.)); return c*pow(vec3(a.x), vec3(.92,1.04,1.16))*mix(1., a.y, .75); }
      void main(){ float z = -zv(vUv), c0 = coc(z), rad = .6, tot = 1.; vec3 s = col(vUv); float an = ign(gl_FragCoord.xy)*6.2832;
        for (int i = 0; i < 44; i++) { an += 2.39996; rad += .6*sqrt(1.)/sqrt(rad)*1.55; if (rad > 15.) break; vec2 u = vUv+vec2(cos(an), sin(an))*uPx*rad*uTimeScale; float zs = -zv(u), cs = coc(zs); if (zs > z) cs = min(cs, c0*2.); float m = smoothstep(rad-.6, rad+.6, cs); s += mix(s/tot, col(u), m); tot += 1.; }
        vec3 c = s/tot; if (c0 < 1.) { vec3 n4 = texture2D(tHist, vUv+vec2(uPx.x,0.)).rgb+texture2D(tHist, vUv-vec2(uPx.x,0.)).rgb+texture2D(tHist, vUv+vec2(0.,uPx.y)).rgb+texture2D(tHist, vUv-vec2(0.,uPx.y)).rgb, ce = texture2D(tHist, vUv).rgb; c *= clamp(1.+.55*(ce-n4*.25)/(ce+.05), .6, 1.6); }   // nitidez en la zona enfocada
        c = mix(c, texture2D(tB1, vUv).rgb*.55+texture2D(tB2, vUv).rgb*.45, .045); c = max(vec3(0.), c*1.05-.004); float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.10);
        vec2 q = vUv-.5; c *= 1.-dot(q,q)*.55;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (ign(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.018; }`.replace('uTimeScale', 'uEsc').replace('uniform float uFocus', 'uniform float uEsc, uFocus'), true); U.uEsc = { value: 1 };
  }
  resize() { this.r.getDrawingBufferSize(this.size); const { x, y } = this.size; this.main.setSize(x, y); this.a.setSize(x >> 1, y >> 1); this.b.setSize(x >> 1, y >> 1); this.h0.setSize(x, y); this.h1.setSize(x, y); this.b0.setSize(x >> 2, y >> 2); this.b1.setSize(x >> 2, y >> 2); this.b2.setSize(x >> 4, y >> 4); this.b3.setSize(x >> 4, y >> 4); this.n = 0; this.U.uPx.value.set(1 / x, 1 / y); this.U.uEsc.value = y / 1080; }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  render(scene, cam, focus, sun, t) {
    const { U, r } = this; const HA = (i, b) => { let f = 1, q = 0; while (i) { f /= b; q += f * (i % b); i = i / b | 0; } return q - .5; }, X = this.size.x, Y = this.size.y; cam.updateMatrixWorld(); const vp = (this.vp ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).clone(); this.k = (this.k || 0) % 16 + 1; cam.setViewOffset(X, Y, HA(this.k, 2), HA(this.k, 3), X, Y);
    U.uPI.value.copy(cam.projectionMatrixInverse); U.uP.value.copy(cam.projectionMatrix); U.uNear.value = cam.near; U.uFar.value = cam.far; U.uFocus.value = focus; U.uSun.value.copy(sun); U.uTime.value = t;
    r.setRenderTarget(this.main); r.render(scene, cam); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.pass(this.ao, this.a); U.tAO.value = this.a.texture; U.uDir.value.set(2 / this.size.x, 0); this.pass(this.blur, this.b); U.tAO.value = this.b.texture; U.uDir.value.set(0, 2 / this.size.y); this.pass(this.blur, this.a); U.tAO.value = this.a.texture;
    U.uCW.value.copy(cam.matrixWorld); U.uPrev.value.copy(this.prev || vp); U.uMix.value = this.n++ ? .11 : 1; U.tHist.value = this.h0.texture; this.pass(this.taa, this.h1); [this.h0, this.h1] = [this.h1, this.h0]; this.prev = vp; U.tHist.value = this.h0.texture;
    const des = (src, t1, t2) => { U.tSrc.value = src.texture; U.uDir.value.set(1.4 / t1.width, 0); this.pass(this.baja, t1); U.tSrc.value = t1.texture; U.uDir.value.set(0, 1.4 / t1.height); this.pass(this.baja, t2); }; des(this.h0, this.b0, this.b1); des(this.b1, this.b2, this.b3); U.tB1.value = this.b1.texture; U.tB2.value = this.b3.texture;
    this.pass(this.out, null); r.shadowMap.autoUpdate = auto; cam.clearViewOffset();
  }
}
