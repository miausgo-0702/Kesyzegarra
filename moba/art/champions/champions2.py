# Continuation of champions.py (shared namespace): the other four champions.
def skin(M, c, base, dark, light, lips, brow="#0d0807", browk=1.0, rough=.55, name="Skin"):
    ex = abs(c.body.marks["l-eye"][0]); ez = c.body.marks["l-eye"][2]; k = ex/.031
    def paint(t, col, r, em, h):
        m, mix, ramp, sep = t["math"], t["mix"], t["ramp"], t["sep"]; ax = m("ABSOLUTE", sep.outputs[0]); z = m("SUBTRACT", sep.outputs[2], ez)
        fy = ramp(sep.outputs[1], .06, .10)
        arch = m("SUBTRACT", .021*k, m("MULTIPLY", m("POWER", m("DIVIDE", m("SUBTRACT", ax, .036*k), .03*k), 2.), .005*k))
        b = m("MULTIPLY", ramp(m("ABSOLUTE", m("SUBTRACT", z, arch)), .0048*k, .0016*k), m("MULTIPLY", ramp(ax, .008*k, .014*k), ramp(ax, .054*k, .044*k)))
        lid = m("MULTIPLY", ramp(m("ABSOLUTE", m("SUBTRACT", ax, ex)), .022*k, .012*k), ramp(m("ABSOLUTE", z), .015*k, .006*k))
        lp = m("MULTIPLY", ramp(ax, .027*k, .017*k), ramp(m("ABSOLUTE", m("ADD", z, .0655*k)), .0105*k, .0055*k))
        cheek = m("MULTIPLY", ramp(m("ABSOLUTE", m("SUBTRACT", ax, .045*k)), .028*k, .0), ramp(m("ABSOLUTE", m("ADD", z, .028*k)), .026*k, .0))
        col = mix(m("MULTIPLY", m("MULTIPLY", cheek, fy), .30), col, srgb(lips)); col = mix(m("MULTIPLY", m("MULTIPLY", lid, fy), .55), col, srgb(dark))
        col = mix(m("MULTIPLY", m("MULTIPLY", lp, fy), .75), col, srgb(lips)); col = mix(m("MULTIPLY", m("MULTIPLY", b, fy), .92*browk), col, srgb(brow))
        return col, m("SUBTRACT", r, m("MULTIPLY", lp, .15)), em, h
    M.add(name, base, dark=dark, light=light, rough=rough, kind="skin", stroke=.18, edge=.1, ao=.9, bump=.15, paint=paint)

def head_mesh(c, mat="Skin", ratio=.62, low=-9.):
    p = decimate(body_part(c.body, "head", lambda V, W: (V[:, 2] > low) & (np.abs(V[:, 0]) < .15), mat), ratio); c.parts.append(p); return p

def scalp(c, mat, off, line, ratio=.6):
    b = c.body; ez = b.marks["l-eye"][2]
    p = body_part(b, "scalp", lambda V, W: (W[:, B["head"]] > .5) & (V[:, 2] > ez+line(V)), mat, off); return c.add(decimate(p, ratio), "head")

def trousers(c, mat, off=.014, t1=1.75, extra=0.):
    b = c.body
    c.add(torso_loft(b, "seat", np.linspace(.84, 1.06, 6), lambda z, th: off+0*th, mat, 32, thick=0), w="near")
    c.pair(limb_loft(b, "trouser", "right", "leg", np.linspace(.06, t1, 13), lambda t, th: off+extra*np.sin(t*21+th)*.5+.004*np.sin(th*3+t*9), mat, 18, thick=0), w="near")

def wrist(c, mat, off=.008):
    c.pair(limb_loft(c.body, "wrist", "right", "arm", np.linspace(1.72, 2.22, 7), lambda t, th: off+.006*smooth(2.05, 1.72, t)+0*th, mat, 16, thick=0), w="near")

def sleeve(c, mat, off, t1=1.9, wrinkle=.004, n=18, thick=.0, inner=None, sides="right"):
    p = limb_loft(c.body, "sleeve", "right", "arm", np.linspace(.0, t1, 16), lambda t, th: off(t)+wrinkle*np.sin(t*24+2*np.sin(th))*smooth(.1, .4, t)+0*th, mat, n, thick=thick, inner=inner)
    return c.pair(p, w="near") if sides == "right" else p

