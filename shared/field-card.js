// field-card.js — the Pokémon page (<region>/cardPage.html; styles in game.css).
//
//   stage     the Pokémon large in its painted habitat; previous, next and
//             shiny in the picture's corners
//   content   who it is, Base stats, abilities and signature move, field
//             notes, the family, all laid out as one spread
//
// Moving between Pokémon (previous/next, evolutions, the index, arrow keys)
// re-renders in place, and the next habitat washes in over the last (wash.js).

import { loadDex } from "./pokeData.js";
import { paints } from "./tile.js";
import { abilities, moves, region } from "./region.js";
import { setParticles } from "./particles.js";
import { washes } from "./wash.js";
import { goHome } from "./leave.js";

const SHARED = "../shared/";
const pad = (n) => String(n).padStart(3, "0");
// url()s inside CSS variables resolve against the stylesheet that uses them
// (shared/), not this page -- so hand them absolute URLs.

const baseName = (p) => p.name.split("-")[0];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const art = (id, shiny = false) => `data/pokemonArt/${id}${shiny ? "_shiny" : ""}.webp`;
// The sharper copy, for the Pokémon on the stage.
const phone = matchMedia("(max-width: 700px)").matches;   // the lighter copy is sharp enough there
const bigArt = (id, shiny) => phone ? art(id, shiny) : art(id, shiny).replace("pokemonArt/", "pokemonArt/full/");

// ---------------------------------------------------------------- data

