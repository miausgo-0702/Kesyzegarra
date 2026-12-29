"""Skeleton, skin weights, projection painting and previews."""
from sheetlib import *
SHEET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "views"); MALE = "macrodetails/caucasian-male-young"; UNI = "macrodetails/universal-male-young-maxmuscle-averageweight"; AVG = "macrodetails/universal-male-young-averagemuscle-averageweight"

def sample(im, x, y):
    x = np.clip(np.asarray(x, np.float32), 0, im.shape[1]-1.001); y = np.clip(np.asarray(y, np.float32), 0, im.shape[0]-1.001); a, b = x.astype(int), y.astype(int); u, v = (x-a)[:, None], (y-b)[:, None]
    return (im[b, a]*(1-u)+im[b, a+1]*u)*(1-v)+(im[b+1, a]*(1-u)+im[b+1, a+1]*u)*v

class Champion:
    def __init__(self, slug, title, sheet, views=("front", "left", "back", "right"), targets=None, hand=1.24):
        self.slug, self.title, self.sheet, self.views, self.parts, self.chains, self.hs = slug, title, sheet, views, [], [], hand; self.h = Human(targets or {MALE: 1, UNI: 1}); self.glow = None; self.block = []; self.clone = []; self.grade = None; self.reject = None; self.nofill = None; self.face_front = .22; self.lift = 1.0; self.locks = {}
    # ---- skeleton in the pose of the sheet, plus rotations from the T pose
    def skeleton(self, hips, chest, neck, head, sh, el, wr, kn, hip, knee, ankle, toe, curl=(9, 16, 12), left=None, bind_ankle=.03):
        h = self.h; J = np.zeros((NB, 3)); JT = np.zeros((NB, 3)); G = [np.eye(3) for _ in range(NB)]
        J[B["hips"]] = hips; J[B["upperChest"]] = chest; J[B["neck"]] = neck; J[B["head"]] = head
        for n, t in (("spine", .3), ("chest", .62)): J[B[n]] = np.array(hips)*(1-t)+np.array(chest)*t
        for n in ("hips", "spine", "chest", "upperChest", "neck", "head"): JT[B[n]] = J[B[n]]
        self.handR = {}; m = np.array([-1, 1, 1])
        for S, sx in (("right", 1.), ("left", -1.)):
            q = [np.array(v, float)*([sx, 1, 1]) for v in (sh, el, wr, kn)]
            if S == "left" and left: q = [np.array(v, float) if v is not None else q[i] for i, v in enumerate(left["arm"])]
            ax = np.array([sx, 0, 0]); ids = [B[S+x] for x in ("Shoulder", "UpperArm", "LowerArm", "Hand")]; J[ids[0]] = (q[0]*[.28, .4, 1]+np.array([0, 0, .02])); JT[ids[0]] = J[ids[0]]; J[ids[1]] = JT[ids[1]] = q[0]
            for k in range(1, 3): J[ids[k+1]] = q[k]; JT[ids[k+1]] = JT[ids[k]]+ax*np.linalg.norm(q[k]-q[k-1])
            for k in range(3): G[ids[k+1]] = rot_between(ax, q[k+1]-q[k])
            if S == "left" and left and "twist" in left: G[ids[3]] = G[ids[3]]@rot("X", left["twist"])
            # hand joints from the anatomy source, flattened to the T pose
            o = h.J[B[S+"Hand"]]; fing = rot_between(h.J[B[S+"MiddleProximal"]]-o, ax); a = fing@(h.J[B[S+"IndexProximal"]]-h.J[B[S+"LittleProximal"]]); R = rot("X", -math.degrees(math.atan2(a[2], a[1])))@fing
            s = np.linalg.norm(q[3]-q[2])/np.linalg.norm(h.J[B[S+"MiddleProximal"]]-o)*self.hs; self.handR[S] = (R, s, o); cv = (left or {}).get("curl", curl) if S == "left" else curl
            for i in range(NB):
                if i != ids[3] and under(i, ids[3]):
                    JT[i] = JT[ids[3]]+(h.J[i]-o)@R.T*s; n = BONES[i][0]; k = 0 if "Prox" in n else 1 if "Inter" in n else 2
                    c = cv[k]*(1.15 if "Little" in n else .9 if "Index" in n else 1); G[i] = G[PARENT[i]]@(rot("Y", sx*c) if "Thumb" not in n else np.eye(3))
                    J[i] = J[PARENT[i]]+G[PARENT[i]]@(JT[i]-JT[PARENT[i]])
            L = [np.array(v, float)*[sx, 1, 1] for v in (hip, knee, ankle, toe)]; ids = [B[S+x] for x in ("UpperLeg", "LowerLeg", "Foot", "Toes")]
            for i, v in zip(ids, L): J[i] = v
            JT[ids[0]] = L[0]; k = (abs(L[0][0])+bind_ankle-abs(L[0][0]))/max(abs(L[2][0])-abs(L[0][0]), 1e-3); k = min(1, k)
            for a in (0, 1): d = L[a+1]-L[a]; b = d*[k, 1, 1]; b = norm(b)*np.linalg.norm(d); JT[ids[a+1]] = JT[ids[a]]+b; G[ids[a]] = rot_between(b, d)
            JT[ids[3]] = JT[ids[2]]+L[3]-L[2]
        self.J, self.JT, self.G = J, JT, G
        lift = JT[B["leftFoot"]][2]-J[B["leftFoot"]][2]; self.drop = lift
    def j(self, n): return self.J[B[n]]
    # ---- weights
    def torso_w(self, V, arms=0., lo=.12, hi=.27):
        z = V[:, 2]; W = np.zeros((len(V), NB)); n = ["hips", "spine", "chest", "upperChest", "neck", "head"]; zz = [self.j(k)[2] for k in n]; rest = np.ones(len(V))
        for k in range(5, 0, -1): s = smooth(zz[k]-.05, zz[k]+.05, z)*rest; W[:, B[n[k]]] = s; rest = rest-s
        W[:, B["hips"]] = rest
        if arms:
            for S, sx in (("left", -1), ("right", 1)): t = smooth(lo, hi, V[:, 0]*sx)*arms*smooth(self.j("chest")[2]-.05, self.j("upperChest")[2], z); W *= (1-t)[:, None]; W[:, B[S+"UpperArm"]] += t
        return W/W.sum(1, keepdims=True)
    def arm_w(self, V, S, soft=.05, shoulder=.05):
        a, b, c = (self.j(S+x) for x in ("UpperArm", "LowerArm", "Hand")); W = np.zeros((len(V), NB))
        n1 = norm(norm(b-a)+norm(c-b)); e = smooth(-soft, soft, (V-b)@n1); n2 = norm(c-b); w = smooth(-.025, .025, (V-c)@n2); s = smooth(-shoulder, shoulder, (V-a)@norm(b-a)) if shoulder else np.ones(len(V))
        W[:, B[S+"Shoulder"]] = 1-s; W[:, B[S+"UpperArm"]] = s*(1-e); W[:, B[S+"LowerArm"]] = s*e*(1-w); W[:, B[S+"Hand"]] = s*e*w; return W
    def leg_w(self, V, S, soft=.05):
        k, a, h = self.j(S+"LowerLeg")[2], self.j(S+"Foot")[2], self.j(S+"UpperLeg")[2]; z = V[:, 2]; W = np.zeros((len(V), NB)); t = smooth(self.j(S+"Toes")[1]-.02, self.j(S+"Toes")[1]+.03, V[:, 1])*smooth(.14, .09, z)
        up = smooth(h-.04, h+.06, z); th = smooth(k-soft, k+soft, z); f = smooth(a+.05, a, z); W[:, B["hips"]] = up; W[:, B[S+"UpperLeg"]] = (1-up)*th; W[:, B[S+"LowerLeg"]] = (1-th)*(1-f); W[:, B[S+"Foot"]] = f*(1-t); W[:, B[S+"Toes"]] = f*t; return W
    def skirt_w(self, V, follow=.88, spread=.13):
        hip = self.j("hips")[2]; kz = self.j("leftLowerLeg")[2]; W = np.zeros((len(V), NB)); x, z = V[:, 0], V[:, 2]; sp = smooth(hip+.02, hip+.16, z); W[:, B["spine"]] = sp; rest = 1-sp; leg = smooth(hip+.02, hip-.30, z)*follow; low = smooth(kz+.10, kz-.22, z)*.75; R = smooth(-spread, spread, x)
        for S, s in (("left", 1-R), ("right", R)): W[:, B[S+"UpperLeg"]] = rest*leg*s*(1-low); W[:, B[S+"LowerLeg"]] = rest*leg*s*low
        W[:, B["hips"]] = np.clip(1-W.sum(1), 0, 1); return W/W.sum(1, keepdims=True)
    def add(self, p, w, mirror=False):
        n = len(p.V)
        if isinstance(w, str):
            p.W = dict(torso=lambda: self.torso_w(p.V), mantle=lambda: self.torso_w(p.V, .6), skirt=lambda: self.skirt_w(p.V), rarm=lambda: self.arm_w(p.V, "right"), larm=lambda: self.arm_w(p.V, "left"), rleg=lambda: self.leg_w(p.V, "right"), lleg=lambda: self.leg_w(p.V, "left")).get(w, lambda: onehot(n, w))()
        elif callable(w): p.W = w(p.V)
        elif w is not None: p.W = w
        self.parts.append(p)
        if mirror: q = p.mirror(); self.parts.append(q)
        return p
    def cape_w(self, p, cols, rows, hold, anchor="upperChest", top=None, bottom=None, name="Cape", shoulders=0.):
        """Spring chains down a cape made by `loft` (uses its angle/height)."""
        th, z = p.uvw.T; a0, a1 = th.min(), th.max(); u = (th-a0)/(a1-a0); v = (z.max()-z)/(z.max()-z.min()); base = NB+sum(len(c[2]) for c in self.chains); W = np.zeros((len(p.V), base+cols*rows)); half = len(p.V)//2
        P = p.V[:half]; U, Vv = u[:half], v[:half]
        for a in range(cols):
            ua = .06+.88*a/(cols-1); pts = []
            for r in range(rows): vr = hold+(1-hold)*r/rows; k = np.argmin(((U-ua)*2)**2+(Vv-vr)**2); pts.append(P[k])
            self.chains.append((f"{name}{a}", anchor, np.array(pts)))
        A = np.clip(u, 0, 1)*(cols-1); c0 = np.minimum(A.astype(int), cols-1); c1 = np.minimum(c0+1, cols-1); fu = A-c0; t = np.clip((v-hold)/(1-hold), 0, 1)*rows; pin = 1-smooth(0, .5, t); r = np.clip(t-.5, 0, rows-1); r0 = r.astype(int); r1 = np.minimum(r0+1, rows-1); fr = r-r0; i = np.arange(len(P)*2)
        for c, wc in ((c0, 1-fu), (c1, fu)):
            for q, wq in ((r0, 1-fr), (r1, fr)): W[i, base+c*rows+q] += wc*wq*(1-pin)
        W[:, :NB] += self.torso_w(p.V, shoulders)*pin[:, None]; p.W = W; self.parts.append(p); return p
    def cloak(self, q, cols, rows, hold, t=.008, lining=None, tint=None, **kw):
        """Two-sided spring cloth; the inside is a tinted copy or is painted
        from the front drawing."""
        lin = q.copy(); lin.name = lin.grp = "lining"; lin.V = q.V-vnormals(q.V, q.F)*t; lin.F = [f[::-1] for f in q.F]; lin.tint = tint
        if tint is None: lin.proj = None; lin.views = ("front",)
        n = len(q.V); two = Part(q.name, np.r_[q.V, lin.V], q.F); two.uvw = np.r_[q.uvw, q.uvw]; self.cape_w(two, cols, rows, hold, name=q.name.title(), **kw); self.parts.pop(); q.W, lin.W = two.W[:n], two.W[n:]; self.parts += [q, lin]
    def hand(self, S, target=900, inflate=0., mat=(.7, 0.), keep=.5, density=1.3, **kw):
        h = self.h; ids = [i for i in range(NB) if under(i, B[S+"Hand"])]; k = h.W[:, ids].sum(1) > keep; V, F, vi = h.sub(k); R, s, o = self.handR[S]; W = h.W[vi]*0; W[:, ids] = h.W[vi][:, ids]; W /= W.sum(1, keepdims=True)
        V = self.JT[B[S+"Hand"]]+(V-o)@R.T*s; N = vnormals(V, F); V = V+N*inflate; V = self.warp(V, W, False); p = Part("hand"+S, V, F, W, mat, density=density, **kw); simplify(p, target); self.parts.append(p); return p
    def face(self, marks, target=2600, keep=None, inflate=0., mat=(.55, 0.), density=2.2, extra=(), w="head", **kw):
        """Head surface warped so that anatomical landmarks meet the drawing."""
        h = self.h; k = h.W[:, [B["head"], B["neck"]]].sum(1) > .5; V, F, vi = h.sub(k); X = V; f = landmarks(h, V); src = [f[n] for n in marks]+[a for a, _ in extra]; dst = [marks[n] for n in marks]+[b for _, b in extra]
        if keep: K = keep(X); m = np.cumsum(K)-1; F = [[m[i] for i in q] for q in F if all(K[i] for i in q)]; V = V[K]
        eyes = []
        for s in "lr":
            e = np.zeros(len(h.V), bool); e[np.unique([i for q, g in zip(h.faces, h.fg) if g == f"helper-{s}-eye" for i in q])] = True; ev, ef, _ = h.sub(e, f"helper-{s}-eye"); eyes.append((ev, ef))
        out = tps(src, dst, V); p = Part("face", out, F, None, mat, density=density, **kw); p.V = p.V+vnormals(p.V, p.F)*inflate; p.prefer = {'front': 25.}; simplify(p, target); self.add(p, w if w != "head" else (lambda V: self.torso_w(V)))
        for ev, ef in eyes:
            q = Part("face", tps(src, dst, ev)+[0, -.001, 0], ef, None, (.25, 0.), density=density, **kw); q.grp = "face"; q.prefer = {'front': 25.}; simplify(q, 90); self.add(q, "head")
        return p
    # ---- posing
    def bones(self):
        J, JT, par, names, G = list(self.J), list(self.JT), list(PARENT), [b[0] for b in BONES], list(self.G)
        for n, p, pts in self.chains:
            q = B[p]
            for i, x in enumerate(pts): J.append(x); JT.append(x+self.JT[B[p]]-self.J[B[p]]); G.append(np.eye(3)); par.append(q); names.append(f"{n}.{i}"); q = len(J)-1
        return np.array(J), np.array(JT), par, names, G
    def warp(self, V, W, inverse=True):
        J, JT, _, _, G = self.bones(); n = W.shape[1]; M = np.zeros((n, 3, 4))
        for i in range(n): M[i, :, :3] = G[i]; M[i, :, 3] = J[i]-G[i]@JT[i]
        Q = np.einsum("vb,bij->vij", W, M)
        return np.linalg.solve(Q[:, :, :3], (V-Q[:, :, 3])[..., None])[..., 0] if inverse else np.einsum("vij,vj->vi", Q[:, :, :3], V)+Q[:, :, 3]
    # ---- one mesh, corner normals split at creases
    def mesh(self):
        nb = NB+sum(len(c[2]) for c in self.chains); V, W, T, pid, o = [], [], [], [], 0; sh = []
        for k, p in enumerate(self.parts): V.append(p.V); W.append(np.pad(p.W, ((0, 0), (0, nb-p.W.shape[1])))); t = p.tris(); T.append(t+o); sh.append(np.where((t >= p.inner).all(1), p.dark, np.where((t >= p.inner).any(1), .72, 1.)) if p.inner else np.ones(len(t))); pid += [k]*len(t); o += len(p.V)
        V, W, T, pid = np.concatenate(V), np.concatenate(W), np.concatenate(T), np.array(pid); fn = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-10; T, pid, fn = T[ok], pid[ok], fn[ok]; self.shade = np.concatenate(sh)[ok]
        crease = np.array([math.cos(math.radians(24 if p.flat else 62)) for p in self.parts]); return V, W/W.sum(1, keepdims=True), T, pid, corner_normals(T.astype(np.int64), fn, len(V), crease[pid])
    # ---- painting
    def load(self):
        self.img = {}
        for i, v in enumerate(self.views):
            a = cv2.imread(f"{SHEET}/{self.sheet}_{i}.webp", -1); m = (a[..., 3] > 140).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); m = self.fixmask(v, m) if hasattr(self, "fixmask") else m
            e = cv2.erode(m, np.ones((5, 5), np.uint8)); from scipy import ndimage; _, (iy, ix) = ndimage.distance_transform_edt(e == 0, return_indices=True); c = a[iy, ix, :3].astype(np.float32)/255; soft = cv2.GaussianBlur(c, (0, 0), 3); c = np.where(e[..., None] > 0, c, soft)
            self.img[v] = (c[..., ::-1].copy(), np.clip(cv2.distanceTransform(m, cv2.DIST_L2, 5)/8, 0, 1))
    def depths(self):
        V, W, T, pid, N = self.M; self.zb = {}; gid = {g: i for i, g in enumerate(dict.fromkeys(p.grp for p in self.parts))}; self.gid = np.array([gid[p.grp] for p in self.parts])
        for v in self.views:
            X, Y = uv_of(V, v); z, f, _ = raster(X, Y, V@AXES[v][1], T, 2048, 2048); g = np.where(f >= 0, self.gid[pid[np.maximum(f, 0)]], -1); arm = np.array([p.grp.startswith(("hand", "vamb", "cuff", "sleeve", "arm")) for p in self.parts]); za = np.where((f >= 0) & arm[pid[np.maximum(f, 0)]], z, -1e9)
            self.zb[v] = (z, np.maximum(cv2.dilate(z, np.ones((17, 17), np.uint8)), cv2.dilate(za, np.ones((45, 45), np.uint8))-.03), g)
    def paint(self, P, N, part):
        """Colour and confidence for surface points."""
        col = np.zeros((len(P), 3), np.float32); wt = np.zeros(len(P), np.float32); cf = np.zeros(len(P)); allow = {v: np.array([p.views is None or v in p.views for p in self.parts])[part] for v in self.views}; pj = np.array([p.proj is not None for p in self.parts])[part]
        pjx = pj & np.array([p.tint is not None or p.full for p in self.parts])[part]
        fixed = np.array([p.colour is not None for p in self.parts])[part]
        for v in self.views:
            X, Y = uv_of(P, v); im, md = self.img[v]; z, zd, g = self.zb[v]; X2 = X+2*PPM*np.array([p.shift.get(v, 0.) for p in self.parts])[part]; xm = np.clip(np.round(X2).astype(int), 0, 2047); xi = np.clip(np.round(X).astype(int), 0, 2047); yi = np.clip(np.round(Y).astype(int), 0, 2047); d = P@AXES[v][1]; f = np.clip(N@AXES[v][1], 0, 1); k = f > .08
            vis = d > z[yi, xi]-.006-.012*(1-f); free = d > zd[yi, xi]-.022-.03*(1-f); q = vis*(.015+.985*free)*(.01+.99*md[yi, xm])*allow[v]*k*~pjx; w = f**4*q
            c = sample(im, X2, Y); r = AXES[v][0]; u = P@r
            for bv, u0, u1, z0, z1, gs, du, dz in self.clone:   # patch over a drawn hand with cloth from elsewhere
                if bv == v:
                    b = (u > u0) & (u < u1) & (P[:, 2] > z0) & (P[:, 2] < z1) & np.array([p.grp.startswith(gs) for p in self.parts])[part]
                    if b.any(): e = np.minimum(np.minimum(u-u0, u1-u), np.minimum(P[:, 2]-z0, z1-P[:, 2]))[b]; k = smooth(0, .02, e)[:, None]; c[b] = c[b]*(1-k)+k*sample(im, X2[b]+2*PPM*du, Y[b]-2*PPM*dz); q[b] = (allow[v]*(f > .08))[b]; w[b] = f[b]**4*q[b]
            for bv, u0, u1, z0, z1, gs, *test in self.block:   # things drawn in front of a garment
                if bv == v: b = (u > u0) & (u < u1) & (P[:, 2] > z0) & (P[:, 2] < z1) & np.array([p.grp.startswith(gs) for p in self.parts])[part]; b = b & test[0](c) if test else b; w = np.where(b, w*.002, w); q = np.where(b, 0, q)
            if self.grade is not None: c = self.grade(v, P, c, np.array([p.grp for p in self.parts])[part])
            if self.reject is not None: b = self.reject(v, P, c, np.array([p.grp for p in self.parts])[part]); w = np.where(b, w*.002, w); q = np.where(b, 0, q)
            w = w*(1+(np.array([p.prefer.get(v, 1.) for p in self.parts])[part]-1)*smooth(self.face_front, self.face_front+.22, f)); cf = np.maximum(cf, q*smooth(.08, .24, f)); col += c*w[:, None]; wt += w
        for k in np.unique(part[pj]):
            m = np.flatnonzero(part == k); r = self.parts[k].proj(P[m], N[m]); v, X, Y = r[:3]; X, Y = np.asarray(X), np.asarray(Y)
            if len(r) > 3 and r[3] is not None: m, X, Y = m[r[3]], X[r[3]], Y[r[3]]
            if not len(m): continue
            im = self.img[v][0]; xx = (2*(512+np.asarray(X)*PPM)).astype(np.float32); yy = (2*(1012-np.asarray(Y)*PPM)).astype(np.float32); col[m] = sample(im, xx, yy)*(self.parts[k].tint if self.parts[k].tint is not None else 1.); cf[m] = 1; wt[m] = 1
        col /= np.maximum(wt, 1e-6)[:, None]; cf[wt < 1e-6] = 0; wt = cf.astype(np.float32)
        for k in np.unique(part[fixed]): m = part == k; c = self.parts[k].colour; col[m] = np.array([int(c[i:i+2], 16)/255 for i in (1, 3, 5)]); wt[m] = 1
        return col, wt
    def fill(self, P, N, part, col, wt, thr=.06):
        """Hidden points copy the nearest painted point of the same garment,
        looking also at its mirror image."""
        g = self.gid[part]; bad = wt < thr; feat = lambda P, N: np.c_[P, N*.035]
        base = {}
        for k in np.unique(g[bad]):
            n = [p.grp for p in self.parts if self.gid[self.parts.index(p)] == k][0]; o = n[:-2] if n.endswith("_m") else n+"_m"; mm = [self.gid[i] for i, p in enumerate(self.parts) if p.grp == o]; clean = ~bad if self.nofill is None else ~bad & ~self.nofill(col, np.array([p.grp for p in self.parts])[part]); src = (g == k) & clean; m2 = src if not mm else (g == mm[0]) & clean
            A = np.r_[feat(P[src], N[src]), feat(P[m2]*[-1, 1, 1], N[m2]*[-1, 1, 1])+1e-3]; C = np.r_[col[src], col[m2]]; q = (g == k) & bad
            if len(A) < 8:   # never drawn: borrow from whatever is painted nearby
                src = ~bad; A = feat(P[src], N[src]); C = col[src]; print("  borrowed paint for", n, q.sum())
            s = max(1, len(A)//60000); A, C = A[::s], C[::s]; d, i = cKDTree(A).query(feat(P[q], N[q]), k=4); w = 1/(d+2e-3); col[q] = (C[i]*w[..., None]).sum(1)/w.sum(1)[:, None]
        for k, q in base.items(): print("  unpainted group", [p.grp for i, p in enumerate(self.parts) if self.gid[i] == k][0], q.sum())
        return col
    def ready(self): self.M = self.mesh(); self.load(); self.depths(); print(self.slug, "tris", len(self.M[2]))
    def view(self, right, toward, size=760, ppm=370, cx=0, cz=1., lit=True, hole=False):
        V, W, T, pid, N = self.M; up = np.cross(toward, right); up = up if up[2] > 0 else -up; X = size*.4+(V@right-cx)*ppm; Y = size/2-((V-[0, 0, cz])@up)*ppm; z, f, b = raster(X, Y, V@toward, T, size, int(size*.8)); m = f >= 0; t = f[m]; P = (V[T[t]]*b[m][..., None]).sum(1); n = norm((N[t]*b[m][..., None]).sum(1)); c, w = self.paint(P, n, pid[t])
        if hole: c[w < .06] = (1, 0, 1)
        else: c = self.fill(P, n, pid[t], c, w)*self.shade[t][:, None]
        if lit: L = norm(toward*.6+up*.6+right*.35); c = c*(.62+.6*np.clip(n@L, 0, 1))[:, None]
        o = np.full((*f.shape, 3), .36, np.float32); o[m] = c; return (np.clip(o, 0, 1)**(1/1.15)*255).astype(np.uint8)[..., ::-1]
    def preview(self, out):
        a = []; b = []
        for i, v in enumerate(self.views):
            r, t = AXES[v]; a.append(self.view(r, t, 860, 412)); s = cv2.resize(cv2.imread(f"{SHEET}/{self.sheet}_{i}.webp", -1), (1024, 1024), interpolation=cv2.INTER_AREA); s = np.where(s[..., 3:] > 128, s[..., :3], 92).astype(np.uint8); s = (255*(s/255.)**(1/1.15)).astype(np.uint8); k = 412/PPM; M = np.array([[k, 0, 860*.4-512*k], [0, k, 430+412-1012*k]]); b.append(cv2.warpAffine(s, M, (688, 860), flags=cv2.INTER_AREA, borderValue=(92, 92, 92)))
        cv2.imwrite(f"{out}/{self.sheet}_cmp.jpg", np.vstack([np.hstack(b), np.hstack(a)]), [1, 90])
        q = []
        for az, el in ((32, 12), (-38, 12), (150, 14), (-145, 14)):
            t = rot("Z", az)@rot("X", el)@np.array([0, 1., 0]); r = norm(np.cross(t, [0, 0, 1])); q.append(self.view(r if r@AXES["front"][0]*np.cos(np.radians(az)) > 0 else r, t, 860, 412))
        hz = self.J[B["head"]][2]+.05; h = [self.view(norm(np.cross(rot("Z", az)@[0, 1., 0], [0, 0, 1])), rot("Z", az)@np.array([0, 1., 0]), 860, 1250, cz=hz) for az in (0, 35, 90, -35)]
        cv2.imwrite(f"{out}/{self.sheet}_turn.jpg", np.vstack([np.hstack(q), np.hstack(h)]), [1, 90])

# ------------------------------------------------------------ shared garments
def boot(c, ankle, toe, w=.052, h=.11, heel=.075, sole=.018, mat=(.55, .1), shaft=None, **kw):
    """Shoe from the heel to the toe; the right one, mirrored for the left."""
    a, t = np.array([*ankle, 0.]), np.array([*toe, 0.]); d = norm(t-a); L = np.linalg.norm(t-a); s = np.array([-heel, -heel+.012, -heel*.4, .02, L*.45, L*.72, L*.90, L-.008, L]); hh = np.array([.03, h*.75, h, h*.98, h*.72, .074, .064, .048, .022]); ww = np.array([.6, .78, .86, .86, .95, 1.08, 1.0, .72, .35])*w
    th = np.arange(18)/18*TAU; P = []
    for y, z, x in zip(s, hh, ww): P.append(np.stack([np.sign(np.cos(th))*np.abs(np.cos(th))**.75*x, 0*th+y, (np.sin(th)*.5+.5)**.85*z], 1))
    V = np.concatenate(P); F = grid_faces(len(s), 18, True)+[list(range(18)), list(range((len(s)-1)*18, len(s)*18))[::-1]]; p = Part("boot", V, F, mat=mat, **kw); outward(p.V, p.F)
    if not outward.ok: p.F = [f[::-1] for f in p.F]
    q = p.V[:, 2] < sole; p.V[q, 0] *= 1.06; p.xf(np.stack([np.cross(d, [0, 0, 1]), d, [0, 0, 1]], 1), a); c.add(p, "rleg", True)
def strap(name, pts, w, t=.004, m=None, up=(0, 0, 1), n=8, **kw):
    P = np.asarray(pts, float); P = catmull(P, m or 3*len(P)); return tube(name, np.c_[P, np.full(len(P), t), np.full(len(P), w)], n=n, up=up, e=3.5, **kw)

@njit(cache=True)
def _cn(T, fn, st, inc, cosc):
    out = np.zeros((len(T), 3, 3))
    for t in range(len(T)):
        a = fn[t]/np.sqrt((fn[t]**2).sum())
        for c in range(3):
            v = T[t, c]; s = np.zeros(3)
            for k in range(st[v], st[v+1]):
                f = inc[k]; b = fn[f]
                if (a*b).sum() >= cosc[t]*np.sqrt((b*b).sum()): s += b
            out[t, c] = s/max(np.sqrt((s*s).sum()), 1e-12)
    return out
def corner_normals(T, fn, nv, cosc):
    f = np.repeat(np.arange(len(T)), 3); v = T.ravel(); o = np.argsort(v, kind="stable"); st = np.r_[0, np.cumsum(np.bincount(v, minlength=nv))]; return _cn(T, fn, st.astype(np.int64), f[o].astype(np.int64), cosc.astype(float))

def landmarks(h, V):
    """Named points on the anatomy source's head (V: its head vertices)."""
    c = np.abs(V[:, 0]) < .008; m = h.marks; ez = m["l-eye"][2]; L = {}
    fr = lambda lo, hi, x=0., wx=.008: (lambda q: q[np.argmax(q[:, 1])])(V[(np.abs(V[:, 0]-x) < wx) & (V[:, 2] > lo) & (V[:, 2] < hi)])
    nose = fr(ez-.044, ez-.03); L["nose"] = nose*[0, 1, 1]; L["brow"] = fr(ez+.018, ez+.03)*[0, 1, 1]; mz = ez-.068; L["mouth"] = fr(mz-.003, mz+.003)*[0, 1, 1]
    lowf = V[c & (V[:, 1] > nose[1]-.05)]; ch = lowf[np.argmin(lowf[:, 2])]; L["chin"] = fr(ez-.107, ez-.101)*[0, 1, 1]; L["chinlow"] = ch*[0, 1, 1]
    for s, k in (("l", "l-eye"), ("r", "r-eye")): p = fr(m[k][2]-.004, m[k][2]+.004, m[k][0], .006); L[k] = p
    top = V[np.argmax(V[:, 2])]; L["top"] = top*[0, 1, 1]; bk = V[c & (V[:, 2] > ez-.03)]; L["back"] = bk[np.argmin(bk[:, 1])]*[0, 1, 1]
    for s in (-1, 1):
        n = "l" if s < 0 else "r"; side = V[(V[:, 0]*s > 0)]; e = side[np.argmax(np.abs(side[:, 0])+(side[:, 2] < ez-.05)*-1)]; L["ear-"+n] = e
        q = side[(np.abs(side[:, 2]-(ez-.035)) < .008) & (side[:, 1] > e[1]+.03)]; L["cheek-"+n] = q[np.argmax(np.abs(q[:, 0]))]
        q = side[(np.abs(side[:, 2]-(ch[2]+.03)) < .008) & (side[:, 1] > e[1]+.0)]; L["jaw-"+n] = q[np.argmax(np.abs(q[:, 0]))]
        q = side[(np.abs(side[:, 2]-(ez+.035)) < .006) & (side[:, 1] > e[1]+.02)]; L["temple-"+n] = q[np.argmax(np.abs(q[:, 0]))]
        q = side[(np.abs(side[:, 2]-mz) < .004) & (np.abs(np.abs(side[:, 0])-.022) < .004)]; L["lip-"+n] = q[np.argmax(q[:, 1])]
    return L
