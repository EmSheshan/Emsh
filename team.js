// team.js — the team maker (team.html, team.css):
//   - pick up to six Pokémon from every region, each optionally shiny
//   - the team lives in the URL (?team=lacadia.springbun*,andela.fawnna), so a
//     link is a saved team; the last team is also kept in localStorage
//   - type coverage: for each attacking type, how many of the team it hits
//     hard or barely
//   - "Save image" draws the team onto a canvas and downloads it as a PNG
// Reads each region's data folder directly, like hub.js.

import { parseCSV, buildDex, groupFamilies } from "./shared/pokeData.js";

const REGIONS = [
  { key: "lacadia", name: "Lacadia" },
  { key: "andela", name: "Andela" },
];
const SIZE = 6;
const STORE = "emsh-team";
const pad = (n) => String(n).padStart(3, "0");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const text = (url) => fetch(url).then((r) => (r.ok ? r.text() : "")).catch(() => "");
const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

// ---------------------------------------------------------------- types

const TYPES = "Normal Fire Water Electric Grass Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy".split(" ");
const list = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split(" ")]));
// What each attacking type is super effective against, resisted by, and can't touch.
const SUPER = list({ Fire: "Grass Ice Bug Steel", Water: "Fire Ground Rock", Electric: "Water Flying", Grass: "Water Ground Rock", Ice: "Grass Ground Flying Dragon", Fighting: "Normal Ice Rock Dark Steel", Poison: "Grass Fairy", Ground: "Fire Electric Poison Rock Steel", Flying: "Grass Fighting Bug", Psychic: "Fighting Poison", Bug: "Grass Psychic Dark", Rock: "Fire Ice Flying Bug", Ghost: "Psychic Ghost", Dragon: "Dragon", Dark: "Psychic Ghost", Steel: "Ice Rock Fairy", Fairy: "Fighting Dragon Dark" });
const WEAK = list({ Normal: "Rock Steel", Fire: "Fire Water Rock Dragon", Water: "Water Grass Dragon", Electric: "Electric Grass Dragon", Grass: "Fire Grass Poison Flying Bug Dragon Steel", Ice: "Fire Water Ice Steel", Fighting: "Poison Flying Psychic Bug Fairy", Poison: "Poison Ground Rock Ghost", Ground: "Grass Bug", Flying: "Electric Rock Steel", Psychic: "Psychic Steel", Bug: "Fire Fighting Poison Flying Ghost Steel Fairy", Rock: "Fighting Ground Steel", Ghost: "Dark", Dragon: "Steel", Dark: "Fighting Dark Fairy", Steel: "Fire Water Electric Steel", Fairy: "Fire Poison Steel" });
const NONE = list({ Normal: "Ghost", Electric: "Ground", Fighting: "Ghost", Poison: "Steel", Ground: "Flying", Psychic: "Dark", Ghost: "Normal", Dragon: "Fairy" });
const hit = (atk, defTypes) => defTypes.reduce((m, d) =>
  m * (NONE[atk]?.includes(d) ? 0 : SUPER[atk]?.includes(d) ? 2 : WEAK[atk]?.includes(d) ? 0.5 : 1), 1);
console.assert(hit("Ground", ["Fire", "Flying"]) === 0 && hit("Ice", ["Grass", "Dragon"]) === 4 && hit("Fire", ["Water"]) === 0.5);

const typeIcon = (t) => `<img src="shared/typeIcons/${t}.png" alt="" class="t-icon">`;
const typeChip = (t) => `<span class="t-chip" style="--t: var(--type-${t.toLowerCase()})">${typeIcon(t)}${t}</span>`;

// ---------------------------------------------------------------- data

const startOf = async (key) => Number((await text(`${key}/data/region.js`)).match(/startNumber:\s*(\d+)/)?.[1] ?? 0);

const mons = new Map();   // "lacadia.springbun" -> mon
await Promise.all(REGIONS.map(async (r) => {
  const [dexCsv, megaCsv, index, start] = await Promise.all([
    text(`${r.key}/data/pokedex.csv`), text(`${r.key}/data/megadex.csv`),
    json(`${r.key}/data/backdrops/index.json`), startOf(r.key),
  ]);
  const all = { ...buildDex(parseCSV(dexCsv), { start }), ...buildDex(parseCSV(megaCsv), { mega: true }) };
  for (const p of Object.values(all)) {
    const file = index[p.id];
    mons.set(`${r.key}.${p.id}`, {
      key: `${r.key}.${p.id}`, region: r, id: p.id, name: p.name, num: p.num, types: p.types,
      speciesId: p.speciesId, prevo: p.prevo, group: p.group,
      photo: file ? (file.startsWith("painted-") ? `${r.key}/data/backdrops/${file}` : `environments/painted/${file.replace(/\.jpg$/, ".webp")}`) : null,
    });
  }
}));
const art = (m, shiny) => `${m.region.key}/data/pokemonArt/${m.id}${shiny ? "_shiny" : ""}.webp`;

