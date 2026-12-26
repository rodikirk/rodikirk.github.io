// splice: a tune on tape, cut up and shuffled, some of it turned backwards. Put it back together. Every roll of the tape counts.
import { machine, el, svg, pick, shuffled, byKey } from "../shared/machine.js";
import { FELT, own, room, dress } from "../shared/sound.js";

const TAPES = [{ pieces: 5, turned: 0 }, { pieces: 6, turned: 2 }], MOST = 8, RATE = 48000;

// A singable line: mostly steps, a leap or two, home at the end. Notes run into each other, so every cut falls inside a note.
function tune(rnd) {
  const scale = pick(rnd, [[0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]]), tonic = 58 + Math.floor(rnd() * 6), deg = (d) => tonic + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const lens = pick(rnd, [[2, 1, 1, 2, 3, 1, 2, 4], [3, 1, 2, 2, 1, 1, 2, 4], [1, 1, 2, 3, 1, 2, 2, 4], [2, 2, 1, 1, 2, 3, 1, 4]]); let d = pick(rnd, [0, 2, 4]), at = 0; const out = [];
  lens.forEach((l, i) => { out.push({ at, len: l, pitch: deg(i === lens.length - 1 ? 0 : d) }); at += l; let s = rnd() < 0.7 ? pick(rnd, [-1, 1]) : pick(rnd, [-3, 3, 4, -2]); if (d + s > 8 || d + s < -2) s = -s; d += s; });
  return { notes: out, beats: at, tonic };
}
const HORN = own("horn", "lead", { type: "synth", gain: -8, voices: 6, synth: { saw: 1, tri: 0.3, pulse: 0.25, uni: 2, det: 4, spread: 0.3, filter: "ladder", cut: 620, res: 0.12, fenv: 2.5, fa: 0.05, fd: 0.45, fs: 0.5, fr: 0.2, key: 0.8, velCut: 1.2, drive: 0.25, a: 0.03, d: 0.3, s: 0.8, r: 0.14, lfoPitch: 9, lfoRate: 5, lfoDelay: 0.3, drift: 0.4, vel: 0.6, level: 0.5 } });
const HUM = own("hum", "pad", { type: "synth", gain: -10, voices: 4, synth: { saw: 0.25, sine: 1, tri: 0.6, filter: "ladder", cut: 420, res: 0.1, key: 0.3, a: 0.3, d: 0.2, s: 1, r: 0.3, drift: 0.3, lfoAmp: 0.12, lfoRate: 0.4, vel: 0.3, level: 0.5 } });
machine({
  id: "splice", load: [], strips: 3,
  async start(m) {
    const { rk, rnd, stage } = m, results = [];
    room(rk, 111, { delay: { sync: 1, feedback: 0.5, tone: 1500, pingpong: 0.5 }, reverb: { size: 1.3, decay: 2.8, damp: 3600 }, tape: { wow: 0.1, flutter: 0.06 } }); let tapeNo = 0, tape, order, chosen = null, rolls = 0, busy = false, joined = false, length = 0;
    const strip = el("div", { class: "splice-tape", role: "list", "aria-label": "The tape" }), head = el("i", { class: "splice-head" }); stage.append(el("div", { class: "splice-deck" }, strip, head));
    async function next() {
      rk.cancelNotes(); m.onframe = null; const spec = TAPES[tapeNo++]; m.round(tapeNo, TAPES.length); rolls = 0; joined = false; chosen = null; m.actions([["roll the tape", () => {}, { off: true }]]); m.say("");
      const song = tune(rnd), sec = 0.27; length = song.beats * sec;
      const sound = await m.render(length + 0.1, [HORN, FELT, HUM], (off) => {
        // What is on the tape: a horn, a felt piano an octave under it that dies away from every note, and a low hum. Its room is on the tape too, so a join has to carry the echo as well as the note.
        off.master.reverb({ size: 1.1, decay: 1.5, damp: 4200, lowcut: 250, predelay: 0.02 }).tape({ drive: 0.35 });
        off.strip(0).use("g-horn").gain(0.62).sends({ reverb: 0.3, room: 0.16 }).drive(0.2); off.strip(1).use("g-felt").gain(0.9).filter("lp", 3200).sends({ reverb: 0.24, room: 0.2 }); off.strip(2).use("g-hum").gain(0.2).sends({ reverb: 0.2 });
        for (const n of song.notes) { off.note({ strip: 0, pitch: n.pitch, velocity: 0.72 + 0.05 * n.len, when: 0.01 + n.at * sec, duration: n.len * sec * 0.98 }); off.note({ strip: 1, pitch: n.pitch - 12, velocity: 0.6, when: 0.01 + n.at * sec, duration: n.len * sec }); }
        for (const u of [-24, -17]) off.note({ strip: 2, pitch: song.tonic + u, velocity: 0.6, when: 0, duration: length });
      });
      // Cut inside notes, never between them: a join is right when the note carries on through it.
      const inside = shuffled(rnd, song.notes.slice(0, -1).map((n) => n)).slice(0, spec.pieces - 1).sort((a, b) => a.at - b.at).map((n) => (n.at + n.len * (0.4 + rnd() * 0.25)) * sec);
      const cuts = [0, ...inside, length].map((s) => Math.round(s * RATE)), stamp = "tape" + Date.now(), turned = new Set(shuffled(rnd, cuts.slice(1).map((_, i) => i)).slice(0, spec.turned));
      tape = [];
      for (let i = 0; i < spec.pieces; i++) {
        const cut = sound.left.slice(cuts[i], cuts[i + 1]); for (let k = 0; k < 120; k++) { cut[k] *= k / 120; cut[cut.length - 1 - k] *= k / 120; }
        await rk.loadSample(stamp + i, { channels: [cut], sampleRate: RATE }); await rk.loadSample(stamp + i + "r", { channels: [cut.slice().reverse()], sampleRate: RATE });
        tape.push({ i, sec: cut.length / RATE, back: turned.has(i) });
      }
      const id = "tape" + tapeNo;
      await rk.loadInstrument({ format: "rk-sound-1", id, name: "Tape", type: "kit", gain: 2, voices: 4, sampler: { level: 1, vel: 0 }, pads: tape.flatMap((p) => [{ note: 40 + p.i, sample: stamp + p.i, choke: 1 }, { note: 60 + p.i, sample: stamp + p.i + "r", choke: 1 }]) });
      dress(rk, 0, id, { level: 0.66, lp: 9000, drive: 0.24, sends: { reverb: 0.24, room: 0.14 }, fx: { lofi: { mix: 0.5, rate: 24000, bits: 10, smooth: 0.6, hiss: 0.2, dust: 0.05 } } });
      do order = shuffled(rnd, tape); while (order.every((p, k) => p.i === k) || order[0].i === 0);
      m.say("You hear this once."); strip.replaceChildren(el("div", { class: "splice-whole" }));
      const t = m.now() + 0.4; run(t, length); let at = t; for (const p of tape) { rk.note({ strip: 0, pitch: 40 + p.i, when: at }); at += p.sec; }
      m.at(at + 0.3, () => { lay(); buttons(); m.say(spec.turned ? "Two are backwards." : "Tap to hear, drag to move."); });
    }
    const buttons = () => m.actions([["roll the tape", roll], ...(TAPES[tapeNo - 1].turned ? [["turn round", turn, { off: !chosen }]] : [])]);
    function run(from, sec) { m.onframe = (now) => { const p = (now - from) / sec; head.style.setProperty("--at", Math.min(1, Math.max(0, p))); head.classList.toggle("is-on", p > 0 && p < 1); }; }
    function lay(keep) {
      strip.replaceChildren(...order.map((p, k) => {
        const b = el("button", { type: "button", role: "listitem", class: "splice-piece" + (p === chosen ? " is-chosen" : ""), "data-i": p.i, "aria-label": "piece " + (k + 1) + ", " + p.sec.toFixed(1) + " seconds" + (p.turnedByYou ? ", turned round" : "") }); b.style.flexGrow = p.sec; if (p.turnedByYou) b.append(el("span", { class: "rk-label" }, "←")); grab(b, p); return b;
      })); if (keep) strip.querySelector('[data-i="' + keep.i + '"]')?.focus({ preventScroll: true });
    }
    const hear = (p, when) => rk.note({ strip: 0, pitch: (p.back ? 60 : 40) + p.i, when });
    function choose(p, sound = true) { chosen = p; for (const b of strip.children) b.classList.toggle("is-chosen", +b.dataset.i === p.i); if (sound) hear(p); buttons(); }
    function turn() { if (!chosen || busy || joined) return; chosen.back = !chosen.back; chosen.turnedByYou = !chosen.turnedByYou; hear(chosen); lay(chosen); }
    function move(p, to) { const k = order.indexOf(p); if (to < 0 || to >= order.length || to === k) return false; order.splice(k, 1); order.splice(to, 0, p); return true; }
    function grab(b, p) {
      b.addEventListener("pointerdown", (e) => {
        if (busy || joined) return; e.preventDefault(); let from = e.clientX, moved = false; choose(p); b.classList.add("is-held");
        const go = (ev) => {
          const dx = ev.clientX - from; if (Math.abs(dx) > 6) moved = true; b.style.transform = "translateX(" + dx + "px)";
          const k = order.indexOf(p), box = strip.children, left = box[k - 1], right = box[k + 1];
          const shift = (other, before) => { const was = b.offsetLeft; move(p, before ? k - 1 : k + 1); if (before) strip.insertBefore(b, other); else strip.insertBefore(other, b); from += b.offsetLeft - was; b.style.transform = "translateX(" + (ev.clientX - from) + "px)"; };
          if (dx < 0 && left && -dx > left.offsetWidth / 2) shift(left, true); else if (dx > 0 && right && dx > right.offsetWidth / 2) shift(right, false);
        };
        const up = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); b.style.transform = ""; b.classList.remove("is-held"); if (moved) lay(p); };
        addEventListener("pointermove", go); addEventListener("pointerup", up); addEventListener("pointercancel", up);
      });
      b.addEventListener("click", (e) => { if (byKey(e) && !busy && !joined) choose(p); });
      b.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && !busy && !joined) { e.preventDefault(); if (move(p, order.indexOf(p) + d)) { chosen = p; lay(p); } } });
    }
    const right = () => order.every((p, k) => p.i === k && !p.back);
    function roll() {
      if (busy || joined) return; busy = true; rolls++; m.actions([["roll the tape", () => {}, { off: true }]]); m.say(""); rk.strip(0).allNotesOff();
      const t = m.now() + 0.15; let at = t; run(t, order.reduce((a, p) => a + p.sec, 0)); for (const p of order) { hear(p, at); at += p.sec; }
      m.at(at + 0.15, () => { busy = false; if (right()) { joined = true; again(); ended(true); } else if (rolls >= MOST) { joined = true; ended(false); } else { m.say("Not yet. " + (MOST - rolls) + (MOST - rolls === 1 ? " roll left." : " rolls left.")); buttons(); } });
    }
    // Joined: it plays once more, and this time the echo is let in.
    function again() { rk.strip(0).sends({ delay: 0.4, reverb: 0.36 }); const t = m.now() + 0.35; let at = t; run(t, length); for (const p of order) { hear(p, at); at += p.sec; } }
    function ended(won) {
      results.push(won ? rolls : MOST + 1); strip.classList.toggle("is-joined", won);
      if (!won) { order = tape.slice(); for (const p of order) { p.back = false; p.turnedByYou = false; } chosen = null; lay(); const t = m.now() + 0.4; let at = t; run(t, length); for (const p of order) { hear(p, at); at += p.sec; } }
      m.say(el("strong", {}, won ? "Joined." : "It went like this."));
      m.actions([[tapeNo < TAPES.length ? "next tape" : "finish", () => { strip.classList.remove("is-joined"); if (tapeNo < TAPES.length) next(); else done(); }]]);
    }
    function done() { m.quiet(); const total = results.reduce((a, b) => a + b, 0); m.finish({ value: total, unit: "rolls" }); }
    m.onkey = (e) => { if (e.key.toLowerCase() === "r") turn(); };
    m.test = { state: () => ({ tapeNo, rolls, busy, joined, order: order && order.map((p) => p.i + (p.back ? "r" : "")) }), solve() { order = tape.slice(); for (const p of order) p.back = false; lay(); }, roll };
    next();
  },
});
