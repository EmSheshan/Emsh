// particles.js — what hangs in the air of a habitat photo: a few faint specks
// (pollen in the woods, sparks over lava) and, where the photo's own light
// calls for it, soft sunbeams and a slow haze. Used by every hero (hub.js, field.js,
// field-card.js); styled by .hero-particles, .hero-beams and .hero-haze in field.css.
//
// Both sit just above the photo, so the Pokémon and all text are in front.
// The specks rest while scrolled away or in a hidden tab. For people who ask
// for reduced motion there are no specks, and the sunbeams and haze hold still.

// Photo name (environments/<name>.jpg) -> what's in its air. A habitat that
// isn't listed stays as it is.
//   specks  one of KINDS below
//   beams   from: where the light comes from, in % of the picture (well
//           above it, so the shafts run nearly side by side); aim: which way it falls (180 = straight down, less = to the
//           right); color; strength
const HABITATS = {
  // sun through leaves or water
  "bluebell-woods": { specks: "pollen", beams: { from: [30, -70], aim: 165, color: "255, 238, 196", strength: 0.45 } },
  "bamboo": { specks: "pollen", beams: { from: [52, -70], aim: 180, color: "240, 255, 190", strength: 0.3 } },
  "forest": { specks: "pollen", beams: { from: [80, -70], aim: 193, color: "214, 255, 226", strength: 0.28 } },
  "jungle": { specks: "pollen", beams: { from: [45, -70], aim: 178, color: "244, 255, 226", strength: 0.26 } },
  "dark-jungle": { specks: "grit", beams: { from: [78, -70], aim: 192, color: "170, 235, 235", strength: 0.2 } },
  "sunlit-sea": { specks: "plankton", beams: { from: [48, -70], aim: 180, color: "205, 246, 255", strength: 0.32 } },
  // fields and gardens
  "meadow": { specks: "pollen" },
  "farm": { specks: "pollen" },
  "wheat-field": { specks: "pollen" },
  "desert-rain": { specks: "pollen" },
  "vegetable-garden": { specks: "pollen" },
  "standing-stones": { specks: "pollen" },
  "rocky-plain": { specks: "pollen" },
  "marsh": { specks: "pollen" },
  "lotus": { specks: "pollen" },
  "mossy-pond": { specks: "pollen" },
  "pine-path": { specks: "pollen" },
  "jungle-pyramid": { specks: "pollen" },
  "autumn-trees": { specks: "leaves" },
  "sakura-canal": { specks: "petals" },
  "fireflies": { specks: "fireflies" },
  // fire
  "lava-sea": { specks: "sparks" },
  "bonfire": { specks: "sparks" },
  // dry ground
  "canyon": { specks: "dust" },
  "badlands": { specks: "dust" },
  "desert-night": { specks: "dust" },
  "agave-field": { specks: "dust" },
  // cold
  "frosted-forest": { specks: "snow" },
  "frosted-hills": { specks: "snow" },
  "snow": { specks: "snow" },
  "snowy-shore": { specks: "snow" },
  "pink-peak": { specks: "snow" },
  "ice-cave": { specks: "frost" },
  // underground
  "cave": { specks: "grit" },
  "cavern": { specks: "grit" },
  "crystal-cave": { specks: "grit" },
  "green-cave": { specks: "grit" },
  "sea-cave": { specks: "grit" },
  "carved-tunnel": { specks: "grit" },
  "cave-painting": { specks: "grit" },
  // under water
  "shallows": { specks: "plankton" },
  "jellyfish": { specks: "plankton" },
};

