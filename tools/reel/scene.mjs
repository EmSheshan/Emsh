// scene.mjs — draws the reel. loadScene(mon) prepares everything that never
// changes; the function it returns draws the frame at time t. A frame depends
// on nothing but t, so frames can be rendered in any order, in parallel.
//
// Shots: silhouette walks up -> reveal -> cry -> dex text -> stats -> shiny.
// The look (gold name banner, halftone, frame, Smiley Sans) is the Instagram
// carousel's. Text stays clear of what Instagram draws over a reel: the top
// 220px, the bottom 340px and the buttons down the right.

import { createCanvas, loadImage, registerFont } from 'canvas';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { T, WIPES, BEAT, FPS, statAt } from './timeline.mjs';
import { rng } from './audio.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
registerFont(path.join(HERE, 'SmileySans-Oblique.otf'), { family: 'SmileyOblique' });

export const W = 1080, H = 1920;
const PAD = 70;                    // backgrounds overhang this far, for camera shake
const LEFT = 72;
const GOLD = '#ffd200', PAPER = '#f4f1e8', NAVY = [14, 15, 34];
const FONT = (px) => `${px}px "SmileyOblique"`;
const TAU = Math.PI * 2;

// Same palettes as the carousel.
const TYPE_COLORS = {
    Normal: '#c3c29b', Fire: '#ff6320', Water: '#4b99ff', Electric: '#F7D02C',
    Grass: '#7AC74C', Ice: '#96D9D6', Fighting: '#ff2b23', Poison: '#a622a3',
    Ground: '#e39b49', Flying: '#baa2ff', Psychic: '#ff4baa', Bug: '#A6B91A',
    Rock: '#958150', Ghost: '#4d4260', Dragon: '#5935fc', Dark: '#322d28',
    Steel: '#8c8c9a', Fairy: '#ff98b5',
};
const STATS = [
    ['hp', 'HP', '#ff5252'], ['atk', 'Attack', '#ff9a3c'], ['def', 'Defense', '#ffd83b'],
    ['spa', 'Sp. Atk', '#4fa8ff'], ['spd', 'Sp. Def', '#5fdc6e'], ['spe', 'Speed', '#ff7ec8'],
];
// What flies off at the reveal and the cry.
const DEBRIS = {
    rock: ['Ground', 'Rock', 'Steel', 'Fighting'], leaf: ['Grass', 'Bug', 'Flying'],
    ember: ['Fire', 'Electric', 'Ghost', 'Dark', 'Poison', 'Water'], gem: ['Ice', 'Dragon', 'Psychic', 'Fairy', 'Normal'],
};

// ---------------------------------------------------------------- numbers

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
/** 0 before a, 1 after b, linear between. */
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - (1 - t) ** 3;
const outBack = (t, s = 1.9) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
/** A hit at t = 0 that rings and dies away. */
const ring = (t, hz, decay) => (t < 0 ? 0 : Math.exp(-t * decay) * Math.cos(TAU * hz * t));

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((c, i) => Math.round(lerp(c, b[i], t)));
const css = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;

// ---------------------------------------------------------------- image helpers

