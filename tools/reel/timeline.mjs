// timeline.mjs — when everything happens, in seconds. The picture and the
// soundtrack both read these, so hits always land on their sound.
// The music runs at 150 BPM: one beat is 0.4s, one bar is 1.6s.

export const BEAT = 0.4;
export const FPS = 30;

const INTRO = {
    stomps: [0, 0.8, 1.6],   // the silhouette walks up
    charge: 2.0,             // light gathers
};

/** One Pokémon. */
export const SOLO = {
    ...INTRO,
    stages: [{ reveal: 2.4, cry: 3.6, close: 6.4 }],   // reveal: flash, art, name
    dex: 6.4,                // flavour text
    stats: 9.6,              // one bar per half beat
    shiny: 12,
    sparkle: 12.6,           // the sweep that turns it shiny
    end: 15.2,
    wipes: [6.4, 9.6, 12],
};
export const statAt = (T, i) => T.stats + 0.4 + i * BEAT / 2;

/**
 * A whole evolution line. Each stage is revealed, cries, and evolves into the
 * next; then the family together.
 */
export function lineTimeline(count) {
    const stages = [];
    let t = 2.4;
    for (let i = 0; i < count; i++) {
        const evolves = i < count - 1, close = t + (evolves ? 5.6 : 4);
        stages.push({ reveal: t, cry: t + 1.2, evolve: evolves ? t + 3.2 : null, close });
        t = close;
    }
    return {
        ...INTRO, stages, family: t, wipes: [t],
        hops: stages.map((_, i) => t + 0.4 + i * BEAT),
        sparkle: t + 0.8 + count * BEAT,
        end: t + 5.6,
    };
}
