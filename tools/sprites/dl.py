from huggingface_hub import snapshot_download, hf_hub_download as h
import threading as T
j=[lambda:snapshot_download('John6666/pokesprite-diffusion-v10-sdxl',local_dir='poke',ignore_patterns=['*.md','*.png','*.jpg']),
 lambda:h('Muapi/pokemon-sprite-xl-pixelart-lora','pokemon-sprite-xl-pixelart-lora.safetensors',local_dir='lora')]
j+=[lambda:h('xinsir/controlnet-union-sdxl-1.0','diffusion_pytorch_model_promax.safetensors',local_dir='cn'),lambda:h('xinsir/controlnet-union-sdxl-1.0','config_promax.json',local_dir='cn')]
t=[T.Thread(target=x) for x in j];[x.start() for x in t];[x.join() for x in t];print('done')
