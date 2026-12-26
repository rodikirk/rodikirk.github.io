// stab: bar one is their chord, bar two is yours. Move your notes until the two bars are the same.
import { machine, bead, el, pick, svg, fmt } from "../shared/machine.js";
import { CLUB, KEYS, ORGAN, room, dress, chord as strike } from "../shared/sound.js";

const CHORDS = [
  [{ name: "minor", up: [3, 7] }, { name: "major", up: [4, 7] }, { name: "sus4", up: [5, 7] }, { name: "sus2", up: [2, 7] }, { name: "minor, first inversion", up: [4, 9] }],
  [{ name: "minor 7", up: [3, 7, 10] }, { name: "major 7", up: [4, 7, 11] }, { name: "7sus4", up: [5, 7, 10] }, { name: "minor add 9", up: [3, 7, 14] }, { name: "dominant 7", up: [4, 7, 10] }],
  [{ name: "minor 9", up: [3, 7, 10, 14] }, { name: "major 9", up: [4, 7, 11, 14] }, { name: "stacked fourths", up: [5, 10, 15, 19] }, { name: "minor 11", up: [3, 10, 14, 17] }, { name: "9sus4", up: [5, 10, 14, 17] }],
];
// The three chord sounds of a house record: the electric piano, the short organ, the saws. Theirs and yours are dressed alike, and nearly dry, so one bar's chord is gone before the next one's.
const SOUNDS = [["g-keys", { level: 1.05, chorus: 1, drive: 0.2, sends: { reverb: 0.1, room: 0.12 } }], ["g-organ", { level: 0.95, chorus: 1, drive: 0.25, sends: { reverb: 0.1, room: 0.14 } }], ["saw-stab", { level: 0.9, chorus: 1, drive: 0.4, sends: { reverb: 0.1, room: 0.1 }, fx: { glue: { mix: 0.7, makeup: 3, attack: 0.006 } } }]], RHYTHM = [[0, 3, 6, 10], [0, 3, 8, 11], [2, 6, 9, 14]], TOP = 20;

