// film.mjs — a whole evolution line as a short film (--film). One dark set per
// stage, built in depth: a camera with perspective, focus and motion blur flies
// from a close-up back to a wide shot, the name draws itself in neon, the
// lights go out, and it whips round to the next stage.
//
// World units are pixels at the distance F from the lens: x right, y down with
// the floor at 0, z away from the camera. Everyone stands at the origin of
// their own set. A frame depends on nothing but t.
//
// film.json describes a line: the sets, their lamps, and each drawing's joints
// (see puppet.mjs), in fractions of the picture.

import { createCanvas, loadImage, registerFont } from 'canvas';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS } from './timeline.mjs';
import { rng } from './audio.mjs';
import { Puppet, soft, tinted } from './puppet.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
registerFont(path.join(HERE, 'SmileySans-Oblique.otf'), { family: 'SmileyOblique' });

const W = 1080, H = 1920, CX = W / 2, CY = H / 2, F = 1500, TAU = Math.PI * 2;
const WHITE = [255, 255, 255], BLACK = [2, 3, 9], GOLD = [255, 214, 70];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-9 * t));
const outCubic = (t) => 1 - (1 - t) ** 3;
const hit = (age, decay = 6) => (age < 0 ? 0 : Math.exp(-age * decay));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((c, i) => Math.round(lerp(c, b[i], t)));
const css = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;
const FONT = (px) => `${px}px "SmileyOblique"`;
const layer = (w, h, paint) => { const c = createCanvas(Math.ceil(w), Math.ceil(h)); paint(c.getContext('2d'), c); return c; };
/** A light that catches, dips once and holds: 0 before `age` 0, 1 after `span`. */
const strike = (age, span = 0.35, seed = 1) => {
    const p = age / span, dip = 0.3 + 0.15 * Math.sin(seed * 7);
    return p < 0 ? 0 : p < dip ? 0.6 : p < dip + 0.25 ? 0.25 : p < 1 ? 0.85 : 1;
};

/** A picture kept at several strengths of blur, for things out of focus. */
class Sprite {
    constructor(w, h, paint, pad = 90) {
        this.w = w; this.h = h; this.pad = pad;
        this.sharp = layer(w + 2 * pad, h + 2 * pad, (x) => { x.translate(pad, pad); paint(x); });
        this.blurs = new Map([[0, this.sharp]]);
    }
    at(px) {
        const k = px < 1.5 ? 0 : Math.round(Math.log2(Math.min(px, 90)) * 2) / 2;
        if (!this.blurs.has(k)) this.blurs.set(k, soft(this.sharp, 2 ** k));
        return this.blurs.get(k);
    }
}

