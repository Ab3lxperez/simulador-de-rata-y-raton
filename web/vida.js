// Vida en sociedad: hacinamiento, jerarquía y peleas, peso, vejez y muerte.
import { nombre, nombrados } from './familia.js';
import { fase } from './restos.js';
import { rabia } from './bestias.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const AFORO = 14;                                               // individuos por especie que conviven sin agobio
const CAUSA = { hambre: 'de hambre', sed: 'de sed', pelea: 'por las heridas de una pelea', vejez: 'de vieja edad', obesidad: 'por la obesidad', hormigas: 'atacad@ por las hormigas', garras: 'despedazad@ por ', veneno: 'por el veneno de la escolopendra' };

export function crearVida(X) {
  const { A, list, scene, go, pose, wait, face, interrupt, squeak, log, spawn, crecer, refrescar, store, freeSpot, crumb, foods, Fis, crias, adulto, nido, restos, carrona, alMorir } = X, muertos = [], cronica = { rata: [], raton: [] }, espera = { rata: 0, raton: 0 };
  const o_a = a => a.sex === 'h' ? 'a' : 'o', grupo = k => list().filter(a => a.kind === k), agobio = k => clamp((grupo(k).length - AFORO) / 14, 0, 1);
  const anota = (k, s) => { cronica[k].unshift(s); cronica[k].length = Math.min(cronica[k].length, 6); visto.set(s, performance.now()); log(s); };
  // los avisos que nombran a alguien que ya no está se leen unos segundos y desaparecen de la ficha
  const visto = new Map(), AVISO = 15000;
  function olvida(k) { const V = new Set(list().map(a => a.name)), t = performance.now(), L = cronica[k].filter(s => t - (visto.get(s) ?? -AVISO) < AVISO || !/ ha muerto |^Ya no queda/.test(s) && nombrados(s).every(n => V.has(n))); if (L.length < cronica[k].length) cronica[k].splice(0, 9, ...L); if (visto.size > 40) for (const [s, q] of visto) if (t - q > AVISO) visto.delete(s); return cronica[k]; }
  const nace = (a, d) => { a.rango = d.rango ?? rnd(.3, .7); a.agres = d.agres ?? rnd(.4, 1.3) * (a.sex === 'm' ? 1.15 : .85); a.dias = d.dias ?? (d.madre ? 0 : rnd(0, 4)); a.dura = d.dura ?? rnd(18, 28); a.forastero = !!d.forastero; a.nodriza = d.nodriza; a.herida = d.herida || 0; a.victorias = d.victorias || 0; a.obeso = a.flaco = a.vejez = 0; a.vel = 1; a.rina = rnd(10, 40) + a.t; };
  const guarda = a => ({ rango: a.rango, agres: a.agres, dias: a.dias, dura: a.dura, forastero: a.forastero, nodriza: a.nodriza, herida: a.herida, victorias: a.victorias, ...(a.menteMeta ? { mente: +(a.mente || 0).toFixed(3), menteMeta: +a.menteMeta.toFixed(3) } : {}), ...(a.dosis ? { gh: +a.gh.toFixed(3), ghMeta: +a.ghMeta.toFixed(3), ghV: a.ghV, madurar: a.madurar, madV: a.madV, dosis: a.dosis } : {}) });

  // ---------- cuerpo y salud ----------
  function cuerpo(a, h, hc = h) {
    const n = a.n, r = a.w / a.S.g; a.fat = clamp(r > 1 ? (r - 1) * 1.55 : (r - 1) * 2.4, -1, 2.3) * (nido(a) ? .4 : 1) + a.gest * 1.15; a.obeso = clamp((r - 1.35) / .9, 0, 1); a.flaco = nido(a) ? 0 : clamp((.86 - r) / .28, 0, 1);
    if (adulto(a)) a.dias += hc / 24 * (1 + a.obeso + .5 * a.flaco + .35 * (a.gh - 1)); a.vejez = clamp((a.dias / a.dura - .72) / .28, 0, 1); a.vel = (1 - .48 * a.obeso) * (1 - .40 * a.flaco) * (1 - .35 * a.vejez) * (a.herida > 40 ? .8 : 1); if (Math.abs((a.gob || 0) - a.obeso) > .05) { a.gob = a.obeso; crecer(a); }
    const tope = 100 - 35 * a.obeso - 45 * a.flaco - 30 * a.vejez; if (n.salud > tope) n.salud = Math.max(tope, n.salud - 4 * h); a.herida = Math.max(0, a.herida - 2.2 * h); a.picado = Math.max(0, (a.picado || 0) - 60 * h); if (a.golpe && (a.golpe.h -= h) < 0) a.golpe = null; const g = agobio(a.kind); if (g && !nido(a)) n.animo = Math.max(0, n.animo - 1.8 * g * h); a.U.uHerida.value += (clamp(a.herida / 55, 0, 1) - a.U.uHerida.value) * .1; a.U.uCana.value = a.vejez; a.U.uLen.value = a.S.fur * a.s * (a.alto ? 1 : .62) * a.fur * (1 + .35 * (1 - clamp(a.bio / .8, 0, 1))) * (1 - .38 * a.flaco) * (a.finura || 1);
    if (nido(a) && !A[a.nodriza || a.madre]) { const t = grupo(a.kind).filter(f => f.sex === 'h' && adulto(f) && f.n.salud > 25 && f !== a).sort((x, y) => crias(y).length - crias(x).length)[0]; if (t) { a.nodriza = t.id; if (!(a.aviso)) anota(a.kind, `${t.name} se hace cargo de ${a.name}.`); a.aviso = 1; } }
  }
  const aspecto = a => [a.obeso > .55 ? 'obes' + o_a(a) : a.obeso > .02 || a.w / a.S.g > 1.25 ? 'con sobrepeso' : a.flaco > .6 ? 'en los huesos' : a.flaco > .05 ? 'delgad' + o_a(a) : '', a.vejez > .15 ? 'ancian' + o_a(a) : '', a.herida > 12 ? 'herid' + o_a(a) : ''].filter(Boolean).join(', ');

  // ---------- muerte ----------
  function morir(a, causa, callada) {
    interrupt(a, null); if (a.pareja) { a.pareja.pareja = null; a.pareja = null; } if (Fis.zona(a.pos.x, a.pos.z) === 'rueda') a.pos.z += 1.3; delete A[a.id]; Object.assign(a, { muerta: true, free: true, asleep: true, speed: 0, casa: null, horas: 0, mord: 0, cria: false, roll: 0, lado: Math.random() < .5 ? 1 : -1, zona: '' }); a.refugio = !!Fis.zona(a.pos.x, a.pos.z); pose(a, { blink: 1, sniff: 0, fold: .5 }); muertos.push(a); 
    if (callada) return; const h = a.golpe?.de; anota(a.kind, `${a.name} ha muerto ${causa === 'pelea' && h ? `por las heridas de su pelea con ${h}` : causa === 'vejez' ? (a.sex === 'h' ? 'de vieja' : 'de viejo') : CAUSA[causa].replace('@', o_a(a))}${causa === 'garras' ? a.devorado : ''}.`); alMorir(a); if (!grupo(a.kind).length) anota(a.kind, a.kind === 'rata' ? 'Ya no queda ninguna rata.' : 'Ya no queda ningún ratón.'); refrescar(); store();
  }
  function retira(a) { const i = muertos.indexOf(a); if (i >= 0) muertos.splice(i, 1); scene.remove(a.group); restos.quita(a); if (a.carne) { a.carne.gone = true; a.carne = null; } X.alIrse(a); a.libera(); }
  function revisa() { for (const a of list()) { const n = a.n; if (n.salud <= 0) morir(a, a.devorado ? 'garras' : a.veneno > 0 ? 'veneno' : a.picado > 0 ? 'hormigas' : a.golpe ? 'pelea' : n.agua < 8 ? 'sed' : 'hambre'); else if (a.dias > a.dura && (!Fis.zona(a.pos.x, a.pos.z) && !a.free || a.dias > a.dura + 1) && !a.gest && !crias(a).length) morir(a, a.obeso > .5 ? 'obesidad' : 'vejez'); } }
  function cadaveres(dt, h) { for (const a of [...muertos]) { if (!a.esf) continue; if (a.refugio) { a.horas += h; if (a.horas > 5) { if (!a.hunde) anota(a.kind, `La familia entierra a ${a.name} bajo el serrín del refugio.`); a.hunde = (a.hunde || 0) + dt * .10 * a.sw; if (a.hunde > .95 * a.sw) retira(a); } continue; }
    const f0 = fase(a); if (!a.carne && a.horas > 2 && a.horas < 60) a.carne = carrona(a); if (a.carne && a.horas > 66) { a.carne.gone = true; a.carne = null; } if (restos.paso(a, h, dt, X.reloj())) { log(`De ${a.name} ya no queda nada: ha vuelto al suelo.`); retira(a); } else if (f0 !== fase(a)) log(`${a.name}: ${fase(a)}.`); } }

  // ---------- población ----------
  function forastero(k, sex, joven) { const u = [...list().map(a => a.name), ...X.ausentes()], al = () => ['AA', 'Aa', 'Aa', 'aa'][Math.random() * 4 | 0], cc = ['CC', 'Cc', 'Cc', 'cc'][Math.random() * 4 | 0], c = joven?.sitio || freeSpot({ S: { r: .5 } }), a = spawn({ kind: k, sex, name: nombre(sex, u), bio: joven ? .34 : 1, edad: joven ? 20 : Math.round(rnd(60, 110)), genes: { a: al(), c: cc, tono: rnd(.75, 1.2), calor: rnd(.1, .9) }, forastero: true, x: c.x, z: c.z, yaw: rnd(0, 6) }); a.n.salud = 100; refrescar(); return a; }
  function llegadas(h) { for (const k of ['rata', 'raton']) { if ((espera[k] += h) < 30) continue; espera[k] = 0; const G = grupo(k); if (!G.length) continue; const s = G.find(a => a.bio > .8 && a.vejez < .5 && !G.some(b => b.sex !== a.sex && b.bio > .3 && b.vejez < .6 && !X.parientes(a, b))); if (s) { const f = forastero(k, s.sex === 'h' ? 'm' : 'h'); anota(k, `Llega ${f.name}, ${k === 'rata' ? 'una rata' : f.sex === 'h' ? 'una ratona' : 'un ratón'} de fuera.`); } } }
  function pareja(k) { if (grupo(k).length) return; const peligro = X.peligros(), P = Array.from({ length: 24 }, () => freeSpot({ S: { r: .7 } })).map(c => [c, Math.min(9, ...peligro.map(p => dist(c, p)))]).sort((x, y) => y[1] - x[1])[0][0];      // el rincón más lejos de escolopendras y hormigas
    const o = P.x > 0 ? -.5 : .5, a = forastero(k, 'h', { sitio: P }), b = forastero(k, 'm', { sitio: { x: P.x + o, z: P.z } }); for (const q of [a, b]) q.n.comida = q.n.agua = 90; espera[k] = 0; anota(k, `Llegan ${a.name} y ${b.name}, todavía pequeños. Cuando crezcan podrán criar.`); store(); }

  // ---------- peleas ----------
  const vale = b => b && !b.muerta && !b.free && !b.asleep && A[b.id] === b;
  const fuerza = a => a.sw ** 1.5 * (.4 + .6 * a.n.salud / 100) * (.7 + .6 * a.rango) * (1 - .25 * a.obeso - .4 * a.flaco - .3 * a.vejez) * (a.sex === 'm' ? 1.1 : 1) * rnd(.85, 1.15);
  function opciones(a, C) { if (a.monta) return;
    const cad = muertos.find(m => dist(m.pos, a.pos) < 4 && !(a.velo ||= new Set()).has(m.id)); if (cad) C.push([rnd(12, 46), () => velar(a, cad)]);
    if (a.mente > .5) return;                            // los listos no se pelean: hablan
    if (a.bio < .7 || a.rina > a.t || a.n.salud < 14 || a.gest > .6 || a.pareja) return; const g = agobio(a.kind), G = grupo(a.kind).filter(b => b !== a && vale(b) && b.bio > .7 && !b.pareja && b.n.salud > 4 && !b.enRina && !(a.teme?.id === b.id && a.teme.t > a.t) && dist(a.pos, b.pos) < 3.2); if (!G.length) return;
    const hambre = clamp((62 - a.n.comida) / 50, 0, 1), F = foods.find(f => f.by && f.by !== a && G.includes(f.by)); if (F && hambre) C.push([26 * a.agres + 58 * hambre + 22 * g + rnd(0, 14), () => pelea(a, F.by, 'comida')]);
    const m = a.sex === 'm' && G.find(b => b.sex === 'm'); if (m) { const f = grupo(a.kind).some(f => f.sex === 'h' && adulto(f) && !f.gest && f.celo <= 0 && !X.parientes(a, f)); C.push([(f ? rnd(8, 52) : rnd(0, 34)) * a.agres + 16 * g, () => pelea(a, m, f ? 'hembra' : 'mando')]); }
    if (rabia(a) > .1) { const b = G[Math.random() * G.length | 0]; C.push([rnd(0, 60) * rabia(a), () => pelea(a, b, 'rabia')]); }
    if (g) { const b = G[Math.random() * G.length | 0]; C.push([rnd(0, 34 + 44 * g) * a.agres, () => pelea(a, b, 'sitio')]); }
  }
  function danar(v, d, de) { de.clava = .6; v.encoge = .45; v.n.salud = Math.max(0, v.n.salud - d); v.herida = Math.min(100, v.herida + d * 4); v.golpe = { h: 14, de: de.name }; v.n.animo = Math.max(0, v.n.animo - d * .6); squeak(v, .9); for (let i = 0; i < 5; i++) crumb(v.mouthW.clone().lerp(v.pos, .45).setY(v.pos.y + .5 * v.sw), v.genes.c === 'cc' ? 0xd8d0c4 : v.genes.a === 'aa' ? 0x2a2624 : 0x6d5a45); }
  function* pelea(a, b, motivo) {
    const g = agobio(a.kind), P = { fase: 'amenaza', fin: false }; a.state = `Se encara con ${b.name}`; pose(a, { ears: 1, crouch: .15 }); a.rina = a.t + rnd(28, 70) / (1 + 1.4 * g + 1.5 * rabia(a)); if (!(yield* go(a, () => vale(b) && !b.enRina ? b.pos : null, { run: true, stop: .3, con: b, max: 4 })) || !vale(b) || b.enRina) return;
    let l = null, w = null, d = 0; const n = b.name; a.enRina = b.enRina = P; b.rina = b.t + rnd(28, 60) / (1 + 1.4 * g);
    try {
      interrupt(b, aguanta(b, a, P)); squeak(a, 1); let t = rnd(1.2, 2.2); a.speed = 0; while (t > 0 && vale(b)) { const dt = yield; t -= dt; a.state = `Amenaza a ${n}`; face(a, b.pos.x, b.pos.z, dt); pose(a, { rear: .85, ears: 1, chew: .4, lookPitch: .2 }); }
      const p = (() => { const x = fuerza(a), y = fuerza(b); return x / (x + y); })(); if (!vale(b)) return;
      if (Math.random() < clamp(Math.abs(p - .5) * 3 + .18 - .25 * g - (motivo === 'comida' ? .15 : 0), .05, .8) * (1 - Math.max(rabia(a), rabia(b)))) { l = p < .5 ? a : b; }
      else { P.fase = 'lucha'; anota(a.kind, `¡${a.name} y ${n} se pelean ${{ comida: 'por la comida', hembra: 'por una hembra', mando: 'por ver quién manda', sitio: 'por falta de espacio', rabia: 'en un ataque de rabia' }[motivo]}!`); const D = new Map([[a, 0], [b, 0]]);
        for (let k = 2 + Math.round(rnd(0, 2) + g + 5 * Math.max(rabia(a), rabia(b))); k > 0 && vale(b); k--) { t = rnd(.8, 1.4); while (t > 0 && vale(b)) { const dt = yield; t -= dt; a.state = `Pelea con ${n}`; lucha(a, b, dt, 0); } const v = Math.random() < p ? b : a, u = v === a ? b : a, q = rnd(3, 7.5) * (.8 + .5 * g) * clamp((u.sw / v.sw) ** 1.5, .5, 2); if (!vale(b)) break; danar(v, q, u); D.set(v, D.get(v) + q / v.n.salud); if (v.n.salud < (rabia(u) > .3 ? 1 : 22)) break; }
        l = D.get(a) > D.get(b) ? a : b; d = 1; }
      w = l === a ? b : a;
    } finally { P.fin = true; a.enRina = b.enRina = null; a.speed = 0; }
    if (!w || a.muerta || b.muerta) return; w.rango = clamp(w.rango + .07, 0, 1); l.rango = clamp(l.rango - .07, 0, 1); if (d) w.victorias++; l.stress = 1; l.n.animo = Math.max(0, l.n.animo - 6); w.n.animo = Math.min(100, w.n.animo + 4); l.teme = { id: w.id, t: l.t + 60 };
    if (l === a) { if (vale(b)) interrupt(b, gana(b, a)); yield* huye(a, b); } else { if (vale(b)) interrupt(b, huye(b, a)); yield* gana(a, b); }
  }
  // de pie, a zarpazos, con embestidas alternas y girando uno alrededor del otro
  function lucha(a, b, dt, f) { const s = Math.sin(a.t * 8 + f), c = Math.sin(a.t * 2.3 + f); face(a, b.pos.x, b.pos.z, dt, 9); a.speed = a.S.walk * (.25 + .85 * s); const k = .35 * a.sw * dt * (f ? -1 : 1) * (.6 + .4 * c); a.pos.x += Math.cos(a.yaw) * k; a.pos.z -= Math.sin(a.yaw) * k; pose(a, { rear: clamp(.62 + .35 * c, 0, 1), groom: clamp(.35 - .3 * c, 0, .6), chew: s > .3 ? 1 : 0, ears: 1, fold: .5, lookPitch: -.3 * s, lookYaw: .35 * c });
    if (a.clava > 0) { a.clava -= dt; a.speed = a.clava > .42 ? a.S.walk * 1.6 : -.35 * a.S.walk; pose(a, a.clava > .42 ? { rear: .35, abre: 1, ears: 1, fold: .6 } : { rear: .25, tira: 1, ears: 1, fold: .8, blink: .3 }); }      // se lanza, muerde y sacude
    else if (a.encoge > 0) { a.encoge -= dt; a.speed = -.8 * a.S.walk; pose(a, { rear: .3, crouch: .5, fold: 1, blink: .8, abre: .6, lookPitch: .3 }); } }
  function* aguanta(b, a, P) { let t = 0; while (!P.fin && t < 14 && vale(a)) { const dt = yield; t += dt; if (P.fase === 'lucha') { b.state = `Pelea con ${a.name}`; lucha(b, a, dt, Math.PI); } else { b.state = `Se defiende de ${a.name}`; b.speed = 0; face(b, a.pos.x, a.pos.z, dt); pose(b, { rear: .7, ears: 1, crouch: .2 }); } } b.speed = 0; }
  function* huye(l, w) { l.state = `Huye de ${w.name}`; pose(l, { ears: 1, crouch: .2, fold: .4, sniff: 0 }); squeak(l, .8); let b = null, bs = -9; for (let i = 0; i < 12; i++) { const c = freeSpot(l), s = dist(c, w.pos) - .25 * dist(c, l.pos); if (s > bs) { bs = s; b = c; } } yield* go(l, b, { run: true, stop: .35, max: 3.6 }); l.speed = 0; l.state = l.herida > 10 ? 'Se lame las heridas' : 'Se esconde'; pose(l, l.herida > 10 ? { groom: .8, sit: .7, fold: .6 } : { crouch: 1, fold: .8 }); yield* wait(rnd(2, 4)); }
  function* gana(w, l) { w.state = `Persigue a ${l.name}`; pose(w, { ears: 1 }); yield* go(w, () => l.muerta || l.free ? null : l.pos, { run: true, stop: .5, con: l, max: 1.3 }); w.speed = 0; w.state = `Se ha impuesto a ${l.name}`; pose(w, { rear: .5, ears: .8, sniff: .6 }); yield* wait(1.6); }
  function* velar(a, m) { a.velo.add(m.id); a.state = `Se acerca a ${m.name}`; pose(a, { sniff: 1 }); if (!(yield* go(a, () => m.group.parent && !m.hunde ? m.pos : null, { stop: .4, con: m, max: 7 }))) return; a.state = `Olfatea a ${m.name}, que ya no se mueve`; let t = rnd(2.5, 4.5); while (t > 0) { const dt = yield; t -= dt; face(a, m.pos.x, m.pos.z, dt); pose(a, { sniff: 1, down: .5, ears: -.2, fold: .3 }); } if (m.kind === a.kind) a.n.animo = Math.max(0, a.n.animo - 7); }
  const restaura = d => { for (const m of d || []) { const a = spawn({ ...m, id: 'm' + Math.random(), edad: 90 }); a.w = m.w || a.w; cuerpo(a, 0); a.fat0 = m.fat; morir(a, '', true); Object.assign(a, { horas: m.horas, lado: m.lado, roll: 1 }); } }, difuntos = () => muertos.filter(a => !a.refugio).map(a => ({ kind: a.kind, sex: a.sex, name: a.name, genes: a.genes, bio: a.bio, gh: a.gh, w: a.w, fat: a.fat0 ?? a.fat, x: a.pos.x, z: a.pos.z, yaw: a.yaw, horas: +a.horas.toFixed(1), lado: a.lado }));
  return { retira, olvida, restaura, difuntos, muertos, cronica, agobio, grupo, nace, guarda, cuerpo, aspecto, revisa, cadaveres, llegadas, pareja, opciones, pelea, morir, danar };
}
