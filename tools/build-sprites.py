#!/usr/bin/env python3
"""Turn Fakemon art into real low-res pixel sprites (80x80 as in Gen 4, 15 colours + transparent).

    pip install pillow numpy scipy scikit-image
    python3 tools/build-sprites.py springbun snapbun --out sprites

This is not a plain shrink. The ink lines are pulled off the art and redrawn one
pixel wide, the paint underneath is voted into a small palette, and the outline
is tinted by the colour next to it. The shiny uses the very same pixels with a
second palette, as in the games. Per-Fakemon sizes and hand-placed pixels (eyes,
mostly) live in tools/sprites.json.
"""
import argparse, csv, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab, lab2rgb
from skimage.morphology import thin

ROOT = Path(__file__).resolve().parent.parent
CANVAS = 80


def load(pid, shiny=False):
    for region in ("lacadia", "andela"):
        p = ROOT / region / "data/pokemonArt" / f"{pid}{'_shiny' if shiny else ''}.webp"
        if p.exists():
            return np.asarray(Image.open(p).convert("RGBA"))
    return None


def kmeans(x, w, k, seed=0, iters=60):
    """Weighted k-means started from spread-out points, so small accents survive."""
    c = [np.average(x, axis=0, weights=w)]
    for _ in range(k):
        d = np.min([((x - q) ** 2).sum(1) for q in c], axis=0)
        c.append(x[np.argmax(d * w ** 0.5)])
    c = np.array(c[1:])
    for _ in range(iters):
        lab = ((x[:, None] - c[None]) ** 2).sum(2).argmin(1)
        for i in range(k):
            m = lab == i
            if m.any():
                c[i] = np.average(x[m], axis=0, weights=w[m])
    return c


