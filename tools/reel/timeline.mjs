// timeline.mjs — when everything happens, in seconds. The picture and the
// soundtrack both read this file, so hits always land on their sound.
// The music runs at 150 BPM: one beat is 0.4s, one bar is 1.6s.

export const BEAT = 0.4;
export const FPS = 30;

export const T = {
    stomps: [0, 0.8, 1.6],   // the silhouette walks up
    charge: 2.0,             // light gathers
    reveal: 2.4,             // flash, art, name
    inhale: 4.8,
    cry: 5.2,
    dex: 7.2,                // flavour text
    stats: 10.4,             // one bar per half beat
    shiny: 12.8,
    sparkle: 13.4,           // the sweep that turns it shiny
    end: 16,
};
export const WIPES = [T.dex, T.stats, T.shiny];
export const statAt = (i) => T.stats + 0.4 + i * BEAT / 2;
