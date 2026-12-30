// bloom.js — click a Pokémon in a dex and a drop of paint falls on the watercolor behind it:
// it spreads once, softly, and dries back into the picture that was there. One small WebGL
// canvas, never on the page, draws it. Nothing runs, and nothing is loaded, until a click.

const TYPES = "normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy".split(" ");
const COLS = 6, CELL = [360, 300];   // how tools/paint-washes.py lays out the two sheets
const LIFE = 1.5;                    // seconds until a drop has dried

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
uniform sampler2D one, bleed, two;
uniform vec3 drop;   // where, and how long ago
uniform float wide, seed;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
vec2 cell(vec2 p) { return .0238 + .9524 * p; }   // the part of the painting the stylesheet shows
void main() {
  vec2 v = vec2(u.x, 1. - u.y), q = (v - drop.xy) * vec2(wide, 1.);
  vec4 over = texture(bleed, cell(v));
  vec3 col = texture(one, cell(v)).rgb * (1. - over.a) + over.rgb;
  float t = drop.z;
  float spread = .85 * (1. - exp(-t * 3.2)) - length(q) + (cloud(q * 3. + seed) - .47) * .3;
  float dry = 1. - smoothstep(${(LIFE * 0.3).toFixed(2)}, ${LIFE.toFixed(2)}, t);
  float laid = smoothstep(0., .16, spread) * dry;
  float rim = smoothstep(0., .05, spread) * smoothstep(.16, .05, spread) * dry;
  vec3 paint = texture(two, cell(v)).rgb;
  col = mix(col, mix(paint, paint * paint, rim * .35), laid * .7);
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
  at = Object.fromEntries(["one", "bleed", "two", "drop", "wide", "seed"].map((k) => [k, gl.getUniformLocation(program, k)]));
  ["one", "bleed", "two"].forEach((k, i) => gl.uniform1i(at[k], i));
  board.addEventListener("webglcontextlost", () => { broken = true; [...drops.values()].forEach((d) => d.end()); });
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
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  })());
  return cells.get(key);
}

const drops = new Map();   // the cards where one is spreading

class Drop {
  constructor(card, x, y) {
    this.card = card;
    this.disc = card.querySelector(".disc");
    this.age = 0;
    this.seed = Math.random() * 40;
    this.wide = this.disc.clientWidth / this.disc.clientHeight || 1.2;
    // Some tiles hang mirrored (tile.js); the pointer has to be mirrored with them.
    const [fx, fy] = (card.style.getPropertyValue("--mirror") || "1 1").trim().split(/\s+/).map(Number);
    const b = this.disc.getBoundingClientRect(), u = (x - b.left) / b.width, v = (y - b.top) / b.height;
    this.at = [fx < 0 ? 1 - u : u, fy < 0 ? 1 - v : v].map((n) => Math.max(0.1, Math.min(0.9, n)));
  }
  async start() {
    const type = (n) => /--wash-(\w+)/.exec(this.card.style.getPropertyValue(n))?.[1] ?? "normal";
    const a = type("--w1"), b = type("--w2");
    this.tex = await Promise.all([cell("wash", a), cell("wash-bleed", b), cell("wash", a === b ? NEIGHBOR[a] : b)]);
    const w = this.disc.clientWidth, h = this.disc.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2, 420 / w);
    if (!w || broken || drops.get(this.card) !== this) return this.end();
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ink";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g = this.canvas.getContext("2d", { alpha: false });
    this.draw();
    this.disc.append(this.canvas);
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }
  draw() {
    const w = this.canvas.width, h = this.canvas.height;
    if (board.width < w || board.height < h) { board.width = Math.max(w, board.width); board.height = Math.max(h, board.height); }
    gl.viewport(0, board.height - h, w, h);   // the top left corner of the board
    this.tex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.uniform3f(at.drop, ...this.at, this.age);
    gl.uniform1f(at.wide, this.wide);
    gl.uniform1f(at.seed, this.seed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.g.drawImage(board, 0, 0, w, h, 0, 0, w, h);
  }
  end() {
    if (drops.get(this.card) === this) drops.delete(this.card);
    this.canvas?.remove();
  }
}

let raf = 0, last = 0;
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  raf = 0;
  for (const d of [...drops.values()]) {
    if (!d.canvas) continue;   // its paint is still on the way
    d.age += dt;
    if (d.age >= LIFE || !d.card.isConnected) { d.end(); continue; }
    d.draw();
    raf ||= requestAnimationFrame(frame);
  }
}

/** Lets a drop fall on `card`. False where it can't. */
function fall(card, x, y) {
  if (broken || still.matches) return false;
  if (!gl && !open()) { broken = true; return false; }
  drops.get(card)?.end();
  const d = new Drop(card, x, y);
  drops.set(card, d);
  d.start().catch(() => d.end());
  return true;
}

// It falls as a mouse button goes down; with a finger only once it is a tap, as it may just be
// scrolling. The page then waits a moment, so that the bloom can be seen.
const cardAt = (e) => e.target.closest?.(":is(#pokedex, #megadex) a.pokemon");
let fell = 0;
document.addEventListener("pointerdown", (e) => {
  const card = e.pointerType === "mouse" && e.button === 0 && cardAt(e);
  if (card && fall(card, e.clientX, e.clientY)) fell = performance.now();
});
document.addEventListener("click", (e) => {
  const card = cardAt(e);
  if (!card || e.defaultPrevented || e.button !== 0) return;
  if (!drops.has(card)) {
    const b = card.querySelector(".disc").getBoundingClientRect();
    if (!fall(card, e.detail ? e.clientX : b.left + b.width / 2, e.detail ? e.clientY : b.top + b.height / 2)) return;
    fell = performance.now();
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  setTimeout(() => { location.href = card.href; }, Math.max(0, 300 - (performance.now() - fell)));
});
