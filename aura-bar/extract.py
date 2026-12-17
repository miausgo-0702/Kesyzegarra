# Separa el flyer en capas PNG con transparencia (tinta sobre papel crema)
import sys
from PIL import Image
import numpy as np
SRC = sys.argv[1]
src = Image.open(SRC).convert('RGB')
BG = np.array([248, 244, 233], float)
BGL = BG @ [0.3, 0.59, 0.11]

def layer(box, name, blank=None):
    x0, y0, x1, y1 = box
    a = np.array(src.crop(box)).astype(float)
    H, W, _ = a.shape
    yy, xx = np.mgrid[0:H, 0:W]
    X, Y = xx + x0, yy + y0
    if blank is not None:
        a[blank(X, Y)] = BG
    lum = a @ [0.3, 0.59, 0.11]
    alpha = np.clip((BGL - lum) / (BGL - 70), 0, 1)
    # ignora la textura del papel; conserva tonos claros (hojas, sombra durazno)
    chroma = np.abs(a - BG).max(-1)
    alpha = np.maximum(alpha, np.clip((chroma - 12) / 90, 0, 1) * 0.9)
    alpha = np.clip((alpha - 0.07) / 0.93, 0, 1)
    A = np.maximum(alpha[..., None], 1e-3)
    rgb = np.clip((a - BG * (1 - A)) / A, 0, 255)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(f'assets/{name}.png', optimize=True)
    print(name, box)

layer((0, 0, 480, 575), 'hojas_sup', lambda X, Y: (X > 405) & (Y > 340))
layer((950, 2030, 1449, 2576), 'hojas_inf', lambda X, Y: (X < 1235) & (Y < 2395))
layer((470, 140, 1000, 356), 'logo')
layer((400, 360, 1050, 428), 'lema')
layer((290, 515, 1170, 700), 'copeo')
CAP = lambda X, Y: (X >= 783) & (X <= 952) & (Y >= 915)
layer((170, 700, 1285, 962), 'autor', CAP)
layer((120, 915, 1300, 2015), 'ilustracion',
      lambda X, Y: (Y < 962) & ~((X >= 783) & (X <= 952)) & ~((X >= 498) & (X <= 552) & (Y >= 947)))
layer((520, 2030, 930, 2068), 'linea_sup')
layer((320, 2080, 1125, 2160), 'texto1')
layer((225, 2165, 1232, 2252), 'texto2')
layer((255, 2258, 1200, 2360), 'texto3')
layer((520, 2368, 930, 2405), 'linea_inf')
