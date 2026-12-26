// Contacto físico: cada animal es una cadena de esferas pegada a sus huesos; los objetos, su forma real como campo de distancia.
import * as THREE from 'three';
import { HALF, PIEDRAS, SITIO } from './mundo.js';
// hueso, desplazamiento en su sistema y radio (unidades de modelo, medidas sobre la malla)
const CUERPO = [['hips', 0, -.06, -.27, .34], ['hips', 0, -.05, .10, .44], ['spine', 0, -.12, .05, .40], ['chest', 0, -.06, .05, .345], ['neck', 0, -.01, .0, .26], ['head', 0, -.04, .11, .205], ['head', 0, -.12, .30, .13]];
const v = new THREE.Vector3(), n = new THREE.Vector3(), w1 = new THREE.Vector3(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), PISO = (x, z) => { const e = Math.max(Math.abs(x) / HALF.x, Math.abs(z) / HALF.z); return -.03 + .025 * Math.sin(x * 2.3 + z) * Math.cos(z * 2.9 - x) + .22 * Math.pow(Math.max(0, e - .84) / .16, 2); };

// esferas del cuerpo en el sistema del animal (se refrescan tras cada pose)
export function esferas(a, apr = a.apr || 1) {              // apr < 1: encogida para salir de un hueco
  const E = a.esf ||= CUERPO.map(() => ({ x: 0, y: 0, z: 0, r: 0, wx: 0, wy: 0, wz: 0 })), s = a.s, g = a.g, gordo = 1 + .125 * clamp(a.fat || 0, -1, 2.3), hs = a.hs || 1;
  for (let i = 0; i < CUERPO.length; i++) { const [b, x, y, z, r] = CUERPO[i], h = b === 'head' ? hs : 1; v.set(x, y, z).multiplyScalar(s * h).applyQuaternion(a[b].q).add(a[b].g).multiplyScalar(g); if (a.roll) a.tumba(v); const e = E[i]; e.x = v.x; e.y = v.y; e.z = v.z; e.r = (r * h * (i < 4 ? gordo : 1) + .02) * s * g * apr; }
  return mundo(a);
}
export function mundo(a) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw); for (const e of a.esf) { e.wx = a.pos.x + e.x * c + e.z * s; e.wz = a.pos.z - e.x * s + e.z * c; e.wy = a.pos.y + e.y; } return a.esf; }
export function hueco(a, b) { let m = 1e9; for (const p of a.esf) for (const q of b.esf) m = Math.min(m, Math.hypot(p.wx - q.wx, p.wy - q.wy, p.wz - q.wz) - p.r - q.r); return m; }

// distancia 2D a un segmento con gradiente
const G = { d: 0, x: 0, y: 0 };
function seg(px, py, ax, ay, bx, by, t) { const dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1), x = px - ax - dx * k, y = py - ay - dy * k, l = Math.hypot(x, y) || 1e-6; if (l - t < G.d) { G.d = l - t; G.x = x / l; G.y = y / l; } }

