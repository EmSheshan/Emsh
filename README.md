# emsh dex

Em's fan-made Pokémon in one site: the Pokédexes of the **Andela** and
**Lacadia** regions. The home page holds a book and a Pokédex that open into
them; each Pokémon stands in a watercolour of its habitat.

Static site — plain HTML, CSS and vanilla JS, served by GitHub Pages. Node is
only needed for the scripts in `tools/` that prepare art and backdrops.

## Layout

```
index.html, hub.css, hub.js   the home page: the 3D book and Pokédex, opening and closing
shared/                       code + styles used by every region
  pokeData.js, region.js      CSV loader; loads a region's data modules
  game.css                    the look of the dex and Pokémon pages, both regions
  field-card.js               the Pokémon page
  field.js, tile.js           the region menu and way home; one Pokémon in a grid
  gild.js, book/              live light on the covers' gold; the covers
  field.css, styles.css       base styles, now only for the team maker
  fonts.css                   typefaces
  particles.js                faint pollen, embers, snow, sunbeams, haze… per habitat photo (HABITATS)
  index.js                    the dex grid (search, filters, tiles)
  map.js, map.css             the Lacadia map (lacadia/map.html)
andela/  lacadia/            one folder per region:
  index.html, cardPage.html   thin pages pointing at shared/
  data/pokedex.csv            the dex — edit in any spreadsheet (columns: see shared/pokeData.js)
  data/megadex.csv, canondex.csv, abilities.js, moves.js
  data/region.js              name, where numbering starts, whether it's numbered
  data/region.css             the region's colours, faces, pattern, corners and banner
  data/pokemonArt/<id>.webp   art (and <id>_shiny.webp)
  data/backdrops/             blurred habitat per scene + index.json (who uses which)
extra-art/                    art (and data) for designs not on the site
environments/                 background photos, one per environment name (forest.jpg, …)
  painted/                    the same places as watercolours, and the two banners
tools/                        art, backdrop and watercolour scripts
```

## Adding a Pokémon

1. Add a row to `<region>/data/pokedex.csv`. `environment` is its habitat in
   words (shown in the field notes); `background` names the photo behind it
   (`forest` → `environments/forest.jpg`) — see `environments/README.md`.
2. Add the art: `python3 tools/optimize-art.py <folder of PNGs> <region>/data/pokemonArt [id …]`
3. Build its backgrounds: `npm install` once, then `node tools/build-backdrops.mjs <region>`
   and `python3 tools/paint-habitats.py`. They use the photo
   `environments/<background>.jpg`; with no photo the page shows its plain colour.
4. Pokémon that belong together without evolving into each other (a legendary
   trio) get the same word in the `group` column, on rows next to each other.
5. Update the number in the description tags of `<region>/index.html` and
   `cardPage.html` (what people see when the link is shared). The counts on the
   pages themselves update on their own.

## The Lacadia map

`lacadia/data/encounters.js` holds the areas and who lives in each; edit it to move a
Pokémon. After adding someone new, run `python3 tools/map-art.py`. The map itself is
drawn by `python3 tools/build-map.py` (land, colours, towns, roads and trees). The areas are
in travelling order, which follows the dex; `python3 tools/check-map.py` tells you who is out of place.

## Adding a region

Copy a region folder, empty its CSVs and art, set `data/region.js`, and add a
`.pick` for it in `index.html` with its size in `hub.css`, its name in `hub.js`,
and its painted banner in `tools/paint-banners.py`.

## After changing any .js or .css

Run `python3 tools/stamp.py` before committing. It marks every page's scripts and
styles with a new version, so nobody gets new pages with old code.

## Running locally

```
python3 -m http.server
```
