# Generates the invented test flyers (fictional events, DJs and venues) + ground truth.
import json, sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
G='/usr/share/fonts/truetype/google-fonts/'
FONTS={
 'anton':G+'ofl/anton/Anton-Regular.ttf','archivo':G+'ofl/archivoblack/ArchivoBlack-Regular.ttf',
 'poppins':G+'Poppins-Bold.ttf','montserrat':G+'ofl/montserrat/Montserrat[wght].ttf',
 'dejavu':'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','serif':'/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
 'script':'/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyrechorus-mediumitalic.otf',
 'comic':G+'ofl/comicrelief/ComicRelief-Bold.ttf','bitter':G+'ofl/bitter/Bitter[wght].ttf','mono':'/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'}
OUT=sys.argv[1]
S=[
 # file, lines (text, size, color_key), bg, fg colors, font, capture, truth
 dict(f='flyer01.jpg',font='anton',bg=(10,10,10),fg=[(255,210,0),(255,255,255)],cap='table',angle=1,
  lines=['BASSLINE SOCIETY','SAT JAN 10','11PM - 5AM','KORA JAY / MILO STRAND','THE VAULT CLUB','212 SW 8TH ST'],truth=dict(date='2027-01-10',start='23:00',venue='The Vault Club')),
 dict(f='flyer02.jpg',font='poppins',bg=(245,240,230),fg=[(20,20,20),(200,40,40)],cap='table',angle=2,
  lines=['SUNDAY SOUL BRUNCH','SUN DEC 21','1PM - 7PM','DJ AMARA','@ PALM TERRACE','88 OCEAN DR'],truth=dict(date='2026-12-21',start='13:00',venue='Palm Terrace')),
 dict(f='flyer03.jpg',font='archivo',bg=(30,0,60),fg=[(0,255,200),(255,255,255)],cap='screenshot',
  lines=['NEON NIGHTS','FRIDAY 12.19','10PM','LUXE b2b ORBIT','SKY LOUNGE','21+ RSVP @ NEONNIGHTS.COM'],truth=dict(date='2026-12-19',start='22:00',venue='Sky Lounge')),
 dict(f='flyer04.jpg',font='montserrat',bg=(255,255,255),fg=[(0,0,0),(0,90,200)],cap='flat',
  lines=['HOUSE MUSIC ALL NIGHT','THURSDAY JANUARY 15','9PM TIL 2AM','SELECTA RAY','ROOM 305','305 NE 2ND AVE'],truth=dict(date='2027-01-15',start='21:00',venue='Room 305')),
 dict(f='flyer05.jpg',font='dejavu',bg=(120,0,40),fg=[(255,230,230),(255,200,0)],cap='wall',angle=3,
  lines=['AFRO VIBES','SAT 27 DEC','10PM - 4AM','DJ KOFI + ADE','THE BASEMENT','TICKETS AT DOOR'],truth=dict(date='2026-12-27',start='22:00',venue='The Basement')),
 dict(f='flyer06.jpg',font='serif',bg=(15,30,25),fg=[(230,200,120),(255,255,255)],cap='table',angle=0,
  lines=['JAZZ & BEATS','WED DEC 17','8:30 PM','THE NOIR TRIO','BLUE NOTE BAR','1100 BISCAYNE BLVD'],truth=dict(date='2026-12-17',start='20:30',venue='Blue Note Bar')),
 dict(f='flyer07.jpg',font='anton',bg=(0,0,0),fg=[(255,60,60),(255,255,255)],cap='table',angle=4,glare=True,
  lines=['TECHNO BUNKER','SAT DEC 20','11PM - 6AM','HEXA / VOLT / NINE','WAREHOUSE 9','2045 NW 1ST PL'],truth=dict(date='2026-12-20',start='23:00',venue='Warehouse 9')),
 dict(f='flyer08.jpg',font='poppins',bg=(250,220,60),fg=[(20,20,20),(200,0,100)],cap='screenshot',
  lines=['REGGAETON RIOT','VIERNES / FRI JAN 2','10PM','DJ CHULO x LA NENA','CLUB TROPIC','FREE BEFORE 11'],truth=dict(date='2027-01-02',start='22:00',venue='Club Tropic')),
 dict(f='flyer09.jpg',font='script',bg=(250,245,240),fg=[(120,60,40),(40,40,40)],cap='flat',
  lines=['Winter Wonderland Ball','Saturday December 13','Eight PM','Music by DJ Elle','The Grand Ballroom','RSVP required'],truth=dict(date='2026-12-13',start='20:00',venue='The Grand Ballroom'),note='Script font: OCR is trained mostly on plain print, so the cursive letters and the spelled-out time "Eight PM" are not read as a date and time.'),
 dict(f='flyer10.jpg',font='comic',bg=(60,180,255),fg=[(255,255,255),(255,240,0)],cap='table',angle=5,
  lines=['BEACH BOOGIE','SUN JAN 4','3PM - 9PM','SANDY K / TIDE','SOUTH POINTE PARK','ALL AGES'],truth=dict(date='2027-01-04',start='15:00',venue='South Pointe Park')),
 dict(f='flyer11.jpg',font='archivo',bg=(20,20,20),fg=[(255,255,255),(255,120,0)],cap='wall',angle=6,dim=True,
  lines=['LATE NIGHT DISCO','FRI JAN 9','MIDNIGHT - 6AM','ROLLA / FUNK DR','DISCO HALL','40 COLLINS AVE'],truth=dict(date='2027-01-09',start='00:00',venue='Disco Hall'),note='"MIDNIGHT" is a word, not a number, so the time rules never see a start time; the dim photo also lowers OCR confidence.'),
 dict(f='flyer12.jpg',font='bitter',bg=(240,235,220),fg=[(30,30,30),(150,30,30)],cap='table',angle=7,
  lines=['VINYL ONLY NIGHT','TUESDAY DEC 30','9PM','DIGGERS COLLECTIVE','RECORD ROOM','522 LINCOLN RD'],truth=dict(date='2026-12-30',start='21:00',venue='Record Room')),
 dict(f='flyer13.jpg',font='dejavu',bg=(0,40,90),fg=[(255,255,255),(0,220,255)],cap='screenshot',
  lines=['NYE COUNTDOWN','WED DEC 31','9PM - 3AM','DJ NOVA / K-SOL','ROOFTOP 21','TICKETS: NYE21.COM'],truth=dict(date='2026-12-31',start='21:00',venue='Rooftop 21')),
 dict(f='flyer14.jpg',font='montserrat',bg=(10,10,10),fg=[(200,200,200),(255,0,180)],cap='table',angle=8,busy=True,
  lines=['DARK ROOM SESSIONS','SAT JAN 17','10PM','UMBRA b2b SILK','THE CELLAR','1500 WASHINGTON AVE'],truth=dict(date='2027-01-17',start='22:00',venue='The Cellar'),note='The text is printed over a busy photo texture, so the adaptive threshold keeps speckles around the letters and OCR misreads them.'),
 dict(f='flyer15.jpg',font='poppins',bg=(255,255,255),fg=[(0,0,0),(0,150,80)],cap='wall',angle=9,
  lines=['OPEN DECKS','MONDAY 1/12','7PM - 11PM','BRING YOUR USB','CAFE LUNA','77 MAIN ST'],truth=dict(date='2027-01-12',start='19:00',venue='Cafe Luna')),
 dict(f='flyer16.jpg',font='anton',bg=(90,0,120),fg=[(255,255,255),(255,220,0)],cap='table',angle=10,blur=True,
  lines=['DRUM & BASS DROP','FRI DEC 26','10PM - 4AM','SUBTEK / RAZE','SOUND ROOM','930 ALTON RD'],truth=dict(date='2026-12-26',start='22:00',venue='Sound Room')),
 dict(f='flyer17.jpg',font='mono',bg=(0,0,0),fg=[(0,255,70),(0,255,70)],cap='screenshot',
  lines=['>> GLITCH PARTY <<','SAT 01/24/27','22:00 - 04:00','BYTE / NULLSET','ARCADE BAR','8 ELM ST'],truth=dict(date='2027-01-24',start='22:00',venue='Arcade Bar')),
 dict(f='flyer18.jpg',font='serif',bg=(255,250,240),fg=[(40,40,40),(160,120,0)],cap='table',angle=11,
  lines=['GOSPEL HOUSE SUNDAY','SUN DEC 28','4PM - 10PM','PASTOR P + DJ GRACE','THE GARDEN','310 NW 5TH ST'],truth=dict(date='2026-12-28',start='16:00',venue='The Garden')),
 dict(f='flyer19.jpg',font='archivo',bg=(255,80,0),fg=[(255,255,255),(30,30,30)],cap='table',angle=12,steep=True,
  lines=['HIP HOP SHOWCASE','THU JAN 8','9PM','MC VERSE / DJ ROOTS','LYRIC THEATER','819 NW 2ND AVE'],truth=dict(date='2027-01-08',start='21:00',venue='Lyric Theater')),
 dict(f='flyer20.jpg',font='comic',bg=(20,20,40),fg=[(255,150,200),(150,255,255)],cap='wall',angle=13,glare=True,dim=True,
  lines=['KARAOKE + DJ','FRIDAY DEC 12','8PM','HOSTED BY MIC MAYA','STARLIGHT LOUNGE','2 BAY RD'],truth=dict(date='2026-12-12',start='20:00',venue='Starlight Lounge')),
]
SIZES=[78,64,52,44,50,34]
def render(sp):
    W,H=900,1200
    im=Image.new('RGB',(W,H),sp['bg']); d=ImageDraw.Draw(im)
    rng=np.random.default_rng(hash(sp['f'])%2**32)
    if sp.get('busy'):
        tex=(rng.random((H//6,W//6))*255).astype(np.uint8)
        tex=cv2.resize(cv2.GaussianBlur(tex,(0,0),1.5),(W,H),interpolation=cv2.INTER_NEAREST)
        arr=np.array(im).astype(np.int16)+((tex.astype(np.int16)-128)*0.6)[...,None].astype(np.int16)
        im=Image.fromarray(np.clip(arr,0,255).astype(np.uint8)); d=ImageDraw.Draw(im)
    y=110
    for i,t in enumerate(sp['lines']):
        size=SIZES[i]
        f=ImageFont.truetype(FONTS[sp['font']],size)
        while d.textlength(t,font=f)>W-90: size-=2; f=ImageFont.truetype(FONTS[sp['font']],size)
        col=sp['fg'][1] if i in (0,4) else sp['fg'][0]
        w=d.textlength(t,font=f); d.text(((W-w)/2,y),t,font=f,fill=col)
        y+=int(size*1.9)+(40 if i in (0,2,3) else 0)
    return cv2.cvtColor(np.array(im),cv2.COLOR_RGB2BGR)
def capture(sp,fl):
    rng=np.random.default_rng(int(sp['f'][5:7])*7)
    H,W=fl.shape[:2]
    if sp['cap']=='flat':
        out=cv2.copyMakeBorder(fl,0,0,0,0,cv2.BORDER_CONSTANT); return out
    if sp['cap']=='screenshot':
        top=np.full((140,W,3),(250,250,250),np.uint8); bot=np.full((260,W,3),(250,250,250),np.uint8)
        cv2.putText(top,'promoter_account',(110,90),cv2.FONT_HERSHEY_SIMPLEX,1.1,(30,30,30),2,cv2.LINE_AA)
        cv2.circle(top,(60,70),35,(180,180,180),-1)
        cv2.putText(bot,'Liked by 240 others',(30,80),cv2.FONT_HERSHEY_SIMPLEX,1.0,(30,30,30),2,cv2.LINE_AA)
        return np.vstack([top,fl,bot])
    BW,BH=1600,2000
    base=(150,165,185) if sp['cap']=='table' else (70,80,130)
    bg=np.full((BH,BW,3),base,np.uint8)
    n=rng.integers(-20,20,(BH,BW,1)).astype(np.int16)
    bg=cv2.GaussianBlur(np.clip(bg.astype(np.int16)+n,0,255).astype(np.uint8),(0,0),3)
    if sp['cap']=='wall':
        for yy in range(0,BH,90): cv2.line(bg,(0,yy),(BW,yy),(160,160,170),6)
    j=lambda: rng.integers(-90,90)
    if sp.get('steep'): dst=np.float32([[420,380],[1180,520],[1450,1800],[150,1700]])
    else: dst=np.float32([[300+j(),330+j()],[1300+j(),360+j()],[1350+j(),1700+j()],[250+j(),1660+j()]])
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[W,0],[W,H],[0,H]]),dst)
    warped=cv2.warpPerspective(fl,M,(BW,BH)); mask=cv2.warpPerspective(np.full((H,W),255,np.uint8),M,(BW,BH))
    out=bg.copy(); out[mask>0]=warped[mask>0]
    g=np.linspace(1.06,0.86,BW)[None,:,None]; out=np.clip(out*g,0,255).astype(np.uint8)
    if sp.get('glare'):
        yy,xx=np.mgrid[0:BH,0:BW]; cx,cy=BW*0.55,BH*0.42
        gl=np.exp(-(((xx-cx)/260)**2+((yy-cy)/200)**2))*210
        out=np.clip(out.astype(np.float32)+gl[...,None],0,255).astype(np.uint8)
    if sp.get('dim'): out=cv2.convertScaleAbs(out,alpha=0.45,beta=0); out=np.clip(out.astype(np.int16)+rng.integers(-12,12,out.shape),0,255).astype(np.uint8)
    if sp.get('blur'): out=cv2.GaussianBlur(out,(0,0),4.5)
    return out
truth=[]
for sp in S:
    img=capture(sp,render(sp))
    cv2.imwrite(f"{OUT}/{sp['f']}",img,[cv2.IMWRITE_JPEG_QUALITY,85])
    e=dict(file=sp['f'],**sp['truth'],source='Invented flyer (fictional event, DJs and venue), rendered and photographed in simulation: '+{'table':'flyer on a table at an angle','wall':'flyer on a wall at an angle','screenshot':'Instagram-style screenshot','flat':'flat scan'}[sp['cap']]+''.join([', glare' if sp.get('glare') else '',', dim light' if sp.get('dim') else '',', motion blur' if sp.get('blur') else '',', busy background' if sp.get('busy') else '',', steep angle' if sp.get('steep') else '']))
    if sp.get('note'): e['note']=sp['note']
    truth.append(e)
json.dump(truth,open(sys.argv[2],'w'),indent=2)
print(len(truth))
