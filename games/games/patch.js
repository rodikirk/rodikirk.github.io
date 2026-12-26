// patch: their sound, and yours with the controls somewhere else. Match it by ear.
import { machine, bead, doors, el, svg, mean, fmt, pick } from "../shared/machine.js";
import { CLUB, GLASS, room, dress, pump, chord } from "../shared/sound.js";

const hz = (v) => (v >= 1000 ? (v / 1000).toFixed(1) + " kHz" : Math.round(v) + " Hz"), sec = (v) => (v < 1 ? Math.round(v * 1000) + " ms" : v.toFixed(1) + " s"), pc = (v) => Math.round(v * 100) + "%";
const BASS = { type: "synth", gain: -9, voices: 1, synth: { saw: 1, pulse: 0.3, uni: 2, det: 5, spread: 0, sub: 0.5, filter: "ladder", cut: 500, res: 0.34, fenv: 0.7, fd: 0.18, fs: 0.12, key: 0.25, velCut: 0.4, drive: 0.55, comp: 0.35, mono: true, glide: 0.03, drift: 0.1, a: 0.002, d: 0.4, s: 0.7, r: 0.07, vel: 0.5, level: 0.5 }, wear: { level: 0.7, drive: 0.25, lift: 1, sends: { room: 0.05 } } };
const PLUCK = { type: "synth", gain: -10, voices: 8, wear: { level: 0.9, chorus: 1, drive: 0.2, sends: { delay: 0.24, reverb: 0.2 } }, synth: { saw: 1, pulse: 0.5, uni: 2, det: 9, spread: 0.7, filter: "ladder", cut: 260, res: 0.35, fenv: 4, fd: 0.2, fs: 0, key: 0.4, velCut: 0, drift: 0.1, a: 0.002, d: 0.7, s: 0.2, r: 0.2, vel: 0.5, level: 0.5 } };
const ACID = { type: "acid", gain: -2, voices: 1, wear: { level: 0.55, drive: 0.32, lift: 1, sends: { delay: 0.16, reverb: 0.06, room: 0.05 } }, acid: { wave: 0, cut: 480, res: 0.85, env: 0.55, decay: 0.35, accent: 0.8, drive: 0.3, wow: 0.1, bass: 70 } };
const ROUNDS = [
  { name: "", body: BASS, bpm: 112, notes: [[0, 0], [3, 0], [6, 12], [8, 0], [11, 3], [14, 10]], base: 33, len: 0.8, controls: [["cutoff", "cut", 150, 5000, 1, hz]] },
  { name: "", body: PLUCK, bpm: 118, notes: [[0, 0], [2, 7], [4, 12], [6, 3], [8, 10], [10, 7], [12, 15], [14, 12]], base: 48, len: 0.9, controls: [["cutoff", "cut", 120, 2500, 1, hz], ["decay", "fd", 0.04, 1, 1, sec]] },
  { name: "", body: ACID, bpm: 128, notes: [[0, 0], [2, 0], [3, 12], [4, 0], [6, 3, 1], [7, 0], [8, 0], [10, 12, 1], [11, 10], [12, 0], [14, -2], [15, 0, 1]], base: 36, len: 0.55, controls: [["cutoff", "cut", 200, 2400, 1, hz], ["resonance", "res", 0.2, 1.1, 0, pc], ["envelope", "env", 0, 1, 0, pc], ["decay", "decay", 0.06, 1.2, 1, sec]] },
];

