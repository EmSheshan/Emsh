"""Paints the watercolour washes behind the Pokémon in the dex and evolution lines.

    python3 tools/paint-washes.py

Two sheets of 18 washes, one per type (6 across, 3 down, in the order of TYPES): wash.webp covers
a whole tile, wash-bleed.webp is the second type's paint running in from the right. The positions
in shared/game.css (--wash-fire and so on) follow the same order.
"""
import re
import numpy as np, cv2
from PIL import Image

TYPES = "normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy".split()
W, H = 360, 300
css = open("shared/game.css").read()
color = {t: np.float32([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for t, h in re.findall(r"--type-(\w+): #(\w{6})", css)}
step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
y, x = np.mgrid[0:H, 0:W].astype(np.float32)

def noise(rng, size, octaves=4):
    out = np.zeros((H, W), np.float32)
    for o in range(octaves):
        s = size / 2 ** o
        n = cv2.resize(rng.standard_normal((int(H / s) + 4, int(W / s) + 4)).astype(np.float32), None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
        out += n[:H, :W] / 1.9 ** o
    return out / out.std()

def warp(a, rng, by):
    return cv2.remap(a, x + noise(rng, 60) * by, y + noise(rng, 60) * by, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def paint(rng, c):
    """How a colour dries: thin and thick, a few blooms with dark rims, pigment settled in the paper."""
    pool = warp(noise(rng, 150, 3), rng, 16)
    thick = .78 + .22 * pool + .06 * warp(noise(rng, 34), rng, 8)
    for level, dark in ((.75, .27), (-.55, .23)):          # where water pushed the paint back
        edge = pool + .16 * noise(rng, 22) - level
        thick += dark * np.exp(-np.clip(edge, 0, 9) / .10) * (edge > 0) - dark * .8 * np.exp(-np.clip(-edge, 0, 9) / .38) * (edge <= 0)
    thick += .055 * noise(rng, 3, 2) * (.5 + .5 * step(thick, .6, 1.5))
    thick = cv2.GaussianBlur(np.clip(thick, .24, 1.5), (0, 0), .6)
    return np.clip(c[None, None] * .985, .02, 1) ** (thick[..., None] * 1.06), pool

def sheet(cells, name, mode, **k):
    rows = [np.hstack(cells[i:i + 6]) for i in range(0, 18, 6)]
    Image.fromarray((np.clip(np.vstack(rows), 0, 1) * 255 + .5).astype(np.uint8), mode).save(f"environments/painted/{name}.webp", method=6, **k)

base, bleed = [], []
for i, t in enumerate(TYPES):
    rng = np.random.default_rng(40 + i)
    base.append(paint(rng, color[t])[0])
    rgb, _ = paint(rng, color[t])
    # the front of the second colour: fingers and backruns, soft in places and crisp in others
    front = (x / W - .50) * 5.2 + .62 * warp(noise(rng, 120, 3), rng, 14) + .07 * noise(rng, 12)
    soft = .55 + 1.15 * step(noise(rng, 130, 2), -.9, 1.1)
    a = step(front, -soft, soft)
    rim = np.exp(-((front - soft * .7) / .14) ** 2) * (1 - step(soft, .6, 1.1))
    rgb = rgb * (1 - .16 * rim[..., None])
    bleed.append(np.dstack([rgb, a * .96]))
sheet(base, "wash", "RGB", quality=84)
sheet(bleed, "wash-bleed", "RGBA", quality=78, alpha_quality=60)
