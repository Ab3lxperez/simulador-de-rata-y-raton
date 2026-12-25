"""Modela una rata parda y un ratón doméstico y exporta un GLB por especie + .blend.
Requisitos: pip install bpy numpy scipy scikit-image
  python roedores.py <salida> --solo rata     -> rata.glb  (malla del juego)
  python roedores.py <salida> --solo raton    -> raton.glb
  python roedores.py <salida> [--render]      -> roedores.blend, con pelaje denso y las fotos de Higgsfield

Anatomía = campo de distancias (SDF) de primitivas fundidas -> marching cubes -> Blender.
Coordenadas propias: x = lateral, f = hacia delante, u = arriba. 1 unidad = 10 cm (escala rata).
En Blender: (x, -f, u). En glTF/three.js: (x, u, f), es decir, miran hacia +Z.
"""
import sys, os, math
import numpy as np, bpy
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree

OUT = os.path.abspath(sys.argv[1]); RENDER = '--render' in sys.argv
SOLO = sys.argv[sys.argv.index('--solo')+1] if '--solo' in sys.argv else None      # una especie: más rápido, sin .blend
rng = np.random.default_rng(7)

SPECIES = {
 'rata':  dict(scale=1.0, ear=(.142,.132), eye=.050, foot=1.0, snout=1.0, head=1.10, belly=1.0,
               tail_len=2.0, tail_r=.094, fur=.135, guards=9000, whisk=.50, skin_tris=30000, fur_tris=9000),
 'raton': dict(scale=.45, ear=(.190,.172), eye=.060, foot=.92, snout=.90, head=1.18, belly=1.05,
               tail_len=2.1, tail_r=.050, fur=.120, guards=6000, whisk=.56, skin_tris=22000, fur_tris=7000),
}
NT = 14  # huesos de la cola

# ---------- SDF ----------
def ell(p, c, r):
    q = (p-np.array(c, np.float32))/np.array(r, np.float32)
    k0 = np.sqrt((q*q).sum(-1)); k1 = np.sqrt(((q/np.array(r, np.float32))**2).sum(-1))
    return k0*(k0-1)/np.maximum(k1, 1e-6)
def cone(p, a, b, ra, rb):
    a = np.array(a, np.float32); b = np.array(b, np.float32); ab = b-a
    t = np.clip(((p-a)@ab)/(ab@ab), 0, 1)
    return np.sqrt(((p-a-t[..., None]*ab)**2).sum(-1))-(ra+(rb-ra)*t)
def smin(a, b, k):
    h = np.clip(.5+.5*(b-a)/k, 0, 1)
    return b+(a-b)*h-k*h*(1-h)

