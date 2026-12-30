// field.js — the A to Z index on the dex and Pokémon pages, the painted banner's
// air, and the region menu. The grid, search and filters are in index.js.

import { loadDex } from "./pokeData.js";
import { setParticles } from "./particles.js";
import { goHome } from "./leave.js";

const pad = (n) => String(n).padStart(3, "0");
const displayName = (p) => p.name.split("-")[0];

// The region menu closes when you press anywhere else.
document.addEventListener("click", (e) => {
  document.querySelectorAll(".switch[open]").forEach((d) => d.contains(e.target) || (d.open = false));
});

// Going home should run straight on from the dex, not stop on a plain screen while the
// home page gathers its parts. So while you read, those parts are fetched quietly ahead
// of time (and at the latest when the logo is pressed): its book is ready to close the
// moment you arrive.
let warmed = false;
const warm = () => {
  if (warmed || window.emshHome || navigator.connection?.saveData) return;
  warmed = true;
  const here = document.documentElement.dataset.region;
  const lit = ["andela-cover", "andela-spine", "lacadia-cover", "lacadia-clasp",
    ...(here === "lacadia" ? ["lacadia-in", "lacadia-nubs", "lacadia-bed"] : ["andela-in"])]
    .flatMap((k) => [`${k}-color`, `${k}-slope`]);
  const files = [
    "index.html", "hub.css", "hub.js", "shared/gild.js", "shared/tile.js",
    "environments/painted/grain.webp", "shared/assets/fonts/FacultyGlyphic-latin.woff2",
    ...["andela-cover", "andela-spine", "andela-print", "lacadia-cover", "lacadia-bed-side", "lacadia-nubs-side", ...lit].map((f) => `shared/book/${f}.webp`),
    ...["lacadia", "andela"].flatMap((r) => [`${r}/index.html`, `${r}/data/pokedex.csv`, `${r}/data/region.js`, `${r}/data/region.css`]),
    ...["banner-lake", "banner-lake-front", "banner-houses", "banner-houses-front", "wash", "wash-bleed"].map((b) => `environments/painted/${b}.webp`),
  ];
  for (const f of new Set(files)) {
    const l = document.createElement("link");
    l.rel = "prefetch";
    l.href = new URL(`../${f}`, document.baseURI).href;
    if (f.endsWith(".woff2")) l.crossOrigin = "anonymous";
    document.head.append(l);
  }
};
const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 1500));
if (document.readyState === "complete") idle();
else addEventListener("load", idle, { once: true });

async function start() {
  // Going home closes this region's book (hub.js).
  document.querySelector(".bar .logo")?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (!window.emshHome) warm();
    goHome(e.currentTarget.href);
  });

  const air = document.querySelector(".banner-air");
  if (air) setParticles(air, air.dataset.habitat);

  const { pokedex, megadex } = await loadDex();

  // Regions with no Megas/Xenos drop that whole section, heading included.
  if (!Object.keys(megadex).length) document.querySelector(".mega-title")?.remove();

  // ---------------------------------------------------------------- A–Z index

  const entries = [...Object.values(pokedex).filter((p) => !p.isForme), ...Object.values(megadex)]
    .map((p) => ({ id: p.speciesId ?? p.id, name: displayName(p), num: p.num }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const az = document.getElementById("azIndex");
  let letter = "";
  for (const e of entries) {
    const first = e.name[0].toUpperCase();
    if (first !== letter) {
      letter = first;
      const h = document.createElement("p");
      h.className = "az-letter";
      h.textContent = letter;
      az.append(h);
    }
    const a = document.createElement("a");
    a.href = `cardPage.html?pokemon=${e.id}`;
    a.innerHTML = `${e.name}${e.num != null ? `<span class="az-num">${pad(e.num)}</span>` : ""}`;
    az.append(a);
  }
}
await start();
/** The home page has turned into a dex once more (hub.js). */
export const again = start;
