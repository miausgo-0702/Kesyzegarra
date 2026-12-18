import numpy as np, sys
from PIL import Image, ImageFilter, ImageDraw
sys.path.insert(0,'../mf'); from regions import R
W,H=1080,1920
orig=Image.open('../mf/base.png').convert('RGB')
O=np.asarray(orig).astype(np.float32)/255
m=Image.open('oldmask.png').point(lambda v:255 if v>40 else 0).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(6))
M=np.asarray(m).astype(np.float32)[...,None]/255
# normalized-convolution fill
keep=1-M; fill=np.zeros_like(O)
def gb(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
for r in (120,60,30,15):
    num=np.stack([gb(O[...,c]*keep[...,0],r) for c in range(3)],-1); den=gb(keep[...,0],r)[...,None]+1e-4
    est=num/den; fill=est if r==120 else fill*0+est*np.clip(den*3,0,1)+fill*(1-np.clip(den*3,0,1))
clean=O*(1-M)+fill*M*0.9
cl=Image.fromarray((np.clip(clean,0,1)*255).astype(np.uint8)).convert('RGBA')

def load(n,trophy=False):
    a=Image.open(n).convert('RGBA')
    if trophy:
        al=a.getchannel('A'); d=ImageDraw.Draw(al)
        d.polygon([(880,1820),(1000,1830),(1210,2050),(1210,2576),(900,2576)],fill=0)
        a.putalpha(al)
    return a.crop(a.getbbox())
def fade_bottom(a,frac=0.12):
    al=np.asarray(a.getchannel('A')).astype(np.float32); h=al.shape[0]; n=int(h*frac)
    al[h-n:]*=np.linspace(1,0,n)[:,None]; a.putalpha(Image.fromarray(al.astype(np.uint8))); return a
# (file, target height, center x, top y)
PM=Image.new('L',(W,H),0)
L=[('p1_b.png',True,980,250,700),('p3.png',False,930,810,735),('p2.png',False,1010,545,680)]
for f,tr,th,cx,ty in L:
    a=load(f,tr); s=th/a.height; a=a.resize((int(a.width*s),th),Image.LANCZOS); a=fade_bottom(a)
    # soft purple rim/shadow behind for integration (does not touch the person's pixels)
    sh=Image.new('RGBA',a.size,(40,0,70,0)); sh.putalpha(a.getchannel('A').filter(ImageFilter.GaussianBlur(18)).point(lambda v:int(v*0.6)))
    cl.alpha_composite(sh,(int(cx-a.width/2)+8,ty+8))
    cl.alpha_composite(a,(int(cx-a.width/2),ty)); PM.paste(255,(int(cx-a.width/2),ty),a.getchannel('A'))
# re-paste text on top from original
def lum(c): return c[...,0]*0.3+c[...,1]*0.59+c[...,2]*0.11
def sm(e0,e1,x): x=np.clip((x-e0)/(e1-e0),0,1); return x*x*(3-2*x)
for k in ('n1','n2','n3'):
    x0,y0,x1,y1=R[k]; c=O[y0:y1,x0:x1]; a=sm(0.62,0.82,c.min(-1))
    # dark shadow for legibility
    t=np.dstack([c,a]); im=Image.fromarray((t*255).astype(np.uint8),'RGBA')
    shadow=Image.new('RGBA',im.size,(20,0,40,0)); shadow.putalpha(im.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(4)))
    cl.alpha_composite(shadow,(x0,y0+2)); cl.alpha_composite(im,(x0,y0))
x0,y0,x1,y1=R['acad']; box=orig.crop((x0,y0,x1,y1)).convert('RGBA')
bm=Image.new('L',box.size,0); ImageDraw.Draw(bm).rounded_rectangle((3,6,box.width-4,box.height-8),22,fill=255)
ImageDraw.Draw(bm).ellipse((432,0,596,box.height),fill=255)
box.putalpha(bm.filter(ImageFilter.GaussianBlur(1.5))); cl.alpha_composite(box,(x0,y0))
bot=orig.convert('RGBA'); ba=np.zeros((H,W),np.float32); ba[1585:]=1; ba[1565:1585]=np.linspace(0,1,20)[:,None]
bot.putalpha(Image.fromarray((ba*255).astype(np.uint8))); cl.alpha_composite(bot)
cl.convert('RGB').save('newbase.png'); cl.convert('RGB').resize((540,960)).save('check.png')

PM.filter(ImageFilter.GaussianBlur(3)).save('peoplemask.png')
