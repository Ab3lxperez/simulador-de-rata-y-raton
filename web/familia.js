// Familia: fundadores, genética del pelaje, gestación y crecimiento.
// El tiempo biológico va acelerado: 1 día del terrario equivale a unos 20 días reales.
export const GESTACION = 1, CRECER = 4;            // en días del terrario
export const FUNDADORES = {
  rata: { id: 'rata', kind: 'rata', name: 'Lola', sex: 'h', bio: 1, genes: { a: 'Aa', c: 'Cc', tono: 1.0, calor: .5 }, x: -1.0, z: .3, yaw: .9, edad: 140 },
  raton: { id: 'raton', kind: 'raton', name: 'Milo', sex: 'm', bio: 1, genes: { a: 'Aa', c: 'Cc', tono: .95, calor: .45 }, x: 1.7, z: 1.5, yaw: -.7, edad: 90 },
  rata2: { id: 'rata2', kind: 'rata', name: 'Bruno', sex: 'm', bio: 1, genes: { a: 'Aa', c: 'Cc', tono: .80, calor: .25 }, x: -2.6, z: -.6, yaw: 2.2, edad: 160 },
  raton2: { id: 'raton2', kind: 'raton', name: 'Nina', sex: 'h', bio: 1, genes: { a: 'Aa', c: 'Cc', tono: 1.12, calor: .75 }, x: 2.9, z: .2, yaw: 2.6, edad: 85 } };
const NOMBRES = { h: ['Kira', 'Luna', 'Trufa', 'Canela', 'Mora', 'Perla', 'Olivia', 'Frida', 'Noa', 'Greta', 'Duna', 'Miga', 'Alba', 'Sira', 'Gala', 'Vera', 'Uva', 'Lía'], m: ['Rufo', 'Tizón', 'Leo', 'Pipo', 'Coco', 'Nilo', 'Gus', 'Chispa', 'Rocco', 'Simón', 'Oreo', 'Bimbo', 'Ciro', 'Hugo', 'Yako', 'Zeus', 'Otto', 'Ron'] };
// nombres propios que aparecen en un texto
const TODOS = new Set([...NOMBRES.h, ...NOMBRES.m, ...Object.values(FUNDADORES).map(f => f.name)]);
export const nombrados = s => (s.match(/\p{Lu}\p{Ll}+( \d)?/gu) || []).filter(n => TODOS.has(n.replace(/ \d$/, '')));
export const nombre = (sex, u) => { const L = NOMBRES[sex].filter(n => !u.includes(n)); return L.length ? pick(L) : pick(NOMBRES[sex]) + ' ' + (2 + Math.random() * 8 | 0); };
const pick = s => s[Math.random() * s.length | 0], mix = (a, b, r) => (a + b) / 2 + (Math.random() - .5) * r;
export function hijo(madre, padre, usados) {
  const sex = Math.random() < .5 ? 'h' : 'm', al = (x, y) => [pick(x), pick(y)].sort().join(''); 
  return { kind: madre.kind, sex, name: nombre(sex, usados), bio: 0, edad: 0, madre: madre.id, padre: padre.id, menteMeta: Math.min(.95, .5 * ((madre.mente || 0) + (padre.mente || 0)) * 1.1), genes: { a: al(madre.genes.a, padre.genes.a), c: al(madre.genes.c, padre.genes.c), tono: Math.min(1.3, Math.max(.6, mix(madre.genes.tono, padre.genes.tono, .3))), calor: Math.min(1, Math.max(0, mix(madre.genes.calor, padre.genes.calor, .4))) } };
}
// alelos recesivos: cc = albino, aa = negro; el resto, agutí
export const pelaje = g => g.c === 'cc' ? 'albino' : g.a === 'aa' ? 'negro' : 'agutí';
export const etapa = b => b < .08 ? 'recién nacid' : b < .28 ? 'cría' : b < 1 ? 'joven' : 'adult';
export const parientes = (x, y) => x.madre && (x.madre === y.id || x.padre === y.id || x.madre === y.madre) || y.madre && (y.madre === x.id || y.padre === x.id);