/** node-canvas can't read WebP, so ffmpeg turns those into PNG first. */
function loadPicture(file) {
    if (!file.endsWith('.webp')) return loadImage(file);
    const { status, stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'image2pipe', '-c:v', 'png', '-pix_fmt', 'rgba', '-'],
        { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
    if (status !== 0) throw new Error(`could not read ${file}`);
    return loadImage(stdout);
}

/** node-canvas has no ctx.filter: blur by shrinking and growing in steps. */
function blurred(src, w, h, strength) {
    const shrink = [];
    for (let f = 2; f <= strength; f *= 2) shrink.push(f);
    let cur = src, cw = src.width, ch = src.height;
    for (const f of [...shrink, ...shrink.slice(0, -1).reverse(), 1]) {
        const c = createCanvas(Math.max(1, Math.round(w / f)), Math.max(1, Math.round(h / f)));
        c.getContext('2d').drawImage(cur, 0, 0, cw, ch, 0, 0, c.width, c.height);
        [cur, cw, ch] = [c, c.width, c.height];
    }
    return cur;
}

function tinted(src, color) {
    const c = createCanvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return c;
}

/**
 * The art as a puppet. One flat picture, bent every frame: the feet stay
 * planted while the body breathes, sways and leans, and whatever is far from
 * the middle (horns, tails, wings) trails behind in a travelling wave.
 */
class Puppet {
    constructor(img, size) {
        const m = this.margin = Math.round(size * 0.09);
        this.size = size;
        const n = this.n = size + 2 * m;
        const c = createCanvas(n, n), x = c.getContext('2d');
        x.drawImage(img, m, m, size, size);
        const d = x.getImageData(0, 0, n, n).data;
        let x0 = n, x1 = 0, y0 = n, y1 = 0;
        const sum = [0, 0, 0, 0];
        for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3];
            if (a > 40) {
                const px = (i / 4) % n, py = Math.floor(i / 4 / n);
                x0 = Math.min(x0, px); x1 = Math.max(x1, px);
                y0 = Math.min(y0, py); y1 = Math.max(y1, py);
                for (let k = 0; k < 3; k++) sum[k] += d[i + k];
                sum[3]++;
            }
            for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * a / 255;   // premultiply
        }
        this.src = d;
        this.box = { x0, x1, y0, y1, cx: (x0 + x1) / 2, h: y1 - y0, w: x1 - x0 };
        this.color = sum.slice(0, 3).map((v) => v / Math.max(1, sum[3]));
        this.canvas = createCanvas(n, n);
    }

    /** All amounts are fractions of the body's height; 0 is the art as drawn. */
    pose(t, { breathe = 0.012, sway = 0.01, flutter = 0.012, lean = 0, tremble = 0 } = {}) {
        const { n, src, box } = this, B = 16;
        const cols = Math.ceil(n / B) + 1;
        const gx = new Float32Array(cols * cols), gy = new Float32Array(cols * cols);
        const cy = box.y0 + box.h * 0.55;
        const br = Math.sin(TAU * t / 1.6), sw = Math.sin(TAU * t / 3.2 + 0.6);
        for (let j = 0; j < cols; j++) {
            const up = clamp((box.y1 - j * B) / box.h, 0, 1.1);          // 0 at the feet
            const pin = smooth(clamp(up / 0.25));
            for (let i = 0; i < cols; i++) {
                const ex = (i * B - box.cx) / box.h, ey = (j * B - cy) / box.h;
                const far = Math.min(1.2, Math.hypot(ex, ey) * 1.5);
                const wave = TAU * t / 1.6 - far * 3.2;
                gx[j * cols + i] = box.h * (sway * sw * up ** 1.6 + lean * up ** 1.4
                    + breathe * br * ex * 1.6 * pin
                    + flutter * pin * far ** 2 * Math.sin(wave + ex * 2)
                    + tremble * pin * Math.sin(t * 173 + ey * 9) * up);
                gy[j * cols + i] = box.h * (-breathe * br * up - Math.abs(lean) * 0.25 * up ** 2
                    + flutter * pin * far ** 2 * Math.cos(wave - ey * 2) * Math.tanh(ex * 5)
                    + tremble * pin * Math.cos(t * 211 + ex * 9) * up * 0.6);
            }
        }
        const ctx = this.canvas.getContext('2d');
        const im = ctx.createImageData(n, n), out = im.data;
        for (let y = 0; y < n; y++) {
            const j = Math.floor(y / B), fy = (y - j * B) / B;
            for (let i = 0; i * B < n; i++) {
                const a = j * cols + i, b = a + cols;
                let dx = lerp(gx[a], gx[b], fy), dy = lerp(gy[a], gy[b], fy);
                const sx = (lerp(gx[a + 1], gx[b + 1], fy) - dx) / B, sy = (lerp(gy[a + 1], gy[b + 1], fy) - dy) / B;
                const end = Math.min(n, (i + 1) * B);
                for (let x = i * B; x < end; x++, dx += sx, dy += sy) {
                    const u = x - dx, v = y - dy;
                    if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) continue;
                    const ix = u | 0, iy = v | 0, fu = u - ix, fv = v - iy;
                    const p = (iy * n + ix) * 4, q = p + n * 4;
                    const w0 = (1 - fu) * (1 - fv), w1 = fu * (1 - fv), w2 = (1 - fu) * fv, w3 = fu * fv;
                    const al = src[p + 3] * w0 + src[p + 7] * w1 + src[q + 3] * w2 + src[q + 7] * w3;
                    if (al < 1) continue;
                    const o = (y * n + x) * 4, k = 255 / al;
                    out[o] = (src[p] * w0 + src[p + 4] * w1 + src[q] * w2 + src[q + 4] * w3) * k;
                    out[o + 1] = (src[p + 1] * w0 + src[p + 5] * w1 + src[q + 1] * w2 + src[q + 5] * w3) * k;
                    out[o + 2] = (src[p + 2] * w0 + src[p + 6] * w1 + src[q + 2] * w2 + src[q + 6] * w3) * k;
                    out[o + 3] = al;
                }
            }
        }
        ctx.putImageData(im, 0, 0);
        return this.canvas;
    }

    /**
     * Draw what pose() made, standing at (x, foot), `height` px tall.
     * layers: [canvas or null for the art itself, dx, dy, alpha, blend]
     */
    draw(ctx, x, foot, height, { sx = 1, sy = 1, rot = 0, layers = [[null]] } = {}) {
        const k = height / this.box.h;
        for (const [img, dx = 0, dy = 0, alpha = 1, blend = 'source-over', grow = 1] of layers) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.globalCompositeOperation = blend;
            ctx.translate(x + dx, foot + dy);
            ctx.rotate(rot);
            ctx.scale(k * sx * grow, k * sy * grow);
            ctx.drawImage(img ?? this.canvas, -this.box.cx, -this.box.y1, this.n, this.n);
            ctx.restore();
        }
    }

    /** A soft light the shape of the current pose, to add behind it. */
    glow(color, soft = 32) {
        return tinted(blurred(this.canvas, this.n / 4, this.n / 4, soft / 4), color);
    }
}

// ---------------------------------------------------------------- scene

