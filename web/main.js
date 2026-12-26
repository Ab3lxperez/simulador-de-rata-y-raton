// Bucle principal, necesidades, conducta e interfaz.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animal, wrap } from './animal.js';
import { veinTexture } from './ojos.js';
import { crearColmena } from './colmena.js';
import { crearFuga } from './fuga.js';
import { crearMentes, VACUNA } from './mentes.js';
import { crearBestias } from './bestias.js';
import { FUNDADORES, GESTACION, CRECER, hijo, pelaje, etapa, parientes } from './familia.js';
import { strandVolume } from './pelaje.js';
import { crearFisica, esferas, hueco as roce } from './fisica.js';
import { Camara } from './camara.js';
import { crearVida, AFORO } from './vida.js';
import { crearEscolopendras, ESCOLOPENDRA } from './escolopendra.js';
import { crearRestos, fase } from './restos.js';
import { muerde, baja, rehaz, tiempo } from './mordiscos.js';
import { crearHormona, HORMONA, DOSIS } from './hormona.js';
import { crearHormigas, HORMIGAS } from './hormigas.js';
import { buildWorld, foodFactory, FOODS, HALF } from './mundo.js';

const $ = id => document.getElementById(id), clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const KEY = 'roedores-v1';

const SP = {
  rata: { scale: 1, fur: .150, tail_r: .094, tailRep: 9, walk: 1.5, run: 4.6, reach: .98, g: 320, eat: 1, r: .55, snout: 1, look: { belly: 0xb8aea1, freq: 6.2, gain: 1.08, tail: 0xffffff, ear: 0xe9b899, lid: 0x1f1813, whisk: 0x5a524b } },
  raton: { scale: .45, fur: .132, tail_r: .050, tailRep: 12, walk: 1.0, run: 3.7, reach: .46, g: 21, eat: .30, r: .27, snout: .95, look: { belly: 0xb5a58c, freq: 11, gain: 1.06, tail: 0xffffff, ear: 0xe6b69c, lid: 0x1f1813, whisk: 0x8d857a } } };
const list = () => Object.values(A), o_a = a => a.sex === 'h' ? 'a' : 'o', BASE = { rata: .24, raton: .30 };

// ---------- escena ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('vista'), antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const post = new Camara(renderer), sunV = new THREE.Vector3(), eyeV = new THREE.Vector3(), eyeW = new THREE.Vector3(), vis = new THREE.Frustum(), pvm = new THREE.Matrix4(), bola = new THREE.Sphere();
const banda = new THREE.Vector2();            // calidad máxima siempre: no hay modo ligero ni rebaja automática
const scene = new THREE.Scene(); scene.background = new THREE.Color();
const cam = new THREE.PerspectiveCamera(36, 1, .08, 120); cam.position.set(1.6, 5.8, 14.2);
const orbit = new OrbitControls(cam, renderer.domElement); Object.assign(orbit, { enableDamping: !matchMedia('(prefers-reduced-motion:reduce)').matches, dampingFactor: .07, minDistance: 1.2, maxDistance: 44, minPolarAngle: .15, maxPolarAngle: 1.5, enablePan: true }); orbit.target.set(0, .5, 0);
// ruedita pulsada: agarra el suelo y lo arrastra bajo el cursor; al soltar queda un poco de inercia
orbit.screenSpacePanning = false; orbit.mouseButtons.MIDDLE = null;
const desliza = { id: null, x: 0, y: 0, t: 0, v: new THREE.Vector3() };
const enSuelo = (x, y, o) => { const q = renderer.domElement.getBoundingClientRect(); o.set((x - q.left) / q.width * 2 - 1, 1 - (y - q.top) / q.height * 2, .5).unproject(cam).sub(cam.position).normalize(); const h = Math.max(.15, cam.position.y); return o.multiplyScalar(h / Math.max(.16, -o.y)); };
function traslada(dx, dz) { const t = orbit.target, x = THREE.MathUtils.clamp(t.x + dx, -16.6, 16.6) - t.x, z = THREE.MathUtils.clamp(t.z + dz, -11, 11) - t.z; t.x += x; t.z += z; cam.position.x += x; cam.position.z += z; cam.updateMatrixWorld(); }
{ const cv = renderer.domElement, a = new THREE.Vector3(), b = new THREE.Vector3(), fin = e => { if (e.pointerId !== desliza.id) return; desliza.id = null; cv.style.cursor = ''; if (e.timeStamp - desliza.t > 90 || !orbit.enableDamping) desliza.v.set(0, 0, 0); };
  cv.addEventListener('mousedown', e => e.button === 1 && e.preventDefault()); cv.addEventListener('auxclick', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { desliza.v.set(0, 0, 0); if (e.button !== 1 || e.pointerType !== 'mouse') return; e.preventDefault(); Object.assign(desliza, { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }); cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== desliza.id) return; if (!(e.buttons & 4)) return fin(e); if (follow || lupa) sueltaCamara(); enSuelo(desliza.x, desliza.y, a); enSuelo(e.clientX, e.clientY, b); a.sub(b); traslada(a.x, a.z); $('todo').hidden = false; const dt = Math.max(.004, (e.timeStamp - desliza.t) / 1000); desliza.v.lerp(a.divideScalar(dt).setY(0).clampLength(0, 14), .4); Object.assign(desliza, { x: e.clientX, y: e.clientY, t: e.timeStamp }); });
  cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin); cv.addEventListener('lostpointercapture', fin); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 3)); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 52 : 36; cam.updateProjectionMatrix(); post.rs = Math.min(1, 2.2 / devicePixelRatio); post.resize(); } addEventListener('resize', resize); resize();

