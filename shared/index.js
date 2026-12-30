// index.js — loads and displays Pokémon data on the main page

import { loadDex, groupFamilies } from "./pokeData.js";
import { region, loadRegion, SHARED } from "./region.js";
import { fillTile } from "./tile.js";
import { goHome } from "./leave.js";

// Region name (from data/region.js) drives the page title and heading.
document.title = `${region.name} Pokédex`;
document.addEventListener("DOMContentLoaded", () => {
  const h1 = document.querySelector("header h1");
  if (h1) h1.textContent = `${region.name} Pokédex`;
});

// The grid is built by JS after the page loads, so the browser's automatic
// scroll restoration tries to re-apply the old scroll position while the page
// is still short/building — which makes the content lurch on refresh. Opt out
// and start at the top; the grid then fills in below without moving the view.
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

// Remember the scroll position so returning from a card page (via its X button)
// lands you back where you were, instead of at the top. This is mainly a mobile
// nicety — otherwise, backing out of e.g. Nº 070 dumps you at the top and you
// have to scroll all the way down again. We opt out of the browser's automatic
// restoration above (it lurches while the JS-built grid is still short), so do
// it manually: stash scrollY on the way out, and re-apply it on the way back in
// once the grid has been rebuilt.
const SCROLL_KEY = "pokedexScrollY";

// pagehide fires on any navigation away (including tapping a card) and when the
// page is frozen into the bfcache, so it reliably captures the last position.
window.addEventListener("pagehide", () => {
  sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
});

// Only restore when we actually came back from a card page — a fresh visit or a
// refresh should still start at the top (see the manual-restoration note above).
function restoreScrollIfReturning() {
  const cameFromCard = document.referrer.includes("cardPage.html");
  const saved = sessionStorage.getItem(SCROLL_KEY);
  if (cameFromCard && saved !== null) {
    window.scrollTo(0, parseInt(saved, 10) || 0);
  }
}

// The home page turns into this one without loading it (hub.js), so Back to it
// arrives here as a popstate: load it, and let its book close.
addEventListener("popstate", (e) => {
  if (e.state?.emsh !== "home" || !document.getElementById("pokedex")) return;
  // Not reload(): the address has to differ for the home page's own scripts to run afresh.
  const home = new URL(location.href);
  home.searchParams.set("closing", "");
  goHome(home, true);
});

let scrolling = new AbortController();

const TYPE_ICON_PATH = `${SHARED}typeIcons/`;

/**
 * Loads Pokémon data from the CSV files and filters it to display only base forms.
 */
