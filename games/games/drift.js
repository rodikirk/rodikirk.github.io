// drift: three oscillators wander against a drone. Keep each one on its pure ratio by listening for the beating.
import { machine, bead, el, svg, clamp, mean, fmt } from "../shared/machine.js";
import { own, room, dress } from "../shared/sound.js";

const VOICES = [{ ratio: 3 / 2, text: "3:2", at: 0 }, { ratio: 5 / 4, text: "5:4", at: 18 }, { ratio: 7 / 4, text: "7:4", at: 36 }], LENGTH = 66, GRACE = 5;
// Big old laboratory oscillators: a saw and a pulse driven into a warm filter, and nothing wandering in them, so all the drift is the game's. No chorus and no tape wobble anywhere: the only beating is yours.
const TONE = { saw: 1, pulse: 0.4, pw: 0.36, filter: "ladder", cut: 2600, res: 0.12, fenv: 0, key: 0, velCut: 0, drive: 0.4, drift: 0, a: 1.1, d: 0.1, s: 1, r: 1.6, vel: 0, level: 0.5 };
const OSC = own("osc", "pad", { type: "synth", gain: -15, voices: 6, synth: TONE }), GROUND = own("ground", "pad", { type: "synth", gain: -14, voices: 6, synth: { ...TONE, sub: 0.5, cut: 1500, a: 1.8 } });

machine({
  id: "drift", load: [OSC, GROUND], strips: 5, colour: false,
  start(m) {
    const { rk, rnd, stage } = m, f0 = 98 * Math.pow(2, Math.floor(rnd() * 5) / 12), midi = (f) => 69 + 12 * Math.log2(f / 440);
    const HALL = { drive: 0.2, sends: { reverb: 0.2 } }; room(rk, 60, { delay: { sync: 2, feedback: 0.5, tone: 1400, pingpong: 1 }, reverb: { size: 1.7, decay: 5, damp: 3400, predelay: 0.04, lowcut: 180 }, tape: { drive: 0.25 } });
    dress(rk, 0, GROUND, { ...HALL, level: 0.8, lift: 0.6 }); [-0.45, 0.45, 0.1].forEach((pan, i) => dress(rk, i + 1, OSC, { ...HALL, pan })); dress(rk, 4, GROUND, { level: 0, lp: 900, sends: { reverb: 0.5 } });
    const start = m.now() + 0.3; rk.note({ strip: 0, pitch: midi(f0), velocity: 0.9, id: 500, when: start }); rk.note({ strip: 0, pitch: midi(f0 * 2), velocity: 0.6, id: 501, when: start, pan: -0.2 });
    const rows = el("div", { class: "drift" }), clockLine = el("rk-string", { quiet: true, value: 0, label: "how much time has gone" }); let over = false, held = -1;
    const vs = VOICES.map((v, i) => {
      const side = rnd() < 0.5 ? -1 : 1, w = [[17 + rnd() * 8, rnd() * 6.28], [29 + rnd() * 9, rnd() * 6.28]];
      const raw = (t) => 11 * Math.sin(t * 6.283 / w[0][0] + w[0][1]) + 16 * Math.sin(t * 6.283 / w[1][0] + w[1][1]), base = side * (24 + rnd() * 14) - raw(v.at);
      const o = { ...v, i, on: false, trail: [], drift: (t) => base + raw(t) };                                   // cents away from pure if you did nothing
      o.bead = bead({ label: "tune the " + v.text + " oscillator", min: -90, max: 90, step: 0.25, key: 1, value: 0, say: (x) => fmt(x) + " cents", grab: (h) => { held = h ? i : -1; focus(); } });
      o.row = el("div", { class: "smm-line drift-row" }, el("span", { class: "rk-readout__value drift-ratio" }, v.text), el("span", { class: "rk-label" }), o.bead.el); o.row.classList.add("is-waiting"); o.bead.lock(); rows.append(o.row); return o;
    });
    stage.append(rows, clockLine);
    // Touch one and the others step back, so you hear it against the drone.
    function focus() { for (const v of vs) rk.strip(v.i + 1).glide(0.08).gain(held < 0 || held === v.i ? 0.62 : 0.14); }
    focus();
    const error = (v, t) => v.drift(t) + v.bead.value, freq = (v, t) => f0 * v.ratio * Math.pow(2, error(v, t) / 1200) * (v.ratio < 1.3 ? 2 : 1);
    let last = 0;
    m.onframe = () => {
      if (over) return; const t = m.now() - start; if (t < 0) return;
      for (const v of vs) {
        if (!v.on && t >= v.at) { v.on = true; v.row.classList.remove("is-waiting"); v.bead.lock(false); rk.note({ strip: v.i + 1, pitch: midi(freq(v, t)), velocity: 0.9, id: 510 + v.i }); m.say(""); }
        if (v.on) rk.noteSet(510 + v.i, "pitch", midi(freq(v, t)), 0.03);
      }
      if (t - last >= 0.25) { last = t; for (const v of vs) if (v.on && t > v.at + GRACE) v.trail.push([t, error(v, t)]); clockLine.setAttribute("value", clamp(t / LENGTH, 0, 1)); }
      if (t >= LENGTH) end();
    };
    const score = (v) => mean(v.trail.map((x) => Math.abs(x[1])));
    async function end() {
      over = true; for (const v of vs) { v.bead.lock(); rk.noteSet(510 + v.i, "pitch", midi(f0 * v.ratio * (v.ratio < 1.3 ? 2 : 1)), 1.2); }
      held = -1; focus(); m.say("In tune.");
      // The chord as it should be: the hall opens, an octave comes in under it and a ninth over it, and it all goes.
      const t = m.now() + 1.2; for (const i of [0, 1, 2, 3]) rk.strip(i).sends({ reverb: 0.55, delay: 0.15 }, t); rk.strip(4).glide(1.8, t).gain(0.7, t); [f0 / 2, f0 * 9 / 4, f0 * 3].forEach((f, i) => rk.note({ strip: 4, pitch: midi(f), velocity: 0.8, id: 520 + i, when: t, pan: [0, -0.5, 0.5][i] }));
      await m.wait(6.2); for (const n of [500, 501, 510, 511, 512, 520, 521, 522]) rk.noteOff(n); await m.wait(1.6); done();
    }
    function done() {
      const W = 340, H = 62, g = svg("svg", { viewBox: "0 0 " + W + " " + H * 3, class: "smm-trace", role: "img", "aria-label": vs.map((v) => v.text + " was " + fmt(score(v)) + " cents out on average").join(", ") });
      vs.forEach((v, i) => { const mid = H * i + H / 2, a = svg("text", { x: 0, y: mid + 4, class: "tx" }), b = svg("text", { x: W, y: mid + 4, "text-anchor": "end", class: "tx" }); a.textContent = v.text; b.textContent = fmt(score(v));
        g.append(a, b, svg("path", { d: "M32 " + mid + "H300", class: "ln thin" }), svg("path", { d: "M" + v.trail.map(([t, e]) => (32 + t / LENGTH * 268).toFixed(1) + " " + (mid - clamp(e / 40, -1, 1) * 26).toFixed(1)).join("L"), class: "ln spot" })); });
      m.finish({ value: mean(vs.map(score)), trace: g });
    }
    m.test = { state: () => ({ t: m.now() - start, on: vs.map((v) => v.on), err: vs.map((v) => error(v, m.now() - start)) }), solve() { const t = m.now() - start; for (const v of vs) if (v.on) v.bead.set(-v.drift(t)); } };
  },
});
