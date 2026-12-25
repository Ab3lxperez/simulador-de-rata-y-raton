// Esqueleto + animación procedural: marcha con apoyo real de patas, IK de dos huesos, cola con física.
import * as THREE from 'three';
import { makeMaterials } from './pelaje.js';
import { buildStrands } from './hebras.js';
import { buildLids } from './ojos.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const E = new THREE.Euler(), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, UP = V(0, 1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Animal {
  constructor(gltf, S, look, tex) {
    this.S = S; this.s = S.scale; this.group = new THREE.Group();
    this.mat = makeMaterials(tex, S, look); this.U = this.mat.U;
    const root = gltf.scene; this.group.add(root); this.bones = {}; this.pick = []; this.m = {};
    root.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isSkinnedMesh) return;
      const kind = o.name.split('_')[1]; this.m[kind] = o; o.material = this.mat[kind]; o.frustumCulled = false;
      o.castShadow = ['piel', 'cola', 'oreja'].includes(kind); o.receiveShadow = kind !== 'ojo';
      if (kind === 'piel') this.pick.push(o);
      if (kind === 'pelo') { const g = new THREE.InstancedBufferGeometry(); g.index = o.geometry.index; Object.assign(g.attributes, o.geometry.attributes); g.instanceCount = 24; o.geometry = g; this.furGeo = g; }
      if (kind === 'cola') { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * S.tailRep); }
    });
    // glTF trae los huesos girados -90° en X: se rebasa todo a rotación identidad y se recalculan las inversas
    for (const b of Object.values(this.bones)) { if (b.name !== 'hips') b.position.set(b.position.x, b.position.z, -b.position.y); b.quaternion.identity(); }
    // cinemática directa propia, en espacio del modelo (reposo = identidad)
    this.order = []; const add = (b, par) => { const n = { b, par, rest: b.position.clone(), g: V(), q: Q() }; b.userData.n = n; this.order.push(n); this[b.name] = n; b.children.forEach(c => c.isBone && add(c, n)); };
    add(this.bones.hips, null); for (const n of this.order) { n.g.copy(n.par ? n.par.g : V()).add(n.rest); n.r0 = n.g.clone(); }
    const seen = new Set(); root.traverse(o => { if (o.isSkinnedMesh && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.bones.forEach((b, i) => o.skeleton.boneInverses[i].makeTranslation(-b.userData.n.r0.x, -b.userData.n.r0.y, -b.userData.n.r0.z)); } });
    this.lids = buildLids(this.m.ojo, this.head.r0, tex.skin, look.lid); this.bones.head.add(this.lids.group);
    this.legs = [['leg', 'L', 0], ['arm', 'L', .28], ['leg', 'R', .5], ['arm', 'R', .78]].map(([k, sd, ph]) => ({ k, sd, ph, x: sd === 'L' ? 1 : -1,
      U: this[k + 'U' + sd], L: this[k + 'L' + sd], F: this[(k === 'arm' ? 'hand' : 'foot') + sd], w: V(), from: V(), swing: 0, pitch: 0, lift: 0 }));
    for (const l of this.legs) { l.a = l.L.rest.length(); l.b = l.F.rest.length(); l.da = l.L.rest.clone().normalize(); l.db = l.F.rest.clone().normalize(); l.home = l.F.r0.clone(); }
    this.tail = []; for (let i = 0; this['tail' + i]; i++) this.tail.push(this['tail' + i]);
    this.seg = this.tail[1].rest.length(); this.tp = this.tail.map(n => n.r0.clone()); this.tp.push(this.tp.at(-1).clone().add(V(0, 0, -this.seg))); this.tv = this.tp.map(p => p.clone());
    this.pos = V(); this.yaw = 0; this.speed = 0; this.phase = 0; this.gallop = 0; this.t = Math.random() * 99; this.ground = 0; this.belt = V();
    // postura objetivo (p) y actual (c)
    this.p = { sit: 0, down: 0, rear: 0, curl: 0, crouch: 0, chew: 0, groom: 0, hold: 0, blink: 0, lookYaw: 0, lookPitch: 0, sniff: .3, ears: 0, fold: 0 };
    this.c = { ...this.p }; this.mouth = V(); this.handMid = V(); this.fat = 0; this.nextBlink = 2; this.blinkT = 0; this.earT = [0, 0];
  }
  // hebras reales (detalle alto): sustituyen a los pelos de guarda; las capas quedan como subpelo
  setStrands(total) {
    if (total && !this.hebras) { const f = this.m.pelo, h = new THREE.SkinnedMesh(buildStrands(this.m, this.S, total), this.mat.hebra); h.bind(f.skeleton, f.bindMatrix); h.frustumCulled = false; h.receiveShadow = true; f.parent.add(h); this.hebras = h; }
    if (this.hebras) this.hebras.visible = !!total; this.m.guarda.visible = !total; this.U.uLen.value = this.S.fur * this.s * (total ? .80 : 1);
    if (this.hebras) this.hebras.geometry.userData.on = !!total;
  }
  lod(dist, frac) { const h = this.hebras; if (!h?.visible) return; const k = clamp(1.15 - (dist / this.s - 4) / 16, .22, 1) * frac; h.geometry.instanceCount = h.geometry.userData.total * k | 0; this.U.uWid.value = .0015 * this.s / Math.sqrt(k); }
  setShells(n) { this.furGeo.instanceCount = n; this.U.uShells.value = n; }
  place(x, z, yaw) { this.pos.set(x, 0, z); this.yaw = yaw; for (const l of this.legs) { this.toWorld(l.home, l.w); l.swing = 0; } const o = this.tail.map(n => this.toWorld(n.r0, V())); o.push(this.toWorld(this.tail.at(-1).r0.clone().add(V(0, 0, -this.seg)), V())); this.tp = o; this.tv = o.map(p => p.clone()); }
  toWorld(p, out) { return out.copy(p).applyAxisAngle(UP, this.yaw).add(this.pos); }
  toModel(p, out) { return out.copy(p).sub(this.pos).applyAxisAngle(UP, -this.yaw); }
  rot(n, x, y = 0, z = 0) { n.b.quaternion.setFromEuler(E.set(x, y, z, 'YXZ')); }
  fk(n) { if (n.par) { n.q.copy(n.par.q).multiply(n.b.quaternion); n.g.copy(n.b.position).applyQuaternion(n.par.q).add(n.par.g); } else { n.q.copy(n.b.quaternion); n.g.copy(n.b.position); } }
  ik(l, target, footQ, pole) {
    const P = l.U.g, d = tA.copy(target).sub(P); let D = clamp(d.length(), Math.abs(l.a - l.b) * 1.05, (l.a + l.b) * .995); d.normalize();
    const c = (l.a * l.a + D * D - l.b * l.b) / (2 * l.a * D), pl = tB.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const knee = tC.copy(d).multiplyScalar(c * l.a).addScaledVector(pl, l.a * Math.sqrt(Math.max(0, 1 - c * c)));
    const gu = qA.setFromUnitVectors(l.da, tD.copy(knee).normalize()); l.U.b.quaternion.copy(qC.copy(l.U.par.q).invert()).multiply(gu); this.fk(l.U); this.fk(l.L);
    const end = tE.copy(d).multiplyScalar(D).add(P).sub(l.L.g).normalize(), gl = qB.setFromUnitVectors(l.db, end);
    l.L.b.quaternion.copy(qC.copy(l.U.q).invert()).multiply(gl); this.fk(l.L); this.fk(l.F);
    l.F.b.quaternion.copy(qC.copy(l.L.q).invert()).multiply(footQ); this.fk(l.F);
  }
  update(dt, sunView) {
    const { s, c, p } = this; this.t += dt; const t = this.t, v = this.speed, run = clamp((v / s - 2.2) / 2.5, 0, 1);
    for (const k in c) c[k] = damp(c[k], p[k], k === 'curl' ? 1.6 : k.startsWith('look') ? 6 : 5, dt);
    this.gallop = damp(this.gallop, run, 6, dt);
    // --- marcha
    const freq = v < .02 ? 0 : clamp(1.7 + v / s * .85, 1.7, 6.2); this.phase = (this.phase + freq * dt) % 1; const duty = lerp(.64, .42, run);
    const up = Math.max(c.sit, c.rear, c.groom), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    for (const l of this.legs) {
      const ph = lerp(l.ph, l.k === 'leg' ? (l.x > 0 ? 0 : .10) : (l.x > 0 ? .48 : .60), run); l.w.addScaledVector(this.belt, dt);
      const home = this.toWorld(l.home, tA); home.y = 0; const u = (this.phase + ph) % 1, off = Math.hypot(home.x - l.w.x, home.z - l.w.z);
      if (freq) { if (u >= duty) { if (!l.swing) { l.from.copy(l.w); l.swing = 1e-3; } l.swing = (u - duty) / (1 - duty); } else if (l.swing) l.swing = 0; if (off > .8 * s && !l.swing) { l.from.copy(l.w); l.w.copy(home); } }
      else if (l.swing) { l.swing += dt * 6; if (l.swing >= 1) l.swing = 0; } else if (off > .07 * s && !this.legs.some(o => o.swing)) { l.from.copy(l.w); l.swing = 1e-3; }
      if (l.swing) { const lead = freq ? v * duty / freq * .5 : 0, e = l.swing * l.swing * (3 - 2 * l.swing); home.x += fx * lead; home.z += fz * lead; l.w.lerpVectors(l.from, home, e); if (l.swing > .97) l.w.copy(home); }
      l.lift = Math.sin(Math.PI * l.swing) * s * (.08 + .10 * run);
    }
    // --- tronco
    const w = this.phase * Math.PI * 2, amp = clamp(v / s, 0, 1), br = Math.sin(t * (c.curl > .5 ? 5 : 11 + 6 * run)), S = Math.max(c.sit, c.groom * .92), g = this.gallop;
    const hip = this.hips; hip.b.position.copy(hip.rest);
    hip.b.position.y += s * (-.05 * S + .06 * c.rear - .10 * c.crouch - .13 * c.curl + .012 * Math.sin(2 * w) * amp + .05 * g * Math.sin(w + .6)); hip.b.position.z += s * (-.02 * S - .06 * c.rear);
    const sniff = c.sniff * Math.sin(t * 38) * .018, flex = g * Math.sin(w) * .22;
    this.rot(hip, -.80 * S - .86 * c.rear + .05 * c.down + flex * .8, .05 * Math.sin(w) * amp + .25 * c.curl, .05 * Math.sin(w) * amp * (1 - g) + .10 * c.curl);
    this.rot(this.spine, -.05 * S - .10 * c.rear + .04 * c.down - flex, -.06 * Math.sin(w) * amp + .50 * c.curl, 0);
    this.rot(this.chest, .30 * S - .02 * c.rear + .20 * c.down - flex * .6, -.05 * Math.sin(w + .6) * amp + .55 * c.curl + c.lookYaw * .15, 0);
    this.rot(this.neck, .42 * S + .34 * c.rear + .34 * c.down + .10 * c.crouch + flex * .5 + c.lookPitch * .45, c.lookYaw * .4 + .50 * c.curl, 0);
    const gr = c.groom * Math.sin(t * 7.5);
    this.rot(this.head, .30 * S + .40 * c.rear + .16 * c.down + .24 * c.curl + sniff + c.lookPitch * .55 + .16 * gr + flex * .4, c.lookYaw * .45 + .35 * c.curl + .10 * c.groom * Math.sin(t * 2.1), .10 * c.lookYaw + .12 * c.groom * Math.sin(t * 2.1) + .15 * c.curl);
    const chew = c.chew * (.5 + .5 * Math.sin(t * 30)); this.rot(this.jaw, .20 * chew + .015 * c.sniff * Math.sin(t * 38));
    if (Math.random() < dt * .6) this.earT[Math.random() * 2 | 0] = (Math.random() - .5) * .7;
    ['L', 'R'].forEach((k, i) => { const n = this['ear' + k], x = i ? -1 : 1; this.rot(n, -.25 * c.ears - .55 * c.fold - .15 * run, damp(n.b.userData.y || 0, this.earT[i], 9, dt), -x * .35 * c.fold); n.b.userData.y = damp(n.b.userData.y || 0, this.earT[i], 9, dt); });
    for (const n of [hip, this.spine, this.chest, this.neck, this.head, this.jaw, this.earL, this.earR]) this.fk(n);
    this.mouth.set(0, -.155 * s, .40 * s * (this.S.snout ?? 1)).applyQuaternion(this.head.q).add(this.head.g);
    // --- patas
    const lift = Math.max(S, c.rear);
    for (const l of this.legs) {
      this.fk(l.U); const tg = this.toModel(l.w, tF); tg.y = l.home.y + l.lift; const pole = tG;
      if (l.k === 'leg') { pole.set(l.x * .35, .15, 1); tg.z += s * .10 * lift; qF.setFromEuler(E.set(l.swing ? Math.sin(l.swing * Math.PI) * .7 : -.02, l.x * .12, 0)); }
      else {
        pole.set(l.x * .35, 0, -1); qF.setFromEuler(E.set(l.swing ? Math.sin(l.swing * Math.PI) * .9 : 0, 0, 0));
        if (lift > .02) {
          const a = t * 7.5 + (l.x > 0 ? 0 : .5), h = tH;
          h.set(l.x * s * lerp(.07, .14, c.rear), -.13 * s, .0); if (c.rear > c.sit) h.set(l.x * .15 * s, -.28 * s, -.02 * s);
          h.x += c.groom * l.x * .05 * s * Math.cos(a); h.y += c.groom * s * (.10 + .15 * Math.sin(a)); h.z += c.groom * s * (.02 - .10 * Math.sin(a)); h.y += c.hold * s * .012 * Math.sin(t * 9);
          h.applyQuaternion(qE.copy(this.head.q).slerp(qI, .45)).add(this.mouth); tg.lerp(h, lift); qE.setFromEuler(E.set(-.55 + c.groom * .5 * Math.sin(a) + c.rear * 1.2, -l.x * .75 * (1 - c.rear), 0)); qF.slerp(qE, lift);
        }
      }
      if (c.curl > .02) { tg.y = Math.max(tg.y, l.home.y); if (l.k === 'arm') { tg.z -= .06 * s * c.curl; tg.x -= l.x * .05 * s * c.curl; } }
      this.ik(l, tg, qF, pole);
    }
    this.toWorld(tH.set(0, 0, 0).add(this.handL.g).add(this.handR.g).multiplyScalar(.5).add(tG.set(0, .05 * s, .06 * s)), this.handMid);
    this.mouthW = this.toWorld(this.mouth, this.mouthW || V());
    this.updateTail(dt);
    this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
    // --- uniforms
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.nextBlink = 2 + Math.random() * 6; this.blinkT = 1; } this.blinkT = Math.max(0, this.blinkT - dt * 7);
    const U = this.U; U.uBreath.value = br * (.7 + run * .6); U.uFat.value = this.fat; this.lids.set(Math.max(c.blink, Math.sin(this.blinkT * Math.PI), c.groom * .8)); U.uTime.value = t; U.uSun.value.copy(sunView);
    U.uWhisk.value = c.sniff * Math.sin(t * 45) * .8 + .25 * Math.sin(t * 3);
  }
  updateTail(dt) {
    const { s, c, tp, tv, seg } = this, n = tp.length, t0 = this.tail[0]; this.fk(t0); this.toWorld(t0.g, tp[0]);
    const back = tA.set(0, 0, -1).applyAxisAngle(UP, this.yaw + this.c.curl * .9 + Math.sin(this.phase * 6.283) * .18 * clamp(this.speed, 0, 1)), g = 14 * dt * dt, sub = Math.min(1, dt * 60);
    for (let i = 1; i < n; i++) {
      const p = tp[i], o = tv[i], low = p.y < this.tailR(i) * 1.6, f = low ? .74 : .95; const vx = (p.x - o.x) * f, vy = (p.y - o.y) * .9, vz = (p.z - o.z) * f; o.copy(p); p.x += vx; p.y += vy - g; p.z += vz;
      const k = Math.max(0, .55 - i * .09) * sub; tB.copy(tp[i - 1]).addScaledVector(back, seg); tB.y -= seg * .30; p.lerp(tB, k);
      if (c.curl > .1) { const a = this.yaw + Math.PI + 1.0 + i * .24, r = .74 * s; tB.set(this.pos.x + Math.sin(a) * r, this.tailR(i), this.pos.z + Math.cos(a) * r - 0); p.lerp(tB, .05 * c.curl * sub); }
    }
    for (let it = 0; it < 7; it++) for (let i = 1; i < n; i++) {
      const a = tp[i - 1], b = tp[i]; tB.copy(b).sub(a); const L = tB.length() || 1e-5, e = (L - seg) / L; if (i === 1) b.addScaledVector(tB, -e); else { b.addScaledVector(tB, -e * .6); a.addScaledVector(tB, e * .4); }
      if (i > 1) { const pp = tp[i - 2]; tC.copy(a).sub(pp).normalize(); tD.copy(b).sub(a).normalize(); if (tC.dot(tD) < .86) { tD.lerp(tC, .35).normalize(); b.copy(a).addScaledVector(tD, seg); } }
      const r = this.tailR(i) + this.ground; if (b.y < r) b.y = r; if (this.bounds) { b.x = clamp(b.x, -this.bounds.x, this.bounds.x); b.z = clamp(b.z, -this.bounds.z, this.bounds.z); }
    }
    this.toWorld(t0.g, tp[0]);
    for (let i = 0; i < this.tail.length; i++) {
      const nd = this.tail[i], d = tB.copy(tp[i + 1]).sub(tp[i]).normalize().applyAxisAngle(UP, -this.yaw), rest = i + 1 < this.tail.length ? tC.copy(this.tail[i + 1].rest).normalize() : tC.set(0, 0, -1);
      qA.setFromUnitVectors(rest, d); nd.b.quaternion.copy(qC.copy(nd.par.q).invert()).multiply(qA); this.fk(nd);
    }
  }
  tailR(i) { return this.S.tail_r * this.s * Math.pow(1 - i / this.tp.length, .75) + .006; }
}
const [tA, tB, tC, tD, tE, tF, tG, tH] = Array.from({ length: 8 }, () => V()), [qA, qB, qC, qE, qF, qI] = Array.from({ length: 6 }, Q);
