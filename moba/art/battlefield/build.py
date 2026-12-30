"""Build the battlefield: build.py <painting> <masks.npz> <out dir>

Writes rock.glb and groves.glb (every raised mass), structures/*.glb, collision.json and
plate.npz (how to paint the ground clean, read by textures.py).
"""
import json
import os
import sys
import cv2
import numpy as np
from scipy import ndimage as nd

import layout as L
import masks as M
import relief as R
from glb import write_glb

CELL = 29.0
GLOW = {"green": (328, 1603), "blue": (1604, 330)}  # the drawn hearts of both fortresses
# Straight runs of drawn fortress wall that dress round masonry: x, y, length, height.
COURSE = {"green": (330, 1748, 130, 19), "blue": (1465, 166, 120, 24)}


def loft(mesh, side, centre, rings, n=16, twist=0.0, glow=0.0, facet=False):
    """Turned masonry: rings of (height, radius), wrapped in drawn wall courses."""
    x0, z0 = centre
    u0, v0, length, tall = COURSE[side]
    a = np.arange(n + 1) * 2 * np.pi / n + twist
    p, uv, f = [], [], []
    along = 0.0
    for r in range(len(rings) - 1):
        (h0, r0), (h1, r1) = rings[r], rings[r + 1]
        span = np.hypot(h1 - h0, r1 - r0) * L.PX_PER_M
        base = len(p) * (n + 1)
        for h, rad, v in ((h0, r0, min(span, tall)), (h1, r1, 0.0)):
            p.append(np.stack([x0 + rad * np.cos(a), np.full(n + 1, h), z0 + rad * np.sin(a)], 1))
            wrap = np.abs((a / np.pi) % 2 - 1) * max(rad, 0.3) * np.pi * L.PX_PER_M
            uv.append(np.stack([u0 + (along + wrap) % length, np.full(n + 1, v0 + v)], 1))
        along += 17
        for i in range(n):
            q = [base + i, base + i + 1, base + n + 2 + i, base + n + 1 + i]
            f += [(q[2], q[1], q[0]), (q[3], q[2], q[0])]
    p, uv, f = np.concatenate(p), np.concatenate(uv), np.array(f)
    if glow:
        uv = np.zeros_like(uv) + GLOW[side] + np.stack([np.cos(np.arange(len(uv))), np.sin(np.arange(len(uv)))], 1) * 5
    c = p[f].mean(1)
    n_ = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    mid = np.array([x0, 0.5 * (rings[0][0] + rings[-1][0]), z0])
    flip = ((c - mid) * n_).sum(1) < 0
    f[flip] = f[flip][:, ::-1]
    mesh.add(p, uv, f, 0.0, glow)


def flame(mesh, side, at, size):
    x, y, z = at
    rings = [(y + size * h, size * r) for h, r in ((0, .16), (.12, .30), (.32, .36), (.55, .27), (.8, .13), (1.1, .01))]
    loft(mesh, side, (x, z), rings, 9, glow=1.0)


def crystal(mesh, side, at, size):
    x, y, z = at
    loft(mesh, side, (x, z), [(y - size, .01), (y, size * .62), (y + size * 1.25, .01)], 6, glow=0.55)


