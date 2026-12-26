// drop: the track cuts to nothing. Hold the count through the silence and bring it back on the one.
// Your tap is the one: the track restarts from it, and that restart is the build-up to the next cut.
import { machine, el, svg, mean, fmt, clamp, pick } from "../shared/machine.js";
import { CLUB, HISS, GLASS, acid, PLAIN, ACCENT, room, dress, pump, chord } from "../shared/sound.js";

const GAPS = [1, 2, 4, 4, 8], BUILD = 4;

machine({
  id: "drop", load: [CLUB, "moog-bass", "saw-stab", GLASS, HISS, acid("line", 0.1, 0.7)], strips: 6,
  start(m) {
    const { rk, rnd, stage } = m, results = [], bpm = 122 + Math.floor(rnd() * 9), beat = 60 / bpm, bar = beat * 4;
    const root = 29 + Math.floor(rnd() * 7), line = pick(rnd, [[2, 3, 6, 10, 11, 14], [2, 6, 7, 10, 14, 15], [3, 6, 10, 13, 14]]), stabs = pick(rnd, [[0, 3, 6, 11], [3, 6, 14], [0, 6, 9, 14]]), move = pick(rnd, [[0, 0, 3, -2], [0, 0, -4, -2], [0, 5, 3, 0]]);
    const LEVEL = [0.9, 0.48, 0.72, 0.6, 0.34, 0.5], riff = Array.from({ length: 16 }, (_, i) => (m.human() < 0.72 || i % 4 === 0) && { up: pick(m.human, [0, 0, 0, 12, 3, 10, -2]), hard: m.human() < 0.3, slide: m.human() < 0.22 });
    room(rk, bpm, { delay: { feedback: 0.42, tone: 2600, pingpong: 0.7 }, reverb: { size: 1.2, decay: 2.4, damp: 5200 } });
    dress(rk, 0, CLUB, { level: LEVEL[0], drive: 0.22, lift: 0.4, sends: { room: 0.06 }, fx: { glue: { mix: 0.6, threshold: -16, ratio: 3, attack: 0.012, release: 0.1, makeup: 3, drive: 0.25 } } });
    dress(rk, 1, "moog-bass", { level: LEVEL[1], drive: 0.25, lift: 1 }); dress(rk, 2, "saw-stab", { level: LEVEL[2], chorus: 1, drive: 0.3, sends: { delay: 0.3, reverb: 0.2 } });
    dress(rk, 3, GLASS, { level: LEVEL[3], chorus: 1, sends: { reverb: 0.4 } }); dress(rk, 4, HISS, { level: LEVEL[4], sends: { reverb: 0.25 } }); dress(rk, 5, "g-line", { level: LEVEL[5], drive: 0.3, pan: 0.08, sends: { delay: 0.2, reverb: 0.06 } });
    const ALL = [0, 1, 2, 3, 4, 5], LOWS = [1, 2, 3];
    const big = el("p", { class: "rk-poster drop-big" }), note = el("p", { class: "rk-lead drop-note" }), pad = el("button", { type: "button", class: "drop-pad", "aria-label": "bring it back" }, big, note); stage.append(pad);
    let round = -1, clock, due = 0, open = false, giveUp = null;

    // Everything from one bar line to the cut. The build into the cut opens a filter and rolls the snare.
    function play(from, off) {
      if (clock) clock.stop(); round++; m.round(Math.min(round + 1, GAPS.length), GAPS.length);
      const landed = off != null, last = round >= GAPS.length, bars = last ? 4 : BUILD, gap = GAPS[round]; open = false;
      if (round > 0) { rk.note({ strip: 0, pitch: 49, velocity: 0.85, when: from }); rk.note({ strip: 0, pitch: 45, velocity: 0.9, when: from, tune: -12 }); }
      clock = m.clock({ bpm, start: from, on: (s, t, b) => {
        if (b >= bars) { clock.stop(); return; }
        const up = move[b % 4], end = !last && b === bars - 1, tail = end && s >= 12, rise = last ? 0.8 : (b * 16 + s) / (bars * 16);
        if (s % 4 === 0 && !tail) { rk.note({ strip: 0, pitch: 36, velocity: 0.95, when: t }); pump(rk, 3, t, LEVEL[3]); pump(rk, 2, t, LEVEL[2], 0.45, 0.1); }
        if (s % 8 === 4) rk.note({ strip: 0, pitch: 39, velocity: 0.68, when: t });
        if (s % 4 === 2) rk.note({ strip: 0, pitch: 46, velocity: 0.55, when: t }); else rk.note({ strip: 0, pitch: 42, velocity: s % 2 ? 0.24 : 0.36, when: t });
        if (last || (b < 2 && round > 0)) { if (s % 2 === 0) rk.note({ strip: 0, pitch: 51, velocity: s % 4 ? 0.42 : 0.3, when: t }); }
        // The acid line starts shut and opens all the way to the cut.
        rk.setInstrument("g-line", "cut", 230 * Math.pow(9, rise), t); rk.setInstrument("g-line", "env", 0.35 + 0.4 * rise, t);
        const n = riff[s]; if (n && (last || b >= (round > 0 ? 0 : 2))) rk.note({ strip: 5, pitch: root + 12 + up + n.up, velocity: n.hard ? ACCENT : PLAIN, duration: beat / 4 * (n.slide ? 1.25 : 0.58), when: t });
        if (line.includes(s)) rk.note({ strip: 1, pitch: root + up, velocity: s % 4 === 2 ? 0.9 : 0.72, duration: beat * 0.2, when: t });
        if (stabs.includes(s) && (last || b % 2 === 0)) chord(rk, 2, root + 24 + up, [0, 3, 7, 10], { velocity: s ? 0.55 : 0.68, duration: 0.1, when: t, wide: 0.7 });
        if (s === 0) chord(rk, 3, root + 24 + up, [0, 7, 15, 22], { velocity: 0.55, duration: bar * 0.95, when: t, wide: 0.8 });
        // Two bars of air rising behind it, and a roll that runs up into nothing.
        if (!last && b === bars - 2 && s === 0) rk.note({ strip: 4, pitch: 60, velocity: 0.9, duration: bar * 2, when: t });
        if (!last && b >= bars - 2) { const k = (b - bars + 2) * 16 + s; rk.strip(4).filter("bp", 500 * Math.pow(18, k / 32), 0.35, t).gain(LEVEL[4] * (0.1 + 0.9 * (k / 32) ** 2), t); }
        if (!last && b === bars - 1 && s >= 8) rk.note({ strip: 0, pitch: 38, velocity: 0.3 + (s - 8) * 0.07, when: t }); if (tail) rk.note({ strip: 0, pitch: 38, velocity: 0.7, when: t + beat / 8 });
        if (s === 0 && !last && (b || !landed)) m.at(t, () => { big.textContent = bars - b; note.textContent = "then " + gap + " empty"; });
      } });
      const cut = from + bars * bar;
      // The first bar back belongs to where you landed. Then the count starts again.
      if (landed || last) m.at(from, () => { big.textContent = landed ? fmt(Math.abs(off * 1000)) : ""; note.textContent = landed ? "ms " + (off < 0 ? "early" : "late") : ""; });
      if (last) { m.at(cut + 1.2, done); return; }
      due = cut + gap * bar;
      for (const i of LOWS) rk.strip(i).filter("hp", 30, 0.1, from).filter("hp", 420, 0.1, cut - bar);
      for (const i of ALL) { rk.strip(i).gain(LEVEL[i], from - 0.005); rk.strip(i).glide(0.004, cut - 0.002).gain(0, cut); }
      rk.master.delay({ level: 1 }, from).reverb({ level: 1 }, from).room({ level: 1 }, from).delay({ level: 0 }, cut).reverb({ level: 0 }, cut).room({ level: 0 }, cut);   // the gap is really empty: no echo to count by
      m.at(cut, () => { open = true; big.textContent = ""; note.textContent = gap === GAPS[0] ? "tap on the one" : ""; pad.classList.add("is-empty"); m.say(""); });
      const mine = round; giveUp = () => { if (open && round === mine) land(bar, null); };
      m.at(due + bar, () => giveUp());
    }
    function land(off, e) {
      if (!open) return; open = false; results.push(off * 1000); pad.classList.remove("is-empty");
      const at = m.now() + 0.012; for (const i of LOWS) rk.strip(i).filter("hp", 30, 0.1, at);
      play(at, e ? off : null);
      const beats = Math.abs(off) / beat;
      m.say(!e ? "Missed it." : beats > 0.6 ? fmt(Math.round(beats)) + (Math.round(beats) === 1 ? " beat" : " beats") + (off < 0 ? " early" : " late") : "");
    }
    const tap = (e) => { if (!open) return; land(m.tapTime(e) - due, e); };
    for (const part of [pad, stage.nextSibling]) part.addEventListener("pointerdown", (e) => { e.preventDefault(); tap(e); });   // the foot counts too: a thumb rests there
    m.onkey = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tap(e); } };
    function done() {
      m.quiet(); rk.master.reverb({ level: 1 }).delay({ level: 1 }).room({ level: 1 });
      const W = 340, H = 34, g = svg("svg", { viewBox: "0 0 " + W + " " + H * GAPS.length, class: "smm-trace", role: "img", "aria-label": "Each drop against the one: " + results.map((x) => fmt(x) + " ms").join(", ") }), x = (v) => 170 + clamp(v / 250, -1, 1) * 96;
      results.forEach((r, i) => { const y = H * i + H / 2, a = svg("text", { x: 0, y: y + 4, class: "tx" }), b = svg("text", { x: W, y: y + 4, "text-anchor": "end", class: "tx" }); a.textContent = GAPS[i] + (GAPS[i] === 1 ? " bar" : " bars"); b.textContent = (r > 0 ? "+" : "") + fmt(r);
        g.append(a, b, svg("path", { d: "M70 " + y + "H270", class: "ln thin" }), svg("path", { d: "M170 " + (y - 10) + "v20", class: "ln" }), svg("circle", { cx: x(r), cy: y, r: 6, class: "spotfill" })); });
      m.finish({ value: mean(results.map(Math.abs)), trace: g, share: results.map((r) => (Math.abs(r) <= 20 ? "●" : "○")).join("") });
    }
    m.test = { state: () => ({ round, due, open, bar }), tapAt: (t) => m.at(t, (then) => land(then - due, {})), results };
    play(m.now() + 0.25);
  },
});
