// audio.mjs — sound for the reels, synthesized from scratch: no samples, so
// nothing to license.
//
//   makeCry(mon)            a Game Boy-style cry, shaped by the dex entry
//   makeSoundtrack(mon, cry) hits, music and the cry, on the timeline
//
// Everything is seeded by the Pokémon's id: the same one always sounds the same.

import { T, WIPES, BEAT, statAt } from './timeline.mjs';

export const RATE = 48000;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Small seeded random generator (mulberry32 over an FNV hash). */
export function rng(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
        h = (h + 0x6d2b79f5) | 0;
        let t = Math.imul(h ^ (h >>> 15), 1 | h);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// How a type colours the voice: noise (breath and grit), vibrato, growl
// (fast throb), and bend (how far the pitch swings).
const VOICES = {
    Fire: { noise: 0.2 }, Water: { vibrato: 0.5 }, Electric: { noise: 0.15, growl: 0.4 },
    Ice: { vibrato: 0.3 }, Fighting: { growl: 0.3 }, Poison: { vibrato: 0.4, growl: 0.2 },
    Ground: { growl: 0.35, noise: 0.1 }, Flying: { bend: 0.4 }, Psychic: { vibrato: 0.6, bend: 0.2 },
    Bug: { growl: 0.5 }, Rock: { growl: 0.3, noise: 0.2 }, Ghost: { vibrato: 0.8, bend: 0.4 },
    Dragon: { growl: 0.4, bend: 0.2 }, Dark: { growl: 0.3, noise: 0.15 },
    Steel: { growl: 0.2, noise: 0.1 }, Fairy: { vibrato: 0.4, bend: 0.3 },
};

/**
 * Bigger, heavier Pokémon are lower and longer; fast ones are clipped; Attack
 * adds growl and Sp. Atk a purer tone; the types add their own texture.
 * Two pulse channels and a noise channel, updated 60 times a second in 16
 * volume steps like the original hardware, then through a moving "mouth".
 */
export function makeCry(mon) {
    const r = rng(`cry:${mon.id}`);
    const st = mon.baseStats;
    const v = { noise: 0, vibrato: 0, growl: 0, bend: 0 };
    for (const t of mon.types) for (const k in v) v[k] += VOICES[t]?.[k] ?? 0;

    const size = clamp(0.6 * (Math.log10(Math.max(0.3, mon.weightkg ?? 20)) + 0.5) / 3.5
        + 0.4 * clamp((mon.heightm ?? 1) / 3));
    const base = 620 * 2 ** (-2.5 * size + (r() - 0.5) * 0.4);
    const length = (0.55 + 0.75 * size + 0.4 * st.hp / 255) * (1.15 - st.spe / 700);
    const growl = clamp(v.growl * 0.7 + st.atk / 500);
    const noise = clamp(0.1 + v.noise + size * 0.12 - st.spa / 1500, 0.05, 0.5);
    const duty = [0.25, 0.5, 0.125][Math.floor(r() * 3)];
    const growlHz = lerp(46, 27, size), vibHz = 6 + r() * 5;

    // Syllables: up to two short calls, then the long one. Each has a pitch
    // curve of [time 0-1, multiple of base].
    const lead = 1 + Math.floor(r() * 2);
    const syl = [];
    let at = 0;
    for (let i = 0; i < lead; i++) {
        const d = 0.09 + r() * 0.07 + size * 0.03;
        const p = 0.85 + r() * 0.5;
        syl.push({ at, d, gain: 0.75, curve: [[0, p], [0.3, p * 1.25], [1, p * 0.8]] });
        at += d + 0.025;
    }
    const top = 1.55 + r() * 0.4 + v.bend * 0.5;
    syl.push({ at, d: length, gain: 1, curve: [[0, 0.8], [0.1, top], [0.3, top * (0.86 + r() * 0.1)],
        [0.55, top * (0.9 + r() * 0.22)], [1, 0.55 + r() * 0.15]] });
    const total = at + length;

    const n = Math.ceil((total + 0.5) * RATE);
    const out = new Float32Array(n);
    let p1 = 0, p2 = 0, p3 = 0, clock = 0, lfsr = 0x7fff, bit = 1;
    let freq = base, amp = 0, prog = 0;
    const low = [0, 0, 0], band = [0, 0, 0];
    for (let i = 0; i < Math.ceil(total * RATE); i++) {
        const t = i / RATE;
        if (i % (RATE / 60) === 0) {                      // one hardware tick
            const s = syl.findLast((x) => t >= x.at);
            prog = (t - s.at) / s.d;
            if (prog > 1) amp = 0;
            else {
                const k = Math.max(1, s.curve.findIndex(([q]) => q >= prog));
                const [q0, m0] = s.curve[k - 1], [q1, m1] = s.curve[k];
                freq = base * lerp(m0, m1, (prog - q0) / (q1 - q0))
                    * (1 + 0.035 * v.vibrato * Math.sin(TAU * vibHz * t) * Math.min(1, prog * 4));
                const env = Math.min(1, prog * 14) * (1 - prog) ** 0.55;
                amp = Math.ceil(env * 15) / 15 * s.gain;
            }
        }
        p1 = (p1 + freq / RATE) % 1;
        p2 = (p2 + freq * 1.012 / RATE) % 1;
        p3 = (p3 + freq * 0.5 / RATE) % 1;
        clock += freq * 14 / RATE;
        while (clock >= 1) {
            clock--;
            const x = (lfsr ^ (lfsr >> 1)) & 1;
            lfsr = (lfsr >> 1) | (x << 14);
            bit = lfsr & 1 ? 1 : -1;
        }
        const throb = 1 - growl * 0.75 * (0.5 + 0.5 * Math.sin(TAU * growlHz * t + 2 * Math.sin(TAU * 7 * t)));
        const x = ((p1 < duty ? 1 : -1) * 0.42 + (p2 < 0.5 ? 1 : -1) * 0.3
            + (p3 < 0.5 ? 1 : -1) * 0.34 * size + bit * noise) * amp * throb;

        // The mouth: resonances that open and close with the call.
        const open = Math.sin(Math.PI * clamp(prog) ** 0.6);
        const F = [lerp(320, 820, open), lerp(900, 1700, open), 2900].map((f) => f * lerp(1.35, 0.85, size));
        let y = x * 0.3;
        for (let b = 0; b < 3; b++) {                     // state-variable band-pass
            const g = 2 * Math.sin(Math.PI * Math.min(0.2, F[b] / RATE));
            low[b] += g * band[b];
            band[b] += g * (x - low[b] - 0.28 * band[b]);
            y += band[b] * [0.5, 0.34, 0.16][b];
        }
        out[i] = Math.tanh(y * 1.7);
    }
    let slow = 0;                                         // remove the pulses' DC offset
    for (let i = 0; i < n; i++) { slow += 0.006 * (out[i] - slow); out[i] -= slow; }
    const wet = reverb(out, 0.62);
    for (let i = 0; i < n; i++) out[i] += wet[i] * 0.22;
    return normalize(out, 0.95);
}

/** Loudness of a sound over time, 0-1, one value per video frame. */
export function envelope(buf, fps) {
    const step = RATE / fps, out = [];
    for (let i = 0; i < buf.length; i += step) {
        let sum = 0;
        const a = Math.floor(i), b = Math.min(buf.length, Math.floor(i + step));
        for (let k = a; k < b; k++) sum += buf[k] ** 2;
        out.push(Math.sqrt(sum / Math.max(1, b - a)));
    }
    const max = Math.max(...out, 1e-6);
    return out.map((x) => x / max);
}

function normalize(buf, peak) {
    let max = 1e-6;
    for (const x of buf) max = Math.max(max, Math.abs(x));
    for (let i = 0; i < buf.length; i++) buf[i] *= peak / max;
    return buf;
}

/** A plain Schroeder reverb: four combs into two all-passes. */
function reverb(src, feedback) {
    const out = new Float32Array(src.length);
    for (const ms of [29.7, 37.1, 41.1, 43.7]) {
        const d = Math.round(ms * RATE / 1000), line = new Float32Array(d);
        let lp = 0;
        for (let i = 0; i < src.length; i++) {
            const y = line[i % d];
            lp += 0.45 * (y - lp);
            line[i % d] = src[i] + lp * feedback * 1.25;
            out[i] += y * 0.25;
        }
    }
    for (const ms of [5, 1.7]) {
        const d = Math.round(ms * RATE / 1000), line = new Float32Array(d);
        for (let i = 0; i < out.length; i++) {
            const y = line[i % d], x = out[i] + y * 0.7;
            line[i % d] = x;
            out[i] = y - x * 0.7;
        }
    }
    return out;
}

export function makeSoundtrack(mon, cry) {
    const r = rng(`music:${mon.id}`);
    const N = Math.round(T.end * RATE);
    const dry = new Float32Array(N), send = new Float32Array(N), music = new Float32Array(N);

    /** Adds fn(secondsSinceStart, i) to a track. */
    const add = (track, at, dur, fn, wet = 0) => {
        const s = Math.round(at * RATE);
        for (let i = 0; i < dur * RATE; i++) {
            const j = s + i;
            if (j < 0 || j >= N) continue;
            const y = fn(i / RATE, i) * Math.min(1, (dur - i / RATE) * 200);
            track[j] += y;
            if (wet) send[j] += y * wet;
        }
    };
    const noise = () => r() * 2 - 1;

    // ---- one-shots
    const boom = (at, g, f = 48, dur = 0.8) => {
        let ph = 0, lp = 0;
        add(dry, at, dur, (t) => {
            ph += (f + 130 * Math.exp(-t * 28)) / RATE;
            lp += 0.12 * (noise() - lp);
            return g * (Math.tanh(1.8 * Math.sin(TAU * ph)) * Math.exp(-t * 5.5) + lp * 1.6 * Math.exp(-t * 14));
        }, 0.35);
    };
    const crash = (at, g, dur = 1.6) => {
        let last = 0;
        add(dry, at, dur, (t) => {
            const x = noise(), y = x - last * 0.85;
            last = x;
            return g * y * Math.exp(-t * 3.2);
        }, 0.3);
    };
    /** Band-passed noise sliding from f0 to f1; shape(0-1) is the volume. */
    const whoosh = (at, dur, f0, f1, g, shape) => {
        let low = 0, band = 0;
        add(dry, at, dur, (t) => {
            const p = t / dur, k = 2 * Math.sin(Math.PI * f0 * (f1 / f0) ** p / RATE);
            low += k * band;
            band += k * (noise() - low - 0.5 * band);
            return g * band * shape(p);
        }, 0.25);
    };
    const blip = (track, at, midi, dur, g, duty = 0.5, wet = 0) => {
        let ph = 0;
        add(track, at, dur, (t) => {
            ph = (ph + hz(midi) / RATE) % 1;
            return g * (ph < duty ? 1 : -1) * Math.ceil(15 * Math.exp(-t * 5 / dur)) / 15;
        }, wet);
    };
    const bell = (at, midi, g) => add(dry, at, 1.2, (t) => {
        const f = hz(midi);
        return g * Math.exp(-t * 5) * (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 9));
    }, 0.6);

    // ---- the walk-up
    T.stomps.forEach((t, i) => boom(t, 0.5 + i * 0.14));
    const root = 41 + Math.floor(r() * 5);
    let a = 0, b = 0, dl = 0;
    add(dry, 0, T.reveal, (t) => {                         // low drone, brightening
        a = (a + hz(root - 12) / RATE) % 1;
        b = (b + hz(root - 12) * 1.007 / RATE) % 1;
        dl += lerp(0.008, 0.07, (t / T.reveal) ** 3) * ((a + b - 1) - dl);
        return dl * 0.5;
    }, 0.2);
    whoosh(T.charge - 0.3, T.reveal - T.charge + 0.3, 250, 6500, 0.55, (p) => p ** 2.5);

    // ---- the reveal
    boom(T.reveal, 1.05, 42, 1.4);
    crash(T.reveal, 0.4);
    [0, 7, 12, 16].forEach((n, i) => blip(dry, T.reveal, root + 12 + n - (n === 16 ? 1 : 0), 0.7, 0.09, i % 2 ? 0.25 : 0.5, 0.4));
    whoosh(T.reveal + 0.12, 0.22, 900, 3500, 0.4, (p) => Math.sin(Math.PI * p));
    boom(T.reveal + 0.3, 0.4, 70, 0.3);

    // ---- the cry, alone
    whoosh(T.inhale, T.cry - T.inhale, 300, 2600, 0.4, (p) => Math.sin(Math.PI * p ** 1.6));
    boom(T.cry, 0.3, 38, 0.8);
    add(dry, T.cry, cry.length / RATE, (t, i) => cry[i] * 1.25, 0.12);

    // ---- wipes, stats, shiny
    for (const w of WIPES) {
        whoosh(w - 0.26, 0.5, 700, 4200, 0.45, (p) => Math.sin(Math.PI * p));
        boom(w, 0.55, 55, 0.5);
    }
    const scale = [0, 3, 5, 7, 10, 12];
    for (let i = 0; i < 6; i++) blip(dry, statAt(i), root + 24 + scale[i], 0.16, 0.13, 0.25, 0.3);
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell(T.sparkle + i * 0.055, root + 36 + n, 0.13));

    // ---- music: square bass, arpeggio, drums; i - VI - VII - i
    const chords = [[0, [0, 3, 7]], [-4, [0, 4, 7]], [-2, [0, 4, 7]], [0, [0, 3, 7]]];
    const last = T.end - 2 * BEAT;                        // final hit, then ring out
    const playing = (t) => (t >= T.reveal && t < T.inhale) || (t >= T.dex && t < last);
    const step = BEAT / 4;
    for (let k = 0; T.reveal + k * step < last - 1e-6; k++) {
        const t = T.reveal + k * step;
        if (!playing(t + 1e-6)) continue;
        const [shift, tri] = chords[Math.floor(k / 16) % 4];
        if (k % 2 === 0) blip(music, t, root - 12 + shift + (k % 8 === 6 ? 12 : 0), 0.19, 0.26, 0.5);
        blip(music, t, root + 12 + shift + tri[k % 3] + (k % 6 > 2 ? 12 : 0), 0.13, 0.085, 0.25, 0.25);
        if (k % 4 === 0) {                                // kick
            let ph = 0;
            add(music, t, 0.22, (s) => { ph += (46 + 160 * Math.exp(-s * 45)) / RATE; return 0.6 * Math.sin(TAU * ph) * Math.exp(-s * 13); });
        }
        if (k % 8 === 4) {                                // snare
            let ph = 0;
            add(music, t, 0.2, (s) => { ph += 190 / RATE; return (noise() * 0.3 + Math.sin(TAU * ph) * 0.22) * Math.exp(-s * 20); }, 0.2);
        }
        if (k % 2 === 0) add(music, t, 0.05, (s) => noise() * 0.09 * Math.exp(-s * 70));
    }
    boom(last, 0.8, 45, 0.8);
    crash(last, 0.22, 0.8);
    [-12, 0, 7, 15].forEach((n) => blip(dry, last, root + 12 + n, 0.75, 0.09, 0.5, 0.4));

    const wet = reverb(send, 0.68);
    const L = new Float32Array(N), R = new Float32Array(N);
    const gap = Math.round(0.011 * RATE);                 // widen only the reverb
    for (let i = 0; i < N; i++) {
        const tail = Math.min(1, (N - i) / (0.12 * RATE));
        const mid = dry[i] + music[i] * 0.8;
        L[i] = 0.86 * Math.tanh(0.9 * (mid + wet[i] * 0.6)) * tail;
        R[i] = 0.86 * Math.tanh(0.9 * (mid + (wet[i - gap] ?? 0) * 0.6)) * tail;
    }
    return [L, R];
}

/** 16-bit WAV from one or two channels. */
export function wav(channels) {
    const n = channels[0].length, c = channels.length;
    const buf = Buffer.alloc(44 + n * c * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * c * 2, 4); buf.write('WAVEfmt ', 8);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(c, 22);
    buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * c * 2, 28);
    buf.writeUInt16LE(c * 2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * c * 2, 40);
    for (let i = 0; i < n; i++) {
        for (let k = 0; k < c; k++) {
            buf.writeInt16LE(Math.round(clamp(channels[k][i], -1, 1) * 32000), 44 + (i * c + k) * 2);
        }
    }
    return buf;
}
