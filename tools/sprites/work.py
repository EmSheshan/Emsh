import os,time,json,glob,torch,numpy as np
from PIL import Image,ImageFilter
from diffusers import StableDiffusionXLControlNetUnionImg2ImgPipeline as P, ControlNetUnionModel as C, EulerAncestralDiscreteScheduler as S
from safetensors.torch import load_file
from gen import art,PR,NEG
torch.set_num_threads(4)
c=C.from_config(json.load(open('cn/config_promax.json')));print(c.load_state_dict(load_file('cn/diffusion_pytorch_model_promax.safetensors'),strict=False));c=c.to(torch.bfloat16)
p=P.from_pretrained('poke',controlnet=c,torch_dtype=torch.bfloat16);p.scheduler=S.from_config(p.scheduler.config);p.set_progress_bar_config(disable=True)
from diffusers import LCMScheduler as LC
EU=p.scheduler;LCM=LC.from_config(p.scheduler.config)
p.load_lora_weights('lora',weight_name='dmd2_sdxl_4step_lora_fp16.safetensors',adapter_name='dmd');p.to(torch.bfloat16)
def lines(im):
    g=np.asarray(im.convert('L').filter(ImageFilter.MaxFilter(9))).astype(int)-np.asarray(im.convert('L')).astype(int)
    m=np.clip((g-40)*3,0,255).astype(np.uint8);return Image.fromarray(m).convert('RGB')
def init(n,kind,fill):
    if kind=='hand':
        i=Image.open(f'/tmp/w/h/{n}.png').convert('RGBA');b=Image.new('RGB',(96,96),'white');b.paste(i,(8,8),i);return b.resize((768,768),0)
    from src import place
    q=place(n,n,fill);a=Image.new('RGB',(768,768),'white');a.paste(q,(0,0),q)
    return a if kind=='art' else a.resize((96,96),Image.LANCZOS).resize((768,768),0)
print('ready',flush=True)
while True:
    js=sorted(glob.glob('q/*.json'))
    if not js: time.sleep(1);continue
    j=json.load(open(js[0]));os.remove(js[0]);t=time.time()
    try:
        f=j.get('fast',1);p.set_adapters(['dmd'],[1.0 if f else 0.0]);p.scheduler=LCM if f else EU
        src=init(j['n'],j.get('init','art'),j.get('fill',.8));ctl=lines(init(j['n'],j.get('ctl','art'),j.get('fill',.8)))
        im=p(j.get('pre','pixel art, pokemon sprite, gen4, white background, simple background, ')+j.get('d',PR.get(j['n'],''))+j.get('post',''),negative_prompt=NEG+j.get('neg',''),image=src,control_image=[ctl],control_mode=[3],controlnet_conditioning_scale=j.get('cs',.6),control_guidance_end=j.get('ce',.7),strength=j.get('st',.9),num_inference_steps=j.get('steps',8),guidance_scale=j.get('g',1),generator=torch.Generator().manual_seed(j.get('seed',1))).images[0]
        im.save(f"out/{j['id']}.png");print(j['id'],round(time.time()-t),'s',flush=True)
    except Exception as e: print('ERR',j['id'],repr(e)[:300],flush=True)