const [{ pokedex, megadex, canondex }, index] = await Promise.all([
  loadDex(),
  window.emshScenes ?? {},   // asked for in the page's head, with this Pokémon's own pictures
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
const typeColors = (p) => Object.entries(paints(p.types?.[0] ?? "Normal", p.types?.[1] ?? p.types?.[0] ?? "Normal")).map(([k, v]) => `${k}: ${v}`).join("; ");
const typeChip = (t) => `<span class="type cut" style="--c: ${typeVar(t)}"><img src="${SHARED}typeIcons/${t}.png" alt="" class="type-icon">${t}</span>`;

// ---------------------------------------------------------------- page parts

/** What lies over the habitat: previous and next in its top corners, shiny, and its forms under the Pokémon. */
function bandHTML(mon, list, formIndex) {
  const formTabs = list.length > 1
    ? `<div class="form-tabs" role="tablist" aria-label="Forms"><span class="plate cut" aria-hidden="true"></span><i class="tab-mark" aria-hidden="true"></i>${list.map((f, k) =>
        `<button role="tab" aria-selected="${k === formIndex}" data-form="${k}">${esc(f.forme || f.name.split("-")[1] || "Base")}</button>`).join("")}</div>`
    : "";
  const i = order.indexOf(mon.speciesId);
  const step = (sid, dir) => {
    if (!sid) return "";
    const p = forms.get(sid)[0], n = p.num != null ? pad(p.num) : `<span class="pill-name">${baseName(p).split(" ").map(esc).join("<br>")}</span>`;   // Megas and Xenos have no number: their name, on two lines, as the pill never changes size
    return `<a class="pill cut pill--${dir}" href="?pokemon=${sid}" data-go="${sid}" aria-label="${dir === "prev" ? "Previous" : "Next"}: ${esc(baseName(p))}">${n}</a>${p.num != null ? `<span class="pill-tip pill-tip--${dir} cut" aria-hidden="true">${esc(baseName(p))}</span>` : ""}`;
  };
  return `${step(order[i - 1], "prev")}${step(order[i + 1], "next")}
    <button class="pill cut pill--shiny" type="button" aria-pressed="false"><span class="star" aria-hidden="true"></span>Shiny</button>
    ${formTabs}`;
}

/** Number, name, kind, types; height and weight, each in its own fixed place. */
function whoHTML(mon) {
  const fact = (label, v) => `<div><dt>${label}</dt><dd>${v}</dd></div>`;
  return `
    <section class="who">
      <div class="who-top"><p class="num">${mon.num != null ? `Nº ${pad(mon.num)}` : "&nbsp;"}</p>${mon.heightm != null || mon.weightkg != null ? `<dl class="size">${fact("Height", mon.heightm != null ? `${mon.heightm} m` : "–")}${fact("Weight", mon.weightkg != null ? `${mon.weightkg} kg` : "–")}</dl>` : ""}</div>
      <h1><span>${esc(baseName(mon))}</span></h1>
      <p class="kind">${mon.kind ? `The ${esc(mon.kind)} Pokémon` : "&nbsp;"}</p>
      <div class="who-row">${mon.types.map(typeChip).join("")}</div>
    </section>`;
}

function notesHTML(mon) {
  const d = mon.description?.length ? mon.description : ["No entry yet."];
  return `
    <section class="notes"><span class="plate cut" aria-hidden="true"></span>
      <h2>Field notes</h2>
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
      ${mv ? `<div class="move" style="--c: ${typeVar(mv.type ?? "Normal")}"><span class="plate cut" aria-hidden="true"></span><div class="move-head"><h2>Signature move</h2>
        ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}</div>
        <h3>${esc(mon.signatureMove)}<span class="move-icons">${mv.type ? icon(`typeIcons/${mv.type}.png`, mv.type) : ""}${mv.category ? icon(`moveIcons/${mv.category}.png`, mv.category) : ""}</span></h3>
        <p>${esc(mv.description || "")}</p></div>` : ""}
    </section>`;
}

// The games' shiny moment: one coloring turns into the other while the Pokémon
// brightens, a band of light crosses it, and stars pop at random spots over it.
// All of it but the stars is mixed on a single canvas that stands in for the picture:
// two pictures laid over each other would show double wherever the art is see-through.
const mixing = new Map();
/** The art as big as it is shown, and, when asked, brighter: screened over itself, so pale
    colors keep their tint, and every see-through spot stays as see-through as it was. */
function sized(art, box, bright = false) {
  const { naturalWidth: w, naturalHeight: h } = art;
  const k = Math.min(1, Math.min(box.clientWidth / w, box.clientHeight / h) * (devicePixelRatio || 1));
  const W = Math.round(w * k), H = Math.round(h * k), key = `${art.src} ${W} ${bright}`;
  let cv = mixing.get(key);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { colorSpace: "display-p3" });
  g.imageSmoothingQuality = "high";
  if (bright) {
    const t = document.createElement("canvas");
    t.width = W; t.height = H;
    const tg = t.getContext("2d", { colorSpace: "display-p3", willReadFrequently: true });
    tg.drawImage(sized(art, box), 0, 0);
    const px = tg.getImageData(0, 0, W, H), d = px.data;
    const up = Uint8ClampedArray.from({ length: 256 }, (_, v) => v + 0.8 * v * (1 - v / 255));
    for (let i = 0; i < d.length; i += 4) { d[i] = up[d[i]]; d[i + 1] = up[d[i + 1]]; d[i + 2] = up[d[i + 2]]; }
    g.putImageData(px, 0, 0);
  } else g.drawImage(art, 0, 0, W, H);
  mixing.set(key, cv);
  if (mixing.size > 6) mixing.delete(mixing.keys().next().value);
  return cv;
}
let mix = null;
function endMix() {
  if (!mix) return;
  cancelAnimationFrame(mix.raf);
  mix.cv.remove();
  mix = null;
}
const ease = (x) => x * x * (3 - 2 * x);
/** Turns the Pokémon on the stage into its other coloring. Pressed again on the way, it
    simply turns around from where it is. `done` gets the picture it ends on. */
