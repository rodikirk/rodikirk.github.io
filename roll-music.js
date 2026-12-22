// roll-music: the player behind roll. It writes music for two hands, a stretch at a time, and knows nothing
// about sound, drawing or the clock, so it can be tested on its own (test/music.mjs).
//
// The tune is the name. Each of the letters r, o, d, i, k is given a step of the scale, so "rodi kirk" is a
// motif of eight notes in which r, i and k come back, and every new piece spells it to different notes.
//
// Three kinds of piece, after the three engines of hands by Daniel Rigler (a norns script; the idea is his,
// the code here is not from it):
//   hands   left hand keeps a pattern, right hand plays the name
//   chords  slow chords that move as little as they can, the name floating above
//   loops   "rodi" and "kirk" on two loops of different lengths, over three slow ones, drifting apart
//
// Time is in sixteenths. A piece is written in stretches of 32 (two bars). A stretch depends only on the piece,
// its number and where the hands are, so moving a hand can rewrite what is still to come and nothing else.
const RollMusic = (() => {
  const SPAN = 32;
  const WORDS = ["rodi", "kirk"], LETTERS = ["r", "o", "d", "i", "k"];
  const KINDS = ["hands", "chords", "loops"];
  const MODES = {
    lydian: [0, 2, 4, 6, 7, 9, 11],
    major: [0, 2, 4, 5, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    minor: [0, 2, 3, 5, 7, 8, 10],
  };
  const BPM = { hands: [76, 104], chords: [58, 72], loops: [80, 100] };
  // Where each hand may go: the pitch it plays around, and how busy it is (0 to 1).
  const RANGE = { lo: [40, 62], hi: [64, 86] }, APART = 14;
  const TOP = 96;                        // nothing is written above this (C7)
  const REST = { lo: { at: 50, busy: 0.5 }, hi: { at: 74, busy: 0.5 } };

  // --- chance, repeatable from a seed ---
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const mix = (a, b) => (Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b) ^ (a >>> 13)) >>> 0;
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  function weighted(r, pairs) {
    let x = r() * pairs.reduce((s, p) => s + p[1], 0);
    for (const [v, w] of pairs) { x -= w; if (x <= 0) return v; }
    return pairs[pairs.length - 1][0];
  }
  const mod = (n, m) => ((n % m) + m) % m;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // --- names of notes, spelled as they would be written in the key ---
  const NATURAL = [0, 2, 4, 5, 7, 9, 11], LETTER = ["C", "D", "E", "F", "G", "A", "B"];
  function spelling(root, mode) {
    let best = null;
    for (let l = 0; l < 7; l++) {
      const acc = MODES[mode].map((iv, d) => mod(root + iv - NATURAL[(l + d) % 7] + 6, 12) - 6);
      const cost = acc.reduce((s, a) => s + Math.abs(a) + (Math.abs(a) > 1 ? 10 : 0), 0) - (acc[0] < 0 ? 0.1 : 0);
      if (!best || cost < best.cost) best = { cost, names: acc.map((a, d) => LETTER[(l + d) % 7] + (a < 0 ? "b".repeat(-a) : "#".repeat(a))) };
    }
    return best.names;
  }
  const keyName = (piece) => spelling(piece.root, piece.mode)[0].toLowerCase().replace(/^(.)b$/, "$1 flat").replace("#", " sharp") + " " + piece.mode;

  // --- harmony ---
  const interval = (scale, deg, step) => mod(scale[(deg + step) % 7] - scale[deg], 12);
  const steady = (scale, deg) => interval(scale, deg, 4) === 7;      // chords with a plain fifth only
  function chord(piece, deg) {
    const s = MODES[piece.mode], root = mod(piece.root + s[deg], 12);
    const [third, fifth, seventh, ninth] = [2, 4, 6, 1].map((k) => interval(s, deg, k));
    const tones = [0, third, fifth, seventh]; if (ninth !== 1) tones.push(ninth);
    const minor = third === 3, top = ninth !== 1 ? "9" : "7";
    const name = spelling(piece.root, piece.mode)[deg] + (minor ? "m" : "") + (seventh === 11 ? "maj" : "") + top;
    return { deg, root, tones: tones.map((t) => (root + t) % 12), name };
  }
  function progression(r, scale) {
    const MOVES = [[3, 1.4], [4, 1], [5, 1.2], [1, 0.9], [6, 0.9], [2, 0.4]];
    const out = [0];
    while (out.length < 4) {
      const from = out[out.length - 1], last = out.length === 3;
      const ok = MOVES.map(([m, w]) => [(from + m) % 7, w]).filter(([d]) => steady(scale, d) && !(last && d === 0)).map(([d, w]) => [d, out.includes(d) ? w * 0.3 : w]);
      out.push(weighted(r, ok));
    }
    return out;
  }

  // --- the name as a tune: a step of the scale for each letter ---
  function spell(r) {
    let best = null;
    for (let n = 0; n < 60; n++) {
      const pool = [0, 1, 2, 3, 4, 5, 6, 7], steps = {};
      for (const l of LETTERS) steps[l] = pool.splice(Math.floor(r() * pool.length), 1)[0];
      const line = [...WORDS.join("")].map((l) => steps[l]);
      let cost = r() * 5;
      for (let i = 1; i < line.length; i++) { const j = Math.abs(line[i] - line[i - 1]); cost += j > 4 ? (j - 4) * 3 : j === 1 || j === 2 ? 0 : 0.6; }
      if (![0, 2, 4, 7].includes(line[0])) cost += 1.5;
      if (![0, 2, 4, 7].includes(line[7])) cost += 1.5;
      if (Math.max(...line) - Math.min(...line) < 4) cost += 2;
      if (!best || cost < best.cost) best = { cost, steps };
    }
    return best.steps;
  }
  // Where the four letters of a word fall in a bar.
  const RHYTHMS = [[0, 4, 6, 8], [0, 3, 6, 8], [0, 6, 8, 12], [0, 2, 4, 8], [2, 4, 6, 8], [0, 3, 6, 10], [0, 4, 8, 10], [0, 6, 10, 12], [4, 6, 8, 12], [0, 2, 6, 10]];
  // Left-hand patterns: [sixteenth, what (b bass, c chord, 1 to 3 one voice, f fifth), length, how busy the hand must be to play it].
  const PATTERNS = {
    stride: [[0, "b", 4, 0], [4, "c", 3, 0.15], [8, "f", 4, 0.3], [12, "c", 3, 0.25], [6, "c", 1.5, 0.75], [14, "c", 1.5, 0.65], [10, 2, 2, 0.85]],
    broken: [[0, "b", 6, 0], [4, 2, 4, 0.12], [8, 3, 4, 0.2], [12, 2, 4, 0.3], [2, 1, 4, 0.42], [6, 3, 4, 0.46], [10, 1, 4, 0.62], [14, 1, 3, 0.7], [7, 2, 2, 0.9]],
    held: [[0, "b", 14, 0], [0, "c", 9, 0.08], [10, "c", 5, 0.4], [6, "f", 3, 0.6], [14, 2, 2, 0.72], [4, 3, 2, 0.88]],
    three: [[0, "b", 5, 0], [6, "c", 4, 0.1], [12, "f", 3, 0.3], [3, "c", 2, 0.48], [10, "c", 2, 0.6], [14, "c", 2, 0.76], [8, 1, 2, 0.88]],
  };
  // Loop lengths, in sixteenths. The two words never share a length, so they part and meet again.
  const WORD_LOOPS = [[16, 15], [16, 17], [18, 17], [18, 19], [20, 19], [20, 17], [16, 19]];
  const SLOW_LOOPS = [26, 29, 31, 34, 37, 41, 43];

  function create(seed, { kind = "hands", like = null } = {}) {
    const r = rng(seed), mode = like ? like.mode : weighted(r, [["dorian", 1.3], ["minor", 1], ["major", 1], ["lydian", 0.9], ["mixolydian", 0.8]]);
    const scale = MODES[mode], [slow, fast] = BPM[kind], slows = SLOW_LOOPS.slice();
    return {
      seed, kind, mode, root: like ? like.root : Math.floor(r() * 12), bpm: Math.round(slow + r() * (fast - slow)),
      steps: like ? like.steps : spell(r), chords: progression(r, scale), pattern: pick(r, Object.keys(PATTERNS)),
      rhythm: [pick(r, RHYTHMS), pick(r, RHYTHMS)], words: pick(r, WORD_LOOPS),
      slow: [0, 1, 2].map((i) => ({ len: slows.splice(Math.floor(r() * slows.length), 1)[0], at: i * 5 + Math.floor(r() * 5), voice: i })),
    };
  }

  // Change a few things and keep the rest. The piece stays recognisable.
  function vary(piece, seed, times = 2) {
    const r = rng(seed), p = { ...piece, steps: { ...piece.steps }, chords: piece.chords.slice(), rhythm: piece.rhythm.slice(), slow: piece.slow.map((s) => ({ ...s })), seed: mix(piece.seed, seed) };
    const other = (list, now) => pick(r, list.filter((x) => String(x) !== String(now)));
    const MOVES = {
      letter() { const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((s) => !Object.values(p.steps).includes(s)), l = pick(r, LETTERS); p.steps[l] = free.sort((a, b) => Math.abs(a - p.steps[l]) - Math.abs(b - p.steps[l]))[0]; },
      rhythm() { const i = r() < 0.5 ? 0 : 1; p.rhythm[i] = other(RHYTHMS, p.rhythm[i]); },
      chord() { const i = 1 + Math.floor(r() * 3), next = p.chords[(i + 1) % 4]; p.chords[i] = pick(r, [0, 1, 2, 3, 4, 5, 6].filter((d) => steady(MODES[p.mode], d) && d !== p.chords[i] && d !== p.chords[i - 1] && d !== next)); },
      pattern() { p.pattern = other(Object.keys(PATTERNS), p.pattern); },
      words() { p.words = other(WORD_LOOPS, p.words); },
      slow() { const s = pick(r, p.slow); s.len = pick(r, SLOW_LOOPS.filter((n) => !p.slow.some((o) => o.len === n))); },
    };
    const can = { hands: ["letter", "rhythm", "chord", "pattern"], chords: ["letter", "rhythm", "chord"], loops: ["letter", "words", "slow", "chord"] }[p.kind].slice();
    for (let n = 0; n < times && can.length; n++) MOVES[can.splice(Math.floor(r() * can.length), 1)[0]]();
    return p;
  }

  // --- placing notes ---
  function nearest(target, pcs) {
    for (let d = 0; d <= 6; d++) { if (pcs.includes(mod(target - d, 12))) return target - d; if (pcs.includes(mod(target + d, 12))) return target + d; }
    return target;
  }
  // The pitch of a letter, with the whole name moved to sit around `at`. Notes that last, or land on a strong
  // beat, move to the nearest note of the chord; quick ones keep their own.
  function letterPitch(piece, l, at, ch, strong) {
    const s = MODES[piece.mode], raw = (x) => piece.root + s[x % 7] + 12 * Math.floor(x / 7);
    const mean = LETTERS.reduce((t, k) => t + raw(piece.steps[k]), 0) / LETTERS.length;
    const p = raw(piece.steps[l]) + 12 * Math.round((at - mean) / 12);
    const rubs = !ch.tones.includes(mod(p, 12)) && ch.tones.includes(mod(p - 1, 12));   // a semitone over a chord note
    return strong || rubs ? nearest(p, ch.tones) : p;
  }
  // The left hand's notes for a chord: a bass note, its fifth, and three voices above.
  function leftHand(ch, at) {
    let bass = nearest(at - 9, [ch.root]); while (bass < 31) bass += 12;
    let fifth = nearest(bass + 7, [ch.tones[2]]); if (fifth <= bass) fifth += 12;
    const upper = []; let p = Math.max(bass + 5, at - 2);
    while (upper.length < 3) { if (ch.tones.slice(1, 4).includes(mod(p, 12)) && (!upper.length || p - upper[upper.length - 1] > 1)) upper.push(p); p++; }
    return { bass, fifth, upper };
  }
  // Four-note chords, each as close to the one before as it can be, going round until the loop joins up.
  function voicings(piece, at) {
    const chs = piece.chords.map((d) => chord(piece, d)); let prev = null, out = [];
    for (let round = 0; round < 2; round++) out = chs.map((ch) => {
      const pcs = ch.tones.slice(1).concat(ch.tones.length > 4 ? [] : [ch.root]); let best = null;
      const place = (i, got) => {
        if (i === pcs.length) {
          const v = got.slice().sort((a, b) => a - b); let cost = Math.abs(v.reduce((s, x) => s + x, 0) / 4 - (at + 5)) * 0.5;
          for (let k = 1; k < 4; k++) { const g = v[k] - v[k - 1]; if (g < 3) cost += 3 - g + (g < 2 ? 2 : 0); if (g > 9) cost += (g - 9) * 0.6; }
          if (prev) for (let k = 0; k < 4; k++) cost += Math.abs(v[k] - prev[k]);
          if (!best || cost < best.cost) best = { cost, v };
          return;
        }
        for (let p = Math.max(43, at - 6); p <= Math.max(43, at - 6) + 22; p++) if (mod(p, 12) === pcs[i]) place(i + 1, [...got, p]);
      };
      place(0, []); prev = best.v; return { ch, v: best.v };
    });
    return out;
  }

  // --- a stretch of music ---
  // hands: { lo: { at, busy }, hi: { at, busy } }. Returns { notes, chords }: notes are { id, part, t, d, p, v, ch, line },
  // with t counted from the start of the piece, ch the letter behind a note and line the tune it belongs to (0 or 1); chords are { t, name }.
  function write(piece, n, hands) {
    const r = rng(mix(piece.seed, n + 1)), base = n * SPAN, notes = [], chords = [], { lo, hi } = hands;
    // Every note draws the same amount of chance whether or not it is played, so a hand can get busier or
    // quieter without the rest of the music changing.
    const add = (part, key, t, d, p, v, ch = null, on = true, line = null) => { const feel = r() - 0.5; while (p > TOP) p -= 12; if (on) notes.push({ id: `${n}:${part}:${key}`, part, t: base + t, d: Math.max(0.5, d), p, v: clamp(v + feel * 0.1, 0.1, 1), ch, line, off: feel * 0.012 }); };
    const beat = (t) => (t % 16 === 0 ? 0.1 : t % 4 === 0 ? 0.05 : 0);

    if (piece.kind === "hands") {
      for (let bar = 0; bar < 2; bar++) {
        const ch = chord(piece, piece.chords[(n * 2 + bar) % 4]), h = leftHand(ch, lo.at); chords.push({ t: base + bar * 16, name: ch.name });
        PATTERNS[piece.pattern].forEach(([t, what, d, need], i) => {
          const on = need <= lo.busy, ps = what === "b" ? [h.bass] : what === "f" ? [h.fifth] : what === "c" ? h.upper : [h.upper[what - 1]];
          ps.forEach((p, k) => add("lo", `${bar}.${i}.${k}`, bar * 16 + t, d, p, (what === "b" ? 0.56 : 0.44) + beat(t), null, on));
        });
      }
      name(hi.busy < 0.34 ? "slow" : "bars", 0.62);
    } else if (piece.kind === "chords") {
      const all = voicings(piece, lo.at), { ch, v } = all[n % 4]; chords.push({ t: base, name: ch.name });
      let bass = nearest(lo.at - 12, [ch.root]); while (bass < 31) bass += 12; if (bass > v[0] - 3 && bass >= 43) bass -= 12;
      add("lo", "b", 0, 30, bass, 0.55);
      // Quiet: two voices. Busier: all four, then each comes in again half way, one after another.
      [1, 3, 0, 2].forEach((k, i) => { add("lo", `v${k}`, i + 1, 29 - i, v[k], 0.5, null, i < 2 || lo.busy > 0.3 + (i - 2) * 0.12); });
      v.forEach((p, k) => add("lo", `w${k}`, 16 + k * 2, 14 - k * 2, p + (k === 0 ? 12 : 0), 0.34, null, lo.busy > 0.62 + k * 0.08));
      name(hi.busy < 0.34 ? "sparse" : hi.busy < 0.67 ? "slow" : "bars", 0.5);
    } else {
      const ch = chord(piece, piece.chords[Math.floor(n / 4) % 4]); chords.push({ t: base, name: ch.name });
      const open = ch.tones.filter((t, i, a) => !a.some((o, j) => j < i && Math.min(mod(t - o, 12), mod(o - t, 12)) === 1));   // no two a semitone apart, so any overlap is sweet
      const pool = { ...ch, tones: open };
      const turn = (len, at, fn) => { for (let c = Math.floor((base - at) / len) - 1; at + c * len < base + SPAN; c++) if (c >= 0) fn(at + c * len - base, c); };
      const here = (t) => t >= 0 && t < SPAN;
      const stretch = hi.busy < 0.34 ? 2 : 1;
      piece.words.forEach((len, w) => turn(len * stretch, w * 8 * stretch, (t0, c) => [...WORDS[w]].forEach((l, i) => {
        const t = t0 + i * 2 * stretch; if (!here(t)) return;
        const p = letterPitch(piece, l, hi.at + (w ? 3 : -3), pool, true);
        add("hi", `${w}.${c}.${i}`, t, 1.7 * stretch, p, 0.6 + (i === 0 ? 0.08 : 0), l, true, w);
        add("hi", `${w}.${c}.${i}e`, t + 1, 1, nearest(p + 7, open), 0.34, null, t + 1 < SPAN && hi.busy > 0.6 + ((i * 3 + c + w) % 4) * 0.1);
      })));
      piece.slow.forEach((s, i) => turn(s.len, s.at, (t, c) => {
        const top = i === 0 ? nearest(lo.at - 8, [ch.root]) : nearest(lo.at + (i === 1 ? 0 : 7), open);
        if (here(t)) add("lo", `${i}.${c}`, t, Math.min(16, s.len * 0.6), top < 31 ? top + 12 : top, 0.52, null, i === 0 || lo.busy > i * 0.2);
        const t2 = t + Math.round(s.len * 0.38); if (here(t2)) add("lo", `${i}.${c}b`, t2, Math.min(10, s.len * 0.4), nearest(top + 5, open), 0.4, null, lo.busy > 0.55 + i * 0.13);
      }));
    }
    notes.sort((a, b) => a.t - b.t || a.p - b.p);
    return { notes, chords };

    // The right hand: the name, a word a bar; or a word every two bars; or, sparsest, a word every four.
    function name(how, loud) {
      const skip = r(), line = [];
      if (how === "bars" && hi.busy < 0.5 && n % 4 === 3 && skip < 0.6) return;       // a breath
      if (how === "sparse" && n % 2 === 1) return;
      const said = how === "bars" ? [0, 1] : [how === "slow" ? n % 2 : (n / 2) % 2], wide = how === "bars" ? 1 : 2;
      said.forEach((w, k) => piece.rhythm[w].forEach((t, i) => line.push({ l: WORDS[w][i], t: k * 16 + t * wide })));
      line.forEach((x, i) => {
        const gap = (i + 1 < line.length ? line[i + 1].t : SPAN) - x.t, d = Math.min(gap, 8 * wide), ch = chord(piece, piece.chords[piece.kind === "hands" ? (n * 2 + Math.floor(x.t / 16)) % 4 : n % 4]);
        x.p = letterPitch(piece, x.l, hi.at, ch, x.t % 8 === 0 || d >= 4);
        // Busy: small notes run from this letter to the next, without letters of their own. Each note ends before the next begins.
        const step = hi.busy > 0.88 ? 1 : 2, runs = (k) => piece.kind === "hands" && hi.busy > 0.62 + ((i + k) % 3) * 0.09;
        let ends = d; for (let t = 2, k = 0; t < Math.min(gap, 8); t += step, k++) if (runs(k)) { ends = Math.min(d, t); break; }
        add("hi", `l${i}`, x.t, ends * 0.85, x.p, loud + beat(x.t), x.l, true, 0);
        const scale = MODES[piece.mode].map((s) => (piece.root + s) % 12);
        for (let t = 2, k = 0; t < Math.min(gap, 8); t += step, k++) {
          const p = nearest(x.p + [2, 4, -2, 3, 5, 2, 4][k % 7], k % 2 ? ch.tones : scale);
          add("hi", `l${i}.${t}`, x.t + t, step * 0.75, p, loud - 0.2, null, runs(k), 0);
        }
      });
    }
  }

  // Keep the hands inside their ranges and apart from each other. `moved` is the one that was moved.
  function settle(hands, moved = "hi") {
    const h = { lo: { ...hands.lo }, hi: { ...hands.hi } };
    for (const k of ["lo", "hi"]) { h[k].at = clamp(Math.round(h[k].at), ...RANGE[k]); h[k].busy = clamp(h[k].busy, 0, 1); }
    if (h.hi.at - h.lo.at < APART) { if (moved === "hi") h.hi.at = Math.max(h.hi.at, h.lo.at + APART); else h.lo.at = Math.min(h.lo.at, h.hi.at - APART); }
    return h;
  }

  return { SPAN, WORDS, KINDS, MODES, RANGE, REST, RHYTHMS, rng, mix, create, vary, write, settle, chord, keyName, voicings };
})();
if (typeof module !== "undefined") module.exports = RollMusic;
