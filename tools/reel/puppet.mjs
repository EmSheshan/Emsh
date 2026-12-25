// puppet.mjs — moves a still drawing by its joints, and lights it.
//
// The drawing keeps the look it was drawn with. Lamps only add a hard bright
// edge where they shine from, along the outline and beside the inked lines.

import { createCanvas } from 'canvas';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const TAU = Math.PI * 2;
const css = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;

const layer = (w, h, paint) => { const c = createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); paint(c.getContext('2d'), c); return c; };

export function tinted(src, color) {
    return layer(src.width, src.height, (x) => {
        x.drawImage(src, 0, 0);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = css(color);
        x.fillRect(0, 0, src.width, src.height);
    });
}

/** Blurs by about `px`: shrinks in halves, then grows back. */
export function soft(src, px) {
    if (px < 0.7) return src;
    const { width: w, height: h } = src, steps = Math.max(1, Math.log2(px / 0.9)), sizes = [];
    for (let i = 1; i <= Math.ceil(steps); i++) sizes.push(2 ** Math.min(i, steps));
    let cur = src;
    for (const f of [...sizes, ...sizes.slice(0, -1).reverse()]) {
        const from = cur;
        cur = layer(w / f, h / f, (x, c) => x.drawImage(from, 0, 0, from.width, from.height, 0, 0, c.width, c.height));
    }
    return cur;                                            // smaller than src: draw it at src's size
}

const ART = 1100, EDGE = 70, N = ART + 2 * EDGE, CELL = 20, G = N / CELL + 1;

export class Puppet {
    /** joints: { at, to, r, swing, rate, lag }; see bend(). */
    constructor(img, { joints = [], eyes = [], face }) {
        this.art = layer(N, N, (x) => x.drawImage(img, EDGE, EDGE, ART, ART));
        const d = this.art.getContext('2d').getImageData(0, 0, N, N).data;
        let x0 = N, x1 = 0, y0 = N, y1 = 0;
        this.lines = layer(N, N, (x) => {
            const im = x.createImageData(N, N);
            for (let i = 0, o = 0; o < N * N; i += 4, o++) {
                if (d[i + 3] < 40) continue;
                const px = o % N, py = (o / N) | 0;
                x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
                im.data[i + 3] = d[i + 3] * clamp((46 - 0.3 * d[i] - 0.59 * d[i + 1] - 0.11 * d[i + 2]) / 24);
            }
            x.putImageData(im, 0, 0);
        });
        this.box = { cx: (x0 + x1) / 2, y1, h: y1 - y0, w: x1 - x0, y0 };
        this.n = N;
        const at = ([x, y]) => [EDGE + x * ART, EDGE + y * ART];
        this.eyes = eyes.map(at);
        this.face = at(face ?? [0.5, 0.3]);
        this.joints = joints.map((j) => {
            const [ax, ay] = at(j.at), [bx, by] = at(j.to), long = Math.hypot(bx - ax, by - ay);
            return { ...j, ax, ay, ux: (bx - ax) / long, uy: (by - ay) / long, long, r: j.r * ART };
        });
    }

    /** How high above the feet a point of the drawing is, and how far right of the middle, in body heights. */
    place([x, y]) { return [(x - this.box.cx) / this.box.h, (this.box.y1 - y) / this.box.h]; }

