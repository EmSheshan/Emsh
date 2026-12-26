// particles.js — what hangs in the air of a habitat photo: a few faint specks
// (pollen in the woods, embers over lava) and, where the photo's own light
// calls for it, soft sunbeams. Used by every hero (hub.js, field.js,
// field-card.js); styled by .hero-particles and .hero-beams in field.css.
//
// Both sit just above the photo, so the Pokémon and all text are in front.
// The specks rest while scrolled away or in a hidden tab. For people who ask
// for reduced motion there are no specks, and the sunbeams hold still.

// Photo name (environments/<name>.jpg) -> what's in its air. A habitat that
// isn't listed stays as it is.
//   specks  one of KINDS below
//   beams   from: where the light comes from, in % of the picture (well
//           above it, so the shafts run nearly side by side); aim: which way it falls (180 = straight down, less = to the
//           right); color; strength
const HABITATS = {
  "bluebell-woods": { specks: "pollen", beams: { from: [30, -70], aim: 165, color: "255, 238, 196", strength: 0.6 } },
  "sunlit-sea": { specks: "plankton", beams: { from: [48, -70], aim: 180, color: "205, 246, 255", strength: 0.42 } },
  "lava-sea": { specks: "embers" },
  "canyon": { specks: "dust" },
  "frosted-forest": { specks: "snow" },
  "cave": { specks: "lint" },
};

// Each value is a [from, to] range that every speck picks from.
//   shape  how one is drawn (SHAPES below)
//   size   radius in px; most are near the small end
//   alpha  strength at its brightest
//   vx, vy drift in px per second (negative vy rises)
//   sway   how far it wanders from side to side, in px
//   pulse  seconds for one slow brighten-and-dim
//   spin   turns per minute, either way
const KINDS = {
  pollen: { shape: "clump", color: "255, 240, 185", size: [2, 5.5], alpha: [0.4, 0.8], vx: [2, 7], vy: [-7, -2], sway: [8, 22], pulse: [6, 11], spin: [0.5, 2] },
  embers: { shape: "flake", color: "255, 184, 104", size: [2, 5.5], alpha: [0.75, 1], vx: [-3, 5], vy: [-26, -12], sway: [5, 14], pulse: [2.5, 5], spin: [2, 9], cools: true },
  dust: { shape: "grain", color: "255, 222, 180", size: [1.6, 5], alpha: [0.35, 0.7], vx: [9, 22], vy: [-2, 2], sway: [3, 9], pulse: [5, 9], spin: [1, 5] },
  snow: { shape: "snowflake", color: "255, 255, 255", size: [2.5, 6.7], alpha: [0.5, 0.9], vx: [-4, 3], vy: [10, 20], sway: [8, 20], pulse: [9, 15], spin: [1, 4] },
  lint: { shape: "fibre", color: "255, 226, 170", size: [2.2, 6], alpha: [0.35, 0.65], vx: [-3, 3], vy: [-3, 2], sway: [5, 14], pulse: [6, 12], spin: [0.5, 2] },
  plankton: { shape: "grain", color: "214, 248, 255", size: [1.5, 4.3], alpha: [0.3, 0.6], vx: [-3, 3], vy: [-4, 3], sway: [6, 16], pulse: [6, 12], spin: [0.5, 2] },
};

const FRAME_MS = 1000 / 30;          // slow specks don't need more, and it saves battery
const EDGE = 12;                     // they wrap around just outside the picture
const still = matchMedia("(prefers-reduced-motion: reduce)");
const between = ([lo, hi]) => lo + Math.random() * (hi - lo);
const wrap = (v, size) => ((v % size) + size) % size;

