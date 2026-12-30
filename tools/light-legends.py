"""Paints the box legends as pale, see-through figures for the region banners.

    python3 tools/light-legends.py

Their own line art is the darkest part, over a body of thin prismatic light. All of it is in the
picture, so the browser only has to lay it down: no filters, masks or blend modes, which are slow
on a wide banner.
"""
import numpy as np, cv2
from PIL import Image

SIZE, LEGENDS = 900, {"lacadia": ["albythos", "xerasige"], "andela": ["khamathos", "dwemaldos"]}
INK = np.float32([.13, .11, .34])
soft = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))

def prism(t):
    """Pale spectrum colours: t runs round the circle."""
    return np.stack([.70 + .30 * np.cos(2 * np.pi * (t - p)) for p in (0, .36, .68)], -1) ** .8

def save(color, alpha, name, size=SIZE):
    pic = np.dstack([color, alpha]).astype(np.float32)
    if size != SIZE:
        pic = cv2.resize(pic, (size, size), interpolation=cv2.INTER_AREA)
    Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"shared/spirits/{name}.webp", quality=84, alpha_quality=88, method=6)

y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
for region, names in LEGENDS.items():
    for name in names:
        art = Image.open(f"{region}/data/pokemonArt/full/{name}.webp").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        rgba = np.asarray(art).astype(np.float32) / 255
        a = rgba[..., 3]
        lum = rgba[..., :3] @ np.float32([.3, .59, .11])
        flat = lum * a + (1 - a)   # on white, so the outline counts as a line too
        # the ink: thin and darker than what lies on both sides of it (large dark areas are not lines)
        near = cv2.morphologyEx(flat, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
        ink = step(near - flat, .10, .42) * a
        edge = np.clip(a - cv2.erode(a, np.ones((5, 5))), 0, 1)   # dark parts keep an outline as well
        ink = np.clip(np.maximum(soft(ink, .7) * 1.15, edge * .9), 0, 1)
        tone = soft(step(near, .05, .95), 1.5)
        sweep = x * 1.7 + y * 1.2 + soft(lum * a, 14) * .7 + .35
        body = 1 - (1 - prism(sweep)) * .5
        body *= (.88 + .12 * tone)[..., None]
        # it thins out as it goes down into the land
        fade = 1 - .5 * step(y, .5, 1)
        veil = a * (.52 + .20 * tone)
        color = body * (1 - ink[..., None]) + INK * ink[..., None]
        save(color, (veil * (1 - ink) + .92 * ink) * fade, name)
        # the shimmer: two half-size pictures of soft slanted gleams in the body, never on the lines, which take turns
        slant = (x * .9 + y * .55 + .05 * np.sin(y * 9)) * 2.6
        for half, gleam in (("a", 0), ("b", .5)):
            band = step(np.cos(2 * np.pi * (slant - gleam)), .1, 1)
            save(1 - (1 - prism(sweep + .5)) * .45, a * (1 - ink) ** 2 * (.25 + .5 * tone) * band * fade, f"{name}-{half}", SIZE // 2)
