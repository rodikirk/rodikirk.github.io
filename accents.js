// accents: how hard each step is leant on, from a polymeter that evolves. Cells and ticker play with it. Nothing is random.
// Two wheels turn at once, a step for every sixteenth, each a different length, with its accents spread as evenly as they
// will go (three in eight is the tresillo). Against them the bar keeps a light pulse of four. Because the lengths differ, the
// accents drift past each other and past the pattern, so the same notes are never leant on the same way twice running.
// The page drives them: after a wheel has gone round `turns` times, long enough to be heard as a meter, a number from the page
// (the living cells, the price of a dollar) picks its next length. Only one wheel changes at a time.
//   const accents = Accents.make();
//   accents.lean(step, number)   from 0.3 (a ghost note) to 1, and then every wheel moves on. Call it once for every sixteenth,
//                                rests too: they turn the wheels as well
const Accents = (() => {
  const LENGTHS = [[5, 2], [7, 3], [3, 1], [8, 3], [7, 2], [6, 1], [9, 4], [5, 1]];   // [steps, accents]
  const evenly = ([n, k]) => Array.from({ length: n }, (_, i) => (i * k) % n < k);
  function make() {
    const wheels = [{ at: 0, round: 0, pick: 3, turns: 6, weight: 0.24 }, { at: 0, round: 0, pick: 0, turns: 9, weight: 0.17 }];
    for (const w of wheels) w.hits = evenly(LENGTHS[w.pick]);
    function lean(step, number) {
      let v = 0.36 + (step % 4 === 0 ? 0.1 : 0) + (step % 16 === 0 ? 0.13 : 0) - (step % 2 ? 0.06 : 0);
      for (const w of wheels) if (w.hits[w.at]) v += w.weight * (w.at === 0 ? 1.15 : 1);
      let changed = false;
      for (const w of wheels) {
        if (++w.at < w.hits.length) continue;
        w.at = 0; if (++w.round < w.turns || changed) continue;
        const other = wheels[w === wheels[0] ? 1 : 0]; w.round = 0; changed = true;
        w.pick = (w.pick + 1 + (number % (LENGTHS.length - 1))) % LENGTHS.length;
        while (LENGTHS[w.pick][0] === other.hits.length) w.pick = (w.pick + 1) % LENGTHS.length;   // two of the same length would not drift
        w.hits = evenly(LENGTHS[w.pick]);
      }
      return Math.min(1, v);
    }
    return { lean };
  }
  return { make };
})();
if (typeof module !== "undefined") module.exports = Accents;
