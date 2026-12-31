#!/usr/bin/env python3
"""Draws the Lacadia map:  python3 tools/build-map.py   ->  lacadia/map/map.svg

Everything is original vector art: the land is traced from the outlines and area seeds
below, and trees, peaks and towns are scattered over it. Needs numpy and Pillow.
Area ids match lacadia/data/encounters.js."""
import math, random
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
 "goldpan":("#d9c678","#a98a48","#c9b260"),"cinder":("#c98b72","#8d5548","#b67861"),"cedarveil":("#5fae78","#2f7552","#4f9d69"),
 "halcyon":("#a9d3a0","#5f9b78","#97c78f"),"crownspine":("#a5bfae","#6a8b83","#94b1a1"),"sunscour":("#f3d58b","#c59a55","#e9c572"),
 "barrens":("#e3efe9","#9fc0c4","#d1e4de"),"stillspruce":("#8fc49a","#569072","#7eb78b"),"hoodoo":("#e8a877","#b06c4d","#dc9866"),
 "goldenrow":("#f0dc82","#bfa04e","#e6cc66"),"loonsong":("#a8d08a","#669a63","#96c479"),"ironquartz":("#b7b4cf","#7c78a0","#a6a2c3"),
 "maplegate":("#c4dba0","#7fa36c","#b4cf8d"),"amberleaf":("#eeb36a","#b87340","#e4a254"),"carillon":("#d5cfa0","#98905f","#c7c08c"),
 "stonewake":("#a9c5a0","#6b8f72","#98b78f"),"fathom":("#8fd0a6","#4d957a","#7cc495"),"veiled":("#8c9fb0","#57687f","#7b8fa2"),
 "rookrock":("#9fcf98","#60926f","#8cc286"),"glasscrown":("#f2fafc","#a3cfe0","#dff1f7"),"lakes":("#58b9dc","#3b93bb","#6cc6e4"),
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
wx = noise(1,60)*9 + noise(2,24)*5; wy = noise(3,60)*9 + noise(4,24)*5      # ragged coasts
def warp(m, k=1.0):
    return m[np.clip(((yy+wy*k)/C).astype(int),0,H//C-1), np.clip(((xx+wx*k)/C).astype(int),0,W//C-1)]

lab = np.full((H//C, W//C), -1)
bx, by = xx+noise(5,70)*26+noise(6,26)*8, yy+noise(7,70)*26+noise(8,26)*8   # wandering borders
best = np.full(lab.shape, 1e9); near = np.zeros(lab.shape, int)
for a, ss in SEEDS.items():
    for sx, sy in ss:
        d = (bx-sx)**2+(by-sy)**2; m = d < best; best[m] = d[m]; near[m] = IDS.index(a)
land = warp(fill(MAIN)); lab[land] = near[land]
for a, shapes in ISLES.items():
    for s in shapes: lab[warp(fill(s))] = IDS.index(a)
for s in LAKES: lab[warp(fill(s), .5) & land] = IDS.index("lakes")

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
def smooth(pts, sig=2.6):
    p = np.array(pts, float)*C; k = np.arange(-9, 10); g = np.exp(-(k/sig)**2/2); g /= g.sum()
    if pts[0] == pts[-1]:
        q = p[:-1]; n = len(q); s = sum(q[(np.arange(n)+i) % n]*w for i, w in zip(k, g)); s = np.vstack([s, s[:1]])
    else:
        n = len(p); e = np.vstack([2*p[0]-p[1:10][::-1] if n > 10 else np.repeat(p[:1], 9, 0), p, 2*p[-1]-p[-10:-1][::-1] if n > 10 else np.repeat(p[-1:], 9, 0)])
        s = np.stack([np.convolve(e[:, i], g, "valid") for i in (0, 1)], 1); s[0], s[-1] = p[0], p[-1]
    return rdp(s, .45)
def rdp(p, eps):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; d = b-a; L = np.hypot(*d)
    dist = np.hypot(*(p-a).T) if L < 1e-6 else abs(d[0]*(p[:,1]-a[1])-d[1]*(p[:,0]-a[0]))/L
    i = int(dist.argmax())
    return np.vstack([rdp(p[:i+1], eps)[:-1], rdp(p[i:], eps)]) if dist[i] > eps else np.array([a, b])
arcs = [(smooth(p), l, r, p[0], p[-1]) for p, l, r in arcs]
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
SY = {
 "pine": pine("#3f9169","#2b7257"), "pine2": pine("#5aa577","#3f8766"), "snowpine": pine("#5f9c94","#437f80", snow="#fff"),
 "cedar": cedar("#2f8a62","#1d6a50"), "cedar2": cedar("#47a070","#2f8060"), "ghostpine": pine("#617a90","#4a6079","#4d5566"), 
 "tree": tree("#7cc074","#57a163"), "tree2": tree("#62b182","#439269"), "red": tree("#e4653f","#c2472f"), "orange": tree("#f5963c","#d97a2b"), "gold": tree("#f8c84a","#dfa733"),
 "peak": peak("#8b9fa8","#667f8d"), "peak2": peak("#9aa9a6","#74898a"), "redpeak": peak("#a5644f","#7f463c","#b97b64","#91564a"), "icepeak": peak("#bfe0ec","#93c3d8","#fff","#dff1f8"),
 "volcano": '<path fill="#a35c49" d="M-52 0C-32-8-20-42-15-58H15C20-42 34-8 54 0Z"/><path fill="#7c3f38" d="M4-58H15C20-42 34-8 54 0H16C10-20 6-40 4-58Z"/><path fill="#5b2c2c" d="M-15-58C-8-63 8-63 15-58 8-54-8-54-15-58Z"/><path fill="#ff9a3d" d="M-9-58C-4-60.500 5-60.500 9-58 7-50 11-44 7-38 4-36 3-42 1-46-1-50-3-40-7-34-10-34-8-46-9-58Z"/><path fill="#ffd45e" d="M-5-58C-2-59 2-59 5-58 4-54 4-51 3-49 1-52-2-52-4-46-5-49-4-54-5-58Z"/><path fill="#fff" opacity=".8" d="M-4-64C-14-64-14-76-5-76-6-88 12-90 13-80 24-82 26-68 16-67 10-62 2-62-4-64Z"/>',
 "hoodoo": '<path fill="#cf7d52" d="M-6 0L-4-9-5-16-3-25H4L5-16 4-9 7 0Z"/><path fill="#a4573d" d="M1 0V-25H4L5-16 4-9 7 0Z"/><path fill="#f3c697" d="M-4.600-13L-4.900-17H4.900L4.600-13ZM-5-5L-4.300-8.500H4.300L5.500-5Z"/><path fill="#8c4a3a" d="M-6-25L-4-30 3-31 7-26 5-24H-5Z"/>',
 "mesa": '<path fill="#cf7d52" d="M-32 0L-24-20H20L30 0Z"/><path fill="#a9593f" d="M6 0L8-20H20L30 0Z"/><path fill="#f3c697" d="M-29-7L-27-12H25.500L27-7Z"/><path fill="#e39a69" d="M-24-20L-18-23H15L20-20Z"/>',
 "dune": '<path fill="#e2b45f" d="M-24 0C-12-2-6-11 0-13 8-8 16-2 26 0Z"/><path fill="#fae5a8" d="M-24 0C-12-2-6-11 0-13-1-7 2-3 4 0Z"/>',
 "agave": '<path fill="#4f9d74" d="M0 0L-10-7-3-5-6-14-1-7 0-16 2-7 7-14 4-5 11-7Z"/><path fill="#357c5e" d="M0 0L0-16 2-7 7-14 4-5 11-7Z"/>',
 "rock": '<path fill="#a9b0b0" d="M-9 0L-7-7 0-10 7-6 9 0Z"/><path fill="#848f92" d="M1 0L2-6 0-10 7-6 9 0Z"/>',
 "snowrock": '<path fill="#a9bfc8" d="M-10 0L-7-8 0-11 8-6 10 0Z"/><path fill="#fff" d="M-8-5L-7-8 0-11 8-6 4-5 1-7-3-4Z"/>',
 "drift": '<path fill="#fff" d="M-18 0C-12-7-4-8 2-4 8-6 14-4 18 0Z"/>',
 "reed": '<path stroke="#4f8a55" stroke-width="1.800" fill="none" d="M-4 0C-4-7-6-10-7-13M0 0V-16M4 0C4-7 6-9 7-12"/><path stroke="#8a5a3a" stroke-width="3.200" stroke-linecap="round" d="M0-13V-17M-7-11L-7.500-14"/>',
 "pond": '<path fill="#58b9dc" d="M-24 0C-24-8-8-10 2-9 14-11 26-6 24 1 22 8 6 9-4 8-16 9-24 6-24 0Z"/><path fill="#8ad4ec" d="M-16-1C-12-5-2-6 4-5-2-3-10-3-16-1Z"/><path fill="#5da85e" d="M6 2A5 2.600 0 1 0 14 0L10 2ZM-10 4A4 2 0 1 0-4 3L-7 4Z"/><path fill="#f49ab4" d="M9-1l1.500-3 1.500 3-1.500 1z"/>',
 "crystal": '<path fill="#8a6fc4" d="M-11 0L-9-13-5-17-2-11-1 0Z"/><path fill="#c9b2f2" d="M-11 0L-9-13-5-17-6 0Z"/><path fill="#6d52aa" d="M-3 0L-2-22 3-29 7-20 6 0Z"/><path fill="#b093e6" d="M-3 0L-2-22 3-29 2 0Z"/><path fill="#7c61b8" d="M5 0L8-10 12-13 13 0Z"/>',
 "berg": '<path fill="#8ed0e8" opacity=".6" d="M-26 3H28L18 10H-16Z"/><path fill="#fff" d="M-22 3L-15-14-6-18 0-28 10-14 16-16 24 3Z"/><path fill="#bfe3f0" d="M4 3L2-14 0-28 10-14 16-16 24 3Z"/>',
 "stones": '<path fill="#93a09b" d="M-17 0L-16-20-9-21-8 0ZM7 0L8-21 15-20 17 0Z"/><path fill="#717f7d" d="M-12 0L-11-20.700-9-21-8 0ZM12 0L12-20.500 15-20 17 0Z"/><path fill="#aab5ae" d="M-20-21L-18-27 18-28 20-21Z"/><path fill="#6fae74" d="M-18-27L-6-29 4-27.500-4-25Z"/>',
 "standing": '<path fill="#93a09b" d="M-4 0L-5-15 1-20 5-14 5 0Z"/><path fill="#717f7d" d="M1 0V-20L5-14 5 0Z"/>',
 "field": '<path fill="#e3b63f" d="M-26 0L-16-15H24L18 0Z"/><path stroke="#fbeaa6" stroke-width="2" d="M-20 0L-11-15M-12 0L-4-15M-4 0L3-15M4 0L10-15M12 0L17-15"/>',
 "field2": '<path fill="#8fbf5a" d="M-26 0L-16-15H24L18 0Z"/><path stroke="#c8e08c" stroke-width="2" d="M-20 0L-11-15M-12 0L-4-15M-4 0L3-15M4 0L10-15M12 0L17-15"/>',
 "farm": house(8,"#d5533f","#b03e32","#f6e7cf",18,13)+'<path fill="#f3ecdc" d="M-12 0v-32h13V0z"/><path fill="#d5cab4" d="M-5 0v-32h6V0z"/><path fill="#8b6b57" d="M-14-32L-9-40H-2L3-32Z"/><path fill="#c05a43" d="M-12-22h13v4h-13z"/>',
 "mine": '<path fill="#8a5f3f" d="M-20 0L-6-34H4L16 0H11L1-30H-3L-15 0Z"/><path fill="#6c472f" d="M-12-14H9L11-10H-14ZM1-30H4L16 0H11Z"/><path fill="#f6c94c" d="M-1-41a7 7 0 1 0 .1 0Z"/><path fill="#8a5f3f" d="M-1-37a3 3 0 1 0 .1 0Z"/>'+house(17,"#e8c98c","#c9a566","#8b4d3a"),
 "halcyon": tower(11,40,"#bfe6ec","#8fc8d8","#fff",-20)+tower(12,56,"#8fd0dc","#5faec4","#fff",-6)+tower(10,46,"#d8edf0","#a8d0dc","#5faec4",7)+'<path fill="#fff" d="M12 0C12-12 18-20 20-22 20-14 22-6 24 0ZM22 0C22-12 28-20 30-22 30-14 32-6 34 0ZM32 0C32-12 38-20 40-22 40-14 42-6 44 0Z"/><path fill="#f49ab4" d="M-40 0c-5-1-6-9 0-10 1-6 11-5 11 0 6 1 5 9 0 10Z"/><path fill="#fbc3d2" d="M-39-3c-4-1-4-6 0-7 1-4 6-4 7-1-1 5-3 7-7 8Z"/>',
 "maplegate": tower(14,34,"#f0c9a0","#d3a274","#fff6dd",-32)+tower(13,50,"#e88b6a","#c66a50","#fff0d0",-18)+tower(14,42,"#7fb8c6","#5c98aa","#e8fbff",16)+tower(13,28,"#f4dcae","#d8b87e","#b98d55",31)+'<path fill="#e9eef0" d="M-3 0L-1.600-54H1.600L3 0Z"/><path fill="#c3ced4" d="M0 0V-54H1.600L3 0Z"/><path fill="#e3533d" d="M-9-56C-9-62 9-62 9-56 7-51-7-51-9-56Z"/><path fill="#b83c2e" d="M1-60.400C6-60 9-59 9-56 7-52 4-52 1-52.200Z"/><path stroke="#e9eef0" stroke-width="1.800" d="M0-60V-82"/>',
 "carillon": '<path fill="#ecdcb8" d="M-24 0V-24H26V0Z"/><path fill="#d2bd92" d="M8 0V-24H26V0Z"/><path fill="#59a893" d="M-28-24L-20-38H22L30-24Z"/><path fill="#3f8a79" d="M8-24L8-38H22L30-24Z"/><path fill="#ecdcb8" d="M-9 0V-48H9V0Z"/><path fill="#d2bd92" d="M1 0V-48H9V0Z"/><path fill="#59a893" d="M-12-48L0-74 12-48Z"/><path fill="#3f8a79" d="M0-48V-74L12-48Z"/><path fill="#f2bd4a" d="M-4.500-33C-4.500-42 4.500-42 4.500-33L6-31H-6ZM-1.500-30.500h3v2h-3z"/><path fill="#8b6b57" d="M-3 0v-9c0-4 6-4 6 0V0Z"/><path stroke="#fff6dd" stroke-width="2.200" stroke-dasharray="2.500 4" d="M-21-13H-11M12-13H25"/>',
 "lighthouse": '<path fill="#fff" d="M-7 0L-5-34H5L7 0Z"/><path fill="#dbe3e4" d="M1 0V-34H5L7 0Z"/><path fill="#e0523f" d="M-6.500-8L-6-16H6L6.500-8ZM-5.500-23L-5-30H5L5.500-23Z"/><path fill="#ffd45e" d="M-4-34H4V-41H-4Z"/><path fill="#c23f33" d="M-6-41L0-48 6-41Z"/>'+house(10,"#f3ead6","#d6c9ab","#4d8c9b"),
 "jelly": house(-30,"#e6574a","#c0433b","#5b5470")+house(-18,"#f3b83f","#d0972c","#5b5470",11,12)+house(-6,"#4aa6c4","#3586a5","#5b5470",11,8)+house(6,"#67b26a","#4c934f","#5b5470",11,11)+house(18,"#c471a8","#a05588","#5b5470"),
 "igloo": '<path fill="#fff" d="M-14 0C-14-18 14-18 14 0Z"/><path fill="#cfe6ee" d="M2-13.500C9-13 14-8 14 0H4Z"/><path fill="#6b9fb5" d="M-6 0C-6-8 3-8 3 0Z"/>',
 "dome": '<path fill="#e8eef0" d="M-13 0V-10H13V0Z"/><path fill="#c3d0d6" d="M2 0V-10H13V0Z"/><path fill="#f07b56" d="M-13-10C-13-28 13-28 13-10Z"/><path fill="#cc5d40" d="M3-23C9-22 13-17 13-10H5Z"/><path fill="#35556b" d="M-4-10C-4-18-3-22-1-23.500H3C4-20 4-14 4-10Z"/>',
 "spring": '<path fill="#b9a58c" d="M-20 0C-21-9-6-12 3-11 16-12 23-6 21 1 18 9 4 9-5 9-15 9-20 6-20 0Z"/><path fill="#6fd6d3" d="M-16 0C-16-6-5-8 3-7.500 13-8 18-4 17 0 14 6 4 6-4 5.500-12 6-16 4-16 0Z"/><path stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none" opacity=".9" d="M-7-9c-3-4 3-6 0-11M1-11c-3-4 3-6 0-11M9-9c-3-4 3-6 0-11"/>',
 "pyramid": '<path fill="#f4d58a" d="M-26 0L0-34 28 0Z"/><path fill="#cf9f52" d="M6 0L0-34 28 0Z"/><path stroke="#d8b364" stroke-width="1.500" d="M-19.500-8.500H3M-13-17H2.500M-6.500-25.500H1"/><path fill="#7a4e35" d="M-6 0v-7h7V0z"/>',
 "temple": '<path fill="#6b8a6a" d="M-28 0H28L24-8H-24Z"/><path fill="#8aa884" d="M-22-8H22L18-17H-18Z"/><path fill="#6b8a6a" d="M-16-17H16L12-26H-12Z"/><path fill="#a9c39c" d="M-9-26V-36H9V-26Z"/><path fill="#4c6a55" d="M-13-36H13L9-42H-9ZM-3 0L-2.500-26H2.500L3 0Z"/><path fill="#f2bd4a" d="M-2.500-27V-33H2.500V-27Z"/>',
 "shrine": '<path fill="#f0e8d8" d="M-15-4V-22H-11V-4ZM-4-4V-22H0V-4ZM7-4V-22H11V-4Z"/><path fill="#c9bda6" d="M-13-4V-22H-11V-4ZM-2-4V-22H0V-4ZM9-4V-22H11V-4ZM-20 0V-4H16V0Z"/><path fill="#5aa8a4" d="M-19-22L-2-32 15-22Z"/><path fill="#418a89" d="M-2-22V-32L15-22Z"/>',
 "arch": '<path fill="#6d7f95" d="M-24 0L-20-30-6-40 12-37 22-24 24 0H11C11-14 8-22 0-22-9-22-11-12-11 0Z"/><path fill="#54647b" d="M12-37L22-24 24 0H11C11-14 8-22 0-22 6-26 10-30 12-37Z"/>',
 "tail": '<path fill="#4b7fa8" d="M-4 2C-3-6-3-9-5-12-10-12-16-16-17-23-10-23-3-21 0-15 3-21 10-23 17-23 16-16 10-12 5-12 3-9 3-6 5 2Z"/><path fill="#fff" opacity=".8" d="M-13 3C-8-1 8-1 14 3 6 5-6 5-13 3Z"/>',
 "wave": '<path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55" d="M-11 0C-8-4-4-4 0 0 4-4 8-4 11 0"/>',
 "boat": '<path fill="#c9553f" d="M-15-5H16L11 2H-11Z"/><path fill="#fff" d="M-8-5V-11H7V-5Z"/><path fill="#f2bd4a" d="M-1-11V-17H4V-11Z"/><path fill="#fff" opacity=".7" d="M-17 2H18L10 5H-10Z"/>',
 "bridge": '<path fill="none" stroke="#d9563f" stroke-width="2.500" d="M-24 0H24M-13 3V-17M13 3V-17M-24 0C-20-6-16-12-13-16-6-3 6-3 13-16 16-12 20-6 24 0"/>',
}
# where each stands: area, drawing, x, y, size, room round it
MARKS = [("goldpan","mine",150,268,1.15,38),("cinder","volcano",180,452,1.0,54),("cedarveil","temple",222,640,1.1,36),("halcyon","halcyon",276,778,1.05,46),
 ("crownspine","spring",352,622,.9,26),("sunscour","pyramid",382,824,1.2,38),("barrens","dome",560,262,1.3,32),("barrens","igloo",420,268,.8,18),("stillspruce","pond",520,392,1.35,34),("stillspruce","pond",620,470,.9,24),
 ("hoodoo","mesa",470,746,1.05,38),("goldenrow","farm",592,716,1.25,40),("loonsong","pond",736,640,1.5,40),("loonsong","pond",716,762,1.2,32),("loonsong","pond",776,590,.8,22),
 ("ironquartz","crystal",868,668,1.8,36),("maplegate","maplegate",1000,850,1.12,52),("amberleaf","farm",1012,712,.7,24),("carillon","carillon",1128,764,1.05,46),
 ("stonewake","stones",1100,432,1.6,40),("stonewake","stones",1236,430,.8,22),("fathom","lighthouse",1406,720,1.2,30),("fathom","shrine",1256,734,1.25,32),
 ("rookrock","jelly",1490,632,1.1,46),("veiled","arch",168,816,.95,26),("glasscrown","icepeak",920,112,1.15,46),("glasscrown","icepeak",556,118,1.0,40),
 ("hollowbell","tail",830,360,1.3,0),("hollowbell","berg",780,300,.9,0),("hollowbell","berg",886,430,.7,0),("abyssal","tail",66,560,1.0,0),("abyssal","wave",70,820,1.2,0),("abyssal","wave",110,900,1.2,0),("abyssal","wave",36,500,1,0),("abyssal","wave",30,760,1,0),("lakes","boat",862,784,.75,0)]
GROW = {  # what covers an area: drawing:share, spacing, how much of the land it fills
 "goldpan":("gold:3 pine2:2 peak2:1 rock:1",27,.62),"cinder":("redpeak:3 rock:2 pine2:2",31,.7),"cedarveil":("cedar:3 cedar2:2",17,.9),"halcyon":("tree:2 tree2:2",22,.6),
 "crownspine":("peak:4 peak2:2 pine:3",27,.95),"sunscour":("dune:4 agave:2",30,.7),"barrens":("drift:4 snowrock:2 snowpine:1",42,.55),"stillspruce":("pine:4 pine2:3",20,.66),
 "hoodoo":("hoodoo:3 mesa:1 agave:1",31,.75),"goldenrow":("field:4 field2:2 tree:1",42,.8),"loonsong":("reed:4 tree2:1",24,.6),"ironquartz":("crystal:2 pine:2 rock:2",29,.7),
 "maplegate":("tree:2 red:1",22,.5),"amberleaf":("red:3 orange:3 gold:2",18,.8),"carillon":("tree:2 orange:1",22,.5),"stonewake":("standing:2 pine:3 rock:1",30,.6),
 "fathom":("tree2:3 pine2:2",21,.5),"veiled":("ghostpine:1",17,.8),"rookrock":("rock:2 pine2:2",25,.6),"glasscrown":("icepeak:2 drift:2 snowrock:1",40,.75)}
ROADS = [[(1000,846),(1016,790),(1012,730),(1060,716),(1128,762)],[(1128,762),(1190,740),(1256,732),(1330,744),(1406,718)],[(1012,730),(930,706),(868,676),(800,690),(716,724),(592,716)],[(592,716),(540,732),(470,752),(420,782),(382,822)],[(382,822),(330,806),(272,772)],[(272,772),(250,706),(222,640)],[(420,782),(384,700),(352,622)],[(352,622),(410,570),(480,470),(520,420),(540,330),(560,262)],[(222,640),(236,560),(212,500),(180,452),(150,360),(150,268)],[(1128,762),(1080,700),(1060,600),(1080,500),(1100,432),(1236,430)]]
RIVERS = [[(1000,800),(1046,782),(1068,752),(1066,712),(1090,684),(1112,640)],[(344,628),(316,650),(290,646),(262,676),(222,696)],[(356,616),(398,634),(430,618),(476,646),(520,640),(560,622),(604,644),(650,622),(720,640)],[(520,392),(474,376),(446,336),(398,328),(372,284),(326,268),(306,222),(262,160)],[(740,640),(752,606),(782,588),(778,546),(800,528),(802,480)]]
FERRIES = [[(272,772),(228,804),(166,812)],[(1406,718),(1462,690),(1494,630)],[(560,262),(566,180),(556,118)]]
def curve(p):
    d = f"M{p[0][0]} {p[0][1]}"
    for i in range(len(p)-1):
        a, b, c, e = p[max(i-1,0)], p[i], p[i+1], p[min(i+2,len(p)-1)]
        d += "C"+" ".join(n1(v) for v in (b[0]+(c[0]-a[0])/6, b[1]+(c[1]-a[1])/6, c[0]-(e[0]-b[0])/6, c[1]-(e[1]-b[1])/6, c[0], c[1]))
    return d
def along(p, step=6):
    out = []
    for (a,b),(c,d) in zip(p, p[1:]):
        n = max(1, int(math.hypot(c-a, d-b)/step)); out += [(a+(c-a)*i/n, b+(d-b)*i/n) for i in range(n+1)]
    return out
busy = [q for r in ROADS for q in along(r)]; wet = [q for r in RIVERS for q in along(r)]
SIZE = {"peak":(26,30),"peak2":(26,30),"redpeak":(26,30),"icepeak":(28,30),"mesa":(26,16),"field":(22,10),"field2":(22,10),"dune":(18,8)}
def inside(i, x, y, r):
    for t in range(8):
        a, b = int((y+r*.6*math.sin(t*math.pi/4))/C), int((x+r*math.cos(t*math.pi/4))/C)
        if not (0<=a<lab.shape[0] and 0<=b<lab.shape[1]) or lab[a,b] != i: return False
    return True
thick = noise(11, 80)
def grow(a):
    if a not in GROW: return []
    spec, gap, share = GROW[a]; i = IDS.index(a)
    kinds = [k.split(":") for k in spec.split()]; bag = [k for k, n in kinds for _ in range(int(n))]
    ys, xs = np.nonzero(lab == i); cells = list(zip(xs*C, ys*C)); rnd.shuffle(cells); put = []
    cut = np.quantile(thick[lab == i], 1-share)
    for x, y in cells:
        if thick[y//C, x//C] < cut: continue
        k = rnd.choice(bag); r, need = SIZE.get(k, (8, 0)); s = rnd.uniform(.72, 1.0) if k not in ("field","field2") else rnd.uniform(.85, 1)
        g = max(gap, r*1.35)
        if any((x-u)**2+((y-v)*1.5)**2 < max(g, h)**2 for _, u, v, _, h in put): continue
        if not inside(i, x, y-2, r*s+3): continue
        if any(m[0] == a and (x-m[2])**2+((y-m[3]+8)*1.25)**2 < (m[5]+r*.8)**2 for m in MARKS): continue
        if any(abs(x-u) < r*s+7 and -9 < y-v < 10+need for u, v in busy) or any(abs(x-u) < r*s+4 and -6 < y-v < 8+need for u, v in wet): continue
        put.append((k, x, y, s, g))
    return [(y, k, x, s) for k, x, y, s, _ in put]
use = lambda k, x, y, s: f'<use href="#{k}" transform="translate({n1(x)} {n1(y)}) scale({s:.2f})"/>'

# ---------- the sheet ----------
island = path(rings(lambda l: l >= 0))
o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" class="map" role="group" aria-label="Map of Lacadia">', "<defs>"]
used_marks = {m[1] for m in MARKS} | {k.split(":")[0] for s in GROW.values() for k in s[0].split()} | {"wave","berg","boat","bridge"}
o += [f'<g id="{k}">{v}</g>' for k, v in SY.items() if k in used_marks]
shape = {a: path(rings(lambda l, i=i: l == i)) for i, a in enumerate(IDS)}
o += [f'<path id="s-{a}" d="{d}"/><clipPath id="c-{a}"><use href="#s-{a}"/></clipPath>' for a, d in shape.items()]
road = "".join(curve(r) for r in ROADS); river = "".join(curve(r) for r in RIVERS)
o += [f'<path id="roads" d="{road}" fill="none"/><path id="rivers" d="{river}" fill="none"/><path id="isle" d="{island}"/></defs>']
o += [f'<rect class="sea" width="{W}" height="{H}"/>',
      '<g class="shoals" stroke-linejoin="round"><use href="#isle" class="shoal3"/><use href="#isle" class="shoal2"/><use href="#isle" class="shoal1"/></g>']
waves = []
for _ in range(4000):
    x, y = rnd.uniform(20, W-20), rnd.uniform(20, H-20); a, b = int(y/C), int(x/C)
    if (lab[max(0,a-24):a+24, max(0,b-24):b+24] >= 0).any() or any((x-u)**2+(y-v)**2 < 110**2 for u, v in waves): continue
    waves.append((x, y))
o += ['<g aria-hidden="true">'+"".join(use("wave", x, y, .9) for x, y in waves)+use("berg",250,60,.8)+use("berg",1200,120,.9)+use("berg",1330,250,.7)+use("berg",660,170,.5)+use("boat",1500,760,.9)+"</g>"]
def area(a, body): return f'<g class="area" id="a-{a}" data-area="{a}" tabindex="0" role="button">{body}</g>'
def marks(a): return [(y, k, x, s) for ar, k, x, y, s, _ in MARKS if ar == a]
for a, pts in WATERS.items():
    o.append(area(a, f'<path class="water" d="{blob(pts)}"/>'+"".join(use(k, x, y, s) for y, k, x, s in sorted(marks(a)))))
o.append('<g class="ferry" fill="none">'+"".join(f'<path d="{curve(f)}"/>' for f in FERRIES)+"</g>")
o.append('<use href="#isle" class="cliff" y="13"/>')
top = lambda a: np.quantile(np.nonzero(lab == IDS.index(a))[0], .5)*C
for a in sorted(IDS, key=lambda a: (a != "lakes", top(a))):
    t, d, p = STY[a]; i = IDS.index(a); ys, xs = np.nonzero(lab == i); pat = ""
    for _ in range(max(3, len(ys)//1500)):
        j = rnd.randrange(len(ys)); x, y, r = xs[j]*C, ys[j]*C, rnd.uniform(22, 46)
        pat += blob([(x+r*rnd.uniform(.7,1.3)*math.cos(q*math.pi/4), y+r*.55*rnd.uniform(.7,1.3)*math.sin(q*math.pi/4)) for q in range(8)], 2)
    b = f'<use href="#s-{a}" y="{9}" fill="{d}"/><use href="#s-{a}" class="top" fill="{t}"/><g clip-path="url(#c-{a})"><path fill="{p}" d="{pat}"/>'
    if a == "lakes": b = f'<use href="#s-{a}" class="top" fill="{t}"/><g clip-path="url(#c-{a})"><use href="#s-{a}" fill="none" stroke="{d}" stroke-width="7" y="2"/>'
    else: b += '<use href="#rivers" class="river"/><use href="#roads" class="road-e"/><use href="#roads" class="road"/>'
    b += f'</g><use href="#s-{a}" class="ring"/>'
    b += "".join(use(k, x, y, s) for y, k, x, s in sorted(grow(a)+marks(a)))
    o.append(area(a, b))
o.append('<use id="chosen" class="chosen"/></svg>')   # the open area's outline, above its neighbours
OUT.write_text("\n".join(o))
import json
box = {}
for a in IDS:
    ys, xs = np.nonzero(lab == IDS.index(a)); box[a] = [int(np.median(xs)*C), int(np.median(ys)*C)]
for a, p in WATERS.items(): box[a] = [round(sum(q[i] for q in p)/len(p)) for i in (0, 1)]
print(OUT, OUT.stat().st_size//1024, "KB", json.dumps(box))
