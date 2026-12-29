from champion import *
LEATHER = (.5, .08); PLATE = (.4, .55); SKIN = (.55, 0.); GOLD = (.38, .75); CLOTH = (.85, 0.)
def build():
    c = Champion("set01-warden", "Crimson Commissar", "warden", targets={"macrodetails/caucasian-male-young": .55, "macrodetails/caucasian-male-old": .45, UNI: 1})
    c.skeleton((0, .0, .98), (0, -.01, 1.40), (0, -.03, 1.61), (0, -.015, 1.715), (.215, -.05, 1.50), (.355, -.095, 1.215), (.412, -.070, 1.005), (.428, -.050, .915), (.105, -.01, .93), (.150, -.035, .53), (.170, -.065, .12), (.215, .055, .04))
    f = c.face({"nose": (0, .128, 1.747), "brow": (0, .110, 1.806), "mouth": (0, .113, 1.707), "chin": (0, .107, 1.676), "chinlow": (0, .080, 1.655), "l-eye": (-.034, .090, 1.780), "r-eye": (.034, .090, 1.780), "top": (0, -.005, 1.885), "back": (0, -.092, 1.80),
        "ear-l": (-.092, -.040, 1.772), "ear-r": (.092, -.040, 1.772), "cheek-l": (-.075, .045, 1.742), "cheek-r": (.075, .045, 1.742), "jaw-l": (-.062, .04, 1.688), "jaw-r": (.062, .04, 1.688), "temple-l": (-.077, .04, 1.812), "temple-r": (.077, .04, 1.812), "lip-l": (-.025, .099, 1.707), "lip-r": (.025, .099, 1.707)}, 2600, keep=lambda X: X[:, 2] < 1.80, mat=SKIN)
    # ---- peaked cap
    lean = lambda p, k, y0=0.: (p.V.__setitem__((slice(None), 2), p.V[:, 2]+k*(p.V[:, 1]-y0)), p)[1]
    c.add(lean(loft("cap", [(1.795, .086, -.092, .112), (1.80, .092, -.098, .120), (1.835, .096, -.098, .128), (1.855, .097, -.095, .132)], [1.855, 1.835, 1.815, 1.80, 1.795], 36, e=2.1, mat=LEATHER, density=1.5), .10), "head")
    cr = [(1.835, .096, -.092, .131), (1.850, .102, -.10, .134), (1.870, .118, -.116, .139), (1.888, .126, -.124, .144), (1.902, .125, -.123, .145), (1.915, .112, -.110, .136), (1.924, .080, -.08, .11), (1.928, .03, -.03, .05), (1.929, .002, .008, .012)]
    c.add(lean(loft("cap", cr, [r[0] for r in cr][::-1], 40, e=2.05, mat=LEATHER, density=1.5), .36, .055), "head")
    G = [[(math.sin(a)*(.094+.006*u), .012+math.cos(a)*(.112+.040*u*math.cos(a)**2), 1.823-.040*u*(.35+.65*math.cos(a))-.004*0) for a in np.radians(np.linspace(-72, 72, 15))] for u in np.linspace(0, 1, 4)]; c.add(patch("visor", G, .005, inside=(0, 0, 1.75), mat=(.2, .1), density=1.5), "head")
    c.add(tube("cord", [(math.sin(a)*.099, .013+math.cos(a)*.119, 1.833-.012*(1-math.cos(a)), .006, .010) for a in np.radians(np.linspace(-80, 80, 17))], None, 8, up=(0, 0, 1), mat=GOLD), "head")
    c.add(lathe("eyeglow", [(.0085, 0), (.007, .004), (0, .006)], 12, "Y", mat=(.2, 0.), density=2).xf(None, (-.034, .088, 1.780)), "head")
    c.add(place(lathe("earpiece", [(.016, 0), (.016, .008), (.010, .013), (0, .014)], 12, "Y", mat=PLATE, colour="#25272b"), (-.086, -.018, 1.768), (-1, .3, 0)), "head")
    # ---- coat
    t = [(1.60, .12, -.11, .075), (1.55, .175, -.135, .115), (1.50, .195, -.145, .150), (1.42, .198, -.145, .178), (1.33, .190, -.135, .180), (1.25, .182, -.125, .172), (1.18, .180, -.122, .172), (1.10, .188, -.128, .178), (1.02, .200, -.140, .182), (.98, .205, -.145, .184)]
    c.add(loft("coat", t, np.linspace(1.60, .98, 17), 44, e=2.4, mat=LEATHER), "torso")
    ink = [(1.52, .10, -.08, .075), (1.60, .070, -.075, .062), (1.655, .062, -.07, .058)]; c.add(loft("innercollar", ink, np.linspace(1.655, 1.52, 5), 30, mat=LEATHER), "torso")
    sk = [(1.02, .200, -.140, .184), (.9, .222, -.155, .190), (.8, .240, -.168, .192), (.70, .258, -.180, .192)]; gf = edge_x(sk, 2.4, ip((1.02, 0), (.90, .004), (.86, .035), (.80, .062), (.70, .095)))
    c.add(loft("coatskirt", sk, np.linspace(1.02, .705, 9), 52, lambda z: (gf(z), 360-gf(z)), e=2.4, fold=lambda z, th: .006*np.sin(th*7)*smooth(1, .75, z), thick=.008, mat=LEATHER, views=("front", "back", "right")), "skirt")
    G = [[(x, on(sk, 2.4, x, max(z, .71), off=.010)[1], z) for x in np.linspace(-.05+.0*u, .145, 7)] for u in np.linspace(0, 1, 5) for z in [1.10-.21*u]]
    for r in G: 
        for i, p in enumerate(r): r[i] = (p[0], p[1], p[2]-.035*(p[0]+.05)/.195*(1 if p[2] < .95 else 0))
    c.add(patch("flap", G, .007, inside=(0, 0, 1.), mat=LEATHER), "skirt")
    bz = [(1.128, .188, -.132, .182), (1.131, .192, -.136, .187), (1.190, .190, -.134, .186), (1.193, .186, -.130, .181)]; c.add(loft("belt", bz, [r[0] for r in bz][::-1], 40, e=2.4, mat=LEATHER), "spine")
    c.add(prism("buckle", [(-.052, -.035), (.052, -.035), (.052, .035), (-.052, .035)], .016, .004, mat=GOLD, density=1.4).xf(None, (.006, .184, 1.160)), "spine")
    for x, w, h, z in ((.162, .080, .105, 1.155), (.225, .05, .10, 1.15), (-.158, .045, .090, 1.150)): p = on([(r[0], *r[1:]) for r in bz], 2.4, min(abs(x), .185)*np.sign(x), 1.16); c.add(place(box("pouch", (w, .040, h), .008, mat=LEATHER), (p[0], p[1]-.006, z), (np.sign(x)*.75, .8, 0)), "hips")
    p = on(t, 2.4, -.115, 1.34); c.add(place(box("pocket", (.098, .026, .085), .006, mat=LEATHER), (p[0], p[1]-.008, p[2]), (-.35, 1, 0)), "chest")
    c.add(strap("bandolier", [on(t, 2.4, x, z, off=.006) for x, z in ((-.085, 1.51), (-.03, 1.45), (.03, 1.38), (.09, 1.29), (.14, 1.21))], .014, .004, 14, up=(.6, 0, .8), mat=LEATHER), "torso")
    # hilt hung on the left hip
    H = [(-.205, .075, 1.225, .006, .006), (-.206, .074, 1.205, .010, .010), (-.216, .070, 1.17, .019, .019), (-.226, .066, 1.12, .024, .024), (-.236, .062, 1.06, .023, .023), (-.247, .058, .99, .024, .024), (-.256, .055, .92, .022, .022), (-.262, .053, .885, .017, .017)]; c.add(tube("hilt", H, 18, 14, mat=PLATE, shift={"left": .11}, density=1.3), "hips")
    # ---- shoulder cape with the eagle, high collar
    cl = [(1.565, .150, -.140, .115), (1.60, .160, -.145, .125), (1.64, .152, -.140, .135), (1.68, .134, -.132, .143), (1.72, .112, -.120, .120), (1.745, .096, -.108, .070)]; ce = edge_x(cl, 2.1, ip((1.565, .058), (1.60, .070), (1.66, .088), (1.70, .092), (1.745, .088)))
    k = loft("collar", cl, np.linspace(1.745, 1.565, 9), 40, lambda z: (ce(z), 360-ce(z)), e=2.1, thick=.010, mat=LEATHER); k.V[:, 2] -= .060*smooth(-.08, .07, k.V[:, 1])*np.clip((k.V[:, 2]-1.565)/.18, 0, 1); k.V[:, 2] += .012*smooth(-.04, -.11, k.V[:, 1])*smooth(1.66, 1.745, k.V[:, 2]); c.add(k, "torso")
    mt = [(1.47, .352, -.285, .115), (1.50, .345, -.272, .130), (1.55, .328, -.245, .142), (1.60, .298, -.212, .135), (1.63, .235, -.185, .120), (1.655, .16, -.155, .10), (1.67, .12, -.13, .08)]; mo = edge_x(mt, 2.1, ip((1.47, .145), (1.52, .125), (1.58, .105), (1.67, .08)))
    q = loft("shouldercape", mt, np.linspace(1.665, 1.475, 11), 52, lambda z: (mo(z), 360-mo(z)), e=2.1, thick=.010, mat=LEATHER); lo = smooth(1.60, 1.475, q.V[:, 2]); bk = np.clip(1-np.abs(q.V[:, 0])/.335, 0, 1)*(q.V[:, 1] < -.06); q.V[:, 2] -= .098*lo*bk; q.V[:, 1] -= .012*lo*bk; c.add(q, "mantle")
    for sx in (1, -1):
        c.add(place(lathe("medal", [(.040, -.004), (.042, .005), (.030, .009), (.024, .013), (0, .016)], 16, "Y", mat=GOLD, density=1.4), (sx*.183, .128, 1.525), (sx*.38, 1, .25)), "upperChest")
        G = [[(sx*(.172+.115*u), y*(1-.1*u), 1.655-.052*u+zz) for u in np.linspace(0, 1, 4)] for y, zz in ((.055, -.018), (.01, .0), (-.05, .004), (-.10, -.012))]; c.add(patch("epaulette", G, .012, inside=(sx*.2, -.02, 1.4), mat=LEATHER), "mantle")
    P = catmull([(.108, .118, 1.558), (.06, .134, 1.549), (0, .140, 1.546), (-.06, .134, 1.549), (-.108, .118, 1.558)], 26); r = .009+.003*np.abs(np.sin(np.arange(26)*1.57)); c.add(tube("chain", np.c_[P, r, r*.7], n=7, mat=PLATE), "upperChest")
    # ---- arm wraps and great cloak
    mw = [(1.31, .365, -.24, .03), (1.36, .368, -.25, .07), (1.42, .358, -.255, .105), (1.48, .338, -.25, .125), (1.54, .30, -.23, .12)]; oo = ip((1.31, 84), (1.36, 72), (1.42, 60), (1.48, 50), (1.54, 44)); c.add(loft("mantle", mw, np.linspace(1.54, 1.31, 9), 44, lambda z: (oo(z), 360-oo(z)), e=2.1, fold=lambda z, th: .006*np.sin(th*11+z*8), thick=.008, mat=LEATHER), "mantle")
    cp = [(1.53, .285, -.235, .02), (1.42, .338, -.262, .015), (1.3, .352, -.280, .0), (1.1, .362, -.300, -.02), (.9, .372, -.318, -.035), (.7, .384, -.333, -.05), (.5, .397, -.348, -.06), (.34, .408, -.36, -.07)]
    q = loft("cape", cp, np.linspace(1.53, .345, 17), 40, (96, 264), e=2.25, fold=lambda z, th: (.017*np.cos(th*13)+.006*np.cos(th*29))*smooth(1.45, .9, z), mat=LEATHER); c.cloak(q, 3, 4, .20, .008, shoulders=.35, tint=1.0); c.parts[-1].mat = CLOTH; c.parts[-1].proj = cloth_tile("front", .262, .355, .42, .90)
    # ---- arms
    c.add(tube("sleeve", [(.17, -.045, 1.53, .06, .07), (.235, -.06, 1.44, .072, .078), (.295, -.08, 1.33, .072, .078), (.345, -.094, 1.235, .070, .076), (.372, -.09, 1.16, .068, .074), (.380, -.087, 1.135, .066, .072)], 14, 20, fold=lambda t, th: .003*np.sin(th*5+t*15), cap=False, mat=LEATHER), "rarm", True)
    c.add(tube("cuff", [(.373, -.090, 1.16, .060, .066), (.374, -.089, 1.155, .072, .078), (.398, -.078, 1.06, .066, .072), (.402, -.075, 1.035, .064, .070), (.403, -.074, 1.03, .05, .056)], 9, 20, mat=LEATHER), "rightLowerArm", True)
    c.add(tube("wrist", [(.398, -.078, 1.06, .044, .048), (.411, -.070, 1.01, .038, .044), (.416, -.066, .98, .036, .044)], 5, 14, mat=LEATHER, grp="handwrist"), "rarm", True)
    for S in ("right", "left"): c.hand(S, 800, .005, LEATHER)
    # ---- legs; the drawing staggers the feet, so the flanks are shifted
    sh = {"left": .05, "right": -.055}
    c.add(tube("trouser", [(.100, -.005, .92, .085, .10), (.120, -.012, .78, .094, .105), (.140, -.025, .65, .086, .096), (.152, -.035, .55, .078, .086), (.155, -.045, .47, .070, .078)], 11, 20, cap=False, fold=lambda t, th: .003*np.sin(th*5+t*17), mat=CLOTH, shift=sh), "rleg", True)
    c.add(place(prism("knee", [(-.040, .05), (.040, .05), (.044, -.01), (.024, -.055), (-.024, -.055), (-.044, -.01)], .018, .006, mat=PLATE), (.152, .040, .56), (.05, 1, .05)), "rightLowerLeg", True)
    c.add(tube("greave", [(.156, -.045, .495, .058, .066), (.156, -.045, .49, .076, .084), (.158, -.05, .43, .072, .082), (.161, -.058, .33, .066, .078), (.165, -.064, .23, .057, .070), (.168, -.066, .17, .055, .068), (.170, -.066, .13, .061, .078), (.171, -.066, .08, .058, .076)], 14, 20, mat=PLATE, shift=sh), "rleg", True)
    boot(c, (.172, -.062), (.226, .165), w=.060, h=.125, heel=.080, sole=.030, mat=(.5, .15), shift=sh)
    ash = {"left": .10, "right": -.10}
    for p in c.parts:
        if p.grp.startswith(("sleeve", "cuff", "handwrist", "handleft", "handright")): p.shift = ash
    red = lambda q: (q[:, 0] > .62) | ((q[:, 0] > q[:, 1]*1.7) & (q[:, 0] > .14)); skin = lambda q: (q[:, 0] > q[:, 2]*1.45) & (q[:, 0] > .30)
    c.block = [("left", -.14, -.045, 1.755, 1.80, ("face",)), ("right", .045, .14, 1.755, 1.80, ("face",)), ("left", -.03, .13, .86, 1.25, ("coat", "belt", "pouch")), ("front", .36, .60, .3, .95, ("cape",), red), ("front", .38, .52, .78, .93, ("hand",)), ("left", -.4, .4, .3, .98, ("hand",), red), ("back", -.47, -.38, .78, 1.08, ("hand", "wrist", "cuff"))]
    low = ("trouser", "knee", "greave", "boot", "coatskirt", "handleft", "handright", "handwrist", "cuff", "sleeve")
    def reject(v, P, col, g):
        lo = np.zeros(len(g), bool)
        for n in low: lo |= np.char.startswith(g, n)
        return (lo & red(col)) | ((g == "collar") & skin(col)) | ((v == "left") & (np.char.startswith(g, "trouser") | np.char.startswith(g, "knee")))
    c.reject = reject; c.nofill = lambda col, g: np.isin(g, ("coatskirt", "trouser", "trouser_m")) & red(col)
    c.glow = lambda col, P, part: np.array([p.grp in ("eyeglow",) for p in c.parts])[part]*1.3+np.array([p.grp == "face" for p in c.parts])[part]*((P[:, 0] < -.015) & (np.abs(P[:, 2]-1.78) < .02))*smooth(.25, .5, col[:, 0]-col[:, 1])
    c.lift = 1.15; return c
