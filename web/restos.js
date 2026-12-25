// Lo que ocurre después de morir: rigidez, hinchazón, hundimiento, piel seca y huesos que acaban bajo el serrín.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), S = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
export const FIN = 150;                                               // horas del terrario hasta que no queda nada a la vista
const FASES = [[5, 'recién muert@'], [12, 'rígid@'], [27, 'hinchad@ por los gases'], [48, 'en plena descomposición'], [76, 'piel seca y pelo caído'], [128, 'solo quedan los huesos'], [1e9, 'los huesos se hunden en el serrín']];
export const fase = a => FASES.find(f => a.horas < f[0])[1].replace('@', a.sex === 'h' ? 'a' : 'o');

export function crearRestos({ scene, gltf, Fis }) {
  const G = {}; gltf.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; });
  const mHueso = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .62, envMapIntensity: .8 });
  // mancha oscura que empapa la viruta
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const c = cv.getContext('2d'), im = c.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = (x - 64) / 64, v = (y - 64) / 64, a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + .13 * Math.sin(a * 3 + 1) + .08 * Math.sin(a * 7 + 2) + .05 * Math.sin(a * 13)), k = Math.max(0, 1 - S(r, .45, .92)) * (.82 + .18 * Math.random()), i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * k; } c.putImageData(im, 0, 0); }
  const tMancha = new THREE.CanvasTexture(cv), gMancha = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const tinta = (g, c) => { const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g; }, bola = (r, x, y, z, sx, sy, sz, c) => tinta(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z), c);
  // mosca verde: cabeza de ojos rojizos, tórax metálico, alas y patas; mide 1 de largo
  const patas = []; for (const l of [1, -1]) for (const z of [.18, .02, -.14]) patas.push(tinta(new THREE.CylinderGeometry(.013, .008, .42, 4).rotateZ(l * .95).translate(l * .25, -.10, z), [.02, .02, .02]));
  const ala = l => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.24, .10, .30, .55, .10, .78); s.bezierCurveTo(-.06, .70, -.08, .25, 0, 0); return tinta(new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2).scale(l, 1, 1).rotateY(l * .22).translate(l * .08, .14, .12), [.42, .43, .42]); };
  const gMosca = mergeGeometries([bola(.17, 0, .02, .40, 1.15, .9, .75, [.05, .04, .04]), bola(.10, .11, .05, .42, .8, 1, .9, [.32, .05, .03]), bola(.10, -.11, .05, .42, .8, 1, .9, [.32, .05, .03]), bola(.20, 0, .03, .12, .95, .9, 1.1, [.03, .16, .10]), bola(.21, 0, -.01, -.24, 1, .82, 1.35, [.04, .22, .12]), ...patas].map(g => { g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; }).concat([ala(1), ala(-1)].map(g => { g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; })));
  const mMosca = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .28, metalness: .35, clearcoat: .6, side: THREE.DoubleSide });
  const gLarva = new THREE.CapsuleGeometry(.16, .68, 4, 9).rotateX(Math.PI / 2); { const p = gLarva.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = (1 - .45 * S(z, 0, .5)) * (1 + .07 * Math.sin(z * 44)); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k); } gLarva.computeVertexNormals(); }
  const mLarva = new THREE.MeshPhysicalMaterial({ color: 0xe6d9b8, roughness: .35, clearcoat: .4 });
  let moscas = null, larvas = null; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), t1 = V(), t2 = V(), e1 = V(), UP = V(0, 1, 0), eu = new THREE.Euler();
  const lote = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = true; o.count = 0; scene.add(o); return o; };

  // esqueleto montado sobre las articulaciones del propio animal, en la postura en que quedó
  function esqueleto(a) {
    const s = a.s, L = [], P = (g, m) => { const h = g.clone(); for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal') h.deleteAttribute(k); L.push((h.index ? h.toNonIndexed() : h).applyMatrix4(m)); };
    const mira = (p, d, esc, up = UP) => { const z = d.clone().normalize(), x = up.clone().cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z).scale(esc).setPosition(p); };
    const palo = (p, r, k = .32) => { const d = r.clone().sub(p), l = d.length(); if (l > 1e-4) P(G.largo, mira(p, d, V(l * k + .10 * s, l * k + .10 * s, l))); };
    const en = (n, x, y, z) => V(x * s, y * s, z * s).applyQuaternion(n.q).add(n.g), H = a.head, hs = a.hs || 1, lc = .60 * s * hs;
    P(G.craneo, new THREE.Matrix4().compose(en(H, 0, .015 * hs, -.04 * hs), H.q, V(lc, lc, lc))); P(G.mandibula, new THREE.Matrix4().compose(en(H, 0, -.075 * hs, -.02 * hs), H.q.clone().multiply(q.setFromAxisAngle(V(1, 0, 0), .16)), V(lc, lc, lc)));
    const eje = new THREE.CatmullRomCurve3([en(H, 0, -.03, -.08), en(a.neck, 0, .06, 0), en(a.chest, 0, .15, .02), en(a.spine, 0, .17, 0), en(a.hips, 0, .13, -.02), a.tail[0].g.clone()]), N = 24;
    for (let i = 0; i <= N; i++) { const u = i / N, p = eje.getPointAt(u), d = eje.getTangentAt(u).negate(), k = (.062 + .022 * Math.sin(u * 3.1)) * s; P(G.vertebra, mira(p, d, V(k, k, k * .9)));
      if (i > 5 && i < 17) { const w = Math.sin((i - 4.5) / 13.5 * Math.PI), rx = (.10 + .115 * w) * s, ry = (.15 + .16 * w) * s, R = mira(p, d, V(1, 1, 1)); for (const l of [1, -1]) { const c = []; for (let j = 0; j <= 9; j++) { const b = j / 9 * 2.55; c.push(V(l * Math.sin(b) * rx, -(1 - Math.cos(b)) * ry * .5 * 1.08, -.12 * s * (j / 9) ** 1.4).applyMatrix4(R)); } L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 14, .0095 * s, 5).toNonIndexed()); L.at(-1).deleteAttribute('uv'); } } }
    P(G.pelvis, mira(en(a.hips, 0, .02, -.06), V(0, .25, 1).applyQuaternion(a.hips.q), V(.50 * s, .50 * s, .50 * s)));
    for (const l of a.legs) { palo(l.U.g, l.L.g); palo(l.L.g, l.F.g, .24); const f = l.F.g; for (let i = -1; i < 2; i++) { const p0 = f.clone(), p1 = p0.clone().add(V(i * .028 * s, -.02 * s, (l.k === 'leg' ? .17 : .08) * s).applyQuaternion(l.F.q)); palo(p0, p1, .10); } if (l.k === 'arm') palo(en(a.chest, l.x * .06, .16, -.02), l.U.g, .5); }
    for (let i = 0; i < a.tail.length; i++) { const p = a.tail[i].g, r = a.tail[i + 1]?.g; if (!r) break; for (const u of [.02, .5]) { const k = a.tailR(i) / a.g * .62; P(G.vertebra, mira(p.clone().lerp(r, u + .24), p.clone().sub(r), V(k, k * .8, a.seg * .30))); } }
    const g = mergeGeometries(L), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i) / s, y = p.getY(i) / s, z = p.getZ(i) / s, k = .5 + .5 * Math.sin(x * 31 + 3 * Math.sin(z * 17)) * Math.sin(y * 27 + z * 9), j = .5 + .5 * Math.sin(x * 140 + y * 90) * Math.sin(z * 120); c.set([lerp(.66, .40, k * .8) - j * .05, lerp(.58, .29, k * .8) - j * .05, lerp(.43, .17, k * .8) - j * .04], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, mHueso); m.castShadow = m.receiveShadow = true; a.group.add(m); return m;
  }
  function paso(a, h, dt) {                                            // devuelve true cuando ya no queda nada
    a.horas += h; const t = a.horas, U = a.U, f0 = a.fat0 ??= a.fat || 0, hin = S(t, 6, 21) * (1 - S(t, 26, 38)), hun = S(t, 28, 48), pelo = S(t, 27, 90), piel = S(t, 62, 98), fin = S(t, 126, FIN);
    a.fat = lerp(lerp(f0, Math.max(f0, .3) + 1.35, hin), -1, hun); U.uFat.value = a.fat; U.uPudre.value.set(pelo, piel, S(t, 7, 28), S(t, 36, 70)); a.hunde = a.sw * (.05 * hun + .05 * piel + .36 * fin);
    const r = a.restos ||= { moscas: [], larvas: [] }; if (t > 29) { a.m.ojo.visible = false; } if (t > 40) a.lids.group.visible = false; if (t > 60) a.m.bigote.visible = false; if (piel > .55) for (const k of ['piel', 'cola', 'oreja', 'dedo']) if (a.m[k]) a.m[k].castShadow = false;
    if (piel > .02 && !r.hueso) r.hueso = esqueleto(a); if (r.hueso) { const k = S(t, 78, 112); r.hueso.scale.x = 1 - .52 * k; a.hunde += .06 * k * a.sw; } if (piel >= 1) for (const k in a.m) a.m[k].visible = false; if (piel >= 1 && a.hebras) a.hebras.visible = false;
    const man = S(t, 22, 52) * (1 - .55 * S(t, 90, FIN)); if (man > .01) { if (!r.mancha) { r.mancha = new THREE.Mesh(gMancha, new THREE.MeshStandardMaterial({ color: 0x1a0e07, map: tMancha, transparent: true, depthWrite: false, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 })); r.mancha.rotation.y = a.yaw + 1; r.mancha.receiveShadow = true; r.mancha.renderOrder = 1; scene.add(r.mancha); } const c = centro(a, t1); r.mancha.position.set(c.x, Fis.suelo(c.x, c.z) + .035, c.z); r.mancha.scale.set(.52 * a.sw * (.5 + .5 * man), 1, .80 * a.sw * (.5 + .5 * man)); r.mancha.rotation.y = a.yaw; r.mancha.material.opacity = .92 * man; r.mancha.material.roughness = .35 + .5 * S(t, 50, 80); }
    // insectos
    const nm = Math.round(9 * S(t, 3, 14) * (1 - S(t, 52, 76))), nl = Math.round(70 * a.sw ** .5 * S(t, 22, 34) * (1 - S(t, 48, 66))); while (r.moscas.length < nm) r.moscas.push({ p: centro(a, V()).add(V(rnd(-2, 2), 2, rnd(-1.5, 1.5))), v: V(), t: 0, yaw: 0, e: 'vuela', L: rnd(.036, .046) }); if (r.moscas.length > nm) r.moscas.length = nm; while (r.larvas.length < nl) r.larvas.push({ e: Math.random() * 5 | 0, d: V(rnd(-1, 1), rnd(-.2, 1), rnd(-1, 1)).normalize(), u: Math.random(), w: rnd(0, 6.3) }); if (r.larvas.length > nl) r.larvas.length = nl;
    for (const m of r.moscas) vuela(m, a, dt); return t > FIN;
  }
  const centro = (a, o) => { const e = a.esf?.[1]; return e ? o.set(e.wx, e.wy, e.wz) : o.copy(a.pos); };
  function vuela(m, a, dt) {
    m.t -= dt; if (m.e === 'vuela') { if (m.t < 0) { m.t = rnd(.25, .8); m.n = (m.n || 0) + 1; const c = centro(a, t2); m.o = V(c.x + rnd(-1, 1) * 1.1, c.y + rnd(.2, 1.3), c.z + rnd(-1, 1) * 1.1); if (m.n > 5 && Math.random() < .5) { m.n = 0; const e = a.esf[Math.random() * 5 | 0], d = V(rnd(-1, 1), rnd(.5, 1.5), rnd(-1, 1)).normalize(); m.o = V(e.wx, e.wy, e.wz).addScaledVector(d, e.r * 1.02 + .018); m.up = d; m.e = 'baja'; m.t = 2; } } }
    if (m.e === 'vuela' || m.e === 'baja') { t2.copy(m.o).sub(m.p); const l = t2.length(); t2.multiplyScalar((m.e === 'baja' ? Math.min(3, l * 7) : 2.6) / Math.max(l, .05)); m.v.lerp(t2, 1 - Math.exp(-7 * dt)); m.p.addScaledVector(m.v, dt); m.p.y = Math.max(m.p.y, .05); if (m.v.x * m.v.x + m.v.z * m.v.z > .02) m.yaw = Math.atan2(m.v.x, m.v.z); if (m.e === 'baja' && (l < .03 || m.t < 0)) { m.p.copy(m.o); m.e = 'posa'; m.t = rnd(3, 11); } }
    else { m.g = (m.g ?? 1) - dt; if (m.g < 0) { m.g = rnd(.5, 2); m.yaw += rnd(-1.4, 1.4); } if (m.t < 0) { m.e = 'vuela'; m.v.set(0, 1.5, 0); m.t = 0; m.n = 0; } }
  }
  function dibuja(M, t) {
    let n = 0, k = 0; for (const a of M) if (a.restos) { n += a.restos.moscas.length; k += a.restos.larvas.length; } if (n && (!moscas || moscas.instanceMatrix.count < n)) { moscas && scene.remove(moscas); moscas = lote(gMosca, mMosca, n * 2 + 16); } if (k && (!larvas || larvas.instanceMatrix.count < k)) { larvas && scene.remove(larvas); larvas = lote(gLarva, mLarva, k * 2 + 64); } n = k = 0;
    for (const a of M) { if (!a.restos) continue; for (const m of a.restos.moscas) { const u = m.e === 'posa' ? m.up : UP; q.setFromUnitVectors(UP, u).multiply(new THREE.Quaternion().setFromAxisAngle(UP, m.yaw)); const j = m.e === 'posa' ? 0 : .012 * Math.sin(t * 90 + n); moscas.setMatrixAt(n++, m4.compose(t1.copy(m.p).addScaledVector(UP, j), q, e1.setScalar(m.L))); }
      for (const l of a.restos.larvas) { const e = a.esf[l.e], w = l.w + t * .5 + Math.sin(t * 1.3 + l.u * 40) * .8, d = t2.copy(l.d); d.x += .16 * Math.sin(t * .35 + l.u * 60); d.z += .16 * Math.cos(t * .28 + l.u * 80); d.normalize(); t1.set(e.wx, e.wy - (a.hunde || 0), e.wz).addScaledVector(d, e.r * .93); t1.y = Math.max(t1.y, Fis.suelo(t1.x, t1.z) + .012); q.setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromEuler(eu.set(.25 * Math.sin(t * 3 + l.u * 50), w, 0))); const L = .036 + .022 * l.u, p = 1 + .16 * Math.sin(t * 4.5 + l.u * 70); larvas.setMatrixAt(k++, m4.compose(t1, q, e1.set(L / p, L / p, L * p))); } }
    if (moscas) { moscas.count = n; moscas.visible = n > 0; moscas.instanceMatrix.needsUpdate = true; } if (larvas) { larvas.count = k; larvas.visible = k > 0; larvas.instanceMatrix.needsUpdate = true; }
  }
  function quita(a) { const r = a.restos; if (!r) return; if (r.mancha) { scene.remove(r.mancha); r.mancha.material.dispose(); } r.hueso?.geometry.dispose(); a.restos = null; }
  return { paso, dibuja, quita, centro };
}
