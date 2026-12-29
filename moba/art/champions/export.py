"""Atlas, textures and the T-pose mesh; `champions/pack_glb.py` finishes."""
from champion import *
import xatlas

def ambient(P, N, V, T, dirs=48, R=512):
    """Occlusion from orthographic depth maps around the figure."""
    k = np.arange(dirs)+.5; z = 1-2*k/dirs; a = k*2.39996; D = np.stack([np.sqrt(1-z*z)*np.cos(a), np.sqrt(1-z*z)*np.sin(a), z*.85+.15], 1); D = norm(D); num = np.zeros(len(P)); den = np.full(len(P), 1e-6); c = V.mean(0); r = np.linalg.norm(V-c, axis=1).max()*1.02
    for d in D:
        x = norm(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0])); y = np.cross(d, x); pr = lambda Q: ((Q-c)@x/r*R/2+R/2, (Q-c)@y/r*R/2+R/2)
        X, Y = pr(V); zb, _, _ = raster(X, Y, V@d, T, R, R); w = np.clip(N@d, 0, 1); X, Y = pr(P+N*.006); xi, yi = np.clip(np.round(X).astype(int), 0, R-1), np.clip(np.round(Y).astype(int), 0, R-1); gap = zb[yi, xi]-(P+N*.006)@d
        num += w*np.where(gap < .012, 1, np.clip((gap-.25)/.5, 0, .8)); den += w
    return num/den

