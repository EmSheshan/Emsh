#!/usr/bin/env python3
"""Small pictures and types for everyone on the Lacadia map:  python3 tools/map-art.py

Reads lacadia/data/encounters.js. Fakemon art comes from lacadia/data/pokemonArt; official
Pokémon art, names and types come from PokeAPI. Writes lacadia/map/art/<id>.webp and
lacadia/data/canon-wild.js. Pictures that exist already are kept."""
import csv, io, json, re, urllib.request
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent / "lacadia"
ART = ROOT / "map/art"; ART.mkdir(parents=True, exist_ok=True)
API = "https://raw.githubusercontent.com/PokeAPI/"
get = lambda u: urllib.request.urlopen(API + u, timeout=60).read()
table = lambda n: list(csv.DictReader(io.StringIO(get(f"pokeapi/master/data/v2/csv/{n}.csv").decode())))
ours = {r["id"] for r in csv.DictReader(open(ROOT / "data/pokedex.csv"))}
TEXT = (ROOT / "data/encounters.js").read_text()
ids = sorted(set(re.findall(r"([a-z][a-z-]+):(?:[cur]|\d+)\b", TEXT)) | set(" ".join(re.findall(r'(?:revived|starters): "([^"]+)"', TEXT)).split()))
mons = {r["identifier"]: r for r in table("pokemon")}
# some species have only named forms ("basculin-red-striped"): take the first
for r in table("pokemon"):
    if r["is_default"] == "1": mons.setdefault({s["id"]: s["identifier"] for s in [{"id": r["species_id"], "identifier": r["identifier"].split("-")[0]}]}[r["species_id"]], r)
tname = {r["id"]: r["identifier"].title() for r in table("types")}
names = {r["pokemon_species_id"]: r["name"] for r in table("pokemon_species_names") if r["local_language_id"] == "9"}
types = {}
for r in table("pokemon_types"): types.setdefault(r["pokemon_id"], []).append(tname[r["type_id"]])
canon = {}
for i in ids:
    out = ART / f"{i}.webp"
    if i in ours: src = lambda: open(ROOT / f"data/pokemonArt/{i}.webp", "rb").read()
    else:
        m = mons[i]; canon[i] = {"name": names[m["species_id"]] + (" (Alola)" if i.endswith("-alola") else ""), "types": types[m["id"]]}
        src = lambda: get(f"sprites/master/sprites/pokemon/other/official-artwork/{m['id']}.png")
    if out.exists(): continue
    im = Image.open(io.BytesIO(src())).convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda a: 255 * (a > 8)).getbbox())
    im.thumbnail((168, 168), Image.LANCZOS)
    box = Image.new("RGBA", (168, 168)); box.paste(im, ((168 - im.width) // 2, 168 - im.height)); box.save(out, quality=84, method=6)
(ROOT / "data/canon-wild.js").write_text("// Made by tools/map-art.py: the official Pokémon on the Lacadia map.\nexport const canonWild = " + json.dumps(canon, ensure_ascii=False, indent=1) + ";\n")
print(len(ids), "Pokémon,", len(canon), "official")
