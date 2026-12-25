// Terrario: luces, serrín, madera, bebedero, refugios, rueda y alimentos.
import * as THREE from 'three';
import { prepara } from './mordiscos.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import apartamento from './luz/apartment.exr.js';                 // HDRI de Poly Haven (CC0), vía @pmndrs/assets
import { ventana, tronco, grano, barro, serrin, ondas } from './detalle.js';
// jaula de 33,6 x 22,4: cuatro veces la superficie de la anterior
export const HALF = { x: 16.8, z: 11.2 };
// sitio de cada cosa: tronco, maceta, rueda, bebederos y hormiguero
export const SITIO = { tronco: { x: 11.3, z: -9.65 }, maceta: { x: 14.55, z: 5.85 }, rueda: { x: -10.9, z: -9.9 }, agua: [{ x: -9.3, z: 5.0 }, { x: 7.2, z: -1.6 }], nido: { x: -15.9, z: 10.4 } };
// piedras [x, z, radio, color]: junto a las paredes, las de la maceta y otras sueltas que sirven de escondite
export const PIEDRAS = [[.4, -10.3, .55, 0x77736c], [1.15, -10.55, .32, 0x8a7f70], [-1.0, -10.6, .24, 0x67655f], [15.62, 5.8, .40, 0x6f6b63], [15.7, 5.12, .27, 0x857a6b], [15.68, 6.45, .27, 0x67655f], [-16.3, -.25, .46, 0x746e66], [-16.2, .5, .28, 0x8a7f70], [3.5, -3.1, .46, 0x6d6a65], [4.12, -2.82, .24, 0x857a6b], [1.3, 10.6, .36, 0x77736c],
  [-4.6, -3.4, .62, 0x716b62], [-3.75, -3.05, .32, 0x857a6b], [3.6, 6.4, .52, 0x6f6b63], [4.35, 6.75, .28, 0x8a7f70], [-13.2, -3.4, .50, 0x67655f], [13.6, -3.2, .44, 0x77736c], [-3.8, 7.6, .34, 0x746e66], [9.3, 9.9, .40, 0x6d6a65], [-6.6, -10.6, .36, 0x857a6b]];
const M = (o) => new THREE.MeshStandardMaterial(o), rnd = (a, b) => a + Math.random() * (b - a);
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };

