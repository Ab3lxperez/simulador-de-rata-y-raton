// Bucle principal, necesidades, conducta e interfaz.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animal, wrap } from './animal.js';
import { strandVolume } from './pelaje.js';
import { Camara } from './camara.js';
import { buildWorld, foodFactory, FOODS, HALF } from './mundo.js';

const $ = id => document.getElementById(id), clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const low = matchMedia('(pointer:coarse)').matches || innerWidth < 700, KEY = 'roedores-v1';

const SP = {
  rata: { scale: 1, fur: .085, tail_r: .082, tailRep: 9, walk: 1.5, run: 4.6, reach: .98, g: 320, eat: 1, r: .55, snout: 1, look: { belly: 0xa79c8c, freq: 6.2, gain: 1.25, tail: 0xf0c9bd, ear: 0xf3cdbd, lid: 0x4d3c2e, whisk: 0xd8d2c8 } },
  raton: { scale: .45, fur: .080, tail_r: .050, tailRep: 12, walk: 1.0, run: 3.7, reach: .46, g: 21, eat: .30, r: .27, snout: .95, look: { belly: 0xb5a58c, freq: 11, gain: 1.12, tail: 0xf3cfc2, ear: 0xf0c8b4, lid: 0x5c4937, whisk: 0x8d857a } } };
const LABEL = { rata: 'La rata', raton: 'El ratón' };

// ---------- escena ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('vista'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const post = new Camara(renderer), sunV = new THREE.Vector3(), eyeV = new THREE.Vector3(), eyeW = new THREE.Vector3(); let alto = !low, frac = 1; try { const q = localStorage.getItem(KEY + '-detalle'); if (q) alto = q === 'alto'; } catch { }
let pr = Math.min(devicePixelRatio, low ? 1.6 : 2), shells = low ? 18 : 30;
const scene = new THREE.Scene(); scene.background = new THREE.Color();
const cam = new THREE.PerspectiveCamera(36, 1, .08, 60); cam.position.set(1.2, 4.3, 10.4);
const orbit = new OrbitControls(cam, renderer.domElement); Object.assign(orbit, { enableDamping: !matchMedia('(prefers-reduced-motion:reduce)').matches, dampingFactor: .07, minDistance: 1.2, maxDistance: 15, minPolarAngle: .15, maxPolarAngle: 1.5, enablePan: true }); orbit.target.set(0, .5, 0);
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 52 : 36; cam.updateProjectionMatrix(); if (alto) post.resize(); } addEventListener('resize', resize); resize();