machine({
  id: "stab", load: [KEYS, ORGAN, "saw-stab", CLUB, "fm-bass"], strips: 5,
  start(m) {
    const { rk, rnd, stage } = m, results = [], report = []; let round = 0, chord, root, notes, beads, clock, printed, moves = null, beatAt = 0;
    room(rk, 122, { delay: { feedback: 0.42, tone: 2600, pingpong: 0.7 }, reverb: { size: 1, decay: 1.6, damp: 5000 }, tape: { wow: 0.02 } });
    dress(rk, 0, CLUB, { level: 0.7, drive: 0.18, lift: 0.4, sends: { room: 0.06 }, fx: { glue: { mix: 0.5, threshold: -16, ratio: 3, attack: 0.012, release: 0.12, makeup: 2, drive: 0.2 } } }); dress(rk, 1, "fm-bass", { level: 0.36, lp: 1800, drive: 0.15, lift: 1 });
    const turn = el("p", { class: "rk-readout__value stab-turn", "aria-hidden": "true" }), box = el("div", { class: "stab" }); stage.append(turn, box);
    function next() {
      round++; m.round(round, 3); printed = false; moves = null; chord = pick(rnd, CHORDS[round - 1]); root = 48 + Math.floor(rnd() * 7);
      const sound = SOUNDS[round - 1], hits = pick(rnd, RHYTHM); for (const i of [2, 3]) dress(rk, i, ...sound);
      const k = chord.up.length; do notes = chord.up.map((_, i) => Math.round((i + 1) * (k > 3 ? 4 : 5) + (rnd() * 3 - 1))); while (notes.every((v, i) => v === chord.up[i]));
      beads = notes.map((v, i) => bead({ label: "note " + (i + 2), vertical: true, min: 1, max: TOP, step: 1, value: v, say: (s) => s + " semitones above the bottom note", on: (s) => { notes[i] = s; rk.note({ strip: 4, pitch: root + s, velocity: 0.6, duration: 0.25 }); } }));
      dress(rk, 4, ...SOUNDS[0]).gain(0.6);
      const ground = bead({ label: "bottom note, given", vertical: true, min: 0, max: TOP, step: 1, value: 0 }); ground.lock(); ground.el.tabIndex = -1;
      box.replaceChildren(ground.el, ...beads.map((b) => b.el));
      if (clock) clock.stop(); rk.cancelNotes();
      clock = m.clock({ bpm: 122, steps: 32, on: (s, t) => {
        const q = s % 16, second = s >= 16;
        if (q % 4 === 0) rk.note({ strip: 0, pitch: 36, velocity: 0.85, when: t }); if (q === 4 || q === 12) rk.note({ strip: 0, pitch: 39, velocity: 0.55, when: t }); if (q % 4 === 2) rk.note({ strip: 0, pitch: 46, velocity: 0.5, when: t }); else rk.note({ strip: 0, pitch: 42, velocity: q % 2 ? 0.2 : 0.3, when: t }); if (printed) rk.note({ strip: 0, pitch: 70, velocity: q % 2 ? 0.3 : 0.44, when: t });
        const shift = moves ? moves[(Math.floor(s / 8)) % 4] : 0;
        if (q % 4 === 2 || (printed && q === 15)) rk.note({ strip: 1, pitch: root - 12 + shift, velocity: q === 10 ? 0.62 : 0.76, duration: 0.12, when: t });
        if (hits.includes(q)) strike(rk, second && !printed ? 3 : 2, root + shift, [0, ...(second && !printed ? notes.slice().sort((a, b) => a - b) : chord.up)], { velocity: q === hits[0] ? 0.76 : 0.66, duration: round === 1 ? 0.24 : 0.13, when: t, roll: 0.002, wide: 0.6 });
        if (hits.includes(q) && (second || printed)) m.at(t, () => { box.classList.add("is-hit"); setTimeout(() => box.classList.remove("is-hit"), 110); });   // the beads are yours: they move when your chord sounds
        if (q === 0) m.at(t, () => { turn.textContent = printed ? chord.name : second ? "yours" : "theirs"; });
      } });
      m.say(""); m.actions([["check it", print]]);
    }
    function print() {
      if (printed) return; printed = true; rk.strip(2).sends({ delay: 0.32, reverb: 0.26 }); moves = pick(rnd, [[0, 3, 5, -2], [0, -2, 3, 5], [0, 5, 3, -4]]);
      const mine = notes.slice().sort((a, b) => a - b), off = mine.reduce((a, v, i) => a + Math.abs(v - chord.up[i]), 0); results.push(off); report.push({ chord, mine });
      const rank = notes.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); rank.forEach(([, i], k) => { beads[i].lock(); beads[i].truth(chord.up[k]); });
      m.say(el("strong", {}, off === 0 ? "Got it." : off + " out.")); m.actions([[round < 3 ? "next chord" : "finish", () => (round < 3 ? next() : done())]]);
    }
    function done() {
      clock.stop(); m.quiet(); const W = 340, H = 130, g = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "smm-trace", role: "img", "aria-label": "Your notes against theirs for each chord" }), y = (v) => 104 - v * 4.7;
      report.forEach((r, c) => { const x0 = c * 116; [0, ...r.chord.up].forEach((v) => g.append(svg("path", { d: "M" + x0 + " " + y(v) + "h96", class: "ln" }))); [0, ...r.mine].forEach((v, i) => g.append(svg("circle", { cx: x0 + 14 + i * 17, cy: y(v), r: 5.5, class: i ? "spotfill" : "inkfill" }))); const t = svg("text", { x: x0, y: 126, class: "tx" }); t.textContent = r.chord.name.split(",")[0]; g.append(t); });
      const total = results.reduce((a, b) => a + b, 0); m.finish({ value: total, unit: total === 1 ? "semitone out" : "semitones out", trace: g, share: results.map((r) => (r === 0 ? "●" : "○")).join("") });
    }
    m.test = { state: () => ({ round, printed, want: chord.up, notes }), solve() { beads.forEach((b, i) => b.set(chord.up[i])); } };
    next();
  },
});
