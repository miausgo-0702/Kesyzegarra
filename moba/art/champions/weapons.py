"""Handhelds matching the turnaround sheets, in canonical palm coordinates
(+Y from the grip to the tip). The bow is cut straight out of the drawing.
Usage: weapons.py <output dir>"""
import sys, os, io, math, json, struct
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from weapons_base import Prop, hexc, unit, shade, ell, ball, plate
PPM = 1024/2.05; SHEET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "views")

def longsword():
    p = Prop("forge-sword"); p.mat("Steel blade", .85, .26); p.mat("Dark steel fittings", .8, .42); p.mat("Leather grip", 0., .7); p.mat("Bronze pommel", .8, .4)
    ys = np.array([.115, .2, .5, .75, .90, .965, .995]); w = np.array([.027, .0265, .0235, .0205, .0175, .010, .0008]); t = np.array([.0052, .005, .0042, .0036, .003, .002, .0004]); lo, hi = hexc("#7f8791"), hexc("#dfe5ec")
    R = [[(0, y, b), (h, y, b*.42), (h*.55, y, 0), (h, y, -b*.42), (0, y, -b), (-h, y, -b*.42), (-h*.55, y, 0), (-h, y, b*.42)] for y, b, h in zip(ys, w, t)]
    p.loft("Steel blade", R, lambda q, a, u: lo+(hi-lo)*(np.clip(abs(q[2])/.026, 0, 1)**1.5)*(.86+.14*math.sin(q[1]*70)))
    steel = shade("#33363b", "#8d939b", 1, .07, .13); x = np.linspace(-.115, .115, 15); f = np.abs(x)/.115
    p.sweep("Dark steel fittings", np.stack([0*x, .102+.010*f**3, x], 1), .0085+.0075*f**6+.004*np.exp(-(x/.018)**2), 8, steel, side=(0, 1, 0), flat=.8)
    brown = shade("#24150e", "#6b4027", 2, -.02, .02); n = 30; p.loft("Leather grip", [ell(-.105+.195*i/(n-1), .0125+.0018*(i % 2)+.002*math.sin(i/(n-1)*math.pi), .0145+.0018*(i % 2)+.002*math.sin(i/(n-1)*math.pi), 10) for i in range(n)], brown)
    bz = shade("#3c3026", "#a8906c", 1, -.17, -.10); a = np.arange(20)*2*math.pi/20; plate(p, "Bronze pommel", np.stack([.032*np.cos(a), -.134+.032*np.sin(a)], 1), .013, bz, ax="x", bevel=.8)
    for sx in (.0135, -.0135):
        for (ay, az) in ((.021, .0045), (.0045, .021)): plate(p, "Bronze pommel", [(-az, -.134-ay), (az, -.134-ay), (az, -.134+ay), (-az, -.134+ay)], .0022, lambda *_: hexc("#c9b795"), ax="x", at=sx)
    return p

def sabre():
    p = Prop("crimson-sabre"); p.mat("Black grip", .5, .42); p.mat("Aged bronze", .85, .36); p.mat("Red blade glow", 0., .3, hexc("#ff1a1c"), 3.); p.mat("Hot blade core", 0., .3, hexc("#ff2a22"), 4.)
    br = shade("#4a2c18", "#d9a86c", 2, -.03, .03); bk = shade("#0d0c0e", "#46403d", 2, -.02, .03); ring = lambda m, prof, c: p.loft(m, [ell(y, r, r, 14) for y, r in prof], c)
    ring("Aged bronze", [(-.150, .010), (-.146, .020), (-.128, .024), (-.112, .021), (-.108, .016)], br); n = 25; p.loft("Black grip", [ell(-.108+.166*i/(n-1), .0155+.0022*(i % 2), .0155+.0022*(i % 2), 12) for i in range(n)], bk)
    ring("Aged bronze", [(.056, .017), (.060, .024), (.070, .025), (.074, .019), (.082, .019), (.086, .027), (.112, .028), (.118, .024), (.126, .030), (.140, .030), (.146, .022)], br)
    for k in range(6): a = k*math.pi/3; p.sweep("Aged bronze", [(math.cos(a)*.029, .086, math.sin(a)*.029), (math.cos(a)*.034, .104, math.sin(a)*.034), (math.cos(a)*.030, .142, math.sin(a)*.030)], .0045, 5, br, side=(0.3, .1, 1))
    ring("Red blade glow", [(.140, .020), (.150, .0185), (.158, .0150)], lambda *_: hexc("#ff3a30"))
    y = np.array([.150, .30, .60, .84, .885, .905, .915]); r = np.array([.0145, .0142, .0135, .0128, .011, .007, .0006]); p.loft("Hot blade core", [ell(a, b, b, 12) for a, b in zip(y, r)], lambda q, t, u: hexc("#ff8a7c")); return p

