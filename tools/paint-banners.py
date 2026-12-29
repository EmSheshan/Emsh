# Wide dex banners: a painted scene, plus the same scene with its sky cut away so the title can stand behind the skyline.
import os;os.environ['WH']='1920x660'
import cv2,numpy as np
from watercolor import paint,SRC
OUT='environments/painted/'
COWS=[(115,255,137,278),(208,280,230,294),(293,292,306,310),(320,295,360,320),(376,300,425,320),(452,313,468,322),(505,304,514,318),(533,314,553,328),(530,358,575,386),(673,345,688,371),(755,365,788,389),(768,330,786,342),(812,338,826,350),(850,350,868,360)]
def make(out,name,y0,seed,boxes=(),**k):
    p=cv2.imread(SRC+name+'.jpg')
    if boxes:
        m=np.zeros(p.shape[:2],np.uint8)
        for a,b,c,d in boxes:cv2.rectangle(m,(a*2-4,b*2-4),(c*2+4,d*2+4),255,-1)
        p=cv2.inpaint(p,m,7,cv2.INPAINT_TELEA)
    f=p[y0:y0+660];s=cv2.resize(f,(960,330),interpolation=cv2.INTER_AREA)
    g=seed(cv2.cvtColor(cv2.GaussianBlur(s,(0,0),1),cv2.COLOR_BGR2LAB).astype(int),np.mgrid[0:330,0:960][0]).astype(np.uint8)
    b=np.zeros((1,65));w=np.zeros((1,65));cv2.grabCut(s,g,None,b,w,5,cv2.GC_INIT_WITH_MASK)
    sky=((g==0)|(g==2)).astype(np.uint8)
    n,l=cv2.connectedComponents(sky);sky=np.isin(l,[i for i in np.unique(l[:3]) if i and (sky[l==i]).any()]).astype(np.uint8)
    land=cv2.morphologyEx(1-sky,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    a=cv2.resize(land.astype(np.float32),(1920,660),interpolation=cv2.INTER_CUBIC);a=(np.clip((cv2.GaussianBlur(a,(0,0),1.3)-.5)*2.2+.35,0,1)*255).astype(np.uint8)
    im=paint(f.astype(np.float32)/255,**k)
    cv2.imwrite(OUT+out+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,84]);cv2.imwrite(OUT+out+'-front.webp',np.dstack([im,a]),[cv2.IMWRITE_WEBP_QUALITY,84])
def day(L,y):
    g=np.full(L.shape[:2],3);g[(L[...,2]<126)&(L[...,0]>165)]=2;g[y<40]=0;g[(L[...,2]>134)|(L[...,0]<120)]=1;g[y>235]=1;return g
def night(L,y):
    g=np.full(L.shape[:2],2);g[L[...,0]<62]=3;g[y<55]=0;g[L[...,0]<36]=1;g[y>255]=1;return g
make('banner-andela','rocky-plain',90,day,COWS)
make('banner-lacadia','aurora-lake',310,night,lift=.50,floor=26)
