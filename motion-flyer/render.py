import numpy as np, subprocess, math, sys
from PIL import Image, ImageFilter
from regions import R, SPOTS
W,H,FPS,DUR=1080,1920,30,12.0
NF=int(DUR*FPS)
OUT=sys.argv[1] if len(sys.argv)>1 else 'out.mp4'
ONLY=[int(a) for a in sys.argv[2:]]  # debug frames

base_im=Image.open('base.png').convert('RGB')
base=np.asarray(base_im).astype(np.float32)/255
blur=np.asarray(base_im.filter(ImageFilter.GaussianBlur(16))).astype(np.float32)/255

def clamp(x,a=0,b=1): return max(a,min(b,x))
def prog(t,a,b): return clamp((t-a)/(b-a))
def eo(x): return 1-(1-x)**3
def back(x,s=1.9): x-=1; return 1+(s+1)*x**3+s*x**2
def smooth(e0,e1,x): x=np.clip((x-e0)/(e1-e0),0,1); return x*x*(3-2*x)

Y,X=np.mgrid[0:H,0:W].astype(np.float32)

# ---------- plant sway mask ----------
m=np.zeros((H,W),np.float32)
side=np.clip((np.abs(X-540)-230)/200,0,1)          # outer sides
m=np.maximum(m, side*(Y<700))                        # top palms + truss sides
m=np.maximum(m, side*((Y>690)&(Y<1610))*np.clip((np.abs(X-540)-470)/40,0,1)*0.6)  # thin outer edge beside dancers
bot=(Y>1600)
m=np.maximum(m, bot*np.clip((np.abs(X-540)-200)/120,0,1))
m=np.maximum(m, (Y>1825)*1.0)
for k in ('spons','addr','logo','tag','date','show'):
    x0,y0,x1,y1=R[k]; m[y0-6:y1+6,x0-6:x1+6]=0
# dancers protection
m[700:1600,60:1020]=0
mi=Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(25))
SWAY=np.asarray(mi).astype(np.float32)/255

def warp(img,t):
    ph=np.where(X<540,0.0,1.7)
    dx=SWAY*(7*np.sin(2*np.pi*0.33*t+Y*0.006+ph)+3*np.sin(2*np.pi*0.8*t+Y*0.017+X*0.01))
    dy=SWAY*(2.5*np.sin(2*np.pi*0.45*t+X*0.01+ph))
    xs=np.clip(X-dx,0,W-1.001); ys=np.clip(Y-dy,0,H-1.001)
    x0=xs.astype(np.int32); y0=ys.astype(np.int32); fx=(xs-x0)[...,None]; fy=(ys-y0)[...,None]
    a=img[y0,x0];b=img[y0,x0+1];c=img[y0+1,x0];d=img[y0+1,x0+1]
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy

# ---------- beams (half res) ----------
h2,w2=H//2,W//2
Yh,Xh=np.mgrid[0:h2,0:w2].astype(np.float32)
beam_geo=[]
for i,(sx,sy) in enumerate(SPOTS):
    dx=Xh-sx/2; dy=Yh-sy/2
    ang=np.arctan2(dx,dy); dist=np.sqrt(dx*dx+dy*dy)
    fall=np.exp(-dist/520)*(1-np.exp(-dist/15))*(dy>0)
    beam_geo.append((ang,fall))
BCOL=[np.array(c,np.float32)/255 for c in [(170,90,255),(110,150,255),(230,120,255),(230,120,255),(110,150,255),(170,90,255)]]
BASEA=[0.55,0.3,0.15,-0.15,-0.3,-0.55]
SPOT_ON=[0.25,0.4,0.55,0.55,0.4,0.25]

