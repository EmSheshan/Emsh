// field-card.js — the field-guide Pokémon page (<region>/cardPage.html;
// styles in field-card.css on top of field.css).
//
// Layout, after the reference field guide:
//   band    the Pokémon in its own habitat photo, its name in the display
//           serif, kind beside it; prev / next and back-to-dex in the nav
//   paper   the A–Z index (built by field.js) beside: About, Field notes laid
//           along a moss line, Base stats, Evolution
//
// Moving between Pokémon (prev/next, evolution, index, arrow keys) re-renders
// in place and cross-fades the band, like the homepage hero.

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

// Background for a Pokémon: crisp hero photo of its environment, or the blurred
// backdrop when its environment has no photo yet.
const photoFor = (id) => {
  const file = index[id];
  if (!file) return null;
  return file.startsWith("painted-") ? `data/backdrops/${file}` : `data/scenes/hero-${file}`;
};
const habitatOf = (id) => index[id]?.replace(/\.jpg$/, "");
const tileFor = (id) => {
  const file = index[id];
  if (!file) return null;
  return file.startsWith("painted-") ? `data/backdrops/${file}` : `data/scenes/${file}`;
};

const typeIcon = (t) => `<img src="${SHARED}typeIcons/${t}.png" alt="" class="t-icon">`;
const typeChip = (t) => `<span class="t-chip" style="--t: var(--type-${t.toLowerCase()})">${typeIcon(t)}${t}</span>`;

// ---------------------------------------------------------------- page parts

function bandHTML(mon, list, formIndex) {
  const i = order.indexOf(mon.speciesId);
  const navTo = (sid, dir) => {
    if (!sid) return `<span class="band-step band-step--${dir} is-empty"></span>`;
    const p = forms.get(sid)[0];
    return `<a class="band-step band-step--${dir}" href="?pokemon=${sid}" data-go="${sid}">
      <span class="band-step-label">${p.num != null ? `Nº ${pad(p.num)}<span class="band-step-name">  ${esc(baseName(p))}</span>` : esc(baseName(p))}</span>
      <span class="hero-link-rule" aria-hidden="true"></span></a>`;
  };
  const formTabs = list.length > 1
    ? `<div class="form-tabs" role="tablist" aria-label="Forms"><span class="form-pill" aria-hidden="true"></span>${list.map((f, k) =>
        `<button role="tab" aria-selected="${k === formIndex}" data-form="${k}">${esc(f.forme || f.name.split("-")[1] || "Base")}</button>`).join("")}</div>`
    : "";
  return `
    <nav class="hero-nav band-nav">
      <a class="brand" href="../index.html"><span class="brand-mark" aria-hidden="true"></span>emsh</a>
      <a class="band-back" href="index.html">${esc(region.title ?? `${region.name} Pokédex`)}</a>
      <div class="band-steps">${navTo(order[i - 1], "prev")}${navTo(order[i + 1], "next")}</div>
    </nav>
    <div class="band-title">
      <p class="band-meta">${mon.num != null ? `<span class="band-num">Nº ${pad(mon.num)}</span>` : ""}${mon.types.map(typeChip).join("")}</p>
      ${mon.kind ? `<p class="band-kind">The ${esc(mon.kind)} Pokémon</p>` : ""}
      <h1 class="visually-hidden">${esc(baseName(mon))}</h1>
      ${formTabs}
    </div>
    <div class="band-tools">
      <button class="shiny-toggle" type="button" aria-pressed="false"><span class="shiny-mark" aria-hidden="true"></span>Shiny</button>
      <button class="team-add" type="button" aria-pressed="false"><span class="team-add-mark" aria-hidden="true"></span><span class="team-add-label">Team</span></button>
      <a class="team-count" href="../team.html" aria-label="Open your team">0/6</a>
    </div>`;
}

