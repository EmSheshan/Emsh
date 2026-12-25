// audio.mjs — sound for the reels, synthesized from scratch: no samples, so
// nothing to license.
//
//   makeCry(mon)                a cry like the recent games', shaped by the dex entry
//   makeRetroCry(mon)           the same idea in Game Boy sound
//   makeSoundtrack(T, id, cries) hits, music and the cries, on the timeline
//
// Everything is seeded by the Pokémon's id: the same one always sounds the same.

import { BEAT, statAt } from './timeline.mjs';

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

/** 0 for the tiniest Pokémon, 1 for the most massive. */
const sizeOf = (mon) => clamp(0.6 * (Math.log10(Math.max(0.3, mon.weightkg ?? 20)) + 0.5) / 3.5
    + 0.4 * clamp((mon.heightm ?? 1) / 3));

// What the types add to a modern cry, on top of the voice.
//   deep    a second voice an octave down     metal    ringing, like struck steel
//   shimmer glassy overtones                  crackle  sparks and embers
//   rustle  leaves and wings                  wobble   underwater warble
//   ghost   a trailing double                 growl    roughness in the throat
const LAYERS = {
    Normal: {}, Fire: { crackle: 0.5, growl: 0.15 }, Water: { wobble: 0.7 }, Electric: { crackle: 0.8, metal: 0.2 },
    Grass: { rustle: 0.5 }, Ice: { shimmer: 0.6 }, Fighting: { growl: 0.3 }, Poison: { wobble: 0.5, growl: 0.2 },
    Ground: { deep: 0.5, growl: 0.2 }, Flying: { rustle: 0.4 }, Psychic: { shimmer: 0.4, ghost: 0.4 },
    Bug: { rustle: 0.4, metal: 0.3 }, Rock: { deep: 0.4, metal: 0.2 }, Ghost: { ghost: 0.8, wobble: 0.3 },
    Dragon: { deep: 0.6, growl: 0.3 }, Dark: { growl: 0.4, deep: 0.2 }, Steel: { metal: 0.8 }, Fairy: { shimmer: 0.7 },
};

// Where the mouth resonates for each vowel, in Hz, for a person-sized throat.
const VOWELS = {
    a: [800, 1250, 2700, 3700], e: [480, 1900, 2600, 3600], i: [310, 2250, 3000, 3800],
    o: [480, 850, 2600, 3500], u: [330, 700, 2400, 3400],
};

/** Smooth curve through [time 0-1, value] points. */
function curve(points, t) {
    const k = points.findIndex(([q]) => q >= t);
    if (k <= 0) return k ? points.at(-1)[1] : points[0][1];
    const [q0, v0] = points[k - 1], [q1, v1] = points[k];
    const p = (t - q0) / (q1 - q0);
    return lerp(v0, v1, p * p * (3 - 2 * p));
}

/**
 * A voice, built the way throats work: vocal cords (a few slightly unsteady
 * pulse waves and breath) sung through a mouth that moves between vowels.
 * Size sets the pitch, the length of the throat and how rough it is; HP the
 * length, Speed the snap, Attack the growl. An evolution line shares its
 * melody and vowels (family), so the stages sound related as they get deeper.
 */
