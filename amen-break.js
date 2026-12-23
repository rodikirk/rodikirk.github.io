// amen-break: what is in the break, the five versions of it, and the odds that mangle it. No sound, drawing or clock.
// The two ideas here, one knob that finds its sweet spots by curves with bumps in them, and always coming back to the top,
// are from amenbreak and amen by Zack Scholl (MIT, copyright 2021 and 2022 Zack). The code and the numbers are new.
const Break = (() => {
  const CELLS = 32;   // four bars of eighth notes. A cell is one of them
  // What the drummer plays in each cell. A second hit falls halfway through it. The ride cymbal is under everything, so it is
  // only named where it is alone.
  const TWO = [["kick"], ["kick"], ["snare"], ["hat", "ghost"], ["hat", "ghost"], ["kick", "kick"], ["snare"], ["hat", "ghost"]];
  const HITS = [...TWO, ...TWO,
    ["kick"], ["kick"], ["snare"], ["hat", "ghost"], ["hat", "ghost"], ["kick"], ["hat"], ["snare"],
    ["hat", "ghost"], ["kick", "kick"], ["snare"], ["hat", "ghost"], ["hat", "ghost"], ["open"], ["hat"], ["snare"]];

  // Reads a mono 16 bit WAV into numbers.
  function read(bytes) {
    const v = new DataView(bytes); let at = 12;
    while (v.getUint32(at) !== 0x64617461) at += 8 + v.getUint32(at + 4, true) + (v.getUint32(at + 4, true) & 1);   // "data"
    const n = v.getUint32(at + 4, true) >> 1, out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = v.getInt16(at + 8 + i * 2, true) / 32768;
    return out;
  }
  // Longer at the same pitch, the way the old samplers did it: short pieces, each played again a little further on. You can
  // hear the joins, and that is the sound.
  function stretch(cell, times, rate) {
    const piece = Math.round(rate * 0.036), join = Math.round(rate * 0.005), out = new Float32Array(cell.length * times);
    for (let b = 0; b * piece < out.length; b++) {
      const from = Math.round((b * piece) / times), to = b * piece;
      for (let i = 0; i < piece + join && to + i < out.length; i++) {
        const fade = Math.min(1, b ? i / join : 1, (piece + join - i) / join);
        out[to + i] += (cell[from + i] || 0) * fade;
      }
    }
    return out;
  }
  // The five versions, each as samples and where its cells start. In "back" and "back2", cell n is cell n played backwards.
  function versions(x, { starts, rate, length }) {
    const cells = starts.map((s, i) => x.slice(s, i + 1 < CELLS ? starts[i + 1] : length));
    const join = (list) => { const at = []; let n = 0; for (const c of list) { at.push(n); n += c.length; } const all = new Float32Array(n); list.forEach((c, i) => all.set(c, at[i])); return { samples: all, starts: at }; };
    return { on: { samples: x, starts }, back: join(cells.map((c) => c.slice().reverse())), long2: join(cells.map((c) => stretch(c, 2, rate))), back2: join(cells.map((c) => stretch(c, 2, rate).reverse())), long4: join(cells.map((c) => stretch(c, 4, rate))) };
  }
  // Each version is a sampler with a cell on each note, from 0.
  const instrument = (name, starts) => ({ format: "rk-sound-1", id: "amen-" + name, name: "amen " + name, category: "kit", type: "sampler", voices: 8, gain: 0,
    sampler: { a: 0.0005, d: 0.2, s: 1, r: 0.006, vel: 1, level: 1 }, slices: { sample: "amen-" + name, starts, base: 0 } });

  // ---------- the odds ----------
  // m is how mangled, 0 to 1. A curve that climbs, with a bump at one place: somewhere on the knob each trick has its moment.
  const climb = (m, k) => (Math.exp(k * m) - 1) / (Math.exp(k) - 1), bump = (m, at, wide) => Math.exp(-((m - at) ** 2) / (2 * wide * wide));
  const odds = (m) => (m <= 0 ? { roll: 0, long: 0, back: 0, jump: 0, twice: 0 } : {
    roll: Math.min(1, 0.45 * climb(m, 1.6) + 0.3 * bump(m, 0.3, 0.06)),
    long: Math.min(1, 0.2 * climb(m, 1.6) + 0.12 * bump(m, 0.5, 0.06)),
    back: Math.min(1, 0.4 * climb(m, 1.2) + 0.15 * bump(m, 0.5, 0.1)),
    jump: Math.min(1, 0.8 * climb(m, 0.8) + 0.1 * bump(m, 0.72, 0.05)),
    twice: Math.min(1, 0.25 * m),
  });
  const memory = () => ({ shift: 0, rest: 0 });
  // What to play at eighth note n. Gives { cell, len, div, long, back, tune, rise }: len eighth notes, div hits in each.
  function next(mem, n, m, dice = Math.random) {
    const o = odds(m), here = ((n % CELLS) + CELLS) % CELLS, pick = (list) => list[Math.floor(dice() * list.length)];
    if (here === 0 || (here === 16 && m < 0.6)) mem.shift = 0;   // home again, however far it strayed
    if (m <= 0) { mem.shift = 0; mem.rest = 0; }
    // Jumps by bars and half bars sound like the drummer meant them. Further up the knob, anywhere will do.
    else if (here && dice() < o.jump) mem.shift += dice() < m * 0.7 ? 1 + Math.floor(dice() * (CELLS - 1)) : pick([8, 4, 16, -8, -4, 2]);
    const cell = (((here + mem.shift) % CELLS) + CELLS) % CELLS, step = { cell, len: 1, div: 1, long: 1, back: false, tune: 0, rise: 0 }, left = CELLS - here;
    if (mem.rest > 0) mem.rest--;
    else if (dice() < o.roll) Object.assign(step, { len: pick([1, 2, 2, 4]), div: pick([2, 3, 4, 4, 6, 8]), rise: pick([1, 1, -1]), tune: dice() < 0.25 ? -2 : 0 });
    else if (dice() < o.long) { step.long = pick([2, 2, 4]); step.len = step.long; }
    if (step.len > 1 || step.div > 1) mem.rest = Math.round((2 + dice() * 10) * (1.2 - m));   // a trick is a trick because the rest is not
    else if (dice() < o.back) step.back = true;
    else if (dice() < o.twice) step.div = 2;
    if (step.len > left) { step.len = left; step.long = left >= 4 ? step.long : left >= 2 ? Math.min(2, step.long) : 1; }
    return step;
  }
  return { CELLS, HITS, read, versions, instrument, odds, memory, next };
})();
if (typeof module !== "undefined") module.exports = Break;
