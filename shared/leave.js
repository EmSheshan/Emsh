// leave.js — going home from a dex or a Pokémon. A picture of the page, exactly as it
// stands on the screen, is laid over it; the home page is set up behind that picture;
// and the picture zooms out into the region's book, which closes (hub.js). The browser
// never leaves the page, so there is no blank or dark moment in between.

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let going = false;

/** Copies what is on the screen now, scrolled and half-played as it is. */
export function snapshot() {
  const root = document.documentElement, live = document.body, region = root.dataset.region, folder = new URL(`../${region}/`, import.meta.url);
  const width = root.clientWidth, y = scrollY, tall = Math.ceil(Math.max(innerHeight + SPARE, width * 1.5)), from = -60, to = tall + 60;
  const copy = (node, pairs) => {
    if (node.nodeType !== 1) return node.nodeType === 3 ? node.cloneNode() : null;
    if (node.matches("script, .skip-link, .back-to-top, .mini-nav:not(.is-shown), .visually-hidden")) return null;
    // Far off the screen only the space it takes up matters.
    if (node.matches(".family-run, .pokemon, .fam-tree, .footer")) {
      const b = node.getBoundingClientRect();
      if (b.height && (b.bottom < from || b.top > to)) {
        const gap = node.cloneNode(false);
        gap.style.cssText += `;flex:none;width:${b.width}px;height:${b.height}px`;
        return gap;
      }
    }
    const el = node.cloneNode(false);
    if (node.localName === "canvas") {
      node.dispatchEvent(new Event("emsh:draw"));   // a WebGL picture can only be read right after it is drawn
      if (node.width && node.height) el.getContext("2d")?.drawImage(node, 0, 0);
    } else if (node.localName === "img") {
      el.loading = "eager";
      el.decoding = "sync";
      if (node.getAttribute("src")) el.src = new URL(node.getAttribute("src"), folder);   // whole, as the page's address changes, or just has
    } else if (node.localName === "input") el.setAttribute("value", node.value);
    if (node.matches(".pokemon")) el.classList.add("slide-in");   // the book shows further down than the screen did
    if (node.matches(".stage, .mini-nav, .finder")) pairs.push([node.getBoundingClientRect(), el]);
    for (const child of node.childNodes) {
      const c = copy(child, pairs);
      if (c) el.append(c);
    }
    return el;
  };
  return {
    region, width,
    build() {
      const page = document.createElement("div"), pairs = [];
      page.className = "snap";
      page.dataset.region = region;
      page.style.cssText = `width:${width}px;transform:translateY(${-y}px);--t1:${root.style.getPropertyValue("--t1") || "initial"}`;
      for (const child of live.childNodes) {
        const c = copy(child, pairs);
        if (c) page.append(c);
      }
      // What clings to the screen while the page scrolls is put where it is right now.
      page.pin = () => pairs.forEach(([at, el]) => {
        const is = el.getBoundingClientRect();
        if (Math.abs(is.top - at.top) > 0.5) el.style.translate = `0 ${at.top - is.top}px`;
      });
      // Only as tall as what will be seen of it: a whole dex, moving, is far more than a phone's
      // graphics memory holds, and it would flicker.
      const shot = document.createElement("div");
      shot.className = "shot";
      shot.style.cssText = `width:${width}px;height:${tall}px`;
      shot.append(page);
      shot.pin = page.pin;
      return shot;
    },
  };
}

/** Ends a pinch zoom, and tells what it showed. */
export async function unpinch(at) {
  const v = window.visualViewport, meta = document.querySelector("meta[name=viewport]");
  if (!v || !meta || v.scale < 1.01) return null;
  const was = meta.content, pinch = { s: v.scale, x: v.offsetLeft, y: v.offsetTop };
  // Browsers only look at the new rule when they next lay the page out: this makes them, so
  // that the zoom ends in the very frame in which the copy takes it over.
  const rule = (text) => {
    const speck = document.createElement("i");
    speck.style.cssText = "position:fixed;width:9px;height:9px";
    meta.content = text;
    document.documentElement.append(speck);
    speck.offsetHeight;
    speck.remove();
    document.documentElement.offsetHeight;
  };
  await new Promise(requestAnimationFrame);
  rule("width=device-width, initial-scale=1, maximum-scale=1");
  at?.(pinch);
  for (let i = 0; i < 30 && v.scale > 1.01; i++) await new Promise(requestAnimationFrame);
  await new Promise((ok) => setTimeout(ok, 60));
  rule(was);   // the next page can be zoomed again
  return pinch;
}
/** Room below the screen's foot, for when the address bar slides away on the way. */
export const SPARE = 120;