def beams(t):
    acc=np.zeros((h2,w2,3),np.float32)
    for i,(ang,fall) in enumerate(beam_geo):
        on=prog(t,SPOT_ON[i],SPOT_ON[i]+0.12)
        if on<=0: continue
        flash=1+2.0*math.exp(-((t-SPOT_ON[i]-0.1)/0.08)**2)
        a=BASEA[i]+0.32*math.sin(2*np.pi*0.18*t+i*1.3)
        w=0.075+0.015*math.sin(t*1.1+i)
        flick=0.85+0.15*math.sin(t*7+i*2)
        inten=np.exp(-((ang-a)/w)**2)*fall
        core=np.exp(-((ang-a)/(w*0.3))**2)*fall
        acc+=(inten*0.55+core*0.35)[...,None]*BCOL[i]*on*flash*flick
    im=Image.fromarray((np.clip(acc,0,1)*255).astype(np.uint8)).resize((W,H),Image.BILINEAR)
    return np.asarray(im).astype(np.float32)/255

def radial(cx,cy,r):
    return np.exp(-(((X-cx)**2+(Y-cy)**2)/(2*r*r)))
SPOTGLOW=[radial(x,y,22) for x,y in SPOTS]
SPOTHALO=[radial(x,y,70) for x,y in SPOTS]
SIDE=[(62,1418),(160,1418),(922,1418),(1020,1414)]
SIDEGLOW=[radial(x,y,40) for x,y in SIDE]
STREAK=[np.exp(-((Y-y)**2)/(2*3**2))*np.exp(-np.abs(X-x)/90) for x,y in SPOTS]

# ---------- glows of text ----------
def lum(a): return a[...,0]*0.3+a[...,1]*0.59+a[...,2]*0.11
def glow_layer(key,thr,rad,tint):
    x0,y0,x1,y1=R[key]; g=np.zeros((H,W,3),np.float32)
    c=base[y0:y1,x0:x1]; mk=smooth(thr,thr+0.15,lum(c))[...,None]
    g[y0:y1,x0:x1]=mk*np.array(tint,np.float32)
    im=Image.fromarray((g*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))
    return np.asarray(im).astype(np.float32)/255
GLOW_LOGO=glow_layer('logo',0.7,18,(0.85,0.5,1.0))
GLOW_SHOW=glow_layer('show',0.55,14,(1.0,0.8,0.35))

# ---------- overlays ----------
def feather_crop(key,f=10):
    x0,y0,x1,y1=R[key]; c=base_im.crop((x0,y0,x1,y1)).convert('RGBA')
    w,h=c.size; a=np.ones((h,w),np.float32)
    ramp=lambda n: np.clip(np.arange(n)/f,0,1)
    a*=np.minimum(ramp(w),ramp(w)[::-1])[None,:]; a*=np.minimum(ramp(h),ramp(h)[::-1])[:,None]
    arr=np.asarray(c).copy(); arr[...,3]=(a*255).astype(np.uint8)
    return arr
CROPS={k:feather_crop(k) for k in R}
def textalpha(key,mode):
    arr=CROPS[key]; c=arr[...,:3].astype(np.float32)/255
    v=smooth(0.45,0.72,lum(c)) if mode=='lum' else smooth(0.62,0.82,c.min(-1))
    arr[...,3]=(arr[...,3]*v).astype(np.uint8)
