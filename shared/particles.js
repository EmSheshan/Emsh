// particles.js — a few faint specks drifting through a habitat photo: pollen in
// the woods, embers over lava. Used by every hero (hub.js, field.js,
// field-card.js); styled by .hero-particles in field.css.
//
// The canvas sits just above the photo, so the Pokémon and all text are in
// front of it. It rests while scrolled away or in a hidden tab, and never
// starts for people who ask for reduced motion.

// Photo name (environments/<name>.jpg) -> what floats there. A habitat that
// isn't listed stays still.
const HABITATS = {
  "bluebell-woods": "pollen",
  "lava-sea": "embers",
  "canyon": "dust",
  "frosted-forest": "snow",
  "cave": "motes",
};

// Each value is a [from, to] range that every speck picks from.
//   size   radius in px, soft edge included
//   alpha  strength at its brightest
//   vx, vy drift in px per second (negative vy rises)
//   sway   how far it wanders from side to side, in px
//   pulse  seconds for one slow brighten-and-dim
const KINDS = {
  pollen: { color: "255, 240, 185", size: [2.4, 5], alpha: [0.4, 0.75], vx: [2, 7], vy: [-7, -2], sway: [8, 22], pulse: [6, 11] },
  embers: { color: "255, 150, 70", size: [1.8, 3.8], alpha: [0.6, 0.95], vx: [-3, 5], vy: [-26, -12], sway: [5, 14], pulse: [2.5, 5], cools: true },
  dust: { color: "255, 222, 180", size: [1.8, 3.8], alpha: [0.35, 0.65], vx: [9, 22], vy: [-2, 2], sway: [3, 9], pulse: [5, 9] },
  snow: { color: "255, 255, 255", size: [2.2, 4.8], alpha: [0.5, 0.85], vx: [-4, 3], vy: [10, 20], sway: [8, 20], pulse: [9, 15] },
  motes: { color: "255, 226, 170", size: [1.8, 3.8], alpha: [0.35, 0.6], vx: [-3, 3], vy: [-3, 2], sway: [5, 14], pulse: [6, 12] },
};

const FRAME_MS = 1000 / 30;          // slow specks don't need more, and it saves battery
const EDGE = 6;                      // they wrap around just outside the picture
const still = matchMedia("(prefers-reduced-motion: reduce)");
const between = ([lo, hi]) => lo + Math.random() * (hi - lo);
const wrap = (v, size) => ((v % size) + size) % size;

/** One soft round speck, drawn once and stamped at every size. */
function speck(color) {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  const fill = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fill.addColorStop(0, `rgba(${color}, 1)`);
  fill.addColorStop(0.35, `rgba(${color}, 0.7)`);
  fill.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = fill;
  g.fillRect(0, 0, 32, 32);
  return c;
}

/** Gives a .hero-slide the specks of its habitat, replacing any it had. */
export function setParticles(slide, habitat) {
  slide.querySelector(".hero-particles")?.remove();
  const kind = KINDS[HABITATS[habitat]];
  if (!kind || still.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  slide.querySelector(".hero-photo").after(canvas);
  const ctx = canvas.getContext("2d");
  const stamp = speck(kind.color);

  // 16 on a phone (the Pokémon hides a few), up to 22 across a wide screen.
  const count = Math.round(Math.min(22, Math.max(16, slide.clientWidth / 60)));
  const specks = Array.from({ length: count }, () => ({
    x: Math.random(), y: Math.random(),
    size: between(kind.size), alpha: between(kind.alpha),
    vx: between(kind.vx), vy: between(kind.vy),
    sway: between(kind.sway), swaySecs: between([7, 13]),
    pulse: between(kind.pulse), phase: Math.random() * Math.PI * 2,
  }));

  let w = 0, h = 0, time = 0, last = 0, frame = 0;

  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    for (const s of specks) {
      const x = wrap(s.x * w + s.vx * time + s.sway * Math.sin((time / s.swaySecs) * Math.PI * 2 + s.phase), w + EDGE * 2) - EDGE;
      const y = wrap(s.y * h + s.vy * time, h + EDGE * 2) - EDGE;
      let a = s.alpha * (0.65 + 0.35 * Math.sin((time / s.pulse) * Math.PI * 2 + s.phase));
      if (kind.cools) a *= Math.min(1, Math.max(0, (y / h - 0.1) * 1.8));   // embers die out as they climb
      ctx.globalAlpha = a;
      ctx.drawImage(stamp, x - s.size, y - s.size, s.size * 2, s.size * 2);
    }
  };

  const tick = (now) => {
    if (!canvas.isConnected) return stop();
    if (still.matches) { stop(); canvas.remove(); return; }
    frame = requestAnimationFrame(tick);
    const passed = now - last;
    if (passed < FRAME_MS - 2) return;
    last = now;
    time += Math.min(passed, 100) / 1000;     // carry on after a pause, don't jump
    draw();
  };

  const resized = new ResizeObserver(() => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  });
  const seen = new IntersectionObserver((entries) => {
    cancelAnimationFrame(frame);
    if (entries.at(-1).isIntersecting) frame = requestAnimationFrame(tick);
  });
  const stop = () => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    seen.disconnect();
  };
  resized.observe(canvas);
  seen.observe(canvas);
}
