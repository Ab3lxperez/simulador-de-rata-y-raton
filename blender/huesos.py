"""Modela los huesos de un roedor (cráneo, mandíbula, vértebra, hueso largo, pelvis) y exporta huesos.glb.
  python huesos.py <salida>
Coordenadas: x lateral, f hacia delante, u arriba. Cada pieza mide ~1 y el simulador la coloca sobre las articulaciones del animal.
"""
import sys, os
import numpy as np, bpy
from skimage.measure import marching_cubes
OUT = os.path.abspath(sys.argv[1]); A = lambda *v: np.array(v, np.float32)
def ell(p, c, r):
    q = (p-A(*c))/A(*r); k0 = np.sqrt((q*q).sum(-1)); k1 = np.sqrt(((q/A(*r))**2).sum(-1)); return k0*(k0-1)/np.maximum(k1, 1e-6)
def cono(p, a, b, ra, rb):
    a, b = A(*a), A(*b); ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1); return np.sqrt(((p-a-t[..., None]*ab)**2).sum(-1))-(ra+(rb-ra)*t)
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def cadena(p, K, k=.004):
    d = None
    for a, b in zip(K[:-1], K[1:]): e = cono(p, a[:3], b[:3], a[3], b[3]); d = e if d is None else smin(d, e, k)
    return d
def sim(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def craneo(p):
    q = sim(p); d = ell(p, (0, .20, .02), (.165, .235, .135)); d = smin(d, ell(q, (.05, .36, .055), (.085, .20, .085)), .05)          # caja craneal y frente
    d = smin(d, cono(p, (0, .48, .045), (0, .92, -.015), .088, .050), .05); d = smin(d, ell(p, (0, .93, .0), (.050, .075, .042)), .03)        # hocico y nasales
    d = smin(d, ell(q, (.085, .10, -.105), (.060, .080, .058)), .02)                                                                        # bulas timpánicas
    d = smax(d, -ell(q, (.150, .455, .045), (.075, .105, .085)), .02); d = smax(d, -ell(p, (0, -.045, -.035), (.060, .060, .055)), .015)       # órbitas y foramen
    d = smax(d, -ell(q, (.030, .985, .012), (.024, .060, .026)), .01); d = smax(d, -ell(q, (.075, .60, -.045), (.022, .055, .040)), .015)     # fosas nasales y agujero infraorbitario
    d = smin(d, cadena(q, [(.155, .23, -.045, .017), (.225, .32, -.060, .016), (.225, .45, -.070, .016), (.150, .585, -.055, .026), (.08, .62, -.03, .028)]), .015)    # arco cigomático
    d = smin(d, cadena(q, [(.018, .86, -.035, .019), (.019, .955, -.080, .019), (.018, .965, -.150, .016), (.017, .935, -.205, .008)]), .008)   # incisivos
    for f in (.46, .52, .575): d = smin(d, ell(q, (.055, f, -.085), (.024, .028, .040)), .006)
    return d+.0025*np.sin(p[..., 0]*90)*np.sin(p[..., 1]*70)
def mandibula(p):
    q = sim(p); d = cadena(q, [(.135, .20, .10, .018), (.135, .22, -.02, .030), (.110, .38, -.075, .036), (.060, .56, -.070, .038), (.022, .74, -.045, .028)], .02)
    d = smin(d, cadena(q, [(.135, .24, -.03, .024), (.150, .10, -.07, .012)]), .02); d = smin(d, cadena(q, [(.018, .74, -.040, .018), (.017, .86, .010, .016), (.016, .90, .070, .007)]), .01)
    for f in (.40, .46, .515): d = smin(d, ell(q, (.075, f, -.030), (.022, .028, .034)), .006)
    return d
def vertebra(p):
    q = sim(p); d = smax(ell(p, (0, 0, 0), (.24, .60, .20)), np.abs(p[..., 1])-.40, .06); d = smin(d, cadena(p, [(0, -.05, .20, .10), (0, -.18, .62, .055)]), .08)
    d = smin(d, cadena(q, [(.15, .05, .10, .09), (.50, .10, .06, .045)]), .06); return smin(d, cadena(q, [(.10, .25, .22, .07), (.13, .50, .26, .05)]), .05)
def largo(p):
    d = cadena(p, [(0, .06, 0, .070), (.012, .30, .010, .045), (.012, .65, .012, .042), (0, .93, 0, .062)], .03); q = sim(p)
    d = smin(d, ell(q, (.045, .95, -.01), (.050, .060, .065)), .03); return smin(d, ell(p, (.055, .045, .0), (.060, .060, .060)), .03)
def pelvis(p):
    q = sim(p); d = cadena(q, [(.20, .50, .12, .050), (.17, .30, .08, .060), (.16, .05, .0, .055)], .04); d = smin(d, cadena(q, [(.16, .05, 0, .05), (.17, -.32, .0, .040), (.11, -.42, -.12, .035), (.03, -.20, -.20, .032), (.13, .0, -.06, .035)], .02), .03)
    d = smin(d, ell(p, (0, .28, .13), (.13, .20, .06)), .05); return smax(d, -ell(q, (.215, .03, .0), (.045, .05, .05)), .01)
def malla(nombre, f, lo, hi, h, tris):
    lo, hi = np.array(lo), np.array(hi); n = np.ceil((hi-lo)/h).astype(int)+1; ax = [lo[i]+h*np.arange(n[i]) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32); v, t, _, _ = marching_cubes(f(P), 0, spacing=(h,)*3); v = (v+lo).astype(np.float32); t = t[:, ::-1]
    me = bpy.data.meshes.new(nombre); me.from_pydata(np.stack([v[:, 0], -v[:, 1], v[:, 2]], 1).tolist(), [], t.tolist()); me.update(); ob = bpy.data.objects.new(nombre, me); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris/len(t)); bpy.ops.object.modifier_apply(modifier='d'); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); print(nombre, len(me.polygons)); ob.select_set(False); return ob
bpy.ops.wm.read_factory_settings(use_empty=True)
malla('craneo', craneo, (-.28, -.12, -.26), (.28, 1.06, .20), .0075, 7000); malla('mandibula', mandibula, (-.22, .02, -.16), (.22, .96, .16), .008, 2600)
malla('vertebra', vertebra, (-.6, -.7, -.3), (.6, .7, .75), .03, 420); malla('largo', largo, (-.16, -.06, -.12), (.16, 1.06, .12), .014, 420); malla('pelvis', pelvis, (-.3, -.52, -.3), (.3, .62, .25), .014, 1200)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/huesos.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='NONE')
