// Builds a short vertical video (1080x1920, 15s, with sound) that shows off one
// Pokémon: silhouette, reveal, cry, dex entry, stats, shiny. The art is animated
// from the single still picture, and the cry is generated from the dex entry.
//
//   node tools/build-reel.mjs albythos          # -> reels/albythos.mp4
//   node tools/build-reel.mjs albythos aurago   # several
//   node tools/build-reel.mjs --line springbun  # its whole evolution line -> reels/springbun-line.mp4
//   node tools/build-reel.mjs --film springbun  # the line as a dark, cinematic short -> reels/springbun-film.mp4
//   node tools/build-reel.mjs --cry albythos    # just reels/albythos-cry.wav
//   node tools/build-reel.mjs --still 5.6 albythos   # one frame, as a PNG
// Add --retro for a Game Boy-style cry instead of a modern one. --line and
// --still can be combined.
//
// Needs `npm install` and ffmpeg. Everything comes from the region's data:
// pokedex.csv / megadex.csv, pokemonArt/ and environments/<background>.jpg.
// If the Lacadia repo is checked out next to this one (or LACADIA_DIR is set),
// its full-size art is used for a sharper picture.
//
// tools/reel/materials.json lists the colours in a Pokémon's art that should
// shine like metal, such as Albythos's gold: { "albythos": ["#deb254"] }
// --film needs the line described in tools/reel/film.json; see tools/reel/film.mjs.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { parseCSV, buildDex } from '../shared/pokeData.js';
import { FPS, SOLO, lineTimeline, filmTimeline } from './reel/timeline.mjs';
import { makeCry, makeRetroCry, makeSoundtrack, envelope, wav } from './reel/audio.mjs';
import { makeFilmtrack } from './reel/filmtrack.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const OUT = path.join(ROOT, 'reels');
const HIRES = path.join(process.env.LACADIA_DIR ?? path.join(ROOT, '..', 'Lacadia'), 'pokemonArt');

const args = process.argv.slice(2);
/** Takes a flag (and its value) out of the arguments. */
const flag = (name, values = 0) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? null : args.splice(i, 1 + values).slice(1);
};
const retro = Boolean(flag('retro')), film = Boolean(flag('film')), whole = film || Boolean(flag('line'));

const find = (...files) => files.find((f) => fs.existsSync(f)) ?? null;

async function lookup(id) {
    for (const region of ['lacadia', 'andela']) {
        const dir = path.join(ROOT, region, 'data');
        const { region: info } = await import(path.join(dir, 'region.js'));
        const read = (f) => parseCSV(fs.readFileSync(path.join(dir, f), 'utf8'));
        const mon = buildDex(read('pokedex.csv'), { start: info.startNumber })[id]
            ?? buildDex(read('megadex.csv'), { mega: true })[id];
        if (!mon) continue;
        const art = (name) => find(path.join(HIRES, `${name}.png`), path.join(dir, 'pokemonArt', `${name}.webp`));
        return {
            mon,
            number: mon.num == null ? null : `#${String(mon.num).padStart(3, '0')}`,
            art: art(id),
            shiny: art(`${id}_shiny`) ?? art(`${id}-shiny`),
            photo: mon.background && find(...['jpg', 'jpeg', 'png'].map((e) => path.join(ROOT, 'environments', `${mon.background}.${e}`))),
        };
    }
    throw new Error(`no Pokémon with the id "${id}"`);
}

/** The first stage of a Pokémon's line. */
async function firstOf(id) {
    const { mon } = await lookup(id);
    return mon.prevo ? firstOf(mon.prevo) : id;
}

/** The line through a Pokémon. Where it splits further on, the first branch. */
async function lineOf(id) {
    const down = [];
    for (let at = id; at; at = (await lookup(at)).mon.prevo) down.unshift(at);
    for (let next; (next = (await lookup(down.at(-1))).mon.evo[0]);) down.push(next);
    return Promise.all(down.map(lookup));
}

