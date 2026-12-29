// field-card.js — the Pokémon page (<region>/cardPage.html; styles in game.css).
//
//   stage     the Pokémon large in its painted habitat; previous, next and
//             shiny in the picture's corners
//   content   who it is, Base stats, abilities and signature move, field
//             notes, the family, all laid out as one spread
//
// Moving between Pokémon (previous/next, evolutions, the index, arrow keys)
// re-renders in place and cross-fades the habitat.

import { loadDex } from "./pokeData.js";
import { abilities, moves, region } from "./region.js";
import { setParticles } from "./particles.js";

const SHARED = "../shared/";
const pad = (n) => String(n).padStart(3, "0");
// url()s inside CSS variables resolve against the stylesheet that uses them
// (shared/), not this page -- so hand them absolute URLs.
const abs = (p) => new URL(p, document.baseURI).href;

const baseName = (p) => p.name.split("-")[0];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const art = (id, shiny = false) => `data/pokemonArt/${id}${shiny ? "_shiny" : ""}.webp`;

// ---------------------------------------------------------------- data

const [{ pokedex, megadex, canondex }, index] = await Promise.all([
  loadDex(),
  fetch("data/backdrops/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
]);
const byId = { ...canondex, ...pokedex, ...megadex };

// Species -> its formes (base first); prev/next order = dex order, then Megas.
const forms = new Map();
for (const p of [...Object.values(pokedex), ...Object.values(megadex)]) {
  if (!forms.has(p.speciesId)) forms.set(p.speciesId, []);
  forms.get(p.speciesId).push(p);
}
const order = [...forms.keys()];

// A link can be declared from either side: a parent's `evo` or a child's `prevo`.
const children = (p) => {
  const ids = [...(p.evo ?? [])];
  for (const c of Object.values(byId)) if (c.prevo === p.id && !ids.includes(c.id)) ids.push(c.id);
  return ids.map((id) => byId[id]).filter(Boolean);
};
const root = (p) => {
  let cur = p;
  for (let i = 0; i < 6 && cur.prevo && byId[cur.prevo]; i++) cur = byId[cur.prevo];
  return cur;
};

// Background for a Pokémon: the watercolour of its habitat (tools/paint-habitats.py).
const habitatOf = (id) => index[id]?.replace(/\.jpg$/, "");
const photoFor = (id) => (index[id] ? `../environments/painted/${habitatOf(id)}.webp` : null);

const typeVar = (t) => `var(--type-${(t ?? "Normal").toLowerCase()})`;
const typeColors = (p) => `--c: ${typeVar(p.types?.[0])}; --c2: ${typeVar(p.types?.[1] ?? p.types?.[0])}`;
const typeChip = (t) => `<span class="type cut" style="--c: ${typeVar(t)}"><img src="${SHARED}typeIcons/${t}.png" alt="" class="type-icon">${t}</span>`;

// ---------------------------------------------------------------- page parts

/** What lies over the habitat: previous and next in its top corners, the place, shiny. */
function bandHTML(mon) {
  const i = order.indexOf(mon.speciesId);
  const step = (sid, dir, arrow) => {
    if (!sid) return "";
    const p = forms.get(sid)[0], n = p.num != null ? pad(p.num) : esc(baseName(p));
    return `<a class="pill cut pill--${dir}" href="?pokemon=${sid}" data-go="${sid}" aria-label="${dir === "prev" ? "Previous" : "Next"}: ${esc(baseName(p))}">${dir === "prev" ? `${arrow} ${n}` : `${n} ${arrow}`}</a>`;
  };
  return `${step(order[i - 1], "prev", "\u2190")}${step(order[i + 1], "next", "\u2192")}
    <button class="pill cut pill--shiny" type="button" aria-pressed="false"><span class="star" aria-hidden="true"></span>Shiny</button>`;
}

/** Number, name, kind, types, size, forms. */
function whoHTML(mon, list, formIndex) {
  const formTabs = list.length > 1
    ? `<div class="form-tabs" role="tablist" aria-label="Forms">${list.map((f, k) =>
        `<button role="tab" aria-selected="${k === formIndex}" data-form="${k}">${esc(f.forme || f.name.split("-")[1] || "Base")}</button>`).join("")}</div>`
    : "";
  const size = [mon.heightm != null ? `${mon.heightm} m` : "", mon.weightkg != null ? `${mon.weightkg} kg` : ""].filter(Boolean).join(", ");
  return `
    <section class="who">
      ${mon.num != null ? `<p class="num">Nº ${pad(mon.num)}</p>` : ""}
      <h1>${esc(baseName(mon))}</h1>
      ${mon.kind ? `<p class="kind">The ${esc(mon.kind)} Pokémon</p>` : ""}
      <div class="who-row">${mon.types.map(typeChip).join("")}${size ? `<span class="size">${size}</span>` : ""}</div>
      ${formTabs}
    </section>`;
}

function notesHTML(mon) {
  const d = mon.description?.length ? mon.description : ["No entry yet."];
  return `
    <section class="notes cut">
      <div class="notes-head"><h2>Field notes</h2>${mon.environment && mon.environment !== "???" ? `<span>${esc(mon.environment)}</span>` : ""}</div>
      ${d.map((p) => `<p>${esc(p)}</p>`).join("")}
    </section>`;
}

function powersHTML(mon) {
  const ab = [["0", ""], ["1", ""], ["H", "hidden"]]
    .map(([k, note]) => [mon.abilities?.[k], note]).filter(([a]) => a);
  const isOriginal = (a) => {
    const tag = abilities[a]?.tag;
    return tag === region.name.toLowerCase() || tag === "mega";
  };
  const abDesc = (a) => (typeof abilities[a] === "object" ? abilities[a].description : abilities[a]) || "";
  const mv = mon.signatureMove && moves[mon.signatureMove];
  const abs_ = ab.map(([a, n]) => `<div class="ability"><h3>${isOriginal(a) ? `<span class="sign orig" title="${esc(region.name)} original"></span>` : ""}${esc(a)}${n ? ` <em>Hidden</em>` : ""}</h3><p>${esc(abDesc(a))}</p></div>`).join("");
  const facts = mv ? [["Power", mv.power], ["Accuracy", mv.accuracy !== true && mv.accuracy], ["PP", mv.pp]].filter(([, v]) => v) : [];
  const icon = (src, alt) => `<img src="${SHARED}${src}" alt="${alt}" title="${alt}">`;
  return `
    <section class="powers">
      ${abs_ ? `<h2>${ab.length > 1 ? "Abilities" : "Ability"}</h2><div class="abilities">${abs_}</div>` : ""}
      ${mv ? `<div class="move cut" style="--c: ${typeVar(mv.type ?? "Normal")}"><div class="move-head"><h2>Signature move</h2>
        ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}</div>
        <h3>${esc(mon.signatureMove)}<span class="move-icons">${mv.type ? icon(`typeIcons/${mv.type}.png`, mv.type) : ""}${mv.category ? icon(`moveIcons/${mv.category}.png`, mv.category) : ""}</span></h3>
        <p>${esc(mv.description || "")}</p></div>` : ""}
    </section>`;
}

