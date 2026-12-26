// La fuga: cada mundo esconde puntos débiles al azar en las paredes y en el suelo. Nadie los conoce, ni el código los enseña:
// los listos tienen que golpear, escuchar, comparar notas, equivocarse y excavar cuando nadie mira.
import * as THREE from 'three';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.random() * L.length | 0], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), r2 = x => +x.toFixed(2);
const PASO = 1.35, NOCHE = c => c > 20.5 || c < 6.5;

export function crearFuga(X) {
  const { A, list, go, pose, wait, face, interrupt, log, Fis, W, HALF, scene, mentes, drop, FOODS, foto, saca, repon, refrescar, store, cam, orbit, freeSpot, vida } = X;
  // ---------- los sitios: uno cada PASO por todo el perímetro ----------
  const S = []; for (const [n, lx, lz, nx, nz] of [[HALF.x, 1, 0, 0, 1], [HALF.z, 0, 1, -1, 0], [HALF.x, -1, 0, 0, -1], [HALF.z, 0, -1, 1, 0]]) { const m = Math.floor((n * 2 - 1.6) / PASO); for (let i = 0; i <= m; i++) { const u = (i - m / 2) * PASO; S.push({ x: lx * u - nx * HALF.x, z: lz * u - nz * HALF.z, nx, nz }); } }
  S.forEach((s, i) => { s.i = i; s.libre = W.obstacles.every(o => dist(o, { x: s.x + s.nx * .8, z: s.z + s.nz * .8 }) > o.r + .75) && !Fis.zona(s.x + s.nx * .8, s.z + s.nz * .8) && ![1.3, 2.2].some(d => Fis.zona(s.x + s.nx * d, s.z + s.nz * d)); });
  const N = S.length, vec = i => (i + N) % N;
  let D, K, obra, fuera, parches, veces, enfado = 0, T = 0, ultimaMirada = -99;
  // dureza de tablas (0) y de suelo (1): casi todo es infranqueable, salvo unos pocos puntos flojos; cerca de ellos suena distinto
  function mundo() { const D = [0, 1].map(() => { const d = S.map(() => rnd(.80, 1)), n = 2 + (Math.random() * 2 | 0); for (let k = 0; k < n; k++) { let c; do c = Math.random() * N | 0; while (!S[c].libre); const h = rnd(.62, .85); for (let j = -3; j <= 3; j++) d[vec(c + j)] -= h * Math.exp(-j * j / 2.2); } return d.map(x => clamp(x, .08, 1)); }); return D; }
  function nuevo() { D = mundo(); K = [0, 1].map(() => S.map(() => [0, 0])); obra = null; fuera = []; parches = []; veces = 0; }
  nuevo();
  const nota = (m, i) => { const k = K[m][i]; return k[0] ? k[1] / k[0] : null; };
  // lo que creen: su propia medida y, si falta, lo que sugieren los sitios vecinos
  function cree(m, i) { let s = .82 * .5, w = .5; for (let j = -2; j <= 2; j++) { const k = K[m][vec(i + j)]; if (k[0]) { const p = j ? .55 / (j * j) : 3 * k[0]; s += p * k[1] / k[0]; w += p; } } return s / w; }
  const sitio = (i, d) => ({ x: S[i].x + S[i].nx * d, z: S[i].z + S[i].nz * d }), ojo = new THREE.Vector3(), haz = new THREE.Vector3();
  // ¿está mirando la persona hacia aquí y de cerca?
  function vigilado(p) { ojo.set(p.x, .3, p.z).sub(cam.position); const d = ojo.length(); if (d > 11) return false; cam.getWorldDirection(haz); return ojo.dot(haz) / d > .80; }
  const vale = a => a && A[a.id] === a && !a.muerta && a.mente > .5 && a.bio > .8 && !a.free && !a.cria && !a.monta && !a.presaDe && a.sw < 1.25 && a.n.salud > 40, criando = a => list().some(b => b.cria && (b.madre === a.id || b.nodriza === a.id)), equipo = () => list().filter(vale);

  // ---------- aspecto: agujero roído, boca de túnel, montón de serrín que lo tapa y parche ----------
  function lienzo(m) {
    const c = document.createElement('canvas'), n = 512; c.width = c.height = n; const g = c.getContext('2d'), borde = (R, f) => { g.beginPath(); for (let i = 0; i < 220; i++) { const a = i / 220 * 6.2832, r = R * (1 + f * (Math.sin(a * 3 + 1) * .5 + Math.sin(a * 7 + 2) * .3 + Math.sin(a * 17) * .12 + rnd(-.12, .12))); g.lineTo(n / 2 + Math.cos(a) * r * (m ? 1 : .82), n / 2 + Math.sin(a) * r); } g.closePath(); };
    if (m) { const q = g.createRadialGradient(n / 2, n / 2, n * .22, n / 2, n / 2, n * .48); q.addColorStop(0, 'rgba(38,22,10,1)'); q.addColorStop(.55, 'rgba(92,58,26,.75)'); q.addColorStop(1, 'rgba(120,80,40,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); borde(n * .30, .10); g.fillStyle = '#070402'; g.filter = 'blur(7px)'; g.fill(); }
    else { borde(n * .43, .16); g.fillStyle = '#8b6a45'; g.fill(); g.save(); g.clip(); for (let i = 0; i < 700; i++) { const a = rnd(0, 6.283), r = n * rnd(.33, .46); g.strokeStyle = pick(['#b08d62aa', '#6f4c2caa', '#4a2f18aa', '#c4a377aa']); g.lineWidth = rnd(1, 3.5); g.beginPath(); g.moveTo(n / 2 + Math.cos(a) * r * .82, n / 2 + Math.sin(a) * r); g.lineTo(n / 2 + Math.cos(a + rnd(-.05, .05)) * r * .70, n / 2 + Math.sin(a) * r * .86); g.stroke(); } g.restore(); borde(n * .405, .16); g.fillStyle = '#2c1a0e'; g.filter = 'blur(2px)'; g.fill(); borde(n * .385, .16); g.filter = 'blur(6px)'; g.fillStyle = '#080503'; g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const mats = [null, null], mat = m => mats[m] ||= new THREE.MeshStandardMaterial({ map: lienzo(m), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, envMapIntensity: .3 }), plano = new THREE.PlaneGeometry(1, 1), tablon = new THREE.BoxGeometry(.27, 1.3, .05).rotateZ(Math.PI / 2);
  function monta() { if (!obra || obra.g) return; const s = S[obra.i], g = obra.g = new THREE.Group(), h = obra.h = new THREE.Mesh(plano, mat(obra.m)); h.receiveShadow = true; h.renderOrder = 2; const yaw = Math.atan2(s.nx, s.nz); g.rotation.y = yaw; if (obra.m) { const p = sitio(obra.i, .95); g.position.set(p.x, Fis.suelo(p.x, p.z) + .035, p.z); h.rotation.x = -Math.PI / 2; } else { g.position.set(s.x + s.nx * .015, .40, s.z + s.nz * .015); }
    const t = obra.tapa = mentes.monton(obra.m ? 1.35 : 1.2); if (obra.m) t.scale.set(1.5, .8, .8); else { t.scale.set(1.15, 5.2, .7); t.position.set(0, -.42, .12); } t.rotation.y = Math.PI / 2; g.add(h, t); scene.add(g); aspecto(); }
  function aspecto() { if (!obra?.g) return; const k = clamp(.25 + obra.p * .9, 0, 1) * (obra.m ? 1.5 : 1.12); obra.h.scale.set(k, k * (obra.m ? 1 : .92), 1); obra.h.visible = obra.p > .02 && !obra.tapada; obra.tapa.visible = obra.p > .06 && obra.tapada; }
  function desmonta() { if (obra?.g) scene.remove(obra.g); obra = null; }
  function parche(m, i) { const s = S[i], g = new THREE.Group(), wm = mentes.leno({ color: 0xcdb594 }, .055, .28); for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(tablon, wm); o.rotation.z = [.04, -.07, .10][k]; o.position.y = .17 + k * .27; o.castShadow = o.receiveShadow = true; g.add(o); } if (m) { const p = sitio(i, .95); g.position.set(p.x, Fis.suelo(p.x, p.z) + .05, p.z); g.rotation.set(-Math.PI / 2, 0, Math.atan2(s.nx, s.nz), 'YXZ'); g.rotation.set(-Math.PI / 2, Math.atan2(s.nx, s.nz), 0, 'YXZ'); g.children.forEach((o, k) => o.position.y = (k - 1) * .3); } else { g.position.set(s.x + s.nx * .04, .02, s.z + s.nz * .04); g.rotation.y = Math.atan2(s.nx, s.nz); } scene.add(g); D[m][i] = 1; for (const j of [-1, 1]) D[m][vec(i + j)] = Math.max(.85, D[m][vec(i + j)]); }

  // ---------- investigar ----------
  function elige(a) { let b = null, bd = 1e9; for (const s of S) { if (!s.libre) continue; for (const m of [0, 1]) { const n = K[m][s.i][0]; if (n > 3) continue; const v = cree(m, s.i) - .16 / Math.sqrt(n + .6) + dist(a.pos, s) * .008 + rnd(0, .14); if (v < bd) { bd = v; b = [m, s.i]; } } } return b; }
  const PISTA = ['Aquí suena a hueco. Interesante.', 'Corre un hilo de aire.', 'Esta parte está más blanda.'], NADA = ['Maciza. Siguiente.', 'Nada. Lo apunto y sigo.', 'Demasiado dura.'];
  function* investiga(a) {
    const e = elige(a); if (!e) return; const [m, i] = e, s = S[i]; a.state = 'Da un paseo junto a la pared'; pose(a, { sniff: .7 }); if (!(yield* go(a, sitio(i, a.S.reach + .12), { stop: .22, max: 11 })) && dist(a.pos, s) > a.S.reach + 1.2) return; let t = rnd(2.2, 3.4); a.state = m ? 'Olfatea el rincón' : 'Olfatea la pared';
    while (t > 0) { const dt = yield; t -= dt; a.speed = 0; face(a, s.x, s.z, dt, 5); pose(a, m ? { down: .9, groom: .5 + .4 * Math.sin(a.t * 11), sniff: .4 } : { rear: .45, groom: .35 * Math.max(0, Math.sin(a.t * 12)), ears: .7, sniff: .5, lookYaw: .25 * Math.sin(a.t * 1.3) }); }
    const k = K[m][i], med = clamp(D[m][i] + rnd(-.16, .16), 0, 1.1); k[0]++; k[1] += med; if (Math.random() < .4) mentes.di(a, pick(med < .5 ? PISTA : NADA)); if (!obra) decide(a);
  }
  // cuando las notas de todos apuntan a un mismo sitio, empieza la obra
  function decide(a) { let b = null, bv = .47; for (const s of S) if (s.libre) for (const m of [0, 1]) if (K[m][s.i][0] > 1) { const v = nota(m, s.i); if (v < bv) { bv = v; b = [m, s.i]; } } if (b) { obra = { m: b[0], i: b[1], p: 0, tapada: true, t: 0 }; monta(); mentes.di(a, pick(['Ya sé por dónde. No digáis nada.', 'Tengo un plan. No puedo contártelo.', 'Aquí. Esta noche.'])); } }

  // ---------- cavar a escondidas ----------
  function* cava(a) {
    const o = obra, p = sitio(o.i, o.m ? .95 + a.S.reach * .8 : a.S.reach + .08), s = S[o.i], q = o.m ? sitio(o.i, .95) : s; a.obra = o; a.state = 'Da un paseo'; pose(a, { sniff: .5 }); if (!(yield* go(a, p, { stop: .28, max: 12 })) && dist(a.pos, p) > 1.1) return; let t = rnd(9, 15), dis = 0;
    try { while (t > 0 && obra === o && o.p < 1) { const dt = yield; t -= dt; a.speed = 0; if (vigilado(q)) dis = rnd(2, 4); if ((dis -= dt) > 0) { ultimaMirada = T; o.tapada = true; aspecto(); a.state = 'Se asea'; pose(a, { groom: .9, sit: .8, sniff: .2 }); if (Math.random() < .12 * dt) mentes.di(a, pick(['¿Qué? Solo me estoy lavando.', 'Aquí no hay nada que ver.', 'La, la, la...'])); continue; }
        a.trabaja = T + .4; o.tapada = false; a.state = 'Huele el serrín'; face(a, q.x, q.z, dt, 5); pose(a, o.m ? { down: 1, groom: .8 + .2 * Math.sin(a.t * 14), crouch: .3, sniff: 0 } : { down: .25, abre: .35 + .35 * Math.sin(a.t * 17), chew: 1, tira: .5, sniff: 0 }); const d = D[o.m][o.i]; o.p = Math.min(1, o.p + dt * .021 * Math.sqrt(a.sw) * clamp((.62 - d) / .35, 0, 1.3)); o.t += dt; if (Math.random() < 3 * dt) W.pisar(q.x + s.nx * rnd(.1, .5), q.z + s.nz * rnd(.1, .5), .3, s.nx, s.nz); aspecto();
        if (o.t > 14 && o.p < .06) { K[o.m][o.i] = [6, 6]; mentes.di(a, pick(['No cede. Me equivoqué.', 'Detrás hay algo duro. A buscar otro sitio.'])); desmonta(); return; } } } finally { a.obra = null; }
    if (obra === o && o.p >= 1) { o.tapada = true; aspecto(); mentes.di(a, pick(['Se ve luz al otro lado...', 'Está abierto. Silencio.', 'Ya casi. Hasta la noche.'])); }
  }
  // distrae a quien mira mientras los demás trabajan
  function distrae() { const b = equipo().filter(b => !b.obra && !b.huye && !b.act?.es && !b.asleep).sort((x, y) => dist(y.pos, S[obra.i]) - dist(x.pos, S[obra.i]))[0]; if (b && dist(b.pos, S[obra.i]) > 3) { interrupt(b, mentes.actos.mira(b)); b.senuelo = true; } }

  // ---------- salir ----------
  function* huye(a) {
    const o = obra, s = S[o.i], ab = o.m ? .95 : 0; a.huye = true; const b0 = a.bounds, s0 = a.suelo; let dentro = false;
    try { a.state = 'Da un paseo'; pose(a, { ears: .6, crouch: .3 }); if (!(yield* go(a, sitio(o.i, ab + a.S.reach + .5), { stop: .25, max: 14 }))) return; let t = 1.6; while (t > 0) { const dt = yield; t -= dt; pose(a, { rear: .5, ears: .8, lookYaw: .7 * Math.sin(a.t * 3) }); }
      const q = o.m ? sitio(o.i, .95) : s; if (obra !== o || vigilado(q)) { a.state = 'Se asea'; pose(a, { groom: .8, sit: .8 }); yield* wait(3); return; } o.tapada = false; aspecto(); a.state = 'Desaparece'; pose(a, { crouch: .9, ears: -.2, sniff: 0 }); t = 1.2; while (t > 0) { const dt = yield; t -= dt; face(a, q.x, q.z, dt, 6); }
      dentro = a.paso = true; a.bounds = null; if (o.m) a.suelo = (x, z) => { const d = (x - s.x) * s.nx + (z - s.z) * s.nz; return s0(x, z) - clamp((1.35 - d) * 1.5, 0, 2.2); }; const L = 2.2 * a.sw + (o.m ? 1.4 : .6); let r = 0, g0 = 0; while (r < L && g0 < 14) { const dt = yield; g0 += dt; const v = .55 * Math.sqrt(a.sw) + .1; a.speed = v; r = -((a.pos.x - s.x) * s.nx + (a.pos.z - s.z) * s.nz); const lat = (a.pos.x - s.x) * s.nz - (a.pos.z - s.z) * s.nx; a.pos.x += -s.nx * v * dt * .0 - s.nz * lat * Math.min(1, 3 * dt); a.pos.z += s.nx * lat * Math.min(1, 3 * dt); face(a, a.pos.x - s.nx * 3, a.pos.z - s.nz * 3, dt, 6); pose(a, { crouch: .9, ears: -.3 }); }
      a.sale = true; while (true) yield;
    } finally { if (dentro && !a.sale) { a.bounds = b0; a.suelo = s0; const p = sitio(o.i, a.S.reach + .8); a.pos.x = p.x; a.pos.z = p.z; } a.paso = false; a.huye = false; if (obra === o) { o.tapada = true; aspecto(); } }
  }
  const CUENTO = ['Fuera hay un suelo sin fin.', 'He visto una luz que no se apaga.', 'Hay una montaña blanda. La llaman sofá.', 'El que nos mira duerme. Ronca.', 'Hay una puerta más grande que el cielo.', 'He encontrado la cocina. No diré más.', 'Fuera nadie te echa el pienso. Lo pensé mejor.'];
  function vuelve(f, casa) { const c = casa || !obra ? freeSpot({ S: { r: .7 } }) : sitio(obra.i, 1.9), a = repon(f.id, f.q, c, casa || !obra ? rnd(0, 6) : Math.atan2(S[obra.i].nx, S[obra.i].nz)); a.salio = T + rnd(70, 150); a.n.comida = Math.max(a.n.comida, 75); a.n.agua = Math.max(a.n.agua, 70); a.n.animo = 100; refrescar(); return a; }
  function regresa(f) { fuera.splice(fuera.indexOf(f), 1); const a = vuelve(f), p = { x: a.pos.x + S[obra.i].nx, z: a.pos.z + S[obra.i].nz }; if (Math.random() < .75) drop(pick(FOODS), clamp(p.x, -15.8, 15.8), clamp(p.z, -10, 10), .25); mentes.di(a, pick(CUENTO), true, 5); log(`${a.name} está aquí otra vez. Nadie sabe de dónde viene.`); store(); }

  function paso(dt, h, reloj) {
    T += dt; for (const a of list()) if (a.sale) { const f = { id: a.id, q: foto(a), h: rnd(24, 80) }; delete f.q.x; delete f.q.z; saca(a); fuera.push(f); veces++; f.aviso = rnd(6, 14); store(); }
    for (const f of [...fuera]) { f.h -= h; if (f.aviso > 0 && (f.aviso -= h) <= 0) { log(`Falta ${f.q.name}. No está en la jaula.`); refrescar(); store(); } if (f.h < 0 && !(f.aviso > 0) && obra?.p >= 1 && !vigilado(S[obra.i])) { regresa(f); break; } }
    if (!obra) return; if (obra.p < 1 && !obra.tapada && !list().some(a => a.trabaja > T)) { obra.tapada = true; aspecto(); }
    if (T - ultimaMirada < .5 && enfado < T && obra.p > .1) { enfado = T + 45; distrae(); }
  }
  function opciones(a, C) {
    if (!vale(a) || (a.inv ||= a.t + rnd(2, 12)) > a.t || a.gest > .7 || criando(a)) return; const E = equipo(); if (E.some(b => b.huye)) return; const pon = (p, f, e) => C.push([p * rnd(.7, 1.35), () => { a.inv = a.t + e; return f(); }]);
    if (obra?.p >= 1) { const ad = list().filter(b => b.bio >= 1).length + fuera.length; if (NOCHE(X.reloj()) && !(a.salio > T) && a.n.energia > 40 && fuera.length + 1 <= Math.max(1, ad * .5) && !vigilado(S[obra.i])) pon(95, () => huye(a), 20); return; }
    if (obra) { if (E.filter(b => b.obra).length < 2 && a.n.energia > 35) pon(66, () => cava(a), rnd(3, 9)); } else pon(52, () => investiga(a), rnd(3, 10));
  }

  // ---------- lo que puede hacer quien mira: descubrir el agujero, taparlo y buscar a los huidos ----------
  function toca(ray) { if (!obra || obra.p < .06) return false; const q = obra.m ? sitio(obra.i, .95) : S[obra.i]; ojo.set(q.x, obra.m ? .05 : .4, q.z); if (ray.distanceToPoint(ojo) > .6) return false;
    if (!obra.visto) { obra.visto = true; obra.tapada = false; aspecto(); obra.tapada = true; log(obra.p >= 1 ? `Has descubierto ${obra.m ? 'un túnel' : 'un agujero en la pared'} bajo el serrín. Tócalo otra vez para cerrarlo.` : `Alguien está ${obra.m ? 'cavando un túnel' : 'royendo la pared'} a escondidas. Tócalo otra vez para cerrarlo.`); return true; }
    const { m, i } = obra; for (const a of list()) if (a.huye || a.obra) interrupt(a, null); desmonta(); parche(m, i); parches.push([m, i]); K[m][i] = [6, 6]; for (const j of [-1, 1]) K[m][vec(i + j)] = [0, 0]; const w = S.filter(s => s.libre && D[0][s.i] < .4).length + S.filter(s => s.libre && D[1][s.i] < .4).length; if (!w) { const n = mundo(); D = D.map((d, k) => d.map((x, j) => parches.some(p => p[0] === k && Math.abs(p[1] - j) < 2) ? x : n[k][j])); K = K.map(k => k.map(() => [0, 0])); for (const [m, i] of parches) K[m][i] = [6, 6]; }
    log('Has cerrado la salida con unas tablas.'); const b = equipo()[0]; if (b) mentes.di(b, pick(['Nos ha descubierto. Plan B.', 'Muy bien. Uno a cero.', 'Encontraremos otra.']), true); store(); return true; }
  function busca() { const L = fuera.splice(0); for (const f of L) { const a = vuelve(f, true); if (f === L[0]) mentes.di(a, pick(['Me has encontrado. Por ahora.', 'Estaba a punto de volver.', '¡Estaba tan cerca!']), true); } if (L.length) log(L.length > 1 ? 'Has encontrado a los que faltaban. Ya están en la jaula.' : `Has encontrado a ${L[0].q.name}. Ya está en la jaula.`); store(); }
  const ausentes = () => fuera.filter(f => !(f.aviso > 0)).map(f => f.q.name);
  const guardar = () => ({ D: D.map(d => d.map(r2)), K: K.map(k => k.map(q => q[0] ? [q[0], r2(q[1])] : 0)), o: obra && [obra.m, obra.i, r2(obra.p), obra.visto ? 1 : 0], f: fuera, p: parches, v: veces });
  function recuperar(d) { const bien = L => Array.isArray(L) && L.length === 2 && L.every(q => Array.isArray(q) && q.length === N); if (!d || !bien(d.D) || !bien(d.K)) return; D = d.D.map(q => q.map(x => clamp(+x || 0, .05, 1))); K = d.K.map(q => q.map(x => Array.isArray(x) ? [x[0] | 0, +x[1] || 0] : [0, 0])); parches = (d.p || []).filter(p => S[p[1]] && (p[0] === 0 || p[0] === 1)).slice(0, 40); for (const [m, i] of parches) parche(m, i); fuera = (d.f || []).filter(f => f?.q?.kind && f.id).slice(0, 60); veces = d.v | 0; if (d.o && S[d.o[1]]) { obra = { m: d.o[0] ? 1 : 0, i: d.o[1], p: clamp(+d.o[2] || 0, 0, 1), visto: !!d.o[3], tapada: true, t: 0 }; monta(); } }
  return { opciones, paso, toca, busca, ausentes, guardar, recuperar, S, vigilado, actos: { investiga, cava, huye }, get D() { return D; }, get K() { return K; }, get obra() { return obra; }, get fuera() { return fuera; }, get veces() { return veces; }, pon(m, i, p) { desmonta(); obra = { m, i, p, tapada: true, t: 0 }; monta(); return obra; }, aspecto };
}
