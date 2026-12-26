// motif: a five-note riff, six tries. You hear it once before each try, and only learn which notes were right: the direction is for your ears.
import { machine, el, svg, pick, byKey } from "../shared/machine.js";
import { CLUB, KEYS as EPIANO, DUB, GLASS, room, dress, pump, chord } from "../shared/sound.js";

const LEN = 5, TRIES = 6, KEYS = ["1", "2", "3", "4", "5", "6", "7", "1"], BPM = 112, STEP = 15 / BPM;
const MODES = [["minor", [0, 2, 3, 5, 7, 8, 10, 12]], ["dorian", [0, 2, 3, 5, 7, 9, 10, 12]], ["phrygian", [0, 1, 3, 5, 7, 8, 10, 12]], ["mixolydian", [0, 2, 4, 5, 7, 9, 10, 12]], ["major", [0, 2, 4, 5, 7, 9, 11, 12]]];
const RHYTHMS = [[0, 3, 6, 10, 12], [0, 2, 6, 8, 11], [0, 3, 6, 8, 14], [0, 4, 6, 10, 13], [2, 4, 7, 10, 12]];

// Mostly steps, one or two leaps, never the same note twice running, and at least four different notes.
function riff(rnd) {
  for (;;) {
    const t = [Math.floor(rnd() * 8)]; let leaps = 0;
    while (t.length < LEN) { const far = rnd() < 0.45, d = (far ? 2 + Math.floor(rnd() * 3) : 1) * (rnd() < 0.5 ? -1 : 1), n = t[t.length - 1] + d; if (n < 0 || n > 7) continue; if (far) leaps++; t.push(n); }
    if (leaps >= 1 && leaps <= 2 && new Set(t).size >= 4) return t;
  }
}

