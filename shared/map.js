// map.js — the Lacadia map: point at an area to see who lives there.
//
// The drawing is map/map.svg (tools/build-map.py), the areas and their Pokémon are
// data/encounters.js, official Pokémon are data/canon-wild.js, and Fakemon come from the dex.

import { loadDex } from "./pokeData.js";

const here = (p) => new URL(p, document.baseURI).href;
const $ = (id) => document.getElementById(id);
const sheet = $("sheet"), panel = $("panel"), tag = $("tag"), seek = $("seek"), found = $("found");
const dexUrl = document.documentElement.dataset.dexUrl ?? "";   // where the Pokémon pages are
const icons = document.documentElement.dataset.icons ?? "../shared/typeIcons/";

const [{ areas }, { canonWild }, { pokedex }, drawing] = await Promise.all([
  import(here("data/encounters.js")),
  import(here("data/canon-wild.js")),
  loadDex(),
  fetch("map/map.svg").then((r) => r.text()),
]);

const ODDS = { c: "Common", u: "Uncommon", r: "Rare", o: "Only one" };
const art = (id) => `map/art/${id}.webp`;
const wildIn = (a) => Object.values(a.wild).flatMap((s) => s.split(" ").map((w) => w.split(":")[0]));
const nameOf = (id) => (pokedex[id] ?? canonWild[id])?.name.replace("-", " ") ?? id;

sheet.innerHTML = drawing;
const map = sheet.querySelector(".map");
const nodes = Object.fromEntries(areas.map((a) => [a.id, map.querySelector(`#a-${a.id}`)]));
for (const a of areas) nodes[a.id].setAttribute("aria-label", `${a.name}, ${a.kind.toLowerCase()}`);

/* ---- the panel */
let open = null, pinned = false, sought = null;

const row = (entry) => {
  const [id, odds] = entry.split(":");
  const ours = pokedex[id], p = ours ?? canonWild[id];
  if (!p) return "";
  const inner = `<img class="art" src="${art(id)}" alt="" width="58" height="58">
    <span><span class="name">${nameOf(id)}</span><span class="types">${ours?.num != null ? `<span class="no">Nº ${String(ours.num).padStart(3, "0")}</span>` : ""}${p.types.map((t) => `<img src="${icons}${t}.png" alt="${t}" class="type-image">`).join("")}</span></span>
    <span class="odds odds--${odds}">${ODDS[odds]}</span>`;
  const cls = `mon${id === sought ? " is-sought" : ""}`;
  return `<li>${ours ? `<a class="${cls}" href="${dexUrl}cardPage.html?pokemon=${id}">${inner}</a>` : `<div class="${cls}">${inner}</div>`}</li>`;
};

function show(id, { center = false } = {}) {
  if (open !== id) {
    nodes[open]?.classList.remove("is-open");
    open = id;
    nodes[id].classList.add("is-open");
    map.querySelector("#chosen").setAttribute("href", map.querySelector(`#s-${id}`) ? `#s-${id}` : "");   // sea areas outline themselves
  }
  const a = areas.find((x) => x.id === id);
  panel.innerHTML = `<header class="place"><h2>${a.name}</h2><p>${a.kind} · <b>Lv. ${a.levels}</b></p>
      <div class="step"><button type="button" data-step="-1" aria-label="Previous area"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-step="1" aria-label="Next area"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></header>
    <p class="about">${a.text}</p>
    ${Object.entries(a.wild).map(([how, who]) => `<h3>${how}</h3><ul class="wild">${who.split(" ").map(row).join("")}</ul>`).join("")}`;
  panel.scrollTop = 0;
  if (center) slideTo(id);
}
// On a phone the map is wider than the screen: bring the area to the middle.
function slideTo(id, behavior = "smooth") {
  if (sheet.scrollWidth <= sheet.clientWidth + 2) return;
  const b = nodes[id].getBoundingClientRect(), s = sheet.getBoundingClientRect();
  sheet.scrollTo({ left: sheet.scrollLeft + b.left + b.width / 2 - s.left - s.width / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : behavior });
}
const pin = (id, opts) => { clearTimeout(rest); pinned = true; show(id, opts); };

panel.addEventListener("click", (e) => {
  const b = e.target.closest("[data-step]");
  if (!b) return;
  const i = areas.findIndex((a) => a.id === open);
  pin(areas[(i + +b.dataset.step + areas.length) % areas.length].id, { center: true });
  panel.querySelector(`[data-step="${b.dataset.step}"]`).focus({ preventScroll: true });
});

