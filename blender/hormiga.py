"""Modela una hormiga brava (Solenopsis, casta con mandíbulas grandes) y exporta hormiga.glb con dos niveles de detalle.
  python hormiga.py <salida>
Cuerpo = campo de distancias -> marching cubes -> Blender. Patas, antenas y mandíbulas = tubos con perfil articulado.
Coordenadas: x lateral, f hacia delante, u arriba; la hormiga mide ~1. El atributo _ANAT guarda (pieza, tras la rodilla, clase).
Piezas: 0 tórax, 1 cabeza, 2 peciolo y gáster, 3/4 mandíbulas, 5/6 antenas, 7..12 patas (izq. y der. de delante a atrás).
Clases: 0 quitina, 1 ojo, 2 cerda, 3 mandíbula, 4 pata o antena, 5 aguijón.
"""
import sys, os
import numpy as np, bpy
from skimage.measure import marching_cubes
OUT = os.path.abspath(sys.argv[1]); rng = np.random.default_rng(4)
A = lambda *v: np.array(v, np.float32)
def ell(p, c, r):
    q = (p-A(*c))/A(*r); k0 = np.sqrt((q*q).sum(-1)); k1 = np.sqrt(((q/A(*r))**2).sum(-1)); return k0*(k0-1)/np.maximum(k1, 1e-6)
def cono(p, a, b, ra, rb):
    a, b = A(*a), A(*b); ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1); return np.sqrt(((p-a-t[..., None]*ab)**2).sum(-1))-(ra+(rb-ra)*t)
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)

def cabeza(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = ell(q, (.030, .335, .190), (.088, .128, .088)); d = smin(d, ell(q, (.052, .268, .200), (.062, .070, .070)), .03)      # lóbulos occipitales
    d = smax(d, -ell(q, (0, .185, .215), (.030, .062, .10)), .03)                                                          # escotadura de la nuca
    d = smin(d, ell(q, (0, .430, .165), (.055, .040, .045)), .035); d = smin(d, ell(q, (.055, .435, .158), (.030, .035, .034)), .02)  # clípeo y mejillas
    d = smax(d, -ell(q, (.046, .452, .226), (.020, .026, .016)), .014); d = smin(d, ell(q, (.026, .440, .222), (.009, .040, .012)), .012)  # fosas antenales y carenas
    d = smin(d, ell(q, (.108, .372, .205), (.013, .021, .024)), .004); return smin(d, cono(q, (0, .20, .175), (0, .30, .18), .022, .034), .02)
def torax(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = ell(q, (0, .150, .188), (.074, .088, .072)); d = smin(d, ell(q, (.030, .185, .165), (.044, .055, .050)), .03)
    d = smin(d, ell(q, (0, .070, .180), (.050, .070, .058)), .016); d = smin(d, ell(q, (0, -.005, .178), (.052, .072, .060)), .014)
    d = smin(d, cono(q, (0, .20, .175), (0, .245, .178), .040, .026), .02)
    for f in (.165, .072, -.010): d = smin(d, ell(q, (.046, f, .148), (.028, .034, .032)), .014)
    d = smax(d, -(np.abs(q[..., 1]-.112-.22*(q[..., 2]-.18))-.0022), .006); return smax(d, -(np.abs(q[..., 1]-.032+.15*(q[..., 2]-.18))-.0022), .006)      # suturas
def gaster(p):
    d = cono(p, (0, -.055, .155), (0, -.215, .160), .017, .020); d = smin(d, ell(p, (0, -.122, .186), (.036, .022, .046)), .014); d = smin(d, ell(p, (0, -.186, .174), (.043, .028, .040)), .012)
    k = np.array([-.215, -.335, -.425, -.490, -.530]); f = p[..., 1]; s = np.zeros(f.shape, np.float32)
    for a, b in zip(k[:-1], k[1:]): m = (f <= a) & (f > b); s = np.where(m, ((a-f)/(a-b))**3, s)                               # cada anillo monta sobre el siguiente
    g = ell(p, (0, -.375, .168), (.124, .172, .114)); g = smin(g, cono(p, (0, -.50, .150), (0, -.565, .135), .045, .012), .03)-.0065*s; return smin(d, g, .010)

def malla(f, lo, hi, h):
    lo, hi = np.array(lo), np.array(hi); n = np.ceil((hi-lo)/h).astype(int)+1; ax = [lo[i]+h*np.arange(n[i]) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32); D = f(P); v, t, _, _ = marching_cubes(D, 0, spacing=(h,)*3); return (v+lo).astype(np.float32), t[:, ::-1]
def grad(f, v, e=.0012):
    g = np.stack([f(v+A(*(e*np.eye(3)[i])))-f(v-A(*(e*np.eye(3)[i]))) for i in range(3)], -1); return g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
to_b = lambda v: np.stack([v[:, 0], -v[:, 1], v[:, 2]], 1)
def aligera(v, f, tris):
    if tris >= len(f): return v, f
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris/len(f); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
    V = np.empty(len(ev.vertices)*3, np.float32); ev.vertices.foreach_get('co', V); F = np.empty(len(ev.loop_triangles)*3, np.int32); ev.loop_triangles.foreach_get('vertices', F); bpy.data.objects.remove(ob); return V.reshape(-1, 3), F.reshape(-1, 3)

class Pila:                                   # acumula trozos en una sola malla
    def __init__(s): s.V, s.F, s.N, s.D, s.n = [], [], [], [], 0
    def mas(s, v, f, n, pieza, cod, clase):
        v = np.asarray(v, np.float32); f = np.asarray(f, int); m = np.einsum('ij,ij->i', np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]), np.asarray(n)[f].sum(1)) > 0; f = f.copy(); f[m] = f[m][:, ::-1]
        s.V.append(v); s.F.append(f+s.n); s.N.append(np.asarray(n, np.float32)); s.D.append(np.stack([np.full(len(v), pieza), np.broadcast_to(cod, len(v)), np.broadcast_to(clase, len(v))], 1).astype(np.float32)); s.n += len(v)