// The games' shiny sparkle: stars pop at random spots over the Pokémon.
function sparkle(slide) {
  const art = slide && artOf(slide);
  if (!art) return;
  const a = art.getBoundingClientRect(), s = slide.getBoundingClientRect();
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  for (let i = 0; i < 9; i++) {
    const star = document.createElement("span");
    star.className = "shiny-star";
    // Inside the art's box, away from its edges where it is mostly empty.
    star.style.cssText = `left:${a.left - s.left + a.width * rand(0.15, 0.85)}px;top:${a.top - s.top + a.height * rand(0.15, 0.85)}px;animation-delay:${Math.round(rand(0, 450))}ms;scale:${rand(0.45, 1.1).toFixed(2)}`;
    star.addEventListener("animationend", () => star.remove());
    slide.append(star);
  }
}

const bars = {};
function statsHTML(mon) {
  const rows = [["hp", "HP"], ["atk", "Attack"], ["def", "Defense"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]];
  const bst = rows.reduce((t, [k]) => t + (mon.baseStats[k] ?? 0), 0);
  return `
    <section class="stats panel"><span class="stats-bg cut" aria-hidden="true"></span>
      <div class="stats-head"><h2>Base stats</h2><p class="stats-total" aria-label="Total ${bst}">${bst}</p></div>
      ${rows.map(([k, label]) => {
        const v = mon.baseStats[k] ?? 0, was = bars[k] ?? 0;   // each bar moves on from the last Pokémon's
        bars[k] = Math.min(100, (v / 180) * 100);
        return `<div class="stat"><span>${label}</span><span class="stat-track"><span class="stat-fill" style="--was: ${was}%; --v: ${bars[k]}%; background: var(--${k})"></span></span><b>${v}</b></div>`;
      }).join("")}
    </section>`;
}

