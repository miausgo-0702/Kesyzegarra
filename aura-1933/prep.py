import numpy as np, cv2
from PIL import Image
W,H=1080,1920
img=np.array(Image.open("work/drink.png").convert("RGB").resize((W,H),Image.LANCZOS))
m=np.array(Image.open("work/mask.png").resize((W,H),Image.LANCZOS)).astype(np.float32)/255
s=0.96  # 1125-space -> 1080
def box(x0,y0,x1,y1): return int(x0*s),int(y0*s),int(x1*s),int(y1*s)
# text mask: bright low-saturation (white) + purple top label
hsv=cv2.cvtColor(img,cv2.COLOR_RGB2HSV)
mn=img.min(axis=2); tm=np.zeros((H,W),np.uint8)
for b in [box(40,940,600,1240),box(640,1390,1060,1640),box(50,140,260,195)]:
    x0,y0,x1,y1=b; reg=tm[y0:y1,x0:x1]
    sub=img[y0:y1,x0:x1].astype(int)
    white=(sub.min(axis=2)>120)|((sub.max(axis=2)-sub.min(axis=2)<60)&(sub.max(axis=2)>90))
    purple=(sub[:,:,2]>110)&(sub[:,:,0]>90)&(sub[:,:,1]<sub[:,:,2]-20)
    reg[white|purple]=255
tm=cv2.dilate(tm,np.ones((5,5),np.uint8),iterations=2)
clean=cv2.inpaint(img,tm,7,cv2.INPAINT_TELEA)
Image.fromarray(clean).save("work/clean.png")
# foreground mask: rembg bowl, drop the "1" leftovers outside glass
m[:, :int(330*s)]=0
m[: int(700*s)]=0
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# stem
stem=((np.abs(xx-(590*s+ (yy-1340*s)*0.0))<14*s)&(yy>1330*s)&(yy<1760*s)).astype(np.float32)
# base ellipse
base=((((xx-595*s)/(185*s))**2+((yy-1770*s)/(95*s))**2)<1).astype(np.float32)
# counter polygon (bar top edge)
cnt=np.zeros((H,W),np.uint8)
pts=np.array([[0,1375],[200,1430],[600,1560],[950,1720],[1125,1790],[1125,2000],[0,2000]],np.float32)*s
cv2.fillPoly(cnt,[pts.astype(np.int32)],255)
fg=np.maximum.reduce([m,stem,base,cnt.astype(np.float32)/255])
fg=cv2.GaussianBlur(fg,(0,0),3)
Image.fromarray((fg*255).astype(np.uint8)).save("work/fg.png")
v=(clean*fg[...,None]+np.array([40,160,60])*(1-fg[...,None])).astype(np.uint8)
Image.fromarray(v).resize((540,960)).save("work/check2.jpg")
