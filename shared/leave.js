// leave.js — going home from a dex that was loaded by itself, or from a Pokémon. The page shrinks away onto the region's deep colour,
// the home page opens on that same colour (html[data-closing] in hub.css) and closes the
// region's book (comeHome() in hub.js). Nothing is held over between the two pages by the
// browser, so there is no blank or half-drawn moment on a slow phone.

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let going = false;

export async function goHome(url, replace = false) {
  const root = document.documentElement, region = root.dataset.region;
  // Opened from the home page: that page is still here, and takes over without loading.
  if (window.emshHome) return window.emshHome(region, replace);
  if (going) return;
  going = true;
  url = new URL(url, location.href);
  url.searchParams.set("closing", region);   // for a browser that keeps nothing (the line below), and never the address we are at
  try { sessionStorage.setItem("emsh:closing", region); } catch {}
  if (!calm.matches) {
    const y = scrollY, h = innerHeight, below = Math.max(0, document.body.scrollHeight - y - h);
    root.style.background = region === "andela" ? "#1b3324" : "#0a3a40";
    root.style.overflow = "clip";
    document.body.style.transformOrigin = `50% ${y + h / 2}px`;
    await document.body.animate(
      [{ transform: "none", opacity: 1, clipPath: `inset(${y}px 0 ${below}px 0)` },
       { transform: "scale(0.5)", opacity: 0, clipPath: `inset(${y}px 0 ${below}px 0)` }],
      { duration: 240, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)", fill: "forwards" },
    ).finished.catch(() => {});
  }
  location[replace ? "replace" : "assign"](url);
}
// The browser can bring the page back as it was left.
addEventListener("pageshow", (e) => {
  if (!e.persisted || !going) return;
  going = false;
  document.body.getAnimations().forEach((a) => a.cancel());
  document.documentElement.style.background = document.documentElement.style.overflow = "";
});