function nodeHTML(p, current, viewing = null) {
  const isCurrent = p.id === current || p.speciesId === current;
  // On the current node, show the forme you're looking at (e.g. Yakoyza-Ink).
  const shown = isCurrent && viewing ? viewing : p;
  const inner = `
    <span class="fam-art"><span class="disc"></span><img src="${art(shown.id)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>
    <span class="fam-name">${esc(baseName(p))}</span>`;
  const cls = `fam-node${isCurrent ? " is-current" : ""}${p.isExternal ? " is-canon" : ""}`;
  return p.isExternal || isCurrent
    ? `<span class="${cls}" style="${typeColors(shown)}"${isCurrent ? ' aria-current="page"' : ""}>${inner}</span>`
    : `<a class="${cls}" style="${typeColors(shown)}" href="?pokemon=${p.speciesId}" data-go="${p.speciesId}">${inner}</a>`;
}

/** How `p` evolves; formes can each have their own way (Yakoyza's four inks). */
const methodFor = (p, viewing) => (viewing?.speciesId === p.id && viewing.evoMethod) || p.evoMethod;

/** The ways to get a family's other formes, which have no tile of their own. */
function formeMethodsHTML(p, viewing) {
  const list = forms.get(p.id) ?? [];
  const shown = viewing?.speciesId === p.id ? viewing.id : p.id;
  const others = list.some((f) => f.isForme && f.evoMethod) ? list.filter((f) => f.id !== shown && f.evoMethod) : [];
  return others.map((f) => `<li><b>${esc(f.name.replace("-", " "))}</b> ${esc(f.evoMethod)}</li>`).join("")
    + children(p).map((k) => formeMethodsHTML(k, viewing)).join("");
}

function familyHTML(p, current, viewing) {
  const kids = children(p);
  if (!kids.length) return `<div class="fam-branch">${nodeHTML(p, current, viewing)}</div>`;
  return `<div class="fam-branch">${nodeHTML(p, current, viewing)}
    <div class="fam-kids">${kids.map((k) => `
      <div class="fam-step"><span class="fam-arrow">${methodFor(k, viewing) ? `<span class="fam-method cut">${esc(methodFor(k, viewing)).replace(/ (?=\d)/g, "\u00a0")}</span>` : ""}</span>${familyHTML(k, current, viewing)}</div>`).join("")}
    </div></div>`;
}

function evoHTML(mon) {
  // Evolution links are recorded on a species' base forme, so climb from that
  // (an alternate forme like Yakoyza-Ink has no prevo of its own).
  const base = forms.get(mon.speciesId)?.[0] ?? mon;
  const top = root(base);
  if (mon.isMega) {
    if (top.id === mon.id) return "";
    return `<section class="family"><h2 class="visually-hidden">Base form</h2>
      <div class="fam-tree">${nodeHTML(top, mon.speciesId)}<p class="fam-note">${esc(baseName(mon))} transforms from ${esc(baseName(top))}.</p></div></section>`;
  }
  const solo = !children(top).length;
  const formes = formeMethodsHTML(top, mon);
  return `<section class="family"><h2 class="visually-hidden">Evolution</h2>
    <div class="fam-tree">${familyHTML(top, mon.speciesId, mon)}${solo ? '<p class="fam-note">Does not evolve.</p>' : ""}</div>${formes ? `<ul class="fam-formes">${formes}</ul>` : ""}</section>`;
}

