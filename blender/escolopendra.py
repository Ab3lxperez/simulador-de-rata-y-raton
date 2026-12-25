"""Modela por piezas una Scolopendra gigantea y exporta escolopendra.glb; el simulador encadena 21 segmentos con sus patas.
  python escolopendra.py <salida>
Coordenadas: x lateral, f hacia delante, u arriba; un segmento del tronco mide 1 de largo. _ANAT = (pieza, a lo largo, clase).
Clases: 0 terguito, 1 esternito y pleura, 2 artejo de pata, 3 uña o punta de forcípula, 4 ojo, 5 antena.
"""
import sys, os
import numpy as np, bpy
from skimage.measure import marching_cubes
OUT = os.path.abspath(sys.argv[1]); A = lambda *v: np.array(v, np.float32)
def ell(p, c, r):
    q = (p-A(*c))/A(*r); k0 = np.sqrt((q*q).sum(-1)); k1 = np.sqrt(((q/A(*r))**2).sum(-1)); return k0*(k0-1)/np.maximum(k1, 1e-6)
def cono(p, a, b, ra, rb):
    a, b = A(*a), A(*b); ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1); return np.sqrt(((p-a-t[..., None]*ab)**2).sum(-1))-(ra+(rb-ra)*t)
def caja(p, c, b, r): q = np.abs(p-A(*c))-(A(*b)-r); return np.sqrt((np.maximum(q, 0)**2).sum(-1))+np.minimum(q.max(-1), 0)-r
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def sim(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def cadena(p, K, k=.01):
    d = None
    for a, b in zip(K[:-1], K[1:]): e = cono(p, a[:3], b[:3], a[3], b[3]); d = e if d is None else smin(d, e, k)
    return d
def terguito(p):                               # placa dorsal abombada, con rebordes laterales, dos surcos paramedianos y borde trasero que monta
    q = sim(p); x, f, u = q[..., 0], q[..., 1], q[..., 2]; w = .555+.035*np.cos((f+.05)*2.6)-.05*np.clip(f-.30, 0, 1); arco = .235-.205*(x/.58)**2-.055*np.clip(x/.58, 0, 1)**6
    g = np.maximum(np.abs(u-arco)-.040, 0); d = np.sqrt(g**2+np.maximum(x-w, 0)**2+np.maximum(np.abs(f)-.505+.05*(x/.58)**2, 0)**2)-.020
    d = smax(d, -(np.sqrt((x-.215)**2+(u-arco-.066)**2)-.020), .018); d = d-.014*np.exp(-((x-w+.018)/.030)**2)*(u > arco-.05)         # surcos y reborde
    return d-.010*np.exp(-((f+.47)/.035)**2)
def vientre(p):                                # esternito, pleuras blandas y coxas
    q = sim(p); d = caja(q, (0, 0, -.115), (.36, .455, .085), .07); d = smin(d, ell(p, (0, 0, .03), (.50, .50, .17)), .06)
    d = smin(d, ell(q, (.44, .02, -.045), (.115, .20, .105)), .05); d = smin(d, ell(q, (.42, -.24, .02), (.10, .13, .10)), .05); d = smin(d, ell(q, (.42, .28, .02), (.10, .12, .10)), .05)
    d = smax(d, -(np.sqrt((q[..., 0]-.12)**2+(q[..., 2]+.200)**2)-.016), .015); d = smax(d, -(ell(q, (.475, -.21, .035), (.035, .050, .028))), .012)      # surcos y espiráculo
    return d
def cabeza(p):
    q = sim(p); d = ell(q, (0, .06, .10), (.47, .55, .155)); d = smax(d, -(q[..., 2]+.02), .05); d = smin(d, ell(q, (.17, .50, .07), (.16, .13, .075)), .05)
    d = smax(d, -cono(q, (0, .72, .20), (0, .38, .26), .030, .010), .03); d = smin(d, ell(q, (0, .0, -.05), (.40, .46, .12)), .05)
    for f, u in ((.355, .135), (.285, .155), (.330, .085), (.262, .098)): d = smin(d, ell(q, (.355 if u > .12 else .385, f, u), (.034, .038, .034)), .008)          # cuatro ocelos por lado
    d = smin(d, cadena(q, [(.05, .50, -.10, .055), (.12, .60, -.12, .05), (.07, .72, -.12, .035)]), .03); return d                                          # segundas maxilas
def coxas(p):                                  # coxosternito de las forcípulas, con placas dentadas
    q = sim(p); d = ell(q, (0, .02, -.17), (.50, .43, .13)); d = smax(d, -(ell(q, (0, .60, -.20), (.13, .24, .12))), .04)
    for i in range(4): d = smin(d, ell(q, (.055+.042*i, .435-.012*i, -.175), (.020, .040, .024)), .010)
    return smin(d, ell(q, (.40, .12, -.13), (.17, .22, .13)), .05)
def grad(f, v, e=.003): g = np.stack([f(v+A(*(e*np.eye(3)[i])))-f(v-A(*(e*np.eye(3)[i]))) for i in range(3)], -1); return g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
to_b = lambda v: np.stack([v[:, 0], -v[:, 1], v[:, 2]], 1)
def aligera(v, f, tris):
    if tris >= len(f): return v, f
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris/len(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles(); V = np.empty(len(ev.vertices)*3, np.float32); ev.vertices.foreach_get('co', V); F = np.empty(len(ev.loop_triangles)*3, np.int32); ev.loop_triangles.foreach_get('vertices', F); bpy.data.objects.remove(ob); return V.reshape(-1, 3), F.reshape(-1, 3)
class Pila:
    def __init__(s): s.V, s.F, s.N, s.D, s.n = [], [], [], [], 0
    def mas(s, v, f, n, pieza, largo, clase):
        v = np.asarray(v, np.float32); f = np.asarray(f, int); n = np.asarray(n, np.float32); m = np.einsum('ij,ij->i', np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]), n[f].sum(1)) < 0; f = f.copy(); f[m] = f[m][:, ::-1]
        s.V.append(v); s.F.append(f+s.n); s.N.append(n); s.D.append(np.stack([np.full(len(v), pieza), np.broadcast_to(largo, len(v)), np.broadcast_to(clase, len(v))], 1).astype(np.float32)); s.n += len(v)
    def sdf(s, f, lo, hi, h, tris, pieza, clase):
        lo, hi = np.array(lo), np.array(hi); n = np.ceil((hi-lo)/h).astype(int)+1; ax = [lo[i]+h*np.arange(n[i]) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32)
        v, t, _, _ = marching_cubes(f(P), 0, spacing=(h,)*3); v, t = aligera((v+lo).astype(np.float32), t[:, ::-1], tris); s.mas(v, t, grad(f, v), pieza, v[:, 1], clase(v) if callable(clase) else clase)
    def sale(s, nombre):
        v, f, n, d = np.concatenate(s.V), np.concatenate(s.F), np.concatenate(s.N), np.concatenate(s.D); me = bpy.data.meshes.new(nombre); me.from_pydata(to_b(v).tolist(), [], f.tolist()); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); at = me.attributes.new('_ANAT', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', d.ravel())
        me.normals_split_custom_set_from_vertices(to_b(n).tolist()); ob = bpy.data.objects.new(nombre, me); bpy.context.collection.objects.link(ob); print(nombre, len(v), len(f)); return ob
def curva(K, n):
    K = np.asarray(K, float); K = np.vstack([2*K[0]-K[1], K, 2*K[-1]-K[-2]]); o = []
    for i in range(1, len(K)-2):
        for t in np.arange(n)/n: a, b, c, d = K[i-1:i+3]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-3*c+d-a)*t**3))
    return np.array(o+[K[-2]])