// ---------------------------------------------------------------- the team

// [{ mon, shiny }] in slot order
let team = [];

function readTeam() {
  const raw = new URLSearchParams(location.search).get("team") ?? localStorage.getItem(STORE) ?? "";
  return raw.split(",").filter(Boolean).slice(0, SIZE)
    .map((s) => ({ mon: mons.get(s.replace(/\*$/, "")), shiny: s.endsWith("*") }))
    .filter((t) => t.mon);
}
const teamString = () => team.map((t) => t.mon.key + (t.shiny ? "*" : "")).join(",");

function save() {
  const s = teamString();
  localStorage.setItem(STORE, s);
  const url = new URL(location.href);
  if (s) url.searchParams.set("team", s); else url.searchParams.delete("team");
  history.replaceState(null, "", url);
}

const slotsEl = document.querySelector(".team-slots");

function renderSlots() {
  slotsEl.innerHTML = Array.from({ length: SIZE }, (_, i) => {
    const t = team[i];
    if (!t) return `<li class="slot slot--empty"><span class="slot-window"><span class="slot-plus" aria-hidden="true"></span></span><span class="slot-hint">Empty</span></li>`;
    const m = t.mon;
    return `<li class="slot${t.shiny ? " is-shiny" : ""}" data-region="${m.region.key}" data-i="${i}">
      <a class="slot-window" href="${m.region.key}/cardPage.html?pokemon=${m.speciesId}" aria-label="${esc(m.name)}'s field guide page">
        <span class="slot-photo"${m.photo ? ` style="--photo:url('${m.photo}')"` : ""}></span>
        <img class="slot-art" alt="" src="${art(m, t.shiny)}">
      </a>
      <span class="slot-meta">${m.region.name}${m.num != null ? ` · Nº&nbsp;${pad(m.num)}` : ""}</span>
      <span class="slot-name">${esc(m.name)}</span>
      <span class="slot-types">${m.types.map(typeChip).join("")}</span>
      <span class="slot-tools">
        <button type="button" class="slot-btn slot-shiny" data-act="shiny" aria-pressed="${t.shiny}" aria-label="Shiny ${esc(m.name)}" title="Shiny"></button>
        <button type="button" class="slot-btn slot-remove" data-act="remove" aria-label="Remove ${esc(m.name)}" title="Remove"></button>
      </span>
    </li>`;
  }).join("");
  // No shiny art for this one yet: say so on its button instead of a broken image.
  slotsEl.querySelectorAll(".slot[data-i]").forEach((el) => {
    const t = team[el.dataset.i];
    loadImg(art(t.mon, true)).then((ok) => {
      if (ok) return;
      const b = el.querySelector(".slot-shiny");
      b.disabled = true;
      b.title = "No shiny art yet";
      if (t.shiny) { t.shiny = false; el.querySelector(".slot-art").src = art(t.mon, false); el.classList.remove("is-shiny"); save(); }
    });
  });
  renderCoverage();
  markPicked();
}

slotsEl.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]");
  if (!b) return;
  const i = Number(b.closest(".slot").dataset.i);
  if (b.dataset.act === "remove") team.splice(i, 1);
  else team[i].shiny = !team[i].shiny;
  save();
  renderSlots();
  if (b.dataset.act === "shiny" && team[i].shiny) sparkle(slotsEl.children[i].querySelector(".slot-window"));
});

// The same shiny stars the Pokémon pages use, scattered over the window.
function sparkle(win) {
  for (let i = 0; i < 7; i++) {
    const s = document.createElement("span");
    s.className = "shiny-star";
    s.style.left = `${15 + Math.random() * 70}%`;
    s.style.top = `${15 + Math.random() * 70}%`;
    s.style.animationDelay = `${Math.random() * 400}ms`;
    s.style.scale = String(0.45 + Math.random() * 0.6);
    win.append(s);
    setTimeout(() => s.remove(), 1400);
  }
}

// ---------------------------------------------------------------- coverage

const coverageEl = document.querySelector(".coverage-grid");