// ---------------------------------------------------------------- render

const band = document.querySelector(".band");
const content = document.getElementById("cardContent");
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = src; });

// Shiny stays on (or off) across Pokémon and visits.
const SHINY_KEY = "emsh:shiny";
const readShiny = () => { try { return localStorage.getItem(SHINY_KEY) === "1"; } catch { return false; } };
const saveShiny = (on) => { try { localStorage.setItem(SHINY_KEY, on ? "1" : "0"); } catch {} };
/** The art to show: shiny when it's on and this Pokémon has shiny art, else normal. */
async function heroArt(id) {
  if (state.shiny) { const s = art(id, true); if (await load(s)) return s; }
  await load(art(id));
  return art(id);
}
let state = { id: null, form: 0, shiny: readShiny() };

function markIndex(sid) {
  document.querySelectorAll("#azIndex a").forEach((a) => {
    const on = new URL(a.href).searchParams.get("pokemon") === sid;
    a.toggleAttribute("aria-current", on);
    if (on) a.setAttribute("aria-current", "page");
  });
}

// The big name: start from the size CSS gives it, then shrink until the real
// rendered width fits its column (letter widths vary too much to guess).
function fitName(el) {
  if (!el) return;
  el.style.fontSize = "";
  const fit = () => {
    el.style.fontSize = "";
    const room = el.clientWidth;
    let size = parseFloat(getComputedStyle(el).fontSize);
    for (let i = 0; i < 12 && el.scrollWidth > room && size > 28; i++) {
      size *= Math.max(0.6, (room / el.scrollWidth) * 0.99);
      el.style.fontSize = `${size}px`;
    }
  };
  fit();
  document.fonts?.ready.then(fit);   // re-check once the serif has loaded
}
addEventListener("resize", () => fitName(content.querySelector("h1")));

/* Pages can be turned faster than pictures load. Every change to the stage is a
   numbered job, and a job that is no longer the newest stops where it is, so a
   late picture never lands on another Pokémon's page. */
let job = 0;
const activeSlide = () => band.querySelector(".hero-slide.is-active");

/** Puts a Pokémon on the stage: keeps the background when it can, else fades in a new one. */
async function place(mon, formeOnly = false) {
  const mine = ++job;
  const slide = activeSlide();
  if (slide && samePhoto(mon)) await swapInPlace(slide, mon, mine, formeOnly || slide.dataset.mon === mon.id);
  else await showSlide(mon, mine);
  return mine === job;
}

async function showSlide(mon, mine) {
  const stage = band.querySelector(".hero-stage");
  const photo = photoFor(mon.id);
  activeSlide()?.classList.add("is-swapping");   // the last Pokémon leaves at once
  const [src] = await Promise.all([heroArt(mon.id), photo ? load(photo) : null]);
  if (mine !== job) return;
  const old = activeSlide();
  stage.querySelectorAll(".hero-slide").forEach((o) => o !== old && o.remove());
  const slide = document.createElement("div");
  slide.className = "hero-slide";
  slide.dataset.mon = mon.id;
  // The habitat, the soft light behind the Pokémon, the ground it stands on, its art.
  slide.innerHTML = `<div class="hero-photo"></div><i class="halo"></i><i class="ground"></i><img class="hero-mon" alt="">`;
  if (photo) slide.querySelector(".hero-photo").style.setProperty("--hero-photo", `url("${abs(photo)}")`);
  setArt(slide, src);
  stage.append(slide);
  setParticles(slide, habitatOf(mon.id));
  slide.getBoundingClientRect();   // start the fade from here
  slide.classList.add("is-active");
  if (old) {
    // It stays underneath until the new one covers it, so nothing shows through.
    old.classList.replace("is-active", "is-under");
    setTimeout(() => old.remove(), 700);
  }
}

const artOf = (slide) => [...slide.querySelectorAll(".hero-mon")].at(-1);
function setArt(slide, src) {
  const img = artOf(slide);
  img.style.visibility = "";
  img.onerror = () => (img.style.visibility = "hidden");
  img.src = src;
}