def cells(mask, H, W, s, oy, ox):
    """Share of each sprite pixel's footprint covered by a source mask."""
    ii = np.pad(mask.astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    ys = np.clip(np.round(oy + np.arange(H + 1) * s), 0, mask.shape[0]).astype(int)
    xs = np.clip(np.round(ox + np.arange(W + 1) * s), 0, mask.shape[1]).astype(int)
    t = ii[ys][:, xs]
    return (t[1:, 1:] - t[:-1, 1:] - t[1:, :-1] + t[:-1, :-1]) / (s * s)


def magnify(im, cx, cy, r, zoom):
    """Swell the art smoothly around the face so eyes survive at sprite size."""
    yy, xx = np.mgrid[:im.shape[0], :im.shape[1]].astype(float)
    d = np.hypot(yy - cy, xx - cx) / (r * 2)
    f = 1 - (1 - 1 / zoom) * np.clip(1 - d ** 2, 0, 1) ** 1.5
    pos = [cy + (yy - cy) * f, cx + (xx - cx) * f]
    pre = im * (im[..., 3:] / 255.0) if im.dtype == np.uint8 else im
    al = ndi.map_coordinates(im[..., 3].astype(float), pos, order=1)
    out = np.stack([ndi.map_coordinates(pre[..., i], pos, order=1) / np.maximum(al / 255, 1e-3) for i in range(3)] + [al], 2)
    return np.clip(out, 0, 255).astype(np.uint8)


def dex_height(pid):
    for region in ("lacadia", "andela"):
        for name in ("pokedex", "megadex"):
            p = ROOT / region / "data" / f"{name}.csv"
            if p.exists():
                for r in csv.DictReader(p.open(encoding="utf-8")):
                    if r.get("id") == pid and r.get("heightm"):
                        return float(r["heightm"])
    return 1.2


def tone_split(v, w, k):
    """1-D k-means on lightness; returns cut points and the squared error."""
    if k == 1:
        return np.array([]), float(w @ (v - w @ v / w.sum()) ** 2)
    o = np.argsort(v)
    cum = w[o].cumsum() / w.sum()
    c = np.array([v[o][min(np.searchsorted(cum, (i + 0.5) / k), len(v) - 1)] for i in range(k)])
    for _ in range(30):
        g = np.abs(v[:, None] - c[None]).argmin(1)
        for i in range(k):
            if w[g == i].sum() > 0:
                c[i] = np.average(v[g == i], weights=w[g == i])
        c.sort()
    g = np.abs(v[:, None] - c[None]).argmin(1)
    return (c[1:] + c[:-1]) / 2, float(w @ (v - c[g]) ** 2)


def build(pid, cfg):
    a = load(pid)
    b = load(pid, True)
    b = a if b is None else b
    if "face" in cfg:                          # small sprites need big faces
        a, b = magnify(a, *cfg["face"]), magnify(b, *cfg["face"])
    al = a[..., 3] > 127
    ys, xs = np.where(al)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # small ones stay small next to big ones, as in the games
    size = cfg.get("size") or float(np.clip(50 + 9.6 * np.log2(max(dex_height(pid), .1) / .3), 44, 79))
    s = max(y1 - y0, x1 - x0) / size
    H, W = int(np.ceil((y1 - y0) / s)), int(np.ceil((x1 - x0) / s))

    # 1. lift the line work off: thin strokes darker than what is around them
    rgb, rgbs = a[..., :3], b[..., :3]
    la, lb = rgb2lab(rgb / 255.0), rgb2lab(rgbs / 255.0)
    L = np.where(al, la[..., 0], 100)
    hat = ndi.grey_closing(L, footprint=np.hypot(*np.mgrid[-6:7, -6:7]) <= 6) - L
    ink = al & (hat > cfg.get("ink", 16))
    black = ink & (L < 20)
    paint = al & ~ndi.binary_dilation(ink, iterations=1)
    near = ndi.distance_transform_edt(~paint, return_distances=False, return_indices=True)
    fa, fb = la[near[0], near[1]], lb[near[0], near[1]]

    # 2. materials: what is green, what is gold, ignoring light and shade
    feat = np.concatenate([fa * [.45, 1, 1], fb * [.27, .6, .6]], 2)
    px = feat[al]
    keys, inv, cnt = np.unique(np.round(px / 4).astype(int), axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    mean = np.stack([np.bincount(inv, px[:, i]) / cnt for i in range(6)], 1)
    ok = cnt > 12
    cen = kmeans(mean[ok], cnt[ok] ** cfg.get("accent", .6), cfg.get("materials", 7))
    lab = ((mean[:, None] - cen[None]) ** 2).sum(2).argmin(1)
    gap = cfg.get("merge", 15)
    while len(cen) > 2:                        # fold near-identical materials together
        d = np.sqrt(((cen[:, None] - cen[None]) ** 2).sum(2)) + np.eye(len(cen)) * 999
        i, j = np.unravel_index(d.argmin(), d.shape)
        if d[i, j] > gap:
            break
        lab[lab == j] = i
        lab[lab > j] -= 1
        i -= i > j
        cen = np.delete(cen, j, 0)
        cen[i] = np.average(mean[lab == i], axis=0, weights=cnt[lab == i])
    M = len(cen)
    mat = np.full(al.shape, -1)
    mat[al] = lab[inv]

    # 3. light from the top left: the drawing's own shading plus a little form
    part, _ = ndi.label(paint)
    part = part[near[0], near[1]]
    dt = ndi.distance_transform_edt(np.where(al, ~ink, False))
    bump = ndi.gaussian_filter(np.sqrt(np.minimum(dt, 60)), s * .9)
    gy, gx = np.gradient(bump)
    form = (gx * .55 + gy * .85) * s
    light = np.zeros(al.shape)
    for i in range(M):
        m = mat == i
        g = ndi.gaussian_filter(m.astype(float), s * .45) + 1e-6
        light[m] = (ndi.gaussian_filter(np.where(m, fa[..., 0], 0), s * .45) / g)[m]
    light += np.clip(form, -1, 1) * cfg.get("form", 15)

    # 4. share 14 colours out: tones go where shading matters most
    small = [np.flatnonzero((mat == i).ravel())[::7] for i in range(M)]
    vals = [light.ravel()[q] for q in small]
    k = [1] * M
    err = [tone_split(v, np.ones(len(v)), 1)[1] for v in vals]
    while sum(k) < cfg.get("colours", 11):
        gain = []
        for i in range(M):
            e = tone_split(vals[i], np.ones(len(vals[i])), k[i] + 1)[1] if k[i] < 3 else err[i]
            gain.append((err[i] - e, e))
        i = int(np.argmax([g[0] for g in gain]))
        if gain[i][0] <= 0:
            break
        k[i] += 1
        err[i] = gain[i][1]
    cuts = [tone_split(vals[i], np.ones(len(vals[i])), k[i])[0] for i in range(M)]
    base = np.concatenate([[0], np.cumsum(k)])
    N = base[-1]

    # 5. every sprite pixel takes the material that covers most of it, then a tone
    votes = np.stack([cells(mat == i, H, W, s, y0, x0) for i in range(M)])
    for i, f in cfg.get("favour", {}).items():
        votes[int(i)] *= f
    m = votes.argmax(0)
    yy = np.clip(y0 + (np.arange(H) + .5) * s, 0, al.shape[0] - 1).astype(int)
    xx = np.clip(x0 + (np.arange(W) + .5) * s, 0, al.shape[1] - 1).astype(int)
    lit = np.zeros((H, W))
    for i in range(M):
        c = cells(mat == i, H, W, s, y0, x0) + 1e-9
        q = np.where(mat == i, light, 0)
        ii = np.pad(q.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        ya = np.clip(np.round(y0 + np.arange(H + 1) * s), 0, al.shape[0]).astype(int)
        xa = np.clip(np.round(x0 + np.arange(W + 1) * s), 0, al.shape[1]).astype(int)
        t = ii[ya][:, xa]
        v = (t[1:, 1:] - t[:-1, 1:] - t[1:, :-1] + t[:-1, :-1]) / (s * s) / c
        lit[m == i] = v[m == i]
    solid = cells(al, H, W, s, y0, x0) > .42
    solid &= ndi.convolve(solid.astype(int), np.ones((3, 3)), mode="constant") > 2

    def tidy(f, rounds=2):
        for _ in range(rounds):
            g = f.copy()
            for y, x in zip(*np.where(solid)):
                nb = [f[j, i] for j, i in ((y-1, x), (y+1, x), (y, x-1), (y, x+1))
                      if 0 <= j < H and 0 <= i < W and solid[j, i]]
                if nb and f[y, x] not in nb:
                    g[y, x] = max(set(nb), key=nb.count)
            f = g
        return f
    m = tidy(m, 1)
    tone = np.zeros((H, W), int)
    checker = np.indices((H, W)).sum(0) % 2 * 2 - 1
    for i in range(M):
        q = m == i
        tone[q] = np.searchsorted(cuts[i], lit[q])
    fill = tidy(base[m] + tone)
    # wide soft gradients get a checkerboard; crisp shading does not
    smooth = ndi.gaussian_filter(lit, 1.0)
    slope = np.hypot(*np.gradient(smooth))
    for i in range(M):
        if (m == i).sum() < 250 or not cfg.get("dither", False):
            continue
        for n, cut in enumerate(cuts[i]):
            q = (m == i) & (np.abs(smooth - cut) < 1.3) & (slope < 1.1) & (ndi.uniform_filter((m == i) * 1., 3) > .95)
            fill[q] = (base[i] + n + (checker > 0))[q]

    # 6. colours, with more contrast between tones than a painting needs
    def tones(l):
        out = np.zeros((N, 3))
        for i in range(M):
            q = (mat == i) & paint
            if not q.any():
                q = mat == i
            t = np.searchsorted(cuts[i], light[q])
            col = np.array([np.median(l[q][t == n], axis=0) if (t == n).any() else np.median(l[q], axis=0) for n in range(k[i])])
            mid = (k[i] - 1) / 2
            room = 15 if k[i] == 3 else 18
            for n in range(k[i]):
                want = col[:, 0].mean() + (n - mid) * room
                L1 = min(want, col[n, 0]) if n < mid else max(want, col[n, 0]) if n > mid else col[n, 0]
                col[n, 1:] *= 1.12
                if n < mid:                    # shadows lean cool
                    col[n, 2] -= 6
                    col[n, 1] += 1.5
                col[n, 0] = np.clip(L1, 8, 98)
            out[base[i]:base[i + 1]] = col
        return out
    pa, pb = tones(la), tones(lb)

    # 7. ink. Black between parts and on the shaded side; a deep version of the
    #    paint on the lit side and for detail lines inside one part
    edge = solid & ~ndi.binary_erosion(np.pad(solid, 1))[1:-1, 1:-1]
    cov, covb = cells(ink, H, W, s, y0, x0), cells(black, H, W, s, y0, x0)
    inner = solid & ~edge & (cov > cfg.get("line", 1.8) / s)
    inner &= thin(inner | edge)
    lb8 = ndi.label(inner | edge, np.ones((3, 3)))[0]
    inner &= np.bincount(lb8.ravel())[lb8] > 3
    sm = ndi.gaussian_filter(solid.astype(float), 1.6)
    ny, nx = np.gradient(sm)
    sunny = (nx * .55 + ny * .85) > .3 * np.hypot(nx, ny)
    mx, mn = ndi.maximum_filter(np.where(solid, m, -1), 3), ndi.minimum_filter(np.where(solid, m, 99), 3)
    seam = mx != mn

    # some parts are drawn with coloured ink (orange wings): find and keep that ink
    tint = ink & (L >= 26) & ~ndi.binary_dilation(black, iterations=3)
    covt = cells(tint, H, W, s, y0, x0)

    def deep(p, l):
        d = p[[base[i] for i in range(M)]].copy()
        warm = np.clip(d[:, 2] - 40, 0, 30) / 30       # yellow and orange shade to rust
        d[:, 0] = np.where(d[:, 0] > 45, d[:, 0] * .5, d[:, 0] * .72)
        d[:, 1:] *= .95
        d[:, 1] += 24 * warm
        for i in range(M):
            q = tint & (mat_near == i)
            if q.sum() > 6 * s * s * .3 and q.sum() > .3 * (ink & (mat_near == i)).sum():
                d[i] = np.median(l[q], axis=0) * [.88, 1, 1]
        return d
    pn = ndi.distance_transform_edt(~paint, return_distances=False, return_indices=True)
    mat_near = mat[pn[0], pn[1]]
    want = np.concatenate([deep(pa, la), deep(pb, lb)], 1)
    have = np.concatenate([pa, pb], 1)
    free = 14 - N
    line_idx = np.zeros(M, int)
    extra = []
    share = np.bincount(m[edge | inner], minlength=M)
    for i in np.argsort(-share):               # borrow an existing dark paint if one fits
        pool = np.concatenate([have] + [e[None] for e in extra])
        d = np.sqrt(((pool - want[i]) ** 2).sum(1))
        if d.min() > 20 and free > 0:
            extra.append(want[i])
            free -= 1
            line_idx[i] = len(pool)
        else:
            d = d + np.where(pool[:, 0] > want[i, 0] + 22, 200, 0)
            line_idx[i] = d.argmin()
    pool = np.concatenate([have] + [e[None] for e in extra] + [np.array([[4, 0, 0, 4, 0, 0.]])])
    BLACK = len(pool) - 1

    idx = np.full((H, W), -1)
    idx[solid] = fill[solid]
    dark = (edge & ~sunny) | (inner & (covb > 1.2 / s) & (seam | (covb > .4) | (pa[base[m], 0] < 34)))
    soft_edge = edge & (covb < .08) & (covt > .1)   # art that has coloured ink keeps it
    dark &= ~soft_edge
    q = (edge | inner) & ~dark
    idx[q] = line_idx[m[q]]
    idx[dark] = BLACK

    def rgbpal(p):
        return (np.clip(lab2rgb(p[None])[0], 0, 1) * 255).round().astype(np.uint8)
    pals = rgbpal(pool[:, :3]), rgbpal(pool[:, 3:])

    # 8. feet on the ground line, centred on the canvas
    full = np.full((CANVAS, CANVAS), -1)
    oy, ox = CANVAS - H - cfg.get("ground", 1), (CANVAS - W) // 2
    full[oy:oy + H, ox:ox + W] = idx
    for y, x, row in cfg.get("touch", []):       # hand-placed pixels, one hex digit each
        for i, ch in enumerate(row):
            if ch != ".":
                full[y, x + i] = -1 if ch == "_" else int(ch, 16)
    return full, pals


def image(full, pal):
    im = Image.fromarray((full + 1).astype(np.uint8), "P")
    im.putpalette([255, 0, 255] + pal.ravel().tolist())
    im.info["transparency"] = 0
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+")
    ap.add_argument("--out", default="sprites")
    o = ap.parse_args()
    cfgs = json.loads((ROOT / "tools/sprites.json").read_text())
    out = Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    for pid in o.ids:
        full, pals = build(pid, cfgs.get(pid, {}))
        for name, pal in zip((pid, pid + "_shiny"), pals):
            image(full, pal).save(out / f"{name}.png", transparency=0)
        print(pid, len(np.unique(full[full >= 0])), "colours")


if __name__ == "__main__":
    main()
