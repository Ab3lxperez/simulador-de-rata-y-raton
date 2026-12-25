// Hebras de pelo reales: una cinta por pelo, instanciada en GPU y anclada a la piel con los mismos huesos.
import * as THREE from 'three';

// Reparte raíces sobre una malla con probabilidad área × densidad e interpola los pesos del esqueleto.
function scatter(g, count, { density, len, comb, tone }, out) {
  const idx = g.index, P = g.attributes.position, N = g.attributes.normal, M = g.attributes._mask, C = g.attributes._comb, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const T = idx.count / 3, cdf = new Float32Array(T), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), cb = new THREE.Vector3();
  const m = [0, 0, 1]; let sum = 0;
  for (let t = 0; t < T; t++) {
    const i = [0, 1, 2].map(k => idx.getX(t * 3 + k)); a.fromBufferAttribute(P, i[0]); b.fromBufferAttribute(P, i[1]); c.fromBufferAttribute(P, i[2]);
    const mx = M ? (M.getX(i[0]) + M.getX(i[1]) + M.getX(i[2])) / 3 : 0; p.copy(a).add(b).add(c).divideScalar(3);
    sum += b.sub(a).cross(c.sub(a)).length() * density(mx, p); cdf[t] = sum;
  }
  if (!sum) return;
  for (let q = 0; q < count; q++) {
    const r = Math.random() * sum; let lo = 0, hi = T - 1; while (lo < hi) { const k = lo + hi >> 1; cdf[k] < r ? lo = k + 1 : hi = k; }
    let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const W = [1 - u - v, u, v], I = [0, 1, 2].map(k => idx.getX(lo * 3 + k));
    p.set(0, 0, 0); n.set(0, 0, 0); cb.set(0, 0, 0); m[0] = m[1] = m[2] = 0; const w = new Map();
    for (let k = 0; k < 3; k++) { const i = I[k], f = W[k]; p.addScaledVector(a.fromBufferAttribute(P, i), f); n.addScaledVector(a.fromBufferAttribute(N, i), f); if (C) cb.addScaledVector(a.fromBufferAttribute(C, i), f); if (M) { m[0] += M.getX(i) * f; m[1] += M.getY(i) * f; m[2] += M.getZ(i) * f; } else m[2] = .9;
      for (let j = 0; j < 4; j++) { const s = SW.getComponent(i, j) * f; if (s > 0) { const o = SI.getComponent(i, j); w.set(o, (w.get(o) || 0) + s); } } }
    n.normalize(); if (comb) comb(p, cb); const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), ws = top.reduce((s, x) => s + x[1], 0); while (top.length < 4) top.push([0, 0]);
    out.push([p.x, p.y, p.z, n.x, n.y, n.z, cb.x, cb.y, cb.z, len(m[0], p), tone ?? m[1], m[2], ...top.map(x => x[0]), ...top.map(x => x[1] / ws)]);
  }
}

export function buildStrands(meshes, S, total) {
  const s = S.scale, L = S.fur * s, out = [];
  scatter(meshes.pelo.geometry, total, { density: m => m > .03 ? 1 + 1.5 * Math.max(0, 1 - m / .5) : 0, len: m => m }, out);
  // vello finísimo en patas, orejas y cola (tono 2 = pelo claro)
  scatter(meshes.piel.geometry, total * .04 | 0, { density: (m, p) => m < .12 && p.y > .022 * s && p.z < .9 * s ? 1 : 0, len: () => .20 * Math.random() + .10, comb: (p, c) => c.set(0, -.5, 1), tone: 2 }, out);
  scatter(meshes.oreja.geometry, total * .035 | 0, { density: () => 1, len: () => .08 + .14 * Math.random(), comb: (p, c) => c.set(Math.sign(p.x) * .3, 1, -.1), tone: 2 }, out);
  scatter(meshes.cola.geometry, total * .022 | 0, { density: () => 1, len: () => .12 + .14 * Math.random(), comb: (p, c) => c.set(0, 0, -1), tone: 2 }, out);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [out[i], out[j]] = [out[j], out[i]]; }   // barajado: recortar instancias = aclarar por igual
  // mechones: cada pelo se inclina hacia la guía más cercana, como el pelaje real
  const nG = Math.round(3000 * Math.min(1, total / 9e4)), G = [], cel = .06 * s, H = new Map(), ky = (x, y, z) => `${Math.floor(x / cel)},${Math.floor(y / cel)},${Math.floor(z / cel)}`;
  for (const o of out) { if (o[10] > 1.5) continue; if (G.length >= nG) break; const k = ky(o[0], o[1], o[2]); (H.get(k) || H.set(k, []).get(k)).push(G.length); G.push(o); }
  for (const o of out) { let b = null, bd = (.075 * s) ** 2, bi = 0; if (o[10] < 1.5) for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const i of H.get(ky(o[0] + x * cel, o[1] + y * cel, o[2] + z * cel)) || []) { const q = G[i], d = (q[0] - o[0]) ** 2 + (q[1] - o[1]) ** 2 + (q[2] - o[2]) ** 2; if (d < bd && q[3] * o[3] + q[4] * o[4] + q[5] * o[5] > .5) { bd = d; b = q; bi = i; } } if (b) o.push(b[0] - o[0], b[1] - o[1], b[2] - o[2], bi * .6180339 % 1); else o.push(0, 0, 0, .5); }
  const n = out.length, g = new THREE.InstancedBufferGeometry(), at = (name, size, off, A = Float32Array) => { const d = new A(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) d[i * size + k] = out[i][off + k]; g.setAttribute(name, new THREE.InstancedBufferAttribute(d, size)); };
  at('position', 3, 0); at('normal', 3, 3); at('_comb', 3, 6); at('_mask', 3, 9); at('skinIndex', 4, 12, Uint16Array); at('skinWeight', 4, 16); at('aMech', 4, 20);
  // aRnd se rellena aparte; aTira es la cinta: (t a lo largo, lado)
  const r = new Float32Array(n * 4).map(Math.random); g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4));
  g.setAttribute('aTira', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, .34, -1, .34, 1, .70, -1, .70, 1, 1, 0]), 2)); g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6]); g.instanceCount = n;
  g.userData.total = n; return g;
}
