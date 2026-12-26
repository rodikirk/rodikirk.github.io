// process: eight notes go round. Now and then one moves, and stays moved. The beads show where the notes were; your ears know better.
import { machine, el, svg, pick, mean, fmt, clamp, byKey } from "../shared/machine.js";
import { MARIMBA, VIBES, HARP, BELL, FINGER, SKIN, room, dress } from "../shared/sound.js";

const CHANGES = 8, LIMIT = 6, SCALE = [0, 2, 3, 5, 7, 9, 10], LOW = -3, HIGH = 9;

machine({
  id: "process", load: [MARIMBA, VIBES, HARP, BELL, FINGER, SKIN], strips: 6,
  start(m) {
    const { rk, rnd, stage } = m, tonic = 60 + Math.floor(rnd() * 5), note = (d) => tonic + SCALE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7), bpm = 100;
    let notes; do { let d = 2; notes = Array.from({ length: 8 }, () => { d = clamp(d + pick(rnd, [-3, -2, -1, 1, 2, 3]), LOW + 1, HIGH - 1); return d; }); } while (new Set(notes).size < 5);
    const seen = notes.slice(), history = [seen.slice()], results = []; let n = 0, live = -1, loops = 0, wait = 2, from = 0, over = false;
    // The room of the "in c" sketch, and its players: marimba close and nearly dry, vibes, harp and bell further off. They join as the piece goes on.
    room(rk, bpm, { delay: { feedback: 0.32, tone: 1800, pingpong: 0.3 }, reverb: { size: 1.2, decay: 2.6, damp: 4200, predelay: 0.035, lowcut: 220, level: 1.35 }, room: { size: 1, decay: 0.45 }, tape: { drive: 0.2, wow: 0.05, flutter: 0.02 } });
    dress(rk, 0, MARIMBA, { level: 0.9, pan: -0.16, lp: 4200, sends: { room: 0.22, reverb: 0.11 } }); dress(rk, 1, VIBES, { level: 0.62, pan: 0.34, lp: 4500, sends: { reverb: 0.34, delay: 0.06 } });
    dress(rk, 2, FINGER, { level: 0.55, lp: 2100, lift: 1, sends: { room: 0.2, reverb: 0.06 } }); dress(rk, 3, SKIN, { level: 0.42, sends: { room: 0.2, reverb: 0.08 } });
    dress(rk, 4, HARP, { level: 0.6, pan: -0.42, lp: 5900, sends: { reverb: 0.36, delay: 0.1 } }); dress(rk, 5, BELL, { level: 0.5, pan: 0.5, lp: 5900, sends: { reverb: 0.45, delay: 0.12 } });
    const touch = (s) => 0.56 + (s === 0 ? 0.13 : s % 2 ? 0 : 0.06) + m.human() * 0.07, late = () => m.human() * 0.008;
    const cols = notes.map((_, i) => el("button", { type: "button", class: "process-col", "aria-label": "note " + (i + 1), onpointerdown: () => tap(i), onclick: (e) => { if (byKey(e)) tap(i); } }, el("i", { class: "process-was" }), el("i", { class: "process-bead" })));
    const place = (d) => 1 - (d - LOW) / (HIGH - LOW), draw = () => cols.forEach((c, i) => c.style.setProperty("--at", place(seen[i]))); stage.append(el("div", { class: "process" }, ...cols)); draw();
    // The moves shrink from a leap to a step. A changed note always ends up somewhere it wasn't.
    function change() {
      n++; m.round(n, CHANGES); live = pick(rnd, [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i !== from)); from = live; loops = 0;
      const size = [5, 4, 3, 3, 2, 2, 1, 1][n - 1], way = rnd() < 0.5 ? 1 : -1, to = notes[live] + size * way; notes[live] = to > HIGH || to < LOW ? notes[live] - size * way : to; notes[live] = clamp(notes[live], LOW, HIGH);
    }
    const clock = m.clock({ bpm, steps: 8, per: 2, on: (s, t) => {
      if (over) return;
      if (s === 0) {
        if (live >= 0) { loops++; if (loops > LIMIT) { const i = live; m.at(t, () => { if (live === i) caught(i, false); }); } }
        else if (n < CHANGES && --wait <= 0) { change(); loops = 1; }
      }
      const p = note(notes[s]); const done = results.length; rk.note({ strip: 0, pitch: p, velocity: touch(s) + 0.08, duration: 2.4, when: t + late() });
      if (done >= 1) rk.note({ strip: 1, pitch: p, velocity: touch(s) - 0.06, duration: 1.2, when: t + late() });
      if (done >= 3 && s % 2 === 0) rk.note({ strip: 4, pitch: p + 12, velocity: touch(s) - 0.1, duration: 1.6, when: t + late() });
      if (done >= 5 && s % 4 === 0) rk.note({ strip: 5, pitch: p + 12, velocity: touch(s) - 0.12, duration: 2.2, when: t + late() });
      if (done >= 2) rk.note({ strip: 3, pitch: 70, velocity: (s % 2 ? 0.28 : 0.44) + m.human() * 0.06, when: t });
      if (s === 0 || s === 5) rk.note({ strip: 2, pitch: tonic - 24 + (s ? 7 : 0), velocity: s ? 0.52 : 0.66, duration: 1.1, when: t + late() });
      m.at(t, () => cols.forEach((c, i) => c.classList.toggle("is-now", i === s)));
    } });
    let slips = 0;
    function tap(i) {
      if (over) return; const c = cols[i];
      if (live === i) return caught(i, true);
      slips++; c.classList.remove("is-slip"); void c.offsetWidth; c.classList.add("is-slip"); m.say("Not that one. +1 loop.");
    }
    function caught(i, yours) {
      const took = (yours ? loops : LIMIT + 1) + slips; results.push(took); slips = 0; live = -1; wait = 2 + Math.floor(rnd() * 3);
      cols[i].style.setProperty("--was", place(seen[i])); cols[i].classList.add("has-moved"); const up = notes[i] > seen[i], by = Math.abs(note(notes[i]) - note(seen[i])); seen[i] = notes[i]; history.push(seen.slice()); draw();
      m.say(el("strong", {}, yours ? took + (took === 1 ? " loop." : " loops.") : "Missed it."), " " + (up ? "Up " : "Down ") + by + ".");
      setTimeout(() => cols[i].classList.remove("has-moved"), 2400);
      if (results.length >= CHANGES) { over = true; m.at(m.heard() + 2.4, () => { m.actions([["finish", done]]); }); setTimeout(() => { over = false; live = -2; n = CHANGES; }, 300); }
    }
    function done() {
      clock.stop(); m.quiet();
      // The piece as it went: one row for each state, top to bottom.
      const W = 340, H = 30, lines = svg("g"), beads = svg("g"), g = svg("svg", { viewBox: "0 -6 " + W + " " + (H * history.length + 14), class: "smm-trace", role: "img", "aria-label": "The loop after each change, from first to last" });
      history.forEach((h, r) => h.forEach((d, i) => { const x = 20 + i * 42, y = H * r + H / 2 - (d - 3) * 1.9, moved = r && history[r - 1][i] !== d; beads.append(svg("circle", { cx: x, cy: y, r: moved ? 6 : 3.2, class: moved ? "spotfill" : "inkfill" })); if (i) lines.append(svg("path", { d: "M" + (x - 42) + " " + (H * r + H / 2 - (h[i - 1] - 3) * 1.9) + "L" + x + " " + y, class: "ln thin" })); }));
      g.append(lines, beads);
      const play = () => { rk.cancelNotes(); const t = m.now() + 0.1; history.forEach((h, r) => h.forEach((d, i) => { const at = t + (r * 8 + i) * 0.17; rk.note({ strip: 0, pitch: note(d), velocity: touch(i), duration: 2, when: at }); if (r > 2) rk.note({ strip: 1, pitch: note(d), velocity: touch(i) - 0.1, duration: 1, when: at }); if (r > 5 && i % 2 === 0) rk.note({ strip: 4, pitch: note(d) + 12, velocity: touch(i) - 0.1, duration: 1.4, when: at }); if (!i) rk.note({ strip: 2, pitch: tonic - 24, velocity: 0.6, duration: 1.2, when: at }); })); };
      m.finish({ value: mean(results), trace: g, share: results.map((r) => (r === 1 ? "●" : "○")).join(""), play: ["hear the piece", play] });
    }
    m.onkey = (e) => { const i = +e.key - 1; if (i >= 0 && i < 8) tap(i); };
    m.test = { state: () => ({ n, live, loops, results: results.length, over }), tap };
    m.round(0, CHANGES); m.count.textContent = CHANGES + " changes"; m.say("Learn the loop.");
  },
});
