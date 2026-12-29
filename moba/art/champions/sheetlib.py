"""Build a rigged champion from a four-view turnaround sheet.

Geometry is authored in the pose of the sheet from measured cross sections
(metres, +Z up, facing +Y, the character's left at -X), painted by projecting
the four drawings onto it, and finally un-posed into the T pose used by the
shared humanoid motion library. Plain Python: numpy, numba, opencv, xatlas.
"""
import gzip, json, math, os
import numpy as np, cv2
from numba import njit
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

MH = os.environ.get("MAKEHUMAN_DATA", "/opt/mhdata"); TAU = math.tau
FINGERS = {"index": "Index", "middle": "Middle", "ring": "Ring", "pinky": "Little"}
def _bones():
    rows = [("hips", None, "pelvis"), ("spine", "hips", "spine_01"), ("chest", "spine", "spine_02"),
            ("upperChest", "chest", "spine_03"), ("neck", "upperChest", "neck_01"), ("head", "neck", "head")]
    for s, S in (("l", "left"), ("r", "right")):
        rows += [(S+"Shoulder", "upperChest", "clavicle_"+s), (S+"UpperArm", S+"Shoulder", "upperarm_"+s), (S+"LowerArm", S+"UpperArm", "lowerarm_"+s), (S+"Hand", S+"LowerArm", "hand_"+s)]
        for f, F in FINGERS.items():
            p = S+"Hand"
            for i, seg in ((1, "Proximal"), (2, "Intermediate"), (3, "Distal")): rows.append((S+F+seg, p, f"{f}_0{i}_{s}")); p = S+F+seg
        p = S+"Hand"
        for i, seg in ((1, "Metacarpal"), (2, "Proximal"), (3, "Distal")): rows.append((S+"Thumb"+seg, p, f"thumb_0{i}_{s}")); p = S+"Thumb"+seg
    for s, S in (("l", "left"), ("r", "right")):
        rows += [(S+"UpperLeg", "hips", "thigh_"+s), (S+"LowerLeg", S+"UpperLeg", "calf_"+s), (S+"Foot", S+"LowerLeg", "foot_"+s), (S+"Toes", S+"Foot", "ball_"+s)]
    return rows
BONES = _bones(); B = {n: i for i, (n, _, _) in enumerate(BONES)}; PARENT = [B[p] if p else -1 for _, p, _ in BONES]; NB = len(BONES)