machine({
  id: "motif", load: [EPIANO, "moog-bass", CLUB, GLASS, DUB], strips: 6,
  start(m) {
    const { rk, rnd, stage } = m, [mode, scale] = pick(rnd, MODES), rhythm = pick(rnd, RHYTHMS), tonic = 58 + Math.floor(rnd() * 6), want = riff(rnd), tried = [];
    let known = new Array(LEN).fill(null), row = known.slice(), busy = true, over = false, clock = null;
    room(rk, BPM, { delay: { feedback: 0.38, tone: 2400, pingpong: 0.7 }, reverb: { size: 1.1, decay: 2.2, damp: 4800 }, tape: { wow: 0.03 } });
    const PIANO = { chorus: 1, drive: 0.12, lp: 6500, sends: { reverb: 0.2, delay: 0.1 } }, PAD = 0.36; dress(rk, 0, EPIANO, { ...PIANO, level: 1.35 }); dress(rk, 3, EPIANO, { ...PIANO, level: 1.25 });
    dress(rk, 1, "moog-bass", { level: 0.5, lp: 1400, drive: 0.15, lift: 1 }); dress(rk, 2, CLUB, { level: 0.75, drive: 0.18, lift: 0.4, sends: { room: 0.07 }, fx: { glue: { mix: 0.5, threshold: -16, ratio: 3, attack: 0.012, release: 0.12, makeup: 2, drive: 0.2 } } });
    dress(rk, 4, GLASS, { level: PAD, chorus: 1, sends: { reverb: 0.45 } }); dress(rk, 5, DUB, { level: 0.42, chorus: 1, sends: { delay: 0.34, reverb: 0.24 } });
    const pitch = (d) => tonic + scale[d], ring = (i) => ((rhythm[i + 1] || 16) - rhythm[i]) * STEP * 0.9;
    // The riff over one held fifth, so every note has something to lean on.
    const lean = (i) => (i === 0 ? 0.8 : rhythm[i] % 4 === 0 ? 0.74 : 0.64) + m.human() * 0.08;
    const play = (notes, t) => { chord(rk, 4, tonic - 24, [0, 7, 12], { velocity: 0.6, duration: STEP * 14, when: t, wide: 0.8 }); rk.note({ strip: 1, pitch: tonic - 24, velocity: 0.5, duration: STEP * 3, when: t }); notes.forEach((d, i) => rk.note({ strip: 0, pitch: pitch(d), velocity: lean(i), duration: ring(i), when: t + rhythm[i] * STEP })); };

    // One line per try, the notes at their heights, so the tries read down the page like a score.
    const W = 340, H = 50, x = (i) => 34 + i * 68, y = (d) => H - 9 - d * (H - 18) / 7;
    const lines = Array.from({ length: TRIES }, () => svg("svg", { viewBox: "0 0 " + W + " " + H, class: "motif-row", role: "img" })), board = el("div", { class: "motif-board" }, ...lines);
    const keys = KEYS.map((k, d) => el("button", { type: "button", class: "motif-key rk-figure", "aria-label": d === 7 ? "upper 1" : k, onpointerdown: (e) => { e.preventDefault(); press(d); }, onclick: (e) => { if (byKey(e)) press(d); } }, k));
    stage.append(board, el("div", { class: "motif-keys", role: "group", "aria-label": "notes, low to high" }, ...keys));
    function draw(n, notes, judged, now = -1) {
      const kids = [];
      notes.forEach((d, i) => { if (i && d != null && notes[i - 1] != null) kids.push(svg("path", { d: "M" + x(i - 1) + " " + y(notes[i - 1]) + "L" + x(i) + " " + y(d), class: "ln thin" })); });
      for (let i = 0; i < LEN; i++) kids.push(notes[i] != null ? svg("circle", { cx: x(i), cy: y(notes[i]), r: i === now ? 10 : 7.5, class: !judged ? (known[i] != null ? "spotfill" : "inkfill") : judged[i] === undefined ? "inkfill" : judged[i] ? "spotfill" : "hollow" }) : svg("circle", { cx: x(i), cy: H / 2, r: i === now ? 5 : 1.5, class: "inkfill" }));
      lines[n].replaceChildren(...kids); lines[n].classList.toggle("is-next", n === tried.length && !judged);
      lines[n].setAttribute("aria-label", "try " + (n + 1) + ": " + (notes.some((d) => d != null) ? notes.map((d, i) => (d == null ? "empty" : KEYS[d]) + (judged ? (judged[i] ? " right" : " wrong") : "")).join(", ") : "empty"));
    }
    for (let n = 0; n < TRIES; n++) draw(n, [], null);
    // The notes you have right stay where they are; you fill in the rest.
    const last = () => row.findLastIndex((d, i) => d != null && known[i] == null);
    const buttons = () => m.actions([["try it", go, { off: busy || row.includes(null) }], ["undo", undo, { off: busy || last() < 0 }]]);
    function press(d) {
      if (over) return; rk.noteOff(700); rk.note({ strip: 3, pitch: pitch(d), velocity: 0.75, duration: 0.35, id: 700 });
      const k = keys[d]; k.classList.add("is-lit"); setTimeout(() => k.classList.remove("is-lit"), 130);
      if (busy || !row.includes(null)) return; row[row.indexOf(null)] = d; draw(tried.length, row); buttons();
    }
    function undo() { if (busy || last() < 0) return; row[last()] = null; draw(tried.length, row); buttons(); }
    function listen(t) { busy = true; buttons(); m.say("Listen."); play(want, t); const n = tried.length; rhythm.forEach((s, i) => m.at(t + s * STEP, () => draw(n, row, null, i))); m.at(t + 16 * STEP, () => { busy = false; draw(n, row); m.say(tried.length ? "" : "Now play it."); buttons(); }); }
    function go() {
      if (busy || row.includes(null)) return; busy = true; buttons();
      const mine = row.slice(), n = tried.length, judged = mine.map((d, i) => d === want[i]), right = judged.filter(Boolean).length, t = m.now() + 0.12;
      m.say(""); play(mine, t); mine.forEach((_, i) => m.at(t + rhythm[i] * STEP, () => draw(n, mine, judged.map((v, k) => (k <= i ? v : undefined)), i)));
      m.at(t + 16 * STEP, () => {
        tried.push({ mine, judged }); judged.forEach((v, i) => { if (v) known[i] = want[i]; }); row = known.slice(); draw(n, mine, judged);
        if (right === LEN || tried.length === TRIES) return ended(right);
        m.round(tried.length + 1, TRIES); draw(tried.length, row); listen(m.now() + 0.25);
      });
    }
    // Solved or not, you get the riff back in the track it belongs to.
    function ended(right) {
      over = true; const won = right === LEN; m.say(el("strong", {}, won ? "That's it." : "It went like this."));
      rk.strip(0).sends({ delay: 0.24, reverb: 0.24 }); const triad = [0, 2, 4, 6].map((d) => scale[d]), low = [0, 0, scale[5] - 12, scale[6] - 12];
      clock = m.clock({ bpm: BPM, start: m.now() + 0.3, on: (s, t, bar) => {
        const up = bar < 2 ? 0 : low[(bar >> 1) % 4];
        const i = rhythm.indexOf(s); if (i >= 0) { rk.note({ strip: 0, pitch: pitch(want[i]), velocity: lean(i), duration: ring(i), when: t }); m.at(t, () => { keys.forEach((k, d) => k.classList.toggle("is-lit", d === want[i])); }); }
        if (s % 4 === 0) { rk.note({ strip: 2, pitch: 36, velocity: 0.9, when: t }); pump(rk, 4, t, PAD * 1.4); } if (s % 8 === 4) rk.note({ strip: 2, pitch: 39, velocity: 0.6, when: t }); if (s % 4 === 2) rk.note({ strip: 2, pitch: 46, velocity: 0.5, when: t }); else if (bar) rk.note({ strip: 2, pitch: 70, velocity: s % 2 ? 0.3 : 0.42, when: t });
        if (s === 0) chord(rk, 4, tonic - 24, [0, 7, 12, 19].map((n) => n + up), { velocity: 0.6, duration: STEP * 15.5, when: t, wide: 0.8 }); if (bar && bar % 2 && (s === 3 || s === 10)) chord(rk, 5, tonic, triad, { velocity: 0.55, duration: 0.18, when: t });
        if ([0, 3, 6, 11].includes(s)) rk.note({ strip: 1, pitch: tonic - 24 + up + (s === 11 ? 12 : 0), velocity: s ? 0.66 : 0.8, duration: STEP * 1.5, when: t });
      } });
      m.actions([["finish", () => done(won, LEN - right)]]);
    }
    function done(won, missed) {
      clock.stop(); m.quiet(); const g = svg("svg", { viewBox: "0 0 " + W + " " + H * tried.length, class: "smm-trace", role: "img", "aria-label": tried.map((t, i) => "Try " + (i + 1) + ": " + t.judged.filter(Boolean).length + " right").join(". ") });
      tried.forEach((_, n) => { const s = svg("g", { transform: "translate(0 " + H * n + ")" }); s.append(...[...lines[n].childNodes].map((c) => c.cloneNode())); g.append(s); });
      m.finish({ value: won ? tried.length : TRIES + missed, text: won ? undefined : String(missed), unit: won ? (tried.length === 1 ? "try" : "tries") : missed === 1 ? "note missed" : "notes missed", detail: mode + ": " + want.map((d) => KEYS[d]).join(" "), trace: g, share: tried.map((t) => t.judged.map((v) => (v ? "●" : "○")).join("")).join("\n") });
    }
    m.onkey = (e) => { const d = "12345678".indexOf(e.key); if (d >= 0) press(d); else if (e.key === "Backspace") { e.preventDefault(); undo(); } };
    m.test = { state: () => ({ want, row: row.filter((d) => d != null), known, busy, over, tries: tried.length }), press, go };
    m.round(1, TRIES); listen(m.now() + 0.4);
  },
});
