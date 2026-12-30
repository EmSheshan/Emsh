// swirl.js — the watercolor behind each Pokémon in a dex is still wet. The pointer
// stirs it, so its colours bend and swirl, and a click drops fresh paint that blooms
// outward. Left alone, it settles back into the picture it was.
//
// Each tile being stirred has a small grid of moving water (worked out here, not on the
// graphics card, as it is only some 1,400 points) that carries the painting along. One
// WebGL canvas, never on the page, draws whichever tiles are moving; the result is copied
// into the tile. Nothing runs, and nothing is loaded, until a tile is touched.

const TYPES = "normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy".split(" ");
const COLS = 6, CELL = [360, 300];   // how tools/paint-washes.py lays out the two sheets
const NX = 42, NY = 35, N = NX * NY;
const BLOOMS = 3, LIFE = 2.6;        // drops of paint at once in a tile, and seconds each lasts
const MOST = 6;                      // tiles moving at once

// What a type on its own blooms in: the paint next to it on the palette.
const NEIGHBOR = {
  normal: "ground", fire: "electric", water: "dragon", electric: "fire", grass: "bug", ice: "water",
  fighting: "fire", poison: "fairy", ground: "rock", flying: "ice", psychic: "fairy", bug: "grass",
  rock: "ground", ghost: "psychic", dragon: "water", dark: "ghost", steel: "ice", fairy: "psychic",
};

const VS = `#version 300 es
in vec2 a; out vec2 u; void main() { u = a; gl_Position = vec4(a * 2. - 1., 0, 1); }`;
const FS = `#version 300 es
precision highp float;
in vec2 u; out vec4 o;
uniform sampler2D one, bleed, two, flow;
uniform vec3 drop[${BLOOMS}];   // where, and how long ago
uniform float wide, seed;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
vec2 cell(vec2 p) { return .0238 + .9524 * p; }   // the part of the painting the stylesheet shows
void main() {
  vec2 v = vec2(u.x, 1. - u.y);
  vec2 d = texture(flow, v).rg;
  float moved = length(d);
  vec2 p = v + d;
  // wet edges are never smooth: the paper's grain pulls at whatever has moved
  p += (vec2(noise(p * 13. + seed), noise(p * 13. + seed + 9.)) - .5) * min(moved, .16) * .3;
  vec4 over = texture(bleed, cell(p));
  vec3 col = texture(one, cell(p)).rgb * (1. - over.a) + over.rgb;
  // Stirred paint dries in clouds, not flat.
  float grain = cloud(v * vec2(wide, 1.) * 4.6 + d * 2.5 + seed) - .47;
  col = pow(col, vec3(1. - grain * 1.1 * smoothstep(.01, .14, moved)));   // thicker paint is richer, not greyer
  for (int i = 0; i < ${BLOOMS}; i++) {
    float t = drop[i].z;
    if (t < 0.) continue;
    vec2 q = (v + d * .55 - drop[i].xy) * vec2(wide, 1.);
    float s = seed + drop[i].x * 7. + float(i);
    float ragged = (cloud(q * 3.2 + s) - .47) * .5 + (cloud(q * 10. + s) - .47) * .17;
    float in_ = .72 * (1. - exp(-t * 2.4)) - length(q) + ragged * min(1., t * 3.);   // how long ago the paint got here
    float dry = 1. - smoothstep(${(LIFE * 0.38).toFixed(2)}, ${LIFE.toFixed(2)}, t);
    float laid = smoothstep(-.004, .035, in_) * dry;
    float rim = smoothstep(-.01, .006, in_) * smoothstep(.085, .006, in_) * dry;
    float wet = smoothstep(-.13, -.01, in_) * (1. - laid) * dry;   // water running ahead of it, thinning the old paint
    vec3 paint = texture(two, cell(vec2(.5) + (p - drop[i].xy) * .9)).rgb;
    paint = pow(paint, vec3(1.12 - (cloud(q * 7. - s) - .47) * 1.5));
    paint = mix(paint, vec3(1), .38 * smoothstep(.1, .62, in_));   // palest where it fell
    col = mix(col, vec3(1), wet * .3);
    col = mix(col, paint, laid * .9);
    col = mix(col, pow(paint, vec3(2.4)), rim * .6);              // and gathers at its edge
  }
  o = vec4(col, 1);
}`;

const still = matchMedia("(prefers-reduced-motion: reduce)");
let gl, at, board, broken = false;
const sheets = {}, cells = new Map();

