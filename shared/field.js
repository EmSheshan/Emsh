// field.js — the A to Z index on the dex and Pokémon pages, the painted banner's
// air, and the region menu. The grid, search and filters are in index.js.

import { loadDex } from "./pokeData.js";
import { setParticles } from "./particles.js";

const pad = (n) => String(n).padStart(3, "0");
const displayName = (p) => p.name.split("-")[0];

// The region menu closes when you press anywhere else.
document.addEventListener("click", (e) => {
  document.querySelectorAll(".switch[open]").forEach((d) => d.contains(e.target) || (d.open = false));
});

// Going home closes this region's book (hub.js), and this page stays in view until it can.
// Only then: between other pages the browser would hold two whole pages as pictures at once.
document.querySelector(".bar .logo")?.addEventListener("click", () => {
  document.head.insertAdjacentHTML("beforeend", "<style>@view-transition { navigation: auto; }</style>");
  try { sessionStorage.setItem("emsh:closing", document.documentElement.dataset.region); } catch {}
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