function recolor(id, plain, shiny, on, done) {
  if (mix?.id !== id) {
    endMix();
    const mark = topMon(), cv = document.createElement("canvas");
    const a = sized(plain, mark), b = sized(shiny, mark);
    cv.width = b.width; cv.height = b.height;
    cv.className = "hero-mix";
    mix = { id, cv, g: cv.getContext("2d", { colorSpace: "display-p3" }), a, b, light: null, pics: [plain, shiny],
      at: on ? 0 : 1, glow: 0, hold: 0, sheen: 1, last: 0, box: mark };
    draw();
    mark.after(cv);
    mark.style.visibility = "hidden";
    mix.raf = requestAnimationFrame(tick);
  }
  mix.on = on;
  mix.done = done;
  if (on) {
    mix.light ??= sized(shiny, mix.box, true);
    mix.hold = 400;
    if (mix.sheen >= 1) mix.sheen = -0.35;   // it waits a moment, then crosses
    stars();
  } else mix.hold = 0;
}
function tick(now) {
  const m = mix, dt = m.last ? Math.min(50, now - m.last) : 16;
  m.last = now;
  m.at = Math.max(0, Math.min(1, m.at + (m.on ? dt : -dt) / 280));
  m.hold -= dt;
  m.glow = Math.max(0, Math.min(1, m.glow + (m.hold > 0 ? dt / 225 : -dt / 495)));
  m.sheen = Math.min(1, m.sheen + dt / 850);
  if (m.at === (m.on ? 1 : 0) && !m.glow && m.sheen === 1) return m.done(m.pics[m.on ? 1 : 0]);
  draw();
  m.raf = requestAnimationFrame(tick);
}
function draw() {
  const { g, cv, a, b, light, at, glow, sheen } = mix, k = ease(at), l = light ? k * ease(glow) : 0;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = "lighter";   // the shares add up to exactly one picture
  for (const [pic, share] of [[a, 1 - k], [b, k - l], [light, l]])
    if (share > 0) { g.globalAlpha = share; g.drawImage(pic, 0, 0, cv.width, cv.height); }
  g.globalAlpha = 1;
  if (sheen <= 0 || sheen >= 1) return;
  const w = cv.width, h = cv.height, x = w * (-0.6 + 2.2 * ease(sheen)), r = 0.3 * w;
  const band = g.createLinearGradient(x - 0.927 * r, h / 2 - 0.375 * r, x + 0.927 * r, h / 2 + 0.375 * r);
  for (const [t, c] of [[0, "255, 246, 205, 0"], [0.22, "255, 246, 205, .55"], [0.44, "255, 255, 255, 1"], [0.56, "255, 255, 255, 1"], [0.78, "255, 246, 205, .55"], [1, "255, 246, 205, 0"]])
    band.addColorStop(t, `rgba(${c})`);
  g.globalCompositeOperation = "source-atop";   // only on the Pokémon
  g.fillStyle = band;
  g.fillRect(0, 0, w, h);
}
function stars() {
  const pose = band.querySelector(".hero-pose"), art = mix.box;
  if (pose.querySelector(".shiny-star")) return;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  for (let i = 0; i < 9; i++) {
    const star = document.createElement("span");
    star.className = "shiny-star";
    // Inside the art's box, away from its edges where it is mostly empty.
    star.style.cssText = `left:${art.offsetLeft + art.clientWidth * rand(0.15, 0.85)}px;top:${art.offsetTop + art.clientHeight * rand(0.15, 0.85)}px;animation-delay:${Math.round(rand(0, 450))}ms;scale:${rand(0.45, 1.1).toFixed(2)}`;
    star.addEventListener("animationend", () => star.remove());
    pose.append(star);
  }
}

function statsHTML(mon) {
  const rows = [["hp", "HP"], ["atk", "Attack"], ["def", "Defense"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]];
  const bst = rows.reduce((t, [k]) => t + (mon.baseStats[k] ?? 0), 0);
  return `
    <section class="stats panel"><span class="stats-bg cut" aria-hidden="true"><i class="cut"></i></span>
      <div class="stats-head"><h2>Stats</h2><p class="stats-total" aria-label="Total ${bst}">${bst}</p></div>
      ${rows.map(([k, label]) => {
        const v = mon.baseStats[k] ?? 0, wide = Math.min(100, (v / 180) * 100);
        return `<div class="stat"><span>${label}</span><span class="stat-track"><span class="stat-fill" style="--v: ${wide}%; background: var(--${k})"></span></span><b>${v}</b></div>`;
      }).join("")}
    </section>`;
}

