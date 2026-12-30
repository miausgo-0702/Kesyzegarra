"""Raise the drawn masses into relief that repeats the painting from the camera.

The painting shows the board from above with every upright face leaning towards
the viewer, as the game camera sees it. A drawn point can therefore stand at
any height, as long as it slides back along the ground by LEAN times that
height: it still lands on its own pixel. Masks give the silhouettes, a height
profile gives the volume, and the painting itself is the texture.
"""
import cv2
import numpy as np
import triangle
from scipy import ndimage as nd

import layout as L
import masks as M

K = M.K
PXM = L.PX_PER_M * K  # mask pixels per metre


class Mesh:
    def __init__(self):
        self.p, self.uv, self.n, self.f, self.sway = [], [], [], [], []  # sway holds (wind, glow)
        self.count = 0

    def add(self, p, uv, f, sway=0.0, glow=0.0):
        p = np.asarray(p, float)
        f = np.asarray(f, int)
        n = np.zeros_like(p)
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        for i in range(3):
            np.add.at(n, f[:, i], c)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        self.p.append(p)
        self.uv.append(np.asarray(uv, float) / L.VIEW)
        self.n.append(n)
        self.f.append(f + self.count)
        self.sway.append(np.stack([np.broadcast_to(np.asarray(v, float), (len(p),)) for v in (sway, glow)], 1))
        self.count += len(p)

    def absorb(self, other):
        p, uv, n, f, sway = other.arrays()
        self.p.append(p), self.uv.append(uv), self.n.append(n), self.sway.append(sway)
        self.f.append(f + self.count)
        self.count += len(p)

    def arrays(self):
        return [np.concatenate(a) for a in (self.p, self.uv, self.n, self.f, self.sway)]


def heights(mask, height, kind, light):
    """Height in metres for every drawn pixel of one mass."""
    h, w = mask.shape
    rows = np.arange(h)[:, None] * np.ones((1, w), int)
    out = ~mask
    below = np.where(out, rows, h)
    below = np.minimum.accumulate(below[::-1], 0)[::-1]
    above = np.where(out, rows, -1)
    above = np.maximum.accumulate(above, 0)
    d = (below - rows) / PXM
    run = (below - above - 1) / PXM
    run = nd.gaussian_filter1d(np.where(mask, run, 0), 0.35 * PXM, axis=1) / np.maximum(nd.gaussian_filter1d(mask * 1.0, 0.35 * PXM, axis=1), 1e-6)
    top = np.minimum(height, run * 0.60 / L.LEAN)
    face = np.clip(d / np.maximum(L.LEAN * top * 1.12, 1e-3), 0, 1)
    face = np.where(kind == "bush", np.sin(face * np.pi / 2) ** 0.9, np.minimum(face * 1.08, 1))
    edge = np.clip(nd.distance_transform_edt(mask) / PXM / (0.9 if kind == "bush" else 0.45), 0, 1)
    crown = 0.6 + 0.4 * np.sqrt(np.clip(1 - (1 - edge) ** 2, 0, 1))
    lump = nd.gaussian_filter(light, 0.32 * PXM) - nd.gaussian_filter(light, 1.3 * PXM)
    y = top * face * crown + np.clip(lump * (3.2 if kind == "bush" else 1.4), -0.4, 0.45) * face * (edge > 0)
    y = np.where(mask, np.maximum(y, 0), 0)
    s = 0.10 * PXM
    y = nd.gaussian_filter(y, s) / np.maximum(nd.gaussian_filter(mask * 1.0, s), 1e-6)
    return y * np.clip(d / 0.12, 0, 1) * mask


