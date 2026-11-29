"""Separa el flyer en capas para la animación: fondo limpio, jugadores y escudos."""
import sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from rembg import remove, new_session

SRC = sys.argv[1]; OUT = sys.argv[2]
im = Image.open(SRC).convert('RGB'); W, H = im.size
a = np.array(im)
sess = new_session('isnet-general-use')

# ---- jugadores (recorte y = 600..1640) ----
Y0, Y1 = 600, 1640
cut = np.array(remove(im.crop((0, Y0, W, Y1)), session=sess))
al = cut[..., 3].astype(np.float32) / 255
al = np.clip((al - 0.35) / 0.5, 0, 1)
# fundido inferior (debajo queda la franja dorada)
ys = np.arange(Y1 - Y0)[:, None] + Y0
al *= np.clip((1625 - ys) / 120, 0, 1)
# división entre jugadores (polígono del jugador derecho)
poly = [(930, 600), (910, 860), (960, 960), (978, 1008), (870, 1015), (790, 1040),
        (735, 1150), (722, 1300), (745, 1640), (W, 1640), (W, 600)]
pm = Image.new('L', (W, H), 0); ImageDraw.Draw(pm).polygon(poly, fill=255)
right = np.array(pm)[Y0:Y1].astype(np.float32) / 255
rgb = a[Y0:Y1]
for name, m in (('player-left', al * (1 - right)), ('player-right', al * right)):
    rgba = np.dstack([rgb, (m * 255).astype(np.uint8)])
    ys_, xs_ = np.where(m > 0.02)
    x0, x1, y0, y1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    Image.fromarray(rgba[y0:y1, x0:x1]).save(f'{OUT}/{name}.png', optimize=True)
    print(name, 'box', x0, y0 + Y0, x1, y1 + Y0)

# ---- máscara de textos/logos a borrar del fondo ----
boxes = [(553, 185, 990, 400), (130, 450, 1405, 760), (190, 1595, 1300, 1750),
         (200, 1745, 1340, 1915), (340, 1850, 1200, 1985), (555, 1995, 985, 2245),
         (300, 2215, 1240, 2595), (355, 2585, 1195, 2660)]
txt = np.zeros((H, W), np.uint8)
mx = a.max(axis=2)
for (x0, y0, x1, y1) in boxes:
    txt[y0:y1, x0:x1] = 255  # rectángulo completo: borra también brillos y halos
fullal = np.zeros((H, W), np.float32); fullal[Y0:Y1] = al
pl = cv2.dilate((fullal > 0.05).astype(np.uint8) * 255, np.ones((31, 31), np.uint8))
# debajo de la franja el cuerpo de los jugadores también se borra
mask = np.maximum(txt, pl)
# inpaint a 1/4 y vuelta
s = 4
small = cv2.resize(a, (W // s, H // s), interpolation=cv2.INTER_AREA)
msmall = cv2.resize(mask, (W // s, H // s), interpolation=cv2.INTER_NEAREST)
inp = cv2.inpaint(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), msmall, 9, cv2.INPAINT_TELEA)
inp = cv2.cvtColor(inp, cv2.COLOR_BGR2RGB)
inp = cv2.GaussianBlur(cv2.resize(inp, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 14)
fm = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 6)[..., None]
# el hueco de los jugadores se oscurece hacia azul noche para que no se vea una mancha
night = np.array([14, 20, 38], np.float32)
pf = cv2.GaussianBlur(pl.astype(np.float32) / 255, (0, 0), 40)[..., None]
inp = inp * (1 - 0.6 * pf) + night * 0.6 * pf
plate = (a * (1 - fm) + inp * fm).astype(np.uint8)
Image.fromarray(plate).save(f'{OUT}/bg.jpg', quality=88)

# ---- escudos y logo LPF ----
for name, box in (('logo-lpf', (565, 195, 712, 395)), ('crest-boca', (560, 1995, 770, 2245)),
                  ('crest-gimnasia', (790, 1985, 985, 2245))):
    c = remove(im.crop(box), session=sess)
    c = c.crop(c.getbbox())
    c.save(f'{OUT}/{name}.png', optimize=True)
    print(name, box, c.size)
