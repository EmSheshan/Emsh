"""The watercolour filter (used by paint-habitats.py and paint-banners.py; run from the repository's root)."""
# Repaints a habitat photo as a sketchy watercolour: simplified washes, pooled pigment, paper grain, loose pencil line.
import cv2,numpy as np,sys,os
from concurrent.futures import ThreadPoolExecutor
SRC='environments/';W,H=tuple(map(int,os.environ.get('WH','1400x980').split('x')))
def noise(b,s,h=H,w=W):
    r=np.random.default_rng(s);k=np.hypot(np.fft.fftfreq(h)[:,None]*h,np.fft.fftfreq(w)[None]*w);k[0,0]=1
    n=np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(h,w)))/k**b)).astype(np.float32);return (n-n.mean())/n.std()
N={k:noise(*v) for k,v in dict(big=(1.7,1),mid=(1.15,2),fine=(.35,3),wx=(1.35,4),wy=(1.35,5),ink=(1.0,6),grain=(.05,7)).items()}
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def warp(f,a):return cv2.remap(f,xx+N['wx']*a,yy+N['wy']*a,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
def sectors(r):
    y,x=np.mgrid[-r:r+1,-r:r+1].astype(np.float32);R=np.hypot(x,y);A=np.arctan2(y,x);K=[]
    for i in range(8):
        d=np.abs((A-i*np.pi/4+np.pi)%(2*np.pi)-np.pi);k=np.clip(1.15-d/(np.pi/4),0,1)*(R<=r+.3)*np.exp(-(R/r)**2*.8);k[r,r]=.5;K.append(k/k.sum())
    return K
def kuwahara(f,r):
    f=f.astype(np.float32);g=f.mean(2);out=0;ws=0
    for K in sectors(r):
        b=lambda z:cv2.filter2D(z,-1,K,borderType=cv2.BORDER_REFLECT)
        m=b(f);v=np.maximum(b(g*g)-b(g)**2,0).astype(np.float64);w=1/(2e-5+v)**4;out=out+m*w[...,None];ws=ws+w
    return (out/ws[...,None]).astype(np.float32)
G=lambda f,s:cv2.GaussianBlur(f,(0,0),s)
def crop(name):
    f=cv2.imread(SRC+name+'.jpg').astype(np.float32)/255;h,w=f.shape[:2]
    if w/h>W/H:x=int((w-h*W/H)/2);f=f[:,x:w-x]
    else:y=int((h-w*H/W)*.55);f=f[y:y+int(w*H/W)]
    return cv2.resize(f,(W,H),interpolation=cv2.INTER_AREA if f.shape[1]>W else cv2.INTER_CUBIC)
def paint(f,lift=.60,floor=39):
    # washes
    s=f.astype(np.float64)
    for r in(10,8,6):s=kuwahara(s,r)
    s=np.clip(s,0,1).astype(np.float32);lab=cv2.cvtColor(s,cv2.COLOR_BGR2LAB);L=lab[...,0]
    lo,hi=np.percentile(L,[1,99]);L=np.clip((L-lo)/max(hi-lo,25),0,1);m=L.mean();L=L**np.clip(np.log(lift)/np.log(max(m,.05)),.42,1.15);L=floor+(99-floor)*L
    n=L/8.5+N['mid']*.10;fl=np.floor(n);t=n-fl;Lq=(fl+1/(1+np.exp(-(t-.5)*11)))*8.5;L=.45*L+.55*Lq
    ab=lab[...,1:];c=np.hypot(ab[...,0],ab[...,1])+1e-3;ab=G(ab,2.5);ab*=((60*np.tanh(c*2.0/60))/c)[...,None];sh=np.clip((62-L)/30,0,1);ab+=np.dstack([sh*2,sh*-13]).astype(np.float32)
    p=cv2.cvtColor(np.dstack([L,ab]).astype(np.float32),cv2.COLOR_LAB2BGR);p=np.clip(warp(p,2.6),.02,1)
    # pigment density: uneven load, darker where a wash dries at its edge, grains settling into the paper
    g=p.mean(2);edge=np.clip(G(g,5)-g,0,.2)*2.4+np.clip(np.hypot(cv2.Sobel(G(g,1.4),cv2.CV_32F,1,0),cv2.Sobel(G(g,1.4),cv2.CV_32F,0,1))/8,0,.12)*1.6
    d=1+N['big']*.13+N['mid']*.10+edge+N['fine']*.07*(1.25-g)+N['grain']*.05*(1.1-g)
    blot=1/(1+np.exp(-(N['big']*1.6+N['mid']*.5-2.1)*7));d-=blot*.34
    paper=np.array([.905,.965,.988],np.float32)*(1+N['fine']*.012)[...,None]
    o=paper*np.power(p,np.clip(d,.25,2)[...,None])
    # pencil: broken contour plus a little loose hatching in the shade
    q=G(f.mean(2),1.2);q=np.log(q+.04);D=G(q,1.5)-1.0*G(q,3.4);line=1/(1+np.exp((D+.038)*70));line=warp(line,1.6)*np.clip(.62+N['ink']*.42,0,1)
    q2=G(np.log(s.mean(2)+.04),1);D2=G(q2,1.4)-G(q2,4.5);ct=warp(1/(1+np.exp((D2+.04)*60)),1.6)*np.clip(.85+N['ink']*.3,0,1)
    u=(xx*.74+yy*.67+N['wx']*7)/6.5*np.pi*.5;hat=np.clip(np.sin(u)-.45,0,1)*1.6*np.clip((.42-g)*3.2,0,1)*np.clip(.5+N['ink']*.8,0,1)
    k=np.clip(line*.6+ct*.6+hat*.34,0,.78)*(.86+.14*np.clip(N['grain'],-1,1))
    ink=np.array([.30,.20,.16],np.float32);o=o*(1-k[...,None])+ink*k[...,None]
    return (np.clip(o,0,1)*255).astype(np.uint8)
