"""Procedural champion toolkit: CC0 MakeHuman base body, fitted garments, bakes.

Runs inside Blender (Cycles). Model space: metres, +Z up, facing +Y, the
character's left at -X. The exporter maps it to glTF Y-up, facing -Z, which is
the convention of the shared humanoid motion library.
"""
import bpy, bmesh, json, gzip, math, os, struct, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

MH = os.environ.get("MAKEHUMAN_DATA", "/opt/mhdata")
TAU = math.tau

FINGERS = {"index": "Index", "middle": "Middle", "ring": "Ring", "pinky": "Little"}
def _bones():
    rows = [("hips", None, "pelvis"), ("spine", "hips", "spine_01"), ("chest", "spine", "spine_02"),
            ("upperChest", "chest", "spine_03"), ("neck", "upperChest", "neck_01"), ("head", "neck", "head")]
    for s, S in (("l", "left"), ("r", "right")):
        rows += [(S+"Shoulder", "upperChest", "clavicle_"+s), (S+"UpperArm", S+"Shoulder", "upperarm_"+s),
                 (S+"LowerArm", S+"UpperArm", "lowerarm_"+s), (S+"Hand", S+"LowerArm", "hand_"+s)]
        for f, F in FINGERS.items():
            p = S+"Hand"
            for i, seg in ((1, "Proximal"), (2, "Intermediate"), (3, "Distal")):
                rows.append((S+F+seg, p, f"{f}_0{i}_{s}")); p = S+F+seg
        p = S+"Hand"
        for i, seg in ((1, "Metacarpal"), (2, "Proximal"), (3, "Distal")):
            rows.append((S+"Thumb"+seg, p, f"thumb_0{i}_{s}")); p = S+"Thumb"+seg
    for s, S in (("l", "left"), ("r", "right")):
        rows += [(S+"UpperLeg", "hips", "thigh_"+s), (S+"LowerLeg", S+"UpperLeg", "calf_"+s),
                 (S+"Foot", S+"LowerLeg", "foot_"+s), (S+"Toes", S+"Foot", "ball_"+s)]
    return rows
BONES = _bones()
B = {n: i for i, (n, _, _) in enumerate(BONES)}
PARENT = [B[p] if p else -1 for _, p, _ in BONES]
NB = len(BONES)

