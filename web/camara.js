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
    const small = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.a = small(); this.b = small(); this.size = new THREE.Vector2();
    const U = this.U = { tDepth: { value: this.main.depthTexture }, tColor: { value: this.main.texture }, tAO: { value: null }, uPI: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 60 }, uFocus: { value: 5 }, uK: { value: 13 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uP: { value: new THREE.Matrix4() }, uH: { value: 1 }, uDir: { value: new THREE.Vector2() } };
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
    this.out = mk(COMMON + `uniform sampler2D tColor, tAO; uniform float uFocus, uK, uTime;
      float coc(float z){ return min(uK*abs(z-uFocus)/(z*uFocus), 15.); }
      vec3 col(vec2 u){ vec2 a = texture2D(tAO, u).xy; vec3 c = min(texture2D(tColor, u).rgb, vec3(12.)); return c*pow(vec3(a.x), vec3(.92,1.04,1.16))*mix(1., a.y, .75); }
      void main(){ float z = -zv(vUv), c0 = coc(z), rad = .6, tot = 1.; vec3 s = col(vUv); float an = ign(gl_FragCoord.xy)*6.2832;
        for (int i = 0; i < 44; i++) { an += 2.39996; rad += .6*sqrt(1.)/sqrt(rad)*1.55; if (rad > 15.) break; vec2 u = vUv+vec2(cos(an), sin(an))*uPx*rad*uTimeScale; float zs = -zv(u), cs = coc(zs); if (zs > z) cs = min(cs, c0*2.); float m = smoothstep(rad-.6, rad+.6, cs); s += mix(s/tot, col(u), m); tot += 1.; }
        vec3 c = s/tot; float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.10);
        vec2 q = vUv-.5; c *= 1.-dot(q,q)*.55;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (ign(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.018; }`.replace('uTimeScale', 'uEsc').replace('uniform float uFocus', 'uniform float uEsc, uFocus'), true); U.uEsc = { value: 1 };
  }
  resize() { this.r.getDrawingBufferSize(this.size); const { x, y } = this.size; this.main.setSize(x, y); this.a.setSize(x >> 1, y >> 1); this.b.setSize(x >> 1, y >> 1); this.U.uPx.value.set(1 / x, 1 / y); this.U.uEsc.value = y / 1080; }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  render(scene, cam, focus, sun, t) {
    const { U, r } = this; U.uPI.value.copy(cam.projectionMatrixInverse); U.uP.value.copy(cam.projectionMatrix); U.uNear.value = cam.near; U.uFar.value = cam.far; U.uFocus.value = focus; U.uSun.value.copy(sun); U.uTime.value = t;
    r.setRenderTarget(this.main); r.render(scene, cam); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.pass(this.ao, this.a); U.tAO.value = this.a.texture; U.uDir.value.set(2 / this.size.x, 0); this.pass(this.blur, this.b); U.tAO.value = this.b.texture; U.uDir.value.set(0, 2 / this.size.y); this.pass(this.blur, this.a); U.tAO.value = this.a.texture; this.pass(this.out, null); r.shadowMap.autoUpdate = auto;
  }
}