def tubo(K, lados, plano=(1, 1)):             # a lo largo de +f
    K = np.asarray(K, float); P, R = K[:, :3], np.maximum(K[:, 3], .0008); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); V, N, F = [], [], []; dR = np.gradient(R)/np.maximum(np.linalg.norm(np.gradient(P, axis=0), axis=1), 1e-6)
    for i in range(len(P)):
        a = np.cross(T[i], [0, 0, 1.]); a /= np.linalg.norm(a)+1e-9; b = np.cross(a, T[i])
        for k in range(lados): w = 2*np.pi*k/lados; V.append(P[i]+(a*np.cos(w)*plano[0]+b*np.sin(w)*plano[1])*R[i]); nn = a*np.cos(w)/plano[0]+b*np.sin(w)/plano[1]; nn = nn/np.linalg.norm(nn)-T[i]*np.clip(dR[i], -2, 2); N.append(nn/np.linalg.norm(nn))
    for i in range(len(P)-1):
        for k in range(lados): a, b, c, d = i*lados+k, i*lados+(k+1) % lados, (i+1)*lados+k, (i+1)*lados+(k+1) % lados; F += [(a, b, c), (b, d, c)]
    e = (len(P)-1)*lados; F += [(0, k+1, k) for k in range(1, lados-1)]+[(e, e+k, e+k+1) for k in range(1, lados-1)]; return np.array(V), np.array(F), np.array(N)