class Anatomy:
    def __init__(s, S):
        s.S = S; h = S['head']; H = np.array([0, .62, .63])
        s.hd = lambda x, f, u: tuple(H+(np.array([x, f, u])-H)*h)         # agranda la cabeza desde la nuca
        s.sn = lambda f: .84+(f-.84)*S['snout']
        s.J = dict(hips=(0,-.55,.62), spine=(0,-.20,.72), chest=(0,.18,.62), neck=(0,.48,.62),
                   head=s.hd(0,.66,.66), jaw=s.hd(0,.80,.54))
        for n, x in (('L', 1), ('R', -1)):
            s.J |= {f'ear{n}': s.hd(x*.115,.57,.775),
                    f'armU{n}': (x*.18,.34,.46), f'armL{n}': (x*.205,.20,.30), f'hand{n}': (x*.20,.37,.075),
                    f'legU{n}': (x*.20,-.55,.50), f'legL{n}': (x*.285,-.27,.33), f'foot{n}': (x*.285,-.64,.085)}
        s.nose = s.hd(0, s.sn(1.075), .535)
        s.eye = {n: s.hd(x*.113, .832, .684) for n, x in (('L', 1), ('R', -1))}
    def trunk(s, p):
        hd, sn, b = s.hd, s.sn, s.S['belly']; h = s.S['head']
        d = ell(p, (0,-.58,.555), (.345*b,.42,.415))
        d = smin(d, ell(p, (0,-.30,.625), (.330*b,.50,.395)), .14)
        d = smin(d, ell(p, (0,-.10,.48), (.300*b,.55,.285)), .12)
        d = smin(d, ell(p, (0,.04,.60), (.255,.44,.335)), .16)
        d = smin(d, ell(p, (0,.25,.535), (.232,.37,.29)), .16)
        d = smin(d, cone(p, (0,.33,.60), hd(0,.66,.62), .225, .172*h), .12)
        d = smin(d, ell(p, hd(0,.70,.630), (.152*h,.24*h,.150*h)), .10)
        d = smin(d, cone(p, hd(0,.72,.628), hd(0,sn(1.035),.545), .138*h, .044*h), .07)
        for x in (1, -1):
            d = smin(d, ell(p, hd(x*.062, sn(.96), .525), (.044*h,.110*h,.052*h)), .055)   # belfos
            d = smin(d, ell(p, hd(x*.095, .70, .57), (.10*h,.16*h,.12*h)), .06)            # carrillos
            d = smin(d, ell(p, hd(x*.092, .755, .700), (.040*h,.085*h,.040*h)), .06)          # arco de la ceja
        d = smin(d, cone(p, s.nose, hd(0, sn(1.04), .54), .023*h, .043*h), .03)
        for x in (1, -1): d = smin(d, ell(p, tuple(np.array(s.nose)+[x*.020*h, .004, .004]), (.0165*h,.019*h,.0185*h)), .010)      # aletas de la nariz
        d = smin(d, cone(p, (0,-.86,.42), (0,-1.06,.36), .20, s.S['tail_r']+.02), .10)        # raíz de la cola
        return d
    def jaw(s, p):
        h = s.S['head']; return cone(p, s.hd(0,.76,.53), s.hd(0, s.sn(.965), .468), .088*h, .036*h)
    def limb(s, p, kind, x, part=None):
        J, k = s.J, s.S['foot']; n = 'L' if x > 0 else 'R'
        if kind == 'arm':
            A, B, C = J['armU'+n], J['armL'+n], J['hand'+n]
            up = smin(ell(p, (x*.165,.32,.46), (.105,.18,.22)), cone(p, A, B, .11, .070), .05)
            lo = cone(p, B, C, .066, .030); w = (x*.205, .455, .030)
            ft = smin(cone(p, C, w, .030, .024), ell(p, (x*.205,.445,.030), (.046,.042,.024)), .02)
        else:
            A, B, C = J['legU'+n], J['legL'+n], J['foot'+n]
            up = smin(ell(p, (x*.240,-.50,.43), (.150,.30,.32)), cone(p, A, B, .16, .100), .06)
            lo = cone(p, B, C, .098, .036); w = (x*.30, -.36, .032)
            ft = smin(cone(p, (C[0], C[1]-.03, .056), w, .034, .026), ell(p, (x*.30,-.385,.032), (.056,.060,.026)), .02)
        if part: return up, lo, ft
        return smin(smin(up, lo, .05), ft, .03)
    def digits(s):   # dedos como tubos con nudillos y yemas: hueso, eje, radios, ángulo
        k = s.S['foot']
        for kind, x in (('arm',1),('arm',-1),('leg',1),('leg',-1)):
            n = 'L' if x > 0 else 'R'; arm = kind == 'arm'
            w = (x*.205,.462) if arm else (x*.30,-.355); m, L, sp, da, R = (4,.118,.0235,.27,.90) if arm else (5,.168,.0245,.17,1.0)
            for i in range(m):
                q = i-(m-1)/2; lat = abs(q) > (1 if arm else 1.5); l = L*k*(.74 if lat else 1-.05*q*q); a = q*da*(1.25 if lat else 1); y0 = w[1]-(.030 if lat else .010)
                pt = [np.array([w[0]+q*sp+math.sin(a)*l*t, y0+math.cos(a)*l*t, z]) for t, z in ((-.16,.030),(.0,.036),(.16,.041),(.32,.040),(.50,.034),(.66,.027),(.82,.019),(.94,.016),(1.0,.016))]
                yield ('hand' if arm else 'foot')+n, pt, [R*r for r in (.012,.0165,.0168,.0138,.0142,.0118,.0140,.0118,.004)], a
    def toe_tips(s):
        for bone, pt, _, a in s.digits(): yield bone, pt[-1]+np.array([0,-.012,.006]), a
    def full(s, p):
        d = smin(s.trunk(p), s.jaw(p), .03)
        for kind, k in (('leg', .07), ('arm', .07)):
            for x in (1, -1): d = smin(d, s.limb(p, kind, x), k)
        h = s.S['head']; n = np.array(s.nose)
        for x in (1, -1):
            d = -smin(-d, ell(p, tuple(n+[x*.027*h, .024*h, .003]), (.013*h,.026*h,.011*h)), .010)   # ollares
            e = np.array(s.eye['L' if x > 0 else 'R']); r = s.S['eye']
            d = -smin(-d, np.sqrt(((p-e)**2).sum(-1))-r*.98, .012)                                  # cuenca del ojo
        d = -smin(-d, cone(p, tuple(n+[0,.036*h,-.05*h]), tuple(n+[0,.030*h,-.004]), .004, .003), .010)      # filtrum
        for x in (1, -1):                                                                             # comisura
            d = -smin(-d, cone(p, s.hd(x*.012, s.sn(1.035), .478), s.hd(x*.085, s.sn(.90), .487), .004, .004), .012)
        return d
    def grad(s, p, e=.004):
        g = np.stack([s.full(p+np.eye(3, dtype=np.float32)[i]*e)-s.full(p-np.eye(3, dtype=np.float32)[i]*e) for i in range(3)], -1)
        return g/np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
    def ao(s, p, n):
        o = 0; tot = 0
        for h, w in ((.03,1.), (.08,.8), (.17,.6), (.30,.4)):
            o = o+w*np.clip(s.full(p+n*h)/h, 0, 1); tot += w
        return np.clip(o/tot, 0, 1)*np.clip(.35+p[:, 2]*2.2+.4*np.clip(n[:, 2], 0, 1), .3, 1)

