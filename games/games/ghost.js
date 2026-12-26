// ghost: a ghost note fades up inside the beat. Tap the step it's on as soon as you know. Each one you find stays in the groove.
import { machine, el, steps, svg, shuffled, mean, clamp, db, fmt, byKey } from "../shared/machine.js";
import { DUSTY, FINGER, room, dress, chord } from "../shared/sound.js";

const GHOSTS = 5, START = -42, RISE = 2, TOP = -8, WRONG = 4;

machine({
  id: "ghost", load: ["fd-kit", FINGER, DUSTY], strips: 5, colour: false,
  start(m) {
    const { rk, rnd, stage } = m, bpm = 90 + Math.floor(rnd() * 14), kick = [[0, 10], [0, 2, 10], [0, 7, 10], [0, 10, 11]][Math.floor(rnd() * 4)], snare = [4, 12], open = rnd() < 0.5 ? 14 : -1;
    const spots = shuffled(rnd, [1, 2, 3, 5, 6, 7, 8, 9, 11, 13, 14, 15].filter((s) => !kick.includes(s) && s !== open)).slice(0, GHOSTS), found = [], results = [];
    let whole = false, n = 0, level = START, on = false, since = -1, root = 33;
    // A small dry drum room. The ghost's strip has the same room and nothing that would change its level, so the dB on the screen are true.
    room(rk, bpm, { delay: { feedback: 0.3, tone: 1800 }, reverb: { size: 0.8, decay: 1.3, damp: 4000 }, room: { size: 0.5, decay: 0.32 }, tape: { drive: 0.12 } });
    const SKINS = { drive: 0.12, lift: 0.4, sends: { room: 0.13 } }; dress(rk, 0, "fd-kit", SKINS); dress(rk, 1, "fd-kit", { ...SKINS, level: 0 }); dress(rk, 2, "fd-kit", { ...SKINS, level: db(-11) });
    dress(rk, 3, FINGER, { level: 0.68, lp: 1600, drive: 0.15, lift: 1, sends: { room: 0.06 } }); dress(rk, 4, DUSTY, { level: 0.65, pan: -0.15, lp: 3600, chorus: 1, drive: 0.2, sends: { room: 0.12, reverb: 0.18, delay: 0.1 } });
    const keys = [[3, 7, 10, 14], [5, 8, 12, 15], [2, 5, 10, 12], [3, 7, 10, 17]];
    const num = el("span", { class: "rk-readout__value" }), rise = el("rk-string", { quiet: true, value: 0, label: "how loud the ghost note is" });
    const cells = [], grid = steps(16, (i) => { const b = el("button", { type: "button", class: "smm-step", "aria-label": "step " + (i + 1), onpointerdown: () => guess(i), onclick: (e) => { if (byKey(e)) guess(i); } }); cells.push(b); return b; }); grid.classList.add("ghost-steps");
    stage.append(el("div", { class: "rk-readout" }, el("span", { class: "rk-readout__label rk-label" }, "ghost note"), el("span", {}, num, el("span", { class: "rk-readout__unit smm-asis" }, "dB"))), rise, grid);
    const show = () => { num.textContent = fmt(level); rise.setAttribute("value", (level - START) / (TOP - START)); };
    function next() { n++; m.round(n, GHOSTS); level = START; on = true; since = -1; for (const c of cells) c.classList.remove("is-wrong"); show(); m.say(n === 1 ? "It's already in there." : "Next one."); }
    const clock = m.clock({ bpm, on: (s, t, bar) => {
      if (s === 0 && on) { if (since < 0) since = bar; else level = Math.min(TOP, level + RISE); rk.strip(1).gain(db(level), t); m.at(t, show); if (level >= TOP && bar - since > (TOP - START) / RISE + 3) m.at(t, () => miss()); }
      const at = t + (s % 2 ? 0.08 * 15 / bpm : 0);
      if (kick.includes(s)) rk.note({ strip: 0, pitch: 36, velocity: 0.9, when: at });
      if (snare.includes(s)) rk.note({ strip: 0, pitch: 38, velocity: 0.8, when: at });
      if (s === open) rk.note({ strip: 0, pitch: 46, velocity: 0.6, when: at }); else if (s % 2 === 0) rk.note({ strip: 0, pitch: s % 4 ? 44 : 42, velocity: s % 4 ? 0.55 : 0.75, when: at });
      if (on && spots[n - 1] === s) rk.note({ strip: 1, pitch: 37, velocity: 1, when: at });
      if (found.includes(s)) rk.note({ strip: 2, pitch: 37, velocity: 1, when: at });
      if (kick.includes(s)) rk.note({ strip: 3, pitch: root + (s === 0 ? 0 : 3), velocity: s ? 0.55 : 0.7, duration: s ? 0.25 : 0.4, when: at });
      // Nothing covers the ghosts while you listen. When all five are in, the band comes in on top.
      if (whole && s === 0) chord(rk, 4, root + 24, keys[bar % 4], { velocity: 0.6, duration: 60 / bpm * 3, when: at, roll: 0.006 });
      m.at(at, () => cells.forEach((c, i) => c.classList.toggle("is-now", i === s)));
    } });
    function guess(i) {
      if (!on || found.includes(i) || cells[i].classList.contains("is-wrong")) return;
      if (i === spots[n - 1]) { results.push(level); m.say(el("strong", {}, "Found.")); settle(); }
      else { cells[i].classList.add("is-wrong"); level = Math.min(TOP, level + WRONG); rk.strip(1).gain(db(level)); show(); m.say("No. +" + WRONG + " dB."); }
    }
    function miss() { if (!on) return; results.push(0); m.say("Missed it."); settle(); }
    async function settle() { on = false; const s = spots[n - 1]; found.push(s); cells[s].classList.add("is-found"); await m.wait(60 / bpm * 6); if (n < GHOSTS) next(); else { whole = true; m.say("All five."); m.actions([["finish", done]]); } }
    function done() {
      clock.stop(); m.quiet(); const W = 340, H = 28, g = svg("svg", { viewBox: "0 0 " + W + " " + H * GHOSTS, class: "smm-trace", role: "img", "aria-label": "Each ghost note was found at " + results.map((r) => fmt(r) + " dB").join(", ") });
      results.forEach((r, i) => { const y = H * i + 16, x = 64 + clamp((r - START) / (0 - START), 0, 1) * 210, a = svg("text", { x: 0, y: y + 4, class: "tx" }), b = svg("text", { x: W, y: y + 4, "text-anchor": "end", class: "tx" }); a.textContent = "step " + (spots[i] + 1); b.textContent = r === 0 ? "missed" : fmt(r) + " dB"; g.append(a, b, svg("path", { d: "M64 " + y + "H274", class: "ln thin" }), svg("circle", { cx: x, cy: y, r: 6, class: "spotfill" })); });
      m.finish({ value: mean(results), trace: g, detail: "Lower is better.", share: results.map((r) => (r <= -30 ? "●" : "○")).join("") });
    }
    m.test = { state: () => ({ n, level, on, spot: spots[n - 1] }), guess };
    next();
  },
});
