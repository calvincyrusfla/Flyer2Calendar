import sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/truetype/dejavu/'
def font(n,s): return ImageFont.truetype(F+n,s)
W,H=900,1200
im=Image.new('RGB',(W,H),(18,10,40))
d=ImageDraw.Draw(im)
# gradient blobs
for r in range(500,0,-10):
    c=(18+int(60*(1-r/500)),10,40+int(80*(1-r/500)))
    d.ellipse([W-200-r,150-r,W-200+r,150+r],fill=c)
def center(y,text,f,fill):
    w=d.textlength(text,font=f); d.text(((W-w)/2,y),text,font=f,fill=fill)
center(70,'SUNSET SOUNDS PRESENTS',font('DejaVuSans-Bold.ttf',38),(255,255,255))
center(150,'DEEP CURRENTS',font('DejaVuSans-Bold.ttf',84),(61,255,160))
center(300,'FRI DEC 18',font('DejaVuSans-Bold.ttf',72),(255,79,216))
center(400,'10PM - 4AM',font('DejaVuSans-Bold.ttf',56),(255,255,255))
center(540,'NOVA RAE b2b K-SOL',font('DejaVuSans-Bold.ttf',52),(255,255,255))
center(620,'MARLO VEE',font('DejaVuSans-Bold.ttf',52),(255,255,255))
center(700,'DJ TEMBA',font('DejaVuSans-Bold.ttf',52),(255,255,255))
center(860,'@ THE GROVE ROOM',font('DejaVuSans-Bold.ttf',54),(61,255,160))
center(940,'1420 NW 2ND AVE, MIAMI',font('DejaVuSans.ttf',38),(220,220,240))
center(1080,'21+  TICKETS AT THE DOOR',font('DejaVuSans.ttf',32),(200,200,220))
flyer=cv2.cvtColor(np.array(im),cv2.COLOR_RGB2BGR)
# table background
BW,BH=1600,2000
rng=np.random.default_rng(3)
bg=np.full((BH,BW,3),(150,170,190),np.uint8)
noise=rng.integers(-18,18,(BH,BW,1)).astype(np.int16)
bg=np.clip(bg.astype(np.int16)+noise,0,255).astype(np.uint8)
bg=cv2.GaussianBlur(bg,(0,0),3)
dst=np.float32([[310,330],[1330,420],[1390,1720],[230,1640]])
src=np.float32([[0,0],[W,0],[W,H],[0,H]])
M=cv2.getPerspectiveTransform(src,dst)
warped=cv2.warpPerspective(flyer,M,(BW,BH))
mask=cv2.warpPerspective(np.full((H,W),255,np.uint8),M,(BW,BH))
out=bg.copy(); out[mask>0]=warped[mask>0]
# soft light gradient
g=np.linspace(1.08,0.85,BW)[None,:,None]
out=np.clip(out*g,0,255).astype(np.uint8)
cv2.imwrite(sys.argv[1],out,[cv2.IMWRITE_JPEG_QUALITY,85])