def building(shape, side, centre, light):
    """One drawn structure around its own origin."""
    radius, height, _ = L.SHAPES[shape]
    label = np.zeros((M.W, M.W), np.uint8)
    c = centre * M.K
    if shape in ("bastion", "sentinel"):
        r, k = radius, radius * 0.62
        plan = [(-r, -k), (-k, -r), (k, -r), (r, -k), (r, k), (k, r), (-k, r), (-r, k)]
        cv2.fillPoly(label, [np.round((np.array(plan) + centre) * M.K).astype(np.int32)], 1)
    else:
        cv2.circle(label, tuple(np.round(c).astype(int)), int(radius * M.K), 1, -1)
    mesh = R.Mesh()
    R.relief(mesh, label, 1, height, "rock", light, step=0.4)
    x, z = L.world(centre)
    if shape == "pillar":
        # The drawn columns: a drum shaft, a horned capital, a bowl of fire.
        loft(mesh, side, (x, z), [(0.5, 1.02), (0.95, .98), (1.0, .70), (2.3, .60), (2.32, .68), (2.5, .68), (2.52, .59), (3.7, .56), (3.75, .74), (4.05, 1.0), (4.35, 1.08), (4.4, .80), (4.15, .02)], 14)
        for i in range(4):
            a = np.pi / 4 + i * np.pi / 2
            d = np.array([np.cos(a), np.sin(a)])
            q = [np.array([x, z]) + d * r for r in (0.85, 1.25, 1.5, 1.32)]
            for (a0, h0, w0), (a1, h1, w1) in zip([(q[0], 4.0, .30), (q[1], 4.45, .24), (q[2], 5.0, .16)], [(q[1], 4.45, .24), (q[2], 5.0, .16), (q[3], 5.6, .03)]):
                limb(mesh, side, (a0[0], h0, a0[1]), (a1[0], h1, a1[1]), w0, w1)
        flame(mesh, side, (x, 4.25, z), 1.75)
    elif shape == "hearth":
        x -= L.LEAN * height
        loft(mesh, side, (x, z), [(height - .3, 1.5), (height + .45, 1.38), (height + .5, 1.05), (height + .1, .02)], 14)
        flame(mesh, side, (x, height + .2, z), 3.0)
    elif shape in ("bastion", "sentinel"):
        x -= L.LEAN * height
        for i in range(4):
            a = np.pi / 4 + i * np.pi / 2
            d = np.array([np.cos(a), np.sin(a)])
            b, t = np.array([x, z]) + d * 1.75, np.array([x, z]) + d * 1.15
            limb(mesh, side, (b[0], height - .25, b[1]), (t[0], height + 1.15, t[1]), .42, .2)
        crystal(mesh, side, (x, height + 1.35, z), 0.95)
    elif shape == "nexus":
        x -= L.LEAN * height
        for i in range(4):
            a = i * np.pi / 2
            d = np.array([np.cos(a), np.sin(a)])
            b, t = np.array([x, z]) + d * 5.0, np.array([x, z]) + d * 2.5
            limb(mesh, side, (b[0], height - .3, b[1]), (t[0], height + 2.6, t[1]), .75, .3)
        crystal(mesh, side, (x, height + 2.5, z), 1.9)
    return mesh


