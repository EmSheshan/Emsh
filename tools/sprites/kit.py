"""Hand-drawing kit for 80x80 sprites: every part is a shape placed on purpose."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
N, SS = 80, 8
VIEW = [1.0, 40.0, 79.0, 0.0, 0.0]          # scale, about x, about y, then move


def place(x, y):
    k, ax, ay, dx, dy = VIEW
    return ax + (x - ax) * k + dx, ay + (y - ay) * k + dy


def curve(pts, closed=True):
    """Smooth line through points. A point written (x, y, 1) is a sharp corner."""
    P = [np.array(place(*p[:2]), float) for p in pts]
    K = [len(p) > 2 for p in pts]
    n, out = len(P), []
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = P[(i-1) % n], P[i], P[(i+1) % n], P[(i+2) % n]
        if not closed and i == 0: p0 = p1
        if not closed and i == n - 2: p3 = p2
        m1 = (p2 - p0) / 2 if not K[i] else (p2 - p1) * .6
        m2 = (p3 - p1) / 2 if not K[(i+1) % n] else (p2 - p1) * .6
        for t in np.linspace(0, 1, 14, endpoint=False):
            out.append((2*t**3-3*t**2+1)*p1 + (t**3-2*t**2+t)*m1 + (-2*t**3+3*t**2)*p2 + (t**3-t**2)*m2)
    if not closed: out.append(P[-1])
    return out


def shape(pts):
    im = Image.new("L", (N*SS, N*SS))
    ImageDraw.Draw(im).polygon([(x*SS, y*SS) for x, y in curve(pts)], fill=1)
    return np.asarray(im).reshape(N, SS, N, SS).mean((1, 3)) >= .5


def oval(cx, cy, rx, ry, rot=0):
    yy, xx = np.mgrid[:N, :N] + .5
    (cx, cy), rx, ry = place(cx, cy), rx * VIEW[0], ry * VIEW[0]
    c, s = np.cos(np.radians(rot)), np.sin(np.radians(rot))
    u, v = (xx-cx)*c + (yy-cy)*s, -(xx-cx)*s + (yy-cy)*c
    return (u/rx)**2 + (v/ry)**2 <= 1


def tube(pts, radii):
    """A tapering limb: circles run along a smooth line."""
    q = curve(pts, False)
    r = np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(radii)), radii)
    im = Image.new("L", (N*SS, N*SS)); d = ImageDraw.Draw(im)
    for i in range(len(q)):
        a, b = q[i], q[min(i+1, len(q)-1)]
        for f in (0, .34, .67):
            x, y = a*(1-f) + b*f; R = r[i] * VIEW[0]
            d.ellipse([(x-R)*SS, (y-R)*SS, (x+R)*SS, (y+R)*SS], fill=1)
    return np.asarray(im).reshape(N, SS, N, SS).mean((1, 3)) >= .5


def shift(m, dx, dy):
    o = np.zeros_like(m)
    h, w = m.shape
    o[max(dy,0):h+min(dy,0), max(dx,0):w+min(dx,0)] = m[max(-dy,0):h+min(-dy,0), max(-dx,0):w+min(-dx,0)]
    return o


class Sprite:
    def __init__(s, pal):
        s.names = list(pal); s.pal = pal
        s.px = np.full((N, N), -1); s.ln = np.full((N, N), -1)   # colour, and ink colour if inked

    def c(s, n): return s.names.index(n)

    def part(s, mask, ramp, shade=(-2, -2), hi=None, ink=True, light=None, dark=None, open=None):
        """ramp = (highlight, base, shadow, ink). shade = how far the light side reaches."""
        hl, base, sh, ik = ramp
        s.px[mask] = s.c(base); s.ln[mask] = -1
        if shade: s.px[mask & ~shift(mask, *shade)] = s.c(sh)
        if dark is not None: s.px[mask & dark] = s.c(sh)
        if light is not None: s.px[mask & light] = s.c(hl)
        if hi: s.px[mask & ~shift(mask, *hi)] = s.c(hl)
        if ink:
            e = mask & ~ndi.binary_erosion(np.pad(mask, 1))[1:-1, 1:-1]
            if open is not None: e &= ~open
            s.px[e] = s.c(ik); s.ln[e] = s.c(ik)

    def mark(s, mask, name): s.px[mask] = s.c(name); s.ln[mask] = -1

    def line(s, pts, name):
        im = Image.new("L", (N, N))
        q = curve(pts, False)
        cells = []
        for x, y in q:
            c = (int(x), int(y))
            if not cells or cells[-1] != c: cells.append(c)
        i = 1
        while i < len(cells) - 1:                  # no stair corners
            a, b, c = cells[i-1], cells[i], cells[i+1]
            if (a[0] == b[0] and b[1] == c[1]) or (a[1] == b[1] and b[0] == c[0]): cells.pop(i)
            else: i += 1
        for x, y in cells:
            if 0 <= x < N and 0 <= y < N and s.px[y, x] >= 0: s.px[y, x] = s.c(name); s.ln[y, x] = s.c(name)

    def stamp(s, x, y, rows, key):
        for j, r in enumerate(rows):
            for i, ch in enumerate(r):
                if ch != " ": s.px[y+j, x+i] = s.c(key[ch]); s.ln[y+j, x+i] = -1

    def finish(s, black, rim=None):
        """Silhouette ink goes black away from the light; dark parts get a tinted rim on the lit side."""
        hole, n = ndi.label(s.px < 0)
        for i in range(1, n + 1):
            if (hole == i).sum() < 5: s.px[hole == i] = s.c(black); s.ln[hole == i] = s.c(black)
        al = s.px >= 0
        g = ndi.gaussian_filter(al.astype(float), 1.5)
        gy, gx = np.gradient(g)
        lit = gx*.5 + gy*.85 > .25*np.hypot(gx, gy)
        e = al & ~ndi.binary_erosion(np.pad(al, 1))[1:-1, 1:-1]
        s.px[e & ~lit & (s.ln >= 0)] = s.c(black)
        if rim: s.px[e & lit & (s.ln == s.c(black))] = s.c(rim)
        return s

    def save(s, path, pal=None):
        p = pal or s.pal
        im = Image.fromarray((s.px + 1).astype(np.uint8), "P")
        im.putpalette([255, 0, 255] + [v for n in s.names for v in p[n]])
        im.save(path, transparency=0)
