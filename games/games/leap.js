// leap: a number, and you play that leap from wherever you are. Up 3 and down 9 land on the same note, so both are right, and the line you make is yours.
// Every row of eleven leaps is an all-interval row: each leap once, each of the twelve notes once. One row you read, the next you only hear.
// The idea of being handed intervals to play, all eleven before any comes back, is from yams7457's norns script intervaltrainer.
import { machine, el, svg, pick, clamp, shuffled } from "../shared/machine.js";
import { CLUB, DUSTY, DUB, VIBES, own, room, dress, pump, chord } from "../shared/sound.js";

const COLS = 7, ROWS = 6, UP = 5, LOW = 48, HIGH = LOW + COLS - 1 + (ROWS - 1) * UP, LIVES = 3;                 // seven semitones along, a fourth up: a leap is the same shape everywhere
const BEATS = [12, 10, 8, 8, 6, 6, 5, 5, 4, 4, 3, 3];                                                         // how long you have, row by row
const NINTH = [-14, -11, -7, -4, 0], STABS = [[3, 6, 11], [2, 7, 10, 15], [3, 10, 14], [0, 3, 6, 10]], BASS = [[0, 3, 10], [0, 6, 7, 14], [0, 3, 8, 11], [2, 6, 10, 14]];
const PIPE = own("pipe", "bass", { type: "additive", gain: -8, voices: 2, additive: { partials: [[1, 1, 1, 0.8], [2, 0.5, 0.6, 0.35], [3, 0.24, 0.35, 0.1], [4, 0.08, 0.2, 0]], decay: 0.7, s: 0.55, keyDecay: 0, a: 0.003, r: 0.05, damp: true, strike: 0.12, strikeHz: 900, strikeDecay: 0.012, vel: 0.5, level: 0.6 } });
const mod = (n) => ((n % 12) + 12) % 12, CODES = ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7"];
let midi = null;                                                                                               // kept between goes, so you connect once

// Walks to a row of twelve different notes with eleven different leaps between them, trying another way whenever it gets stuck.
export function series(rnd) {
  const go = (at, notes, leaps) => { if (leaps.length === 11) return leaps; for (const n of shuffled(rnd, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])) { const to = mod(at + n); if (leaps.includes(n) || notes.includes(to)) continue; const all = go(to, [...notes, to], [...leaps, n]); if (all) return all; } return null; };
  return go(0, [0], []);
}