def smooth(a, b, x):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1); return t*t*(3-2*t)
def lerp(a, b, t): return a+(b-a)*t
def norm(v):
    v = np.asarray(v, float); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def rot_between(a, b):
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def rot(axis, deg): return np.array(Matrix.Rotation(math.radians(deg), 3, axis))
def srgb(h, a=1.0):
    h = h.lstrip("#"); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple((x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in c)+(a,)

class Body:
    """MakeHuman base with macro/detail targets, LBS re-posed into a T pose."""
    def __init__(self, targets, height=1.85, head_scale=1.0, hand_scale=1.0):
        V, groups, faces, fgroup, g = [], {}, [], [], None
        for line in open(f"{MH}/3dobjs/base.obj"):
            if line.startswith("v "): V.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("g "): g = line[2:].strip()
            elif line.startswith("f "):
                idx = [int(t.split("/")[0])-1 for t in line.split()[1:]]
                if len(idx) == 4 and idx[3] == idx[0]: idx = idx[:3]
                faces.append(idx); fgroup.append(g)
        V = np.array(V)
        for t, w in targets.items():
            with gzip.open(f"{MH}/targets/{t}.target.gz", "rt") as f:
                for line in f:
                    p = line.split()
                    if len(p) == 4 and not line.startswith("#"):
                        V[int(p[0])] += w*np.array([float(x) for x in p[1:]])
        V = np.stack([-V[:, 0], V[:, 2], V[:, 1]], 1)
        vg = json.load(open(f"{MH}/mesh_metadata/basemesh_vertex_groups.json"))
        def cube(n): return np.mean([V[i] for a, b in vg[n] for i in range(a, b+1)], 0)
        rig = json.load(open(f"{MH}/rigs/standard/rig.game_engine.json"))
        J = np.array([cube(rig[m]["head"]["cube_name"]) if rig[m]["head"].get("cube_name") else V[rig[m]["head"]["vertex_index"]] for _, _, m in BONES])
        self.marks = {n: cube("joint-"+n) for n in ("l-eye", "r-eye", "mouth", "head", "head-2", "jaw", "neck")}
        ww = json.load(open(f"{MH}/rigs/standard/weights.game_engine.json"))["weights"]
        W = np.zeros((len(V), NB))
        for n, i in B.items():
            for vi, w in ww.get(BONES[i][2], []): W[int(vi), i] += w
        for vi, w in ww.get("Root", []): W[int(vi), 0] += w
        none = W.sum(1) < 1e-6; W[none, B["head"]] = 1
        W /= W.sum(1, keepdims=True)
        # uniform metres, feet on the ground
        body = np.unique([i for f, g in zip(faces, fgroup) if g == "body" for i in f])
        s = height/np.ptp(V[body, 2]); z0 = V[body, 2].min()
        V = (V-[0, 0, z0])*s; J = (J-[0, 0, z0])*s
        self.marks = {k: (v-[0, 0, z0])*s for k, v in self.marks.items()}
        # stylised head / hand scale
        for bone, k in (("head", head_scale), ("leftHand", hand_scale), ("rightHand", hand_scale)):
            if k == 1: continue
            sub = [i for i in range(NB) if self._under(i, B[bone])]
            w = W[:, sub].sum(1, keepdims=True); c = J[B[bone]]
            V += w*(k-1)*(V-c)
            for i in sub: J[i] += (k-1)*(J[i]-c)
            if bone == "head": self.marks = {n: v+(k-1)*(v-c)*(n != "neck") for n, v in self.marks.items()}
        self.V, self.J, self.W, self.faces, self.fgroup = V, J, W, faces, np.array(fgroup)
        R = {}
        for S, x in (("left", -1.0), ("right", 1.0)):
            ax = np.array([x, 0, 0])
            u, l, h = B[S+"UpperArm"], B[S+"LowerArm"], B[S+"Hand"]
            R[u] = rot_between(norm(J[l]-J[u]), ax)
            fore = rot_between(norm(J[h]-J[l]), ax)
            fing = rot_between(norm(J[B[S+"MiddleProximal"]]-J[h]), ax)
            across = fing@(J[B[S+"IndexProximal"]]-J[B[S+"LittleProximal"]]); across[0] = 0
            ang = math.degrees(math.atan2(across[2], across[1]))   # to +Y
            tw = rot("X", -ang); half = rot("X", -ang*.5)
            R[l] = half@fore; R[h] = tw@fing
        self.V, self.J, _ = self.pose(R, V, W, absolute=True)
        self.J[:, 1] = np.where(False, 0, self.J[:, 1])
        self._bvh = {}
        self._kd = KDTree(len(body))
        for i in body: self._kd.insert(self.V[i], int(i))
        self._kd.balance()
        self.body_ids = body

    @staticmethod
    def _under(i, root):
        while i >= 0:
            if i == root: return True
            i = PARENT[i]
        return False

    def pose(self, R, V=None, W=None, absolute=False, J=None):
        """R: bone index -> world rotation (absolute) or local delta."""
        V = self.V if V is None else V; W = self.W if W is None else W
        J = self.J if J is None else J
        G = [None]*len(J); P = np.zeros_like(J)
        par = PARENT if len(J) == NB else self.all_parent
        for i in range(len(J)):
            p = par[i]; base = np.eye(3) if p < 0 else G[p]
            G[i] = R[i] if absolute and i in R else (base@R[i] if i in R else base)
            P[i] = J[i] if p < 0 else P[p]+G[p]@(J[i]-J[p])
        out = np.zeros_like(V)
        for i in range(len(J)):
            w = W[:, i:i+1]
            m = w[:, 0] > 0
            if m.any(): out[m] += w[m]*((V[m]-J[i])@G[i].T+P[i])
        return out, P, G

    def j(self, n): return self.J[B[n]]

    def region(self, kind):
        """BVH of a body region used to measure garment radii."""
        if kind in self._bvh: return self._bvh[kind]
        W = self.W
        arms = sum(W[:, i] for i in range(NB) if "Arm" in BONES[i][0] or self._under(i, B["leftHand"]) or self._under(i, B["rightHand"]))
        legL = sum(W[:, i] for i in range(NB) if self._under(i, B["leftUpperLeg"]))
        legR = sum(W[:, i] for i in range(NB) if self._under(i, B["rightUpperLeg"]))
        side = {"torso": arms < .45, "leftarm": (arms > .3) & (self.V[:, 0] < 0), "rightarm": (arms > .3) & (self.V[:, 0] > 0),
                "leftleg": legL > .3, "rightleg": legR > .3, "all": arms > -1}[kind]
        F = [f for f, g in zip(self.faces, self.fgroup) if g == "body" and all(side[i] for i in f)]
        self._bvh[kind] = BVHTree.FromPolygons([tuple(v) for v in self.V], F)
        return self._bvh[kind]

    def radius(self, kind, origin, dirs, default=.05, far=.6):
        """Farthest hit from an inner axis point along each direction."""
        bvh = self.region(kind); out = []
        for d in dirs:
            h = bvh.ray_cast(Vector(origin)+Vector(d)*far, -Vector(d), far)
            out.append(np.nan if h[0] is None else far-h[3])
        r = np.array(out); n = len(r); bad = np.isnan(r)
        if bad.all(): return np.full(n, default)
        if bad.any():
            x = np.arange(n); g = x[~bad]
            r[bad] = np.interp(x[bad], np.concatenate([g-n, g, g+n]), np.tile(r[~bad], 3))
        return r

    def weights(self, P, k=8, only=None):
        out = np.zeros((len(P), NB))
        for a, p in enumerate(P):
            for co, i, d in self._kd.find_n(Vector(p), k):
                out[a] += self.W[i]/(d*d+1e-5)
        if only is not None:
            m = np.zeros(NB); m[[B[o] for o in only]] = 1; out = out*m
            z = out.sum(1) < 1e-9; out[z, B[only[0]]] = 1
        return out/out.sum(1, keepdims=True)


class Part:
    def __init__(self, name, V, F, mat, W=None, mats=None, soft=True):
        self.name, self.V, self.F, self.mat, self.W = name, np.asarray(V, float), [list(f) for f in F], mat, W
        self.mats = mats       # per-face material names
        self.soft = soft
    def rigid(self, bone):
        self.W = np.zeros((len(self.V), NB)); self.W[:, B[bone]] = 1; return self
    def xf(self, R=None, t=(0, 0, 0), s=1.0):
        V = self.V*s
        if R is not None: V = V@np.asarray(R).T
        self.V = V+np.asarray(t, float); return self
    def mirror(self, name=None):
        W = None
        if self.W is not None:
            W = np.zeros_like(self.W)
            for n, i in B.items():
                o = n.replace("left", "#").replace("right", "left").replace("#", "right"); W[:, B[o]] = self.W[:, i]
            W[:, NB:] = self.W[:, NB:]
        return Part(name or self.name+"_m", self.V*[-1, 1, 1], [f[::-1] for f in self.F], self.mat, W, self.mats, self.soft)
    def copy(self): return Part(self.name, self.V.copy(), self.F, self.mat, None if self.W is None else self.W.copy(), self.mats, self.soft)


def grid_faces(nu, nv, closed):
    F = []
    for i in range(nu-1):
        for j in range(nv if closed else nv-1):
            a, b = i*nv+j, i*nv+(j+1) % nv; F.append([a, b, b+nv, a+nv])
    return F

def solid(P, F, thick, normal_dir=None, mat=None, inner=None, name="solid"):
    """Shell with thickness and closed borders; `inner` names the lining."""
    P = np.asarray(P, float); n = len(P)
    N = np.zeros_like(P)
    for f in F:
        q = P[f]; c = np.cross(q[1]-q[0], q[-1]-q[0]) if len(f) == 3 else np.cross(q[2]-q[0], q[3]-q[1])
        N[f] += c
    N = norm(N); t = np.broadcast_to(np.asarray(thick, float), (n,))[:, None]
    V = np.concatenate([P, P-N*t]); FF = [list(f) for f in F]; M = [mat]*len(F)
    from collections import Counter
    ed = Counter()
    for f in F:
        for a, b in zip(f, f[1:]+f[:1]): ed[(a, b)] += 1
    for f in F: FF.append([i+n for i in f[::-1]]); M.append(inner or mat)
    for (a, b) in list(ed):
        if (b, a) not in ed: FF.append([b, a, a+n, b+n]); M.append(mat)
    return Part(name, V, FF, mat, mats=M)

def tube(name, C, E1, E2, R, mat, closed=True, thick=0, inner=None, cap=False, th=None):
    """Grid of rings; R[i, j] radius at ring i and angle j. E1*cos + E2*sin."""
    C = np.asarray(C, float); R = np.asarray(R, float); nu, nv = R.shape
    if th is None: th = np.arange(nv)/nv*TAU if closed else np.linspace(0, TAU, nv)
    P = (C[:, None]+R[..., None]*(E1[:, None]*np.cos(th)[None, :, None]+E2[:, None]*np.sin(th)[None, :, None])).reshape(-1, 3)
    F = grid_faces(nu, nv, closed)
    q = P[F[len(F)//2]]; c = np.cross(q[2]-q[0], q[3]-q[1]); mid = C[(nu-1)//2]
    if np.dot(c, q.mean(0)-mid) < 0: F = [f[::-1] for f in F]
    if thick: return solid(P, F, thick, mat=mat, inner=inner, name=name)
    if cap:
        a = list(range(nv)); b = [(nu-1)*nv+j for j in range(nv)]
        fl = F[0][0] == 0 and F[0][1] == 1
        F = F+[a[::-1] if fl else a, b if fl else b[::-1]]
    return Part(name, P, F, mat)

def torso_loft(body, name, zs, off, mat, n=56, a0=None, a1=None, thick=.008, inner=None, waist=None, floor=None, fold=None, yc=None, cap=False):
    """Garment around the torso. off(z, th) metres outside the skin. Angle 0 is
    the front, positive towards the character's right (+X). `floor(z, th)` is a
    minimum radius (skirts); a0..a1 leaves an opening."""
    zs = np.asarray(zs, float); closed = a0 is None
    th = np.arange(n)/n*TAU if closed else np.linspace(a0, a1, n)
    D = np.stack([np.sin(th), np.cos(th), 0*th], 1); C, R = [], []
    ycs = np.array([yc(z) if yc else 0. for z in zs])
    for z, y in zip(zs, ycs):
        o = np.array([0, y, z]); r = body.radius("torso", o, D, default=.12)
        if floor is not None: r = np.maximum(r, floor(z, th))
        r = r+off(z, th)
        if fold is not None: r = r+fold(z, th)
        C.append(o); R.append(r)
    R = np.array(R)
    # relax measured rings so cloth spans the gaps between muscles
    for _ in range(2):
        L = np.roll(R, 1, 1) if closed else np.pad(R, ((0, 0), (1, 1)), "edge")[:, :-2]
        Q = np.roll(R, -1, 1) if closed else np.pad(R, ((0, 0), (1, 1)), "edge")[:, 2:]
        S = (L+2*R+Q)/4; R = np.where(fold is None, S, R*.6+S*.4)
        R = (np.pad(R, ((1, 1), (0, 0)), "edge")[:-2]+2*R+np.pad(R, ((1, 1), (0, 0)), "edge")[2:])/4
    E1 = np.tile([0., 1, 0], (len(zs), 1)); E2 = np.tile([1., 0, 0], (len(zs), 1))
    return tube(name, C, E1, E2, R, mat, closed, thick, inner, cap, th)

def limb_loft(body, name, side, limb, ts, off, mat, n=22, thick=.006, inner=None, fold=None, minr=0.0, a0=None, a1=None, cap=False):
    """Along an arm (0 shoulder, 1 elbow, 2 wrist, 3 knuckles) or a leg
    (0 hip, 1 knee, 2 ankle). Angle 0 is up for arms, front for legs."""
    if limb == "arm": J = [body.j(side+b) for b in ("UpperArm", "LowerArm", "Hand", "MiddleProximal")]
    else: J = [body.j(side+b) for b in ("UpperLeg", "LowerLeg", "Foot")]+[body.j(side+"Foot")-[0, 0, .1]]
    J = np.array(J); ts = np.asarray(ts, float)
    C = np.stack([np.interp(ts, range(4), J[:, k]) for k in range(3)], 1)
    closed = a0 is None
    th = np.arange(n)/n*TAU if closed else np.linspace(a0, a1, n)
    if limb == "arm": e1, e2 = np.array([0., 0, 1]), np.array([0., 1, 0])
    else: e1, e2 = np.array([0., 1, 0]), np.array([1. if side == "right" else -1., 0, 0])
    D = np.cos(th)[:, None]*e1+np.sin(th)[:, None]*e2
    R = []
    for t, c in zip(ts, C):
        r = np.maximum(body.radius(side+limb, c, D, default=.05, far=.22), minr)+off(t, th)
        if fold is not None: r = r+fold(t, th)
        R.append(r)
    R = np.array(R)
    if fold is None: R = (np.roll(R, 1, 1)+2*R+np.roll(R, -1, 1))/4 if closed else R
    return tube(name, C, np.tile(e1, (len(ts), 1)), np.tile(e2, (len(ts), 1)), R, mat, closed, thick, inner, cap, th)

def rope(name, pts, r, mat, n=8, closed=False, samples=None, flat=1.0, up=(0, 0, 1)):
    """Round (or flattened) tube following a smooth curve."""
    P = np.asarray(pts, float)
    if samples: P = catmull(P, samples, closed)
    m = len(P); T = norm(np.roll(P, -1, 0)-np.roll(P, 1, 0)) if closed else norm(np.gradient(P, axis=0))
    up = np.asarray(up, float); E1, E2 = [], []; prev = None
    for t in T:
        e = np.cross(t, up) if prev is None else prev-t*np.dot(prev, t)
        if np.linalg.norm(e) < 1e-4: e = np.cross(t, [0, 1, .01])
        e = norm(e); prev = e; E1.append(e); E2.append(np.cross(t, e))
    E1, E2 = np.array(E1), np.array(E2); th = np.arange(n)/n*TAU
    rr = np.broadcast_to(np.asarray(r, float), (m,))
    V = (P[:, None]+rr[:, None, None]*(E1[:, None]*np.cos(th)[None, :, None]+flat*E2[:, None]*np.sin(th)[None, :, None])).reshape(-1, 3)
    F = grid_faces(m, n, False)
    if closed: F += [[(m-1)*n+j, (m-1)*n+(j+1) % n, (j+1) % n, j] for j in range(n)]
    else: F += [list(range(n))[::-1], [(m-1)*n+j for j in range(n)]]
    return Part(name, V, F, mat)

def catmull(P, samples, closed=False):
    P = np.asarray(P, float); n = len(P)
    ts = np.linspace(0, n if closed else n-1, samples, endpoint=not closed); out = []
    for t in ts:
        i = int(min(t, n-1 if closed else n-2)); f = t-i
        g = (lambda k: P[k % n]) if closed else (lambda k: P[min(max(k, 0), n-1)])
        a, b, c, d = g(i-1), g(i), g(i+1), g(i+2)
        out.append(.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f**3))
    return np.array(out)

def prism(name, poly, depth, mat, bevel=0.0):
    """Extrude a 2D outline (x, z) along +Y, bevelled front rim."""
    p = np.asarray(poly, float); n = len(p); c = p.mean(0)
    area = sum(p[i][0]*p[(i+1) % n][1]-p[(i+1) % n][0]*p[i][1] for i in range(n))
    if area < 0: p = p[::-1]
    e = np.roll(p, -1, 0)-np.roll(p, 1, 0); nn = norm(np.stack([-e[:, 1], e[:, 0]], 1))
    back = np.stack([p[:, 0], 0*p[:, 0], p[:, 1]], 1)
    mid = np.stack([p[:, 0], 0*p[:, 0]+depth-bevel, p[:, 1]], 1)
    q = p+nn*bevel; front = np.stack([q[:, 0], 0*p[:, 0]+depth, q[:, 1]], 1)
    V = np.concatenate([back, mid, front]); F = []
    for k in (0, 1):
        for i in range(n): F.append([k*n+i, k*n+(i+1) % n, (k+1)*n+(i+1) % n, (k+1)*n+i][::-1])
    F += [list(range(2*n, 3*n))[::-1], list(range(n))]
    return Part(name, V, F, mat, soft=False)

def lathe(name, prof, mat, n=20, axis="Z"):
    """Revolve [(radius, height)]; closes poles at radius 0."""
    prof = np.asarray(prof, float); th = np.arange(n)/n*TAU
    V = np.stack([np.outer(prof[:, 0], np.cos(th)), np.outer(prof[:, 0], np.sin(th)), np.repeat(prof[:, 1:2], n, 1)], -1).reshape(-1, 3)
    F = grid_faces(len(prof), n, True)
    if prof[0, 0] > 1e-5: F.append(list(range(n))[::-1])
    if prof[-1, 0] > 1e-5: F.append([(len(prof)-1)*n+j for j in range(n)])
    if prof[-1, 1] < prof[0, 1]: F = [f[::-1] for f in F]
    p = Part(name, V, F, mat)
    if axis == "Y": p.V = p.V[:, [0, 2, 1]]; p.F = [f[::-1] for f in p.F]
    if axis == "X": p.V = p.V[:, [2, 1, 0]]; p.F = [f[::-1] for f in p.F]
    return p

def box(name, size, mat, bevel=.004):
    x, z = size[0]/2, size[2]/2
    return prism(name, [(-x, -z), (x, -z), (x, z), (-x, z)], size[1], mat, bevel)

def crystal(name, r, h, mat, n=6, seed=0):
    rnd = random.Random(seed)
    pr = [(0, -h*.45), (r*.8, -h*.12), (r, h*.1), (0, h*.55)]
    p = lathe(name, pr, mat, n); p.soft = False
    p.V *= [rnd.uniform(.6, 1.2), rnd.uniform(.5, 1), 1]; return p

def body_part(body, name, keep, mat, off=0.0, group="body", flat=0):
    """Skin faces whose vertices all satisfy keep(V, W), offset by off(V)."""
    k = keep(body.V, body.W)
    F = [f for f, g in zip(body.faces, body.fgroup) if g == group and all(k[i] for i in f)]
    ids = np.unique([i for f in F for i in f]); m = {int(a): b for b, a in enumerate(ids)}
    N = np.zeros_like(body.V)
    for f, g in zip(body.faces, body.fgroup):
        if g == group:
            q = body.V[f]; c = np.cross(q[1]-q[0], q[2]-q[0]); N[f] += c
    N = norm(N)
    mid = body.V[ids].mean(0); s = np.sign(np.sum(N[ids]*(body.V[ids]-mid))) or 1
    o = off(body.V[ids]) if callable(off) else np.full(len(ids), off)
    FF = [[m[i] for i in f] for f in F]
    if s < 0: FF = [f[::-1] for f in FF]; N = -N
    return Part(name, body.V[ids]+N[ids]*np.asarray(o)[:, None], FF, mat, body.W[ids])

# ---------------------------------------------------------------- materials
class Mats:
    """Hand-painted look: strokes, cavity, edge light and top light baked into
    albedo, with separate roughness/metal, emission and tangent normals."""
    def __init__(self): self.d = {}
    def add(self, name, base, dark=None, light=None, rough=.8, metal=0., kind="cloth", scale=1., emit=None, emit_mask=None, edge=.35,
            bump=.35, decals=(), ao=1.0, top=.35, stroke=.5, glow=1.0, paint=None):
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links
        N.clear()
        def nd(t, **kw):
            x = N.new(t)
            for k, v in kw.items(): setattr(x, k, v)
            return x
        def val(v):
            x = nd("ShaderNodeValue"); x.outputs[0].default_value = v; return x.outputs[0]
        def math_(op, a, b=0., clamp=False):
            x = nd("ShaderNodeMath", operation=op, use_clamp=clamp)
            for i, s in enumerate((a, b)):
                if isinstance(s, (int, float)): x.inputs[i].default_value = s
                else: L.new(s, x.inputs[i])
            return x.outputs[0]
        def mix(f, a, b, mode="MIX"):
            x = nd("ShaderNodeMix", data_type="RGBA", blend_type=mode); 
            for i, s in ((0, f), (6, a), (7, b)):
                if isinstance(s, (int, float, tuple)): x.inputs[i].default_value = s
                else: L.new(s, x.inputs[i])
            return x.outputs[2]
        def ramp(f, a, b):
            x = nd("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP"); L.new(f, x.inputs[0]); x.inputs[1].default_value = a; x.inputs[2].default_value = b; return x.outputs[0]
        base = srgb(base) if isinstance(base, str) else base
        dark = srgb(dark) if isinstance(dark, str) else dark or tuple(c*.42 for c in base[:3])+(1,)
        light = srgb(light) if isinstance(light, str) else light or tuple(min(1, c*1.7+.03) for c in base[:3])+(1,)
        co = nd("ShaderNodeTexCoord").outputs["Object"]
        def noise(s, det=4, dist=0., stretch=(1, 1, 1)):
            mp = nd("ShaderNodeMapping"); L.new(co, mp.inputs[0]); mp.inputs["Scale"].default_value = stretch
            x = nd("ShaderNodeTexNoise"); L.new(mp.outputs[0], x.inputs["Vector"]); x.inputs["Scale"].default_value = s
            x.inputs["Detail"].default_value = det; x.inputs["Distortion"].default_value = dist; return x.outputs["Fac"]
        def voro(s, feat="F1", stretch=(1, 1, 1)):
            mp = nd("ShaderNodeMapping"); L.new(co, mp.inputs[0]); mp.inputs["Scale"].default_value = stretch
            x = nd("ShaderNodeTexVoronoi", feature=feat); L.new(mp.outputs[0], x.inputs["Vector"]); x.inputs["Scale"].default_value = s; return x.outputs["Distance"]
        geo = nd("ShaderNodeNewGeometry")
        big = noise(5*scale, 3, 1.2); st = noise(26*scale, 3, 1.5, (1, 1, .35)); fine = noise(140*scale, 2)
        height = val(.5)
        r = val(rough)
        col = mix(ramp(big, .3, .72), mix(stroke, base, dark), base)
        col = mix(math_("MULTIPLY", ramp(st, .52, .78), stroke*.32), col, light)
        if kind == "cloth":
            weave = nd("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL"); L.new(co, weave.inputs[0]); weave.inputs["Scale"].default_value = 160*scale
            height = math_("ADD", math_("MULTIPLY", weave.outputs["Fac"], .15), math_("MULTIPLY", st, .8))
        elif kind == "leather":
            v = voro(330*scale, "SMOOTH_F1"); height = math_("ADD", math_("MULTIPLY", v, .45), math_("MULTIPLY", st, .35))
            r = math_("ADD", rough-.1, math_("MULTIPLY", big, .22))
        elif kind == "metal":
            scr = noise(60*scale, 5, 3., (1, .12, 1)); dent = noise(18*scale, 2)
            height = math_("ADD", math_("MULTIPLY", dent, .9), math_("MULTIPLY", scr, .35))
            col = mix(math_("MULTIPLY", ramp(scr, .58, .7), .45), col, light)
            col = mix(math_("MULTIPLY", ramp(noise(9*scale, 6, .5), .55, .75), .6), col, dark)
            r = math_("ADD", rough-.12, math_("MULTIPLY", noise(22*scale, 4), .28))
        elif kind == "engraved":
            sw = nd("ShaderNodeTexWave", wave_type="RINGS", rings_direction="SPHERICAL"); L.new(co, sw.inputs[0]); sw.inputs["Scale"].default_value = 17*scale
            sw.inputs["Distortion"].default_value = 9; sw.inputs["Detail"].default_value = 1; sw.inputs["Detail Scale"].default_value = 2.2
            k = ramp(sw.outputs["Fac"], .10, .34); height = math_("MULTIPLY", k, 1.6)
            col = mix(math_("MULTIPLY", math_("SUBTRACT", 1., k), .8), col, dark); r = math_("ADD", rough, math_("MULTIPLY", math_("SUBTRACT", 1., k), .3))
        elif kind == "mail":
            a = voro(150*scale, "F1", (1, 1, .8)); ring = math_("ABSOLUTE", math_("SUBTRACT", a, .42)); k = ramp(ring, .22, .04)
            height = math_("MULTIPLY", k, 2.6); col = mix(k, dark, mix(.35, base, light)); r = math_("ADD", rough, math_("MULTIPLY", math_("SUBTRACT", 1., k), .3))
        elif kind == "hair":
            s = noise(120*scale, 3, .5, (1, 1, .06)); height = math_("MULTIPLY", s, 1.6); col = mix(ramp(s, .4, .7), dark, col); col = mix(math_("MULTIPLY", ramp(s, .62, .8), .5), col, light)
        elif kind == "feather":
            v = voro(60*scale, "F1", (1, 1, .45)); height = math_("MULTIPLY", v, 2.2); col = mix(ramp(v, .25, .7), light, col); col = mix(ramp(v, .6, .85), col, dark)
        elif kind == "skin":
            height = math_("MULTIPLY", fine, .12)
        emission = (0, 0, 0, 1)
        if kind == "crystal":
            v = voro(16*scale, "DISTANCE_TO_EDGE"); k = ramp(v, .055, .0); v2 = voro(42*scale, "DISTANCE_TO_EDGE"); k2 = ramp(v2, .03, .0)
            k = math_("ADD", k, math_("MULTIPLY", k2, .35), True); height = math_("MULTIPLY", v, 1.2)
            col = mix(ramp(big, .3, .7), dark, col); col = mix(k, col, light)
            emission = mix(math_("MULTIPLY", k, .62), mix(.88, base, (0, 0, 0, 1)), light)
        elif emit:
            emission = srgb(emit) if isinstance(emit, str) else emit
            emission = tuple(c*glow/2.6 for c in emission[:3])+(1,)
        # decals: (image path, axis pair, centre, size, facing) projected in object space
        sep = nd("ShaderNodeSeparateXYZ"); L.new(co, sep.inputs[0]); ns = nd("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Normal"], ns.inputs[0])
        for path, (cx, cz), (sx, sz), face in decals:
            cb = nd("ShaderNodeCombineXYZ")
            u = math_("ADD", math_("DIVIDE", math_("SUBTRACT", sep.outputs[0], cx), sx*(1 if face > 0 else 1)), .5)
            if face > 0: u = math_("SUBTRACT", 1., u)
            L.new(u, cb.inputs[0]); L.new(math_("ADD", math_("DIVIDE", math_("SUBTRACT", sep.outputs[2], cz), sz), .5), cb.inputs[1])
            im = nd("ShaderNodeTexImage", extension="CLIP"); im.image = bpy.data.images.load(path, check_existing=True); L.new(cb.outputs[0], im.inputs[0])
            f = math_("MULTIPLY", im.outputs["Alpha"], ramp(math_("MULTIPLY", ns.outputs[1], face), .05, .3))
            col = mix(f, col, im.outputs["Color"]); height = math_("ADD", height, math_("MULTIPLY", f, .8))
        if paint: col, r, emission, height = paint(dict(nd=nd, L=L, math=math_, mix=mix, ramp=ramp, noise=noise, sep=sep, co=co, geo=geo, ns=ns), col, r, emission, height)
        # painted light
        aon = nd("ShaderNodeAmbientOcclusion", samples=12); aon.inputs["Distance"].default_value = .14; aof = aon.outputs["AO"]
        cav = ramp(aof, .15, .95)
        shade = mix(cav, (.30, .27, .40, 1), (1, 1, 1, 1)); painted = mix(ao*.85, col, shade, "MULTIPLY")
        bev = nd("ShaderNodeBevel", samples=6); bev.inputs[0].default_value = .007
        dp = nd("ShaderNodeVectorMath", operation="DOT_PRODUCT"); L.new(bev.outputs[0], dp.inputs[0]); L.new(geo.outputs["Normal"], dp.inputs[1])
        em = math_("MULTIPLY", ramp(dp.outputs["Value"], .985, .86), edge); painted = mix(em, painted, light)
        tg = ramp(ns.outputs[2], -.9, .9); painted = mix(top, painted, mix(tg, (.60, .62, .82, 1), (1.18, 1.13, 1.04, 1)), "MULTIPLY")
        bp = nd("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .004; L.new(height, bp.inputs["Height"])
        orm = nd("ShaderNodeCombineColor")
        for i, s in enumerate((aof, r, val(metal))): L.new(s, orm.inputs[i])
        pbr = nd("ShaderNodeBsdfPrincipled"); L.new(painted, pbr.inputs["Base Color"]); L.new(r, pbr.inputs["Roughness"]); pbr.inputs["Metallic"].default_value = metal; L.new(bp.outputs[0], pbr.inputs["Normal"])
        ec = nd("ShaderNodeEmission")
        if isinstance(emission, tuple):
            q = nd("ShaderNodeRGB"); q.outputs[0].default_value = emission; emission = q.outputs[0]
        L.new(emission, pbr.inputs["Emission Color"]); pbr.inputs["Emission Strength"].default_value = 2.6
        out = nd("ShaderNodeOutputMaterial"); L.new(pbr.outputs[0], out.inputs[0])
        img = nd("ShaderNodeTexImage"); N.active = img
        self.d[name] = dict(m=m, out=out, em=ec, img=img, pbr=pbr, s=dict(albedo=painted, orm=orm.outputs[0], emissive=emission))
        return name
    def route(self, what):
        for e in self.d.values():
            L = e["m"].node_tree.links
            if what in e["s"]: L.new(e["s"][what], e["em"].inputs[0]); L.new(e["em"].outputs[0], e["out"].inputs[0])
            else: L.new(e["pbr"].outputs[0], e["out"].inputs[0])

# ---------------------------------------------------------------- assembly
class Champion:
    def __init__(self, slug, title, body):
        self.slug, self.title, self.body, self.parts, self.mats = slug, title, body, [], Mats()
        self.chains = []     # list of joint-position lists hanging from a parent bone
    def add(self, part, bone=None, w=None):
        if bone: part.rigid(bone)
        elif w == "near": part.W = self.body.weights(part.V)
        elif isinstance(w, (list, tuple)): part.W = self.body.weights(part.V, only=w)
        elif w == "skirt": part.W = self.skirt_weights(part.V)
        elif callable(w): part.W = w(part.V)
        assert part.W is not None, part.name
        self.parts.append(part); return part
    def pair(self, part, bone=None, w=None):
        self.add(part, bone, w); self.parts.append(part.mirror()); return part
    def skirt_weights(self, V):
        b = self.body; hip = b.j("hips")[2]; kz = b.j("leftLowerLeg")[2]; W = np.zeros((len(V), NB))
        x, z = V[:, 0], V[:, 2]
        up = smooth(hip+.12, hip-.02, z); leg = smooth(hip+.02, hip-.30, z)*.88; low = smooth(kz+.10, kz-.22, z)*.75
        W[:, B["spine"]] = up*0+smooth(hip+.02, hip+.16, z); rest = 1-W[:, B["spine"]]
        R = smooth(-.13, .13, x)
        for S, s in (("left", 1-R), ("right", R)):
            W[:, B[S+"UpperLeg"]] = rest*leg*s*(1-low); W[:, B[S+"LowerLeg"]] = rest*leg*s*low
        W[:, B["hips"]] = np.clip(1-W.sum(1), 0, 1); return W/W.sum(1, keepdims=True)
    def chain(self, name, parent, pts): self.chains.append((name, parent, np.asarray(pts, float)))
    def cape_weights(self, V, u, v, cols, rows, anchor="upperChest", hold=.12):
        """u in 0..1 across the chain columns, v in 0..1 down the cloth."""
        base = NB+sum(len(c[2]) for c in self.chains[:-cols]); W = np.zeros((len(V), NB+sum(len(c[2]) for c in self.chains)))
        a = np.clip(u, 0, 1)*(cols-1); c0 = np.minimum(a.astype(int), cols-1); c1 = np.minimum(c0+1, cols-1); fu = a-c0
        t = np.clip((v-hold)/(1-hold), 0, 1)*rows; pin = 1-smooth(0, .35, t)
        r = np.clip(t-.5, 0, rows-1); r0 = r.astype(int); r1 = np.minimum(r0+1, rows-1); fr = r-r0; idx = np.arange(len(V))
        for c, wc in ((c0, 1-fu), (c1, fu)):
            for q, wq in ((r0, 1-fr), (r1, fr)): W[idx, base+c*rows+q] += wc*wq*(1-pin)
        W[:, B[anchor]] += pin; return W
    def skeleton(self):
        J = [*self.body.J]; par = list(PARENT); names = [b[0] for b in BONES]
        for n, p, pts in self.chains:
            q = B[p]
            for i, x in enumerate(pts): J.append(x); par.append(q); names.append(f"{n}.{i}"); q = len(J)-1
        return np.array(J), par, names

    def build(self, tris=None):
        nb = NB+sum(len(c[2]) for c in self.chains); V, F, M, W, o, soft = [], [], [], [], 0, []
        for p in self.parts:
            w = p.W if p.W.shape[1] == nb else np.pad(p.W, ((0, 0), (0, nb-p.W.shape[1])))
            V.append(p.V); W.append(w); F += [[i+o for i in f] for f in p.F]; M += p.mats or [p.mat]*len(p.F); soft += [p.soft]*len(p.F); o += len(p.V)
        V = np.concatenate(V); W = np.concatenate(W)
        me = bpy.data.meshes.new(self.slug); me.from_pydata([tuple(v) for v in V], [], F)
        names = sorted(set(M)); idx = {n: i for i, n in enumerate(names)}
        for n in names: me.materials.append(self.mats.d[n]["m"])
        assert len(me.polygons) == len(F)
        me.polygons.foreach_set("material_index", [idx[m] for m in M]); me.polygons.foreach_set("use_smooth", [True]*len(F))
        ob = bpy.data.objects.new(self.slug, me); bpy.context.scene.collection.objects.link(ob)
        for i in range(nb): ob.vertex_groups.new(name=str(i))
        for i in range(nb):
            for vi in np.nonzero(W[:, i] > 1e-3)[0]: ob.vertex_groups[i].add([int(vi)], float(W[vi, i]), "REPLACE")
        me.update()
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        md = ob.modifiers.new("tri", "TRIANGULATE"); bpy.ops.object.modifier_apply(modifier=md.name)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48))
        for md in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        if tris and len(ob.data.polygons) > tris:
            md = ob.modifiers.new("dec", "DECIMATE"); md.ratio = tris/len(ob.data.polygons); md.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier=md.name)
        self.ob = ob; print(self.slug, "tris", len(ob.data.polygons), "verts", len(ob.data.vertices)); return ob

    def weights_from_mesh(self):
        n = len(self.ob.data.vertices); nb = len(self.ob.vertex_groups); W = np.zeros((n, nb))
        for v in self.ob.data.vertices:
            for g in v.groups: W[v.index, g.group] = g.weight
        return W/np.maximum(W.sum(1, keepdims=True), 1e-9)

    def bake(self, out, size=1024, samples=6):
        sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = False
        ob = self.ob; bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0, area_weight=.2)
        # give the face and hands more texels than flat cloth
        bpy.ops.object.mode_set(mode="OBJECT"); uv = ob.data.uv_layers.active.data
        P = np.empty(len(uv)*2); uv.foreach_get("uv", P); P = P.reshape(-1, 2)
        boost = [i for i, m in enumerate(ob.data.materials) if m.name.startswith(("Skin", "Mask", "Eye", "Visor"))]
        for poly in ob.data.polygons:
            if poly.material_index in boost: P[list(poly.loop_indices)] *= 1.9
        uv.foreach_set("uv", P.ravel())
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(rotate=True, margin=.0022, shape_method="AABB"); bpy.ops.object.mode_set(mode="OBJECT")
        sc.render.bake.margin = 8; res = {}
        for what, sz in (("albedo", size), ("orm", size), ("emissive", size//2), ("normal", size)):
            im = bpy.data.images.new(f"{self.slug}_{what}", sz, sz, alpha=False, float_buffer=False)
            im.colorspace_settings.name = "sRGB" if what in ("albedo", "emissive") else "Non-Color"
            for e in self.mats.d.values(): e["img"].image = im; e["m"].node_tree.nodes.active = e["img"]
            self.mats.route(what); sc.cycles.samples = samples if what != "normal" else 2
            bpy.ops.object.bake(type="NORMAL" if what == "normal" else "EMIT")
            path = f"{out}/{self.slug}_{what}.png"; im.filepath_raw = path; im.file_format = "PNG"; im.save(); res[what] = path
        self.mats.route("pbr"); return res

    def posed(self, R):
        """Vertex positions with named local rotations applied (for renders)."""
        J, par, names = self.skeleton(); self.body.all_parent = par
        me = self.ob.data; V = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", V)
        P, _, G = self.body.pose({names.index(k): v for k, v in R.items()}, V.reshape(-1, 3), self.weights_from_mesh(), J=J)
        return P, _, G

STAND = {"leftUpperArm": rot("Y", -66)@rot("Z", 6), "rightUpperArm": rot("Y", 66)@rot("Z", -6),
         "leftLowerArm": rot("Z", -22), "rightLowerArm": rot("Z", 22)}

def lights(strength=1.0):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.10, .13, .19, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1.1*strength
    for e, c, p, s in ((260, (1, .93, .82), (2.4, 3.2, 3.6), 1.6), (90, (.55, .7, 1), (-3, 2.2, 1.6), 2.), (420, (.75, .85, 1), (-1.6, -3.2, 3), 1.2), (240, (1, .75, .5), (2.6, -2.6, 2), 1.)):
        l = bpy.data.lights.new("l", "AREA"); l.energy = e*strength; l.color = c; l.size = s; o = bpy.data.objects.new("l", l); bpy.context.scene.collection.objects.link(o)
        o.location = p; o.rotation_euler = (Vector((0, 0, 1.1))-Vector(p)).to_track_quat("-Z", "Y").to_euler()

def shoot(path, eye, target, lens=60, size=(640, 900), samples=24, transparent=False):
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    c = bpy.data.cameras.new("c"); c.lens = lens; o = bpy.data.objects.new("c", c); sc.collection.objects.link(o)
    o.location = eye; o.rotation_euler = (Vector(target)-Vector(eye)).to_track_quat("-Z", "Y").to_euler(); sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.film_transparent = transparent; sc.view_settings.view_transform = "AgX" if not transparent else "Standard"
    sc.render.filepath = path; sc.render.image_settings.file_format = "PNG"; bpy.ops.render.render(write_still=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.use_global_undo = False
