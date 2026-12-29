"""Geometry helpers for handhelds: lofts, sweeps and a small GLB writer."""
import sys, json, struct, math
import numpy as np

rng = np.random.default_rng(7)
def hexc(h): h = h.lstrip("#"); c = np.array([int(h[i:i+2], 16)/255 for i in (0, 2, 4)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def unit(v): v = np.asarray(v, float); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Prop:
    def __init__(s, name): s.name, s.mats, s.tris = name, {}, {}
    def mat(s, name, metal, rough, emit=None, strength=1.): s.mats[name] = (metal, rough, emit, strength); s.tris[name] = []
    def tri(s, m, P, C): s.tris[m].append((np.asarray(P, float), np.asarray(C, float)))
    def loft(s, m, rings, paint, caps=True):
        """rings: (n, k, 3). paint(point, ring parameter, around parameter) -> rgb"""
        R = np.asarray(rings, float); n, k = R.shape[:2]
        def q(*ix):
            P = np.array([R[i, j % k] for i, j in ix]); C = np.array([paint(R[i, j % k], i/(n-1), j/k) for i, j in ix]); s.tri(m, P, C)
        for i in range(n-1):
            for j in range(k): q((i, j), (i, j+1), (i+1, j+1)); q((i, j), (i+1, j+1), (i+1, j))
        if caps:
            for e, flip in ((0, 1), (n-1, 0)):
                c = R[e].mean(0)
                for j in range(k):
                    a, b = R[e, j], R[e, (j+1) % k]; P = (c, b, a) if flip else (c, a, b); s.tri(m, P, [paint(x, e/(n-1), j/k) for x in P])
    def sweep(s, m, pts, rad, k, paint, side=(1, 0, 0), flat=1., caps=True):
        P = np.asarray(pts, float); T = unit(np.gradient(P, axis=0)); X = unit(np.asarray(side, float)-T*(T@np.asarray(side, float))[:, None]); Y = np.cross(T, X)
        a = np.arange(k)*2*math.pi/k; r = np.broadcast_to(rad, len(P))
        s.loft(m, P[:, None]+r[:, None, None]*(np.cos(a)[None, :, None]*X[:, None]+flat*np.sin(a)[None, :, None]*Y[:, None]), paint, caps)
    def write(s, path):
        blob = bytearray(); views, acc, prims, mats = [], [], [], []
        def put(a, ty, mm=False):
            views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=34962)); blob.extend(a.tobytes()); d = dict(bufferView=len(views)-1, componentType=5126, count=len(a), type=ty)
            if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
            acc.append(d); return len(acc)-1
        count = 0
        for name, T in s.tris.items():
            P = np.array([t[0] for t in T]); C = np.array([t[1] for t in T]); N = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); ok = np.linalg.norm(N, axis=1) > 1e-10; P, C, N = P[ok], C[ok], unit(N[ok])
            # smooth across shallow angles only: painted facets keep crisp edges
            from collections import defaultdict
            g = defaultdict(list); K = np.round(P*5e4).astype(int)
            for i in range(len(P)):
                for j in range(3): g[tuple(K[i, j])].append(i)
            NN = np.array([[unit(sum(N[o] for o in g[tuple(K[i, j])] if N[o]@N[i] > .8)) for j in range(3)] for i in range(len(P))])
            f = lambda a: a.reshape(-1, 3).astype(np.float32); count += len(P)
            prims.append(dict(attributes=dict(POSITION=put(f(P), "VEC3", True), NORMAL=put(f(NN), "VEC3"), COLOR_0=put(f(np.clip(C, 0, 1)), "VEC3")), material=len(mats)))
            metal, rough, emit, st = s.mats[name]; d = dict(name=name, pbrMetallicRoughness=dict(metallicFactor=metal, roughnessFactor=rough))
            if emit is not None: d.update(emissiveFactor=[float(x) for x in emit], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=st)))
            mats.append(d)
        doc = dict(asset=dict(version="2.0", generator="Grieta Eterna prop builder", extras=dict(ekza_handheld_v1=dict(bone="rightHand", offset=[0, 0, 0], rotation_degrees=[0, 0, 0], scale=1))), scene=0, scenes=[dict(nodes=[0])],
                   nodes=[dict(name=s.name, mesh=0)], meshes=[dict(name=s.name, primitives=prims)], materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))], extensionsUsed=["KHR_materials_emissive_strength"])
        js = json.dumps(doc, separators=(",", ":")).encode(); js += b" "*(-len(js) % 4)
        open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28+len(js)+len(blob))+struct.pack("<II", len(js), 0x4E4F534A)+js+struct.pack("<II", len(blob), 0x004E4942)+bytes(blob)); print(s.name, count, "tris", (len(blob)+len(js))//1024, "KB")

def shade(a, b, axis=1, lo=0., hi=1., wob=.05):
    a, b = hexc(a), hexc(b)
    def f(p, t, u):
        x = np.clip((p[axis]-lo)/(hi-lo), 0, 1)+wob*math.sin(p[1]*61+p[0]*37+p[2]*23); return a+(b-a)*np.clip(x, 0, 1)
    return f
def ell(y, rx, rz, k=10, c=(0, 0)): a = np.arange(k)*2*math.pi/k; return np.stack([c[0]+rx*np.sin(a), np.full(k, y), c[1]+rz*np.cos(a)], 1)
def ball(p, m, c, r, paint, k=10, n=6, sx=1., sz=1.):
    t = np.linspace(.02, math.pi-.02, n); p.loft(m, [ell(c[1]-r*math.cos(x), r*math.sin(x)*sx, r*math.sin(x)*sz, k, (c[0], c[2])) for x in t], paint)
def plate(p, m, poly, d, paint, ax="z", at=0., bevel=.72):
    """Bevelled extrusion of a star-shaped outline, given in the XY plane."""
    q = np.asarray(poly, float); c = q.mean(0); mk = lambda k, z: np.stack([c[0]+(q[:, 0]-c[0])*k, c[1]+(q[:, 1]-c[1])*k, np.full(len(q), z)], 1)
    R = [mk(bevel, at-d), mk(1, at-d*.35), mk(1, at+d*.35), mk(bevel, at+d)]
    R = [r if ax == "z" else r[:, [2, 1, 0]] for r in R]
    if ax != "z": R = [r[::-1] for r in R]
    p.loft(m, R, paint)