# ================================================================ MAGE
def mage():
    b = Body({"macrodetails/african-male-young": 1, UNI: .75, AVG: .25, "macrodetails/height/male-young-maxmuscle-averageweight-maxheight": .5, "torso/torso-scale-horiz-incr": .3}, 1.86, 1.10, 1.15)
    c = Champion("set01-mage", "Amethyst Channeler", b); M = c.mats
    skin(M, c, "#5a3322", "#2a1410", "#9a6243", "#6b3a33"); eye_faces(c, "#c98cff", 1.4)
    M.add("Coat", "#141d36", dark="#070a15", light="#42588a", rough=.58, kind="leather", stroke=.45, edge=.55); M.add("Lining", "#43246a", dark="#1d0f33", light="#8a55c8", rough=.75)
    M.add("Shirt", "#1b1a24", dark="#0a090f", light="#3d3a55", rough=.8, stroke=.3); M.add("Pants", "#1a2030", dark="#0a0c14", light="#3a4560", rough=.82, stroke=.35)
    M.add("Gold", "#c08a35", dark="#4d2d0e", light="#ffe39c", rough=.32, metal=.95, kind="metal", edge=.95); M.add("GoldEng", "#ae7d31", dark="#3f250b", light="#fbd98a", rough=.36, metal=.95, kind="engraved", edge=.9, bump=.6)
    M.add("Leather", "#241a1a", dark="#0c0808", light="#5d4540", rough=.6, kind="leather"); M.add("Hair", "#16100e", dark="#060404", light="#4b3a34", rough=.6, kind="hair")
    M.add("Crystal", "#7a24d6", dark="#2b0a5e", light="#e7b4ff", rough=.16, kind="crystal", edge=.6, top=.15); M.add("Shard", "#9a3df0", dark="#3c0f86", light="#f0c8ff", rough=.12, kind="crystal", scale=1.6, edge=.8, top=.1)
    M.add("Gem", "#9b4dff", light="#ffffff", rough=.1, kind="plain", emit="#a64dff", glow=1.6)
    head_mesh(c, low=1.455); ez = b.marks["l-eye"][2]
    scalp(c, "Hair", lambda V: .006+.004*np.cos(V[:, 0]*260), lambda V: np.where(V[:, 1] > .10, .058, np.where(V[:, 1] > .03, .038+.2*(V[:, 1]-.03), -.02)))
    rnd = np.random.RandomState(4)
    for i in range(9):
        a = (i-4)*.20; s = np.array([math.sin(a)*.055, -.055, ez+.045-abs(a)*.03]); pts = [s, s+[math.sin(a)*.05, -.055, .012], s+[math.sin(a)*.10, -.09, -.05-.02*rnd.rand()], s+[math.sin(a)*.12, -.10, -.13-.05*rnd.rand()]]
        c.add(rope("dread", pts, .011, "Hair", 7, samples=9), "head"); e = catmull(pts, 9)
        c.add(rope("ring", [e[5], e[6]], .0135, "Gold", 7), "head"); c.add(rope("tip", [e[7], e[8]], .013, "Gold", 7), "head")
    # torso, trousers
    c.add(torso_loft(b, "shirt", np.linspace(.95, 1.53, 16), lambda z, th: .012+0*th, "Shirt", 40, thick=0), w="near"); trousers(c, "Pants", .017)
    c.add(torso_loft(b, "necklet", [1.515, 1.52, 1.545, 1.55], lambda z, th: .022+0*th, "GoldEng", 36, thick=.006, yc=lambda z: .01), w="near")
    # layered chest sigil
    r = b.radius("torso", (0, 0, 1.36), [(0, 1, 0)])[0]
    for k, (s, m, d) in enumerate(((1.0, "GoldEng", .010), (.72, "Leather", .014), (.52, "Gold", .019))):
        pl = prism("sigil", np.array([(0, -.125), (.115, .0), (.150, .105), (.085, .125), (0, .045), (-.085, .125), (-.150, .105), (-.115, .0)])*s, d, m, .004)
        ang = np.radians(-8); pl.xf(rot("X", 8), (0, r+.004, 1.375)); pl.V[:, 1] -= (np.abs(pl.V[:, 0])**2)*2.2; c.add(pl, "upperChest")
    g = lathe("gem", [(.020, 0), (.016, .012), (0, .018)], "Gem", 6, "Y"); g.soft = False; c.add(g.xf(None, (0, r+.022, 1.355)), "upperChest")
    # belt
    c.add(torso_loft(b, "belt", [1.0, 1.004, 1.06, 1.064], lambda z, th: .026+0*th, "Leather", 40, thick=.008), w=["hips", "spine"]); rb = b.radius("torso", (0, 0, 1.03), [(0, 1, 0)])[0]+.03
    c.add(prism("buckle", np.array([(-.075, -.03), (-.055, -.045), (.055, -.045), (.075, -.03), (.075, .03), (.055, .045), (-.055, .045), (-.075, .03)]), .018, "GoldEng", .005).xf(None, (0, rb, 1.03)), "hips")
    c.add(lathe("bgem", [(.026, 0), (.022, .010), (.012, .013), (.012, .009), (0, .012)], "Gold", 16, "Y").xf(None, (0, rb+.016, 1.03)), "hips")
    for x in (-.13, .13): c.add(prism("plate", np.array([(-.028, -.04), (.028, -.04), (.028, .04), (-.028, .04)]), .012, "GoldEng", .004).xf(rot("Z", -40*np.sign(x)), (x, rb-.05, 1.03)), "hips")
    # coat: body and tails open at the front
    A0, A1 = math.radians(34), math.radians(326)
    lap = lambda z, th: .012*np.exp(-((np.minimum(th-A0, A1-th))/.16)**2)
    p = torso_loft(b, "coat", np.linspace(1.03, 1.515, 14), lambda z, th: .040+lap(z, th)+.012*smooth(1.35, 1.5, z), "Coat", 46, A0, A1, .009, "Lining"); c.add(p, w="near")
    fd = lambda z, th: (.030*np.sin(th*7+.4)+.010*np.sin(th*15+z*9))*smooth(1.0, .45, z)
    p = torso_loft(b, "tails", np.linspace(.20, 1.06, 18), lambda z, th: .040+0*th, "Coat", 46, A0, A1, .008, "Lining", floor=lambda z, th: .16+.24*smooth(1.03, .15, z)+.03*np.cos(th)**2, fold=fd)
    for q in range(17*45):
        if q//45 == 0 or q % 45 in (0, 44): p.mats[q] = "GoldEng"
    c.add(p, w="skirt")
    # tall split collar
    c.add(torso_loft(b, "collar", np.linspace(1.49, 1.62, 6), lambda z, th: .036+.05*smooth(1.50, 1.62, z)+0*th, "Coat", 34, math.radians(48), math.radians(312), .008, "Lining", yc=lambda z: .012), w=["upperChest", "neck"])
    for z, m in ((1.622, "Gold"),): c.add(torso_loft(b, "collartrim", [z-.004, z+.003], lambda z, th: .089+0*th, m, 34, math.radians(48), math.radians(312), .012, yc=lambda z: .012), w=["upperChest", "neck"])
    sleeve_l = sleeve(c, "Coat", lambda t: .024+.012*smooth(1.2, 1.9, t), 1.86, .005, thick=.006, inner="Lining", sides="one"); c.add(sleeve_l.mirror("sleeveL"), w="near")
    short = limb_loft(b, "sleeveR", "right", "arm", np.linspace(0, .62, 8), lambda t, th: .028+.022*smooth(.3, .62, t)+.008*np.sin(th*5)*smooth(.3, .62, t), "Coat", 20, thick=.006, inner="Lining"); c.add(short, w="near")
    c.add(limb_loft(b, "cuffL", "left", "arm", [1.72, 1.75, 1.9, 1.93], lambda t, th: .042+0*th, "GoldEng", 18, thick=.006), "leftLowerArm")
    # crystal arms with bracer
    ids = lambda s: [i for i in range(NB) if Body._under(i, B[s+"UpperArm"])]
    arm = body_part(b, "crystalR", lambda V, W: (W[:, ids("right")].sum(1) > .6) & (V[:, 0] > b.j("rightUpperArm")[0]+.10), "Crystal", lambda V: .008+.006*smooth(.45, .75, V[:, 0])); c.parts.append(decimate(arm, .55))
    hl = body_part(b, "crystalL", hand_keep("left"), "Crystal", .003); c.parts.append(decimate(hl, .5))
    c.add(limb_loft(b, "bracer", "right", "arm", [1.80, 1.82, 1.88, 1.94, 1.96], lambda t, th: .019+.006*np.sin((t-1.8)/.16*np.pi)+0*th, "Leather", 18, thick=.005), "rightLowerArm")
    for q in place([lathe("dial", [(.036, 0), (.036, .010), (.028, .016), (.024, .012), (0, .012)], "Gold", 18, "Y"), lathe("dialgem", [(.018, .012), (.012, .018), (0, .020)], "Gem", 8, "Y")], b.j("rightHand")+[-.030, 0, .040], (0, 0, 1), (0, 1, 0)): c.add(q, "rightLowerArm")
    # shoulder armour and bandolier with triangular clasps
    sh = b.j("rightUpperArm")
    for i, (r0, dx, dz) in enumerate(((.105, -.01, .012), (.092, .035, -.02))):
        q = lathe("pad", [(r0, -.010), (r0*1.03, 0), (r0*.92, .036), (r0*.6, .062), (0, .078)], "GoldEng" if i == 0 else "Coat", 6 if i == 0 else 16); q.soft = i > 0
        c.pair(q.xf(rot("Y", 40+18*i)@np.diag([.9, 1.08, .8]), sh+[dx, -.002, dz+.012]), "rightShoulder" if i == 0 else "rightUpperArm")
    for i, t in enumerate(np.linspace(0, 1, 6)):
        z = 1.44-.36*t; a = math.radians(lerp(52, 41, t)); rr = b.radius("torso", (0, 0, z), [(math.sin(a), math.cos(a), 0)])[0]+.058
        q = prism("clasp", np.array([(0, -.034), (.030, .022), (-.030, .022)]), .014, "GoldEng" if i % 2 else "Gold", .005)
        for g in place([q], (math.sin(a)*rr, math.cos(a)*rr, z), (math.sin(a), math.cos(a), 0)): c.pair(g, w=["upperChest", "chest", "spine"])
    boot(c, "Leather", "Leather", 1.35, .024); c.pair(limb_loft(b, "bootcuff", "right", "leg", [1.30, 1.32, 1.42, 1.44], lambda t, th: .036+0*th, "GoldEng", 18, thick=.006), "rightLowerLeg")
    c.pair(limb_loft(b, "thigh", "right", "leg", [.35, .37, .52, .54], lambda t, th: .026+0*th, "Leather", 18, thick=.006), "rightUpperLeg")
    # orbiting shards follow the channelling hand
    h = b.j("rightHand"); rnd = np.random.RandomState(9)
    for i in range(9):
        a = i*2.399; d = .13+.09*rnd.rand(); q = crystal("shard", .016+.012*rnd.rand(), .085+.06*rnd.rand(), "Shard", 6, i); q.xf(rot("X", math.degrees(a))@rot("Y", 70), h+[-.24+.055*i, math.cos(a)*d, math.sin(a)*d]); c.add(q, "rightHand" if i > 4 else "rightLowerArm")
    return c