async function loadPokemonData() {
  const { pokedex, megadex } = await loadDex();

  // The grid shows one tile per Pokémon — base formes only. Extra formes
  // (isForme) share their base forme's dex number and are reached via the
  // card's "Change Form" button, so they don't get their own tile here.
  const pokemonList = Object.values(pokedex).filter((p) => !p.isForme);
  const megaList = Object.values(megadex);

  // Render the main grid first — its first tile is the LCP element, so
  // getting it into the DOM is the only critical-path work here.
  displayPokemonData(pokemonList, "pokedex", pokedex);

  // Everything below the fold (the megadex grid) and the surrounding UI
  // (type filters, search, buttons) is not needed for the first paint.
  // Defer it past a paint so the browser can render the LCP tile without
  // waiting for all this work to finish, cutting LCP render delay.
  // An empty main dex (e.g. Misc before any designs are added) gets a note
  // instead of a blank grid.
  if (!pokemonList.length) {
    document.getElementById("pokedex").innerHTML = `
      <div class="no-results">
        <div class="no-results-mark">◆</div>
        <p class="no-results-title">Nothing here yet</p>
        <p class="no-results-sub">Designs are on their way.</p>
      </div>`;
  }

  const buildSecondaryUI = () => {
    // Regions without Megas/Xenos drop that section and its heading entirely.
    if (!megaList.length) {
      document.getElementById("megadex")?.remove();
      document.getElementById("mega-heading")?.remove();
    }
    if (megaList.length) displayPokemonData(megaList, "megadex", megadex);

    // Both grids are now in the DOM (their tiles reserve height up front via
    // the image aspect-ratio), so the page is its full height and a saved
    // scroll position — which may point deep into the megadex — resolves
    // correctly.
    restoreScrollIfReturning();

    // Build type filter buttons from all unique types across both lists
    buildTypeFilters([...pokemonList, ...megaList]);

    // Wire up search input
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", filterCards);
    }

    // Update count badge initially
    updateResultCount();

    // Back to top button
    const backToTopBtn = document.getElementById("backToTop");
    if (backToTopBtn) {
      // On phones it would sit on the Pokémon's names, so there it only shows
      // for a moment after scrolling up.
      const phone = matchMedia("(max-width: 640px)");
      let lastY = window.scrollY;
      let hide;
      scrolling.abort();
      scrolling = new AbortController();
      window.addEventListener("scroll", () => {
        const y = window.scrollY;
        const up = y < lastY;
        lastY = y;
        backToTopBtn.classList.toggle("visible", y > 400 && (up || !phone.matches));
        clearTimeout(hide);
        if (phone.matches) hide = setTimeout(() => backToTopBtn.classList.remove("visible"), 1800);
      }, { passive: true, signal: scrolling.signal });
      backToTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    // Collapsible search toggle
    const searchToggleBtn = document.getElementById("searchToggleBtn");
    const searchFilterBar = document.querySelector(".search-filter-bar");
    if (searchToggleBtn && searchFilterBar) {
      searchToggleBtn.addEventListener("click", () => {
        const isOpen = searchFilterBar.classList.toggle("open");
        searchToggleBtn.classList.toggle("active", isOpen);
        searchToggleBtn.setAttribute("aria-expanded", String(isOpen));
        if (isOpen) {
          setTimeout(() => document.getElementById("searchInput")?.focus(), 50);
        }
      });
    }
  };

  if ("arriving" in document.documentElement.dataset) {
    buildSecondaryUI();
    return arrive();
  }
  // Two rAFs guarantee a frame is painted before the deferred work runs.
  requestAnimationFrame(() => requestAnimationFrame(buildSecondaryUI));
}

// Canonical in-game type order (the type-chart order), so the filters read the
// way they do in the games rather than alphabetically. Reorder this list to
// change the filter order.
const TYPE_ORDER = [
  "Normal",
  "Fire",
  "Water",
  "Electric",
  "Grass",
  "Ice",
  "Fighting",
  "Poison",
  "Ground",
  "Flying",
  "Psychic",
  "Bug",
  "Rock",
  "Ghost",
  "Dragon",
  "Dark",
  "Steel",
  "Fairy",
];

function buildTypeFilters(allPokemon) {
  const typeSet = new Set();
  allPokemon.forEach((p) => p.types.forEach((t) => typeSet.add(t)));

  const container = document.getElementById("typeFilterContainer");
  if (!container) return;

  const orderOf = (t) => {
    const i = TYPE_ORDER.indexOf(t);
    return i === -1 ? TYPE_ORDER.length : i; // unknown types fall to the end
  };

  [...typeSet]
    .sort((a, b) => orderOf(a) - orderOf(b))
    .forEach((type) => {
      const btn = document.createElement("button");
      btn.classList.add("type-filter-btn");
      btn.dataset.type = type;
      btn.style.setProperty("--t", `var(--type-${type.toLowerCase()})`);
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML = `<img src="${TYPE_ICON_PATH}${type}.png" alt="${type}" title="${type}">`;
      btn.addEventListener("click", () => {
        const isActive = btn.classList.toggle("active");
        btn.setAttribute("aria-pressed", String(isActive));
        filterCards();
      });
      container.appendChild(btn);
    });
}

/**
 * Filters Pokémon cards based on search input and active type filters.
 */