    /**
     * The art lit by lamps: { angle it shines from, color, power 0-1 }.
     * dark 0-1 sinks it into shadow of the colour `shade`; `eyes` 0-1 lights
     * them in eyeColor.
     */
    lit(lamps, { dark = 0, shade = [6, 6, 22], eyes = 0, eyeColor = [255, 60, 60], edge = 11 } = {}) {
        const { cx, y1, h } = this.box, cy = y1 - h / 2;
        return layer(N, N, (x) => {
            x.drawImage(this.art, 0, 0);
            x.globalCompositeOperation = 'source-atop';
            if (dark > 0) {                                  // deeper towards the feet
                const g = x.createLinearGradient(0, y1 - h, 0, y1);
                g.addColorStop(0, css(shade, dark * 0.86)); g.addColorStop(1, css(shade, clamp(dark * 1.12)));
                x.fillStyle = g;
                x.fillRect(0, 0, N, N);
            }
            for (const l of lamps) {
                if (l.power < 0.02) continue;
                const dx = Math.cos(l.angle), dy = Math.sin(l.angle), p = clamp(l.power);
                const g = x.createLinearGradient(cx + dx * h * 0.55, cy + dy * h * 0.55, cx - dx * h * 0.05, cy - dy * h * 0.05);
                g.addColorStop(0, css(l.color, 0.3 * p)); g.addColorStop(1, css(l.color, 0));
                x.fillStyle = g;
                x.fillRect(0, 0, N, N);
                const bright = l.color.map((c) => Math.round(lerp(c, 255, 0.3)));
                x.globalAlpha = 0.3 * p;
                x.drawImage(this.#lip(this.lines, bright, dx * 4, dy * 4, false), 0, 0);
                x.globalAlpha = 0.4 * p;
                x.drawImage(this.#lip(this.art, bright, dx * edge * 2.4, dy * edge * 2.4, true), 0, 0);
                x.globalAlpha = p;
                x.drawImage(this.#lip(this.art, bright, dx * edge, dy * edge, true), 0, 0);
                x.globalAlpha = 1;
            }
            if (eyes > 0.01) for (const [ex, ey] of this.eyes) {
                x.globalCompositeOperation = 'lighter';
                const r = 0.055 * h, g = x.createRadialGradient(ex, ey, 0, ex, ey, r);
                g.addColorStop(0, `rgba(255,255,255,${eyes})`); g.addColorStop(0.22, css(eyeColor, eyes)); g.addColorStop(1, css(eyeColor, 0));
                x.fillStyle = g;
                x.fillRect(ex - r, ey - r, 2 * r, 2 * r);
            }
        });
    }

    #lip(src, color, dx, dy, inside) {
        return layer(N, N, (x) => {
            x.drawImage(tinted(src, color), inside ? 0 : -dx, inside ? 0 : -dy);
            x.globalCompositeOperation = 'destination-out';
            x.drawImage(src, inside ? -dx : 0, inside ? -dy : 0);
        });
    }

    /**
     * Turns every joint around `at`. The part from there towards `to`, within
     * r of that line, follows: not at all at the joint, fully halfway along.
     * jolt adds to the idle swing (1 = as far again).
     */
    bend(pic, t, jolt = 0, breath = 0.008) {
        const from = pic.getContext('2d').getImageData(0, 0, N, N).data, { cx, y1, h } = this.box;
        const turn = this.joints.map((j) => (j.swing * Math.PI / 180) * (Math.sin(TAU * (t * j.rate - (j.lag ?? 0))) * 0.8 + 0.2 * Math.sin(TAU * (t * j.rate * 2.3 - (j.lag ?? 0))) + jolt * 1.6));
        const br = 1 + breath * Math.sin(TAU * t * 0.5);
        const gx = new Float32Array(G * G), gy = new Float32Array(G * G);
        for (let v = 0; v < G * G; v++) {
            let x = (v % G) * CELL, y = Math.floor(v / G) * CELL;
            y = y1 + (y - y1) / br;
            x = cx + (x - cx) * (1 + (br - 1) * 0.5);
            this.joints.forEach((j, i) => {
                const dx = x - j.ax, dy = y - j.ay, along = (dx * j.ux + dy * j.uy) / j.long, off = Math.abs(dx * j.uy - dy * j.ux);
                const w = smooth(ramp(along, -0.05, 0.6)) * (1 - smooth(ramp(off, j.r * 0.6, j.r))) * (1 - smooth(ramp(along, 2.4, 3)));
                if (w <= 0) return;
                const a = -turn[i] * w, c = Math.cos(a), s = Math.sin(a);
                x = j.ax + dx * c - dy * s;
                y = j.ay + dx * s + dy * c;
            });
            gx[v] = x; gy[v] = y;
        }
        return layer(N, N, (ctx) => {
            const im = ctx.createImageData(N, N), to = im.data;
            for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
                const v = j * G + i;
                for (let b = 0; b < CELL; b++) {
                    const q = b / CELL;
                    let u = lerp(gx[v], gx[v + G], q), w = lerp(gy[v], gy[v + G], q);
                    const du = (lerp(gx[v + 1], gx[v + G + 1], q) - u) / CELL, dw = (lerp(gy[v + 1], gy[v + G + 1], q) - w) / CELL;
                    let o = ((j * CELL + b) * N + i * CELL) * 4;
                    for (let a = 0; a < CELL; a++, u += du, w += dw, o += 4) {
                        const iu = u | 0, iv = w | 0;
                        if (iu < 0 || iv < 0 || iu >= N - 1 || iv >= N - 1) continue;
                        const p = (iv * N + iu) * 4, r = p + N * 4, fu = u - iu, fv = w - iv;
                        const A = (1 - fu) * (1 - fv) * from[p + 3], B = fu * (1 - fv) * from[p + 7], C = (1 - fu) * fv * from[r + 3], D = fu * fv * from[r + 7], s = A + B + C + D;
                        if (s < 1) continue;
                        to[o] = (A * from[p] + B * from[p + 4] + C * from[r] + D * from[r + 4]) / s;
                        to[o + 1] = (A * from[p + 1] + B * from[p + 5] + C * from[r + 1] + D * from[r + 5]) / s;
                        to[o + 2] = (A * from[p + 2] + B * from[p + 6] + C * from[r + 2] + D * from[r + 6]) / s;
                        to[o + 3] = s;
                    }
                }
            }
            ctx.putImageData(im, 0, 0);
        });
    }
}