export function makeCry(mon, family = mon.id) {
    const r = rng(`voice:${family}`);                      // the melody, shared
    const n = rng(`grain:${mon.id}`);                      // the noise, its own
    const st = mon.baseStats, size = sizeOf(mon);
    const fx = { deep: 0, metal: 0, shimmer: 0, crackle: 0, rustle: 0, wobble: 0, ghost: 0, growl: 0 };
    for (const t of mon.types) for (const k in fx) fx[k] = Math.max(fx[k], LAYERS[t]?.[k] ?? 0);

    const base = 880 * 2 ** (-2.9 * size + (r() - 0.5) * 0.35);
    const throat = lerp(1.65, 0.72, size);
    const rough = clamp(fx.growl * 0.5 + size * 0.55 + (st.atk - 80) / 400);
    const long = (0.38 + 0.75 * size + 0.3 * st.hp / 255) * (1.12 - st.spe / 800);

    // The motif: one to three calls. Small ones chirp it; big ones slur it
    // into a grunt and a roar.
    const pick = () => 'aeiou'[Math.floor(r() * 5)];
    const notes = [r(), r(), r()].map((x) => 0.8 + x * 0.55);
    const vowels = [pick(), pick(), pick()], peak = 1.4 + r() * 0.35, dip = 0.8 + r() * 0.15;
    const calls = [], lead = size < 0.35 ? 2 : 1;
    let at = 0;
    for (let i = 0; i < lead; i++) {
        const d = 0.1 + size * 0.14;
        calls.push({ at, d, gain: 0.7, pitch: [[0, notes[i] * 0.85], [0.35, notes[i] * 1.15], [1, notes[i] * 0.8]], mouth: [vowels[i], 'a'] });
        at += d + lerp(0.05, -0.02, size);
    }
    calls.push({ at, d: long, gain: 1,
        pitch: [[0, 0.72], [0.09, peak], [0.3, peak * dip], [0.52, peak * (dip + 0.12)], [0.78, 0.95], [1, 0.58]],
        mouth: [vowels[2] === 'a' ? 'o' : vowels[2], 'a', size > 0.5 ? 'o' : 'e', 'u'] });
    const total = at + long;

    const N = Math.ceil((total + 0.7) * RATE), out = new Float32Array(N);
    const voices = [{ m: 1, g: 0.5 }, { m: 1.009, g: 0.3 }, { m: 0.992, g: 0.3 }, { m: 2.003, g: 0.12 },
        { m: 0.5, g: 0.2 * size + 0.55 * fx.deep }].map((v) => ({ ...v, p: n(), cyc: 0 }));
    const low = new Float32Array(4), band = new Float32Array(4), F = new Float32Array(4), G = [1, 0.75, 0.38, 0.2];
    let drift = 0, flap = 0, breathLp = 0, rustle = 0, rLow = 0, spark = 0, shim = 0, tilt = 0;
    for (let i = 0; i < total * RATE; i++) {
        const t = i / RATE;
        const c = calls.findLast((x) => t >= x.at), q = clamp((t - c.at) / c.d);
        const env = Math.min(1, (t - c.at) / lerp(0.012, 0.05, size)) * (1 - q ** lerp(3, 5, size))
            * (c.gain === 1 ? lerp(1, 0.72, Math.sin(Math.PI * clamp(q * 2))) + 0.1 * q : 1) * c.gain;

        // Vocal cords are never quite steady: slow drift, vibrato, warble.
        drift += 0.0006 * ((n() * 2 - 1) * 6 - drift);
        const f = base * curve(c.pitch, q) * (1 + 0.03 * drift
            + 0.018 * clamp(q * 3) * Math.sin(TAU * 7.5 * t) + 0.05 * fx.wobble * Math.sin(TAU * 13 * t));
        let cords = 0;
        for (const v of voices) {
            const inc = f * v.m / RATE;
            v.p += inc;
            if (v.p >= 1) { v.p -= 1; v.cyc ^= 1; }
            // Saw with its corner rounded off (polyBLEP), every other cycle
            // weaker when rough: that is what makes a growl.
            let x = 2 * v.p - 1;
            if (v.p < inc) { const a = v.p / inc; x -= a + a - a * a - 1; }
            else if (v.p > 1 - inc) { const a = (v.p - 1) / inc; x -= a * a + a + a + 1; }
            cords += x * v.g * (v.cyc ? 1 - 0.6 * rough : 1);
        }
        flap += 0.004 * ((n() * 2 - 1) * 14 - flap);         // irregular throb
        const throb = 1 - rough * 0.55 * (0.5 + 0.5 * Math.sin(TAU * lerp(70, 32, size) * t + flap * 2));
        breathLp += 0.5 * (n() * 2 - 1 - breathLp);
        const breath = breathLp * (0.14 + 0.35 * rough + 0.5 * Math.exp(-(t - c.at) * 40)) * (0.6 + 0.4 * Math.abs(cords));
        let x = Math.tanh((cords * 1.3 + breath) * lerp(1, 1.9, rough)) * throb * env;

        // The mouth. Vowels are re-aimed every 32 samples; that is smooth enough.
        if (i % 32 === 0) {
            const m = q * (c.mouth.length - 1), k = Math.min(c.mouth.length - 2, Math.floor(m));
            for (let b = 0; b < 4; b++) {
                const hzAt = lerp(VOWELS[c.mouth[k]][b], VOWELS[c.mouth[k + 1]][b], m - k) * throat;
                F[b] = 2 * Math.sin(Math.PI * Math.min(0.16, Math.max(hzAt, b ? 0 : f * 0.95) / RATE));
            }
        }
        let y = x * 0.16;
        for (let b = 0; b < 4; b++) {
            low[b] += F[b] * band[b];
            band[b] += F[b] * (x - low[b] - (0.2 + 0.05 * b) * band[b]);
            y += band[b] * G[b] * 0.5;
        }
        tilt += 0.03 * (x - tilt);
        y += tilt * 0.7 * size;                             // chest

        // Type layers follow the voice, so they sound part of it.
        if (fx.shimmer) {
            shim += f * 3 / RATE;
            y += fx.shimmer * 0.09 * env * (Math.sin(TAU * shim) + 0.7 * Math.sin(TAU * shim * 1.503) + 0.5 * Math.sin(TAU * shim * 2.01))
                * (0.6 + 0.4 * Math.sin(TAU * 17 * t));
        }
        if (fx.rustle) {
            const w = n() * 2 - 1, g = 0.75 + 0.3 * Math.sin(TAU * 3 * t);
            rLow += g * rustle; rustle += g * (w - rLow - 0.9 * rustle);
            y += rustle * fx.rustle * 0.07 * env * (0.4 + 0.6 * Math.abs(Math.sin(TAU * 11 * t + drift * 3)));
        }
        if (fx.crackle) {
            if (n() < 0.004) spark = n() * 2 - 1;
            spark *= 0.93;
            y += spark * fx.crackle * 0.5 * env;
        }
        out[i] = Math.tanh(y * 1.5);
    }
    if (fx.metal) comb(out, base * 2.76, 0.93, fx.metal * 0.3);
    if (fx.ghost) for (let i = N - 1, d = Math.round(0.09 * RATE); i >= d; i--) out[i] += out[i - d] * 0.5 * fx.ghost;
    let slow = 0;
    for (let i = 0; i < N; i++) { slow += 0.004 * (out[i] - slow); out[i] -= slow; }
    const wet = reverb(out, 0.68);
    for (let i = 0; i < N; i++) out[i] += wet[i] * 0.2;
    return normalize(out, 0.95);
}

