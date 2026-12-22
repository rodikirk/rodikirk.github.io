// strings-tuning: what the six strings are tuned to, and the string itself as an rk-sound instrument. No drawing.
// Every tuning stands on a low D and its fifth (or, where the scale has no fifth, on another of its notes: `low`), then
// opens out through one scale. Notes are counted in semitones from that D, lowest string first; a half is a quarter tone.
// No two strings are a semitone apart (or an octave and a semitone), so any strum rings clear.
const StringTuning = (() => {
  const ROOT = 38;   // D2
  // `must`: the notes that tell this scale from its neighbours. They are always on a string.
  // `kin`: where it is from, which is what the character in strings.js is made of. The order is the order you meet them in.
  // Ethiopian scales as Timothy Johnson and Ezra Abate give them. There is no one ethio jazz scale: this is tezeta minor
  // with the seventh a jazz player would add. Pelog and slendro differ from one gamelan to the next; these are the
  // nine- and five-equal-step versions. Rast and bayati have true quarter tones.
  const MODES = [
    { name: "minor", kin: "modes", scale: [0, 2, 3, 5, 7, 8, 10], must: [3, 10], home: [0, 7, 15, 22, 26, 29] },
    { name: "ethio jazz", kin: "ethiopia", scale: [0, 2, 3, 7, 8, 10], must: [3, 8, 10], home: [0, 7, 15, 22, 26, 32] },
    { name: "hijaz", kin: "maqam", scale: [0, 1, 4, 5, 7, 8, 10], must: [1, 4], home: [0, 7, 16, 22, 25, 31] },
    { name: "hirajoshi", kin: "islands", scale: [0, 2, 3, 7, 8], must: [3, 8], home: [0, 7, 15, 24, 26, 32] },
    { name: "lydian", kin: "modes", sharp: true, scale: [0, 2, 4, 6, 7, 9, 11], must: [4, 6], home: [0, 7, 16, 18, 23, 26] },
    { name: "tezeta", kin: "ethiopia", scale: [0, 2, 4, 7, 9], must: [4, 9], home: [0, 7, 14, 16, 21, 26] },
    { name: "rast", kin: "maqam", scale: [0, 2, 3.5, 5, 7, 9, 10.5], must: [3.5, 10.5], home: [0, 7, 15.5, 22.5, 26, 31] },
    { name: "slendro", kin: "islands", low: [0, 7.2], scale: [0, 2.4, 4.8, 7.2, 9.6], must: [4.8, 9.6], home: [0, 7.2, 14.4, 16.8, 21.6, 26.4] },
    { name: "dorian", kin: "modes", scale: [0, 2, 3, 5, 7, 9, 10], must: [3, 9], home: [0, 7, 15, 21, 26, 31] },
    { name: "tezeta minor", kin: "ethiopia", low: [0, 8], scale: [0, 2, 3, 7, 8], must: [3, 8], home: [0, 8, 15, 19, 26, 31] },
    { name: "double harmonic", kin: "maqam", scale: [0, 1, 4, 5, 7, 8, 11], must: [1, 4, 11], home: [0, 7, 16, 23, 25, 32] },
    { name: "insen", kin: "islands", scale: [0, 1, 5, 7, 10], must: [1, 10], home: [0, 7, 17, 22, 25, 31] },
    { name: "major", kin: "modes", scale: [0, 2, 4, 5, 7, 9, 11], must: [4, 11], home: [0, 7, 14, 16, 21, 23] },
    { name: "bati major", kin: "ethiopia", scale: [0, 4, 5, 7, 11], must: [4, 5, 11], home: [0, 7, 17, 23, 28, 31] },
    { name: "hungarian minor", kin: "maqam", sharp: true, scale: [0, 2, 3, 6, 7, 8, 11], must: [3, 6, 11], home: [0, 7, 15, 18, 23, 26] },
    { name: "pelog", kin: "islands", low: [0, 8], scale: [0, 1.33, 2.67, 6.67, 8], must: [1.33, 6.67], home: [0, 8, 14.67, 18.67, 25.33, 30.67] },
    { name: "phrygian", kin: "modes", scale: [0, 1, 3, 5, 7, 8, 10], must: [3, 1], home: [0, 7, 15, 22, 25, 29] },
    { name: "ambassel", kin: "ethiopia", scale: [0, 1, 5, 7, 8], must: [1, 5, 8], home: [0, 7, 17, 25, 29, 32] },
    { name: "bayati", kin: "maqam", scale: [0, 1.5, 3, 5, 7, 8, 10], must: [1.5, 5], home: [0, 7, 13.5, 17, 22, 27] },
    { name: "iwato", kin: "islands", low: [0, 6], scale: [0, 1, 5, 6, 10], must: [1, 6], home: [0, 6, 10, 17, 22, 25] },
    { name: "mixolydian", kin: "modes", scale: [0, 2, 4, 5, 7, 9, 10], must: [4, 10], home: [0, 7, 16, 22, 26, 31] },
    { name: "anchihoye", kin: "ethiopia", low: [0, 9], scale: [0, 1, 5, 6, 9], must: [1, 5, 6], home: [0, 9, 18, 25, 29, 33] },
    { name: "ukrainian dorian", kin: "maqam", sharp: true, scale: [0, 2, 3, 6, 7, 9, 10], must: [3, 6], home: [0, 7, 15, 18, 22, 26] },
    { name: "todi", kin: "maqam", sharp: true, low: [0, 8], scale: [0, 1, 3, 6, 7, 8, 11], must: [1, 3, 6], home: [0, 8, 15, 18, 23, 25] },
    { name: "pentatonic", kin: "modes", scale: [0, 3, 5, 7, 10], must: [3, 5], home: [0, 7, 15, 17, 22, 27] },
    { name: "marwa", kin: "maqam", sharp: true, low: [0, 9], scale: [0, 1, 4, 6, 9, 11], must: [1, 4, 6], home: [0, 9, 16, 18, 23, 25] },
    { name: "whole tone", kin: "modes", sharp: true, low: [0, 8], scale: [0, 2, 4, 6, 8, 10], must: [4, 6, 8], home: [0, 8, 14, 18, 22, 28] },
  ];
  const TOP = 36, GAP = 10;   // the highest a string goes, and the widest step between neighbours
  const near = (a, b) => Math.abs(a - b) < 0.02, step = (n) => { const d = n % 12; return d > 11.98 ? 0 : d; };
  const clash = (low, high) => high - low < 1.99 || (step(high - low) > 0.3 && step(high - low) < 1.45 && high - low < 24.9);
  const clear = (notes) => notes.every((n, i) => notes.slice(0, i).every((m) => !clash(m, n))) && notes.every((n, i) => !i || n - notes[i - 1] <= GAP + 0.01);
  const has = (mode, notes) => mode.must.every((m) => notes.some((n) => near(step(n), m)));
  // Another tuning in the same mode: the low pair stays, the four above are drawn again until they ring clear.
  function draw(mode, rand = Math.random) {
    const low = mode.low || [0, 7], pool = []; for (let oct = 0; oct < 4; oct++) for (const n of mode.scale) if (n + 12 * oct > low[1] + 1.9 && n + 12 * oct <= TOP) pool.push(n + 12 * oct);
    for (let tries = 0; tries < 4000; tries++) {
      const left = pool.slice(), four = []; while (four.length < 4) four.push(left.splice(Math.floor(rand() * left.length), 1)[0]);
      const notes = [...low, ...four.sort((a, b) => a - b)];
      if (clear(notes) && has(mode, notes)) return notes;
    }
    return mode.home;
  }
  // Said aloud for anyone who cannot see it. Between the piano's notes: the nearest one, and which way it leans.
  const NAMES = ["D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B", "C", "C♯"], SHARP = { 6: "G♯" };
  const spell = (mode, n) => {
    const d = step(n), at = Math.round(d) % 12, off = d - Math.round(d), name = (mode.sharp && SHARP[at]) || NAMES[at];
    return Math.abs(Math.abs(off) - 0.5) < 0.02 ? `${NAMES[Math.ceil(d) % 12]} half flat` : off > 0.02 ? `${name} a little sharp` : off < -0.02 ? `${name} a little flat` : name;
  };

  // A long string pulled with a finger. Struck again it takes over from its own ringing note, as one string does.
  const PATCH = { format: "rk-sound-1", id: "strings", name: "Strings", category: "keys", type: "pluck", gain: 0, voices: 14, restrike: true,
    pluck: { decay: 6, bright: 0.5, pick: 0.3, damp: 0, keyDecay: 0.35, keyBright: 0.8, noise: 0.12, velBright: 0.5, vel: 0.8, level: 0.6 } };
  return { ROOT, MODES, PATCH, TOP, clear, has, draw, spell, step };
})();
if (typeof module !== "undefined") module.exports = StringTuning;
