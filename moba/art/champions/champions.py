"""Build one champion: blender -b -P champions.py -- <warrior|mage|ranger|healer|warden> <preview|final> <out dir>"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from champlib import *
D = HERE+"/decals/"
MALE = "macrodetails/caucasian-male-young"; UNI = "macrodetails/universal-male-young-maxmuscle-averageweight"
AVG = "macrodetails/universal-male-young-averagemuscle-averageweight"

def head_keep(V, W): return W[:, [B["head"], B["neck"]]].sum(1) > .5
def hand_keep(side):
    ids = [i for i in range(NB) if Body._under(i, B[side+"Hand"])]
    return lambda V, W: W[:, ids].sum(1) > .55
def zero(z, th): return 0*th

def decimate(part, ratio, body=None):
    me = bpy.data.meshes.new("d"); me.from_pydata([tuple(v) for v in part.V], [], part.F); ob = bpy.data.objects.new("d", me)
    bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    for i in range(part.W.shape[1]):
        nz = np.nonzero(part.W[:, i] > 1e-3)[0]
        if len(nz):
            g = ob.vertex_groups.new(name=str(i))
            for k in nz: g.add([int(k)], float(part.W[k, i]), "REPLACE")
    m = ob.modifiers.new("d", "DECIMATE"); m.ratio = ratio; m.use_symmetry = True; m.symmetry_axis = "X"; bpy.ops.object.modifier_apply(modifier="d")
    V = np.array([v.co for v in me.vertices]); W = np.zeros((len(V), part.W.shape[1])); names = [int(g.name) for g in ob.vertex_groups]
    for v in me.vertices:
        for g in v.groups: W[v.index, names[g.group]] = g.weight
    F = [list(p.vertices) for p in me.polygons]; bpy.data.objects.remove(ob)
    return Part(part.name, V, F, part.mat, W/np.maximum(W.sum(1, keepdims=True), 1e-9))

def cape(c, name, mat, inner, top, spread=.52, back=.26, y0=-.17, zb=.07, nu=33, nv=20, folds=5, amp=.032, thick=.008, tatter=0, cols=3, rows=4, phi=78, trim=None, hold=.12, anchor="upperChest", seed=1, sag=0.):
    """Hanging cloth driven by spring chains; `top` is a control curve L->R."""
    T = catmull(top, nu); u = np.linspace(0, 1, nu); ph = np.radians(np.linspace(-phi, phi, nu)); rnd = np.random.RandomState(seed)
    bx, by = spread*np.sin(ph), y0-back*np.cos(ph); jag = np.zeros(nu)
    if tatter: jag = tatter*np.abs(np.sin(u*np.pi*7+.6))**.6*(.4+.6*rnd.rand(nu))
    P = np.zeros((nv, nu, 3)); vs = np.linspace(0, 1, nv)
    for i, v in enumerate(vs):
        k = v**.75; z = T[:, 2]+(zb+jag-T[:, 2])*v; f = np.cos(u*TAU*folds+1.2*np.sin(v*2.2))*amp*smooth(.02, .75, v)
        x = T[:, 0]+(bx-T[:, 0])*k; y = T[:, 1]+(by-T[:, 1])*(v**.5)
        P[i, :, 0] = x+f*np.sin(ph)*.7; P[i, :, 1] = y-f*np.cos(ph*.7)-sag*np.sin(v*np.pi)*np.cos(ph); P[i, :, 2] = z
    F = [f[::-1] for f in grid_faces(nv, nu, False)]
    q = P.reshape(-1, 3)[F[len(F)//2]]
    if np.cross(q[2]-q[0], q[3]-q[1])[1] > 0: F = [f[::-1] for f in F]
    p = solid(P.reshape(-1, 3), F, thick, mat=mat, inner=inner, name=name)
    if trim:
        nf = len(F); 
        for k in range(nf):
            i, j = k//(nu-1), k % (nu-1)
            if j in (0, nu-2) or i == nv-2: p.mats[k] = trim; p.mats[k+nf] = trim
    for a in range(cols):
        j = int(round(a/(cols-1)*(nu-1)*.84+(nu-1)*.08))
        c.chain(f"{name}{a}", anchor, [P[int(round((hold+(1-hold)*(r/rows)*.95)*(nv-1))), j] for r in range(rows)])
    U = np.tile(u, nv); Vv = np.repeat(vs, nu)
    p.W = c.cape_weights(p.V, np.concatenate([U, U]), np.concatenate([Vv, Vv]), cols, rows, anchor, hold); c.parts.append(p); return P

def fleur(h, mat, depth=.008):
    half = [(0, 0), (.16, 0), (.10, .16), (.30, .20), (.12, .30), (.34, .30), (.50, .46), (.44, .66), (.32, .56), (.30, .48), (.17, .46), (.20, .66), (.12, .84), (0, 1.02)]
    pts = [(x*h*.9, z*h) for x, z in half]+[(-x*h*.9, z*h) for x, z in half[1:-1][::-1]]
    return prism("fleur", pts, depth, mat, depth*.35)

def brooch(r, rim, face, emblem=None):
    out = [lathe("brooch", [(r, 0), (r, .008), (r*.9, .014), (r*.8, .011), (r*.78, .007)], rim, 20, "Y"), lathe("bface", [(r*.8, .004), (r*.7, .010), (0, .013)], face, 20, "Y")]
    if emblem == "cross":
        for w, h in ((.62, .17), (.17, .62)): out.append(box("bx", (r*w*2*.8, .018, r*h*2*.8), rim, .003))
    return out

def place(parts, t, n=(0, 1, 0), up=(0, 0, 1)):
    n = norm(n); x = norm(np.cross(n, up)); z = np.cross(x, n); R = np.stack([x, n, z], 1)
    return [p.xf(R, t) for p in parts]

def eye_faces(c, colour, glow, white="#d9d2c8", scale=1.0):
    """Painted eyeballs: iris position is measured from the rig markers."""
    b = c.body
    for s, side in (("l", "left"), ("r", "right")):
        k = np.zeros(len(b.V), bool); ids = np.unique([i for f, g in zip(b.faces, b.fgroup) if g == f"helper-{s}-eye" for i in f]); k[ids] = True
        p = body_part(b, "eye", lambda V, W: k, "EyeWhite", group=f"helper-{s}-eye"); ctr = p.V.mean(0); f = ctr+[0, p.V[:, 1].max()-ctr[1], 0]
        p.mats = []
        for q in p.F:
            m = p.V[q].mean(0); r = math.hypot(m[0]-f[0], m[2]-f[2]); p.mats.append("EyePupil" if r < .0028*scale and m[1] > ctr[1] else "EyeIris" if r < .0065*scale and m[1] > ctr[1] else "EyeWhite")
        c.add(p, "head")
    c.mats.add("EyeWhite", white, rough=.35, kind="plain", ao=1.2, edge=0); c.mats.add("EyeIris", colour, rough=.2, kind="plain", emit=colour if glow else None, glow=glow, edge=0); c.mats.add("EyePupil", "#050507", rough=.1, kind="plain", edge=0)

# ================================================================ WARRIOR
def warrior():
    b = Body({MALE: 1, UNI: 1, "macrodetails/height/male-young-maxmuscle-averageweight-maxheight": .4, "torso/torso-scale-horiz-incr": .55, "chin/chin-width-incr": .4, "cheek/l-cheek-bones-incr": .5, "cheek/r-cheek-bones-incr": .5}, 1.86, 1.10, 1.14)
    c = Champion("set01-warrior", "Masked King", b); M = c.mats
    M.add("Mail", "#5b6068", light="#aeb4bd", dark="#15161a", rough=.42, metal=.9, kind="mail", bump=.8, scale=.62)
    M.add("Tabard", "#d9ceb6", dark="#9a8a70", light="#f4ecd8", rough=.86, kind="cloth", stroke=.35, decals=[(D+"cross.png", (0, 1.265), (.30, .30), 1)])
    M.add("Veil", "#dcd3c0", dark="#9d907b", light="#f8f2e4", rough=.85, stroke=.35)
    M.add("Trim", "#8a2028", dark="#3c0b10", light="#d8a64c", rough=.6, kind="engraved", edge=.6)
    M.add("CapeOut", "#33141a", dark="#12070b", light="#5c2028", rough=.82, stroke=.35); M.add("CapeIn", "#c9bca2", dark="#857760", light="#ece2cc", rough=.88)
    M.add("Steel", "#8b919b", dark="#33363d", light="#e6ebf2", rough=.36, metal=.95, kind="metal", edge=.8, bump=.5)
    M.add("SteelEng", "#7d8089", dark="#25262c", light="#d9dde4", rough=.38, metal=.95, kind="engraved", edge=.8, bump=.6)
    M.add("Gold", "#b98635", dark="#4a2c0e", light="#ffe19a", rough=.32, metal=.95, kind="metal", edge=.9)
    M.add("GoldEng", "#a87730", dark="#3d240b", light="#f6d384", rough=.36, metal=.95, kind="engraved", edge=.9, bump=.6)
    M.add("Mask", "#a4a7ab", dark="#3e3d40", light="#f4f1ea", rough=.27, metal=.97, kind="metal", edge=.75, bump=.35)
    M.add("Leather", "#3a2519", dark="#140b07", light="#7d5636", rough=.62, kind="leather"); M.add("Ruby", "#a30f18", light="#ff6a52", rough=.12, kind="plain", emit="#ff2a1c", glow=.5)
    M.add("EyeBlack", "#050506", rough=.5, kind="plain", edge=0, top=0)
    # mail layer
    c.add(torso_loft(b, "mail", np.linspace(.86, 1.50, 15), lambda z, th: .012+0*th, "Mail", 40, thick=0), w="near")
    eyeL, eyeR = b.marks["l-eye"], b.marks["r-eye"]; ez = eyeL[2]; chin = b.marks["jaw"][2]-.028
    c.add(torso_loft(b, "neckmail", np.linspace(1.50, 1.66, 7), lambda z, th: .022+.05*smooth(1.58, 1.49, z)+0*th, "Mail", 32, thick=0, yc=lambda z: .02), w="near")
    # mask from the real face surface
    k = np.zeros(len(b.V), bool)
    for s in ("l", "r"): k |= np.isin(np.arange(len(b.V)), np.unique([i for f, g in zip(b.faces, b.fgroup) if g == f"helper-{s}-eye" for i in f]))
    for s in ("l", "r"):
        e = np.zeros(len(b.V), bool); e[np.unique([i for f, g in zip(b.faces, b.fgroup) if g == f"helper-{s}-eye" for i in f])] = True
        c.add(body_part(b, "eye", lambda V, W: e, "EyeBlack", -.002, group=f"helper-{s}-eye"), "head")
    face = body_part(b, "mask", lambda V, W: (W[:, B["head"]] > .5) & (V[:, 1] > .045) & (V[:, 2] > chin) & (np.abs(V[:, 0]) < .088), "Mask", .006)
    face = decimate(face, .55); face.mats = []
    for q in face.F:
        m = face.V[q].mean(0); face.mats.append("EyeBlack" if any(((m[0]-e[0])/.0185)**2+((m[2]-e[2]+.001)/.0105)**2 < 1 for e in (eyeL, eyeR)) else "Mask")
    c.add(face, "head")
    # veil: over the head, falling on the shoulders
    zs = np.concatenate([np.linspace(1.50, 1.70, 8), np.linspace(1.74, 1.885, 8)])
    hz = b.V[b.body_ids, 2].max()
    def vf(z, th): return np.where(z < 1.72, .022+.085*smooth(1.71, 1.50, z)*(1+.25*np.cos(th*3)), .020)+.010*np.sin(th*9+z*14)*smooth(1.86, 1.62, z)
    ve = torso_loft(b, "veil", np.linspace(1.44, hz-.004, 18), vf, "Veil", 40, math.radians(58), math.radians(302), .007, "Veil", yc=lambda z: .045 if z > 1.62 else .045-.05*smooth(1.62, 1.48, z), fold=lambda z, th: 0*th)
    c.add(ve, w=lambda V: b.weights(V, only=["head", "neck", "upperChest"])*0+np.eye(NB)[B["head"]]*smooth(1.56, 1.66, V[:, 2])[:, None]+np.eye(NB)[B["upperChest"]]*(1-smooth(1.56, 1.66, V[:, 2]))[:, None])
    dome = lathe("dome", [(.118, 0), (.112, .025), (.09, .052), (.05, .070), (0, .076)], "Veil", 24).xf(np.diag([.86, 1.08, 1]), (0, .045, hz-.058)); c.add(dome, "head")
    # crown
    cz = hz-.052; th = np.arange(40)/40*TAU; DD = np.stack([np.sin(th), np.cos(th), 0*th], 1)
    rr = np.maximum(b.radius("torso", (0, .045, cz-.03), DD), .07)+.030; rr = (np.roll(rr, 1)+rr+np.roll(rr, -1))/3
    prof = [(-.016, .002), (-.016, .010), (-.006, .008), (.028, .009), (.036, .013), (.042, .011), (.042, .001), (-.016, .002)]
    c.add(tube("crown", [[0, .045, cz+z] for z, _ in prof], np.tile([0., 1, 0], (8, 1)), np.tile([1., 0, 0], (8, 1)), np.array([rr*(1+.03*(z+.016)/.05)+o for z, o in prof]), "GoldEng"), "head")
    for i in range(8):
        a = i/8*TAU; big = i % 2 == 0; r = np.interp(a, np.append(th, TAU), np.append(rr, rr[0]))+.004; h = .095 if i == 0 else .078 if big else .050
        f = fleur(h, "Gold"); n = (math.sin(a), math.cos(a), .12); c.add(place([f], (math.sin(a)*r, .045+math.cos(a)*r, cz+.034), n)[0], "head")
        a2 = a+TAU/16; r2 = np.interp(a2, np.append(th, TAU), np.append(rr, rr[0]))+.010
        for g in place([lathe("gem", [(.0085, 0), (.006, .005), (0, .007)], "Ruby" if big else "Steel", 8, "Y")], (math.sin(a2)*r2, .045+math.cos(a2)*r2, cz+.012), (math.sin(a2), math.cos(a2), 0)): c.add(g, "head")
    # tabard + skirt panels
    c.add(torso_loft(b, "tabard", np.linspace(.96, 1.475, 16), lambda z, th: .026+.010*smooth(1.1, .98, z)+0*th, "Tabard", 48, thick=.006, inner="Tabard"), w="near")
    fl = lambda z, th: .17+.10*smooth(1.0, .45, z)+0*th
    fd = lambda z, th: .018*np.sin(th*8+.5)*smooth(1.0, .55, z)+.008*np.sin(th*17)*smooth(.95, .6, z)
    c.add(torso_loft(b, "mailskirt", np.linspace(.60, 1.0, 9), lambda z, th: .012+0*th, "Mail", 44, thick=.004, floor=lambda z, th: .165+.075*smooth(1.0, .5, z)+0*th, fold=fd), w="skirt")
    for a0, a1 in ((-46, 46), (134, 226)):
        p = torso_loft(b, "panel", np.linspace(.40, 1.0, 14), lambda z, th: .022+0*th, "Tabard", 22, math.radians(a0), math.radians(a1), .006, "CapeIn", floor=lambda z, th: fl(z, th)+.012, fold=fd)
        nf = 13*21
        for q in range(nf):
            i, j = q//21, q % 21
            if i == 0 or j in (0, 20): p.mats[q] = "Trim"
        c.add(p, w="skirt")
    # collar trim band, belt, medallion
    c.add(torso_loft(b, "yoke", [1.415, 1.42, 1.445, 1.45], lambda z, th: .035+0*th, "Trim", 44, thick=.004), w="near")
    c.add(torso_loft(b, "belt", [1.005, 1.008, 1.055, 1.058], lambda z, th: .046+0*th, "Leather", 44, thick=.008), w=["hips", "spine"])
    for z in (1.012, 1.051): c.add(torso_loft(b, "beltrim", [z-.004, z, z+.004], lambda z, th: .050+0*th, "Gold", 44, thick=.004), w=["hips", "spine"])
    r = b.radius("torso", (0, 0, 1.03), [(0, 1, 0)])[0]+.050
    for q in place(brooch(.052, "Gold", "SteelEng", "cross"), (0, r, 1.03)): c.add(q, "hips")
    # sleeves of mail + plate arms
    c.pair(limb_loft(b, "sleeve", "right", "arm", np.linspace(.02, 1.05, 10), lambda t, th: .014+.012*smooth(.5, 0, t)+0*th, "Mail", 20, thick=0), w="near")
    c.pair(limb_loft(b, "vamb", "right", "arm", [1.08, 1.1, 1.2, 1.4, 1.6, 1.8, 1.9, 1.92], lambda t, th: .017+.014*np.exp(-((t-1.12)/.08)**2)+0*th, "SteelEng", 20, thick=.004), "rightLowerArm")
    c.pair(limb_loft(b, "elbow", "right", "arm", [.86, .9, 1.0, 1.1, 1.14], lambda t, th: .022+.020*np.exp(-((t-1)/.07)**2)*(1+.6*np.cos(th))+0*th, "Steel", 20, thick=.004), "rightLowerArm")
    c.pair(limb_loft(b, "cuff", "right", "arm", [1.86, 1.88, 1.95, 1.97], lambda t, th: .030+0*th, "Gold", 20, thick=.004), "rightHand")
    for s in ("right",):
        g = decimate(body_part(b, "gaunt", hand_keep(s), "Steel", .0055), .5); c.parts.append(g); c.parts.append(g.mirror())
        for i, f in enumerate(("Index", "Middle", "Ring", "Little")):
            k1 = b.j(s+f+"Proximal"); q = box("knuckle", (.030, .012, .021), "SteelEng", .004); c.pair(q.xf(np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]).T@np.eye(3), k1+[.006, 0, .012]), s+f+"Proximal")
    # pauldrons: three layered lames
    sh = b.j("rightUpperArm")
    for i, (r0, dx, dz) in enumerate(((.115, .0, .0), (.105, .038, -.028), (.095, .072, -.055))):
        p = lathe("lame", [(r0, -.012), (r0*1.02, .0), (r0*.93, .035), (r0*.66, .066), (r0*.3, .083), (0, .087)], "SteelEng" if i == 0 else "Steel", 20)
        c.pair(p.xf(rot("Y", 38+i*16)@np.diag([.95, 1.05, .9]), sh+[dx-.012, -.004, .012+dz]), "rightUpperArm" if i else "rightShoulder")
    # legs
    c.pair(limb_loft(b, "legmail", "right", "leg", np.linspace(.25, 1.0, 7), lambda t, th: .012+0*th, "Mail", 18, thick=0), w="near")
    c.pair(limb_loft(b, "greave", "right", "leg", [1.06, 1.08, 1.2, 1.4, 1.7, 1.92, 2.0], lambda t, th: .016+.008*np.cos(th)+0*th, "SteelEng", 20, thick=.004), "rightLowerLeg")
    c.pair(limb_loft(b, "knee", "right", "leg", [.88, .92, 1.0, 1.09, 1.13], lambda t, th: .020+.026*np.exp(-((t-1)/.07)**2)*np.clip(np.cos(th), 0, 1)+0*th, "Steel", 20, thick=.004), "rightLowerLeg")
    boot(c, "Steel", "Leather")
    # cape and brooches
    top = [(-.140, .150, 1.440), (-.215, .05, 1.555), (-.115, -.055, 1.565), (0, -.075, 1.555), (.115, -.055, 1.565), (.215, .05, 1.555), (.140, .150, 1.440)]
    cape(c, "Cape", "CapeOut", "CapeIn", top, .56, .25, trim="Trim", folds=6)
    for s in (-1, 1):
        for q in place(brooch(.046, "Gold", "SteelEng", "cross"), (s*.142, .150, 1.452), (s*.35, 1, .35)): c.add(q, "upperChest")
    c.add(rope("chain", [(-.13, .135, 1.445), (-.06, .165, 1.415), (0, .172, 1.405), (.06, .165, 1.415), (.13, .135, 1.445)], .0055, "Gold", 6, samples=14), "upperChest")
    return c

def boot(c, plate, leather, shaft=1.62, off=.014, toe=1.0):
    b = c.body; s = "right"
    c.pair(limb_loft(b, "shaft", s, "leg", [shaft, shaft+.02, 1.75, 1.9, 2.02], lambda t, th: off+0*th, leather, 18, thick=.004), "rightLowerLeg")
    a, t = b.j("rightFoot"), b.j("rightToes"); d = norm((t-a)*[1, 1, 0]); L = 1.0
    ys = np.array([-.085, -.075, -.03, .03, .09, .15, .185, .20]); hs = np.array([.07, .10, .125, .118, .082, .062, .045, .022]); ws = np.array([.030, .042, .048, .050, .056, .054, .040, .018])*1.12
    th = np.arange(16)/16*TAU; P = []
    for y, h, w in zip(ys, hs, ws):
        x = np.sign(np.cos(th))*np.abs(np.cos(th))**.8*w; z = (np.sin(th)*.5+.5)**.8*h; P.append(np.stack([x, 0*x+y, z], 1))
    P = np.array(P).reshape(-1, 3); F = grid_faces(8, 16, True)+[list(range(16)), [7*16+j for j in range(16)][::-1]]
    p = Part("boot", P, F, plate); q = P[F[60]]
    if np.dot(np.cross(q[2]-q[0], q[3]-q[1]), q.mean(0)-[0, q.mean(0)[1], .05]) < 0: p.F = [f[::-1] for f in F]
    R = np.stack([np.cross(d, [0, 0, 1]), d, [0, 0, 1]], 1); p.xf(R, (a[0], a[1]+.0, 0))
    W = np.zeros((len(P), NB)); k = smooth(.08, .13, ys)[np.repeat(np.arange(8), 16)]; W[:, B["rightToes"]] = k; W[:, B["rightFoot"]] = 1-k; p.W = W; c.parts.append(p); c.parts.append(p.mirror())
    sole = p.copy(); sole.name = "sole"; sole.mat = leather; sole.V = sole.V*[1, 1, 0]+[0, 0, 0]+np.array([[0, 0, 1]])*np.minimum(p.V[:, 2:3], .014); sole.V[:, :2] = (sole.V[:, :2]-sole.V[:, :2].mean(0))*1.05+sole.V[:, :2].mean(0); c.parts.append(sole); c.parts.append(sole.mirror())

exec(open(HERE+"/champions2.py").read()) if os.path.exists(HERE+"/champions2.py") else None

def main():
    slug, mode, out = sys.argv[sys.argv.index("--")+1:][:3]; os.makedirs(out, exist_ok=True); reset()
    c = globals()[slug](); c.build(None if mode == "preview" else 19000); lights()
    if mode == "preview":
        P, _, _ = c.posed(STAND); me = c.ob.data; me.vertices.foreach_set("co", P.ravel()); me.update()
        shoot(f"{out}/{slug}_front.png", (1.5, 4.6, 1.6), (0, 0, .97), 62, (620, 900), 10)
        shoot(f"{out}/{slug}_back.png", (-1.8, -4.4, 1.9), (0, 0, .97), 62, (620, 900), 10)
        shoot(f"{out}/{slug}_head.png", (.55, 1.9, 1.72), (0, 0, 1.58), 62, (620, 900), 12)
    else:
        from export import finish; finish(c, out)
if __name__ == "__main__": main()