function aboutHTML(mon) {
  const d = mon.description?.length ? mon.description : ["No entry yet."];
  return `
    <section class="about">
      <h2 class="entry-label">About</h2>
      <div class="about-text">${d.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
    </section>`;
}

function notesHTML(mon) {
  const ab = [["0", ""], ["1", ""], ["H", "Hidden"]]
    .map(([k, note]) => [mon.abilities?.[k], note]).filter(([a]) => a);
  const isOriginal = (a) => {
    const tag = abilities[a]?.tag;
    return tag === region.name.toLowerCase() || tag === "mega";
  };
  const abDesc = (a) => (typeof abilities[a] === "object" ? abilities[a].description : abilities[a]) || "";
  const mv = mon.signatureMove && moves[mon.signatureMove];
  const env = mon.environment;

  const note = (label, body, cls = "") => `<div class="note ${cls}"><h3>${label}</h3>${body}</div>`;
  const facts = [
    note("Type", `<p class="note-chips">${mon.types.map(typeChip).join("")}</p>`),
    mon.heightm != null ? note("Height", `<p class="note-figure">${mon.heightm} m</p>`) : "",
    mon.weightkg != null ? note("Weight", `<p class="note-figure">${mon.weightkg} kg</p>`) : "",
    env ? note("Habitat", `<p class="note-figure note-figure--word">${esc(env)}</p>`) : "",
  ].join("");
  const abilityNotes = ab.map(([a, n]) => note(
      `${isOriginal(a) ? '<span class="orig" title="${esc(region.name)} original"></span>' : ""}${esc(a)}${n ? `<span class="note-tag">${n}</span>` : ""}`,
      `<p>${esc(abDesc(a))}</p>`, isOriginal(a) ? "note--original" : "")).join("");
  const move = mv ? note(
      `Signature move`,
      `<p class="move-name">${esc(mon.signatureMove)} ${mv.type ? typeIcon(mv.type) : ""}${mv.category ? `<img src="${SHARED}moveIcons/${mv.category}.png" alt="${mv.category}" class="t-icon">` : ""}</p>
       <p class="move-stats">${[mv.power ? `Power ${mv.power}` : "", mv.accuracy ? `Accuracy ${mv.accuracy === true ? "—" : mv.accuracy}` : "", mv.pp ? `${mv.pp} PP` : ""].filter(Boolean).join(" · ")}</p>
       <p>${esc(mv.description || "")}</p>`) : "";

  return `
    <section class="notes">
      <h2 class="entry-label">Field notes</h2>
      <div class="note-facts">${facts}</div>
      ${abilityNotes ? `<div class="note-group notes-grid">${abilityNotes}</div>` : ""}
      ${move ? `<div class="note-group">${move}</div>` : ""}
    </section>`;
}