export function buildWorld(scene, renderer, T, low) {
  // luz ambiente: interior real fotografiado en alto rango dinámico
  const raw = atob(apartamento.split(',')[1]), buf = Uint8Array.from(raw, c => c.charCodeAt(0)).buffer, ex = new EXRLoader().parse(buf), hdr = new THREE.DataTexture(ex.data, ex.width, ex.height, ex.format, ex.type); hdr.mapping = THREE.EquirectangularReflectionMapping; hdr.colorSpace = THREE.LinearSRGBColorSpace; hdr.minFilter = hdr.magFilter = THREE.LinearFilter; hdr.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromEquirectangular(hdr).texture; pmrem.dispose(); hdr.dispose();
  const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(Math.min(6144, renderer.capabilities.maxTextureSize)); const sc = sun.shadow.camera; sc.near = -24; sc.far = 40; sun.shadow.bias = -.00028; sun.shadow.normalBias = .03;
  const hemi = new THREE.HemisphereLight(0xdfe9ff, 0x8a6a48, .5), lamp = new THREE.PointLight(0xffc890, 0, 46, 1.5); lamp.position.set(4.4, 7.5, .5); const marco = ventana(); marco.scale.setScalar(2.7); scene.add(sun, sun.target, hemi, lamp, marco);

  // suelo de serrín
  const bed = T.bedding; bed.wrapS = bed.wrapT = THREE.RepeatWrapping; bed.repeat.set(8.4, 5.6);
  const fg = new THREE.PlaneGeometry(HALF.x * 2, HALF.z * 2, 252, 168).rotateX(-Math.PI / 2), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), z = fp.getZ(i), e = Math.max(Math.abs(x) / HALF.x, Math.abs(z) / HALF.z); fp.setY(i, -.03 + .025 * Math.sin(x * 2.3 + z) * Math.cos(z * 2.9 - x) + .22 * Math.pow(Math.max(0, e - .84) / .16, 2)); } fg.computeVertexNormals();
  const floor = mesh(fg, M({ map: bed, bumpMap: bed, bumpScale: 5, roughness: .95, color: 0xb9a78f })); floor.castShadow = false; scene.add(floor);
  // detalle fino que solo aparece de cerca: fibras y poros de la madera
  const fibra = (m, largo) => { const f0 = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f0?.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFi;').replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\n mat3 mi = mat3(instanceMatrix); vFi = transformed*vec3(length(mi[0]),length(mi[1]),length(mi[2]))+instanceMatrix[3].xzx*7.;\n#else\n vFi = transformed;\n#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFi; float hf(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); } float nf(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hf(i),hf(i+vec3(1,0,0)),f.x),mix(hf(i+vec3(0,1,0)),hf(i+vec3(1,1,0)),f.x),f.y),mix(mix(hf(i+vec3(0,0,1)),hf(i+vec3(1,0,1)),f.x),mix(hf(i+vec3(0,1,1)),hf(i+vec3(1,1,1)),f.x),f.y),f.z); } float fib;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ float w = length(fwidth(vFi)), k = smoothstep(.016, .003, w); fib = 0.; if (k > 0.) { ${largo ? 'vec3 q = vFi*vec3(9.,520.,520.); fib = nf(q)*.6+nf(q*vec3(3.,.45,.45))*.7-.62;' : 'fib = nf(vFi*vec3(70.,60.,150.))*.6+nf(vFi.zyx*vec3(260.,200.,120.))*.45+nf(vFi*31.)*.45-.75;'} fib *= k; diffuseColor.rgb *= 1.+fib*${largo ? '.55' : '.70'}; } }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1), h = fib*${largo ? '.0010' : '.0030'}; if (abs(dt) > 1e-12) normal = normalize(abs(dt)*normal-sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)); }`); }; m.customProgramCacheKey = () => 'fibra' + largo + (f0 ? f0.toString().length : 0); return m; };
  fibra(floor.material, 0);
  // virutas: tiras curvadas instanciadas
  const cg = new THREE.PlaneGeometry(.17, .05, 8, 1); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * 17; p.setXYZ(i, Math.sin(a) * .055, (1 - Math.cos(a)) * .042, p.getY(i) * (1 - Math.abs(p.getX(i)) * 5) + p.getX(i) * .25); } const q = cg.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, -p.getX(i) * 5, 1, 0).needsUpdate = true; }
  // hebras de heno y polvo en suspensión
  { const g = new THREE.CylinderGeometry(.0035, .0045, 1, 5).rotateZ(Math.PI / 2), nH = 3400, hay = new THREE.InstancedMesh(g, fibra(M({ roughness: .75 }), 1), nH), q = new THREE.Object3D(), cc = new THREE.Color(); for (let i = 0; i < nH; i++) { const esq = i < 700; q.position.set(esq ? SITIO.tronco.x + rnd(-1.6, 1.6) : rnd(-16.5, 16.5), rnd(.0, .035), esq ? SITIO.tronco.z + rnd(-1.4, 1.5) : rnd(-10.9, 10.9)); q.rotation.set(0, rnd(0, 6.28), rnd(-.05, .05)); q.scale.set(rnd(.3, 1.0), 1, 1); q.updateMatrix(); hay.setMatrixAt(i, q.matrix); hay.setColorAt(i, cc.setHSL(rnd(.10, .14), rnd(.35, .55), rnd(.40, .62))); } hay.receiveShadow = hay.castShadow = true; scene.add(hay); }
  const nP = 900, pp0 = new Float32Array(nP * 3).map((_, i) => i % 3 === 1 ? rnd(.3, 4) : i % 3 ? rnd(-HALF.z, HALF.z) : rnd(-HALF.x, HALF.x)), pg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pp0, 3)), polvo = new THREE.Points(pg, new THREE.PointsMaterial({ size: .017, color: 0xfff0d0, transparent: true, opacity: .4, depthWrite: false })); polvo.frustumCulled = false; scene.add(polvo);
  const nC = 66000, chipM = M({ map: bed, roughness: .85, side: THREE.DoubleSide }), chips = new THREE.InstancedMesh(cg, chipM, nC), d = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < nC; i++) { let x = rnd(-1, 1), z = rnd(-1, 1); if (i % 4 === 1) { const k = Math.pow(Math.random(), .25); Math.random() < .5 ? x = Math.sign(x) * k : z = Math.sign(z) * k; } const e = Math.max(Math.abs(x), Math.abs(z));
    d.position.set(x * (HALF.x - .06), -.015 + .2 * Math.pow(Math.max(0, e - .84) / .16, 2), z * (HALF.z - .06)); d.rotation.set(rnd(-.35, .35), rnd(0, 6.28), rnd(-.35, .35)); d.scale.setScalar(i % 3 ? rnd(.30, .75) : rnd(.7, 1.15)); d.updateMatrix(); chips.setMatrixAt(i, d.matrix); chips.setColorAt(i, col.setHSL(rnd(.085, .105), rnd(.20, .42), rnd(.42, .80))); }
  chipM.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  fibra(chipM, 1); chips.receiveShadow = true; chips.castShadow = !low; scene.add(chips); const piso = (x, z) => { const e = Math.max(Math.abs(x) / HALF.x, Math.abs(z) / HALF.z); return -.03 + .025 * Math.sin(x * 2.3 + z) * Math.cos(z * 2.9 - x) + .22 * Math.pow(Math.max(0, e - .84) / .16, 2); }, pisar = serrin(chips, piso, HALF);

  // paredes de tablas (solo se ven desde dentro)
  const wood = (rx, ry) => { const t = T.wood.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return M({ map: t, bumpMap: t, bumpScale: 4, roughness: .85 }); };
  const H = 4.6, wall = (w, x, z, ry) => { const o = mesh(new THREE.PlaneGeometry(w, H), wood(w / 5, H / 5), x, H / 2 - .1, z); o.rotation.y = ry; o.castShadow = false; scene.add(o); };
  wall(HALF.x * 2, 0, -HALF.z, 0); wall(HALF.z * 2, -HALF.x, 0, Math.PI / 2); wall(HALF.z * 2, HALF.x, 0, -Math.PI / 2); wall(HALF.x * 2, 0, HALF.z, Math.PI);
  const rim = wood(.12, 3); for (const [w, h, x, z] of [[HALF.x * 2 + .4, .3, 0, -HALF.z - .1], [HALF.x * 2 + .4, .3, 0, HALF.z + .1]]) { const o = mesh(new THREE.BoxGeometry(w, .16, h), rim, x, z > 0 ? -.02 : H - .08, z); scene.add(o); }
  const obstacles = [];

  // bebedero de cerámica
  const bowl = new THREE.Group(); bowl.position.set(SITIO.agua[0].x, 0, SITIO.agua[0].z); const pr = [[0, .02], [.62, .02], [.72, .08], [.74, .3], [.70, .345], [.65, .33], [.62, .12], [0, .10]].map(p => new THREE.Vector2(...p));
  bowl.add(mesh(new THREE.LatheGeometry(pr, 48), new THREE.MeshPhysicalMaterial({ color: 0x2f5d78, roughness: .25, clearcoat: 1, clearcoatRoughness: .15 })));
  const water = mesh(new THREE.CircleGeometry(.645, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9cc4d0, roughness: .03, transparent: true, opacity: .55, envMapIntensity: 1.5, bumpMap: ondas(), bumpScale: .6 }), 0, .27, 0); water.castShadow = false; bowl.add(water); scene.add(bowl); { const b2 = bowl.clone(); b2.position.set(SITIO.agua[1].x, 0, SITIO.agua[1].z); scene.add(b2); } for (const b of SITIO.agua) obstacles.push({ ...b, r: .78, id: 'agua' });

  // refugio de la rata: medio tronco abierto hacia el frente
  const log = new THREE.Group(); const TX = SITIO.tronco.x, TZ = SITIO.tronco.z; log.position.set(TX, 0, TZ + .10);
  log.scale.set(1.09, 1.09, 1); log.add(tronco(low)); scene.add(log);
  obstacles.push({ x: TX - 1.4, z: TZ + .05, r: .3, h: 1.45 }, { x: TX + 1.4, z: TZ + .05, r: .3, h: 1.35 }, { x: TX, z: TZ - 1.55, r: 1.2 }, { x: TX - 1.46, z: TZ + 1.10, r: .22 }, { x: TX + 1.46, z: TZ + 1.10, r: .22 });

  // refugio del ratón: maceta de barro tumbada
  const pot = new THREE.Group(); pot.position.set(SITIO.maceta.x, .75, SITIO.maceta.z); pot.scale.setScalar(1.34); const pp = [[.10, -.6], [.385, -.6], [.40, -.585], [.555, .485], [.60, .49], [.63, .505], [.642, .53], [.642, .69], [.632, .713], [.61, .725], [.575, .722], [.555, .705], [.545, .66], [.52, .5], [.365, -.47], [.34, -.50], [.10, -.50], [.10, -.6]].map(p => new THREE.Vector2(...p));
  const pm = mesh(new THREE.LatheGeometry(pp, 96), M({ map: barro(), roughness: .93, side: THREE.DoubleSide, envMapIntensity: .8 })); grano(pm, .006, 30, .12); pm.rotation.z = Math.PI / 2; pot.add(pm); pot.rotation.y = .7; scene.add(pot); obstacles.push({ x: SITIO.maceta.x + .10, z: SITIO.maceta.z - .10, r: .95, id: 'maceta' });

  // rueda
  const wheel = new THREE.Group(), WR = 1.12; wheel.position.set(SITIO.rueda.x, WR + .16, SITIO.rueda.z); const metal = M({ color: 0x9aa0a4, metalness: .9, roughness: .3 }), spin = new THREE.Group();
  for (const z of [-.42, .42]) spin.add(mesh(new THREE.TorusGeometry(WR, .025, 10, 72), metal, 0, 0, z));
  const rg = new THREE.CylinderGeometry(.013, .013, .84, 6).rotateX(Math.PI / 2), rungs = new THREE.InstancedMesh(rg, metal, 72); for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; d.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 0); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); rungs.setMatrixAt(i, d.matrix); } rungs.castShadow = true; spin.add(rungs);
  for (let i = 0; i < 3; i++) { const o = mesh(new THREE.CylinderGeometry(.02, .02, WR * 2, 8), metal, 0, 0, -.42); o.rotation.z = i * Math.PI / 3; spin.add(o); } wheel.add(spin);
  for (const x of [-1, 1]) { const o = mesh(new THREE.CylinderGeometry(.035, .035, 1.55, 8), metal, x * .42, -.62, -.56); o.rotation.z = x * .58; wheel.add(o); } const ax = mesh(new THREE.CylinderGeometry(.05, .05, .2, 12), metal, 0, 0, -.5); ax.rotation.x = Math.PI / 2; wheel.add(ax); scene.add(wheel); obstacles.push({ x: SITIO.rueda.x, z: SITIO.rueda.z - .15, r: 1.05, id: 'rueda' });

  // piedras y rama
  const stone = (x, z, r, c) => { const g = new THREE.SphereGeometry(r, 40, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i) / r, Y = p.getY(i) / r, Z = p.getZ(i) / r, k = 1 + .10 * Math.sin(X * 3 + z) * Math.cos(Z * 4 + x) + .03 * Math.sin(Y * 9 + X * 7); p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * .62, p.getZ(i) * k); } g.computeVertexNormals(); const o = mesh(g, M({ color: c, roughness: .9, bumpMap: T.skin, bumpScale: 4 }), x, r * .3, z); grano(o, .014, 16, .35); o.rotation.y = x; scene.add(o); obstacles.push({ x, z, r: r * 1.05 }); };
  for (const q of PIEDRAS) stone(...q);
  const br = wood(1, 6); br.color.set(0x9a7a5c); const ramas = [[[-1.9, .1, -10.8], [-1.2, .5, -10.95], [-.2, .85, -10.9], [1.0, 1.5, -11.0], [2.0, 2.3, -10.95]], [[-16.0, .08, -8.2], [-16.35, .6, -7.2], [-16.3, 1.0, -6.0], [-16.45, 1.7, -4.7], [-16.4, 2.7, -3.6]], [[7.4, .10, 10.3], [6.2, .22, 9.7], [4.9, .12, 9.9], [3.4, .20, 9.3], [2.3, .10, 9.4]]].map(L => new THREE.CatmullRomCurve3(L.map(p => new THREE.Vector3(...p)))); for (const c of ramas) scene.add(mesh(new THREE.TubeGeometry(c, 160, .11, 20), br));

  return { pot, pisar, ramas: ramas.map(c => c.getPoints(14)), polvo(t, day) { for (let i = 0; i < nP; i++) { const j = i * 3; pp0[j] += Math.sin(t * .3 + i) * .0012; pp0[j + 1] += Math.cos(t * .23 + i * 1.7) * .0010; pp0[j + 2] += Math.sin(t * .19 + i * 2.3) * .0010; } pg.attributes.position.needsUpdate = true; const ot = water.material.bumpMap.offset; ot.x = t * .011; ot.y = Math.sin(t * .21) * .03; polvo.material.opacity = .08 + .34 * day; },
    sun, hemi, lamp, floor, obstacles, water, wheel, spin, wheelR: WR, bebederos: SITIO.agua,
    // la sombra se concentra en lo que se mira: de cerca sale mucho más fina
    foco(p, d) { const e = d > 13 ? 21 : d > 5 ? 11 : d > 2.2 ? 6 : 3.4, z = sun.position.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), t = 2 * e / sun.shadow.mapSize.x, all = d > 13, cx = all ? 0 : Math.round(p.dot(x) / t) * t, cy = all ? 0 : Math.round(p.dot(y) / t) * t; if (sc.right === cx + e && sc.top === cy + e) return; sc.left = cx - e; sc.right = cx + e; sc.top = cy + e; sc.bottom = cy - e; sun.shadow.radius = 2 * e; sc.updateProjectionMatrix(); },
    homes: { rata: { x: TX, z: TZ, yaw: .3, door: { x: TX, z: TZ + 2.15 } }, raton: { x: SITIO.maceta.x - .29, z: SITIO.maceta.z + .24, y: .13, yaw: -.87, door: { x: SITIO.maceta.x - 1.2, z: SITIO.maceta.z + 1.0 } } },
    sky(h) { // hora 0-24
      const day = THREE.MathUtils.smoothstep(Math.sin((h - 6) / 24 * 6.2832), -.18, .35), gold = Math.max(0, 1 - Math.abs(Math.sin((h - 6) / 24 * 6.2832)) * 3) * day, a = (h - 6) / 12 * Math.PI, k = day > .25 ? .35 + .65 * Math.cos(a) : .5;
      sun.position.set(-7 * k + 1, 9, 4.2); marco.position.copy(sun.position).multiplyScalar(1.7); marco.lookAt(0, 0, 0); sun.color.setRGB(1, .93 - .28 * gold, .82 - .5 * gold).lerp(new THREE.Color(.45, .6, 1), 1 - day); sun.intensity = 1.1 + 4.3 * day; hemi.intensity = .10 + .06 * day; lamp.intensity = 62 * (1 - day); scene.environmentIntensity = .30 + .20 * day;
      scene.background.setRGB(.022, .017, .018).lerp(new THREE.Color(.21, .145, .09), day); return day; } };
}

