// relief.mjs — a flat drawing as a lit 3D model.
//
// The drawing is inflated into a relief: the whole body bulges, and so does
// every part closed in by the line art, so a horn or a scale gets its own
// roundness. That makes a height map, a normal map and a mesh; the drawing is
// the mesh's texture, so the UV of a vertex is simply where it sits in the art.
// Each frame is lit in texture space (colour, bumps, shine, cast shadows) and
// the result is drawn through the turned mesh.
//
// It is a relief, not a full model: it holds up to about 35 degrees each way.

import { createCanvas } from 'canvas';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

/**
 * Inflates a mask like a balloon pinned at its edge, 0-1. Solves the screened
 * Poisson equation, which rounds thin parts fully and levels off in the middle
 * of parts wider than about `radius` cells.
 */
function inflate(solid, n, radius) {
    const u = new Float32Array(n * n), k = 1 / (radius * radius), w = 1.85;
    for (let pass = 0; pass < radius * 5; pass++) {
        for (let y = 1; y < n - 1; y++) {
            for (let i = y * n + 1, end = i + n - 2; i < end; i++) {
                if (solid[i]) u[i] += w * ((u[i - 1] + u[i + 1] + u[i - n] + u[i + n] + k) / (4 + k) - u[i]);
            }
        }
    }
    return u.map((v) => Math.sqrt(clamp(v)));
}

/** Box blur, twice, in place. */
function soften(a, n, r) {
    const line = new Float32Array(n);
    for (let pass = 0; pass < 2; pass++) {
        for (const [step, stride] of [[1, n], [n, 1]]) {
            for (let j = 0; j < n; j++) {
                const o = j * stride;
                let sum = 0;
                for (let i = -r; i <= r; i++) sum += a[o + clamp(i, 0, n - 1) * step];
                for (let i = 0; i < n; i++) {
                    line[i] = sum / (2 * r + 1);
                    sum += a[o + Math.min(n - 1, i + r + 1) * step] - a[o + Math.max(0, i - r) * step];
                }
                for (let i = 0; i < n; i++) a[o + i * step] = line[i];
            }
        }
    }
    return a;
}

function resize(a, from, to) {
    const out = new Float32Array(to * to), k = (from - 1) / (to - 1);
    for (let y = 0; y < to; y++) {
        const v = y * k, j = Math.min(from - 2, v | 0), fv = v - j;
        for (let x = 0; x < to; x++) {
            const u = x * k, i = Math.min(from - 2, u | 0), fu = u - i, o = j * from + i;
            out[y * to + x] = (a[o] * (1 - fu) + a[o + 1] * fu) * (1 - fv) + (a[o + from] * (1 - fu) + a[o + from + 1] * fu) * fv;
        }
    }
    return out;
}

const CELL = 10;                   // mesh spacing, in texture pixels
const SHADOW = 4;                  // shadows are worked out this much coarser

