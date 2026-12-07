import cv2, numpy as np, json, sys
src='/root/.claude/uploads/9d21aab5-a1e7-5701-a7ad-7ac4d610d1b6/658bbd1f-image.jpg'
out='/home/user/Kesyzegarra/aura-bar/capas/'
dbg='/tmp/claude-0/s/486706319691/scratchpad/v/'
im=cv2.imread(src); H,W=im.shape[:2]
g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
b,gg,r=[im[...,i].astype(np.int32) for i in range(3)]
red=((r-gg)>35)&(r<235)
red=cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
red=cv2.dilate(red,np.ones((3,3),np.uint8))>0

def level(img,paper=236,black=0):
    f=img.astype(np.float32)
    f=(f-black)/(paper-black)*255
    return np.clip(f,0,255).astype(np.uint8)
meta={}
def save(name,mask,img=im,feather=0):
    m=mask.astype(np.float32)
    if feather: m=cv2.GaussianBlur(m,(0,0),feather)
    lv=level(img)
    res=(lv*m[...,None]+255*(1-m[...,None])).astype(np.uint8)
    ys,xs=np.where(mask)
    x0,y0,x1,y1=max(xs.min()-4,0),max(ys.min()-4,0),min(xs.max()+5,W),min(ys.max()+5,H)
    cv2.imwrite(out+name+'.png',res[y0:y1,x0:x1])
    meta[name]=dict(x=int(x0),y=int(y0),w=int(x1-x0),h=int(y1-y0))
    return res

# ---- hands
strong=(g<165).astype(np.uint8)
strong=cv2.morphologyEx(strong,cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
near=cv2.dilate(strong,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
near=cv2.morphologyEx(near,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(45,45)))
def poly(pts):
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(pts,np.int32)],1); return m
PL=poly([(0,375),(200,375),(352,470),(352,560),(300,600),(120,600),(60,585),(0,580)])
PR=poly([(354,470),(560,400),(768,360),(768,575),(600,585),(560,615),(545,660),(440,665),(354,540)])
mano_izq=(near*PL)>0; mano_der=((near|poly([(585,452),(680,415),(768,386),(768,500),(600,500)]))*PR)>0
for nm in ['mano_izq','mano_der']:
    m=globals()[nm].astype(np.uint8)
    cnts,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    f=np.zeros_like(m); cv2.drawContours(f,cnts,-1,1,-1); globals()[nm]=f>0

mano_izq&=~red; mano_der&=~red
hands=mano_izq|mano_der
save('mano_izq',mano_izq,feather=1); save('mano_der',mano_der,feather=1)

# ---- red text: split
def redbox(x0,y0,x1,y1):
    m=np.zeros_like(red); m[y0:y1,x0:x1]=red[y0:y1,x0:x1]; return m
save('t_happy',redbox(0,640,768,760))
save('t_cerveza',redbox(0,762,335,870))
save('t_precio',redbox(335,762,768,870))

# ---- header (dark maroon, y 50-215)
hdr=(g<200)&(cv2.dilate((g<120).astype(np.uint8),np.ones((7,7),np.uint8))>0)
def box(m,x0,y0,x1,y1):
    k=np.zeros_like(m,dtype=bool); k[y0:y1,x0:x1]=m[y0:y1,x0:x1]; return k
save('h_aura',box(hdr,0,50,768,152))
save('h_bar',box(hdr,0,152,768,186))
save('h_tag',box(hdr,0,186,768,216))

# ---- clouds: ink (not red, not hands) in y 250..1110, assign dots by centroid
ink=(g<215)&~red&~hands
ink[:250]=False; ink[1112:]=False
n,lab,st,cen=cv2.connectedComponentsWithStats(ink.astype(np.uint8))
left=np.isin(lab,[i for i in range(1,n) if cen[i][0]<384])
right=np.isin(lab,[i for i in range(1,n) if cen[i][0]>=384])
# inpaint under red text so clouds have no letter holes
cl=im.copy()
cl[hands]=255
cl=cv2.inpaint(cl,(red.astype(np.uint8)*255),5,cv2.INPAINT_TELEA)
cl[:250]=255
gl=cv2.cvtColor(cl,cv2.COLOR_BGR2GRAY)
# re-gather ink from the inpainted image for dot assignment
ink2=(gl<215); ink2[:250]=False; ink2[1112:]=False; ink2&=~hands; ink2&=~(PR>0); ink2&=~(PL>0)
n,lab,st,cen=cv2.connectedComponentsWithStats(ink2.astype(np.uint8))
ids=np.arange(n); cx=cen[:,0]
L=np.isin(lab,ids[(cx<384)&(ids>0)]); R=np.isin(lab,ids[(cx>=384)&(ids>0)])
def grow(m): return cv2.dilate(m.astype(np.uint8),np.ones((3,3),np.uint8))>0
save('nube_izq',grow(L)&~grow(R)|L,img=cl)
save('nube_der',grow(R)&~L,img=cl)

# ---- logos row: split by column gaps
lg=(g<200); lg[:1150]=False; lg[1315:]=False
lgc=(g<110); lgc[:1150]=False; lgc[1315:]=False; lgc[:,:60]=False; lgc[:,715:]=False
cols=np.where(lgc.any(0))[0]
groups=[]; s=cols[0]; p=cols[0]
for c in cols[1:]:
    if c-p>12: groups.append((s,p)); s=c
    p=c
groups.append((s,p))
groups=[(a,b) for a,b in groups if not (a<608<b)]+[(a,607) for a,b in groups if a<608<b]+[(610,b) for a,b in groups if a<608<b]
groups.sort(); print('logos',groups)
for i,(a,bb) in enumerate(groups):
    save(f'logo_{i}',box(lg,a-3,1150,bb+4,1315))
lgl=(g<200)&(cv2.dilate((g<120).astype(np.uint8),np.ones((5,5),np.uint8))>0); lgl[:1316]=False
save('legal',lgl)
json.dump(meta,open(out+'capas.json','w'),indent=1)
print(json.dumps(meta))
# debug composite of hands mask
vis=im.copy(); vis[hands]=(vis[hands]*0.5+np.array([0,0,255])*0.5).astype(np.uint8)
vis[L&~hands]=(0,160,0); vis[R]=(255,100,0)
cv2.imwrite(dbg+'seg.png',vis)
