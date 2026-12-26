// pocket: the same beat twice. Move your kick and snare early or late, and set the swing, until it feels like theirs.
import { machine, bead, doors, el, svg, mean, fmt, clamp } from "../shared/machine.js";
import { DUSTY, FINGER, room, dress, chord } from "../shared/sound.js";

const ROUNDS = 3;
const BEATS = [
  { kit: "boom-bap-kit", keys: [[0, [3, 10, 14, 19]], [10, [5, 12, 15, 20]]], bpm: 88, k: [0, 7, 10], s: [4, 12], h: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15], b: [[0, 0], [7, 0], [10, 3]] },
  { kit: "fd-kit", keys: [[0, [4, 11, 14, 18]], [8, [2, 9, 14, 17]]], bpm: 94, k: [0, 2, 10], s: [4, 12], h: [0, 1, 2, 4, 6, 7, 8, 10, 12, 13, 14], b: [[0, 0], [2, 0], [10, -2]] },
  { kit: "boom-bap-kit", keys: [[0, [3, 7, 10, 17]], [10, [1, 8, 12, 15]]], bpm: 82, k: [0, 5, 10], s: [4, 12], h: [0, 2, 4, 5, 6, 8, 9, 10, 12, 14, 15], b: [[0, 0], [5, 7], [10, 5]] },
  { kit: "fd-kit", keys: [[0, [3, 10, 14, 17]], [8, [5, 8, 15, 19]]], bpm: 90, k: [0, 8, 11], s: [4, 12], h: [0, 2, 3, 4, 6, 7, 8, 10, 12, 14, 15], b: [[0, 0], [8, 0], [11, 3]] },
];

