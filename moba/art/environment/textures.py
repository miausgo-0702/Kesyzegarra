"""Procedural tiling paint/normal maps, sprite atlas and prefiltered HDR sky.
System Python: textures.py <client/assets/graphics>"""
import sys, math, numpy as np
from PIL import Image
from scipy import ndimage as nd
out = sys.argv[1]; N = 512; rng = np.random.default_rng(11)
def noise(cx, cy, seed):
    r = np.random.default_rng(seed); g = r.random((cy, cx)); y, x = np.mgrid[0:N, 0:N]/N; X, Y = x*cx, y*cy; i, j = X.astype(int), Y.astype(int); f, h = X-i, Y-j; f = f*f*f*(f*(f*6-15)+10); h = h*h*h*(h*(h*6-15)+10)
    a = g[j % cy, i % cx]*(1-f)+g[j % cy, (i+1) % cx]*f; b = g[(j+1) % cy, i % cx]*(1-f)+g[(j+1) % cy, (i+1) % cx]*f; return a*(1-h)+b*h
def fbm(c, s, o=4): return sum(noise(c*2**k, c*2**k, s+k)*.5**k for k in range(o))/sum(.5**k for k in range(o))
def nz(a): return (a-a.min())/(a.max()-a.min())
def warp(a, dx, dy): y, x = np.mgrid[0:N, 0:N].astype(float); return nd.map_coordinates(a, [y+dy, x+dx], order=1, mode="wrap")
def eq(a): r = a.ravel().argsort().argsort(); return (r/len(r)).reshape(a.shape)
# overlapping brush dabs: later strokes occlude earlier ones, each with its own value and bristles
def dabs(n, L, W, seed):
    r = np.random.default_rng(seed); A = np.full((N, N), .5); H = np.zeros((N, N))
    for _ in range(n):
        cx, cy = r.random(2)*N; a = r.normal(.6, .75); l, w = L*r.uniform(.6, 1.3), W*r.uniform(.6, 1.3); v = r.random(); R = int(l+2); yy, xx = np.mgrid[-R:R+1, -R:R+1]
        u = xx*math.cos(a)+yy*math.sin(a); t = -xx*math.sin(a)+yy*math.cos(a)+.0016*u*u*r.normal(0, 2); d = (u/l)**4+(t/w)**2; m = np.clip((1-d)*3, 0, 1)*np.clip(.72+.5*np.sin(t*2.1+r.random()*6)*(u/l*.5+.5), 0, 1)
        iy, ix = (yy+int(cy)) % N, (xx+int(cx)) % N; A[iy, ix] = A[iy, ix]*(1-m)+v*m; H[iy, ix] = H[iy, ix]*(1-m)+(.5+.5*np.clip(1-d, 0, 1)+.2*np.sin(t*2.1))*m
    return A, H
big, hb = dabs(1500, 60, 17, 1); fine, hf = dabs(6500, 22, 6, 2)
w1, w2 = (fbm(6, 30)-.5)*46, (fbm(6, 40)-.5)*46
pts = rng.random((70, 2))*N; P = np.concatenate([pts+np.array([a, b])*N for a in (-1, 0, 1) for b in (-1, 0, 1)]); from scipy.spatial import cKDTree
y, x = np.mgrid[0:N, 0:N].astype(float); d, _ = cKDTree(P).query(np.stack([(x+w1).ravel(), (y+w2).ravel()], 1), k=2); crack = np.clip((d[:, 1]-d[:, 0]).reshape(N, N)/7, 0, 1)*nz(fbm(5, 77))**.3
wn = eq(nd.gaussian_filter(fbm(3, 90, 4), 7, mode="wrap"))
Image.fromarray(np.uint8(np.stack([eq(nd.gaussian_filter(big, .8, mode="wrap")), eq(nd.gaussian_filter(fine, .6, mode="wrap")), crack, wn], -1)*255+.5), "RGBA").save(out+"/paint.png", optimize=True)
H = nd.gaussian_filter(hb*3.2+hf*1.6+fbm(24, 5)*1.4+crack*.9, .9, mode="wrap"); gx = np.roll(H, -1, 1)-np.roll(H, 1, 1); gy = np.roll(H, -1, 0)-np.roll(H, 1, 0); n = np.stack([-gx*1.4, -gy*1.4, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(np.uint8((n*.5+.5)*255+.5)).save(out+"/paint_normal.png", optimize=True)
# 4x2 atlas of soft sprites: contact blob, cast shadow, glow, streak, ring, cracks, scorch, rune
S = 256; yy, xx = np.mgrid[0:S, 0:S]; u = (xx+.5)/S*2-1; v = (yy+.5)/S*2-1; r = np.hypot(u, v); th = np.arctan2(v, u); sm = lambda a, b, t: (lambda k: k*k*(3-2*k))(np.clip((t-a)/(b-a), 0, 1))
def tn(c, s): return nd.zoom(fbm(c, s), S/N, order=1)
edge = sm(1, .82, r); blob = sm(.96, .05, r)**1.6; cast = sm(1, .2, np.abs(u)*(1.25+.5*v))*sm(-1, -.7, v)*sm(1, .1, v)**1.2; glow = np.exp(-r*r*7)*sm(1, .7, r)+.35*np.exp(-r*r*40)
streak = np.exp(-(v*9)**2)*sm(1, .2, np.abs(u)); ring = np.exp(-((r-.78)/.07)**2)+.35*np.exp(-((r-.68)/.2)**2)*sm(1, .9, r)
rr = np.random.default_rng(5); cr = np.zeros((S, S)); 
for k in range(11):
    a = k*2*math.pi/11+rr.normal(0, .18); p = np.zeros(2); ln = rr.uniform(.55, .95); st = 46
    for i in range(st):
        a += rr.normal(0, .13); p = p+np.array([math.cos(a), math.sin(a)])*ln/st; wd = .034*(1-i/st)+.006; cr = np.maximum(cr, np.exp(-((u-p[0])**2+(v-p[1])**2)/wd**2))
        if i in (14, 27): 
            q = p.copy(); b = a+rr.choice([-1, 1])*.8
            for j in range(16): q = q+np.array([math.cos(b), math.sin(b)])*.016; b += rr.normal(0, .15); wd2 = .016*(1-j/16)+.004; cr = np.maximum(cr, np.exp(-((u-q[0])**2+(v-q[1])**2)/wd2**2))
cr = np.clip(cr, 0, 1)*edge; ns = tn(7, 200); sc = sm(.95, .25, r+(ns-.5)*.75)*edge; ga = lambda c, w: np.exp(-((r-c)/w)**2)
sq = np.minimum(np.maximum(abs(u), abs(v)), np.maximum(abs(u+v), abs(u-v))/2**.5); ru = np.clip(ga(.9, .018)+ga(.8, .01)+np.exp(-((sq-.55)/.014)**2)+ga(.28, .014)+np.exp(-((np.cos(th*12)-1)/.02)**2)*(r > .8)*(r < .9), 0, 1)*edge
tiles = [blob, cast, glow, streak, np.clip(ring, 0, 1), cr, sc, ru]; A = np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]); L = np.uint8(np.clip(A, 0, 1)*255+.5)
Image.fromarray(np.dstack([np.full_like(L, 255)]*3+[L]), "RGBA").save(out+"/sprites.png", optimize=True)
# HDR sky: painted gradient, warm sun lobe, clouds and dark forest floor, prefiltered for GGX
SUN = np.array([-.52, .66, .54]); SUN /= np.linalg.norm(SUN)
def sky(d):
    e = d[..., 1]; z, h, g = np.array([.16, .36, .78]), np.array([.80, .86, .92]), np.array([.075, .10, .055]); t = np.clip(e, 0, 1)[..., None]**.55; c = h*(1-t)+z*t; f = sm(.03, -.12, e)[..., None]; c = c*(1-f)+g*f
    s = d@SUN; c = c+np.array([1., .80, .52])*(np.maximum(s, 0)[..., None]**24*1.6+np.maximum(s, 0)[..., None]**350*26); k = sum(np.sin(d@np.array(v)*q+p)*a for v, q, p, a in (((3, 7, 1), 2.1, 0, .5), ((-6, 9, 4), 1.7, 2, .35), ((9, 12, -8), 1.9, 4, .25), ((-15, 20, 13), 1.3, 1, .16)))
    cl = (sm(.12, .75, k)*sm(.02, .3, e))[..., None]; return c*(1-.72*cl)+np.array([1.25, 1.2, 1.15])*.72*cl
