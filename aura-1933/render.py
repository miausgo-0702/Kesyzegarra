import numpy as np, cv2, subprocess, math, random
from PIL import Image, ImageDraw, ImageFont
W,H,FPS,DUR=1080,1920,30,15.0
N=int(FPS*DUR)
F="fonts/"
def pf(size,w=400,italic=False):
    f=ImageFont.truetype(F+("PlayfairDisplay-Italic%5Bwght%5D.ttf" if italic else "PlayfairDisplay%5Bwght%5D.ttf"),size)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
def pp(size,w="Light"): return ImageFont.truetype(F+f"Poppins-{w}.ttf",size)
clean=np.array(Image.open("work/clean.png")).astype(np.float32)/255
fg=(np.array(Image.open("work/fg.png")).astype(np.float32)/255)[...,None]
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
vign=np.clip(1-0.55*(((xx-W/2)/(W*0.75))**2+((yy-H*0.42)/(H*0.7))**2),0.25,1)[...,None]

def cover(im,w,h):
    s=max(w/im.width,h/im.height); im=im.resize((int(im.width*s+.5),int(im.height*s+.5)),Image.LANCZOS)
    x=(im.width-w)//2; y=(im.height-h)//2; return im.crop((x,y,x+w,y+h))
# PAST: sepia, aged
past=Image.open("work/past.jpg").convert("RGB").crop((0,330,895,1560))
pb=cover(past,int(W*1.15),int(H*1.15))
a=np.array(pb).astype(np.float32)/255
g=a@np.array([.3,.59,.11],np.float32)
g=np.clip((g-0.08)*1.25,0,1)
sep=np.stack([g*1.0,g*0.82,g*0.58],-1)+np.array([.06,.035,.0])
sep=cv2.GaussianBlur(sep,(0,0),1.6)
PAST=np.clip(sep*0.72,0,1).astype(np.float32)
# PRESENT: neon, upscaled
pr=Image.open("work/present.jpg").convert("RGB")
back=np.array(cover(pr,int(W*1.15),int(H*1.15))).astype(np.float32)/255
back=cv2.GaussianBlur(back,(0,0),30)*0.45
top=pr.resize((int(W*1.15),int(pr.height*W*1.15/pr.width)),Image.LANCZOS)
t=np.array(top).astype(np.float32)/255
t=cv2.GaussianBlur(t,(0,0),2.2)
hsv=cv2.cvtColor(t,cv2.COLOR_RGB2HSV); hsv[...,1]=np.clip(hsv[...,1]*1.35,0,1); t=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
PRES=back.copy(); oy=int(H*0.13); h2=min(t.shape[0],PRES.shape[0]-oy)
ramp=np.clip(np.minimum(np.arange(h2),h2-np.arange(h2))/140,0,1)[:,None,None]
PRES[oy:oy+h2]=PRES[oy:oy+h2]*(1-ramp)+t[:h2]*ramp
# bloom the neon
bright=np.clip(PRES-0.55,0,1); PRES=np.clip(PRES*0.78+cv2.GaussianBlur(bright,(0,0),25)*1.8+cv2.GaussianBlur(bright,(0,0),6)*0.8,0,1).astype(np.float32)

def kb(img,t,z0,z1,dx=0,dy=0):
    z=z0+(z1-z0)*t; h,w=img.shape[:2]
    M=np.float32([[z,0,(W-w*z)/2+dx],[0,z,(H-h*z)/2+dy]])
    return cv2.warpAffine(img,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)

