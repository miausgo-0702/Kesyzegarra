from champion import *
PLATE = (.42, .6); CLOTH = (.9, 0.); SKIN = (.55, 0.); LEATHER = (.65, .05); HAIR = (.68, 0.); WOOD = (.55, 0.)
def build():
    c = Champion("set01-ranger", "Cinder Huntsman", "ranger", targets={"macrodetails/asian-male-young": 1, UNI: 1})
    c.skeleton((0, -.005, .98), (0, 0, 1.36), (0, -.02, 1.55), (0, -.01, 1.655), (.20, -.025, 1.465), (.335, -.045, 1.215), (.402, .010, 1.005), (.412, .035, .915), (.10, -.01, .93), (.150, -.02, .52), (.172, -.065, .11), (.215, .055, .04))
    f = c.face({"nose": (0, .118, 1.676), "brow": (0, .104, 1.742), "mouth": (0, .108, 1.640), "chin": (0, .096, 1.610), "chinlow": (0, .070, 1.592), "l-eye": (-.037, .088, 1.712), "r-eye": (.037, .088, 1.712), "top": (0, -.005, 1.838), "back": (0, -.098, 1.76),
        "ear-l": (-.092, -.026, 1.702), "ear-r": (.092, -.026, 1.702), "cheek-l": (-.076, .045, 1.675), "cheek-r": (.076, .045, 1.675), "jaw-l": (-.062, .035, 1.620), "jaw-r": (.062, .035, 1.620), "temple-l": (-.078, .045, 1.750), "temple-r": (.078, .045, 1.750), "lip-l": (-.025, .095, 1.640), "lip-r": (.025, .095, 1.640)}, 2600, mat=SKIN)
    top = lambda V: 1.697-.028*smooth(.02, .085, np.abs(V[:, 0]))*(V[:, 1] > .0)-.03*smooth(.06, -.02, V[:, 1])
    q = region(f, "mask", lambda V: (V[:, 2] < top(V)+.004) & (V[:, 1] > -.03) & (V[:, 2] > 1.575), .008, mat=CLOTH, density=1.8); skin = q.V[:, 1].copy()-.004; relax(q, 60); q.V[:, 1] = np.maximum(q.V[:, 1], np.where(np.abs(q.V[:, 2]-1.640) < .018, -1, skin)); relax(q, 5); q.prefer = {"front": 25.}; c.parts.append(q)
    c.parts.append(region(f, "hair", lambda V: (V[:, 2] > np.where(V[:, 1] > .035, 1.792-.9*np.clip(np.abs(V[:, 0])-.055, 0, .06), np.where(V[:, 1] > -.01, 1.735, 1.655))) & (np.abs(V[:, 0]) < .088), .010, 3, mat=HAIR, density=1.4))
    c.add(tube("tie", [(0, -.080, 1.812, .026, .026), (0, -.088, 1.816, .031, .031), (0, -.112, 1.826, .029, .029), (0, -.118, 1.828, .024, .024)], 7, 14, up=(0, 0, 1), mat=CLOTH), "head")
    P = [(0, -.100, 1.826, .022, .026), (0, -.130, 1.848, .030, .028), (0, -.160, 1.842, .036, .032), (0, -.186, 1.805, .040, .034), (0, -.197, 1.74, .043, .032), (0, -.196, 1.66, .042, .028), (0, -.186, 1.58, .034, .022), (0, -.176, 1.52, .018, .012), (0, -.172, 1.49, .003, .003)]
    q = tube("tail", [(x, y, z, b, a) for x, y, z, a, b in P], 22, 16, up=(1, 0, 0), fold=lambda t, th: .0035*np.sin(th*7+t*5)*smooth(0, .3, t), mat=HAIR); c.add(q, "head")
    # ---- cowl
    cw = [(1.44, .10, -.13, .112), (1.47, .118, -.145, .118), (1.50, .138, -.152, .120), (1.53, .150, -.155, .118), (1.56, .146, -.150, .108), (1.585, .126, -.137, .098), (1.605, .108, -.118, .088), (1.625, .094, -.104, .083), (1.64, .088, -.098, .080)]
    q = loft("cowl", cw, np.linspace(1.64, 1.44, 13), 40, e=2.1, fold=lambda z, th: .005*np.sin(z*210+np.cos(th)*2.4), mat=CLOTH, thick=.012); q.V[:, 2] -= .035*smooth(.02, .11, q.V[:, 1])*smooth(1.60, 1.45, q.V[:, 2]); q.V[:, 2] += .012*smooth(0, -.1, q.V[:, 1]); c.add(q, "torso")
    # ---- cuirass, belt, faulds
    t = [(1.54, .13, -.12, .09), (1.50, .170, -.135, .110), (1.45, .185, -.140, .128), (1.40, .186, -.138, .136), (1.33, .178, -.130, .140), (1.25, .165, -.112, .136), (1.18, .158, -.098, .134), (1.12, .162, -.094, .134), (1.04, .168, -.098, .132), (.98, .17, -.10, .128)]
    c.add(loft("cuirass", t, np.linspace(1.54, .98, 17), 44, e=2.4, mat=PLATE), "torso")
    for dz, o in ((1.115, .012), (1.075, .013)): bz = [(-.022, o-.008), (-.019, o), (.019, o), (.022, o-.008)]; a = table(t, [dz])[0]; c.add(loft("belt", [(dz+z, a[0]+k, a[1]-k, a[2]+k) for z, k in bz], [dz+.022, dz+.019, dz-.019, dz-.022], 36, e=2.4, mat=LEATHER), "spine")
    c.add(place(lathe("buckle", [(.027, 0), (.027, .010), (.019, .010), (.019, 0)], 14, "Y", mat=PLATE), (.030, .144, 1.105)), "spine")
    for x, zb in ((.062, .835), (-.072, .815)): P = [(x*.9, .150, 1.10), (x, .156, 1.0), (x, .160, .92), (x, .160, zb+.02), (x, .160, zb)]; c.add(tube("strap", [(*p, w, .004) for p, w in zip(P, (.015, .016, .017, .016, .004))], 9, 8, mat=LEATHER), "skirt")
    for a0, dy in ((0, 0),):
        for s in (1, -1):
            c.add(strap("bandolier", [on(t, 2.4, s*x, z, off=.006) for x, z in ((.125, 1.50), (.06, 1.42), (0, 1.36), (-.07, 1.30), (-.14, 1.235))], .015, .004, 14, up=(.6*s, 0, .8), mat=LEATHER), "torso")
            c.add(strap("bandolier", [on(t, 2.4, s*x, z, True, .006) for x, z in ((.125, 1.50), (.06, 1.42), (0, 1.36), (-.07, 1.30), (-.14, 1.235))], .015, .004, 14, up=(.6*s, 0, .8), mat=LEATHER), "torso")
    for k, (z0, z1, w0, w1) in enumerate(((1.065, .955, .176, .215), (.985, .875, .195, .238), (.905, .80, .215, .256))):
        for sx in (1, -1):
            G = []
            for u in np.linspace(0, 1, 4):
                w = w0+(w1-w0)*u; row = []
                for th in np.radians(np.linspace(42+k*5, 128, 9)): x, y = math.sin(th)*w, math.cos(th)*(.135+.02*u)+.0; row.append((sx*x, y, z0+(z1-z0)*u+.03*(1-math.sin(th))*u))
                G.append(row)
            c.add(patch("tasset", G, .010, inside=(0, 0, .9), mat=PLATE), "skirt")
    G = [[(x*(1-.25*u), -(.128+.030*u)*math.sqrt(max(0, 1-(x/.26)**2)), 1.07-(.115+.085*(1-abs(x)/.125))*u) for x in np.linspace(-.125, .125, 9)] for u in np.linspace(0, 1, 6)]; c.add(patch("fauld", G, .010, inside=(0, 0, .97), mat=PLATE), "skirt")
    # ---- torn cloth
    sk = [(1.05, .168, -.105, .125), (.95, .195, -.125, .134), (.8, .240, -.158, .140), (.65, .285, -.188, .140), (.5, .318, -.206, .130), (.40, .335, -.215, .12)]
    xo = edge_x(sk, 2.2, ip((1.05, .03), (.9, .10), (.8, .145), (.7, .185), (.6, .225), (.5, .262), (.4, .295))); fd = lambda z, th: (.012*np.sin(th*8)+.006*np.sin(th*19))*smooth(1., .6, z)
    for s in (1, -1):
        rg = (lambda z: (xo(z), 180-np.interp(z, [.4, .56, .6], [6, 2, 0]))) if s > 0 else (lambda z: (180+np.interp(z, [.4, .56, .6], [6, 2, 0]), 360-xo(z)))
        c.add(ragged(loft("rags", sk, np.linspace(1.05, .42, 12), 34, rg, e=2.2, fold=fd, thick=.005, mat=CLOTH), .13, 3+s, 11), "skirt")
    G = [[(x, (.138+.014*u), 1.03-u*(.36+.06*math.sin(x*70)+.05*math.sin(x*151+1))) for x in np.linspace(-.088, .088, 15)] for u in np.linspace(0, 1, 7)]; c.add(patch("loincloth", G, .005, inside=(0, 0, .85), mat=CLOTH), "skirt")
    G = [[(x, -.10-.02*u, 1.0-u*.40) for x in np.linspace(-.1, .1, 5)] for u in np.linspace(0, 1, 3)]; c.add(patch("rags", G, .005, inside=(0, 0, .85), mat=CLOTH), "skirt")
    # ---- half cape over the left shoulder
    cp = [(1.535, .19, -.155, .03), (1.45, .225, -.170, .03), (1.3, .245, -.185, .02), (1.1, .262, -.205, .01), (.9, .285, -.228, .0), (.72, .305, -.245, -.01)]
    q = loft("cape", cp, np.linspace(1.535, .72, 14), 20, (186, 262), e=2.2, fold=lambda z, th: (.014*np.sin(th*16))*smooth(1.5, 1., z), mat=CLOTH, views=("back", "left")); ragged(q, .15, 7, 11); c.cloak(q, 2, 4, .22, .007)
    # ---- shoulders and arms
    ys = np.array([.088, .068, .03, -.025, -.08, -.125, -.150]); zi = np.array([1.475, 1.525, 1.552, 1.560, 1.550, 1.515, 1.46]); zo = np.array([1.445, 1.475, 1.497, 1.505, 1.495, 1.47, 1.435])
    G = [[(.118+(.288-.118)*u, y*(1-.12*u), a+(b-a)*u+.014*math.sin(u*math.pi)) for u in np.linspace(0, 1, 6)] for y, a, b in zip(ys, zi, zo)]; c.add(patch("pauldron", G, .012, inside=(.18, -.02, 1.3), mat=PLATE), lambda V: c.torso_w(V, .6), True)
    for k in range(4): z = 1.452-.038*k; x = .240+.019*k; r = .067-.001*k; c.add(tube("lame", [(x-.006, -.03, z+.028, r*.90, r*1.0), (x, -.031, z+.024, r*.98, r*1.08), (x+.013, -.034, z-.022, r*1.04, r*1.14), (x+.014, -.034, z-.026, r*.9, r)], 5, 18, mat=PLATE), "rightUpperArm", True)
    c.add(tube("sleeve", [(.18, -.02, 1.50, .06, .07), (.245, -.035, 1.40, .066, .072), (.290, -.042, 1.31, .062, .068), (.330, -.045, 1.225, .056, .062), (.355, -.03, 1.15, .050, .054)], 14, 18, fold=lambda t, th: .003*np.sin(th*5+t*18), cap=False, mat=CLOTH), "rarm", True)
    c.add(tube("vamb", [(.327, -.046, 1.228, .044, .050), (.330, -.045, 1.222, .060, .066), (.345, -.036, 1.17, .054, .062), (.368, -.018, 1.10, .046, .054), (.392, .0, 1.035, .040, .048), (.398, .005, 1.02, .032, .04)], 11, 18, mat=PLATE), "rightLowerArm", True)
    c.add(tube("cuff", [(.394, .002, 1.03, .032, .038), (.396, .004, 1.022, .040, .048), (.408, .016, .965, .038, .048), (.410, .020, .952, .03, .04)], 7, 16, mat=LEATHER), "rightHand", True)
    for S in ("right", "left"): h = c.hand(S, 900, .003, (.6, 0.))
    # ---- legs
    c.add(tube("trouser", [(.095, -.005, .90, .080, .10), (.115, -.01, .78, .090, .10), (.135, -.018, .66, .084, .092), (.150, -.025, .55, .072, .080), (.156, -.035, .46, .062, .07)], 10, 18, cap=False, fold=lambda t, th: .003*np.sin(th*6+t*14), mat=CLOTH), "rleg", True)
    G = [[(.153+x, .0+.062*math.sqrt(max(0, 1-(x/.082)**2))+.012*math.cos(x*20), .585-u*(.12+.055*(1-abs(x)/.068))) for x in np.linspace(-.068, .068, 9)] for u in np.linspace(0, 1, 6)]; c.add(patch("knee", G, .012, inside=(.153, -.05, .5), mat=PLATE), "rightLowerLeg", True)
    c.add(tube("greave", [(.155, -.036, .485, .052, .06), (.155, -.037, .48, .066, .074), (.158, -.05, .38, .064, .075), (.163, -.060, .28, .058, .069), (.168, -.066, .18, .051, .062), (.170, -.066, .14, .054, .068), (.171, -.066, .09, .053, .068)], 13, 20, mat=PLATE), "rleg", True)
    boot(c, (.172, -.062), (.228, .158), w=.056, h=.12, heel=.078, sole=.024, mat=PLATE)
    # ---- quiver and arrows
    a, b = np.array([.135, -.222, 1.545]), np.array([-.055, -.212, 1.105]); d = norm(b-a); L = np.linalg.norm(b-a); P = lambda s: a+d*s*L
    c.add(tube("quiver", [(*P(t), r, r) for t, r in ((-.001, .030), (0, .046), (.05, .047), (.07, .042), (.5, .040), (.9, .037), (.92, .041), (1.0, .040), (1.001, .02))], None, 16, mat=LEATHER), "upperChest")
    rnd = np.random.RandomState(5)
    for i in range(7):
        o = np.array([.020*math.cos(i*TAU/6), .020*math.sin(i*TAU/6), 0])*(i < 6); e = a+o-d*(.19+.035*rnd.rand())+o*1.1+np.array([.02, 0, 0]); s = a+o*.8+d*.03; u = norm(e-s)
        c.add(tube("arrow", [(*s, .0035, .0035), (*e, .0035, .0035), (*(e+u*.012), .006, .006)], None, 6, mat=WOOD, colour="#26221f"), "upperChest")
        for k in range(3):
            n = norm(np.cross(u, rot(u, 120*k+20*i)@np.array([0, 1., .1]))); g0 = e-u*.105; G = [[g0+u*x+n*y*h for y in (0, 1)] for x, h in ((0, .002), (.018, .017), (.08, .019), (.095, .006))]; c.add(patch("fletch", G, .002, inside=(g0+np.cross(u, n)), mat=CLOTH, views=("front", "back", "left", "right"), density=.8), "upperChest")
    red = lambda q: (q[:, 0] > q[:, 1]*1.45) & (q[:, 0] > .24); tone = lambda q: (q[:, 0] > q[:, 1]*1.22) & (q[:, 0] > .13)
    bow = np.array([(.12, .95), (.06, .87), (.0, .80), (-.07, .735), (-.16, .69), (-.27, .64), (-.38, .58)]); cord = np.array([(.30, 1.63), (-.42, .55)])
    def near(P, L, r):
        q = P[:, 1:]; d = np.full(len(q), 9.)
        for a, b in zip(L[:-1], L[1:]): t = np.clip(((q-a)@(b-a))/((b-a)@(b-a)), 0, 1); d = np.minimum(d, np.linalg.norm(q-a-t[:, None]*(b-a), axis=1))
        return d < r
    def reject(v, P, col, g):
        sd = v in ("left", "right"); arm = np.char.startswith(g, "hand") | np.char.startswith(g, "vamb") | np.char.startswith(g, "sleeve") | np.char.startswith(g, "cuff") | np.isin(g, ("face", "fletch", "tie")); out = (g == "fletch") & ~red(col)
        return out | (sd & ~arm & (near(P, bow, .062) | near(P, cord, .016))) | (~np.isin(g, ("face", "fletch", "tie")) & red(col)) | (np.char.startswith(g, "rags") & tone(col))
    c.reject = reject; c.block = [("left", -.14, -.055, 1.685, 1.79, ("face",)), ("right", .055, .14, 1.685, 1.79, ("face",))]
    c.nofill = lambda col, g: ~np.isin(g, ("fletch", "tie", "face")) & red(col)
    c.lift = 1.18; return c
