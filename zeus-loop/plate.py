"""Builds the edited still: logo removed, ZEUS background text replaced by AURA.
Outputs (1920x1080): plate.png (final still), bust_mask.png, aura_text_mask.png"""
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC = '/root/.claude/uploads/962f7544-0e87-59aa-b9bd-688d44a85196/77ea59ba-image.jpg'
W, H = 1920, 1080
SX, SY = W / 1376, H / 768
FONT = 'BodoniModa%5.ttf'

orig = cv2.imread(SRC).astype(np.float32) / 255
oh, ow = orig.shape[:2]
bust_o = cv2.imread('rb_birefnet-general.png', 0).astype(np.float32) / 255
isn_o = cv2.imread('rb_isnet-general-use.png', 0).astype(np.float32) / 255

# ---------- 1. remove logo (orig res) ----------
img = orig.copy()
# subtitle line (y~143-163): replace strokes with pixels from just below (column/grid are vertical structures)
_hsv = cv2.cvtColor((orig * 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
sub = np.zeros((oh, ow), np.uint8); sub[141:166, 1045:1372] = 1
sub = (((_hsv[..., 2] / 255.0) > 0.42) & (sub > 0)).astype(np.uint8)
sub = cv2.dilate(sub, np.ones((5, 5), np.uint8)) * 1
sub[0:139] = 0
ysrc, xsrc = np.nonzero(sub)
off = np.where(xsrc > 1272, 34, 22)
img[ysrc, xsrc] = orig[np.minimum(ysrc + off, oh - 1), xsrc]
img = cv2.GaussianBlur(img, (0, 0), 0.8) * cv2.GaussianBlur(sub.astype(np.float32), (0, 0), 1.5)[..., None] + img * (1 - cv2.GaussianBlur(sub.astype(np.float32), (0, 0), 1.5)[..., None])
# mirror the left column capital onto the right column
L = img[0:175, 60:315][:, ::-1]                       # flipped left capital + shaft top
lc = 315 - 186 + 60                                    # flipped centre x within patch (approx)
scale = 1.06
L = cv2.resize(L, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
cx_patch = (315 - 186) * scale                         # centre of shaft in flipped patch
x0 = int(1196 - cx_patch); y0 = 13 - int(0 * scale)
ph, pw = L.shape[:2]
pm = np.zeros((oh, ow), np.float32)
cv2.ellipse(pm, (1196, 50), (120, 125), 0, 0, 360, 1, -1)
pm[0:60, 1080:1320] = 1
pm = cv2.GaussianBlur(pm, (0, 0), 9)
canvas = img.copy()
ys, xs = slice(max(0, y0), min(oh, y0 + ph)), slice(max(0, x0), min(ow, x0 + pw))
canvas[ys, xs] = L[ys.start - y0: ys.stop - y0, xs.start - x0: xs.stop - x0]
# match brightness of the right side (it is slightly lighter)
canvas = canvas * 1.05
img = img * (1 - pm[..., None]) + canvas * pm[..., None]

# inpaint leftover logo strokes outside the mirrored patch
hsv = cv2.cvtColor((orig * 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
Vv = hsv[..., 2] / 255.0
logo_box = np.zeros((oh, ow), np.uint8); logo_box[18:140, 1045:1372] = 1
strokes = ((Vv > 0.55) & (logo_box > 0)).astype(np.uint8)
strokes = cv2.dilate(strokes, np.ones((5, 5), np.uint8))
strokes = (strokes * (pm < 0.6)).astype(np.uint8)
u8 = (np.clip(img, 0, 1) * 255).astype(np.uint8)
u8 = cv2.inpaint(u8, strokes * 255, 7, cv2.INPAINT_TELEA)
img = u8.astype(np.float32) / 255

# ---------- 2. remove ZEUS text ----------
lum = cv2.cvtColor(orig, cv2.COLOR_BGR2GRAY)
bg = cv2.medianBlur((lum * 255).astype(np.uint8), 61).astype(np.float32) / 255
th = ((lum - bg) > 0.04).astype(np.uint8)
reg = np.zeros((oh, ow), np.uint8); reg[0:665, 355:1025] = 1
bd = cv2.dilate((bust_o > 0.25).astype(np.uint8), np.ones((5, 5), np.uint8))
txt = (((th > 0) | (isn_o > 0.35)) & (reg > 0)).astype(np.uint8)
txt = cv2.dilate(txt, np.ones((7, 7), np.uint8)) * (1 - bd)
# keep painted lightning outside the text columns untouched
u8 = (np.clip(img, 0, 1) * 255).astype(np.uint8)
u8 = cv2.inpaint(u8, txt * 255, 15, cv2.INPAINT_TELEA)
clean = u8.astype(np.float32) / 255
# texture back the smooth inpaint: cloud-like noise + grain
rng = np.random.default_rng(3)
n = cv2.resize(rng.normal(0, 1, (oh // 24, ow // 24)).astype(np.float32), (ow, oh), interpolation=cv2.INTER_CUBIC)
n += 0.5 * cv2.resize(rng.normal(0, 1, (oh // 8, ow // 8)).astype(np.float32), (ow, oh), interpolation=cv2.INTER_CUBIC)
tm = cv2.GaussianBlur(txt.astype(np.float32), (0, 0), 3)
clean = clean * (1 + 0.12 * n * tm)[..., None]

# ---------- 3. upscale to 1920x1080 ----------
def up(a, interp=cv2.INTER_LANCZOS4):
    return cv2.resize(a, (W, H), interpolation=interp)
cleanU = np.clip(up(clean), 0, 1)
origU = np.clip(up(orig), 0, 1)
bustU = np.clip(up(bust_o, cv2.INTER_CUBIC), 0, 1)
# also take logo removal into the bust-free "orig" (logo isn't near the bust)

# ---------- 4. draw AURA rows ----------
font = ImageFont.truetype(FONT, 100)
try:
    font.set_variation_by_axes([96, 560])   # opsz, wght
except Exception as e:
    print('variation', e)

def text_layer(word, top_px, cap_px, x_left, x_right):
    """returns float mask HxW with word rendered with cap height cap_px, fitted to [x_left,x_right]"""
    size = 400
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([96, 560])
    except Exception:
        pass
    bb = f.getbbox('H')
    cap = bb[3] - bb[1]
    size = int(size * cap_px / cap)
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([96, 560])
    except Exception:
        pass
    bb = f.getbbox(word)
    tw, th_ = bb[2] - bb[0], bb[3] - bb[1]
    im = Image.new('L', (tw + 40, th_ + 40), 0)
    ImageDraw.Draw(im).text((20 - bb[0], 20 - bb[1]), word, font=f, fill=255)
    a = np.array(im).astype(np.float32) / 255
    target_w = x_right - x_left
    a = cv2.resize(a, (int(a.shape[1] * target_w / tw), a.shape[0]), interpolation=cv2.INTER_AREA)
    out = np.zeros((H, W), np.float32)
    capH = f.getbbox('A')
    ox = int(x_left - 20 * target_w / tw); oy = int(top_px - 20)
    h_, w_ = a.shape
    yy0, xx0 = max(0, oy), max(0, ox)
    yy1, xx1 = min(H, oy + h_), min(W, ox + w_)
    out[yy0:yy1, xx0:xx1] = a[yy0 - oy:yy1 - oy, xx0 - ox:xx1 - ox]
    return out

cap = int(170 * SY)
xl, xr = int(345 * SX), int(1032 * SX)
rows = [  # (top orig y, opacity, is_back)
    (20, 0.38), (100, 1.0), (290, 1.0), (470, 0.32)]
col_full = np.array([0.80, 0.55, 0.78], np.float32)   # BGR lavender
col_back = np.array([0.62, 0.38, 0.58], np.float32)
# vertical gradient similar to the original (slightly brighter top of each row)
layer = cleanU.copy()
text_alpha_all = np.zeros((H, W), np.float32)
order = [0, 3, 2, 1]   # back rows first, row2 over row1
for k in order:
    top, op = rows[k]
    a = text_layer('AURA', int(top * SY), cap, xl, xr)
    grad = np.linspace(1.08, 0.88, H, dtype=np.float32)[:, None]
    col = col_full if op > 0.9 else col_back
    tex = 0.92 + 0.08 * cv2.GaussianBlur(np.random.default_rng(k).normal(0, 1, (H, W)).astype(np.float32), (0, 0), 2)
    c = col[None, None, :] * (grad * tex)[..., None]
    aa = (a * op)[..., None]
    layer = layer * (1 - aa) + c * aa
    text_alpha_all = np.maximum(text_alpha_all, a * op)

# soft shadow / glow of text into the clouds
plate = layer
# ---------- 5. bust back on top ----------
b3 = bustU[..., None]
plate = plate * (1 - b3) + origU * b3
plate = np.clip(plate, 0, 1)
cv2.imwrite('plate.png', (plate * 255).astype(np.uint8))
cv2.imwrite('bust_mask.png', (bustU * 255).astype(np.uint8))
cv2.imwrite('aura_text_mask.png', (text_alpha_all * (1 - bustU) * 255).astype(np.uint8))
print('done')