export class Relief {
    /** metal: colours in the art that should shine like metal, as [r, g, b]. */
    constructor(img, { size = 1400, metal = [] } = {}) {
        const n = this.n = size;
        this.color = this.#texture(img, metal);
        const { a, luma, box } = this.color;
        this.box = box;

        // Height: the whole figure, plus every part between the drawn lines.
        const gn = Math.round(n / 6), ln = Math.round(n / 3);
        const mask = (m, test) => Uint8Array.from({ length: m * m }, (_, i) => {
            const s = n / m, o = Math.floor((Math.floor(i / m) + 0.5) * s) * n + Math.floor((i % m + 0.5) * s);
            return a[o] > 127 && test(o) ? 1 : 0;
        });
        const body = resize(inflate(mask(gn, () => true), gn, gn * 0.1), gn, n);
        const parts = resize(inflate(mask(ln, (o) => luma[o] > 34), ln, ln * 0.035), ln, n);
        const h = this.height = new Float32Array(n * n);
        const big = 0.15 * box.h, small = 0.034 * box.h;
        for (let i = 0; i < h.length; i++) h[i] = body[i] * big + parts[i] * small;
        soften(h, n, 3);

        // Normals, and how sunken each point is (creases catch less light).
        this.nx = new Float32Array(n * n);
        this.ny = new Float32Array(n * n);
        this.nz = new Float32Array(n * n);
        const wide = soften(h.slice(), n, 14);
        this.open = new Float32Array(n * n);
        for (let y = 1; y < n - 1; y++) {
            for (let x = 1; x < n - 1; x++) {
                const i = y * n + x, dx = (h[i - 1] - h[i + 1]) / 2, dy = (h[i - n] - h[i + n]) / 2;
                const l = 1 / Math.hypot(dx, dy, 1);
                this.nx[i] = dx * l; this.ny[i] = dy * l; this.nz[i] = l;
                this.open[i] = clamp(1 - (wide[i] - h[i]) / (0.02 * box.h), 0.35, 1);
            }
        }

        // Coarse height for shadows; the mesh.
        const sn = this.sn = Math.floor(n / SHADOW);
        this.low = Float32Array.from({ length: sn * sn }, (_, i) => h[Math.floor(i / sn) * SHADOW * n + (i % sn) * SHADOW]);
        const g = this.g = Math.floor((n - 1) / CELL);
        this.quads = [];
        for (let j = 0; j < g - 1; j++) {
            for (let i = 0; i < g - 1; i++) {
                let seen = false;
                for (let y = j * CELL; y <= (j + 1) * CELL && !seen; y += 2) {
                    for (let x = i * CELL; x <= (i + 1) * CELL && !seen; x += 2) seen = a[y * n + x] > 0;
                }
                if (seen) this.quads.push(j * g + i);
            }
        }
        this.lit = new Float32Array(n * n * 3);
    }