def smooth(a, b, x): t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1); return t*t*(3-2*t)
def norm(v): v = np.asarray(v, float); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def rot(axis, deg):
    a = {"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis] if isinstance(axis, str) else norm(axis); return cv2.Rodrigues(np.array(a, float)*math.radians(deg))[0]
def rot_between(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = float(a@b); s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-8 else cv2.Rodrigues(v/s*math.atan2(s, c))[0]
def onehot(n, bone): W = np.zeros((n, NB)); W[:, B[bone]] = 1; return W
def under(i, root):
    while i >= 0:
        if i == root: return True
        i = PARENT[i]
    return False

# ------------------------------------------------------------ anatomy source
class Human:
    """CC0 MakeHuman base mesh: only heads and hands are taken from it."""
    def __init__(self, targets):
        V, faces, fg, g = [], [], [], None
        for line in open(f"{MH}/3dobjs/base.obj"):
            if line.startswith("v "): V.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("g "): g = line[2:].strip()
            elif line.startswith("f "):
                i = [int(t.split("/")[0])-1 for t in line.split()[1:]]
                faces.append(i[:3] if len(i) == 4 and i[3] == i[0] else i); fg.append(g)
        V = np.array(V)
        for t, w in targets.items():
            with gzip.open(f"{MH}/targets/{t}.target.gz", "rt") as f:
                for line in f:
                    p = line.split()
                    if len(p) == 4 and not line.startswith("#"): V[int(p[0])] += w*np.array([float(x) for x in p[1:]])
        V = np.stack([-V[:, 0], V[:, 2], V[:, 1]], 1); vg = json.load(open(f"{MH}/mesh_metadata/basemesh_vertex_groups.json"))
        cube = lambda n: np.mean([V[i] for a, b in vg[n] for i in range(a, b+1)], 0); rig = json.load(open(f"{MH}/rigs/standard/rig.game_engine.json"))
        J = np.array([cube(rig[m]["head"]["cube_name"]) if rig[m]["head"].get("cube_name") else V[rig[m]["head"]["vertex_index"]] for _, _, m in BONES])
        ww = json.load(open(f"{MH}/rigs/standard/weights.game_engine.json"))["weights"]; W = np.zeros((len(V), NB))
        for n, i in B.items():
            for vi, w in ww.get(BONES[i][2], []): W[int(vi), i] += w
        for vi, w in ww.get("Root", []): W[int(vi), 0] += w
        W[W.sum(1) < 1e-6, B["head"]] = 1; W /= W.sum(1, keepdims=True); fg = np.array(fg)
        body = np.unique([i for f, g in zip(faces, fg) if g == "body" for i in f]); s = 1.85/np.ptp(V[body, 2]); z0 = V[body, 2].min(); off = np.array([0, 0, z0])
        self.V, self.J, self.W, self.faces, self.fg = (V-off)*s, (J-off)*s, W, faces, fg; self.body = body
        self.marks = {n: (cube("joint-"+n)-off)*s for n in ("l-eye", "r-eye", "mouth", "jaw", "neck", "head-2")}
    def sub(self, keep, group="body"):
        F = [f for f, g in zip(self.faces, self.fg) if g == group and all(keep[i] for i in f)]; ids = np.unique([i for f in F for i in f]); m = {int(a): b for b, a in enumerate(ids)}
        V = self.V[ids].copy(); F = [[m[i] for i in f] for f in F]; return outward(V, F), F if outward.ok else [f[::-1] for f in F], ids
def outward(V, F):
    c = V.mean(0); s = sum(np.dot(np.cross(V[f[1]]-V[f[0]], V[f[2]]-V[f[0]]), V[f].mean(0)-c) for f in F); outward.ok = s > 0; return V

# ------------------------------------------------------------ parts
class Part:
    """mat = (roughness, metalness). `views` limits which drawings may paint
    it; `proj` maps points to an explicit (view, u, z) instead."""
    def __init__(self, name, V, F, W=None, mat=(.8, 0.), views=None, proj=None, density=1., colour=None, grp=None, shift=None, tint=None, full=True):
        self.name, self.V, self.F, self.W, self.mat, self.views, self.proj, self.density, self.colour = name, np.asarray(V, float), [list(f) for f in F], W, mat, views, proj, density, colour; self.grp = grp or name; self.shift = shift or {}; self.tint = tint; self.full = full; self.flat = False; self.prefer = {}; self.inner = 0; self.dark = .38
    def copy(self): import copy; p = copy.copy(self); p.V = self.V.copy(); p.F = [list(f) for f in self.F]; p.W = None if self.W is None else self.W.copy(); return p
    def xf(self, R=None, t=(0, 0, 0), s=1.): V = self.V*s; self.V = (V if R is None else V@np.asarray(R).T)+np.asarray(t, float); return self
    def mirror(self):
        p = self.copy(); p.V = p.V*[-1, 1, 1]; p.F = [f[::-1] for f in p.F]; p.name += "_m"; p.grp += "_m"
        if p.W is not None:
            for n, i in B.items(): p.W[:, B[n.replace("left", "#").replace("right", "left").replace("#", "right")]] = self.W[:, i]
        return p
    def tris(self): return np.array([[f[0], f[k], f[k+1]] for f in self.F for k in range(1, len(f)-1)], int)

def grid_faces(nu, nv, closed):
    return [[i*nv+j, i*nv+(j+1) % nv, (i+1)*nv+(j+1) % nv, (i+1)*nv+j] for i in range(nu-1) for j in range(nv if closed else nv-1)]
def vnormals(V, F):
    N = np.zeros_like(V)
    for f in F: q = V[f]; N[f] += np.cross(q[1]-q[0], q[2]-q[0]) if len(f) == 3 else np.cross(q[2]-q[0], q[3]-q[1])
    return norm(N)
def shell(p, t):
    """Give an open sheet an inner side and closed borders."""
    from collections import Counter
    n = len(p.V); N = vnormals(p.V, p.F); V = np.concatenate([p.V, p.V-N*t]); ed = Counter((a, b) for f in p.F for a, b in zip(f, f[1:]+f[:1]))
    F = p.F+[[i+n for i in f[::-1]] for f in p.F]+[[b, a, a+n, b+n] for a, b in ed if (b, a) not in ed]
    p.V, p.F, p.inner = V, F, n
    if p.W is not None: p.W = np.concatenate([p.W, p.W])
    if getattr(p, "uvw", None) is not None: p.uvw = np.concatenate([p.uvw, p.uvw])
    return p
def table(rows, zs):
    """Shape-preserving interpolation of a measured table keyed by column 0."""
    r = np.array(sorted(rows), float); return np.stack([PchipInterpolator(r[:, 0], r[:, k], extrapolate=True)(np.clip(zs, r[0, 0], r[-1, 0])) for k in range(1, r.shape[1])], 1)

def loft(name, rows, zs, n=40, a=None, e=2.3, fold=None, thick=0., cap=False, **kw):
    """Rings of superellipses. rows: (z, half width, y back, y front[, x centre]).
    Angle 0 is the front, positive to the character's right (+X); `a` is an
    (a0, a1) opening in degrees, or a function of z returning it."""
    zs = np.asarray(zs, float); T = table(rows, zs); P = []; closed = a is None; UV = []
    for z, t in zip(zs, T):
        w, yb, yf = t[:3]; xc = t[3] if len(t) > 3 else 0.
        if closed: th = np.arange(n)/n*TAU
        else: a0, a1 = a(z) if callable(a) else a; th = np.radians(np.linspace(a0, a1, n))
        s, c = np.sin(th), np.cos(th); ee = e(z) if callable(e) else e; k = (np.abs(s)**ee+np.abs(c)**ee)**(-1/ee); h = (yf-yb)/2
        r = fold(z, th) if fold is not None else 0.
        P.append(np.stack([xc+s*(k*w+r), (yf+yb)/2+c*(k*h+r), np.full(n, z)], 1)); UV.append(np.stack([th, np.full(n, z)], 1))
    F = grid_faces(len(zs), n, closed)
    if zs[-1] < zs[0]: F = [f[::-1] for f in F]
    F = [f[::-1] for f in F]      # th grows towards +X from the front: clockwise from above
    P = np.concatenate(P)
    if cap: F += [list(range(n)), list(range((len(zs)-1)*n, len(zs)*n))[::-1]] if zs[-1] > zs[0] else [list(range(n))[::-1], list(range((len(zs)-1)*n, len(zs)*n))]
    p = Part(name, P, F, **kw); p.uvw = np.concatenate(UV); return shell(p, thick) if thick else p

def catmull(P, samples, closed=False):
    P = np.asarray(P, float); n = len(P); out = []
    for t in np.linspace(0, n if closed else n-1, samples, endpoint=not closed):
        i = int(min(t, n-1 if closed else n-2)); f = t-i; g = (lambda k: P[k % n]) if closed else (lambda k: P[min(max(k, 0), n-1)]); a, b, c, d = g(i-1), g(i), g(i+1), g(i+2)
        out.append(.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3))
    return np.array(out)

def tube(name, pts, m=None, n=16, up=(0, 1, 0), cap=True, thick=0., fold=None, e=2., closed=False, **kw):
    """Tube through (x, y, z, r1, r2): r2 along `up`, r1 across it."""
    P = np.asarray(pts, float)
    if P.shape[1] == 4: P = np.concatenate([P, P[:, 3:4]], 1)
    if m: P = catmull(P, m, closed)
    C = P[:, :3]; T = norm(np.roll(C, -1, 0)-np.roll(C, 1, 0)) if closed else norm(np.gradient(C, axis=0)); th = np.arange(n)/n*TAU; V = []
    k = (np.abs(np.cos(th))**e+np.abs(np.sin(th))**e)**(-1/e)
    for i, (c, t) in enumerate(zip(P, T)):
        e2 = norm(np.asarray(up, float)-t*np.dot(up, t)); e1 = np.cross(e2, t); f = fold(i/(len(P)-1), th) if fold else 0.
        V.append(c[:3]+np.outer(np.cos(th)*(k*c[3]+f), e1)+np.outer(np.sin(th)*(k*c[4]+f), e2))
    F = [f[::-1] for f in grid_faces(len(P), n, True)]
    if closed: F += [[(len(P)-1)*n+(j+1) % n, (len(P)-1)*n+j, j, (j+1) % n][::1] for j in range(n)]
    elif cap and not thick: F += [list(range(n)), list(range((len(P)-1)*n, len(P)*n))[::-1]]
    p = Part(name, np.concatenate(V), F, **kw); outward(p.V, p.F)
    if not outward.ok: p.F = [f[::-1] for f in p.F]
    p.arc = np.repeat(np.linspace(0, 1, len(P)), n); return shell(p, thick) if thick else p

def prism(name, poly, depth, bevel=0., **kw):
    """Outline (x, z) extruded along +Y with a bevelled front."""
    p = np.asarray(poly, float); n = len(p); x, z = p.T
    if np.sum(x*np.roll(z, -1)-np.roll(x, -1)*z) < 0: p = p[::-1]
    e = np.roll(p, -1, 0)-np.roll(p, 1, 0); q = p+norm(np.stack([-e[:, 1], e[:, 0]], 1))*bevel; o = np.zeros(n)
    V = np.concatenate([np.stack([p[:, 0], o, p[:, 1]], 1), np.stack([p[:, 0], o+depth-bevel, p[:, 1]], 1), np.stack([q[:, 0], o+depth, q[:, 1]], 1)])
    F = [[k*n+i, k*n+(i+1) % n, (k+1)*n+(i+1) % n, (k+1)*n+i] for k in (0, 1) for i in range(n)]; c = q.mean(0); V = np.concatenate([V, [[c[0], depth, c[1]]]])
    F += [[2*n+i, 2*n+(i+1) % n, 3*n] for i in range(n)]+[list(range(n))[::-1]]; r = Part(name, V, F, **kw); outward(r.V, r.F[:2*n]); r.flat = True
    if not outward.ok: r.F = [f[::-1] for f in r.F]
    return r
def lathe(name, prof, n=20, axis="Z", **kw):
    prof = np.asarray(prof, float); th = np.arange(n)/n*TAU; V = np.stack([np.outer(prof[:, 0], np.cos(th)), np.outer(prof[:, 0], np.sin(th)), np.repeat(prof[:, 1:2], n, 1)], -1).reshape(-1, 3); F = grid_faces(len(prof), n, True)
    if prof[0, 0] > 1e-5: F.append(list(range(n))[::-1])
    if prof[-1, 0] > 1e-5: F.append([(len(prof)-1)*n+j for j in range(n)])
    if axis == "Y": V = V[:, [0, 2, 1]]
    if axis == "X": V = V[:, [2, 1, 0]]
    p = Part(name, V, F, **kw); outward(p.V, p.F)
    if not outward.ok: p.F = [f[::-1] for f in p.F]
    return p
def box(name, s, bevel=.004, **kw): x, z = s[0]/2, s[2]/2; return prism(name, [(-x, -z), (x, -z), (x, z), (-x, z)], s[1], bevel, **kw)
def ball(name, c, r, n=16, **kw):
    t = np.linspace(-math.pi/2, math.pi/2, max(6, n//2)); return lathe(name, np.stack([np.cos(t), np.sin(t)], 1), n, **kw).xf(np.diag(np.broadcast_to(r, 3).astype(float)), c)
def place(p, t, n=(0, 1, 0), up=(0, 0, 1)):
    n = norm(n); x = norm(np.cross(n, up)); return p.xf(np.stack([x, n, np.cross(x, n)], 1), t)
def fleur(name, h, depth=.012, w=.9, **kw):
    half = [(0, 0), (.12, 0), (.10, .16), (.30, .22), (.12, .30), (.34, .30), (.50, .46), (.44, .64), (.30, .50), (.17, .46), (.20, .66), (.12, .84), (0, 1.02)]
    return prism(name, [(x*h*w, z*h) for x, z in half]+[(-x*h*w, z*h) for x, z in half[1:-1][::-1]], depth, depth*.35, **kw)
def simplify(p, target):
    import fast_simplification as fs
    T = p.tris()
    if len(T) <= target: p.F = T.tolist(); return p
    v, f = fs.simplify(p.V.astype(np.float32), T.astype(np.int32), target_count=int(target), agg=3); d, i = cKDTree(p.V).query(v, k=3); w = 1/(d*d+1e-10); w /= w.sum(1, keepdims=True)
    if p.W is not None: p.W = (p.W[i]*w[..., None]).sum(1)
    p.V, p.F = v.astype(float), f.tolist(); return p

# ------------------------------------------------------------ warping heads
def tps(src, dst, X, lam=0.):
    src, dst = np.asarray(src, float), np.asarray(dst, float); n = len(src); K = np.linalg.norm(src[:, None]-src[None], axis=-1)+np.eye(n)*lam; P = np.c_[np.ones(n), src]
    A = np.block([[K, P], [P.T, np.zeros((4, 4))]]); C = np.linalg.solve(A+np.eye(n+4)*1e-9, np.r_[dst, np.zeros((4, 3))]); out = np.zeros_like(X)
    for k in range(0, len(X), 4000): x = X[k:k+4000]; out[k:k+4000] = np.linalg.norm(x[:, None]-src[None], axis=-1)@C[:n]+np.c_[np.ones(len(x)), x]@C[n:]
    return out

# ------------------------------------------------------------ rasteriser
@njit(cache=True)
def _raster(X, Y, D, T, Hh, Ww, zb, fid, bary):
    for t in range(len(T)):
        a, b, c = T[t]; x0, y0, x1, y1, x2, y2 = X[a], Y[a], X[b], Y[b], X[c], Y[c]; area = (x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(area) < 1e-9: continue
        for y in range(max(0, int(np.ceil(min(y0, y1, y2)))), min(Hh-1, int(np.floor(max(y0, y1, y2))))+1):
            for x in range(max(0, int(np.ceil(min(x0, x1, x2)))), min(Ww-1, int(np.floor(max(x0, x1, x2))))+1):
                w1 = ((x-x0)*(y2-y0)-(x2-x0)*(y-y0))/area; w2 = ((x1-x0)*(y-y0)-(x-x0)*(y1-y0))/area; w0 = 1-w1-w2
                if w0 < -1e-6 or w1 < -1e-6 or w2 < -1e-6: continue
                d = w0*D[a]+w1*D[b]+w2*D[c]
                if d > zb[y, x]: zb[y, x] = d; fid[y, x] = t; bary[y, x, 0] = w0; bary[y, x, 1] = w1; bary[y, x, 2] = w2
def raster(X, Y, D, T, H, W):
    zb = np.full((H, W), -1e9); fid = np.full((H, W), -1, np.int64); ba = np.zeros((H, W, 3)); _raster(X.astype(float), Y.astype(float), D.astype(float), T.astype(np.int64), H, W, zb, fid, ba); return zb, fid, ba

# view -> (axis for image right, axis towards the camera)
AXES = {"front": (np.array([-1., 0, 0]), np.array([0, 1., 0])), "left": (np.array([0, -1., 0]), np.array([-1., 0, 0])), "back": (np.array([1., 0, 0]), np.array([0, -1., 0])), "right": (np.array([0, 1., 0]), np.array([1., 0, 0]))}
PPM = 1024/2.05
def uv_of(P, view, k=2): r = AXES[view][0]; return k*(512+(P@r)*PPM), k*(1012-P[:, 2]*PPM)

def edge_x(rows, e, x):
    """Opening angle (degrees) at which a loft reaches |x| = x(z) on its front."""
    def f(z): w = table(rows, [z])[0][0]; X = min(max(x(z)/w, 0), 1); return math.degrees(math.atan2(X, (1-X**e)**(1/e)))
    return f
def edge_y(rows, e, y):
    """Same, measured by depth: how far forward the edge comes."""
    def f(z): w, yb, yf = table(rows, [z])[0][:3]; Y = min(max((y(z)-(yb+yf)/2)/((yf-yb)/2), -1), 1); X = (1-abs(Y)**e)**(1/e); return math.degrees(math.atan2(X, Y))
    return f
def on(rows, e, x, z, back=False, off=0.):
    w, yb, yf = table(rows, [z])[0][:3]; X = min(abs(x)/w, .999); y = (1-X**e)**(1/e)*(yf-yb)/2*(-1 if back else 1)+(yb+yf)/2; return np.array([x, y+(-off if back else off), z])
def ip(*kv): a = np.array(sorted(kv), float); return lambda z: float(np.interp(z, a[:, 0], a[:, 1]))
def patch(name, G, thick=.01, **kw):
    """Curved plate from a grid of points [rows][columns]."""
    G = np.asarray(G, float); nu, nv = G.shape[:2]; ins = kw.pop('inside', None); p = Part(name, G.reshape(-1, 3), grid_faces(nu, nv, False), **kw); q = p.V[p.F[len(p.F)//2]]; n = np.cross(q[2]-q[0], q[3]-q[1])
    if n@(q.mean(0)-np.array(ins if ins is not None else (0, 0, q.mean(0)[2]-.05))) < 0: p.F = [f[::-1] for f in p.F]
    return shell(p, thick)
def region(p, name, keep, off, taper=0, **kw):
    """A layer lifted off part of another surface (hair, cloth masks)."""
    N = vnormals(p.V, p.F); k = keep(p.V); F = [f for f in p.F if all(k[i] for i in f)]; ids = np.unique([i for f in F for i in f]); m = {int(a): b for b, a in enumerate(ids)}; V = p.V[ids]; o = np.broadcast_to(off(V) if callable(off) else off, len(V)).copy()
    if taper:   # land flush on the skin at the hairline
        from collections import Counter
        ed = Counter((min(a, b), max(a, b)) for f in F for a, b in zip(f, f[1:]+f[:1])); E = np.array([[m[int(a)], m[int(b)]] for a, b in ed]); lv = np.full(len(V), 99.); lv[[m[int(i)] for e, c in ed.items() if c == 1 for i in e]] = 0
        for _ in range(taper): np.minimum.at(lv, E[:, 0], lv[E[:, 1]]+1); np.minimum.at(lv, E[:, 1], lv[E[:, 0]]+1)
        o = .0007+o*np.clip(lv/taper, 0, 1)**.7
    q = Part(name, V+N[ids]*o[:, None], [[m[i] for i in f] for f in F], None if p.W is None else p.W[ids], **kw); return q
def cloth_tile(view, u0, u1, z0, z1, only=None):
    """Repeat a clean piece of drawn cloth, mirrored, around a surface."""
    def f(P, N):
        a = np.arctan2(P[:, 0], -P[:, 1]+.0)*.33; w = u1-u0; t = np.abs((a/w) % 2-1); h = z1-z0; q = np.abs(((P[:, 2]-z0)/h) % 2-1); return view, u0+t*w, z0+(1-q)*h, None if only is None else only(P, N)
    return f
def ragged(p, amp, seed=0, freq=9, z1=None):
    """Tear the hem: pull the lower rows up by an uneven amount."""
    th, z = p.uvw.T; r = np.random.RandomState(seed); k = r.rand(200); a = (th-th.min())*freq; i = a.astype(int) % 199; f = a % 1; s = np.abs(f-.5)*2; h = (k[i]*.7+.3)*(1-s)**.8; lo = z.min(); t = smooth(lo+(z.max()-lo)*.55, lo, z); p.V[:, 2] += amp*(1-h)*t; return p
def relax(p, n=10, k=.5):
    """Laplacian smoothing with the border held: cloth stretched over a form."""
    from collections import Counter
    ed = Counter((min(a, b), max(a, b)) for f in p.F for a, b in zip(f, f[1:]+f[:1])); E = np.array(list(ed)); bd = np.unique([i for e, c in ed.items() if c == 1 for i in e]); hold = np.zeros(len(p.V), bool); hold[bd] = True
    for _ in range(n):
        S = np.zeros_like(p.V); c = np.zeros(len(p.V)); np.add.at(S, E[:, 0], p.V[E[:, 1]]); np.add.at(S, E[:, 1], p.V[E[:, 0]]); np.add.at(c, E.ravel(), 1); q = S/np.maximum(c, 1)[:, None]; p.V = np.where(hold[:, None], p.V, p.V*(1-k)+q*k)
    return p