def tubo(P, R, lados, plano=None):            # tubo de sección circular (o aplastada) a lo largo de P
    P = np.asarray(P, float); R = np.asarray(R, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 0, 1.]); V, N = [], []
    for i in range(len(P)):
        a = np.cross(T[i], up); a /= np.linalg.norm(a)+1e-9; b = np.cross(a, T[i])
        for k in range(lados): w = 2*np.pi*k/lados; d = a*np.cos(w)*(plano[0] if plano else 1)+b*np.sin(w)*(plano[1] if plano else 1); V.append(P[i]+d*R[i]); N.append(d/np.linalg.norm(d))
    F = []
    for i in range(len(P)-1):
        for k in range(lados): a, b, c, d = i*lados+k, i*lados+(k+1) % lados, (i+1)*lados+k, (i+1)*lados+(k+1) % lados; F += [(a, b, c), (b, d, c)]
    e = (len(P)-1)*lados; F += [(e, e+k, e+k+1) for k in range(1, lados-1)]; return np.array(V), np.array(F), np.array(N)
def curva(K, n):                              # Catmull-Rom por puntos (posición, radio)
    K = np.asarray(K, float); K = np.vstack([2*K[0]-K[1], K, 2*K[-1]-K[-2]]); o = []
    for i in range(1, len(K)-2):
        for t in np.arange(n)/n: a, b, c, d = K[i-1:i+3]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-3*c+d-a)*t**3))
    return np.array(o+[K[-2]])

PATAS = [((.046, .165, .140), (.066, .205, .118), (.170, .295, .262), (.246, .395, .105), (.305, .500, .004)),
         ((.050, .072, .134), (.082, .080, .112), (.212, .100, .288), (.310, .078, .105), (.402, .062, .004)),
         ((.050, -.010, .138), (.080, -.035, .114), (.192, -.150, .300), (.290, -.325, .112), (.362, -.470, .004))]
