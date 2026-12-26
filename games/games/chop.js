// chop: one break, four slices on four pads, as on a sampler. Hear a bar, play it back. One wrong slice ends the run, but not in the first two bars: there you get another go, up to AGAIN times. (A slip on the very last hit is known too late to repeat the bar: the next one is already on its way.)
import { machine, el, svg, pick, clamp } from "../shared/machine.js";
import { DUSTY, FINGER, own, room, dress, chord } from "../shared/sound.js";

const AGAIN = 2, BPM = 100, STEP = 15 / BPM, NAMES = ["kick", "snare", "shuffle", "crash"];
// The break is the Amen, from rodikirk.com's own copy, slowed from 138 bpm to 100 as a sampler slows it: by playing it back too low.
// Each slice is one beat, tail and all, and each starts with a different sound. tools/amen.py cuts them.
const SLICES = [19140, 19844, 18392, 19140], SLOW = BPM / 137.87;
// Rhythms, easiest first. Numbers are sixteenths in the bar.
const RHYTHMS = [[[0, 4, 8, 12]], [[0, 4, 8, 12], [0, 8, 12]], [[0, 4, 8, 10, 12], [0, 4, 6, 8, 12]], [[0, 6, 8, 12], [0, 4, 8, 12, 14], [0, 3, 6, 8, 12]], [[0, 3, 6, 10, 12], [0, 4, 6, 10, 12, 14], [0, 2, 4, 8, 11, 14]], [[0, 3, 6, 8, 11, 14], [0, 2, 4, 6, 8, 12, 14], [0, 3, 4, 7, 8, 11, 12]]];

