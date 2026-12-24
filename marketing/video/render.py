# python3 render.py  ->  public/video/{calllead-tour.mp4, calllead-tour-poster.jpg, calllead-tour.en.vtt}
import json,subprocess,re,numpy as np,soundfile as sf
from PIL import Image,ImageDraw,ImageFont
W,H,FPS,SR=1920,1080,30,48000
NAVY,ORANGE,BG=(19,40,75),(255,107,0),(240,244,249)
OUT='../../public/video'
F=lambda s,b='Bold':ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{b}.otf',s)
S=json.load(open('scenes.json'))
logo=Image.open('../../public/brand/calllead-logo.png').convert('RGBA')
def fit(im,w,h):
    k=min(w/im.width,h/im.height); return im.resize((int(im.width*k),int(im.height*k)),Image.LANCZOS)
def card(lines):
    c=Image.new('RGB',(W,H),'white'); d=ImageDraw.Draw(c); l=fit(logo,640,230); c.paste(l,((W-l.width)//2,150),l)
    for text,y,size,col in lines: d.text((W/2,y),text,font=F(size),fill=col,anchor='mm')
    return c
brand=card([('Every lead called and followed up',560,76,NAVY),('Telecalling CRM for sales teams',680,44,(80,95,120))])
end=card([('Start your 15-day free trial',450,72,NAVY),('5 seats · www.calllead.in',545,42,ORANGE),
 ('Sachin Waghmare',660,44,NAVY),('sales@calllead.in  ·  8452080008',735,44,NAVY),('https://calendly.com/admin-calllead',810,44,(31,95,191))])
cache={}
def img(n):
    if n not in cache:
        im=Image.open(f'shots/{n}.png').convert('RGB')
        if im.width<im.height:            # portrait widget: centre on a 16:9 canvas
            c=Image.new('RGB',(W,H),BG); p=fit(im,W,H-60); c.paste(p,((W-p.width)//2,30)); im=c
        cache[n]=im
    return cache[n]
ease=lambda t:t*t*(3-2*t)
def view(shot,t):
    n=shot[0]
    if n in('brand','end'):
        im=brand if n=='brand' else end; cx,cy,z=.5,.5,1.0+.03*t
    else:
        im=img(n)
        if len(shot)==1: cx,cy,z=.5,.5,1.0+.05*t
        else:
            a,b=shot[1:4],shot[4:7]; cx,cy,z=[p+(q-p)*ease(t) for p,q in zip(a,b)]
    w,h=im.width/z,im.height/z
    x=min(max(cx*im.width-w/2,0),im.width-w); y=min(max(cy*im.height-h/2,0),im.height-h)
    size=(W,H) if n in('brand','end') else (1632,918)
    v=im.resize(size,Image.BICUBIC,box=(x,y,x+w,y+h))
    if n in('brand','end'): return v
    f=Image.new('RGB',(W,H),NAVY); f.paste(v,(144,136)); return f
def scene(i,t,dur):
    s=S[i]; n=len(s['shots']); seg=dur/n; k=min(int(t/seg),n-1); u=(t-k*seg)/seg
    f=view(s['shots'][k],u)
    if k and t-k*seg<.35: f=Image.blend(view(s['shots'][k-1],1),f,(t-k*seg)/.35)
    if s['callout']:
        d=ImageDraw.Draw(f); a=ease(min(t/.5,1)); x=144-int((1-a)*60)
        d.rounded_rectangle((x,40,x+10,100),5,fill=ORANGE); d.text((x+34,70),s['callout'],font=F(46),fill='white',anchor='lm')
    return f
vo=[sf.read(f'vo/{i:02}.wav') for i in range(1,len(S)+1)]
durs=[round(max(7.0,len(a)/r+1.6)*FPS)/FPS for a,r in vo]; durs[-1]=round((len(vo[-1][0])/vo[-1][1]+4)*FPS)/FPS
starts=np.cumsum([0]+durs[:-1]); total=sum(durs); print('runtime',round(total,1))
# ---- audio: voice, soft pad bed (ducked), transition whoosh + two-note chime; all synthesised
N=int(total*SR); voice=np.zeros(N); fx=np.zeros(N); t=np.arange(N)/SR
def add(buf,at,a):
    i=int(at*SR); buf[i:i+len(a)]+=a[:max(0,N-i)]
rng=np.random.default_rng(1)
def whoosh():
    x=np.arange(int(.5*SR))/SR; n=np.convolve(rng.standard_normal(len(x)),np.ones(40)/40,'same'); return .10*n*np.sin(np.pi*x/.5)**2
def chime():
    x=np.arange(int(.7*SR))/SR; o=.035*np.sin(2*np.pi*880*x)*np.exp(-6*x); d=int(.11*SR)
    o[d:]+=.03*np.sin(2*np.pi*1318.5*x[:-d])*np.exp(-6*x[:-d]); return o
cues=[]
for i,((a,r),st) in enumerate(zip(vo,starts)):
    a=np.interp(np.arange(int(len(a)*SR/r))/SR,np.arange(len(a))/r,a); a*=.8/max(1e-6,np.abs(a).max())
    add(voice,st+.6,a); cues.append((st+.6,st+.6+len(a)/SR,S[i]['vo']))
    if i: add(fx,st-.25,whoosh()); add(fx,st+.05,chime())
chords=[(130.8,196,329.6),(110,164.8,261.6),(87.3,174.6,261.6),(98,196,293.7)]
bed=np.zeros(N); L=8*SR
for k in range(0,N,L):
    seg=t[k:k+L]; env=np.minimum(1,np.minimum((seg-seg[0])/1.5,(seg[-1]-seg)/1.5))
    bed[k:k+L]=sum(np.sin(2*np.pi*f*seg) for f in chords[(k//L)%4])*env*.014
duck=np.convolve((np.abs(voice)>.02).astype(float),np.ones(4800)/4800,'same'); duck=np.clip(duck*3,0,1)
fade=np.clip(np.minimum(t/1.5,(total-t)/2),0,1)
sf.write('mix.wav',np.clip(voice+fx+bed*(1-.55*duck)*fade,-1,1),SR)
# ---- captions
def ts(x): return f'{int(x//3600):02}:{int(x%3600//60):02}:{x%60:06.3f}'
vtt=['WEBVTT','']
for a,b,text in cues:
    text=text.replace('fifteen day','15-day').replace('sign out','sign-out')
    words=text.split(); parts=[]; cur=[]
    for w in words:
        cur.append(w)
        if len(' '.join(cur))>55 or w[-1] in '.?': parts.append(' '.join(cur)); cur=[]
    if cur: parts.append(' '.join(cur))
    n=sum(map(len,parts)); x=a
    for p in parts:
        y=x+(b-a)*len(p)/n; vtt+=[f'{ts(x)} --> {ts(y)}',p,'']; x=y
open(f'{OUT}/calllead-tour.en.vtt','w').write('\n'.join(vtt))
brand.save(f'{OUT}/calllead-tour-poster.jpg',quality=88)
# ---- video
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i','mix.wav',
 '-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-af','loudnorm=I=-16:TP=-1.5:LRA=11','-ar','48000','-c:a','aac','-b:a','128k',
 '-movflags','+faststart','-shortest',f'{OUT}/calllead-tour.mp4'],stdin=subprocess.PIPE)
prev=None
for i,d in enumerate(durs):
    for j in range(int(round(d*FPS))):
        t_=j/FPS; f=scene(i,t_,d)
        if i and t_<.4: f=Image.blend(prev,f,t_/.4)
        p.stdin.write(f.tobytes())
    prev=scene(i,d,d)
p.stdin.close(); p.wait()