export function crearFisica(W) {
  W.pot.updateWorldMatrix(true, true); const pm = W.pot.children[0], inv = pm.matrixWorld.clone().invert(), dir = new THREE.Matrix3().setFromMatrix4(pm.matrixWorld), K = 1.34, wp = W.wheel.position, WR = W.wheelR;
  const Rint = u => u < .5 ? .36 + .16 * (u + .5) : .52 + .03 * (u - .5) / .22;
  const TX = SITIO.tronco.x, TZ = SITIO.tronco.z, F = [
    { id: 'tronco', x: TX, z: TZ, R: 2.25, f(p) { const dx = p.x - TX, dy = p.y + .05, q = Math.hypot(dx, dy) || 1e-6, a = q - 1.46, dz = p.z - TZ, b = Math.sign(dz) * Math.max(Math.abs(dz) - 1.38, 0), l = Math.hypot(a, b) || 1e-6; n.set(a * dx / q, a * dy / q, b).divideScalar(l); return l - .12; } },
    { id: 'maceta', ...SITIO.maceta, R: 1.25, f(p) { v.copy(p).applyMatrix4(inv); const q = Math.hypot(v.x, v.z) || 1e-6; G.d = 1e9; seg(q, v.y, .385, -.55, .54, .5, .035); seg(q, v.y, .595, .5, .595, .72, .05); seg(q, v.y, 0, -.55, .385, -.55, .05); n.set(G.x * v.x / q, G.y, G.x * v.z / q).applyMatrix3(dir).normalize(); return G.d * K; } },
    { id: 'rueda', x: wp.x, z: wp.z, R: 1.35, f(p) { const dx = p.x - wp.x, dy = p.y - wp.y, dz = p.z - wp.z, q = Math.hypot(dx, dy) || 1e-6; G.d = 1e9; seg(q, dz, WR, -.42, WR, .42, .03); seg(q, dz, 0, -.42, WR, -.42, .03); n.set(G.x * dx / q, G.x * dy / q, G.y); let d = G.d; if (p.z < wp.z - .3) for (const s of [-1, 1]) { G.d = d; const g0 = G.d; seg(dx, dy, 0, 0, s * .86, -1.28, 0); if (G.d < g0 || true) { const k = clamp((dx * s * .86 - dy * 1.28) / (.86 * .86 + 1.28 * 1.28), 0, 1), x = dx - s * .86 * k, y = dy + 1.28 * k, z = dz + .56, l = Math.hypot(x, y, z) || 1e-6; if (l - .04 < d) { d = l - .04; n.set(x / l, y / l, z / l); } } } return d; } },
    ...SITIO.agua.map(g => ({ id: 'agua', ...g, R: .8, f(p) { const dx = p.x - g.x, dz = p.z - g.z, q = Math.hypot(dx, dz) || 1e-6, a = q - .74, b = p.y - .31; if (a < 0 && b < 0) { if (a > b) { n.set(dx / q, 0, dz / q); return a; } n.set(0, 1, 0); return b; } const A = Math.max(a, 0), B = Math.max(b, 0), l = Math.hypot(A, B) || 1e-6; n.set(A * dx / q, B, A * dz / q).divideScalar(l); return l; } })) ];
  for (const [x, z, r] of PIEDRAS) { const c = Math.cos(x), s = Math.sin(x), A = [r * 1.24, r * .64, r * 1.04]; F.push({ id: 'piedra', x, z, R: r * 1.3, f(p) { const X = p.x - x, Z = p.z - z, a = X * c - Z * s, b = p.y - r * .3, d = X * s + Z * c, k0 = Math.hypot(a / A[0], b / A[1], d / A[2]) || 1e-6, gx = a / A[0] ** 2, gy = b / A[1] ** 2, gz = d / A[2] ** 2, k1 = Math.hypot(gx, gy, gz) || 1e-6; n.set((gx * c + gz * s) / k1, gy / k1, (-gx * s + gz * c) / k1); return k0 * (k0 - 1) / k1; } }); }
  for (const R0 of W.ramas) for (let i = 0; i < R0.length - 1; i++) { const a = R0[i], b = R0[i + 1], ab = b.clone().sub(a), L2 = ab.lengthSq(); if (Math.min(a.y, b.y) < 1.3) F.push({ id: 'rama', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, R: Math.sqrt(L2) / 2 + .12, f(p) { n.copy(p).sub(a); const k = clamp(n.dot(ab) / L2, 0, 1); n.addScaledVector(ab, -k); const l = n.length() || 1e-6; n.divideScalar(l); return l - .12; } }); }

  const enPot = (x, z) => { v.set(x, .75, z).applyMatrix4(inv); return v.y > -.52 && v.y < .74 && Math.abs(v.z) < Rint(v.y); };
  const zona = (x, z) => Math.abs(x - TX) < 1.40 && z < TZ + 1.40 ? 'tronco' : enPot(x, z) ? 'maceta' : Math.abs(x - wp.x) < 1 && Math.abs(z - wp.z) < .42 ? 'rueda' : '';
  // altura del suelo que pisa un animal: lecho, fondo curvo de la maceta o rodillo de la rueda
  function suelo(x, z, dentro) {
    if (dentro === 'maceta') { v.set(x, .75, z).applyMatrix4(inv); if (v.y > -.52 && v.y < .74) { const R = Rint(v.y), q = Math.min(Math.abs(v.z), R * .85); return Math.max(PISO(x, z), .75 - K * Math.sqrt(R * R - q * q) + .01); } }
    if (dentro === 'rueda') { const q = clamp(Math.abs(x - wp.x), 0, .8); if (Math.abs(z - wp.z) < .45) return wp.y - Math.sqrt(WR * WR - q * q) + .03; }
    return PISO(x, z) + .012;
  }
  const p = new THREE.Vector3(), peso = a => a.treadmill || a.muerta ? 0 : (a.asleep ? .16 : a.cria ? .10 : a.quieto ? .4 : 1) / Math.pow(a.sw, a.cria ? 1.5 : 2.2);
  function mover(a, nx, nz, ex, ez, l, w) { const k2 = .32 * a.sw * a.sw, j = nx * ez - nz * ex; a.pos.x += nx * l * w; a.pos.z += nz * l * w; a.yaw += clamp(j * l * w / k2, -.12, .12); }
  const brazo = (a, nx, nz, ex, ez) => { const j = nx * ez - nz * ex; return 1 + j * j / (.32 * a.sw * a.sw); };
  // separa a los animales entre sí y de los objetos girándolos y desplazándolos; quien pesa menos cede más
  function resolver(L, dt) {
    for (const a of L) { a.toca = 0; a.sm = a.sw; mundo(a); a.px = a.pos.x; a.pz = a.pos.z; a.pw = a.yaw; }
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j]; if (a.monta === b || b.monta === a || a.paso || b.paso) continue; const lim = 1.25 * (a.sw * (a.hs || 1) + b.sw * (b.hs || 1)); if (Math.abs(a.pos.x - b.pos.x) > lim || Math.abs(a.pos.z - b.pos.z) > lim) continue; let P = .004, A, B; const bl = a.cria && b.cria ? .74 : a.cria || b.cria ? .95 : .98;     // las crías se amontonan
        for (const e of a.esf) for (const f of b.esf) { const R = (e.r + f.r) * bl, dy = e.wy - f.wy; if (Math.abs(dy) >= R) continue; const q = Math.sqrt(R * R - dy * dy) - Math.hypot(e.wx - f.wx, e.wz - f.wz); if (q > P) { P = q; A = e; B = f; } }
        if (!A) continue; const ms = Math.min(a.sw, b.sw); a.sm = Math.min(a.sm, ms); b.sm = Math.min(b.sm, ms); let nx = A.wx - B.wx, nz = A.wz - B.wz, l = Math.hypot(nx, nz); if (l < 1e-3) { nx = Math.cos(a.yaw); nz = -Math.sin(a.yaw); l = 1; } nx /= l; nz /= l;
        const wa = peso(a), wb = peso(b), ax = A.wx - a.pos.x, az = A.wz - a.pos.z, bx = B.wx - b.pos.x, bz = B.wz - b.pos.z, D = wa * brazo(a, nx, nz, ax, az) + wb * brazo(b, nx, nz, bx, bz); if (!D) continue;
        const la = Math.min(P, (2.5 + Math.abs(a.speed) + Math.abs(b.speed)) * dt) / D; mover(a, nx, nz, ax, az, la, wa); mover(b, -nx, -nz, bx, bz, la, wb); mundo(a); mundo(b);
        a.toca = Math.max(a.toca, -(nx * Math.sin(a.yaw) + nz * Math.cos(a.yaw))); b.toca = Math.max(b.toca, nx * Math.sin(b.yaw) + nz * Math.cos(b.yaw));
      }
      for (const a of L) { if (a.treadmill || a.muerta || a.paso) continue; let P = .003, E, nx, nz;
        for (const e of a.esf) {
          let q = Math.abs(e.wx) + e.r - HALF.x + .03; if (q > P) { P = q; E = e; nx = -Math.sign(e.wx); nz = 0; } q = Math.abs(e.wz) + e.r - HALF.z + .03; if (q > P) { P = q; E = e; nx = 0; nz = -Math.sign(e.wz); }
          for (const o of F) { if (Math.hypot(e.wx - o.x, e.wz - o.z) > o.R + e.r) continue; p.set(e.wx, e.wy, e.wz); q = e.r * .97 - o.f(p); if (q <= P) continue; const h = Math.hypot(n.x, n.z); if (h < .35) continue; P = q; E = e; nx = n.x / h; nz = n.z / h; }
        }
        if (!E) continue; const ex = E.wx - a.pos.x, ez = E.wz - a.pos.z; mover(a, nx, nz, ex, ez, Math.min(P, (5 + Math.abs(a.speed)) * dt) / brazo(a, nx, nz, ex, ez), 1); mundo(a); a.toca = Math.max(a.toca, -(nx * Math.sin(a.yaw) + nz * Math.cos(a.yaw)));
      }
    }
    // Contacto blando: lo anterior calcula dónde debería quedar cada uno; aquí se acerca a ese punto poco a poco.
    // Quien descansa no se corrige por roces mínimos (con histéresis), y se recuerda por dónde empujan para no luchar contra ello.
    for (const a of L) {
      let dx = a.pos.x - a.px, dz = a.pos.z - a.pz, dw = a.yaw - a.pw; const des = a.asleep || a.cria; const hondo = clamp((Math.hypot(dx, dz) / a.sm - .05) / .06, 0, 1); { const u = des ? 1 - (1 - hondo) * Math.exp(-dt / .12) : 1; dx = a.sx = (a.sx || 0) + (dx - (a.sx || 0)) * u; dz = a.sz = (a.sz || 0) + (dz - (a.sz || 0)) * u; dw = a.sg = (a.sg || 0) + (dw - (a.sg || 0)) * u; }   // en un montón apretado los empujones se promedian
      const d = Math.hypot(dx, dz), m = (d + Math.abs(dw) * .5 * a.sw) / a.sm, desc = a.asleep || a.cria || a.quieto;
      a.cede = m > (desc ? .016 : .004) ? true : m < (desc ? .006 : .001) ? false : a.cede; const k = a.cede ? 1 - Math.exp(-dt * ((desc ? 8 : 24) + (des ? 26 : 75) * clamp((m - .02) / .06, 0, 1) + (des ? 70 : 60) * hondo)) : 0;
      a.pos.x = a.px + dx * k; a.pos.z = a.pz + dz * k; a.yaw = a.pw + dw * k; mundo(a);
      const q = Math.exp(-dt / .18), f = 1 - q; a.ex = (a.ex || 0) * q + (d > .002 * a.sw ? dx / d : 0) * f; a.ez = (a.ez || 0) * q + (d > .002 * a.sw ? dz / d : 0) * f; a.ew = (a.ew || 0) * q + clamp(dw / .03, -1, 1) * f;
    }
    for (const a of L) if (a.toca > .3) a.speed *= Math.exp(-9 * a.toca * dt);                 // quien empuja se frena
  }
  // la cola resbala sobre otros cuerpos y objetos
  function cola(a, L) {
    for (let i = 2; i < a.tp.length; i++) { const t = a.tp[i], r = a.tailR(i); for (const b of L) { if (b === a && i < 4) continue; if (Math.abs(b.pos.x - t.x) > 1.4 * Math.max(1, b.sw) || Math.abs(b.pos.z - t.z) > 1.4 * Math.max(1, b.sw) || !b.esf || b === a) continue; for (const e of b.esf) { const x = t.x - e.wx, y = t.y - e.wy, z = t.z - e.wz, d = Math.hypot(x, y, z) || 1e-6, R = e.r + r; if (d < R) { const h = Math.hypot(x, z) || 1e-6, q = Math.sqrt(Math.max(0, R * R - y * y)) - h; t.x += x / h * q * .6; t.z += z / h * q * .6; } } }
      if (!a.treadmill) for (const o of F) { if (Math.hypot(t.x - o.x, t.z - o.z) > o.R + r) continue; const d = o.f(p.copy(t)) - r; if (d < 0) t.addScaledVector(n, -d); } }
  }
  // la comida suelta rueda al empujarla
  function empujar(f, L, R) { const q = f.o.position; let m = false; for (const a of L) { if (f.by === a || Math.abs(a.pos.x - q.x) > 1.6 * Math.max(1, a.sw) || Math.abs(a.pos.z - q.z) > 1.6 * Math.max(1, a.sw) || !a.esf) continue; for (const e of [...a.esf, ...a.legs.map(l => ({ wx: l.w.x, wy: .06 * a.sw + a.pos.y, wz: l.w.z, r: .09 * a.sw }))]) { const S = e.r + R * .8, dy = e.wy - q.y; if (Math.abs(dy) >= S) continue; const x = q.x - e.wx, z = q.z - e.wz, d = Math.hypot(x, z) || 1e-6, k = Math.sqrt(S * S - dy * dy) - d; if (k > .004) { q.x += x / d * k; q.z += z / d * k; f.o.rotation.y += k * 2 * Math.sign(x * z || 1); m = true; } } } return m; }
  // auditoría: traspaso máximo actual, relativo al tamaño del animal
  function traspaso(L) { let P = 0, q = ''; for (const a of L) { if (!a.esf) continue; esferas(a, 1); } for (let i = 0; i < L.length; i++) { const a = L[i]; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (a.cria && b.cria || !a.esf || !b.esf) continue; const d = -hueco(a, b) / Math.min(a.sw, b.sw); if (d > P) { P = d; q = `${a.name}·${b.name}: ${a.state} / ${b.state}`; } }
      for (const e of a.esf || []) for (const o of F) { if (o.id === 'rueda' && a.treadmill) continue; p.set(e.wx, e.wy, e.wz); const d = (e.r - o.f(p)) / a.sw; if (d > P && Math.hypot(n.x, n.z) > .35) { P = d; q = `${a.name}·${o.id}: ${a.state}`; } } } return [P, q]; }
  // objeto más próximo a un punto (para bichos pequeños)
  const C = { d: 9, x: 0, y: 1, z: 0 }; function cerca(q, m) { C.d = 9; for (const o of F) { if (Math.hypot(q.x - o.x, q.z - o.z) > o.R + m) continue; const d = o.f(p.copy(q)); if (d < C.d) { C.d = d; C.x = n.x; C.y = n.y; C.z = n.z; } } return C; }
  return { formas: F, zona, suelo, resolver, cola, empujar, traspaso, cerca };
}