function nodeHTML(p, current, viewing = null) {
  const isCurrent = p.id === current || p.speciesId === current;
  // On the current node, show the forme you're looking at (e.g. Yakoyza-Ink).
  const shown = isCurrent && viewing ? viewing : p;
  const inner = `
    <span class="fam-art"><span class="disc"></span><img src="${art(shown.id).replace("pokemonArt/", "pokemonArt/small/")}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>
    <span class="fam-name">${esc(baseName(p))}</span>`;
  const cls = `fam-node${isCurrent ? " is-current" : ""}${p.isExternal ? " is-canon" : ""}`;
  return p.isExternal || isCurrent
    ? `<span class="${cls}" style="${typeColors(shown)}"${isCurrent ? ' aria-current="page"' : ""}>${inner}</span>`
    : `<a class="${cls}" style="${typeColors(shown)}" href="?pokemon=${p.speciesId}" data-go="${p.speciesId}">${inner}</a>`;
}

/** One Pokémon that grows into several formes, each in its own way (Nokoi's four inks):
    what the ways share is on the trunk, what sets each apart on its branch. */
function splitHTML(p, list, current, viewing) {
  const ways = list.map((f) => f.evoMethod.split(" "));
  let same = 0;
  while (ways.every((w) => w.length > same + 1 && w[same] === ways[0][same])) same++;
  const label = (words) => `<span class="fam-method cut">${esc(words.join(" ")).replace(/ (?=\d)/g, "\u00a0")}</span>`;
  return `<div class="fam-split">${nodeHTML(p, current, viewing)}
    <span class="fam-trunk">${same ? label(ways[0].slice(0, same)) : ""}</span>
    <div class="fam-fork">${list.map((f, i) => `<div class="fam-way">${label(ways[i].slice(same))}${formeNode(f, viewing)}</div>`).join("")}</div></div>`;
}
function formeNode(f, viewing) {
  const here = viewing?.id === f.id;
  const inner = `
    <span class="fam-art"><span class="disc"></span><img src="${art(f.id).replace("pokemonArt/", "pokemonArt/small/")}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>
    <span class="fam-name">${esc(f.name).replace("-", "-<wbr>")}</span>`;
  return here
    ? `<span class="fam-node is-current" style="${typeColors(f)}" aria-current="page">${inner}</span>`
    : `<a class="fam-node" style="${typeColors(f)}" href="?pokemon=${f.id}" data-go="${f.id}">${inner}</a>`;
}