    /** Reads a picture into linear colour, alpha, and a shine map. */
    #texture(img, metal) {
        const n = this.n, c = createCanvas(n, n), x = c.getContext('2d');
        x.drawImage(img, n * 0.03, n * 0.03, n * 0.94, n * 0.94);
        const d = x.getImageData(0, 0, n, n).data;
        const rgb = new Float32Array(n * n * 3), a = new Uint8Array(n * n), luma = new Uint8Array(n * n), shine = new Float32Array(n * n);
        let x0 = n, x1 = 0, y0 = n, y1 = 0;
        for (let i = 0, o = 0; o < n * n; i += 4, o++) {
            a[o] = d[i + 3];
            for (let k = 0; k < 3; k++) rgb[o * 3 + k] = (d[i + k] / 255) ** 2;
            luma[o] = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
            if (a[o] > 40) {
                const px = o % n, py = Math.floor(o / n);
                x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
            }
            // Compare hue, not brightness: shaded gold is still gold.
            const len = Math.hypot(d[i], d[i + 1], d[i + 2]) || 1;
            for (const m of metal) {
                const ml = Math.hypot(...m), dot = (d[i] * m[0] + d[i + 1] * m[1] + d[i + 2] * m[2]) / (len * ml);
                if (luma[o] > 60) shine[o] = Math.max(shine[o], clamp((dot - 0.975) / 0.015));
            }
        }
        return { rgb, a, luma, shine: soften(shine, n, 2), box: { x0, x1, y0, y1, cx: (x0 + x1) / 2, h: y1 - y0, w: x1 - x0 } };
    }

    /** Another texture for the same mesh, such as the shiny. */
    skin(img, metal = []) {
        return this.#texture(img, metal);
    }

    /**
     * Lights the texture. Positions are in body heights from the feet: x right,
     * y up, z towards the viewer. lights: { x, y, z, color: [r, g, b], power,
     * reach, shadow }. mode: 'lit', 'clay' (no colour) or 'normals'.
     */
    light(lights, { yaw = 0, ambient = [0.1, 0.1, 0.16], rim = [0, 0, 0], skin = this.color, mode = 'lit' } = {}) {
        const { n, nx, ny, nz, open, height, lit, box } = this, { rgb, a, shine } = skin;
        this.a = a;
        if (mode === 'normals') {
            for (let i = 0, o = 0; i < n * n; i++, o += 3) {
                lit[o] = (nx[i] * 0.5 + 0.5) ** 2; lit[o + 1] = (0.5 - ny[i] * 0.5) ** 2; lit[o + 2] = nz[i] ** 2;
            }
            return;
        }
        // Turn the lights and the eye into the model's own space.
        const cs = Math.cos(yaw), sn = Math.sin(yaw);
        const local = (x, y, z) => [box.cx + (x * cs - z * sn) * box.h, box.y1 - y * box.h, (x * sn + z * cs) * box.h];
        const set = lights.filter((l) => l.power > 0.001).map((l) => {
            const at = local(l.x, l.y, l.z);
            return { ...l, at, shade: l.shadow ? this.#shadow(at) : null, r2: ((l.reach ?? 0.7) * box.h) ** 2 };
        });
        const vx = -sn, vz = cs;
        const clay = mode === 'clay';
        for (let y = 1; y < n - 1; y++) {
            for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) {
                if (!a[i]) continue;
                const X = nx[i], Y = ny[i], Z = nz[i], o = i * 3, dim = open[i];
                const m = clay ? 0 : shine[i];
                const ar = clay ? 0.42 : rgb[o], ag = clay ? 0.42 : rgb[o + 1], ab = clay ? 0.46 : rgb[o + 2];
                const facing = Math.max(0, X * vx + Z * vz), edge = (1 - facing) ** 3 * dim;
                let r = ambient[0] * dim, g = ambient[1] * dim, b = ambient[2] * dim;
                let sr = rim[0] * edge, sg = rim[1] * edge, sb = rim[2] * edge;
                for (let q = 0; q < set.length; q++) {
                    const l = set[q];
                    let lx = l.at[0] - x, ly = l.at[1] - y, lz = l.at[2] - height[i];
                    const d2 = lx * lx + ly * ly + lz * lz, inv = 1 / Math.sqrt(d2);
                    lx *= inv; ly *= inv; lz *= inv;
                    const nl = X * lx + Y * ly + Z * lz;
                    if (nl <= -0.15) continue;
                    let p = l.power / (1 + d2 / l.r2) * dim;
                    if (l.shade) p *= l.shade[((y / SHADOW) | 0) * this.sn + ((x / SHADOW) | 0)];
                    const diff = p * (nl + 0.15) / 1.15;
                    // Blinn highlight: tight and tinted on metal, faint elsewhere.
                    const hx = lx + vx, hz = lz + vz;
                    let s = Math.max(0, (X * hx + Y * ly + Z * hz) / Math.sqrt(hx * hx + ly * ly + hz * hz));
                    s *= s; s *= s; s *= s; s *= s;                // ^16
                    const s2 = s * s;
                    const spec = p * (0.16 * s + m * (0.9 * s + 2.2 * s2 * s2));
                    r += diff * l.color[0]; g += diff * l.color[1]; b += diff * l.color[2];
                    sr += spec * l.color[0]; sg += spec * l.color[1]; sb += spec * l.color[2];
                }
                const w = 1 - m;                                    // metal tints its highlight
                lit[o] = ar * r + sr * (w + m * ar * 1.8);
                lit[o + 1] = ag * g + sg * (w + m * ag * 1.8);
                lit[o + 2] = ab * b + sb * (w + m * ab * 1.8);
            }
        }
    }

    /** What one light can't reach, because another part is in the way. */
    #shadow([lx, ly, lz]) {
        const { sn, low } = this, out = new Float32Array(sn * sn).fill(1);
        const steps = 22, span = 0.3 * this.box.h;
        for (let y = 0; y < sn; y++) {
            for (let x = 0; x < sn; x++) {
                const i = y * sn + x, h = low[i];
                if (h <= 0) continue;
                const dx = lx - x * SHADOW, dy = ly - y * SHADOW, dz = lz - h, flat = Math.hypot(dx, dy) || 1;
                const far = Math.min(flat, span) / steps;
                let block = 0;
                for (let s = 1; s <= steps; s++) {
                    const u = ((x * SHADOW + dx / flat * far * s) / SHADOW) | 0, v = ((y * SHADOW + dy / flat * far * s) / SHADOW) | 0;
                    if (u < 0 || v < 0 || u >= sn || v >= sn) break;
                    block = Math.max(block, (low[v * sn + u] - h - dz / flat * far * s) / (4 + far * s * 0.12));
                }
                out[i] = 1 - 0.8 * clamp(block);
            }
        }
        return soften(out, sn, 2);
    }

    /**
     * Draws the lit model into a w x h canvas, standing at (x, foot), `tall`
     * pixels high. twist turns the head further than the feet; the rest as in
     * Puppet.pose(), as fractions of the body's height.
     */
    draw(w, h, { x, foot, tall, yaw = 0, twist = 0, t = 0, breathe = 0.012, sway = 0.006, lean = 0, tremble = 0, wire = 0 }) {
        const { n, g, box, height, lit, a } = this, k = tall / box.h, eye = 3.2 * box.h;
        const px = new Float32Array(g * g * 2), py = new Float32Array(g * g * 2), pz = new Float32Array(g * g * 2);
        const br = Math.sin(TAU * t / 1.6), sw = Math.sin(TAU * t / 3.2 + 0.6);
        for (let j = 0; j < g; j++) {
            const up = clamp((box.y1 - j * CELL) / box.h, 0, 1.1), pin = smooth(clamp(up / 0.25));
            const an = yaw + twist * smooth(clamp(up)), c = Math.cos(an), s = Math.sin(an);
            for (let i = 0; i < g; i++) {
                const v = j * g + i, H = height[j * CELL * n + i * CELL];
                const ex = (i * CELL - box.cx) / box.h, ey = (j * CELL - box.y1) / box.h;
                const X = i * CELL - box.cx + box.h * (sway * sw * up ** 1.6 + lean * up ** 1.4 + breathe * br * ex * pin
                    + tremble * pin * up * Math.sin(t * 173 + ey * 9));
                const Y = j * CELL - box.y1 + box.h * (-breathe * br * up - Math.abs(lean) * 0.25 * up * up
                    + tremble * pin * up * 0.6 * Math.cos(t * 211 + ex * 9));
                for (let side = 0; side < 2; side++) {               // front, then a shallower back
                    const Zo = side ? -H * 0.5 : H, Z = -X * s + Zo * c, p = eye / (eye - Z), q = v + side * g * g;
                    px[q] = x + (X * c + Zo * s) * k * p;
                    py[q] = foot + ((Y + box.h * 0.5) * p - box.h * 0.5) * k;
                    pz[q] = Z;
                }
            }
        }

        const canvas = createCanvas(w, h), ctx = canvas.getContext('2d'), im = ctx.createImageData(w, h), out = im.data;
        const order = [];
        for (const v of this.quads) order.push(v, v + g * g);
        order.sort((p, q) => pz[p] + pz[p + g + 1] - pz[q] - pz[q + g + 1]);   // far to near

        const tri = (A, B, C, ua, va, ub, vb, uc, vc, dark) => {
            const ax = px[A], ay = py[A], bx = px[B], by = py[B], cx = px[C], cy = py[C];
            const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
            if (Math.abs(area) < 1e-4) return;
            const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
            const inv = 1 / area;
            const w1x = (cy - ay) * inv, w1y = -(cx - ax) * inv, w2x = -(by - ay) * inv, w2y = (bx - ax) * inv;
            const ux = w1x * (ub - ua) + w2x * (uc - ua), vx = w1x * (vb - va) + w2x * (vc - va);
            for (let Y = y0; Y <= y1; Y++) {
                // Where this row crosses the triangle.
                let l = Infinity, r = -Infinity;
                const cross = (x1, yy1, x2, yy2) => {
                    if ((yy1 <= Y && yy2 > Y) || (yy2 <= Y && yy1 > Y)) {
                        const X = x1 + (Y - yy1) / (yy2 - yy1) * (x2 - x1);
                        l = Math.min(l, X); r = Math.max(r, X);
                    }
                };
                cross(ax, ay, bx, by); cross(bx, by, cx, cy); cross(cx, cy, ax, ay);
                const X0 = Math.max(0, Math.ceil(l)), X1 = Math.min(w - 1, Math.ceil(r) - 1);
                if (X0 > X1) continue;
                const a1 = (X0 - ax) * w1x + (Y - ay) * w1y, a2 = (X0 - ax) * w2x + (Y - ay) * w2y;
                let u = ua + a1 * (ub - ua) + a2 * (uc - ua), v = va + a1 * (vb - va) + a2 * (vc - va);
                for (let X = X0; X <= X1; X++, u += ux, v += vx) {
                    const iu = u | 0, iv = v | 0;
                    if (iu < 1 || iv < 1 || iu >= n - 2 || iv >= n - 2) continue;
                    const fu = u - iu, fv = v - iv, q = iv * n + iu;
                    const c0 = (1 - fu) * (1 - fv) * a[q], c1 = fu * (1 - fv) * a[q + 1], c2 = (1 - fu) * fv * a[q + n], c3 = fu * fv * a[q + n + 1];
                    const al = c0 + c1 + c2 + c3;
                    if (al < 2) continue;
                    const o = (Y * w + X) * 4, p = q * 3, cover = al / 255, z = dark / al;
                    const under = out[o + 3] / 255 * (1 - cover), sum = cover + under;
                    for (let e = 0; e < 3; e++) {
                        const L = (lit[p + e] * c0 + lit[p + 3 + e] * c1 + lit[p + n * 3 + e] * c2 + lit[p + n * 3 + 3 + e] * c3) * z;
                        // Bright light rolls off instead of clipping.
                        const T = 255 * Math.sqrt(L < 0.6 ? L : 0.6 + 0.4 * (1 - Math.exp((0.6 - L) / 0.4)));
                        out[o + e] = (T * cover + out[o + e] * under) / sum;
                    }
                    out[o + 3] = sum * 255;
                }
            }
        };
        for (const v of order) {
            const f = v % (g * g), i = (f % g) * CELL, j = Math.floor(f / g) * CELL, e = CELL, dark = v === f ? 1 : 0.35;
            tri(v, v + 1, v + g, i, j, i + e, j, i, j + e, dark);
            tri(v + 1, v + g + 1, v + g, i + e, j, i + e, j + e, i, j + e, dark);
        }
        ctx.putImageData(im, 0, 0);

        if (wire) {                                                 // the mesh itself, thinned out
            ctx.globalCompositeOperation = 'source-atop';
            ctx.strokeStyle = `rgba(255,255,255,${wire})`;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            const every = 3;
            for (const v of this.quads) {
                const i = v % g, j = Math.floor(v / g);
                if (j % every === 0) { ctx.moveTo(px[v], py[v]); ctx.lineTo(px[v + 1], py[v + 1]); }
                if (i % every === 0) { ctx.moveTo(px[v], py[v]); ctx.lineTo(px[v + g], py[v + g]); }
                if (i % every === j % every) { ctx.moveTo(px[v], py[v]); ctx.lineTo(px[v + g + 1], py[v + g + 1]); }
            }
            ctx.stroke();
        }
        return canvas;
    }
}
