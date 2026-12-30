"""Turn one drawing of a creature into a solid, articulated model.

Each part is a polygon traced on the sheet. The parts are listed front to back:
what a nearer part covers is painted in by reflection, so every part is whole.
A part's silhouette is inflated (a Poisson bulge), the drawing is projected on
its front, and the last sliver before the rim folds the picture back inwards,
which keeps the sides free of streaks. Plain numpy, scipy, opencv, triangle.
"""
import json
import math
import struct
import cv2
import numpy as np
import scipy.ndimage as nd
import scipy.sparse as sp
import triangle
from scipy.sparse.linalg import spsolve

SS = 2.5  # working pixels per sheet pixel


class Part:
    def __init__(self, name, poly, z=0., k=1., back=None, kb=None, tilt=(0., 0.), pivot=None, parent=None,
                 cap=None, bend=None, tile=None, ghost=False, clean=None, step=1., box=1.):
        self.__dict__.update(locals())
        self.kb = k if kb is None else kb
        self.poly = [np.array(p, float) for p in (poly if isinstance(poly[0][0], (tuple, list)) else [poly])]


def reflect(colour, known, want):
    """Paint `want` pixels by mirroring the known picture across its border."""
    out = colour.copy()
    if not known.any():
        return out
    ij = nd.distance_transform_edt(~known, return_distances=False, return_indices=True)
    h, w = known.shape
    y, x = np.nonzero(want & ~known)
    by, bx = ij[0][y, x], ij[1][y, x]
    for f in (1., .5, .25, 0.):
        sy, sx = np.clip(np.round(by + (by - y) * f), 0, h - 1).astype(int), np.clip(np.round(bx + (bx - x) * f), 0, w - 1).astype(int)
        ok = known[sy, sx]
        out[y[ok], x[ok]] = colour[sy[ok], sx[ok]]
        y, x, by, bx = y[~ok], x[~ok], by[~ok], bx[~ok]
    return out


def bulge(mask):
    """Solve lap(u) = -4 inside: sqrt(u) is a ball on a disc, a tube on a strip."""
    n, ids = int(mask.sum()), -np.ones(mask.shape, int)
    ids[mask] = np.arange(n)
    y, x = np.nonzero(mask)
    rows, cols = [], []
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        j = ids[np.clip(y + dy, 0, mask.shape[0] - 1), np.clip(x + dx, 0, mask.shape[1] - 1)]
        rows.append(np.nonzero(j >= 0)[0]); cols.append(j[j >= 0])
    r, c = np.concatenate(rows), np.concatenate(cols)
    u = np.zeros(mask.shape)
    u[mask] = spsolve((sp.csr_matrix((-np.ones(len(r)), (r, c)), (n, n)) + sp.identity(n) * 4).tocsc(), np.full(n, 4.))
    return np.maximum(u, 0)


def inscribed(d):
    """Radius of the largest disc inside the shape that covers each pixel."""
    ridge = (d >= nd.maximum_filter(d, 3) - .5) & (d > 1)
    y, x = np.nonzero(ridge)
    out = np.zeros(d.shape, np.float32)
    for i in np.argsort(d[y, x]):
        cv2.circle(out, (int(x[i]), int(y[i])), int(math.ceil(d[y[i], x[i]])), float(d[y[i], x[i]]), -1)
    return np.maximum(cv2.GaussianBlur(out, (0, 0), 2), 1.)


def ring(field, level, eps):
    found = []
    for c in cv2.findContours((field > level).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)[0]:
        if len(c) > 12 and cv2.contourArea(c) > 30:
            found.append(cv2.approxPolyDP(c, eps, True)[:, 0].astype(float))
    return found


def densify(loop, gap):
    out = []
    for a, b in zip(loop, np.roll(loop, -1, 0)):
        n = max(int(np.linalg.norm(b - a) / gap), 1)
        out += [a + (b - a) * i / n for i in range(n)]
    return np.array(out)


