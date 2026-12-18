# Separa el flyer "Vianda viernes" en capas para animar.
import sys, json, os
import numpy as np, cv2
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rgb = np.array(Image.open(src).convert('RGB'))
H, W = rgb.shape[:2]
a = rgb.astype(np.float32)
LAV = np.array([238, 234, 251], np.float32)
PX0, PX1 = 159, 598           # panel claro central
CX, CY, CR = 375.75, 801.75, 273.5  # plato

layers, full_mask = [], np.zeros((H, W), np.uint8)

def fill_holes(m):
    m = m.astype(np.uint8); ff = m.copy()
    cv2.floodFill(ff, np.zeros((m.shape[0] + 2, m.shape[1] + 2), np.uint8), (0, 0), 1)
    return m | (1 - ff)

def save(name, rgb_crop, al, box):
    x0, y0, x1, y1 = box
    Image.fromarray(np.dstack([rgb_crop, (np.clip(al, 0, 1) * 255).astype(np.uint8)])).save(f'{out}/{name}.png', optimize=True)
    layers.append(dict(name=name, x=x0 / W, y=y0 / H, w=(x1 - x0) / W, h=(y1 - y0) / H))
    full_mask[y0:y1, x0:x1] |= (al > 0.03).astype(np.uint8)

# --- textos oscuros sobre el panel claro: color plano + alfa por distancia al lavanda
dark_boxes = {
    'aura':    (240, 22, 520, 84),
    'tag':     (240, 82, 520, 102),
    'vianda':  (195, 112, 560, 228),
    'viernes': (195, 226, 560, 336),
    'pure':    (180, 360, 580, 435),
    'salsa':   (180, 435, 580, 482),
}
for name, (x0, y0, x1, y1) in dark_boxes.items():
    c = a[y0:y1, x0:x1]
    d = np.linalg.norm(c - LAV, axis=-1)
    strong = d > np.percentile(d, 99) * 0.85
    col = np.median(c[strong], axis=0)
    al = d / np.linalg.norm(col - LAV)
    al[al < 0.06] = 0
    crop = np.empty_like(rgb[y0:y1, x0:x1]); crop[:] = col.astype(np.uint8)
    save(name, crop, al, (x0, y0, x1, y1))

# --- textos blancos sobre el violeta lateral
for name, box in {'llevar': (10, 425, 150, 548), 'flecha': (60, 560, 145, 650)}.items():
    x0, y0, x1, y1 = box
    c = a[y0:y1, x0:x1]
    al = np.clip((c.min(-1) - 95) / 120, 0, 1)
    crop = np.full_like(rgb[y0:y1, x0:x1], 255)
    save(name, crop, al, box)

# --- botón
x0, y0, x1, y1 = 200, 1195, 560, 1310
c = a[y0:y1, x0:x1]
d = np.linalg.norm(c - LAV, axis=-1)
hard = fill_holes(d > 60)
al = np.maximum(np.clip(d / 120, 0, 1), cv2.GaussianBlur(hard.astype(np.float32), (3, 3), 0) * hard)
save('boton', rgb[y0:y1, x0:x1], al, (x0, y0, x1, y1))

# --- nube del precio (crema + borde)
x0, y0, x1, y1 = 510, 445, 756, 690
c = a[y0:y1, x0:x1]
cream = (c[..., 0] > 200) & (c[..., 1] > 185) & (c[..., 0] - c[..., 2] > 6)
cream = cream | ((c.min(-1) > 190) & (np.arange(c.shape[1])[None, :] > 100))
cream = fill_holes(cv2.morphologyEx(cream.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)))
n, lab, st, _ = cv2.connectedComponentsWithStats(cream, 8)
keep = np.zeros_like(cream)
for i in range(1, n):
    if st[i, 4] > 6: keep[lab == i] = 1
ring = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
al = cv2.GaussianBlur(ring.astype(np.float32), (3, 3), 0)
save('nube', rgb[y0:y1, x0:x1], al, (x0, y0, x1, y1))
nube_full = np.zeros((H, W), np.uint8)
nube_full[y0:y1, x0:x1] = cv2.dilate((al > 0.02).astype(np.uint8), np.ones((13, 13), np.uint8))
from PIL import Image as _I
for _n in [l for l in layers if l['name'] in ('salsa', 'pure')]:
    _x0, _y0 = round(_n['x'] * W), round(_n['y'] * H)
    _im = np.array(_I.open(f"{out}/{_n['name']}.png"))
    _h, _w = _im.shape[:2]
    _im[..., 3][nube_full[_y0:_y0 + _h, _x0:_x0 + _w] > 0] = 0
    _I.fromarray(_im).save(f"{out}/{_n['name']}.png")
# el plato no debe llevar pegada la nube: rellenar esa zona con el borde del plato
rgb_plato = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), nube_full * 255, 6, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)

# --- plato (círculo)
r = CR + 2
x0, y0 = int(CX - r) - 2, int(CY - r) - 2
x1, y1 = int(CX + r) + 3, int(CY + r) + 3
yy, xx = np.mgrid[y0:y1, x0:x1]
dist = np.hypot(xx - CX, yy - CY)
al = np.clip(CR - dist + 0.5, 0, 1)
x0c, y0c, x1c, y1c = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
save('plato', rgb_plato[y0c:y1c, x0c:x1c], al[y0c - y0:y1c - y0, x0c - x0:x1c - x0], (x0c, y0c, x1c, y1c))
full_mask[y0c:y1c, x0c:x1c] |= cv2.dilate((al[y0c - y0:y1c - y0, x0c - x0:x1c - x0] > 0).astype(np.uint8), np.ones((15, 15), np.uint8))

# --- fondo: limpiar y separar panel
m = cv2.dilate(full_mask * 255, np.ones((7, 7), np.uint8))
def inpaint(img, mask, s=2, blur=3):
    sm = cv2.resize(img, (W // s, H // s), interpolation=cv2.INTER_AREA)
    ms = cv2.dilate(cv2.resize(mask, (W // s, H // s), interpolation=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8))
    r = cv2.inpaint(cv2.cvtColor(sm, cv2.COLOR_RGB2BGR), ms, 8, cv2.INPAINT_TELEA)
    r = cv2.GaussianBlur(r, (0, 0), blur)
    r = cv2.cvtColor(cv2.resize(r, (W, H), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2RGB)
    mf = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 1.5)[..., None]
    return (img * (1 - mf) + r * mf).astype(np.uint8)

# panel: lavanda liso (es un color plano)
panel = np.empty((H, PX1 - PX0, 3), np.uint8); panel[:] = LAV.astype(np.uint8)
Image.fromarray(panel).save(f'{out}/panel.png')
layers.append(dict(name='panel', x=PX0 / W, y=0, w=(PX1 - PX0) / W, h=1))

# laterales: tapar el panel y los elementos que caen sobre el violeta
side_mask = m.copy(); side_mask[:, PX0 - 2:PX1 + 2] = 255
bg = inpaint(rgb, side_mask, s=4, blur=6)
Image.fromarray(bg).save(f'{out}/bg.jpg', quality=93)
json.dump(dict(W=W, H=H, layers=layers), open(f'{out}/layers.json', 'w'), indent=1)
print('ok', [l['name'] for l in layers])