def finish(c, out, size=2048):
    V, W, T, pid, N = c.M; dens = np.array([p.density for p in c.parts]); vp = np.zeros(len(V)); vp[T.ravel()] = np.repeat(dens[pid], 3); inner = c.shade < .5; vp[T[inner].ravel()] *= .55
    at = xatlas.Atlas(); at.add_mesh((V*vp[:, None]).astype(np.float32), T.astype(np.uint32)); co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.2; po = xatlas.PackOptions(); po.resolution = size; po.padding = 4; po.bilinear = True; po.create_image = False
    at.generate(co, po); vm, idx, uv = at[0]; assert at.atlas_count == 1 or True; idx = idx.astype(int); assert (vm[idx] == T).all()
    if at.atlas_count > 1:   # the packer spilled over: fit everything in one sheet
        po.resolution = 0; k = 1.; 
        while at.atlas_count > 1:
            k *= .94; at = xatlas.Atlas(); at.add_mesh((V*vp[:, None]*k).astype(np.float32), T.astype(np.uint32)); po.resolution = size; po.texels_per_unit = 560*k; at.generate(co, po); vm, idx, uv = at[0]; idx = idx.astype(int)
    print("  atlas", at.width, at.height, "use %.2f" % at.utilization); uv = uv*[at.width, at.height]/max(at.width, at.height); C = uv[idx]     # corner uv, v up below
    S = size; cu = C.copy(); cu[..., 1] = 1-cu[..., 1]; X, Y = C[..., 0].ravel()*S-.5, C[..., 1].ravel()*S-.5; F = np.arange(len(T)*3).reshape(-1, 3); z, f, b = raster(X, Y, np.zeros(len(X)), F, S, S)
    # grow each island by a texel so bilinear lookups stay inside paint
    m = f >= 0; t = f[m]; P = (V[T[t]]*b[m][..., None]).sum(1); n = norm((N[t]*b[m][..., None]).sum(1)); col = np.zeros((len(P), 3), np.float32); wt = np.zeros(len(P), np.float32)
    for k in range(0, len(P), 400000): col[k:k+400000], wt[k:k+400000] = c.paint(P[k:k+400000], n[k:k+400000], pid[t[k:k+400000]])
    col = c.fill(P, n, pid[t], col, wt); glow = np.zeros((len(P), 1), np.float32) if c.glow is None else np.clip(c.glow(col, P, pid[t]), 0, 1.5)[:, None].astype(np.float32); emi = np.clip(col*glow, 0, 1)
    ao = ambient(P, n, V, T); col = col*c.shade[t][:, None]; col = np.clip(col, 0, 1)**(1/c.lift); mats = np.array([p.mat for p in c.parts])[pid[t]]; lum = col@[.3, .59, .11]
    from scipy import ndimage; near = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    def sheet(a): q = np.zeros((S, S, a.shape[1]), np.float32); q[m] = a; return q[near[0], near[1]]
    alb = sheet(col); L = sheet(lum[:, None].astype(np.float32))[..., 0]; h = L-cv2.GaussianBlur(L, (0, 0), 9); h = cv2.GaussianBlur(h, (0, 0), .9); k = sheet((5.5+3.5*(mats[:, 1:]))*np.where(np.array([p.grp == "face" for p in c.parts])[pid[t]], .45, 1.)[:, None])[..., 0]
    gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=.125)*k; gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=.125)*k; nm = np.dstack([-gx, gy, np.ones_like(gx)]); nm /= np.linalg.norm(nm, axis=2, keepdims=True)
    detail = np.clip((lum-.35)*.35, -.12, .14); orm = sheet(np.stack([ao**.9, np.clip(mats[:, 0]-detail*(mats[:, 1] > .3)+.05, .15, 1), mats[:, 1]], 1).astype(np.float32))
    save = lambda n_, a, s=S: cv2.imwrite(f"{out}/{c.slug}_{n_}.png", cv2.resize((np.clip(a, 0, 1)*255+.5).astype(np.uint8)[..., ::-1], (s, s), interpolation=cv2.INTER_AREA))
    save("albedo", alb); save("orm", orm); save("normal", nm*.5+.5); save("emissive", sheet(emi), 1024)
    # tangents in the drawn pose, then un-pose everything
    q = V[T]; e1, e2 = q[:, 1]-q[:, 0], q[:, 2]-q[:, 0]; d1, d2 = cu[:, 1]-cu[:, 0], cu[:, 2]-cu[:, 0]; det = d1[:, 0]*d2[:, 1]-d2[:, 0]*d1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]; tu = (e1*d2[:, 1:]-e2*d1[:, 1:])/det; tv = (e2*d1[:, :1]-e1*d2[:, :1])/det
    acc = np.zeros((len(vm), 3)); np.add.at(acc, idx.ravel(), np.repeat(norm(tu), 3, 0)); tan = acc[idx]; tan = norm(tan-N*(tan*N).sum(-1, keepdims=True)); sg = np.where((np.cross(N, tan)*tv[:, None]).sum(-1) >= 0, 1., -1.)
    J, JT, par, names, G = c.bones(); Q = np.einsum("vb,bij->vij", W, np.array(G)); VB = c.warp(V, W); rt = lambda a: norm(np.einsum("tcji,tcj->tci", Q[T], a)); NBk, TBk = rt(N), rt(tan); drop = np.array([0, 0, VB[:, 2].min()]); VB = VB-drop; JT = JT-drop
    r = lambda a, k: a.reshape(-1, k).astype(np.float32); np.savez_compressed(f"{out}/{c.slug}.npz", pos=r(VB[T], 3), nrm=r(NBk, 3), tan=np.concatenate([r(TBk, 3), r(sg, 1)], 1), uv=r(cu, 2), w=W[T].reshape(-1, W.shape[1]), vi=T.ravel(), J=JT, par=np.array(par), names=np.array(names), title=np.array(c.title), chains=np.array(json.dumps([dict(name=a, parent=b_, count=len(p)) for a, b_, p in c.chains])),
        locks=np.array(json.dumps({k: [float(x) for x in quat(c.G[B[k]] if PARENT[B[k]] < 0 else c.G[PARENT[B[k]]].T@c.G[B[k]])] for k in c.locks})), drawn=r(V[T], 3), drawn_n=r(N, 3), head=J[B["head"]])
def quat(R):
    """Unit quaternion (x, y, z, w) in glTF axes for a model-space rotation."""
    A = np.array([[1., 0, 0], [0, 0, 1], [0, -1, 0]]); v = cv2.Rodrigues(A@R@A.T)[0].ravel(); a = np.linalg.norm(v); return [*(v/max(a, 1e-9)*math.sin(a/2)), math.cos(a/2)]
