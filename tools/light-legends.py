"""Paints the box legends as shapes of prismatic light for the region banners.

    python3 tools/light-legends.py

The glow, the split colours and the soft edges are all in the picture, so the browser only
has to lay it down: no filters, masks or blend modes, which are slow on a wide banner.
"""
import numpy as np, cv2
from PIL import Image

SIZE, LEGENDS = 900, {"lacadia": ["albythos", "xerasige"], "andela": ["khamathos", "dwemaldos"]}
soft = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))

def shift(a, dx, dy):
    return cv2.warpAffine(a, np.float32([[1, 0, dx], [0, 1, dy]]), a.shape[::-1])

def prism(t):
    """Pale spectrum colours: t runs round the circle."""
    return np.stack([.70 + .30 * np.cos(2 * np.pi * (t - p)) for p in (0, .36, .68)], -1) ** .8

for region, names in LEGENDS.items():
    for name in names:
        art = Image.open(f"{region}/data/pokemonArt/full/{name}.webp").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        rgba = np.asarray(art).astype(np.float32) / 255
        a = rgba[..., 3]
        lum = (rgba[..., :3] @ np.float32([.3, .59, .11])) * a
        # what is drawn: the outline, and the ink lines inside it, as thin threads of light
        g = lambda x: cv2.magnitude(cv2.Sobel(x, cv2.CV_32F, 1, 0), cv2.Sobel(x, cv2.CV_32F, 0, 1))
        rim = np.clip(g(soft(a, 1.4)) * .9, 0, 1)
        lines = np.clip(g(soft(lum, 1.1)) * .75, 0, 1) * a
        tone = step(lum, .1, .95) * a
        thread = np.clip(rim + lines * .8, 0, 1)
        y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
        # the spectrum sweeps across the body and bends with its light and dark
        sweep = x * 1.7 + y * 1.2 + soft(lum, 14) * .7 + .35
        # like light through a crystal, red, green and blue leave the edges a little apart
        d = SIZE * .0065
        split = np.stack([shift(thread, -d, -d * .5), thread, shift(thread, d, d * .5)], -1)
        bloom = soft(thread, 9) * 1.5 + soft(a, 34) * .22
        split = soft(split, 1.3)
        light = prism(sweep) * (tone * .20 + a * .07)[..., None] + split * .62 * (prism(sweep + .3) * .5 + .5) + prism(sweep + .15) * bloom[..., None] * .34
        # it dissolves toward the rim of the picture and as it goes down into the land
        r = np.hypot((x - .5) / .5, (y - .47) / .53)
        light *= ((1 - step(r, .55, 1.0)) * (1 - .45 * step(y, .45, .95)))[..., None]
        light = 1 - np.exp(-light * 1.35)
        alpha = light.max(-1)
        color = np.where(alpha[..., None] > 1e-3, light / np.maximum(alpha, 1e-3)[..., None], 1)
        # light is never dark: colours stay close to white
        color = 1 - (1 - color) * .72
        # the shimmer: two half-size pictures of soft slanted gleams along the threads, which take turns to fade in
        slant = (x * .9 + y * .55 + .05 * np.sin(y * 9)) * 2.6
        for half, gleam in (("a", 0), ("b", .5)):
            band = step(np.cos(2 * np.pi * (slant - gleam)), .1, 1)
            glow = np.clip(thread * 1.1 + soft(thread, 5) * .9 + tone * .16, 0, 1) * band * (1 - step(r, .55, 1.0))
            tint = 1 - (1 - prism(sweep + .5)) * .55
            pic = cv2.resize(np.dstack([tint, glow]).astype(np.float32), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)
            Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}-{half}.webp", quality=80, alpha_quality=85, method=6)
        out = np.dstack([color, alpha])
        Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}.webp", quality=82, alpha_quality=85, method=6)
