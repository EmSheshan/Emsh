"""Shrink full-size Pokemon art into web-sized WebP for the site.

    python3 tools/optimize-art.py <source folder of PNGs> <region>/data/pokemonArt [id ...]

With ids, only those Pokemon (and their _shiny art) are converted.

Writes three copies: up to 480px in pokemonArt/small/ for the dex grid and the
family circles (not for shinies), up to 800px for the team maker and as a quick
stand-in, and up to 1280px in pokemonArt/full/ for a Pokemon's own page. Keeps
transparency and the colour profile (the art is painted in Display P3: without
its profile the colours turn dull), and skips files that are up to date.
"""
import sys
from pathlib import Path
from PIL import Image

SMALL, MAX, FULL = 480, 800, 1280
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
only = set(sys.argv[3:])
(dst / "full").mkdir(parents=True, exist_ok=True)
(dst / "small").mkdir(exist_ok=True)
built = skipped = 0
for png in sorted(src.glob("*.png")):
    if only and png.stem.removesuffix("_shiny") not in only:
        continue
    out = dst / (png.stem + ".webp")
    if out.exists() and out.stat().st_mtime >= png.stat().st_mtime:
        skipped += 1
        continue
    im = Image.open(png)
    icc = im.info.get("icc_profile")
    im = im.convert("RGBA")
    big = im.copy()
    big.thumbnail((FULL, FULL), Image.LANCZOS)
    big.save(dst / "full" / out.name, "WEBP", quality=90, method=5, icc_profile=icc)
    im.thumbnail((MAX, MAX), Image.LANCZOS)
    im.save(out, "WEBP", quality=88, method=6, icc_profile=icc)
    if not png.stem.endswith("_shiny"):
        im.thumbnail((SMALL, SMALL), Image.LANCZOS)
        im.save(dst / "small" / out.name, "WEBP", quality=86, method=6, icc_profile=icc)
    built += 1
total = sum(f.stat().st_size for f in dst.glob("*.webp"))
print(f"{dst}: built {built}, skipped {skipped}, {total/1e6:.1f} MB")