function filterCards() {
  const searchText = (document.getElementById("searchInput")?.value || "")
    .toLowerCase()
    .trim();
  const activeTypes = [
    ...document.querySelectorAll(".type-filter-btn.active"),
  ].map((b) => b.dataset.type);

  let visibleCount = 0;

  document.querySelectorAll(".pokemon").forEach((card) => {
    const name = card.dataset.name || "";
    const types = (card.dataset.types || "").split(",");

    const nameMatch = !searchText || name.includes(searchText);
    const typeMatch =
      activeTypes.length === 0 || activeTypes.some((t) => types.includes(t));
    const visible = nameMatch && typeMatch;

    card.classList.toggle("hidden", !visible);
    if (visible) visibleCount++;
  });

  // A family with no match left takes no room.
  document.querySelectorAll(".family-run").forEach((run) => {
    run.hidden = !run.querySelector(".pokemon:not(.hidden)");
  });

  updateResultCount(visibleCount);

  // Show no-results message if needed
  ["pokedex", "megadex"].forEach((id) => {
    const container = document.getElementById(id);
    if (!container) return;
    let noResults = container.querySelector(".no-results");
    const hasVisible = [...container.querySelectorAll(".pokemon")].some(
      (c) => !c.classList.contains("hidden"),
    );
    if (!hasVisible) {
      if (!noResults) {
        noResults = document.createElement("div");
        noResults.className = "no-results";
        noResults.innerHTML = `
                    <div class="no-results-mark">◆</div>
                    <p class="no-results-title">Nothing in the archive</p>
                    <p class="no-results-sub">No Pokémon match that search. Try a different name, or clear the type filters.</p>
                `;
        container.appendChild(noResults);
      }
    } else if (noResults) {
      noResults.remove();
    }
  });
}

/**
 * Updates the result count badge with the number of visible Pokémon cards.
 * @param count
 */
function updateResultCount(count) {
  const badge = document.getElementById("resultCount");
  if (!badge) return;
  // Unfiltered: the regional dex's own count, the same number the home page
  // gives (Megas and Xenos aren't part of it).
  const inDex = document.querySelectorAll("#pokedex .pokemon").length;
  const all = document.querySelectorAll(".pokemon").length;
  badge.textContent =
    count === undefined || count === all ? `${inDex} Pokémon` : `${count} found`;
}

/**
 * Displays Pokémon data in the specified container.
 * @param {Array} pokemonList - List of Pokémon objects to display.
 * @param {string} containerId - ID of the container element where cards will be displayed.
 * @param {Object} dex - The dex the list came from, to tell which Pokémon are one family.
 */
