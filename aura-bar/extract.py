# Separa el flyer en capas PNG transparentes sin recortes rectangulares:
# cada trazo (componente conectado) se asigna completo a una capa, así
# ninguna letra, sombra u hoja queda cortada. Escribe assets/*.png y assets/layers.json
import sys, json
from PIL import Image
import numpy as np
from scipy import ndimage as ndi

src = np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float)
H, W, _ = src.shape
BG = np.array([248, 244, 233], float)
BGL = BG @ [0.3, 0.59, 0.11]

lum = src @ [0.3, 0.59, 0.11]
alpha = np.clip((BGL - lum) / (BGL - 70), 0, 1)
chroma = np.abs(src - BG).max(-1)
alpha = np.maximum(alpha, np.clip((chroma - 12) / 90, 0, 1) * 0.9)
alpha = np.clip((alpha - 0.07) / 0.93, 0, 1)

# componentes conectados; los píxeles tenues (antialias) toman la etiqueta del trazo más cercano
mask = alpha > 0.18
# la tinta verde y la sombra durazno se etiquetan por separado: así una sombra
# que roza la letra vecina no las une en un solo trazo
peach = (src[..., 0] - src[..., 1]) > 28
st = np.ones((3, 3))
lab_g, ng = ndi.label(mask & ~peach, structure=st)
lab_p, npch = ndi.label(mask & peach, structure=st)
lab = np.where(lab_p > 0, lab_p + ng, lab_g)
n = ng + npch
_, (iy, ix) = ndi.distance_transform_edt(lab == 0, return_indices=True)
dist = ndi.distance_transform_edt(lab == 0)
full = np.where((alpha > 0) & (dist <= 4), lab[iy, ix], lab)

idx = np.arange(1, n + 1)
cy, cx = np.array(ndi.center_of_mass(mask, lab, idx)).T
objs = ndi.find_objects(lab)

COPEO_CUTS = [290 + c for c in [0, 131, 258, 355, 464, 629, 753, 880]]
AUTOR_CUTS = [170 + c for c in [0, 240, 452, 641, 883, 1115]]
CAP = (775, 955, 910)          # x0, x1, y0 de la tapa del shaker que pisa la "O"
SPOON = (495, 556, 956)        # punta de la cuchara que asoma bajo la "U"

def letter_of(x, cuts):
    for i in range(len(cuts) - 1):
        if x < cuts[i + 1]:
            return i
    return len(cuts) - 2

out = np.zeros((H, W), dtype=object)
names = np.full(n + 1, '', dtype=object)

areas = ndi.sum(mask, lab, idx)

def group(i):
    x, y = cx[i], cy[i]
    if CAP[0] <= x <= CAP[1] and y >= CAP[2] - 2 and y < 1100: return 'ilustracion'
    if SPOON[0] <= x <= SPOON[1] and y >= SPOON[2] and y < 1100: return 'ilustracion'
    if areas[i] < 40 and 505 <= y < 990 and 160 <= x < 1290: return None   # motas del papel
    if 505 <= y < 702 and 280 <= x < 1180: return 'copeo'
    if 700 <= y < 990 and 160 <= x < 1290: return 'autor'
    if 130 <= y < 358 and 460 <= x < 1010: return 'logo'
    if 358 <= y < 445 and 390 <= x < 1060: return 'lema'
    if y < 720 and x < 470: return 'hojas_sup'
    if y >= 2020 and x < 1235:
        for nm, a, b in [('linea_sup', 2020, 2072), ('texto1', 2072, 2162), ('texto2', 2162, 2256),
                         ('texto3', 2256, 2366), ('linea_inf', 2366, 2420)]:
            if a <= y < b: return nm
    if y >= 2020 and x >= 950: return 'hojas_inf'
    if 880 <= y < 2030: return 'ilustracion'
    return 'hojas_inf' if y > 1500 else 'hojas_sup'

layer_map = np.full((H, W), -1, dtype=np.int32)
LAYERS = []
def lid(name):
    if name not in LAYERS: LAYERS.append(name)
    return LAYERS.index(name)

Y, X = np.mgrid[0:H, 0:W]
merged = []   # trazos que tocan dos letras: se reparten en una segunda pasada
for i in range(n):
    sl = objs[i]
    m = full[sl] == i + 1
    ys, xs = Y[sl], X[sl]
    g = group(i)
    if g is None: continue
    if g in ('copeo', 'autor'):
        cuts = COPEO_CUTS if g == 'copeo' else AUTOR_CUTS
        if letter_of(sl[1].start + 6, cuts) != letter_of(sl[1].stop - 7, cuts):
            merged.append((sl, m, g))
        else:
            layer_map[sl][m] = lid(f'{g}_{letter_of(cx[i], cuts)}')
    elif g == 'ilustracion' and sl[0].start < 990:
        # el shaker toca la "O": lo que está por encima de la tapa es parte del título
        title = m & (ys < 968) & ~((xs >= CAP[0]) & (xs <= CAP[1]) & (ys >= CAP[2])) \
                  & ~((xs >= SPOON[0]) & (xs <= SPOON[1]) & (ys >= SPOON[2]))
        rest = m & ~title
        if rest.any(): layer_map[sl][rest] = lid('ilustracion')
        if title.any(): merged.append((sl, title, 'autor'))
    else:
        layer_map[sl][m] = lid(g)