machine({
  id: "pocket", load: ["boom-bap-kit", "fd-kit", FINGER, DUSTY], strips: 4,
  start(m) {
    const { rk, rnd, stage } = m, results = [], report = [];
    const order = [0, 1, 2, 3].sort(() => rnd() - 0.5); let round = 0, beat, theirs, yours, clock, printed;
    room(rk, 88, { delay: { feedback: 0.3, tone: 1600 }, reverb: { size: 0.8, decay: 1.4, damp: 3800 }, room: { size: 0.55, decay: 0.4 }, tape: { wow: 0.05, flutter: 0.03 } });
    dress(rk, 2, FINGER, { level: 0.7, lp: 1700, drive: 0.25, lift: 1, sends: { room: 0.06 } });
    // The keys come off a worn record, a long way behind the drums. They sit dead on the grid, so they are one more thing to feel the kick against.
    dress(rk, 3, DUSTY, { level: 0.66, pan: -0.12, lp: 3400, chorus: 1, drive: 0.25, sends: { room: 0.1, reverb: 0.16, delay: 0.1 }, fx: { lofi: { mix: 0.9, rate: 17000, bits: 9, smooth: 0.6, hiss: 0.14, dust: 0.16 } } });
    const which = doors("which beat you hear", [["theirs", "theirs"], ["yours", "yours"]], (v) => listen(v));
    const listen = (v) => { rk.strip(0).mute(v !== "theirs"); rk.strip(1).mute(v !== "yours"); };
    const holder = el("div", { class: "pocket" }); stage.append(which.el, holder);
    let beads, tags;
    const early = (v) => v === 0 ? "on the grid" : Math.abs(v) + " ms " + (v < 0 ? "early" : "late");
    const ms16 = () => 15000 / beat.bpm;                                                           // one sixteenth, in ms
    function lane(name, key, o) {
      const tag = el("span", { class: "rk-figure" }, o.say(o.value)); tags[key] = tag;
      beads[key] = bead({ label: name, ...o, on: (v) => { yours[key] = v; tag.textContent = o.say(v); if (which.value !== "yours") which.set("yours"); } });
      return el("div", { class: "smm-line" }, el("span", { class: "rk-control" }, name), tag, beads[key].el);
    }
    function next() {
      round++; m.round(round, ROUNDS); printed = false; beat = BEATS[order[round - 1]];
      const size = [[28, 42], [16, 26], [9, 15]][round - 1], far = () => Math.round((rnd() < 0.5 ? -1 : 1) * (size[0] + rnd() * (size[1] - size[0])));
      theirs = { k: far(), s: far(), sw: [62, 58, 55][round - 1] + Math.floor(rnd() * 5) }; if (Math.abs(theirs.k - theirs.s) < size[0]) theirs.k = -theirs.k;
      yours = { k: 0, s: 0, sw: 50 }; beads = {}; tags = {};
      holder.replaceChildren(
        lane("kick", "k", { min: -50, max: 50, step: 1, value: 0, marks: [0], say: early }),
        lane("snare", "s", { min: -50, max: 50, step: 1, value: 0, marks: [0], say: early }),
        lane("swing", "sw", { min: 50, max: 70, step: 0.5, value: 50, marks: [50, 66.7], say: (v) => v + "%" }));
      const own = beat.kit === "fd-kit" ? { level: 1, grit: [30000, 12], drive: 0.3 } : { level: 0.85, grit: [26040, 12], drive: 0.32 };
      for (const i of [0, 1]) dress(rk, i, beat.kit, { ...own, lift: 0.5, sends: { room: 0.14, reverb: 0.03 }, fx: { glue: { mix: 0.6, threshold: -18, ratio: 4, attack: 0.008, release: 0.14, makeup: 3, drive: 0.3 } } }); rk.master.tempo(beat.bpm); which.lock(false); which.set("theirs");
      if (clock) clock.stop(); rk.cancelNotes();
      clock = m.clock({ bpm: beat.bpm, on: (s, t) => {
        const hit = (strip, set, pitch, vel, ms) => rk.note({ strip, pitch, velocity: vel, when: t + ms / 1000 });
        const kit = beat.kit === "fd-kit" ? { h: 42, h2: 44 } : { h: 42, h2: 42 };
        for (const [strip, set] of [[0, theirs], [1, yours]]) {
          const late = s % 2 ? (set.sw / 100 - 0.5) * 2 * ms16() : 0;
          if (beat.k.includes(s)) hit(strip, set, 36, 0.8, set.k); if (beat.s.includes(s)) hit(strip, set, 38, 0.8, set.s);
          if (beat.h.includes(s)) hit(strip, set, s % 4 ? kit.h2 : kit.h, [0.86, 0.5, 0.7, 0.55][s % 4], late);
        }
        for (const [at, up] of beat.b) if (at === s) rk.note({ strip: 2, pitch: 33 + up, velocity: at ? 0.62 : 0.76, duration: 60 / beat.bpm * 0.7, when: t });
        for (const [at, ups] of beat.keys) if (at === s) chord(rk, 3, 57, ups, { velocity: at ? 0.5 : 0.6, duration: 60 / beat.bpm * (at ? 1.3 : 2.2), when: t, roll: 0.004 });
      } });
      m.say(round === 1 ? "The hats are the grid." : "");
      m.actions([["print it", print]]);
    }
    function print() {
      if (printed) return; printed = true;
      const swing = (v) => (v / 100 - 0.5) * 2 * ms16(), off = { k: Math.abs(yours.k - theirs.k), s: Math.abs(yours.s - theirs.s), sw: Math.abs(swing(yours.sw) - swing(theirs.sw)) };
      for (const k of ["k", "s", "sw"]) { beads[k].lock(); beads[k].truth(theirs[k]); }
      tags.k.textContent = "theirs: " + early(theirs.k); tags.s.textContent = "theirs: " + early(theirs.s); tags.sw.textContent = "theirs: " + theirs.sw + "%";
      const score = mean(Object.values(off)); results.push(score); report.push({ theirs, yours: { ...yours }, off });
      m.say(el("strong", {}, fmt(score) + " ms off"));
      m.actions([[round < ROUNDS ? "next beat" : "finish", () => (round < ROUNDS ? next() : done())]]);
    }
    function done() {
      clock.stop(); m.quiet();
      const W = 340, H = 30, g = svg("svg", { viewBox: "0 0 " + W + " " + (H * 6 + 20), class: "smm-trace", role: "img", "aria-label": "Your kick and snare against theirs in each beat" }); let y = 14;
      report.forEach((r, i) => { for (const [k, name] of [["k", "kick"], ["s", "snare"]]) { const x = (v) => 60 + (v + 50) / 100 * (W - 60);
        const tx = svg("text", { x: 0, y: y + 4, class: "tx" }); tx.textContent = name; g.append(tx, svg("path", { d: "M60 " + y + "H" + W, class: "ln thin" }), svg("path", { d: "M" + x(0) + " " + (y - 5) + "v10", class: "ln thin" }), svg("path", { d: "M" + x(r.theirs[k]) + " " + (y - 11) + "v22", class: "ln" }), svg("circle", { cx: x(clamp(r.yours[k], -50, 50)), cy: y, r: 6, class: "spotfill" })); y += H; } y += 6; });
      m.finish({ value: mean(results), trace: g });
    }
    m.onkey = (e) => { if (e.key === " " && !/BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); which.flip(); } };
    m.test = { state: () => ({ round, theirs, yours, printed }), solve() { for (const k of ["k", "s", "sw"]) beads[k].set(theirs[k]); } };
    next();
  },
});
