"""Paints the box legends for the region banners, and their shimmer.

    python3 tools/light-legends.py

Each legend is its own art at full strength, tinted by its scene: the sky's light above, the
land's colour rising from below. Two small pictures of slanted rainbow gleams in its shape take
turns to fade in over it (.spirit in shared/game.css).
They are pictures so that the browser needs no filters, masks or blend modes, which are slow on a
wide banner.
"""
import numpy as np, cv2
from PIL import Image

SIZE, LEGENDS = 450, {"lacadia": ["albythos", "xerasige"], "andela": ["khamathos", "dwemaldos"]}
AIR = {"lacadia": ((120, 190, 232), (40, 120, 150)), "andela": ((150, 222, 226), (196, 120, 84))}   # sky, land
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
rainbow = lambda t: np.stack([.72 + .28 * np.cos(2 * np.pi * (t - p)) for p in (0, .36, .68)], -1)

y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
slant = (x * .9 + y * .55 + .05 * np.sin(y * 9)) * 2.6
for region, names in LEGENDS.items():
    for name in names:
        full = Image.open(f"{region}/data/pokemonArt/full/{name}.webp")
        big = np.asarray(full.convert("RGBA").resize((900, 900), Image.LANCZOS)).astype(np.float32)
        down = np.linspace(0, 1, 900, dtype=np.float32)[:, None, None]
        sky, land = (np.float32(c) for c in AIR[region])
        haze = .16 + .38 * np.clip((down - .25) / .6, 0, 1) ** 1.3
        big[..., :3] += (sky * (1 - down) + land * down - big[..., :3]) * haze
        Image.fromarray((big + .5).clip(0, 255).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}.webp", quality=86, alpha_quality=92, method=6, icc_profile=full.info.get("icc_profile"))
        art = Image.open(f"{region}/data/pokemonArt/full/{name}.webp").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        rgba = np.asarray(art).astype(np.float32) / 255
        light = step(rgba[..., :3] @ np.float32([.3, .59, .11]), .08, .5)   # dark lines stay dark
        for half, turn in (("a", 0), ("b", .5)):
            band = step(np.cos(2 * np.pi * (slant - turn)), .1, 1)
            pic = np.dstack([rainbow(x * 1.7 + y * 1.2 + turn), rgba[..., 3] * light * band * .5])
            Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}-{half}.webp", quality=84, alpha_quality=88, method=6)