def pata(P, i, s, fino):
    c, t, r, b, e = [np.array(q)*[s, 1, 1] for q in PATAS[i]]; pz = 7+i+(0 if s > 0 else 3); L = 9 if fino else 4; w = 1.12 if i == 2 else 1
    mk = lambda a, b, prof, arco: [np.r_[a+(b-a)*u+np.array([0, 0, arco*np.sin(np.pi*u)]), q*w] for u, q in prof]
    tramos = [(mk(c, t, [(0, .022), (.45, .027), (.85, .017), (1, .011)], 0), 0), (mk(t, r, [(0, .010), (.10, .0135), (.18, .011), (.42, .0215), (.72, .0165), (.93, .0115), (1, .010)], .012), 0), (mk(r, b, [(0, .0095), (.08, .0125), (.35, .0125), (.75, .0145), (.95, .013), (1, .008)], .008), 1)]
    tr = []; n = 5 if fino else 1
    for k in range(n): a0, a1 = [0, .42, .60, .75, .88, 1][k], ([0, .42, .60, .75, .88, 1][k+1] if fino else 1); tr += [(a0+.012, .0052), (a0+(a1-a0)*.7, .0068), (a1, .0050)]
    tramos.append((mk(b, e, tr, -.010), 1))
    for K, cod in tramos:
        if not fino: K = K[::2]+([K[-1]] if len(K) % 2 == 0 else [])
        q = curva(K, 3 if fino else 1); v, f, nn = tubo(q[:, :3], np.maximum(q[:, 3], .002), L); P.mas(v, f, nn, pz, cod, 4)
    if fino:
        d = (e-b)/np.linalg.norm(e-b); lat = np.cross(d, [0, 0, 1])
        for k in (-1, 1): q = curva([np.r_[e, .0040], np.r_[e+d*.014+lat*k*.009+[0, 0, .004], .0030], np.r_[e+d*.022+lat*k*.013+[0, 0, -.003], .0006]], 3); v, f, nn = tubo(q[:, :3], q[:, 3], 5); P.mas(v, f, nn, pz, 1, 3)
        q = curva([np.r_[b, .0035], np.r_[b+(e-b)*.10-[0, 0, .020], .0006]], 2); v, f, nn = tubo(q[:, :3], q[:, 3], 5); P.mas(v, f, nn, pz, 1, 4)               # espolón
        for a, z, cod, n in ((t, r, 0, 16), (r, b, 1, 22), (b, e, 1, 20)):
            for u in rng.uniform(.1, .97, n):
                o = a+(z-a)*u; dd = rng.normal(size=3); ax = (z-a)/np.linalg.norm(z-a); dd -= ax*(dd@ax); dd /= np.linalg.norm(dd); cerda(P, o+dd*.008, dd*.75+ax*.65, rng.uniform(.018, .034), pz, cod, .0012)
def cerda(P, o, d, l, pz, cod, r=.0016):
    d = np.asarray(d)/np.linalg.norm(d); a = np.cross(d, [.3, .2, .9]); a /= np.linalg.norm(a); b = np.cross(d, a); V, N = [], []
    for w in (0, 2.094, 4.189): n = a*np.cos(w)+b*np.sin(w); V.append(o+n*r); N.append(n)
    for w in (0, 2.094, 4.189): n = a*np.cos(w)+b*np.sin(w); V.append(o+d*l*.55+n*r*.62-np.array([0, l*.05, 0])); N.append(n)
    V.append(o+d*l-np.array([0, l*.20, 0])); N.append(d); F = [(0, 1, 3), (1, 4, 3), (1, 2, 4), (2, 5, 4), (2, 0, 5), (0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]; P.mas(V, F, N, pz, cod, 2)
def antena(P, s, fino):
    pz = 5 if s > 0 else 6; L = 8 if fino else 4; m = np.array([s, 1, 1, 1]); K = [np.array(k)*m for k in ((.044, .446, .222, .0085), (.050, .456, .232, .0065), (.085, .478, .268, .0080), (.122, .490, .300, .0095), (.134, .496, .306, .0065))]
    q = curva(K, 4 if fino else 1); v, f, n = tubo(q[:, :3], q[:, 3], L); P.mas(v, f, n, pz, 0, 4)
    eje = curva([np.array(k)*m[:3] for k in ((.134, .496, .306), (.150, .545, .292), (.163, .610, .240), (.168, .672, .172))], 12); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(eje, axis=0), axis=1))]; l /= l[-1]; at = lambda u: np.array([np.interp(u, l, eje[:, i]) for i in range(3)])
    c = np.array([0, .10, .165, .23, .295, .36, .43, .51, .61, .79, 1]); g = [.0062, .0056, .0056, .0058, .0062, .0068, .0076, .0088, .0118, .0112]; pts = []
    if fino:
        for i in range(10):
            for u, k in ((.03, .70), (.30, 1), (.72, 1.05), (.95, .78)): u0 = c[i]+(c[i+1]-c[i])*u; pts.append(np.r_[at(u0), g[i]*k*(.75 if i == 9 and u > .9 else 1)])
    else: pts = [np.r_[at(u), r] for u, r in ((0, .006), (.5, .0075), (.8, .0115), (1, .007))]
    pts = np.array(pts); v, f, n = tubo(pts[:, :3], pts[:, 3], L); P.mas(v, f, n, pz, 1, 4)
    if fino:
        for u in rng.uniform(.03, 1, 90): dd = rng.normal(size=3); dd /= np.linalg.norm(dd); o = at(u); cerda(P, o+dd*.007, dd+[0, .5, -.4], rng.uniform(.008, .016), pz, 1, .0008)
