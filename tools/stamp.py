#!/usr/bin/env python3
"""Run after changing any .js or .css, before committing:  python3 tools/stamp.py

Browsers keep the site's files for a while, so after an update someone could get new pages
with old code, which looks broken. This puts a stamp (?v=...) made from the code itself on
every script and stylesheet a page asks for, and an import map does the same for the files
the scripts load. New code means a new stamp, so the old copies are never used."""
import hashlib, json, os, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = [ROOT / p for p in ("index.html", "team.html", *(f"{r}/{p}.html" for r in ("lacadia", "andela") for p in ("index", "cardPage")), "lacadia/map.html")]
CODE = sorted([*ROOT.glob("*.js"), *ROOT.glob("*.css"), *(ROOT / "shared").glob("*.js"), *(ROOT / "shared").glob("*.css"),
               *(f for r in ("lacadia", "andela") for e in ("js", "css") for f in (ROOT / r / "data").glob(f"*.{e}"))])

v = hashlib.sha256(b"".join(f.name.encode() + f.read_bytes() for f in CODE)).hexdigest()[:8]
for page in PAGES:
    html = page.read_text()
    html = re.sub(r'((?:href|src)="(?!https?:|data:)[^"?]+\.(?:css|js))(?:\?v=\w+)?"', rf'\1?v={v}"', html)
    here = {}
    for f in CODE:
        if f.suffix == ".js":
            path = os.path.relpath(f, page.parent)
            path = path if path.startswith("..") else "./" + path
            here[path] = f"{path}?v={v}"
    block = f'<script type="importmap">{json.dumps({"imports": here}, separators=(",", ":"))}</script>'
    html = re.sub(r'\n[ \t]*<script type="importmap">.*?</script>', "", html)
    html, n = re.subn(r'(<meta charset="[^"]+"\s*/?>)', lambda m: m[1] + "\n    " + block, html, count=1, flags=re.I)
    assert n == 1, page
    page.write_text(html)
print("stamped", v)