// ---------- alimentos ----------
export const FOODS = [
  { id: 'queso', name: 'Queso', kcal: 26, water: 3, size: .20, n: 1, fat: 1.7, mood: 9, health: -1, note: 'Les encanta, pero engorda.', like: { rata: 1.15, raton: 1.1 } },
  { id: 'manzana', name: 'Manzana', kcal: 13, water: 22, size: .24, n: 1, fat: .4, mood: 6, health: 3, note: 'Refresca y aporta vitaminas.', like: { rata: 1.05, raton: .9 } },
  { id: 'nuez', name: 'Nuez', kcal: 24, water: 0, size: .17, n: 1, fat: 1.4, mood: 8, health: 2, note: 'Muy energética.', like: { rata: 1.2, raton: 1 } },
  { id: 'pipas', name: 'Pipas', kcal: 5, water: 0, size: .068, n: 5, fat: 1.2, mood: 3, health: 1, note: 'El bocado perfecto para el ratón.', like: { rata: .95, raton: 1.3 } },
  { id: 'pienso', name: 'Pienso', kcal: 12, water: 0, size: .12, n: 3, fat: .7, mood: 1, health: 4, note: 'Lo más equilibrado.', like: { rata: .85, raton: .85 } },
  { id: 'arandanos', name: 'Arándanos', kcal: 4, water: 9, size: .085, n: 4, fat: .2, mood: 4, health: 3, note: 'Dulces y con antioxidantes.', like: { rata: 1.05, raton: 1.05 } }];