# ---------- pesos ----------
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def weights(A, p):
    f = p[:, 1]; W = {}
    e = [step(-.52,-.22,f), step(-.12,.20,f), step(.34,.56,f), step(.56,.74,f)]
    names = ['hips','spine','chest','neck','head']
    tr = [1-e[0], e[0]*(1-e[1]), e[1]*(1-e[2]), e[2]*(1-e[3]), e[3]]
    dt = A.trunk(p)
    lim = {}; rest = np.ones(len(p))
    for kind, bn in (('leg', ('legU','legL','foot')), ('arm', ('armU','armL','hand'))):
        for x, n in ((1,'L'), (-1,'R')):
            up, lo, ft = A.limb(p, kind, x, True); d = np.minimum(np.minimum(up, lo), ft)
            w = 1/(1+np.exp((d-dt-.015)/.028)); w *= step(-.02, .07, p[:, 0]*x)
            sm = np.exp(-np.stack([up, lo, ft], -1)/.018); sm /= sm.sum(-1, keepdims=True)
            for i in range(3): lim[bn[i]+n] = w*sm[:, i]
            rest = rest-w
    rest = np.clip(rest, 0, 1); dj = A.jaw(p); wj = 1/(1+np.exp((dj-dt+.004)/.008))*step(.80,.87,f)
    for nme, t in zip(names, tr): W[nme] = t*rest
    W['jaw'] = W['head']*wj; W['head'] = W['head']*(1-wj); W |= lim
    return W

# ---------- utilidades Blender ----------
to_b = lambda p: np.stack([p[..., 0], -p[..., 1], p[..., 2]], -1)
from_b = to_b
def mesh_obj(name, v, faces, W=None, uv=None, attrs=None, mat=None, smooth=True, scale=1., normals=None):
    me = bpy.data.meshes.new(name); me.from_pydata((to_b(np.asarray(v, float))*scale).tolist(), [], np.asarray(faces)[:, ::-1].tolist() if isinstance(faces, np.ndarray) else [f[::-1] for f in faces]); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    for k, a in (attrs or {}).items():
        at = me.attributes.new(k, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.asarray(a, np.float32).ravel())
    if normals is not None: me.normals_split_custom_set_from_vertices(to_b(np.asarray(normals, float)).tolist())   # normales exactas del SDF
    if W is not None: set_w(ob, W)
    if mat: me.materials.append(mat)
    return ob
def set_w(ob, W):
    M = np.stack(list(W.values()), -1); names = list(W); o = np.argsort(-M, 1)[:, :4]
    T = np.take_along_axis(M, o, 1); T /= T.sum(1, keepdims=True)
    G = [ob.vertex_groups.new(name=n) for n in names]
    for i in range(len(T)):
        for j in range(T.shape[1]):
            if T[i, j] > .004: G[o[i, j]].add([i], float(T[i, j]), 'REPLACE')
def decimate(v, f, tris):
    me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris/len(f); m.use_symmetry = True; m.symmetry_axis = 'X'
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
    V = np.empty(len(ev.vertices)*3, np.float32); ev.vertices.foreach_get('co', V)
    F = np.empty(len(ev.loop_triangles)*3, np.int32); ev.loop_triangles.foreach_get('vertices', F)
    bpy.data.objects.remove(ob); return V.reshape(-1, 3), F.reshape(-1, 3)
