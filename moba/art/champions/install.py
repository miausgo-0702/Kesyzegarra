"""Install built champions: pack models, compose roster art and pin hashes.
System Python: install.py <bake dir> [weapons dir]"""
import sys, os, json, hashlib, subprocess, shutil
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from pack_glb import pack
src = sys.argv[1]; ROOT = os.path.abspath(os.path.dirname(__file__)+"/../.."); A = ROOT+"/client/assets"
CAST = {"set01-warrior": ("warrior", (150, 40, 44), "Crusader King"), "set01-mage": ("mage", (112, 62, 200), "Amethyst Channeler"), "set01-ranger": ("ranger", (196, 40, 36), "Crimson Archer"),
        "set01-healer": ("cleric", (70, 170, 180), "Moonlit Oracle"), "set01-warden": ("warden", (180, 32, 40), "Eagle Marshal")}
def backdrop(w, h, tint):
    y, x = np.mgrid[0:h, 0:w]; d = np.hypot((x-w*.5)/w, (y-h*.36)/h); g = np.exp(-(d*2.5)**2)[..., None]; base = np.array([16, 19, 31.])+(1-y/h)[..., None]*np.array([9, 12, 20.])
    im = base+g*np.array(tint)*.78; r = np.random.default_rng(3); a = np.arctan2(y-h*.3, x-w*.5); im += (np.sin(a*17+np.sin(a*5)*2)*.5+.5)[..., None]*g*18+r.normal(0, 1.4, (h, w, 1)); return Image.fromarray(np.uint8(np.clip(im, 0, 255)))
def compose(slug, w, h, crop, tint):
    p = Image.open(f"{src}/{slug}_portrait.png").crop(crop).resize((w, h), Image.LANCZOS); b = backdrop(w, h, tint); al = p.split()[3]
    halo = Image.new("RGB", (w, h), tuple(min(255, int(c*1.35)+30) for c in tint)); b.paste(halo, (0, 0), al.filter(ImageFilter.GaussianBlur(w/28)).point(lambda v: int(v*.5))); b.paste(p, (0, 0), p); return b
SOURCE = "https://github.com/makehumancommunity/makehuman"  # CC0 body the champions grow from
sha = lambda f: hashlib.sha256(open(f, "rb").read()).hexdigest()
man = json.load(open(A+"/avatars/manifest.json")); pol = json.load(open(A+"/config/asset_policy.json"))
for slug, (cls, tint, title) in CAST.items():
    if not os.path.exists(f"{src}/{slug}_portrait.png"): print("skip", slug); continue
    pack(src, slug, f"{A}/avatars/{slug}.glb"); compose(slug, 512, 512, (64, 90, 704, 730), tint).save(f"{A}/avatars/{slug}.jpg", quality=92)
    compose(slug, 320, 242, (54, 130, 714, 629), tint).save(f"{A}/ui/hero-portraits/{cls}.webp", quality=90)
    for a in man["avatars"]:
        if a["slug"] == slug: a["author"] = "Grieta Eterna"; a["collection"] = "Grieta Eterna"; a["source_url"] = SOURCE
    e = pol["approved_original_models"].get(f"avatars/{slug}.glb") or pol["approved_actor_models"].get(f"avatars/{slug}.glb")
    e.update(sha256=sha(f"{A}/avatars/{slug}.glb"), author="Grieta Eterna", source="art/champions", source_url=SOURCE)
for key in [k for k in pol["approved_original_models"] if k.startswith("weapons/")]: del pol["approved_original_models"][key]
if len(sys.argv) > 2:
    wm = json.load(open(A+"/weapons/manifest.json")); names = {"forge-sword": "Crusader Longsword", "verdant-bow": "Crimson Thornbow", "crimson-sabre": "Crimson Sabre"}
    for wid, name in names.items():
        f = f"{A}/weapons/{wid}.glb"; shutil.copy(f"{sys.argv[2]}/{wid}.glb", f); it = next((i for i in wm["items"] if i["id"] == wid), None)
        if it is None: it = json.loads(json.dumps(wm["items"][0])); it.update(id=wid, model=f"weapons/{wid}.glb", approved_classes=["warden"]); wm["items"].append(it)
        it.update(name=name, sha256=sha(f)); pol["approved_skill_models"][f"weapons/{wid}.glb"] = dict(sha256=sha(f), source="art/champions/weapons.py", provenance="original project-authored geometry", license="CC-BY-4.0")
    json.dump(wm, open(A+"/weapons/manifest.json", "w"), indent=2, ensure_ascii=False); open(A+"/weapons/manifest.json", "a").write("\n")
for d, f in ((man, "/avatars/manifest.json"), (pol, "/config/asset_policy.json")):
    json.dump(d, open(A+f, "w"), indent=2, ensure_ascii=False); open(A+f, "a").write("\n")
# Hero select and home art: busts on the roster atlas, two full figures on the terrace.
def bust(slug, w, h):
    p = Image.open(f"{src}/{slug}_portrait.png").convert("RGBA").crop((54, 170, 714, 170+int(660*h/w))).resize((w*2, h*2), Image.LANCZOS)
    a = np.asarray(p).astype(float); y = np.linspace(0, 1, h*2)[:, None]; a[..., 3] *= np.clip((1-y)/.22, 0, 1)*np.clip((1-np.abs(np.linspace(-1, 1, w*2)))/.16, 0, 1); a[..., :3] = 255*(a[..., :3]/255)**.86
    return Image.fromarray(np.uint8(a)).resize((w, h), Image.LANCZOS)
atlas = Image.open(A+"/ui/terrace/roster-figures.png").convert("RGBA")
for i, slug in enumerate(CAST):
    x, y = (i % 4)*368, (i//4)*184; atlas.paste((0, 0, 0, 0), (x, y, x+368, y+184)); atlas.alpha_composite(bust(slug, 224, 182), (x+72, y+2))
atlas.save(A+"/ui/terrace/roster-figures.png", optimize=True)
for name, (w, h) in {"warrior": (1254, 1254), "mage": (1136, 1384)}.items():
    p = Image.open(f"{src}/set01-{name}_full.png").convert("RGBA"); p = p.crop(p.getchannel("A").getbbox()); k = min(w*.96/p.width, h*.98/p.height); p = p.resize((int(p.width*k), int(p.height*k)), Image.LANCZOS)
    c = Image.new("RGBA", (w, h)); c.alpha_composite(p, ((w-p.width)//2, h-p.height)); c.save(f"{A}/ui/terrace/lead-{name}.webp", quality=90)
