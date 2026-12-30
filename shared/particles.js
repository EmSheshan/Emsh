// particles.js — what hangs in the air of a habitat photo: a few faint specks
// (pollen in the woods, sparks over lava, bubbles under water, dust elsewhere) and, where the photo's own light
// calls for it, soft sunbeams and a slow haze. Used by every hero (hub.js, field.js,
// field-card.js); styled by .hero-particles, .hero-beams and .hero-haze in field.css.
//
// Both sit just above the photo, so the Pokémon and all text are in front.
// The specks rest while scrolled away or in a hidden tab. For people who ask
// for reduced motion there are no specks, and the sunbeams and haze hold still.

// Photo name (environments/<name>.jpg) -> what's in its air. A habitat that
// isn't listed gets PLAIN_AIR (Smeltmor's and Pyrant's peaks too: Emsh wants
// no snow on them).
//   specks  one of KINDS below
//   also    a second kind, just a few of them
//   beams   from: where the light comes from, in % of the picture (well
//           above it, so the shafts run nearly side by side); aim: which way it falls (180 = straight down, less = to the
//           right); color; strength (bright photos need more). They suit
//           leaves, cloud, mist and water, not a plain clear sky or night
const HABITATS = {
  // sun through leaves or water
  "bluebell-woods": { specks: "pollen", beams: { from: [30, -70], aim: 165, color: "255, 238, 196", strength: 0.5 } },
  "bamboo": { specks: "pollen", beams: { from: [52, -70], aim: 180, color: "240, 255, 190", strength: 0.36 } },
  "forest": { specks: "pollen", beams: { from: [80, -70], aim: 193, color: "214, 255, 226", strength: 0.34 } },
  "jungle": { specks: "pollen", beams: { from: [45, -70], aim: 178, color: "244, 255, 226", strength: 0.32 } },
  "dark-jungle": { specks: "pollen", beams: { from: [78, -70], aim: 192, color: "170, 235, 235", strength: 0.24 } },
  "sunlit-sea": { specks: "plankton", also: "bubbles", beams: { from: [48, -70], aim: 180, color: "205, 246, 255", strength: 0.36 } },
  // fields and gardens
  "meadow": { specks: "pollen" },
  "cloudy-peaks": { specks: "pollen", beams: { from: [35, -70], aim: 176, color: "214, 230, 250", strength: 0.42 } },
  "farm": { specks: "pollen", beams: { from: [50, -70], aim: 180, color: "255, 244, 206", strength: 0.42 } },
  "wheat-field": { specks: "pollen", beams: { from: [62, -70], aim: 184, color: "255, 240, 200", strength: 0.42 } },
  "desert-rain": { specks: "pollen" },
  "vegetable-garden": { specks: "pollen", beams: { from: [30, -70], aim: 170, color: "246, 255, 214", strength: 0.42 } },
  "standing-stones": { specks: "pollen" },
  "rocky-plain": { specks: "pollen" },
  "marsh": { specks: "pollen", beams: { from: [40, -70], aim: 176, color: "255, 230, 186", strength: 0.46 } },
  "lotus": { specks: "pollen", beams: { from: [65, -70], aim: 186, color: "206, 246, 226", strength: 0.32 } },
  "mossy-pond": { specks: "pollen", beams: { from: [35, -70], aim: 172, color: "240, 255, 200", strength: 0.44 } },
  "pine-path": { specks: "pollen", beams: { from: [35, -70], aim: 172, color: "255, 232, 196", strength: 0.42 } },
  "jungle-pyramid": { specks: "pollen", beams: { from: [70, -70], aim: 188, color: "226, 244, 255", strength: 0.36 } },
  "autumn-trees": { specks: "pollen", beams: { from: [62, -70], aim: 185, color: "255, 232, 190", strength: 0.46 } },
  "sakura-canal": { specks: "pollen", beams: { from: [48, -70], aim: 180, color: "255, 236, 238", strength: 0.4 } },
  "dusk-pines": { specks: "pollen" },
  "gray-forest": { specks: "pollen" },
  "misty-forest": { specks: "pollen", beams: { from: [55, -70], aim: 182, color: "150, 196, 222", strength: 0.26 } },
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
  "frosted-forest": { specks: "snow", beams: { from: [66, -70], aim: 186, color: "226, 242, 255", strength: 0.42 } },
  "snow": { specks: "snow" },
  "snowy-shore": { specks: "snow" },
  "ice-cave": { specks: "frost" },
  // underground
  "cave": { specks: "grit" },
  "murk": { specks: "spores", also: "bubbles", beams: { from: [40, -70], aim: 176, color: "206, 226, 170", strength: 0.34 } },
  "cavern": { specks: "grit" },
  "crystal-cave": { specks: "grit" },
  "green-cave": { specks: "grit", beams: { from: [48, -70], aim: 180, color: "232, 248, 226", strength: 0.36 } },
  "sea-cave": { specks: "grit" },
  "carved-tunnel": { specks: "grit" },
  "cave-painting": { specks: "grit" },
  // under water
  "jellyfish": { specks: "plankton", also: "bubbles" },
};