TEXD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'texturas_originales')
def photo(n):
    im = bpy.data.images.load(os.path.join(TEXD, n+'.jpg'), check_existing=True); w, h = im.size
    a = np.empty(w*h*4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::4, ::4, :3]**2.2
def pelt(A, p, belly, gain, bcol, src):
    # misma proyección de "piel extendida" que usa el sombreador web
    a = np.abs(np.arctan2(p[:, 0], p[:, 2]-.36))/math.pi; h, w = src.shape[:2]; t = lambda v: np.abs((v+1) % 2-1)
    c = src[(t(p[:, 1]*.55)*(h-1)).astype(int), (t(.5+a*.62)*(w-1)).astype(int)]*gain
    k = np.clip((belly-.15)/.75, 0, 1)[:, None]; return c*(1-k)+np.array(bcol)*k
def material(name, col, rough=.6, tex=None, vcol=False, rep=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    nt = m.node_tree
    if vcol: n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_name = 'tinte'; nt.links.new(n.outputs['Color'], b.inputs['Base Color'])
    if tex and not SOLO:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(TEXD, tex+'.jpg'), check_existing=True); u = nt.nodes.new('ShaderNodeUVMap'); q = nt.nodes.new('ShaderNodeMapping'); q.inputs['Scale'].default_value = (1, rep, 1)
        x = nt.nodes.new('ShaderNodeBump'); x.inputs['Strength'].default_value = .5; x.inputs['Distance'].default_value = .02
        nt.links.new(u.outputs[0], q.inputs[0]); nt.links.new(q.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], b.inputs['Base Color']); nt.links.new(n.outputs[0], x.inputs['Height']); nt.links.new(x.outputs[0], b.inputs['Normal'])
    return m

def tint(ob, c):
    at = ob.data.attributes.new('tinte', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())

# ---------- especie ----------
def fur_len(A, p):
    h = A.S['head']; n = np.array(A.nose); L = np.ones(len(p))
    L *= (.20+.80*step(.92, .36, p[:, 1]))*(.66+.34*step(.25, -.45, p[:, 1])*step(.30, .75, p[:, 2]))                                   # cara: pelo corto
    L *= step(.028, .060, np.linalg.norm((p-n)*[1, .8, 1], axis=1)/h)          # trufa desnuda
    for e in A.eye.values(): L *= .02+.98*step(A.S['eye']*1.0, A.S['eye']*1.45, np.linalg.norm(p-np.array(e), axis=1))
    for x in (1, -1):
        for k in ('arm', 'leg'):
            up, lo, ft = A.limb(p, k, x, True); lim = np.minimum(up, np.minimum(lo, ft))
            on = (lim < A.trunk(p)+.01)
            L = np.where(on, L*(.16+.84*step(.14, .46, p[:, 2])), L); L = np.where(on & (ft < np.minimum(lo, up)-.004), 0, L)
    L *= step(.050, .115, p[:, 2])+(np.abs(p[:, 0]) < .14)*(1-step(.05, .115, p[:, 2]))
    return np.clip(L, 0, 1)
def belly_mask(p, n):     # vientre claro: solo la cara inferior del tronco, nunca las patas
    x = np.abs(p[:, 0]); b = step(.05, -.60, n[:, 2])*step(.58, .36, p[:, 2])*step(.29, .16, x)*step(-.86, -.62, p[:, 1])*(1-step(.14, .28, p[:, 1])*step(.08, .14, x))
    pecho = step(.50, .36, p[:, 2])*step(.10, .30, p[:, 1])*step(.13, .05, x)*.8
    return np.maximum(np.maximum(b, pecho), step(.545, .47, p[:, 2])*step(.50, .72, p[:, 1])*(1-.55*step(.06, .13, np.abs(p[:, 0]))))
def comb_dir(A, p, n):
    c = np.zeros_like(p); c[:, 1] = -1; side = step(.05, .30, np.abs(p[:, 0]))
    c[:, 2] = -.75*side*step(.55, .1, p[:, 1])-.12
    low = step(.30, .10, p[:, 2])*(np.abs(p[:, 0]) > .13); c[:, 2] -= 1.2*low; c[:, 0] = np.sign(p[:, 0])*.12
    c -= n*(c*n).sum(-1, keepdims=True); return c/np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-6)

