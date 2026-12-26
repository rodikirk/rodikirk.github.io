// dub: you are on the mixing desk. Hold, and whatever is playing goes into the tape echo; at the next bar the band drops out and the echo is all there is.
// Ride it with your finger: low and it dies, high and it feeds on itself until it howls. Count the empty bars, and let go on the one.
// High up, the send opens too, so a snatch of the silent band gets through. That tells you where you are, and heats the tape.
import { machine, el, svg, signal, fmt, clamp, lerp, pick } from "../shared/machine.js";
import { RIDDIM, ORGAN, own, room, dress, chord } from "../shared/sound.js";

const LIVES = 3, BARS = [1, 2, 2, 4, 2, 4, 3, 4], LATER = [4, 8, 2, 4, 8, 3], ECHOES = [1, 0.75, 1, 0.75, 1.5, 0.75, 0.5, 0.75], WINDOW = [0.15, 0.13, 0.12, 0.11, 0.1, 0.09, 0.08];
const DEAD = -34, HOT = -5, HOWL = 1.3;                                                             // dB where the echo is gone and where it is too much; seconds of too much before it howls
const LOW = own("low", "bass", { type: "synth", gain: -6, voices: 1, synth: { saw: 0.12, sine: 1, tri: 0.5, filter: "ladder", cut: 260, res: 0.1, fenv: 0.7, fd: 0.16, fs: 0.2, key: 0.3, drive: 0.5, mono: true, glide: 0.025, drift: 0.1, a: 0.005, d: 0.6, s: 0.75, r: 0.07, vel: 0.4, level: 0.5 } });
const REED = own("reed", "lead", { type: "synth", gain: -13, voices: 3, synth: { saw: 0.5, pulse: 0.8, pw: 0.28, noise: 0.02, filter: "svf", cut: 1900, res: 0.12, fenv: 0.5, fa: 0.05, fd: 0.3, fs: 0.6, key: 0.5, a: 0.03, d: 0.2, s: 0.85, r: 0.08, lfoPitch: 11, lfoRate: 5.4, lfoDelay: 0.22, drift: 0.3, vel: 0.5, level: 0.5 } });
const HORNS = own("horns", "stab", { type: "synth", gain: -13, voices: 8, synth: { saw: 1, uni: 2, det: 9, spread: 0.5, filter: "ladder", cut: 700, res: 0.12, fenv: 1.9, fa: 0.03, fd: 0.2, fs: 0.5, key: 0.6, drive: 0.3, a: 0.018, d: 0.2, s: 0.75, r: 0.07, drift: 0.4, vel: 0.5, level: 0.5 } });
const SIREN = own("siren", "lead", { type: "synth", gain: -14, voices: 1, synth: { saw: 0, pulse: 1, pw: 0.5, filter: "svf", cut: 2400, res: 0.1, a: 0.01, d: 0.1, s: 1, r: 0.1, lfoPitch: 420, lfoRate: 5.5, vel: 0.3, level: 0.4 } });
// [step, semitones, sixteenths long]
const LINES = [[[0, 0, 3], [3, 0, 1], [6, 7, 2], [8, 10, 3], [12, 7, 2], [14, 3, 2]], [[0, 0, 4], [6, 0, 1], [7, 3, 1], [8, 5, 3], [11, 3, 2], [14, -2, 2]], [[0, 12, 2], [3, 10, 2], [6, 7, 2], [8, 0, 5], [14, -2, 2]], [[0, 0, 2], [2, 0, 1], [4, 3, 2], [7, 0, 1], [8, 0, 4], [13, -2, 1], [14, -5, 2]]];
const [DRUMS, BASS, SKANK, TUNE, BRASS, ECHO, ALARM] = [0, 1, 2, 3, 4, 5, 6], LEVEL = [1, 0.68, 0.75, 0.6, 0.5, 0.9, 0.3], INTO = [0.55, 0, 0.8, 0.7, 0.7, 0, 0.5];