function open() {
  board = document.createElement("canvas");
  gl = board.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return false;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  at = Object.fromEntries(["one", "bleed", "two", "flow", "drop", "wide", "seed"].map((k) => [k, gl.getUniformLocation(program, k)]));
  ["one", "bleed", "two", "flow"].forEach((k, i) => gl.uniform1i(at[k], i));
  board.addEventListener("webglcontextlost", () => { broken = true; for (const t of [...tiles.values()]) t.end(); });
  return true;
}

/** One type's painting, cut from its sheet: only what is needed goes to the graphics card. */
function cell(sheet, type) {
  const key = `${sheet}/${type}`;
  if (!cells.has(key)) cells.set(key, (async () => {
    const img = await (sheets[sheet] ??= (async () => {
      const i = new Image();
      i.src = new URL(`../environments/painted/${sheet}.webp`, import.meta.url).href;
      await i.decode();
      return i;
    })());
    const n = Math.max(0, TYPES.indexOf(type)), [w, h] = CELL;
    const cut = document.createElement("canvas");
    cut.width = w;
    cut.height = h;
    cut.getContext("2d").drawImage(img, (n % COLS) * w, Math.floor(n / COLS) * h, w, h, 0, 0, w, h);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cut);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);   // stirred past its edge, the paint folds back in
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    return tex;
  })());
  return cells.get(key);
}

const tiles = new Map();   // the cards whose paint is moving