# ================================================================ RANGER
def ranger():
    b = Body({"macrodetails/asian-male-young": 1, UNI: .8, AVG: .2, "torso/torso-scale-horiz-incr": .25, "macrodetails/height/male-young-maxmuscle-averageweight-maxheight": .35}, 1.84, 1.09, 1.13)
    c = Champion("set01-ranger", "Crimson Draw", b); M = c.mats; ez = b.marks["l-eye"][2]
    skin(M, c, "#c08c6e", "#6b3c33", "#e8bd9c", "#8e4c44", browk=1.); eye_faces(c, "#ff3a2a", 1.0)
    M.add("Hair", "#191c26", dark="#07080c", light="#56617e", rough=.42, kind="hair"); M.add("Tie", "#b5161d", light="#ff6a55", rough=.6, emit="#ff1a14", glow=.25)
    M.add("Cloth", "#13141c", dark="#050609", light="#3a3e52", rough=.88, stroke=.45); M.add("Cloak", "#0f1018", dark="#04040a", light="#33374c", rough=.9, stroke=.5)
    M.add("Leather", "#1b1a22", dark="#08070b", light="#5c5a70", rough=.5, kind="leather", edge=.7); M.add("Plate", "#3a3c49", dark="#101118", light="#99a0b8", rough=.42, metal=.75, kind="engraved", edge=.9, bump=.6)
    M.add("Steel", "#4b4e5c", dark="#15161d", light="#b4bbd0", rough=.38, metal=.9, kind="metal", edge=.9); M.add("Ember", "#b3121a", dark="#3a0508", light="#ffb08a", rough=.3, kind="crystal", edge=.4, top=.1)
    M.add("RedGlow", "#ff2a1c", rough=.3, kind="plain", emit="#ff2414", glow=2.2, edge=0, top=0); M.add("Fletch", "#7d1219", dark="#2a0507", light="#e24a3c", rough=.8, kind="feather")
    head_mesh(c, low=1.455)
    # lower face mask and scarf
    ms = body_part(b, "mask", lambda V, W: (W[:, [B["head"], B["neck"]]].sum(1) > .5) & (V[:, 2] < ez-.018-.10*np.clip(.11-V[:, 1], 0, 1)*-.2) & (V[:, 2] > 1.565) & (V[:, 1] > .0), "Cloth", .006); c.add(decimate(ms, .5), w="near")
    c.add(torso_loft(b, "scarf", np.linspace(1.44, 1.605, 13), lambda z, th: .026+.034*smooth(1.605, 1.50, z)+.013*np.abs(np.sin((z+.018*np.sin(th))*62))+.010*np.cos(th*2), "Cloak", 40, thick=.008, yc=lambda z: .014, fold=lambda z, th: 0*th), w=["upperChest", "neck"])
    for zz, oo in ((1.452, .038), (1.083, .036)): c.add(torso_loft(b, "piping", [zz-.0035, zz+.0035], lambda z, th: oo+0*th, "RedGlow", 40, thick=.005), w="near")
    # hair and swinging ponytail
    scalp(c, "Hair", lambda V: .012+.004*np.cos(V[:, 0]*420), lambda V: np.where(V[:, 1] > .10, .060, np.where(V[:, 1] > .03, .040+.25*(V[:, 1]-.03), -.045)))
    root = np.array([0, -.075, ez+.075]); c.add(rope("tie", [root+[0, .010, 0], root+[0, -.022, .012]], .030, "Tie", 12), "head")
    pts = catmull([root, root+[0, -.07, .035], root+[0, -.15, -.02], root+[0, -.20, -.14], root+[0, -.21, -.30], root+[0, -.19, -.44]], 18)
    c.chain("Pony", "head", [pts[i] for i in (2, 6, 10, 14)])
    for i, (dx, dy, r) in enumerate(((0, 0, .030), (.018, .012, .020), (-.018, .012, .020), (.010, -.016, .018), (-.012, -.014, .018))):
        q = rope("lock", pts+np.array([dx, dy, 0])*np.linspace(.5, 1.5, 18)[:, None]+np.array([[0, 0, 0]]), r*np.sin(np.linspace(.35, np.pi*.985, 18))**.7, "Hair", 8)
        c.parts.append(q); t = np.repeat(np.arange(18)/17, 8); q.W = c.cape_weights(q.V, 0*t, t, 1, 4, "head", .04)
    for s in (-1, 1): c.add(rope("bang", [(s*.022, .118, ez+.088), (s*.050, .122, ez+.050), (s*.074, .085, ez-.004), (s*.080, .060, ez-.055)], np.array([.010, .012, .011, .009, .006, .002]), "Hair", 6, samples=6), "head")
    # cuirass, belts, trousers
    c.add(torso_loft(b, "tunic", np.linspace(.94, 1.51, 15), lambda z, th: .013+0*th, "Cloth", 40, thick=0), w="near"); trousers(c, "Cloth", .013)
    c.add(torso_loft(b, "cuirass", np.linspace(1.08, 1.45, 15), lambda z, th: .026+.006*np.abs(np.sin((z-1.08)/.37*np.pi*4))+.006*np.exp(-(np.sin(th/2)/.09)**2), "Leather", 44, thick=.007), w="near")
    for i, z in enumerate((1.16, 1.24, 1.32)): 
        r = b.radius("torso", (0, 0, z), [(0, 1, 0)])[0]+.034; c.add(prism("rib", np.array([(-.085+.01*i, .012), (0, -.020), (.085-.01*i, .012), (.080-.01*i, .030), (0, .002), (-.080+.01*i, .030)]), .010, "Plate", .003).xf(None, (0, r-.004, z)), w=["chest", "spine", "upperChest"])
    for z, m in ((1.02, "Leather"), (1.055, "Leather")): c.add(torso_loft(b, "belt", [z-.018, z-.015, z+.012, z+.015], lambda z, th: .030+0*th, m, 40, thick=.007), w=["hips", "spine"])
    rb = b.radius("torso", (0, 0, 1.03), [(0, 1, 0)])[0]+.036
    for q in place(brooch(.034, "Steel", "RedGlow"), (0, rb, 1.03)): c.add(q, "hips")
    st = [(-.17, .075, 1.44), (-.08, .135, 1.36), (.02, .142, 1.26), (.12, .110, 1.14), (.165, .02, 1.07)]; c.add(rope("strap", np.array(st)+[0, .024, 0], .020, "Leather", 8, samples=16, flat=.32, up=(0, 1, 0)), w=["upperChest", "chest", "spine", "hips"])
    # layered leaf pauldrons, bracers
    sh = b.j("rightUpperArm")
    for i in range(4):
        r0 = .108-.006*i; q = lathe("leaf", [(r0, -.018), (r0*1.04, -.004), (r0*.95, .030), (r0*.7, .060), (r0*.35, .078), (0, .082)], "Plate" if i % 2 == 0 else "Leather", 20)
        q.V[:, 2] -= .020*np.abs(np.sin(np.arctan2(q.V[:, 1], q.V[:, 0])*4))*(q.V[:, 2] < .01); c.pair(q.xf(rot("Y", 34+13*i)@np.diag([.95, 1.0, .82]), sh+[-.015+.036*i, -.004, .016-.022*i]), "rightShoulder" if i == 0 else "rightUpperArm")
        if i in (1, 3):
            t_ = np.arange(20)/20*TAU; e_ = rope("ember", np.stack([np.cos(t_)*r0*1.03, np.sin(t_)*r0*1.03, 0*t_-.012], 1), .0036, "RedGlow", 5, closed=True); c.pair(e_.xf(rot("Y", 34+13*i)@np.diag([.95, 1.0, .82]), sh+[-.015+.036*i, -.004, .016-.022*i]), "rightUpperArm")
    sleeve(c, "Cloth", lambda t: .013, 1.9)
    c.pair(limb_loft(b, "bracer", "right", "arm", [1.08, 1.11, 1.3, 1.5, 1.7, 1.88, 1.91], lambda t, th: .021+.008*np.sin(t*18)**2*(np.cos(th) > .2)+0*th, "Plate", 20, thick=.006), "rightLowerArm")
    for t in (1.18, 1.45, 1.72): c.pair(limb_loft(b, "bstrap", "right", "arm", [t-.03, t+.03], lambda t, th: .027+0*th, "Leather", 18, thick=.005), "rightLowerArm")
    g = decimate(body_part(b, "glove", hand_keep("right"), "Leather", .004), .5); c.parts.append(g); c.parts.append(g.mirror())
    wrist(c, "Leather")
    # torn skirts, cloak
    fd = lambda z, th: (.022*np.sin(th*9)+.010*np.sin(th*19))*smooth(1.0, .55, z)
    for (z0, m, o, sd) in ((.42, "Cloth", .020, 0), (.60, "Cloak", .034, 5)):
        p = torso_loft(b, "torn", np.linspace(z0, 1.04, 12), lambda z, th: o+0*th, m, 64, math.radians(26), math.radians(334), .005, m, floor=lambda z, th: .165+.16*smooth(1.02, .4, z)+o*.3, fold=fd)
        n = 64; rnd = np.random.RandomState(sd); jag = np.abs(np.sin(np.arange(n)*.62+sd))**1.5*.18*(.5+rnd.rand(n)*.6)
        for k in range(2):
            for i in range(12): p.V[k*12*n+i*n:k*12*n+(i+1)*n, 2] += jag*(1-i/11)**1.4
        c.add(p, w="skirt")
    top = [(-.17, .03, 1.53), (-.125, -.05, 1.555), (0, -.085, 1.545), (.125, -.05, 1.555), (.17, .03, 1.53)]
    cape(c, "Cape", "Cloak", "Cloak", top, .44, .34, folds=5, zb=.16, tatter=.24, nu=49, nv=18, amp=.036, thick=.006, seed=3)
    # quiver on the back with glowing arrows
    q0, q1 = np.array([.155, -.215, 1.60]), np.array([-.060, -.185, 1.13]); ax = norm(q0-q1); u = norm(np.cross(ax, [0, 1, 0])); w_ = np.cross(u, ax)
    c.add(rope("quiver", [q1, q1+ax*.03, lerp(q1, q0, .5), q0-ax*.03, q0], np.array([.040, .050, .056, .062, .064]), "Leather", 14), "upperChest")
    for t in (.12, .5, .93): c.add(rope("qband", [lerp(q1, q0, t)-ax*.014, lerp(q1, q0, t)+ax*.014], .067 if t > .2 else .055, "Plate", 14), "upperChest")
    for i in range(8):
        a = i*2.399; r = .012+.034*(i/8)**.5; p0 = q0+(u*math.cos(a)+w_*math.sin(a))*r; L = .13+.03*math.sin(i*2.1); d = norm(ax+(u*math.cos(a)+w_*math.sin(a))*.10)
        c.add(rope("shaft", [p0-d*.05, p0+d*L], .0045, "Ember", 5), "upperChest")
        for k in range(3):
            an = a+k*TAU/3; o = u*math.cos(an)+w_*math.sin(an); F = np.array([p0+d*(L-.075), p0+d*(L-.055)+o*.020, p0+d*(L-.005)+o*.020, p0+d*L]); s_ = np.cross(o, d)*.0015
            c.add(Part("fletch", np.concatenate([F+s_, F-s_]), [[0, 1, 2, 3], [7, 6, 5, 4], [1, 5, 6, 2], [0, 4, 5, 1], [2, 6, 7, 3]], "Fletch"), "upperChest")
        c.add(lathe("nock", [(0, -.006), (.006, 0), (0, .008)], "RedGlow", 6).xf(None, p0+d*L), "upperChest")
    # legs
    c.pair(limb_loft(b, "cuisse", "right", "leg", [.30, .33, .5, .7, .82, .85], lambda t, th: .022+.006*np.cos(th)+0*th, "Leather", 20, thick=.006, a0=-1.7, a1=1.7), "rightUpperLeg")
    c.pair(limb_loft(b, "knee", "right", "leg", [.88, .92, 1.0, 1.1, 1.14], lambda t, th: .018+.026*np.exp(-((t-1)/.07)**2)*np.clip(np.cos(th), 0, 1)+0*th, "Plate", 20, thick=.005), "rightLowerLeg")
    c.pair(limb_loft(b, "greave", "right", "leg", [1.16, 1.19, 1.4, 1.65, 1.9, 1.98], lambda t, th: .018+.010*np.clip(np.cos(th), 0, 1)+0*th, "Plate", 20, thick=.005), "rightLowerLeg"); boot(c, "Leather", "Leather", 1.15, .012)
    for t in (1.3, 1.6): c.pair(limb_loft(b, "gstrap", "right", "leg", [t-.025, t+.025], lambda t, th: .030+0*th, "Leather", 18, thick=.005), "rightLowerLeg")
    return c

