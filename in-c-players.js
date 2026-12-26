// in-c-players: who plays what, and when. No sound, drawing or clock: the page asks for everything up to a beat.
//
// The rules are the piece's own, as get_in_the_sea has them. Everyone plays the same patterns in the same order, round
// and round, each moving on when they like, but never more than `apart` patterns ahead of whoever is last.
// Added here: players rest and come back in, each time in another place between left and right.
const InCPlayers = (() => {
  const FADE_IN = 4, FADE_OUT = 6;                 // beats
  const SIDE = 0.9;                                // how far out the outermost players sit
  function create(patterns, { count = 8, stay = 16, apart = 3, rand = Math.random } = {}) {
    const LAST = patterns.length - 1, between = (a, b) => a + rand() * (b - a);
    const me = { players: [], stay, apart, done: 0, ended: false, LAST };
    let look = 4, out = [];                        // the next beat the ensemble is looked over; events not yet handed out
    const seated = () => me.players.filter((p) => p.i < me.count);
    const playing = () => seated().filter((p) => p.on);
    const low = () => Math.min(...playing().map((p) => p.at));
    const emit = (beat, type, p, more) => out.push({ beat, type, who: p ? p.i : -1, ...more });

    // As many places as players, evenly from left to right. A player takes the free one furthest from everybody else.
    function place(p, others = playing().filter((o) => o !== p)) {
      if (p.placed) return; let best = [], far = -1; const n = me.count;
      for (let i = 0; i < n; i++) {
        const x = SIDE * (n > 1 ? 2 * i / (n - 1) - 1 : 0), d = Math.min(2, ...others.map((o) => Math.abs(o.pan - x)));
        if (d > far + 0.001) { far = d; best = [x]; } else if (d > far - 0.001) best.push(x);
      }
      p.pan = best[Math.floor(rand() * best.length)];
    }
    function turnTo(p, at, beat) { p.at = at; p.k = 0; p.since = beat; p.due = me.stay * between(0.6, 1.4); }
    function enter(p, beat, fade = FADE_IN) {
      const others = playing().map((o) => o.at).sort((a, b) => a - b); if (others.length) p.at = others[others.length >> 1];
      const again = p.on; p.on = true; p.held = false; p.leaving = Infinity; p.changed = beat;
      if (!again) place(p);
      if (!again || p.next === Infinity) { p.next = Math.ceil(beat); turnTo(p, p.at, p.next); }
      emit(beat, "in", p, { fade, pattern: p.at, pan: p.pan });
    }
    function leave(p, beat, fade = FADE_OUT) { p.on = false; p.leaving = beat + fade; p.changed = beat; emit(beat, "out", p, { fade }); }

    // Every four beats: does somebody rest, or come back?
    function lookOver(beat) {
      const now = playing(), free = seated().filter((p) => !p.on && !p.held), n = me.count;
      if (now.length && now.every((p) => p.at === LAST && beat - p.since > Math.min(16, me.stay))) { leave(now[Math.floor(rand() * now.length)], beat); return; }   // the end: one by one
      if (now.some((p) => p.at === LAST) && now.length <= n / 2) return;
      const min = Math.ceil(n * 0.45), max = Math.max(min + 1, n - 1);
      const back = free.filter((p) => beat - p.changed >= 10), tired = now.filter((p) => beat - p.changed >= 20);
      const pick = (l) => l[Math.floor(rand() * l.length)];
      if (now.length < min) { if (free.length) enter(pick(free), beat); }
      else if (rand() < 0.4) {
        const grow = now.length >= max ? false : now.length <= min ? true : rand() < 0.5;
        if (grow && back.length) enter(pick(back), beat); else if (!grow && tired.length) leave(pick(tired), beat);
      }
    }
    function sound(p) {
      const pat = patterns[p.at], [pitch, length] = pat[p.k];
      emit(p.next, "note", p, { pattern: p.at, k: p.k, pitch, length });
      p.next += length; p.k++;
      if (p.k < pat.length) return;
      p.k = 0; if (!p.on) return;                  // fading out: stay where you are
      const last = low(), top = Math.min(LAST, last + me.apart), lead = Math.max(...playing().map((o) => o.at));
      const hurry = p.at === last && lead - last >= me.apart ? 0.5 : 1;                 // someone is waiting
      if (p.at < top && p.next - p.since >= p.due * hurry) { turnTo(p, p.at + 1, p.next); emit(p.next, "move", p, { pattern: p.at }); }
    }

    // Everything that happens before `beat`, in order.
    me.advance = (beat) => {
      while (!me.ended) {
        let p = null; for (const o of seated()) { if (o.next >= o.leaving) { o.next = Infinity; o.leaving = Infinity; } if (o.next < Infinity && (!p || o.next < p.next)) p = o; }
        const t = Math.min(look, p ? p.next : Infinity); if (t >= beat) break;
        me.done = t;
        if (look <= t) { const was = playing().length; lookOver(look); if (was === 1 && !playing().length) { me.ended = true; emit(look + FADE_OUT, "end"); } look += 4; }
        else sound(p);
      }
      me.done = Math.max(me.done, beat); const list = out.sort((a, b) => a.beat - b.beat); out = []; return list;
    };
    // Send everyone to a pattern: they start it a beat or two apart.
    me.go = (to) => {
      const beat = Math.ceil(me.done); let n = 0; me.ended = false;
      for (const p of seated()) { const at = Math.max(0, Math.min(LAST, typeof to === "function" ? to(p.at) : to)); if (!p.on) { p.at = at; p.next = Infinity; continue; } p.next = beat + (n++ % 4) * 0.5; turnTo(p, at, p.next); emit(p.next, "move", p, { pattern: at, cut: true }); }
    };
    // A hand on one player. Rested by hand, a player stays out until asked back.
    me.rest = (i, fade = 1) => { const p = me.players[i]; leave(p, me.done, fade); p.held = true; };
    me.call = (i, fade = 1) => { me.ended = false; enter(me.players[i], me.done, fade); };
    me.put = (i, pan) => { const p = me.players[i]; p.pan = pan; p.placed = true; };
    me.scatter = () => { const done = [], all = seated().map((p) => [p.on ? 0 : 1, rand(), p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [, , p] of all) { p.placed = false; place(p, done); done.push(p); } };
    me.seats = (n) => { me.count = n; for (const p of me.players) if (p.i >= n && p.on) { p.on = false; p.next = Infinity; } if (!playing().length) for (const p of seated().slice(0, Math.ceil(n * 0.6))) enter(p, me.done); };
    // The start: more than half of them, over the first few patterns, one after another.
    me.begin = () => {
      const first = Math.ceil(me.count * 0.6), order = me.players.slice(0, me.count).sort(() => rand() - 0.5); me.done = 0; look = 8; out = []; me.ended = false;
      for (const p of me.players) Object.assign(p, { at: 0, k: 0, on: false, held: false, next: Infinity, leaving: Infinity, changed: -8 });
      for (const p of me.players) if (!p.placed) p.pan = between(-0.9, 0.9);
      order.slice(0, first).forEach((p, n) => { p.on = true; place(p); p.next = [0, 1, 2, 4, 6, 8][n]; turnTo(p, Math.min(n, me.apart), p.next); });
    };
    me.low = low; me.playing = playing; me.count = count;
    for (let i = 0; i < 8; i++) me.players.push({ i, pan: 0, placed: false });
    me.begin(); return me;
  }
  return { create };
})();
if (typeof module !== "undefined") module.exports = InCPlayers;