machine({
  id: "dub", load: [RIDDIM, LOW, ORGAN, REED, HORNS, SIREN], strips: 7,
  async start(m) {
    const { rk, rnd, human, stage } = m, bpm = 72 + Math.floor(rnd() * 7), beat = 60 / bpm, bar = beat * 4, step = beat / 4, root = 33 + Math.floor(rnd() * 5), line = pick(rnd, LINES), shift = pick(rnd, [[0, -2], [0, 5], [0, 0, 5, -2], [0, -4]]), steppers = rnd() < 0.5;
    const tune = Array.from({ length: 6 }, () => [pick(human, [0, 2, 3, 4, 6, 8, 10, 11, 12]), pick(human, [0, 3, 5, 7, 10, 12]), 1 + Math.floor(human() * 3)]).sort((a, b) => a[0] - b[0]).filter((n, i, a) => !i || n[0] !== a[i - 1][0]);
    const hz = [17 + rnd() * 6, rnd() * 6.28, 7 + rnd() * 3, rnd() * 6.28], kept = [], log = [];
    let phase = "band", round = 0, need = 0, bars = 0, lives = LIVES, layers = 0, y = 0.5, rode = 0, grip = null, heldAt = 0, cutAt = 0, due = 0, clock = null, now = 0, held = -90, hot = 0, trail = null, over = false, feed = -1, turn = -1, lean = 0, t0 = 0;

    /* the desk. Everything it does is also written down against the clock, so the run can be played back. */
    const act = (t, fn, note) => { fn(t); log.push({ t: t - t0, fn, note }); };
    const n = (t, o) => act(t, (when) => rk.note({ ...o, when }), true), stack = (t, strip, base, ups, o) => act(t, (when) => chord(rk, strip, base, ups, { ...o, when }), true);
    const send = (t, open) => { if (open === feed) return; feed = open; act(t, (when) => { for (const i of [DRUMS, SKANK, TUNE, BRASS, ALARM]) rk.strip(i).sendTo(ECHO, INTO[i] * open, when); }); };
    const heads = await (async () => { await rk.reel(0).alloc(4, 2); dressAll(); const h = rk.strip(ECHO).insert("head", undefined, 0); h.setAll({ reel: 0, play: 1, rec: 1, dry: 0, beats: ECHOES[0], feedback: 0.4, cross: 0.35, cutoff: 3800, low: 170, drive: 0.32, wow: 0.14, flutter: 0.08, fade: 0.003 }); return h; })();
    function dressAll() {
      room(rk, bpm, { delay: { level: 0.6, feedback: 0.3 }, reverb: { size: 0.75, decay: 2.1, damp: 3200, predelay: 0.012, lowcut: 320 }, tape: { wow: 0.05, flutter: 0.03 } });
      dress(rk, DRUMS, RIDDIM, { level: LEVEL[0], drive: 0.25, lift: 0.5, sends: { room: 0.08 }, fx: { glue: { mix: 0.5, threshold: -18, ratio: 3, attack: 0.012, release: 0.14, makeup: 2.5, drive: 0.25 } } }); dress(rk, BASS, LOW, { level: LEVEL[1], drive: 0.2, lift: 1 });
      dress(rk, SKANK, ORGAN, { level: LEVEL[2], hp: 330, chorus: 1, drive: 0.35, pan: 0.18, sends: { reverb: 0.14 } }); dress(rk, TUNE, REED, { level: LEVEL[3], pan: -0.2, sends: { reverb: 0.24, delay: 0.1 } });
      dress(rk, BRASS, HORNS, { level: LEVEL[4], pan: 0.1, chorus: 1, sends: { reverb: 0.22 } }); dress(rk, ALARM, SIREN, { level: LEVEL[6], sends: { reverb: 0.2 } });
      rk.strip(ECHO).gain(LEVEL[ECHO]).pan(0).mute(false).filter("off").sends({ reverb: 0.22, room: 0, delay: 0 }); for (const i of [DRUMS, BASS, SKANK, TUNE, BRASS, ALARM]) rk.strip(i).sendTo(ECHO, 0);
    }
    // One bar of the riddim. The more clean drops you make, the more of the band turns up.
    function play(s, t, b) {
      const up = shift[b % shift.length], last = b % 4 === 3;
      if (steppers ? s % 4 === 0 : s % 8 === 4 || (s === 0 && b % 4 === 0)) n(t, { strip: DRUMS, pitch: 36, velocity: s ? 0.78 : 0.92 });
      if (s % 8 === 4) { n(t, { strip: DRUMS, pitch: 37, velocity: 0.8 }); if (layers > 2) n(t, { strip: DRUMS, pitch: 38, velocity: 0.5 }); }
      if (s % 2 === 0 || (s % 4 === 3 && human() < 0.5)) n(t + (s % 2 ? step * 0.16 : 0), { strip: DRUMS, pitch: s === 14 && b % 2 ? 46 : 42, velocity: (s % 4 === 2 ? 0.72 : 0.44) + human() * 0.08 });
      for (const [at, deg, len] of line) if (at === s) n(t, { strip: BASS, pitch: root + deg + up, velocity: s ? 0.7 : 0.88, duration: step * len * 0.86 });
      if (s % 4 === 2) stack(t, SKANK, root + 24 + up, [3, 7, 12], { velocity: 0.72, duration: 0.085, wide: 0.3 });
      if (layers > 1 && s % 4 !== 2 && s % 2 === 1) n(t, { strip: SKANK, pitch: root + 24 + up + (s % 4 === 1 ? 7 : 3), velocity: 0.4, duration: 0.06 });
      if (layers > 0 && b % 2 === 0) for (const [at, deg, len] of tune) if (at === s) n(t + human() * 0.012, { strip: TUNE, pitch: root + 36 + deg, velocity: 0.66, duration: step * len * 1.1 });
      if (layers > 2 && b % 2 === 1 && (s === 6 || s === 8 || s === 11)) stack(t, BRASS, root + 24 + up, [0, 7, 12, 15], { velocity: s === 8 ? 0.75 : 0.6, duration: s === 8 ? 0.26 : 0.1 });
      if ((layers > 3 || b < 0) && last && s >= 12) { n(t, { strip: DRUMS, pitch: s % 2 ? 45 : 48, velocity: 0.55 + (s - 12) * 0.08 }); if (s > 13) n(t + step / 2, { strip: DRUMS, pitch: 45, velocity: 0.55 }); }
    }

    /* the speaker: the disc is how loud the echo is. When it reaches the ring, it howls. */
    const disc = svg("circle", { cx: 150, cy: 150, r: 20, class: "dub-disc" }), ring = svg("circle", { cx: 150, cy: 150, r: 142, class: "ln" }), num = el("span", { class: "rk-poster dub-n" }), knob = svg("circle", { cx: 322, cy: 150, r: 12, class: "spotfill" });
    const left = Array.from({ length: LIVES }, () => el("i", { class: "smm-life" }));
    const board = svg("svg", { viewBox: "0 0 340 300", class: "dub-board", "aria-hidden": "true" }, ring, disc, svg("path", { d: "M322 10V290", class: "ln" }), knob);
    const pad = el("button", { type: "button", class: "dub-pad", "aria-label": "Hold to drop the band out, move up and down to ride the echo, let go on the one. With the keyboard: hold space, and use the up and down arrows." }, el("span", { class: "smm-lives-row" }, num, el("span", { class: "smm-lives" }, ...left)), board); stage.append(pad);
    const show = () => { num.textContent = need + (need === 1 ? " bar" : " bars"); left.forEach((c, i) => c.classList.toggle("is-gone", i >= lives)); m.count.textContent = bars + (bars === 1 ? " bar" : " bars"); };

    function next() { const k = round++; need = k < BARS.length ? BARS[k] : LATER[(k - BARS.length) % LATER.length]; turn = ECHOES[k % ECHOES.length]; lean = (rnd() < 0.5 ? -1 : 1) * (0.05 + 0.17 * Math.min(1, k / 5)); show(); }
    // The band, from this moment, which is now the one. It goes on playing with its faders down while you ride, so there is always something to throw.
    function band(from, hit) {
      if (clock) clock.stop(); phase = "band"; hot = 0; send(from, 0); const beats = turn;
      act(from, (t) => { for (const i of [DRUMS, BASS, SKANK, TUNE, BRASS, ALARM]) rk.strip(i).glide(0.004, t).gain(LEVEL[i], t); heads.set("feedback", 0.35, t); heads.set("res", 0, t); heads.set("beats", beats, t + beat * 2); });
      if (hit) { n(from, { strip: DRUMS, pitch: 49, velocity: 0.8 }); n(from, { strip: DRUMS, pitch: 36, velocity: 0.95 }); }
      clock = m.clock({ bpm, start: from, on: (s, t, b) => {
        if (over) return; if (s === 0 && phase === "throw" && t - heldAt > beat * 0.4) cut(t);
        play(s, t, b); if (phase === "ride" && s === 0 && t > due + bar * 0.9) m.at(t, () => { if (phase === "ride") land(bar, false); });
      } });
    }
    function cut(t) {
      cutAt = t; due = t + need * bar; phase = "cutting"; trail = { need, dots: [], lost: new Set(), ok: false };
      act(t, (when) => { for (const i of [DRUMS, BASS, SKANK, TUNE, BRASS, ALARM]) rk.strip(i).glide(0.004, when).gain(0, when); });
      m.at(t, () => { if (phase === "cutting") { phase = "ride"; pad.classList.add("is-out"); m.say(""); } });
    }
    function press() { if (over || phase !== "band") return; phase = "throw"; heldAt = m.now(); y = 0.5; rode = -1; send(m.now(), 1); pad.classList.add("is-held"); }
    function lift(when) {
      pad.classList.remove("is-held"); if (over) return;
      if (phase === "throw") { phase = "band"; send(m.now(), 0); act(m.now(), (t) => heads.set("feedback", 0.45, t)); return; }          // a dab: it rings out over the band
      if (phase === "cutting") return m.at(cutAt + 0.03, () => { if (phase === "ride") land(when - due, true); });
      if (phase === "ride") land(when - due, true);
    }
    const forget = () => { const c = m.now() - t0; rk.cancelNotes(); for (let i = log.length - 1; i >= 0 && log[i].t > c - 0.5; i--) if (log[i].note && log[i].t > c) log.splice(i, 1); };
    function land(off, mine) {
      const near = WINDOW[Math.min(kept.length, WINDOW.length - 1)], ok = mine && Math.abs(off) <= near, whole = Math.round(off / bar); pad.classList.remove("is-out"); forget(); trail.ok = ok; kept.push(trail);
      const alive = ok ? need - trail.lost.size : 0; if (ok) { bars += alive; if (alive === need) layers = Math.min(4, layers + 1); } else { lives--; layers = Math.max(0, layers - 1); }
      const at = m.now() + 0.012;
      if (ok) m.say(signal(off * 1000, 40), alive < need ? " The echo died." : ""); else m.say(!mine ? "Missed the one." : whole ? Math.abs(whole) + (Math.abs(whole) === 1 ? " bar " : " bars ") + (off < 0 ? "early." : "late.") : signal(off * 1000, 40));
      if (lives <= 0) return ended(at); next(); band(at, ok); if (ok && layers > 1) n(at, { strip: ALARM, pitch: root + 48, velocity: 0.7, duration: beat * 0.9 });
    }
    function howl() {
      forget(); clock.stop(); lives--; layers = Math.max(0, layers - 1); trail.ok = false; kept.push(trail); phase = "wait"; pad.classList.remove("is-out"); m.say(el("strong", {}, "It howled.")); send(m.now(), 0);
      act(m.now(), (t) => { rk.deck("master").stop(0.5, t); heads.set("feedback", 0, t + 0.5); heads.set("res", 0, t + 0.5); rk.deck("master").start(0.05, t + 1.5); }); show();
      if (lives <= 0) return ended(m.now()); round--; m.at(m.heard() + 1.7, () => { if (phase === "wait") { next(); band(m.now() + 0.05, true); } });
    }
    function ended(at) { over = true; clock.stop(); show(); act(at, (t) => heads.set("feedback", 0.6, t)); for (const i of [DRUMS]) n(at, { strip: i, pitch: 49, velocity: 0.7 }); m.wait(2.6).then(done); }

    // The hand: how far up is how much goes round again. Every throw comes in hot or cold, and the tape wanders, so a still finger loses it.
    const wander = (t) => (0.4 + Math.min(1, round / 6) * 0.6) * (0.08 * Math.sin(t * 6.283 / hz[0] + hz[1]) + 0.06 * Math.sin(t * 6.283 / hz[2] + hz[3]));
    const round_ = (y, t) => clamp(y < 0.5 ? lerp(0.15, 0.8, y / 0.5) : lerp(0.8, 1.2, (y - 0.5) / 0.5), 0, 1.2) + wander(t) + lean;
    rk.onmeter = (q) => { now = 20 * Math.log10(Math.max(1e-6, q.strips[ECHO])); beatOf = 20 * Math.log10(Math.max(1e-6, q.strips[DRUMS])); };
    let was = 0, beatOf = -90;
    m.onframe = (t) => {
      const dt = clamp(t - was, 0, 0.1); was = t; held = Math.max(now, held - dt * 16 / Math.max(0.5, turn)); const loud = pad.classList.contains("is-held") ? clamp((now - DEAD) / (HOT - DEAD), 0, 1.02) : clamp((beatOf + 36) / 60, 0, 0.6), heat = clamp((held - DEAD) / (HOT - DEAD), 0, 1.02);
      disc.setAttribute("r", (18 + 124 * loud).toFixed(1)); knob.setAttribute("cy", (278 - y * 256).toFixed(1)); ring.classList.toggle("is-hot", heat > 0.85 && phase === "ride");
      if (over || (phase !== "throw" && phase !== "ride" && phase !== "cutting")) return;
      const fb = phase === "throw" ? 0.6 : round_(y, t), c = m.now();
      if (Math.abs(fb - rode) > 0.008) { rode = fb; const res = phase === "ride" ? clamp((heat - 0.75) * 1.6, 0, 0.4) : 0; act(c, (when) => { heads.set("feedback", fb, when); heads.set("res", res, when); heads.set("tone", 2600, when); }); }
      if (phase === "ride") {
        send(c, y > 0.88 ? 0.5 : 0); trail.dots.push([(t - cutAt) / bar, heat]); if (heat <= 0 && t < due - beat) trail.lost.add(Math.floor((t - cutAt) / bar));                 // a bar with no echo in it is not a bar of dub
        hot = heat >= 0.98 ? hot + dt : Math.max(0, hot - dt * 2); if (hot > HOWL) howl();
      }
    };
    pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); press(); grip = { y: e.clientY, from: y }; });
    pad.addEventListener("pointermove", (e) => { if (grip) y = clamp(grip.from + (grip.y - e.clientY) / (pad.clientHeight * 0.55), 0, 1); });
    for (const ev of ["pointerup", "pointercancel"]) pad.addEventListener(ev, (e) => { if (grip) { grip = null; lift(m.tapTime(e)); } });
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("blur", () => { if (grip) { grip = null; lift(m.heard()); } }, { once: true });
    m.onkey = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); press(); } };
    m.onkeyup = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!grip) lift(m.tapTime(e)); } };
    pad.addEventListener("keydown", (e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); y = clamp(y + d * 0.04, 0, 1); } });

    function done() {
      m.quiet(); rk.meter(0); rk.onmeter = null; send(m.now(), 0);
      // Each throw as the echo you rode: as tall as it was loud, one line a bar.
      const W = 340, H = 34, scale = (W - 10) / Math.max(4, ...kept.map((k) => k.need)), g = svg("svg", { viewBox: "0 0 " + W + " " + H * kept.length, class: "smm-trace", role: "img", "aria-label": kept.map((k) => k.need + (k.need === 1 ? " bar " : " bars ") + (k.ok ? "landed" : "missed")).join(", ") });
      kept.forEach((k, i) => { const mid = H * i + H / 2, pts = k.dots.filter((_, j) => j % 4 === 0 || j === k.dots.length - 1).map(([x, h]) => [Math.min(W, x * scale), h * 13]); if (pts.length > 1) g.append(svg("path", { d: "M" + pts.map(([x, h]) => x.toFixed(1) + " " + (mid - h).toFixed(1)).join("L") + "L" + pts.slice().reverse().map(([x, h]) => x.toFixed(1) + " " + (mid + h).toFixed(1)).join("L") + "Z", class: k.ok ? "spotfill" : "dub-missed" }));
        for (let b = 0; b <= k.need; b++) g.append(svg("path", { d: "M" + (1 + b * scale) + " " + (mid - (b === k.need ? 13 : 5)) + "v" + (b === k.need ? 26 : 10), class: "ln" })); });
      m.finish({ value: bars, trace: g, share: kept.map((k) => (k.ok ? "●" : "○")).join(""), play: ["hear your dub", again] });
    }
    // The run again, from what was written down: every note, every move of the hand.
    function again() {
      m.quiet(); dressAll(); heads.setAll({ feedback: 0.35, res: 0, beats: ECHOES[0] }); let i = 0; const from = m.now() + 0.2, tape = log.slice().sort((a, b) => a.t - b.t);
      const run = setInterval(() => { while (i < tape.length && from + tape[i].t < m.now() + 0.15) { const e = tape[i++]; e.fn(from + e.t); } if (i >= tape.length) clearInterval(run); }, 20); m.clocks.push({ stop: () => clearInterval(run) });
    }
    m.test = { state: () => ({ phase, need, bars, lives, layers, due, cutAt, bar, held, y, kept: kept.length, over }), press, ride: (v) => { y = clamp(v, 0, 1); }, liftAt: (t) => m.at(t, (then) => lift(then)), log };
    rk.meter(1 / 30); t0 = m.now() + 0.25; next(); band(t0, false); m.say("Hold.");
  },
});