/** Everything a video is made from: who is in it, when, and how they sound. */
async function plan(id) {
    const cast = whole ? await lineOf(id) : [await lookup(id)];
    if (whole && cast.length < 2) throw new Error(`${id} does not evolve; leave out --line`);
    const family = await firstOf(id);
    const cries = cast.map(({ mon }) => (retro ? makeRetroCry(mon) : makeCry(mon, family)));
    cast.forEach((c, i) => { c.cryEnv = envelope(cries[i], FPS); });
    return { cast, cries, T: film ? filmTimeline(cast.length) : whole ? lineTimeline(cast.length) : SOLO, name: film ? `${family}-film` : whole ? `${family}-line` : id };
}

async function loadFrames({ cast, T }) {
    if (film) return (await import('./reel/film.mjs')).filmScene(cast, T);
    const { soloScene, lineScene } = await import('./reel/scene.mjs');
    return whole ? lineScene(cast, T) : soloScene(cast[0], T);
}

/** Renders frames [from, to) into one silent clip. Runs in a child process. */
async function renderPart(id, from, to, file) {
    const frame = await loadFrames(await plan(id));
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', '1080x1920', '-r', String(FPS), '-i', '-',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
        '-threads', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', file],
    { stdio: ['pipe', 'inherit', 'inherit'] });
    const closed = once(ff, 'close');
    for (let i = from; i < to; i++) {
        if (!ff.stdin.write(frame(i / FPS).toBuffer('raw'))) await once(ff.stdin, 'drain');
    }
    ff.stdin.end();
    const [code] = await closed;
    if (code) throw new Error(`ffmpeg exited with ${code}`);
}

async function build(id) {
    const { cast, cries, T, name } = await plan(id);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
    try {
        fs.writeFileSync(path.join(tmp, 'sound.wav'), wav((film ? makeFilmtrack : makeSoundtrack)(T, cast[0].mon.id, cries)));

        const frames = Math.round(T.end * FPS), jobs = Math.max(1, Math.min(8, os.availableParallelism()));
        const parts = await Promise.all(Array.from({ length: jobs }, async (_, i) => {
            const file = path.join(tmp, `${i}.mp4`);
            const range = [i, i + 1].map((k) => String(Math.round(k * frames / jobs)));
            const [code] = await once(spawn(process.execPath, [SELF, ...(retro ? ['--retro'] : []), ...(film ? ['--film'] : whole ? ['--line'] : []), '--part', id, ...range, file], { stdio: 'inherit' }), 'close');
            if (code) throw new Error(`rendering ${id} failed`);
            return file;
        }));

        fs.writeFileSync(path.join(tmp, 'parts.txt'), parts.map((f) => `file '${f}'`).join('\n'));
        const out = path.join(OUT, `${name}.mp4`);
        const { status } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'parts.txt'),
            '-i', path.join(tmp, 'sound.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { stdio: 'inherit' });
        if (status) throw new Error(`joining ${id} failed`);
        console.log(path.relative(process.cwd(), out));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

const part = flag('part', 4);
if (part) {
    await renderPart(part[0], Number(part[1]), Number(part[2]), part[3]);
} else {
    fs.mkdirSync(OUT, { recursive: true });
    const cryOnly = flag('cry'), still = flag('still', 1);
    if (!args.length) throw new Error('which Pokémon? e.g. node tools/build-reel.mjs albythos');
    for (const id of args) {
        if (cryOnly) {
            const { cast, cries } = await plan(id);
            cast.forEach(({ mon }, i) => fs.writeFileSync(path.join(OUT, `${mon.id}-cry.wav`), wav([cries[i]])));
        } else if (still) {
            const p = await plan(id), frame = await loadFrames(p);
            for (const t of still[0].split(',')) fs.writeFileSync(path.join(OUT, `${p.name}-${t}.png`), frame(Number(t)).toBuffer('image/png', { compressionLevel: 1 }));
        } else await build(id);
    }
}
