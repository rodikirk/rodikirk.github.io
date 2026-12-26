// ribbon: you hear a slide between notes. Find the last note again on a ribbon with no frets, and lift to land it.
import { machine, el, svg, mean, fmt, clamp, pick } from "../shared/machine.js";
import { SHRUTI, own, room, dress } from "../shared/sound.js";

const PHRASES = 6, SPAN = 24, LOW = 55;
const NAMES = ["the same note", "minor second", "major second", "minor third", "major third", "fourth", "tritone", "fifth", "minor sixth", "major sixth", "minor seventh", "major seventh", "octave"];
// After the ondes Martenot: a round wave with a little reed in it and a breath at the front. No vibrato and no drift, so the pitch is exactly the finger.
const VOICE = own("ribbon", "lead", { type: "synth", gain: -12, voices: 3, synth: { saw: 0.16, sine: 1, tri: 0.5, noise: 0.012, filter: "svf", cut: 1500, res: 0.16, fenv: 0.7, fa: 0.09, fd: 0.5, fs: 0.5, fr: 0.2, key: 0.7, velCut: 0, drift: 0, a: 0.045, d: 0.3, s: 0.88, r: 0.22, vel: 0.4, level: 0.5 } });

machine({
  id: "ribbon", load: [VOICE, SHRUTI], strips: 3, colour: false,
  start(m) {
    const { rk, rnd, stage } = m, results = [], scale = pick(rnd, [[0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 9, 10]]), tonic = 57 + Math.floor(rnd() * 5);
    // A long plate and a faint echo behind the voice, and a drone from a box of reeds under it. The machine sits a little left, you a little right.
    room(rk, 72, { delay: { feedback: 0.4, tone: 1700, pingpong: 0.8 }, reverb: { size: 1.4, decay: 3.4, damp: 4200, predelay: 0.035 }, tape: { drive: 0.2 } });
    const SPACE = { drive: 0.14, sends: { reverb: 0.42, delay: 0.1 } }; dress(rk, 0, VOICE, { ...SPACE, level: 1.35, pan: -0.16 }); dress(rk, 1, VOICE, { ...SPACE, level: 1.35, pan: 0.16 });
    dress(rk, 2, SHRUTI, { level: 0.8, lp: 1500, chorus: 1, sends: { reverb: 0.4 } });
    [-24, -17, -12, -5].forEach((n, i) => rk.note({ strip: 2, pitch: tonic + n, velocity: 0.5, id: 900 + i, pan: [0, -0.4, 0.15, 0.4][i], when: m.now() + 0.1 + i * 0.35 }));
    const notes = []; for (let p = LOW + 2; p <= LOW + SPAN - 2; p++) if (scale.includes(((p - tonic) % 12 + 12) % 12)) notes.push(p);
    let n = 0, phrase = [], held = null, open = false, w = 0, h = 0, shown = [], showing = null;

    const string = svg("path", { class: "ln" }), first = svg("circle", { r: 9, class: "hollow" }), finger = svg("circle", { r: 11, class: "spotfill" }), truth = svg("path", { class: "ln strong" });
    const board = svg("svg", { class: "ribbon-board", role: "application", tabindex: "0", "aria-label": "The ribbon. Low on the left, high on the right. With the keyboard: arrows slide, Enter lands." }, string, truth, first, finger);
    stage.append(board);
    const size = () => { const r = board.getBoundingClientRect(); w = r.width; h = r.height; board.setAttribute("viewBox", "0 0 " + w + " " + h); draw(); };
    const x = (p) => 12 + (p - LOW) / SPAN * (w - 24), pitch = (px) => clamp(LOW + (px - 12) / (w - 24) * SPAN, LOW, LOW + SPAN);
    let bend = 0;
    function draw() {
      const y = h / 2, fx = held ? x(held.p) : 0, fy = held ? clamp(held.y, 14, h - 14) : y;
      string.setAttribute("d", held ? "M0 " + y + "L" + fx + " " + fy + "L" + w + " " + y : "M0 " + y + "H" + w);
      first.setAttribute("transform", "translate(" + (phrase.length ? x(phrase[0]) : -50) + " " + y + ")");
      const show = held || showing; finger.setAttribute("transform", "translate(" + (show ? x(show.p) : -50) + " " + (held ? fy : y) + ")");
      truth.setAttribute("d", shown.length ? "M" + x(shown[0]) + " " + (y - 34) + "v68" : "M-9 0");
    }
    new ResizeObserver(size).observe(board);

    const SING = 77, MINE = 78;
    function sing() {
      const t = m.now() + 0.15, len = 0.75; rk.noteOff(SING); open = false; let at = t;
      rk.note({ strip: 0, pitch: phrase[0], velocity: 0.8, id: SING, when: t });
      phrase.slice(1).forEach((p) => { at += len; rk.noteSet(SING, "pitch", p, 0.16, at); });
      rk.noteOff(SING, at + 1.05); m.at(at + 1.1, () => { open = true; });
    }
    function next() {
      n++; m.round(n, PHRASES); shown = []; showing = null; held = null;
      const reach = [5, 7, 9, 12, 12, 15][n - 1], least = [2, 3, 3, 5, 3, 5][n - 1], start = pick(rnd, notes.filter((p) => p > LOW + 4 && p < LOW + SPAN - 4));
      const end = pick(rnd, notes.filter((p) => Math.abs(p - start) >= least && Math.abs(p - start) <= reach));
      phrase = n > 4 ? [start, pick(rnd, notes.filter((p) => p !== end && p !== start && Math.abs(p - end) >= 3)), end] : [start, end];
      draw(); m.say(n === 1 ? "The bead is the first note." : n === 5 ? "Three notes now. Find the last." : ""); m.actions([["hear it again", sing]]); setTimeout(sing, 250);
    }
    const spot = (e) => { const r = board.getBoundingClientRect(); return { p: pitch(e.clientX - r.left), y: e.clientY - r.top }; };
    function press(at) { if (shown.length) return; open = true; rk.noteOff(SING); held = { ...at, since: performance.now() }; showing = null; rk.note({ strip: 1, pitch: at.p, velocity: 0.8, id: MINE }); draw(); }
    function slide(at) { if (!held) return; held.p = at.p; held.y = at.y; rk.noteSet(MINE, "pitch", at.p, 0.015); draw(); }
    function lift() {
      if (!held) return; rk.noteOff(MINE); const p = held.p, quick = performance.now() - held.since < 250; held = null; if (quick) { draw(); m.say("Hold and slide."); return; }
      const want = phrase[phrase.length - 1], cents = (p - want) * 100; results.push(cents); shown = [want]; showing = { p }; draw();
      const d = want - phrase[0]; m.say(el("strong", {}, Math.abs(cents) < 1 ? "Dead on." : fmt(Math.abs(cents)) + " cents " + (cents > 0 ? "sharp." : "flat.")), " " + (NAMES[Math.abs(d)] || "over an octave") + (d ? (d > 0 ? " up" : " down") : ""));
      rk.note({ strip: 0, pitch: want, velocity: 0.7, duration: 0.9, when: m.now() + 0.25 });
      m.actions([[n < PHRASES ? "next" : "finish", n < PHRASES ? next : done]]);
    }
    board.addEventListener("pointerdown", (e) => { e.preventDefault(); board.setPointerCapture(e.pointerId); press(spot(e)); });
    board.addEventListener("pointermove", (e) => { if (held) slide(spot(e)); });
    board.addEventListener("pointerup", lift); board.addEventListener("pointercancel", lift);
    m.onkey = (e) => {
      if (e.target !== board) return; const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (way) { e.preventDefault(); if (!held) press({ p: phrase[0], y: h / 2 }); slide({ p: clamp(held.p + way * (e.shiftKey ? 1 : 0.1), LOW, LOW + SPAN), y: h / 2 }); held.since = 0; }
      if (e.key === "Enter" && held) { e.preventDefault(); lift(); }
    };
    function done() {
      m.quiet(); const W = 340, H = 28, g = svg("svg", { viewBox: "0 0 " + W + " " + H * PHRASES, class: "smm-trace", role: "img", "aria-label": "How far off each note was: " + results.map((r) => fmt(r) + " cents").join(", ") });
      results.forEach((r, i) => { const y = H * i + 15, b = svg("text", { x: W, y: y + 4, "text-anchor": "end", class: "tx" }); b.textContent = (r > 0 ? "+" : "") + fmt(r); g.append(b, svg("path", { d: "M0 " + y + "H280", class: "ln thin" }), svg("path", { d: "M140 " + (y - 9) + "v18", class: "ln" }), svg("circle", { cx: 140 + clamp(r / 200, -1, 1) * 132, cy: y, r: 6, class: "spotfill" })); });
      m.finish({ value: mean(results.map((r) => Math.min(1200, Math.abs(r)))), trace: g });
    }
    m.test = { state: () => ({ n, phrase, shown: shown.length }), land(p) { press({ p: phrase[0], y: 40 }); held.since = 0; slide({ p, y: 40 }); lift(); } };
    size(); next();
  },
});
