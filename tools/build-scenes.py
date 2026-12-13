"""Sharp, web-sized environment photos for the redesigned region pages.

    python3 tools/build-scenes.py andela

Web-sized, soft-focus environment photos for the region pages (the blur is
baked in, see save()). For every photo the region
uses (per data/backdrops/index.json) it writes:
  <region>/data/scenes/<environment>.jpg        480px, for the grid tiles
  <region>/data/scenes/hero-<environment>.jpg   1600px, for the hero, which
                                                shows a random Pokémon in its
                                                own habitat on each visit
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

region = sys.argv[1]
data = Path(region) / "data"
out = data / "scenes"
out.mkdir(exist_ok=True)

def photo(name):
    for ext in ("jpg", "jpeg", "png"):
        p = Path("environments") / f"{name}.{ext}"
        if p.exists():
            return p
    return None

def save(src, dst, width, quality, blur):
    """Resize, then bake in the soft-focus look: blur, with the saturation and
    contrast that blurring flattens put back. Done here rather than with a CSS
    filter, so the pages never re-blur a photo while it fades or zooms."""
    im = Image.open(src).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im = im.filter(ImageFilter.GaussianBlur(blur))
    im = ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(1.35)).enhance(1.12)
    im.save(dst, "JPEG", quality=quality, optimize=True, progressive=True)

index = json.loads((data / "backdrops" / "index.json").read_text())
names = sorted({f.rsplit(".", 1)[0] for f in index.values()})
made = []
for name in names:
    src = photo(name)
    if src:  # painted stand-ins have no photo; tiles fall back to the backdrop
        # Tiles are drawn ~200-340px wide, so they get relatively more blur
        # than the hero: on screen both end up equally soft, and photos that
        # are sharp all over don't read as unblurred in the grid.
        save(src, out / f"{name}.jpg", 480, 78, 8)
        save(src, out / f"hero-{name}.jpg", 1600, 72, 8)
        made.append(name)
(out / "hero.jpg").unlink(missing_ok=True)   # replaced by per-environment heroes
total = sum(f.stat().st_size for f in out.glob("*.jpg"))
print(f"{region}: {len(made)} environments ({', '.join(made)}), tile + hero each, {total/1e6:.1f} MB")
