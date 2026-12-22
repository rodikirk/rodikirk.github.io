// strings-tuning: what the six strings are tuned to, and the string itself as an rk-sound instrument. No drawing.
// Every tuning stands on a low D and its fifth (or, where the scale has no fifth, on another of its notes: `low`), then
// opens out through one scale. Notes are counted in semitones from that D, lowest string first; a half is a quarter tone.
// No two strings are a semitone apart (or an octave and a semitone), so any strum rings clear.
const StringTuning = (() => {
  const ROOT = 38;   // D2
  // `must`: the notes that tell this scale from its neighbours. They are always on a string.
  // `kin`: which part of the trip it belongs to, which is also what the character in strings.js is made of; `place`: where.
  // The order is the order you meet them in, from Europe south and then east. The tunings (`home`) were chosen together,
  // so that no two scales put the same notes on the strings.
  // Ethiopian scales as Timothy Johnson and Ezra Abate give them. Mbira: the steps Andrew Tracey measured on one mbira dza
  // vadzimu; every maker's differ. Rast and chahargah have true quarter tones. Slendro differs from one gamelan to the
  // next; this is the five-equal-step version. Prism is the last scale on Toppobrillo's Quantimator, read from its 1.2
  // firmware: seven notes, not in order but climbing in thirds, each in three octaves, up and back. Its tuning here is the
  // start of that climb, so it is the one scale that does not stand on D.
  const MODES = [
    { name: "minor", kin: "europe", scale: [0, 2, 3, 5, 7, 8, 10], must: [3, 10], home: [0, 7, 15, 22, 26, 29] },
    { name: "lydian", kin: "europe", sharp: true, scale: [0, 2, 4, 6, 7, 9, 11], must: [4, 6], home: [0, 7, 11, 16, 18, 26] },
    { name: "dorian", kin: "europe", scale: [0, 2, 3, 5, 7, 9, 10], must: [3, 9], home: [0, 7, 10, 15, 21, 26] },
    { name: "major", kin: "europe", scale: [0, 2, 4, 5, 7, 9, 11], must: [4, 11], home: [0, 7, 9, 12, 16, 23] },
    { name: "mixolydian", kin: "europe", scale: [0, 2, 4, 5, 7, 9, 10], must: [4, 10], home: [0, 7, 14, 16, 22, 24] },
    { name: "pentatonic minor", kin: "africa", place: "mali", scale: [0, 3, 5, 7, 10], must: [3, 5], home: [0, 7, 12, 17, 22, 27] },
    { name: "tezeta", kin: "africa", place: "ethiopia", scale: [0, 2, 4, 7, 9], must: [4, 9], home: [0, 7, 14, 21, 28, 31] },
    { name: "tezeta minor", kin: "africa", place: "ethiopia", low: [0, 8], scale: [0, 2, 3, 7, 8], must: [3, 8], home: [0, 8, 15, 20, 26, 31] },
    { name: "ambassel", kin: "africa", place: "ethiopia", scale: [0, 1, 5, 7, 8], must: [1, 8], home: [0, 7, 17, 25, 29, 32] },
    { name: "mbira", kin: "africa", place: "zimbabwe", low: [0, 6.84], scale: [0, 1.62, 3.43, 5.16, 6.84, 8.52, 10.3], must: [3.43, 10.3], home: [0, 6.84, 10.3, 15.43, 20.52, 25.62] },
    { name: "rast", kin: "east", place: "egypt", scale: [0, 2, 3.5, 5, 7, 9, 10.5], must: [3.5, 10.5], home: [0, 7, 15.5, 22.5, 26, 31] },
    { name: "chahargah", kin: "east", place: "iran", scale: [0, 1.5, 4, 5, 7, 8.5, 11], must: [1.5, 4, 8.5], home: [0, 7, 13.5, 20.5, 24, 28] },
    { name: "marwa", kin: "east", place: "india", sharp: true, low: [0, 9], scale: [0, 1, 4, 6, 9, 11], must: [1, 4, 6], home: [0, 9, 16, 21, 25, 30] },
    { name: "slendro", kin: "islands", place: "java", low: [0, 7.2], scale: [0, 2.4, 4.8, 7.2, 9.6], must: [4.8, 9.6], home: [0, 7.2, 9.6, 14.4, 21.6, 28.8] },
    { name: "iwato", kin: "islands", place: "japan", low: [0, 6], scale: [0, 1, 5, 6, 10], must: [1, 6], home: [0, 6, 10, 18, 25, 29] },
    { name: "ryukyu", kin: "islands", place: "okinawa", scale: [0, 4, 5, 7, 11], must: [4, 5, 11], home: [0, 7, 11, 17, 19, 28] },
    { name: "prism", kin: "modular", place: "quantimator", low: [3, 6], scale: [0, 1, 3, 5, 6, 8, 10], must: [1, 6], home: [3, 6, 10, 13, 17, 20] },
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
