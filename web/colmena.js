// La colmena: una hormiga inteligente enseña a otra, esa a la siguiente, y cuando son bastantes descubren lo que pueden hacer juntas.
import * as THREE from 'three';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.random() * L.length | 0], hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const DESPIERTAN = 12;                            // cuántas listas hacen falta para que caigan en la cuenta

export function crearColmena(X) {
  const { horm, esco, list, mentes, crumb, log, Fis } = X, H = horm.lista, t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), LIBRE = ['vaga', 'va', 'cuida'];
  let T = 0, unidas = false, caza = null, tregua = 8, turno = 0, clases = 0, victorias = 0, aviso = 0;
  const lista = h => (h.mente || 0) > .5, util = h => !h.muerta && !h.reina && !h.carga && !(h.gh > 1.5) && LIBRE.includes(h.est), voz = h => Math.random() < .5 && mentes.di(h, pick(LECCION), true, 2.6);
  const LECCION = ['Una sola es comida. Cien son un ejército.', 'Tócame las antenas. Mira lo que veo.', 'No sigas el rastro: decide el rastro.', 'Si empujamos a la vez, se mueve.', 'Cuenta conmigo: una, dos, nosotras.', 'Ahora enséñaselo tú a otra.'];

  // ---------- enseñar: frente a frente, antena con antena ----------
  function clase(a, b) { a.est = b.est = 'clase'; a.par = b; b.par = a; a.ense = true; b.ense = false; a.comida = b.comida = null; a.t = b.t = 9; a.lec = b.lec = 0; }
  const deja = h => { h.est = 'vaga'; h.t = rnd(1, 3); h.par = null; };
  function busca(h) { let b = null, bd = 2.6; for (const o of H) if (o !== h && util(o) && (o.menteMeta || 0) < .95 && !(o.furia > 1)) { const d = hyp(h.pos, o.pos); if (d < bd) { bd = d; b = o; } } return b; }

  // ---------- la caza en grupo ----------
  const nombre = q => q.a ? q.a.name : q.e ? 'la escolopendra' : 'la hormiga gigante', pos = q => (q.a || q.e || q.h).pos, viva = q => q.a ? !q.a.muerta && !!q.a.group.parent && q.a.n.salud > 0 : q.e ? !q.e.muerta && !q.e.fuera : !q.h.muerta && q.h.est !== 'cadaver', alcanza = q => q.a ? !q.a.free && !q.a.zona && !q.a.cria && !!q.a.esf && !Fis.zona(q.a.pos.x, q.a.pos.z) : q.e ? q.e.prof < .5 : true;
  // cuántas creen necesitar: el cálculo que convierte a una presa en depredador vencible
  const hacenFalta = q => Math.ceil(q.a ? 9 + 15 * q.a.sw ** 1.4 * clamp(q.a.n.salud / 100, .3, 1) : q.e ? 6 + 9 * q.e.largo * clamp(q.e.vida / 100, .3, 1) : 6 + 11 * q.h.L), radio = q => q.a ? .85 * q.a.sw + .55 : q.e ? .5 * q.e.largo + .5 : .8 * q.h.L + .5;
  function elige() { const L = [], vivos = list().filter(a => !a.cria); for (const e of esco.lista) L.push([{ e }, 4 + e.largo]); for (const h of H) if (h.gh > 1.5 && !h.reina && !lista(h)) L.push([{ h }, 3.5]); if (vivos.length > 3) for (const a of vivos) if (a.bio > .4) L.push([{ a }, a.gh > 1.3 ? 3 : a.n.salud < 60 ? 1.4 : 1]); return L.filter(([q]) => viva(q) && alcanza(q)).map(([q, v]) => [q, v * rnd(.6, 1.3)]).sort((x, y) => y[1] - x[1]).map(l => l[0]); }
  function convoca() {
    const G = H.filter(h => util(h) && lista(h)); if (G.length < DESPIERTAN) { tregua = 5; return; } const Q = elige(); if (!Q.length) { tregua = 6; return; } const q = Q.find(q => hacenFalta(q) <= G.length), p0 = pos(q || Q[0]); G.sort((a, b) => hyp(a.pos, p0) - hyp(b.pos, p0));
    if (!q) { tregua = 14; mentes.di(G[0], `Para vencer a ${nombre(Q[0])} hacemos falta ${hacenFalta(Q[0])}. Somos ${G.length}.`, true, 5); return; }
    const n = Math.min(G.length, Math.round(hacenFalta(q) * 1.5)), S = G.slice(0, n); caza = { q, S, n, t: 0, fase: 'cerco', jefa: S[0] }; const c = pos(q); S.map(h => [h, Math.atan2(h.pos.x - c.x, h.pos.z - c.z)]).sort((a, b) => a[1] - b[1]).forEach(([h, a], i) => { h.est = 'cerco'; h.ang = i / n * 6.2832 + .0001; h.comida = null; h.t = 30; }); mentes.di(S[0], pick(['Rodeadla. Nadie ataca hasta que yo avise.', 'Despacio. Cerrad el círculo.', `Somos ${n}. Hoy cazamos nosotras.`]), true, 4.5); log(`${n} hormigas inteligentes rodean a ${nombre(q)}.`);
  }
  const enPie = () => caza.S.filter(h => !h.muerta && ['cerco', 'ataca', 'muerde', 'trepa', 'cae'].includes(h.est));
  function asalto() { const { q } = caza; caza.fase = 'asalto'; caza.t = 0; mentes.di(caza.jefa, '¡AHORA!', true, 2.4); log(`¡Todas a una! Las hormigas se lanzan contra ${nombre(q)}.`); for (const h of caza.S) if (h.est === 'cerco') carga(h); }
  function carga(h) { const { q } = caza; h.furia = 14; if (q.a) { h.est = 'ataca'; h.vic = q.a; h.t = 12; } else { h.est = 'trepa'; h.pega = 0; h.t = 30; h.k = Math.random() * .92; h.lad = Math.random() < .5 ? -1 : 1; h.fw = new THREE.Vector3(0, 1, 0); } }
  function acaba(gana) {
    const { q, S, n } = caza, V = enPie(), caidas = S.filter(h => h.muerta).length; for (const h of V) if (h.est !== 'cae') { if (h.est === 'muerde') horm.suelta(h, .4); else { h.est = 'vaga'; h.t = 1; } h.vic = null; h.furia = 0; } if (q.e) q.e.lastre = 0;
    if (gana) { victorias++; tregua = q.a ? rnd(70, 110) : rnd(20, 35); log(`Las hormigas, unidas, han vencido a ${nombre(q)}${caidas ? `. Han caído ${caidas}` : ''}.`); const L = V.filter(h => h.est === 'vaga'); L.forEach((h, i) => { if (i % 2) { h.carga = new THREE.Color(q.a ? 0x6a2418 : 0x5a2a12); h.est = 'lleva'; h.t = 50; } }); const j = L[0]; j && mentes.di(j, pick(['Juntas no hay nadie más grande.', 'Que lo sepa toda la colonia.', 'Ya no somos pequeñas.']), true, 5); }
    else { tregua = rnd(18, 32); if (V.length) { mentes.di(V[0], pick(['¡Retirada! La próxima vez seremos más.', 'Se ha escapado. Aprenderemos.', 'Replegaos. Hay que enseñar a más hermanas.']), true, 4); log(`Las hormigas se repliegan: ${nombre(q)} se ha librado esta vez.`); } } caza = null;
  }
  function paso(dt) {
    T += dt; let n = 0, v = 0; for (const h of H) { if (h.reina) continue; v++; if (lista(h)) n++; } if (!n) { if (caza) acaba(false); unidas = false; return; }
    for (let k = Math.min(H.length, 1 + (H.length * dt * 3 | 0)); k--;) { const h = H[turno++ % H.length]; if (!h || !lista(h) || !util(h) || h.furia > 1 || h.docente > T || caza && caza.S.includes(h)) continue; const b = busca(h); if (b) clase(h, b); else h.docente = T + 1.5; }
    if (!unidas && n >= DESPIERTAN) { unidas = true; tregua = 6; log('Las hormigas han comprendido que juntas son más fuertes que cualquiera.'); const j = H.find(h => lista(h) && !h.reina); mentes.di(j, 'Nos temían por separado. Imaginad todas juntas.', true, 6); } else if (n < DESPIERTAN * .5) unidas = false;
    if (n >= 5 && aviso < 1) { aviso = 1; log(`Ya hay ${n} hormigas inteligentes, y siguen enseñando a las demás.`); } if (n > 20 && n >= v * .9 && aviso < 2) { aviso = 2; log('Toda la colonia piensa ya por sí misma.'); }
    if (!caza) { if (unidas && (tregua -= dt) < 0) convoca(); return; } const { q } = caza; caza.t += dt; if (!viva(q)) return acaba(true); const G = enPie(); if (G.length < Math.max(3, caza.n * .35) || caza.t > (caza.fase === 'cerco' ? 26 : 45)) return acaba(false); if (!alcanza(q)) { if ((caza.lejos = (caza.lejos || 0) + dt) > 3) return acaba(false); } else caza.lejos = 0;
    if (caza.fase === 'cerco') { let ok = 0; for (const h of G) if (h.listo) ok++; if (ok > G.length * .7 || caza.t > 16 && ok > G.length * .35) asalto(); return; }
    let e = 0; for (const h of G) { if (h.est === 'trepa' && h.pega) e++; else if (h.est === 'cae') continue; } for (const h of caza.S) if (!h.muerta && h.est === 'vaga' && (h.vuelve = (h.vuelve || .6) - dt) < 0) { h.vuelve = 0; if (alcanza(q)) carga(h); }
    if (q.a) { const m = q.a.mord || 0; if (m) q.a.n.salud -= m * .24 * dt / q.a.sw ** .5; }
    // se cuelgan de ella y la frenan; el veneno y las pinzas se llevan a alguna por delante
    if (q.e && e) { q.e.lastre = clamp(e / (11 * q.e.largo), 0, .85); esco.hiere(q.e, e * .30 * dt / q.e.largo ** .5); if (Math.random() < .16 * q.e.largo * dt) baja(G); } else if (q.h && e) { horm.hiere(q.h, e * .55 * dt / q.h.L, 'la colonia unida'); if (Math.random() < .25 * q.h.L * dt) baja(G); }
  }
  function baja(G) { const L = G.filter(h => h.est === 'trepa' && h.pega), h = pick(L); if (!h) return; for (let i = 0; i < 3; i++) crumb(h.pos.clone(), 0x3a1408); horm.quita(h); }

  // movimiento de cada estado; devuelve mandíbulas, curvatura y cabeza
  function actua(h, dt, anda) {
    const p = h.pos;
    if (h.est === 'clase') { const o = h.par; if (!o || o.muerta || o.par !== h || o.est !== 'clase' || h.t < 0 || h.furia > 1.5) { deja(h); return [.15, 0, 0]; } const d = hyp(p, o.pos), M = .64 * (h.L + o.L), r = Math.atan2(o.pos.x - p.x, o.pos.z - p.z); if (d > M) { anda(h, r, .34, dt); return [.12, 0, -.1]; } anda(h, r, 0, dt); if (d < M * .92) { const k = Math.min(M * .92 - d, .3 * dt); p.x -= Math.sin(r) * k; p.z -= Math.cos(r) * k; } h.lec += dt; if (h.ense && h.lec > .5 && !h.dicho) { h.dicho = 1; voz(h); }
      if (h.lec > 3.2 && h.ense) { o.menteMeta = Math.min(1, (o.menteMeta || 0) + .55); clases++; if (clases === 1) log('Una hormiga enseña a pensar a otra tocándole las antenas.'); h.docente = T + rnd(3, 7); o.docente = T + rnd(4, 9); h.dicho = 0; deja(h); deja(o); } return [.10 + .08 * Math.sin(T * 13 + h.tono * 9), 0, .12 + .22 * Math.sin(T * 9 + (h.ense ? 0 : 1.6))]; }
    if (!caza) { h.est = 'vaga'; h.t = 1; h.listo = false; return [.15, 0, 0]; } const { q } = caza, c = pos(q);
    if (h.est === 'cerco') { const R = radio(q) + .28 * (h.id % 3), x = clamp(c.x + Math.sin(h.ang) * R, -16.4, 16.4), z = clamp(c.z + Math.cos(h.ang) * R, -10.8, 10.8), d = Math.hypot(x - p.x, z - p.z); h.listo = d < .45; if (d > .12) { const dc = hyp(p, c), a = Math.atan2(x - p.x, z - p.z), b = Math.atan2(c.x - p.x, c.z - p.z), corta = dc < R * .85 || Math.abs(wrap(a - b)) < .5 && d > R; anda(h, corta ? b + (dc < R * .85 ? Math.PI : .75 * (h.tono < .5 ? 1 : -1)) : a, Math.min(1.25, .25 + d * 1.4), dt); } else anda(h, Math.atan2(c.x - p.x, c.z - p.z), 0, dt); return [h.listo ? .8 : .4, .15, -.1]; }
    // trepa: llega, sube y se queda mordiendo
    let P, N, r; if (q.e) { const e = q.e, k = h.k * (e.P.length - 2), i = k | 0, A = e.P[i], B = e.P[i + 1]; P = t1.lerpVectors(A, B, k - i); const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, s = (.35 + .65 * h.tono) * h.lad; N = t2.set(-dz / l * s, .55, dx / l * s).normalize(); r = .5 * e.an + .02; P.x += N.x * r; P.z += N.z * r; P.y += e.alt * (.15 + .45 * N.y); } else { const g = q.h, a = h.k * 6.8; N = t2.set(Math.sin(a), .5 + .5 * h.tono, Math.cos(a)).normalize(); P = t1.copy(g.pos).addScaledVector(N, .22 * g.L); P.y += .12 * g.L; }
    const d = Math.hypot(P.x - p.x, P.z - p.z); if (!h.pega && d > .10 + .1 * h.L) { anda(h, Math.atan2(P.x - p.x, P.z - p.z), 1.3, dt); return [.95, .3, -.12]; } h.pega = 1; if (d > 1.2) { h.pega = 0; return [.9, 0, 0]; } p.lerp(P, Math.min(1, 14 * dt)); h.up.lerp(N, Math.min(1, 10 * dt)).normalize(); h.fw.lerp(t1.set(c.x - p.x, 0, c.z - p.z).normalize(), Math.min(1, 5 * dt)); h.v = 0; return [.12 + .12 * Math.sin(T * 6 + h.tono * 9), .95 + .15 * Math.sin(T * 9 + h.tono * 20), .35];
  }
  return { paso, actua, clase, convoca, get caza() { return caza; }, get unidas() { return unidas; }, get listas() { return H.filter(h => lista(h) && !h.reina).length; }, get clases() { return clases; }, get victorias() { return victorias; }, vacia() { caza = null; unidas = false; aviso = 0; clases = 0; } };
}