def build(name):
    S = SPECIES[name]; A = Anatomy(S); sc = S['scale']; vox = .0078
    ax = [np.arange(a, b, vox, dtype=np.float32) for a, b in ((-.50,.50), (-1.2,1.28), (-.02,1.12))]
    D = np.concatenate([A.full(np.stack(np.meshgrid(ax[0], sl, ax[2], indexing='ij'), -1)) for sl in np.array_split(ax[1], 12)], 1)
    v, f, _, _ = marching_cubes(D, 0, spacing=(vox,)*3); v = (v+[ax[0][0], ax[1][0], ax[2][0]]).astype(np.float32)
    # orientar caras hacia fuera
    t = v[f[:500]]; fn = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    if (fn*A.grad(t.mean(1))).sum() < 0: f = f[:, ::-1]
    print(name, 'marching cubes', len(f))
    parts = []
    TX = dict(cola='tail', oreja='skin'); FULL = not SOLO; PH = photo('ratfur' if name == 'rata' else 'mousefur') if FULL else None
    M = {k: material(f'{name}_{k}', c, r, TX.get(k), FULL and k in ('piel','pelo'), 9 if k == 'cola' else 1) for k, c, r in (('piel',(.55,.30,.27),.55), ('pelo',(.17,.12,.075),.8), ('ojo',(.006,.005,.005),.03),
         ('cola',(.36,.27,.26),.6), ('oreja',(.62,.36,.33),.55), ('una',(.75,.62,.55),.4), ('bigote',(.7,.68,.64),.4), ('diente',(.85,.62,.25),.3))}
    def surf(tris):
        V, F = decimate(v, f, tris)
        for _ in range(2): V = V-np.clip(.5*A.full(V), -.003, .003)[:, None]*A.grad(V)          # reproyecta sobre el SDF
        N = A.grad(V); return V.astype(np.float32), F, N
    dirv = A.J
    # piel base
    V, F, N = surf(S['skin_tris']); L = fur_len(A, V); ao = A.ao(V, N)
    belly = belly_mask(V, N)
    parts.append(mesh_obj(name+'_piel', V, F, weights(A, V), attrs={'_mask': np.stack([L, belly, ao], -1)}, mat=M['piel'], scale=sc, normals=N))
    if FULL: k = step(0, .22, L)[:, None]; tint(parts[-1], pelt(A, V, belly, .55, (.30,.26,.20), PH)*k+np.array([.52,.27,.24])*(1-k))
    # malla portadora del pelo (capas en GPU)
    V, F, N = surf(S['fur_tris']); L = fur_len(A, V); keep = L[F].max(1) > .02; F = F[keep]; u, inv = np.unique(F, return_inverse=True); V, N, L = V[u], N[u], L[u]; F = inv.reshape(-1, 3)
    ao = A.ao(V, N); belly = belly_mask(V, N)
    C = comb_dir(A, V, N); att = lambda c: np.stack([c[:, 0], c[:, 2], c[:, 1]], -1)     # a ejes glTF
    parts.append(mesh_obj(name+'_pelo', V, F, weights(A, V), attrs={'_mask': np.stack([L, belly, ao], -1), '_comb': att(C)}, mat=M['pelo'], scale=sc, normals=N))
    # pelos de guarda: láminas finas
    tri = V[F]; ar = np.linalg.norm(np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]), axis=1)*np.clip(L[F].mean(1), 0, 1)**(1.5 if SOLO else .35)
    NG = S['guards']*(1 if SOLO else 9); pick = rng.choice(len(F), NG, p=ar/ar.sum()); b = rng.dirichlet((1,1,1), NG).astype(np.float32)
    P = np.einsum('ij,ijk->ik', b, V[F[pick]]); n = np.einsum('ij,ijk->ik', b, N[F[pick]]); n /= np.linalg.norm(n, axis=1, keepdims=True)
    l = np.einsum('ij,ij->i', b, L[F[pick]]); bl = np.einsum('ij,ij->i', b, belly[F[pick]]); a0 = np.einsum('ij,ij->i', b, ao[F[pick]])
    c = comb_dir(A, P, n)+rng.normal(0, .13, P.shape); c -= n*(c*n).sum(-1, keepdims=True); side = np.cross(n, c); side /= np.linalg.norm(side, axis=1, keepdims=True)
    H = S['fur']*l*rng.uniform(*((1.0, 1.75) if SOLO else (.7, 1.35)), len(P)); w = .0021*(1 if name == 'rata' else 1.35); ring = []
    for t, wd in ((0,1), (.45,.8), (1,0)):
        q = P+n*(H*(.75*t-.28*t*t))[:, None]+c*(H*(.35*t+.75*t*t))[:, None]
        ring += [q-side*w*wd, q+side*w*wd] if wd else [q]
    GV = np.stack(ring, 1).reshape(-1, 3); k = np.arange(len(P))[:, None]*5
    GF = np.concatenate([k+[0,1,3], k+[0,3,2], k+[2,3,4]]); T = np.tile([0,0,.45,.45,1], len(P))
    WG = {q: np.repeat(x, 5) for q, x in weights(A, P).items()}
    parts.append(mesh_obj(name+'_guarda', GV, GF, WG, attrs={'_mask': np.stack([T, np.repeat(bl, 5), np.repeat(a0, 5)], -1), '_comb': att(np.repeat(n, 5, 0))}, mat=M['pelo'], scale=sc))
    if FULL: tint(parts[-1], np.repeat(pelt(A, P, bl, 1.25, (.42,.37,.29), PH)*rng.uniform(.7, 1.3, (len(P), 1)), 5, 0)*np.clip(.35+.8*T, 0, 1)[:, None])
    # cola anillada
    R, Q = 90, 14; V = []; UV = []; WT = {f'tail{i}': np.zeros((R+1)*(Q+1)) for i in range(NT)}; WT['hips'] = np.zeros((R+1)*(Q+1))
    base = np.array([0,-.95,.365]); tl = S['tail_len']
    axis = lambda t: base+np.array([0,-tl*t, -(.365-S['tail_r']*.9)*(1-(1-min(t*3.2,1))**2)+(S['tail_r']*-.75)*max(0,t-.3)/.7])
    for i in range(R+1):
        t = i/R; r = S['tail_r']*(1-t)**.75*(1-.12*t)+.006
        for j in range(Q+1):
            a = 2*math.pi*j/Q; V.append(axis(t)+np.array([math.cos(a)*r, 0, math.sin(a)*r])); UV.append((j/Q, t))
            k = t*NT-.5; i0 = int(np.clip(math.floor(k), 0, NT-1)); fr = np.clip(k-i0, 0, 1); q = i*(Q+1)+j
            WT[f'tail{i0}'][q] += 1-fr; WT[f'tail{min(i0+1, NT-1)}'][q] += fr
    F = np.array([[i*(Q+1)+j, i*(Q+1)+j+1, (i+1)*(Q+1)+j+1, (i+1)*(Q+1)+j] for i in range(R) for j in range(Q)])
    parts.append(mesh_obj(name+'_cola', V, F, WT, uv=UV, mat=M['cola'], scale=sc))
    for i in range(NT): A.J[f'tail{i}'] = tuple(axis(i/NT))
    # orejas: concha con grosor y borde enrollado
    V = []; F = []; UV = []; WE = {'earL': [], 'earR': []}; ew, eh = S['ear']; NR, NA = 22, 64
    for n_, x in (('L', 1), ('R', -1)):
        o = np.array(A.J['ear'+n_]); up = np.array([x*.80,-.24,.66]); up /= np.linalg.norm(up)
        out = np.array([x*.52,.80,-.04]); out -= up*(out@up); out /= np.linalg.norm(out); sd = np.cross(up, out)
        for lay in (0, 1):
            st = len(V)
            for i in range(NR+1):
                for j in range(NA):
                    r = i/NR; a = 2*math.pi*j/NA; X = math.sin(a)*r; Y = -math.cos(a)*r
                    yy = (Y+1)/2; nar = .50+.50*step(0,.45,yy); cup = .62*(X*X)*nar+.50*(1-yy)**2+.05*math.sin(X*2.2+yy*3)
                    roll = .13*step(.80,1,r)*step(.05,.4,yy); g2 = lambda u, v, su, sv: math.exp(-(u/su)**2-(v/sv)**2)
                    roll += .20*g2(X*x+.30-.5*(yy-.45), yy-.42, .085, .17)+.24*g2(X*x-.40, yy-.27, .13, .12)+.12*g2(X*x+.05, yy-.62, .30, .055)-.42*g2(X*x-.04, yy-.32, .15, .13)     # antihélix, trago y concha
                    th = .050*(1-r**6)*(1-.5*yy)+.005
                    q = o-up*.035+sd*(X*ew*nar)+up*(yy*eh*2*.92)+out*((cup+roll-.42)*ew*.85+(th*ew*.9 if lay else -th*ew*.9))
                    V.append(q); UV.append((.5+X*x*.5, yy))
                    for m in WE: WE[m].append(1. if m == 'ear'+n_ else 0.)
            for i in range(NR):
                for j in range(NA):
                    q = [st+i*NA+j, st+i*NA+(j+1) % NA, st+(i+1)*NA+(j+1) % NA, st+(i+1)*NA+j]
                    F.append(q if (lay == 0) else q[::-1])
    parts.append(mesh_obj(name+'_oreja', V, F, {k: np.array(a) for k, a in WE.items()}, uv=UV, mat=M['oreja'], scale=sc))
    V = []; F = []; ow = []; ND = 12
    for bone, pt, rr, a in A.digits():
        s0 = len(V); sd = np.array([math.cos(a), -math.sin(a), 0]); K = len(pt)
        for q_, r_ in zip(pt, rr):
            for j in range(ND): b_ = 2*math.pi*j/ND; V.append(q_+sd*math.cos(b_)*r_+np.array([0,0,1])*math.sin(b_)*r_*.92); ow.append(bone)
        for i in range(K-1):
            for j in range(ND): F.append([s0+i*ND+j, s0+(i+1)*ND+j, s0+(i+1)*ND+(j+1) % ND, s0+i*ND+(j+1) % ND])
        F.append([s0+(K-1)*ND+j for j in range(ND)])
    V = np.array(V); parts.append(mesh_obj(name+'_dedo', V, F, {b_: np.array([1. if o == b_ else 0. for o in ow]) for b_ in dict.fromkeys(ow)}, attrs={'_mask': np.stack([np.zeros(len(V)), np.zeros(len(V)), np.clip(.55+V[:, 2]*11, 0, 1)], -1)}, mat=M['piel'], scale=sc))
    # esferas, garras, dientes, bigotes
    def sphere(c, r, nu=24, nv=16):
        vv = [np.array(c)+r*np.array([math.sin(math.pi*i/nv)*math.cos(2*math.pi*j/nu), math.sin(math.pi*i/nv)*math.sin(2*math.pi*j/nu), math.cos(math.pi*i/nv)]) for i in range(nv+1) for j in range(nu)]
        return vv, [[i*nu+j, i*nu+(j+1) % nu, (i+1)*nu+(j+1) % nu, (i+1)*nu+j][::-1] for i in range(nv) for j in range(nu)]
    V = []; F = []
    for n_ in 'LR':
        a, b_ = sphere(A.eye[n_], S['eye']); F += [[q+len(V) for q in t] for t in b_]; V += a
    parts.append(mesh_obj(name+'_ojo', V, F, {'head': np.ones(len(V))}, mat=M['ojo'], scale=sc))
    V = []; F = []; owner = []
    for bone, tip, a in A.toe_tips():
        d = np.array([math.sin(a), 1, 0]); l = .032 if bone.startswith('foot') else .022; s0 = len(V); sd = np.array([d[1], -d[0], 0])
        for t, r in ((-.2,.0070), (.45,.0045)):
            for j in range(6): V.append(tip+d*l*t+np.array([0,0,.004+.006*t])+sd*math.cos(j*math.pi/3)*r+np.array([0,0,1])*math.sin(j*math.pi/3)*r); owner.append(bone)
        V.append(tip+d*l+np.array([0,0,-.012])); owner.append(bone)
        for j in range(6): k = (j+1) % 6; F += [[s0+j, s0+6+j, s0+6+k, s0+k], [s0+6+j, s0+12, s0+6+k]]
    parts.append(mesh_obj(name+'_una', V, F, {b_: np.array([1. if o == b_ else 0. for o in owner]) for b_ in dict.fromkeys(owner)}, mat=M['una'], scale=sc))
    V = []; F = []; ow = []; h = S['head']
    for x in (1, -1):
        for bone, c0, l in (('head', A.hd(x*.0085, A.sn(1.005), .492), -.018*h), ('jaw', A.hd(x*.0075, A.sn(.988), .468), .026*h)):
            s0 = len(V); c0 = np.array(c0)
            for t, r in ((0,1.), (1,.8)):
                for a_, b_ in ((-1,-1),(1,-1),(1,1),(-1,1)): V.append(c0+np.array([a_*.0075*h*r, b_*.005*h*r-.010*t*(l < 0), l*t])); ow.append(bone)
            F += [[s0+i, s0+(i+1) % 4, s0+4+(i+1) % 4, s0+4+i] for i in range(4)]+[[s0+4,s0+5,s0+6,s0+7]]
    parts.append(mesh_obj(name+'_diente', V, F, {b_: np.array([1. if o == b_ else 0. for o in ow]) for b_ in ('head','jaw')}, mat=M['diente'], smooth=False, scale=sc))
    V = []; F = []; TT = []
    for x in (1, -1):
        for row in range(5):
            for col in range(6):
                p0 = np.array([[x*(.070+.012*col)*h, 0, 0]])+np.array([A.hd(0, A.sn(1.025-.034*col), .578-.019*row)]); p0 = p0.astype(np.float32)
                for _ in range(4): p0 = p0-A.full(p0)[:, None]*A.grad(p0)
                p0 = p0[0]; l = S['whisk']*(.22+.168*col)*rng.uniform(.82, 1.08)
                d = np.array([x*(.80+.05*col), .62-.24*col+rng.normal(0,.09), .62-.30*row+rng.normal(0, .10)]); d /= np.linalg.norm(d); g = np.array([x*.02,-.46,-.10+.06*(1.5-row)]); s0 = len(V); K = 9
                for i in range(K):
                    t = i/(K-1); c = p0+d*l*t+g*l*t*t; r = .0021*(1-t)**1.2+.00025; e1 = np.cross(d, [0,0,1]); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
                    for j in range(3): V.append(c+r*(e1*math.cos(j*2.0944)+e2*math.sin(j*2.0944))); TT.append((t, 0, 1))
                for i in range(K-1):
                    for j in range(3): F.append([s0+i*3+j, s0+i*3+(j+1) % 3, s0+i*3+3+(j+1) % 3, s0+i*3+3+j])
    parts.append(mesh_obj(name+'_bigote', V, F, {'head': np.ones(len(V))}, attrs={'_mask': TT}, mat=M['bigote'], scale=sc))
    # esqueleto: todos los huesos con rotación de reposo identidad (facilita la animación procedural)
    par = dict(hips=None, spine='hips', chest='spine', neck='chest', head='neck', jaw='head', tail0='hips')
    for n_ in 'LR': par |= {'ear'+n_: 'head', 'armU'+n_: 'chest', 'armL'+n_: 'armU'+n_, 'hand'+n_: 'armL'+n_, 'legU'+n_: 'hips', 'legL'+n_: 'legU'+n_, 'foot'+n_: 'legL'+n_}
    for i in range(1, NT): par[f'tail{i}'] = f'tail{i-1}'
    arm = bpy.data.armatures.new(name+'_esqueleto'); ao_ = bpy.data.objects.new(name, arm); bpy.context.collection.objects.link(ao_)
    bpy.context.view_layer.objects.active = ao_; bpy.ops.object.mode_set(mode='EDIT')
    for bn in par:
        eb = arm.edit_bones.new(bn); h_ = to_b(np.array(A.J[bn], float))*sc; eb.head = h_.tolist(); eb.tail = (h_+[0,.05*sc,0]).tolist(); eb.roll = 0
    for bn, q in par.items():
        if q: arm.edit_bones[bn].parent = arm.edit_bones[q]
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob in parts:
        ob.parent = ao_; m = ob.modifiers.new('Esqueleto', 'ARMATURE'); m.object = ao_
    bpy.ops.object.select_all(action='DESELECT'); ao_.select_set(True); [o.select_set(True) for o in parts]
    if SOLO: bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_attributes=True, export_yup=True,
        export_animations=False, export_skins=True, export_materials='EXPORT', export_def_bones=False, export_rest_position_armature=True)
    print(name, 'tris', sum(len(o.data.loop_triangles) or len(o.data.polygons) for o in parts), '-> '+OUT)
    return ao_