machine({
  id: "chop", load: ["fd-kit", FINGER, DUSTY], strips: 4,
  async start(m) {
    const { rk, rnd, stage } = m; rk.deck("master").start(0.02); let streak = 0, over = false, call = null, taps = [], open = false, bias = 0, offs = [], again = AGAIN, upto = 0, now = 0, slipped = false; const kept = [], bars = [];
    const pads = NAMES.map((n, i) => el("button", { type: "button", class: "chop-pad", "data-i": i, "aria-label": "slice " + (i + 1) }, el("span", { class: "rk-readout__value" }, String(i + 1))));
    // The slice as it looks on a sampler's screen: 40 bars, each as tall as the loudest moment in it.
    const wave = (o) => { const N = 40, w = o.length / N, tall = Array.from({ length: N }, (_, k) => { let p = 0; for (let j = Math.floor(k * w); j < (k + 1) * w; j++) p = Math.max(p, Math.abs(o[j])); return p; }), top = Math.max(...tall); return svg("svg", { viewBox: "0 0 160 60", preserveAspectRatio: "none", class: "chop-wave", "aria-hidden": "true" }, svg("path", { d: tall.map((p, k) => { const h = Math.max(1, p / top * 28); return "M" + (k * 4 + 2) + " " + (30 - h).toFixed(1) + "V" + (30 + h).toFixed(1); }).join("") })); };
    const turn = el("p", { class: "rk-readout__value chop-turn" }), line = el("rk-string", { quiet: true, value: 0, label: "how far through the bar" }); let lineAt = 0; stage.append(turn, line, el("div", { class: "chop-pads" }, ...pads));
    m.say(""); m.count.textContent = "0 bars";
    const wav = await (await fetch(new URL("../sounds/amen.wav", import.meta.url))).arrayBuffer(), pcm = new Int16Array(wav, 44), tag = "chop" + Date.now(), samples = []; let from = 0;
    for (const [i, n] of SLICES.entries()) {
      const o = Float32Array.from(pcm.subarray(from, from + n), (v) => v / 32768); from += n; for (let k = 0; k < 40; k++) o[k] *= k / 40; for (let k = 0; k < 500; k++) o[n - 1 - k] *= k / 500;
      pads[i].prepend(wave(o)); samples.push(tag + i); await rk.loadSample(samples[i], { channels: [o], sampleRate: Math.round(44100 * SLOW) });
    }
    await rk.loadInstrument(own("chops", "kit", { type: "kit", gain: 0, voices: 6, sampler: { level: 1.25, vel: 0.5 }, pads: samples.map((sample, i) => ({ note: 60 + i, sample, choke: 1 })) }));
    room(rk, BPM, { delay: { feedback: 0.36, tone: 2000 }, reverb: { size: 0.9, decay: 1.7, damp: 4000 }, room: { size: 0.8, decay: 0.5 }, tape: { wow: 0.04, flutter: 0.02 } });
    dress(rk, 0, "g-chops", { level: 0.72, grit: [26040, 12], drive: 0.34, lift: 0.5, sends: { room: 0.2, reverb: 0.05 }, fx: { glue: { mix: 0.6, threshold: -18, ratio: 4, attack: 0.01, release: 0.14, makeup: 3, drive: 0.3, warm: 2 } } });
    dress(rk, 1, FINGER, { level: 0.6, lp: 1500, drive: 0.3, lift: 1 }); dress(rk, 2, "fd-kit", { level: 0.4, pan: 0.2, sends: { room: 0.1 } });
    dress(rk, 3, DUSTY, { level: 0.5, pan: -0.14, lp: 3000, chorus: 1, drive: 0.25, sends: { reverb: 0.2, delay: 0.12 }, fx: { lofi: { mix: 0.9, rate: 16000, bits: 9, smooth: 0.6, hiss: 0.14, dust: 0.16 } } });
    const keys = pick(m.human, [[[3, 10, 14, 17], [1, 8, 12, 15]], [[3, 7, 10, 14], [5, 8, 12, 15]], [[0, 7, 10, 15], [-2, 5, 8, 14]]]);
    const slice = (i, when) => rk.note({ strip: 0, pitch: 60 + i, velocity: 0.9, when });
    const lit = (i) => { const p = pads[i]; p.classList.add("is-lit"); setTimeout(() => p.classList.remove("is-lit"), 140); };

    // The next call: the same slice never twice running, and the first one is played straight through.
    function write(n) {
      if (n === 1) { const order = pick(rnd, [[0, 1, 0, 1], [0, 2, 1, 3], [0, 3, 0, 1], [0, 1, 3, 2]]); return order.map((i, k) => [k * 4, i]); }
      if (n === 0) return [[0, 0], [4, 1], [8, 2], [12, 3]];
      const at = pick(rnd, RHYTHMS[Math.min(RHYTHMS.length - 1, Math.floor((n + 1) / 2))]); let last = -1;
      return at.map((s, k) => { let i; do i = Math.floor(rnd() * 4); while (i === last || (k === 0 && i > 1 && n < 4)); last = i; return [s, i]; });
    }
    // The day's bars, written in order whatever the player does, so a slip never changes what comes later.
    const nth = (k) => { while (bars.length <= k) bars.push(write(bars.length)); return bars[k]; };
    let barAt = 0, next = null;   // next is what's being played; call is what the player has heard and is judged on
    const root = 33 + Math.floor(rnd() * 4);
    // Under it all, a bass and two old chords, one for the call and one for the answer.
    const bed = (s, t, turn) => {
      const low = turn ? [0, -2][+(keys[1][0] < keys[0][0])] : 0;
      if (s === 0 || s === 10) rk.note({ strip: 1, pitch: root + (s ? 3 : low), velocity: s ? 0.55 : 0.75, duration: STEP * (s ? 3 : 5), when: t });
      if (s === 0) chord(rk, 3, root + 24, keys[turn], { velocity: 0.55, duration: STEP * 11, when: t, roll: 0.006 });
    };
    const clock = m.clock({ bpm: BPM, start: m.now() + 0.2, on: (s, t, bar) => {
      if (over) return;
      if (s === 0) m.at(t, () => { lineAt = t; });
      if (bar === 0) { if (s % 4 === 0) { rk.note({ strip: 2, pitch: 42, velocity: 0.9, when: t }); m.at(t, () => { turn.textContent = String(4 - s / 4); }); } return; }
      const calling = bar % 2 === 1;
      bed(s, t, calling ? 0 : 1);
      if (s % 4 === 0) rk.note({ strip: 2, pitch: 42, velocity: 0.42, when: t });
      if (calling) {
        if (s === 0) { const from = t + STEP * 16; const k = upto++; next = nth(k); m.at(t, () => { if (!slipped) m.say(""); slipped = false; now = k; call = next; barAt = from; turn.textContent = "listen"; }); }
        for (const [at, i] of next) if (at === s) { slice(i, t); if (streak < 2) m.at(t, () => lit(i)); }
        if (s === 14) m.at(t, () => { taps = []; open = true; });
      } else {
        if (s === 0) m.at(t, () => { turn.textContent = "play"; });
        if (s === 15) m.at(t + STEP * 0.9, () => judge(call, barAt, true));
      }
    } });
    // The bead crosses once a bar. When it gets to the end, the turn changes hands.
    m.onframe = (t) => { if (!over && lineAt) line.setAttribute("value", clamp((t - lineAt) / (STEP * 16), 0, 1)); };
    // Taps are judged against what the player was hearing, less their own steady lead or lag (Bluetooth adds plenty).
    const window_ = () => (streak < 1 ? 0.2 : 0.13);
    function judge(c, from, end) {
      if (over || !open) return;
      for (let k = 0; k < taps.length; k++) {
        if (!c[k]) return stop("One too many.");
        const d = taps[k].t - (from + c[k][0] * STEP);
        if (taps[k].i !== c[k][1]) { const p = pads[c[k][1]]; p.classList.add("is-want"); setTimeout(() => p.classList.remove("is-want"), 900); } if (taps[k].i !== c[k][1]) return stop("Hit " + (k + 1) + " was pad " + (c[k][1] + 1) + ", not " + (taps[k].i + 1) + ".");
        if (Math.abs(d - bias) > window_()) return stop(Math.round(Math.abs(d - bias) * 1000) + " ms " + (d < bias ? "early." : "late."));
      }
      if (!end) return;
      if (taps.length < c.length) return stop((c.length - taps.length) + " short.");
      open = false; taps.forEach((t, k) => offs.push(t.t - (from + c[k][0] * STEP))); const o = offs.slice(-12).sort((a, b) => a - b); bias = clamp(o[Math.floor(o.length / 2)], -0.1, 0.25);
      kept.push(c); streak++; line.pluck(0.5, 1); m.count.textContent = streak + (streak === 1 ? " bar" : " bars");
    }
    function hit(i, e) { if (over) return; slice(i); lit(i); if (!open) return; taps.push({ i, t: m.tapTime(e) }); judge(call, barAt, false); }
    for (const p of pads) p.addEventListener("pointerdown", (e) => { e.preventDefault(); hit(+p.dataset.i, e); });
    m.onkey = (e) => { const i = { 1: 0, 2: 1, 3: 2, 4: 3, q: 0, w: 1, a: 2, s: 3 }[e.key.toLowerCase()]; if (i != null) hit(i, e); else if ((e.key === "Enter" || e.key === " ") && e.target.dataset.i) { e.preventDefault(); hit(+e.target.dataset.i, e); } };
    const tab = (c) => { const s = new Array(16).fill("·"); for (const [at, i] of c) s[at] = i + 1; return s.join(""); };      // the last bar you got, to send: 1···2···1·3·2···
    async function stop(why) {
      if (streak < 2 && again > 0) { again--; open = false; const same = next === call; if (same) upto = now; slipped = true; m.say(why + (same ? " Same bar again." : " Try this one.")); return; }
      over = true; clock.stop(); rk.deck("master").stop(0.55); turn.textContent = "out"; m.say(why); await m.wait(1.5); m.quiet(); await m.wait(0.3); rk.deck("master").start(0.02);
      const rows = el("div", { class: "chop-tape", role: "img", "aria-label": "The bars you answered" });
      for (const c of kept) { const r = el("div", { class: "chop-row" }); c.forEach(([at, i], k) => { const b = el("span", { class: "chop-cut chop-cut--" + i }, String(i + 1)); b.style.gridColumn = (at + 1) + " / " + ((c[k + 1] ? c[k + 1][0] : 16) + 1); r.append(b); }); rows.append(r); }
      const replay = () => { rk.cancelNotes(); const t = m.now() + 0.1; kept.forEach((c, b) => { c.forEach(([at, i]) => slice(i, t + (b * 16 + at) * STEP)); for (const s of [0, 10]) bed(s, t + (b * 16 + s) * STEP, b % 2); }); rk.note({ strip: 0, pitch: 63, velocity: 0.9, when: t + kept.length * 16 * STEP }); };
      m.finish({ value: streak, unit: streak === 1 ? "bar" : "bars", detail: why, share: kept.length ? tab(kept[kept.length - 1]) : null, trace: kept.length ? rows : null, play: kept.length ? ["hear your edit", replay] : null });
    }
    m.test = { state: () => ({ streak, over, open, call, barAt, bias, step: STEP }), tapAt: (i, t) => m.at(t, (due) => { slice(i); if (open && !over) { taps.push({ i, t: due }); judge(call, barAt, false); } }) };
  },
});
