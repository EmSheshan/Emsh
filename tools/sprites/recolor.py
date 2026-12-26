"""Put the artist's own colours back on the model's sprite, for normal and shiny, at 15 colours."""
import sys,numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab,lab2rgb
A='/home/user/Emsh/lacadia/data/pokemonArt/'
def place(n,ref,fill=.8):
    im=Image.open(A+n+'.webp').convert('RGBA');bb=Image.open(A+ref+'.webp').convert('RGBA').getbbox();im=im.crop(bb);k=768*fill/max(im.size)
    im=im.resize((round(im.width*k),round(im.height*k)),1);c=Image.new('RGBA',(768,768),(255,255,255,0));c.paste(im,((768-im.width)//2,768-im.height-60));return np.asarray(c)
def km(x,w,k,it=40):
    c=[x[w.argmax()]]
    while len(c)<k:
        d=np.min([((x-q)**2).sum(1) for q in c],0);c.append(x[(d*w**.5).argmax()])
    c=np.array(c,float)
    for _ in range(it):
        l=((x[:,None]-c[None])**2).sum(2).argmin(1)
        for i in range(k):
            if (l==i).any(): c[i]=np.average(x[l==i],axis=0,weights=w[l==i])
    return c,l
def bins(x,q):
    u,inv,n=np.unique((x//q).astype(int),axis=0,return_inverse=True,return_counts=True);inv=inv.ravel()
    return np.stack([np.bincount(inv,x[:,i])/n for i in range(x.shape[1])],1),inv,n
def run(path,n,out,mats=10,fill=.8,maxc=15,shade=True):
    ai=np.asarray(Image.open(path).convert('RGB')).astype(float)
    best=max(((np.abs(np.diff(ai,axis=1)).sum(2)[:,x+7::8].sum(),x) for x in range(8)))[1],max(((np.abs(np.diff(ai,axis=0)).sum(2)[y+7::8].sum(),y) for y in range(8)))[1]
    ox,oy=best;ox-=8*(ox>0);oy-=8*(oy>0);pad=np.pad(ai,((8,8),(8,8),(0,0)),mode='edge')
    cells=pad[8+oy:8+oy+768+8,8+ox:8+ox+768+8];H,W=cells.shape[0]//8,cells.shape[1]//8;cells=cells[:H*8,:W*8]
    g=np.median(cells.reshape(H,8,W,8,3).transpose(0,2,1,3,4)[:,:,1:7,1:7].reshape(H,W,-1,3),axis=2)
    def art(name):
        a=np.pad(place(name,n,fill),((8,16),(8,16),(0,0)));return a[8+oy:8+oy+H*8,8+ox:8+ox+W*8]
    a,b=art(n),art(n+'_shiny');al=a[...,3]>127
    # silhouette: what differs from the white page, trusting the art's own holes
    near=np.abs(g-255).max(2)<22;cov=al.reshape(H,8,W,8).mean((1,3));lab,_=ndi.label(near);edge=np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]])
    bg=np.isin(lab,edge[edge>0])|(near&(cov<.3));on=~bg;l,_=ndi.label(on,np.ones((3,3)));z=np.bincount(l.ravel());z[0]=0;on=np.isin(l,np.flatnonzero(z>=12))&on
    # art materials, ink left out
    la,lb=rgb2lab(a[...,:3]/255.),rgb2lab(b[...,:3]/255.);L=np.where(al,la[...,0],100)
    ink=ndi.grey_closing(L,size=(11,11))-L>14;paint=al&~ndi.binary_dilation(ink)
    f=np.concatenate([la*[.5,1,1],lb*[.3,.6,.6]],2)[paint];m,inv,c=bins(f,4);k,lm=km(m,c.astype(float),mats);mt=np.full(al.shape,-1);mt[paint]=lm[inv]
    nn=ndi.distance_transform_edt(mt<0,return_distances=False,return_indices=True);mt=mt[nn[0],nn[1]]
    vote=np.stack([ndi.uniform_filter((mt==i)*1.,8)[4::8,4::8] for i in range(mats)]);M=vote.argmax(0)
    MA=np.array([np.median(la[paint&(mt==i)],axis=0) for i in range(mats)]);MB=np.array([np.median(lb[paint&(mt==i)],axis=0) for i in range(mats)])
    # clusters of the model's colours
    gl=rgb2lab(g/255.);x,inv,c=bins(gl[on],3);k,lc=km(x,c.astype(float)**.8,14);C=np.full((H,W),-1);C[on]=lc[inv]
    vivid={}
    for i in range(14):
        q=C==i
        if not q.any(): continue
        h=np.bincount(M[q],minlength=mats);ok=(h>=.2*h.sum())&(h>=14);dom=h.argmax();ok[dom]=True;M[q&~ok[M]]=dom
        chroma=np.hypot(*k[i][1:])
        if 3<=q.sum()<70 and chroma>30:         # eyes, tongue: take the art's own small vivid colour there
            big=np.kron(ndi.binary_dilation(q),np.ones((8,8)))>0;hue=np.arctan2(la[...,2],la[...,1])-np.arctan2(k[i][2],k[i][1]);hue=np.abs((hue+np.pi)%(2*np.pi)-np.pi)
            z=big&al&(np.hypot(la[...,1],la[...,2])>16)&(hue<1.45)&(la[...,0]>22)
            home=np.kron(q,np.ones((8,8)))>0
            if (z&home).sum()>=12: z&=home
            if z.sum()>=12: vivid[i]=(np.median(la[z],axis=0),np.median(lb[z],axis=0))
    e=on&~ndi.binary_erosion(np.pad(on,1))[1:-1,1:-1];s=ndi.gaussian_filter(on*1.,1.4);gy,gx=np.gradient(s);lit=gx*.5+gy*.85>.25*np.hypot(gx,gy)
    keys={};G=np.full((H,W),-1);PA=[];PB=[]
    def add(ka,kb,key):
        if key not in keys: keys[key]=len(PA);PA.append(ka);PB.append(kb)
        return keys[key]
    def tone(base,d,deep=False):
        if deep: return np.array([8+base[0]*.33,base[1]*.7,base[2]*.7])
        t=np.clip(base[0]+d,10,98);r=.75+.25*min(1,t/max(base[0],1));return np.array([t,base[1]*r+(2 if d<-5 else 0),base[2]*r-(5 if d<-5 else 0)])
    for i in range(mats):
        q=on&(M==i)
        if not q.any(): continue
        h=np.bincount(C[q&~e] if (q&~e).any() else C[q],minlength=14);r=k[h.argmax()][0]
        for j in np.unique(C[q]):
            d=k[j][0]-r;qq=q&(C==j)
            thin=ndi.binary_opening(qq,np.ones((2,2))).sum()<.45*qq.sum()
            if j in vivid: G[qq]=add(*vivid[j],('v',j))
            elif (d<-24 and (thin or r<45 or qq.sum()<25)) or (d<-9 and thin): G[qq]=add(tone(MA[i],0,True),tone(MB[i],0,True),('ink',i))
            else:
                d=np.clip(d*.8,-16,9);d=0 if abs(d)<4 else (-14 if d<0 else 8);G[qq]=add(tone(MA[i],d),tone(MB[i],d),(i,d))
        G[q&e&lit]=add(tone(MA[i],0,True),tone(MB[i],0,True),('ink',i))
    for i in range(mats):                       # parts the model left flat get one clean shadow, light from top left
        b0=keys.get((i,0));sh=keys.get((i,-14))
        if not shade or b0 is None or MA[i][0]<60 or (G==b0).sum()<90: continue
        if sh is not None and (G==sh).sum()>.12*(G==b0).sum(): continue
        q=ndi.binary_opening(G==b0,np.ones((2,2)));own=np.isin(G,[v for kk,v in keys.items() if kk[0]==i])|(M==i);inn=(own&on&(G!=keys.get(('ink',i),-9)));far=np.zeros_like(q);far[:-3,:-2]=inn[3:,2:]
        z=q&~far;z=ndi.binary_opening(z,np.ones((2,2)));G[z]=add(tone(MA[i],-14),tone(MB[i],-14),(i,-14))
    K=np.array([7.,0,-3]);G[on&e&~lit]=add(K,K,'black')
    PA,PB=np.array(PA),np.array(PB)
    while True:                                 # fold down to 15
        cnt=np.bincount(G[on],minlength=len(PA)).astype(float);u=np.flatnonzero(cnt)
        if len(u)<=maxc: break
        bestp=None
        for p in range(len(u)):
            for r in range(p+1,len(u)):
                i,j=u[p],u[r];d=(((PA[i]-PA[j])**2).sum()+.5*((PB[i]-PB[j])**2).sum())*min(cnt[i],cnt[j])**.35*(6 if any(keys.get(('v',c)) in (i,j) for c in vivid) else 1)
                if bestp is None or d<bestp[0]: bestp=(d,i,j) if cnt[i]>=cnt[j] else (d,j,i)
        _,i,j=bestp;G[G==j]=i
    ys,xs=np.where(on);G=G[ys.min():ys.max()+1,xs.min():xs.max()+1];h,w=G.shape;assert h<=80 and w<=80,(h,w)
    F=np.full((80,80),-1);F[79-h if h<80 else 0:][:h,(80-w)//2:(80-w)//2+w]=G
    for P,sfx in((PA,''),(PB,'_shiny')):
        rgb=(np.clip(lab2rgb(P[None])[0],0,1)*255).round().astype(np.uint8);im=np.zeros((80,80,4),np.uint8);im[F>=0,:3]=rgb[F[F>=0]];im[F>=0,3]=255;Image.fromarray(im).save(out+sfx+'.png')
    return w,h,len(u)
if __name__=='__main__':
    S=Image.new('RGB',(490*(len(sys.argv)-1),1470),(205,215,205))
    for i,a in enumerate(sys.argv[1:]):
        j,n,*fl=a.split(':');print(a,run(f'/tmp/m/out/{j}.png',n,f'/tmp/m/snap/{j}',fill=float(fl[0]) if fl else .8,shade=len(fl)<2))
        S.paste(Image.open(f'/tmp/m/out/{j}.png').resize((480,480)),(i*490,0))
        for r,x in enumerate(['','_shiny']): q=Image.open(f'/tmp/m/snap/{j}{x}.png').resize((480,480),0);S.paste(q,(i*490,490+490*r),q)
    S.save('/tmp/m/look.png')