# segunda pasada: cada píxel de un trazo compartido va a la letra cuyo cuerpo está más cerca
PAD = 80
for sl, m, g in merged:
    cuts = COPEO_CUTS if g == 'copeo' else AUTOR_CUTS
    y0, y1 = max(sl[0].start - PAD, 0), min(sl[0].stop + PAD, H)
    x0, x1 = max(sl[1].start - PAD, 0), min(sl[1].stop + PAD, W)
    big = (slice(y0, y1), slice(x0, x1))
    mm = np.zeros((y1 - y0, x1 - x0), bool)
    mm[sl[0].start - y0:sl[0].stop - y0, sl[1].start - x0:sl[1].stop - x0] = m
    xs = X[big]
    dists, ks = [], []
    for k in range(len(cuts) - 1):
        name = f'{g}_{k}'
        core = (layer_map[big] == LAYERS.index(name)) if name in LAYERS else np.zeros_like(mm)
        core |= mm & (xs >= cuts[k] + 30) & (xs < cuts[k + 1] - 30)
        if not core.any(): continue
        dists.append(ndi.distance_transform_edt(~core)); ks.append(k)
    best = np.array(ks)[np.argmin(np.stack(dists), 0)]
    for k in ks:
        sel = mm & (best == k)
        if sel.any(): layer_map[big][sel] = lid(f'{g}_{k}')

# la tapa del shaker siempre pertenece a la ilustración (en el flyer va delante de la "O")
capm = (X >= CAP[0]) & (X <= CAP[1]) & (Y >= CAP[2]) & (Y < 1000)
is_title = np.isin(layer_map, [LAYERS.index(l) for l in LAYERS if l.startswith('autor_')])
layer_map[capm & is_title] = lid('ilustracion')

manifest = {}
for k, name in enumerate(LAYERS):
    m = layer_map == k
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    a = np.where(m, alpha, 0)[y0:y1, x0:x1]
    s = src[y0:y1, x0:x1]
    A = np.maximum(a[..., None], 1e-3)
    rgb = np.clip((s - BG * (1 - A)) / A, 0, 255)
    Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA').save(f'assets/{name}.png', optimize=True)
    manifest[name] = [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]
json.dump(manifest, open('assets/layers.json', 'w'), indent=1, sort_keys=True)
cover = (layer_map >= 0) | (alpha == 0)
print(len(LAYERS), 'capas; píxeles con tinta sin capa:', int(((alpha > 0) & (layer_map < 0)).sum()))

# La tapa del shaker tapa el pie de la "O" (va delante en el flyer). Se completa
# la letra con su parte superior en espejo para que se vea entera al animarse sola;
# en reposo la tapa la cubre igual que en el original.
x0, y0, w, h = manifest['autor_3']
O = np.array(Image.open('assets/autor_3.png')).astype(float)
Y1 = 968
if y0 + h < Y1:
    O = np.vstack([O, np.zeros((Y1 - y0 - h, w, 4))])
oa = O[..., 3]
rows = np.where(oa.max(1) > 0)[0]
cyo = y0 + (rows.min() + (962 - y0)) / 2
for yy in range(CAP[2] - 2, Y1):
    sy = int(round(2 * cyo - yy)) - y0
    r = yy - y0
    if not (0 <= sy < O.shape[0]): continue
    cols = slice(max(CAP[0] - x0, 0), min(CAP[1] - x0 + 1, w))
    take = O[sy, cols, 3] > O[r, cols, 3]
    O[r, cols][take] = O[sy, cols][take]
Image.fromarray(O.astype(np.uint8), 'RGBA').save('assets/autor_3.png', optimize=True)
manifest['autor_3'] = [x0, y0, w, O.shape[0]]
json.dump(manifest, open('assets/layers.json', 'w'), indent=1, sort_keys=True)

# La tapa es opaca en el flyer: se rellena su silueta con los píxeles originales
# para que el relleno de la "O" no se transparente a través de sus brillos.
x0, y0, w, h = manifest['ilustracion']
I = np.array(Image.open('assets/ilustracion.png'))
for yy in range(CAP[2], Y1 + 1):
    r = yy - y0
    if r < 0: continue
    c0, c1 = CAP[0] - x0, CAP[1] - x0 + 1
    on = np.where(I[r, c0:c1, 3] > 150)[0]
    if len(on) < 2: continue
    a, b = c0 + on[0], c0 + on[-1] + 1
    I[r, a:b, :3] = src[yy, x0 + a:x0 + b].astype(np.uint8)
    I[r, a:b, 3] = 255
Image.fromarray(I, 'RGBA').save('assets/ilustracion.png', optimize=True)
open('assets/layers.js', 'w').write('window.LAYERS = ' + json.dumps(manifest, sort_keys=True) + ';\n')