export async function filmScene(cast, T) {
    const script = JSON.parse(fs.readFileSync(path.join(HERE, 'film.json'), 'utf8'))[cast[0].mon.id];
    if (!script) throw new Error(`the ${cast[0].mon.name} line has no entry in tools/reel/film.json yet`);
    const line = await Promise.all(cast.map(async ({ mon, number, art, shiny, photo, cryEnv }, i) => {
        const role = script.stages[mon.id];
        const img = await loadImage(art);
        return {
            ...role, ...T.shots[i], mon, number, cryEnv, i, lamps: role.lights.map(rgb), deep: rgb(role.deep),
            who: new Puppet(img, role), shiny: new Puppet(shiny ? await loadImage(shiny) : img, role),
            photo: photo ? await loadImage(photo) : null,
            icons: await Promise.all(mon.types.map((t) => loadImage(path.join(ROOT, 'shared', 'typeBars', `${t}.png`)))),
        };
    }));

    const canvas = createCanvas(W, H), ctx = canvas.getContext('2d', { alpha: false });
    const spare = createCanvas(W, H), sx = spare.getContext('2d', { alpha: false });
    const small = createCanvas(W / 6, H / 6), smx = small.getContext('2d', { alpha: false });
    const cryAt = (s, t) => s.cryEnv[Math.round((t - s.cry) * FPS)] ?? 0;
    /** The same, evened out, for light: a growl shouldn't strobe. */
    const swell = (s, t) => { let sum = 0; for (let i = -5; i <= 5; i++) sum += cryAt(s, t + i / FPS); return sum / 11; };
    const add = (paint) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; paint(); ctx.restore(); };
    const fill = (color) => { ctx.fillStyle = color; ctx.fillRect(-1500, -1500, W + 3000, H + 3000); };

    // ------------------------------------------------ camera

    let cam;                                                 // the one in use
    const LENS = 26;                                         // how fast things leave focus
    function look(c) {
        cam = { x: 0, y: -600, z: -F, yaw: 0, pitch: 0, roll: 0, focus: F, lens: 1, ...c };
        cam.cy = Math.cos(cam.yaw); cam.sy = Math.sin(cam.yaw); cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
    }
    /** World to screen: { x, y, k: size, z: depth }, or null if behind the lens. */
    function see(x, y, z) {
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
        const a = dx * cam.cy - dz * cam.sy, d = dx * cam.sy + dz * cam.cy;
        const b = dy * cam.cp + d * cam.sp, e = d * cam.cp - dy * cam.sp;
        if (e < 60) return null;
        const k = F / e, sx = CX + a * k, sy = CY + b * k;
        // Cairo gives up for good on coordinates past 32767.
        return Math.abs(sx) > 9000 || Math.abs(sy) > 9000 ? null : { x: sx, y: sy, k, z: e };
    }
    const blurAt = (depth) => LENS * cam.lens * F * Math.abs(depth - cam.focus) / (depth * cam.focus) * 1.2;

    /** Draws a list of { z, draw } from back to front. */
    const inDepth = (items) => items.filter(Boolean).sort((a, b) => b.z - a.z).forEach((i) => i.draw());

    /** A flat picture standing in the world, its foot (or middle) at a point. */
    function board(sprite, x, y, z, { size = 1, alpha = 1, blend = 'source-over', middle = false, rot = 0, flip = 1 } = {}) {
        const p = see(x, y, z);
        if (!p || alpha < 0.01) return null;
        const k = p.k * size, w = sprite.w * k, h = sprite.h * k, blur = blurAt(p.z);
        if (p.x + w < -700 || p.x - w > W + 700 || Math.max(w, h) > 14000) return null;
        return { z: p.z, draw: () => {
            const full = sprite.sharp, pic = sprite.at(blur / k);
            ctx.save();
            // Something right at the lens melts away instead of popping.
            ctx.globalAlpha = alpha * ramp(p.z, 60, 260);
            ctx.globalCompositeOperation = blend;
            ctx.translate(p.x, p.y);
            ctx.rotate(rot);
            ctx.scale(flip, 1);
            ctx.drawImage(pic, -(sprite.w / 2 + sprite.pad) * k, -((middle ? sprite.h / 2 : sprite.h) + sprite.pad) * k, full.width * k, full.height * k);
            ctx.restore();
        } };
    }

    /** A glowing or solid strand through world points, up to `grown` 0-1 of it. */
    function strand(points, { grown = 1, width = 10, color, core = null, glow = 0, alpha = 1, taper = true, thorns = 0 }) {
        const n = (points.length - 1) * clamp(grown);
        if (n <= 0 || alpha < 0.01) return null;
        const seen = [];
        for (let i = 0; i <= Math.ceil(n); i++) {
            const a = points[Math.min(points.length - 1, i)], b = points[Math.max(0, i - 1)], f = i > n ? n - (i - 1) : 1;
            const p = see(lerp(b[0], a[0], f), lerp(b[1], a[1], f), lerp(b[2], a[2], f));
            if (p) seen.push({ ...p, w: width * p.k * (thorns ? ramp(i, -0.4, 2.5) : 1) * (taper ? 1 - 0.85 * Math.min(i, n) / (points.length - 1) * (grown < 1 ? 1 : 0.9) : 1) });
        }
        if (seen.length < 2) return null;
        const mid = seen[seen.length >> 1];
        // One ribbon, so that see-through strands don't bead at every point.
        const across = seen.map((p, i) => {
            const a = seen[Math.max(0, i - 1)], b = seen[Math.min(seen.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            return [-(b.y - a.y) / l, (b.x - a.x) / l];
        });
        const side = (list) => {                              // a smooth line through points
            for (let i = 1; i < list.length - 1; i++) ctx.quadraticCurveTo(list[i][0], list[i][1], (list[i][0] + list[i + 1][0]) / 2, (list[i][1] + list[i + 1][1]) / 2);
            ctx.lineTo(...list.at(-1));
        };
        const body = (extra, style, a, shift = 0) => {
            const edge = (way) => seen.map((p, i) => { const o = shift * p.w + way * Math.max(0.8, p.w * extra) / 2; return [p.x + across[i][0] * o, p.y + across[i][1] * o]; });
            const left = edge(1), right = edge(-1).reverse();
            ctx.fillStyle = css(style, a);
            ctx.beginPath(); ctx.moveTo(...left[0]); side(left); ctx.lineTo(...right[0]); side(right); ctx.fill();
        };
        return { z: mid.z, draw: () => {
            if (glow) add(() => { body(7, color, 0.05 * glow * alpha); body(3.4, color, 0.12 * glow * alpha); });
            ctx.save();
            if (glow && !core) ctx.globalCompositeOperation = 'lighter';
            body(1, color, alpha);
            if (thorns) {
                ctx.fillStyle = css(color, alpha);
                for (let i = 1; i < seen.length - 1; i++) {
                    const p = seen[i], q = seen[i + 1], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, s = (i % 2 ? 1 : -1) * p.w * thorns;
                    ctx.beginPath();
                    ctx.moveTo(p.x - dx / l * p.w * 0.7, p.y - dy / l * p.w * 0.7); ctx.lineTo(p.x + dx / l * p.w * 0.7, p.y + dy / l * p.w * 0.7);
                    ctx.lineTo(p.x - dy / l * s + dx / l * p.w, p.y + dx / l * s + dy / l * p.w); ctx.fill();
                }
            }
            if (core) { body(0.34, core, 0.22 * alpha, 0.3); body(0.11, mix(core, WHITE, 0.25), 0.95 * alpha, 0.43); }
            ctx.restore();
        } };
    }

    // ------------------------------------------------ props

    const blob = (r, stops) => new Sprite(2 * r, 2 * r, (x) => {
        const g = x.createRadialGradient(r, r, 0, r, r, r);
        stops.forEach(([at, c]) => g.addColorStop(at, c));
        x.fillStyle = g; x.fillRect(0, 0, 2 * r, 2 * r);
    }, 0);
    const cached = (make) => { const kept = new Map(); return (...a) => { const k = a.flat().join(); if (!kept.has(k)) kept.set(k, make(...a)); return kept.get(k); }; };
    const halo = cached((c) => blob(256, [[0, css(c, 0.9)], [0.12, css(c, 0.5)], [0.4, css(c, 0.14)], [1, css(c, 0)]]));

    /** A bare trunk, black, with one lit edge. */
    const trunk = cached((seed, color) => new Sprite(300, 2600, (x) => {
        const r = rng(`trunk:${seed}`), left = [], right = [];
        let lean = 0;
        for (let i = 0; i <= 26; i++) {
            lean += (r() - 0.5) * 14;
            const half = 46 + 62 * (i / 26) ** 7 + r() * 9;
            left.push([150 + lean - half, i * 100]); right.push([150 + lean + half, i * 100]);
        }
        const outline = [...left, ...right.reverse()];
        x.fillStyle = css(BLACK); x.beginPath(); outline.forEach((p) => x.lineTo(...p)); x.fill();
        x.save(); x.clip();
        for (const [w, a] of [[70, 0.12], [26, 0.25], [7, 0.8]]) { x.strokeStyle = css(color, a); x.lineWidth = w; x.beginPath(); left.forEach((p) => x.lineTo(...p)); x.stroke(); }
        x.strokeStyle = css(color, 0.1); x.lineWidth = 5;
        for (let i = 0; i < 9; i++) { const o = 20 + r() * 150; x.beginPath(); left.forEach((p, k) => x.lineTo(p[0] + o + Math.sin(k + i) * 6, p[1])); x.stroke(); }
        x.restore();
    }));

    /** A flower opening: `open` in eighths. */
    const flower = cached((color, open) => new Sprite(240, 300, (x) => {
        const p = open / 8;
        x.strokeStyle = css(mix(color, [20, 90, 60], 0.75)); x.lineWidth = 9; x.lineCap = 'round';
        x.beginPath(); x.moveTo(120, 300); x.quadraticCurveTo(100, 220, 120, 130); x.stroke();
        x.translate(120, 126);
        for (let i = 0; i < 5; i++) {
            const a = (i - 2) * lerp(0.1, 0.62, p);
            x.save(); x.rotate(a);
            const long = lerp(52, 112, p), wide = lerp(15, 34, p), g = x.createLinearGradient(0, 0, 0, -long);
            g.addColorStop(0, css(mix(color, WHITE, 0.4))); g.addColorStop(0.35, css(mix(color, BLACK, 0.12))); g.addColorStop(1, css(mix(color, WHITE, 0.35)));
            x.fillStyle = g; x.beginPath(); x.moveTo(0, 6); x.quadraticCurveTo(-wide * 1.4, -long * 0.6, 0, -long); x.quadraticCurveTo(wide * 1.4, -long * 0.6, 0, 6); x.fill();
            x.restore();
        }
    }));

    const cloud = cached((seed, top, under) => new Sprite(1500, 620, (x) => {
        const r = rng(`cloud:${seed}`), puffs = Array.from({ length: 34 }, () => { const u = r(); return [140 + u * 1220, 420 - Math.sin(u * Math.PI) * 190 * r(), 90 + r() * 110]; });
        for (const [dy, c, a] of [[26, under, 0.95], [0, mix(under, top, 0.45), 0.8], [-30, top, 0.4]]) for (const [px, py, s] of puffs) {
            const k = s * (dy < 0 ? 0.72 : 1), g = x.createRadialGradient(px, py + dy, 0, px, py + dy, k);
            g.addColorStop(0, css(c, a)); g.addColorStop(0.65, css(c, a * 0.8)); g.addColorStop(1, css(c, 0));
            x.fillStyle = g; x.beginPath(); x.arc(px, py + dy, k, 0, TAU); x.fill();
        }
    }));
    const leaf = cached((color) => new Sprite(200, 90, (x) => {
        const g = x.createLinearGradient(0, 0, 200, 90);
        g.addColorStop(0, css(mix(color, WHITE, 0.3))); g.addColorStop(1, css(mix(color, BLACK, 0.55)));
        x.fillStyle = g; x.beginPath(); x.moveTo(0, 45); x.quadraticCurveTo(90, -45, 200, 45); x.quadraticCurveTo(90, 115, 0, 45); x.fill();
        x.strokeStyle = css(BLACK, 0.4); x.lineWidth = 4; x.beginPath(); x.moveTo(0, 45); x.lineTo(190, 45); x.stroke();
    }, 30));

    /** The habitat photo, far off, dimmed into the set's colours. */
    const sky = (s) => (s.sky ??= layer(1500, 2300, (x, c) => {
        x.fillStyle = css(mix(s.deep, BLACK, 0.35)); x.fillRect(0, 0, 1500, 2300);
        if (s.photo && s.set !== 'beanstalk') {
            const k = 2300 / s.photo.height;
            const pic = soft(layer(1500, 2300, (p) => p.drawImage(s.photo, (1500 - s.photo.width * k) / 2, 0, s.photo.width * k, 2300)), 7);
            x.globalAlpha = 0.75; x.drawImage(pic, 0, 0, 1500, 2300); x.globalAlpha = 1;
            x.globalCompositeOperation = 'color'; x.fillStyle = css(mix(s.deep, s.lamps[s.set === 'thorns' ? 1 : 0], 0.35)); x.fillRect(0, 0, 1500, 2300);
            x.globalCompositeOperation = 'multiply'; x.fillStyle = css(mix(s.deep, s.lamps[s.set === 'thorns' ? 1 : 0], 0.3)); x.fillRect(0, 0, 1500, 2300);
        } else {
            const r = rng('stars');
            const g = x.createLinearGradient(0, 0, 0, 2300);
            g.addColorStop(0, css(mix(s.deep, BLACK, 0.6))); g.addColorStop(0.6, css(mix(s.deep, s.lamps[0], 0.2))); g.addColorStop(1, css(mix(s.deep, s.lamps[0], 0.5)));
            x.fillStyle = g; x.fillRect(0, 0, 1500, 2300);
            for (let i = 0; i < 240; i++) { x.fillStyle = css(WHITE, 0.2 + r() * 0.7); x.beginPath(); x.arc(r() * 1500, r() * 1500, 0.8 + r() ** 4 * 5, 0, TAU); x.fill(); }
        }
        x.globalCompositeOperation = 'source-over';
        const v = x.createLinearGradient(0, 1250, 0, 1750);
        v.addColorStop(0, css(BLACK, 0)); v.addColorStop(1, css(BLACK, s.set === 'beanstalk' ? 0.25 : 0.96));
        x.fillStyle = v; x.fillRect(0, 0, c.width, c.height);
    }));
    function backdrop(s, light) {
        fill(css(BLACK));
        ctx.globalAlpha = light;
        ctx.drawImage(sky(s), -210 - cam.yaw * 900 - cam.x * 0.1, -190 - cam.pitch * 900 - (cam.y + 600) * 0.12);
        ctx.globalAlpha = 1;
    }

    /** Specks of light, petals or leaves adrift in the air between 0 and 1. */
    function drift(t, seed, count, colors, { rise = 40, size = 7, shape = 'glow', alpha = 1 } = {}) {
        const r = rng(`drift:${seed}`), items = [];
        for (let i = 0; i < count; i++) {
            const x0 = (r() - 0.5) * 2600, y0 = r() * 2000, z = -1300 + r() * 2300, ph = r() * TAU, v = 0.5 + r(), s = size * (0.5 + r()), color = colors[i % colors.length];
            const y = -((y0 + rise * v * t) % 2000 + 2000) % 2000, x = x0 + Math.sin(t * 0.8 * v + ph) * 70, p = see(x, y, z);
            if (!p || p.x < -200 || p.x > W + 200) continue;
            const blur = blurAt(p.z), rad = s * p.k + blur * 0.7, a = alpha * clamp(s * p.k / rad * 1.4, 0.1, 1) * (shape === 'glow' ? 0.55 + 0.45 * Math.sin(t * 3 * v + ph) : 1) * ramp(p.z, 60, 220);
            items.push({ z: p.z, draw: () => {
                ctx.save();
                ctx.globalAlpha = a;
                ctx.translate(p.x, p.y);
                if (shape === 'glow') {
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.drawImage(halo(color).sharp, -rad * 5, -rad * 5, rad * 10, rad * 10);
                    ctx.fillStyle = css(mix(color, WHITE, 0.5)); ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
                } else {
                    ctx.rotate(ph + t * v * 1.6);
                    ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 * v + ph)));
                    const k = s * p.k * 2.6 + blur * 0.5;
                    ctx.fillStyle = css(color); ctx.beginPath(); ctx.moveTo(-k, 0); ctx.quadraticCurveTo(0, -k * 0.8, k, 0); ctx.quadraticCurveTo(0, k * 0.8, -k, 0); ctx.fill();
                }
                ctx.restore();
            } });
        }
        return items;
    }

    const glowAt = (x, y, z, size, color, alpha) => board(halo(color), x, y, z, { size: size / 256, alpha, blend: 'lighter', middle: true });

    /** Shafts of light falling across the set. */
    function shafts(t, color, alpha) {
        add(() => {
            for (let i = 0; i < 5; i++) {
                const x = 40 + i * 260 - cam.yaw * 1100 - cam.x * 0.3 + 50 * Math.sin(t * 0.4 + i), w = 70 + 40 * Math.sin(i * 2.7);
                const g = ctx.createLinearGradient(x, -50, x - 420, 1700);
                g.addColorStop(0, css(color, alpha * (0.6 + 0.4 * Math.sin(t * 0.9 + i * 2)))); g.addColorStop(1, css(color, 0));
                ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, -100); ctx.lineTo(x + w, -100); ctx.lineTo(x - 420 + w * 4, 1750); ctx.lineTo(x - 420 - w, 1750); ctx.fill();
            }
        });
    }

    // ------------------------------------------------ the name, in neon

    const GRAIN = layer(1400, 330, (x) => {                    // worn strokes, cut out of the letters
        const r = rng('worn');
        x.strokeStyle = '#000'; x.lineCap = 'round';
        for (let i = 0; i < 190; i++) { const a = r() * 1400, b = r() * 330, l = 14 + r() * 120; x.globalAlpha = 0.25 + r() * 0.5; x.lineWidth = 0.6 + r() * 2.6; x.beginPath(); x.moveTo(a, b); x.lineTo(a + l * 0.16, b - l); x.stroke(); }
    });
    const neonSize = cached((s) => { const p = createCanvas(4, 4).getContext('2d'); p.font = FONT(260); return p.measureText(s).width; });
    /**
     * The word as a picture `age` seconds after it strikes: scaffolding lines
     * and outlines first, then each letter flickers full of light.
     */
    function neon(word, age, a, b, out = 1) {
        const wide = Math.ceil(neonSize(word)) + 120, pic = createCanvas(wide, 360), x = pic.getContext('2d');
        x.font = FONT(260);
        let at = 60;
        const g = x.createLinearGradient(0, 0, wide, 0);
        g.addColorStop(0, css(mix(a, WHITE, 0.3))); g.addColorStop(1, css(mix(b, WHITE, 0.2)));
        [...word].forEach((ch, i) => {
            const w = x.measureText(ch).width, on = age - i * 0.055, line = outCubic(ramp(on, 0, 0.3)), full = strike(on - 0.32, 0.25, i) * out;
            if (on > 0) {
                x.strokeStyle = css(mix(a, WHITE, 0.55), 0.95 * (1 - 0.6 * ramp(on, 0.7, 1.3)) * out);
                x.lineWidth = 3; x.setLineDash([900 * line, 2000]); x.strokeText(ch, at, 262); x.setLineDash([]);
                x.globalAlpha = (1 - ramp(on, 0.35, 0.9)) * out; x.lineWidth = 2;
                x.beginPath(); x.moveTo(at, 262 - 330 * line); x.lineTo(at, 262 + 60 * line); x.moveTo(at - 30, 58); x.lineTo(at - 30 + (w + 60) * line, 58); x.moveTo(at - 30, 264); x.lineTo(at - 30 + (w + 60) * line, 264); x.stroke();
                x.globalAlpha = full; x.fillStyle = g; x.fillText(ch, at, 262); x.globalAlpha = 1;
            }
            at += w;
        });
        x.globalCompositeOperation = 'destination-out'; x.drawImage(GRAIN, 0, 10, wide, 330);
        return pic;
    }

    /** Hangs a picture in the world: middle at (x, y, z), turned and tilted. */
    function hang(pic, x, y, z, { wide = 1000, yaw = 0, roll = 0, glow = null, alpha = 1 }) {
        const k = wide / pic.width, high = pic.height * k, c = Math.cos(roll), s = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw);
        const p = (u, v) => { const a = u * c - v * s, b = u * s + v * c; return see(x + a * cy, y + b, z + a * sy); };
        const mid = p(0, 0);
        if (!mid) return null;
        const paint = (img, grow, blend, al) => {
            const n = 14;
            ctx.save(); ctx.globalCompositeOperation = blend; ctx.globalAlpha = al;
            for (let i = 0; i < n; i++) {
                const u0 = (i / n - 0.5) * wide, u1 = ((i + 1) / n - 0.5) * wide;
                const A = p(u0 * grow, -high / 2 * grow), B = p(u1 * grow, -high / 2 * grow), C = p(u0 * grow, high / 2 * grow);
                if (!A || !B || !C) continue;
                const sw = img.width / n, sh = img.height;
                ctx.save();
                ctx.transform((B.x - A.x) / sw, (B.y - A.y) / sw, (C.x - A.x) / sh, (C.y - A.y) / sh, A.x, A.y);
                ctx.drawImage(img, i * sw, 0, Math.min(sw + 1, img.width - i * sw), sh, 0, 0, Math.min(sw + 1, img.width - i * sw), sh);
                ctx.restore();
            }
            ctx.restore();
        };
        return { z: mid.z, draw: () => {
            const blur = blurAt(mid.z) / (k * mid.k), face = soft(pic, blur);
            if (glow) { const bloom = soft(tinted(pic, glow), 24); paint(bloom, 1.02, 'lighter', 0.75 * alpha); paint(bloom, 1.1, 'lighter', 0.35 * alpha); }
            paint(face, 1, 'source-over', alpha);
        } };
    }

    // ------------------------------------------------ the character

    /** x, z: where; tall: height. Reflection fades into the floor. */
    function player(pic, puppet, x, z, tall, { mirror = 0.25, y = 0 } = {}) {
        const p = see(x, y, z);
        if (!p) return null;
        const k = tall / puppet.box.h * p.k, { cx, y1 } = puppet.box, blur = blurAt(p.z) / k;
        return { z: p.z, draw: () => {
            const img = soft(pic, blur), n = puppet.n * k;
            if (mirror) {
                const faded = layer(puppet.n / 3, puppet.n / 3, (c, own) => {
                    c.drawImage(img, 0, 0, own.width, own.height);
                    c.globalCompositeOperation = 'destination-in';
                    const g = c.createLinearGradient(0, y1 / 3, 0, y1 / 3 - 130);
                    g.addColorStop(0, `rgba(0,0,0,${mirror})`); g.addColorStop(1, 'rgba(0,0,0,0)');
                    c.fillStyle = g; c.fillRect(0, 0, own.width, own.height);
                });
                ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, -0.8); ctx.drawImage(soft(faded, 2.5), -cx * k, -y1 * k, n, n); ctx.restore();
            }
            ctx.drawImage(img, p.x - cx * k, p.y - y1 * k, n, n);
        } };
    }

    /** The flash in an eye: a hard star with a long streak. */
    function glint(puppet, x, z, tall, age, color) {
        const p = ramp(age, 0, 0.5);
        if (age < 0 || p >= 1 || !puppet.eyes[0]) return null;
        const [u, v] = puppet.place(puppet.eyes[0]), at = see(x + u * tall, -v * tall, z);
        if (!at) return null;
        const s = Math.sin(Math.PI * p ** 0.5) * 420 * at.k;
        return { z: at.z - 30, draw: () => add(() => {
            ctx.drawImage(halo(color).sharp, at.x - s * 0.8, at.y - s * 0.8, s * 1.6, s * 1.6);
            for (const [c, w] of [[color, 0.07], [WHITE, 0.028]]) for (const [a, l] of [[0, 1.5], [TAU / 4, 0.75]]) {
                ctx.save(); ctx.translate(at.x, at.y); ctx.rotate(a); ctx.fillStyle = css(c);
                ctx.beginPath(); ctx.moveTo(-s * l, 0); ctx.lineTo(0, -s * w); ctx.lineTo(s * l, 0); ctx.lineTo(0, s * w); ctx.fill(); ctx.restore();
            }
        }) };
    }

    // ------------------------------------------------ the sets
    // Each returns { back, items } for t; `age` counts from the name lighting up.

    /** Paths wandering out over the floor from the middle. */
    const roots = cached((seed, count, reach) => {
        const r = rng(`roots:${seed}`);
        return Array.from({ length: count }, (_, i) => {
            let a = (i + r() * 0.7) / count * TAU, x = Math.cos(a) * 60, z = Math.sin(a) * 50;
            const pts = [[x, 0, z]], n = 16;
            for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.75; const step = reach / n * (0.7 + 0.6 * r()); x += Math.cos(a) * step; z += Math.sin(a) * step; pts.push([x, 0, z]); }
            return pts;
        });
    });
    const ringOn = (age, delay, span) => outCubic(ramp(age, delay, delay + span));

    const sets = {
        /** A wood at night. Buds glow, then a wave of flowers opens. */
        buds(s, t, age, on) {
            const [a, b] = s.lamps, items = [], r = rng('buds');
            [[-620, 700, 1], [560, 900, 2], [-230, 1500, 3], [900, 1600, 4], [260, 2200, 5], [-1050, 1900, 6], [-1500, 900, 1], [1500, 700, 3], [2100, 1300, 5]].forEach(([x, z, n]) => items.push(board(trunk(n, mix(a, BLACK, 0.25)), x, 40, z, { flip: x > 0 ? -1 : 1 })));
            for (const [x, z] of [[-720, -650], [1900, -500]]) items.push(board(trunk(7, mix(a, BLACK, 0.6)), x, 60, z));
            roots('buds', 11, 1500).forEach((p, i) => items.push(strand(p, { grown: ringOn(age, 0.02 * i, 0.9), width: 13, color: i % 3 ? a : b, glow: 1, alpha: 0.85 * on })));
            for (let i = 0; i < 46; i++) {
                const an = r() * TAU, d = 230 + r() ** 0.7 * 1500, x = Math.cos(an) * d, z = Math.sin(an) * d * 0.8 + 100, c = [a, b, [150, 170, 255], [255, 170, 215]][i % 4];
                if (z < -900) continue;
                const open = Math.round(8 * outCubic(ramp(age, d / 2600, d / 2600 + 0.45))), pop = 1 + 0.35 * hit(age - d / 2600 - 0.1, 7), size = (0.5 + r() * 0.6) * pop;
                items.push(board(flower(c, open), x, 6, z, { size, rot: 0.08 * Math.sin(t * 1.5 + i) }));
                items.push(glowAt(x, -150 * size, z, 190 * (0.45 + open / 8), c, 0.3 * (0.35 + 0.65 * on)));
            }
            items.push(...drift(t, 'fly', 46, [a, b], { rise: 50, size: 6, alpha: 0.35 + 0.65 * on }), ...drift(t, 'petal', 20, [mix(a, WHITE, 0.5), [255, 190, 225]], { rise: -60, size: 8, shape: 'leaf', alpha: 0.9 * ramp(age, 0.1, 0.6) }));
            return { back: () => { backdrop(s, 0.35 + 0.65 * on); shafts(t, mix(a, b, 0.4), 0.1 * (0.3 + on)); }, items };
        },

        /** Brambles tear up out of the ground, and the air crackles. */
        thorns(s, t, age, on) {
            const [a, b] = s.lamps, items = [], r = rng('thorns');
            [[-700, 1000, 3], [720, 1200, 6], [-150, 2000, 2], [-1700, 900, 4], [1650, 900, 1]].forEach(([x, z, n]) => items.push(board(trunk(n, mix(b, BLACK, 0.3)), x, 40, z, { flip: x > 0 ? -1 : 1 })));
            for (let i = 0; i < 13; i++) {
                const side = i % 2 ? 1 : -1, z0 = -260 + i * 85, x0 = side * ((z0 < 60 ? 640 : 380) + r() * 520), high = 500 + r() * 900, over = -side * (260 + r() * 520), pts = [], twist = r() * TAU;
                for (let k = 0; k <= 18; k++) { const q = k / 18; pts.push([x0 + over * q ** 1.7 + 60 * Math.sin(twist + q * 5), -high * Math.sin(q * 2.3), z0 + 90 * Math.sin(q * 4 + twist)]); }
                const front = z0 < 0;
                items.push(strand(pts, { grown: ringOn(age, 0.03 * i, 0.5) * (1 + 0), width: front ? 90 : 110, color: mix(BLACK, b, 0.17), core: i % 3 ? b : a, thorns: 1.5, alpha: 1 }));
            }
            roots('thorns', 12, 1500).forEach((p, i) => items.push(strand(p, { grown: ringOn(age, 0.015 * i, 0.5), width: 12, color: i % 4 ? b : a, glow: 1, alpha: 0.9 * on })));
            // Static jumping from the mane: a new bolt every other frame.
            const beat = Math.floor(t * 15), loud = Math.max(hit(age, 1.6), cryAt(s, t)), q = rng(`bolt:${beat}`);
            for (let i = 0; i < 6; i++) {
                if (q() > 0.25 + loud * 0.9 || age < 0) { q(); continue; }
                const an = -q() * Math.PI, pts = []; let x = -90 + Math.cos(an) * 170, y = -820 + Math.sin(an) * 150;
                for (let k = 0; k < 8; k++) { pts.push([x, y, 30 - i * 25]); x += Math.cos(an) * 85 + (q() - 0.5) * 120; y += Math.sin(an) * 85 + (q() - 0.5) * 120; }
                items.push(strand(pts, { width: 9, color: mix(a, WHITE, 0.45), glow: 2.2, alpha: on }));
            }
            items.push(glowAt(-60, -780, 60, 900, a, 0.35 * loud * on));
            items.push(...drift(t, 'spark', 50, [a, a, b], { rise: 130, size: 4.5, alpha: 0.25 + 0.75 * on }), ...drift(t, 'thorn-leaf', 20, [mix(b, BLACK, 0.5), [30, 60, 50]], { rise: -90, size: 10, shape: 'leaf' }));
            return { back: () => { backdrop(s, 0.3 + 0.6 * on); shafts(t, b, 0.13 * (0.3 + on)); }, items };
        },

        /** Up above the clouds, among the beanstalks, with the moon behind. */
        beanstalk(s, t, age, on) {
            const [a, b] = s.lamps, items = [], r = rng('stalk'), moon = strike(age, 0.4, 3);
            items.push({ z: 9000, draw: () => {
                const p = see(120, -1050, 2600), R = 1080 * p.k;
                add(() => ctx.drawImage(halo(mix(a, WHITE, 0.3)).sharp, p.x - R * 2.4, p.y - R * 2.4, R * 4.8, R * 4.8));
                const g = ctx.createRadialGradient(p.x - R * 0.3, p.y - R * 0.4, R * 0.1, p.x, p.y, R);
                g.addColorStop(0, css(mix(a, WHITE, 0.85))); g.addColorStop(0.8, css(mix(a, WHITE, 0.35))); g.addColorStop(1, css(a));
                ctx.globalAlpha = 0.12 + 0.6 * moon * on; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
            } });
            [[-640, 700, 90], [690, 950, 110], [-1300, 1500, 130], [1500, 600, 90], [-760, -620, 70]].forEach(([x, z, w], n) => {
                const phase = r() * TAU, coil = (side, wide) => Array.from({ length: 40 }, (_, k) => { const y = (s.clear ? 20 : 500) - k * 85, u = k * 0.42 + phase + side * Math.PI; return [x + Math.cos(u) * wide, y, z + Math.sin(u) * wide]; });
                for (const side of [0, 1]) items.push(strand(coil(side, w * 0.62), { width: w, color: mix(BLACK, b, 0.2), core: side ? b : a, taper: false }));
                for (let k = 0; k < 9; k++) { const y = 200 - k * 330 - r() * 80, way = k % 2 ? 1 : -1; items.push(board(leaf(mix(b, [40, 140, 90], 0.5)), x + way * w * 1.7, y, z - 40, { size: w / 62 * (0.9 + 0.12 * Math.sin(t * 1.3 + k)), flip: way, rot: way * (-0.35 + 0.1 * Math.sin(t + k + n)), middle: true })); }
            });
            const colors = [mix(s.deep, a, 0.42), mix(s.deep, BLACK, 0.35)];
            [[-500, 260, -500, 1.1], [620, 230, -420, 1.2], [-900, 150, 400, 1.5], [200, 190, 520, 1.7], [1100, 120, 800, 1.6], [-300, 60, 1500, 2.2], [1000, 0, 2100, 2.6], [-1700, 0, 1900, 2.4]].forEach(([x, y, z, size], i) => items.push(board(cloud(i, ...colors), x + 40 * Math.sin(t * 0.3 + i), y + 90 + (s.clear && z < 0 ? 330 : 0), z, { size, alpha: 0.96 })));
            const bead = rng('beads');
            for (let i = 0; i < 26; i++) {                     // berries from its fur, lit up and afloat
                const an = bead() * TAU + t * (0.25 + bead() * 0.2), d = 480 + bead() * 620, y = -150 - bead() * 1350 + 40 * Math.sin(t * 1.2 + i), c = [[190, 120, 255], [255, 110, 150], [120, 210, 255], a][i % 4], out = ringOn(age, 0.1 + bead() * 0.4, 0.6);
                const x = Math.cos(an) * d * out, z = Math.sin(an) * d * 0.8 * out, p = see(x, y, z);
                if (!p || out <= 0) continue;
                const R = 15 * p.k + blurAt(p.z) * 0.5;
                items.push({ z: p.z, draw: () => { add(() => { ctx.globalAlpha = 0.7 * on; ctx.drawImage(halo(c).sharp, p.x - R * 6, p.y - R * 6, R * 12, R * 12); }); const g = ctx.createRadialGradient(p.x - R * 0.35, p.y - R * 0.35, 0, p.x, p.y, R); g.addColorStop(0, '#fff'); g.addColorStop(0.35, css(mix(c, WHITE, 0.25))); g.addColorStop(1, css(c, 0.9)); ctx.globalAlpha = on; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } });
            }
            items.push(...drift(t, 'fluff', 44, [mix(a, WHITE, 0.6), mix(b, WHITE, 0.6)], { rise: 45, size: 6, alpha: 0.4 + 0.6 * on }));
            return { back: () => { backdrop(s, 0.55 + 0.45 * on); }, items };
        },
    };

    // ------------------------------------------------ shots

    const shake = (t, amount) => [amount * Math.sin(t * 61) + amount * 0.5 * Math.sin(t * 97 + 1), amount * Math.cos(t * 71) + amount * 0.5 * Math.sin(t * 113)];

    /** Where the camera is in a stage's shot. */
    function stageCam(s, t) {
        const age = t - s.start, named = t - s.name, going = ramp(t, s.leave, s.end), last = s.i === line.length - 1;
        const [fx, fy] = s.who.place(s.who.face), span = s.leave - s.start;
        const back = outExpo(ramp(age, 0.05, last ? 2.1 : 1.5)), close = 330;
        // From the face at the lens, back to the wide shot, then slowly round.
        const orbit = lerp(s.i % 2 ? 420 : -420, s.i % 2 ? -330 : 330, smooth(ramp(age, 0, span + 0.6)));
        const dist = lerp(close, F + 130, back) - 130 * ramp(named, 0, 3.2) - 120 * hit(named, 3), push = named > 0 ? 0.6 * Math.exp(-named * 2) : 0;
        const rise = last ? 1 - smooth(ramp(age, 0, 1.9)) : 0;    // the tall one is read from the tail up
        const c = {
            x: lerp(fx * s.tall, orbit, back), z: -dist,
            y: lerp(last ? -260 : -fy * s.tall, last ? lerp(-690, -260, rise) : -610, back),
            roll: (s.i % 2 ? -1 : 1) * (0.045 - 0.05 * ramp(age, 0, span)) - 0.02 * push,
            focus: lerp(last ? 900 : 1100, dist, smooth(ramp(age, 0.15, 0.95))),
        };
        c.yaw = -Math.atan2(c.x - lerp(c.x, 0, back), dist);
        const [jx, jy] = shake(t, 26 * hit(named, 5) + 12 * cryAt(s, t) + 1.5);
        c.x += jx; c.y += jy;
        // In: finish the last whip. Out: start the next.
        const land = s.i === 0 ? 0 : (1 - outExpo(ramp(age, 0, 0.7)));
        if (s.i === line.length - 1) { c.pitch = 1.1 * land; c.roll += 0.9 * land; } else c.yaw -= 1.25 * land;
        const go = going ** 3;
        if (s.i === line.length - 2) { c.pitch = -1.15 * go; c.roll -= 1.1 * go; c.z += 500 * go; }
        else if (last) { c.z += 1150 * going ** 2; c.y = lerp(c.y, -fy * s.tall, smooth(going)); c.x = lerp(c.x, fx * s.tall, smooth(going)); c.yaw *= 1 - going; }
        else c.yaw += 1.35 * go;
        return c;
    }

    function stageShot(s, t) {
        const age = t - s.start, named = t - s.name, loud = cryAt(s, t), glow = swell(s, t), out = 1 - smooth(ramp(t, s.leave - 0.35, s.leave + 0.1));
        const on = strike(named, 0.3, s.i) * out, [a, b] = s.lamps;
        look(stageCam(s, t));
        const spin = t * 1.5 + s.i * 2;
        const lamps = [
            { angle: -Math.PI / 2 + 1.25 * Math.sin(spin), color: a, power: (0.5 + 0.5 * on + 0.4 * glow) * lerp(0.15, 1, out) },
            { angle: Math.PI / 2 - 1.9 + 1.1 * Math.cos(spin * 0.8) + Math.PI, color: b, power: (0.25 + 0.75 * on) * out },
        ];
        const dark = lerp(0.97, lerp(0.72, 0.36, ramp(named, 0, 0.25) * 0.8 + 0.2 * glow), out);
        const eyes = Math.max(hit(named, 2.2) * 0.9, 1 - out, 0.5 * (1 - ramp(age, 0.3, 1)));
        const pic = s.who.bend(s.who.lit(lamps, { dark, shade: mix(s.deep, BLACK, 0.6), eyes: named < 0 ? eyes * 0.5 : eyes, eyeColor: mix(a, WHITE, 0.15) }), t, 0.9 * hit(named, 3) * Math.cos(named * 13) + 0.7 * glow * Math.sin(t * 15));
        const set = sets[s.set](s, t, named, on);
        set.back();
        const word = s.mon.name.toUpperCase(), tilt = s.i % 2 ? 0.1 : -0.11;
        const items = [...set.items, player(pic, s.who, 0, 0, s.tall, { mirror: s.set === 'beanstalk' ? 0 : 0.35 })];
        items.push(glint(s.who, 0, 0, s.tall, named + 0.08, a));
        if (named > -0.02) items.push(hang(neon(word, named + 0.02, a, b, out), 0, s.nameAt ?? -(s.tall + 190), 260, { wide: 1090, yaw: s.i % 2 ? -0.3 : 0.3, roll: tilt, glow: mix(a, b, 0.25), alpha: 1 }));
        // Light spilling off the floor under it.
        items.push(glowAt(0, -30, 60, 900, a, 0.4 * on));
        inDepth(items);
        if (named > 0) caption(s, named, out);
        const flash = 0.32 * hit(named, 11);
        if (named >= 0 && flash > 0.02) add(() => fill(css(mix(a, WHITE, 0.6), flash)));
        if (s.i === line.length - 1) { const end = ramp(t, s.leave + 0.1, s.end) ** 2; if (end > 0) fill(css(mix(a, WHITE, 0.75), end)); }
        return { split: 9 * hit(named, 4) + 5 * glow, bloom: 0.3 };
    }

    /** Number, kind and types, small, low on the left. */
    function caption(s, age, out) {
        const p = outCubic(ramp(age, 0.45, 0.8)) * out;
        if (p < 0.01) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = p;
        const g = ctx.createLinearGradient(0, 1480, 0, 1760);
        g.addColorStop(0, css(BLACK, 0)); g.addColorStop(0.45, css(BLACK, 0.7)); g.addColorStop(1, css(BLACK, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 1480, W, 280);
        ctx.font = FONT(50); ctx.fillStyle = css(WHITE);
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 12;
        ctx.fillText(`${s.number ? `${s.number}  ` : ''}The ${s.mon.kind} Pokémon`, 72 - (1 - p) * 60, 1610);
        s.icons.forEach((im, i) => ctx.drawImage(im, 72 - (1 - p) * 60 + i * 226, 1634, 210, 42));
        ctx.restore();
    }

    /** A bud in the dark, two words, and something watching. */
    function title(t) {
        const s = line[0], end = T.shots[0].start, [a, b] = s.lamps, go = ramp(t, end - 0.45, end) ** 2;
        look({ x: 60 * Math.sin(t * 0.7), y: -330 - 250 * go, z: lerp(-F, -F + 380, t / end) + 800 * go, focus: lerp(700, 1350, smooth(ramp(t, 0, 0.8))) + 400 * go, roll: 0.03 - 0.03 * t });
        fill(css(BLACK));
        const wake = smooth(ramp(t, 0.1, 1.2)), pulse = 0.75 + 0.25 * Math.sin(t * 7), items = [], r = rng('title');
        for (const [x, z, n] of [[-560, 500, 1], [520, 700, 2], [-900, 1300, 4], [130, 1700, 3]]) items.push(board(trunk(n, mix(a, BLACK, 0.55)), x, 40, z, { alpha: wake }));
        for (let i = 0; i < 26; i++) {
            const x = (r() - 0.5) * 1900, z = -900 + r() * 2000, size = 0.6 + r() * 0.8, c = i % 3 ? a : b, lit = smooth(ramp(t, 0.1 + r() * 1.1, 1.5));
            items.push(board(flower(c, 1), x, 10, z, { size, alpha: 0.25 + 0.75 * lit }), glowAt(x, -150 * size, z, 210, c, 0.7 * lit * pulse));
        }
        const eye = ramp(t, 1.15, 1.35) * (Math.abs(t - 1.75) < 0.07 ? 0.1 : 1);
        const pic = s.who.lit([{ angle: -1.9, color: a, power: 0.3 * wake }], { dark: 0.985, shade: BLACK, eyes: eye, eyeColor: b });
        items.push(player(s.who.bend(pic, t), s.who, 0, 350, s.tall * 0.8, { mirror: 0.2 }));
        items.push(...drift(t, 'fly', 40, [a, b], { rise: 50, size: 6, alpha: wake }));
        inDepth(items);
        const say = (word, y, at, wide, color) => {
            const age = t - at;
            if (age < 0) return;
            const pic = neon(word.toUpperCase(), age + 0.15, color, mix(color, WHITE, 0.5));
            hang(pic, cam.x, cam.y + y, cam.z + F + 40 * outExpo(age) - 900 * go, { wide: wide * (1 + 0.5 * hit(age, 12)), roll: -0.05, glow: color, alpha: 1 - go })?.draw();
        };
        const wide = (w) => clamp(neonSize(w.toUpperCase()) * 1.05, 420, 880);
        say(script.opening[0], -560, 0.6, wide(script.opening[0]) * 0.85, a);
        say(script.opening[1], -330, 1.2, wide(script.opening[1]) * 1.35, b);
        return { split: 5 * hit(t - 0.6, 5) + 9 * hit(t - 1.2, 5), bloom: 0.5 };
    }

    /** Everyone together, from the last one's eye back to the full set; then shiny. */
    function together(t) {
        const age = t - T.line, s = line.at(-1), glow = t - T.sparkle, back = outExpo(ramp(age, 0.05, 1.7)), last = line.length - 1;
        const spots = line.map((c, i) => (i === last ? { x: 40, z: 240, tall: 1120 } : { x: i % 2 ? 300 : -300, z: -60 - 40 * (i % 2), tall: i % 2 ? 640 : 520 }));
        const [u, v] = s.who.place(s.who.face), big = spots[last], dist = lerp(420, F + 210, back) - 150 * ramp(age, 1.5, 7) - 90 * hit(glow - 0.25, 3);
        const [jx, jy] = shake(t, 16 * hit(glow - 0.25, 5) + 1.5);
        look({ x: lerp(big.x + u * big.tall, lerp(-160, 190, smooth(ramp(age, 0.6, 7.2))), back) + jx, y: lerp(-v * big.tall, -500, back) + jy, z: big.z - 240 - dist + 240 * (1 - back), lens: lerp(1, 0.3, back), focus: lerp(700, dist + 60, smooth(ramp(age, 0.1, 0.8))), roll: 0.04 * (1 - back) });
        cam.yaw = -Math.atan2(cam.x, -cam.z) * back; look({ ...cam });
        const warm = smooth(ramp(glow, 0, 0.5)), a = mix(line[0].lamps[0], GOLD, warm), b = mix(s.lamps[0], [255, 190, 235], warm), on = smooth(ramp(age, 0.3, 1.2));
        const home = { ...s, deep: mix([8, 22, 48], [50, 26, 40], warm * 0.6), lamps: [b, a], name: T.line, clear: true };
        home.sky = (s.finale ??= {})[Math.round(warm * 4)] ??= (() => { const h = { ...home, sky: undefined }; return sky(h); })();
        const set = sets.beanstalk(home, t, age, on);
        set.back();
        const items = set.items;
        // The ring they stand on.
        for (const [R, w, speed] of [[640, 8, 0.25], [760, 3, -0.18], [430, 4, -0.3]]) for (let q = 0; q < 6; q++) {
            const pts = Array.from({ length: 12 }, (_, k) => { const an = q / 6 * TAU + k / 11 * 0.8 + t * speed; return [Math.cos(an) * R, 0, 110 + Math.sin(an) * R * 0.75]; });
            items.push(strand(pts, { grown: ringOn(age, 0.2 + q * 0.05, 0.8), width: w, color: q % 2 ? a : b, glow: 1.2, taper: false, alpha: 0.9 }));
        }
        items.push({ z: 5000, draw: () => { const p = see(0, 0, 100); ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, 0.36); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 860 * p.k); g.addColorStop(0, css(mix(home.deep, BLACK, 0.5), 0.95)); g.addColorStop(0.8, css(mix(home.deep, BLACK, 0.5), 0.85)); g.addColorStop(1, css(home.deep, 0)); ctx.fillStyle = g; ctx.fillRect(-1200, -1200, 2400, 2400); ctx.restore(); } });
        // A wave of light runs out from the middle and leaves them shiny.
        const edge = 1500 * ramp(glow, 0, 0.55);
        line.forEach((c, i) => {
            const at = spots[i], changed = glow > 0.1 + 0.1 * Math.abs(i - last), fresh = hit(glow - 0.1 - 0.1 * Math.abs(i - last), 5), who = changed ? c.shiny : c.who;
            const lamps = [{ angle: -Math.PI / 2 + 1.1 * Math.sin(t * 1.4 + i), color: a, power: 0.9 }, { angle: 0.6 + Math.sin(t + i), color: b, power: 0.7 }];
            let pic = who.lit(lamps, { dark: lerp(0.8, 0.34, on), shade: mix(home.deep, BLACK, 0.4) });
            if (fresh > 0.03) { const x = pic.getContext('2d'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = css(WHITE, fresh); x.fillRect(0, 0, who.n, who.n); }
            const jump = Math.max(0, Math.sin(Math.PI * ramp(glow, 0.25 + i * 0.08, 0.62 + i * 0.08))) * 70;
            items.push(player(who.bend(pic, t + i * 0.8, 0.7 * hit(glow - 0.2, 2.5) * Math.cos(glow * 11)), who, at.x, at.z, at.tall, { mirror: jump ? 0 : 0.3, y: -jump }));
            const word = c.mon.name.toUpperCase(), struck = t - T.names[i], spread = i === last ? { x: 30, y: -(big.tall + 170), z: 330, wide: 900 } : { x: at.x * 1.02, y: 128, z: at.z - 130, wide: 370 };
            if (struck > 0) items.push(hang(neon(word, struck, a, b), spread.x, spread.y, spread.z, { wide: spread.wide, roll: i === last ? -0.05 : 0, glow: mix(a, b, 0.3) }));
        });
        inDepth(items);
        if (glow > 0) {
            add(() => {
                const p = see(0, -500, 0), k = ramp(glow, 0, 0.7), q = rng('shine');
                if (k < 1) { ctx.strokeStyle = css(GOLD, 1 - k); ctx.lineWidth = 90 * (1 - k) + 2; ctx.beginPath(); ctx.arc(p.x, p.y, 40 + edge * 1.1, 0, TAU); ctx.stroke(); }
                for (let i = 0; i < 34; i++) {
                    const x = 60 + q() * 960, y = 330 + q() * 1250, at = 0.1 + q() * 3.2, z = 24 + q() * 60, life = (glow - at) / 0.55;
                    if (life <= 0 || life >= 1) continue;
                    const l = z * Math.sin(Math.PI * life);
                    ctx.drawImage(halo(GOLD).sharp, x - l, y - l, 2 * l, 2 * l);
                    ctx.fillStyle = '#fff'; ctx.beginPath(); for (let c = 0; c < 8; c++) { const d = c % 2 ? l * 0.13 : l; ctx.lineTo(x + Math.cos(c * TAU / 8) * d, y + Math.sin(c * TAU / 8) * d); } ctx.fill();
                }
            });
            const flash = 0.35 * hit(glow - 0.03, 8);
            if (flash > 0.02) add(() => fill(css(mix(GOLD, WHITE, 0.6), flash)));
        }
        const p = outCubic(ramp(t, T.names.at(-1) + 0.4, T.names.at(-1) + 0.8));
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = p * 0.95; ctx.font = FONT(50); ctx.fillStyle = css(WHITE); ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 12;
        ctx.fillText('@EmSheshan', CX - ctx.measureText('@EmSheshan').width / 2, 1665); ctx.restore();
        const burn = 1 - ramp(age, 0, 0.5);
        if (burn > 0) fill(css(mix(s.lamps[0], WHITE, 0.75), burn ** 1.5));
        const fade = ramp(t, T.end - 0.35, T.end);
        if (fade > 0) fill(css(BLACK, fade));
        return { split: 8 * hit(glow - 0.05, 4), bloom: 0.24 };
    }

    // ------------------------------------------------ lens

    const copy = () => { sx.drawImage(canvas, 0, 0); };
    /** Smears the frame along a movement: slide (px), turn (radians), scale. */
    function smear(dx, dy, turn, grow) {
        if (Math.hypot(dx, dy) + Math.abs(turn) * 700 + Math.abs(grow) * 700 < 9) return;
        for (let k = 0.5; k > 0.03; k /= 2) {
            copy();
            ctx.save(); ctx.globalAlpha = 0.5;
            ctx.translate(CX + dx * k, CY + dy * k); ctx.rotate(turn * k); ctx.scale(1 + grow * k, 1 + grow * k); ctx.drawImage(spare, -CX, -CY);
            ctx.restore();
        }
    }
    function bloom(alpha) {
        smx.globalCompositeOperation = 'source-over'; smx.drawImage(canvas, 0, 0, small.width, small.height);
        smx.globalCompositeOperation = 'multiply'; smx.drawImage(small, 0, 0);
        const far = soft(small, 7);
        add(() => { ctx.globalAlpha = alpha * 0.5; ctx.drawImage(small, 0, 0, W, H); ctx.globalAlpha = alpha * 0.8; ctx.drawImage(far, 0, 0, W, H); });
    }
    function split(px) {
        px = Math.round(px);
        if (px < 2) return;
        const im = ctx.getImageData(0, 0, W, H), d = im.data, s = d.slice();
        for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
            d[o] = s[(y * W + Math.min(W - 1, x + px)) * 4];
            d[o + 2] = s[(y * W + Math.max(0, x - px)) * 4 + 2];
        }
        ctx.putImageData(im, 0, 0);
    }
    const vignette = layer(W, H, (x) => {
        const g = x.createRadialGradient(CX, CY - 40, 520, CX, CY - 40, 1200);
        g.addColorStop(0, css(BLACK, 0)); g.addColorStop(0.6, css(BLACK, 0.35)); g.addColorStop(1, css(BLACK, 0.9));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
    });

    const shotAt = (t) => line.find((s) => t < s.end);
    return (t) => {
        const film = t < line[0].start ? title : t >= T.line ? together : (u) => stageShot(shotAt(t), u);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        // Roll turns the whole picture, so it is done here for everything.
        const s = t >= line[0].start && t < T.line ? shotAt(t) : null, now = s && stageCam(s, t);
        ctx.save();
        ctx.translate(CX, CY); ctx.rotate(now ? now.roll : 0); ctx.translate(-CX, -CY);
        const lens = film(t);
        ctx.restore();
        ctx.globalAlpha = 1;
        if (now) {
            const next = stageCam(s, t + 0.6 / FPS);
            smear(-(next.yaw - now.yaw) * F - (next.x - now.x) * F / -now.z * 0.6, -((next.pitch ?? 0) - (now.pitch ?? 0)) * F, next.roll - now.roll, Math.abs(next.z - now.z) > 4 ? (now.z / next.z - 1) * 0.6 : 0);
        }
        bloom(lens.bloom);
        ctx.drawImage(vignette, 0, 0);
        split(lens.split);
        return canvas;
    };
}