class Creature:
    """box: sheet rectangle. foot: ground line. centre: x of the root. metre: sheet pixels per metre."""

    def __init__(self, sheet, box, foot, centre, metre, yaw=0., mesh=9., size=1024):
        self.box, self.foot, self.centre, self.metre, self.yaw, self.mesh, self.size = box, foot, centre, metre, yaw, mesh, size
        x0, y0, x1, y1 = box
        k = sheet.shape[1] / 2576
        crop = sheet[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)]
        self.im = cv2.resize(crop, (int((x1 - x0) * SS), int((y1 - y0) * SS)), interpolation=cv2.INTER_AREA)
        self.parts, self.extra = [], []

    def warp(self, quad, size):
        """Straighten a drawn four-sided patch (clockwise from its top left)."""
        src = ((np.array(quad, float) - self.box[:2]) * SS).astype(np.float32)
        w, h = size
        return cv2.warpPerspective(self.im, cv2.getPerspectiveTransform(src, np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)), (w, h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT)

    def add(self, name, p, uv, f, im, **kw):
        self.extra.append(dict(name=name, p=np.array(p, float), uv=np.array(uv, float), f=np.array(f, int), im=im, **kw))

    def spike(self, name, base, tip, r, im, sides=6, **kw):
        """A horn or thorn: its picture runs from root (bottom) to point (top)."""
        base, tip = np.array(base, float), np.array(tip, float)
        a = tip - base
        s = np.cross(a, [.3, .2, 1.]); s /= np.linalg.norm(s)
        t = np.cross(a, s); t /= np.linalg.norm(t)
        p, uv, f = [], [], []
        for i in range(sides):
            for j in (i, i + 1):
                th = j * math.tau / sides
                p.append(base + r * (math.cos(th) * s + math.sin(th) * t)); uv.append((.12 + .76 * (j % 2), .95))
            p.append(tip); uv.append((.5, .05))
            f.append((3 * i, 3 * i + 1, 3 * i + 2))
        c = np.cross(p[1] - p[0], p[2] - p[0])
        if c @ (p[0] - base) < 0:
            f = [(b, a_, c_) for a_, b, c_ in f]
        self.add(name, p, uv, f, im, flat=True, **kw)

    backdrop = 0

    def draw(self, polys):
        m = np.zeros(self.im.shape[:2], np.uint8)
        for p in polys:
            cv2.fillPoly(m, [np.round((p - self.box[:2]) * SS).astype(np.int32)], 1)
        return m > 0

    def segment(self):
        """Cut the figure from the backdrop, trusting the traced shapes."""
        s = .5
        union = self.draw([p for part in self.parts for p in part.poly]).astype(np.uint8)
        small = lambda a: cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_NEAREST)
        k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)
        u = small(union)
        g = np.full(u.shape, cv2.GC_BGD, np.uint8)
        g[u > 0] = cv2.GC_PR_FGD
        g[cv2.erode(u, k(int(9 * SS * s))) > 0] = cv2.GC_FGD
        # The backdrop is a plain grey: never let it in.
        im = cv2.resize(self.im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        hsv = cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), 1.5), cv2.COLOR_BGR2HSV)
        grey = (hsv[..., 1] < 50) & (hsv[..., 2] > 120) & (hsv[..., 0] > 90) & (hsv[..., 0] < 130)
        flat = nd.generic_gradient_magnitude(cv2.GaussianBlur(im, (0, 0), 1).astype(float).mean(2), nd.sobel) < 14
        grey = nd.binary_opening(grey & flat, iterations=1)
        g[grey] = cv2.GC_PR_BGD
        # Smooth grey that runs out of the traced shape is backdrop for sure:
        # the ink outline stops the flood.
        lab, _ = nd.label(grey | (u == 0))
        g[grey & (lab == np.bincount(lab[u == 0]).argmax())] = cv2.GC_BGD
        g[u == 0] = cv2.GC_BGD
        cv2.grabCut(im, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        a = ((g == 1) | (g == 3)).astype(np.uint8)
        a = cv2.morphologyEx(a, cv2.MORPH_OPEN, k(1))
        a = nd.binary_fill_holes(a) if not getattr(self, "holes", False) else a > 0
        a = cv2.resize(a.astype(np.float32), self.im.shape[1::-1], interpolation=cv2.INTER_LINEAR)
        self.alpha = cv2.GaussianBlur(a, (0, 0), 1.2) > .5

    def build(self):
        self.done = []
        if not self.parts:
            return self
        self.segment()
        covered = np.zeros(self.alpha.shape, bool)
        for part in self.parts:
            own = self.draw(part.poly)
            mask = own & (self.alpha | covered)
            seen = own & self.alpha & ~covered
            covered |= own & (self.alpha if not part.ghost else True)
            if part.ghost:
                continue
            lab, n = nd.label(mask)
            if n > 1:
                size = nd.sum_labels(mask, lab, range(1, n + 1))
                mask = np.isin(lab, 1 + np.nonzero(size > .02 * size.max())[0])
            self.done.append(self.solid(part, mask, seen & mask))
        return self

    def solid(self, part, mask, seen):
        ys, xs = np.nonzero(mask)
        pad = 8
        y0, y1, x0, x1 = max(ys.min() - pad, 0), ys.max() + pad, max(xs.min() - pad, 0), xs.max() + pad
        m, s, im = np.pad(mask[y0:y1, x0:x1], 6), np.pad(seen[y0:y1, x0:x1], 6), np.pad(self.im[y0:y1, x0:x1], ((6, 6), (6, 6), (0, 0)))
        origin = np.array([x0 - 6, y0 - 6]) / SS + self.box[:2]  # sheet position of the local pixel (0, 0)
        s = nd.binary_erosion(s, iterations=2) if s.sum() > 400 else s
        if self.backdrop:
            # Slivers of the grey backdrop caught between leaves or spikes.
            hsv = cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), 1), cv2.COLOR_BGR2HSV)
            grey = (hsv[..., 0] > 88) & (hsv[..., 0] < 132) & (hsv[..., 1] > 14) & (hsv[..., 1] < 75) & (hsv[..., 2] > self.backdrop)
            s &= ~nd.binary_dilation(nd.binary_opening(grey, iterations=1), iterations=3)
        if part.tile and part.clean is None:
            im = np.where(s[..., None], im, self.rear_paint(part, im, m, origin))
        else:
            im = reflect(im, s, np.ones(m.shape, bool))
        f = 1 if max(m.shape) < 420 else 420 / max(m.shape)
        low = cv2.resize(m.astype(np.float32), None, fx=f, fy=f, interpolation=cv2.INTER_AREA) > .5
        u = np.sqrt(cv2.resize(bulge(low).astype(np.float32), m.shape[1::-1], interpolation=cv2.INTER_LINEAR)) / f * m
        u = cv2.GaussianBlur(u, (0, 0), 1.5) * m
        d = nd.distance_transform_edt(m)
        r = inscribed(d)
        q = d / r
        inward = np.stack(np.gradient(cv2.GaussianBlur(d.astype(np.float32), (0, 0), 3))[::-1], -1)
        inward /= np.maximum(np.linalg.norm(inward, axis=-1, keepdims=True), 1e-6)
        gap = self.mesh * part.step * SS
        rim = ring(m.astype(np.float32), .5, .10 * gap)
        pts, seg, holes = [], [], []
        for loop in rim:
            loop = densify(loop, gap)
            n = sum(map(len, pts))
            pts.append(loop)
            seg += [(n + i, n + (i + 1) % len(loop)) for i in range(len(loop))]
        border = sum(map(len, pts))
        tree = [np.concatenate(pts)]
        for level in (.09, .36):
            for loop in ring(q, level, .14 * gap):
                loop = densify(loop, gap)
                tree.append(loop[np.array([m[int(y), int(x)] and d[int(y), int(x)] > .8 for x, y in loop], bool)])
        gx, gy = np.meshgrid(np.arange(0, m.shape[1], gap), np.arange(0, m.shape[0], gap * .87))
        gx = gx + (np.arange(gx.shape[0]) % 2)[:, None] * gap / 2
        g = np.stack([gx, gy], -1).reshape(-1, 2)
        g = g[(g[:, 0] < m.shape[1] - 1)]
        g = g[q[g[:, 1].astype(int), g[:, 0].astype(int)] > .45]
        body = np.concatenate(tree[1:] + [g]) if len(tree) > 1 or len(g) else g
        _, keep = np.unique(np.round(body / (gap * .30)).astype(int), axis=0, return_index=True)
        away = nd.distance_transform_edt(m)[np.clip(body[keep, 1].astype(int), 0, m.shape[0] - 1), np.clip(body[keep, 0].astype(int), 0, m.shape[1] - 1)] > .8
        edge, back = np.unique(np.round(tree[0], 1), axis=0, return_inverse=True)
        seg = {tuple(sorted(back.reshape(-1)[list(p)])) for p in seg}
        seg = [p for p in seg if p[0] != p[1]]
        border = len(edge)
        v = np.concatenate([edge, body[keep][away] + 1e-3])
        t = triangle.triangulate(dict(vertices=v, segments=np.array(seg)), "pQ")
        v, tri = t["vertices"], t["triangles"]
        c = v[tri].mean(1)
        tri = tri[m[np.clip(c[:, 1].astype(int), 0, m.shape[0] - 1), np.clip(c[:, 0].astype(int), 0, m.shape[1] - 1)]]
        at = lambda a, p=None: nd.map_coordinates(a, (v if p is None else p)[:, ::-1].T, order=1, mode="nearest")
        onrim = np.arange(len(v)) < border
        onrim |= at(d) < .8
        h, qv, rv = at(u) / SS, at(q), at(r)
        h[onrim] = 0
        if part.cap:
            h = part.cap * np.tanh(h / part.cap)
        w = np.stack([at(inward[..., 0]), at(inward[..., 1])], 1)
        fold = np.where(qv < .09, (.09 - qv) / .09 * .30, 0) * rv
        uv = v + w * fold[:, None]
        sheet = v / SS + origin
        x, y = (sheet[:, 0] - self.centre), (self.foot - sheet[:, 1])
        ax, ay = (part.pivot[0], part.pivot[1]) if part.pivot else (sheet[:, 0].mean(), sheet[:, 1].mean())
        z = part.z + part.tilt[0] * (sheet[:, 0] - ax) + part.tilt[1] * (sheet[:, 1] - ay)
        if part.bend:
            z = z + part.bend(sheet[:, 0], sheet[:, 1])
        deep = h.max() * (h / h.max()) ** part.box
        front, rear = np.stack([x, y, z + h * part.k], 1), np.stack([x, y, z - deep * part.kb], 1)
        # Close the rim: both halves share its vertices' position, not their paint.
        back = self.rear_paint(part, im, m, origin)
        uvb = uv
        if back is not None and part.clean is None:
            # Scales, not a picture: let them run on along the depth.
            size = np.array(m.shape[::-1]) - 1.
            uvb = v + w * (deep * part.kb * SS)[:, None]
            uvb = size - np.abs(np.mod(uvb, 2 * size) - size)
        return dict(part=part, front=front, rear=rear, tri=tri, uv=uv, uvb=uvb, im=im, back=back, shape=m.shape)

    def rear_paint(self, part, im, m, origin):
        """The unseen side: None repeats the drawing; `clean` boxes are covered
        with cloth, plate or scales copied from `tile` (sheet rectangles)."""
        if not part.tile:
            return None
        k = lambda p: (np.array(p, float) - origin) * SS
        tx0, ty0, tx1, ty1 = ((np.array(part.tile, float) - np.tile(self.box[:2], 2)) * SS).astype(int)
        src = self.im[ty0:ty1, tx0:tx1]
        src = np.concatenate([src, src[:, ::-1]], 1)
        src = np.concatenate([src, src[::-1]], 0)
        ny, nx = im.shape[0] // src.shape[0] + 1, im.shape[1] // src.shape[1] + 1
        cloth = np.tile(src, (ny, nx, 1))[:im.shape[0], :im.shape[1]].astype(np.float32)
        if part.clean is None:
            return cloth.astype(np.uint8)
        a = np.zeros(m.shape, np.uint8)
        for p in part.clean:
            cv2.fillPoly(a, [np.round(k(p)).astype(np.int32)], 1)
        a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 2.5)[..., None]
        # Keep the drawing's broad light on the patch.
        light = lambda i: cv2.GaussianBlur(i.astype(np.float32).mean(2), (0, 0), 25)[..., None] + 8
        return np.clip(im * (1 - a) + a * cloth * (.5 + .5 * light(im) / light(cloth)), 0, 255).astype(np.uint8)

    def finish(self, path):
        """Pack the pictures, then write one node per part around its pivot."""
        cells = []
        for s in self.done:
            cells.append((s, "im"))
            if s["back"] is not None:
                cells.append((s, "back"))
        for e in self.extra:
            cells.append((e, "im"))
        def pack(k):
            boxes = sorted(((int(c[0][c[1]].shape[0] * k) + 2, int(c[0][c[1]].shape[1] * k) + 2, i) for i, c in enumerate(cells)), reverse=True)
            x = y = row = 0; at = {}
            for h, w, i in boxes:
                if w > self.size: return None
                if x + w > self.size: x, y, row = 0, y + row, 0
                if y + h > self.size: return None
                at[i] = (x + 1, y + 1); x += w; row = max(row, h)
            return at
        lo, hi = .02, 3.
        for _ in range(24):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if pack(mid) else (lo, mid)
        k, at = lo, pack(lo)
        atlas = np.zeros((self.size, self.size, 3), np.uint8)
        for i, (s, key) in enumerate(cells):
            im = s[key]
            c = cv2.resize(im, (max(int(im.shape[1] * k), 1), max(int(im.shape[0] * k), 1)), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
            c = cv2.copyMakeBorder(c, 1, 1, 1, 1, cv2.BORDER_REPLICATE)
            x, y = at[i]
            atlas[y - 1:y - 1 + c.shape[0], x - 1:x - 1 + c.shape[1]] = c
            s[key + "_at"] = np.array([x, y])
        turn = cv2.Rodrigues(np.array([0, self.yaw, 0.]) * math.pi / 180)[0]
        nodes = []
        for s in self.done:
            part, tri = s["part"], s["tri"]
            uvf = (s["uv"] * k + s["im_at"]) / self.size
            uvb = uvf if s["back"] is None else (s["uvb"] * k + s["back_at"]) / self.size
            p = np.concatenate([s["front"], s["rear"]]) / self.metre
            f = np.concatenate([tri[:, ::-1], tri + len(s["front"])])
            nodes.append(dict(name=part.name, p=p @ turn.T, uv=np.concatenate([uvf, uvb]), f=f, parent=part.parent, pivot=turn @ self.locate(part)))
        for e in self.extra:
            p, uv, f = e["p"], (e["uv"] * np.array(e["im"].shape[1::-1]) * k + e["im_at"]) / self.size, e["f"]
            pivot = np.array(e.get("pivot", (0, 0, 0)), float) / self.metre
            nodes.append(dict(name=e["name"], p=p @ turn.T / self.metre, uv=uv, f=f, parent=e.get("parent"), pivot=turn @ pivot, flat=e.get("flat", False)))
        for n in nodes:
            n["n"] = normals(n["p"], n["f"], n.get("flat"))
            if n.get("flat"):
                n["p"], n["uv"], n["f"] = n["p"][n["f"]].reshape(-1, 3), n["uv"][n["f"]].reshape(-1, 2), np.arange(len(n["f"]) * 3).reshape(-1, 3)
        merged = {}
        for n in nodes:
            if n["name"] in merged:
                m = merged[n["name"]]
                m["f"] = np.concatenate([m["f"], n["f"] + len(m["p"])])
                for key in ("p", "uv", "n"):
                    m[key] = np.concatenate([m[key], n[key]])
            else:
                merged[n["name"]] = n
        nodes = list(merged.values())
        write(path, nodes, atlas, light_map(atlas))
        print(path.split("/")[-1], sum(len(n["f"]) for n in nodes), "triangles", len(nodes), "nodes, texel scale", round(k * SS, 2), flush=True)

    def locate(self, part):
        if not part.pivot:
            return np.zeros(3)
        x, y = part.pivot[:2]
        z = part.pivot[2] if len(part.pivot) > 2 else part.z
        return np.array([x - self.centre, self.foot - y, z]) / self.metre


def normals(p, f, flat):
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    if flat:
        return np.repeat(c / np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-12), 3, 0)
    # Weld by position so the rim is shaded as one smooth turn.
    _, inv = np.unique(np.round(p, 5), axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    n = np.zeros((inv.max() + 1, 3))
    for i in range(3):
        np.add.at(n, inv[f[:, i]], c)
    n = n[inv]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def light_map(atlas):
    """Drawn light (runes, lava, ice, eyes) keeps shining; the rest gives back a
    little of its own paint, so the picture never sinks into shade."""
    a = atlas.astype(np.float32) / 255
    b, g, r = a[..., 0], a[..., 1], a[..., 2]
    ramp = lambda x, lo, hi: np.clip((x - lo) / (hi - lo), 0, 1)
    ice = ramp(np.minimum(g, b), .55, .85) * ramp(b - r, .22, .5)
    fire = ramp(r, .75, .95) * ramp(r - b, .45, .7) * ramp(g, .28, .5)
    w = cv2.GaussianBlur(np.maximum(ice, fire), (0, 0), 1)[..., None]
    return np.clip(a * (.30 + .70 * w) * 255, 0, 255).astype(np.uint8)


def write(path, nodes, atlas, light):
    blob, views, acc = b"", [], []
    def put(data, target=None):
        nonlocal blob
        blob += b"\0" * (-len(blob) % 4)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), **({"target": target} if target else {})))
        blob += data
        return len(views) - 1
    def array(a, kind, ctype, target, bounds=False):
        a = np.ascontiguousarray(a)
        d = dict(bufferView=put(a.tobytes(), target), componentType=ctype, count=a.size if kind == "SCALAR" else len(a), type=kind)
        if bounds:
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(d)
        return len(acc) - 1
    index = {n["name"]: i for i, n in enumerate(nodes)}
    out, meshes = [], []
    for n in nodes:
        base = nodes[index[n["parent"]]]["pivot"] if n["parent"] else np.zeros(3)
        p = (n["p"] - n["pivot"]).astype(np.float32)
        meshes.append(dict(name=n["name"], primitives=[dict(attributes=dict(
            POSITION=array(p, "VEC3", 5126, 34962, True), NORMAL=array(n["n"].astype(np.float32), "VEC3", 5126, 34962),
            TEXCOORD_0=array(n["uv"].astype(np.float32), "VEC2", 5126, 34962)),
            indices=array(n["f"].astype(np.uint16 if len(p) < 65536 else np.uint32).reshape(-1), "SCALAR", 5123 if len(p) < 65536 else 5125, 34963), material=0)]))
        out.append(dict(name=n["name"], mesh=len(meshes) - 1, translation=(n["pivot"] - base).tolist()))
    for i, n in enumerate(nodes):
        if n["parent"]:
            out[index[n["parent"]]].setdefault("children", []).append(i)
    jpg = lambda im, q: put(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes())
    images = [dict(mimeType="image/jpeg", bufferView=jpg(atlas, 93)), dict(mimeType="image/jpeg", bufferView=jpg(cv2.resize(light, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), 90))]
    doc = dict(asset=dict(version="2.0", generator="art/creatures"), scene=0, scenes=[dict(name="Scene", nodes=[i for i, n in enumerate(nodes) if not n["parent"]])], nodes=out, meshes=meshes,
               materials=[dict(name="Creature / painting", pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), baseColorFactor=[.62, .62, .62, 1], metallicFactor=0, roughnessFactor=.9), emissiveTexture=dict(index=1), emissiveFactor=[1, 1, 1])],
               textures=[dict(source=0, sampler=0), dict(source=1, sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
               images=images, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob) + (-len(blob) % 4))])
    blob += b"\0" * (-len(blob) % 4)
    j = json.dumps(doc, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(j) + 8 + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
