#!/usr/bin/env python3
"""Draws the Lacadia map:  python3 tools/build-map.py   ->  lacadia/map/map.svg

The land is traced from the outlines and area seeds below. Towns, trees and mountains are
the pieces of the kit in extra-art/map-kit/ (cut out by tools/map-kit.py), with a few of our
own for what it lacks. Needs numpy and Pillow.
Area ids match lacadia/data/encounters.js."""
import json, math, random, re
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

W, H, C = 1600, 1000, 2          # canvas, and the size of a tracing cell
OUT = Path(__file__).resolve().parent.parent / "lacadia/map/map.svg"
rnd = random.Random(7)

# ---------- the lie of the land ----------
MAIN = [(262,792),(222,742),(232,700),(196,672),(204,622),(166,590),(176,540),(132,508),(110,452),(74,412),(64,340),(40,292),(70,236),(92,184),(150,166),(214,186),(262,160),(318,186),(372,176),(420,208),(472,186),(530,210),(584,192),(648,218),(700,200),(744,240),(730,300),(696,346),(690,404),(724,452),(778,486),(838,512),(874,560),(894,618),(932,604),(926,540),(914,486),(950,446),(964,390),(944,336),(980,282),(1040,250),(1088,268),(1104,318),(1148,332),(1182,284),(1220,256),(1254,318),(1306,384),(1352,440),(1396,492),(1350,528),(1262,540),(1196,566),(1150,604),(1108,652),(1160,640),(1224,606),(1284,614),(1290,662),(1338,694),(1404,672),(1452,700),(1404,752),(1340,800),(1296,812),(1282,770),(1240,772),(1204,806),(1150,806),(1122,846),(1084,882),(1030,914),(972,908),(930,884),(860,876),(780,862),(690,872),(600,858),(500,868),(410,856),(330,852),(290,826)]
ISLES = {  # area: outlines
 "veiled": [[(66,640),(104,628),(120,668),(110,712),(82,726),(58,690)],[(120,748),(160,764),(202,812),(226,856),(196,866),(150,826),(116,786)]],
 "rookrock": [[(1424,560),(1470,520),(1500,556),(1552,584),(1564,640),(1520,662),(1474,650),(1436,656),(1412,612)]],
 "glasscrown": [[(300,70),(360,44),(420,60),(424,112),(368,136),(310,118)],[(462,92),(520,48),(604,56),(650,96),(622,144),(552,156),(490,146)],[(672,40),(730,28),(764,62),(742,108),(690,106)],[(796,60),(868,30),(956,40),(1030,82),(1096,122),(1150,190),(1110,214),(1040,196),(986,214),(926,186),(880,142),(818,120)],[(690,140),(744,136),(772,168),(736,190),(694,176)]],
 "fathom": [[(1330,628),(1372,622),(1392,640),(1356,652)]],
}
SEEDS = {
 "goldpan": [(110,250),(170,220),(130,330),(210,290)], "cinder": [(130,420),(200,400),(220,490),(260,440)],
 "cedarveil": [(196,560),(240,600),(240,660)], "halcyon": [(262,742),(296,770)],
 "crownspine": [(300,380),(320,470),(340,560),(360,650),(312,680),(390,700)], "sunscour": [(372,800),(330,810),(420,820)],
 "barrens": [(330,240),(430,260),(540,260),(640,270),(700,260)], "stillspruce": [(400,360),(470,440),(560,380),(640,400),(590,460),(440,520),(700,500)],
 "hoodoo": [(450,690),(500,760),(480,820)], "goldenrow": [(520,590),(600,570),(590,660),(640,740),(600,820)],
 "loonsong": [(730,580),(740,660),(760,740),(720,820)], "ironquartz": [(850,590),(860,660),(930,680),(840,720)],
 "maplegate": [(1010,850),(1060,820),(960,860)], "amberleaf": [(1000,700),(1030,750),(960,740),(1000,630)],
 "carillon": [(1090,720),(1130,740),(1140,780)], "stonewake": [(1000,350),(1010,460),(1100,400),(1160,460),(1250,430),(1050,540),(1140,540),(1230,340)],
 "fathom": [(1230,660),(1290,720),(1380,720),(1220,730)],
}
LAKES = [[(800,770),(850,742),(908,756),(930,790),(900,806),(850,800),(812,802)],[(880,822),(920,812),(934,846),(900,858),(872,846)],[(956,792),(990,780),(1006,806),(976,826),(952,818)],[(1012,872),(1052,848),(1074,856),(1046,884),(1018,890)]]
WATERS = {  # sea areas you can visit
 "hollowbell": [(752,258),(826,236),(930,266),(932,330),(938,392),(904,452),(904,520),(912,590),(886,566),(846,494),(786,468),(738,438),(712,398),(716,350),(750,306)],
 "abyssal": [(12,430),(48,452),(92,506),(122,562),(138,606),(118,612),(56,622),(40,690),(58,742),(98,776),(124,840),(180,892),(170,950),(80,944),(18,868),(10,640)],
}
STY = {  # top, side, patch
 "goldpan":("#e6d062","#b3983a","#dac24f"),"cinder":("#e3aa80","#ab6a49","#d99b6f"),"cedarveil":("#7dbb62","#4b8646","#6fae57"),
 "halcyon":("#bdd968","#83a53f","#afce4a"),"crownspine":("#a9c98a","#6d9560","#9bbe7b"),"sunscour":("#fbf087","#cfb552","#f3e26c"),
 "barrens":("#e2eeea","#a4c6c4","#d2e4df"),"stillspruce":("#97c66b","#5f9150","#89ba5d"),"hoodoo":("#f0bf80","#bb7d48","#e7b06c"),
 "goldenrow":("#f0de6c","#c0a23c","#e8d255"),"loonsong":("#b9da66","#7ba445","#abcf54"),"ironquartz":("#bfb9cf","#847d9f","#b0a9c3"),
 "maplegate":("#cadf72","#8fa948","#bdd55e"),"amberleaf":("#f3bd66","#bd7f3a","#ebaf53"),"carillon":("#dcd78a","#a39c50","#d1cb77"),
 "stonewake":("#a8cb82","#6d9258","#9ac072"),"fathom":("#a6d87c","#67a052","#97cd6b"),"veiled":("#a3b5ba","#6b7f8b","#94a8ae"),
 "rookrock":("#a4d284","#699a56","#95c773"),"glasscrown":("#f3f9f9","#a9ccd6","#e2eef0"),"lakes":("#6abfc5","#4b9da6","#7ccbd0"),
}
IDS = list(STY)

