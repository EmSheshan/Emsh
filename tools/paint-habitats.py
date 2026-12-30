"""Paints every habitat the dexes use as a watercolour, for the Pokémon pages.

    python3 tools/paint-habitats.py              every habitat without one yet
    python3 tools/paint-habitats.py forest cave  just these, again

Reads environments/<name>.jpg (never changed) and writes
environments/painted/<name>.webp. Needs numpy and opencv-python.
"""
import json, os, sys
from pathlib import Path
os.environ["WH"] = "1500x1000"
import cv2
from watercolor import crop, paint

OUT = Path("environments/painted")
OUT.mkdir(exist_ok=True)
used = {f.rsplit(".", 1)[0] for r in ("andela", "lacadia")
        for f in json.loads(Path(f"{r}/data/backdrops/index.json").read_text()).values()}
names = sys.argv[1:] or sorted(n for n in used if not (OUT / f"{n}.webp").exists())
for name in names:
    cv2.imwrite(str(OUT / f"{name}.webp"), paint(crop(name)), [cv2.IMWRITE_WEBP_QUALITY, 78])
    print(name)
