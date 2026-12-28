// fifths-harmony: the chord under a bar of melody. No sound, clock or drawing. Notes are semitones above D, any octave.
//
// Every chord is three notes of the scale: a root, a third or what stands in for one, and a fifth. Where the scale has no fifth above
// the root it is stacked in fourths, or the next but one is taken. The bar takes the one its melody sits in best: long notes and notes on
// the beat count for most. Then it leans towards the key's own chord to begin with, towards a root a fifth below the last one, and away
// from chords with no true fifth.
const FifthsHarmony = (() => {
  const mod = (a, n) => ((a % n) + n) % n;
  function chords(scale, root) {
    const s = [...scale].sort((a, b) => a - b), n = s.length, has = (d) => s.includes(mod(d, 12)), first = (...o) => o.find(([a, b]) => has(a) && has(b));
    return s.map((d, i) => {
      const by = first(...[[4, 7], [3, 7], [5, 7], [2, 7], [5, 10]].map(([a, b]) => [d + a, d + b])) || [s[(i + 2) % n], s[(i + 4) % n]], notes = [d, ...by].map((x) => mod(x + root, 12));
      return { degree: d, fifth: mod(by[1] - d, 12), notes };
    });
  }
  // `melody` is [{ note, weight }]; `before` is the chord before this one; `first` is whether the bar opens the melody.
  function choose({ scale, root, melody = [], before = null, first = false }) {
    const all = melody.reduce((a, m) => a + m.weight, 0); let best = null;
    for (const c of chords(scale, root)) {
      let score = c.degree === 0 ? (first ? 0.55 : 0.15) : 0;
      if (all) score += (2 * melody.reduce((a, m) => { const at = c.notes.indexOf(mod(m.note, 12)); return a + m.weight * (at < 0 ? -0.5 : at === 0 ? 1.1 : 1); }, 0)) / all;
      score += c.fifth === 7 ? 0.45 : c.fifth === 10 ? 0.2 : c.degree ? -0.6 : 0;
      if (before) { const by = mod(c.notes[0] - before.notes[0], 12); score += by === 5 ? 0.3 : by === 0 ? -0.35 : by === 7 ? 0.12 : 0; }
      if (!best || score > best.score) best = { ...c, score };
    }
    return best;
  }
  // The same chord as pitches, each voice going as short a way as it can from where it was. All between E3 and C5.
  const LOW = 52, HIGH = 72, REST = [54, 59, 64];
  function voiced(notes, was = REST) {
    let best = null; const spots = (n) => { const o = []; for (let p = LOW; p <= HIGH; p++) if (mod(p - 62 - n, 12) === 0) o.push(p); return o; };
    for (const a of spots(notes[0])) for (const b of spots(notes[1])) for (const c of spots(notes[2])) {
      const v = [a, b, c].sort((x, y) => x - y); if (v[2] - v[0] > 16 || v[1] - v[0] < 2 || v[2] - v[1] < 2) continue;
      const far = v.reduce((s, p, i) => s + Math.abs(p - was[i]) + 0.25 * Math.abs(p - REST[i]), 0); if (!best || far < best.far) best = { far, v };
    }
    return best ? best.v : was;
  }
  return { chords, choose, voiced };
})();
if (typeof module !== "undefined") module.exports = FifthsHarmony;