function displayPokemonData(pokemonList, containerId, dex) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  // Reveal one tile: give it a playful random stagger delay, add .slide-in to
  // trigger the fade/slide, then clear the delay so later hover transitions
  // are snappy.
  // A tile only shows once its picture is ready to be drawn, so the Pokémon
  // never pops in after its circle and name.
  const reveal = async (card) => {
    await ready(card);
    card.style.setProperty(
      "--animation-delay",
      `${(Math.random() * 0.45).toFixed(2)}s`,
    );
    card.classList.add("slide-in");
    card.addEventListener(
      "transitionend",
      (e) => {
        if (e.target === card) card.style.setProperty("--animation-delay", "0s");
      },
    );
  };

  // Reveal a group of tiles, each popping in on its own random beat.
  const cascade = (cards) => cards.forEach(reveal);

  // Pictures start loading well before their tile is reached.
  const ahead = new IntersectionObserver((entries, obs) => {
    for (const e of entries) if (e.isIntersecting) {
      obs.unobserve(e.target);
      ready(e.target);
    }
  }, { rootMargin: "1400px 0px" });

  // Below-the-fold tiles stagger in as they're scrolled into view.
  const observer = new IntersectionObserver(
    (entries, obs) => {
      const shown = entries
        .filter((e) => e.isIntersecting)
        .map((e) => e.target);
      shown.forEach((el) => obs.unobserve(el));
      if (shown.length) cascade(shown);
    },
    { root: null, threshold: 0.1 },
  );

  const deferredCards = [];

  // Each evolution family is one run of tiles, set close together.
  const runOf = new Map();
  for (const family of groupFamilies(pokemonList, dex)) {
    const run = document.createElement("div");
    run.className = "family-run";
    container.append(run);
    family.forEach((p) => runOf.set(p, run));
  }

  pokemonList.forEach((pokemon, index) => {
    // The first tile of the main Pokédex grid is the LCP element. It must
    // load eagerly at high priority (and be preloaded from index.html) so
    // it paints as fast as possible; everything below the fold stays lazy.
    const isLcpTile = containerId === "pokedex" && index === 0;

    const pokemonCard = fillTile(document.createElement("a"), pokemon, { eager: isLcpTile });

    if (isLcpTile) {
      // The LCP tile must be visible on the very first frame. The default
      // tiles start at opacity:0 and only fade in once revealed — that
      // opacity fade would delay the LCP paint. Start it already-visible
      // (.slide-in); .lcp-tile plays a transform-only slide-in so it keeps
      // the entrance animation without the LCP penalty.
      pokemonCard.classList.add("slide-in");
      if (!("arriving" in document.documentElement.dataset)) pokemonCard.classList.add("lcp-tile");
      // Once the one-shot entrance finishes, drop .lcp-tile so its CSS
      // animation can't replay when filters toggle the tile's display
      // (display:none→block restarts CSS animations). .slide-in remains,
      // holding it visible — matching the other tiles, which never replay.
      pokemonCard.addEventListener(
        "animationend",
        () => {
          pokemonCard.classList.remove("lcp-tile");
        },
        { once: true },
      );
    }

    runOf.get(pokemon).appendChild(pokemonCard);
    // The LCP tile is already visible (.slide-in above); the rest are
    // revealed below — immediately if on screen, on scroll otherwise.
    if (!isLcpTile) deferredCards.push(pokemonCard);
  });

  // Reveal just the small cluster around mon 1 immediately, so the LCP tile
  // isn't left visually isolated with a gap after it. Everything else is
  // handed to the observer and staggers in *as it's scrolled into view* —
  // that scroll reveal is the whole point of the effect, so keep this count
  // small (roughly the top row) rather than the whole first screen. A fixed
  // count avoids reading geometry here (which would force a synchronous
  // reflow). The megadex is always below the fold, so nothing reveals early.
  const immediateCount = containerId === "pokedex" ? 6 : 0;
  // Two rAFs, not one: the tiles must be painted once in their hidden start
  // state (opacity:0) before we add .slide-in, or the opacity transition has no
  // "from" frame to animate from and the tiles just pop in. A single rAF runs
  // before that first paint, so the immediate top-row cluster would skip the
  // slide-in (scroll-revealed tiles were painted hidden frames earlier, so they
  // animate fine). The extra frame lets the hidden state paint first.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      deferredCards.forEach((card) => ahead.observe(card));
      deferredCards.forEach((card, i) => {
        if (card.classList.contains("slide-in")) return;   // shown already, see arrive()
        if (i < immediateCount) reveal(card);
        else observer.observe(card);
      });
    }),
  );
}

/** Loads and unpacks a tile's picture; settles at once if it already has. */
const pictures = new WeakMap();
function ready(card) {
  if (!pictures.has(card)) {
    const img = card.querySelector(".pokemon-image");
    img.loading = "eager";
    pictures.set(card, img.decode().catch(() => {}));
  }
  return pictures.get(card);
}

/* Coming from the home page, the book has just grown into a picture of this very
   page. The browser keeps showing that picture until this page is complete:
   everything on the first screen is in place, still, with its pictures ready,
   and only then does it appear. So nothing clears or loads twice. */
async function arrive() {
  const root = document.documentElement;
  if (!("arriving" in root.dataset)) return;
  const urls = [...document.querySelectorAll(".scene")].map((el) => getComputedStyle(el).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1]).filter(Boolean)
    .concat(["wash", "wash-bleed"].map((w) => `../environments/painted/${w}.webp`));
  const first = [...document.querySelectorAll(".pokemon")].filter((el) => el.getBoundingClientRect().top < innerHeight);
  first.forEach((el) => el.classList.add("slide-in"));
  await Promise.race([
    Promise.all([
      ...first.map(ready),
      ...[...document.querySelectorAll(".spirit img, .type-filter-btn img, .types img")].slice(0, 60).map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); }),
      ...urls.map((src) => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); }),
      document.fonts.ready,
    ]),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  delete root.dataset.arriving;
}

// No service worker on the combined site yet: clear any left over from the
// old single-region sites so stale caches can't serve old pages.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
}

// Load Pokémon data on page load
const start = () => loadPokemonData().catch((err) => {
  console.error("Failed to load Pokédex data:", err);
  delete document.documentElement.dataset.arriving;
});
start();
/** The home page has turned into a dex once more (hub.js): fill in the new page. */
export async function again() {
  await loadRegion();
  start();
}
