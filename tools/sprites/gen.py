import sys,time,json,torch,os
from PIL import Image
from diffusers import StableDiffusionXLImg2ImgPipeline as P, EulerAncestralDiscreteScheduler as S
torch.set_num_threads(4)
A='/home/user/Emsh/lacadia/data/pokemonArt/'
def art(n,fill=.8):
    im=Image.open(A+n+'.webp').convert('RGBA');im=im.crop(im.getbbox());k=768*fill/max(im.size)
    im=im.resize((round(im.width*k),round(im.height*k)),1);c=Image.new('RGB',(768,768),'white');c.paste(im,((768-im.width)//2,768-im.height-60),im);return c
PR={'springbun':'pokemon (creature), no humans, solo, rabbit, light green fur, huge drooping ears with cream insides, cream leaf tuft on head, purple eyes, open mouth, smile, cream belly, dark green paws, fluffy white tail, full body, standing',
'stratoclysm':'pokemon (creature), no humans, solo, dragon, insect, dark teal head and armor, orange wings, four wings, cream segmented serpent body, curled tail, glowing orange eyes, horns, full body, flying'}
NEG='lowres, blurry, text, watermark, multiple views, human, gradient background, 3d, photo'
if __name__=='__main__':
    p=P.from_pretrained('poke',torch_dtype=torch.bfloat16);p.scheduler=S.from_config(p.scheduler.config);p.set_progress_bar_config(disable=True)
    for a in sys.argv[1:]:
        n,st,seed,steps=a.split(':');t=time.time()
        im=p('pixel art, pokemon sprite, gen4, white background, simple background, '+PR[n],negative_prompt=NEG,image=art(n),strength=float(st),num_inference_steps=int(steps),guidance_scale=6,generator=torch.Generator().manual_seed(int(seed))).images[0]
        os.makedirs('out',exist_ok=True);im.save('out/'+a.replace(':','_')+'.png');print(a,round(time.time()-t),'s',flush=True)