# ================================================================ CLERIC
def healer():
    b = Body({MALE: .7, "macrodetails/asian-male-young": .3, AVG: 1, "macrodetails/height/male-young-averagemuscle-averageweight-maxheight": .5}, 1.86, 1.08, 1.13)
    c = Champion("set01-healer", "Moonlit Oracle", b); M = c.mats; ez = b.marks["l-eye"][2]
    skin(M, c, "#dcb9a4", "#8a5a50", "#f6dccb", "#b0564e", browk=0.)
    dec = [(D+"moon.png", (0, 1.27), (.40, .42), 1)]
    M.add("Robe", "#d8d5da", dark="#8f8aa0", light="#fbf8f4", rough=.86, stroke=.3, decals=dec); M.add("Veil", "#dedbe0", dark="#9a94aa", light="#fffcf8", rough=.85, stroke=.28)
    M.add("Inner", "#5d4640", dark="#271a1a", light="#93756a", rough=.9); M.add("Brown", "#4a322b", dark="#1c1010", light="#8b6352", rough=.75, kind="leather")
    M.add("Gold", "#a5803f", dark="#46300f", light="#f4d895", rough=.36, metal=.9, kind="metal", edge=.9); M.add("GoldEng", "#957138", dark="#3a270c", light="#ecca86", rough=.4, metal=.85, kind="engraved", edge=.9, bump=.6)
    M.add("Neck", "#3d3238", dark="#161015", light="#8d7a7c", rough=.4, metal=.6, kind="metal", edge=.9); M.add("Glove", "#2c6d72", dark="#0e2c33", light="#86cfc8", rough=.62, kind="leather", edge=.6)
    M.add("Gem", "#3bb8e8", light="#eaffff", rough=.08, kind="plain", emit="#38c4ff", glow=1.7, edge=.2); M.add("GemCore", "#dffaff", rough=.1, kind="plain", emit="#c8f6ff", glow=2.2, edge=0)
    M.add("Halo", "#dff1ff", rough=.4, kind="plain", emit="#bfe4ff", glow=1.5, edge=0, top=0); M.add("Rope", "#8a7350", dark="#3f301c", light="#d8c095", rough=.85, kind="hair", scale=.7)
    M.add("Owl", "#e6e6ea", dark="#9b9fb0", light="#ffffff", rough=.9, kind="feather", ao=1.1); M.add("Beak", "#4a4450", light="#a49aa8", rough=.4, kind="plain")
    head_mesh(c, low=1.455, ratio=.5)
    # visor over the eyes with one great moonstone
    vis = body_part(b, "visor", lambda V, W: (W[:, B["head"]] > .5) & (V[:, 1] > .035) & (V[:, 2] > ez-.030+.5*np.clip(.03-np.abs(V[:, 0]), 0, .02)) & (V[:, 2] < ez+.075), "GoldEng", .010); c.add(decimate(vis, .5), "head")
    y = b.radius("torso", (0, .05, ez+.012), [(0, 1, 0)])[0]+.05
    for q in place([lathe("bezel", [(.034, -.010), (.036, .004), (.031, .013), (.026, .010), (.025, .004)], "Gold", 24, "Y"), lathe("moon1", [(.025, .002), (.022, .013), (.013, .020), (0, .022)], "Gem", 20, "Y"), lathe("core", [(.008, .018), (.006, .024), (0, .025)], "GemCore", 10, "Y")], (0, y+.006, ez+.008)): c.add(q, "head")
    c.add(prism("crest", np.array([(0, -.030), (.022, .010), (0, .055), (-.022, .010)]), .012, "Gem", .005).xf(rot("X", 12), (0, y-.012, ez+.080)), "head")
    for s in (-1, 1):
        c.add(prism("fan", np.array([(0, 0), (s*.050, .010), (s*.082, .034), (s*.050, .026), (s*.018, .030)]), .008, "Gold", .002).xf(rot("Z", -s*20), (s*.018, y-.004, ez+.036)), "head")
        c.add(lathe("tear", [(0, -.016), (.0045, -.004), (0, .006)], "Gold", 6).xf(None, (s*.034, y-.012, ez-.040)), "head")
    for i in range(7): z = 1.505+i*.0185; r = np.maximum(b.radius("torso", (0, .016+i*.002, z), np.stack([np.sin(np.arange(28)/28*TAU), np.cos(np.arange(28)/28*TAU), 0*np.arange(28)], 1)), .05)+.014-.0007*i; P = np.stack([np.sin(np.arange(28)/28*TAU)*r, .016+i*.002+np.cos(np.arange(28)/28*TAU)*r, np.full(28, z)], 1); c.add(rope("ring", P, .0105, "Neck", 7, closed=True), "neck")
    # hood
    hz = b.V[b.body_ids, 2].max()
    def hood(z, th): d = np.minimum(th, TAU-th); return .030+.012*smooth(1.75, 1.6, z)+.090*smooth(1.66, 1.45, z)+.018*np.exp(-((d-1.0)/.25)**2)+.008*np.sin(th*8+z*12)*smooth(1.8, 1.6, z)
    ZH = np.concatenate([np.linspace(1.33, 1.70, 13), np.linspace(1.74, hz+.004, 7)])
    v = torso_loft(b, "hood", ZH, hood, "Veil", 44, math.radians(56), math.radians(304), .008, "Veil", yc=lambda z: .045 if z > 1.62 else .045-.055*smooth(1.62, 1.45, z), fold=lambda z, th: 0*th)
    n = 44; v.V[:n, 2] -= .02*np.abs(np.sin(np.arange(n)*.55)); v.V[20*n:21*n, 2] -= .02*np.abs(np.sin(np.arange(n)*.55))
    for q in range(19*43):
        if q//43 == 0 or q % 43 in (0, 42): v.mats[q] = "GoldEng"
    H, U = np.eye(NB)[B["head"]], np.eye(NB)[B["upperChest"]]; hw = lambda V: H*smooth(1.55, 1.68, V[:, 2])[:, None]+U*(1-smooth(1.55, 1.68, V[:, 2]))[:, None]; c.add(v, w=hw)
    t_ = np.arange(44)/44*TAU; D4 = np.stack([np.sin(t_), np.cos(t_), 0*t_], 1); Rm = []; Cz = []
    for z in np.linspace(ez+.068, hz-.030, 5): Cz.append(z); q = np.maximum(b.radius("torso", (0, .045, z), D4), .07)+hood(z, t_)+.003+.012*np.exp(-(np.minimum(t_, TAU-t_)/.7)**2)*(z < ez+.09); Rm.append((np.roll(q, 1)+q+np.roll(q, -1))/3)
    for k_, dz in ((.90, .020), (.70, .040), (.42, .053), (.02, .058)): Rm.append(Rm[4]*k_); Cz.append(Cz[4]+dz)
    hd = tube("crownhood", [[0, .045, z] for z in Cz], np.tile([0., 1, 0], (9, 1)), np.tile([1., 0, 0], (9, 1)), np.array(Rm), "Veil", thick=.006); c.add(hd, "head")
    c.add(rope("hoodtrim", np.stack([D4[:, 0]*(Rm[0]+.001), .045+D4[:, 1]*(Rm[0]+.001), np.full(44, Cz[0])], 1)[np.r_[38:44, 0:7]], .0065, "Gold", 6), "head")
    for i in range(2, 42, 3): p0 = v.V[13*n-n+i] if False else v.V[i]; c.add(lathe("pend", [(0, -.052), (.011, -.020), (0, .010)], "Gold", 4).xf(None, p0+[0, 0, -.004]), "upperChest")
    # robe: one long fitted cloth, slit at the front to show the brown lining
    fd = lambda z, th: (.026*np.sin(th*8+.4)+.010*np.sin(th*17+z*7))*smooth(1.0, .35, z)
    c.add(torso_loft(b, "robe", np.linspace(.98, 1.50, 16), lambda z, th: .024+.016*smooth(1.12, 1.0, z)*0+.006*np.sin(th*6+z*20)*smooth(1.25, 1.05, z), "Robe", 48, thick=.006), w="near")
    c.add(torso_loft(b, "under", np.linspace(.07, 1.02, 14), lambda z, th: .018+0*th, "Inner", 36, thick=.004, floor=lambda z, th: .150+.10*smooth(1.0, .1, z)+0*th, fold=lambda z, th: fd(z, th)*.5), w="skirt")
    p = torso_loft(b, "skirt", np.linspace(.045, 1.04, 18), lambda z, th: .030+0*th, "Robe", 58, math.radians(7), math.radians(353), .006, "Inner", floor=lambda z, th: .170+.18*smooth(1.03, .05, z)+0*th, fold=fd)
    for q in range(17*57):
        if q//57 == 0 or q % 57 in (0, 56): p.mats[q] = "GoldEng"
    c.add(p, w="skirt")
    # belt, rope and tassel
    c.add(torso_loft(b, "sash", np.linspace(1.0, 1.075, 6), lambda z, th: .040+.004*np.sin(z*260)+0*th, "Brown", 44, thick=.007), w=["hips", "spine"])
    D_ = np.stack([np.sin(np.arange(40)/40*TAU), np.cos(np.arange(40)/40*TAU), 0*np.arange(40)], 1)
    for k, (z, tilt) in enumerate(((1.045, .020), (1.018, -.012))): r = b.radius("torso", (0, 0, z), D_)+.054; c.add(rope("cord", D_*r[:, None]+np.stack([0*r, 0*r, z+tilt*D_[:, 0]], 1), .0095, "Rope", 7, closed=True), "hips")
    rb = b.radius("torso", (-.08, 0, 1.03), [(0, 1, 0)])[0]+.060; k0 = np.array([-.085, rb-.012, 1.03]); c.add(lathe("knot", [(0, -.022), (.018, -.012), (.022, 0), (.018, .012), (0, .022)], "Rope", 10).xf(None, k0), "hips")
    for dx, L in ((-.016, .20), (.018, .25)):
        e = k0+[dx, .035, -L]; c.add(rope("hang", [k0, k0+[dx*.5, .016, -L*.5], e], .0075, "Rope", 6, samples=6), w="skirt"); c.add(lathe("tassel", [(.004, .012), (.016, .004), (.014, -.010), (.020, -.050), (.026, -.110), (.018, -.116), (0, -.110)], "Rope", 12).xf(None, e), w="skirt")
    # bell sleeves, gloves, bracelets
    c.pair(limb_loft(b, "bell", "right", "arm", np.linspace(0, 1.72, 13), lambda t, th: .020+.012*t+.085*smooth(.9, 1.72, t)*(.55-.45*np.cos(th))+.006*np.sin(t*20+th*2), "Robe", 24, thick=.006, inner="Inner"), w="near")
    c.pair(limb_loft(b, "belltrim", "right", "arm", [1.69, 1.745], lambda t, th: .0425+.0855*(.55-.45*np.cos(th)), "GoldEng", 24, thick=.008), "rightLowerArm")
    c.pair(limb_loft(b, "gloveArm", "right", "arm", np.linspace(1.2, 2.02, 7), lambda t, th: .007+0*th, "Glove", 16, thick=0), w="near"); g = decimate(body_part(b, "glove", hand_keep("right"), "Glove", .004), .5); c.parts.append(g); c.parts.append(g.mirror())
    c.pair(limb_loft(b, "bangle", "right", "arm", [1.80, 1.82, 1.92, 1.94], lambda t, th: .014+0*th, "GoldEng", 18, thick=.005), "rightLowerArm"); boot(c, "Brown", "Brown", 1.5, .012)
    # cape with hanging diamonds
    top = [(-.20, .04, 1.52), (-.14, -.06, 1.545), (0, -.095, 1.53), (.14, -.06, 1.545), (.20, .04, 1.52)]; P = cape(c, "Cape", "Veil", "Inner", top, .50, .30, trim="GoldEng", folds=6, zb=.20, nu=37, nv=17, amp=.034)
    base = c.parts[-1]
    for j in range(1, 37, 3):
        q = lathe("diamond", [(0, -.075), (.017, -.030), (0, .012)], "Gold", 4); q.xf(None, P[-1, j]-[0, 0, .006]); q.W = np.tile(base.W[16*37+j], (len(q.V), 1)); c.parts.append(q)
    # radiant halo behind the head
    hc = np.array([0, -.150, ez+.030]); th = np.arange(48)/48*TAU; ring = lambda r: hc+np.stack([np.cos(th)*r, 0*th, np.sin(th)*r], 1)
    c.add(rope("halo", ring(.215), .0055, "Halo", 6, closed=True), "upperChest"); c.add(rope("halo2", ring(.232), .0028, "Halo", 5, closed=True), "upperChest")
    for i in range(28):
        a = i/28*TAU; L = .13 if i % 2 else .075; d = np.array([math.cos(a), 0, math.sin(a)])
        if d[2] < -.80: continue
        c.add(rope("ray", [hc+d*.236, hc+d*(.236+L)], np.array([.0042, .0008]), "Halo", 4), "upperChest")
    # companion owl on the left forearm side of the shoulder
    o = b.j("leftUpperArm")+[-.055, .02, .068]
    def owl(pp, m, t=(0, 0, 0), R=None, s=1.): c.add(pp.xf(R, np.array(t)*1.0+o, s), "leftShoulder")
    owl(lathe("ob", [(0, 0), (.040, .012), (.056, .050), (.055, .090), (.045, .120), (0, .135)], "Owl", 14), 0); owl(lathe("oh", [(0, -.045), (.042, -.028), (.052, 0), (.042, .030), (0, .046)], "Owl", 14), 0, (0, .010, .145))
    for s in (-1, 1):
        for q in place([lathe("oe", [(.018, 0), (.016, .006), (0, .010)], "Gem", 12, "Y"), lathe("op", [(.007, .008), (0, .012)], "Beak", 8, "Y")], (s*.021, .056, .150)): owl(q, 0)
        owl(lathe("ear", [(.014, 0), (0, .036)], "Owl", 5), 0, (s*.030, .006, .176), rot("Y", s*18)); w2 = lathe("wing", [(0, -.085), (.026, -.040), (.034, .010), (.020, .045), (0, .052)], "Owl", 10); w2.V[:, 0] *= .45; owl(w2, 0, (s*.056, -.006, .080), rot("Y", s*10)@rot("X", -14))
    owl(lathe("bk", [(0, -.014), (.006, 0), (0, .006)], "Beak", 5), 0, (0, .062, .138)); return c