bpy.ops.wm.read_factory_settings(use_empty=True); L = []
def pieza(nombre, *partes):
    P = Pila()
    for p in partes: p(P)
    L.append(P.sale(nombre))
def artejo(perfil, clase, lados=12, plano=(1, 1), n=4, arco=0): 
    def f(P): K = curva([(0, u, arco*np.sin(np.pi*u), r) for u, r in perfil], n); v, t, nn = tubo(K, lados, plano); P.mas(v, t, nn, 0, v[:, 1], clase)
    return f
espina = lambda o, d, l, r: (lambda P: (lambda q: P.mas(q[0], q[1], q[2], 0, .9, 3))(tubo([np.r_[np.array(o)+np.array(d)*l*u, r*(1-u)] for u in (0, .3, .65, 1)], 7)))
pieza('segmento', lambda P: P.sdf(vientre, (-.62, -.56, -.26), (.62, .56, .26), .020, 2600, 1, 1), lambda P: P.sdf(terguito, (-.68, -.62, -.08), (.68, .62, .36), .013, 3600, 0, 0))
pieza('cabeza', lambda P: P.sdf(cabeza, (-.58, -.58, -.24), (.58, .80, .32), .014, 5200, 0, lambda v: np.where((np.abs(v[:, 0]) > .345) & (v[:, 1] > .24) & (v[:, 1] < .40) & (v[:, 2] > .055) & (v[:, 2] < .19), 4, np.where(v[:, 2] < .0, 1, 0))), lambda P: P.sdf(coxas, (-.64, -.48, -.36), (.64, .56, .06), .016, 3000, 2, 0))
pieza('femur', artejo([(0, .60), (.08, .86), (.45, 1), (.85, .82), (.95, .74), (1, .45)], 2, plano=(1, 1.12)))
pieza('tibia', artejo([(0, .50), (.06, .80), (.50, .86), (.90, .66), (.96, .60), (1, .35)], 2), espina((0, .93, -.45), (.0, .75, -.66), .16, .16))
pieza('tarso', artejo([(0, .46), (.06, .72), (.35, .62), (.52, .46), (.56, .56), (.82, .40), (.86, .28)], 2, n=3), lambda P: (lambda q: P.mas(q[0], q[1], q[2], 0, 1., 3))(tubo(curva([(0, .84, 0, .28), (0, .92, .06, .22), (0, 1.0, -.10, .02)], 5), 8)))
pieza('antena', *[artejo([(i/20+.001, .86*k), (i/20+.008, 1*k), (i/20+.040, .96*k), (i/20+.049, .70*k)], 5, 9, n=2) for i in range(20) for k in [1-.72*(i/19)**.85]])
def forcipula(P):                             # trocanteroprefémur robusto y garra venenosa curva; pivote en el origen, lado +x, cierra hacia dentro
    v, t, n = tubo(curva([(0, 0, 0, .165), (.055, .13, 0, .185), (.085, .30, 0, .160), (.075, .40, 0, .120), (.060, .47, 0, .115)], 6), 16, (1, .84)); P.mas(v, t, n, 0, v[:, 1], 0)
    v, t, n = tubo(curva([(.060, .45, 0, .108), (.030, .54, 0, .100), (-.045, .66, -.005, .070), (-.165, .755, -.012, .036), (-.265, .775, -.018, .003)], 7), 14, (1, .86)); P.mas(v, t, n, 0, v[:, 1], np.where(v[:, 0] < -.02, 3, 0))
    v, t, n = tubo([(-.075, .26, 0, .060), (-.13, .33, 0, .045), (-.165, .385, 0, .008)], 8); P.mas(v, t, n, 0, .3, 3)
pieza('forcipula', forcipula)
pieza('ultima', artejo([(0, .62), (.06, .92), (.45, 1), (.86, .86), (.95, .74), (1, .45)], 2, plano=(1, .92)), *[espina((s*.45, .3+.17*i, .55), (s*.4, .5, .7), .34, .13) for s in (1, -1) for i in range(4)])
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/escolopendra.glb', export_format='GLB', use_selection=True, export_attributes=True, export_yup=True, export_animations=False, export_materials='NONE')