const mgr = new THREE.LoadingManager(); mgr.onProgress = (_, a, b) => { $('barra').style.width = a / b * 100 + '%'; };
const TL = new THREE.TextureLoader(mgr), GL = new GLTFLoader(mgr), aniso = renderer.capabilities.getMaxAnisotropy();
const tex = async n => { const t = await TL.loadAsync(`tex/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
const names = ['ratfur', 'mousefur', 'skin', 'tail', 'bedding', 'wood', 'food'];
let T, W, makeFood, A = {}, foods = [], crumbs = [], sel = null, follow = null, sound = false, speed = 1, clock = 10, day = 1, born = 0;

async function init() {
  const [tx, g1, g2] = await Promise.all([Promise.all(names.map(tex)), GL.loadAsync('rata.glb'), GL.loadAsync('raton.glb')]);
  T = Object.fromEntries(names.map((n, i) => [n, tx[i]])); const strand = strandVolume(); T.food.wrapS = T.food.wrapT = THREE.ClampToEdgeWrapping;
  W = buildWorld(scene, renderer, T, low); makeFood = foodFactory(T);
  for (const [k, g] of [['rata', g1], ['raton', g2]]) {
    const S = SP[k], a = new Animal(g, S, S.look, { pelt: k === 'rata' ? T.ratfur : T.mousefur, skin: T.skin, tail: T.tail, strand });
    a.kind = k; a.bounds = { x: HALF.x - .1, z: HALF.z - .1 };  a.n = { comida: 62, agua: 70, energia: 82, higiene: 75, animo: 65, salud: 100 }; a.w = S.g; a.age = k === 'rata' ? 140 : 90; a.trust = 20; a.state = 'Mirando alrededor'; a.stress = 0; a.free = false;
    scene.add(a.group); A[k] = a; }
  A.rata.other = A.raton; A.raton.other = A.rata; A.rata.place(-1.0, .3, .9); A.raton.place(1.7, 1.5, -.7);
  home(); detail(alto); restore(); buildUI(); $('carga').remove(); document.body.classList.add('lista'); renderer.setAnimationLoop(frame);
  for (const [id, x, z] of born ? [] : [['pienso', .3, .4], ['pipas', 2.0, 2.4]]) drop(FOODS.find(f => f.id === id), x, z, .4);
  window.__sim = { draw, detail, A, W, foods, cam, orbit, drop, FOODS, renderer, scene, step, setClock: h => clock = h, setSpeed: v => speed = v, getClock: () => clock, set: (a, g) => { a.act = g; }, acts: { eat, drink, sleep, groom, wheel: runWheel, rear } };
}

// ---------- comida ----------
function legal(x, z) { // acerca el punto al centro hasta que ambos animales puedan alcanzarlo
  x = clamp(x, -5.3, 5.3); z = clamp(z, -3.3, 3.3); const bad = () => W.obstacles.some(o => Math.hypot(x - o.x, z - o.z) < o.r + .28) || (x > 2.2 && x < 5.6 && z < -.95);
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
const CRUMB = { queso: 0xe9c860, manzana: 0xf3e6b8, nuez: 0xb98a55, pipas: 0xcfc4ae, pienso: 0xa9824f, arandanos: 0x4b3d70 };
function physFood(dt) {
  for (const f of foods) { f.age += dt; const p = f.o.position, R = f.def.size * .55 * Math.cbrt(f.left); f.o.scale.setScalar(f.def.size * (.35 + .65 * Math.cbrt(f.left))); if (f.held || f.rest) continue;
    f.v.y -= 16 * dt; p.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt;
    for (const o of W.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || .01; if (d < o.r + R) { p.x = o.x + dx / d * (o.r + R); p.z = o.z + dz / d * (o.r + R); } }
    p.x = clamp(p.x, -5.6, 5.6); p.z = clamp(p.z, -3.6, 3.6);
    if (p.y < R) { p.y = R; if (f.v.y < -1) { f.v.y *= -.32; f.v.x *= .6; f.v.z *= .6; f.w.multiplyScalar(.5); } else { f.v.set(0, 0, 0); f.rest = true; const e = f.o.rotation; f.o.rotation.set(Math.round(e.x / Math.PI) * Math.PI, e.y, Math.round(e.z / Math.PI) * Math.PI); } } }
  for (const c of crumbs) if (c.o.position.y > .012) { c.v.y -= 9 * dt; c.o.position.addScaledVector(c.v, dt); if (c.o.position.y <= .012) c.o.position.y = .012; }
}

// ---------- conducta: cada acción es un generador ----------
const POSE0 = { sit: 0, down: 0, rear: 0, curl: 0, crouch: 0, chew: 0, groom: 0, hold: 0, blink: 0, lookYaw: 0, lookPitch: 0, sniff: .3, ears: 0, fold: 0 };
const pose = (a, o = {}) => Object.assign(a.p, POSE0, o);
function* wait(t) { while (t > 0) t -= yield; }
function face(a, tx, tz, dt, k = 5) { const e = wrap(Math.atan2(tx - a.pos.x, tz - a.pos.z) - a.yaw); a.yaw += clamp(e, -k * dt, k * dt); return Math.abs(e); }
function* go(a, tgt, { run = false, stop = .1, max = 14, ghost = false } = {}) {
  let t = 0, burst = rnd(1.2, 3.5), best = 1e9, stuck = 0; const S = a.S, pt = typeof tgt === 'function' ? tgt : () => tgt;
  while (t < max) { const dt = yield; t += dt; const g = pt(); if (!g) return false; const d = dist(a.pos, g); if (d < stop) { a.speed = 0; return true; }
    if (d < best - .05) { best = d; stuck = 0; } else if ((stuck += dt) > 2.6) { a.speed = 0; return false; }
    let dx = (g.x - a.pos.x) / d, dz = (g.z - a.pos.z) / d;
    if (!ghost) for (const o of W.obstacles) { if (g.id && g.id === o.id) continue; const ox = a.pos.x - o.x, oz = a.pos.z - o.z, od = Math.hypot(ox, oz) || .01, R = o.r + S.r + .35; if (od < R && d > .3) { const k = (R - od) / .45, sg = Math.sign(ox * dz - oz * dx) || 1; dx += ox / od * k + -oz / od * -sg * k * .9; dz += oz / od * k + ox / od * -sg * k * .9; } }
    const q = a.other.pos, od = dist(a.pos, q), R = S.r + a.other.S.r + .1; if (od < R && d > od * .6) { dx += (a.pos.x - q.x) / od * 1.2 + (a.pos.z - q.z) / od * .8; dz += (a.pos.z - q.z) / od * 1.2 - (a.pos.x - q.x) / od * .8; }
    const e = wrap(Math.atan2(dx, dz) - a.yaw); a.yaw += clamp(e, -1, 1) * Math.min(1, (run ? 9 : 5.5) * dt);
    burst -= dt; if (!run && burst < -.5) burst = rnd(1.2, 3.5); const stopgo = !run && burst < 0 && d > 1.2; a.p.sniff = stopgo ? 1 : .3;
    const want = (stopgo ? 0 : run ? S.run : S.walk) * clamp(1.25 - Math.abs(e) * .9, .12, 1) * clamp(d / (.5 * S.scale + .1), .35, 1) * (a.n.salud < 30 ? .5 : 1); a.speed += (want - a.speed) * Math.min(1, 9 * dt); a.p.lookYaw = clamp(e * .6, -.5, .5); }
  a.speed = 0; return false;
}
const smell = (a, f) => (f.by && f.by !== a ? .3 : 1) * f.def.like[a.kind] / (1 + dist(a.pos, f) * .18);
function* eat(a, f) {
  a.state = `Huele ${art(f.def)}`; pose(a, { sniff: 1 }); f.by = a; a.speed = 0; const look = t => { a.p.lookYaw = clamp(wrap(Math.atan2(f.x - a.pos.x, f.z - a.pos.z) - a.yaw), -.8, .8); };
  let t = rnd(.4, 1.1); while (t > 0) { t -= yield; look(); }
  a.state = `Va hacia ${art(f.def)}`; pose(a); const hungry = a.n.comida < 40;
  if (!(yield* go(a, () => f.gone || (f.held && f.held !== a) ? null : f, { run: hungry || Math.random() < .35, stop: a.S.reach + f.def.size * .4 }))) { if (f.by === a) f.by = null; if (!f.gone) { (f.miss ||= {})[a.kind] = a.t + 12; yield* explore(a); } return; }
  pose(a, { down: 1, sniff: 1 }); t = .7; while (t > 0) { const dt = yield; t -= dt; face(a, f.x, f.z, dt); }
  if (f.gone || (f.held && f.held !== a)) return;
  const canHold = f.def.size < .27 * Math.sqrt(a.s); let near = dist(a.pos, a.other.pos) < 2.2;
  if (canHold) {
    f.held = a; f.rest = false; f.mouth = true; squeak(a, .25);
    if (a.kind === 'raton' && near && a.other.act && a.trust < 70) { a.state = `Se lleva ${art(f.def)} a un sitio seguro`; pose(a, { ears: 1 }); const c = safeSpot(a); yield* go(a, c, { run: true, stop: .4, max: 5 }); }
    a.speed = 0; pose(a, { sit: 1, hold: 1 }); yield* wait(.45); f.mouth = false;
  }
  a.state = `Come ${art(f.def)}`; let bite = 0, noisy = 0, spin = 0;
  while (f.left > 0 && a.n.comida < 99.5 && !f.gone) { const dt = yield; pose(a, canHold ? { sit: 1, hold: 1, chew: 1, sniff: .2 } : { down: 1, chew: 1, crouch: .2, sniff: .2 }); if (!canHold) face(a, f.x, f.z, dt);
    bite = a.S.eat * (3.6 + (a.kind === 'raton' ? 1.4 : 0)) / f.def.kcal * dt; f.left -= bite; feed(a, f.def, Math.min(bite, 1)); noisy -= dt; if (noisy < 0) { noisy = rnd(.16, .4); crumb(a.mouthW, CRUMB[f.def.id]); crunch(a); } }
  f.held = null; f.by = null; if (f.left <= .02) { remove(f); a.trust = Math.min(100, a.trust + 2.5); log(`${LABEL[a.kind]} se ha terminado ${art(f.def)}.`); } else { f.rest = false; f.v.set(0, 0, 0); f.w.set(0, 0, 0); }
  pose(a, { sit: .6, groom: .8 }); a.state = 'Se relame'; yield* wait(1.4);
}
const art = d => ({ queso: 'el queso', manzana: 'la manzana', nuez: 'la nuez', pipas: 'la pipa', pienso: 'el pienso', arandanos: 'el arándano' })[d.id];
function feed(a, d, part) { const k = d.kcal * part / a.S.eat * (a.kind === 'raton' ? 1 : 1.25), n = a.n; n.comida = Math.min(100, n.comida + k); n.agua = Math.min(100, n.agua + d.water * part / a.S.eat * .7); n.animo = Math.min(100, n.animo + d.mood * part); n.salud = clamp(n.salud + d.health * part, 0, 100); a.w += a.S.g * .0004 * k * d.fat * (n.comida > 75 ? 1.6 : .8); }
function safeSpot(a) { let b = null, bs = -1; for (let i = 0; i < 14; i++) { const c = freeSpot(a), s = dist(c, a.other.pos) - dist(c, a.pos) * .3; if (s > bs) { bs = s; b = c; } } return b; }
function freeSpot(a) { for (let i = 0; i < 30; i++) { const c = { x: rnd(-5.1, 5.1), z: rnd(-3.1, 3.1) }; if (W.obstacles.every(o => dist(c, o) > o.r + a.S.r + .3)) return c; } return { x: 0, z: 1 }; }
function* drink(a) {
  a.state = 'Va a beber'; pose(a); const b = W.bowl, an = Math.atan2(a.pos.x - b.x, a.pos.z - b.z) , ang = an < 0 ? (an < -1.6 ? 2.8 : .95) : clamp(an, .95, 2.8), R = .60 + a.S.reach * .84, spot = { x: b.x + Math.sin(ang) * R, z: b.z + Math.cos(ang) * R, id: 'agua' };
  if (!(yield* go(a, spot, { stop: .16, run: a.n.agua < 30 }))) return;
  let t = .6; while (t > 0) { const dt = yield; t -= dt; face(a, b.x, b.z, dt); } a.state = 'Bebe agua'; const h = a.kind === 'rata' ? .62 : 0;
  while (a.n.agua < 98) { const dt = yield; face(a, b.x, b.z, dt); pose(a, h ? { down: h, chew: .5, sniff: 0 } : { rear: .22, chew: .5, sniff: 0, lookPitch: .55 }); a.n.agua = Math.min(100, a.n.agua + 13 * dt); W.water.position.y = .27 + Math.sin(a.t * 30) * .0015; }
}
function* sleep(a) {
  const h = W.homes[a.kind]; a.state = 'Se va a dormir'; pose(a); yield* go(a, { ...h.door, id: a.kind === 'raton' ? 'maceta' : 0 }, { stop: .3 }); a.free = true; yield* go(a, h, { stop: .12, ghost: true, max: 6 }); let t = 1.3; while (t > 0) { const dt = yield; t -= dt; a.yaw += clamp(wrap(h.yaw - a.yaw), -2.4 * dt, 2.4 * dt); }
  a.state = 'Duerme'; pose(a, { curl: 1, blink: 1, sniff: 0, fold: .6 }); a.asleep = true; let zz = 0;
  while (a.n.energia < 97 && !(a.n.energia > 25 && (a.n.agua < 12 || (a.n.comida < 12 && foods.length)))) { const dt = yield; zz -= dt; a.p.sniff = Math.sin(a.t * .4) > .96 ? .8 : 0; }
  a.asleep = false; a.state = 'Se despereza'; pose(a, { crouch: .5, down: .3 }); yield* wait(1); pose(a, { ears: .5, chew: .6 }); yield* wait(.6); pose(a); yield* go(a, h.door, { stop: .2, ghost: true, max: 6 }); a.free = false;
}
function* groom(a) { a.state = 'Se acicala'; a.speed = 0; pose(a, { groom: 1, sit: .9, fold: .4 }); let t = rnd(4, 8); while (t > 0 && a.n.higiene < 100) { const dt = yield; t -= dt; a.n.higiene = Math.min(100, a.n.higiene + 7 * dt); a.p.groom = Math.sin(a.t * .9) > -.6 ? 1 : .15; } pose(a); yield* wait(.4); }
function* rear(a) { a.state = 'Se alza a olfatear'; a.speed = 0; pose(a, { rear: 1, sniff: 1, ears: .5 }); let t = rnd(1.6, 3.4); while (t > 0) { t -= yield; a.p.lookYaw = Math.sin(a.t * 1.3) * .6; a.p.lookPitch = Math.sin(a.t * .9) * .25; } pose(a); yield* wait(.5); }
function* explore(a) {
  a.state = 'Explora'; pose(a); const near = Math.random() < .55 ? { x: (Math.random() < .5 ? -1 : 1) * 5.0, z: rnd(-2.5, 3) } : freeSpot(a); yield* go(a, W.obstacles.every(o => dist(near, o) > o.r + a.S.r + .25) ? near : freeSpot(a), { stop: .3, max: 9 });
  a.state = 'Olfatea el serrín'; pose(a, { down: .9, sniff: 1 }); let t = rnd(1, 2.6); while (t > 0) { t -= yield; a.p.lookYaw = Math.sin(a.t * 2.2) * .5; } if (Math.random() < .45) yield* rear(a);
}
function* idle(a) { a.state = 'Observa'; pose(a, { sniff: .8, crouch: .15 }); let t = rnd(1.2, 3); while (t > 0) { t -= yield; const o = follow === a ? cam.position : a.other.pos; a.p.lookYaw = clamp(wrap(Math.atan2(o.x - a.pos.x, o.z - a.pos.z) - a.yaw), -.8, .8); } }
function* runWheel(a) {
  a.state = 'Va a la rueda'; pose(a); const w = W.wheel.position; if (!(yield* go(a, { x: w.x + .1, z: w.z + 1.25, id: 'rueda' }, { stop: .25 }))) return; a.free = true; yield* go(a, { x: w.x, z: w.z }, { stop: .1, ghost: true, max: 4 });
  a.state = 'Corre en la rueda'; let t = rnd(9, 18), sp = 0; const ry = w.y - W.wheelR + .02;
  while (t > 0 && a.n.energia > 15) { const dt = yield; t -= dt; a.pos.y += (ry - a.pos.y) * Math.min(1, 8 * dt); a.ground = a.pos.y; a.pos.x += (w.x - a.pos.x) * Math.min(1, 4 * dt); a.pos.z += (w.z - a.pos.z) * Math.min(1, 4 * dt); a.yaw += clamp(wrap(Math.PI / 2 - a.yaw), -6 * dt, 6 * dt); sp += (Math.min(1, t) * 3.3 - sp) * Math.min(1, 1.6 * dt); a.treadmill = true; a.speed = sp; a.belt.set(-sp, 0, 0); W.spin.rotation.z += sp / W.wheelR * dt; a.n.energia -= .5 * dt; a.n.animo = Math.min(100, a.n.animo + 1.6 * dt); }
  leaveWheel(a); pose(a, { crouch: .3 }); yield* go(a, { x: w.x + .1, z: w.z + 1.35 }, { stop: .25, ghost: true, max: 4 }); a.free = false;
}
function leaveWheel(a) { a.treadmill = false; a.belt.set(0, 0, 0); a.speed = 0; a.ground = 0; a.drop = true; }
function* social(a) {
  const b = a.other; a.state = a.kind === 'rata' ? 'Se acerca al ratón' : 'Se acerca con cautela'; pose(a, { sniff: 1 }); if (!(yield* go(a, () => b.asleep ? null : b.pos, { stop: a.S.reach + b.S.r + .15, max: 7 }))) return;
  a.state = 'Se olfatean'; let t = 2; while (t > 0) { const dt = yield; t -= dt; face(a, b.pos.x, b.pos.z, dt); a.p.sniff = 1; a.p.down = a.kind === 'rata' ? .35 : 0; } a.trust = Math.min(100, a.trust + 3); b.trust = Math.min(100, b.trust + 3); a.n.animo = Math.min(100, a.n.animo + 5); squeak(b, .5);
}
function* flee(a) { a.state = 'Huye de la rata'; pose(a, { ears: 1, crouch: .2, sniff: 0 }); squeak(a, 1); a.stress = 1; yield* go(a, safeSpot(a), { run: true, stop: .3, max: 4 }); a.state = 'Se queda inmóvil'; pose(a, { crouch: .9, sniff: .6, fold: .5 }); a.speed = 0; yield* wait(rnd(.8, 1.8)); a.trust = Math.min(100, a.trust + 1); }
function* faint(a) { a.state = 'Está muy débil'; a.speed = 0; pose(a, { crouch: 1, down: .8, blink: .75, sniff: .1, fold: .8 }); a.asleep = true; yield* wait(3); a.asleep = false; }
function* petted(a) { a.state = 'Disfruta de la caricia'; a.speed = 0; pose(a, { crouch: .7, blink: .85, fold: .6, sniff: .1, lookPitch: .2 }); yield* wait(1.8); }

function choose(a) {
  const n = a.n, R = () => rnd(.75, 1.25), C = [], night = 1 - day; const f = foods.filter(f => !f.held && !f.gone && f.o.position.y < .5 && !(f.miss?.[a.kind] > a.t)).sort((x, y) => smell(a, y) - smell(a, x))[0];
  if (n.salud < 6) { if (n.agua < 20 && (n.agua <= n.comida || !f)) return drink(a); if (f && n.comida < 60) return eat(a, f); return faint(a); }
  if (f && n.comida < 94) C.push([(100 - n.comida) * 1.15 * smell(a, f) + (f.age < 8 ? 22 : 0) + 6, () => eat(a, f)]);
  C.push([(100 - n.agua) ** 1.25 * .42 * R(), () => drink(a)], [(100 - n.energia) ** 1.3 * .30 * (1 + .5 * day) * R(), () => sleep(a)], [(100 - n.higiene) * .62 * R() + rnd(0, 14), () => groom(a)], [rnd(14, 34) * (.8 + .4 * night), () => explore(a)], [rnd(4, 26), () => idle(a)], [rnd(2, 22), () => rear(a)]);
  if (a.kind === 'raton' && n.energia > 45) C.push([rnd(0, 34) * (.6 + .6 * night) + (100 - n.animo) * .12, () => runWheel(a)]);
  if (!a.other.asleep && !a.other.free) C.push([rnd(0, 22) * (a.kind === 'raton' ? a.trust / 90 : .9) + (100 - n.animo) * .08, () => social(a)]);
  return C.sort((x, y) => y[0] - x[0])[0][1]();
}
function interrupt(a, g) { if (a.treadmill) leaveWheel(a); for (const f of foods) { if (f.held === a) { f.held = null; f.rest = false; f.v.set(0, 0, 0); f.w.set(0, 0, 0); } if (f.by === a) f.by = null; } a.asleep = false; a.free = false; a.act = g; }

// ---------- metabolismo: h = horas simuladas transcurridas ----------
function live(a, h) {
  const n = a.n, act = a.asleep ? .5 : 1 + clamp(a.speed / a.S.run, 0, 1) * .9, m = a.kind === 'raton' ? 1.3 : 1;
  n.comida = Math.max(0, n.comida - 2.6 * act * m * h); n.agua = Math.max(0, n.agua - 4 * act * h); n.energia = clamp(n.energia + (a.asleep ? 17 : -5.0 * act) * h, 0, 100); n.higiene = Math.max(0, n.higiene - 5 * h); n.animo = clamp(n.animo + (n.comida > 40 && n.agua > 40 ? .3 : -3.5) * h, 0, 100);
  const bad = (n.comida < 8) + (n.agua < 8) * 1.4; n.salud = clamp(n.salud + (bad ? -5 * bad : n.comida > 35 && n.agua > 35 ? 2.4 : 0) * h, 0, 100);
  a.w += a.S.g * h * (n.comida < 25 ? -.006 : -.0012 * act * (a.w / a.S.g) ** 2); a.w = clamp(a.w, a.S.g * .72, a.S.g * 1.7); a.fat = clamp((a.w / a.S.g - 1) * 1.6, -.45, 1); a.age += h / 24; a.stress = Math.max(0, a.stress - h);
}

// ---------- bucle ----------
const sv = new THREE.Vector3(), tv = new THREE.Vector3(), clk = new THREE.Clock(); let acc = 0, frames = 0, tuned = 0, uiT = 0, saveT = 0;
const MOT = { 0: 0, 1: 1, 4: 1.7, 12: 3 };
function step(real) {
  const mot = MOT[speed]; if (!mot) return; const h = real * speed / 60; clock = (clock + h) % 24; day = W.sky(clock); const total = real * mot, N = Math.ceil(total / .025), dt = total / N; scene.updateMatrixWorld(); cam.updateMatrixWorld(); sv.copy(W.sun.position).normalize().transformDirection(cam.matrixWorldInverse);
  for (let i = 0; i < N; i++) { physFood(dt);
    for (const a of [A.rata, A.raton]) {
      if (a.kind === 'raton' && !a.asleep && !a.free && a.stress < .3 && a.n.salud > 6 && !a.act?.fl && a.other.speed > 2 && dist(a.pos, a.other.pos) < 1.9 && rnd(0, 1) < dt * 5 * (1 - a.trust / 110)) { const g = flee(a); g.fl = 1; interrupt(a, g); }
      if (!a.act) { pose(a); a.act = choose(a); } if (a.act.next(dt).done) a.act = null;
      if (!a.treadmill) { a.pos.x += Math.sin(a.yaw) * a.speed * dt; a.pos.z += Math.cos(a.yaw) * a.speed * dt; const hy = a.free && a.kind === 'raton' && dist(a.pos, W.homes.raton) < .75 ? W.homes.raton.y : 0; if (!a.treadmill) { a.pos.y += (hy - a.pos.y) * Math.min(1, 7 * dt); a.ground = a.pos.y; } a.belt.set(0, 0, 0); }
      if (!a.free) { const r = a.S.r; for (const o of W.obstacles) { const dx = a.pos.x - o.x, dz = a.pos.z - o.z, d = Math.hypot(dx, dz) || .01, m = o.r + r * .9; if (d < m) { a.pos.x = o.x + dx / d * m; a.pos.z = o.z + dz / d * m; } } const b = a.other, dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz) || .01, m = r + b.S.r; if (d < m && !b.free) { const k = (m - d) * (a.kind === 'raton' ? .8 : .2); a.pos.x += dx / d * k; a.pos.z += dz / d * k; } }
      const mg = a.S.r + .35 * a.s; a.pos.x = clamp(a.pos.x, -6 + mg, 6 - mg); a.pos.z = clamp(a.pos.z, -4 + mg, 4 - mg); a.update(dt, sv);
      for (const f of foods) if (f.held === a) { f.o.position.lerp(f.mouth ? a.mouthW : tv.copy(a.handMid).lerp(a.mouthW, .35), Math.min(1, 14 * dt)); f.o.rotation.y += dt * .6; }
    } }
  live(A.rata, h); live(A.raton, h);
}
function frame() {
  const real = Math.min(clk.getDelta(), .08); step(real);
  if (follow) { tv.copy(follow.pos).setY(follow.pos.y + .42 * follow.s).sub(orbit.target).multiplyScalar(1 - Math.exp(-4 * real)); orbit.target.add(tv); cam.position.add(tv); }
  orbit.target.set(clamp(orbit.target.x, -5, 5), clamp(orbit.target.y, .1, 2), clamp(orbit.target.z, -3.5, 3.5)); orbit.update(); cam.position.y = Math.max(cam.position.y, .12); draw();
  acc += real; frames++; if (acc > 2.5) { const fps = frames / acc; acc = frames = 0; if (fps < 38 && tuned < 7 && !document.hidden) { tuned++; if (pr > 1.05) { pr = Math.max(1, pr * .75); resize(); } else if (alto && frac > .5) frac *= .6; else if (alto) detail(false); else { shells = Math.max(12, shells - 5); for (const a of Object.values(A)) a.setShells(shells); } } }
  if ((uiT += real) > .25) { uiT = 0; paint(); } if ((saveT += real) > 5) { saveT = 0; store(); }
}

// Detalle alto: hebras + procesado de cámara. Ligero: capas de pelo y dibujo directo.
function detail(on) { alto = on; for (const a of Object.values(A)) { a.setStrands(on ? (a.kind === 'rata' ? 120000 : 80000) : 0); a.setShells(on ? 14 : a.kind === 'rata' ? shells : Math.round(shells * .8)); } if (on) post.resize(); const b = $('detalle'); b.setAttribute('aria-pressed', on); }
function draw() {
  for (const a of Object.values(A)) { a.lod(cam.position.distanceTo(a.pos), frac); a.U.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (innerHeight * pr); }
  if (!alto) return renderer.render(scene, cam);
  cam.updateMatrixWorld(); tv.copy(orbit.target); let best = 1e9;                       // enfoca el ojo más cercano si hay un animal en el encuadre
  for (const a of Object.values(A)) for (const x of [1, -1]) { const e = a.toWorld(eyeV.set(x * .128, .055, .14).multiplyScalar(a.s).applyQuaternion(a.head.q).add(a.head.g), eyeW), d = e.distanceTo(cam.position); if ((follow === a || (!follow && e.distanceTo(orbit.target) < 1.3 * a.s)) && d < best) { best = d; tv.copy(e); } } sunV.copy(W.sun.position).normalize().transformDirection(cam.matrixWorldInverse);
  tv.applyMatrix4(cam.matrixWorldInverse); post.render(scene, cam, Math.max(.4, -tv.z), sunV, performance.now() / 1000);
}

// ---------- interfaz ----------
const BARS = [['comida', 'Saciedad'], ['agua', 'Agua'], ['energia', 'Energía'], ['higiene', 'Higiene'], ['animo', 'Ánimo'], ['salud', 'Salud']];
function buildUI() {
  for (const k of ['rata', 'raton']) $('f-' + k).querySelector('.barras').innerHTML = BARS.map(([b, l]) => `<div class="b" role="meter" aria-label="${l}" aria-valuemin="0" aria-valuemax="100" data-b="${b}"><span>${l}</span><i><u></u></i></div>`).join('');
  const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r2.setSize(144, 144); r2.toneMapping = THREE.ACESFilmicToneMapping; const s2 = new THREE.Scene(), c2 = new THREE.PerspectiveCamera(28, 1, .1, 20), l2 = new THREE.DirectionalLight(0xffffff, 3.2); l2.position.set(-2, 4, 3); s2.add(l2, new THREE.HemisphereLight(0xffffff, 0xb08a60, 2.2));
  $('bandeja').innerHTML = FOODS.map((f, i) => `<button type="button" data-f="${f.id}" aria-pressed="false" title="${f.note} (tecla ${i + 1})"><img alt="" draggable="false"><b>${f.name}</b></button>`).join('');
  FOODS.forEach((f, i) => { const g = new THREE.Group(); for (let j = 0; j < Math.min(3, f.n); j++) { const o = makeFood(f); o.scale.setScalar(f.n > 1 ? .62 : 1); if (f.n > 1) o.position.set((j - 1) * .8, j === 1 ? .35 : -.25, j === 1 ? -.4 : .2); o.rotation.set(.1, .6 + j * 1.1 + (f.id === 'manzana' ? 1.9 : 0), .12 * j); g.add(o); } s2.add(g); const d = f.n > 1 ? 5.4 : 5; c2.position.set(1.2, 2.6, d); c2.lookAt(0, 0, 0); r2.render(s2, c2); $('bandeja').children[i].firstElementChild.src = r2.domElement.toDataURL(); s2.remove(g); }); r2.dispose(); r2.forceContextLoss();
  let drag = null; const pickFood = id => { sel = sel?.id === id ? null : FOODS.find(f => f.id === id); showSel(); };
  $('bandeja').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) drag = { f: FOODS.find(f => f.id === b.dataset.f), x: e.clientX, y: e.clientY, on: false }; });
  addEventListener('pointermove', e => { if (!drag) return; if (!drag.on && drag.y - e.clientY > 26) { drag.on = true; const g = $('fantasma'); g.src = $('bandeja').querySelector(`[data-f=${drag.f.id}] img`).src; g.hidden = false; } if (drag.on) $('fantasma').style.transform = `translate(${e.clientX - 36}px,${e.clientY - 36}px)`; });
  const end = e => { if (drag?.on) { $('fantasma').hidden = true; const p = hit(e.clientX, e.clientY); if (e.type === 'pointerup' && p) give(drag.f, p); drag.used = true; } const d = drag; setTimeout(() => { if (drag === d) drag = null; }); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  $('bandeja').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !drag?.used) pickFood(b.dataset.f); });
  addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; const i = +e.key - 1; if (FOODS[i]) pickFood(FOODS[i].id); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (sel) give(sel, freeSpot(A.rata)); } else if (e.key === 'Escape') { sel = null; setFollow(null); showSel(); } });
  let dn = null; const cv = renderer.domElement; cv.addEventListener('pointerdown', e => dn = { x: e.clientX, y: e.clientY, t: performance.now() });
  cv.addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 7 || performance.now() - dn.t > 500) return; const a = hitAnimal(e.clientX, e.clientY); if (a && !sel) return pet(a); const p = hit(e.clientX, e.clientY); if (sel && p) give(sel, p); else if (!sel) hint('Elige primero un alimento de la bandeja.'); });
  $('ritmo').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.v; showSpeed(); } }); $('sonido').addEventListener('click', e => { sound = !sound; e.currentTarget.setAttribute('aria-pressed', sound); if (sound) { audio(); squeak(A.raton, .6); } });
  $('detalle').addEventListener('click', () => { frac = 1; tuned = 0; detail(!alto); try { localStorage.setItem(KEY + '-detalle', alto ? 'alto' : 'ligero'); } catch { } });
  for (const k of ['rata', 'raton']) $('f-' + k).querySelector('.seguir').addEventListener('click', () => setFollow(follow === A[k] ? null : A[k])); $('todo').addEventListener('click', () => setFollow(null)); showSpeed(); paint();
}
const give = (f, p) => { drop(f, p.x, p.z); for (const a of Object.values(A)) if (!a.asleep && a.act && /Observa|Olfatea|Explora|alza/.test(a.state)) interrupt(a, null); log(f.note); };
const showSel = () => { for (const b of $('bandeja').children) b.setAttribute('aria-pressed', b.dataset.f === sel?.id); document.body.classList.toggle('eligiendo', !!sel); hint(sel ? `Toca el serrín para soltar: ${sel.name.toLowerCase()}.` : 'Elige un alimento o arrástralo al terrario. Toca un animal para acariciarlo.'); };
const showSpeed = () => { for (const b of $('ritmo').children) b.setAttribute('aria-pressed', +b.dataset.v === speed); };
function setFollow(a) { follow = a; for (const k in A) { const b = $('f-' + k).querySelector('.seguir'); b.setAttribute('aria-pressed', A[k] === a); b.textContent = A[k] === a ? 'Siguiendo' : 'Seguir'; } $('todo').hidden = !a; const q = a ? a.s : 0; if (a) { const y = a.yaw + 1.0; orbit.target.copy(a.pos).setY(.42 * q); cam.position.copy(orbit.target).add(tv.set(Math.sin(y) * 3.9, 1.5, Math.abs(Math.cos(y)) * 3.6 + 1.4).multiplyScalar(q * 1.05 + .12)); } else home(); }
function home() { const v = innerWidth < innerHeight; orbit.target.set(0, v ? 0 : .5, 0); v ? cam.position.set(1, 8.5, 12) : cam.position.set(1.2, 4.3, 10.4); }
const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aim = (x, y) => ray.setFromCamera(nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam);
function hit(x, y) { aim(x, y); const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); return p && Math.abs(p.x) < 6 && Math.abs(p.z) < 4 ? { x: clamp(p.x, -5.4, 5.4), z: clamp(p.z, -3.4, 3.4) } : null; }
function hitAnimal(x, y) { aim(x, y); let b = null, bd = 1e9; for (const a of Object.values(A)) { const c = a.pos.clone().setY(a.pos.y + .45 * a.s), d = ray.ray.distanceToPoint(c); if (d < Math.max(.62 * a.s, .38) && d < bd) { b = a; bd = d; } } return b; }
function pet(a) { a.trust = Math.min(100, a.trust + 4); a.n.animo = Math.min(100, a.n.animo + 6); squeak(a, .5); if (!a.asleep && !a.free && !/^Come|Bebe/.test(a.state)) interrupt(a, petted(a)); log(`${LABEL[a.kind]} se deja acariciar.`); }
function paint() {
  const hh = Math.floor(clock), mm = Math.floor(clock % 1 * 60 / 10) * 10; $('hora').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; $('fase').textContent = clock > 21 || clock < 6 ? 'noche' : clock < 8 ? 'amanece' : clock > 19 ? 'atardece' : 'día';
  for (const k in A) { const a = A[k], f = $('f-' + k); f.querySelector('.estado').textContent = a.state; f.querySelector('.datos').textContent = `${a.w.toFixed(k === 'rata' ? 0 : 1).replace('.', ',')} g, ${Math.floor(a.age)} días, confianza ${Math.round(a.trust)}\u00a0%`; for (const b of f.querySelectorAll('.b')) { const v = Math.round(a.n[b.dataset.b]); b.setAttribute('aria-valuenow', v); b.querySelector('u').style.width = v + '%'; b.classList.toggle('baja', v < 25); } }
}
let hintT; const hint = s => { $('pista').textContent = s; }; const log = s => { hint(s); clearTimeout(hintT); hintT = setTimeout(showSel, 3800); };

// ---------- sonido sintetizado ----------
let ac; const audio = () => { ac ||= new (window.AudioContext || webkitAudioContext)(); ac.resume(); return ac; };
function squeak(a, v) { if (!sound) return; const c = audio(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = a.kind === 'rata' ? 2100 : 3700; o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.45, t + .05); o.frequency.exponentialRampToValueAtTime(f * .9, t + .15); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07 * v, t + .015); g.gain.exponentialRampToValueAtTime(1e-4, t + .17); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .2); }
function crunch(a) { if (!sound) return; const c = audio(), b = c.createBuffer(1, 900, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < 900; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / 900) ** 3; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = a.kind === 'rata' ? 2300 : 4200; g.gain.value = .11; s.connect(f).connect(g).connect(c.destination); s.start(); }

// ---------- guardar / recuperar ----------
const snap = () => ({ clock, speed, a: Object.fromEntries(Object.entries(A).map(([k, a]) => [k, { n: { ...a.n }, w: a.w, age: a.age, trust: a.trust, x: a.pos.x, z: a.pos.z }])), foods: foods.map(f => [f.def.id, +f.x.toFixed(2), +f.z.toFixed(2), +f.left.toFixed(2)]) });
function store() { try { localStorage.setItem(KEY, JSON.stringify(snap())); } catch { } }
let saved = null;
function restore() { let d = saved; try { d ||= JSON.parse(localStorage.getItem(KEY)); } catch { } if (!d?.a?.rata) return; try { born = 1; clock = d.clock; speed = d.speed in MOT ? d.speed : 1; for (const k in A) { const a = A[k], q = d.a[k]; Object.assign(a.n, q.n); a.w = q.w; a.age = q.age; a.trust = q.trust; const c = W.obstacles.every(o => dist(q, o) > o.r + a.S.r) ? q : freeSpot(a); a.place(c.x, c.z, rnd(0, 6)); } for (const [id, x, z, l] of d.foods) { const f = FOODS.find(f => f.id === id); if (f) { const n = foods.length; drop({ ...f, n: 1 }, x, z, .2); foods[n].left = l; foods[n].def = f; } } } catch (e) { console.warn(e); } }
const boot = d => { saved = d?.a ? d : null; init().catch(e => { console.error(e); const m = $('carga')?.querySelector('p'); if (m) m.textContent = 'No se ha podido abrir el terrario. Este navegador necesita WebGL 2; recarga la página o prueba con otro.'; }); };
window.claude?.hot?.snapshot(() => A.rata && W ? snap() : {}); window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