class Tile {
  constructor(card) {
    this.card = card;
    this.disc = card.querySelector(".disc");
    // Some tiles hang mirrored (tile.js); the pointer has to be mirrored with them.
    this.flip = (card.style.getPropertyValue("--mirror") || "1 1").trim().split(/\s+/).map(Number);
    const type = (n) => /--wash-(\w+)/.exec(card.style.getPropertyValue(n))?.[1] ?? "normal";
    this.types = [type("--w1"), type("--w2")];
    this.seed = Math.random() * 40;
    this.vx = new Float32Array(N); this.vy = new Float32Array(N);   // the water, in tile widths / heights a second
    this.dx = new Float32Array(N); this.dy = new Float32Array(N);   // how far the paint has been carried
    this.p = new Float32Array(N);
    this.out = new Float32Array(N * 2);
    this.wide = this.disc.clientWidth / this.disc.clientHeight || 1.2;
    this.drops = [];
    this.on = false;
    this.pointer = null;
    this.push = [0, 0];
    this.spin = Math.random() < 0.5 ? -1 : 1;
  }
  async start() {
    const [a, b] = this.types;
    this.tex = await Promise.all([cell("wash", a), cell("wash-bleed", b), cell("wash", a === b ? NEIGHBOR[a] : b)]);
    const w = this.disc.clientWidth, h = this.disc.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2, 420 / w);
    if (!w || broken) return this.end();
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ink";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g = this.canvas.getContext("2d", { alpha: false });
    this.flow = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.flow);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.draw();
    this.disc.append(this.canvas);
    wake();
  }
  /** Where a screen position falls in the tile, 0 to 1 across and down. */
  place(x, y) {
    const b = this.disc.getBoundingClientRect();
    const u = (x - b.left) / b.width, v = (y - b.top) / b.height;
    return [this.flip[0] < 0 ? 1 - u : u, this.flip[1] < 0 ? 1 - v : v];
  }
  move(x, y) {
    const now = this.place(x, y), was = this.pointer;
    if (was) { this.push[0] += now[0] - was[0]; this.push[1] += now[1] - was[1]; }
    this.pointer = now;
    this.on = true;
  }
  drop(x, y) {
    const [u, v] = this.place(x, y).map((n) => Math.max(0.12, Math.min(0.88, n)));
    this.drops.push({ x: u, y: v, age: 0 });
    if (this.drops.length > BLOOMS) this.drops.shift();
    // Small eddies around it, turning by turns one way and the other.
    const turn = Math.random() * 6.3;
    for (let k = 0; k < 4; k++) {
      const a = turn + k * 1.571;
      this.eddy(u + Math.cos(a) * 0.24 / this.wide, v + Math.sin(a) * 0.24, (k % 2 ? 1 : -1) * 1.5, 0.17);
    }
  }
  /** Turns the water around (x, y). */
  eddy(x, y, speed, size) {
    const { vx, vy, wide } = this;
    for (let j = 1, i = NX + 1; j < NY - 1; j++, i += 2) for (let k = 1; k < NX - 1; k++, i++) {
      const rx = (k / (NX - 1) - x) * wide, ry = j / (NY - 1) - y, r = (rx * rx + ry * ry) / (size * size);
      if (r > 7) continue;
      const f = speed * Math.exp(-r) / size;
      vx[i] -= ry * f / wide;
      vy[i] += rx * f;
    }
  }
  /** Moves the water on by dt seconds. True while anything still moves. */
  step(dt) {
    const { vx, vy, dx, dy, p, wide } = this;
    if (this.on && this.pointer) {
      const [x, y] = this.pointer, [px, py] = this.push, size = 0.2;
      // The pointer drags the water along with it...
      const cap = Math.min(1, 0.1 / (Math.hypot(px, py) || 1)) * 10;
      if (px || py) for (let j = 1, i = NX + 1; j < NY - 1; j++, i += 2) for (let k = 1; k < NX - 1; k++, i++) {
        const rx = (k / (NX - 1) - x) * wide, ry = j / (NY - 1) - y, r = (rx * rx + ry * ry) / (size * size);
        if (r > 7) continue;
        const f = Math.exp(-r) * cap;
        vx[i] += px * f;
        vy[i] += py * f;
      }
      // ...and while it rests there, slowly turns it.
      this.eddy(x, y, this.spin * 2.1 * dt, 0.3);
    }
    this.push[0] = this.push[1] = 0;
    // No water appears or vanishes: this is what turns pushes into swirls.
    const hx = 1 / (NX - 1), hy = 1 / (NY - 1), ax = 1 / (hx * hx * wide * wide), ay = 1 / (hy * hy), all = 2 * (ax + ay);
    for (let round = 0; round < 12; round++) {
      for (let j = 1; j < NY - 1; j++) for (let i = j * NX + 1, end = i + NX - 2; i < end; i++) {
        const div = (vx[i + 1] - vx[i - 1]) / (2 * hx) + (vy[i + NX] - vy[i - NX]) / (2 * hy);
        p[i] = (ax * (p[i - 1] + p[i + 1]) + ay * (p[i - NX] + p[i + NX]) - div) / all;
      }
      for (let k = 0; k < NX; k++) { p[k] = p[k + NX]; p[N - NX + k] = p[N - 2 * NX + k]; }
      for (let j = 0; j < NY; j++) { p[j * NX] = p[j * NX + 1]; p[j * NX + NX - 1] = p[j * NX + NX - 2]; }
    }
    for (let j = 1; j < NY - 1; j++) for (let i = j * NX + 1, end = i + NX - 2; i < end; i++) {
      vx[i] -= (p[i + 1] - p[i - 1]) / (2 * hx) / (wide * wide);
      vy[i] -= (p[i + NX] - p[i - NX]) / (2 * hy);
    }
    // The water carries itself and the paint; the paint slowly finds its place again.
    const slow = Math.exp(-dt * 1.5), back = Math.exp(-dt / (this.on || this.drops.length ? 3.2 : 0.8));
    const [nvx, nvy, ndx, ndy] = spare;
    let most = 0;
    for (let j = 0, i = 0; j < NY; j++) for (let k = 0; k < NX; k++, i++) {
      const mx = vx[i] * dt, my = vy[i] * dt;
      const x = Math.max(0, Math.min(NX - 1.001, k - mx * (NX - 1))), y = Math.max(0, Math.min(NY - 1.001, j - my * (NY - 1)));
      const kx = x | 0, ky = y | 0, fx = x - kx, fy = y - ky, c = ky * NX + kx;
      const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), e = (1 - fx) * fy, f = fx * fy;
      nvx[i] = (vx[c] * a + vx[c + 1] * b + vx[c + NX] * e + vx[c + NX + 1] * f) * slow;
      nvy[i] = (vy[c] * a + vy[c + 1] * b + vy[c + NX] * e + vy[c + NX + 1] * f) * slow;
      ndx[i] = (dx[c] * a + dx[c + 1] * b + dx[c + NX] * e + dx[c + NX + 1] * f - mx) * back;
      ndy[i] = (dy[c] * a + dy[c + 1] * b + dy[c + NX] * e + dy[c + NX + 1] * f - my) * back;
    }
    for (const d of this.drops) {
      const g = 0.34 * Math.exp(-d.age * 4) * dt;   // the drop shoves the old paint aside
      if (g > 1e-5) for (let j = 0, i = 0; j < NY; j++) for (let k = 0; k < NX; k++, i++) {
        const rx = (k * hx - d.x) * wide, ry = j * hy - d.y, f = g * Math.exp(-(rx * rx + ry * ry) * 9) * 4;
        ndx[i] -= rx * f / wide;
        ndy[i] -= ry * f;
      }
      d.age += dt;
    }
    this.drops = this.drops.filter((d) => d.age < LIFE);
    for (let i = 0; i < N; i++) most = Math.max(most, Math.abs(ndx[i]) + Math.abs(ndy[i]));
    spare = [vx, vy, dx, dy];
    [this.vx, this.vy, this.dx, this.dy] = [nvx, nvy, ndx, ndy];
    return this.on || this.drops.length > 0 || most > 0.006;
  }
  draw() {
    const { canvas, out, dx, dy } = this, w = canvas.width, h = canvas.height;
    if (board.width < w || board.height < h) { board.width = Math.max(w, board.width); board.height = Math.max(h, board.height); }
    gl.viewport(0, board.height - h, w, h);   // the top left corner of the board
    for (let i = 0; i < N; i++) { out[2 * i] = dx[i]; out[2 * i + 1] = dy[i]; }
    [...this.tex, this.flow].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, NX, NY, 0, gl.RG, gl.FLOAT, out);
    const drops = new Float32Array(BLOOMS * 3).fill(-1);
    this.drops.forEach((d, i) => drops.set([d.x, d.y, d.age], i * 3));
    gl.uniform3fv(at.drop, drops);
    gl.uniform1f(at.wide, this.wide);
    gl.uniform1f(at.seed, this.seed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.g.drawImage(board, 0, 0, w, h, 0, 0, w, h);
  }
  end() {
    tiles.delete(this.card);
    this.canvas?.remove();
    if (this.flow) gl.deleteTexture(this.flow);
  }
}
let spare = Array.from({ length: 4 }, () => new Float32Array(N));

