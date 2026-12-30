# Wide dex banners: a painted scene, plus the same scene with its sky cut away so the title can stand
# behind the skyline. The photos are Emsh's own picks (environments/banners/).
#     python3 tools/paint-banners.py [lake|houses|towers ...]
import os,sys;os.environ['WH']='1920x660'
sys.path.insert(0,os.path.dirname(__file__))
import cv2,numpy as np
from watercolor import paint
W,H=1920,660;SRC='environments/banners/';OUT='environments/painted/banner-'
lab=lambda f:cv2.cvtColor(f,cv2.COLOR_BGR2LAB).astype(int)
def top_part(m):
    """Only the pieces of `m` that reach the top edge."""
    n,l=cv2.connectedComponents(m.astype(np.uint8));return np.isin(l,[i for i in np.unique(l[:6]) if i]).astype(np.uint8)
def grab(p,seed):
    """Finds the sky by GrabCut at half size; seed(L, y, x) marks 0 sky, 1 land, 2 maybe sky, 3 maybe land."""
    s=cv2.resize(p,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA);y,x=np.mgrid[0:s.shape[0],0:s.shape[1]]
    g=seed(lab(cv2.GaussianBlur(s,(0,0),1)),y,x).astype(np.uint8);b=np.zeros((1,65));w=b.copy();cv2.grabCut(s,g,None,b,w,6,cv2.GC_INIT_WITH_MASK)
    sky=top_part((g==0)|(g==2));return np.clip(cv2.GaussianBlur(cv2.resize(sky.astype(np.float32),p.shape[1::-1],interpolation=cv2.INTER_CUBIC),(0,0),1.2),0,1)
def smooth_sky(p):
    """The lake's sky has no clouds: it is whatever is smooth, blue and joined to the top."""
    b=cv2.bilateralFilter(p,7,18,5);g=cv2.cvtColor(b,cv2.COLOR_BGR2GRAY).astype(np.float32);L=lab(b)
    flat=(cv2.blur(cv2.magnitude(cv2.Sobel(g,cv2.CV_32F,1,0),cv2.Sobel(g,cv2.CV_32F,0,1)),(5,5))<7)&(L[...,2]<126)&(L[...,0]>140);flat[380:]=False
    n,l=cv2.connectedComponents(cv2.erode(flat.astype(np.uint8),np.ones((3,3))));sky=cv2.dilate((l==l[5,1000]).astype(np.uint8),np.ones((9,9)))
    return cv2.GaussianBlur(cv2.morphologyEx(sky,cv2.MORPH_CLOSE,np.ones((9,9))).astype(np.float32),(0,0),1)
def finish(name,scene,land,**k):
    im=paint(np.clip(scene,0,1).astype(np.float32),**k);a=(np.clip((land-.5)*1.6+.45,0,1)*255).astype(np.uint8)
    cv2.imwrite(OUT+name+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,84]);cv2.imwrite(OUT+name+'-front.webp',np.dstack([im,a]),[cv2.IMWRITE_WEBP_QUALITY,84])
def lake():
    # Pressed flatter, so peaks, forest and their reflection all fit under a higher painted sky, and moved
    # left, so the tallest peak stands beside the name instead of on its first letter. The range and
    # the forest go on, mirrored, for the last strip on the right.
    p=cv2.imread(SRC+'lake.jpg');a=np.dstack([p/255.,1-smooth_sky(p)]).astype(np.float32)[2:,300:]
    w,up=1750,86;a=cv2.resize(a,(w,int(a.shape[0]*.58)),interpolation=cv2.INTER_AREA)[:H-up];a=np.hstack([a,a[:,::-1][:,:W-w]])
    y=np.linspace(0,1,H)[:,None,None];stops=np.array([[.76,.43,.13],[.90,.63,.32],[.96,.86,.72]]);u=np.clip(y/.55,0,1)*2
    out=np.repeat(np.where(u<1,stops[0]+(stops[1]-stops[0])*u,stops[1]+(stops[2]-stops[1])*(u-1)),W,1);land=np.zeros((H,W))
    k=a[...,3:];out[up:]=a[...,:3]*k+out[up:]*(1-k);land[up:]=k[...,0]
    finish('lake',out,land,lift=.60,floor=30)
def flat(name,seed,t,top,to=W,**k):
    p=cv2.imread(SRC+name+'.jpg');sky=grab(p,seed);p,sky=p[:,:to],sky[:,:to];h=int(p.shape[0]*t)
    f=cv2.resize(p,(W,h),interpolation=cv2.INTER_AREA)[top:top+H]/255.;s=cv2.resize(sky,(W,h),interpolation=cv2.INTER_AREA)[top:top+H]
    finish(name,f,1-s,**k)
def houses_sky(L,y,x):
    g=np.full(y.shape,3);g[(L[...,0]>195)&(L[...,2]<131)&(y<300)]=2;g[(y<75)&(L[...,0]>170)]=0;g[(y>305)|(L[...,2]>140)|(L[...,0]<150)]=1;return g
def towers_sky(L,y,x):
    g=np.full(y.shape,3);g[(L[...,2]<128)&(L[...,0]>130)&(y<268)]=2;g[(y<40)&(L[...,2]<135)&(x<680)]=0;g[(y>270)|(L[...,0]<85)]=1;return g
def houses():flat('houses',houses_sky,.82,128,lift=.62,floor=34)
def towers():flat('towers',towers_sky,.80,0,1720,lift=.56,floor=30)
for f in(sys.argv[1:] or ['lake','houses','towers']):globals()[f]()