async function render(sid, formIndex = 0, { scroll = false } = {}) {
  // Accept a forme's own id too (e.g. ?pokemon=sedimentalbloom).
  if (!forms.has(sid) && byId[sid]) sid = byId[sid].speciesId;
  const list = forms.get(sid) ?? forms.get(order[0]);
  sid = list[0].speciesId;
  formIndex = Math.min(formIndex, list.length - 1);
  const mon = list[formIndex];
  const sameMon = state.id === sid && state.form === formIndex;
  const formeOnly = state.id === sid && state.form !== formIndex;   // same species, other forme
  state = { ...state, id: sid, form: formIndex };

  document.title = `${mon.num != null ? `Nº ${pad(mon.num)} · ` : ""}${baseName(mon)} — ${region.title ?? `${region.name} Pokédex`}`;
  document.documentElement.style.setProperty("--t1", `var(--type-${(mon.types[0] ?? "Normal").toLowerCase()})`);

  // Another form keeps the buttons over the picture and the slim bar as they are.
  const chrome = band.querySelector(".band-chrome");
  if (!formeOnly || !chrome.firstElementChild) {
    chrome.innerHTML = bandHTML(mon);
    stickyNav(mon);
  }
  content.innerHTML = whoHTML(mon, list, formIndex) + statsHTML(mon) + powersHTML(mon) + notesHTML(mon) + evoHTML(mon);
  fitName(content.querySelector("h1"));
  markIndex(sid);

  const shinyBtn = band.querySelector(".pill--shiny");
  shinyBtn.setAttribute("aria-pressed", String(state.shiny));
  shinyBtn.onclick = async () => {
    state.shiny = !state.shiny;
    saveShiny(state.shiny);
    shinyBtn.setAttribute("aria-pressed", String(state.shiny));
    if (await place(mon) && state.shiny) {
      const slide = activeSlide();
      slide && artOf(slide).animate([{ filter: "brightness(1)" }, { filter: "brightness(1.9)", offset: 0.25 }, { filter: "brightness(1)" }], still() ? 0 : 700);
      sparkle(slide);
    }
  };
  content.querySelectorAll("[data-form]").forEach((b) =>
    b.addEventListener("click", () => render(sid, Number(b.dataset.form))));

  if (scroll) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  // Same forme family or same photo: keep the background still and just fade
  // the Pokémon (and name). A new photo cross-fades in with its slide.
  if (await place(mon, formeOnly)) {
    // Have the neighbours ready for the next turn of the page.
    const at = order.indexOf(sid);
    for (const next of [order[at + 1], order[at - 1]]) {
      const p = next && forms.get(next)[0];
      if (!p) continue;
      heroArt(p.id);
      if (photoFor(p.id)) load(photoFor(p.id));
    }
  }
}

// The Pokémon hops when it is pointed at or tapped, and the picture has a
// little depth: the habitat and the Pokémon slide apart as the pointer moves.
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let hopped = 0;
function hop(img) {
  if (still() || performance.now() - hopped < 900) return;
  hopped = performance.now();
  img.animate([
    { transform: "none" },
    { transform: "scale(1.03, 0.96)", offset: 0.18 },
    { transform: "translateY(-4.5%) scale(0.985, 1.025)", offset: 0.48, easing: "ease-in" },
    { transform: "scale(1.025, 0.97)", offset: 0.8 },
    { transform: "none" },
  ], { duration: 560, easing: "ease-out" });
}
for (const type of ["pointerover", "pointerdown"])
  band.addEventListener(type, (e) => e.target.classList.contains("hero-mon") && hop(e.target));
band.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || still()) return;
  const b = band.getBoundingClientRect();
  band.style.setProperty("--px", ((e.clientX - b.left) / b.width - 0.5).toFixed(3));
  band.style.setProperty("--py", ((e.clientY - b.top) / b.height - 0.5).toFixed(3));
});
band.addEventListener("pointerleave", () => { band.style.removeProperty("--px"); band.style.removeProperty("--py"); });