# ================================================================ WARDEN
def warden():
    b = Body({MALE: 1, UNI: 1, "macrodetails/height/male-young-maxmuscle-averageweight-maxheight": .8, "torso/torso-scale-horiz-incr": .8, "chin/chin-width-incr": .7, "cheek/l-cheek-bones-incr": .7, "cheek/r-cheek-bones-incr": .7}, 1.92, 1.08, 1.16)
    c = Champion("set01-warden", "Iron Marshal", b); M = c.mats; ez = b.marks["l-eye"][2]; k = 1.92/1.86; Z = lambda z: z*k
    skin(M, c, "#6b4038", "#2a1216", "#a86a58", "#6b2f2c"); eye_faces(c, "#ff2a1a", 2.6, "#5a2a26")
    wing = [(D+"wings.png", (0, .98), (.46, .40), -1)]
    M.add("Coat", "#0f0c0e", dark="#040303", light="#4a3a38", rough=.55, kind="leather", stroke=.4, edge=.65); M.add("Cloak", "#0d0a10", dark="#040305", light="#352a35", rough=.82, stroke=.4, decals=wing)
    M.add("Crimson", "#6d0f18", dark="#240408", light="#b82a32", rough=.8, stroke=.5); M.add("Gold", "#b07f38", dark="#432710", light="#ffdc94", rough=.33, metal=.95, kind="metal", edge=.95)
    M.add("GoldEng", "#9f7233", dark="#38200b", light="#f3cd82", rough=.36, metal=.95, kind="engraved", edge=.95, bump=.6); M.add("Iron", "#2c2a2e", dark="#0b0a0c", light="#8f8a90", rough=.32, metal=.9, kind="metal", edge=.95)
    M.add("IronEng", "#2a272b", dark="#0a090b", light="#98888a", rough=.36, metal=.88, kind="engraved", edge=.95, bump=.6); M.add("Visor", "#0c0b0d", light="#6a6468", rough=.12, metal=.3, kind="plain", edge=.5)
    M.add("Leather", "#120d0d", dark="#050303", light="#4a3732", rough=.45, kind="leather", edge=.7); M.add("Glow", "#ff2a18", rough=.2, kind="plain", emit="#ff2414", glow=2.4, edge=0, top=0); M.add("Pants", "#17151a", dark="#070608", light="#3d3840", rough=.85)
    head_mesh(c, low=Z(1.455))
    scalp(c, "Hair", lambda V: .004+0*V[:, 0], lambda V: np.where(V[:, 1] > .075, .06, -.035)); M.add("Hair", "#120d0c", light="#3b2f2c", rough=.7, kind="hair")
    # peaked cap
    hz = b.V[b.body_ids, 2].max(); th = np.arange(36)/36*TAU; DD = np.stack([np.sin(th), np.cos(th), 0*th], 1); cy = .045; bz = ez+.052
    r0 = np.maximum(b.radius("torso", (0, cy, bz+.01), DD), .07)+.012; r0 = (np.roll(r0, 1)+r0+np.roll(r0, -1))/3
    rows = [(0, .0, 0), (.004, .004, 0), (.046, .006, 0), (.050, .012, 1), (.070, .034, 1), (.088, .044, 1), (.098, .036, 1), (.104, .0, 1), (.107, -.045, 1)]
    lift = .022*np.cos(th); P = tube("cap", [[0, cy, bz+h] for h, _, _ in rows], np.tile([0., 1, 0], (9, 1)), np.tile([1., 0, 0], (9, 1)), np.array([r0+o for _, o, _ in rows]), "Coat", cap=True)
    for i in range(3, 9): P.V[i*36:(i+1)*36, 2] += lift*min(1, (i-2)/2)
    c.add(P, "head"); c.add(tube("capband", [[0, cy, bz+h] for h in (.004, .006, .040, .042)], np.tile([0., 1, 0], (4, 1)), np.tile([1., 0, 0], (4, 1)), np.array([r0+o for o in (.004, .009, .009, .004)]), "IronEng"), "head")
    for h in (.005, .042): c.add(rope("piping", np.stack([np.sin(th)*(r0+.010), cy+np.cos(th)*(r0+.010), np.full(36, bz+h)], 1), .0035, "Gold", 5, closed=True), "head")
    a = np.radians(np.linspace(-62, 62, 17)); rr = np.interp(a % TAU, np.append(th, TAU), np.append(r0, r0[0])); peak = []
    for t in np.linspace(0, 1, 6): peak.append(np.stack([np.sin(a)*(rr+.006+.050*t*np.cos(a*1.35)**.6), cy+np.cos(a)*(rr+.006)+.058*t*np.cos(a*1.35)**.7, np.full(17, bz+.004)-.034*t**1.5-.012*np.sin(a)**2*t], 1))
    pk = solid(np.array(peak).reshape(-1, 3), grid_faces(6, 17, False), .005, mat="Visor", name="peak"); c.add(pk, "head")
    fy = cy+r0[0]
    im = np.array([(0, -.012), (.020, .002), (.060, .022), (.040, .022), (.054, .036), (.030, .032), (.014, .034), (0, .046), (-.014, .034), (-.030, .032), (-.054, .036), (-.040, .022), (-.060, .022), (-.020, .002)]); c.add(prism("crest", im, .010, "Gold", .003).xf(rot("X", 14), (0, fy+.026, bz+.060)), "head")
    c.add(lathe("cgem", [(.010, 0), (.007, .007), (0, .009)], "Glow", 8, "Y").xf(None, (0, fy+.012, bz+.024)), "head")
    # uniform
    c.add(torso_loft(b, "tunic", np.linspace(Z(.98), Z(1.52), 16), lambda z, th: .020+.006*smooth(1.2, 1.4, z), "Coat", 46, thick=0), w="near"); trousers(c, "Pants", .016)
    A0 = math.radians(16); c.add(torso_loft(b, "lapel", np.linspace(Z(1.06), Z(1.47), 12), lambda z, th: .030+0*th, "Leather", 16, -A0-.12, A0+.12, .006), w="near")
    for i in range(5):
        for s in (-1, 1): z = Z(1.11+i*.080); an = s*.36; r = b.radius("torso", (0, 0, z), [(math.sin(an), math.cos(an), 0)])[0]+.030; c.add(place([lathe("button", [(.0105, 0), (.010, .006), (.006, .009), (0, .010)], "Gold", 10, "Y")], (math.sin(an)*r, math.cos(an)*r, z), (math.sin(an), math.cos(an), 0))[0], w=["chest", "spine", "upperChest"])
    fd = lambda z, t: (.024*np.sin(t*7+.3)+.008*np.sin(t*16))*smooth(1.0, .5, z); o0 = math.radians(13)
    p = torso_loft(b, "skirt", np.linspace(Z(.34), Z(1.06), 15), lambda z, t: .030+0*t, "Coat", 50, o0, TAU-o0, .009, "Crimson", floor=lambda z, t: .175+.17*smooth(1.05, .3, z)+0*t, fold=fd)
    for q in range(14*49):
        if q//49 == 0 or q % 49 in (0, 48): p.mats[q] = "GoldEng"
    c.add(p, w="skirt")
    zb = Z(1.03); c.add(torso_loft(b, "belt", [zb-.034, zb-.030, zb+.030, zb+.034], lambda z, t: .036+0*t, "Leather", 44, thick=.010), w=["hips", "spine"]); rb = b.radius("torso", (0, 0, zb), [(0, 1, 0)])[0]+.038
    c.add(prism("buckle", np.array([(-.058, -.040), (.058, -.040), (.066, 0), (.058, .040), (-.058, .040), (-.066, 0)]), .018, "GoldEng", .005).xf(None, (0, rb, zb)), "hips"); c.add(lathe("bg", [(.018, 0), (.014, .008), (0, .010)], "Glow", 6, "Y").xf(None, (0, rb+.016, zb)), "hips")
    for x in (-.135, -.10, .10, .135): an = x/.16; r = b.radius("torso", (0, 0, zb), [(math.sin(an), math.cos(an), 0)])[0]+.038; c.add(place([box("pouch", (.026, .020, .058), "IronEng" if abs(x) > .11 else "Gold", .004)], (math.sin(an)*r, math.cos(an)*r, zb), (math.sin(an), math.cos(an), 0))[0], "hips")
    st = np.array([(-.165, .06, 1.47), (-.10, .150, 1.38), (0, .165, 1.27), (.10, .150, 1.15), (.15, .08, 1.06)])*[1, 1, k]; c.add(rope("strap", st+[0, .022, 0], .019, "Leather", 8, samples=16, flat=.32, up=(0, 1, 0)), w=["upperChest", "chest", "spine"])
    # collar
    c.add(torso_loft(b, "collar", np.linspace(Z(1.49), Z(1.65), 7), lambda z, t: .040+.055*smooth(Z(1.50), Z(1.65), z)+.02*np.cos(t)*0, "Coat", 36, math.radians(32), math.radians(328), .009, "Crimson", yc=lambda z: .014), w=["upperChest", "neck"]); c.add(torso_loft(b, "ctrim", [Z(1.650), Z(1.656)], lambda z, t: .097+0*t, "Gold", 36, math.radians(32), math.radians(328), .013, yc=lambda z: .014), w=["upperChest", "neck"])
    # medals, chain, cords
    r = b.radius("torso", (0, 0, Z(1.44)), [(0, 1, 0)])[0]+.030
    for s, z, R in ((-.085, 1.405, .026), (-.125, 1.35, .020), (.095, 1.40, .028)):
        for q in place([lathe("medal", [(R, 0), (R, .006), (R*.8, .010), (R*.7, .006), (R*.4, .010), (0, .012)], "Gold", 8 if s < 0 else 16, "Y"), lathe("mg", [(R*.35, .008), (0, .015)], "Glow", 6, "Y")], (s, r-.018-abs(s)*.25, Z(z)), (s*3, 1, .1)): c.add(q, "upperChest")
    for i, (sag, x1) in enumerate(((.10, .055), (.15, .075), (.06, .035))): c.add(rope("cord", [(-.185, .070, Z(1.485)), (-.14, .150, Z(1.42-sag*.6)), (-.07, .180, Z(1.42-sag)), (x1-.07, .182, Z(1.42-sag*.4)), (x1-.01, .172, Z(1.46))], .0058, "Gold", 6, samples=18), "upperChest")
    # sleeves, epaulettes, gauntlets
    sleeve(c, "Coat", lambda t: .022, 1.8, .005); sh = b.j("rightUpperArm")
    c.pair(limb_loft(b, "gaunt", "right", "arm", [1.30, 1.33, 1.5, 1.7, 1.88, 1.92], lambda t, t2: .030+.014*smooth(1.6, 1.3, t)+0*t2, "IronEng", 20, thick=.006), "rightLowerArm"); c.pair(limb_loft(b, "gtrim", "right", "arm", [1.29, 1.345], lambda t, t2: .049+0*t2, "Gold", 20, thick=.007), "rightLowerArm")
    g = decimate(body_part(b, "glove", hand_keep("right"), "Leather", .0055), .5); c.parts.append(g); c.parts.append(g.mirror())
    wrist(c, "Leather")
    for i, (R, dx, dz, m) in enumerate(((.118, -.018, .012, "GoldEng"), (.112, .020, -.012, "IronEng"), (.100, .056, -.040, "Iron"))):
        q = lathe("ep", [(R, -.012), (R*1.03, 0), (R*.93, .030), (R*.62, .056), (0, .070)], m, 22); c.pair(q.xf(rot("Y", 30+17*i)@np.diag([.95, 1.02, .8]), sh+[dx, -.002, dz+.020]), "rightShoulder" if i == 0 else "rightUpperArm")
    # legs
    boot(c, "Iron", "Leather", 1.0, .020)
    c.pair(limb_loft(b, "greave", "right", "leg", [1.10, 1.13, 1.3, 1.6, 1.9, 1.98], lambda t, t2: .030+.012*np.clip(np.cos(t2), 0, 1)+0*t2, "IronEng", 22, thick=.006), "rightLowerLeg"); c.pair(limb_loft(b, "gt", "right", "leg", [1.08, 1.135], lambda t, t2: .046+0*t2, "Gold", 22, thick=.007), "rightLowerLeg")
    c.pair(limb_loft(b, "knee", "right", "leg", [.88, .92, 1.0, 1.08, 1.12], lambda t, t2: .026+.026*np.exp(-((t-1)/.07)**2)*np.clip(np.cos(t2), 0, 1)+0*t2, "Iron", 22, thick=.006), "rightLowerLeg")
    # great cloak with embroidered wings
    top = np.array([(-.165, .120, 1.455), (-.245, .03, 1.555), (-.15, -.075, 1.575), (0, -.105, 1.565), (.15, -.075, 1.575), (.245, .03, 1.555), (.165, .120, 1.455)])*[1, 1, k]; cape(c, "Cape", "Cloak", "Crimson", top, .66, .34, trim="GoldEng", folds=6, nu=41, nv=20, amp=.036, zb=.05, tatter=.05)
    for s in (-1, 1):
        for q in place(brooch(.040, "Gold", "IronEng")+[lathe("bgem", [(.014, .010), (.010, .018), (0, .021)], "Glow", 8, "Y")], (s*.160, .148, Z(1.455)), (s*.35, 1, .3)): c.add(q, "upperChest")
    # unlit spare hilt at the hip
    c.add(rope("hilt", [(.19, .10, Z(1.00)), (.205, .12, Z(.93)), (.215, .135, Z(.86)), (.22, .142, Z(.82))], np.array([.013, .016, .016, .021]), "Iron", 10), "hips"); return c