// Every other photo: just a little soft dust.
const PLAIN_AIR = { specks: "motes" };

// Each value is a [from, to] range that every speck picks from.
//   shape  how one is drawn (SHAPES below)
//   size   radius in px; most are near the small end
//   alpha  strength at its brightest
//   vx, vy drift in px per second (negative vy rises)
//   sway   how far it wanders from side to side, in px
//   pulse  seconds for one slow brighten-and-dim
//   spin   turns per minute, either way
//   core   a second, brighter colour in the middle; these stay in sharp focus
//   soft   blurred all through, with no hard edge at any distance
//   cools  fades out as it climbs
//   wobbles its skin warps and it bobs as it rises; it never turns, so its
//          glint stays on top
//   blinks goes dark between pulses
//   haze   colour of the mist, smoke or blown dust low in the picture (a
//          habitat with sunbeams takes their colour); clear air has none
const KINDS = {
  pollen: { shape: "clump", color: "255, 240, 185", size: [2, 5], alpha: [0.3, 0.6], vx: [2, 7], vy: [-7, -2], sway: [8, 22], pulse: [6, 11], spin: [0.5, 2] },
  sparks: { shape: "sliver", haze: "150, 92, 84", color: "255, 98, 18", core: "255, 176, 72", size: [2.1, 3.6], alpha: [0.85, 1], vx: [-8, 14], vy: [-92, -46], sway: [6, 18], pulse: [0.7, 1.8], spin: [8, 26], cools: true },
  dust: { shape: "crumb", soft: true, haze: "236, 196, 150", color: "255, 222, 180", size: [2.2, 5.6], alpha: [0.32, 0.62], vx: [9, 22], vy: [-2, 2], sway: [3, 9], pulse: [5, 9], spin: [1, 5] },
  motes: { shape: "crumb", soft: true, color: "240, 234, 224", size: [2, 5], alpha: [0.3, 0.58], vx: [2, 8], vy: [-4, 2], sway: [6, 16], pulse: [6, 12], spin: [0.5, 2] },
  snow: { shape: "snowflake", haze: "236, 244, 250", color: "255, 255, 255", size: [2.4, 6], alpha: [0.38, 0.68], vx: [-4, 3], vy: [10, 20], sway: [8, 20], pulse: [9, 15], spin: [1, 4] },
  frost: { shape: "chip", haze: "150, 200, 236", color: "214, 238, 255", size: [1.4, 3.6], alpha: [0.28, 0.55], vx: [-2, 3], vy: [2, 6], sway: [5, 12], pulse: [3, 7], spin: [1, 4] },
  grit: { shape: "crumb", soft: true, haze: "200, 170, 128", color: "255, 226, 170", size: [2.2, 5.6], alpha: [0.32, 0.62], vx: [-3, 3], vy: [-3, 2], sway: [5, 14], pulse: [6, 12], spin: [0.5, 2] },
  plankton: { shape: "crumb", haze: "120, 200, 214", color: "214, 248, 255", size: [1.5, 4], alpha: [0.22, 0.45], vx: [-3, 3], vy: [-4, 3], sway: [6, 16], pulse: [6, 12], spin: [0.5, 2] },
  spores: { shape: "clump", haze: "134, 156, 104", color: "214, 228, 168", size: [1.8, 4.8], alpha: [0.28, 0.55], vx: [-3, 4], vy: [-6, -1], sway: [8, 20], pulse: [7, 13], spin: [0.5, 2] },
  bubbles: { shape: "bubble", color: "226, 248, 255", size: [2.8, 7.5], alpha: [0.65, 1], vx: [-2, 2], vy: [-34, -15], sway: [4, 11], pulse: [5, 9], spin: [0, 0], wobbles: true },
  fireflies: { shape: "glow", haze: "120, 160, 110", color: "214, 255, 120", size: [3, 5.5], alpha: [0.45, 0.8], vx: [-4, 4], vy: [-4, 3], sway: [10, 26], pulse: [4, 9], spin: [0, 0], blinks: true },
};