bpy.ops.wm.read_factory_settings(use_empty=True)
if SOLO: build(SOLO)
else: build('rata').location = (-.5, 0, 0); o = build('raton'); o.location = (.75, -1.0, 0); o.rotation_euler.z = -.5
sc = bpy.context.scene
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75,.78,.82,1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sun.data.energy = 3; sun.data.angle = .2; sun.rotation_euler = (.7,.25,.6); sc.collection.objects.link(sun)
me = bpy.data.meshes.new('suelo'); me.from_pydata([(-20,-20,0),(20,-20,0),(20,20,0),(-20,20,0)], [], [(0,1,2,3)]); g = bpy.data.objects.new('suelo', me); sc.collection.objects.link(g); me.materials.append(material('suelo', (.62,.50,.36), .9))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
from mathutils import Vector
def look(p, t): cam.location = p; cam.rotation_euler = (Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
look((5.2,-3.6,2.2), (.2,-.1,.4))
if not SOLO: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/roedores.blend', compress=True)
if RENDER:
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.render.resolution_x = 1280; sc.render.resolution_y = 720
    look((1.9,-5.0,1.5) if not SOLO else (3,-4,1.7), (.15,-.55,.42)); sc.render.filepath = f'{OUT}/render.png'; bpy.ops.render.render(write_still=True)