const mgr = new THREE.LoadingManager(); mgr.onProgress = (_, a, b) => { $('barra').style.width = a / b * 100 + '%'; };
const TL = new THREE.TextureLoader(mgr), GL = new GLTFLoader(mgr), aniso = renderer.capabilities.getMaxAnisotropy();
const tex = async n => { const t = await TL.loadAsync(`tex/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
const names = ['ratfur', 'mousefur', 'skin', 'tail', 'bedding', 'wood', 'food'];
let T, W, makeFood, A = {}, kits = {}, sel0 = { rata: 'rata', raton: 'raton' }, foods = [], crumbs = [], sel = null, follow = null, sound = false, speed = 1, clock = 10, day = 1, born = 0;

// Crea un individuo (fundador, cría recién nacida o recuperado de una partida guardada)
function spawn(d) {
  const base = SP[d.kind], a = new Animal(kits[d.kind].gltf, { ...base }, base.look, kits[d.kind].tex);
  Object.assign(a, { id: d.id || d.kind + Date.now().toString(36) + (Math.random() * 1e4 | 0), kind: d.kind, name: d.name, sex: d.sex, genes: d.genes, bio: d.bio, madre: d.madre, padre: d.padre, age: d.edad, base, gmax: d.sex === 'm' ? 1.05 : .97, gest: d.gest || 0, papa: d.papa, celo: d.celo ?? (d.madre ? 8 : 1.5), gh: d.gh || 1, ghMeta: d.ghMeta || d.gh || 1, ghV: d.ghV || 0, madurar: d.madurar || 0, madV: d.madV || 0, dosis: d.dosis || 0, mente: d.mente || 0, menteMeta: d.menteMeta || d.mente || 0, state: 'Mirando alrededor', stress: 0, trust: 20, free: false, w: 0 });
  a.n = { comida: d.madre ? 80 : 62, agua: 70, energia: 82, higiene: 75, animo: 65, salud: 100 }; a.bounds = { x: HALF.x - .1, z: HALF.z - .1 };
  a.suelo = (x, z) => Fis.suelo(x, z, a.zona); a.chocaCola = () => Fis.cola(a, todos()); a.huella = (x, z) => { if (!a.zona) W.pisar(x, z, .05 + .10 * a.sw, Math.sin(a.yaw), Math.cos(a.yaw)); };
  a.coat(a.genes); scene.add(a.group); A[a.id] = a; vida.nace(a, d); crecer(a); a.w = a.S.g; quality(a); crecer(a); a.place(d.x || 0, d.z || 0, d.yaw || 0); return a;
}
function crecer(a) {                                    // aplica el tamaño y las aptitudes que tocan por edad
  const b = clamp(a.bio, 0, 1), g = THREE.MathUtils.lerp(BASE[a.kind], a.gmax, 1 - (1 - b) ** 1.5) * (1 + .12 * (a.gob || 0)) * a.gh, gr = g > 1.1 ? 1.1 + (g - 1.1) * .55 : g, S = a.S, B = a.base, w0 = S.g; a.acro = 1 + .07 * clamp(a.gh - 1, 0, 1.5); a.finura = a.gh ** -.35; a.acro += .05 * (a.menteMeta || 0); a.grow(g, b);
  S.reach = B.reach * g; S.r = B.r * gr; S.walk = B.walk * (.35 + .65 * gr); S.run = B.run * (.35 + .65 * Math.min(gr, 1.4)); S.eat = B.eat * (.45 + .55 * g); S.g = B.g * g ** 2.6; if (a.w) a.w *= S.g / w0;
}
let vida; const todos = () => vida.muertos.length ? [...list(), ...vida.muertos] : list();
const esJeringa = f => f === HORMONA || f === VACUNA;
let hormona, mentes, fuga, colmena, bestias, dosis = 'leve', esco, restos, Fis, horm, lupa = null; const TRAY = [HORMIGAS, ESCOLOPENDRA, HORMONA, VACUNA, ...FOODS], TECLA = [...FOODS, HORMIGAS, ESCOLOPENDRA, HORMONA, VACUNA]; let cuantas = 10, tamano = 'cria';
const TALLAS = { cria: { largo: .5, pista: 'una cría de escolopendra', nota: ESCOLOPENDRA.note }, joven: { largo: 1.5, pista: 'una escolopendra joven', nota: 'Una escolopendra joven de 17 cm. Ya puede con las crías y sigue creciendo.' }, adulta: { largo: 2.83, pista: 'una escolopendra adulta', nota: '¡Una escolopendra adulta de 31 cm! Nadie está a salvo.' } };
const bichos = () => [...horm.restos, ...esco.restos];           // cadáveres de hormigas gigantes y escolopendras
const NADIE = { pos: new THREE.Vector3(99, 0, 99), S: { r: 0 }, free: true, speed: 0, sw: 1, act: null };
const adulto = a => a.bio >= 1, nido = a => a.bio < .28, crias = m => list().filter(c => (c.nodriza || c.madre) === m.id && nido(c)), near = (a, f) => list().filter(o => o !== a && f(o)).sort((x, y) => dist(a.pos, x.pos) - dist(a.pos, y.pos))[0];
Object.defineProperties(Animal.prototype, { other: { get() { return near(this, o => !o.free) || near(this, () => true) || NADIE; } }, rival: { get() { return near(this, o => o.kind !== this.kind && adulto(o)) || near(this, o => o.kind !== this.kind) || NADIE; } } });

async function init() {
  const [tx, g1, g2, g3, g4, g5] = await Promise.all([Promise.all(names.map(tex)), GL.loadAsync('rata.glb'), GL.loadAsync('raton.glb'), GL.loadAsync('hormiga.glb'), GL.loadAsync('huesos.glb'), GL.loadAsync('escolopendra.glb')]);
  T = Object.fromEntries(names.map((n, i) => [n, tx[i]])); const strand = strandVolume(); T.food.wrapS = T.food.wrapT = THREE.ClampToEdgeWrapping;
  W = buildWorld(scene, renderer, T); makeFood = foodFactory(T);
  Fis = crearFisica(W); const venas = veinTexture(); kits = { rata: { gltf: g1, tex: { pelt: T.ratfur, skin: T.skin, tail: T.tail, strand, venas } }, raton: { gltf: g2, tex: { pelt: T.mousefur, skin: T.skin, tail: T.tail, strand, venas } } };
  horm = crearHormigas({ scene, gltf: g3, W, Fis, foods, carne: () => [...vida.muertos, ...bichos()].map(a => a.carne).filter(Boolean), list, remove, log: s => log(s), color: CRUMB, art, chillido: a => squeak(a, .7) });
  restos = crearRestos({ scene, gltf: g4, Fis });
  vida = crearVida({ ausentes: () => (fuga?.fuera || []).map(f => f.q.name), peligros: () => [...esco.lista.filter(e => !e.muerta).map(e => e.pos), ...horm.lista.map(h => h.pos), ...list().filter(a => a.kind === 'rata').map(a => a.pos)], reloj: () => clock, restos, carrona, alIrse: a => { if (follow === a) setFollow(null); }, A, list, scene, go, pose, wait, face, interrupt, squeak, log: s => log(s), spawn, crecer, refrescar, store, freeSpot, crumb, foods, Fis, crias, adulto, nido, parientes, alMorir: () => { } });
  esco = crearEscolopendras({ restos, carrona, scene, gltf: g5, W, Fis, list, horm, foods, vida, go, pose, wait, face, interrupt, squeak, log: s => log(s), crumb, freeSpot, reloj: () => clock });
  bestias = crearBestias({ A, list, go, pose, wait, face, interrupt, squeak, log: s => log(s), crumb, crunch, freeSpot, Fis, vida, horm, restos }); horm.enlaza({ esco, vida, restos, squeak, crumb, carrona });
  mentes = crearMentes({ T, A, list, go, pose, wait, face, interrupt, squeak, log: s => log(s), freeSpot, Fis, W, scene, vida, horm, esco, foods, bestias, cam, entrar, salir, reloj: () => clock, ritmo: () => speed });
  colmena = crearColmena({ horm, esco, list, mentes, crumb, log: s => log(s), Fis }); horm.enlaza({ colmena, esco, vida, restos, squeak, crumb, carrona });
  fuga = crearFuga({ A, list, go, pose, wait, face, interrupt, log: s => log(s), Fis, W, HALF, scene, mentes, drop, FOODS, foto, refrescar: () => { refrescar(); paint(); }, store, cam, freeSpot, vida, reloj: () => clock,
    saca: a => { interrupt(a, null); if (a.pareja) { a.pareja.pareja = null; a.pareja = null; } if (follow === a) setFollow(null); scene.remove(a.group); delete A[a.id]; if (sel0[a.kind] === a.id) sel0[a.kind] = a.kind; refrescar(); },
    repon: (id, q, c, yaw) => { const a = spawn({ ...q, id: A[id] ? undefined : id, edad: q.age }); repone(a, q); a.place(c.x, c.z, yaw); return a; } });
  hormona = crearHormona({ mentes, horm, esco, scene, list, Fis, nido, adulto, crecer, interrupt, pose, wait, go, squeak, log: s => log(s), W, store, refrescar });
  for (const f of Object.values(FUNDADORES)) spawn(f);
  home(); restore(); buildUI(); $('carga').remove(); document.body.classList.add('lista'); renderer.setAnimationLoop(frame);
  for (const [id, x, z] of born ? [] : [['pienso', .3, .4], ['pipas', 2.0, 2.4]]) drop(FOODS.find(f => f.id === id), x, z, .4);
  window.__sim = { colmena, mentes, fuga, hormona, bestias, bichos, pincha, pinchable, esco, restos, ESCOLOPENDRA, vida, todos, horm, verHormiga, give, HORMIGAS, setFollow, get Fis() { return Fis; }, esferas, draw, post, spawn, hijo, crecer, refrescar, list, FUNDADORES, solo(...ids) { for (const k in A) if (!ids.includes(k)) { scene.remove(A[k].group); delete A[k]; } }, fam: { cortejo, parto, amamantar, enNido }, A, W, foods, cam, orbit, drop, FOODS, renderer, scene, step, setClock: h => clock = h, setSpeed: v => speed = v, getClock: () => clock, set: (a, g) => { a.act = g; }, acts: { eat, drink, sleep, groom, wheel: runWheel, rear } };
}

// ---------- comida ----------
function legal(x, z) { // acerca el punto al centro hasta que ambos animales puedan alcanzarlo
  x = clamp(x, -16.1, 16.1); z = clamp(z, -10.5, 10.5); const bad = () => W.obstacles.some(o => Math.hypot(x - o.x, z - o.z) < o.r + .28) || (Math.abs(x - W.homes.rata.x) < 1.7 && z < W.homes.rata.z + 1.5);
  for (let i = 0; i < 40 && bad(); i++) { x *= .94; z += (.4 - z) * .08; } return { x, z };
}
function drop(def, x, z, h = 2.6) {
  for (let i = 0; i < def.n; i++) {
    if (foods.length > 40) remove(foods[0]);
    const o = makeFood(def), a = i / def.n * 6.28, r = def.n > 1 ? rnd(.12, .3) : 0, q = legal(x + Math.cos(a) * r, z + Math.sin(a) * r); o.position.set(q.x, h + i * .12, q.z); o.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); scene.add(o);
    foods.push({ def, o, left: 1, v: new THREE.Vector3(rnd(-.4, .4), 0, rnd(-.4, .4)), w: new THREE.Vector3(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)), rest: false, by: null, age: 0, get x() { return o.position.x; }, get z() { return o.position.z; } });
  }
}
function remove(f) { const i = foods.indexOf(f); if (i >= 0) foods.splice(i, 1); scene.remove(f.o); f.gone = true; f.o.traverse(m => m.geometry?.dispose()); }
const cGeo = new THREE.TetrahedronGeometry(.018);
function crumb(p, c) { if (crumbs.length > 90) scene.remove(crumbs.shift().o); const o = new THREE.Mesh(cGeo, new THREE.MeshStandardMaterial({ color: c, roughness: .9 })); o.position.copy(p); o.scale.setScalar(rnd(.6, 1.5)); scene.add(o); crumbs.push({ o, v: new THREE.Vector3(rnd(-.4, .4), rnd(.1, .6), rnd(-.4, .4)), t: 0 }); }
const CRUMB = { queso: 0xe9c860, manzana: 0xf3e6b8, nuez: 0xb98a55, pipas: 0xcfc4ae, pienso: 0xa9824f, arandanos: 0x4b3d70, carne: 0x6a2418 };
// el cuerpo como comida para las hormigas: cada bocado acelera la descomposición
function carrona(a) { const o = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12)), c = restos.centro(a, new THREE.Vector3()), R = .62 * a.sw; m.scale.set(.42, .40, .86); o.add(m); o.position.copy(c); o.rotation.y = a.yaw; o.scale.setScalar(R); o.updateMatrixWorld(true); let left = 1; return { def: { id: 'carne', kcal: 30 * a.sw ** 1.5 + 6, size: R, fat: 1 }, o, rest: true, v: { }, get x() { return o.position.x; }, get z() { return o.position.z; }, get left() { return left; }, set left(v) { a.horas = Math.min(64, a.horas + (left - v) * 34); left = v; } }; }
// el trozo recién arrancado asoma en la boca y mengua al masticarlo
const trozos = [], tGeo = new THREE.IcosahedronGeometry(1, 0); function bocado(a, f) { const o = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ color: CRUMB[f.def.id], roughness: .6, flatShading: true })); const s = Math.min(.05 * a.sw ** .7, f.def.size * .4); o.position.copy(a.mouthW); o.scale.setScalar(s); o.castShadow = true; scene.add(o); trozos.push({ a, o, t: 0, s }); }
function physFood(dt) {
  tiempo(dt); for (let i = trozos.length; i--;) { const c = trozos[i]; c.t += dt; if (c.t > .75 || !c.a.group.parent) { scene.remove(c.o); c.o.material.dispose(); trozos.splice(i, 1); } else { c.o.position.copy(c.a.mouthW); c.o.rotation.x += dt * 5; c.o.scale.setScalar(c.s * (1 - (c.t / .75) ** 2)); } }
  for (const f of foods) { f.age += dt; const p = f.o.position, R = f.def.size * .55; if (f.held) continue; if (Fis.empujar(f, list(), R)) { const q = legal(p.x, p.z); if (Math.hypot(q.x - p.x, q.z - p.z) > .3) { q.x = p.x; q.z = p.z; } p.x = q.x; p.z = q.z; p.y = Math.max(p.y, R + Fis.suelo(p.x, p.z)); f.rest = false; }
    for (const o of foods) if (o !== f && !o.held) { const q = o.o.position, m = (R + o.def.size * .55) * .8, x = p.x - q.x, z = p.z - q.z, e = Math.hypot(x, z) || .01; if (e < m && Math.abs(p.y - q.y) < m) { p.x += x / e * (m - e) * .5; p.z += z / e * (m - e) * .5; } }
    if (f.rest) { if (f.drop) p.y += (R + Fis.suelo(p.x, p.z) - f.drop - p.y) * Math.min(1, 7 * dt); continue; }
    f.v.y -= 16 * dt; p.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt;
    for (const o of W.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + R) { p.x = o.x + dx / d * (o.r + R); p.z = o.z + dz / d * (o.r + R); } }
    p.x = clamp(p.x, -16.4, 16.4); p.z = clamp(p.z, -10.8, 10.8); const y0 = R + Fis.suelo(p.x, p.z);
    if (p.y < y0) { p.y = y0; if (f.v.y < -1) { f.v.y *= -.32; f.v.x *= .6; f.v.z *= .6; f.w.multiplyScalar(.5); } else { f.v.set(0, 0, 0); f.rest = true; const e = f.o.rotation; f.o.rotation.set(Math.round(e.x / Math.PI) * Math.PI, e.y, Math.round(e.z / Math.PI) * Math.PI); f.drop = baja(f); } } }
  for (const c of crumbs) if (c.o.position.y > .012) { c.v.y -= 9 * dt; c.o.position.addScaledVector(c.v, dt); if (c.o.position.y <= .012) c.o.position.y = .012; }
}

// ---------- conducta: cada acción es un generador ----------
const POSE0 = { sit: 0, down: 0, rear: 0, curl: 0, crouch: 0, chew: 0, groom: 0, hold: 0, blink: 0, lookYaw: 0, lookPitch: 0, sniff: .3, ears: 0, fold: 0, lord: 0, abre: 0, tira: 0 };
const pose = (a, o = {}) => Object.assign(a.p, POSE0, o);
function* wait(t) { while (t > 0) t -= yield; }
function face(a, tx, tz, dt, k = 5) { const e = wrap(Math.atan2(tx - a.pos.x, tz - a.pos.z) - a.yaw); a.yaw += clamp(e, -k * dt, k * dt); return Math.abs(e); }
// por qué lado se rodea a alguien: se decide una vez y se mantiene, para no dudar de un fotograma a otro
function lado(a, o, c) { const m = a.lados ||= new Map(), q = m.get(o); if (q && a.t - q.t < .8) { q.t = a.t; return q.s; } const s = Math.sign(c) || 1; m.set(o, { s, t: a.t }); return s; }
// encajada en un hueco estrecho: recula girando hacia el lado libre y, si no basta, se encoge un momento para salir
function* recular(a) {
  if (a.treadmill || a.cria) return; const u = a.enc ||= { x: 99, z: 99, n: 0 }; if (Math.hypot(a.pos.x - u.x, a.pos.z - u.z) > .8 * a.sw) { u.x = a.pos.x; u.z = a.pos.z; u.n = 0; } if (++u.n < 2) return;
  const giro = (u.n % 4 < 2 ? 1 : -1) * 1.5; if (u.n > 3) a.prieto = 5; let t = 1.3; while (t > 0) { const dt = yield; t -= dt; a.speed += (-.55 * a.S.walk - a.speed) * Math.min(1, 6 * dt); a.yaw += giro * dt; } a.speed = 0;
}
function* go(a, tgt, { run = false, stop = .1, max = 14, ghost = false, con = null } = {}) {
  let t = 0, burst = rnd(1.2, 3.5), best = 1e9, stuck = 0, boca = null; const S = a.S, pt = typeof tgt === 'function' ? tgt : () => tgt; a.quieto = false; max *= run ? 1.6 : 2.4;
  while (t < max) { const dt = yield; t += dt; const g0 = pt(); if (!g0) return false; let g = g0, d = dist(a.pos, g); if (d < stop || (con && a.esf && con.esf && roce(a, con) < .05 * a.sw)) { a.speed = 0; return true; }
    const za = Fis.zona(a.pos.x, a.pos.z), zg = Fis.zona(g.x, g.z);                       // a los refugios se entra y se sale por la boca
    if (za !== zg && !a.treadmill) { const D = za === 'tronco' || (!za && zg === 'tronco') ? W.homes.rata.door : za === 'maceta' || (!za && zg === 'maceta') ? W.homes.raton.door : null; if (D && !za && dist(a.pos, D) < .3 * a.sw + .15) boca = D; if (D && dist(a.pos, D) > 2) boca = null; if (D && boca !== D) { g = D; d = dist(a.pos, g) || .01; } }
    const av = dist(a.pos, g0) + (g !== g0 ? 9 + d : 0); if (av < best - .05) { best = av; stuck = 0; } else if ((stuck += dt) > 2.6) { a.speed = 0; yield* recular(a); return false; }
    let dx = (g.x - a.pos.x) / d, dz = (g.z - a.pos.z) / d;
    if (!ghost && !za && !(zg && (g === g0 || d < 1))) for (const o of W.obstacles) { if (g.id && g.id === o.id) continue; const ox = a.pos.x - o.x, oz = a.pos.z - o.z, od = Math.hypot(ox, oz) || .01, R = o.r + S.r + .35; if (od < R && d > .3) { const k = (R - od) / .45, sg = lado(a, o, ox * dz - oz * dx); dx += ox / od * k + -oz / od * -sg * k * .9; dz += oz / od * k + ox / od * -sg * k * .9; } }
    if (a.esf) { const m = a.esf[5]; for (const o of todos()) { if (o === a || o === con || !o.esf || dist(a.pos, o.pos) > Math.max(2.4, 1.3 * (a.sw + o.sw))) continue; let bd = 9, q; for (const f of o.esf) { const k = Math.hypot(m.wx - f.wx, m.wz - f.wz) - f.r; if (k < bd) { bd = k; q = f; } } const R = .42 * a.sw + .12; if (bd > R || d < bd) continue; const k = (R - bd) / R * 1.6, ox = m.wx - q.wx, oz = m.wz - q.wz, od = Math.hypot(ox, oz) || .01, sg = lado(a, o, ox * dz - oz * dx); dx += ox / od * k * .8 + oz / od * sg * k; dz += oz / od * k * .8 - ox / od * sg * k; } }   // rodea a los demás por el lado libre
    const e = wrap(Math.atan2(dx, dz) - a.yaw); a.yaw += clamp(e, -1, 1) * Math.min(1, (run ? 9 : 5.5) * dt);
    burst -= dt; if (!run && burst < -.5) burst = rnd(1.2, 3.5); const stopgo = !run && burst < 0 && d > 1.2; a.p.sniff = stopgo ? 1 : .3;
    const want = (stopgo ? 0 : run ? S.run : S.walk) * clamp(1.25 - Math.abs(e) * .9, .12, 1) * clamp(d / (.5 * S.scale + .1), .35, 1) * (a.n.salud < 30 ? .5 : 1) * a.vel; a.speed += (want - a.speed) * Math.min(1, 9 * dt); a.p.lookYaw = clamp(e * .6, -.5, .5); }
  a.speed = 0; return false;
}
const smell = (a, f) => (f.horm && a.n.comida > 30 ? 1 / (1 + f.horm * .22) : 1) * (f.by && f.by !== a ? .3 : 1) * f.def.like[a.kind] / (1 + dist(a.pos, f) * .18);
function* eat(a, f) {
  a.state = `Huele ${art(f.def)}`; pose(a, { sniff: 1 }); f.by = a; a.speed = 0; const look = t => { a.p.lookYaw = clamp(wrap(Math.atan2(f.x - a.pos.x, f.z - a.pos.z) - a.yaw), -.8, .8); };
  let t = rnd(.4, 1.1); while (t > 0) { t -= yield; look(); }
  a.state = `Va hacia ${art(f.def)}`; pose(a); const hungry = a.n.comida < 40;
  if (!(yield* go(a, () => f.gone || (f.held && f.held !== a) ? null : f, { run: hungry || Math.random() < .35, stop: a.S.reach + f.def.size * .4 }))) { if (f.by === a) f.by = null; if (!f.gone) { (f.miss ||= {})[a.kind] = a.t + 12; yield* explore(a); } return; }
  pose(a, { down: 1, sniff: 1 }); t = .7; while (t > 0) { const dt = yield; t -= dt; face(a, f.x, f.z, dt); }
  if (f.gone || (f.held && f.held !== a)) return;
  const canHold = f.def.size < .27 * Math.sqrt(a.sw), cerca = dist(a.pos, a.rival.pos) < 2.2;
  if (canHold) {
    f.held = a; f.rest = false; f.mouth = true; squeak(a, .25);
    if (a.kind === 'raton' && cerca && a.rival.act && a.trust < 70) { a.state = `Se lleva ${art(f.def)} a un sitio seguro`; pose(a, { ears: 1 }); const c = safeSpot(a); yield* go(a, c, { run: true, stop: .4, max: 5 }); }
    a.speed = 0; pose(a, { sit: 1, hold: 1 }); yield* wait(.45); f.mouth = false;
  }
  a.state = `Come ${art(f.def)}`; let bite = 0, noisy = 0, spin = 0;
  const chico = f.def.size < .15 * Math.sqrt(a.sw); let ciclo = 0, roto = false; const boca = new THREE.Vector3();
  let gula = f.def.fat >= 1.2 ? 7 : 0; while (f.left > 0 && (a.n.comida < 99.5 || (gula -= .025) > 0) && !f.gone) { const dt = yield; if (chico) pose(a, { sit: 1, hold: 1, chew: 1, sniff: .2, abre: noisy < .07 ? .5 : 0 });
    else {                                                // abre la boca, clava los incisivos, tira hasta arrancar el trozo y lo mastica con la cabeza alta
      ciclo += dt; if (!canHold) face(a, f.x, f.z, dt); const m = canHold ? { sit: 1, hold: 1 } : null; pose(a, ciclo < .24 ? { ...m || { down: 1, crouch: .2 }, abre: 1 } : ciclo < .62 ? { ...m || { down: 1, crouch: .35 }, tira: canHold ? .7 : 1, ears: .4, blink: .35 } : { ...m || { down: .5, crouch: .1 }, chew: 1, sniff: .2, lookPitch: canHold ? .05 : -.12, blink: .15 });
      if (ciclo > .56 && !roto) { roto = true; if (muerde(f, boca.copy(a.mouthW).add(tv.set(rnd(-.08, .08), rnd(-.02, .08), rnd(-.08, .08)).multiplyScalar(a.sw)))) { bocado(a, f); for (let i = 0; i < 4; i++) crumb(a.mouthW, CRUMB[f.def.id]); crunch(a); } } if (ciclo > 1.1) { ciclo = 0; roto = false; } }
    bite = a.S.eat * (chico ? 1 : .45) * (3.6 + (a.kind === 'raton' ? 1.4 : 0)) / f.def.kcal * dt; f.left -= bite; feed(a, f.def, Math.min(bite, 1)); noisy -= dt; if (noisy < 0) { noisy = rnd(.16, .4); if (chico && muerde(f, a.mouthW)) crumb(a.mouthW, CRUMB[f.def.id]); crunch(a); } }
  f.held = null; f.by = null; if (f.left > .02) muerde(f, a.mouthW); if (f.left <= .02) { remove(f); a.trust = Math.min(100, a.trust + 2.5); log(`${a.name} se ha terminado ${art(f.def)}.`); } else { f.rest = false; f.v.set(0, 0, 0); f.w.set(0, 0, 0); }
  pose(a, { sit: .6, groom: .8 }); a.state = 'Se relame'; yield* wait(1.4);
}
const art = d => ({ queso: 'el queso', manzana: 'la manzana', nuez: 'la nuez', pipas: 'la pipa', pienso: 'el pienso', arandanos: 'el arándano', carne: 'un cadáver' })[d.id];
function feed(a, d, part) { const k = d.kcal * part / a.S.eat * (a.kind === 'raton' ? 1 : 1.25), n = a.n; n.comida = Math.min(100, n.comida + k); n.agua = Math.min(100, n.agua + d.water * part / a.S.eat * .7); n.animo = Math.min(100, n.animo + d.mood * part); n.salud = clamp(n.salud + d.health * part, 0, 100); a.w += a.S.g * .0004 * k * d.fat * (n.comida > 75 ? 3.2 : a.w < .92 * a.S.g ? 2.4 : .8); }
function safeSpot(a) { let b = null, bs = -1; for (let i = 0; i < 14; i++) { const c = freeSpot(a), s = dist(c, a.rival.pos) - dist(c, a.pos) * .3; if (s > bs) { bs = s; b = c; } } return b; }
function freeSpot(a) { for (let i = 0; i < 30; i++) { const c = a.pos && i < 12 ? { x: clamp(a.pos.x + rnd(-6.5, 6.5), -15.7, 15.7), z: clamp(a.pos.z + rnd(-5.5, 5.5), -10.2, 10.2) } : { x: rnd(-15.7, 15.7), z: rnd(-10.2, 10.2) }; if (W.obstacles.every(o => dist(c, o) > o.r + a.S.r + .3)) return c; } return { x: 0, z: 1 }; }
function* drink(a) { // busca un hueco libre alrededor del bebedero
  a.state = 'Va a beber'; pose(a); const b = W.bebederos.reduce((p, q) => dist(a.pos, q) < dist(a.pos, p) ? q : p), R = .60 + a.S.reach * .84, an = Math.atan2(a.pos.x - b.x, a.pos.z - b.z), en = x => ({ x: b.x + Math.sin(x) * R, z: b.z + Math.cos(x) * R, id: 'agua' }); let spot, m = 1e9;
  for (let i = 0; i < 8; i++) { const g = .75 + i * .3, p = en(g), c = Math.abs(wrap(g - an)) * .5 + list().reduce((q, o) => q + (o !== a && !o.free ? Math.max(0, a.S.r + o.S.r + .25 - Math.min(dist(o.pos, p), o.agua ? dist(o.agua, p) : 9)) * 6 : 0), 0); if (c < m) { m = c; spot = p; } }
  a.agua = spot; try { if (!(yield* go(a, spot, { stop: .16, run: a.n.agua < 30 })) && dist(a.pos, b) > R + .3) return; yield* beber(a, b); } finally { a.agua = null; }
}
function* beber(a, b) {
  let t = .6; while (t > 0) { const dt = yield; t -= dt; face(a, b.x, b.z, dt); } a.state = 'Bebe agua'; const h = a.sw > .72 ? .62 : 0;
  while (a.n.agua < 98) { const dt = yield; face(a, b.x, b.z, dt); pose(a, h ? { down: h, chew: .5, sniff: 0 } : { rear: .22, chew: .5, sniff: 0, lookPitch: .55 }); a.n.agua = Math.min(100, a.n.agua + 13 * dt); W.water.position.y = .27 + Math.sin(a.t * 30) * .0015; }
}
// sitio propio en el refugio; si está lleno, un rincón tranquilo junto a la pared
const RINCON = [[-15.8, -6, 0], [-6, 10.4, 1.5], [-1, 10.4, 1.6], [-15.8, 4, 3.1], [6.5, 10.5, 1.5], [3.2, -9.6, .4], [-4.2, -10.2, 1.4], [15.8, -1.2, 3.1], [12.5, 10.3, 1.5], [-5.6, -4.4, 1.2], [15.8, -7.2, 3.1], [6.6, -9.9, 1.5], [-13.8, -9.8, 1.4], [5.1, 5.6, .8]];
function lecho(a, fuera) {
  const h = W.homes[a.kind], u = SP[a.kind].scale, hem = list().filter(c => c.kind === a.kind), bebes = hem.filter(nido), m = a.kind === 'rata', en = (l, f = 0) => ({ x: h.x + Math.cos(h.yaw) * l * u + Math.sin(h.yaw) * f * u, z: h.z - Math.sin(h.yaw) * l * u + Math.cos(h.yaw) * f * u, yaw: h.yaw });
  if (nido(a)) { const k = bebes.indexOf(a); return { ...en((m ? .02 : .06) + (k % 2) * .30, .46 - (k >> 1) * .40), yaw: h.yaw + (k * 2.1) % 3 - 1.5 }; }
  const mad = bebes.some(c => c.madre === a.id), S = bebes.length ? (mad ? [-.62] : m ? [.84] : []) : m ? [-.78, 0, .78] : [-.48, .48];
  if (!fuera && hormona.cabe(a)) for (const l of S) if (!hem.some(o => o !== a && o.casa && o.casa.l === l)) return { ...en(l), l };
  const r = RINCON.map(q => [q, Math.min(...list().filter(o => o !== a).map(o => Math.min(dist(o.pos, { x: q[0], z: q[1] }), o.casa ? dist(o.casa, { x: q[0], z: q[1] }) : 99)))]).filter(q => q[1] > .9 + a.sw * .6).sort((p, q) => Math.hypot(p[0][0] - a.pos.x, p[0][1] - a.pos.z) - Math.hypot(q[0][0] - a.pos.x, q[0][1] - a.pos.z))[0]?.[0]; const c = r ? { x: r[0], z: r[1], yaw: r[2] } : { ...freeSpot(a), yaw: a.yaw }; return { ...c, fuera: true };
}
// se arrima a su sitio; si ya está cerca y toca a otro, se da por acomodado en vez de seguir empujando
function acomoda(a, h, v, dt) {
  const dx = h.x - a.pos.x, dz = h.z - a.pos.z, d = Math.hypot(dx, dz), toca = Math.hypot(a.ex || 0, a.ez || 0) > .3; if (d < .02) return;
  h.ox ??= h.x; h.oz ??= h.z; if (toca && Math.hypot(a.pos.x - h.ox, a.pos.z - h.oz) < .28 + .3 * a.sw) { h.x = a.pos.x; h.z = a.pos.z; return; }                  // su sitio pasa a ser donde ha encajado
  const k = Math.min(d, v * dt * Math.min(1, d / (.2 * a.sw) + .15)) / d; a.pos.x += dx * k; a.pos.z += dz * k;
}
function* entrar(a) {
  let h = lecho(a); a.casa = h; if (!(yield* go(a, h, { stop: .22 * a.sw + .05, max: 16 })) && !h.fuera && !['tronco', 'maceta'].includes(Fis.zona(a.pos.x, a.pos.z)) && !crias(a).length) { a.casa = h = lecho(a, true); yield* go(a, h, { stop: .3, max: 9 }); } a.free = !h.fuera; a.speed = 0; pose(a, { curl: h.fuera ? 0 : .8, crouch: .5 });
  let t = 2.4; while (t > 0 && !h.fuera) { const dt = yield; t -= dt; acomoda(a, h, .5, dt); a.yaw += clamp(wrap(h.yaw - a.yaw), -2.0 * dt, 2.0 * dt); }
}
// quien ya no cabe en el refugio atiende a las crías desde la puerta
function* asoma(f) { const D = W.homes[f.kind].door; yield* go(f, D, { stop: .35 + .45 * f.sw, max: 14 }); f.speed = 0; let t = .8; while (t > 0) { const dt = yield; t -= dt; face(f, W.homes[f.kind].x, W.homes[f.kind].z, dt); } }
function* salir(a) { const h = a.casa; pose(a); if (h && !h.fuera) yield* go(a, W.homes[a.kind].door, { stop: .3, ghost: true, max: 8 }); a.casa = null; a.free = false; }
function* sleep(a) {
  a.state = 'Se va a dormir'; pose(a); yield* entrar(a);
  a.state = 'Duerme'; pose(a, { curl: 1, blink: 1, sniff: 0, fold: .6 }); a.asleep = true;
  while (a.n.energia < 97 && !(a.gest >= GESTACION) && !(a.n.energia > 25 && (a.n.agua < 12 || (a.n.comida < 12 && foods.length) || crias(a).some(c => c.n.comida < 25)))) { yield; a.p.sniff = Math.sin(a.t * .4) > .96 ? .8 : 0; }
  a.asleep = false; if (a.gest >= GESTACION) return yield* parto(a); a.state = 'Se despereza'; pose(a, { crouch: .5, down: .3 }); yield* wait(1); pose(a, { ears: .5, chew: .6 }); yield* wait(.6); yield* salir(a);
}

// ---------- reproducción ----------
const lista = f => f.sex === 'h' && adulto(f) && !f.gest && f.celo <= 0 && !f.asleep && !f.free && f.n.comida > 40 && f.n.agua > 30 && f.n.energia > 28 && f.n.salud > 60 && f.n.animo > 45;
const novia = m => m.sex === 'm' && adulto(m) && m.n.salud > 60 && list().find(f => f.kind === m.kind && lista(f) && !parientes(m, f) && Math.max(f.sw / m.sw, m.sw / f.sw) < 1.7 && !f.pareja);
// Cortejo como el de los roedores reales: él la sigue y la huele, ella corre a saltitos y se para, montas de un segundo y aseo de ambos
function* cortejo(m, f) {
  m.state = `Corteja a ${f.name}`; m.pareja = f; f.pareja = m; pose(m, { sniff: 1, ears: .4 }); let ok = false; const sigue = () => f.deja && f.pareja === m;
  const tras = function* (t) { while (t > 0 && f.corre && sigue()) { const s0 = t, r = go(m, () => f.pos, { run: true, stop: .3, con: f, max: t }); while (true) { const dt = yield; t -= dt; if (r.next(dt).done || t <= 0) break; } if (s0 === t) t -= yield; } m.speed = 0; };
  try {
    if (!(yield* go(m, () => f.asleep || f.free ? null : f.pos, { stop: .3, con: f, max: 9 }))) return; f.deja = 1; interrupt(f, dejarse(f, m)); f.deja = 1; squeak(m, .5); m.state = `Olfatea a ${f.name}`; let t = 2.4; while (t > 0 && sigue()) { const dt = yield; t -= dt; face(m, f.pos.x, f.pos.z, dt); pose(m, { sniff: 1, chew: .5, down: .15, ears: .4 }); }
    const veces = 3; for (let k = 0; k < veces && sigue(); k++) {
      f.corre = freeSpot(f); m.state = `Persigue a ${f.name}`; yield* tras(k ? 1.8 : 3.4); f.corre = null; if (!sigue()) return; f.fase = 'espera'; m.state = `Se acerca a ${f.name}`;
      if (!(yield* go(m, () => V3.set(f.pos.x - Math.sin(f.yaw) * .9 * f.sw, 0, f.pos.z - Math.cos(f.yaw) * .9 * f.sw), { stop: .12, con: f, max: 4 })) && dist(m.pos, f.pos) > 1.5 * f.sw) continue; if (!sigue()) return;
      m.speed = 0; m.monta = f; f.monta = m; f.fase = 'quieta'; m.state = `Se aparea con ${f.name}`; t = 0; const x0 = m.pos.x, z0 = m.pos.z;
      while (t < 2.1 && sigue()) { const dt = yield; t += dt; const e = Math.min(1, t / .55), s = e * e * (3 - 2 * e), atr = (t > 1.7 ? .74 + (t - 1.7) * .9 : .74) * (.35 * m.sw + .65 * f.sw), tx = f.pos.x - Math.sin(f.yaw) * atr, tz = f.pos.z - Math.cos(f.yaw) * atr; m.pos.x = lerp3(x0, tx, s); m.pos.z = lerp3(z0, tz, s); m.yaw += clamp(wrap(f.yaw - m.yaw), -8 * dt, 8 * dt); m.speed = 0; pose(m, t < 1.7 ? { rear: .56 * s, hold: .3, down: .5, blink: .35, ears: .5, sniff: .2 } : { rear: .15, ears: .3 }); }
      m.monta = f.monta = null; if (!sigue()) return; ok = k === veces - 1 || ok; f.fase = 'asea'; m.state = 'Se asea'; t = 2.6; pose(m, { groom: .8, sit: .8, fold: .3 }); while (t > 0) { const dt = yield; t -= dt; m.speed = 0; }
    }
    if (!ok) return; f.fase = 'juntos'; yield* go(m, () => f.pos, { stop: .3, con: f, max: 4 }); m.state = `Se acurruca con ${f.name}`; t = 4; while (t > 0 && sigue()) { const dt = yield; t -= dt; face(m, f.pos.x, f.pos.z, dt); pose(m, { crouch: .4, chew: .7, blink: .5, down: .15, sniff: .4 }); }
  } finally { m.monta = f.monta = null; if (ok) { f.gest = 1e-3; f.papa = m.id; f.n.animo = Math.min(100, f.n.animo + 12); m.n.animo = Math.min(100, m.n.animo + 12); log(`${m.name} y ${f.name} han formado pareja. ¡${f.name} espera crías!`); } if (f.pareja === m) f.pareja = null; m.pareja = null; f.corre = null; f.fase = ''; }
}
const V3 = new THREE.Vector3(), lerp3 = THREE.MathUtils.lerp;
function* dejarse(f, m) {
  let t = 0; f.fase = ''; f.deja = 1; try { while (f.pareja === m && t < 70) {
    if (f.corre) { f.state = 'Se hace de rogar'; pose(f, { ears: .8 }); yield* go(f, f.corre, { run: true, stop: .4, max: 1.9 }); f.corre = null; f.speed = 0; }
    const dt = yield; t += dt; f.speed = 0; if (f.fase === 'quieta') { f.state = `Se aparea con ${m.name}`; pose(f, { lord: 1, crouch: .55, ears: .5 + .5 * Math.sin(f.t * 34), fold: .3, sniff: .1, blink: .2 }); continue; }
    if (f.fase === 'espera') { f.state = 'Se queda quieta'; pose(f, { crouch: .4, ears: .5 + .5 * Math.sin(f.t * 34), sniff: .4 }); continue; } if (f.fase === 'asea') { f.state = 'Se asea'; pose(f, { groom: .7, sit: .75, fold: .3 }); continue; }
    f.state = f.fase === 'juntos' ? `Se acurruca con ${m.name}` : 'Se deja cortejar'; face(f, m.pos.x, m.pos.z, dt); pose(f, f.fase === 'juntos' ? { crouch: .5, blink: .6, fold: .3 } : { sniff: 1 }); } } finally { f.deja = 0; }
}
function* parto(f) {
  if (!f.free) { f.state = 'Busca el nido'; pose(f); yield* entrar(f); } f.state = 'Está de parto'; pose(f, { crouch: .7, curl: .45, down: .5, blink: .35 }); f.asleep = false; const papa = A[f.papa] || { id: f.papa, genes: f.genes }, k = 2 + Math.random() * (f.obeso + f.flaco > .5 ? 1.2 : 3.4) | 0; let n = 0; f.gest = 0; f.celo = 36;
  for (let i = 0; i < k; i++) { yield* wait(1.6); const c = spawn(hijo(f, papa, [...list().map(a => a.name), ...(fuga?.fuera || []).map(f => f.q.name)])), h = lecho(c); c.place(h.x, h.z, h.yaw); c.free = true; c.cria = true; c.casa = h; squeak(c, .4); n++; }
  log(`${f.name} ha tenido ${n === 1 ? 'una cría' : n + ' crías'}.`); refrescar(); store(); yield* amamantar(f);
}
function* amamantar(f) {
  if (!f.free) { f.state = 'Vuelve con las crías'; pose(f); yield* hormona.cabe(f) ? entrar(f) : asoma(f); } f.state = 'Amamanta a las crías'; pose(f, { crouch: .55, curl: .4, blink: .5, down: .25, sniff: .2 }); let t = 14;
  while (t > 0 && crias(f).some(c => c.n.comida < 97)) { const dt = yield; t -= dt; for (const c of crias(f)) { c.n.comida = Math.min(100, c.n.comida + 13 * dt); c.n.agua = Math.min(100, c.n.agua + 13 * dt); c.n.animo = Math.min(100, c.n.animo + 4 * dt); } f.n.comida = Math.max(0, f.n.comida - .5 * dt); f.p.down = .25 + .2 * Math.sin(f.t * 1.2); f.p.chew = Math.sin(f.t * .8) > 0 ? .5 : 0; } yield* salir(f);
}
function* enNido(a) { // la cría no camina: duerme en montón y se remueve
  const h = a.casa ||= lecho(a); if (Math.hypot(a.pos.x - h.x, a.pos.z - h.z) > 1.1) { a.pos.x = h.x; a.pos.z = h.z; } a.free = true; a.speed = 0; a.cria = true; let t = rnd(2, 6), mv = 0; while (t > 0 && nido(a)) { const dt = yield; t -= dt; mv -= dt; if (mv < 0) mv = rnd(.5, 2.5); const inq = a.n.comida < 40 ? 1 : .35; a.state = a.n.comida < 40 ? 'Reclama a su madre' : 'Duerme en el nido'; if (inq === 1 && Math.random() < dt * .5) squeak(a, .3); pose(a, { curl: .55, crouch: .6, blink: a.bio > .24 ? .6 : 1, sniff: .3, lookYaw: Math.sin(a.t * 1.7) * .4 * inq, lookPitch: Math.sin(a.t * 2.3) * .3 * inq }); a.yaw += Math.sin(a.t * 1.1) * dt * .5 * inq; acomoda(a, h, .25, dt); }
  if (!nido(a)) { a.cria = false; log(`${a.name} ya sale del nido.`); yield* salir(a); }
}
function* seguirMadre(a) { const m = A[a.madre]; a.state = `Sigue a ${m.name}`; pose(a); yield* go(a, () => m.free ? null : m.pos, { stop: a.sw + m.sw * .4, con: m, run: dist(a.pos, m.pos) > 2, max: 6 }); }
function* jugar(a, b) { a.state = `Juega con ${b.name}`; pose(a, { ears: .5 }); squeak(a, .4); if (b.act && /Observa|Explora|Olfatea|alza|Sigue/.test(b.state)) interrupt(b, (function* () { b.state = `Juega con ${a.name}`; pose(b); for (let i = 0; i < 2; i++) yield* go(b, freeSpot(b), { run: true, stop: .4, max: 2.2 }); })()); yield* go(a, () => b.free ? null : b.pos, { run: true, stop: .3, con: b, max: 5 }); pose(a, { rear: .8, ears: .5 }); a.speed = 0; yield* wait(1); a.n.animo = Math.min(100, a.n.animo + 5); }

function* groom(a) { a.state = 'Se acicala'; a.speed = 0; pose(a, { groom: 1, sit: .9, fold: .4 }); let t = rnd(4, 8); while (t > 0 && a.n.higiene < 100) { const dt = yield; t -= dt; a.n.higiene = Math.min(100, a.n.higiene + 7 * dt); a.p.groom = Math.sin(a.t * .9) > -.6 ? 1 : .15; } pose(a); yield* wait(.4); }
function* rear(a) { a.state = 'Se alza a olfatear'; a.speed = 0; pose(a, { rear: 1, sniff: 1, ears: .5 }); let t = rnd(1.6, 3.4); while (t > 0) { t -= yield; a.p.lookYaw = Math.sin(a.t * 1.3) * .6; a.p.lookPitch = Math.sin(a.t * .9) * .25; } pose(a); yield* wait(.5); }
function* explore(a) {
  a.state = 'Explora'; pose(a); const near = Math.random() < .55 ? Math.random() < .5 ? { x: Math.sign(a.pos.x || 1) * 15.6, z: clamp(a.pos.z + rnd(-6, 6), -9.6, 9.8) } : { x: clamp(a.pos.x + rnd(-7, 7), -15, 15), z: Math.sign(a.pos.z || 1) * 9.9 } : freeSpot(a); yield* go(a, W.obstacles.every(o => dist(near, o) > o.r + a.S.r + .25) ? near : freeSpot(a), { stop: .3, max: 9 });
  a.state = 'Olfatea el serrín'; pose(a, { down: .9, sniff: 1 }); let t = rnd(1, 2.6); while (t > 0) { t -= yield; a.p.lookYaw = Math.sin(a.t * 2.2) * .5; } if (Math.random() < .45) yield* rear(a);
}
function* idle(a) { a.state = 'Observa'; pose(a, { sniff: .8, crouch: .15 }); let t = rnd(1.2, 3); while (t > 0) { t -= yield; const o = follow === a ? cam.position : a.other.pos; a.p.lookYaw = clamp(wrap(Math.atan2(o.x - a.pos.x, o.z - a.pos.z) - a.yaw), -.8, .8); } }
function* runWheel(a) {
  if (W.ocupada) return yield* explore(a); a.state = 'Va a la rueda'; pose(a); const w = W.wheel.position; if (!(yield* go(a, { x: w.x + .1, z: w.z + 1.25, id: 'rueda' }, { stop: .25 })) || W.ocupada) return; W.ocupada = a; a.free = true; yield* go(a, { x: w.x, z: w.z + .02 }, { stop: .22, ghost: true, max: 4 });
  a.state = 'Corre en la rueda'; let t = rnd(9, 18), sp = 0; const ry = w.y - W.wheelR + .02;
  while (t > 0 && a.n.energia > 15) { const dt = yield; t -= dt; a.pos.y += (ry - a.pos.y) * Math.min(1, 8 * dt); a.ground = a.pos.y; a.pos.x += (w.x - a.pos.x) * Math.min(1, 4 * dt); a.pos.z += (w.z - a.pos.z) * Math.min(1, 4 * dt); a.yaw += clamp(wrap(Math.PI / 2 - a.yaw), -6 * dt, 6 * dt); sp += (Math.min(1, t) * 3.3 - sp) * Math.min(1, 1.6 * dt); a.treadmill = true; a.speed = sp; a.belt.set(-sp, 0, 0); W.spin.rotation.z += sp / W.wheelR * dt; a.n.energia -= .5 * dt; a.n.animo = Math.min(100, a.n.animo + 1.6 * dt); }
  leaveWheel(a); pose(a, { crouch: .3 }); yield* go(a, { x: w.x + .1, z: w.z + 1.35 }, { stop: .25, ghost: true, max: 4 }); a.free = false;
}
function leaveWheel(a) { if (W.ocupada === a) W.ocupada = null; a.treadmill = false; a.belt.set(0, 0, 0); a.speed = 0; a.ground = 0; a.drop = true; a.zona = ''; }
function* social(a, b) {
  const igual = a.kind === b.kind; a.state = igual ? `Busca a ${b.name}` : a.kind === 'rata' ? `Se acerca a ${b.name}` : 'Se acerca con cautela'; pose(a, { sniff: 1 }); if (!(yield* go(a, () => b.asleep || b.free ? null : b.pos, { stop: .3, con: b, max: 7 }))) return;
  a.state = igual ? `Acicala a ${b.name}` : `Olfatea a ${b.name}`; let t = igual ? 3.2 : 2; while (t > 0) { const dt = yield; t -= dt; face(a, b.pos.x, b.pos.z, dt); a.p.sniff = 1; a.p.chew = igual ? .6 : 0; a.p.blink = igual ? .3 : 0; a.p.down = a.sw > b.sw * 1.3 ? .35 : .1; if (igual) b.n.higiene = Math.min(100, b.n.higiene + 4 * dt); } a.trust = Math.min(100, a.trust + 3); b.trust = Math.min(100, b.trust + 3); a.n.animo = Math.min(100, a.n.animo + 5); squeak(b, .5);
}
function* flee(a) { a.state = `Huye de ${a.rival.name}`; pose(a, { ears: 1, crouch: .2, sniff: 0 }); squeak(a, 1); a.stress = 1; yield* go(a, safeSpot(a), { run: true, stop: .3, max: 4 }); a.state = 'Se queda inmóvil'; pose(a, { crouch: .9, sniff: .6, fold: .5 }); a.speed = 0; yield* wait(rnd(.8, 1.8)); a.trust = Math.min(100, a.trust + 1); }
function* faint(a) { a.state = 'Está muy débil'; a.speed = 0; pose(a, { crouch: 1, down: .8, blink: .75, sniff: .1, fold: .8 }); a.asleep = true; yield* wait(3); a.asleep = false; }
function* petted(a) { a.state = 'Disfruta de la caricia'; a.speed = 0; pose(a, { crouch: .7, blink: .85, fold: .6, sniff: .1, lookPitch: .2 }); yield* wait(1.8); }

// ---------- hormigas ----------
function* picada(a) {                                    // huye de ellas y luego se las quita con patas y boca
  a.state = '¡Le pican las hormigas!'; a.asleep = false; pose(a, { ears: 1, sniff: 0 }); squeak(a, 1); a.stress = Math.max(a.stress, .4); a.picor = 0; let b = null, bs = -1; for (let i = 0; i < 10; i++) { const c = freeSpot(a), s = Math.min(3, dist(a.pos, c)) + Math.min(...horm.lista.filter(h => h.est !== 'muerde').map(h => dist(h.pos, c)), 3); if (s > bs) { bs = s; b = c; } }
  if (horm.guerra?.vic === a) { a.state = 'Huye del enjambre'; const h = W.homes[a.kind]; yield* go(a, Math.random() < .6 ? { x: h.x, z: h.z } : b, { run: true, stop: .35, max: 6 }); } else yield* go(a, b, { run: true, stop: .4, max: 2.6 }); a.speed = 0; a.state = 'Se sacude las hormigas'; pose(a, { groom: 1, sit: .85, fold: .5 }); let t = .5, n = 0;
  while (t > 0 || horm.enCima(a).length) { const dt = yield; t -= dt; a.p.groom = 1; if (t <= 0) { const h = horm.enCima(a)[0]; if (!h || ++n > 14) break; t = rnd(.28, .55); if (Math.random() < .15) comerHormiga(a, h); else horm.suelta(h, 1); } }
  a.prot = a.t + (horm.n > 10 ? rnd(7, 11) : rnd(30, 60)); a.trust = Math.max(0, a.trust - .5); pose(a, { groom: .8, sit: .8 }); yield* wait(1.2);
}
function comerHormiga(a, h) { horm.quita(h); a.n.comida = Math.min(100, a.n.comida + (a.kind === 'rata' ? 1.2 : 4)); a.n.animo = Math.min(100, a.n.animo + 2); crunch(a); if (lupa === h) lupa = null; }
function* cazar(a) {
  a.caza = a.t + rnd(20, 40) * (horm.n > 30 ? 1 : 2.5); for (let k = horm.n > 30 ? 2 : 1; k > 0; k--) { const h = horm.presa(a, 2.6); if (!h) return; a.state = 'Acecha a una hormiga'; pose(a, { sniff: 1, down: .3, ears: .6 }); if (!(yield* go(a, () => h.muerta || h.est === 'dentro' ? null : h.pos, { run: true, stop: a.S.reach * .95, max: 3.2 }))) return;
    pose(a, { down: 1, ears: .4 }); let t = .28; while (t > 0) { const dt = yield; t -= dt; face(a, h.pos.x, h.pos.z, dt, 8); } if (h.muerta || dist(a.pos, h.pos) > a.S.reach + .28) continue;
    const p = h.pos.clone(); comerHormiga(a, h); horm.furia(p, 1.4, 5); a.state = 'Se come una hormiga'; log(`${a.name} se come una hormiga.`); pose(a, { chew: 1, sit: .5, sniff: .2 }); yield* wait(1.1); }
}

function choose(a) {
  if (nido(a)) return enNido(a); if (a.gest >= GESTACION) return parto(a);
  const n = a.n, R = () => rnd(.75, 1.25), C = [], night = 1 - day; const f = foods.filter(f => !f.held && !f.gone && f.o.position.y < .5 && !(f.miss?.[a.kind] > a.t)).sort((x, y) => smell(a, y) - smell(a, x))[0];
  if (n.salud < 6) { if (n.agua < 20 && (n.agua <= n.comida || !f)) return drink(a); if (f && n.comida < 60) return eat(a, f); return faint(a); }
  if (f && n.comida < 94) C.push([(100 - n.comida) * 1.15 * smell(a, f) + (f.age < 8 ? 22 : 0) + 6, () => eat(a, f)]);
  if (f && n.comida >= 94 && f.def.fat >= 1.2) C.push([rnd(4, 30) * f.def.fat / 1.5, () => eat(a, f)]);       // golosinas: comen sin hambre
  vida.opciones(a, C); bestias.opciones(a, C); mentes.opciones(a, C); fuga.opciones(a, C);
  if (horm.n && adulto(a) && !((a.caza ??= a.t + rnd(10, 60)) > a.t) && horm.presa(a, 2.2)) C.push([rnd(14, 46) + (100 - n.comida) * .3, () => cazar(a)]);
  C.push([(100 - n.agua) ** 1.25 * .42 * R(), () => drink(a)], [(100 - n.energia) ** 1.3 * .30 * (1 + .5 * day) * R(), () => sleep(a)], [(100 - n.higiene) * .62 * R() + rnd(0, 14), () => groom(a)], [rnd(14, 34) * (.8 + .4 * night), () => explore(a)], [rnd(4, 26), () => idle(a)], [rnd(2, 22), () => rear(a)]);
  const hijos = crias(a), fam = !adulto(a) && A[a.madre], ami = list().filter(b => b !== a && !b.asleep && !b.free), p = novia(a);
  if (a.sex === 'h' && hijos.length) { const m = Math.min(...hijos.map(c => c.n.comida)); if (m < 72) C.push([(100 - m) * 1.15, () => amamantar(a)]); }
  if (p && !a.pareja) C.push([rnd(34, 60), () => cortejo(a, p)]);
  if (fam && !fam.free) C.push([rnd(0, 34) * (1.4 - a.bio), () => seguirMadre(a)]); if (!adulto(a)) { const q = ami.filter(b => b.kind === a.kind && !adulto(b))[0]; if (q) C.push([rnd(0, 38), () => jugar(a, q)]); }
  if (a.kind === 'raton' && n.energia > 45 && a.bio > .6 && a.gest < .6 && hormona.cabe(a) && !W.ocupada) C.push([rnd(0, 34) * (.6 + .6 * night) + (100 - n.animo) * .12, () => runWheel(a)]);
  if (ami.length) { const q = ami[Math.random() * ami.length | 0], k = q.kind === a.kind ? 1.1 : a.kind === 'raton' ? a.trust / 90 : .7; C.push([rnd(0, 24) * k + (100 - n.animo) * .08, () => social(a, q)]); }
  return C.sort((x, y) => y[0] - x[0])[0][1]();
}
function interrupt(a, g) { a.act?.return?.(); if (a.treadmill || W.ocupada === a) leaveWheel(a); for (const f of foods) { if (f.held === a) { f.held = null; f.rest = false; f.v.set(0, 0, 0); f.w.set(0, 0, 0); } if (f.by === a) f.by = null; } a.asleep = false; a.free = false; a.act = g; }

// ---------- metabolismo: h = horas vitales; hc = horas del calendario ----------
function live(a, h, hc) {
  const n = a.n, act = a.asleep ? .5 : 1 + clamp(a.speed / a.S.run, 0, 1) * .9, m = (a.kind === 'raton' ? 1.3 : 1) * (a.gest ? 1.25 : 1) * (nido(a) ? 1.5 : adulto(a) ? 1 : 1.15) * Math.max(.62, Math.sqrt(4 / Math.max(4, list().length)));   // en familia numerosa gastan menos: menos trabajo para quien les da de comer
  n.comida = Math.max(0, n.comida - 2.6 * act * m * h); n.agua = Math.max(0, n.agua - 4 * act * h); n.energia = clamp(n.energia + (a.asleep ? 17 : -5.0 * act) * h, 0, 100); n.higiene = Math.max(nido(a) ? 60 : 0, n.higiene - 5 * h); if (nido(a) && A[a.nodriza || a.madre]) { n.energia = 90; n.agua = Math.max(n.agua, 30); n.salud = Math.max(n.salud, 40); }
  if (a.bio < 1) { const b0 = a.bio; a.bio = Math.min(1, a.bio + hc / 24 / CRECER * (n.comida > 20 ? 1 : .4)); a.age += hc / 24 * 15; if ((a.crec = (a.crec || 0) + hc) > .15 || a.bio === 1) { a.crec = 0; crecer(a); } if (b0 < 1 && a.bio === 1) { log(`${a.name} ya es adult${o_a(a)}.`); refrescar(); } }
  hormona.paso(a, h);
  if (a.gest) a.gest = Math.min(GESTACION, a.gest + hc / 24); else if (a.celo > 0) a.celo -= hc; n.animo = clamp(n.animo + (n.comida > 40 && n.agua > 40 ? .3 : -3.5) * h, 0, 100);
  const bad = (n.comida < 8) + (n.agua < 8) * 1.4; if (n.salud > 0) n.salud = clamp(n.salud + (bad ? -4 * bad : n.comida > 35 && n.agua > 35 ? 2.4 : 0) * h, 0, 100);
  a.w += a.S.g * h * (n.comida < 8 ? -.020 : n.comida < 25 ? -.010 : -.0012 * act * (a.w / a.S.g) ** 1.6); a.w = clamp(a.w, a.S.g * .56, a.S.g * 2.5); vida.cuerpo(a, h, hc); a.age += hc / 24; a.stress = Math.max(0, a.stress - h);
}

// ---------- bucle ----------
const sv = new THREE.Vector3(), tv = new THREE.Vector3(), clk = new THREE.Clock(); let uiT = 0, saveT = 0;
// Un día dura DIA segundos a velocidad 1. El calendario (sol, crecer, embarazo, vejez, descomposición) va con el reloj;
// el hambre, la sed, el sueño y las heridas van con el tiempo en que los animales se mueven, para que les dé tiempo a atenderse.
const DIA = 60, VITAL = .045, MOT = { 0: 0, 1: 1, 2: 1.4, 4: 2.2 };
function step(real) {
  const mot = MOT[speed]; if (!mot || !(real > 0)) return; const h = real * speed * 24 / DIA; clock = (clock + h) % 24; day = W.sky(clock); const total = real * mot, N = Math.ceil(total / .025), dt = total / N, hv = total * VITAL; scene.updateMatrixWorld(); cam.updateMatrixWorld(); sv.copy(W.sun.position).normalize().transformDirection(cam.matrixWorldInverse);
  for (let i = 0; i < N; i++) { physFood(dt); if (horm.n || horm.cria.length) horm.paso(dt); if (horm.restos.length) horm.cadaveres(dt, h / N); if (esco.n || esco.mudas.length) esco.paso(dt, h / N, hv / N);
    mentes.paso(dt, h / N); fuga.paso(dt, h / N); colmena.paso(dt);
    for (const a of list()) {
      if (a.sw < .75 * a.rival.sw && (a.kind === 'raton' || a.rival.gh > 1.2) && !a.asleep && !a.free && a.stress < .3 && a.n.salud > 6 && !a.act?.fl && a.rival.speed > 2 && dist(a.pos, a.rival.pos) < 1.3 + .6 * a.rival.sw && rnd(0, 1) < dt * 5 * (1 - a.trust / 110)) { const g = flee(a); g.fl = 1; interrupt(a, g); }
      if (esco.n) { const g = esco.alarma(a, dt); if (g) interrupt(a, g); }
      if (a.mente > .5) { const g = mentes.alarma(a); if (g) interrupt(a, g); }
      if (horm.fieras) { const g = bestias.alarma(a); if (g) interrupt(a, g); }
      if (a.mord && a.picor > .7 && !a.free && !a.cria && a.act && !a.act.ho && a.n.salud > 6) { const g = picada(a); g.ho = 1; interrupt(a, g); }
      const w0 = a.yaw; if (!a.act) { pose(a); a.act = choose(a); } if (a.act.next(dt).done) a.act = null;
      { let dw = a.yaw - w0; if (a.ew && dw * a.ew < 0) dw *= 1 - .9 * Math.min(1, Math.abs(a.ew) * 1.6); a.gira = a.treadmill ? dw / dt : (a.gira || 0) + (dw / dt - (a.gira || 0)) * (1 - Math.exp(-dt / .07)); a.yaw = w0 + a.gira * dt; }           // no gira contra el cuerpo que toca
      if (!a.treadmill) { let vx = Math.sin(a.yaw) * a.speed, vz = Math.cos(a.yaw) * a.speed; const cn = vx * (a.ex || 0) + vz * (a.ez || 0); if (cn < 0) { const e2 = Math.max(.05, a.ex * a.ex + a.ez * a.ez), c = cn / e2 * Math.min(1, Math.sqrt(e2) * 1.4); vx -= c * a.ex; vz -= c * a.ez; } a.pos.x += vx * dt; a.pos.z += vz * dt; const z = Fis.zona(a.pos.x, a.pos.z); a.zona = a.kind === 'raton' && z !== 'tronco' ? z : ''; a.pos.y += (a.suelo(a.pos.x, a.pos.z) + (a.aire || 0) - a.pos.y) * Math.min(1, 12 * dt); a.ground = a.pos.y; a.belt.set(0, 0, 0); }
    }
    const L = list(); for (const a of todos()) if (!a.esf) { a.update(1e-3, sv); esferas(a); } Fis.resolver(todos(), dt); for (const a of vida.muertos) { a.U.uSun.value.copy(sv); if (a.roll >= 1 && (a.reposo = (a.reposo || 0) + dt) > 2.5) { a.group.position.y = a.pos.y + a.alza() - (a.hunde || 0); continue; } a.pos.y += (Fis.suelo(a.pos.x, a.pos.z) - a.pos.y) * Math.min(1, 12 * dt); a.ground = a.pos.y; a.update(dt, sv); esferas(a); }
    for (const a of L) { a.prieto = Math.max(0, (a.prieto || 0) - dt); a.apr = (a.apr || 1) + ((a.prieto ? .62 : 1) - (a.apr || 1)) * Math.min(1, 3 * dt); a.quieto = !a.speed; a.update(dt, sv); esferas(a);
      for (const f of foods) if (f.held === a) { f.o.position.lerp(f.mouth ? a.mouthW : tv.copy(a.handMid).lerp(a.mouthW, .35).add(V3.set(Math.sin(a.yaw), -.35, Math.cos(a.yaw)).multiplyScalar(f.def.size * .55)), Math.min(1, 14 * dt)); f.o.rotation.y += dt * .6; }
    } }
  for (const a of list()) live(a, hv, h); vida.revisa(); vida.cadaveres(total, h); vida.llegadas(h); W.polvo(performance.now() / 1000, day);
}
// un fallo en un animal o en la interfaz se anota, pero nunca detiene la imagen
const fallos = new Set(), intenta = (f, x) => { try { f(x); } catch (e) { if (!fallos.has(e.message) && fallos.size < 20) { fallos.add(e.message); console.error(e); } } };
function frame() {
  const real = Math.min(clk.getDelta(), .08); intenta(step, real); intenta(hormona.dibuja, real);
  if (follow) { tv.copy(follow.pos).setY(follow.pos.y + .42 * follow.sw).sub(orbit.target).multiplyScalar(1 - Math.exp(-4 * real)); orbit.target.add(tv); cam.position.add(tv); }
  if (lupa) { if (lupa.muerta || lupa.fuera || lupa.est === 'dentro') lupa = lupa.largo ? esco.lista[0] || null : otraHormiga(); if (!lupa) setFollow(null); else { tv.copy(lupa.pos).addScaledVector(lupa.up, .1 * lupa.L).sub(orbit.target).multiplyScalar(1 - Math.exp(-7 * real)); orbit.target.add(tv); cam.position.add(tv); } }
  if (desliza.id === null && desliza.v.lengthSq() > 1e-4) { traslada(desliza.v.x * real, desliza.v.z * real); desliza.v.multiplyScalar(Math.exp(-6 * real)); }
  if (lupa) { cam.position.z = Math.max(cam.position.z, -10.8); cam.position.x = clamp(cam.position.x, -16.5, 16.5); }
  orbit.target.set(clamp(orbit.target.x, -16.6, 16.6), clamp(orbit.target.y, orbit.minDistance < 1 ? -.02 : .1, 2), clamp(orbit.target.z, -11, 11)); orbit.update(); cam.position.y = Math.max(cam.position.y, lupa ? .06 : .12); draw(); intenta(() => mentes.dibuja(cam, real));
  if ((uiT += real) > .25) { uiT = 0; intenta(paint); } if ((saveT += real) > 5) { saveT = 0; store(); }
}

// hebras de pelo completas y procesado de cámara en todos los animales
function quality(a) { a.setStrands(a.kind === 'rata' ? 210000 : 130000); a.setShells(14); }
function draw() {
  W.foco(orbit.target, cam.position.distanceTo(orbit.target));
  // reparto de calidad: detalle completo para los que más se ven; los que quedan fuera del encuadre no se dibujan
  cam.updateMatrixWorld(); vis.setFromProjectionMatrix(pvm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const cola = todos().map(a => [a, cam.position.distanceTo(a.pos)]).sort((x, y) => x[1] / x[0].sw - y[1] / y[0].sw); let i = 0;
  for (const [a, d] of cola) { bola.center.copy(a.pos).y += .4 * a.sw; bola.radius = 2.2 * a.sw; if (!(a.group.visible = vis.intersectsSphere(bola))) continue; const pr0 = i++ < 8 ? 1 : i < 16 ? .6 : .35; a.setShells(pr0 < 1 || d / a.sw > 18 ? 8 : 14); a.U.uFot.value = (a.U.uFot.value + 1) % 32; a.U.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / post.sy; a.lod(d, pr0, a.U.uPix.value); }
  esco.dibuja(cam); restos.dibuja([...vida.muertos, ...bichos()], performance.now() / 1000); const HV = horm.dibuja(cam, 2 * Math.tan(cam.fov * Math.PI / 360) / post.sy);
  // enfoque: el animal seguido o el más centrado, con el cuerpo entero (y sus vecinos próximos) dentro de la zona nítida
  cam.updateMatrixWorld(); sunV.copy(W.sun.position).normalize().transformDirection(cam.matrixWorldInverse); let suj = null, best = 1e9; const z = a => -tv.copy(a.pos).setY(a.pos.y + .4 * a.sw).applyMatrix4(cam.matrixWorldInverse).z;
  for (const a of todos()) { if (!a.group.visible) continue; const d = z(a), c = Math.hypot(tv.x, tv.y) / d + (follow === a ? -9 : 0) - .5 * a.sw / d; if (d > .2 && c < best) { best = c; suj = a; } }
  const zo = -tv.copy(orbit.target).applyMatrix4(cam.matrixWorldInverse).z, zs = suj ? z(suj) : zo, m = suj ? 1.3 * suj.sw : .5; let n0 = zs - m, n1 = zs + m; for (const a of todos()) if (a.group.visible) { const d = z(a); if (d > zs * .6 && d < zs * 1.7) { n0 = Math.min(n0, d - 1.3 * a.sw); n1 = Math.max(n1, d + 1.3 * a.sw); } }
  if (lupa) { const d = -tv.copy(lupa.pos).applyMatrix4(cam.matrixWorldInverse).z; n0 = d - .8 * lupa.L; n1 = d + .9 * lupa.L; }
  n0 = Math.max(.1, n0); if (!banda.y || post.n < 2) banda.set(n0, n1); else { banda.x += (n0 - banda.x) * .15; banda.y += (n1 - banda.y) * .15; }
  post.mover([...cola.map(q => q[0]), ...HV]); post.render(scene, cam, banda, sunV, performance.now() / 1000);
}

// ---------- interfaz ----------
const BARS = [['comida', 'Saciedad'], ['agua', 'Agua'], ['energia', 'Energía'], ['higiene', 'Higiene'], ['animo', 'Ánimo'], ['salud', 'Salud']];
function buildUI() {
  for (const k of ['rata', 'raton']) { const f = $('f-' + k); f.querySelector('.fam').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sel0[k] = b.dataset.id; if (follow && follow.kind === k) setFollow(A[sel0[k]]); refrescar(); }); f.querySelector('.mas').addEventListener('click', e => { const on = f.classList.toggle('abierta'); e.currentTarget.setAttribute('aria-expanded', on); }); f.querySelector('.adoptar').addEventListener('click', () => A[sel0[k]] ? adoptar(A[sel0[k]]) : vida.pareja(k)); }
  refrescar(); for (const k of ['rata', 'raton']) $('f-' + k).querySelector('.barras').innerHTML = BARS.map(([b, l]) => `<div class="b" role="meter" aria-label="${l}" aria-valuemin="0" aria-valuemax="100" data-b="${b}"><span>${l}</span><i><u></u></i></div>`).join('');
  const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r2.setSize(144, 144); r2.toneMapping = THREE.ACESFilmicToneMapping; const s2 = new THREE.Scene(), c2 = new THREE.PerspectiveCamera(28, 1, .1, 20), l2 = new THREE.DirectionalLight(0xffffff, 3.2); l2.position.set(-2, 4, 3); s2.add(l2, new THREE.HemisphereLight(0xffffff, 0xb08a60, 2.2));
  $('bandeja').innerHTML = TRAY.map((f, i) => `<button type="button" data-f="${f.id}" aria-pressed="false" title="${f.note} (tecla ${(TECLA.indexOf(f) + 1) % 10})"><img alt="" draggable="false"><b>${f.name}</b></button>`).join('');
  TRAY.forEach((f, i) => { const g = new THREE.Group(); if (f === HORMIGAS) g.add(horm.muestra()); else if (f === ESCOLOPENDRA) g.add(esco.muestra()); else if (esJeringa(f)) g.add(hormona.muestra(f === VACUNA ? 'mente' : 'fuerte')); else for (let j = 0; j < Math.min(3, f.n); j++) { const o = makeFood(f); o.scale.setScalar(f.n > 1 ? .62 : 1); if (f.n > 1) o.position.set((j - 1) * .8, j === 1 ? .35 : -.25, j === 1 ? -.4 : .2); o.rotation.set(.1, .6 + j * 1.1 + (f.id === 'manzana' ? 1.9 : 0), .12 * j); g.add(o); } s2.add(g); const d = f === HORMIGAS || esJeringa(f) ? 4.6 : f.n > 1 ? 5.4 : 5; c2.position.set(1.2, 2.6, d); c2.lookAt(0, 0, 0); r2.render(s2, c2); $('bandeja').children[i].firstElementChild.src = r2.domElement.toDataURL(); s2.remove(g); }); r2.dispose(); r2.forceContextLoss();
  let drag = null; const pickFood = id => { sel = sel?.id === id ? null : TRAY.find(f => f.id === id); showSel(); };
  $('bandeja').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || e.button || drag && !drag.used) return; drag = { id: e.pointerId, f: TRAY.find(f => f.id === b.dataset.f), x: e.clientX, y: e.clientY, on: false }; });
  addEventListener('pointermove', e => { if (!drag || drag.fin || e.pointerId !== drag.id) return; if (e.pointerType === 'mouse' && !(e.buttons & 1)) return corta(); if (!drag.on && drag.y - e.clientY > 26) { drag.on = true; const g = $('fantasma'); g.src = $('bandeja').querySelector(`[data-f=${drag.f.id}] img`).src; g.hidden = false; } if (drag.on) $('fantasma').style.transform = `translate(${e.clientX - 36}px,${e.clientY - 36}px)`; });
  const corta = () => { $('fantasma').hidden = true; drag = null; }; addEventListener('blur', corta); document.addEventListener('visibilitychange', corta);      // el arrastre se perdió: no dejar la imagen colgada
  const end = e => { if (!drag || e.pointerId !== drag.id || e.type === 'pointerup' && e.button) return; drag.fin = true; $('fantasma').hidden = true; if (drag.on) { const p = hit(e.clientX, e.clientY); if (e.type === 'pointerup' && esJeringa(drag.f)) pincha(e.clientX, e.clientY, drag.f); else if (e.type === 'pointerup' && p) give(drag.f, p); drag.used = true; } const d = drag; setTimeout(() => { if (drag === d) drag = null; }); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  $('bandeja').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !drag?.used) pickFood(b.dataset.f); });
  addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; const i = e.key === '0' ? 9 : +e.key - 1; if (TECLA[i]) pickFood(TECLA[i].id); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (sel) give(sel, freeSpot(list()[0] || NADIE)); } else if (e.key === 'Escape') { sel = null; setFollow(null); showSel(); } });
  let dn = null; const cv = renderer.domElement; cv.addEventListener('pointerdown', e => dn = { x: e.clientX, y: e.clientY, t: performance.now() });
  cv.addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 7 || performance.now() - dn.t > 500) return; const a = hitAnimal(e.clientX, e.clientY); if (!a && !sel) { const m = vida.muertos.find(m => ray.ray.distanceToPoint(restos.centro(m, tv)) < Math.max(.5 * m.sw, .2)); if (m) { setFollow(m); return log(`${m.name}: ${fase(m)}.`); } } if (!sel && esco.n) { aim(e.clientX, e.clientY); let b = null, bd = 1; for (const o of esco.lista) for (const p of o.P) { const q = ray.ray.distanceToPoint(p) / Math.max(1.4 * o.l, .014 * cam.position.distanceTo(p)); if (q < bd) { bd = q; b = o; } } if (b && (!a || b.presa === a || cam.position.distanceTo(b.pos) < cam.position.distanceTo(a.pos))) return verEsco(b); } if (!sel && horm.n) { aim(e.clientX, e.clientY); let b = null, bd = 1; for (const h of horm.lista) { const q = ray.ray.distanceToPoint(h.pos) / Math.max(.6 * h.L, .014 * cam.position.distanceTo(h.pos)); if (h.group.visible && q < bd) { bd = q; b = h; } } if (b && (!a || b.vic === a || cam.position.distanceTo(b.pos) < cam.position.distanceTo(a.pos))) { verHormiga(b); return b.gh > 1.3 ? log(horm.describe(b)) : undefined; } } if (esJeringa(sel)) return pincha(e.clientX, e.clientY); if (a && !sel) return pet(a); if (!sel) { aim(e.clientX, e.clientY); if (fuga.toca(ray.ray)) return; } const p = hit(e.clientX, e.clientY); if (sel && p) give(sel, p); else if (!sel) hint('Elige primero un alimento de la bandeja.'); });
  $('tallas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tamano = b.dataset.t; showSel(); } });
  $('dosis').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { dosis = b.dataset.d; showSel(); } });
  $('cuantas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cuantas = +b.dataset.n; showSel(); } });
  $('busca').addEventListener('click', () => { fuga.busca(); paint(); });
  $('vere').addEventListener('click', () => { const L = esco.lista; verEsco(L[(L.indexOf(lupa) + 1) % L.length]); }); $('quitae').addEventListener('click', () => { const l = lupa; esco.vaciar(); if (l) setFollow(null); paint(); log('Ya no hay escolopendras en el terrario.'); store(); });
  $('verh').addEventListener('click', () => verHormiga(otraHormiga())); $('quitah').addEventListener('click', () => { const l = lupa; horm.vaciar(); if (l) setFollow(null); paint(); log('Las hormigas ya no están en el terrario.'); store(); });
  $('ritmo').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.v; showSpeed(); } }); $('sonido').addEventListener('click', e => { sound = !sound; e.currentTarget.setAttribute('aria-pressed', sound); if (sound) { audio(); list()[0] && squeak(list()[0], .6); } });
  for (const k of ['rata', 'raton']) $('f-' + k).querySelector('.seguir').addEventListener('click', () => { const a = A[sel0[k]]; setFollow(follow === a ? null : a); }); $('todo').addEventListener('click', () => setFollow(null)); showSpeed(); paint();
}
const verEsco = e => { if (!e) return; verHormiga(e); log(`Escolopendra de ${esco.cm(e)} cm: ${esco.estado(e)}.`); };
// lo que hay bajo el puntero: roedor, hormiga o escolopendra, lo que esté más cerca de la cámara
function pinchable(x, y) {
  const a = hitAnimal(x, y); aim(x, y); let b = null, bd = 1; const da = p => cam.position.distanceTo(p);
  for (const e of esco.lista) if (!e.muerta) for (const p of e.P) { const q = ray.ray.distanceToPoint(p) / Math.max(1.4 * e.l, .018 * da(p)); if (q < bd) { bd = q; b = e; } }
  if (!b) for (const h of horm.lista) if (h.group.visible && h.est !== 'cae') { const q = ray.ray.distanceToPoint(h.pos) / Math.max(.6 * h.L, .022 * da(h.pos)); if (q < bd) { bd = q; b = h; } }
  return b && (!a || b.presa === a || b.vic === a || da(b.pos) < da(a.pos)) ? b : a;
}
const pincha = (x, y, f = sel) => { const a = pinchable(x, y); if (!a) return log('Apunta a una rata, un ratón, una hormiga o una escolopendra.'); if (a.kind) { sel0[a.kind] = a.id; refrescar(); } hormona.inyecta(a, f === VACUNA ? 'mente' : dosis); };
const give = (f, p) => { if (esJeringa(f)) { const a = lupa && !lupa.muerta ? lupa : follow && !follow.muerta ? follow : A[sel0.rata] || A[sel0.raton]; return a && hormona.inyecta(a, f === VACUNA ? 'mente' : dosis); } if (f === ESCOLOPENDRA) { const t = TALLAS[tamano]; esco.lanzar(p.x, p.z, t.largo); paint(); return log(t.nota); } if (f === HORMIGAS) { const k = horm.lanzar(p.x, p.z, cuantas); paint(); return log(f.note); } drop(f, p.x, p.z); mentes.regala(); for (const a of Object.values(A)) if (!a.asleep && a.act && /Observa|Olfatea|Explora|alza/.test(a.state)) interrupt(a, null); log(f.note); };
const showSel = () => { for (const b of $('bandeja').children) b.setAttribute('aria-pressed', b.dataset.f === sel?.id); document.body.classList.toggle('eligiendo', !!sel); document.body.classList.toggle('lanzando', sel === HORMIGAS || sel === ESCOLOPENDRA || sel === HORMONA); $('dosis').hidden = sel !== HORMONA; for (const b of $('dosis').children) b.setAttribute('aria-pressed', b.dataset.d === dosis); $('cuantas').hidden = sel !== HORMIGAS; $('tallas').hidden = sel !== ESCOLOPENDRA; for (const b of $('cuantas').children) b.setAttribute('aria-pressed', +b.dataset.n === cuantas); for (const b of $('tallas').children) b.setAttribute('aria-pressed', b.dataset.t === tamano); hint(sel ? sel === HORMIGAS ? `Toca el terreno para lanzar ${cuantas === 1 ? 'una hormiga' : cuantas + ' hormigas'}.` : sel === HORMONA ? `Toca un animal, una hormiga o una escolopendra para inyectarle ${DOSIS[dosis].nombre}.` : sel === VACUNA ? 'Toca un animal, una hormiga o una escolopendra para darle una inteligencia casi humana.' : sel === ESCOLOPENDRA ? `Toca el terreno para soltar ${TALLAS[tamano].pista}.` : `Toca el serrín para soltar: ${sel.name.toLowerCase()}.` : 'Elige un alimento, las hormigas, la escolopendra, la hormona o la vacuna. Toca un animal para acariciarlo.'); };
const showSpeed = () => { for (const b of $('ritmo').children) b.setAttribute('aria-pressed', +b.dataset.v === speed); };
const otraHormiga = () => horm.lista.filter(h => h.est !== 'dentro' && h.est !== 'cae' && h.group.visible).sort((x, y) => (!!y.reina && lupa !== y) - (!!x.reina && lupa !== x) || x.pos.distanceTo(orbit.target) - y.pos.distanceTo(orbit.target))[0] || null;
function verHormiga(h) { if (!h) return; follow = null; refrescar(); lupa = h; banda.y = 0; orbit.minDistance = .34; $('todo').hidden = false; orbit.target.copy(h.pos); const r = 3.6 * h.L; for (let k = 0; k < 9; k++) { const y = h.yaw + .8 + k * .7; cam.position.copy(h.pos).add(tv.set(Math.sin(y) * r, r * .55, Math.cos(y) * r)); const c = cam.position; if (Math.abs(c.x) < 16.3 && c.z > -10.6 && c.z < 10.9 && Fis.cerca(c, .5).d > .22 && Fis.cerca(tv.lerpVectors(h.pos, c, .55), .3).d > .08) break; } paint(); }          // busca un ángulo despejado
function sueltaCamara() { follow = lupa = null; refrescar(); paint(); }            // deja de seguir sin mover la vista
function setFollow(a) { desliza.v.set(0, 0, 0); lupa = null; orbit.minDistance = 1.2; follow = a; if (a) sel0[a.kind] = a.id; refrescar(); $('todo').hidden = !a; const q = a ? a.sw : 0; if (a) { const y = a.yaw + 1.0; orbit.target.copy(a.pos).setY(.42 * q); cam.position.copy(orbit.target).add(tv.set(Math.sin(y) * 3.9, 1.5, Math.abs(Math.cos(y)) * 3.6 + 1.4).multiplyScalar(q * 1.05 + .12)); } else home(); paint(); }
function home() { const v = innerWidth < innerHeight; orbit.target.set(0, 0, v ? 0 : .8); v ? cam.position.set(2, 20, 29) : cam.position.set(2.4, 11.5, 24.5); }
const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aim = (x, y) => ray.setFromCamera(nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam);
function hit(x, y) { aim(x, y); const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); return p && Math.abs(p.x) < HALF.x && Math.abs(p.z) < HALF.z ? { x: clamp(p.x, -16.2, 16.2), z: clamp(p.z, -10.6, 10.6) } : null; }
function hitAnimal(x, y) { aim(x, y); let b = null, bd = 1e9; for (const a of Object.values(A)) { const c = a.pos.clone().setY(a.pos.y + .45 * a.sw), d = ray.ray.distanceToPoint(c); if (d < Math.max(.62 * a.sw, .22) && d < bd) { b = a; bd = d; } } return b; }
function pet(a) { sel0[a.kind] = a.id; refrescar(); a.trust = Math.min(100, a.trust + 4); a.n.animo = Math.min(100, a.n.animo + 6); squeak(a, .5); if (!a.asleep && !a.free && !/^Come|Bebe/.test(a.state)) interrupt(a, petted(a)); log(`${a.name} se deja acariciar.`); }
function paint() {
  { const L = fuga.ausentes(), c = $('huidos'); c.hidden = !L.length; if (L.length) c.firstElementChild.textContent = L.length > 3 ? `Faltan ${L.length} animales` : `Falta${L.length > 1 ? 'n' : ''} ${L.length > 1 ? L.slice(0, -1).join(', ') + ' y ' + L.at(-1) : L[0]}`; }
  { const n = horm.n, c = $('hormis'); c.hidden = !n && !horm.cria.length; c.classList.toggle('con', !$('todo').hidden); if (!c.hidden) c.firstElementChild.textContent = `${n} hormiga${n > 1 ? 's' : ''}${horm.reinas ? ', ' + (horm.reinas > 1 ? horm.reinas + ' reinas' : 'reina') : ''}${horm.cria.length ? `, ${horm.cria.length} en cría` : ''}`; }
  { const L = esco.lista, c = $('escol'), e = L.includes(lupa) ? lupa : L[0]; c.hidden = !L.length; c.classList.toggle('sobre', !$('hormis').hidden); c.classList.toggle('con', !$('todo').hidden); if (e) c.firstElementChild.textContent = `${L.length > 1 ? L.length + ' escolopendras. Esta: ' : 'Escolopendra: '}${esco.cm(e)} cm, ${esco.estado(e)}`; }
  const hh = Math.floor(clock), mm = Math.floor(clock % 1 * 60 / 10) * 10; $('hora').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; $('fase').textContent = clock > 21 || clock < 6 ? 'noche' : clock < 8 ? 'amanece' : clock > 19 ? 'atardece' : 'día';
  for (const k of ['rata', 'raton']) { const a = A[sel0[k]], f = $('f-' + k), G = vida.grupo(k), nm = k === 'rata' ? 'ratas' : 'ratones', bt = f.querySelector('.adoptar'); f.classList.toggle('vacia', !a); f.querySelector('.cronica').replaceChildren(...[G.length > AFORO ? `Hay ${G.length} ${nm}: viven apretad${k === 'rata' ? 'as' : 'os'} y saltan las peleas.` : '', ...vida.olvida(k).slice(0, 3)].filter(Boolean).map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); bt.textContent = a ? 'Dar en adopción' : `Añadir una parejita de ${k === 'rata' ? 'ratitas' : 'ratoncitos'}`; if (!a) { f.querySelector('.estado').textContent = k === 'rata' ? 'No queda ninguna rata' : 'No queda ningún ratón'; f.querySelector('.datos').textContent = ''; bt.hidden = false; continue; } const e = etapa(a.bio), asp = vida.aspecto(a); f.querySelector('.estado').textContent = a.state; f.querySelector('.datos').textContent = `${k === 'rata' ? 'Rata' : a.sex === 'h' ? 'Ratona' : 'Ratón'} ${a.sex === 'h' ? 'hembra' : 'macho'} ${pelaje(a.genes)}, ${e === 'cría' || e === 'joven' ? e : e + o_a(a)}${asp ? ', ' + asp : ''}. ${hormona.peso(a.w)}, ${Math.floor(a.age)} días.` + hormona.texto(a) + `${a.menteMeta ? a.mente >= 1 ? ' Superinteligente.' : a.mente < a.menteMeta ? ` Despertando: ${Math.round(a.mente * 100)} %.` : a.mente > .5 ? ' Inteligente.' : ' Aprendiendo.' : ''}` + (a.gest ? ` Espera crías: ${Math.round(a.gest / GESTACION * 100)}\u00a0%.` : ''); f.querySelector('.adoptar').hidden = !adoptable(a); for (const b of f.querySelectorAll('.b')) { const v = Math.round(a.n[b.dataset.b]); b.setAttribute('aria-valuenow', v); b.querySelector('u').style.width = v + '%'; b.classList.toggle('baja', v < 25); } }
}
// nombres de cada familia y estado del botón de seguir
function refrescar() { for (const k of ['rata', 'raton']) { if (!A[sel0[k]]) sel0[k] = A[k] ? k : list().find(x => x.kind === k)?.id || k; const a = A[sel0[k]], f = $('f-' + k), fam = f.querySelector('.fam'); f.querySelector('h2').textContent = a ? a.name : k === 'rata' ? 'Ratas' : 'Ratones'; f.querySelector('.seguir').hidden = !a; fam.replaceChildren(...list().filter(x => x.kind === k).map(x => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = x.id; b.textContent = x.name; b.setAttribute('aria-pressed', x === a); return b; })); const s = f.querySelector('.seguir'); s.setAttribute('aria-pressed', !!a && follow === a); s.textContent = a && follow === a ? 'Siguiendo' : 'Seguir'; } if (W) paint(); }
const adoptable = a => (!!a.madre || a.forastero) && adulto(a) && !a.gest && !crias(a).length;
function adoptar(a) { if (!a || !adoptable(a)) return; interrupt(a, null); if (a.pareja) { a.pareja.pareja = null; a.pareja = null; } if (follow === a) setFollow(null); scene.remove(a.group); delete A[a.id]; sel0[a.kind] = a.kind; refrescar(); log(`${a.name} se va a un nuevo hogar. Queda sitio para otra camada.`); store(); }
let hintT; const hint = s => { $('pista').textContent = s; }; const log = s => { hint(s); clearTimeout(hintT); hintT = setTimeout(showSel, 3800); };

// ---------- sonido sintetizado ----------
let ac; const audio = () => { ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume(); return ac; };
function squeak(a, v) { if (!sound) return; const c = audio(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = (a.kind === 'rata' ? 2100 : 3700) * (a.g < 1 ? 1.6 - .6 * a.g : a.g ** -.7); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.45, t + .05); o.frequency.exponentialRampToValueAtTime(f * .9, t + .15); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07 * v, t + .015); g.gain.exponentialRampToValueAtTime(1e-4, t + .17); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .2); }
function crunch(a) { if (!sound) return; const c = audio(), b = c.createBuffer(1, 900, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < 900; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / 900) ** 3; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = a.kind === 'rata' ? 2300 : 4200; g.gain.value = .11; s.connect(f).connect(g).connect(c.destination); s.start(); }

// ---------- guardar / recuperar ----------
const foto = a => ({ n: { ...a.n }, w: a.w, age: a.age, trust: a.trust, x: a.pos.x, z: a.pos.z, kind: a.kind, name: a.name, sex: a.sex, genes: a.genes, bio: a.bio, madre: a.madre, padre: a.padre, gest: a.gest, papa: a.papa, celo: a.celo, ...vida.guarda(a) });
const snap = () => ({ clock, speed, horm: horm.guardar(), esco: esco.guardar(), a: Object.fromEntries(Object.entries(A).map(([k, a]) => [k, foto(a)])), cronica: vida.cronica, muertos: vida.difuntos(), mentes: mentes.guardar(), fuga: fuga.guardar(), foods: foods.map(f => [f.def.id, +f.x.toFixed(2), +f.z.toFixed(2), +f.left.toFixed(2)]) });
addEventListener('pagehide', () => { if (document.body.classList.contains('lista')) store(); });
function store() { try { localStorage.setItem(KEY, JSON.stringify(snap())); } catch { } }
let saved = null; const recuerda = d => intenta(() => mentes.recuperar(d));
function repone(a, q) { vida.nace(a, { dias: 0, ...q }); Object.assign(a, { gh: q.gh || 1, ghMeta: q.ghMeta || q.gh || 1, ghV: q.ghV || 0, madurar: q.madurar || 0, madV: q.madV || 0, dosis: q.dosis || 0, mente: +q.mente || 0, menteMeta: +q.menteMeta || 0 }); crecer(a); Object.assign(a.n, q.n); a.w = q.w; a.age = q.age; a.trust = q.trust; if (q.genes) { a.gest = q.gest || 0; a.papa = q.papa; a.celo = q.celo ?? 1; } }
function restore() { let d = saved; try { d ||= JSON.parse(localStorage.getItem(KEY)); } catch { } if (!d?.a) return; try { born = 1; if (d.mentes) recuerda(d.mentes); if (d.fuga) intenta(() => fuga.recuperar(d.fuga)); horm.recuperar(d.horm); esco.recuperar(d.esco); for (const k in vida.cronica) vida.cronica[k] = (d.cronica?.[k] || []).filter(s => typeof s === 'string').slice(0, 6); vida.restaura(d.muertos); clock = d.clock; speed = d.speed in MOT ? d.speed : 1; for (const k in d.a) if (!A[k] && SP[d.a[k].kind]) spawn({ ...d.a[k], id: k, edad: d.a[k].age }); for (const k in A) { const a = A[k], q = d.a[k]; if (!q) { scene.remove(a.group); delete A[k]; continue; } repone(a, q); if (nido(a)) { const h = lecho(a); a.casa = h; a.place(h.x, h.z, h.yaw); a.free = true; a.cria = true; continue; } const c = !(Math.abs(q.x - W.homes.rata.x) < 1.8 && q.z < W.homes.rata.z + 1.6) && W.obstacles.every(o => dist(q, o) > o.r + a.S.r) ? q : freeSpot(a); a.place(c.x, c.z, rnd(0, 6)); } for (const [id, x, z, l] of d.foods) { const f = FOODS.find(f => f.id === id); if (f) { const n = foods.length; drop({ ...f, n: 1 }, x, z, .2); foods[n].left = l; foods[n].def = f; rehaz(foods[n]); } } } catch (e) { console.warn(e); } }
const boot = d => { saved = d?.a ? d : null; init().catch(e => { console.error(e); const m = $('carga')?.querySelector('p'); if (m) m.textContent = 'No se ha podido abrir el terrario. Este navegador necesita WebGL 2; recarga la página o prueba con otro.'; }); };
window.claude?.hot?.snapshot(() => W && vida ? snap() : {}); window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
