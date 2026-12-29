"""Original emblem decals (RGBA). System Python with Pillow."""
from PIL import Image, ImageDraw, ImageFilter
import math, os
S = 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "decals")
def new(): im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def save(im, n): im.resize((512, 512), Image.LANCZOS).save(f"{OUT}/{n}.png")
def flatten(im, rgb):  # keep edge colour under transparent pixels
    bg = Image.new("RGBA", im.size, rgb+(0,)); bg.paste(im, (0, 0), im); a = im.split()[3]; bg.putalpha(a); return bg
def cross():
    im, d = new(); gold, red = (196, 148, 62, 255), (112, 20, 26, 255)
    def potent(cx, cy, r, t, g):
        for c, e in ((gold, g), (red, 0)):
            for w, h in ((r, t), (t, r)): d.rectangle([cx-w-e, cy-h-e, cx+w+e, cy+h+e], fill=c)
            b = t*2.5
            for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                x, y = cx+sx*r, cy+sy*r; w, h = (t*.85, b) if sx else (b, t*.85); d.rectangle([x-w-e, y-h-e, x+w+e, y+h+e], fill=c)
        for w, h in ((r, t), (t, r)): d.rectangle([cx-w, cy-h, cx+w, cy+h], fill=red)
    potent(512, 512, 380, 48, 13)
    for sx in (-1, 1):
        for sy in (-1, 1): potent(512+sx*215, 512+sy*215, 88, 19, 9)
    save(flatten(im, (150, 90, 50)), "cross")
def star(d, x, y, r, c, k=.22):
    d.polygon([(x+math.sin(i*math.pi/4)*(r if i % 2 == 0 else r*k)*(1 if i % 4 else 1.5), y-math.cos(i*math.pi/4)*(r if i % 2 == 0 else r*k)*(1 if i % 4 else 1.5)) for i in range(8)], fill=c)
def moon():
    im, d = new(); g, b = (176, 138, 74, 255), (74, 50, 42, 255)
    for y0 in (150, 300, 450):
        for w, c in ((34, b), (18, g)): d.line([(330, y0), (512, y0+150), (694, y0)], fill=c, width=w); d.line([(330, y0+150), (512, y0), (694, y0+150)], fill=c, width=w)
    for w, c in ((40, b), (22, g)):
        d.line([(300, 60), (330, 300), (512, 960)], fill=c, width=w, joint="curve"); d.line([(724, 60), (694, 300), (512, 960)], fill=c, width=w, joint="curve")
    m = Image.new("L", (S, S), 0); q = ImageDraw.Draw(m); q.ellipse([760, 250, 980, 470], fill=255); q.ellipse([815, 225, 1010, 420], fill=0); im.paste(g, (0, 0), m)
    m = Image.new("L", (S, S), 0); q = ImageDraw.Draw(m); q.ellipse([44, 250, 264, 470], fill=255); q.ellipse([14, 225, 209, 420], fill=0); im.paste(g, (0, 0), m)
    for x, y, r in ((930, 200, 34), (90, 200, 34), (800, 590, 40), (224, 590, 40), (870, 760, 28), (150, 760, 28)): star(d, x, y, r, g)
    save(flatten(im, (150, 115, 70)), "moon")
def wings():
    """Original spread-wing sunburst crest."""
    im, d = new(); g, hi, lo = (190, 140, 58, 255), (236, 200, 120, 255), (92, 58, 24, 255)
    for s in (-1, 1):
        for i in range(9):
            a = math.radians(8+i*11.5); L = 470-i*32; x0, y0 = 512+s*60, 430+i*9; x1, y1 = x0+s*math.cos(a)*L, y0-120+math.sin(a)*L*.95
            n = (-(y1-y0), x1-x0); k = 23/math.hypot(*n); n = (n[0]*k, n[1]*k)
            for c, e in ((lo, 1.5), (g, 1.), (hi, .32)): d.polygon([(x0-n[0]*e, y0-n[1]*e), ((x0+x1*2)/3-n[0]*e*1.2, (y0+y1*2)/3-n[1]*e*1.2), (x1, y1), ((x0+x1*2)/3+n[0]*e*1.2, (y0+y1*2)/3+n[1]*e*1.2), (x0+n[0]*e, y0+n[1]*e)], fill=c)
    for i in range(7):
        a = math.radians(90+(i-3)*13); d.polygon([(490, 620), (534, 620), (512+math.cos(a)*300, 600+math.sin(a)*300)], fill=g if i % 2 else hi)
    for r, c in ((120, lo), (104, g), (66, (70, 10, 14, 255)), (40, (200, 40, 34, 255))): d.ellipse([512-r, 500-r, 512+r, 500+r], fill=c)
    star(d, 512, 330, 90, hi, .3); save(flatten(im, (150, 105, 45)), "wings")
def sigil():
    im, d = new(); g, hi, p = (186, 142, 66, 255), (240, 208, 130, 255), (120, 40, 190, 255)
    d.polygon([(512, 990), (120, 560), (60, 120), (300, 40), (512, 240), (724, 40), (964, 120), (904, 560)], fill=(70, 46, 22, 255))
    d.polygon([(512, 940), (160, 545), (105, 150), (290, 90), (512, 300), (734, 90), (919, 150), (864, 545)], fill=g)
    d.polygon([(512, 860), (240, 540), (200, 240), (512, 420), (824, 240), (784, 540)], fill=(38, 26, 40, 255))
    d.polygon([(512, 760), (400, 560), (512, 460), (624, 560)], fill=p); star(d, 512, 590, 70, (226, 170, 255, 255), .3)
    for s in (-1, 1): d.line([(512+s*330, 200), (512+s*300, 540), (512, 900)], fill=hi, width=16, joint="curve")
    save(flatten(im, (130, 95, 50)), "sigil")
cross(); moon(); wings(); sigil()