// Each value is a [from, to] range that every speck picks from.
//   shape  how one is drawn (SHAPES below)
//   size   radius in px; most are near the small end
//   alpha  strength at its brightest
//   vx, vy drift in px per second (negative vy rises)
//   sway   how far it wanders from side to side, in px
//   pulse  seconds for one slow brighten-and-dim
//   spin   turns per minute, either way
//   core   a second, hotter colour in the middle; these stay in sharp focus
//   cools  fades out as it climbs
//   blinks goes dark between pulses
//   haze   colour of the mist, smoke or blown dust low in the picture (a
//          habitat with sunbeams takes their colour); clear air has none
const KINDS = {
  pollen: { shape: "clump", color: "255, 240, 185", size: [2, 5], alpha: [0.3, 0.6], vx: [2, 7], vy: [-7, -2], sway: [8, 22], pulse: [6, 11], spin: [0.5, 2] },
  sparks: { shape: "sliver", haze: "150, 92, 84", color: "255, 138, 48", core: "255, 240, 196", size: [2.4, 4.8], alpha: [0.8, 1], vx: [-3, 5], vy: [-28, -13], sway: [5, 14], pulse: [1.4, 3.2], spin: [3, 11], cools: true },
  dust: { shape: "crumb", haze: "236, 196, 150", color: "255, 222, 180", size: [1.6, 4.5], alpha: [0.25, 0.5], vx: [9, 22], vy: [-2, 2], sway: [3, 9], pulse: [5, 9], spin: [1, 5] },
  snow: { shape: "snowflake", haze: "236, 244, 250", color: "255, 255, 255", size: [2.4, 6], alpha: [0.38, 0.68], vx: [-4, 3], vy: [10, 20], sway: [8, 20], pulse: [9, 15], spin: [1, 4] },
  frost: { shape: "chip", haze: "150, 200, 236", color: "214, 238, 255", size: [1.4, 3.6], alpha: [0.28, 0.55], vx: [-2, 3], vy: [2, 6], sway: [5, 12], pulse: [3, 7], spin: [1, 4] },
  grit: { shape: "crumb", haze: "200, 170, 128", color: "255, 226, 170", size: [2, 5.4], alpha: [0.25, 0.5], vx: [-3, 3], vy: [-3, 2], sway: [5, 14], pulse: [6, 12], spin: [0.5, 2] },
  plankton: { shape: "crumb", haze: "120, 200, 214", color: "214, 248, 255", size: [1.5, 4], alpha: [0.22, 0.45], vx: [-3, 3], vy: [-4, 3], sway: [6, 16], pulse: [6, 12], spin: [0.5, 2] },
  petals: { shape: "petal", color: "255, 214, 226", size: [2.8, 5.6], alpha: [0.4, 0.7], vx: [-9, -2], vy: [9, 17], sway: [10, 24], pulse: [9, 15], spin: [2, 6] },
  leaves: { shape: "leaf", color: "226, 142, 62", size: [3, 6], alpha: [0.4, 0.7], vx: [-6, 3], vy: [9, 18], sway: [12, 28], pulse: [9, 15], spin: [2, 6] },
  fireflies: { shape: "glow", haze: "120, 160, 110", color: "214, 255, 120", size: [3, 5.5], alpha: [0.45, 0.8], vx: [-4, 4], vy: [-4, 3], sway: [10, 26], pulse: [4, 9], spin: [0, 0], blinks: true },
};

const FRAME_MS = 1000 / 30;          // slow specks don't need more, and it saves battery
const EDGE = 34;                     // they wrap around just outside the picture
const still = matchMedia("(prefers-reduced-motion: reduce)");
const between = ([lo, hi]) => lo + Math.random() * (hi - lo);
const wrap = (v, size) => ((v % size) + size) % size;

