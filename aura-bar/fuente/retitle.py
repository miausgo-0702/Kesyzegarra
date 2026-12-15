# Rehace la capa "vianda" con otro día, siguiendo el arco y el tamaño de las letras originales.
import sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

orig_path, text, font_path, out = sys.argv[1:5]
A = np.array(Image.open(orig_path))
alpha = A[..., 3]
n, lab, st, cen = cv2.connectedComponentsWithStats((alpha > 128).astype(np.uint8), 8)
cs = np.array([cen[i] for i in range(1, n) if st[i, 4] > 500])
hs = np.array([st[i, 3] for i in range(1, n) if st[i, 4] > 500])
cs = cs[np.argsort(cs[:, 0])]
# círculo por mínimos cuadrados
x, y = cs[:, 0], cs[:, 1]
M = np.column_stack([x, y, np.ones_like(x)])
bb = -(x ** 2 + y ** 2)
D, E, F = np.linalg.lstsq(M, bb, rcond=None)[0]
X0, Y0 = -D / 2, -E / 2
R = np.sqrt(X0 ** 2 + Y0 ** 2 - F)
ang = np.arctan2(x - X0, -(y - Y0))  # 0 = arriba
arc_lo, arc_hi = ang[0] * R, ang[-1] * R
mid = (arc_lo + arc_hi) / 2
cap = np.median(hs) * 0.985

font = ImageFont.truetype(font_path, 200)
hb = font.getbbox('H'); size = int(round(200 * cap / (hb[3] - hb[1])))
font = ImageFont.truetype(font_path, size)

def layout(t, track):
    # centros de cada letra en longitud de arco
    pos, cur = [], 0.0
    for ch in t:
        adv = font.getlength(ch)
        if ch != ' ':
            pos.append((ch, cur + adv / 2))
        cur += adv + track
    span = pos[-1][1] - pos[0][1]
    return pos, span

# ajustar tracking para que el original "VIANDA LUNES" ocupe el mismo arco
ref = 'VIANDA LUNES'
lo, hi = -40, 60
for _ in range(40):
    m = (lo + hi) / 2
    if layout(ref, m)[1] < arc_hi - arc_lo: lo = m
    else: hi = m
track = (lo + hi) / 2
pos, span = layout(text, track)

H, W = alpha.shape
pad = 200
def render(t, dx=0.0, dy=0.0):
    pos, span = layout(t, track)
    canvas = Image.new('RGBA', (W + 2 * pad, H + 2 * pad), (0, 0, 0, 0))
    start = mid - span / 2 - pos[0][1]
    for ch, s in pos:
        phi = (start + s) / R
        gb = font.getbbox(ch)
        g = Image.new('RGBA', (gb[2] - gb[0] + 40, int(cap) + 40), (0, 0, 0, 0))
        ImageDraw.Draw(g).text((20 - gb[0], 20 - hb[1] * size / 200), ch, font=font, fill=(255, 255, 255, 255))
        g = g.rotate(-np.degrees(phi), resample=Image.BICUBIC, expand=True)
        cx = X0 + R * np.sin(phi) + dx; cy = Y0 - R * np.cos(phi) + dy
        canvas.alpha_composite(g, (int(round(cx - g.width / 2)) + pad, int(round(cy - g.height / 2)) + pad))
    return canvas
def centroid(al):
    ys, xs = np.nonzero(al > 128); return xs.mean(), ys.mean()
ox, oy = centroid(alpha)
rx, ry = centroid(np.array(render(ref))[pad:pad + H, pad:pad + W, 3])
canvas = render(text, ox - rx, oy - ry)
print('corrección', round(ox - rx, 1), round(oy - ry, 1))
EXTRA = int(sys.argv[5]) if len(sys.argv) > 5 else 0
res = canvas.crop((pad, pad - EXTRA, pad + W, pad + H + EXTRA))
# si se desborda, avisar
full = np.array(canvas)[..., 3]
ys, xs = np.where(full > 0)
print('bbox en capa:', xs.min() - pad, ys.min() - pad, xs.max() - pad, ys.max() - pad, 'capa', W, H, 'size', size, 'track', round(track, 1))
res.save(out)
