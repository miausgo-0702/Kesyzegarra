"""Launcher icons from the emblem: icon.py emblem.jpg mobile/android/res PREVIEW_DIR (run at the repository root)."""
import sys,numpy as np
from PIL import Image,ImageFilter,ImageDraw
src=Image.open(sys.argv[1]).convert("RGB").resize((1024,1024),Image.LANCZOS)
# The art keeps the wing tips inside the round mask: it fills 70 of the 108 dp.
N=1620; k=int(N*70/108); a=(N-k)//2
art=np.asarray(src.resize((k,k),Image.LANCZOS),float)
bg=np.pad(art,((a,N-k-a),(a,N-k-a),(0,0)),mode="edge")
soft=np.asarray(Image.fromarray(bg.astype("uint8")).filter(ImageFilter.GaussianBlur(60)),float)
y,x=np.mgrid[:N,:N]; d=np.maximum(abs(x-N/2),abs(y-N/2)); w=np.clip((k/2-d)/40,0,1)[...,None]
full=Image.fromarray((bg*w+soft*(1-w)).astype("uint8")); full.save(sys.argv[3]+"/full.png")
res=sys.argv[2]
for n,s in dict(mdpi=1,hdpi=1.5,xhdpi=2,xxhdpi=3,xxxhdpi=4).items():
    p=f"{res}/mipmap-{n}/"
    full.resize((int(108*s),)*2,Image.LANCZOS).save(p+"ic_launcher_foreground.png",optimize=True)
    c=N*18//108; full.crop((c,c,N-c,N-c)).resize((int(48*s),)*2,Image.LANCZOS).save(p+"ic_launcher.png",optimize=True)
src.save("mobile/ios/Assets.xcassets/AppIcon.appiconset/AppIcon.png")
c=N*18//108; v=full.crop((c,c,N-c,N-c)).resize((432,432),Image.LANCZOS); sh=Image.new("RGB",(900,450),(235,235,235))
for i,m in enumerate(("e","r")):
    M=Image.new("L",(432,432),0); D=ImageDraw.Draw(M); D.ellipse((0,0,431,431),fill=255) if m=="e" else D.rounded_rectangle((0,0,431,431),100,fill=255)
    sh.paste(v,(9+i*448,9),M)
sh.save(sys.argv[3]+"/icon.png")