const FRAME_MS = 1000 / 30;          // slow specks don't need more, and it saves battery (sparks get every frame)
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
  // A bubble: a thin uneven skin, a faint filling and a glint, a little squashed.
  bubble(g) {
    g.scale(1, between([0.88, 0.98]));
    g.lineWidth = 0.2;
    for (const [from, to, strength] of [[0, 2, 0.45], [0.95, 1.65, 0.5], [0.05, 0.5, 0.35]]) {
      g.save();
      g.globalAlpha *= strength;
      g.beginPath();
      g.arc(0, 0, 0.9, from * Math.PI, to * Math.PI);
      g.stroke();
      g.restore();
    }
    g.save();
    g.globalAlpha *= 0.12;
    g.beginPath();
    g.arc(0, 0, 0.86, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.beginPath();
    g.ellipse(-0.36, -0.4, 0.2, 0.12, -0.8, 0, Math.PI * 2);
    g.fill();
  },
  // A firefly is the one thing here that really is a round light.
  glow(g) {
    g.beginPath();
    g.arc(0, 0, 0.3, 0, Math.PI * 2);
    g.fill();
  },
};

/** Draws one speck, once; `blur` (0 to 1) puts it out of focus. */
function speck({ shape, color, core, soft, wobbles }, blur, near) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.translate(32, 32);
  g.scale(near ? 10 : 18, near ? 10 : 18);    // room for the wide blur of a near one
  g.lineCap = "round";
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  g.shadowColor = `rgba(${color}, 0.9)`;
  if (core) {                                  // crisp, brighter in the middle
    g.shadowBlur = 3;
    SHAPES[shape](g);
    g.shadowBlur = 0;
    g.scale(0.7, 0.7);
    g.fillStyle = `rgb(${core})`;
    SHAPES[shape](g);
    return c;
  }
  if (soft) {                                  // only its blur: the shape itself is drawn off the canvas
    g.setTransform(10, 0, 0, 10, 32 - 200, 32);
    g.shadowOffsetX = 200;
    g.shadowColor = `rgb(${color})`;
    g.shadowBlur = 9 + blur * 6;
    SHAPES[shape](g);
    return c;
  }
  if (wobbles) {                               // a bubble's blur alone, light enough to keep it hollow
    const zoom = near ? 10 : 18;
    g.setTransform(zoom, 0, 0, zoom, 32 - 200, 32);
    g.shadowOffsetX = 200;
    g.shadowColor = `rgb(${color})`;
    g.shadowBlur = 7 + blur * 3;
    SHAPES[shape](g);
    return c;
  }
  g.shadowBlur = 5 + blur * 14;
  g.globalAlpha = 1 - blur * 0.6;
  SHAPES[shape](g);
  return c;
}

// Five wide shafts fanning out from the light, none the same: degrees off the
// aim, width in degrees, strength. Wide screens fan them out, phones draw them in.
const SHAFTS = [[-32, 11, 0.6], [-17, 18, 0.95], [-3, 9, 0.75], [11, 21, 0.85], [28, 13, 0.6]];

// How bright a shaft is from one side to the other: a slow swell and fall, so
// it has no edge you can point at.
const SWELL = [[0, 0], [0.12, 0.05], [0.26, 0.28], [0.4, 0.78], [0.5, 1], [0.62, 0.76], [0.76, 0.3], [0.89, 0.06], [1, 0]];

