// Hormona de crecimiento: la jeringuilla, las dosis y cómo crece el animal después del pinchazo.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep, UP = V(0, 1, 0);
export const HORMONA = { id: 'hormona', name: 'Hormona', n: 1, note: 'Hormona de crecimiento. Elige la dosis y pincha a un animal.' };
// x: por cuánto multiplica el tamaño; bio: cuánto adelanta la madurez de una cría
export const DOSIS = { leve: { x: 1.35, bio: .3, color: 0x7fd8a0, nombre: 'una dosis leve' }, fuerte: { x: 1.9, bio: .7, color: 0xf0b429, nombre: 'una dosis fuerte' }, extra: { x: 2.7, bio: 1, color: 0xe2413a, nombre: 'una dosis extra fuerte' }, mente: { color: 0x3fa9ff, nombre: 'la vacuna de superinteligencia' } };
const DURA = 1.62, TOPE = 3.4;                         // horas vitales que dura el estirón (36 s a velocidad 1); TOPE: lo máximo que cabe en el terrario

// aguja hacia -Y con la punta en el origen; mide 1 de largo
function jeringa(color) {
  const g = new THREE.Group(), cil = (r0, r1, h, y, m, n = 28) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m); o.position.y = y + h / 2; o.castShadow = true; g.add(o); return o; };
  const acero = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 1, roughness: .22 }), plast = new THREE.MeshStandardMaterial({ color: 0xf1f3f2, roughness: .45 }), goma = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: .7 }), liq = new THREE.MeshStandardMaterial({ color, roughness: .15, emissive: color, emissiveIntensity: .22 }), vidrio = new THREE.MeshStandardMaterial({ color: 0xe8f4f6, roughness: .05, transparent: true, opacity: .26, depthWrite: false });
  cil(.0055, .0012, .24, 0, acero, 12); cil(.026, .014, .05, .22, plast); const l = cil(.050, .050, 1, .285, liq), v = cil(.060, .060, .42, .275, vidrio); v.castShadow = false; v.renderOrder = 3; cil(.060, .030, .018, .262, plast);
  for (let i = 1; i < 8; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(.0605, .0016, 6, 20, i % 2 ? 1.1 : 1.9), goma); o.rotation.x = Math.PI / 2; o.position.y = .29 + i * .045; g.add(o); }
  const ala = new THREE.Mesh(new THREE.CapsuleGeometry(.030, .16, 6, 14), plast); ala.rotation.z = Math.PI / 2; ala.scale.z = 1.5; ala.scale.x = .35; ala.position.y = .70; ala.castShadow = true; g.add(ala);
  const em = new THREE.Group(), e = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), m); o.position.y = y + h / 2; o.castShadow = true; em.add(o); }; e(.052, .035, 0, goma); e(.020, .40, .03, plast); e(.056, .016, .43, plast); g.add(em);
  g.userData.pon = k => { const h = Math.max(.002, .34 * k); l.scale.y = h; l.position.y = .285 + h / 2; em.position.y = .285 + h; }; g.userData.pon(1); return g;
}