function renderCoverage() {
  const groups = [["Watch out for", []], ["Even", []], ["Covered", []]];
  for (const atk of TYPES) {
    const mults = team.map((t) => hit(atk, t.mon.types));
    const weak = mults.filter((m) => m > 1).length;
    const resist = mults.filter((m) => m < 1).length;
    // A gap worth fixing: someone is weak to it and nobody can take it.
    const flag = weak > 0 && resist === 0 ? " is-gap" : weak === 0 && resist > 0 ? " is-safe" : "";
    groups[weak > resist ? 0 : weak === resist ? 1 : 2][1].push(`<div class="cov${flag}" style="--t: var(--type-${atk.toLowerCase()})">
      ${typeIcon(atk)}<span class="cov-name">${atk}</span>
      ${weak ? `<span class="cov-n is-weak">${weak} weak</span>` : ""}
      ${resist ? `<span class="cov-n is-resist">${resist} resist</span>` : ""}
    </div>`);
  }
  // Nobody picked yet: just the types, with nothing to sort them by.
  coverageEl.innerHTML = groups.filter(([, cells]) => cells.length).map(([title, cells]) =>
    `<div class="cov-group">${team.length ? `<h3>${title}</h3>` : ""}${cells.join("")}</div>`).join("");
}

// ---------------------------------------------------------------- picker

const grid = document.querySelector(".picker-list");
const search = document.querySelector(".search-input");
let regionFilter = "";

const pickHTML = (m) => `
  <button type="button" class="pick" data-key="${m.key}" data-region="${m.region.key}"
    data-search="${esc(`${m.name} ${m.types.join(" ")}`.toLowerCase())}">
    <span class="pick-art"><img src="${art(m, false)}" alt="" loading="lazy"></span>
    <span class="pick-name">${esc(m.name)}</span>
  </button>`;
grid.innerHTML = REGIONS.map((r) => {
  const own = [...mons.values()].filter((m) => m.region === r);
  const runs = groupFamilies(own, Object.fromEntries(own.map((m) => [m.id, m])));
  return `<div class="picker-region" data-region="${r.key}"><h3>${r.name}</h3><div class="picker-grid">${
    runs.map((run) => `<div class="pick-run">${run.map(pickHTML).join("")}</div>`).join("")}</div></div>`;
}).join("");
const picks = () => grid.querySelectorAll(".pick");
// Art not drawn yet: leave it out of the picker.
grid.querySelectorAll(".pick img").forEach((img) => { img.onerror = () => { img.closest(".pick").remove(); }; });

function filter() {
  const q = search.value.trim().toLowerCase();
  for (const b of picks()) {
    b.hidden = (regionFilter && b.dataset.region !== regionFilter) || (q && !b.dataset.search.includes(q));
  }
  // Families, then regions, with nothing left to show take no room.
  for (const el of [...grid.querySelectorAll(".pick-run"), ...grid.children]) {
    el.hidden = !el.querySelector(".pick:not([hidden])");
  }
}
search.addEventListener("input", filter);
document.querySelector(".picker [role=group]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-region-filter]");
  if (!b) return;
  regionFilter = b.dataset.regionFilter;
  b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  filter();
});

function markPicked() {
  const keys = new Set(team.map((t) => t.mon.key));
  for (const b of picks()) b.classList.toggle("is-picked", keys.has(b.dataset.key));
}

grid.addEventListener("click", (e) => {
  const b = e.target.closest(".pick");
  if (!b) return;
  const at = team.findIndex((t) => t.mon.key === b.dataset.key);
  if (at >= 0) team.splice(at, 1);                       // tap again to take it off
  else if (team.length >= SIZE) return toast("Your team is full: remove one first");
  else team.push({ mon: mons.get(b.dataset.key), shiny: false });
  save();
  renderSlots();
});

// ---------------------------------------------------------------- actions

const toastEl = document.querySelector(".team-toast");
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("is-shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-shown"), 2200);
}

document.querySelector(".team-actions").addEventListener("click", async (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "clear") { team = []; save(); renderSlots(); }
  if (act === "random") {
    const pool = [...picks()].map((b) => mons.get(b.dataset.key)).filter((m) => !m.id.includes("mega"));
    team = pool.sort(() => Math.random() - 0.5).slice(0, SIZE).map((mon) => ({ mon, shiny: Math.random() < 0.08 }));
    save(); renderSlots();
  }
  if (act === "link") {
    if (!team.length) return toast("Add a Pokémon first");
    try { await navigator.clipboard.writeText(location.href); toast("Link copied"); }
    catch { toast("Copy the link from the address bar"); }
  }
  if (act === "image") {
    if (!team.length) return toast("Add a Pokémon first");
    e.target.disabled = true;
    try { await saveImage(); } finally { e.target.disabled = false; }
  }
});

// ---------------------------------------------------------------- image

