import cv2, numpy as np, json, sys
from scipy import ndimage as ndi
src='/home/user/Kesyzegarra/aura-bar/flyer.jpg'
img=cv2.imread(src); H,W=img.shape[:2]
hsv=cv2.cvtColor(img,cv2.COLOR_BGR2HSV); h,s,v=[hsv[...,i].astype(int) for i in range(3)]
K=1.288
def R(x0,y0,x1,y1):
    m=np.zeros((H,W),bool); m[int(y0*K):int(y1*K), int(x0*K):int(x1*K)]=True; return m
def clean(m, mn=30):
    lab,n=ndi.label(m); sz=ndi.sum(m,lab,range(1,n+1)); keep=np.isin(lab, np.where(sz>=mn)[0]+1); return keep
white=(s<70)&(v>165)
gold=(h>=8)&(h<=30)&(s>70)&(v>140)
masks={}
masks['title']=clean(white&R(100,1015,1010,1515),40)
masks['date']=clean(white&R(430,470,690,680),20)
masks['domingo']=clean(gold&R(420,395,710,475),10)
neon=(v>150)&R(370,115,760,280)
masks['logo']=clean(neon,10)
brown=(h>=6)&(h<=24)&(s>90)&(v>120)
from scipy.signal import medfilt
def drum(cx, y0, y1, maxhw, leftlim, rightlim):
    wood=(h>=5)&(h<=26)&(s>70)&(v>90)
    wood=ndi.binary_closing(wood,structure=np.ones((1,25)))
    m=np.zeros((H,W),bool); L=[];Rr=[];rows=[]
    for y in range(int(y0*K),int(y1*K)):
        lo=max(int((cx-maxhw)*K),int(leftlim*K)); hi=min(int((cx+maxhw)*K),int(rightlim*K))
        xs=np.where(wood[y,lo:hi])[0]
        if len(xs)<10: continue
        rows.append(y);L.append(lo+xs[0]);Rr.append(lo+xs[-1])
    L=medfilt(np.array(L),21);Rr=medfilt(np.array(Rr),21)
    for y,l,r in zip(rows,L,Rr):
        m[y,max(int(l)-6,int(leftlim*K)):min(int(r)+7,int(rightlim*K))]=True
    m=ndi.binary_closing(m,iterations=3)
    return m&~masks['title']
masks['drumL']=drum(345,735,1235,118,225,470)
masks['drumR']=drum(790,770,1235,118,690,910)
masks['drumC']=drum(572,700,1235,132,0,1125)
tr=(h<=32)&(s>50)&(v>90)
for k,box in {'trumpL':(40,690,300,1070),'trumpR':(850,670,1085,1090)}.items():
    m=tr&R(*box); m=ndi.binary_closing(m,iterations=3); m=ndi.binary_fill_holes(m); masks[k]=clean(m,400)&~masks['title']
green=(h>=30)&(h<=95)&(s>50)&(v>40)
for k,box in {'palmTL':(0,0,400,360),'palmTR':(760,0,1125,380),'palmL':(0,740,270,1420),'palmR':(860,720,1125,1420)}.items():
    m=green&R(*box); m=ndi.binary_closing(m,iterations=2); masks[k]=clean(m,300)
masks['info']=clean(white&R(80,1615,1050,1830),8)
masks['shows']=clean(gold&R(80,1545,1050,1620),8)
spon=((v>140)&(s<100))|((s>90)&(v>90)&~((h>=120)&(h<=170)))
for i,(x0,x1) in enumerate([(85,285),(315,495),(530,690),(720,820),(850,1040)]):
    m=spon&R(x0,1835,x1,1960); m=ndi.binary_dilation(m,iterations=1); masks[f'sp{i}']=clean(m,6)
# base: inpaint under palms so they can sway without ghosts
pal=np.zeros((H,W),bool)
for k in ['palmTL','palmTR','palmL','palmR']: pal|=masks[k]
pal=ndi.binary_dilation(pal,iterations=6)
for i in range(5): pal|=ndi.binary_dilation(masks[f'sp{i}'],iterations=5)
small=cv2.resize(img,(W//2,H//2)); sm=cv2.resize(pal.astype(np.uint8)*255,(W//2,H//2))
inp=cv2.inpaint(small,sm,9,cv2.INPAINT_TELEA); inp=cv2.GaussianBlur(inp,(0,0),6)
inp=cv2.resize(inp,(W,H)); base=img.copy(); base[pal]=inp[pal]
out='/home/user/Kesyzegarra/aura-bar/cut'; import os; os.makedirs(out,exist_ok=True)
cv2.imwrite(f'{out}/base.jpg',base,[cv2.IMWRITE_JPEG_QUALITY,92])
meta={}
for k,m in masks.items():
    ys,xs=np.where(m); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    pad=4; y0=max(0,y0-pad);x0=max(0,x0-pad);y1=min(H,y1+pad);x1=min(W,x1+pad)
    a=(ndi.binary_dilation(m,iterations=1)).astype(np.float32)
    a=cv2.GaussianBlur(a,(0,0),0.8)
    # palms & drums: keep soft but solid
    rgba=np.dstack([img,(np.clip(a,0,1)*255).astype(np.uint8)])[y0:y1,x0:x1]
    cv2.imwrite(f'{out}/{k}.png',rgba)
    meta[k]=dict(x=int(x0),y=int(y0),w=int(x1-x0),h=int(y1-y0))
json.dump(meta,open(f'{out}/meta.json','w'),indent=0)
# preview: masks tinted
pv=img.copy()//3
cols=np.array([[255,80,80],[80,255,80],[80,80,255],[255,255,80],[255,80,255],[80,255,255]])
for i,(k,m) in enumerate(masks.items()): pv[m]=img[m]
cv2.imwrite('seg/preview.jpg',cv2.resize(pv,(W//2,H//2)))
cv2.imwrite('seg/base.jpg',cv2.resize(base,(W//2,H//2)))
print(meta)