def face(f, n):
    a = (np.arange(n)+.5)/n*2-1; U, V = np.meshgrid(a, a); o = np.ones_like(U); d = [(o, -V, -U), (-o, -V, U), (U, o, V), (U, -o, -V), (U, -V, o), (-U, -V, -o)][f]; d = np.stack(d, -1); return d/np.linalg.norm(d, axis=-1, keepdims=True)
def world(d): return d*np.array([1, 1, -1.])   # Bevy samples cubemaps with z negated
def ggx(d, rough, n=96):
    i = np.arange(n); e1 = (i+.5)/n; e2 = np.array([int(bin(k)[2:].zfill(10)[::-1], 2)/1024 for k in i]); a = rough**2; ct = np.sqrt((1-e1)/(1+(a*a-1)*e1)); st = np.sqrt(1-ct**2); H = np.stack([st*np.cos(2*math.pi*e2), st*np.sin(2*math.pi*e2), ct], 1)
    up = np.where(np.abs(d[..., 1:2]) < .95, np.array([0, 1., 0]), np.array([1., 0, 0])); T = np.cross(up, d); T /= np.linalg.norm(T, axis=-1, keepdims=True); B = np.cross(d, T); acc = 0; w = 0
    for h in H: hw = T*h[0]+B*h[1]+d*h[2]; l = 2*(d*hw).sum(-1, keepdims=True)*hw-d; nl = np.maximum((l*d).sum(-1, keepdims=True), 0); acc = acc+np.minimum(sky(l), 12)*nl; w = w+nl
    return acc/w
def diffuse(d, n=400):
    i = np.arange(n); z = 1-2*(i+.5)/n; p = i*math.pi*(3-5**.5); L = np.stack([np.sqrt(1-z*z)*np.cos(p), z, np.sqrt(1-z*z)*np.sin(p)], 1); C = np.minimum(sky(L), 8); w = np.maximum(d@L.T, 0); return (w@C)/w.sum(-1, keepdims=True)
def e5(c):
    c = np.clip(c, 0, 65000); m = c.max(-1); ex = np.maximum(-16, np.floor(np.log2(np.maximum(m, 1e-9))))+16; den = 2.**(ex-24); r = np.floor(m/den+.5) == 512; ex = ex+r; den = 2.**(ex-24); q = np.minimum(511, np.floor(c/den[..., None]+.5)).astype(np.uint32); return (q[..., 0] | q[..., 1] << 9 | q[..., 2] << 18 | ex.astype(np.uint32) << 27).astype("<u4").tobytes()
M = 128; levels = 6; blob_ = b""   # per face, all mips
for f in range(6):
    for m in range(levels): n = M >> m; d = world(face(f, n)); blob_ += e5(sky(d) if m == 0 else ggx(d, m/(levels-1)))
for f in range(6): blob_ += e5(diffuse(world(face(f, 16))))
open(out+"/sky.rgb9e5", "wb").write(blob_); print("ok", len(blob_))
