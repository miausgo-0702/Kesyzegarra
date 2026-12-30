"""Cut the drawn masses out of the painting: masks.py <painting> <out.npz> [debug.jpg]"""
import sys
import cv2
import numpy as np
import layout as L

W = 4096
K = W / L.VIEW


def items():
    """Every mass on the board: (name, kind, height, half width, polylines)."""
    out = []
    for name, kind, height, half, lines in L.HALF:
        out.append((name, kind, height, half, [np.array(l, float) for l in lines]))
        out.append((name + "-turned", kind, height, half, [L.turn(l) for l in lines]))
    return out


def posts():
    for kind, rows in L.POSTS.items():
        for i, (x, y, r) in enumerate(rows):
            yield f"{kind}-post-{i}", kind, (x, y), r
            tx, ty = L.turn((x, y))
            yield f"{kind}-post-{i}-turned", kind, (tx, ty), r


def draw(lines, half, grow=0.0):
    m = np.zeros((W, W), np.uint8)
    for l in lines:
        cv2.polylines(m, [np.round(np.asarray(l) * K).astype(np.int32)], False, 255, max(1, int(2 * (half + grow) * K)), cv2.LINE_AA)
    return m > 127


def main():
    im = cv2.resize(cv2.imread(sys.argv[1]), (W, W), interpolation=cv2.INTER_AREA)
    label = np.zeros((W, W), np.uint8)
    small = cv2.bilateralFilter(im, 7, 24, 5)
    names = []
    # Fort walls are straight masonry and are built from the plan instead.
    todo = [i for i in items() if i[1] in ("rock", "bush", "wall") and not i[0].startswith("rampart")]
    whole = {i[0]: draw(i[4], i[3]) for i in todo}
    for index, (name, kind, height, half, lines) in enumerate(todo, 1):
        grow = 5 if kind == "wall" else 15
        reach = draw(lines, half, grow)
        sure = draw(lines, half * (0.45 if kind != "wall" else 0.35))
        ys, xs = np.where(reach)
        y0, y1, x0, x1 = max(ys.min() - 30, 0), min(ys.max() + 30, W), max(xs.min() - 30, 0), min(xs.max() + 30, W)
        box = (slice(y0, y1), slice(x0, x1))
        gc = np.full((y1 - y0, x1 - x0), cv2.GC_BGD, np.uint8)
        gc[reach[box]] = cv2.GC_PR_BGD
        gc[whole[name][box]] = cv2.GC_PR_FGD
        for other in todo:
            if other[0] != name:
                gc[whole[other[0]][box] & ~whole[name][box]] = cv2.GC_BGD
        for x, y, r in L.GRASS:
            for c in (np.array((x, y), float), L.turn((x, y))):
                yy, xx = np.mgrid[y0:y1, x0:x1]
                gc[(np.hypot(xx - c[0] * K, yy - c[1] * K) < r * K) & ~sure[box]] = cv2.GC_BGD
        gc[sure[box]] = cv2.GC_FGD
        b, f = np.zeros((1, 65)), np.zeros((1, 65))
        cv2.grabCut(small[box], gc, None, b, f, 4, cv2.GC_INIT_WITH_MASK)
        m = ((gc == 1) | (gc == 3)).astype(np.uint8)
        e = cv2.getStructuringElement(2, (9, 9))
        m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, e), cv2.MORPH_OPEN, e)
        # Keep what touches the traced line, without holes.
        n, comp = cv2.connectedComponents(m)
        keep = np.unique(comp[sure[box] & (m > 0)])
        m = np.isin(comp, keep[keep > 0]).astype(np.uint8)
        c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(m, c, -1, 1, -1)
        part = label[box]
        part[(m > 0) & (part == 0)] = index
        names.append(name)
        print(name, int(m.sum() / whole[name].sum() * 100), "%", flush=True)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    river = draw([np.array(r, float) for r in L.RIVER], 62) | draw([L.turn(r) for r in L.RIVER], 62)
    for x, y in L.PITS:
        river |= draw([[(x, y), (x, y + .5)]], 90)
    water = (river & (hsv[..., 0] > 86) & (hsv[..., 0] < 118) & (hsv[..., 1] > 60)).astype(np.uint8)
    e = cv2.getStructuringElement(2, (25, 25))
    water = cv2.morphologyEx(cv2.morphologyEx(water, cv2.MORPH_CLOSE, e), cv2.MORPH_OPEN, e)
    water[label > 0] = 0
    np.savez_compressed(sys.argv[2], label=label, names=names, water=water)
    if len(sys.argv) > 3:
        d = im.copy()
        d[water > 0] = d[water > 0] // 2 + (120, 60, 0)
        for i in range(1, len(names) + 1):
            c, _ = cv2.findContours((label == i).astype(np.uint8), 0, 1)
            cv2.drawContours(d, c, -1, (0, 0, 255) if i % 2 else (0, 255, 255), 3)
        cv2.imwrite(sys.argv[3], d)


if __name__ == "__main__":
    main()
