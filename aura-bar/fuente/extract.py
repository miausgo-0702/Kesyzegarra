import sys, json, os
import numpy as np, cv2
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rgb = np.array(Image.open(src).convert('RGB'))
H, W = rgb.shape[:2]
a = rgb.astype(np.float32)
R, G, B = a[..., 0], a[..., 1], a[..., 2]
r = (B - G) / np.maximum(B, 1)
alpha_np = np.clip((0.55 - r) / 0.35, 0, 1)  # non-purple soft alpha

def fill_holes(m):
    m = m.astype(np.uint8)
    h, w = m.shape
    ff = m.copy()
    pad = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, pad, (0, 0), 1)
    return m | (1 - ff)

# boxes: name -> (x0,y0,x1,y1) in source px
boxes = {
    'aura':    (250, 130, 1200, 292),
    'bar':     (250, 292, 1200, 350),
    'tag':     (250, 350, 1200, 400),
    'vianda':  (100, 480, 1350, 670),
    'tortilla':(80, 670, 1370, 822),
    'ensalada':(80, 822, 1370, 960),
    'valor':   (100, 2130, 1005, 2245),
    'precio':  (1005, 2130, 1340, 2245),
    'ribbon':  (300, 2255, 1150, 2395),
    'footer':  (300, 2395, 1150, 2470),
}
layers = []
full_mask = np.zeros((H, W), np.uint8)

def save(name, rgba, box):
    x0, y0, x1, y1 = box
    Image.fromarray(rgba).save(f'{out}/{name}.png', optimize=True)
    layers.append(dict(name=name, x=x0 / W, y=y0 / H, w=(x1 - x0) / W, h=(y1 - y0) / H))

for name, (x0, y0, x1, y1) in boxes.items():
    al = alpha_np[y0:y1, x0:x1].copy()
    if name == 'ribbon':
        hard = fill_holes(al > 0.5)
        al = np.maximum(al, cv2.GaussianBlur(hard.astype(np.float32), (3, 3), 0) * hard)
    rgba = np.dstack([rgb[y0:y1, x0:x1], (al * 255).astype(np.uint8)])
    save(name, rgba, (x0, y0, x1, y1))
    full_mask[y0:y1, x0:x1] |= (al > 0.03)

# ---- food: star + tray
fx0, fy0, fx1, fy1 = 60, 980, 1400, 2090
crop = a[fy0:fy1, fx0:fx1]
cR, cG, cB = crop[..., 0], crop[..., 1], crop[..., 2]
mx, mn = crop.max(-1), crop.min(-1)
whitish = (mn > 150) & ((mx - mn) < 40)
num, lab, stats, _ = cv2.connectedComponentsWithStats(whitish.astype(np.uint8), 8)
big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
pts = np.column_stack(np.where(lab == big))[:, ::-1].astype(np.int32)
hull = cv2.convexHull(pts)
tray = np.zeros(whitish.shape, np.uint8)
cv2.fillConvexPoly(tray, hull, 1)
tray = cv2.erode(tray, np.ones((3, 3), np.uint8))
tray_soft = cv2.GaussianBlur(tray.astype(np.float32), (5, 5), 0)
# tray alpha: hull, but let purple show where hull overshoots (rounded corners)
tray_al = tray_soft * np.maximum(alpha_np[fy0:fy1, fx0:fx1], 0)
rgba = np.dstack([rgb[fy0:fy1, fx0:fx1], (tray_al * 255).astype(np.uint8)])
# crop tight
ys, xs = np.where(tray_al > 0.02)
ty0, ty1, tx0, tx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
save('tray', rgba[ty0:ty1, tx0:tx1], (fx0 + tx0, fy0 + ty0, fx0 + tx1, fy0 + ty1))

yellow = (cR > 170) & (cG > 130) & (cB < 140)
yv = cv2.morphologyEx(yellow.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5,5),np.uint8))
num, lab, stats, cents = cv2.connectedComponentsWithStats(yv, 8)
keep = np.zeros_like(yv)
for i in range(1,num):
    if stats[i, cv2.CC_STAT_AREA] > 3000: keep[lab==i]=1