def relief(mesh, label, index, height, kind, light, step=0.5):
    """Triangulate one silhouette. Returns its ground footprint polygon mask."""
    ys, xs = np.where(label == index)
    pad = int(1.6 * PXM)
    y0, x0 = max(ys.min() - pad, 0), max(xs.min() - pad, 0)
    box = (slice(y0, ys.max() + pad), slice(x0, xs.max() + pad))
    mask = label[box] == index
    y = heights(mask, height, kind, light[box])
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    foot = np.zeros((M.W, M.W), np.uint8)
    for c in contours:
        c = c[:, 0].astype(float)
        if len(c) < 60:
            continue
        c = np.stack([nd.gaussian_filter1d(c[:, i], 2.0, mode="wrap") for i in (0, 1)], 1)
        ring = cv2.approxPolyDP(c.astype(np.float32)[:, None], 0.055 * PXM, True)[:, 0].astype(float)
        pts = []
        for a, b in zip(ring, np.roll(ring, -1, 0)):
            n = max(1, int(np.ceil(np.linalg.norm(b - a) / (step * PXM))))
            pts += [a + (b - a) * i / n for i in range(n)]
        ring = np.array(pts)
        g = np.arange(0, max(mask.shape) + 1, step * PXM)
        gx, gy = np.meshgrid(g, g)
        gx = gx + (np.arange(len(g))[:, None] % 2) * step * PXM / 2
        q = np.stack([gx.ravel(), gy.ravel()], 1)
        q = q[(q[:, 0] < mask.shape[1] - 1) & (q[:, 1] < mask.shape[0] - 1)]
        dist = nd.distance_transform_edt(mask)
        q = q[dist[q[:, 1].astype(int), q[:, 0].astype(int)] > 0.28 * step * PXM]
        n = len(ring)
        t = triangle.triangulate(dict(vertices=np.vstack([ring, q]), segments=np.stack([np.arange(n), (np.arange(n) + 1) % n], 1)), "pQ")
        v, f = t["vertices"], t["triangles"]
        # The rim samples just inside the outline, where the profile has begun.
        s = v.copy()
        s[:n] += 0.0
        inner = nd.distance_transform_edt(~(dist > 0.10 * PXM), return_distances=False, return_indices=True)
        iv, iu = np.clip(s[:n, 1].round().astype(int), 0, mask.shape[0] - 1), np.clip(s[:n, 0].round().astype(int), 0, mask.shape[1] - 1)
        ny, nx = inner[0][iv, iu], inner[1][iv, iu]
        yy = nd.map_coordinates(y, [s[:, 1], s[:, 0]], order=1)
        lower = ny < s[:n, 1] - 0.05 * PXM  # drawn bottom edges stand on the ground
        yy[:n] = np.where(lower, 0.0, y[ny, nx])
        px = (v + (x0, y0)) / K
        ground = L.world(px)
        p = np.stack([ground[:, 0] - L.LEAN * yy, yy, ground[:, 1]], 1)
        inside = (np.stack([nx, ny], 1) + (x0, y0)) / K
        uv = px.copy()
        uv[:n] = px[:n] * 0.45 + inside * 0.55
        # World axes (+X up the drawing, +Z right).
        a, b, cc = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
        # Steep faces may overhang a little; what counts is facing the painter.
        flip = np.cross(b - a, cc - a) @ np.array([-L.LEAN, 1.0, 0.0]) < 0
        f[flip] = f[flip][:, ::-1]
        sway = np.clip(yy / 3, 0, 1) if kind == "bush" else 0.0
        mesh.add(p, uv, f, sway)
        # A skirt closes the sides and back down to the ground.
        i = np.arange(n)
        j = (i + 1) % n
        use = (yy[i] > 0.02) | (yy[j] > 0.02)
        low = p[:n].copy()
        low[:, 1] = 0
        sp = np.vstack([p[:n], low])
        suv = np.vstack([uv[:n], px[:n] * -0.2 + inside * 1.2])
        q1 = np.stack([i, j, j + n], 1)[use]
        q2 = np.stack([i, j + n, i + n], 1)[use]
        sf = np.vstack([q1, q2])
        mid = p[:, [0, 2]].mean(0)
        area = np.sum(p[:n, 0] * np.roll(p[:n, 2], -1) - np.roll(p[:n, 0], -1) * p[:n, 2])
        if area < 0:
            sf = sf[:, ::-1]
        mesh.add(sp, suv, sf, 0.0)
        fp = np.stack([(p[:, 2] * L.PX_PER_M + L.CENTRE[0]) * K, (L.CENTRE[1] - p[:, 0] * L.PX_PER_M) * K], 1)
        for tri in fp[f]:
            cv2.fillConvexPoly(foot, np.round(tri).astype(np.int32), 1)
    return foot


def prism(mesh, plan, height, bevel=0.0, base=0.0, inset=0.0, sway=0.0):
    """Upright block whose TOP outline is drawn at `plan` (painting pixels, any winding)."""
    plan = np.asarray(plan, float)
    g = L.world(plan)
    g[:, 0] -= L.LEAN * height
    area = np.sum(g[:, 0] * np.roll(g[:, 1], -1) - np.roll(g[:, 0], -1) * g[:, 1])
    if area > 0:  # +X x +Z points down; keep the top facing up
        g, plan = g[::-1], plan[::-1]
    n = len(g)
    mid = plan.mean(0)
    top = np.column_stack([g[:, 0], np.full(n, height), g[:, 1]])
    uv_in = plan + (mid - plan) * 0.04
    fan = [(0, i, i + 1) for i in range(1, n - 1)]
    mesh.add(top, uv_in, fan, sway)
    for i in range(n):
        j = (i + 1) % n
        a, b = g[i], g[j]
        out = np.array([-(b - a)[1], (b - a)[0]])
        out = out / max(np.linalg.norm(out), 1e-9)
        if np.dot(out, (a + b) / 2 - g.mean(0)) < 0:
            out = -out
        quad = np.array([[a[0], height, a[1]], [b[0], height, b[1]], [b[0], base, b[1]], [a[0], base, a[1]]])
        drawn = L.pixel(quad[:, 0], quad[:, 1], quad[:, 2])
        # Faces turned away from the camera borrow the masonry of the top.
        borrowed = np.vstack([uv_in[i], uv_in[j], plan[j] + (mid - plan[j]) * 0.7, plan[i] + (mid - plan[i]) * 0.7])
        front = np.clip(-out[0] * 1.6, 0, 1)
        inward = np.array([[-out[1] * 1.2, 0]])
        uv = (drawn + inward) * front + borrowed * (1 - front)
        mesh.add(quad, uv, [(0, 1, 2), (0, 2, 3)] if np.cross(quad[1] - quad[0], quad[2] - quad[0]) @ [out[0], 0, out[1]] > 0 else [(2, 1, 0), (3, 2, 0)], sway)
    return np.stack([(g[:, 1] * L.PX_PER_M + L.CENTRE[0]) * K, (L.CENTRE[1] - g[:, 0] * L.PX_PER_M) * K], 1)


def ribbon(line, half):
    """Quads of constant width along a polyline, mitred at its joints."""
    p = np.asarray(line, float)
    d = np.diff(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    m = np.vstack([n[:1], n[:-1] + n[1:], n[-1:]])
    m /= np.linalg.norm(m, axis=1, keepdims=True)
    k = 1 / np.maximum((m * np.vstack([n[:1], n])).sum(1), 0.5)
    left, right = p + m * (half * k)[:, None], p - m * (half * k)[:, None]
    return [np.array([left[i], left[i + 1], right[i + 1], right[i]]) for i in range(len(p) - 1)]