/** Adds a ringing resonance at one pitch. */
function comb(buf, freq, feedback, amount) {
    const d = Math.max(2, Math.round(RATE / freq)), line = new Float32Array(d);
    for (let i = 0; i < buf.length; i++) {
        const y = line[i % d];
        line[i % d] = buf[i] + y * feedback;
        buf[i] += y * amount;
    }
}

/**
 * Bigger, heavier Pokémon are lower and longer; fast ones are clipped; Attack
 * adds growl and Sp. Atk a purer tone; the types add their own texture.
 * Two pulse channels and a noise channel, updated 60 times a second in 16
 * volume steps like the original hardware, then through a moving "mouth".
 */
export function makeRetroCry(mon) {
    const r = rng(`cry:${mon.id}`);
    const st = mon.baseStats;
    const v = { noise: 0, vibrato: 0, growl: 0, bend: 0 };
    for (const t of mon.types) for (const k in v) v[k] += VOICES[t]?.[k] ?? 0;

    const size = sizeOf(mon);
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

/** cries: one per stage of the timeline T. */
export function makeSoundtrack(T, id, cries) {
    const r = rng(`music:${id}`);
    const first = T.stages[0].reveal;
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
    add(dry, 0, first, (t) => {                            // low drone, brightening
        a = (a + hz(root - 12) / RATE) % 1;
        b = (b + hz(root - 12) * 1.007 / RATE) % 1;
        dl += lerp(0.008, 0.07, (t / first) ** 3) * ((a + b - 1) - dl);
        return dl * 0.5;
    }, 0.2);

    // ---- each stage
    T.stages.forEach((s, k) => {
        const from = k ? T.stages[k - 1].evolve + 1.2 : T.charge - 0.3;
        whoosh(from, s.reveal - from, 250, 6500, 0.55, (p) => p ** 2.5);
        boom(s.reveal, 1.05, 42, 1.4);
        crash(s.reveal, 0.4);
        [0, 7, 12, 15].forEach((n, i) => blip(dry, s.reveal, root + 12 + n, 0.7, 0.09, i % 2 ? 0.25 : 0.5, 0.4));
        whoosh(s.reveal + 0.12, 0.22, 900, 3500, 0.4, (p) => Math.sin(Math.PI * p));
        boom(s.reveal + 0.3, 0.4, 70, 0.3);

        if (s.inhale) {                                    // the close-up: the cry, alone
            whoosh(s.inhale, s.cry - s.inhale, 300, 2600, 0.4, (p) => Math.sin(Math.PI * p ** 1.6));
            boom(s.cry, 0.3, 38, 0.8);
        }
        const cry = cries[k];
        add(dry, s.cry, cry.length / RATE, (t, i) => (cry[i] ?? 0) * 1.05, 0.12);

        if (s.evolve) {                                    // climbing arpeggio, faster and faster
            const span = s.close - s.evolve, notes = 26;
            for (let i = 0; i < notes; i++) {
                const p = i / notes, tri = [0, 4, 7, 12][i % 4] + 12 * Math.floor(i / 9);
                blip(dry, s.evolve + 0.3 + (span - 0.35) * p ** 0.8, root + 12 + tri, 0.2, 0.05 + 0.06 * p, 0.25, 0.5);
            }
            let ph = 0;
            add(dry, s.evolve, span, (t) => {
                ph += hz(root) * 2 ** (t / span) / RATE;
                return 0.12 * (t / span) * (Math.sin(TAU * ph) + 0.5 * Math.sin(TAU * ph * 1.5));
            }, 0.3);
        }
    });

    // ---- wipes, stats, the family, shiny
    for (const w of T.wipes) {
        whoosh(w - 0.26, 0.5, 700, 4200, 0.45, (p) => Math.sin(Math.PI * p));
        boom(w, 0.55, 55, 0.5);
    }
    const scale = [0, 3, 5, 7, 10, 12];
    if (T.stats) for (let i = 0; i < 6; i++) blip(dry, statAt(T, i), root + 24 + scale[i], 0.16, 0.13, 0.25, 0.3);
    T.hops?.forEach((t, i) => blip(dry, t, root + 24 + [0, 3, 7, 12][i % 4], 0.22, 0.14, 0.25, 0.4));
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell(T.sparkle + i * 0.055, root + 36 + n, 0.13));

    // ---- music: square bass, arpeggio, drums; i - VI - VII - i. It stops for
    // close-ups and evolutions, and steps back while a stage cries.
    const chords = [[0, [0, 3, 7]], [-4, [0, 4, 7]], [-2, [0, 4, 7]], [0, [0, 3, 7]]];
    const last = T.end - 2 * BEAT;                        // final hit, then ring out
    const level = (t) => {
        if (t < first || t >= last) return 0;
        for (const [k, s] of T.stages.entries()) {
            const quiet = s.inhale ?? s.evolve;
            if (t >= quiet && t < s.close) return 0;
            if (!s.inhale && t >= s.cry && t < s.cry + cries[k].length / RATE - 0.5) return 0.4;
        }
        return 1;
    };
    const step = BEAT / 4;
    for (let k = 0; first + k * step < last - 1e-6; k++) {
        const t = first + k * step, g = level(t + 1e-6);
        if (!g) continue;
        const [shift, tri] = chords[Math.floor(k / 16) % 4];
        if (k % 2 === 0) blip(music, t, root - 12 + shift + (k % 8 === 6 ? 12 : 0), 0.19, 0.26 * g, 0.5);
        blip(music, t, root + 12 + shift + tri[k % 3] + (k % 6 > 2 ? 12 : 0), 0.13, 0.085 * g, 0.25, 0.25);
        if (k % 4 === 0) {                                // kick
            let ph = 0;
            add(music, t, 0.22, (s) => { ph += (46 + 160 * Math.exp(-s * 45)) / RATE; return 0.6 * g * Math.sin(TAU * ph) * Math.exp(-s * 13); });
        }
        if (k % 8 === 4) {                                // snare
            let ph = 0;
            add(music, t, 0.2, (s) => { ph += 190 / RATE; return g * (noise() * 0.3 + Math.sin(TAU * ph) * 0.22) * Math.exp(-s * 20); }, 0.2);
        }
        if (k % 2 === 0) add(music, t, 0.05, (s) => noise() * 0.09 * g * Math.exp(-s * 70));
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