export async function loadScene({ mon, number, art, shiny, photo, cryEnv }) {
    const [artImg, shinyImg, photoImg] = await Promise.all([art, shiny, photo].map((f) => (f ? loadPicture(f) : null)));
    const poses = JSON.parse(fs.readFileSync(path.join(HERE, 'poses.json'), 'utf8'));
    const mouth = poses[mon.id]?.mouth ?? [0.5, 0.3];

    const main = new Puppet(artImg, 1040);
    const close = new Puppet(artImg, 1500);                // sharp enough for the close-up
    const alt = shinyImg ? new Puppet(shinyImg, 1040) : null;

    const colors = mon.types.map((t) => rgb(TYPE_COLORS[t]));
    // Stage colour: the type colour least like the art, so the art stands out.
    const unlike = (c) => c.reduce((s, v, i) => s + (v - main.color[i]) ** 2, 0);
    const stage = [...colors].sort((a, b) => unlike(b) - unlike(a))[0];
    const deep = mix(stage, NAVY, 0.72), lit = mix(stage, [255, 255, 255], 0.28);
    const other = colors.find((c) => c !== stage) ?? rgb(GOLD);

    const icons = await Promise.all(mon.types.map((t) => loadImage(path.join(ROOT, 'shared', 'typeBars', `${t}.png`))));
    const debris = mon.types.map((t) => Object.keys(DEBRIS).find((k) => DEBRIS[k].includes(t)));

    // ------------------------------------------------ still layers

    const layer = (draw) => {
        const c = createCanvas(W + 2 * PAD, H + 2 * PAD), x = c.getContext('2d');
        x.translate(PAD, PAD);
        draw(x);
        return c;
    };
    const all = (x, fill) => { x.fillStyle = fill; x.fillRect(-PAD, -PAD, W + 2 * PAD, H + 2 * PAD); };

    function halftone(x, y0, dir, { rows = 14, gap = 34, max = 17, color = 'rgba(6,6,14,0.5)' } = {}) {
        x.fillStyle = color;
        for (let r = 0; r < rows; r++) {
            const rad = max * (1 - r / rows) ** 1.2;
            for (let px = -PAD + (r % 2) * gap / 2; px < W + PAD + gap; px += gap) {
                x.beginPath();
                x.arc(px, y0 + dir * r * gap * 0.866, rad, 0, TAU);
                x.fill();
            }
        }
    }

    const backdrop = (soft, shade, tint) => layer((x) => {
        if (photoImg) {
            const k = Math.max((W + 2 * PAD) / photoImg.width, (H + 2 * PAD) / photoImg.height);
            const w = photoImg.width * k, h = photoImg.height * k;
            const c = createCanvas(W + 2 * PAD, H + 2 * PAD);
            c.getContext('2d').drawImage(photoImg, (c.width - w) / 2, (c.height - h) / 2, w, h);
            x.drawImage(soft ? blurred(c, c.width, c.height, soft) : c, -PAD, -PAD);
        } else {
            const g = x.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, css(mix(colors[0], NAVY, 0.5)));
            g.addColorStop(1, css(mix(colors.at(-1), NAVY, 0.7)));
            all(x, g);
        }
        x.globalCompositeOperation = 'soft-light';
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, css(colors[0], tint));
        g.addColorStop(1, css(colors.at(-1), tint));
        all(x, g);
        x.globalCompositeOperation = 'source-over';
        all(x, `rgba(10,12,26,${shade})`);
        const v = x.createRadialGradient(W / 2, H * 0.52, W * 0.4, W / 2, H * 0.52, H * 0.62);
        v.addColorStop(0, 'rgba(6,6,16,0)');
        v.addColorStop(1, 'rgba(6,6,16,0.7)');
        all(x, v);
    });

    const nightBg = backdrop(0, 0.62, 0.8);
    const cardBg = backdrop(8, 0.2, 0.6);
    const statsBg = backdrop(32, 0.34, 0.7);
    const dots = layer((x) => { halftone(x, -PAD, 1); halftone(x, H + PAD, -1); });
    const stageBg = layer((x) => {
        const g = x.createRadialGradient(W / 2, 900, 60, W / 2, 900, 1250);
        g.addColorStop(0, css(lit));
        g.addColorStop(0.35, css(stage));
        g.addColorStop(1, css(deep));
        all(x, g);
    });
    const shinyBg = layer((x) => {
        const g = x.createRadialGradient(W / 2, 900, 40, W / 2, 900, 1300);
        g.addColorStop(0, css(mix(rgb(GOLD), [255, 255, 255], 0.35)));
        g.addColorStop(0.3, '#e8940c');
        g.addColorStop(1, '#4a1a10');
        all(x, g);
    });
    const burstDots = layer((x) => {
        halftone(x, -PAD, 1, { rows: 18, gap: 46, max: 25, color: css(NAVY, 0.5) });
        halftone(x, H + PAD, -1, { rows: 22, gap: 46, max: 27, color: css(NAVY, 0.62) });
    });

    // ------------------------------------------------ moving parts

    const put = (ctx, img, dx = 0, dy = 0, k = 1, cy = H / 2) => {
        ctx.save();
        ctx.translate(W / 2 + dx, cy + dy);
        ctx.scale(k, k);
        ctx.drawImage(img, -W / 2 - PAD, -cy - PAD);
        ctx.restore();
    };
    const wash = (ctx, color) => { ctx.fillStyle = color; ctx.fillRect(-PAD, -PAD, W + 2 * PAD, H + 2 * PAD); };

    function rays(ctx, cx, cy, angle, color, count = 18) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
            const a = angle + i / count * TAU, b = a + TAU / count * 0.46;
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(a) * 2400, cy + Math.sin(a) * 2400);
            ctx.lineTo(cx + Math.cos(b) * 2400, cy + Math.sin(b) * 2400);
        }
        ctx.fill();
    }

    /** Manga speed lines pointing at (cx, cy); redrawn 15 times a second. */
    function speedLines(ctx, t, cx, cy, inner, alpha, color = '255,255,255', count = 90) {
        const r = rng(`lines:${Math.floor(t * 15)}`);
        ctx.fillStyle = `rgba(${color},${alpha})`;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
            const a = r() * TAU, w = 0.004 + r() * 0.013, d = inner * (0.85 + r() * 0.7);
            ctx.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
            ctx.lineTo(cx + Math.cos(a - w) * 2400, cy + Math.sin(a - w) * 2400);
            ctx.lineTo(cx + Math.cos(a + w) * 2400, cy + Math.sin(a + w) * 2400);
        }
        ctx.fill();
    }

    function shock(ctx, cx, cy, age, { life = 0.6, reach = 1300, color = '255,255,255', width = 60, squash = 1 } = {}) {
        const p = age / life;
        if (p < 0 || p >= 1) return;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, squash);
        ctx.beginPath();
        ctx.arc(0, 0, 40 + width / 2 + reach * outCubic(p), 0, TAU);
        ctx.lineWidth = width * (1 - p) + 1;
        ctx.strokeStyle = `rgba(${color},${(1 - p) * 0.9 * ramp(p, 0, 0.12)})`;
        ctx.stroke();
        ctx.restore();
    }

    const star = (ctx, x, y, r, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = i * TAU / 8 - TAU / 4, d = i % 2 ? r * 0.2 : r;
            ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        ctx.fill();
    };

    function bit(ctx, kind, x, y, s, rot, color, i) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = css(color);
        ctx.beginPath();
        if (kind === 'rock') {
            const r = rng(`rock:${i}`), pts = [];
            for (let k = 0; k < 6; k++) {
                const a = (k + r() * 0.6) / 6 * TAU, d = s * (0.7 + r() * 0.4);
                pts.push([Math.cos(a) * d, Math.sin(a) * d]);
            }
            pts.forEach((p) => ctx.lineTo(...p));
            ctx.fill();
            ctx.fillStyle = css(mix(color, NAVY, 0.5));      // shaded facet
            ctx.beginPath();
            ctx.moveTo(0, 0);
            pts.slice(0, 4).forEach((p) => ctx.lineTo(...p));
        } else if (kind === 'leaf') {
            ctx.moveTo(-s, 0);
            ctx.quadraticCurveTo(0, -s * 0.8, s, 0);
            ctx.quadraticCurveTo(0, s * 0.8, -s, 0);
        } else if (kind === 'ember') {
            ctx.arc(0, 0, s * 0.45, 0, TAU);
        } else {
            ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.55, 0);
        }
        ctx.fill();
        ctx.restore();
    }

    /** Debris thrown out from a point, falling under gravity. */
    function burst(ctx, seed, age, cx, cy, { count = 40, speed = 1900, life = 1.5, gravity = 1700, size = 26, up = 0, spread = 0 } = {}) {
        if (age < 0 || age > life) return;
        const r = rng(seed);
        for (let i = 0; i < count; i++) {
            const a = up ? -TAU / 4 + (r() - 0.5) * up : r() * TAU;
            const v = speed * (0.35 + 0.65 * r()), s = size * (0.35 + r()), spin = (r() - 0.5) * 14;
            const k = (1 - Math.exp(-2.2 * age)) / 2.2;          // air drag
            const w = i % debris.length;
            bit(ctx, debris[w], cx + (r() - 0.5) * spread + Math.cos(a) * v * k, cy + Math.sin(a) * v * k + gravity * age * age / 2,
                s * (1 - ramp(age, life * 0.6, life)), r() * TAU + spin * age, mix(colors[w], [255, 255, 255], 0.15 + r() * 0.25), i);
        }
    }

    /** Slow motes drifting up through a shot. */
    function motes(ctx, t, color, count = 34) {
        const r = rng('motes');
        for (let i = 0; i < count; i++) {
            const x = r() * W, y0 = r() * H, v = 40 + r() * 110, s = 2 + r() * 5, ph = r() * TAU;
            const y = ((y0 - v * t) % H + H) % H;
            ctx.fillStyle = `rgba(${color},${0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3 + ph))})`;
            ctx.beginPath();
            ctx.arc(x + Math.sin(t * 1.3 + ph) * 26, y, s, 0, TAU);
            ctx.fill();
        }
    }

    function shadow(ctx, x, y, w, alpha = 0.5) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, 0.13);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
        g.addColorStop(0, `rgba(0,0,10,${alpha})`);
        g.addColorStop(0.6, `rgba(0,0,10,${alpha * 0.6})`);
        g.addColorStop(1, 'rgba(0,0,10,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-w, -w, 2 * w, 2 * w);
        ctx.restore();
    }

    // ------------------------------------------------ type and furniture

    function text(ctx, s, x, y, size, color = PAPER, { align = 'left', shade = 0 } = {}) {
        ctx.font = FONT(size);
        const left = align === 'center' ? x - ctx.measureText(s).width / 2 : x;
        if (shade) {
            ctx.fillStyle = 'rgba(8,8,20,0.75)';
            ctx.fillText(s, left + shade, y + shade);
        }
        ctx.fillStyle = color;
        ctx.fillText(s, left, y);
        return ctx.measureText(s).width;
    }
    const diamond = (ctx, x, y, r) => {
        ctx.beginPath();
        ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
        ctx.closePath();
    };
    function label(ctx, s, x, y, size = 36) {
        ctx.fillStyle = GOLD;
        diamond(ctx, x + 8, y - size * 0.34, 8);
        ctx.fill();
        text(ctx, s.toUpperCase(), x + 26, y, size, GOLD);
    }

    /** The gold name banner, sliding in from the left; p 0-1 (may overshoot). */
    function banner(ctx, s, p, y = 232, h = 122) {
        let size = 92;
        ctx.font = FONT(size);
        while (ctx.measureText(s).width > 700) ctx.font = FONT(size -= 4);
        const w = Math.max(430, LEFT + ctx.measureText(s).width + 56), lean = 36;
        ctx.save();
        ctx.translate((p - 1) * (w + lean + 60), 0);
        const shape = (dx, dy) => {
            ctx.beginPath();
            ctx.moveTo(-200, y + dy); ctx.lineTo(w + lean + dx, y + dy);
            ctx.lineTo(w + dx, y + h + dy); ctx.lineTo(-200, y + h + dy);
        };
        ctx.fillStyle = 'rgba(8,8,20,0.55)';
        shape(12, 12);
        ctx.fill();
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#ffb800');
        g.addColorStop(1, '#ffdc14');
        ctx.fillStyle = g;
        shape(0, 0);
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = 'rgba(200,110,0,0.16)';
        for (let row = 0; row < 10; row++) {
            for (let x = (row % 2) * 8; x < w + lean; x += 16) {
                ctx.beginPath();
                ctx.arc(x, y + 6 + row * 13.9, 0.8 + 4.4 * (x / (w + lean)) ** 1.6, 0, TAU);
                ctx.fill();
            }
        }
        text(ctx, s, LEFT, y + h / 2 + size * 0.34, size, '#111');
        ctx.restore();
    }

    function handle(ctx, p, y) {
        const h = 88, size = 56;
        ctx.font = FONT(size);
        const w = LEFT + ctx.measureText('@EmSheshan').width + 40;
        ctx.save();
        ctx.translate((p - 1) * (w + 60), 0);
        ctx.fillStyle = 'rgba(10,10,18,0.94)';
        ctx.beginPath();
        ctx.moveTo(-200, y); ctx.lineTo(w + 26, y); ctx.lineTo(w, y + h); ctx.lineTo(-200, y + h);
        ctx.fill();
        text(ctx, '@EmSheshan', LEFT, y + h / 2 + size * 0.34, size, GOLD);
        ctx.restore();
    }

    function panel(ctx, x, y, w, h) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 26);
        ctx.fillStyle = 'rgba(12,14,30,0.72)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.stroke();
    }

    function frame(ctx, alpha = 1) {
        const o = 26, r = 22, len = 70;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = 'rgba(255,210,0,0.8)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(o, o, W - 2 * o, H - 2 * o, r);
        ctx.stroke();
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.strokeStyle = GOLD;
        for (const [cx, cy, sx, sy] of [[o, o, 1, 1], [W - o, o, -1, 1], [o, H - o, 1, -1], [W - o, H - o, -1, -1]]) {
            ctx.beginPath();
            ctx.moveTo(cx, cy + sy * len);
            ctx.lineTo(cx, cy + sy * r);
            ctx.arcTo(cx, cy, cx + sx * r, cy, r);
            ctx.lineTo(cx + sx * len, cy);
            ctx.stroke();
        }
        ctx.restore();
    }

    /** Slanted gold band crossing the screen; it hides the cut at its middle. */
    function wipe(ctx, age) {
        const p = ramp(age, -0.2, 0.22);
        if (p <= 0 || p >= 1) return;
        const lean = 420, w = W + 2 * lean;
        const x = lerp(-w - lean, W + lean, p);
        const band = (dx, width, color) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(x + dx + lean, -PAD); ctx.lineTo(x + dx + lean + width, -PAD);
            ctx.lineTo(x + dx + width - lean / 2, H + PAD); ctx.lineTo(x + dx - lean / 2, H + PAD);
            ctx.fill();
        };
        band(-90, w + 180, css(NAVY));
        band(-40, w + 80, css(stage));
        band(0, w, GOLD);
    }

    function wrap(ctx, s, max) {
        const lines = [''];
        for (const word of s.split(/\s+/)) {
            const next = `${lines.at(-1)} ${word}`.trim();
            if (ctx.measureText(next).width > max && lines.at(-1)) lines.push(word);
            else lines[lines.length - 1] = next;
        }
        return lines;
    }

    // ------------------------------------------------ camera

    const cryAt = (t) => cryEnv[Math.round((t - T.cry) * FPS)] ?? 0;

    function shake(t) {
        let a = 0;
        T.stomps.forEach((s, i) => { if (t >= s) a += (14 + i * 9) * Math.exp(-(t - s) * 9); });
        if (t >= T.reveal) a += 46 * Math.exp(-(t - T.reveal) * 7);
        a += cryAt(t) * 24;
        const k = t * 31;
        return [a * Math.sin(k * 1.9 + 1), a * Math.cos(k * 2.7)];
    }

    // ------------------------------------------------ shots

    /** Three heavy steps out of the dark, each one nearer. */
    function walkUp(ctx, t) {
        const near = T.stomps.reduce((s, at) => s + smooth(ramp(t, at - 0.28, at)), 0) - 1;
        const step = T.stomps.findLast((s) => t >= s), since = t - step;
        const charge = ramp(t, T.charge, T.reveal);
        const height = 540 + near * 165 - 60 * smooth(charge);
        const foot = 1340 + near * 95;
        const hop = Math.max(0, ...T.stomps.slice(1).map((s) => Math.sin(Math.PI * ramp(t, s - 0.3, s))));

        put(ctx, nightBg, 0, 0, 1 + t * 0.025);
        const glowR = 420 + near * 130 + 260 * charge;
        const g = ctx.createRadialGradient(W / 2, foot - height * 0.55, 0, W / 2, foot - height * 0.55, glowR * 1.5);
        g.addColorStop(0, css(mix(lit, [255, 255, 255], 0.25 + charge * 0.5), 0.95));
        g.addColorStop(0.45, css(stage, 0.55));
        g.addColorStop(1, css(stage, 0));
        ctx.globalCompositeOperation = 'lighter';
        wash(ctx, g);
        ctx.globalCompositeOperation = 'source-over';

        const sq = ring(since, 2.6, 7) * (near >= 0 ? 0.05 : 0);
        shadow(ctx, W / 2, foot, height * 0.7, 0.8);
        main.pose(t, { sway: 0.02, lean: 0.02 * Math.sin(t * 4), tremble: charge * 0.004 });
        const black = tinted(main.canvas, '#06060e'), rim = tinted(main.canvas, css(lit));
        main.draw(ctx, W / 2, foot - hop * 40, height, {
            rot: 0.02 * Math.sin(t * 3.9), sx: 1 + sq + charge * 0.06, sy: 1 - sq - charge * 0.08,
            layers: [[rim, -5, -4, 0.9], [rim, 5, -4, 0.9], [black]],
        });
        T.stomps.forEach((s, i) => {
            burst(ctx, `dust${i}`, t - s, W / 2, foot, { count: 16 + i * 6, speed: 900 + i * 260, up: 2.6, life: 0.9, size: 13 + i * 4, spread: height });
            shock(ctx, W / 2, foot, t - s, { reach: 620 + i * 160, squash: 0.2, width: 26, life: 0.55 });
        });
        motes(ctx, t, lit.join(','));
        ctx.drawImage(dots, -PAD, -PAD);
        if (charge > 0) speedLines(ctx, t, W / 2, foot - height * 0.5, lerp(1000, 330, charge), 0.5 * charge);

        const pop = (at) => outBack(ramp(t, at, at + 0.2));
        const word = (s, y, size, color, at) => {
            if (t < at) return;
            ctx.save();
            ctx.translate(W / 2, y);
            const k = at === 0 ? 1 : lerp(1.7, 1, Math.min(1.1, pop(at)));
            ctx.scale(k, k);
            text(ctx, s, 0, 0, size, color, { align: 'center', shade: 8 });
            ctx.restore();
        };
        ctx.globalAlpha = 1 - charge;
        word("Who's that", 372, 118, PAPER, T.stomps[0]);
        word('Pokémon?', 530, 176, GOLD, T.stomps[1]);
        T.stomps.forEach((s, i) => {
            const x = W / 2 + (i - 1) * 62;
            diamond(ctx, x, 612, 17 * (t >= s ? 1 + 0.6 * Math.exp(-(t - s) * 9) : 1));
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(255,255,255,0.8)';
            ctx.fillStyle = GOLD;
            if (t >= s) ctx.fill(); else ctx.stroke();
        });
        ctx.globalAlpha = 1;
        frame(ctx, 0.6);
    }

    /** The turning, scrolling stage behind the reveal and the shiny. */
    function stageShot(ctx, t, bg, ray, words) {
        put(ctx, bg);
        rays(ctx, W / 2, 900, t * 0.32, ray);
        ctx.save();                                          // name, repeated, sliding by
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-0.14);
        ctx.font = FONT(250);
        const s = `${words.toUpperCase()}   `, w = ctx.measureText(s).width;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        for (let row = -4; row <= 4; row++) {
            const off = ((t * 190 * (row % 2 ? 1 : -1) + row * 330) % w + w) % w;
            for (let x = -W - w + off; x < W; x += w) ctx.strokeText(s, x, row * 262 + 90);
        }
        ctx.restore();
        ctx.drawImage(burstDots, -PAD, -PAD);
    }

    function reveal(ctx, t) {
        const a = t - T.reveal;
        const land = ramp(a, 0, 0.3), inhale = smooth(ramp(t, T.inhale - 0.12, T.inhale));
        stageShot(ctx, t, stageBg, css(lit, 0.34), mon.name);
        shock(ctx, W / 2, 900, a, { reach: 1500, width: 120 });
        shock(ctx, W / 2, 900, a - 0.1, { reach: 1300, width: 50, color: rgb(GOLD).join(',') });
        burst(ctx, 'reveal-back', a, W / 2, 950, { count: 40, speed: 2500 });

        const height = Math.min(1010, 1000 * main.box.h / main.box.w);
        const foot = 1490, k = lerp(1.7, 1, outBack(land, 1.4));
        const wob = ring(a - 0.16, 2.4, 5) * 0.045;
        shadow(ctx, W / 2, foot - 10, 520, 0.6 * land);
        main.pose(t, { breathe: 0.016, flutter: 0.02 + 0.05 * Math.exp(-a * 3) });
        const opt = { sx: 1 + wob, sy: 1 - wob };
        // Coloured echoes catching up with the art, then its glow.
        const lag = 1 - outCubic(ramp(a, 0, 0.5));
        const h = height * k * (1 - 0.04 * inhale);
        main.draw(ctx, W / 2, foot, h, {
            ...opt,
            layers: [
                [main.glow('#fff3c4'), 0, 0, 0.85, 'lighter', 1.0],
                ...(lag > 0.01 ? [[tinted(main.canvas, css(other)), -150 * lag, 0, 0.7, 'source-over', 1 + lag * 0.4],
                    [tinted(main.canvas, GOLD), 150 * lag, 0, 0.7, 'source-over', 1 + lag * 0.2]] : []),
                [tinted(main.canvas, css(NAVY)), 14, 14, 0.55],
                [null],
            ],
        });
        burst(ctx, 'reveal-front', a, W / 2, 1000, { count: 16, speed: 3000, size: 52, life: 1.2 });

        banner(ctx, mon.name, outBack(ramp(a, 0.12, 0.38), 1.2));
        const q = outCubic(ramp(a, 0.4, 0.65));
        ctx.globalAlpha = q;
        text(ctx, `${number ? `${number}  ` : ''}The ${mon.kind} Pokémon`, LEFT + (q - 1) * 80, 420, 50, PAPER, { shade: 4 });
        ctx.globalAlpha = 1;
        icons.forEach((im, i) => {
            const e = outBack(ramp(a, 0.55 + i * 0.1, 0.8 + i * 0.1));
            ctx.save();
            ctx.translate(LEFT + 105 + i * 226, 472);
            ctx.scale(Math.max(0.001, e), Math.max(0.001, e));
            ctx.fillStyle = PAPER;                           // rim, for pills the stage's colour
            ctx.beginPath();
            ctx.roundRect(-109, -25, 218, 50, 25);
            ctx.fill();
            ctx.drawImage(im, -105, -21, 210, 42);
            ctx.restore();
        });
        frame(ctx);
        const flash = a < 0.034 ? 1 : 0.85 * (1 - ramp(a, 0.03, 0.3));
        if (flash > 0) wash(ctx, `rgba(255,255,255,${flash})`);
    }

    /** Breath in, then the cry: rings and glow follow its real loudness. */
    function cryShot(ctx, t) {
        const breath = smooth(ramp(t, T.inhale, T.cry - 0.06)) * (1 - ramp(t, T.cry - 0.06, T.cry + 0.02));
        const out = outBack(ramp(t, T.cry - 0.06, T.cry + 0.14), 1.6);
        const loud = cryAt(t);
        const height = lerp(1180, 2150, out) - 60 * breath + loud * 40;
        const k = height / close.box.h;
        // Keep the mouth at a fixed place on screen, whatever the size.
        const mx = W * 0.54, my = lerp(860, 800, out);
        const ax = close.margin + mouth[0] * close.size, ay = close.margin + mouth[1] * close.size;
        const x = mx - (ax - close.box.cx) * k, foot = my + (close.box.y1 - ay) * k;

        put(ctx, stageBg, 0, 0, 1.05);
        ctx.drawImage(burstDots, -PAD, -PAD);
        wash(ctx, css(NAVY, lerp(0.35, 0.78, breath) * (1 - loud * 0.75)));
        rays(ctx, mx, my, t * 0.7, css(lit, 0.08 + loud * 0.24), 14);
        if (breath > 0) speedLines(ctx, t, mx, my, 560, 0.28 * breath, lit.join(','));
        if (t >= T.cry) {
            speedLines(ctx, t, mx, my, 600 - loud * 150, 0.35 + loud * 0.5);
            for (let s = T.cry; s <= t; s += 0.1) {
                const p = cryAt(s);
                if (p > 0.12) shock(ctx, mx, my, t - s, { life: 0.55, reach: 1500, width: 14 + 60 * p, color: Math.round((s - T.cry) * 10) % 2 ? rgb(GOLD).join(',') : '255,255,255' });
            }
        }
        close.pose(t, {
            breathe: 0.01, sway: 0.004, flutter: 0.014 + loud * 0.03,
            lean: -0.05 * breath + 0.05 * out * (1 - ramp(t, 6.6, 7.1)), tremble: loud * 0.006,
        });
        const split = loud * 26;
        close.draw(ctx, x, foot, height, {
            layers: [
                [close.glow('#fff3c4', 64), 0, 0, 0.4 + loud * 0.55, 'lighter'],
                ...(split > 1 ? [[tinted(close.canvas, '#ff2850'), -split, 0, 0.8], [tinted(close.canvas, '#28d8ff'), split, 0, 0.8]] : []),
                [null],
            ],
        });
        burst(ctx, 'cry-front', t - T.cry, mx, my + 100, { count: 34, speed: 3200, size: 34, life: 1.7, gravity: 900 });
        const floor = ctx.createLinearGradient(0, 1120, 0, 1420);
        floor.addColorStop(0, css(NAVY, 0));
        floor.addColorStop(1, css(NAVY, 0.88));
        ctx.fillStyle = floor;
        ctx.fillRect(-PAD, 1120, W + 2 * PAD, H + PAD - 1120);

        // The cry's own waveform, filling as it plays.
        const n = 46, wx = LEFT, ww = 850, wy = 1420;
        const show = outCubic(ramp(t, T.inhale + 0.1, T.cry));
        ctx.globalAlpha = show;
        label(ctx, `${mon.name}'s cry`, wx, wy - 98, 46);
        for (let i = 0; i < n; i++) {
            const at = i / n * (cryEnv.length - 1), v = cryEnv[Math.round(at)];
            const played = (t - T.cry) * FPS >= at;
            const hot = played ? Math.exp(-((t - T.cry) * FPS - at) * 0.35) : 0;
            const bh = Math.max(8, 118 * v * show) * (1 + hot * 0.5);
            ctx.fillStyle = played ? GOLD : 'rgba(255,255,255,0.45)';
            ctx.beginPath();
            ctx.roundRect(wx + i * ww / n, wy - bh / 2, ww / n - 7, bh, 5);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        frame(ctx);
        const flash = 0.7 * (1 - ramp(t, T.cry, T.cry + 0.16));
        if (t >= T.cry && flash > 0) wash(ctx, `rgba(255,255,255,${flash})`);
    }

    /** Standing in its habitat, with the dex text. */
    function dexShot(ctx, t) {
        const a = t - T.dex;
        put(ctx, cardBg, 30 - a * 18, 0, 1.06 + a * 0.012);
        motes(ctx, t, '255,240,190', 44);
        ctx.drawImage(dots, -PAD, -PAD);
        const height = Math.min(880, 960 * main.box.h / main.box.w), foot = 1650;
        const inn = outCubic(ramp(a, -0.1, 0.4));
        shadow(ctx, W / 2, foot - 8, 500, 0.75);
        main.pose(t, { breathe: 0.016, sway: 0.014, flutter: 0.022 });
        const beat = ring((t - T.dex) % (2 * BEAT), 1.6, 6) * 0.008;
        main.draw(ctx, W / 2 + (1 - inn) * 500, foot, height, {
            sx: 1 + beat, sy: 1 - beat,
            layers: [[main.glow('#fff3c4'), 0, 0, 0.75, 'lighter'], [null]],
        });

        const p = outCubic(ramp(a, 0.15, 0.45));
        const body = mon.description.at(-1) ?? '';
        let size = 52, lines;
        do { ctx.font = FONT(size); lines = wrap(ctx, body, 860); size -= 2; } while (lines.length > 6);
        size += 2;
        const lead = size * 1.3, h = lines.length * lead + 118;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate(0, (1 - p) * 50);
        panel(ctx, LEFT - 14, 392, W - 2 * (LEFT - 14), h);
        label(ctx, 'Dex entry', LEFT + 20, 454);
        let seen = Math.floor(ramp(a, 0.35, 1.25) * body.length);   // typed out
        lines.forEach((l, i) => {
            text(ctx, l.slice(0, Math.max(0, seen)), LEFT + 20, 454 + 24 + (i + 0.85) * lead, size);
            seen -= l.length + 1;
        });
        ctx.restore();
        banner(ctx, mon.name, 1);
        frame(ctx);
    }

    function statsShot(ctx, t) {
        const a = t - T.stats;
        put(ctx, statsBg, 0, 0, 1.04);
        ctx.drawImage(dots, -PAD, -PAD);
        const height = Math.min(640, 820 * main.box.h / main.box.w), foot = 1720;
        // A little hop on every bar.
        const hits = STATS.map((_, i) => t - statAt(i)).filter((x) => x >= 0);
        const j = hits.length ? ring(hits.at(-1), 2.5, 9) * 0.035 : 0;
        shadow(ctx, W / 2, foot - 8, 440, 0.75);
        main.pose(t, { breathe: 0.016, sway: 0.014, flutter: 0.022 });
        main.draw(ctx, W / 2, foot, height, {
            sx: 1 - j, sy: 1 + j,
            layers: [[main.glow('#fff3c4'), 0, 0, 0.75, 'lighter'], [null]],
        });

        const top = 392, row = 82, h = row * 6 + 40;
        panel(ctx, LEFT - 14, top, W - 2 * (LEFT - 14), h);
        let total = 0;
        STATS.forEach(([key, name, color], i) => {
            const v = mon.baseStats[key], p = outCubic(ramp(t, statAt(i), statAt(i) + 0.3));
            const hot = t >= statAt(i) ? Math.exp(-(t - statAt(i)) * 7) : 0;
            const mid = top + 20 + i * row + row / 2, bx = 300, bw = 560;
            total += v * p;
            text(ctx, name, LEFT + 20, mid + 17, 48);
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.beginPath();
            ctx.roundRect(bx, mid - 20, bw, 40, 20);
            ctx.fill();
            if (p > 0) {
                ctx.fillStyle = css(mix(rgb(color), [255, 255, 255], hot * 0.8));
                ctx.beginPath();
                ctx.roundRect(bx, mid - 20 - hot * 5, Math.max(40, bw * Math.min(v, 200) / 200 * p), 40 + hot * 10, 20 + hot * 5);
                ctx.fill();
            }
            text(ctx, String(Math.round(v * p)), bx + bw + 28, mid + 19, 54);
        });
        const done = Math.exp(-Math.max(0, t - statAt(5) - 0.3) * 6) * (t > statAt(5) + 0.3 ? 1 : 0);
        label(ctx, 'Base stat total', LEFT + 6, top + h + 74, 42);
        ctx.font = FONT(42);
        text(ctx, String(Math.round(total)), LEFT + 60 + ctx.measureText('BASE STAT TOTAL').width, top + h + 88, 92 + done * 26, PAPER, { shade: 5 });
        banner(ctx, mon.name, 1);
        frame(ctx);
    }

    /** A glint sweeps across the art and leaves the shiny behind it. */
    function shinyShot(ctx, t) {
        const a = t - T.shiny, s = t - T.sparkle, puppet = alt ?? main;
        stageShot(ctx, t, shinyBg, 'rgba(255,240,170,0.3)', alt ? 'Shiny' : mon.name);
        const height = Math.min(960, 980 * main.box.h / main.box.w), foot = 1390, inn = outBack(ramp(a, 0, 0.35), 1.2);
        const pose = { breathe: 0.016, flutter: 0.022 };
        const wob = ring(s - 0.35, 2.2, 5) * 0.05;
        const place = [W / 2, foot, height * lerp(0.8, 1, inn), { sx: 1 + wob, sy: 1 - wob }];
        shadow(ctx, W / 2, foot - 10, 520, 0.6);
        shock(ctx, W / 2, 900, s - 0.32, { reach: 1300, width: 70 });
        const p = alt ? ramp(s, 0, 0.4) : 1;
        const edge = lerp(-200, W + 200, smooth(p)), lean = 160;
        const side = (left) => {
            ctx.beginPath();
            ctx.moveTo(edge + lean, -PAD); ctx.lineTo(edge - lean, H + PAD);
            ctx.lineTo(left ? -PAD - 400 : W + PAD + 400, H + PAD); ctx.lineTo(left ? -PAD - 400 : W + PAD + 400, -PAD);
            ctx.clip();
        };
        for (const [who, left] of [[main, false], [puppet, true]]) {
            if ((left && p <= 0) || (!left && p >= 1)) continue;
            who.pose(t, pose);
            ctx.save();
            side(left);
            who.draw(ctx, ...place.slice(0, 3), {
                ...place[3],
                layers: [[who.glow('#fffbe0'), 0, 0, 0.8, 'lighter'], [tinted(who.canvas, '#3a1208'), 14, 14, 0.5], [null]],
            });
            ctx.restore();
        }
        if (p > 0 && p < 1 && alt) {                         // the glint itself
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const [w, al] of [[150, 0.25], [70, 0.45], [18, 1]]) {
                ctx.fillStyle = `rgba(255,250,215,${al})`;
                ctx.beginPath();
                ctx.moveTo(edge + lean - w, -PAD); ctx.lineTo(edge + lean + w, -PAD);
                ctx.lineTo(edge - lean + w, H + PAD); ctx.lineTo(edge - lean - w, H + PAD);
                ctx.fill();
            }
            ctx.restore();
        }
        if (s > 0) {
            const r = rng('sparkles');
            for (let i = 0; i < 26; i++) {
                const at = r() * 2.1, x = 70 + r() * (W - 140), y = 430 + r() * 950, size = 26 + r() * 58;
                const life = (s - at) / 0.55;
                if (life > 0 && life < 1) star(ctx, x, y, size * Math.sin(Math.PI * life), '#ffffff');
            }
        }
        banner(ctx, mon.name, 1);
        if (alt) {
            const e = outBack(ramp(s, 0.3, 0.55));
            if (e > 0) {
                ctx.save();
                ctx.translate(LEFT + 100, 424);
                ctx.scale(e, e);
                ctx.fillStyle = 'rgba(12,14,30,0.85)';
                ctx.beginPath();
                ctx.roundRect(-104, -38, 220, 76, 38);
                ctx.fill();
                star(ctx, -58, 0, 25, GOLD);
                text(ctx, 'Shiny', -22, 18, 52, GOLD);
                ctx.restore();
            }
        }
        handle(ctx, outBack(ramp(t, 14, 14.3), 1.1), 1462);
        frame(ctx);
    }

    const canvas = createCanvas(W, H), ctx = canvas.getContext('2d', { alpha: false });
    return (t) => {
        const shot = t < T.reveal ? walkUp : t < T.inhale ? reveal : t < T.dex ? cryShot
            : t < T.stats ? dexShot : t < T.shiny ? statsShot : shinyShot;
        ctx.save();
        ctx.translate(...shake(t));
        shot(ctx, t);
        ctx.restore();
        for (const w of WIPES) wipe(ctx, t - w);
        return canvas;
    };
}