def bow(out):
    """The upper limb is unobstructed in the drawing; the lower one mirrors it."""
    from scipy.spatial import Delaunay
    from PIL import Image
    im = cv2.imread(f"{SHEET}/ranger_1.webp", -1); k = 2*PPM; px = lambda u, z: np.array([1024+u*k, 2024-z*k]); tip, low = np.array([-.335, 1.645]), np.array([.430, .560]); ax = unit(tip-low); fw = np.array([-ax[1], ax[0]]); fw = fw if fw[0] < 0 else -fw; grip = np.array([-.098, .955]); s0 = float((grip-low)@ax)
    H, W = 1000, 530; m = 1/1100.; X0, Y0 = -.365, .0  # texture space: (forward from the grip, along the bow)
    jj, ii = np.meshgrid(np.arange(W), np.arange(H)); f = X0+jj*m; a = Y0+(H-1-ii)*m; P = grip+f[..., None]*fw+a[..., None]*ax; q = px(P[..., 0], P[..., 1]); q = np.stack([1024+P[..., 0]*k, 2024-P[..., 1]*k], -1).astype(np.float32); cut = cv2.remap(im, q[..., 0], q[..., 1], cv2.INTER_CUBIC, borderValue=0)
    dist = np.abs((P-low)@fw); mask = (cut[..., 3] > 120)&(dist > .02+0*a); mask = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)); body = (a < .085) | ((a < .30) & (f < -.028)); mask[body] = 0     # hand and forearm: replaced by the wrapped grip
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask); keep = 1+np.argmax(st[1:, 4]); mask = (lab == keep).astype(np.uint8); cv2.imwrite(f"{out}/bow_cut.png", np.where(mask[..., None] > 0, cut[..., :3], 90)); D = cv2.distanceTransform(mask, cv2.DIST_L2, 5)*m
    cn = max(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0]; edge = cv2.approxPolyDP(cn, 1.6, True)[:, 0]; step = 15; g = np.array([(x, y) for y in range(0, H, step) for x in range((y//step % 2)*7, W, step) if D[y, x] > .0045]); ridge = np.array([(x, y) for y in range(4, H, 12) for x in [int(np.argmax(D[y]))] if D[y, x] > .003]); Q = np.unique(np.concatenate([edge, g, ridge]), axis=0); T = Delaunay(Q).simplices; c = Q[T].mean(1).astype(int); T = T[mask[c[:, 1], c[:, 0]] > 0]
    th = np.sqrt(np.clip(D[Q[:, 1], Q[:, 0]], 0, .022)*.022)*.95; on = D[Q[:, 1], Q[:, 0]] < .0016; th[on] = .0008; y = Y0+(H-1-Q[:, 1])*m; z = -(X0+Q[:, 0]*m); uv = np.stack([(Q[:, 0]+.5)/W, (Q[:, 1]+.5)/H], 1); V, U, F = [], [], []
    for sd in (1, -1):
        for sx in (1, -1):
            o = sum(len(v) for v in V); v = np.stack([sx*th, sd*y, z], 1); t = T.copy(); nn = np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]]); fl = nn[:, 0]*sx < 0; t[fl] = t[fl][:, ::-1]; V.append(v); U.append(uv); F.append(t+o)
    V, U, F = np.concatenate(V), np.concatenate(U), np.concatenate(F); fn = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, i], fn) for i in range(3)]; N = unit(N)
    col = cut[..., 2::-1].astype(np.float32)/255; from scipy import ndimage; e = cv2.erode(mask, np.ones((5, 5), np.uint8)); _, (iy, ix) = ndimage.distance_transform_edt(e == 0, return_indices=True); col = col[iy, ix]; glow = np.clip((col[..., 0]-col[..., 1]*1.35-.16)/.35, 0, 1)[..., None]*col
    jpg = lambda a: (lambda b: (Image.fromarray(np.uint8(np.clip(a, 0, 1)*255)).resize((512, 1024), Image.LANCZOS).save(b, "JPEG", quality=92), b.getvalue())[1])(io.BytesIO())
    p = Prop("verdant-bow"); p.mat("Leather wrap", 0., .75); p.mat("Pale string", 0., .5, hexc("#ff3a28"), 3.); bn = shade("#150f0e", "#4a342c", 2, -.03, .03)
    zz = lambda y0: -float(np.interp(abs(y0), [.0, .10], [.0, -z[np.argsort(y)][:14].mean()])); r = 24; p.loft("Leather wrap", [ell(-.105+.21*i/(r-1), .0165+.0022*(i % 2), .021+.0022*(i % 2), 10, (0, zz(-.105+.21*i/(r-1)))) for i in range(r)], bn)
    sy = float((tip-grip)@ax); sz = float(-((tip-grip)@fw)); p.sweep("Pale string", [(0, -sy, sz), (0, 0, sz), (0, sy, sz)], .0024, 5, lambda *_: hexc("#c8473a")); f_ = f"{out}/verdant-bow.glb"; p.write(f_)
    # append the textured limbs to the plain props
    b = open(f_, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; doc = json.loads(b[20:20+n]); blob = bytearray(b[28+n:]); A, B = doc["accessors"], doc["bufferViews"]
    def put(a, ct, ty, mm=False, tg=34962):
        while len(blob) % 4: blob.append(0)
        B.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=tg)); blob.extend(a.tobytes()); d = dict(bufferView=len(B)-1, componentType=ct, count=a.size if ty == "SCALAR" else len(a), type=ty)
        if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        A.append(d); return len(A)-1
    def pic(a):
        while len(blob) % 4: blob.append(0)
        d = jpg(a); B.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(d))); blob.extend(d); return dict(mimeType="image/jpeg", bufferView=len(B)-1)
    doc["images"] = [pic(col**.86), pic(glow)]; doc["textures"] = [dict(source=0, sampler=0), dict(source=1, sampler=0)]; doc["samplers"] = [dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)]; doc["materials"].append(dict(name="Demon horn", pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=.1, roughnessFactor=.5), emissiveTexture=dict(index=1), emissiveFactor=[1, 1, 1], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=5.))))
    w3 = lambda a: a.astype(np.float32); doc["meshes"][0]["primitives"].append(dict(attributes=dict(POSITION=put(w3(V), 5126, "VEC3", True), NORMAL=put(w3(N), 5126, "VEC3"), TEXCOORD_0=put(w3(U), 5126, "VEC2")), indices=put(F.astype(np.uint16).ravel(), 5123, "SCALAR", tg=34963), material=len(doc["materials"])-1))
    while len(blob) % 4: blob.append(0)
    doc["buffers"][0]["byteLength"] = len(blob); js = json.dumps(doc, separators=(",", ":")).encode(); js += b" "*(-len(js) % 4); open(f_, "wb").write(struct.pack("<4sII", b"glTF", 2, 28+len(js)+len(blob))+struct.pack("<II", len(js), 0x4E4F534A)+js+struct.pack("<II", len(blob), 0x004E4942)+bytes(blob)); print("limbs", len(F), "tris; tip", V[:, 1].max().round(3), "string", round(sy, 3), round(sz, 3), len(blob)//1024, "KB")
if __name__ == "__main__":
    for f in (longsword, sabre): p = f(); p.write(f"{sys.argv[1]}/{p.name}.glb")
    bow(sys.argv[1])