function familyHTML(p, current, viewing) {
  const kids = children(p);
  if (!kids.length) return `<div class="fam-branch">${nodeHTML(p, current, viewing)}</div>`;
  const formes = kids.length === 1 ? (forms.get(kids[0].id) ?? []).filter((f) => f.evoMethod) : [];
  if (formes.length > 1) return splitHTML(p, formes, current, viewing);
  return `<div class="fam-branch">${nodeHTML(p, current, viewing)}
    <div class="fam-kids">${kids.map((k) => `
      <div class="fam-step"><span class="fam-arrow${(k.evoMethod ?? "").length > 20 ? " is-long" : ""}">${k.evoMethod ? `<span class="fam-method cut">${esc(k.evoMethod).replace(/ (?=\d)/g, "\u00a0")}</span>` : ""}</span>${familyHTML(k, current, viewing)}</div>`).join("")}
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
  return `<section class="family"><h2 class="visually-hidden">Evolution</h2>
    <div class="fam-tree">${familyHTML(top, mon.speciesId, mon)}${solo ? '<p class="fam-note">Does not evolve.</p>' : ""}</div></section>`;
}

// ---------------------------------------------------------------- render

const band = document.querySelector(".band");
const content = document.getElementById("cardContent");
/* Pictures wait here loaded *and* decoded, so one can go on the stage without a
   blank moment while the phone unpacks it. The last few are kept. */
const shelf = new Map();
function picture(src, hurry = "auto") {
  let p = shelf.get(src);
  if (!p) {
    const img = new Image();
    img.alt = "";
    img.fetchPriority = hurry;
    img.decoding = "sync";   // drawn in the same frame it is put on the page, never a frame late
    img.src = src;
    p = img.decode().then(() => img, () => (shelf.delete(src), null));
  }
  shelf.delete(src);
  shelf.set(src, p);
  if (shelf.size > 11) shelf.delete(shelf.keys().next().value);
  return p;
}

/* Turns `el`'s contents into `html`, touching only what differs: everything that
   stays the same (icons, the family tree, buttons) is not drawn again. */
function patch(el, html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  sync(el, t.content);
}
function sync(a, b) {
  const old = [...a.childNodes], fresh = [...b.childNodes];
  old.slice(fresh.length).forEach((n) => n.remove());
  fresh.forEach((next, i) => {
    const now = old[i];
    if (!now) return a.append(next);
    if (now.nodeName !== next.nodeName || (now.nodeName === "IMG" && now.getAttribute("src") !== next.getAttribute("src"))) return now.replaceWith(next);
    if (now.nodeType !== 1) { if (now.data !== next.data) now.data = next.data; return; }
    // The form pill keeps its place, so it slides on from where it is (markTab()).
    for (const { name } of [...now.attributes]) if (!next.hasAttribute(name) && !now.classList.contains("tab-mark")) now.removeAttribute(name);
    for (const { name, value } of next.attributes) if (now.getAttribute(name) !== value) now.setAttribute(name, value);
    sync(now, next);
  });
}

/** Lays the pill under the chosen form. Within one Pokémon it slides there; a different
    Pokémon starts with it already in place. */
let tabsOf = null;
function markTab(sid) {
  const tabs = band.querySelector(".form-tabs"), on = tabs?.querySelector('[aria-selected="true"]');
  if (on) {
    const mark = tabs.querySelector(".tab-mark");
    mark.classList.toggle("is-still", tabsOf !== sid);
    mark.style.width = `${on.offsetWidth}px`;
    mark.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  tabsOf = on ? sid : null;
}
new ResizeObserver(() => { const sid = tabsOf; tabsOf = null; markTab(sid); }).observe(document.documentElement);
document.fonts.ready.then(() => { const sid = tabsOf; tabsOf = null; markTab(sid); });

// Shiny stays on (or off) across Pokémon and visits.
const SHINY_KEY = "emsh:shiny";
const readShiny = () => { try { return localStorage.getItem(SHINY_KEY) === "1"; } catch { return false; } };
const saveShiny = (on) => { try { localStorage.setItem(SHINY_KEY, on ? "1" : "0"); } catch {} };
/** The art to show: shiny when it's on and this Pokémon has shiny art, else normal.
    `file` picks the copy: `art` (light, quick to draw) or `bigArt` (sharp). */
const heroArt = async (id, file, hurry) => (state.shiny && await picture(file(id, true), hurry)) || picture(file(id), hurry);

let state = { id: null, form: 0, shiny: readShiny() };

function markIndex(sid) {
  document.querySelectorAll("#azIndex a").forEach((a) => {
    const on = new URL(a.href).searchParams.get("pokemon") === sid;
    a.toggleAttribute("aria-current", on);
    if (on) a.setAttribute("aria-current", "page");
  });
}

// The big name: start from the size CSS gives it, then shrink until the real
// rendered width fits its column (letter widths vary too much to guess). Only
// the letters shrink: the line keeps its height, so nothing below it moves.
function fitName(el) {
  const name = el?.firstElementChild;
  if (!name) return;
  const fit = () => {
    name.style.fontSize = "";
    const room = el.clientWidth;
    let size = parseFloat(getComputedStyle(name).fontSize);
    for (let i = 0; i < 12 && name.offsetWidth > room && size > 24; i++) {
      size *= Math.max(0.6, (room / name.offsetWidth) * 0.995);
      name.style.fontSize = `${size}px`;
    }
  };
  fit();
  document.fonts?.ready.then(() => name.isConnected && fit());   // re-check once the font has loaded
}
addEventListener("resize", () => fitName(content.querySelector("h1")));

/* Pages can be turned faster than pictures load. Every change to the stage is a
   numbered job, and a job that is no longer the newest stops where it is, so a
   late picture never lands on another Pokémon's page. */
const paint = washes(band.querySelector(".hero-stage"));
let job = 0, lastTurn = 0, late = 0, airing = 0, sharpening = 0;
const activeSlide = () => band.querySelector(".hero-slide.is-active");
const topMon = () => [...band.querySelectorAll(".hero-mon")].at(-1);
/** The front of the stage: the soft light, the shadow on the ground, and the Pokémon. */
function frontOf(stage) {
  if (!stage.querySelector(".hero-front"))
    stage.insertAdjacentHTML("beforeend", `<div class="hero-front is-waiting"><i class="halo"></i><i class="ground"></i><div class="hero-figure"><div class="hero-pose"></div></div></div>`);
  return stage.querySelector(".hero-front");
}

/** The next Pokémon steps up: it takes the last one's place at once, already
    half there, so the two are never seen together and the stage is never empty. */
const stepUp = (pose) => {
  pose.getAnimations().forEach((a) => a.cancel());
  pose.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
  pose.animate([{ scale: 0.94 }, { scale: 1 }], { duration: 420, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
};
/** Puts `img` in the place of whatever Pokémon is on the stage, within one drawn frame. */
function stand(img) {
  const pose = band.querySelector(".hero-pose");
  endMix();
  img.className = "hero-mon";
  img.style.visibility = "";
  pose.querySelectorAll(".hero-mon").forEach((m) => m !== img && m.remove());
  if (!img.isConnected) pose.prepend(img);
  return pose;
}
/** Trades the light copy for the sharp one, once the Pokémon stands still. */
function sharpen(mon, soon) {
  clearTimeout(sharpening);
  const mine = job, mark = topMon();
  if (mark?.src.includes("/full/")) return;
  if (soon) heroArt(mon.id, bigArt);   // on its way meanwhile
  sharpening = setTimeout(async () => {
    const big = await heroArt(mon.id, bigArt);
    if (big && big !== mark && mine === job && mark.isConnected && !mix) stand(big);
  }, 460);
}
/** The Shiny button. */
async function turnShiny(mon) {
  // Not on the stage yet: it comes up in the right colors by itself.
  if (band.querySelector(".hero-front")?.dataset.id !== mon.id) return place(mon);
  const mine = ++job, on = state.shiny;
  clearTimeout(sharpening);
  const both = (file) => Promise.all([picture(file(mon.id)), picture(file(mon.id, true))]);
  const [plain, shiny] = mix?.id === mon.id ? mix.pics : await Promise.race([both(bigArt), both(art)]);
  if (mine !== job || !plain || !shiny) return;
  if (still()) return void stand(on ? shiny : plain);
  recolor(mon.id, plain, shiny, on, (pic) => { stand(pic); sharpen(mon); });
}

/** Puts a Pokémon on the stage. The last one stays until the next is ready to be
    drawn, so the stage is never empty. The next habitat washes in over the last
    and the Pokémon steps up, however fast the pages are turned.
    The light copy of the art stands in whenever the sharp one isn't ready yet. */
async function place(mon) {
  const mine = ++job;
  // Turned quickly, the light copy of the art will do; the animations stay the same.
  const quick = performance.now() - lastTurn < 500;
  lastTurn = performance.now();
  // On a slow connection the last Pokémon does not linger under a new name.
  clearTimeout(late);
  const front = frontOf(band.querySelector(".hero-stage"));
  if (front.dataset.species !== mon.speciesId)
    late = setTimeout(() => front.classList.add("is-waiting"), 900);
  const photo = photoFor(mon.id);
  const light = heroArt(mon.id, art, "high");
  // The sharp copy is about twice the size and would only hold it up, unless it is here already.
  const sharp = quick || !shelf.has(bigArt(mon.id, state.shiny)) ? null : heroArt(mon.id, bigArt).then((p) => p ?? light);
  const [pic, view] = await Promise.all([sharp ? Promise.race([sharp, light]) : light, photo && picture(photo, "high")]);
  if (mine !== job) return false;
  clearTimeout(late);

  // The habitat washes in; the light and air that belong to it fade across.
  if (activeSlide()?.dataset.photo !== String(photo)) {
    const stage = front.parentElement, old = [...stage.querySelectorAll(".hero-slide")];
    const slide = document.createElement("div");
    slide.className = "hero-slide is-active";
    slide.dataset.photo = photo;
    slide.innerHTML = `<div class="hero-photo"></div>`;
    slide.firstChild.style.translate = drifted(-16, -10);
    if (paint) paint.show(view, still() ? 0 : 1200);
    else if (view) slide.firstChild.append(view);
    front.before(slide);
    setParticles(slide, habitatOf(mon.id), "light");
    if (!still()) slide.animate([{ opacity: 0 }, { opacity: 1 }], { duration: paint ? 900 : 480, easing: "ease-out" });
    old.forEach((o) => {
      if (!o.classList.contains("is-active")) return o.remove();   // two at most, however fast the pages turn
      o.classList.remove("is-active");
      const gone = () => o.remove();
      o.animate([{ opacity: getComputedStyle(o).opacity }, { opacity: paint ? 0 : 1 }], { duration: still() ? 0 : 480, easing: "ease-out" }).finished.then(gone, gone);
    });
    // The specks drift in once the pages stop turning.
    clearTimeout(airing);
    airing = setTimeout(() => slide.isConnected && setParticles(slide, habitatOf(mon.id), "specks"), 380);
  }

  // The Pokémon, in front. The light behind it and its shadow belong to the stage and never move.
  front.classList.remove("is-waiting");
  const pose = stand(pic ?? new Image());
  pose.querySelectorAll(".shiny-star").forEach((star) => star.remove());
  if (!still()) stepUp(pose);
  front.dataset.species = mon.speciesId;
  front.dataset.id = mon.id;
  sharpen(mon, !quick);
  return true;
}

let cameFrom = -1;
async function render(sid, formIndex = 0, { scroll = false } = {}) {
  // Accept a forme's own id too (e.g. ?pokemon=sedimentalbloom).
  if (!forms.has(sid) && byId[sid]) {
    const id = sid;
    sid = byId[id].speciesId;
    formIndex = Math.max(0, forms.get(sid)?.findIndex((f) => f.id === id) ?? 0);
  }
  const list = forms.get(sid) ?? forms.get(order[0]);
  sid = list[0].speciesId;
  formIndex = Math.min(formIndex, list.length - 1);
  const mon = list[formIndex];
  state = { ...state, id: sid, form: formIndex };

  document.title = `${mon.num != null ? `Nº ${pad(mon.num)} · ` : ""}${baseName(mon)} — ${region.title ?? `${region.name} Pokédex`}`;
  document.documentElement.style.setProperty("--t1", `var(--type-${(mon.types[0] ?? "Normal").toLowerCase()})`);

  patch(band.querySelector(".band-chrome"), bandHTML(mon, list, formIndex));
  markTab(mon.speciesId);
  stickyNav(mon);
  patch(content, whoHTML(mon) + statsHTML(mon) + powersHTML(mon) + notesHTML(mon) + evoHTML(mon));
  fitName(content.querySelector("h1"));
  markIndex(sid);

  const shinyBtn = band.querySelector(".pill--shiny");
  shinyBtn.setAttribute("aria-pressed", String(state.shiny));
  shinyBtn.onclick = () => {
    state.shiny = !state.shiny;
    saveShiny(state.shiny);
    shinyBtn.setAttribute("aria-pressed", String(state.shiny));
    turnShiny(mon);
  };
  band.querySelectorAll("[data-form]").forEach((b) =>
    (b.onclick = () => render(sid, Number(b.dataset.form))));

  if (scroll) window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  if (await place(mon)) {
    // The other coloring, ready for the Shiny button.
    const turn = job;
    setTimeout(() => turn === job && [art, bigArt].forEach((file) => picture(file(mon.id, !state.shiny), "low")), 400);
    // And its light, so the button answers at once.
    setTimeout(async () => {
      const shiny = await picture(bigArt(mon.id, true));
      if (shiny && turn === job && !still()) (window.requestIdleCallback ?? setTimeout)(() => turn === job && topMon()?.clientWidth && sized(shiny, topMon(), true));
    }, 1300);
    // Have the next pages ready, further ahead in the direction of travel.
    const at = order.indexOf(sid), way = at < cameFrom ? -1 : 1;
    cameFrom = at;
    for (const n of [way, way * 2, -way]) {
      const p = forms.get(order[at + n])?.[0];
      if (!p) continue;
      heroArt(p.id, art, "low");
      if (photoFor(p.id)) picture(photoFor(p.id), "low");
    }
    // Once the reader stays, the next page's sharp copy too.
    const next = forms.get(order[at + way])?.[0], here = job;
    if (next) setTimeout(() => here === job && heroArt(next.id, bigArt, "low"), 500);
  }
}

// The picture has a little depth: the habitat and the Pokémon slide apart as the
// pointer moves. They glide after it at one steady pace, rather than starting over with
// every move of the mouse.
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const aim = { x: 0, y: 0 }, drift = { x: 0, y: 0, raf: 0, last: 0 };
const drifted = (x, y) => `${(drift.x * x).toFixed(2)}px ${(drift.y * y).toFixed(2)}px`;
function glide(now) {
  const near = 1 - Math.exp(-(drift.last ? Math.min(50, now - drift.last) : 16) / 130);
  drift.last = now;
  drift.x += (aim.x - drift.x) * near;
  drift.y += (aim.y - drift.y) * near;
  const there = Math.abs(aim.x - drift.x) + Math.abs(aim.y - drift.y) < 0.004;
  if (there) Object.assign(drift, aim);
  band.querySelectorAll(".hero-wash, .hero-photo").forEach((el) => { el.style.translate = drifted(-16, -10); });
  const figure = band.querySelector(".hero-figure");
  if (figure) figure.style.translate = drifted(14, 6);
  drift.raf = there ? 0 : requestAnimationFrame(glide);
}
function lean(x, y) {
  Object.assign(aim, { x, y });
  if (!drift.raf) { drift.last = 0; drift.raf = requestAnimationFrame(glide); }
}
band.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || still()) return;
  const b = band.getBoundingClientRect();
  lean((e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5);
});
band.addEventListener("pointerleave", () => lean(0, 0));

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
  patch(mini, `${step(order[i - 1], "prev")}<a class="mini-now" href="#">${mon.num != null ? `<b>Nº ${pad(mon.num)}</b> ` : ""}<span class="mini-name">${esc(baseName(mon))}</span></a>${step(order[i + 1], "next")}`);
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
  if (!sid || !(forms.has(sid) || forms.has(byId[sid]?.speciesId))) return;
  e.preventDefault();
  // Another form of the Pokémon on the page: the same as pressing its name on the picture.
  if (byId[sid].speciesId === state.id) return void render(sid);
  go(sid, !a.hasAttribute("data-stay"));
});
window.addEventListener("popstate", (e) => {
  if (!band.isConnected) return;   // this page has turned into the home page (leave.js)
  if (e.state?.emsh === "home") return void goHome(location.href, true);
  render(new URLSearchParams(location.search).get("pokemon") ?? order[0]);
});
document.addEventListener("keydown", (e) => {
  if (!band.isConnected) return;
  if (e.target.closest("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const i = order.indexOf(state.id);
  if (e.key === "ArrowLeft" && order[i - 1]) go(order[i - 1], false);
  if (e.key === "ArrowRight" && order[i + 1]) go(order[i + 1], false);
});

// The A–Z index is built by field.js; mark the current entry once it exists.
const az = document.getElementById("azIndex");
if (az) new MutationObserver(() => markIndex(state.id)).observe(az, { childList: true });

render(new URLSearchParams(location.search).get("pokemon") ?? order[0]);