def chaikin(p, n=3):
    for _ in range(n):
        q = []
        for i in range(len(p)):
            (a,b),(c,d) = p[i], p[(i+1)%len(p)]
            q += [(a*.75+c*.25,b*.75+d*.25),(a*.25+c*.75,b*.25+d*.75)]
        p = q
    return p
def noise(seed, scale, shape=(H//C, W//C)):
    """Smooth noise in -1..1."""
    r = np.random.default_rng(seed); gh, gw = int(H/scale)+4, int(W/scale)+4
    g = r.uniform(-1, 1, (gh, gw))
    y, x = np.mgrid[0:shape[0], 0:shape[1]]*C/scale
    iy, ix = y.astype(int), x.astype(int); fy, fx = y-iy, x-ix
    fy, fx = fy*fy*(3-2*fy), fx*fx*(3-2*fx)
    return (g[iy,ix]*(1-fx)+g[iy,ix+1]*fx)*(1-fy)+(g[iy+1,ix]*(1-fx)+g[iy+1,ix+1]*fx)*fy
def fill(pts):
    im = Image.new("1", (W//C, H//C)); ImageDraw.Draw(im).polygon([(x/C, y/C) for x, y in chaikin(pts)], fill=1)
    return np.array(im)
yy, xx = np.mgrid[0:H//C, 0:W//C]*C
lab = np.full((H//C, W//C), -1)
bx, by = xx+noise(5,70)*18, yy+noise(7,70)*18   # wandering borders
best = np.full(lab.shape, 1e9); near = np.zeros(lab.shape, int)
for a, ss in SEEDS.items():
    for sx, sy in ss:
        d = (bx-sx)**2+(by-sy)**2; m = d < best; best[m] = d[m]; near[m] = IDS.index(a)
land = fill(MAIN); lab[land] = near[land]
for a, shapes in ISLES.items():
    for s in shapes: lab[fill(s)] = IDS.index(a)
for s in LAKES: lab[fill(s) & land] = IDS.index("lakes")

# Drop stray crumbs: anything small that is cut off from its area joins its neighbour.
def comps(mask):
    seen = np.zeros_like(mask); out = []
    for s in zip(*np.nonzero(mask)):
        if seen[s]: continue
        st, c = [s], []; seen[s] = True
        while st:
            y, x = st.pop(); c.append((y, x))
            for q in ((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                if 0<=q[0]<mask.shape[0] and 0<=q[1]<mask.shape[1] and mask[q] and not seen[q]: seen[q]=True; st.append(q)
        out.append(c)
    return out
for i in range(-1, len(IDS)):
    for c in comps(lab == i):
        if len(c) < 160:
            c_set = set(c); votes = {}
            for y, x in c:
                for q in ((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                    if q not in c_set and 0<=q[0]<lab.shape[0] and 0<=q[1]<lab.shape[1]: votes[lab[q]] = votes.get(lab[q],0)+1
            for q in c: lab[q] = max(votes, key=votes.get)

# ---------- borders, traced once each so neighbours always meet ----------
P = np.pad(lab, 1, constant_values=-1); adj = {}
def link(a, b, l, r): adj.setdefault(a, []).append((b, l, r)); adj.setdefault(b, []).append((a, r, l))
for y, x in zip(*np.nonzero(P[:, 1:] != P[:, :-1])): link((x, y-1), (x, y), P[y, x+1], P[y, x])
for y, x in zip(*np.nonzero(P[1:] != P[:-1])): link((x-1, y), (x, y), P[y, x], P[y+1, x])
used = set(); arcs = []
def walk(a, step):
    pts = [a]; b, l, r = step
    while True:
        used.add((pts[-1], b)); used.add((b, pts[-1])); pts.append(b)
        if len(adj[b]) != 2 or b == a: return pts, l, r
        nxt = [s for s in adj[b] if (b, s[0]) not in used]
        if not nxt: return pts, l, r
        b = nxt[0][0]
for a in [n for n in adj if len(adj[n]) != 2] + list(adj):
    for s in adj[a]:
        if (a, s[0]) not in used: arcs.append(walk(a, s))
# The Galar look: every line runs straight, upright or at 45 degrees, with rounded corners.
G = 10                           # corners stand on a grid this wide
def octi(p, near=None):
    """The points of p joined by level, upright and diagonal lines."""
    q = [tuple(int(round(v/G))*G for v in a) for a in p]; out = [q[0]]
    for b in q[1:]:
        a = out[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; m = min(abs(dx), abs(dy))
        if not dx and not dy: continue
        if m and abs(dx) != abs(dy):
            sx, sy = (m if dx > 0 else -m), (m if dy > 0 else -m)
            both = [(a[0]+sx, a[1]+sy), (b[0]-sx, b[1]-sy)]     # diagonal first, or straight first
            if near is not None: both.sort(key=lambda c: np.hypot(*(near-c).T).min())
            elif len(out) > 1:
                u = np.subtract(a, out[-2]); both.sort(key=lambda c: -np.dot(u, np.subtract(c, a))/np.hypot(*np.subtract(c, a)))
            out.append(both[0])
        out.append(b)
    return tidy(out)
def tidy(q):
    i = 1
    while i < len(q)-1:          # drop doubled points, points on a straight line and there-and-back spikes
        (ax, ay), (bx_, by_), (cx, cy) = q[i-1:i+2]
        if (bx_-ax)*(cy-by_) == (by_-ay)*(cx-bx_): del q[i]; i = max(1, i-1)
        else: i += 1
        if len(q) > 1 and q[i-1] == q[min(i, len(q)-1)] and i < len(q): del q[i]; i = max(1, i-1)
    return q
def rounded(q, rad=11):
    q = [np.array(v, float) for v in q]; out = [q[0]]
    for a, b, c in zip(q, q[1:], q[2:]):
        u, v = a-b, c-b; lu, lv = np.hypot(*u), np.hypot(*v); d = min(rad, lu/2, lv/2)
        s, e = b+u/lu*d, b+v/lv*d
        out += [s*(1-t)**2+2*b*t*(1-t)+e*t*t for t in (0, .25, .5, .75, 1)]
    return np.array(out+[q[-1]])
def ringed(q, rad=11):
    """A closed outline: starts in the middle of a side, so every corner gets rounded."""
    i = max(range(len(q)-1), key=lambda i: math.dist(q[i], q[i+1])); q = q[:-1]; q = q[i+1:]+q[:i+1]
    m = ((q[0][0]+q[-1][0])/2, (q[0][1]+q[-1][1])/2)
    return rounded([m]+q+[m], rad)
def smooth(pts):
    raw = np.array(pts, float)*C; q = octi(rdp(raw, 9), raw)
    if len(q) < 3: return np.array([q[0], q[-1]], float)
    return ringed(q) if pts[0] == pts[-1] and len(adj[pts[0]]) == 2 else rounded(q)
geo = lambda p, rad=16: ringed(octi(list(p)+[p[0]]), rad)      # a closed shape in the same style
line = lambda p, rad=16: rounded(octi(p), rad)                 # and a road or river
def rdp(p, eps):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; d = b-a; L = np.hypot(*d)
    dist = np.hypot(*(p-a).T) if L < 1e-6 else abs(d[0]*(p[:,1]-a[1])-d[1]*(p[:,0]-a[0]))/L
    i = int(dist.argmax())
    return np.vstack([rdp(p[:i+1], eps)[:-1], rdp(p[i:], eps)]) if dist[i] > eps else np.array([a, b])
arcs = [(smooth(p), l, r, p[0], p[-1]) for p, l, r in arcs]
raw_lab = lab
def rings(want):
    """Closed outlines round the cells for which want(label) holds."""
    pool = [(p, s, e) for p, l, r, s, e in arcs if want(l) != want(r)]; out = []
    while pool:
        p, s, e = pool.pop(); ring = p
        while e != s:
            i = next(i for i, (_, a, b) in enumerate(pool) if e in (a, b)); q, a, b = pool.pop(i)
            if a != e: q, a, b = q[::-1], b, a
            ring = np.vstack([ring, q[1:]]); e = b
        out.append(ring)
    return out
n1 = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
def path(rs): return "".join("M"+" ".join(f"{n1(x)} {n1(y)}" for x, y in r[:-1])+"Z" for r in rs)
grid = Image.new("I", (W//C, H//C), 0)       # who owns each cell, now that the lines are straight
for i in range(len(IDS)):
    for ring in rings(lambda l: l == i): ImageDraw.Draw(grid).polygon([(x/C, y/C) for x, y in ring], fill=i+1) if len(ring) > 2 else None
for ring in rings(lambda l: l == IDS.index("lakes")): ImageDraw.Draw(grid).polygon([(x/C, y/C) for x, y in ring], fill=IDS.index("lakes")+1)
lab = np.array(grid)-1
def blob(pts, n=3): return "M"+" ".join(f"{n1(x)} {n1(y)}" for x, y in chaikin(pts, n))+"Z"

# ---------- little drawings (each stands on 0,0; light from the left) ----------
def poly(c, *p): return f'<path fill="{c}" d="M{" ".join(map(str,p))}Z"/>'
def pine(a, b, trunk="#7a5a43", snow=None):
    s = f'<path fill="{trunk}" d="M-1.5 0h3v-5h-3z"/><path fill="{a}" d="M0-27L7-15H4.500L9.500-4H-9.500L-4.500-15H-7Z"/><path fill="{b}" d="M0-27L7-15H4.500L9.500-4H0Z"/>'
    return s+(f'<path fill="{snow}" d="M0-27L4.500-19.500 1.500-20.500 0-18.500-2-20.500-4.500-19.500ZM-6-11.500L-9.500-4H-4L-3-7ZM5.500-13L9.500-4 6-5 3-9Z"/>' if snow else "")
def cedar(a, b): return f'<path fill="#6d4a3a" d="M-2 0h4v-9h-4z"/><path fill="{a}" d="M0-44L6-33H4L9-22H6L12-7H-12L-6-22H-9L-4-33H-6Z"/><path fill="{b}" d="M0-44L6-33H4L9-22H6L12-7H0Z"/>'
def tree(a, b): return f'<path fill="#80593f" d="M-1.500 0h3v-8h-3z"/><path fill="{b}" d="M0-25C7-25 11-20 10-15 11-9 6-5 0-5-6-5-11-9-10-15-11-20-7-25 0-25Z"/><path fill="{a}" d="M-1-25C4-25 7-21 6-16 6-11 2-8-3-8-8-8-10-12-10-15-11-20-7-25-1-25Z"/>'
def peak(a, b, s="#fff", t="#d5e6ee"): return f'<path fill="{a}" d="M-34 0L-13-31-8-28 3-50 16-29 20-32 36 0Z"/><path fill="{b}" d="M3-50L16-29 20-32 36 0H8L12-14 2-24Z"/><path fill="{s}" d="M3-50L-8-28-13-31-18-23.500-13-25-9-20-3-26 1-19 2-24 3-50Z"/><path fill="{t}" d="M3-50L16-29 12-27 8-31 2-24Z"/>'
def tower(w, h, a, b, win, x=0): return f'<path fill="{a}" d="M{x-w/2} 0V{-h}h{w}V0z"/><path fill="{b}" d="M{x} 0V{-h}h{w/2}V0z"/><path stroke="{win}" stroke-width="1.6" stroke-dasharray="2 2.400" d="M{x-w/4} -3V{-h+3}M{x+w/4} -3V{-h+3}"/>'
def house(x, a, b, r, w=11, h=9): return f'<path fill="{a}" d="M{x} 0v{-h}h{w}V0z"/><path fill="{b}" d="M{x+w/2} 0v{-h}h{w/2}V0z"/><path fill="{r}" d="M{x-1.5} {-h}L{x+w/2} {-h-7} {x+w+1.5} {-h}Z"/><path fill="#fff3d6" d="M{x+2} {-h+3}h2.500v3h-2.500zM{x+w-4.500} {-h+3}h2.500v3h-2.500z"/>'
KIT = json.loads((OUT.parent.parent.parent / "extra-art/map-kit/pieces.json").read_text())   # name: width, height, drawing
def tint(k, *swap):
    w, h, d = KIT[k]
    for a, b in zip(swap[::2], swap[1::2]): assert a in d, (k, a); d = d.replace(a, b)
    return [w, h, d]
KIT["red"] = tint("tree", "#4a9c6b", "#e2583a"); KIT["orange"] = tint("tree2", "#5d901b", "#f08a2c"); KIT["gold"] = tint("tree2", "#5d901b", "#f6c33c")
KIT["spruce"] = tint("tree", "#4a9c6b", "#2f8060"); KIT["ghostpine"] = tint("tree", "#4a9c6b", "#5f7a88", "#c58152", "#4c5a68")
for k in ("field",): w, h, d = KIT[k]; KIT[k] = [w, h*.6, f'<g transform="scale(1 .6)">{d}</g>']   # the kit shows it from straight above
SY = {
 "crystal": '<path fill="#8a6fc4" d="M-11 0L-9-13-5-17-2-11-1 0Z"/><path fill="#c9b2f2" d="M-11 0L-9-13-5-17-6 0Z"/><path fill="#6d52aa" d="M-3 0L-2-22 3-29 7-20 6 0Z"/><path fill="#b093e6" d="M-3 0L-2-22 3-29 2 0Z"/><path fill="#7c61b8" d="M5 0L8-10 12-13 13 0Z"/>',
 "hoodoo": '<path fill="#cf7d52" d="M-6 0L-4-9-5-16-3-25H4L5-16 4-9 7 0Z"/><path fill="#a4573d" d="M1 0V-25H4L5-16 4-9 7 0Z"/><path fill="#f3c697" d="M-4.600-13L-4.900-17H4.900L4.600-13ZM-5-5L-4.300-8.500H4.300L5.500-5Z"/><path fill="#8c4a3a" d="M-6-25L-4-30 3-31 7-26 5-24H-5Z"/>',
 "pyramid": '<path fill="#f4d58a" d="M-26 0L0-34 28 0Z"/><path fill="#cf9f52" d="M6 0L0-34 28 0Z"/><path stroke="#d8b364" stroke-width="1.500" d="M-19.500-8.500H3M-13-17H2.500M-6.500-25.500H1"/><path fill="#7a4e35" d="M-6 0v-7h7V0z"/>',
 "temple": '<path fill="#6b8a6a" d="M-28 0H28L24-8H-24Z"/><path fill="#8aa884" d="M-22-8H22L18-17H-18Z"/><path fill="#6b8a6a" d="M-16-17H16L12-26H-12Z"/><path fill="#a9c39c" d="M-9-26V-36H9V-26Z"/><path fill="#4c6a55" d="M-13-36H13L9-42H-9ZM-3 0L-2.500-26H2.500L3 0Z"/><path fill="#f2bd4a" d="M-2.500-27V-33H2.500V-27Z"/>',
 "shrine": '<path fill="#f0e8d8" d="M-15-4V-22H-11V-4ZM-4-4V-22H0V-4ZM7-4V-22H11V-4Z"/><path fill="#c9bda6" d="M-13-4V-22H-11V-4ZM-2-4V-22H0V-4ZM9-4V-22H11V-4ZM-20 0V-4H16V0Z"/><path fill="#5aa8a4" d="M-19-22L-2-32 15-22Z"/><path fill="#418a89" d="M-2-22V-32L15-22Z"/>',
 "arch": '<path fill="#6d7f95" d="M-24 0L-20-30-6-40 12-37 22-24 24 0H11C11-14 8-22 0-22-9-22-11-12-11 0Z"/><path fill="#54647b" d="M12-37L22-24 24 0H11C11-14 8-22 0-22 6-26 10-30 12-37Z"/>',
 "igloo": '<path fill="#fff" d="M-14 0C-14-18 14-18 14 0Z"/><path fill="#cfe6ee" d="M2-13.500C9-13 14-8 14 0H4Z"/><path fill="#6b9fb5" d="M-6 0C-6-8 3-8 3 0Z"/>',
 "tail": '<path fill="#4b7fa8" d="M-4 2C-3-6-3-9-5-12-10-12-16-16-17-23-10-23-3-21 0-15 3-21 10-23 17-23 16-16 10-12 5-12 3-9 3-6 5 2Z"/><path fill="#fff" opacity=".8" d="M-13 3C-8-1 8-1 14 3 6 5-6 5-13 3Z"/>',
 "wave": '<path fill="none" stroke="#d9efee" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" d="M-21-6l6-4 7 4 7-4 7 4 7-4 7 4M-21 0l6-4 7 4 7-4 7 4 7-4 7 4M-21 6l6-4 7 4 7-4 7 4 7-4 7 4"/>',
 "agave": '<path fill="#4f9d74" d="M0 0L-10-7-3-5-6-14-1-7 0-16 2-7 7-14 4-5 11-7Z"/><path fill="#357c5e" d="M0 0L0-16 2-7 7-14 4-5 11-7Z"/>',
 "reed": '<path stroke="#4f8a55" stroke-width="1.800" fill="none" d="M-4 0C-4-7-6-10-7-13M0 0V-16M4 0C4-7 6-9 7-12"/><path stroke="#8a5a3a" stroke-width="3.200" stroke-linecap="round" d="M0-13V-17M-7-11L-7.500-14"/>',
 "pond": '<path fill="#6abfc5" d="M-24 0C-24-8-8-10 2-9 14-11 26-6 24 1 22 8 6 9-4 8-16 9-24 6-24 0Z"/><path fill="#a5dcdd" d="M-16-1C-12-5-2-6 4-5-2-3-10-3-16-1Z"/><path fill="#5da85e" d="M6 2A5 2.600 0 1 0 14 0L10 2ZM-10 4A4 2 0 1 0-4 3L-7 4Z"/><path fill="#f49ab4" d="M9-1l1.500-3 1.500 3-1.500 1z"/>',
 "mine": '<path fill="#8a5f3f" d="M-20 0L-6-34H4L16 0H11L1-30H-3L-15 0Z"/><path fill="#6c472f" d="M-12-14H9L11-10H-14ZM1-30H4L16 0H11Z"/><path fill="#f6c94c" d="M-1-41a7 7 0 1 0 .1 0Z"/><path fill="#8a5f3f" d="M-1-37a3 3 0 1 0 .1 0Z"/>',
 "lava": '<path fill="#f98a35" d="M-17-75H17L13-68 15-56 9-50 6-62 0-66-4-46-10-40-9-60-14-66Z"/><path fill="#ffd45e" d="M-11-75H11L7-70-2-70-6-58-7-69Z"/>',
}
SIZES = {"tree":.4,"tree2":.4,"red":.4,"orange":.4,"gold":.4,"spruce":.42,"ghostpine":.4,"snowtree":.4,"bigtree":.5,"bare":.5,"palebare":.5,"grass":.42,"palegrass":.42,"goldgrass":.42,"rock":.6,"flowers":.42,"field":.55,
 "hill":.32,"fell1":.55,"fell2":.55,"fell3":.55,"palefell1":.6,"palefell2":.55,"palefell3":.55,"dune":.42,"shard1":.55,"shard2":.55,"shard3":.6,"cottage4":.55,"barn":.6}
def size(k): return SIZES.get(k, .6 if k in KIT else .9)
def half(k): return KIT[k][0]*size(k)/2 if k in KIT else 9
def tall(k): return KIT[k][1]*size(k) if k in KIT else 18
# where each stands: area, drawing, x, y, size, room round it
TOWNS = {  # area: x, y of the middle, room round it, and what stands there (drawing, dx, dy, size)
 "halcyon": [(282,776,56,"sky1 -34 -10 .4,sky8 -18 -12 .46,sky7 0 -11 .42,sky2 17 -9 .42,gym-water 8 10 .5,flat1 -34 8 .42,light2 44 2 .4")],
 "maplegate": [(1000,858,74,"sky5 -30 -18 .5,sky9 24 -20 .46,sky8 -2 -18 .5,sky1 -62 -14 .42,sky4 56 -14 .42,capitol -46 8 .5,gym-electric 14 10 .58,town2 52 6 .5,town1 74 5 .5")],
 "carillon": [(1124,768,62,"terrace -34 -16 .48,terrace2 26 -18 .48,clock -8 0 .62,gym-ghost 40 8 .5,town3 -48 6 .5,cottage2 -30 12 .5")],
 "goldenrow": [(594,712,56,"windmill -20 -2 .6,barn 28 0 .6,gym-ground 4 26 .5,pump -52 6 .6")],
 "rookrock": [(1488,634,60,"museum 2 -16 .52,house2 -42 0 .5,house5 -22 0 .5,house3 -2 0 .5,house7 18 0 .5,house6 38 0 .5")],
 "fathom": [(1400,722,34,"light 8 2 .5,cottage3 -12 6 .5"),(1258,738,40,"gym-fairy 0 6 .52")],
 "amberleaf": [(1012,714,40,"cottage1 -18 0 .55,cottage2 6 4 .55,manor 30 -8 .42")],
 "barrens": [(560,262,44,"tower -20 -2 .7,hangar 6 0 .75"),(420,270,28,"igloo -8 0 .9,igloo 12 6 .8"),(664,276,44,"gym-ice 0 6 .5")],
 "goldpan": [(150,268,44,"mine 0 -4 1.1,cottage4 26 2 .5,town3 -24 4 .5")],
 "crownspine": [(354,626,34,"spring 0 6 .55,pagoda 0 -12 .5")],
 "hoodoo": [(482,752,44,"cottage4 -26 6 .55,cottage1 26 6 .55,gym-fighting 0 14 .52")],
 "ironquartz": [(862,622,50,"gym-dragon 0 14 .74")],
 "stillspruce": [(540,360,34,"gym-grass 0 6 .5"),(620,470,30,"pond 0 0 1.1"),(500,410,34,"pond 0 0 1.3")],
}
PEAKS = [(306,344),(334,392),(300,420),(352,446),(330,500),(366,520),(318,556)]
GYMS = {"maplegate":1,"carillon":2,"fathom":3,"barrens":4,"stillspruce":5,"goldenrow":6,"halcyon":7,"hoodoo":8}   # as in encounters.js
SPOT = {("amberleaf",0):"flannel",("goldenrow",0):"corduroy",("fathom",1):"lace",("hoodoo",0):"suede",("rookrock",0):"calico",("crownspine",0):"terry",("stillspruce",0):"tweed",("goldpan",0):"lame",("barrens",2):"organza",("ironquartz",0):"damask"}   # towns you can point at (towns in encounters.js)
MARKS = [(a, k, x+int(dx), y+int(dy), float(z), 0) for a, ts in TOWNS.items() for n, (x, y, r, w) in enumerate(ts) if (a, n) not in SPOT for k, dx, dy, z in [i.split() for i in w.split(",")]]
MARKS += [("crownspine", ("snowmount2","snowmount1","snowmount3")[i % 3], x, y, (.56,.5,.5)[i % 3], 0) for i, (x, y) in enumerate(PEAKS)]
MARKS += [("cinder","redmount2",184,456,.95,0),("cinder","lava",198,457,.95,0),("cinder","smoke",196,382,.8,0),("cinder","smoke",214,368,.55,0),("cedarveil","temple",222,640,1.15,0),("sunscour","pyramid",382,826,1.25,0),
 ("loonsong","pond",736,640,1.6,0),("loonsong","pond",716,766,1.3,0),("loonsong","pond",776,590,.9,0),("ironquartz","crystal",900,700,1.7,0),
 ("stonewake","stones",1100,436,.7,0),("stonewake","stones",1242,434,.45,0),("veiled","arch",168,818,.95,0),("glasscrown","snowmount2",920,122,.85,0),("glasscrown","snowmount1",556,126,.7,0),
 ("hollowbell","tail",830,360,1.3,0),("hollowbell","shard1",780,300,.7,0),("hollowbell","shard3",812,306,.7,0),("hollowbell","shard2",888,432,.55,0),
 ("abyssal","tail",66,560,1.0,0),("lakes","boat1",856,786,.3,0)]
CLEAR = [(a, x, y, r) for a, ts in TOWNS.items() for x, y, r, _ in ts]+[("crownspine",x,y-12,30) for x, y in PEAKS]+[("cinder",184,440,66),("cedarveil",222,630,40),("sunscour",382,816,42),("loonsong",736,640,44),("loonsong",716,762,36),("loonsong",776,590,26),
 ("ironquartz",900,690,34),("stonewake",1100,424,44),("stonewake",1242,428,28),("veiled",168,812,26),("glasscrown",920,104,60),("glasscrown",556,112,50)]
GROW = {  # what covers an area: drawing:share, spacing, how much of the land it fills
 "goldpan":("gold:4 goldmount1:2 goldmount3:1 goldgrass:1 spruce:1",22,.75),"cinder":("redmount1:2 redmount3:2 mount3:1 bare:1 rock:1",26,.85),"cedarveil":("spruce:4 tree:2 fell3:1",17,.95),"halcyon":("tree2:2 tree:1",20,.6),
 "crownspine":("spruce:3 tree:2",20,.8),"sunscour":("dune:3 palm:2 agave:1",28,.7),"barrens":("palefell2:1 shard3:2 snowtree:3 palebare:1 palegrass:2",32,.7),"stillspruce":("spruce:5 tree:3 fell1:1 fell2:1",20,.72),
 "hoodoo":("hoodoo:4 redmount3:1 goldmount3:1 goldgrass:1",28,.85),"goldenrow":("field:5 tree2:1 goldgrass:1",27,.72),"loonsong":("reed:4 tree2:1 grass:2",24,.65),"ironquartz":("crystal:2 mount3:2 spruce:3 rock:1",25,.8),
 "maplegate":("tree2:2 red:1",20,.5),"amberleaf":("red:3 orange:3 gold:2",18,.85),"carillon":("tree2:2 orange:1",20,.5),"stonewake":("greenmount2:1 greenmount3:2 spruce:4 rock:2 fell2:1 grass:1",28,.72),
 "fathom":("tree2:3 tree:2 flowers:1 hill:1",21,.6),"veiled":("ghostpine:1",16,.85),"rookrock":("rock:1 tree:3 greenmount3:1 hill:1",24,.7),"glasscrown":("snowmount2:2 snowmount3:1 shard1:1 shard3:1 snowtree:2",30,.8)}
ROADS = [[(1000,846),(1016,790),(1012,730),(1060,716),(1128,762)],[(1128,762),(1190,740),(1256,732),(1330,744),(1406,718)],[(1012,730),(930,706),(868,676),(800,690),(716,724),(592,716)],[(592,716),(540,732),(470,752),(420,782),(382,822)],[(382,822),(330,806),(272,772)],[(272,772),(250,706),(222,640)],[(420,782),(384,700),(352,622)],[(352,622),(410,570),(480,470),(520,420),(540,330),(560,262)],[(222,640),(236,560),(212,500),(180,452),(150,360),(150,268)],[(150,268),(250,250),(400,276),(560,262)],[(520,420),(590,490),(690,570),(700,680),(716,724)],[(1128,762),(1080,700),(1060,600),(1080,500),(1100,432),(1236,430)]]
RIVERS = [[(1000,800),(1046,782),(1068,752),(1066,712),(1090,684),(1112,640)],[(344,628),(316,650),(290,646),(262,676),(222,696)],[(356,616),(398,634),(430,618),(476,646),(520,640),(560,622),(604,644),(650,622),(720,640)],[(520,392),(474,376),(446,336),(398,328),(372,284),(326,268),(306,222),(262,160)],[(740,640),(752,606),(782,588),(778,546),(800,528),(802,480)]]
FERRIES = [[(1500,560),(1450,360),(1310,220),(1190,232),(1040,232),(930,262),(870,320)],[(870,320),(880,240),(930,190)],[(272,772),(228,804),(166,812)],[(1406,718),(1462,690),(1494,630)],[(560,262),(566,180),(556,118)]]
ROADS, RIVERS, FERRIES = ([line(p) for p in ls] for ls in (ROADS, RIVERS, FERRIES))
def curve(p): return "M"+" ".join(f"{n1(x)} {n1(y)}" for x, y in p)
def along(p, step=6):
    out = []
    for (a,b),(c,d) in zip(p, p[1:]):
        n = max(1, int(math.hypot(c-a, d-b)/step)); out += [(a+(c-a)*i/n, b+(d-b)*i/n) for i in range(n+1)]
    return out
busy = [q for r in ROADS for q in along(r)]; wet = [q for r in RIVERS for q in along(r)]
def inside(i, x, y, r):
    for t in range(8):
        a, b = int((y+r*.6*math.sin(t*math.pi/4))/C), int((x+r*math.cos(t*math.pi/4))/C)
        if not (0<=a<lab.shape[0] and 0<=b<lab.shape[1]) or lab[a,b] != i: return False
    return True
thick = noise(11, 80)
def grow(a):
    if a not in GROW: return []
    spec, gap, share = GROW[a]; gap *= 1.15; share *= .88; i = IDS.index(a)
    kinds = [k.split(":") for k in spec.split()]; bag = [k for k, n in kinds for _ in range(int(n))]
    ys, xs = np.nonzero(lab == i); cells = list(zip(xs*C, ys*C)); rnd.shuffle(cells); put = []
    cut = np.quantile(thick[lab == i], 1-share)
    for x, y in cells:
        if thick[y//C, x//C] < cut: continue
        k = rnd.choice(bag); r, need = half(k), tall(k)*.55; s = rnd.uniform(.82, 1.05)
        g = max(gap, r*1.45)
        if any((x-u)**2+((y-v)*1.5)**2 < max(g, h)**2 for _, u, v, _, h in put): continue
        if not inside(i, x, y-2, r*s+3): continue
        if any((x-u)**2+((y-need*.6-v)*1.2)**2 < (q+r*.8)**2 for ar, u, v, q in CLEAR): continue
        if any(abs(x-u) < r*s+7 and -9 < y-v < 10+need for u, v in busy) or any(abs(x-u) < r*s+4 and -6 < y-v < 8+need for u, v in wet): continue
        put.append((k, x, y, s*size(k), g))
    return [(y, k, x, s) for k, x, y, s, _ in put]
use = lambda k, x, y, s: f'<use href="#{k}" transform="translate({n1(x)} {n1(y)}) scale({s:.2f})"/>'

# ---------- the sheet ----------
island = path(rings(lambda l: l >= 0))
o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" class="map" role="group" aria-label="Map of Lacadia">', "<defs>"]
used_marks = {m[1] for m in MARKS} | {i.split()[0] for ts in TOWNS.values() for t in ts for i in t[3].split(",")} | {k.split(":")[0] for s in GROW.values() for k in s[0].split()} | {"wave","shard1","shard2","shard3","boat2","cloud"}
o += [f'<g id="{k}">{SY[k] if k in SY else KIT[k][2]}</g>' for k in sorted(used_marks)]
shape = {a: path(rings(lambda l, i=i: l == i)) for i, a in enumerate(IDS)}
o += [f'<path id="s-{a}" d="{d}"/><clipPath id="c-{a}"><use href="#s-{a}"/></clipPath>' for a, d in shape.items()]
road = "".join(curve(r) for r in ROADS); river = "".join(curve(r) for r in RIVERS)
o += [f'<path id="roads" d="{road}" fill="none"/><path id="rivers" d="{river}" fill="none"/><path id="isle" d="{island}"/></defs>']
# The moving water: shared/map.js lifts each .drift group into a layer of its own, so the
# browser can slide it along without redrawing the map.
def spread(n, gap, keep, margin):
    out = []
    for _ in range(5000):
        x, y = rnd.uniform(24, W-24), rnd.uniform(24, H-24); a, b, m = int(y/C), int(x/C), margin//C
        if (lab[max(0,a-m):a+m, max(0,b-m):b+m] >= 0).any() or any(math.dist((x, y), q) < gap for q in out+keep): continue
        out.append((x, y))
    return out[:n]
clouds = spread(9, 260, [(830,340),(80,560),(90,820),(1500,770)], 64); waves = spread(60, 104, clouds, 44)
o += ['<g class="drift glow"><use href="#isle"/></g>',
      *(f'<g class="drift swell{k+1}">'+"".join(use("wave", x, y, .9) for x, y in waves[k::3])+"</g>" for k in range(3)),
      '<g class="drift clouds">'+"".join(use("cloud", x, y+10, .62) for x, y in clouds)+"</g>",
      '<g aria-hidden="true">'+use("shard1",246,62,.6)+use("shard3",276,70,.6)+use("shard2",1210,120,.7)+use("shard3",1244,128,.7)+use("shard1",1336,250,.5)+use("shard3",660,166,.45)+use("boat2",1500,770,.42)+"</g>"]
def area(a, body): return f'<g class="area" id="a-{a}" data-area="{a}" tabindex="0" role="button">{body}</g>'
def marks(a): return [(y, k, x, s) for ar, k, x, y, s, _ in MARKS if ar == a]
for a, pts in WATERS.items():
    o.append(area(a, f'<path class="water" d="{path([geo(pts, 30)])}"/>'+"".join(use(k, x, y, s) for y, k, x, s in sorted(marks(a)))))
o.append('<g class="ferry" fill="none">'+"".join(f'<path d="{curve(f)}"/>' for f in FERRIES)+"</g>")
o.append('<use href="#isle" class="shore"/>')
RELIEF = {**dict.fromkeys("crownspine cinder stonewake ironquartz glasscrown barrens veiled goldpan cedarveil stillspruce".split(), "peaks"), **dict.fromkeys("goldenrow sunscour hoodoo loonsong".split(), "plots")}   # the rest: round hills
def relief(a):
    """Large flat shapes in the ground's own colour: peaks, hills or plots."""
    ys, xs = np.nonzero(lab == IDS.index(a)); kind = RELIEF.get(a, "hills"); put = []; d = ""
    for _ in range(400):
        j = rnd.randrange(len(ys)); x, y = int(xs[j]*C), int(ys[j]*C)
        if len(put) < max(4, len(ys)//520) and all(math.hypot(x-u, (y-v)*1.6) > 50 for u, v in put): put.append((x, y))
    for x, y in sorted(put, key=lambda q: q[1]):
        w = rnd.choice((26, 34, 42))
        if kind == "peaks": d += f"M{x-w} {y+14}L{x-w*.3:.0f} {y-w*1.1:.0f} {x} {y-w*.55:.0f} {x+w*.25:.0f} {y-w*.8:.0f} {x+w*.9:.0f} {y+14}Z"
        elif kind == "hills": d += f"M{x-w} {y+12}A{w} {w*.8:.0f} 0 0 1 {x+w} {y+12}Z"
        else: h = w*.55; d += path([geo([(x-w,y-h),(x+w,y-h),(x+w,y+h),(x-w,y+h)], 9)])
    return d
SLABS = {"halcyon": [(222,738),(344,738),(344,796),(222,796)], "maplegate": [(906,826),(1096,826),(1096,884),(906,884)], "carillon": [(1058,742),(1190,742),(1190,792),(1058,792)]}   # paved ground
top = lambda a: np.quantile(np.nonzero(lab == IDS.index(a))[0], .5)*C
for a in sorted(IDS, key=lambda a: (a != "lakes", top(a))):
    t, d, p = STY[a]; slab = f'<path class="slab" d="{path([geo(SLABS[a], 14)])}"/>' if a in SLABS else ""
    b = f'<use href="#s-{a}" class="top" fill="{t}"/><g clip-path="url(#c-{a})"><path fill="{p}" d="{relief(a) if a != "lakes" else ""}"/>{slab}'
    if a == "lakes": b = f'<use href="#s-{a}" class="top" fill="{t}"/><g clip-path="url(#c-{a})"><use href="#s-{a}" class="lake-e"/>'
    else: b += '<use href="#rivers" class="river"/><use href="#roads" class="road"/>'
    b += f'</g><use href="#s-{a}" class="ring"/>'
    b += "".join(use(k, x, y, s) for y, k, x, s in sorted(grow(a)+marks(a)))
    for (ar, n), town in SPOT.items():
        if ar != a: continue
        x, y, r, w = TOWNS[a][n]; parts = sorted((y+int(dy), k, x+int(dx), float(z)) for k, dx, dy, z in [i.split() for i in w.split(",")])
        b += f'<g class="area town" id="a-{town}" data-area="{town}" tabindex="0" role="button"><circle class="hit" cx="{x}" cy="{y-8}" r="{min(r, 42)}"/><path class="pad" d="{path([geo([(x-min(r,54),y-16),(x+min(r,54),y-16),(x+min(r,54),y+24),(x-min(r,54),y+24)], 12)])}"/>'+"".join(use(k, u, v, z) for v, k, u, z in parts)+"</g>"
    o.append(area(a, b))
x, y = TOWNS["amberleaf"][0][:2]
o.append(f'<g class="start" transform="translate({x} {y-46})"><path d="M-40 -34H40A14 14 0 0 1 40 -6H9L0 6L-9 -6H-40A14 14 0 0 1 -40 -34Z"/><text y="-12.500" text-anchor="middle">START</text></g>')
x, y = TOWNS["ironquartz"][0][:2]
o.append(f'<g class="start league" transform="translate({x} {y-52})"><path d="M-50 -34H50A14 14 0 0 1 50 -6H9L0 6L-9 -6H-50A14 14 0 0 1 -50 -34Z"/><text y="-12.500" text-anchor="middle">LEAGUE</text></g>')
# Route numbers sit on the road, away from the towns and signs.
ROUTES = {i: int(n) for i, n in re.findall(r'id: "(\w+)", route: (\d+)', (OUT.parent.parent / "data/encounters.js").read_text())}
taken = [(x, y-10, 44) for _, x, y, r in CLEAR[:sum(map(len, TOWNS.values()))]]+[(x, y, r*.75) for _, x, y, r in CLEAR[sum(map(len, TOWNS.values())):]]+[(x, y-48, 62) for x, y in (TOWNS["amberleaf"][0][:2], TOWNS["ironquartz"][0][:2])]
sea = {a: Image.new("1", (W//C, H//C)) for a in WATERS}
for a, im in sea.items(): ImageDraw.Draw(im).polygon([(x/C, y/C) for x, y in geo(WATERS[a], 30)], fill=1)
for a, n in ROUTES.items():
    mine = np.array(sea[a]) & (lab < 0) if a in WATERS else lab == IDS.index(a)
    ok = lambda q: 0 <= int(q[1]/C) < H//C and mine[int(q[1]/C), int(q[0]/C)]
    ys, xs = np.nonzero(mine)
    spots = [q for q in busy if ok(q)] or [q for f in FERRIES for q in along(f) if ok(q)] or [(x*C, y*C) for x, y in zip(xs[::9], ys[::9])]
    def room(q):
        k = 14//C; y, x = int(q[1]/C), int(q[0]/C); edge = mine[max(0,y-k):y+k+1, max(0,x-k):x+k+1].mean()
        return edge*40+min(40, min(math.dist(q, t[:2])-t[2] for t in taken))-math.dist(q, (np.median(xs)*C, np.median(ys)*C))*.08
    x, y = max(spots, key=room); taken.append((x, y, 34))
    o.append(f'<g class="start route-no" transform="translate({x:.0f} {y:.0f})"><circle r="12.500"/><text y="5" text-anchor="middle">{n:02}</text></g>')
for a, n in GYMS.items():      # the order you take them on in
    x, y, z = next((x+int(dx), y+int(dy), float(z)) for x, y, r, w in TOWNS[a] for k, dx, dy, z in [i.split() for i in w.split(",")] if k.startswith("gym"))
    o.append(f'<g class="start gym-no" transform="translate({x} {y-92*z:.0f})"><circle r="13"/><text y="6.500" text-anchor="middle">{n}</text></g>')
o.append('<use id="chosen" class="chosen"/></svg>')   # the open area's outline, above its neighbours
OUT.write_text("\n".join(o))
box = {}
for a in IDS:
    ys, xs = np.nonzero(lab == IDS.index(a)); box[a] = [int(np.median(xs)*C), int(np.median(ys)*C)]
for a, p in WATERS.items(): box[a] = [round(sum(q[i] for q in p)/len(p)) for i in (0, 1)]
print(OUT, OUT.stat().st_size//1024, "KB", json.dumps(box))