/** Lays the copy over the page, where it can't be told from the page itself. */
export async function cover(snap) {
  const veil = document.createElement("div"), inner = document.createElement("div"), page = snap.build();
  veil.className = "veil";
  veil.dataset.region = snap.region;
  veil.inert = true;
  veil.style.cssText = `opacity:0;width:${snap.width}px;height:${innerHeight + SPARE}px`;
  veil.view = snap;
  inner.append(page);
  veil.append(inner);
  document.documentElement.append(veil);
  page.pin();
  // Anything that plays once has played; what goes on and on goes on from where it is.
  const list = (el) => { const n = {}; return el.getAnimations({ subtree: true }).filter((a) => a.animationName).map((a) => [a.animationName + (n[a.animationName] = (n[a.animationName] || 0) + 1), a]); };
  const times = new Map(list(document.body).map(([k, a]) => [k, a.currentTime]));
  // A second copy, for inside the book: made now, while there is a page to copy.
  snap.spare = page.cloneNode(true);
  const drawn = page.querySelectorAll("canvas");
  snap.spare.querySelectorAll("canvas").forEach((c, i) => { if (c.width && c.height) c.getContext("2d").drawImage(drawn[i], 0, 0); });
  list(veil).forEach(([k, a]) => {
    if (a.effect.getComputedTiming().endTime !== Infinity) a.finish();
    else if (times.has(k)) a.currentTime = times.get(k);
  });
  await Promise.race([
    Promise.all([...veil.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))),
    new Promise((ok) => setTimeout(ok, 500)),
  ]);
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  veil.style.opacity = 1;
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  // A page that was zoomed into with two fingers zooms out from there.
  snap.pinch = await unpinch(({ s, x, y }) => { veil.style.transform = `translate(${-x * s}px,${-y * s}px) scale(${s})`; });
  return veil;
}

/** Turns this page into the home page, behind the veil. */
async function become(url, replace) {
  const root = document.documentElement, region = root.dataset.region;
  const [veil, html] = await Promise.all([cover(snapshot()), fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status)))]);
  try {
    const page = new DOMParser().parseFromString(html.replace("<head>", `<head><base href="${url}">`), "text/html");
    const have = new Set([...document.querySelectorAll("link[rel=stylesheet]")].map((l) => new URL(l.href).pathname));
    await Promise.all([...page.querySelectorAll("link[rel=stylesheet]")].map((l) => new URL(l.getAttribute("href"), url)).filter((u) => !have.has(u.pathname)).map((u) => new Promise((ok, no) => {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = u; l.onload = ok; l.onerror = no;
      document.head.append(l);
    })));
    page.querySelectorAll("body script").forEach((s) => s.remove());
    document.title = page.title;
    const icon = page.querySelector("link[rel=icon]"), mine = document.querySelector("link[rel=icon]");
    if (icon && mine) mine.setAttribute("href", icon.getAttribute("href"));
    delete root.dataset.region;
    root.style.removeProperty("--t1");
    // Out with the old page before the address changes, or its pictures would be looked for at the new one.
    const old = document.body;
    old.remove();
    old.querySelectorAll("img").forEach((i) => i.removeAttribute("src"));
    history[replace ? "replaceState" : "pushState"]({ emsh: "home" }, "", url);
    root.insertBefore(document.adoptNode(page.body), veil);
    scrollTo(0, 0);
    window.emshArrive = { region, veil };
    await import(new URL("hub.js", url).href);
  } catch (e) {
    console.error(e);
    location.replace(url);
  }
}

export async function goHome(url, replace = false) {
  const region = document.documentElement.dataset.region;
  // Opened from the home page: that page is still here, and takes over.
  if (window.emshHome) return window.emshHome(region, replace);
  if (going) return;
  going = true;
  url = new URL(url, location.href);
  url.searchParams.delete("closing");
  if (!calm.matches && self === top) {
    try { return await become(url, replace); } catch { document.querySelector(".veil")?.remove(); }
  }
  url.searchParams.set("closing", region);   // for a browser that keeps nothing (the line below), and never the address we are at
  try { sessionStorage.setItem("emsh:closing", region); } catch {}
  location[replace ? "replace" : "assign"](url);
}
// The browser can bring the page back as it was left.
addEventListener("pageshow", (e) => { if (e.persisted) going = false; });
