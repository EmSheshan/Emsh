// tile.js — one Pokémon in a dex grid: its art over a circle in its two type
// colours. Used by the dex pages (index.js) and by the home page (hub.js),
// where the first page of each book is that region's dex.

// The box legendaries, and Megalocyte: set larger than everyone else.
const LEGENDS = new Set(["khamathos", "dwemaldos", "megalocyte", "albythos", "xerasige", "jeneosis"]);
const typeVar = (t) => `var(--type-${t.toLowerCase()})`;

/** Fills `card` (an <a>) for `p`. `data` is the region's data folder, `shared` the shared one. */
export function fillTile(card, p, { data = "data/", shared = "../shared/", page = "cardPage.html", eager = false } = {}) {
  const [one = "Normal", two = one] = p.types;
  card.href = `${page}?pokemon=${p.speciesId}`;
  card.classList.add("pokemon");
  card.classList.toggle("is-legend", LEGENDS.has(p.id));
  card.dataset.name = p.name.toLowerCase();
  card.dataset.types = p.types.join(",");
  card.style.setProperty("--c", typeVar(one));
  card.style.setProperty("--c2", typeVar(two));
  card.innerHTML = `
    <span class="pokemon-art">
      <span class="disc"></span>
      <img src="${data}pokemonArt/small/${p.id}.webp" alt="" class="pokemon-image" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>
    </span>
    <span class="name-row">
      ${p.num != null ? `<span class="dex-num">Nº ${String(p.num).padStart(3, "0")}</span>` : ""}
      <span class="name">${p.name.split("-")[0]}</span>
      <span class="types">${p.types.map((t) => `<img src="${shared}typeIcons/${t}.png" alt="${t}" class="type-image" loading="lazy">`).join("")}</span>
    </span>`;
  return card;
}
