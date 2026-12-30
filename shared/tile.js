// tile.js — one Pokémon in a dex grid: its art over a tile in its two type
// colours. Used by the dex pages (index.js) and by the home page (hub.js),
// where the first page of each book is that region's dex.

// The box legendaries, and Megalocyte: set larger than everyone else.
const LEGENDS = new Set(["khamathos", "dwemaldos", "megalocyte", "albythos", "xerasige", "jeneosis"]);
const typeVar = (t) => `var(--type-${t.toLowerCase()})`;
/** Its two types' paint, for .disc in game.css: the plain colour and the two washes. */
export const paints = (one, two = one) => ({ "--c": typeVar(one), "--w1": `var(--wash-${one.toLowerCase()})`, "--w2": `var(--wash-${two.toLowerCase()})` });

/** Fills `card` (an <a>) for `p`. `data` is the region's data folder, `shared` the shared one. */
export function fillTile(card, p, { data = "data/", shared = "../shared/", page = "cardPage.html", eager = false } = {}) {
  const [one = "Normal", two = one] = p.types;
  card.href = `${page}?pokemon=${p.speciesId}`;
  card.classList.add("pokemon");
  card.classList.toggle("is-legend", LEGENDS.has(p.id));
  card.dataset.name = p.name.toLowerCase();
  card.dataset.types = p.types.join(",");
  // Each Pokémon moves in its own way under the pointer (.pokemon:hover in game.css): always
  // the same for that Pokémon, never the same as its neighbours.
  let seed = [...p.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const pick = (from, to) => { seed = (seed * 1664525 + 1013904223) >>> 0; return from + (to - from) * (seed / 2 ** 32); };
  for (const [name, value] of [
    ["disc-size", pick(1.03, 1.1)], ["disc-x", `${pick(-2, 2)}%`], ["disc-y", `${pick(-3, 1)}%`], ["disc-time", `${pick(0.55, 0.9)}s`],
    ["mirror", `${pick(0, 1) < 0.5 ? -1 : 1} ${pick(0, 1) < 0.5 ? -1 : 1}`],
    ["art-size", pick(1.05, 1.14)], ["art-time", `${pick(0.5, 0.8)}s`], ["art-wait", `${pick(0.07, 0.18)}s`],
  ]) card.style.setProperty(`--${name}`, typeof value === "number" ? value.toFixed(3) : value.replace(/\.(\d\d)\d+/, ".$1"));
  for (const [name, value] of Object.entries(paints(one, two))) card.style.setProperty(name, value);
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