// Each draws one speck around 0,0, about 1 unit in radius. Every call comes
// out different, so no two are quite alike.
const SHAPES = {
  // A soft, lumpy crumb. Never much longer than it is wide: at this size a
  // thin or curved shape stops reading as dust and turns into a line.
  crumb(g, size = 1) {
    const points = 7 + Math.floor(Math.random() * 3);
    const squash = between([0.78, 1]);
    const at = Array.from({ length: points }, (_, i) => {
      const turn = ((i + between([-0.25, 0.25])) / points) * Math.PI * 2;
      const far = size * between([0.55, 1]);
      return [Math.cos(turn) * far, Math.sin(turn) * far * squash];
    });
    const middle = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    g.beginPath();
    g.moveTo(...middle(at.at(-1), at[0]));
    at.forEach((p, i) => g.quadraticCurveTo(...p, ...middle(p, at[(i + 1) % points])));
    g.fill();
    if (size === 1 && Math.random() < 0.6) {       // a smaller bit stuck to its side
      const turn = Math.random() * Math.PI * 2;
      g.save();
      g.translate(Math.cos(turn) * 0.5, Math.sin(turn) * 0.5);
      SHAPES.crumb(g, between([0.35, 0.55]));
      g.restore();
    }
  },
  // A chip of ice: straight edges, uneven corners.
  chip(g, squash = between([0.78, 1])) {
    const corners = 5 + Math.floor(Math.random() * 3);
    g.beginPath();
    for (let i = 0; i < corners; i++) {
      const turn = ((i + between([-0.28, 0.28])) / corners) * Math.PI * 2;
      const far = between([0.62, 1]);
      g.lineTo(Math.cos(turn) * far, Math.sin(turn) * far * squash);
    }
    g.closePath();
    g.fill();
  },
  // A spark: a jagged splinter, longer than it is wide.
  sliver(g) {
    SHAPES.chip(g, between([0.4, 0.75]));
  },
  // A few grains stuck together.
  clump(g) {
    const grains = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < grains; i++) {
      const turn = ((i + between([-0.2, 0.2])) / grains) * Math.PI * 2;
      g.save();
      g.translate(Math.cos(turn) * 0.34, Math.sin(turn) * 0.34);
      SHAPES.crumb(g, between([0.45, 0.7]));
      g.restore();
    }
  },
  // Half-melted crystals: a lumpy middle with short, uneven arms.
  snowflake(g) {
    SHAPES.crumb(g, 0.95);
    const arms = 5 + Math.floor(Math.random() * 2);
    for (let i = 0; i < arms; i++) {
      const turn = ((i + between([-0.38, 0.38])) / arms) * Math.PI * 2;
      const far = between([0.45, 0.95]);
      g.lineWidth = between([0.2, 0.42]);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(turn) * far, Math.sin(turn) * far);
      g.stroke();
    }
  },
  // Cherry petal: a lopsided drop with a nick in its wide end.
  petal(g) {
    const fat = between([0.62, 0.85]);
    g.beginPath();
    g.moveTo(-0.95, 0);
    g.bezierCurveTo(-0.4, -fat, 0.6, -fat * between([0.9, 1.3]), 0.95, -0.25);
    g.lineTo(0.7, between([-0.05, 0.05]));
    g.lineTo(0.9, 0.28);
    g.bezierCurveTo(0.5, fat, -0.4, fat * between([0.7, 1]), -0.95, 0);
    g.fill();
  },
  // Small dry leaf: broad near the stalk, drawn out to a tip.
  leaf(g) {
    const top = between([0.62, 0.85]), under = between([0.62, 0.85]);
    g.beginPath();
    g.moveTo(-0.75, 0);
    g.bezierCurveTo(-0.6, -top, 0.25, -top, 0.95, between([-0.12, 0.12]));
    g.bezierCurveTo(0.25, under, -0.6, under, -0.75, 0);
    g.fill();
    g.lineWidth = 0.14;
    g.beginPath();
    g.moveTo(-0.75, 0);
    g.lineTo(-1.05, between([-0.12, 0.12]));
    g.stroke();
  },
  // A firefly is the one thing here that really is a round light.
  glow(g) {
    g.beginPath();
    g.arc(0, 0, 0.3, 0, Math.PI * 2);
    g.fill();
  },
};

/** Draws one speck, once; `blur` (0 to 1) puts it out of focus. */
function speck({ shape, color, core }, blur, near) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.translate(32, 32);
  g.scale(near ? 10 : 18, near ? 10 : 18);    // room for the wide blur of a near one
  g.lineCap = "round";
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  g.shadowColor = `rgba(${color}, 0.9)`;
  if (core) {                                  // crisp, white-hot in the middle
    g.shadowBlur = 3;
    SHAPES[shape](g);
    g.shadowBlur = 0;
    g.scale(0.7, 0.7);
    g.fillStyle = `rgb(${core})`;
    SHAPES[shape](g);
    return c;
  }
  g.shadowBlur = 5 + blur * 14;
  g.globalAlpha = 1 - blur * 0.6;
  SHAPES[shape](g);
  return c;
}

// Five shafts fanning out from the light, none the same: degrees off the aim,
// width in degrees, strength. Wide screens fan them out, phones draw them in.
const SHAFTS = [[-31, 5, 0.6], [-17, 9, 1], [-5, 3.5, 0.7], [8, 12, 0.85], [25, 6, 0.55]];

/** Soft shafts of light; they brighten and dim very slowly (field.css). */
function sunbeams({ from, aim, color, strength }, spread) {
  const box = document.createElement("div");
  box.className = "hero-beams";
  box.setAttribute("aria-hidden", "true");
  box.style.setProperty("--from", `${from[0]}% ${from[1]}%`);
  box.style.setProperty("--light", color);
  for (const [off, across, share] of SHAFTS) {
    const width = across * Math.min(1, spread + 0.1);
    const shaft = document.createElement("i");
    shaft.style.setProperty("--start", `${aim + off * spread + between([-2, 2]) - width / 2}deg`);
    shaft.style.setProperty("--wide", `${width}deg`);
    shaft.style.setProperty("--glow", (strength * share).toFixed(3));
    shaft.style.animationDuration = `${between([9, 16]).toFixed(1)}s`;
    shaft.style.animationDelay = `${between([-16, 0]).toFixed(1)}s`;
    box.append(shaft);
  }
  return box;
}

