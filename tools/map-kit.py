#!/usr/bin/env python3
"""Cuts the map pieces out of the kit's picture and traces them into clean vectors:
python3 tools/map-kit.py <the picture>   ->  extra-art/map-kit/pieces.json, which tools/build-map.py uses.

The picture (not in the repo, it isn't ours to pass on) is the "Sword and Shield Map Asset Kit" by stopdrawingcartoons (DeviantArt).
Needs numpy, scipy, Pillow and scikit-image."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
from skimage.measure import find_contours
KIT = Path(__file__).resolve().parent.parent / "extra-art/map-kit"
sheet = np.array(Image.open(sys.argv[1]).convert("RGBA"))
sheet[..., 3] = np.where(sheet[..., 3] > 127, 255, 0)
parts, _ = ndimage.label(sheet[..., 3] > 0, np.ones((3, 3))); spans = ndimage.find_objects(parts)
BOX = {
 "gym-grass":(2,2,107,85),"gym-fire":(111,2,216,85),"gym-water":(220,2,325,85),"gym-electric":(329,2,434,85),"gym-ground":(2,87,107,170),"gym-psychic":(329,87,434,170),"gym-bug":(438,87,543,170),
 "gym-fighting":(2,172,107,255),"gym-ice":(220,172,325,255),"gym-ghost":(329,172,434,255),"gym-dragon":(438,172,543,255),"gym-dark":(2,257,107,340),"gym-fairy":(111,257,216,340),"gym-steel":(220,257,324,340),
 "sky1":(3,368,46,505),"sky2":(57,425,106,505),"sky3":(114,428,155,505),"sky4":(164,418,222,505),"sky5":(290,343,393,505),"sky6":(461,417,506,505),"sky7":(604,433,638,505),"sky8":(699,396,739,505),"sky9":(744,369,830,505),
 "house1":(550,293,598,331),"house2":(706,293,754,331),"house3":(860,293,908,331),"house4":(912,293,960,331),"house5":(1065,293,1113,331),"house6":(757,293,805,331),"house7":(963,293,1011,331),
 "cottage1":(1132,156,1179,204),"cottage2":(1184,156,1235,212),"cottage3":(1184,215,1231,263),"cottage4":(974,405,1021,453),"terrace":(1201,69,1323,139),"terrace2":(1201,2,1323,66),
 "town1":(1198,399,1245,451),"town2":(1248,399,1297,451),"town3":(1300,387,1344,451),"flat1":(1297,144,1347,222),"flat2":(1297,225,1347,303),"manor":(863,340,966,414),
 "capitol":(2,510,115,600),"museum":(219,510,314,568),"windmill":(318,510,417,609),"clock":(120,511,214,615),"barn":(31,603,111,667),"pagoda":(114,619,215,672),
 "light":(421,510,459,637),"light2":(503,510,541,637),"boat1":(545,510,649,560),"boat2":(652,510,756,560),"market":(850,510,940,574),"factory":(646,449,694,505),
 "stones":(1039,524,1102,596),"shard1":(998,579,1042,627),"shard2":(956,583,996,627),"shard3":(856,609,899,627),"tower":(222,664,242,706),"hangar":(245,664,291,690),
 "spring":(339,715,417,757),"dune":(695,703,815,745),"pump":(544,761,577,818),"crane":(583,763,676,824),"bridge":(302,763,407,826),"plane":(250,743,294,790),"cloud":(506,666,590,707),"smoke":(506,639,533,665),
 "tree":(294,612,354,710),"tree2":(358,612,418,710),"snowtree":(218,572,263,661),"bigtree":(954,631,1018,711),"bare":(269,612,288,661),"palebare":(224,709,243,758),"palm":(421,640,461,690),
 "grass":(266,572,307,607),"palegrass":(247,694,288,729),"goldgrass":(292,712,333,749),"rock":(152,751,173,774),"field":(1040,455,1108,521),"flowers":(153,779,237,816),
 "hill":(1434,46,1635,128),"fell1":(1354,204,1456,276),"fell2":(1459,206,1537,276),"fell3":(1410,279,1497,363),"palefell1":(1598,357,1685,441),"palefell2":(1355,369,1457,441),"palefell3":(1687,378,1787,441),
 **{f"{c}{i}": b for i, row in enumerate([((1111,455,1236,532),(1238,455,1363,532),(1365,455,1490,532),(1492,455,1617,532),(1619,455,1744,532)),
    ((1070,606,1204,681),(1206,606,1340,681),(1342,606,1476,681),(1478,606,1612,681),(1614,606,1748,681)),
    ((1031,731,1144,783),(1146,731,1259,783),(1261,731,1374,783),(1376,731,1489,783),(1491,731,1604,783))], 1) for c, b in zip(("mount","goldmount","snowmount","greenmount","redmount"), row)},
}
Z = 3
def trim(p, eps):
    """Drop the points a line doesn't need."""
    if len(p) < 3: return p
    d = p[-1]-p[0]; L = np.hypot(*d)
    off = np.hypot(*(p-p[0]).T) if L < 1e-6 else abs(d[0]*(p[:, 1]-p[0, 1])-d[1]*(p[:, 0]-p[0, 0]))/L
    i = int(off.argmax())
    return np.vstack([trim(p[:i+1], eps)[:-1], trim(p[i:], eps)]) if off[i] > eps else p[[0, -1]]
def trace(x0, y0, x1, y1):
    """The pixel steps of each colour are smoothed, and where two colours balance is the edge."""
    crop = sheet[y0:y1, x0:x1].copy(); lab = parts[y0:y1, x0:x1]
    for i in np.unique(lab[lab > 0]):      # leave out neighbours that only poke in
        sy, sx = spans[i-1]
        if sx.start < x0 or sx.stop > x1 or sy.start < y0 or sy.stop > y1: crop[lab == i] = 0
    crop[crop[..., 3] == 0] = 0; crop = np.pad(crop, ((3, 3), (3, 3), (0, 0)))
    cols, idx = np.unique(crop.reshape(-1, 4), axis=0, return_inverse=True); idx = idx.reshape(crop.shape[:2])
    f = np.stack([ndimage.gaussian_filter(np.kron((idx == i).astype(np.float32), np.ones((Z, Z), np.float32)), .6*Z) for i in range(len(cols))])
    order = np.argsort(f, 0); top, second = np.take_along_axis(f, order[-1:], 0)[0], np.take_along_axis(f, order[-2:-1], 0)[0]; out = []
    for i in sorted(range(len(cols)), key=lambda i: -(idx == i).sum()):
        if cols[i][3] == 0: continue
        rings = [trim(c, .3) for c in find_contours(f[i]-np.where(order[-1] == i, second, top), 0) if len(c) > 5]
        d = "".join("M"+" ".join(f"{n((x+.5)/Z-3-(x1-x0)/2)} {n((y+.5)/Z-3-(y1-y0))}" for y, x in r[:-1])+"Z" for r in rings if len(r) > 3)
        c = "#%02x%02x%02x" % tuple(cols[i][:3])
        if d: out.append(f'<path fill="{c}" stroke="{c}" d="{d}"/>')
    return [x1-x0, y1-y0, f'<g stroke-width=".4" fill-rule="evenodd">{"".join(out)}</g>']
n = lambda v: f"{v:.1f}".removesuffix(".0").replace("-0.", "-.").replace("-.0", "0")
if __name__ == "__main__":
    pieces = {k: trace(*b) for k, b in BOX.items()}
    (KIT / "pieces.json").write_text(json.dumps(pieces, indent=0))
    print(len(pieces), "pieces,", (KIT / "pieces.json").stat().st_size//1024, "KB")