machine({
  id: "patch", load: [CLUB, GLASS], strips: 4,
  async start(m) {
    const { rk, rnd, stage } = m, results = [], marks = [], report = []; let round = 0, spec, theirs, yours, beads, tags, clock, printed; const PAD = 0.3; room(rk, 118, { delay: { feedback: 0.36, tone: 2400 }, reverb: { size: 1, decay: 1.7 } });
    dress(rk, 2, CLUB, { level: 0.6, drive: 0.18, lift: 0.4, sends: { room: 0.07 } }); dress(rk, 3, GLASS, { level: PAD, chorus: 1, sends: { reverb: 0.4 } });
    const which = doors("which sound you hear", [["theirs", "theirs"], ["yours", "yours"]], (v) => { rk.strip(0).mute(v !== "theirs"); rk.strip(1).mute(v !== "yours"); }), box = el("div", { class: "patch" }); stage.append(which.el, box);
    const real = (c, t) => (c[4] ? c[2] * Math.pow(c[3] / c[2], t) : c[2] + (c[3] - c[2]) * t);                     // how far along the string -> the control's own value
    async function next() {
      round++; m.round(round, ROUNDS.length); printed = false; spec = ROUNDS[round - 1]; const drop = pick(rnd, [0, 0, -2, 3]);
      theirs = spec.controls.map(() => 0.12 + rnd() * 0.76); yours = theirs.map((v) => (v > 0.5 ? Math.max(0, v - 0.32 - rnd() * 0.18) : Math.min(1, v + 0.32 + rnd() * 0.18)));
      if (clock) clock.stop(); rk.cancelNotes();
      const kind = spec.body.type, ids = ["patch-a" + round, "patch-b" + round];
      await Promise.all(ids.map((id, k) => { const body = JSON.parse(JSON.stringify(spec.body)); spec.controls.forEach((c, i) => { body[kind][c[1]] = real(c, (k ? yours : theirs)[i]); }); delete body.wear; return rk.loadInstrument({ format: "rk-sound-1", id, name: id, category: "bass", ...body }); }));
      ids.forEach((id, k) => dress(rk, k, id, spec.body.wear)); rk.master.tempo(spec.bpm); const deep = spec.base + drop + (spec.base < 40 ? 24 : 0); tags = [];
      beads = spec.controls.map((c, i) => bead({ label: c[0], min: 0, max: 1, step: 0.002, key: 0.01, value: yours[i], say: (t) => c[5](real(c, t)), on: (t) => { yours[i] = t; rk.setInstrument(ids[1], c[1], real(c, t)); if (which.value !== "yours") which.set("yours"); } }));
      box.replaceChildren(...spec.controls.map((c, i) => el("div", { class: "smm-line" }, el("span", { class: "rk-control" }, c[0]), tags[i] = el("span", { class: "rk-figure" }), beads[i].el)));
      which.set("theirs");
      clock = m.clock({ bpm: spec.bpm, on: (s, t) => {
        if (s % 4 === 0) { rk.note({ strip: 2, pitch: 36, velocity: 0.85, when: t }); pump(rk, 3, t, PAD); } if (s % 8 === 4) rk.note({ strip: 2, pitch: 39, velocity: 0.45, when: t }); rk.note({ strip: 2, pitch: s % 4 === 2 ? 46 : 42, velocity: s % 4 === 2 ? 0.42 : s % 2 ? 0.2 : 0.3, when: t });
        if (s === 0) chord(rk, 3, deep, [0, 7, 15], { velocity: 0.5, duration: 60 / spec.bpm * 3.9, when: t, wide: 0.8 });
        for (const [at, up, hard] of spec.notes) if (at === s) for (const strip of [0, 1]) rk.note({ strip, pitch: spec.base + drop + up, velocity: hard ? 1 : at % 4 === 0 ? 0.74 : 0.64, duration: 15 / spec.bpm * (hard && spec.body === ACID ? 1.25 : spec.len), when: t });
      } });
      m.say(spec.name); m.actions([["check it", print]]);
    }
    function print() {
      if (printed) return; printed = true; const off = theirs.map((v, i) => Math.abs(v - yours[i]) * 100), score = mean(off); results.push(score); spec.controls.forEach((c, i) => report.push([c[0], theirs[i], yours[i], i === 0 && round > 1])); marks.push(off.map((v) => (v <= 10 ? "●" : "○")).join(""));
      spec.controls.forEach((c, i) => { beads[i].lock(); beads[i].truth(theirs[i]); tags[i].textContent = "theirs " + c[5](real(c, theirs[i])) + ", yours " + c[5](real(c, yours[i])); });
      m.say(el("strong", {}, fmt(score) + "% off")); m.actions([[round < ROUNDS.length ? "next sound" : "finish", () => (round < ROUNDS.length ? next() : done())]]);
    }
    function done() {
      clock.stop(); m.quiet();
      // Every control you matched: a line where theirs was, a bead where you put yours.
      const W = 340, H = 28, GAP = 18, g = svg("svg", { class: "smm-trace", role: "img", "aria-label": report.map(([n, a, b]) => n + " " + fmt(Math.abs(a - b) * 100) + "% off").join(", ") }), x = (v) => 92 + v * 240; let y = -H / 2;
      for (const [name, a, b, first] of report) { y += H + (first ? GAP : 0); const t = svg("text", { x: 0, y: y + 4, class: "tx" }); t.textContent = name; g.append(t, svg("path", { d: "M84 " + y + "H" + W, class: "ln thin" }), svg("path", { d: "M" + x(a) + " " + (y - 10) + "v20", class: "ln" }), svg("circle", { cx: x(b), cy: y, r: 6, class: "spotfill" })); }
      g.setAttribute("viewBox", "0 0 " + W + " " + (y + H / 2)); m.finish({ value: mean(results), trace: g, share: marks.join("\n") });
    }
    m.onkey = (e) => { if (e.key === " " && !/BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); which.flip(); } };
    m.test = { state: () => ({ round, printed, theirs, yours }), solve() { theirs.forEach((v, i) => beads[i].set(v)); } };
    next();
  },
});