async function saveImage() {
  const S = 2, W = 1200, cols = 3, rows = Math.ceil(team.length / cols);
  const cardW = 352, cardH = 404, gap = 24, top = 132, side = (W - cols * cardW - (cols - 1) * gap) / 2;
  const H = top + rows * cardH + (rows - 1) * gap + 84;
  const c = document.createElement("canvas");
  c.width = W * S; c.height = H * S;
  const g = c.getContext("2d");
  g.scale(S, S);

  const root = getComputedStyle(document.body);
  const v = (style, name) => style.getPropertyValue(name).trim();
  await document.fonts.ready;

  // Ground, with the home page's colours and serif.
  g.fillStyle = v(root, "--night");
  g.fillRect(0, 0, W, H);
  g.fillStyle = v(root, "--cream");
  g.font = `700 60px ${v(root, "--head")}`;
  g.textBaseline = "alphabetic";
  g.fillText("My team", side, 96);
  g.font = `600 15px ${v(root, "--sans")}`;
  g.fillStyle = v(root, "--gold");
  g.letterSpacing = "2px";
  g.textAlign = "right";
  g.fillText("EMSH · FAN-MADE POKÉMON", W - side, 92);
  g.textAlign = "left";
  g.letterSpacing = "0px";

  const slotEls = slotsEl.querySelectorAll(".slot[data-i]");
  for (const [i, t] of team.entries()) {
    const st = getComputedStyle(slotEls[i]);      // this slot's region colours and type
    const x = side + (i % cols) * (cardW + gap), y = top + Math.floor(i / cols) * (cardH + gap);
    const m = t.mon;

    g.fillStyle = st.backgroundColor;              // the slot's own tint (Andela's is sage)
    g.beginPath(); g.roundRect(x, y, cardW, cardH, 26); g.fill();

    // The window: habitat photo, then the art.
    const wx = x + 12, wy = y + 12, ww = cardW - 24, wh = 270;
    g.save();
    g.beginPath(); g.roundRect(wx, wy, ww, wh, [16, 16, 16, 80]); g.clip();
    g.fillStyle = v(st, "--forest");
    g.fillRect(wx, wy, ww, wh);
    const photo = m.photo && await loadImg(m.photo);
    if (photo) {
      const k = Math.max(ww / photo.width, wh / photo.height);
      g.drawImage(photo, wx + (ww - photo.width * k) / 2, wy + (wh - photo.height * k) / 2, photo.width * k, photo.height * k);
    }
    const pic = await loadImg(art(m, t.shiny));
    if (pic) {
      const k = Math.min((ww * 0.82) / pic.width, (wh * 0.82) / pic.height);
      g.shadowColor = "rgba(0,0,0,.4)"; g.shadowBlur = 22; g.shadowOffsetY = 12;
      g.drawImage(pic, wx + (ww - pic.width * k) / 2, wy + (wh - pic.height * k) / 2, pic.width * k, pic.height * k);
      g.shadowColor = "transparent";
    }
    g.restore();
    if (t.shiny) star(g, wx + ww - 26, wy + 26, 11, v(st, "--gold"));

    g.fillStyle = v(st, "--muted");
    g.font = `600 13px ${v(st, "--sans")}`;
    g.letterSpacing = "1.2px";
    g.fillText(`${m.region.name}${m.num != null ? ` · Nº ${pad(m.num)}` : ""}${t.shiny ? " · Shiny" : ""}`.toUpperCase(), x + 18, y + 306);
    g.letterSpacing = "0px";
    g.fillStyle = v(st, "--ink");
    let size = 30;
    g.font = `${v(st, "--name-weight")} ${size}px ${v(st, "--head")}`;
    while (g.measureText(m.name).width > cardW - 36 && size > 16) g.font = `${v(st, "--name-weight")} ${--size}px ${v(st, "--head")}`;
    g.fillText(m.name, x + 18, y + 342);

    // Type chips.
    let tx = x + 18;
    for (const type of m.types) {
      g.font = `600 12px ${v(st, "--sans")}`;
      const w = 34 + g.measureText(type).width;
      g.fillStyle = v(root, `--type-${type.toLowerCase()}`) || "#ccc";
      g.beginPath(); g.roundRect(tx, y + 358, w, 26, 13); g.fill();
      const icon = await loadImg(`shared/typeIcons/${type}.png`);
      if (icon) g.drawImage(icon, tx + 5, y + 362, 18, 18);
      g.fillStyle = v(st, "--ink");
      g.fillText(type, tx + 27, y + 375);
      tx += w + 6;
    }
  }

  g.fillStyle = v(root, "--cream");
  g.globalAlpha = 0.6;
  g.font = `500 13px ${v(root, "--sans")}`;
  g.textAlign = "center";
  g.fillText("emsheshan.github.io/Emsh/team.html", W / 2, H - 36);

  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "emsh-team.png" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Image saved");
}

// The four-point shiny star.
function star(g, cx, cy, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI / 4) * k - Math.PI / 2, rr = k % 2 ? r * 0.28 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.fill();
}

// ---------------------------------------------------------------- start

team = readTeam();
save();
renderSlots();
