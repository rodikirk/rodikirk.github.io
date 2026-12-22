// acid-line: writes the bassline. No sound, drawing or clock.
//
// The way of writing it is acid-test's, by Zack Scholl (github.com/schollz/acid-test, MIT licence,
// copyright (c) 2022 Zack): nine Markov chains, each a set of odds for what comes next given what is there
// now. The starting odds in CHAINS are his. The rest is written from scratch.
//
// Every step of the line asks all nine chains. Two tunes are walked at once, a low part and a high one an
// octave up, and the "part" chain says which of them this step is heard from.
//
// A line is made from its odds and a table of dice. Keep the dice and change the odds, and only the steps
// those odds decide will change. That is what makes the odds playable.
const AcidLine = (() => {
  const STEPS = 16, OCTAVE = 7, LOW = -4, HIGH = 6;     // each part walks between these two, in notes of the scale
  const MIN = LOW, MAX = HIGH + OCTAVE;                 // lowest and highest place on the board
  const BASE = 38;                                      // place 0 is D2
  const REST = 0, NEW = 1, HOLD = 2;
  const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
  const onOff = ["off", "on"], kinds = ["rest", "new", "hold"], ways = ["down", "stay", "up"], leaps = ["1", "2", "3"];
  // group and name are what the page shows. odds[a][b] is the chance of going from state a to state b.
  const CHAINS = [
    { id: "accent", group: "each step", name: "accent", states: onOff, odds: [[0.8, 0.2], [0.8, 0.2]] },
    { id: "slide", group: "each step", name: "slide", states: onOff, odds: [[0.8, 0.2], [0.9, 0.13]] },
    { id: "part", group: "each step", name: "part", states: ["low", "high"], odds: [[0.6, 0.4], [0.4, 0.6]] },
    { id: "lowNote", group: "low part", name: "note", states: kinds, odds: [[1, 30, 0], [1, 20, 20], [2, 30, 3]] },
    { id: "lowWay", group: "low part", name: "moves", states: ways, odds: [[0.01, 0.9, 0.15], [0.3, 0.4, 0.3], [0.01, 0.9, 0.1]] },
    { id: "lowLeap", group: "low part", name: "how far", states: leaps, odds: [[10, 2, 1], [15, 2, 1], [30, 2, 1]] },
    { id: "highNote", group: "high part", name: "note", states: kinds, odds: [[5, 30, 0], [1, 20, 8], [2, 30, 3]] },
    { id: "highWay", group: "high part", name: "moves", states: ways, odds: [[1, 3, 2], [2, 6, 2], [2, 3, 1]] },
    { id: "highLeap", group: "high part", name: "how far", states: leaps, odds: [[8, 4, 2], [20, 5, 2], [50, 2, 2]] },
  ];
  const level = (row) => { const sum = row.reduce((a, b) => a + b, 0); return row.map((x) => x / sum); };
  const odds = () => Object.fromEntries(CHAINS.map((c) => [c.id, c.odds.map(level)]));
  const dice = (rand = Math.random) => Object.fromEntries(CHAINS.map((c) => [c.id, Array.from({ length: STEPS }, rand)]));

  // One chain walked for the whole line: which state it is in at each step.
  function walk(rows, throws) {
    let at = 0;
    return throws.map((u) => { const row = rows[at]; let k = 0; while (k < row.length - 1 && u >= row[k]) u -= row[k++]; while (!row[k] && k > 0) k--; return (at = k); });
  }
  // A step along a part. At the edge of its range it turns round.
  const stride = (d, by) => (d + by > HIGH || d + by < LOW ? d - by : d + by);

  // A step: d its place on the board, kind rest, new or hold, and whether it has an accent and slides in from the
  // step before. st remembers the state each chain was in, for the page to show.
  function write(o, throws) {
    const at = Object.fromEntries(CHAINS.map((c) => [c.id, walk(o[c.id], throws[c.id])])), line = [];
    let low = 0, high = 0;
    for (let i = 0; i < STEPS; i++) {
      const way = at.lowWay[i] - 1; let leap = at.lowLeap[i] + 1; if (leap === 3 && way === 1) leap = 4;   // the low part jumps a fifth, not a fourth
      low = stride(low, way * leap); high = stride(high, (at.highWay[i] - 1) * (at.highLeap[i] + 1));
      const up = at.part[i] === 1;
      line.push({ d: up ? high + OCTAVE : low, kind: up ? at.highNote[i] : at.lowNote[i], accent: at.accent[i] === 1, slide: at.slide[i] === 1,
        st: Object.fromEntries(CHAINS.map((c) => [c.id, at[c.id][i]])) });
    }
    return line;
  }
  const copy = (line) => line.map((s) => ({ ...s, st: { ...s.st } }));

  // A line worth hearing first: mostly notes, starting on the beat, with both parts in it and room between them.
  const good = (l) => {
    const on = l.filter((s) => s.kind !== REST), places = on.map((s) => s.d), high = on.filter((s) => s.st.part).length;
    return l[0].kind !== REST && on.length >= 11 && new Set(places).size >= 5 && Math.max(...places) - Math.min(...places) >= 9 && high >= 4 && on.length - high >= 5
      && l.filter((s) => s.accent).length >= 2 && l.filter((s, i) => s.slide && i && l[i - 1].d !== s.d).length >= 2;
  };
  function fresh(o, rand = Math.random) {
    let throws, line;
    for (let i = 0; i < 300; i++) { throws = dice(rand); line = write(o, throws); if (good(line)) break; }
    return { throws, line };
  }
  // Swap n steps for ones from another throw of the dice, as acid-test's K2 does.
  function vary(line, o, n, rand = Math.random) {
    const from = write(o, dice(rand)), out = copy(line), left = out.map((_, i) => i), changed = [];
    while (changed.length < Math.min(n, STEPS)) { const i = left.splice(Math.floor(rand() * left.length), 1)[0]; out[i] = from[i]; changed.push(i); }
    return { line: out, changed };
  }
  // The odds have changed: bring over only what they changed, so notes set by hand stay.
  function follow(line, before, after) {
    return line.map((s, i) => { const a = before[i], b = after[i], n = { ...s, st: { ...s.st } };
      for (const k of ["d", "kind", "accent", "slide"]) if (a[k] !== b[k]) n[k] = b[k];
      for (const k in b.st) if (a.st[k] !== b.st[k]) n.st[k] = b.st[k];
      return n; });
  }
  // Set one of a state's odds; the others keep their proportions and share what is left.
  function lean(o, id, from, to, value) {
    const row = o[id][from], v = Math.max(0, Math.min(1, value)), rest = row.reduce((s, x, k) => (k === to ? s : s + x), 0);
    const next = row.map((x, k) => (k === to ? v : rest > 1e-6 ? (x / rest) * (1 - v) : (1 - v) / (row.length - 1)));
    return { ...o, [id]: o[id].map((r, k) => (k === from ? next : r)) };
  }
  // Does step i carry on from the one before without being struck again? A slide does, and so does a held note.
  function joins(line, i) {
    const s = line[i], p = line[(i + STEPS - 1) % STEPS];
    return s.kind !== REST && p.kind !== REST && (s.slide || (s.kind === HOLD && s.d === p.d));
  }
  const pitch = (d, scale) => BASE + 12 * Math.floor(d / OCTAVE) + SCALES[scale][((d % OCTAVE) + OCTAVE) % OCTAVE];
  const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const noteName = (p) => NAMES[p % 12] + (Math.floor(p / 12) - 1);
  return { STEPS, MIN, MAX, OCTAVE, REST, NEW, HOLD, SCALES, CHAINS, odds, dice, write, fresh, vary, follow, lean, joins, pitch, noteName, copy };
})();
if (typeof module !== "undefined") module.exports = AcidLine;