// The games' shiny sparkle: stars pop at random spots over the Pokémon.
function sparkle(slide) {
  const art = slide?.querySelector(".hero-mon:not(.hero-glow)");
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

function statsHTML(mon) {
  const rows = [["hp", "HP"], ["atk", "Attack"], ["def", "Defense"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]];
  const bst = rows.reduce((t, [k]) => t + (mon.baseStats[k] ?? 0), 0);
  return `
    <section class="stats">
      <div class="stats-head"><h2 class="entry-label">Base stats</h2><p class="stats-total"><span>${bst}</span> total</p></div>
      <div class="stats-rows">${rows.map(([k, label]) => {
        const v = mon.baseStats[k] ?? 0;
        return `<div class="stat"><span class="stat-label">${label}</span><span class="stat-num">${v}</span>
          <span class="stat-track"><span class="stat-fill stat-fill--${k}" style="--w: ${Math.min(100, (v / 180) * 100)}%"></span></span></div>`;
      }).join("")}</div>
    </section>`;
}

function nodeHTML(p, current, viewing = null) {
  const isCurrent = p.id === current || p.speciesId === current;
  // On the current node, show the forme you're looking at (e.g. Yakoyza-Ink).
  const shown = isCurrent && viewing ? viewing : p;
  const tile = tileFor(shown.id);
  const inner = `
    <span class="fam-art" ${tile ? `style="--scene: url('${abs(tile)}')"` : ""}><img src="${art(shown.id)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>
    <span class="fam-label">${p.num != null ? `<span class="fam-num">Nº ${pad(p.num)}</span>` : p.isExternal ? `<span class="fam-num">Canon</span>` : ""}
      <span class="fam-name">${esc(baseName(p))}</span></span>`;
  const cls = `fam-node${isCurrent ? " is-current" : ""}${p.isExternal ? " is-canon" : ""}`;
  return p.isExternal || isCurrent
    ? `<span class="${cls}"${isCurrent ? ' aria-current="page"' : ""}>${inner}</span>`
    : `<a class="${cls}" href="?pokemon=${p.speciesId}" data-go="${p.speciesId}">${inner}</a>`;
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
      <div class="fam-step"><span class="fam-arrow">${methodFor(k, viewing) ? `<span class="fam-method">${esc(methodFor(k, viewing))}</span>` : ""}</span>${familyHTML(k, current, viewing)}</div>`).join("")}
    </div></div>`;
}

function evoHTML(mon) {
  // Evolution links are recorded on a species' base forme, so climb from that
  // (an alternate forme like Yakoyza-Ink has no prevo of its own).
  const base = forms.get(mon.speciesId)?.[0] ?? mon;
  const top = root(base);
  if (mon.isMega) {
    if (top.id === mon.id) return "";
    return `<section class="family"><h2 class="entry-label">Base form</h2>
      <div class="fam-tree">${nodeHTML(top, mon.speciesId)}<p class="fam-note">${esc(baseName(mon))} transforms from ${esc(baseName(top))}.</p></div></section>`;
  }
  const solo = !children(top).length;
  const formes = formeMethodsHTML(top, mon);
  return `<section class="family"><h2 class="entry-label">Family</h2>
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
    const room = el.clientWidth * 0.97;    // a little breathing room at the edge
    let size = parseFloat(getComputedStyle(el).fontSize);
    for (let i = 0; i < 12 && el.scrollWidth > room && size > 28; i++) {
      size *= Math.max(0.6, (room / el.scrollWidth) * 0.99);
      el.style.fontSize = `${size}px`;
    }
  };
  fit();
  document.fonts?.ready.then(fit);   // re-check once the serif has loaded
}
addEventListener("resize", () => document.querySelectorAll(".band-word").forEach(fitName));

/** Long names in the family strip (marker included) shrink to their tile instead of wrapping. */
function fitFamNames(root) {
  const fit = () => root.querySelectorAll(".fam-name").forEach((el) => {
    el.style.fontSize = "";
    const room = el.parentElement.clientWidth;
    let size = parseFloat(getComputedStyle(el).fontSize);
    for (let i = 0; i < 8 && el.scrollWidth > room && size > 10; i++) {
      size *= Math.max(0.7, room / el.scrollWidth);
      el.style.fontSize = `${size}px`;
    }
  });
  fit();
  document.fonts?.ready.then(fit);
}

async function showSlide(mon) {
  const stage = band.querySelector(".hero-stage");
  const photo = photoFor(mon.id);
  const [src] = await Promise.all([heroArt(mon.id), photo ? load(photo) : null]);
  const slide = document.createElement("div");
  slide.className = "hero-slide";
  slide.style.setProperty("--len", baseName(mon).length);
  // Photo, then the big name, then the Pokémon standing in front of its name.
  slide.innerHTML = `<div class="hero-photo"></div><p class="band-word" aria-hidden="true">${esc(baseName(mon))}</p><img class="hero-mon" alt="" src="${src}"><img class="hero-mon hero-glow" alt="" src="${src}">`;
  if (photo) slide.querySelector(".hero-photo").style.setProperty("--hero-photo", `url("${abs(photo)}")`);
  slide.querySelectorAll("img").forEach((i) => i.addEventListener("error", (e) => (e.target.style.visibility = "hidden")));
  stage.append(slide);
  setParticles(slide, habitatOf(mon.id));
  fitName(slide.querySelector(".band-word"));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const old = stage.querySelectorAll(".hero-slide.is-active");
    slide.classList.add("is-active");
    old.forEach((o) => { o.classList.remove("is-active"); setTimeout(() => o.remove(), 900); });
  }));
}

/** Puts the form pill behind the selected tab, sliding from `from` if given. */
function placePill(from) {
  const pill = band.querySelector(".form-pill");
  const sel = band.querySelector('.form-tabs [aria-selected="true"]');
  if (!pill || !sel) return;
  const set = (x, w) => { pill.style.setProperty("--x", x); pill.style.setProperty("--w", w); };
  const to = () => set(`${sel.offsetLeft}px`, `${sel.offsetWidth}px`);
  if (from?.x) {
    pill.style.transition = "none";
    set(from.x, from.w);
    pill.getBoundingClientRect();          // commit the old spot before sliding
    pill.style.transition = "";
  }
  to();
  document.fonts?.ready.then(() => { if (!from?.x) { pill.style.transition = "none"; to(); pill.getBoundingClientRect(); pill.style.transition = ""; } });
}

// ---------------------------------------------------------------- team

// The team maker's team (team.html, team.js), kept in localStorage as
// "lacadia.springbun*,andela.fawnna" (* = shiny). Add or take off this
// Pokémon from here; the pill shows the count and opens the team page.
const TEAM_KEY = "emsh-team";
const TEAM_SIZE = 6;
const readTeam = () => (localStorage.getItem(TEAM_KEY) ?? "").split(",").filter(Boolean);

function teamTools(mon) {
  const key = `${document.documentElement.dataset.region}.${mon.id}`;
  const btn = band.querySelector(".team-add");
  const pill = band.querySelector(".team-count");
  const show = () => {
    const team = readTeam();
    const on = team.some((t) => t.replace(/\*$/, "") === key);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? `Take ${baseName(mon)} off your team` : `Add ${baseName(mon)} to your team`);
    btn.querySelector(".team-add-label").textContent = on ? "On team" : "Team";
    pill.textContent = `${team.length}/${TEAM_SIZE}`;
  };
  btn.addEventListener("click", () => {
    let team = readTeam();
    const at = team.findIndex((t) => t.replace(/\*$/, "") === key);
    if (at >= 0) team.splice(at, 1);
    else if (team.length >= TEAM_SIZE) {
      pill.classList.remove("is-full");
      void pill.offsetWidth;                 // restart the shake
      pill.classList.add("is-full");
      return;
    } else team.push(key + (state.shiny ? "*" : ""));
    localStorage.setItem(TEAM_KEY, team.join(","));
    show();
    pill.classList.remove("is-bump");
    void pill.offsetWidth;
    pill.classList.add("is-bump");
  });
  show();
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
  band.style.setProperty("--len", baseName(mon).length);   // sizes the big name
  document.documentElement.style.setProperty("--t1", `var(--type-${(mon.types[0] ?? "Normal").toLowerCase()})`);

  // Where the form pill was, so it can slide from there to the new form.
  const oldPill = formeOnly && band.querySelector(".form-pill");
  const pillFrom = oldPill && { x: oldPill.style.getPropertyValue("--x"), w: oldPill.style.getPropertyValue("--w") };
  band.querySelector(".band-chrome").innerHTML = bandHTML(mon, list, formIndex);
  placePill(pillFrom);
  stickyNav(mon);
  // One compact entry: About + Field notes beside Base stats, Family below.
  content.innerHTML = `<div class="entry">${aboutHTML(mon)}${notesHTML(mon)}${statsHTML(mon)}${evoHTML(mon)}</div>`;
  fitFamNames(content);
  requestAnimationFrame(() => content.classList.add("is-in"));
  markIndex(sid);

  const shinyBtn = band.querySelector(".shiny-toggle");
  shinyBtn.setAttribute("aria-pressed", String(state.shiny));
  shinyBtn.addEventListener("click", async () => {
    state.shiny = !state.shiny;
    saveShiny(state.shiny);
    shinyBtn.setAttribute("aria-pressed", String(state.shiny));
    const src = await heroArt(mon.id);
    // The art and its glow behind it.
    band.querySelectorAll(".hero-slide.is-active .hero-mon").forEach((i) => (i.src = src));
    if (state.shiny) sparkle(band.querySelector(".hero-slide.is-active"));
  });
  band.querySelectorAll("[data-form]").forEach((b) =>
    b.addEventListener("click", () => render(sid, Number(b.dataset.form))));
  teamTools(mon);

  if (scroll) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  // Same forme family or same photo: keep the background still and just fade
  // the Pokémon (and name). A new photo cross-fades in with its slide.
  if ((formeOnly || samePhoto(mon)) && swapInPlace(mon, formeOnly)) return;
  await showSlide(mon);
}

// Changing forme keeps the same slide: the art (and the photo, if this forme
// lives somewhere else) change on the spot -- no cross-fade, no blur-zoom.
function samePhoto(mon) {
  const el = band.querySelector(".hero-slide.is-active .hero-photo");
  if (!el) return false;
  const photo = photoFor(mon.id);
  return el.style.getPropertyValue("--hero-photo") === (photo ? `url("${abs(photo)}")` : "none")
    || (!photo && !el.style.getPropertyValue("--hero-photo"));
}

function swapInPlace(mon, formeOnly = false) {
  const slide = band.querySelector(".hero-slide.is-active");
  if (!slide) return false;
  // A soft fade: the art (and photo, if this forme lives elsewhere) fade out,
  // swap, and fade back in -- no zoom or blur.
  const img = slide.querySelector(".hero-mon");
  const photoEl = slide.querySelector(".hero-photo");
  const photo = photoFor(mon.id);
  const newPhoto = photo ? `url("${abs(photo)}")` : "none";
  const photoChanges = photoEl.style.getPropertyValue("--hero-photo") !== newPhoto;
  const srcReady = heroArt(mon.id);     // starts loading during the fade-out
  slide.classList.add("is-swapping");
  // Same species, other forme: the name doesn't change, so it stays still.
  slide.classList.toggle("is-swapping-forme", formeOnly);
  if (photoChanges) slide.classList.add("is-swapping-photo");
  const word = slide.querySelector(".band-word");
  if (formeOnly) word.textContent = baseName(mon);   // same text; no fade
  setTimeout(async () => {
    const src = await srcReady;
    slide.querySelectorAll(".hero-mon").forEach((i) => (i.src = src));   // the art and its glow
    img.alt = baseName(mon);
    if (photoChanges) {
      photoEl.style.setProperty("--hero-photo", newPhoto);
      setParticles(slide, habitatOf(mon.id));
    }
    word.textContent = baseName(mon);
    slide.style.setProperty("--len", baseName(mon).length);
    fitName(word);
    requestAnimationFrame(() => slide.classList.remove("is-swapping", "is-swapping-photo", "is-swapping-forme"));
  }, 170);
  return true;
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
    return `<a class="mini-step mini-step--${dir}" href="?pokemon=${sid}" data-go="${sid}" data-stay>${p.num != null ? `<b>Nº ${pad(p.num)}</b><span class="mini-name"> ${esc(baseName(p))}</span>` : esc(baseName(p))}</a>`;
  };
  mini.innerHTML = `${step(order[i - 1], "prev")}<a class="mini-now" href="#">${mon.num != null ? `<b>Nº ${pad(mon.num)}</b> ` : ""}${esc(baseName(mon))}</a>${step(order[i + 1], "next")}`;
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
