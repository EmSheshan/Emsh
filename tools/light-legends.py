"""Paints the shimmer for the box legends on the region banners.

    python3 tools/light-legends.py

The legends themselves are their own art at lower opacity (.spirit in shared/game.css). This makes
two small pictures of slanted rainbow gleams in the shape of each one, which take turns to fade in.
They are pictures so that the browser needs no filters, masks or blend modes, which are slow on a
wide banner.
"""
import numpy as np, cv2
from PIL import Image

SIZE, LEGENDS = 450, {"lacadia": ["albythos", "xerasige"], "andela": ["khamathos", "dwemaldos"]}
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
rainbow = lambda t: np.stack([.72 + .28 * np.cos(2 * np.pi * (t - p)) for p in (0, .36, .68)], -1)

y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
slant = (x * .9 + y * .55 + .05 * np.sin(y * 9)) * 2.6
for region, names in LEGENDS.items():
    for name in names:
        art = Image.open(f"{region}/data/pokemonArt/full/{name}.webp").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        rgba = np.asarray(art).astype(np.float32) / 255
        light = step(rgba[..., :3] @ np.float32([.3, .59, .11]), .08, .5)   # dark lines stay dark
        for half, turn in (("a", 0), ("b", .5)):
            band = step(np.cos(2 * np.pi * (slant - turn)), .1, 1)
            pic = np.dstack([rainbow(x * 1.7 + y * 1.2 + turn), rgba[..., 3] * light * band * .5])
            Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}-{half}.webp", quality=84, alpha_quality=88, method=6)
