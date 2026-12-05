import cv2, numpy as np, subprocess, sys, math
from multiprocessing import Pool

SRC = '/root/.claude/uploads/962f7544-0e87-59aa-b9bd-688d44a85196/77ea59ba-image.jpg'
W, Hh = 1920, 1080
FPS = 30
T = 12.0
N = int(FPS * T)
SX, SY = W / 1376, Hh / 768
TAU = 2 * math.pi

def P(x, y):
    return (int(x * SX), int(y * SY))

# ---------------- static prep ----------------
src = cv2.imread(SRC)
base = cv2.imread('plate.png').astype(np.float32) / 255  # edited still: no logo, AURA text
# gentle sharpening to compensate the upscale
blur = cv2.GaussianBlur(base, (0, 0), 1.2)
base = np.clip(base + (base - blur) * 0.6, 0, 1)

hsv = cv2.cvtColor((base * 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
S, V = hsv[..., 1] / 255, hsv[..., 2] / 255
b, g, r = base[..., 0], base[..., 1], base[..., 2]
light = np.clip((V - 0.72) * 4, 0, 1) * np.clip((0.6 - S) * 3, 0, 1)
neon = np.clip((V - 0.5) * 3, 0, 1) * np.clip((S - 0.3) * 3, 0, 1)
cyan = np.clip((b - r) * 4, 0, 1) * np.clip((V - 0.4) * 3, 0, 1)

yy, xx = np.mgrid[0:Hh, 0:W].astype(np.float32)

def poly_mask(pts, feather=25):
    m = np.zeros((Hh, W), np.uint8)
    cv2.fillPoly(m, [np.array([P(*p) for p in pts], np.int32)], 255)
    m = m.astype(np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), feather) if feather else m

def box(x0, y0, x1, y1, feather=20):
    return poly_mask([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], feather)

bust = poly_mask([(560, 110), (640, 75), (760, 95), (815, 200), (800, 330), (880, 440),
                  (960, 600), (985, 768), (395, 768), (420, 560), (470, 450), (560, 400),
                  (570, 300), (545, 180)], 6)
bust = np.clip(bust * 1.3, 0, 1)
bust = np.maximum(bust * 0.0, cv2.imread('bust_mask.png', 0).astype(np.float32) / 255)
textmask = cv2.imread('aura_text_mask.png', 0).astype(np.float32) / 255
logo = box(1085, 25, 1365, 175, 4)
bolts = np.clip(box(270, 170, 365, 450) + box(195, 300, 300, 440) + box(990, 180, 1185, 455), 0, 1)
columns = np.clip(np.clip(box(0, 0, 290, 768, 10) + box(1035, 175, 1376, 768, 10) + box(1100, 0, 1376, 768, 10), 0, 1)
                  - bolts - logo, 0, 1)

colmask = np.clip(np.maximum(neon, light) * columns, 0, 1)
boltmask = light * bolts
bustcirc = cyan * bust
logomask = textmask

# rocks (x, y, radius) in original coords
ROCKS = [(68, 150, 48), (78, 378, 32), (28, 515, 36), (95, 690, 58),
         (1312, 288, 36), (1318, 498, 46), (305, 455, 26), (1180, 175, 20)]

# lightning strike schedule: (time, origin, end, side)
STRIKES = [
    (1.4, (330, 140), (260, 470), 11),
    (4.9, (1100, 200), (1050, 470), 23),
    (5.25, (1100, 200), (1150, 460), 37),
    (8.3, (250, 150), (330, 430), 51),
    (10.1, (1060, 150), (1000, 420), 67),
]

def make_bolt(p0, p1, seed):
    rng = np.random.default_rng(seed)
    pts = [np.array(P(*p0), np.float32), np.array(P(*p1), np.float32)]
    disp = 90.0
    for _ in range(7):
        new = [pts[0]]
        for a, c in zip(pts[:-1], pts[1:]):
            mid = (a + c) / 2
            d = c - a
            n = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-6)
            new += [mid + n * rng.normal(0, disp), c]
        pts = new
        disp *= 0.55
    main = np.array(pts, np.int32)
    branches = []
    for _ in range(4):
        i = rng.integers(len(pts) // 5, len(pts) * 3 // 4)
        start = pts[i]
        ang = rng.uniform(-1.0, 1.0) + math.pi / 2
        L = rng.uniform(80, 220)
        end = start + np.array([math.cos(ang) * L * rng.choice([-1, 1]), math.sin(ang) * L])
        bp = [start, end]
        dd = 30.0
        for _ in range(5):
            nb = [bp[0]]
            for a, c in zip(bp[:-1], bp[1:]):
                mid = (a + c) / 2
                d = c - a
                n = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-6)
                nb += [mid + n * rng.normal(0, dd), c]
            bp = nb
            dd *= 0.55
        branches.append(np.array(bp, np.int32))
    layer = np.zeros((Hh, W), np.float32)
    cv2.polylines(layer, [main], False, 1.0, 3, cv2.LINE_AA)
    cv2.polylines(layer, branches, False, 0.7, 1, cv2.LINE_AA)
    return layer, np.array(P(*p0), np.float32)

