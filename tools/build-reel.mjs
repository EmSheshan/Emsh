// Builds a short vertical video (1080x1920, 16s, with sound) that shows off one
// Pokémon: silhouette, reveal, cry, dex entry, stats, shiny. The art is animated
// from the single still picture, and the cry is generated from the dex entry.
//
//   node tools/build-reel.mjs albythos          # -> reels/albythos.mp4
//   node tools/build-reel.mjs albythos aurago   # several
//   node tools/build-reel.mjs --cry albythos    # just reels/albythos-cry.wav
//   node tools/build-reel.mjs --still 5.6 albythos   # one frame, as a PNG
//
// Needs `npm install` and ffmpeg. Everything comes from the region's data:
// pokedex.csv / megadex.csv, pokemonArt/ and environments/<background>.jpg.
// If the Lacadia repo is checked out next to this one (or LACADIA_DIR is set),
// its full-size art is used for a sharper close-up.
//
// The cry shot zooms in on the mouth. That is a guess (upper middle) unless
// tools/reel/poses.json says where it is, as fractions of the art's width and
// height: { "albythos": { "mouth": [0.595, 0.335] } }

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { parseCSV, buildDex } from '../shared/pokeData.js';
import { FPS, T } from './reel/timeline.mjs';
import { makeCry, makeSoundtrack, envelope, wav } from './reel/audio.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const OUT = path.join(ROOT, 'reels');
const HIRES = path.join(process.env.LACADIA_DIR ?? path.join(ROOT, '..', 'Lacadia'), 'pokemonArt');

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

async function loadFrames(entry, cry) {
    const { loadScene } = await import('./reel/scene.mjs');
    return loadScene({ ...entry, cryEnv: envelope(cry, FPS) });
}

/** Renders frames [from, to) into one silent clip. Runs in a child process. */
async function renderPart(id, from, to, file) {
    const entry = await lookup(id);
    const frame = await loadFrames(entry, makeCry(entry.mon));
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
    const { mon } = await lookup(id);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
    try {
        const cry = makeCry(mon);
        fs.writeFileSync(path.join(tmp, 'sound.wav'), wav(makeSoundtrack(mon, cry)));

        const frames = Math.round(T.end * FPS), jobs = Math.max(1, Math.min(8, os.availableParallelism()));
        const parts = await Promise.all(Array.from({ length: jobs }, async (_, i) => {
            const file = path.join(tmp, `${i}.mp4`);
            const range = [i, i + 1].map((k) => String(Math.round(k * frames / jobs)));
            const [code] = await once(spawn(process.execPath, [SELF, '--part', id, ...range, file], { stdio: 'inherit' }), 'close');
            if (code) throw new Error(`rendering ${id} failed`);
            return file;
        }));

        fs.writeFileSync(path.join(tmp, 'parts.txt'), parts.map((f) => `file '${f}'`).join('\n'));
        const out = path.join(OUT, `${id}.mp4`);
        const { status } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'parts.txt'),
            '-i', path.join(tmp, 'sound.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { stdio: 'inherit' });
        if (status) throw new Error(`joining ${id} failed`);
        console.log(path.relative(process.cwd(), out));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

const args = process.argv.slice(2);
if (args[0] === '--part') {
    await renderPart(args[1], Number(args[2]), Number(args[3]), args[4]);
} else {
    fs.mkdirSync(OUT, { recursive: true });
    const mode = args[0]?.startsWith('--') ? args.shift() : null;
    const at = mode === '--still' ? args.shift() : null;
    if (!args.length) throw new Error('which Pokémon? e.g. node tools/build-reel.mjs albythos');
    for (const id of args) {
        if (mode === '--cry') {
            fs.writeFileSync(path.join(OUT, `${id}-cry.wav`), wav([makeCry((await lookup(id)).mon)]));
        } else if (mode === '--still') {
            const entry = await lookup(id);
            const frame = await loadFrames(entry, makeCry(entry.mon));
            for (const t of at.split(',')) fs.writeFileSync(path.join(OUT, `${id}-${t}.png`), frame(Number(t)).toBuffer('image/png', { compressionLevel: 1 }));
        } else await build(id);
    }
}