ys, xs = np.where((keep>0) | (tray>0))
cy, cx = (ys.min()+ys.max())/2, (xs.min()+xs.max())/2
ys, xs = np.where(keep>0)
ang = np.arctan2(ys-cy, xs-cx); rad = np.hypot(ys-cy, xs-cx)
NB=720
bins = ((ang+np.pi)/(2*np.pi)*NB).astype(int)%NB
Rm = np.full(NB, np.nan)
for b in range(NB):
    sel = rad[bins==b]
    if sel.size: Rm[b]=sel.max()
tdil = cv2.dilate(tray, np.ones((41,41),np.uint8))
for b in range(NB):
    if np.isnan(Rm[b]): continue
    t=(b+0.5)/NB*2*np.pi-np.pi
    px=int(round(cx+(Rm[b]+6)*np.cos(t))); py=int(round(cy+(Rm[b]+6)*np.sin(t)))
    if 0<=py<tdil.shape[0] and 0<=px<tdil.shape[1] and tdil[py,px]: Rm[b]=np.nan
idx=np.arange(NB); ok=~np.isnan(Rm)
Rm = np.interp(idx, idx[ok], Rm[ok], period=NB)
k=np.exp(-0.5*(np.arange(-15,16)/5)**2); k/=k.sum()
Rm = np.convolve(np.concatenate([Rm[-15:],Rm,Rm[:15]]), k, 'valid')
yy, xx = np.mgrid[0:keep.shape[0], 0:keep.shape[1]]
A = np.arctan2(yy-cy, xx-cx); Rr = np.hypot(yy-cy, xx-cx)
Bi = ((A+np.pi)/(2*np.pi)*NB).astype(int)%NB
star_hard = ((Rr <= Rm[Bi]) | (keep>0)).astype(np.uint8)
star_hard = cv2.morphologyEx(star_hard, cv2.MORPH_CLOSE, np.ones((9,9),np.uint8))
# star edge alpha from original where visible, smooth elsewhere
star_soft = cv2.GaussianBlur(star_hard.astype(np.float32) * 255, (5, 5), 0) / 255
ycol = np.median(crop[yellow & (tray == 0)], axis=0).astype(np.uint8)
print('star color', ycol)
star_rgb = np.empty_like(rgb[fy0:fy1, fx0:fx1]); star_rgb[:] = ycol
# keep original pixels where star visible (keeps any texture/shadow)
vis = (yellow & (tray == 0))

rgba = np.dstack([star_rgb, (star_soft * 255).astype(np.uint8)])
ys, xs = np.where(star_soft > 0.02)
sy0, sy1, sx0, sx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
save('star', rgba[sy0:sy1, sx0:sx1], (fx0 + sx0, fy0 + sy0, fx0 + sx1, fy0 + sy1))
full_mask[fy0:fy1, fx0:fx1] |= cv2.dilate((star_hard | tray | (alpha_np[fy0:fy1, fx0:fx1] > 0.03)).astype(np.uint8), np.ones((61,61),np.uint8))

# ---- background: inpaint masked areas (at low res for smoothness)
m = cv2.dilate(full_mask * 255, np.ones((31, 31), np.uint8))
s = 4
small = cv2.resize(rgb, (W // s, H // s), interpolation=cv2.INTER_AREA)
msmall = cv2.resize(m, (W // s, H // s), interpolation=cv2.INTER_NEAREST)
msmall = cv2.dilate(msmall, np.ones((3, 3), np.uint8))
inp = cv2.inpaint(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), msmall, 12, cv2.INPAINT_TELEA)
inp = cv2.GaussianBlur(inp, (0, 0), 10)
inp = cv2.cvtColor(cv2.resize(inp, (W, H), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2RGB)
mf = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 8)[..., None]
bg = (rgb * (1 - mf) + inp * mf).astype(np.uint8)
Image.fromarray(bg).save(f'{out}/bg.jpg', quality=92)
json.dump(dict(W=W, H=H, layers=layers), open(f'{out}/layers.json', 'w'), indent=1)
print('ok', len(layers))
