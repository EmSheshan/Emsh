# Sprite maker

Turns Fakemon art into 96x96, 15-colour sprites (normal and shiny) with an image model that runs locally on a CPU.

1. `dl.py` downloads the models from Hugging Face (about 10 GB): PokeSprite Diffusion (`John6666/pokesprite-diffusion-v10-sdxl`, licence faipl-1.0-sd) and the ControlNet that holds the pose (`xinsir/controlnet-union-sdxl-1.0`). Also fetch `dmd2_sdxl_4step_lora_fp16.safetensors` from `tianweiy/DMD2` into `lora/`; it makes renders take about a minute. Set `HF_HUB_DISABLE_XET=1`.
2. `work.py` renders jobs dropped in `q/*.json`. Needs about 11 GB of memory, so run nothing else heavy beside it. Paths assume `/tmp/m`.
3. `recolor.py job:name[:size[:flat]]` snaps the render to real pixels and puts the art's own colours back.

Sizes follow dex height (`size_for` in `src.py`); `fill` is that size divided by 96. `src.py` also swells heads so faces survive. Small Fakemon need their pixels cleaned by hand after the recolour (`touch_96.py` does Springbun and the Stratoclysm horns).

The 96x96 versions: Stratoclysm seed 1, st .8, cs .6, ce .7, fill .96, `flat`. Springbun seed 6, st .65, cs .6, ce .7, fill .355, `flat`. Raw renders are in `renders/`.

Earlier 80x80 settings:
- Springbun: seed 1, st .82, cs .5, ce .6, fill .72. Prompt: "pixel art, pokemon sprite, gen4, thick black outline, cel shading, strong shadows, vivid colors, white background, pokemon (creature), solo, green rabbit, big drooping ears, yellow leaf on head, big purple eyes, open mouth, smile, yellow belly, dark green paws, white fluffy tail"
- Stratoclysm: seed 1, st .9, cs .5, ce .6, fill .8, recoloured with `flat`. Prompt: "pixel art, pokemon sprite, gen4, thick black outline, dark outline, cel shading, vivid colors, high contrast, white background, simple background, pokemon (creature), no humans, solo, dragon, dark blue-green head, dark armor, orange wings, white segmented serpent body, curled tail, glowing orange eyes, brown horns, full body, flying"
- Keep prompts under 77 tokens.
