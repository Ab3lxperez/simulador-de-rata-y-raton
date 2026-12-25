// Párpados modelados: dos casquetes que giran sobre el globo ocular, con borde húmedo.
import * as THREE from 'three';
export function buildLids(eyeMesh, headRest, skinTex, dark) {
  const P = eyeMesh.geometry.attributes.position, group = new THREE.Group(), lids = [], v = new THREE.Vector3();
  const skin = new THREE.MeshStandardMaterial({ color: dark, bumpMap: skinTex, bumpScale: 1.2, roughness: .62, side: THREE.DoubleSide }), wet = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(dark).multiplyScalar(.45), roughness: .16, clearcoat: 1, clearcoatRoughness: .08 });
  for (const sg of [1, -1]) {
    const b = new THREE.Box3(); for (let i = 0; i < P.count; i++) if (P.getX(i) * sg > 0) b.expandByPoint(v.fromBufferAttribute(P, i));
    const c = b.getCenter(new THREE.Vector3()), r = (b.max.y - b.min.y) / 2, eye = new THREE.Group(); eye.position.copy(c).sub(headRest);
    eye.lookAt(eye.position.clone().add(new THREE.Vector3(sg, .22, .42)));                // +Z local = hacia donde mira
    for (const up of [1, -1]) {
      const lid = new THREE.Group(), cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.045, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), skin), rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, r * .045, 8, 56).rotateX(Math.PI / 2), wet);
      if (up < 0) cap.rotation.x = Math.PI; cap.receiveShadow = true; lid.add(cap, rim); eye.add(lid); lids.push({ lid, up });
    }
    group.add(eye);
  }
  // k = 0 abierto, 1 cerrado
  return { group, skin, set(k) { for (const { lid, up } of lids) lid.rotation.x = -up * THREE.MathUtils.lerp(up > 0 ? .86 : .98, up > 0 ? -.10 : .10, k); } };
}
export function irisShader(m, U) {                     // iris pardo oscuro con pupila y limbo; la córnea la pone el clearcoat
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR, vNo; uniform vec3 uSun; uniform vec4 uCapa;').replace('#include <opaque_fragment>', `{ vec3 rf = reflect(-normalize(vViewPosition), normalize(vNormal)), vt = normalize(vec3(-.35,.62,.70)), vx = normalize(cross(vt, vec3(0.,1.,0.))), vy = cross(vx, vt);   // reflejo de ventana con travesaño
        vec2 q = vec2(dot(rf,vx), dot(rf,vy))/max(.2, dot(rf,vt)); float cr = smoothstep(.27,.20,abs(q.x))*smoothstep(.36,.29,abs(q.y))*smoothstep(.012,.035,abs(q.x))*step(0.,dot(rf,vt)); outgoingLight += (vec3(.10)+directLight.color*.16)*cr; }
      #include <opaque_fragment>`).replace('#include <map_fragment>', `
      vec3 mira = normalize(vec3(sign(vR.x), .22, .42)), no = normalize(vNo); float a = acos(clamp(dot(no, mira), -1., 1.));
      vec3 e1 = normalize(cross(mira, vec3(0.,1.,0.))), e2 = cross(e1, mira); float an = atan(dot(no,e1), dot(no,e2));
      float fib = .7+.3*sin(an*46.+sin(an*13.)*2.)*sin(an*19.);
      vec3 iris = mix(vec3(.020,.007,.003), vec3(.006,.003,.002), smoothstep(.55, 1.05, a))*fib;
      iris = mix(iris, vec3(.15,.012,.016)*fib, uCapa.y); diffuseColor.rgb = mix(mix(vec3(.0025), vec3(.05,.002,.003), uCapa.y), iris, smoothstep(.40, .50, a)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03,.018,.014), smoothstep(1.15, 1.35, a));`); };
  m.customProgramCacheKey = () => 'iris'; return m;
}
export function veinTexture() {                        // red de venas de la oreja: R = vena
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.lineCap = 'round';
  const br = (px, py, a, w, l) => { if (w < .5 || l < 6) return; for (let i = 0; i < l; i++) { const nx = px + Math.cos(a) * 5, ny = py + Math.sin(a) * 5; x.strokeStyle = `rgba(255,255,255,${Math.min(.8, .22 + w * .09)})`; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; a += (Math.random() - .5) * .22; if (Math.random() < .10) br(px, py, a + (Math.random() < .5 ? -1 : 1) * (.4 + Math.random() * .5), w * .62, l * .6); } br(px, py, a + .4, w * .7, l * .6); br(px, py, a - .4, w * .7, l * .6); };
  for (const [px, a] of [[200, -2.0], [256, -1.55], [312, -1.15]]) br(px, 512, a, 6, 34);
  x.filter = 'blur(1.5px)'; x.drawImage(c, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