def limb(mesh, side, a, b, ra, rb):
    """Square tapering stone horn between two points."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    s = np.cross(d, [0, 1, 0.01])
    s /= np.linalg.norm(s)
    t = np.cross(d, s)
    ring = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    u0, v0, _, tall = COURSE[side]
    for i in range(4):
        (p0, q0), (p1, q1) = ring[i], ring[(i + 1) % 4]
        quad = np.array([a + ra * .7 * (s * p0 + t * q0), a + ra * .7 * (s * p1 + t * q1), b + rb * .7 * (s * p1 + t * q1), b + rb * .7 * (s * p0 + t * q0)])
        out = quad.mean(0) - (a + b) / 2
        f = [(0, 1, 2), (0, 2, 3)]
        if np.dot(np.cross(quad[1] - quad[0], quad[2] - quad[0]), out) < 0:
            f = [(2, 1, 0), (3, 2, 0)]
        w = min(2 * ra * L.PX_PER_M, 18)
        x0 = u0 + 9 + i * 21
        mesh.add(quad, [(x0, v0 + tall), (x0 + w, v0 + tall), (x0 + w, v0 + 1), (x0, v0 + 1)], f)
SCALE = 0.8  # shared::map::WORLD_SCALE


def hull(points, limit=14):
    h = cv2.convexHull(points.astype(np.float32))[:, 0]
    eps = 0.02
    while len(h) > limit:
        h = cv2.approxPolyDP(h[:, None].astype(np.float32), eps, True)[:, 0]
        eps *= 1.4
    return cv2.convexHull(h.astype(np.float32))[:, 0].astype(float)


def footprints(foot, lines, height):
    """Convex pieces, one per traced stretch, that cover a ground footprint."""
    ys, xs = np.where(foot > 0)
    q = np.stack([xs, ys], 1) / M.K
    stretches = []
    for l in lines:
        l = np.asarray(l, float) + (0, L.LEAN * height * 0.45 * L.PX_PER_M)
        for a, b in zip(l[:-1], l[1:]):
            n = max(1, round(np.linalg.norm(b - a) / 24))
            stretches += [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n) for i in range(n)]
    dist = []
    for a, b in stretches:
        d = b - a
        t = np.clip(((q - a) @ d) / max(d @ d, 1e-6), 0, 1)
        dist.append(np.linalg.norm(q - a - t[:, None] * d, axis=1))
    near = np.argmin(dist, 0)
    out = []
    for i in range(len(stretches)):
        p = q[near == i]
        if len(p) > 40:
            out.append(hull(p))
    return out


def main():
    painting, cuts, out = sys.argv[1:4]
    im = cv2.resize(cv2.imread(painting), (M.W, M.W), interpolation=cv2.INTER_CUBIC)
    light = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    data = np.load(cuts)
    label, names = data["label"], list(data["names"])
    mesh, groves, solids, cover = R.Mesh(), R.Mesh(), [], (label > 0).astype(np.uint8)
    for name, kind, height, half, lines in M.items():
        if kind in ("rock", "bush"):
            foot = R.relief(groves if kind == "bush" else mesh, label, names.index(name) + 1, height, kind, light)
            solids += [(f"{name}/{i}", kind, p) for i, p in enumerate(footprints(foot, lines, height))]
            continue
        i = 0
        for line in lines:
            for quad in R.ribbon(line, half):
                g = R.prism(mesh, quad, height)
                solids.append((f"{name}/{i}", "wall", g / M.K))
                i += 1
                for q in (quad, quad + (0, L.LEAN * height * L.PX_PER_M)):
                    cv2.fillConvexPoly(cover, cv2.convexHull(np.round(np.vstack([quad, q]) * M.K).astype(np.int32)), 1)
    height_of = {"wall": 1.4, "fort": 1.95}
    for name, kind, (x, y), r in M.posts():
        h = height_of[kind]
        diagonal = kind == "wall" and not (abs(x - 190) < 3 or abs(y - 190) < 6 or r <= 12 or abs(L.turn((x, y))[0] - 190) < 3 or abs(L.turn((x, y))[1] - 190) < 6)
        turret = r == 23
        n = 8 if turret else 4
        a = np.arange(n) * 2 * np.pi / n + (np.pi / 8 if turret else 0 if diagonal else np.pi / 4)
        tilt = {(439, 1274): .25, (536, 1319): .4, (610, 1391): .5, (656, 1490): .2}
        for k, t in tilt.items():
            if np.hypot(*(np.array(k) - (x, y))) < 1 or np.hypot(*(L.turn(k) - (x, y))) < 1:
                a = a + t
        plan = np.stack([x + r * 1.33 * np.cos(a) * (0.82 if turret else 1), y + r * 1.33 * np.sin(a) * (0.82 if turret else 1)], 1)
        g = R.prism(mesh, plan, h)
        solids.append((name, "wall", g / M.K))
        cv2.fillConvexPoly(cover, cv2.convexHull(np.round(np.vstack([plan, plan + (0, L.LEAN * h * L.PX_PER_M)]) * M.K).astype(np.int32)), 1)
    for name, line, half in L.BARRIERS:
        for suffix, l in (("", np.array(line, float)), ("-turned", L.turn(line))):
            solids += [(f"{name}{suffix}/{i}", "wall", q) for i, q in enumerate(R.ribbon(l, half))]
    for side, turned in (("green", False), ("blue", True)):
        for spot, y, size in [(L.FOUNTAIN, 0.6, 2.4), ((283, 192), 1.5, 1.5), ((193, 283), 1.5, 1.5)]:
            x, z = L.world(L.turn(spot) if turned else np.array(spot, float))
            flame(mesh, side, (x - L.LEAN * y, y, z), size)
        for spot in L.PADS:
            x, z = L.world(L.turn(spot) if turned else np.array(spot, float))
            loft(mesh, side, (x, z), [(0.0, 1.05), (0.16, 1.0), (0.2, .02)], 14, glow=0.35)
    for i, c in enumerate(L.SENTINELS):
        for suffix, c in (("", np.array(c, float)), ("-turned", L.turn(c))):
            mesh.absorb(building("sentinel", "blue" if suffix else "green", c, light))
            a = np.arange(8) * np.pi / 4 + np.pi / 8
            solids.append((f"sentinel-{i}{suffix}", "wall", c + (0, 6) + 21 * np.stack([np.cos(a), np.sin(a)], 1)))
    # Collision follows what each side shows. The drawn halves lean the same way,
    # so their footprints differ by up to a stride where the plan is identical.
    solid = []
    for name, kind, p in solids:
        w = L.world(hull(np.asarray(p, float)))
        edge = 86.84 - 1e-3
        w = cv2.convexHull(np.clip(w, -edge, edge).astype(np.float32))[:, 0].astype(float)
        if len(w) >= 3 and cv2.contourArea(w.astype(np.float32)) >= 0.05:
            solid.append(dict(id=name, kind=kind, vertices=np.round(w / SCALE, 4).tolist(), source="art/battlefield"))
    json.dump(dict(format_version=1, bounds=dict(min=[-108.55] * 2, max=[108.55] * 2), obstacles=solid), open(f"{out}/collision.json", "w"), indent=1)

    clear = []
    os.makedirs(f"{out}/structures", exist_ok=True)
    for key, shape, side, centre in L.structures():
        q, uv, n, f, sway = building(shape, side, centre, light).arrays()
        x, z = L.world(centre)
        q = q - (x, 0, z)
        parts = [(key, q, n, uv, sway, f)]
        write_glb(f"{out}/structures/{key}.glb", parts)
        clear.append((centre, L.SHAPES[shape][2]))
    clear += [(c, 34) for s in L.SENTINELS for c in (np.array(s, float), L.turn(s))]

    for scene, body in (("rock", mesh), ("groves", groves)):
        p, uv, n, f, sway = body.arrays()
        centre = p[f].mean(1)[:, [0, 2]]
        cell = np.floor((centre + 87) / CELL).astype(int)
        parts = []
        for key in np.unique(cell, axis=0):
            ff = f[(cell == key).all(1)]
            used, inv = np.unique(ff, return_inverse=True)
            parts.append((f"{scene}-{key[0]}-{key[1]}", p[used], n[used], uv[used], sway[used], inv.reshape(-1, 3)))
        write_glb(f"{out}/{scene}.glb", parts)
        print(scene, len(p), "vertices", len(f), "triangles", len(parts), "chunks")
    print(len(solid), "solids")

    # Clean ground under the masses, filled from its surroundings.
    if len(sys.argv) > 4: return
    cover = cv2.dilate(cover, cv2.getStructuringElement(2, (11, 11)))
    small = cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_AREA)
    hole = cv2.resize(cover, (1024, 1024), interpolation=cv2.INTER_AREA)
    fill = cv2.inpaint(small, cv2.dilate(hole, np.ones((3, 3), np.uint8)), 6, cv2.INPAINT_TELEA)
    fill = cv2.GaussianBlur(cv2.resize(fill, (M.W, M.W), interpolation=cv2.INTER_CUBIC), (0, 0), 5).astype(np.float32)
    a = cv2.GaussianBlur(cover * 1.0, (0, 0), 2.5)
    a = np.where(cover > 0, np.clip(a * 2 - 0.9, 0, 1), 0)
    # Where a building can fall, or a drawn beam lies, clone clean paving.
    source = np.zeros((M.W, M.W, 2), np.float32)
    clone = np.zeros((M.W, M.W), np.float32)
    busy = np.zeros((M.W, M.W), np.uint8)
    for c, r in clear:
        cv2.circle(busy, tuple(np.round(c * M.K).astype(int)), int((r + 4) * M.K), 1, -1)
    for spot in L.PADS:
        for c in (np.array(spot, float), L.turn(spot)):
            cv2.circle(busy, tuple(np.round(c * M.K).astype(int)), int(32 * M.K), 1, -1)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    busy |= cv2.dilate(((hsv[..., 1] > 115) & (hsv[..., 2] > 165)).astype(np.uint8), np.ones((9, 9), np.uint8))
    busy |= cover
    yy, xx = np.mgrid[0:M.W, 0:M.W]
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    for c, r in clear:
        d = np.hypot(xx - c[0] * M.K, yy - c[1] * M.K) / M.K
        disc, rim = d < r, (d > r) & (d < r + 7)
        want = lab[rim].mean(0)
        best = (1e9, 0, 0)
        for far in np.arange(1.9, 4.2, 0.35) * r:
            for t in np.arange(24) * np.pi / 12:
                ox, oy = int(far * np.cos(t) * M.K), int(far * np.sin(t) * M.K)
                y, x = np.where(disc)
                y, x = y[::23] + oy, x[::23] + ox
                if x.min() < 0 or y.min() < 0 or x.max() >= M.W or y.max() >= M.W:
                    continue
                part = lab[y, x]
                score = busy[y, x].mean() * 220 + np.linalg.norm(part.mean(0) - want) + part.std(0).sum() * 0.9 + far * 0.04
                if score < best[0]:
                    best = (score, ox, oy)
        soft = np.clip((r - d) / 5, 0, 1)
        use = soft > clone
        source[use] = best[1:]
        clone = np.maximum(clone, soft)
    for y0, y1, shift in ((1296, 1372, (0, 137)), (1366, 1535, (36, 0))):
        beam = np.zeros((M.W, M.W), np.uint8)
        cv2.rectangle(beam, tuple(np.round(np.array((305, y0)) * M.K).astype(int)), tuple(np.round(np.array((339, y1)) * M.K).astype(int)), 1, -1)
        soft = np.clip(cv2.distanceTransform(beam, 2, 5) / (5 * M.K), 0, 1)
        use = soft > clone
        source[use] = np.array(shift) * M.K
        clone = np.maximum(clone, soft)
    np.savez_compressed(f"{out}/plate.npz", fill=fill.astype(np.uint8), a=(a * 255).astype(np.uint8), clone=(clone * 255).astype(np.uint8), source=source.astype(np.int16), cover=cover)


if __name__ == "__main__":
    main()