/* ---- pointing. The name and the lift come at once. The list waits until the mouse rests,
        so it doesn't change under you on the way over to it; a click keeps it. */
let over = null, rest;
function hover(id, e) {
  if (over !== id) {
    nodes[over]?.classList.remove("is-over");
    over = id;
    nodes[id]?.classList.add("is-over");
    tag.hidden = !id;
    if (id) tag.textContent = areas.find((a) => a.id === id).name;
  }
  clearTimeout(rest);
  if (!id) return;
  const s = sheet.parentElement.getBoundingClientRect();
  const x = Math.min(e.clientX - s.left + 16, s.width - tag.offsetWidth - 8);
  const y = Math.max(8, e.clientY - s.top - tag.offsetHeight - 12);
  tag.style.transform = `translate(${x}px, ${y}px)`;
  if (!pinned && open !== id) rest = setTimeout(() => show(id), 70);
}
sheet.addEventListener("pointermove", (e) => e.pointerType === "mouse" && hover(e.target.closest(".area")?.dataset.area ?? null, e));
sheet.addEventListener("pointerleave", () => hover(null));
sheet.addEventListener("click", (e) => {
  const id = e.target.closest(".area")?.dataset.area;
  if (!id) { pinned = false; return; }
  if (pinned && open === id) pinned = false;
  else pin(id, { center: true });
});
sheet.addEventListener("keydown", (e) => {
  const id = e.target.closest(".area")?.dataset.area;
  if (!id || (e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  pin(id, { center: true });
});

/* ---- where does it live? */
const homes = {};
for (const a of areas) for (const id of wildIn(a)) (homes[id] ??= []).push(a.id);
// Someone who isn't met in the wild is looked up by the Pokémon they evolve from.
function trace(id) {
  let cur = id;
  for (let i = 0; i < 5 && cur; i++) {
    if (homes[cur]) return { id: cur, at: homes[cur] };
    cur = pokedex[cur]?.prevo ?? (pokedex[cur]?.isForme ? pokedex[pokedex[cur].speciesId]?.prevo : null);
  }
  return null;
}
const everyone = [...Object.keys(pokedex), ...Object.keys(canonWild)];
const plain = (s) => s.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();

function clearSeek() {
  if (!sought) return;
  sought = null;
  map.classList.remove("is-seeking");
  map.querySelectorAll(".is-home").forEach((n) => n.classList.remove("is-home"));
  panel.querySelectorAll(".is-sought").forEach((n) => n.classList.remove("is-sought"));
}
seek.addEventListener("input", () => {
  clearSeek();
  const q = plain(seek.value);
  found.hidden = !q;
  if (!q) return;
  const hits = everyone.filter((id) => plain(nameOf(id)).includes(q) && trace(id))
    .sort((a, b) => plain(nameOf(b)).startsWith(q) - plain(nameOf(a)).startsWith(q)).slice(0, 5);
  found.innerHTML = hits.map((id) => {
    const t = trace(id), where = areas.find((a) => a.id === t.at[0]).name + (t.at.length > 1 ? ` and ${t.at.length - 1} more` : "");
    return `<button type="button" data-id="${id}"><img src="${art(t.id)}" alt=""><span>${nameOf(id)}<small>${t.id === id ? where : `Evolves from ${nameOf(t.id)}: ${where}`}</small></span></button>`;
  }).join("") || "<p>Nobody by that name on the map.</p>";
});
seek.addEventListener("keydown", (e) => {
  if (e.key === "Enter") found.querySelector("button")?.click();
  if (e.key === "Escape") { seek.value = ""; found.hidden = true; clearSeek(); }
});
found.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const t = trace(b.dataset.id);
  seek.value = nameOf(b.dataset.id);
  found.hidden = true;
  sought = t.id;
  map.classList.add("is-seeking");
  for (const id of t.at) nodes[id].classList.add("is-home");
  pin(t.at[0], { center: true });
  panel.querySelector(".is-sought")?.scrollIntoView({ block: "nearest" });
});
document.addEventListener("click", (e) => e.target.closest(".seek") || (found.hidden = true));

/* ---- start. #area-id in the address opens that area. */
const first = nodes[location.hash.slice(1)] ? location.hash.slice(1) : areas[0].id;
show(first);
slideTo(first, "auto");
