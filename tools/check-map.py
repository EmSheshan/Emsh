#!/usr/bin/env python3
"""Checks lacadia/data/encounters.js:  python3 tools/check-map.py

Fakemon should turn up along the journey in roughly dex order, nobody should be wild or on a
Gym team below the level they evolve at, Gym teams have no starters, Ceraphinx and Censerpent
live in the same places, and nobody should be missing by accident."""
import csv, re
from pathlib import Path
D = Path(__file__).resolve().parent.parent / "lacadia/data"
dex, n = {}, 0
for r in csv.DictReader(open(D / "pokedex.csv")):
    n += not r["forme"]; r["num"] = n; dex[r["id"]] = r
text = (D / "encounters.js").read_text(); areas = text.split("export const towns")[0]
def least(i): m = re.match(r"Level (\d+)", dex[i]["evoMethod"] or ""); return int(m[1]) if m else 0
stops, bad = [], 0
for b in areas.split("\n  { id: ")[1:]:
    top = int(re.search(r'levels: "\d+–(\d+)"', b)[1]); wild = [i for i in re.findall(r"([a-z-]+):[cur]\b", b) if i in dex]
    for i in wild:
        if least(i) > top: bad += 1; print(f"{i} is wild up to level {top} but evolves at {least(i)}")
    stops.append((re.search(r'name: "([^"]+)"', b)[1], wild))
for i, l in re.findall(r"([a-z-]+):(\d+)\b", text):
    if i in dex and least(i) > int(l): bad += 1; print(f"{i} is on a team at level {l} but evolves at {least(i)}")
line = lambda i: line(dex[i]["prevo"]) if i in dex and dex[i]["prevo"] else i
for team in re.findall(r'gym: \{[^}]*team: "([^"]+)"', text):
    for i in re.findall(r"[a-z-]+(?=:)", team):
        if line(i) in ("springbun", "basilly", "purluxe"): bad += 1; print(f"{i} is a starter on a Gym team")
spots = lambda i: re.findall(rf'"([^"]+)": "[^"]*\b{i}:([cur])', areas)
if spots("ceraphinx") != spots("censerpent"): bad += 1; print("Ceraphinx and Censerpent need the same encounters")
total = len(stops)
for k, (name, wild) in enumerate(stops):
    first = [i for i in wild if not dex[i]["prevo"]]     # evolved Pokémon may turn up any time later
    print(f"{k+1:2} {name:24}", " ".join(f"{i}({dex[i]['num']})" for i in wild))
    for i in first:
        due = 1 + (dex[i]["num"] - 10) / 79 * (total - 1)
        if abs(due - (k + 1)) > 5: bad += 1; print(f"   {i} is dex {dex[i]['num']}, due around stop {due:.0f}")
seen = set(re.findall(r"([a-z-]+):[cur]\b", text)) | set(" ".join(re.findall(r'(?:revived|starters): "([^"]+)"', text)).split())
def found(i):
    while i in dex:
        if i in seen: return True
        i = dex[i]["prevo"]
print("Not on the map:", ", ".join(i for i in dex if not dex[i]["forme"] and not found(i) and not found(dex[i]["prevo"] or "")))
print("problems:", bad)
