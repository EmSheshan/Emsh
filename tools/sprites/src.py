"""Places the art on the 768px page the model works from. Both the render and the recolour use this, so they line up."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
A='/home/user/Emsh/lacadia/data/pokemonArt/'
FACE={'springbun':(335,290,120,1.5),'stratoclysm':(285,510,85,1.4)}   # centre, reach and swell of the head, in art pixels
def load(name,ref):
    a=np.asarray(Image.open(A+name+'.webp').convert('RGBA')).astype(float)
    a=np.pad(a,((60,60),(60,60),(0,0)))
    if ref in FACE:
        x,y,r,z=FACE[ref];x+=60;y+=60;yy,xx=np.mgrid[:a.shape[0],:a.shape[1]].astype(float);d=np.hypot(yy-y,xx-x)/(r*2)
        f=1-(1-1/z)*np.clip(1-d**2,0,1)**1.5;p=[y+(yy-y)*f,x+(xx-x)*f];al=ndi.map_coordinates(a[...,3],p,order=1)
        a=np.stack([ndi.map_coordinates(a[...,i]*a[...,3]/255,p,order=1)/np.maximum(al/255,1e-3) for i in range(3)]+[al],2)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def place(name,ref,fill):
    im=load(name,ref);bb=load(ref,ref).getchannel('A').point(lambda v:255*(v>8)).getbbox();im=im.crop(bb);k=768*fill/max(im.size)
    im=im.resize((round(im.width*k),round(im.height*k)),1);c=Image.new('RGBA',(768,768),(255,255,255,0));c.paste(im,((768-im.width)//2,min(768-im.height-16,(768-im.height)//2+20)));return c
def size_for(height_m):
    """Longest side in pixels on the 96px canvas, from dex height: 0.3 m -> 34 (Springbun), 3.8 m and up -> 92 (Stratoclysm)."""
    return round(float(np.clip(34+58*np.log(max(height_m,.05)/.3)/np.log(3.8/.3),28,92)))