machine({
  id: "leap", load: [CLUB, DUSTY, DUB, VIBES, PIPE], strips: 6,
  start(m) {
    const { rk, rnd, human, stage } = m, bpm = 118 + Math.floor(rnd() * 7), beat = 60 / bpm, step = beat / 4, stabs = pick(rnd, STABS), line = pick(rnd, BASS), PAD = 0.5;
    let row = -1, leaps = [], i = 0, cur = null, want = 0, live = false, turn = 0, lives = LIVES, landed = 0, streak = 0, over = false, free = 4, dueAt = 0, calledAt = 0, calling = -1, lines = [], here = null;
    room(rk, bpm, { delay: { feedback: 0.36, tone: 2600, pingpong: 0.7 }, reverb: { size: 1.1, decay: 2, damp: 4600 }, tape: { wow: 0.04 } });
    dress(rk, 0, CLUB, { level: 0.8, drive: 0.18, lift: 0.3, sends: { room: 0.07 }, fx: { glue: { mix: 0.55, threshold: -16, ratio: 3, attack: 0.012, release: 0.12, makeup: 2, drive: 0.2 } } });
    dress(rk, 1, PIPE, { level: 0.7, drive: 0.12 }); dress(rk, 2, DUSTY, { level: PAD, chorus: 1, lp: 5200, sends: { reverb: 0.28 } }); dress(rk, 3, DUB, { level: 0.5, chorus: 1, sends: { delay: 0.32, reverb: 0.2 } });
    dress(rk, 4, VIBES, { level: 1.15, drive: 0.08, sends: { reverb: 0.2, delay: 0.12 } }); dress(rk, 5, VIBES, { level: 1.15, sends: { reverb: 0.3 } });

    /* what you see: the leap, the grid, and a string from each note to the next */
    const big = el("p", { class: "rk-poster leap-big" }), left = Array.from({ length: LIVES }, () => el("i", { class: "smm-life" })), time = el("rk-string", { quiet: true, value: 0, label: "time left for this leap" });
    const pads = [], roam = (b, e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -COLS, ArrowDown: COLS }[e.key], to = d && pads[pads.indexOf(b) + d]; if (!d) return; e.preventDefault(); if (to) { b.tabIndex = -1; to.tabIndex = 0; to.focus(); } }, wires = svg("svg", { viewBox: "0 0 " + COLS * 50 + " " + ROWS * 50, class: "leap-wires", "aria-hidden": "true" }), grid = el("div", { class: "leap-grid", role: "group", "aria-label": "pads. One along is one semitone, one up is five." });
    for (let y = ROWS - 1; y >= 0; y--) for (let x = 0; x < COLS; x++) { const n = LOW + x + y * UP, b = el("button", { type: "button", class: "leap-pad", tabindex: y || x ? -1 : 0, "aria-label": "row " + (y + 1) + ", pad " + (x + 1), onpointerdown: (e) => { e.preventDefault(); press(n, b); }, onkeydown: (e) => { roam(b, e); if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(n, b); } } }); b.note = n; b.at = [x * 50 + 25, (ROWS - 1 - y) * 50 + 25]; pads.push(b); }
    grid.append(...pads, wires); stage.append(el("div", { class: "smm-lives-row" }, big, el("span", { class: "smm-lives" }, ...left)), time, grid);
    const fold = (n) => { while (n > HIGH) n -= 12; while (n < LOW) n += 12; return n; }, near = (n, to) => pads.filter((b) => b.note === fold(n)).sort((a, b) => dist(a, to) - dist(b, to))[0], dist = (a, b) => (b ? Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) : 0);
    const both = (n) => el("span", { class: "leap-both" }, "+" + n, el("span", {}, "−" + (12 - n)));
    const mark = () => { for (const b of pads) { b.classList.toggle("is-here", cur != null && b.note === fold(cur)); b.classList.remove("is-hint"); } left.forEach((c, k) => c.classList.toggle("is-gone", k >= lives)); m.count.textContent = landed + (landed === 1 ? " leap" : " leaps"); };
    function wire(to, ok) { if (here && here !== to) wires.append(svg("path", { d: "M" + here.at + "L" + to.at, class: ok ? "ln" : "ln leap-slip" })); while (wires.childNodes.length > 4) wires.firstChild.remove(); here = to; }
    const flash = (b, name, ms = 260) => { b.classList.add(name); setTimeout(() => b.classList.remove(name), ms); };

    /* what you hear: one chord, the kind a house record samples once and plays at every pitch. Your note is always the top of it. */
    const top = (n) => 60 + mod(n), low = (n) => 29 + mod(top(n) - 14 - 29);
    const strike = (t, n, v = 0.62) => chord(rk, 3, top(n), NINTH, { velocity: v, duration: 0.2, when: t, wide: 0.7 });
    const sing = (n, t, v = 0.85, strip = 4, len = 0.9) => rk.note({ strip, pitch: n, velocity: v, duration: len, when: t });
    const clock = m.clock({ bpm, start: m.now() + 0.25, on: (s, t, b) => {
      const quiet = t < calling, full = streak;
      if (s % 4 === 0) { rk.note({ strip: 0, pitch: 36, velocity: 0.9, when: t }); pump(rk, 2, t, PAD * (quiet ? 0.6 : 1)); }
      if (s % 4 === 2) rk.note({ strip: 0, pitch: full > 2 ? 46 : 42, velocity: 0.66, when: t }); else if (full > 5) rk.note({ strip: 0, pitch: 70, velocity: (s % 2 ? 0.36 : 0.5) + human() * 0.05, when: t + (s % 2 ? step * 0.14 : 0) });
      if (s % 8 === 4 && full > 0) rk.note({ strip: 0, pitch: 39, velocity: 0.6, when: t }); if (full > 8 && [3, 6, 11, 14].includes(s)) rk.note({ strip: 0, pitch: 37, velocity: 0.42, when: t });
      if (cur == null) return;
      if (s === 0 || s === 8) chord(rk, 2, top(cur), NINTH, { velocity: 0.5, duration: beat * 1.9, when: t, wide: 0.8, roll: 0.008 });
      if (line.includes(s)) rk.note({ strip: 1, pitch: low(cur) + (s > 12 ? 12 : 0), velocity: s ? 0.72 : 0.86, duration: step * (s % 4 === 0 ? 2.4 : 1.4), when: t });
      if (!quiet && stabs.includes(s)) strike(t, cur, 0.42 + human() * 0.12);
    } });
    const grid16 = (t, n = 1) => { const c = clock.step * n, base = clock.time; return base + Math.ceil((t - base) / c - 1e-6) * c; };

    /* the game */
    function next() {
      if (over) return; if (++i >= leaps.length) return rowDone();
      call();
    }
    function newRow() { row++; leaps = series(rnd); i = 0; lines.push({ notes: [cur], ok: [true] }); call(); }
    const reading = () => row % 2 === 0, allowed = () => BEATS[Math.min(row, BEATS.length - 1)] * beat;
    function call() {
      const mine = ++turn; want = leaps[i]; big.replaceChildren(reading() ? both(want) : ""); live = reading(); let t = m.heard();
      if (row === 0 && landed < 2) for (const n of [cur + want, cur + want - 12]) if (n >= LOW && n <= HIGH) near(n, here).classList.add("is-hint");   // the first two are shown, so nobody has to work out the grid from words
      if (!reading()) { t = say(grid16(m.now() + 0.22, 2)); m.at(t, () => { if (turn === mine) live = true; }); }
      calledAt = t; dueAt = t + allowed(); m.at(dueAt, () => { if (turn === mine && !over) slip(null); });
    }
    // Your note, then the one to find.
    function say(t) { const up = cur + want <= HIGH, down = cur - (12 - want) >= LOW, to = up && (!down || human() < 0.5) ? cur + want : cur - (12 - want); calling = t + beat * 1.5; sing(cur, t, 0.62, 5, beat * 0.45); sing(fold(to), t + beat / 2, 0.85, 5, beat); m.at(t, () => { for (const b of pads) if (b.note === fold(cur)) flash(b, "is-lit", 140); }); return t + beat / 2; }
    function press(n, b) {
      const now = m.now(); if (!over) { rk.noteOff(700); rk.note({ strip: 4, pitch: n, velocity: 0.85, duration: 1, id: 700, when: now }); } b = b || near(n, here); flash(b, "is-lit", 140); if (over) return;
      if (cur == null) { cur = n; here = b; m.say("One along is 1. One up is 5."); mark(); strike(grid16(now), cur); turn++; m.at(grid16(now + beat, 4), newRow); return; }
      const got = mod(n - cur); if (got === 0) { if (live && !reading()) say(grid16(now + 0.12, 2)); return; }
      if (!live) return;
      if (got !== want) return slip(n, b);
      live = false; turn++; wire(b, true); cur = n; landed++; streak++; lines[lines.length - 1].notes.push(n); lines[lines.length - 1].ok.push(true); mark(); strike(grid16(now), cur, 0.7); m.say("");
      if (!reading()) big.replaceChildren(both(want)); next_();
    }
    // Reading runs as fast as you can. By ear, there is a breath to see what it was.
    function next_() { if (reading()) next(); else { const mine = turn; m.at(m.heard() + beat * 0.8, () => { if (turn === mine) next(); }); } }
    function slip(n) {
      live = false; const mine = ++turn, up = cur + want, down = up - 12, by = n == null ? cur : n, to = [up, down, up - 24, up + 12].filter((x) => x >= LOW && x <= HIGH).sort((a, b) => Math.abs(a - by) - Math.abs(b - by))[0] ?? fold(up);
      m.say(n == null ? "Too slow." : "That was +" + mod(n - cur) + " −" + (12 - mod(n - cur)) + "."); big.replaceChildren(both(want)); if (landed >= 3 || free-- <= 0) lives--; streak = 0;                                    // the first few are for finding out how the grid is tuned
      mark();
      const t = grid16(m.now() + 0.3, 4); sing(to, t, 0.8, 5, beat);
      m.at(t, () => { if (turn !== mine) return; const b = near(to, here); wire(b, false); cur = to; flash(b, "is-lit", 300); const l = lines[lines.length - 1]; l.notes.push(to); l.ok.push(false); mark(); if (lives <= 0) return ended(); m.at(t + beat * 1.5, () => { if (turn === mine) { m.say(""); next(); } }); });
    }
    // A whole row: all twelve notes, run together over one bar, and a life back.
    function rowDone() {
      live = false; const mine = ++turn, l = lines[lines.length - 1], t = grid16(m.now() + 0.2, 16), third = beat / 3; big.replaceChildren("12 notes"); lives = Math.min(LIVES, lives + 1); mark();
      calling = t + beat * 4; rk.note({ strip: 0, pitch: 49, velocity: 0.7, when: t }); l.notes.forEach((n, k) => { sing(n, t + k * third, 0.6 + k * 0.025, 5, third * 1.6); m.at(t + k * third, () => flash(near(n, here), "is-lit", 120)); });
      m.at(t + beat * 4, () => { if (turn !== mine || over) return; wires.replaceChildren(); newRow(); m.say(reading() ? "" : "Now by ear."); });
    }
    m.onframe = (t) => { if (over) return; time.setAttribute("value", live ? clamp((dueAt - t) / (dueAt - calledAt), 0, 1) : cur == null || turn < 2 ? 0 : 1); };
    m.onkey = (e) => { const k = CODES.indexOf(e.code); if (k >= 0) press(LOW + UP + (k % COLS) + Math.floor(k / COLS) * UP); };

    function ended() { over = true; turn++; m.wait(1.8).then(done); }
    function done() {
      clock.stop(); m.quiet();
      // Your line, one string per row, high notes high. A gap in the bead is a leap you missed.
      const W = 340, H = 58, all = lines.flatMap((l) => l.notes), lo = Math.min(...all), hi = Math.max(lo + 12, ...all), g = svg("svg", { viewBox: "0 0 " + W + " " + H * lines.length, class: "smm-trace", role: "img", "aria-label": landed + " leaps landed over " + lines.length + (lines.length === 1 ? " row" : " rows") });
      lines.forEach((l, k) => { const at = (n, j) => [8 + j * 29.4, H * k + H - 8 - (n - lo) / (hi - lo) * (H - 16)]; if (l.notes.length > 1) g.append(svg("path", { d: "M" + l.notes.map((n, j) => at(n, j).map((v) => v.toFixed(1))).join("L"), class: "ln thin" })); l.notes.forEach((n, j) => { const [x, y] = at(n, j); g.append(svg("circle", { cx: x, cy: y, r: 5.5, class: l.ok[j] ? "spotfill" : "hollow" })); }); });
      m.finish({ value: landed, trace: g, share: lines.filter((l) => l.ok.length > 1).map((l) => l.ok.slice(1).map((v) => (v ? "●" : "○")).join("")).join("\n"), play: ["hear your line", again] });
    }
    // The line you made, over the track it asks for: a note every beat and a half, a chord under each.
    function again() {
      m.quiet(); const all = lines.flatMap((l, k) => (k ? l.notes.slice(1) : l.notes)), GAP = 6;
      const c = m.clock({ bpm, start: m.now() + 0.15, on: (s, t, b) => {
        const q = b * 16 + s, k = Math.floor(q / GAP); if (k >= all.length + 1) return c.stop(); const n = all[Math.min(k, all.length - 1)];
        if (s % 4 === 0) { rk.note({ strip: 0, pitch: 36, velocity: 0.9, when: t }); pump(rk, 2, t, PAD); } if (s % 4 === 2) rk.note({ strip: 0, pitch: 46, velocity: 0.5, when: t }); else rk.note({ strip: 0, pitch: 70, velocity: s % 2 ? 0.26 : 0.38, when: t }); if (s % 8 === 4) rk.note({ strip: 0, pitch: 39, velocity: 0.6, when: t });
        if (q % GAP === 0 && k < all.length) { sing(n, t, 0.85, 4, beat * 1.4); chord(rk, 2, top(n), NINTH, { velocity: 0.55, duration: beat * 1.4, when: t, wide: 0.8, roll: 0.008 }); rk.note({ strip: 1, pitch: low(n), velocity: 0.85, duration: step * 2.4, when: t }); }
        if (q % GAP === 3) { strike(t, n, 0.5); rk.note({ strip: 1, pitch: low(n), velocity: 0.66, duration: step * 1.4, when: t }); }
      } });
    }

    /* a real keyboard, where the browser can hear one */
    const hear = (e) => { const [a, n, v] = e.data; if ((a & 240) === 144 && v > 0 && stage.isConnected) press(n); }, plug = () => { for (const p of midi.inputs.values()) p.onmidimessage = hear; midi.onstatechange = plug; };
    if (midi) plug(); else if (navigator.requestMIDIAccess && matchMedia("(pointer: fine)").matches) stage.append(el("button", { type: "button", class: "rk-link leap-midi", onclick: async () => { try { midi = await navigator.requestMIDIAccess(); plug(); document.querySelector(".leap-midi").remove(); m.say(midi.inputs.size ? "Play it on your keys." : "No MIDI keys found."); } catch (e) { m.say("The browser said no to MIDI."); } } }, "use a MIDI keyboard"));
    m.test = { state: () => ({ row, i, want, cur, live, lives, landed, over, leaps, dueAt, reading: reading() }), press, lines, midi: (n, v = 100) => hear({ data: [144, n, v] }), LOW, HIGH };
    mark(); m.say("Play any note.");
  },
});