rng=np.random.default_rng(3)
GR=[cv2.resize(rng.normal(0,1,(H//2,W//2)).astype(np.float32),(W,H))[...,None] for _ in range(8)]
def clamp(x,a=0,b=1): return max(a,min(b,x))
def ease(x): x=clamp(x); return x*x*(3-2*x)
def eo(x): x=clamp(x); return 1-(1-x)**3
def win(t,a,b,fi=.5,fo=.5): return ease((t-a)/fi)*(1-ease((t-(b-fo))/fo)) if fo>0 else ease((t-a)/fi)

BIG=pf(330,400); IT=pp(110,"ExtraLight"); LAB=pp(30,"Regular"); SM=pp(34,"Light")
HEAD=pf(54,800); SUB=pf(36,400); ADDR=pp(34,"Light"); BRAND=pp(34,"Medium")
CELL=[128,168,168,168]
def odo(draw_layer,vals,x,y,alpha,blur_rows=None):
    """vals: float digit positions per cell"""
    cx=x
    for i,v in enumerate(vals):
        cw=CELL[i]; base=math.floor(v); fr=v-base
        cell=Image.new("L",(cw+40,520),0); d=ImageDraw.Draw(cell)
        for k,off in ((0,-fr),(1,1-fr)):
            ch=str(int(base+k)%10)
            bw=d.textlength(ch,font=BIG)
            d.text(((cw+40-bw)/2,40+off*340),ch,font=BIG,fill=int(255*alpha))
        sp=abs(blur_rows[i]) if blur_rows else 0
        if sp>0.02:
            c=np.array(cell).astype(np.float32); k=int(min(60,sp*60))*2+1
            c=cv2.GaussianBlur(c,(1,k),0); cell=Image.fromarray(c.astype(np.uint8))
        # clip to window
        m=Image.new("L",cell.size,0); ImageDraw.Draw(m).rectangle((0,140,cell.width,470),fill=255)
        from PIL import ImageChops
        cell=ImageChops.multiply(cell,m)
        draw_layer.paste(Image.new("L",cell.size,255),(cx-20,y-40),cell) if False else None
        L=draw_layer; L.paste(255,(cx-20,y-40),cell) if False else None
        yield cell,(cx-20,y-40)
        cx+=cw
def spaced(d,xy,txt,font,fill,sp):
    x,y=xy
    for ch in txt:
        d.text((x,y),ch,font=font,fill=fill); x+=d.textlength(ch,font=font)+sp
def spw(d,txt,font,sp): return sum(d.textlength(c,font=font)+sp for c in txt)-sp

def digits_at(t):
    a=[1,9,3,3]; b=[2,0,2,6]
    # forward roll 4.8-6.3 with extra spins, back roll 9.0-9.9
    def roll(t0,t1,src,dst,spins):
        out=[];spd=[]
        for i in range(4):
            s0=t0+i*0.12; s1=t1-(3-i)*0.0
            p=ease((t-s0)/(s1-s0)); 
            tot=((dst[i]-src[i])%10)+10*spins[i]
            out.append(src[i]+tot*p)
            dp=(ease((t+1/FPS-s0)/(s1-s0))-p)*tot; spd.append(dp)
        return out,spd
    if t<9.0: return roll(4.8,6.3,a,b,[1,2,2,3])
    return roll(9.0,9.9,b,a,[0,1,1,1])

def text_layers(t):
    """returns (white layer L, neon layer L, cream tint flag)"""
    L=Image.new("L",(W,H),0); NE=Image.new("L",(W,H),0)
    d=ImageDraw.Draw(L); dn=ImageDraw.Draw(NE)
    # brand
    ab=win(t,0.4,DUR+1,0.8,0)
    if ab>0: spaced(dn,(62,152),"AURA BAR",BRAND,int(255*ab),11)
    # labels
    lp=win(t,1.3,5.0,0.6,0.4); lq=win(t,6.2,9.0,0.5,0.4)
    if lp>0: spaced(d,(66,860+int(20*(1-lp))),"EL PASADO  ·  CLUB SOCIAL",LAB,int(230*lp),6)
    if lq>0: spaced(dn,(66,860+int(20*(1-lq))),"EL PRESENTE  ·  AURA BAR",LAB,int(255*lq),6)
    # big year
    ya=win(t,1.6,DUR+1,0.9,0)
    vals,spd=digits_at(t)
    layers=[]
    if ya>0:
        for cell,pos in odo(None,vals,58,930,ya,spd): L.paste(255,pos,cell) if False else layers.append((cell,pos))
        for cell,pos in layers:
            base=L.crop((pos[0],pos[1],pos[0]+cell.width,pos[1]+cell.height))
            from PIL import ImageChops
            L.paste(ImageChops.lighter(base,cell),pos)
    # sub lines under year
    s1=win(t,2.4,4.8,0.7,0.4)
    if s1>0: d.text((175,1262-int(15*(1-s1))),"desde",font=IT,fill=int(255*s1))
    s2=win(t,6.6,8.8,0.6,0.4)
    if s2>0: d.text((175,1262-int(15*(1-s2))),"hoy",font=IT,fill=int(255*s2))
    s3=win(t,10.0,DUR+1,0.9,0)
    if s3>0:
        # write-on reveal from left
        tmp=Image.new("L",(W,200),0); ImageDraw.Draw(tmp).text((175,0),"de autor",font=IT,fill=255)
        rv=int(W*eo((t-10.0)/1.2)); m=Image.new("L",(W,200),0); ImageDraw.Draw(m).rectangle((0,0,rv,200),fill=255)
        from PIL import ImageChops
        tmp=ImageChops.multiply(tmp,m); tmp=tmp.point(lambda v:int(v*s3))
        L.paste(ImageChops.lighter(L.crop((0,1262,W,1462)),tmp),(0,1262))
    # info block
    for i,(txt,font,y,t0,neon) in enumerate([
        ("Hay años que",HEAD,1360,11.0,0),("no se olvidan.",HEAD,1424,11.15,0),
        ("+ un trago con historia",SUB,1510,11.6,0),("+ servido en Aura",SUB,1556,11.75,0),
        ("Belgrano 169 · La Banda",ADDR,1650,12.3,1)]):
        a=win(t,t0,DUR+1,0.6,0)
        if a>0: (dn if neon else d).text((630+int(30*(1-a)),y),txt,font=font,fill=int(255*a))
    return L,NE

def comp_text(fr,L,NE,col,ncol):
    l=np.array(L).astype(np.float32)[...,None]/255
    n=np.array(NE).astype(np.float32)[...,None]/255
    glow=cv2.GaussianBlur(n[...,0],(0,0),9)[...,None]
    fr=fr*(1-l)+np.array(col,np.float32)*l
    fr=np.clip(fr+glow*np.array(ncol,np.float32)*0.9,0,1)
    fr=fr*(1-n)+np.array([.93,.88,1.0],np.float32)*n
    return fr

ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
    "-c:v","libx264","-preset","slow","-crf","17","-pix_fmt","yuv420p","work/video_noaudio.mp4"],stdin=subprocess.PIPE)
CX,CY=575,1000
random.seed(7)
for f in range(N):
    t=f/FPS
    # backgrounds
    pz=clamp(t/7); bp=kb(PAST,pz,0.88,0.95,0,-250)
    flick=1+0.06*math.sin(t*37)+0.04*math.sin(t*91)
    bp=bp*flick
    if t>=4.0:
        qz=clamp((t-4)/11); bq=kb(PRES,qz,0.98,0.88,0,0)
        pulse=1+0.05*math.sin(t*6.0); bq=bq*pulse
    # radial wipe 5.2-6.5
    p=eo((t-5.25)/1.25)
    if t<5.25: bg=bp
    elif p>=1: bg=bq
    else:
        r=p*1500
        dist=np.sqrt((xx-CX)**2+(yy-CY)**2)
        m=np.clip((r-dist)/60,0,1)[...,None]
        ring=np.exp(-((dist-r)/(28))**2)[...,None]
        bg=bp*(1-m)+bq*m+ring*np.array([.75,.45,1.0],np.float32)*1.4*(1-p*0.5)
    # sepia film scratches in past
    if t<5.8:
        k=1-ease((t-5.0)/0.8)
        for _ in range(2):
            if random.random()<0.5:
                x=random.randint(0,W-1); bg[:,x:x+2]=bg[:,x:x+2]*(1-0.35*k)+0.35*k*0.9
    bg=bg*vign
    fr=clean*fg+bg*(1-fg)
    # purple rim light on glass in present
    if t>5.6:
        e=ease((t-5.6)/1.0)
        rim=np.clip(cv2.GaussianBlur(fg[...,0],(0,0),12)-fg[...,0]*0.9,0,1)[...,None]
        fr=fr+rim*np.array([.55,.25,.9],np.float32)*0.5*e
    # text
    L,NE=text_layers(t)
    cream=np.array([1.0,.94,.82]) if t<5.6 else np.array([1,1,1])
    fr=comp_text(fr,L,NE,cream,[.6,.3,1.0])
    # glitch around transition
    gi=math.exp(-((t-5.55)/0.38)**2)
    gi+=0.5*math.exp(-((t-9.3)/0.18)**2)
    if gi>0.03:
        out=fr.copy()
        sh=int(14*gi)
        out[...,0]=np.roll(fr[...,0],sh,1); out[...,2]=np.roll(fr[...,2],-sh,1)
        for _ in range(int(10*gi)):
            y0=random.randint(0,H-60); hh=random.randint(8,90); dx=random.randint(-80,80)
            out[y0:y0+hh]=np.roll(out[y0:y0+hh],int(dx*gi),1)
        fr=out
    # flash at impact
    fl=math.exp(-((t-5.6)/0.07)**2)*0.75 + math.exp(-((t-9.85)/0.06)**2)*0.25
    fr=fr+fl*np.array([.95,.85,1.0],np.float32)
    # grade/grain
    gamt=0.07 if t<5.6 else 0.035
    fr=fr+GR[f%8]*gamt*0.5
    if t<5.6:  # warm cast before
        fr=fr*np.array([1.03,1.0,0.93],np.float32)
    # fade in/out
    fade=ease(t/0.8)*(1-ease((t-(DUR-0.6))/0.6))
    fr=np.clip(fr*fade,0,1)
    ff.stdin.write((fr*255).astype(np.uint8).tobytes())
    if f%60==0: print(f,flush=True)
ff.stdin.close(); ff.wait()