// Each draws one speck around 0,0, about 1 unit in radius. Every call comes
// out different, so no two are quite alike.
const SHAPES = {
  // Torn-edged chip: corners at uneven angles and distances.
  grain(g, squash = between([0.5, 0.95])) {
    const corners = 5 + Math.floor(Math.random() * 3);
    g.beginPath();
    for (let i = 0; i < corners; i++) {
      const turn = ((i + between([-0.32, 0.32])) / corners) * Math.PI * 2;
      const far = between([0.5, 1]);
      g.lineTo(Math.cos(turn) * far, Math.sin(turn) * far * squash);
    }
    g.closePath();
    g.fill();
  },
  // A thin curl of ash, longer than it is wide.
  flake(g) {
    SHAPES.grain(g, between([0.25, 0.6]));
  },
  // A few grains stuck together.
  clump(g) {
    const grains = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < grains; i++) {
      g.beginPath();
      g.ellipse(between([-0.5, 0.5]), between([-0.45, 0.45]), between([0.25, 0.5]), between([0.2, 0.4]), between([0, Math.PI]), 0, Math.PI * 2);
      g.fill();
    }
  },
  // Broken, half-melted crystals: a lumpy middle with uneven arms.
  snowflake(g) {
    SHAPES.clump(g);
    const arms = 4 + Math.floor(Math.random() * 3);
    g.lineWidth = 0.17;
    for (let i = 0; i < arms; i++) {
      const turn = ((i + between([-0.25, 0.25])) / arms) * Math.PI * 2;
      const far = between([0.55, 1]);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(turn) * far, Math.sin(turn) * far);
      g.stroke();
    }
  },
  // Cave air: mostly chips of grit, with the odd short bent thread.
  fibre(g) {
    if (Math.random() < 0.6) return SHAPES.grain(g);
    g.lineWidth = 0.22;
    g.beginPath();
    g.moveTo(-0.95, between([-0.4, 0.4]));
    g.quadraticCurveTo(between([-0.3, 0.3]), between([-0.9, 0.9]), 0.95, between([-0.4, 0.4]));
    g.stroke();
  },
};

/** Draws one speck, once; `blur` (0 to 1) puts it out of focus. */
function speck({ shape, color }, blur) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.translate(32, 32);
  g.scale(18, 18);
  g.lineCap = "round";
  g.fillStyle = g.strokeStyle = `rgb(${color})`;
  g.shadowColor = `rgba(${color}, 0.9)`;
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

/** Gives a .hero-slide the air of its habitat, replacing any it had. */
export function setParticles(slide, habitat) {
  slide.querySelectorAll(".hero-particles, .hero-beams").forEach((el) => el.remove());
  const air = HABITATS[habitat];
  if (!air) return;
  const photo = slide.querySelector(".hero-photo");
  if (air.beams) photo.after(sunbeams(air.beams, slide.clientWidth > slide.clientHeight ? 1.4 : 0.55));
  const kind = KINDS[air.specks];
  if (!kind || still.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  (slide.querySelector(".hero-beams") ?? photo).after(canvas);
  const ctx = canvas.getContext("2d");

  // 16 on a phone (the Pokémon hides a few), up to 22 across a wide screen.
  const count = Math.round(Math.min(22, Math.max(16, slide.clientWidth / 60)));
  const specks = Array.from({ length: count }, () => ({
    x: Math.random(), y: Math.random(),
    stamp: speck(kind, Math.random() ** 2),
    size: kind.size[0] + (kind.size[1] - kind.size[0]) * Math.random() ** 1.6, alpha: between(kind.alpha),
    vx: between(kind.vx), vy: between(kind.vy),
    sway: between(kind.sway), swaySecs: between([7, 13]),
    spin: between(kind.spin) * (Math.random() < 0.5 ? -1 : 1), tumble: between([5, 12]),
    pulse: between(kind.pulse), phase: Math.random() * Math.PI * 2,
  }));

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
      let a = s.alpha * (0.65 + 0.35 * Math.sin((time / s.pulse) * Math.PI * 2 + s.phase));
      if (kind.cools) a *= Math.min(1, Math.max(0, y / h) * 2.5);   // embers die out as they climb
      ctx.globalAlpha = a;
      ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
      ctx.rotate(s.phase + (time / 60) * s.spin * Math.PI * 2);
      ctx.scale(1, 0.75 + 0.25 * Math.cos((time / s.tumble) * Math.PI * 2 + s.phase));   // tips as it turns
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
    dpr = Math.min(devicePixelRatio || 1, 2);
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
