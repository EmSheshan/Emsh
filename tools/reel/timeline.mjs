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
    // reveal: flash, art, name. inhale + cry: the close-up.
    stages: [{ reveal: 2.4, inhale: 4.8, cry: 5.2, close: 7.2 }],
    dex: 7.2,                // flavour text
    stats: 10.4,             // one bar per half beat
    shiny: 12.8,
    sparkle: 13.4,           // the sweep that turns it shiny
    end: 16,
    wipes: [7.2, 10.4, 12.8],
};
export const statAt = (T, i) => T.stats + 0.4 + i * BEAT / 2;

/**
 * A whole evolution line. Each stage is revealed and cries, then evolves into
 * the next; the last one gets the close-up. Then the family together.
 */
export function lineTimeline(count) {
    const stages = [];
    let t = 2.4;
    for (let i = 0; i < count; i++) {
        if (i < count - 1) {
            stages.push({ reveal: t, cry: t + 1.2, evolve: t + 3.2, close: t + 5.6 });
            t += 5.6;
        } else {
            stages.push({ reveal: t, inhale: t + 2.4, cry: t + 2.8, close: t + 4.8 });
            t += 4.8;
        }
    }
    return {
        ...INTRO, stages, family: t, wipes: [t],
        hops: stages.map((_, i) => t + 0.4 + i * BEAT),
        sparkle: t + 0.8 + count * BEAT,
        end: t + 5.6,
    };
}

/** The 3D look: lamps come on, it turns, its mesh is shown, it cries, it goes shiny. */
export const LIGHTS = {
    ...INTRO,
    stages: [{ reveal: 2.4, inhale: 7.2, cry: 7.6, close: 9.6 }],
    layers: [4.8, 5.6, 6.4],  // clay mesh, normal map, back to the finished look
    wipes: [9.6],
    sparkle: 10.4,
    end: 12.8,
};
