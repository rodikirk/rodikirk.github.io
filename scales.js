// scales: the sixteen scales the widgets share (all but in c, which has its own notes). Only the notes: the characters and the pop-up
// that chooses one are in scale-picker.js, and how strings tunes itself to one is in strings-tuning.js.
// Notes are in semitones above D; a half is a quarter tone. `sharp`: its sixth semitone is spelled G sharp, not A flat.
const Scales = (() => {
  // The order is a loop: each scale shares as many notes as it can with the next, and the last leads back to the first. It
  // is the shortest such loop there is.
  // Ethiopian scales as Timothy Johnson and Ezra Abate give them. Mbira: the steps Andrew Tracey measured on one mbira dza
  // vadzimu; every maker's differ. Rast has true quarter tones. Prism is the last scale on Toppobrillo's Quantimator, read
  // from its 1.2 firmware: seven notes, not in order but climbing in thirds, each in three octaves, up and back.
  const LIST = [
    { name: "minor", scale: [0, 2, 3, 5, 7, 8, 10] },
    { name: "mbira", scale: [0, 1.62, 3.43, 5.16, 6.84, 8.52, 10.3] },
    { name: "rast", scale: [0, 2, 3.5, 5, 7, 9, 10.5] },
    { name: "major", scale: [0, 2, 4, 5, 7, 9, 11] },
    { name: "lydian", sharp: true, scale: [0, 2, 4, 6, 7, 9, 11] },
    { name: "pent major", scale: [0, 2, 4, 7, 9] },
    { name: "tezeta", scale: [0, 2, 4, 7, 9] },
    { name: "mixolydian", scale: [0, 2, 4, 5, 7, 9, 10] },
    { name: "dorian", scale: [0, 2, 3, 5, 7, 9, 10] },
    { name: "pent minor", scale: [0, 3, 5, 7, 10] },
    { name: "blues", scale: [0, 3, 5, 6, 7, 10] },
    { name: "iwato", scale: [0, 1, 5, 6, 10] },
    { name: "prism", scale: [0, 1, 3, 5, 6, 8, 10] },
    { name: "flamenco", scale: [0, 1, 4, 5, 7, 8, 10] },
    { name: "ambassel", scale: [0, 1, 5, 7, 8] },
    { name: "tezeta minor", scale: [0, 2, 3, 7, 8] },
  ];
  const named = (name) => LIST.find((s) => s.name === name);
  const pitch = (scale, n) => { const k = scale.length, d = ((n % k) + k) % k; return 12 * Math.floor(n / k) + scale[d]; };   // the nth note up the scale; below 0 it goes on down
  // The notes of a scale nearest to these, which rise: each gets one of its own, and they still rise.
  function fit(notes, scale) {
    const all = []; for (let n = -2 * scale.length; n < 6 * scale.length; n++) all.push(pitch(scale, n));
    let ways = all.map((p) => ({ far: Math.abs(p - notes[0]), list: [p] }));
    for (const want of notes.slice(1)) { let best = { far: Infinity }; ways = all.map((p, i) => { const way = best.list ? { far: best.far + Math.abs(p - want), list: [...best.list, p] } : { far: Infinity }; if (ways[i].far < best.far) best = ways[i]; return way; }); }
    return ways.reduce((a, b) => (b.far < a.far ? b : a)).list;
  }
  const step = (n) => { const d = ((n % 12) + 12) % 12; return d > 11.98 ? 0 : d; };   // where in the octave a note is
  return { LIST, named, step, pitch, fit };
})();
if (typeof module !== "undefined") module.exports = Scales;