export function crearHormona(X) {
  const { horm, esco, scene, list, Fis, nido, adulto, crecer, interrupt, pose, wait, go, squeak, log, W, store } = X, J = [], d = V(), p = V(), q = new THREE.Quaternion();
  const LIM = { rata: 1.32, raton: .74 }, cabe = (a, sw = a.sw) => sw <= LIM[a.kind];                // por encima de esto no entra en su refugio ni en la rueda
  const refugio = a => { const z = Fis.zona(a.pos.x, a.pos.z); return z || (a.free ? 'nido' : ''); }, creciendo = a => a.gh < a.ghMeta - .002 || a.madurar > 0;

  function* pinchazo(a) {                                // se queda quieto, da un respingo y se frota donde le han pinchado
    const dentro = a.libreAntes; a.speed = 0; a.state = 'Recibe un pinchazo'; pose(a, { crouch: .75, fold: .6, ears: .3, sniff: .2 }); let t = 0; while (a.jer && t < 6) { const dt = yield; t += dt; a.speed = 0; }
    a.state = 'Se queja del pinchazo'; squeak(a, 1); pose(a, { crouch: .1, rear: .35, ears: 1 }); yield* wait(.45); pose(a, { groom: .9, sit: .8, fold: .4 }); a.state = 'Se frota el pinchazo'; yield* wait(1.6); if (dentro) yield* fuera(a);
  }
  function* fuera(a) { const z = Fis.zona(a.pos.x, a.pos.z), w = W.wheel.position; a.state = cabe(a) ? 'Sale del refugio' : 'Ya no cabe en el refugio'; pose(a, { sniff: 1 }); a.saliendo = true; try { yield* go(a, z === 'rueda' ? { x: w.x + .1, z: w.z + 1.6 } : W.homes[z === 'maceta' ? 'raton' : z === 'tronco' ? 'rata' : a.kind].door, { stop: .3, ghost: true, max: 7 }); } finally { a.saliendo = false; a.casa = null; a.free = false; } }

  // hormigas y escolopendras: se envuelven para que la jeringuilla las trate como a un animal
  const envuelve = b => ({ bicho: b, name: b.reina ? 'La reina' : b.largo ? 'La escolopendra' : 'La hormiga', get group() { return { parent: !b.muerta && !b.fuera }; }, get muerta() { return b.muerta; }, get yaw() { return b.yaw; }, get sw() { return b.largo ? b.an * 2.2 : b.L * .8; }, get jer() { return b.jer; }, set jer(v) { b.jer = v; },
    get esf() { const p = b.largo ? b.P[7] : b.pos, r = b.largo ? b.an * .5 : b.L * .12; return [0, { wx: p.x, wy: p.y + (b.largo ? 0 : b.L * .2), wz: p.z, r }]; } });
  const LISTO = a => `${a.name || 'Ese animal'} ya es superinteligente.`, recibe = (n, k) => k === 'mente' ? `${n} recibe ${DOSIS[k].nombre}. Su mente empieza a despertar.` : `${n} recibe ${DOSIS[k].nombre} de hormona de crecimiento.`;
  function inyecta(a, k) {
    if (k === 'mente' && a.menteMeta >= 1) return log(a.kind ? LISTO(a) : 'Ya es superinteligente.');
    if (!a.kind) { if (a.jer) return; const D = DOSIS[k], w = envuelve(a), g = jeringa(D.color); if (k !== 'mente' && !(a.largo ? esco : horm).admite(a)) return log(`${w.name} ya no puede crecer más.`); g.scale.setScalar(1e-3); scene.add(g); J.push(a.jer = { a: w, g, D, k, t: 0, dado: false }); return log(recibe(w.name, k)); }
    if (a.jer) return; const D = DOSIS[k], tope = TOPE / (a.s * a.gmax); if (k !== 'mente' && a.ghMeta >= tope - .01 && a.bio >= 1) return log(`${a.name} ya no puede crecer más: no cabría en el terrario.`);
    const g = jeringa(D.color); g.scale.setScalar(1e-3); scene.add(g); J.push(a.jer = { a, g, D, k, t: 0, dado: false }); if (!nido(a)) { a.libreAntes = !!refugio(a); interrupt(a, pinchazo(a)); a.act.es = a.act.ho = a.act.fl = 1; } log(recibe(a.name, k));
  }
  function efecto({ a, D, k }) {
    if (k === 'mente') { X.mentes.vacuna(a.bicho || a); return store(); }
    if (a.bicho) { (a.bicho.largo ? esco : horm).dosifica(a.bicho, k); return store(); }
    a.ghMeta = Math.min(a.ghMeta * D.x, TOPE / (a.s * a.gmax)); a.ghV = Math.log(a.ghMeta / a.gh) / DURA; if (a.bio < 1) { a.madurar = Math.min(1 - a.bio, (a.madurar || 0) + D.bio); a.madV = a.madurar / DURA; }
    a.dosis = (a.dosis || 0) + 1; a.n.animo = Math.max(0, a.n.animo - 8); store();
  }
  // la jeringuilla va a tiempo real, aunque el terrario esté en pausa
  function dibuja(dt) {
    for (const j of [...J]) { const { a, g } = j; j.t += dt; const t = j.t; if (!a.group.parent || t > 2.1) { if (!j.dado && a.group.parent && !a.muerta) efecto(j); scene.remove(g); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); J.splice(J.indexOf(j), 1); if (a.jer === j) a.jer = null; continue; }
      const e = a.esf?.[1] || a.esf?.[0], L = clamp(1.15 * a.sw ** .6, .42, 2.4), c = Math.cos(a.yaw), s = Math.sin(a.yaw), lx = .42, lz = -.38; if (!e) continue; d.set(lx * c + lz * s, 1, -lx * s + lz * c).normalize(); const cerca = S(t, 0, .55), sale = S(t, 1.45, 2.0), lejos = (1 - cerca) * 1.1 + sale * 1.3, hinca = S(t, .55, .70) * (1 - S(t, 1.35, 1.48));
      p.set(e.wx, e.wy, e.wz).addScaledVector(d, e.r * 1.05 + L * (.10 + lejos) - L * .17 * hinca); g.position.copy(p); g.quaternion.copy(q.setFromUnitVectors(UP, d)); g.scale.setScalar(L * Math.min(1, t * 6) * (1 - S(t, 1.8, 2.1))); g.userData.pon(1 - S(t, .75, 1.3)); if (t > 1.3 && !j.dado && !a.muerta) { j.dado = true; efecto(j); } }
  }
  // h: horas del terrario transcurridas
  function paso(a, h) {
    if (!creciendo(a)) return; const n = a.n, f = n.comida < 8 ? .4 : 1; n.comida = Math.max(0, n.comida - 14 * h * f); n.agua = Math.max(0, n.agua - 6 * h * f);
    if (a.madurar > 0) { const b = Math.min(a.madurar, a.madV * h * f); a.madurar -= b; a.age += b * 60; a.bio = Math.min(1, a.bio + b); if (a.bio >= 1) { a.madurar = 0; X.refrescar(); } }
    if (a.gh < a.ghMeta && !nido(a)) { const lat = 1 + .85 * Math.sin((a.ghF = (a.ghF || 0) + h) * 23), g = Math.min(a.ghMeta, a.gh * Math.exp(Math.max(.05, a.ghV || 1) * h * f * lat)), z = refugio(a);
      if (z && !cabe(a, a.sw * g / a.gh * 1.02)) { if (!a.saliendo && !a.jer && !a.act?.sale) { const c = fuera(a); c.sale = c.es = c.ho = c.fl = 1; interrupt(a, c); } }                 // antes de quedarse atrapado, sale
      else { a.gh = g; if (g >= a.ghMeta - .002) { a.gh = a.ghMeta; log(`${a.name} ha dejado de crecer: ${tam(a)}.`); store(); } } }
    crecer(a);
  }
  const peso = w => w >= 1000 ? (w / 1000).toFixed(1).replace('.', ',') + ' kg' : w.toFixed(w > 60 ? 0 : 1).replace('.', ',') + ' g', tam = a => `${a.gh.toFixed(1).replace('.', ',')} veces su tamaño, ${peso(a.w)}`;
  const texto = a => creciendo(a) ? ` Creciendo por la hormona: ×${a.gh.toFixed(2).replace('.', ',')}.` : a.gh > 1.01 ? ` Hormonas: ×${a.gh.toFixed(1).replace('.', ',')}.` : '';
  return { inyecta, dibuja, paso, cabe, texto, peso, creciendo, get n() { return J.length; }, muestra(k = 'fuerte') { const g = jeringa(DOSIS[k].color); g.scale.setScalar(2.3); g.rotation.z = -.75; g.position.set(-.85, -.85, 0); const o = new THREE.Group(); o.add(g); return o; } };
}