let raf = 0, last = 0;
function wake() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0;
  const dt = last ? Math.min(0.04, (now - last) / 1000) : 1 / 60;
  last = now;
  let busy = false;
  for (const t of [...tiles.values()]) {
    if (!t.canvas) continue;   // its paint is still on the way
    if (!t.card.isConnected || !t.step(dt)) { t.end(); continue; }
    t.draw();
    busy = true;
  }
  if (busy) raf = requestAnimationFrame(frame);
}

function stir(card) {
  let t = tiles.get(card);
  if (!t) {
    if (broken || still.matches) return null;
    if (!gl && !open()) { broken = true; return null; }
    if (tiles.size >= MOST) (([...tiles.values()].find((o) => !o.on)) ?? tiles.values().next().value).end();
    t = new Tile(card);
    tiles.set(card, t);
    t.start().catch(() => t.end());
  }
  return t;
}

const cardAt = (e) => e.target.closest?.(":is(#pokedex, #megadex) a.pokemon");
let under = null;
document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const card = cardAt(e);
  if (under && under !== card) leave();
  if (!card) return;
  under = card;
  stir(card)?.move(e.clientX, e.clientY);
}, { passive: true });
document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) leave(); });
function leave() {
  const t = tiles.get(under);
  if (t) { t.on = false; t.pointer = null; }
  under = null;
}
// The paint falls as a mouse button goes down; with a finger only once it is a tap, as it may
// just be scrolling. The page then waits a moment, so that the bloom can be seen.
let fell = 0;
document.addEventListener("pointerdown", (e) => {
  const card = e.pointerType === "mouse" && e.button === 0 && cardAt(e);
  if (!card) return;
  fell = performance.now();
  stir(card)?.drop(e.clientX, e.clientY);
});
document.addEventListener("click", (e) => {
  const card = cardAt(e);
  if (!card || e.defaultPrevented || e.button !== 0) return;
  const now = performance.now();
  let t = tiles.get(card);
  if (now - fell > 1000) {
    fell = now;
    t = stir(card);
    const b = card.querySelector(".disc").getBoundingClientRect();
    t?.drop(e.detail ? e.clientX : b.left + b.width / 2, e.detail ? e.clientY : b.top + b.height / 2);
  }
  if (!t || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  setTimeout(() => { location.href = card.href; }, Math.max(0, 340 - (now - fell)));
});
