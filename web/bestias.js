// Locura de los roedores hormonados: cacerías, canibalismo y arrebatos. Y cómo reaccionan los demás ante una hormiga gigante.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const rabia = a => clamp((a.gh - 1.2) / 1.1, 0, 1) * (1 - .92 * (a.mente || 0));              // 0: tranquilo; 1: fuera de sí. La inteligencia la domina

export function crearBestias(X) {
  const { A, list, go, pose, wait, face, interrupt, squeak, log, crumb, crunch, freeSpot, Fis, vida, horm, restos } = X, o_a = a => a.sex === 'h' ? 'a' : 'o', SANGRE = 0x5a0f0a;
  const libre = v => v && !v.muerta && A[v.id] === v && v.esf && !v.free && !v.cria && !v.zona && !v.treadmill && !v.presaDe && !v.monta && !Fis.zona(v.pos.x, v.pos.z);
  const marca = g => { g.es = g.ho = g.fl = 1; return g; }, salpica = (p, n) => { for (let i = 0; i < n; i++) crumb(p.clone(), i % 3 ? SANGRE : 0x6d5a45); };

  // ---------- cacería ----------
  function* cautiva(v, a) { while (a.presaB === v && !v.muerta) { yield; v.speed = 0; v.asleep = false; const s = Math.sin(v.t * 13), k = clamp(v.n.salud / 50, .15, 1); v.state = `Atrapad${o_a(v)} por ${a.name}`; pose(v, { ears: 1, fold: .5, sniff: 0, abre: s > 0 ? .7 * k : 0, rear: .3 * k * Math.max(0, s), lookYaw: s * k, groom: .5 * k, blink: 1 - k }); if (Math.random() < .02 * k) squeak(v, 1); } v.speed = 0; }
  function* caza(a, v) {
    a.sed = a.t + rnd(22, 55) / (.5 + rabia(a)); a.state = `Acecha a ${v.name}`; pose(a, { crouch: .8, sniff: 1, ears: .3 }); let t = 0;
    const cerca = go(a, () => libre(v) ? v.pos : null, { stop: 1.3 + 1.2 * a.sw, con: v, max: 5 }); while (true) { const dt = yield, r = cerca.next(dt); pose(a, { crouch: .7, sniff: .8, ears: .3 }); if (r.done) break; }
    if (!libre(v)) return; a.state = `Se abalanza sobre ${v.name}`; squeak(a, .8); pose(a, { ears: 1, abre: .8 }); if (!(yield* go(a, () => libre(v) ? v.pos : null, { run: true, stop: .35 * a.sw, con: v, max: 5 })) || !libre(v)) { a.state = 'Rabia: se le ha escapado'; pose(a, { rear: .6, abre: .6, ears: 1 }); yield* wait(1); return; }
    a.presaB = v; a.monta = v; v.monta = a; v.presaDe ||= a; v.stress = 1; interrupt(v, marca(cautiva(v, a))); log(`¡${a.name} ha atrapado a ${v.name}!`); let c = 0, hinca = false, cae = false;
    try {
      while (!v.muerta && t < 14) { const dt = yield; t += dt; c += dt; a.speed = 0; if (v.n.salud > 0) { a.state = `Despedaza a ${v.name}`; }
        // la sujeta con la boca, la levanta si pesa poco y la sacude
        const s = Math.sin(a.t * 19) * (c > .3 ? 1 : 0), e = v.esf[1], k = Math.min(1, 9 * dt); v.pos.x += (a.mouthW.x + Math.sin(a.yaw) * e.r * .55 - e.wx) * k; v.pos.z += (a.mouthW.z + Math.cos(a.yaw) * e.r * .55 - e.wz) * k; v.aire = clamp(a.mouthW.y - .22 * v.sw - Fis.suelo(v.pos.x, v.pos.z), 0, .45 * a.sw) * clamp(1.5 - 1.6 * v.sw / a.sw, 0, 1); v.yaw += (Math.cos(a.t * 19) * 3) * dt;
        pose(a, c < .22 ? { abre: 1, down: v.sw > .5 * a.sw ? .5 : .15, ears: 1 } : { tira: 1, down: v.sw > .5 * a.sw ? .45 : .1, ears: 1, fold: .3, blink: .3, crouch: .2, lookYaw: .55 * s });
        if (c > .22 && !hinca) { hinca = true; const d = rnd(9, 17) * clamp(a.sw / v.sw, .8, 3) ** .8 * (.6 + .5 * rabia(a)); v.n.salud = Math.max(0, v.n.salud - d); v.herida = Math.min(100, v.herida + d * 1.4); v.devorado = a.name; crunch(a); squeak(v, 1.1); salpica(a.mouthW, 7); } if (c > .85) { c = 0; hinca = false; }
        if (v.n.salud > 30 && Math.random() < dt * .09 * (v.sw / a.sw)) { cae = true; break; } }
    } finally { a.presaB = null; a.monta = v.monta = null; if (v.presaDe === a) v.presaDe = null; v.aire = 0; }
    if (cae || !v.muerta) { v.devorado = null; if (!v.muerta) { log(`${v.name} se suelta de las fauces de ${a.name}.`); interrupt(v, marca(espanto(v, a))); } return; }
    yield* wait(.3); a.n.animo = Math.min(100, a.n.animo + 15); if (Math.random() < .25 && a.n.comida > 60) { a.state = 'Mata por matar y se marcha'; pose(a, { rear: .8, ears: 1, abre: .5 }); squeak(a, 1); return yield* wait(1.8); } yield* devora(a, v);
  }
  // arranca pedazos del cadáver: el cuerpo pierde tejido, se abre y gotea; a los pequeños se los traga enteros
  function* devora(a, m) {
    const n = m.name; if (!(yield* go(a, () => m.group.parent && !m.refugio ? m.pos : null, { run: true, stop: .4 * (a.sw + m.sw), con: m, max: 6 }))) return; if (m.comiendo && m.comiendo !== a && !m.comiendo.muerta) return; m.comiendo = a; const suyo = m.kind === a.kind; if (suyo) log(`${a.name} se come a ${n}, de su propia especie.`);
    try { let t = rnd(12, 22), c = 0, h = false; a.speed = 0; while (t > 0 && m.group.parent) { const dt = yield; t -= dt; c += dt; a.speed = 0; a.state = suyo ? `Canibalismo: se come a ${n}` : `Devora a ${n}`; const e = m.esf[2]; face(a, e.wx, e.wz, dt, 4); pose(a, c < .2 ? { down: 1, abre: 1 } : c < .6 ? { down: 1, tira: 1, crouch: .3, ears: .5, blink: .3 } : { down: .45, chew: 1, crouch: .1, lookPitch: -.1 });
        if (c > .5 && !h) { h = true; const g = m.restos?.g, k = .09 * clamp(a.sw / m.sw, .5, 3); if (g) { g.tej = Math.max(.12, g.tej - k); if (!g.roto) { g.roto = Math.max(.01, g.t); g.liq += .10; } } a.n.comida = Math.min(100, a.n.comida + 5 * m.sw / a.sw); a.w += a.S.g * .002; m.picoteo = (m.picoteo || 0) + k; salpica(a.mouthW, 5); crunch(a); if (m.sw < .42 * a.sw && m.picoteo > .55) { log(`${a.name} se traga lo que quedaba de ${n}.`); vida.retira(m); break; } } if (c > 1.15) { c = 0; h = false; } }
    } finally { m.comiendo = null; } a.state = 'Se relame la sangre'; pose(a, { sit: .6, groom: .9 }); yield* wait(2);
  }
  function* espanto(a, de) { a.state = `Huye de ${de.name || 'una hormiga gigante'}`; squeak(a, 1); pose(a, { ears: 1, fold: .3, sniff: 0 }); let b = null, bs = -9; for (let i = 0; i < 14; i++) { const c = freeSpot(a), s = dist(c, de.pos) - .3 * dist(c, a.pos); if (s > bs) { bs = s; b = c; } } yield* go(a, b, { run: true, stop: .35, max: 3.4 }); a.speed = 0; a.state = 'Tiembla de miedo'; pose(a, { crouch: 1, fold: .7, blink: .2 }); yield* wait(rnd(1, 2)); }

  // ---------- arrebatos ----------
  function* cola(a) { a.state = 'Se muerde la cola sin parar'; let t = rnd(3, 5.5), g = Math.random() < .5 ? 1 : -1, c = 0; log(`${a.name} da vueltas mordiéndose la cola.`); while (t > 0) { const dt = yield; t -= dt; c += dt; a.speed = a.S.walk * 1.1; a.yaw += g * 4.6 * dt; pose(a, { lookYaw: g * .8, abre: Math.sin(a.t * 12) > 0 ? .9 : 0, tira: Math.sin(a.t * 12) > 0 ? 0 : .7, ears: 1, crouch: .3 }); if (c > 1) { c = 0; a.n.salud = Math.max(12, a.n.salud - 1.5); a.herida = Math.min(100, a.herida + 5); salpica(a.mouthW, 3); squeak(a, .7); } } a.speed = 0; }
  function* embiste(a) { const q = Math.abs(a.pos.x) / 16.8 > Math.abs(a.pos.z) / 11.2, s = q ? { x: Math.sign(a.pos.x || 1) * 16.1, z: a.pos.z } : { x: a.pos.x, z: Math.sign(a.pos.z || 1) * 10.5 }; a.state = 'Carga contra la pared'; pose(a, { ears: 1, abre: .4 }); yield* go(a, s, { run: true, stop: .75 * a.sw, max: 4 }); log(`${a.name} se golpea contra la pared.`);
    for (let k = 0; k < 4; k++) { let t = .75; while (t > 0) { const dt = yield; t -= dt; a.state = 'Se golpea contra la pared'; face(a, q ? s.x * 2 : a.pos.x, q ? a.pos.z : s.z * 2, dt, 6); a.speed = t > .42 ? -.7 * a.S.walk : a.S.run * .55; pose(a, t > .42 ? { crouch: .5, ears: 1 } : { crouch: .2, down: .2, ears: 1, fold: .6, blink: .8 }); } a.speed = 0; a.n.salud = Math.max(12, a.n.salud - 1.2); squeak(a, .6); } }
  function* tiembla(a) { a.state = 'Sufre convulsiones'; a.speed = 0; let t = rnd(2.5, 4.5); squeak(a, 1); while (t > 0) { const dt = yield; t -= dt; const s = Math.sin(a.t * 41), u = Math.sin(a.t * 6); a.yaw += s * 2.2 * dt; pose(a, { crouch: .7 + .3 * s, lookYaw: .5 * Math.sin(a.t * 33), lookPitch: .35 * s, abre: .5 + .5 * u, ears: s, fold: 1, blink: .5 + .5 * u }); } a.n.animo = Math.max(0, a.n.animo - 5); }
  function* ruge(a) { a.state = 'Se alza y chilla enloquecid' + o_a(a); a.speed = 0; let t = 2.4, g = 0; squeak(a, 1.3); while (t > 0) { const dt = yield; t -= dt; g -= dt; if (g < 0) { g = .5; squeak(a, 1.1); } pose(a, { rear: 1, abre: .7 + .3 * Math.sin(a.t * 17), ears: 1, lookYaw: .5 * Math.sin(a.t * 5), groom: .3 }); } for (const b of list()) if (b !== a && libre(b) && !b.act?.es && b.sw < .8 * a.sw && dist(a.pos, b.pos) < 3 + 2 * a.sw) interrupt(b, marca(espanto(b, a))); }

  function opciones(a, C) {
    const r = rabia(a); if (r < .05 || a.bio < .7 || a.monta || a.gest > .8) return; const hambre = 1 - a.n.comida / 100;
    if (!(a.sed > a.t)) { const v = list().filter(b => b !== a && libre(b) && b.sw < .7 * a.sw && !b.pareja && dist(a.pos, b.pos) < 7 + 9 * r).sort((x, y) => dist(a.pos, x.pos) - dist(a.pos, y.pos))[0]; if (v) C.push([rnd(18, 62) * r + 40 * hambre * r, () => marca(caza(a, v))]); }
    const m = vida.muertos.find(m => !m.refugio && m.esf && m.horas < 40 && (m.picoteo || 0) < .8 && !m.comiendo && dist(m.pos, a.pos) < 9); if (m) C.push([rnd(12, 48) * r + 50 * hambre * r, () => marca(devora(a, m))]);
    if (!(a.loco > a.t)) C.push([rnd(8, 62) * r, () => { a.loco = a.t + rnd(16, 40); return marca([cola, embiste, tiembla, ruge][Math.random() * 4 | 0](a)); }]);
  }

  // ---------- frente a una hormiga gigante ----------
  function* contra(a, h) { a.retoH = a.t + rnd(12, 30); for (let k = 0; k < 6 && !h.muerta && a.n.salud > 25; k++) { a.state = 'Se enfrenta a la hormiga gigante'; pose(a, { ears: 1, crouch: .3, abre: .5 }); if (!(yield* go(a, () => h.muerta ? null : h.pos, { run: true, stop: a.S.reach * .8 + .3 * h.L, max: 3 }))) return; let t = .5, b = false; while (t > 0) { const dt = yield; t -= dt; a.speed = 0; face(a, h.pos.x, h.pos.z, dt, 9); pose(a, t > .3 ? { down: .6, abre: 1, ears: 1 } : { down: .7, tira: 1, ears: 1, blink: .3 }); if (t < .3 && !b) { b = true; if (dist(a.pos, h.pos) < a.S.reach * 1.5 + .5 * h.L) { crunch(a); horm.hiere(h, rnd(12, 24) * a.sw / h.L ** .6, a.name); } } } } if (h.muerta) { a.state = 'Se come a la hormiga gigante'; a.n.comida = Math.min(100, a.n.comida + 18 * h.L); pose(a, { down: .7, chew: 1 }); yield* wait(4); } }
  function alarma(a) {
    if (a.free || a.cria || a.presaDe || a.monta || a.act?.es || (a.sustoH || 0) > a.t) return null; let h = null, bd = 9; for (const q of horm.lista) if (q.est === 'fiera') { const d = dist(q.pos, a.pos) - .4 * q.L; if (d < bd) { bd = d; h = q; } } if (!h || bd > 1.1 + .5 * a.sw || h.L < .28 * a.sw) return null;
    a.sustoH = a.t + 1; if (a.asleep && bd > .6 * a.sw) return null; if (a.bio > .7 && a.n.salud > 40 && !(a.retoH > a.t) && (a.sw > 1.5 * h.L || rabia(a) > .4)) return marca(contra(a, h)); return marca(espanto(a, { pos: h.pos }));
  }
  return { contra, rabia, opciones, alarma, caza, devora, arrebatos: { cola, embiste, tiembla, ruge } };
}
