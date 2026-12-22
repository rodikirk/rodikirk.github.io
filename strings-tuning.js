// strings-tuning: what the six strings are tuned to, and the string itself as an rk-sound instrument. No drawing.
// Every tuning stands on a low D and its fifth, then opens out through one mode. Notes are counted in semitones from
// that D, lowest string first. No two strings are a semitone apart (or an octave and a semitone), so any strum rings clear.
const StringTuning = (() => {
  const ROOT = 38;   // D2
  // `must`: the third, and the note that tells this mode from its neighbours. They are always on a string.
  const MODES = [
    { name: "lydian", scale: [0, 2, 4, 6, 7, 9, 11], must: [4, 6], home: [0, 7, 16, 18, 23, 26] },
    { name: "major", scale: [0, 2, 4, 5, 7, 9, 11], must: [4, 11], home: [0, 7, 14, 16, 21, 23] },
    { name: "mixolydian", scale: [0, 2, 4, 5, 7, 9, 10], must: [4, 10], home: [0, 7, 16, 22, 26, 31] },
    { name: "dorian", scale: [0, 2, 3, 5, 7, 9, 10], must: [3, 9], home: [0, 7, 15, 21, 26, 31] },
    { name: "minor", scale: [0, 2, 3, 5, 7, 8, 10], must: [3, 10], home: [0, 7, 15, 22, 26, 29] },
    { name: "phrygian", scale: [0, 1, 3, 5, 7, 8, 10], must: [3, 1], home: [0, 7, 15, 22, 25, 29] },
    { name: "pentatonic", scale: [0, 3, 5, 7, 10], must: [3, 5], home: [0, 7, 15, 17, 22, 27] },
    { name: "hirajoshi", scale: [0, 2, 3, 7, 8], must: [3, 8], home: [0, 7, 15, 24, 26, 32] },
  ];
  const TOP = 36, GAP = 10;   // the highest a string goes, and the widest step between neighbours
  const clash = (low, high) => high - low < 2 || ((high - low) % 12 === 1 && high - low < 25);
  const clear = (notes) => notes.every((n, i) => notes.slice(0, i).every((m) => !clash(m, n))) && notes.every((n, i) => !i || n - notes[i - 1] <= GAP);
  const has = (mode, notes) => mode.must.every((m) => notes.some((n) => n % 12 === m));
  // Another tuning in the same mode: the low D and A stay, the four above are drawn again until they ring clear.
  function draw(mode, rand = Math.random) {
    const pool = []; for (let n = 9; n <= TOP; n++) if (mode.scale.includes(n % 12)) pool.push(n);
    for (let tries = 0; tries < 4000; tries++) {
      const left = pool.slice(), four = []; while (four.length < 4) four.push(left.splice(Math.floor(rand() * left.length), 1)[0]);
      const notes = [0, 7, ...four.sort((a, b) => a - b)];
      if (clear(notes) && has(mode, notes)) return notes;
    }
    return mode.home;
  }
  const NAMES = ["D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B", "C", "C♯"], SHARP = { 6: "G♯" };
  const spell = (mode, n) => (mode.name === "lydian" && SHARP[n % 12]) || NAMES[n % 12];

  // A long string pulled with a finger. Struck again it takes over from its own ringing note, as one string does.
  const PATCH = { format: "rk-sound-1", id: "strings", name: "Strings", category: "keys", type: "pluck", gain: 0, voices: 14, restrike: true,
    pluck: { decay: 6, bright: 0.5, pick: 0.3, damp: 0, keyDecay: 0.35, keyBright: 0.8, noise: 0.12, velBright: 0.5, vel: 0.8, level: 0.6 } };
  return { ROOT, MODES, PATCH, TOP, clear, has, draw, spell };
})();
if (typeof module !== "undefined") module.exports = StringTuning;
