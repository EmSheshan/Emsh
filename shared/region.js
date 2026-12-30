// region.js — loads the per-region modules for whichever region folder the
// page lives in. Every region (andela/, lacadia/…) is just a folder with
// its own data/; the code in shared/ is the same for all of them.
//
// Module paths resolve against the PAGE (document.baseURI), not this file, so
// "data/region.js" means e.g. lacadia/data/region.js on a Lacadia page.

const here = (p) => new URL(p, document.baseURI).href;

export const SHARED = "../shared/";
export const ART_EXT = ".webp";

export let region, abilities, moves;
/** Reads them for the region the page is in now: the home page can turn into either dex, more than once (hub.js). */
export async function loadRegion() {
  ({ region } = await import(here("data/region.js")));
  ({ abilities } = await import(here("data/abilities.js")));
  ({ moves } = await import(here("data/moves.js")));
}
await loadRegion();
// Which of the dex's scripts this page has run already; those are started again, not loaded (hub.js).
(window.emshRan ??= new Set()).add("region");
