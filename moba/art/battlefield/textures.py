"""Compose the board textures: textures.py <painting upscaled 8192> <plate.npz> <out dir>

plate: the ground with every raised mass and building taken away.
board: the untouched painting where raised geometry shows it, black elsewhere.
"""
import sys
import cv2
import numpy as np

big = cv2.imread(sys.argv[1])
W = big.shape[0]
d = np.load(sys.argv[2])
out = sys.argv[3]
plate = np.empty_like(big)
board = np.empty_like(big)
s = W // d["a"].shape[0]
STRIP = 512
gy, gx = 1420 * W // 8192, 1866 * W // 8192  # open meadow
grain = big[gy:gy + 128, gx:gx + 128].astype(np.float32)
grain -= cv2.GaussianBlur(grain, (0, 0), 14)
grain = np.tile(np.block([[[grain], [grain[:, ::-1]]], [[grain[::-1]], [grain[::-1, ::-1]]]]), (STRIP // 256, W // 256, 1))
up = lambda a, r: cv2.resize(a[r.start // s:r.stop // s], (W, STRIP), interpolation=cv2.INTER_LINEAR)
near = lambda a, r: np.repeat(np.repeat(a[r.start // s:r.stop // s], s, 0), s, 1)
cover = cv2.dilate(d["cover"], cv2.getStructuringElement(2, (17, 17)))
clone_any = d["clone"] > 0
cover |= cv2.dilate(clone_any.astype(np.uint8), np.ones((9, 9), np.uint8))
# Drawn wall courses and hearts are sampled by the turned masonry everywhere.
for y in range(0, W, STRIP):
    r = slice(y, y + STRIP)
    base = big[r].astype(np.float32)
    a = up(d["a"], r)[..., None] / 255.0
    mixed = base * (1 - a) + (up(d["fill"], r).astype(np.float32) + grain * 0.8) * a
    c = up(d["clone"], r) / 255.0
    if c.max() > 0:
        src = near(d["source"], r).astype(np.int64) * s
        yy, xx = np.where(c > 0)
        sy, sx = np.clip(yy + y + src[yy, xx, 1], 0, W - 1), np.clip(xx + src[yy, xx, 0], 0, W - 1)
        w = c[yy, xx][:, None]
        mixed[yy, xx] = mixed[yy, xx] * (1 - w) + big[sy, sx] * w
    plate[r] = np.clip(mixed, 0, 255)
    keep = near(cover, r)[..., None] > 0
    board[r] = np.where(keep, big[r], 0)
cv2.imwrite(f"{out}/plate.png", plate, [cv2.IMWRITE_PNG_COMPRESSION, 1])
cv2.imwrite(f"{out}/board.png", board, [cv2.IMWRITE_PNG_COMPRESSION, 1])