for k in ('logo','tag','date','show'): textalpha(k,'lum')
for k in ('n1','n2','n3'): textalpha(k,'white')
HOLEFILL=np.asarray(base_im.filter(ImageFilter.GaussianBlur(28))).astype(np.float32)/255*0.6
HOLES={}
for k in ('n1','n2','n3','acad','spons','addr'):
    x0,y0,x1,y1=R[k]; mk=np.zeros((H,W),np.float32); mk[y0:y1,x0:x1]=1
    HOLES[k]=(np.asarray(Image.fromarray((mk*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(np.float32)/255)[...,None]
TEXTMASK={k:smooth(0.6,0.8,lum(CROPS[k][...,:3].astype(np.float32)/255)) for k in ('logo','show','date')}

def shine(key,t,t0,dur=0.9):
    arr=CROPS[key].astype(np.float32)
    p=(t-t0)/dur
    if 0<p<1:
        h,w=arr.shape[:2]; yy,xx=np.mgrid[0:h,0:w]
        pos=-150+p*(w+300); band=np.exp(-(((xx+yy*0.5)-pos)/35)**2)
        arr[...,:3]+= (band*TEXTMASK[key])[...,None]*255*0.9
    return np.clip(arr,0,255).astype(np.uint8)

# anim spec: key -> (start, end, kind)
ANIM={'logo':(0.6,1.25,'neon'),'tag':(1.1,1.5,'left'),'date':(1.2,1.6,'right'),'show':(1.5,1.95,'pop'),
      'n1':(2.3,2.75,'up'),'n2':(2.45,2.9,'up'),'n3':(2.6,3.05,'up'),'acad':(2.85,3.3,'zoom'),
      'spons':(3.1,3.55,'up'),'addr':(3.3,3.75,'up')}
SHINES={'logo':[4.0,7.2,10.4],'show':[4.5,7.7,10.9],'date':[5.0,8.2]}

def place(frame_im,key,t):
    s,e,kind=ANIM[key]; p=prog(t,s,e)
    if p<=0: return
    arr=CROPS[key]
    for ts in SHINES.get(key,[]):
        if ts<t<ts+0.9: arr=shine(key,t,ts)
    im=Image.fromarray(arr); x0,y0,x1,y1=R[key]; w,h=im.size
    alpha=1; sc=1; ox=oy=0
    if kind=='neon':
        sc=1.25-0.25*eo(p); alpha=p if p>0.5 else (p*2 if int(t*30)%3 else 0.15)
    elif kind=='left': ox=-260*(1-eo(p)); alpha=p
    elif kind=='right': ox=260*(1-eo(p)); alpha=p
    elif kind=='pop': sc=0.4+0.6*back(p); alpha=min(1,p*2)
    elif kind=='up': oy=70*(1-eo(p)); alpha=p
    elif kind=='zoom': sc=0.75+0.25*back(p,1.4); alpha=min(1,p*1.6)
    if sc!=1:
        nw,nh=max(1,int(w*sc)),max(1,int(h*sc)); im=im.resize((nw,nh),Image.BICUBIC)
        ox+=(w-nw)/2; oy+=(h-nh)/2
    if alpha<1:
        a=np.asarray(im).copy(); a[...,3]=(a[...,3]*alpha).astype(np.uint8); im=Image.fromarray(a)
    frame_im.alpha_composite(im,(int(x0+ox),int(y0+oy)))

# ---------- particles ----------
rng=np.random.default_rng(7)
NP=90
P=dict(x=rng.uniform(0,W,NP),y=rng.uniform(0,H,NP),v=rng.uniform(25,90,NP),s=rng.uniform(1.5,5,NP),
       ph=rng.uniform(0,6.28,NP),sw=rng.uniform(10,40,NP),c=rng.integers(0,3,NP))
PCOL=[np.array(c,np.float32) for c in [(1,0.82,0.4),(0.8,0.55,1),(1,1,1)]]
def particles(frame,t,amt):
    for i in range(NP):
        x=(P['x'][i]+P['sw'][i]*math.sin(t*0.8+P['ph'][i]))%W
        y=(P['y'][i]-P['v'][i]*t)%H
        s=P['s'][i]; r=int(s*4)
        xi,yi=int(x),int(y)
        xa,xb,ya,yb=max(0,xi-r),min(W,xi+r+1),max(0,yi-r),min(H,yi+r+1)
        if xa>=xb or ya>=yb: continue
        tw=0.5+0.5*math.sin(t*3+P['ph'][i]*3)
        g=np.exp(-(((X[ya:yb,xa:xb]-x)**2+(Y[ya:yb,xa:xb]-y)**2)/(2*s*s)))
        frame[ya:yb,xa:xb]+=g[...,None]*PCOL[P['c'][i]]*0.8*tw*amt

PEOPLE=(np.asarray(Image.open('../faces/peoplemask.png')).astype(np.float32)/255)[...,None]
PROT=1-0.9*PEOPLE
def screen(a,b): return 1-(1-a)*(1-b)
VIG=np.clip(1-0.45*(((X-540)/760)**2+((Y-960)/1250)**2),0,1)[...,None]

def zoom(img,z):
    if z<=1.0005: return img
    im=Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8))
    nw,nh=int(W*z),int(H*z); im=im.resize((nw,nh),Image.BILINEAR)
    l,tp=(nw-W)//2,(nh-H)//2
    return np.asarray(im.crop((l,tp,l+W,tp+H))).astype(np.float32)/255

def frame_at(t):
    sharp=warp(base,t)
    rev=eo(prog(t,1.95,2.4))
    if rev<1:
        dark=blur*0.35
        bg=dark*(1-rev)+sharp*rev
    else: bg=sharp
    for k,hm in HOLES.items():
        hp=1-prog(t,ANIM[k][0]+0.15,ANIM[k][1])
        if hp>0: bg=bg*(1-hm*hp)+HOLEFILL*hm*hp
    bg=bg*eo(prog(t,0,0.8))
    bg=zoom(bg,1.15-0.15*eo(prog(t,0,2.4)))
    # breathing light pulses on the image
    pulse=0.5+0.5*math.sin(t*2*np.pi*0.5)
    f=screen(bg,beams(t)*0.85*PROT)
    for i in range(len(SPOTS)):
        on=prog(t,SPOT_ON[i],SPOT_ON[i]+0.12)
        fl=0.7+0.3*math.sin(t*5+i)
        f=screen(f,(SPOTGLOW[i]*0.9+SPOTHALO[i]*0.35*fl+STREAK[i]*0.35*fl)[...,None]*np.array([0.85,0.75,1])*on)
    for i,g in enumerate(SIDEGLOW):
        k=prog(t,2.0,2.5)*(0.35+0.35*math.sin(t*3+i*1.5))
        f=screen(f,g[...,None]*np.array([0.8,0.7,1])*k)
    lg=prog(t,0.9,1.3)*(0.45+0.2*pulse+0.15*math.sin(t*13)*(t<1.4))
    f=screen(f,GLOW_LOGO*lg)
    f=screen(f,GLOW_SHOW*prog(t,1.8,2.2)*(0.35+0.25*pulse))
    pre=f.copy(); particles(f,t,prog(t,0.5,1.5)); f=f*PROT+pre*(1-PROT)
    f=np.clip(f,0,1)*VIG+np.clip(f,0,1)*(1-VIG)*0.6
    im=Image.fromarray((np.clip(f,0,1)*255).astype(np.uint8)).convert('RGBA')
    for k in ANIM: place(im,k,t)
    out=np.asarray(im.convert('RGB')).astype(np.float32)/255
    fl=math.exp(-((t-2.0)/0.09)**2)*0.55+math.exp(-((t-0.62)/0.05)**2)*0.3
    if fl>0.01: out=screen(out,np.full_like(out,fl)*np.array([1,0.92,1]))
    return (np.clip(out,0,1)*255).astype(np.uint8)

if ONLY:
    for fi in ONLY: Image.fromarray(frame_at(fi/FPS)).resize((540,960)).save(f'f{fi:03d}.png')
    sys.exit()
p=subprocess.Popen(['ffmpeg','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
   '-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',OUT],stdin=subprocess.PIPE,stderr=subprocess.DEVNULL)
for fi in range(NF):
    p.stdin.write(frame_at(fi/FPS).tobytes())
    if fi%30==0: print(fi,flush=True)
p.stdin.close(); p.wait()
