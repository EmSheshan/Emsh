// filmtrack.mjs — sound for the film (film.mjs), synthesized like the rest:
// a low pulse at 100 BPM, big soft hits, neon buzzing on, whooshes with the
// camera, and near silence before each name. The cries sit on top.

import { RATE, reverb, rng } from './audio.mjs';

const TAU = Math.PI * 2, BEAT = 0.6;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** T: filmTimeline(). cries: one per shot. Returns [left, right]. */
export function makeFilmtrack(T, id, cries) {
    const r = rng(`film:${id}`), noise = () => r() * 2 - 1, N = Math.round(T.end * RATE);
    const bus = () => new Float32Array(N);
    const music = bus(), fx = bus(), send = bus(), voice = bus();

    const add = (track, at, dur, fn, wet = 0) => {
        const s = Math.round(at * RATE), n = Math.round(dur * RATE);
        for (let i = Math.max(0, -s); i < n && s + i < N; i++) {
            const y = fn(i / RATE) * Math.min(1, (n - i) / 400);
            track[s + i] += y;
            send[s + i] += y * wet;
        }
    };

    /** A cinema hit: a falling sub, a thud, and a cloud of rumble. */
    const slam = (at, g = 1, dur = 2.4) => {
        let ph = 0, lp = 0, lp2 = 0;
        add(fx, at, dur, (t) => {
            ph += (33 + 95 * Math.exp(-t * 16)) / RATE;
            lp += 0.06 * (noise() - lp); lp2 += 0.3 * (noise() - lp2);
            return g * (0.95 * Math.tanh(2.2 * Math.sin(TAU * ph)) * Math.exp(-t * 2.4) + 2.2 * lp * Math.exp(-t * 3.5) + 0.7 * lp2 * Math.exp(-t * 26));
        }, 0.35);
    };
    /** Brass far away: stacked saws opening and closing. */
    const brass = (at, dur, midis, g = 1, bite = 0.12) => {
        const saws = midis.flatMap((m) => [-0.09, 0.08].map((d) => ({ inc: hz(m + d) / RATE, p: r() })));
        let a = 0, b = 0;
        add(fx, at, dur, (t) => {
            let x = 0;
            for (const s of saws) { s.p = (s.p + s.inc) % 1; x += 2 * s.p - 1; }
            const k = 0.015 + bite * Math.exp(-t * 2.6) * Math.min(1, t * 14);
            a += k * (x - a); b += k * (a - b);
            return g * 0.17 * Math.tanh(b * 1.4) * Math.min(1, t * 30) * Math.exp(-t * 1.1);
        }, 0.45);
    };
    const whoosh = (at, dur, f0, f1, g, shape) => {
        let low = 0, band = 0;
        add(fx, at, dur, (t) => {
            const p = t / dur, k = 2 * Math.sin(Math.PI * f0 * (f1 / f0) ** (p < 0.5 ? p * 2 : 2 - p * 2) / RATE);
            low += k * band; band += k * (noise() - low - 0.55 * band);
            return g * band * shape(p);
        }, 0.25);
    };
    /** Air rushing in, cut dead. */
    const inhale = (at, dur, g = 0.6) => {
        let low = 0, band = 0, ph = 0;
        add(fx, at, dur, (t) => {
            const p = t / dur, k = 2 * Math.sin(Math.PI * 250 * 24 ** p / RATE);
            low += k * band; band += k * (noise() - low - 0.6 * band);
            ph += 110 * 4 ** p / RATE;
            return g * p ** 3 * (band * 0.7 + 0.13 * Math.sin(TAU * ph));
        }, 0.2);
    };
    /** A neon tube catching: clicks, then mains hum. */
    const neon = (at, letters, g = 1) => {
        for (let i = 0; i < letters; i++) {
            const when = at + 0.32 + i * 0.055, f = 1800 + r() * 2600;
            add(fx, when, 0.035, (t) => 0.2 * g * noise() * Math.exp(-t * 160) + 0.07 * g * Math.sin(TAU * f * t) * Math.exp(-t * 120), 0.5);
        }
        let on = 1;
        add(fx, at + 0.02, 1.7, (t) => {
            if (r() < 0.0009) on = t < 0.7 && r() < 0.5 ? 0.15 : 1;
            const x = Math.sin(TAU * 120 * t) + 0.6 * Math.sin(TAU * 240 * t + 1) + 0.45 * Math.sin(TAU * 360 * t) + 0.3 * Math.sin(TAU * 1080 * t);
            return 0.05 * g * on * Math.tanh(2.4 * x) * Math.min(1, t * 60) * Math.exp(-t * 1.8);
        }, 0.15);
    };
    const bell = (at, midi, g) => { const f = hz(midi); add(fx, at, 2, (t) => g * Math.exp(-t * 2.8) * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.756 * t) * Math.exp(-t * 6)), 0.8); };
    const heart = (at, g) => { for (const [d, k] of [[0, 1], [0.17, 0.7]]) { let ph = 0; add(fx, at + d, 0.3, (t) => { ph += (38 + 60 * Math.exp(-t * 30)) / RATE; return g * k * Math.sin(TAU * ph) * Math.exp(-t * 13); }, 0.1); } };

    const root = 38 + Math.floor(r() * 3), first = T.shots[0], last = T.shots.at(-1);
    // Each scene has its chord: i, VI, iv..., and the line comes home in major.
    const chords = [[0, 3, 7, 10], [-4, 3, 8, 12], [5, 8, 12, 17], [3, 7, 10, 14]];
    const scenes = [...T.shots.map((s, i) => ({ from: s.start, name: s.name, to: s.leave, chord: chords[i % 3] })), { from: T.line, name: T.line + 0.6, to: T.end - 1.4, chord: chords[3] }];

    // ---- under everything: a drone that never quite sits still
    let a = 0, b = 0, c = 0, lp = 0;
    add(music, 0, T.end, (t) => {
        a = (a + hz(root - 12) / RATE) % 1; b = (b + hz(root - 12) * 1.006 / RATE) % 1; c = (c + hz(root - 5) * 0.998 / RATE) % 1;
        lp += (0.012 + 0.009 * Math.sin(TAU * t / 7)) * (a + b + 0.6 * c - 1.3 - lp);
        return 0.42 * lp * Math.min(1, t * 1.5);
    }, 0.25);

    // ---- the title
    heart(0.15, 0.8); slam(0.6, 0.45, 1.2); neon(0.6, 9, 0.8); slam(1.2, 0.8); neon(1.2, 5); brass(1.2, 1.4, [root, root + 7, root + 12], 0.8);
    inhale(1.5, first.start - 1.5, 0.75);

    for (const { from, name, to, chord } of scenes) {
        const notes = chord.map((n) => root + n);
        // Pad: soft voices swelling through the scene.
        for (const [i, n] of [...notes, notes[0] + 24].entries()) {
            const f = hz(n + 12), ph = r() * TAU, len = to - from + 0.5;
            add(music, from, len, (t) => {
                const env = Math.min(1, t / 1.2) * Math.min(1, (len - t) / 0.6), v = 0.004 * Math.sin(TAU * 4.6 * t + ph);
                return 0.04 * env * (Math.sin(TAU * f * t * (1 + 0.0008 * (i - 2)) + ph + v * 60) + 0.35 * Math.sin(TAU * f * 2 * t + ph) + 0.15 * Math.sin(TAU * f * 3.003 * t));
            }, 0.5);
        }
        // Pulse: a plucked bass and ticking sixteenths from the name on.
        const step = BEAT / 4;
        for (let k = 0; name + k * step < to - 0.05; k++) {
            const at = name + k * step, n = notes[[0, 2, 1, 3, 0, 2, 3, 1][k % 8]] + (k % 3 === 2 ? 24 : 12), f = hz(n), up = clamp(k / 14 + 0.25);
            let l = 0, p = r();
            add(music, at, 0.26, (t) => { p = (p + f / RATE) % 1; const cut = 0.03 + 0.28 * Math.exp(-t * 24); l += cut * ((p < 0.5 ? 1 : -1) - l); return 0.085 * up * l * Math.exp(-t * 10); }, 0.3);
            if (k % 4 === 0 && k) {
                let ph = 0;
                add(music, at, 0.4, (t) => { ph += (42 + 110 * Math.exp(-t * 32)) / RATE; return 0.62 * Math.tanh(1.6 * Math.sin(TAU * ph)) * Math.exp(-t * 8); });
            }
            if (k % 8 === 4) add(music, at, 0.35, (t) => 0.2 * noise() * Math.exp(-t * 17) + 0.16 * Math.sin(TAU * 170 * t) * Math.exp(-t * 20), 0.5);
            if (k % 2) { let z = 0; add(music, at, 0.04, (t) => { const x = noise(), y = x - z; z = x; return 0.05 * up * y * Math.exp(-t * 90); }, 0.1); }
            if (k % 2 === 0) { let ph = 0; const bf = hz(notes[0] - 12); add(music, at, 0.27, (t) => { ph += bf / RATE; return 0.3 * Math.tanh(2 * Math.sin(TAU * ph) + 0.6 * Math.sin(TAU * ph * 2)) * Math.exp(-t * 6) * Math.min(1, t * 200); }); }
        }
    }

    // ---- the shots
    T.shots.forEach((s, i) => {
        const notes = chords[i % 3].map((n) => root + n);
        if (i) slam(s.start + 0.12, 0.4, 0.9);
        inhale(s.name - 1, 1, 0.5 + 0.1 * i);
        slam(s.name, 0.95 + 0.08 * i); brass(s.name, 2.6, [notes[0] - 12, notes[0], notes[1], notes[2], notes[0] + 12], 1 + 0.12 * i);
        neon(s.name, 9);
        bell(s.name, notes[2] + 36, 0.09); bell(s.name + 0.02, notes[0] + 48, 0.06);
        add(voice, s.cry, cries[i].length / RATE, (t) => (cries[i][Math.round(t * RATE)] ?? 0) * 1.05, 0.16);
        // The lights go, and round we swing.
        slam(s.leave - 0.05, 0.45, 0.8); heart(s.leave + 0.02, 0.5);
        whoosh(s.leave + 0.05, 0.95, 240, 3800, 0.95, (p) => Math.sin(Math.PI * clamp(p * 1.05)) ** 1.6);
    });
    // Static around the second shot, as on screen.
    if (T.shots.length > 2) for (let k = 0; k < 9; k++) { const at = T.shots[1].name + 0.05 + r() * 1.5; let z = 0; add(fx, at, 0.09, (t) => { if (r() < 0.05) z = noise(); z *= 0.93; return 0.35 * z * Math.exp(-t * 26); }, 0.4); }

    // ---- the line, the names, shiny
    inhale(last.leave + 0.1, T.line - last.leave - 0.1, 0.8);
    slam(T.line, 1.1, 2.8); brass(T.line, 3.4, chords[3].map((n) => root + n).concat(root + 3 - 12, root + 15), 1.1);
    T.names.forEach((t, i) => { neon(t, 6, 0.7); slam(t + 0.3, 0.3, 0.6); bell(t + 0.3, root + 3 + 36 + [0, 4, 7][i % 3], 0.08); });
    inhale(T.sparkle - 1, 1, 0.65);
    slam(T.sparkle, 1.1, 2.8); brass(T.sparkle, 3.4, [root - 9, root + 3, root + 10, root + 15, root + 19, root + 22], 1.25, 0.18);
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((n, i) => bell(T.sparkle + i * 0.07, root + 3 + 36 + n, 0.1));
    [24, 19, 28, 31, 24].forEach((n, i) => bell(T.sparkle + 1.2 + i * 0.6, root + 3 + 24 + n, 0.045));

    // ---- mix: the music leans back while something cries
    const busy = new Uint8Array(N);
    T.shots.forEach((s, i) => busy.fill(1, Math.round(s.cry * RATE), Math.round(s.cry * RATE) + Math.max(0, cries[i].length - Math.round(0.4 * RATE))));
    const wet = reverb(send, 0.7), L = bus(), R = bus(), gap = Math.round(0.017 * RATE);
    let g = 1;
    for (let i = 0; i < N; i++) {
        g += 0.0008 * ((busy[i] ? 0.5 : 1) - g);
        const end = clamp((N - i) / (0.6 * RATE)), mid = g * (music[i] * 0.95 + fx[i] * 0.62) + voice[i];
        L[i] = 0.88 * Math.tanh(0.95 * (mid + g * wet[i] * 0.75)) * end;
        R[i] = 0.88 * Math.tanh(0.95 * (mid + g * (wet[i - gap] ?? 0) * 0.75)) * end;
    }
    return [L, R];
}
