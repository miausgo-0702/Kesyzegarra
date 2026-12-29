"""System Python: normalise the two bakes into client/assets/graphics/<map>_bake.png."""
import sys, numpy as np
from PIL import Image
src, which, dst = sys.argv[1:4]
R = lambda n: np.array(Image.open(f"{src}/{which}_{n}.png")).astype(float)/65535
sun, sky = R("sun"), R("sky"); void = sun+np.where(sky >= .999, 0, 1) == 0
sun = np.clip(sun/np.median(sun[sun > .3]), 0, 1); sky = np.clip(sky/np.percentile(sky[~void], 93), 0, 1); sun[void] = 1; sky[void] = 1
Image.fromarray(np.uint8(np.stack([sun, sky, np.zeros_like(sun)], -1)*255+.5)).save(dst, optimize=True); print(dst)