export function foodFactory(T) {
  const at = (x, y) => { const t = T.food.clone(); t.repeat.set(.46, .46); t.offset.set(x * .5 + .02, y * .5 + .02); t.needsUpdate = true; return t; };
  const tC = at(0, 1), tA = at(1, 1), tF = at(0, 0), tN = at(1, 0), cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.fillStyle = '#23211f'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 128; i += 12) { x.fillStyle = `rgba(226,218,200,${.55 + .4 * Math.random()})`; x.fillRect(i, 0, 2 + Math.random() * 4, 128); } const tS = new THREE.CanvasTexture(cv); tS.colorSpace = THREE.SRGBColorSpace;
  const deform = (g, f) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  const cheese = () => { const s = new THREE.Shape(); s.moveTo(-1, -.75); s.lineTo(1.15, 0); s.lineTo(-1, .75); s.quadraticCurveTo(-1.25, 0, -1, -.75); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, -.5, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .42 + .5, u.getY(i) * .42 + .5); return g; };
  const apple = () => { const g = new THREE.SphereGeometry(1, 32, 24, 0, Math.PI * .5); return deform(g, v => { const r = Math.hypot(v.x, v.z); v.y = v.y * .92 - .28 * Math.exp(-r * r * 9) * Math.sign(v.y); v.x -= .4; v.z -= .4; }); };
  const flesh = () => { const h = new THREE.CircleGeometry(1, 40, -Math.PI / 2, Math.PI), p = h.attributes.position; for (let i = 0; i < p.count; i++) { const r = p.getX(i); p.setY(i, p.getY(i) * .92 - .28 * Math.exp(-r * r * 9) * Math.sign(p.getY(i))); } return h; };
  const mk = { queso: () => { const g = new THREE.Group(); g.add(mesh(cheese(), new THREE.MeshPhysicalMaterial({ map: tC, bumpMap: tC, bumpScale: 3, roughness: .45, sheen: .3 }))); return g; },
    manzana: () => { const g = new THREE.Group(), fm = M({ map: tF, roughness: .5, side: THREE.DoubleSide }); g.add(mesh(apple(), new THREE.MeshPhysicalMaterial({ map: tA, roughness: .3, clearcoat: .5, side: THREE.DoubleSide }))); // gajo: dos caras cortadas
      const a = mesh(flesh(), fm, -.4, 0, -.4); a.rotation.y = Math.PI; const b = mesh(flesh(), fm, -.4, 0, -.4); b.rotation.y = -Math.PI / 2; g.add(a, b); return g; },
    nuez: () => { const g = new THREE.Group(); g.add(mesh(deform(new THREE.SphereGeometry(1, 48, 32), v => { const a = Math.atan2(v.z, v.x), k = 1 + .10 * Math.sin(a * 7 + v.y * 6) * Math.cos(v.y * 8 + a * 3) + .05 * Math.sin(a * 15 - v.y * 11) - .22 * Math.exp(-(v.x * v.x) * 60) * (v.y > -.2); v.multiplyScalar(k); v.z *= .7; }), M({ map: tN, color: 0xf2dcc0, bumpMap: tN, bumpScale: 5, roughness: .7 }))); return g; },
    pipas: () => { const g = new THREE.Group(); g.add(mesh(deform(new THREE.SphereGeometry(1, 20, 14), v => { const k = 1 - .42 * Math.max(0, v.y) ** 1.5; v.x *= .55 * k; v.z *= .30 * k; v.y *= 1.15; }), M({ map: tS, roughness: .55 }))); g.children[0].rotation.z = Math.PI / 2; return g; },
    pienso: () => { const g = new THREE.Group(); g.add(mesh(deform(new THREE.CapsuleGeometry(.52, 1.0, 6, 16), v => v.multiplyScalar(1 + .05 * Math.sin(v.y * 13 + v.x * 7) * Math.cos(v.z * 11))), M({ map: T.bedding, color: 0x94795c, bumpMap: tN, bumpScale: 5, roughness: .95 }))); g.children[0].rotation.z = Math.PI / 2; return g; },
    arandanos: () => { const g = new THREE.Group(); g.add(mesh(deform(new THREE.SphereGeometry(1, 28, 20), v => { const r = Math.hypot(v.x, v.z); if (v.y > 0) v.y += .10 * Math.exp(-Math.pow((r - .34) / .08, 2)) * (1 + .5 * Math.sin(Math.atan2(v.z, v.x) * 5)) - .16 * Math.exp(-r * r * 16); v.y *= .88; }), M({ color: 0x39456f, roughness: .55, bumpMap: T.skin, bumpScale: .6 }))); return g; } };
  return def => { const g = prepara(mk[def.id](), def.id); g.scale.setScalar(def.size); return g; };
}