BOLTS = [make_bolt(o, e, s) for (_, o, e, s) in STRIKES]

def strike_env(t, t0):
    d = (t - t0) % T
    if d > 0.6:
        return 0.0
    # flicker: a few fast flashes decaying
    env = math.exp(-d * 6.0)
    flick = 0.55 + 0.45 * math.cos(d * 55)
    return env * flick if d > 0.04 else d / 0.04

# particles (loop-safe: each travels an integer number of screen heights per loop)
rng = np.random.default_rng(7)
NP = 260
PX = rng.uniform(0, W, NP)
PY = rng.uniform(0, Hh + 80, NP)
PK = rng.choice([1, 1, 2, 2, 3], NP)            # screen-heights per loop
PWF = rng.choice([1, 2, 3], NP)                 # wobble freq
PWA = rng.uniform(4, 22, NP)
PPH = rng.uniform(0, TAU, NP)
PSZ = rng.choice([1, 1, 1, 2, 2, 3], NP)
PTW = rng.choice([2, 3, 4, 5], NP)
PCOL = np.array([[1.0, 0.35, 0.95], [0.95, 0.45, 1.0], [1.0, 0.85, 0.55], [1.0, 0.2, 0.75]], np.float32)  # BGR
PCI = rng.integers(0, 4, NP)

# fog: periodic sinusoid field
FOG_W = [(rng.uniform(1, 4), rng.uniform(0.5, 3), rng.choice([-1, 1]), rng.uniform(0, TAU), rng.uniform(0.4, 1)) for _ in range(9)]
fy, fx = np.mgrid[0:270, 0:480].astype(np.float32)
fx /= 480; fy /= 270
fog_region = np.clip(1 - bust * 0.85, 0, 1) * (0.35 + 0.65 * np.clip((yy / Hh - 0.3) * 1.6, 0, 1))

vign = 1 - 0.55 * np.clip(((xx / W - 0.5) ** 2 * 1.4 + (yy / Hh - 0.5) ** 2 * 1.8) * 1.6, 0, 1) ** 1.5

GLITCHES = [(3.1, 0.18), (7.05, 0.12), (11.3, 0.22)]
LOGO_FLICK = [(2.2, 0.08), (2.38, 0.05), (9.0, 0.06)]


