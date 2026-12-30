"""Pack the composed pictures for the client: pack.py <masks.npz> <built dir> <client/assets/battlefield>

Phones get ASTC blocks with a full mip chain (.blocks); other machines a plain
4096 px picture (.webp). The mask holds the water and the distance to its bank.
"""
import os
import struct
import subprocess
import sys
import tempfile
import cv2
import numpy as np
from scipy import ndimage as nd

masks, built, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
for name, source, side in (("ground", "plate", 8), ("raised", "board", 6)):
    im = cv2.imread(f"{built}/{source}.png")
    size = im.shape[0] // side * side  # the GPU wants whole blocks
    level, blob = cv2.resize(im, (size, size), interpolation=cv2.INTER_LANCZOS4), b""
    cv2.imwrite(f"{out}/{name}.webp", cv2.resize(im, (4096, 4096), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88])
    levels = 0
    with tempfile.TemporaryDirectory() as tmp:
        while True:
            cv2.imwrite(f"{tmp}/a.png", level, [cv2.IMWRITE_PNG_COMPRESSION, 1])
            subprocess.run(["astcenc", "-cs", f"{tmp}/a.png", f"{tmp}/a.astc", f"{side}x{side}", "-medium" if size > level.shape[0] else "-fast", "-silent"], check=True)
            blob += open(f"{tmp}/a.astc", "rb").read()[16:]
            levels += 1
            if level.shape[0] == 1:
                break
            level = cv2.resize(level, (max(level.shape[0] // 2, 1),) * 2, interpolation=cv2.INTER_AREA)
    open(f"{out}/{name}.blocks", "wb").write(struct.pack("<4sIII", b"GEBK", side, size, levels) + blob)
    print(name, levels, "levels", len(blob) >> 20, "MB", flush=True)
water = np.load(masks)["water"].astype(np.uint8)
water = cv2.morphologyEx(water, cv2.MORPH_CLOSE, cv2.getStructuringElement(2, (31, 31)))
metre = water.shape[0] / (2 * 966 / 8.94)
bank = np.clip(nd.distance_transform_edt(water) / metre / 8.0, 0, 1)
soft = cv2.GaussianBlur(water.astype(np.float32), (0, 0), 2.5)
small = lambda a: (cv2.resize(a.astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)
cv2.imwrite(f"{out}/mask.png", np.dstack([small(soft) * 0, small(bank), small(soft)]))