def mandibula(P, s, fino):
    pz = 3 if s > 0 else 4; m = np.array([s, 1, 1, 1]); K = [np.array(k)*m for k in ((.058, .440, .146, .020), (.074, .478, .140, .021), (.066, .518, .134, .0195), (.036, .546, .130, .015), (.006, .556, .127, .0035))]
    q = curva(K, 5 if fino else 1); v, f, n = tubo(q[:, :3], q[:, 3], 10 if fino else 4, (1, .62)); P.mas(v, f, n, pz, 0, 3)
    if fino:
        for u, l in ((.36, .010), (.50, .013), (.64, .015), (.78, .017), (.90, .015)):
            i = int(u*(len(q)-1)); o = q[i, :3]; d = np.array([-.62*s, -.55 if u > .6 else -.15, 0]); d /= np.linalg.norm(d); w = curva([np.r_[o+d*q[i, 3]*.6, .0072], np.r_[o+d*(q[i, 3]*.8+l*.6), .0052], np.r_[o+d*(q[i, 3]*.8+l*1.25)+[0, .003, 0], .0008]], 3); v, f, n = tubo(w[:, :3], w[:, 3], 6, (1, .7)); P.mas(v, f, n, pz, 0, 3)
        for _ in range(16): i = rng.integers(2, len(q)-4); cerda(P, q[i, :3]+[s*.012, 0, .006], [s*.8, .7, rng.uniform(-.6, .8)], rng.uniform(.018, .034), pz, 0, .0011)

def construye(nombre, fino):
    P = Pila(); h = .0042 if fino else .010
    for pz, f, lo, hi, tris, bajo in ((1, cabeza, (-.14, .17, .07), (.14, .49, .31), 5200, 340), (0, torax, (-.10, -.11, .08), (.10, .27, .29), 3600, 220), (2, gaster, (-.15, -.59, .03), (.15, -.03, .31), 5200, 340)):
        v, t = malla(f, lo, hi, h); v, t = aligera(v, t, tris if fino else bajo); n = grad(f, v); ojo = (ell(np.abs(v)*A(1, 1, 1), (.110, .372, .205), (.0165, .0205, .0235)) < .0015) if pz == 1 else np.zeros(len(v), bool); P.mas(v, t, n, pz, 0, np.where(ojo, 1, np.where((v[:, 1] < -.548), 5, 0)))
        if fino:
            F_ = v[t]; ar = np.linalg.norm(np.cross(F_[:, 1]-F_[:, 0], F_[:, 2]-F_[:, 0]), axis=1); k = 0; q = dict([(1, 130), (0, 90), (2, 230)])[pz]
            for j in rng.choice(len(t), q*3, p=ar/ar.sum()):
                o = F_[j].mean(0); d = n[t[j]].mean(0)
                if d[2] < -.35 or abs(o[0]) > .10 and pz == 1 or k >= q: continue
                k += 1; cerda(P, o, d+np.array([0, -.35 if pz else .1, .1])+rng.normal(size=3)*.12, rng.choice([rng.uniform(.018, .030), rng.uniform(.040, .066)], p=[.6, .4]), pz, 0, .0015)
    for s in (1, -1):
        mandibula(P, s, fino); antena(P, s, fino)
        for i in range(3): pata(P, i, s, fino)
    v = np.concatenate([p for p in P.V]); f = np.concatenate(P.F); n = np.concatenate(P.N); d = np.concatenate(P.D)
    me = bpy.data.meshes.new(nombre); me.from_pydata(to_b(v).tolist(), [], f.tolist()); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); at = me.attributes.new('_ANAT', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', d.ravel())
    me.normals_split_custom_set_from_vertices(to_b(n).tolist()); ob = bpy.data.objects.new(nombre, me); bpy.context.collection.objects.link(ob); print(nombre, len(v), 'vértices', len(f), 'tris'); return ob
bpy.ops.wm.read_factory_settings(use_empty=True); obs = [construye('cerca', True), construye('lejos', False)]
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
bpy.ops.export_scene.gltf(filepath=f'{OUT}/hormiga.glb', export_format='GLB', use_selection=True, export_attributes=True, export_yup=True, export_animations=False, export_materials='NONE')