def glow(layer, sigmas=(4, 14, 40), weights=(1.0, 0.7, 0.5)):
    out = np.zeros_like(layer)
    small = cv2.resize(layer, (W // 2, Hh // 2), interpolation=cv2.INTER_AREA)
    for s, w in zip(sigmas, weights):
        out += cv2.resize(cv2.GaussianBlur(small, (0, 0), s / 2), (W, Hh)) * w
    return out


def render(i):
    t = i / FPS
    ph = TAU * t / T
    img = base.copy()

    # --- floating rocks: local bobbing displacement ---
    mx = xx.copy(); my = yy.copy()
    for k, (rx, ry, rr) in enumerate(ROCKS):
        cx, cy = P(rx, ry)
        R = rr * SX * 1.5
        w = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (R * R)) ** 2)
        dy = 7 * math.sin(ph * (1 + k % 2) + k * 1.7)
        dx = 3 * math.cos(ph + k * 2.3)
        my -= dy * w; mx -= dx * w
    img = cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

    add = np.zeros_like(img)

    # --- neon circuits on columns: energy flowing upward ---
    wave = 0.5 + 0.5 * np.sin(TAU * (yy / 360.0) + ph * 4)
    wave = wave ** 6
    pulse = 0.55 + 0.45 * math.sin(ph * 3)
    col_e = colmask * (0.25 * pulse + 1.4 * wave)
    neon_layer = img * col_e[..., None]
    add += neon_layer * 0.55 + glow(neon_layer) * 0.45

    # --- bust circuit glow ---
    bp = 0.5 + 0.5 * math.sin(ph * 2 - 1)
    circ = img * (bustcirc * (0.3 + 1.2 * bp ** 3))[..., None]
    add += circ * 0.6 + glow(circ, (3, 10, 30), (1, .6, .4)) * 0.5

    # --- lightning ---
    flash_total = 0.0
    sky_flash = np.zeros((Hh, W), np.float32)
    for (t0, o, e, s), (bl, org) in zip(STRIKES, BOLTS):
        env = strike_env(t, t0)
        if env <= 0.001:
            continue
        flash_total += env
        bcol = np.array([1.0, 0.75, 0.85], np.float32)  # BGR, white-violet
        lay = bl * env
        g = glow(lay, (3, 12, 45, 120), (1.4, 1.0, 0.7, 0.5))
        add += lay[..., None] * np.array([1, 1, 1], np.float32) * 1.4
        add += g[..., None] * np.array([1.0, 0.45, 0.85], np.float32) * 0.9
        d2 = ((xx - org[0]) ** 2 + ((yy - org[1]) * 0.8) ** 2) / (520.0 ** 2)
        sky_flash += np.exp(-d2) * env
    if flash_total > 0:
        sf = sky_flash * (1 - bust * 0.7)
        add += (img * 0.9 + np.array([0.25, 0.05, 0.2], np.float32)) * sf[..., None] * 0.55
        # original painted bolts light up too
        bm = boltmask * min(1.0, flash_total)
        add += glow(bm, (3, 12, 40), (1.2, 0.8, 0.5))[..., None] * np.array([1.0, 0.55, 0.9], np.float32) * 0.8
        add += img * bm[..., None] * 0.8
        # rim light on bust
        add += img * (bust * 0.12 * min(1.0, flash_total))[..., None]
    # idle shimmer of painted bolts
    shimmer = 0.15 + 0.15 * math.sin(ph * 7) ** 2
    add += img * (boltmask * shimmer)[..., None]

    # --- AURA text: soft breathing glow + light sweeps ---
    lb = 0.10 + 0.08 * math.sin(ph * 2)
    lg = img * logomask[..., None]
    add += glow(lg, (3, 12, 30), (1, .7, .5)) * lb
    for st in (2.6, 8.6):
        sweep_t = ((t - st) % T) / 1.6
        if sweep_t < 1:
            sx = int(300 * SX) + int(800 * SX) * sweep_t
            band = np.exp(-(((xx - sx) + (yy - Hh * 0.3) * 0.45) / 55.0) ** 2)
            add += (logomask * band)[..., None] * np.array([1.0, 0.8, 1.0], np.float32) * 0.9

    # --- fog ---
    f = np.zeros((270, 480), np.float32)
    for (kx, ky, m, phi, a) in FOG_W:
        f += a * np.sin(TAU * (kx * fx + ky * fy) + m * ph + phi)
    f = cv2.resize(f, (W, Hh), interpolation=cv2.INTER_CUBIC)
    f = np.clip(f * 0.18 + 0.15, 0, 1)
    fogc = np.array([0.55, 0.12, 0.38], np.float32)
    add += (f * fog_region)[..., None] * fogc * 0.45

    # --- particles ---
    play = np.zeros((Hh, W, 3), np.float32)
    py = (PY - PK * (Hh + 80) * (t / T)) % (Hh + 80) - 40
    px = PX + PWA * np.sin(PWF * ph + PPH)
    tw = 0.5 + 0.5 * np.sin(PTW * ph + PPH * 3)
    for j in range(NP):
        c = PCOL[PCI[j]] * (0.35 + 0.9 * tw[j])
        x, y = int(px[j]), int(py[j])
        if PSZ[j] == 1:
            cv2.circle(play, (x, y), 1, c.tolist(), -1, cv2.LINE_AA)
        else:
            # small streak (ember moving up)
            cv2.line(play, (x, y), (x, y + PSZ[j] * 4), c.tolist(), PSZ[j], cv2.LINE_AA)
    add += play + glow(play, (3, 10), (1.2, 0.6))

    out = 1 - (1 - img) * (1 - np.clip(add, 0, 4) * 0.85)  # screen-like
    out = np.maximum(out, img + add * 0.35)

    # global flash lift
    if flash_total > 0:
        out = out * (1 + 0.12 * min(1.0, flash_total))

    # --- camera: breathing zoom + slow drift ---
    z = 1.014 + 0.01 * math.sin(ph)
    ax, ay = W * 0.6 + 6 * math.sin(ph), Hh * 0.5 + 5 * math.sin(ph * 2)
    if flash_total > 0.3:  # micro shake on strikes
        ax += 3 * math.sin(t * 90); ay += 2 * math.cos(t * 77)
    M = np.array([[z, 0, ax * (1 - z)], [0, z, ay * (1 - z)]], np.float32)
    out = cv2.warpAffine(out, M, (W, Hh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

    # --- glitch ---
    for (gt, gd) in GLITCHES:
        d = (t - gt) % T
        if d < gd:
            grng = np.random.default_rng(int(t * 1000))
            sh = int(grng.integers(4, 10))
            out[..., 2] = np.roll(out[..., 2], sh, axis=1)
            out[..., 0] = np.roll(out[..., 0], -sh, axis=1)
            for _ in range(5):
                y0 = int(grng.integers(0, Hh - 60)); hh = int(grng.integers(8, 60))
                out[y0:y0 + hh] = np.roll(out[y0:y0 + hh], int(grng.integers(-60, 60)), axis=1)
                if grng.random() < 0.4:
                    out[y0:y0 + hh] += np.array([0.25, 0.05, 0.3], np.float32) * 0.6

    # constant subtle chromatic aberration at edges
    ca = 2
    out[..., 2] = cv2.warpAffine(out[..., 2], np.array([[1.0015, 0, -W * 0.00075], [0, 1.0015, -Hh * 0.00075]], np.float32), (W, Hh), borderMode=cv2.BORDER_REFLECT)

    # scanlines + grain + vignette
    out *= vign[..., None]
    out *= (1 - 0.05 * ((yy.astype(np.int32) // 2) % 2))[..., None]
    grng = np.random.default_rng(i)
    out += grng.normal(0, 0.012, (Hh, W, 1)).astype(np.float32)
    return (np.clip(out, 0, 1) * 255).astype(np.uint8).tobytes()


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'test':
        for t in map(float, sys.argv[2:]):
            fr = np.frombuffer(render(int(t * FPS)), np.uint8).reshape(Hh, W, 3)
            cv2.imwrite(f'test_{t:05.2f}.jpg', fr, [cv2.IMWRITE_JPEG_QUALITY, 90])
    else:
        out = sys.argv[2]
        ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
                               '-s', f'{W}x{Hh}', '-r', str(FPS), '-i', '-',
                               '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p',
                               '-profile:v', 'high', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
        with Pool(4) as pool:
            for k, fr in enumerate(pool.imap(render, range(N), chunksize=2)):
                ff.stdin.write(fr)
                if k % 30 == 0:
                    print(k, flush=True)
        ff.stdin.close(); ff.wait()