// Changing forme keeps the same slide: the art (and the photo, if this forme
// lives somewhere else) change on the spot -- no cross-fade, no blur-zoom.
function samePhoto(mon) {
  const el = band.querySelector(".hero-slide.is-active .hero-photo");
  if (!el) return false;
  const photo = photoFor(mon.id);
  return el.style.getPropertyValue("--hero-photo") === (photo ? `url("${abs(photo)}")` : "none")
    || (!photo && !el.style.getPropertyValue("--hero-photo"));
}

/* The background stays. Another form (or shiny) melts straight into place; another
   species living here leaves first, since its name has already changed. */
async function swapInPlace(slide, mon, mine, melt) {
  slide.classList.toggle("is-swapping", !melt);
  const [src] = await Promise.all([heroArt(mon.id), melt ? null : new Promise((ok) => setTimeout(ok, 170))]);
  if (mine !== job) return;
  slide.dataset.mon = mon.id;
  if (!melt) {
    setArt(slide, src);
    requestAnimationFrame(() => mine === job && slide.classList.remove("is-swapping"));
    return;
  }
  slide.querySelectorAll(".hero-mon.is-old").forEach((i) => i.remove());
  const old = artOf(slide);
  if (old.src === new URL(src, location.href).href) return;
  const next = old.cloneNode();
  old.after(next);
  setArt(slide, src);
  await next.decode?.().catch(() => {});
  old.classList.add("is-old");
  const time = still() ? 0 : 260;
  next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: time, easing: "ease-out" });
  old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: time, fill: "forwards" }).finished.then(() => old.remove(), () => {});
}

// A slim bar that slides down once the big band is scrolled away, so the
// previous / next Pokémon stay one click away while reading the entry.
// Its links keep the reading position (data-stay) instead of jumping up.
const mini = document.createElement("nav");
mini.className = "mini-nav";
mini.setAttribute("aria-label", "Previous and next Pokémon");
document.body.append(mini);
new IntersectionObserver(([e]) => mini.classList.toggle("is-shown", !e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" }).observe(band);
function stickyNav(mon) {
  const i = order.indexOf(mon.speciesId);
  const step = (sid, dir) => {
    if (!sid) return `<span class="mini-step"></span>`;
    const p = forms.get(sid)[0];
    return `<a class="mini-step mini-step--${dir}" href="?pokemon=${sid}" data-go="${sid}" data-stay aria-label="${esc(baseName(p))}">${p.num != null ? `<b>Nº ${pad(p.num)}</b><span class="mini-name"> ${esc(baseName(p))}</span>` : `<span class="mini-name">${esc(baseName(p))}</span>`}</a>`;
  };
  mini.innerHTML = `${step(order[i - 1], "prev")}<a class="mini-now" href="#">${mon.num != null ? `<b>Nº ${pad(mon.num)}</b> ` : ""}<span class="mini-name">${esc(baseName(mon))}</span></a>${step(order[i + 1], "next")}`;
}

// In-page navigation: prev/next, evolution nodes, the A–Z index. From down in
// the entry (the sticky bar, the arrow keys) the page stays where it is.
const go = (sid, scroll = true) => {
  if (!sid || sid === state.id) return;
  history.pushState({ sid }, "", `?pokemon=${sid}`);
  render(sid, 0, { scroll });
};
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-go], #azIndex a");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  const sid = a.dataset.go ?? new URL(a.href).searchParams.get("pokemon");
  if (!sid || !forms.has(sid)) return;
  e.preventDefault();
  go(sid, !a.hasAttribute("data-stay"));
});
window.addEventListener("popstate", () => render(new URLSearchParams(location.search).get("pokemon") ?? order[0]));
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const i = order.indexOf(state.id);
  if (e.key === "ArrowLeft" && order[i - 1]) go(order[i - 1], false);
  if (e.key === "ArrowRight" && order[i + 1]) go(order[i + 1], false);
});

// The A–Z index is built by field.js; mark the current entry once it exists.
const az = document.getElementById("azIndex");
if (az) new MutationObserver(() => markIndex(state.id)).observe(az, { childList: true });

render(new URLSearchParams(location.search).get("pokemon") ?? order[0]);