/** Two wide banks of haze that slide past each other (field.css). */
function haze(color) {
  const box = document.createElement("div");
  box.className = "hero-haze";
  box.setAttribute("aria-hidden", "true");
  box.style.setProperty("--haze", color);
  for (let i = 0; i < 2; i++) {
    const bank = document.createElement("i");
    bank.style.animationDelay = `${between([-40, 0]).toFixed(1)}s`;
    box.append(bank);
  }
  return box;
}

/** How far off a speck is. Most are in the middle distance; far ones are small,
    faint and slow, and a few drift past close by, large and out of focus.
    Sparks have no close ones: they stay crisp. */
function depth(i, kind) {
  if (i % 8 === 0 && !kind.core) return { near: true, size: 3, fade: 0.38, speed: 1.7, blur: 1 };
  if (i % 8 < 4) return { size: 0.62, fade: 0.7, speed: 0.55, blur: 0.15 };
  return { size: 1.08, fade: 1, speed: 1, blur: Math.random() ** 2 };
}

/** Gives a .hero-slide the air of its habitat, replacing any it had. */
export function setParticles(slide, habitat) {
  slide.querySelectorAll(".hero-particles, .hero-beams, .hero-haze").forEach((el) => el.remove());
  const air = HABITATS[habitat];
  if (!air) return;
  const photo = slide.querySelector(".hero-photo");
  if (air.beams) photo.after(sunbeams(air.beams, slide.clientWidth > slide.clientHeight ? 1.4 : 0.55));
  const kind = KINDS[air.specks];
  const mist = air.beams?.color ?? kind?.haze;
  if (mist) photo.after(haze(mist));
  if (!kind || still.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  (slide.querySelector(".hero-beams") ?? slide.querySelector(".hero-haze") ?? photo).after(canvas);
  const ctx = canvas.getContext("2d");

  // 16 on a phone (the Pokémon hides a few), up to 22 across a wide screen.
  const count = Math.round(Math.min(22, Math.max(16, slide.clientWidth / 60)));
  const specks = Array.from({ length: count }, (_, i) => {
    const far = depth(i, kind);
    return {
      x: Math.random(), y: Math.random(),
      stamp: speck(kind, far.blur, far.near),
      size: far.size * (kind.size[0] + (kind.size[1] - kind.size[0]) * Math.random() ** 1.6),
      alpha: far.fade * between(kind.alpha),
      vx: far.speed * between(kind.vx), vy: far.speed * between(kind.vy),
      sway: far.speed * between(kind.sway), swaySecs: between([7, 13]),
      spin: between(kind.spin) * (Math.random() < 0.5 ? -1 : 1), tumble: between([5, 12]),
      pulse: between(kind.pulse), phase: Math.random() * Math.PI * 2,
    };
  });

  let w = 0, h = 0, dpr = 1, time = 0, last = 0, frame = 0;

  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of specks) {
      // Two swings that never line up, so nothing moves in a neat wave.
      const beat = (time / s.swaySecs) * Math.PI * 2 + s.phase;
      const sway = s.sway * (0.7 * Math.sin(beat) + 0.3 * Math.sin(beat * 2.7 + s.phase * 3));
      const x = wrap(s.x * w + s.vx * time + sway, w + EDGE * 2) - EDGE;
      const y = wrap(s.y * h + s.vy * time, h + EDGE * 2) - EDGE;
      const pulse = Math.sin((time / s.pulse) * Math.PI * 2 + s.phase);
      let a = s.alpha * (kind.blinks ? Math.max(0, pulse) ** 1.5 : 0.65 + 0.35 * pulse);
      if (kind.cools) a *= Math.min(1, Math.max(0, y / h) * 2.5);   // sparks die out as they climb
      ctx.globalAlpha = a;
      ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
      ctx.rotate(s.phase + (time / 60) * s.spin * Math.PI * 2);
      ctx.scale(1, 0.88 + 0.12 * Math.cos((time / s.tumble) * Math.PI * 2 + s.phase));   // tips a little as it turns
      const r = s.size * (32 / 18);              // the stamp has room around it for the blur
      ctx.drawImage(s.stamp, -r, -r, r * 2, r * 2);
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
    dpr = Math.min(devicePixelRatio || 1, kind.core ? 3 : 2);   // full sharpness for sparks
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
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