/** Soft shafts of light; they brighten and dim very slowly (field.css). */
function sunbeams({ from, aim, color, strength }, spread) {
  const box = document.createElement("div");
  box.className = "hero-beams";
  box.setAttribute("aria-hidden", "true");
  for (const [off, across, share] of SHAFTS) {
    const width = across * Math.min(1, spread + 0.15);
    const start = aim + off * spread + between([-2, 2]) - width / 2;
    const stops = SWELL.map(([at, glow]) => `rgba(${color}, ${glow}) ${(at * width).toFixed(2)}deg`);
    const shaft = document.createElement("i");
    shaft.style.backgroundImage = `conic-gradient(from ${start.toFixed(2)}deg at ${from[0]}% ${from[1]}%, ${stops.join(", ")})`;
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

/** Gives a .hero-slide the air of its habitat, replacing any it had. The light
    (haze and sunbeams) and the drifting specks can also be set one at a time. */
export function setParticles(slide, habitat, only = null) {
  const drop = { light: ".hero-beams, .hero-haze", specks: ".hero-particles" }[only] ?? ".hero-particles, .hero-beams, .hero-haze";
  slide.querySelectorAll(drop).forEach((el) => el.remove());
  const air = habitat && (HABITATS[habitat] ?? PLAIN_AIR);
  if (!air) return;
  const photo = slide.querySelector(".hero-photo");
  if (only !== "specks" && air.beams) photo.after(sunbeams(air.beams, slide.clientWidth > slide.clientHeight ? 1.4 : 0.55));
  const kind = KINDS[air.specks];
  const mist = air.beams?.color ?? kind?.haze;
  if (only !== "specks" && mist) photo.after(haze(mist));
  if (only === "light" || !kind || still.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  (slide.querySelector(".hero-beams") ?? slide.querySelector(".hero-haze") ?? photo).after(canvas);
  const ctx = canvas.getContext("2d");

  // 16 on a phone (the Pokémon hides a few), up to 22 across a wide screen.
  const count = Math.round(Math.min(22, Math.max(16, slide.clientWidth / 60)));
  const some = (kind, many) => Array.from({ length: many }, (_, i) => {
    const far = depth(i, kind);
    return {
      kind,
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
  const specks = some(kind, count);
  if (air.also) specks.push(...some(KINDS[air.also], Math.round(count * 0.7)));

  let w = 0, h = 0, dpr = 1, time = 0, last = 0, frame = 0;

  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of specks) {
      // Two swings that never line up, so nothing moves in a neat wave.
      const beat = (time / s.swaySecs) * Math.PI * 2 + s.phase;
      const sway = s.sway * (0.7 * Math.sin(beat) + 0.3 * Math.sin(beat * 2.7 + s.phase * 3));
      const bob = s.kind.wobbles ? 2.2 * Math.sin(beat * 4.3) : 0;
      const x = wrap(s.x * w + s.vx * time + sway + bob, w + EDGE * 2) - EDGE;
      const y = wrap(s.y * h + s.vy * time, h + EDGE * 2) - EDGE;
      const pulse = Math.sin((time / s.pulse) * Math.PI * 2 + s.phase);
      let a = s.alpha * (s.kind.blinks ? Math.max(0, pulse) ** 1.5 : 0.65 + 0.35 * pulse);
      if (s.kind.cools) a *= Math.min(1, Math.max(0, y / h) * 2.5);   // sparks die out as they climb
      ctx.globalAlpha = a;
      ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
      if (s.kind.wobbles) {                    // squeezed along an axis that keeps turning, so it never warps the same way twice
        const warp = 0.13 * Math.sin(beat * 6.1) + 0.06 * Math.sin(beat * 9.7 + s.phase);
        const axis = beat * 1.3;
        ctx.rotate(axis);
        ctx.scale(1 + warp, 1 - warp);
        ctx.rotate(-axis);
      } else {
        ctx.rotate(s.phase + (time / 60) * s.spin * Math.PI * 2);
        ctx.scale(1, 0.88 + 0.12 * Math.cos((time / s.tumble) * Math.PI * 2 + s.phase));   // tips a little as it turns
      }
      const r = s.size * (s.kind.soft ? 32 / 10 : 32 / 18);   // the stamp has room around it for the blur
      ctx.drawImage(s.stamp, -r, -r, r * 2, r * 2);
    }
  };

  const tick = (now) => {
    if (!canvas.isConnected) return stop();
    if (still.matches) { stop(); canvas.remove(); return; }
    frame = requestAnimationFrame(tick);
    const passed = now - last;
    if (!kind.core && passed < FRAME_MS - 2) return;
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
