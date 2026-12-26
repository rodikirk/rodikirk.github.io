// decks: two records, two speeds. Match them by ear with the pitch fader and the platter, then let go for 32 beats.
import { machine, bead, el, svg, pick, clamp, mean, fmt, byKey } from "../shared/machine.js";
import { CLUB, DUB, REESE, room, dress, pump, chord } from "../shared/sound.js";

const MIXES = 3, RUNOUT = 90, HOLD = 32;
// Record A is a full track: drums, a bass, and one dub chord in a long echo. Record B is a drum tool, so the only thing to listen to is time.
// B comes in with its bass turned down, as you would bring it in. Once the mix has landed the basses swap and B is the track.
const A_BASS = [[0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0], [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]];
const B_RIM = [[0, 3, 6, 11, 14], [2, 5, 8, 11, 14], [0, 3, 6, 10, 13], [3, 6, 11, 13]];

// A record that can be sped up, slowed down and pushed while it plays. Position is in beats.
class Deck {
  constructor(m, bpm, pos, play) { Object.assign(this, { m, bpm, pos, play, t: m.now() + 0.1, push: 0, speed: 1 }); }
  run(until) {
    const dt = until - this.t; if (dt <= 0) return;
    const beats = this.bpm / 60 * this.speed * dt, shove = clamp(this.push, -beats * 0.3, beats * 0.3), rate = (beats + shove) / dt;
    this.push -= shove;
    for (let n = Math.ceil(this.pos * 4 - 1e-6); ; n++) { const at = this.t + (n / 4 - this.pos) / rate; if (at >= until - 1e-9) break; this.play(((n % 16) + 16) % 16, at, this.speed, Math.floor(n / 16)); }
    this.pos += beats + shove; this.t = until;
  }
}

machine({
  id: "decks", load: [CLUB, DUB, REESE, "moog-bass"], strips: 5,
  start(m) {
    const { rk, rnd, stage } = m, results = [], trails = [];
    room(rk, 125, { delay: { feedback: 0.55, tone: 1500, pingpong: 0.7 }, reverb: { size: 1.2, decay: 2.6, damp: 3800 }, tape: { wow: 0.02 } });
    const DRUMS = { drive: 0.16, sends: { room: 0.07 }, fx: { glue: { mix: 0.5, threshold: -16, ratio: 3, attack: 0.012, release: 0.12, makeup: 2.5, drive: 0.2 } } }, CHORD = 0.8;
    dress(rk, 0, CLUB, { ...DRUMS, level: 0.8, pan: -0.22 }); dress(rk, 1, "moog-bass", { level: 0.44, lp: 900, drive: 0.15, lift: 1 }); dress(rk, 2, CLUB, { ...DRUMS, level: 0.85, pan: 0.22 });
    dress(rk, 3, DUB, { level: CHORD, pan: -0.1, chorus: 1, sends: { delay: 0.42, reverb: 0.3 } }); dress(rk, 4, REESE, { level: 0, drive: 0.15, lift: 1 });
    const swap = (on) => { rk.strip(0).filter("hp", on ? 190 : 20, 0.05); rk.strip(1).glide(0.4).gain(on ? 0 : 0.44); rk.strip(2).filter("hp", on ? 20 : 150, 0.05); rk.strip(4).glide(on ? 0.05 : 0.01).gain(on ? 0.5 : 0); basses = on; };
    let a, b, timer, mix = 0, hands = true, began = 0, basses = false;

    const label = svg("g"), other = svg("path", { d: "M100 100V6", class: "ln", visibility: "hidden" }), platter = svg("svg", { viewBox: "0 0 200 200", class: "decks-platter", role: "img", "aria-label": "Your record. Drag round it to push or hold it back." });
    platter.append(svg("circle", { cx: 100, cy: 100, r: 97, class: "ln" }), svg("circle", { cx: 100, cy: 100, r: 80, class: "ln thin" }), svg("circle", { cx: 100, cy: 100, r: 63, class: "ln thin" }), other, label);
    label.append(svg("circle", { cx: 100, cy: 100, r: 34, class: "fill" }), svg("path", { d: "M100 100V6", class: "ln spot" }), svg("circle", { cx: 100, cy: 100, r: 4, class: "hole" }));
    let grip = null; const angle = (e) => { const r = platter.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    platter.addEventListener("pointerdown", (e) => { if (!hands) return; e.preventDefault(); platter.setPointerCapture(e.pointerId); grip = angle(e); });
    platter.addEventListener("pointermove", (e) => { if (grip == null || !hands) return; const n = angle(e); let d = n - grip; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; grip = n; nudge(d * 0.22); });
    for (const ev of ["pointerup", "pointercancel"]) platter.addEventListener(ev, () => { grip = null; });
    const nudge = (beats) => { if (hands) b.push = clamp(b.push + beats, -0.5, 0.5); };
    const hold = (word, way) => { let t; const stop = () => clearInterval(t); return el("button", { type: "button", class: "rk-go rk-go--line", "aria-label": word + " the record", onpointerdown: (e) => { e.preventDefault(); nudge(way * 0.02); t = setInterval(() => nudge(way * 0.012), 60); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop, onclick: (e) => { if (byKey(e)) nudge(way * 0.02); } }, word); };

    const fader = bead({ label: "pitch", vertical: true, flip: true, min: -8, max: 8, value: 0, step: 0.02, key: 0.04, marks: [-8, -4, 0, 4, 8], say: (v) => (v > 0 ? "plus " : v < 0 ? "minus " : "") + Math.abs(v).toFixed(1) + " percent", on: (v) => { if (b) b.speed = 1 + v / 100; } });
    const run = el("rk-string", { quiet: true, value: 0, label: "how much of record A has played" });
    stage.append(el("div", { class: "decks" }, el("div", { class: "decks-left" }, platter, el("div", { class: "smm-row" }, hold("hold back", -1), hold("push", 1))), el("div", { class: "decks-fader" }, el("span", { class: "rk-label" }, "−"), fader.el, el("span", { class: "rk-label" }, "+"))), run);

    const gap = () => { const d = b.pos - a.pos; return d - Math.round(d); };                    // beats between the two kicks, -0.5 to 0.5
    const ms = () => gap() * 60000 / a.bpm;
    function tick() { const until = m.now() + 0.09; a.run(until); b.run(until); if (hands && began && m.now() - began > RUNOUT) letGo(); }

    function next() {
      mix++; m.round(mix, MIXES); hands = true; swap(false); fader.lock(false); fader.set(0, false);
      const bpm = 120 + Math.round(rnd() * 10), off = (rnd() < 0.5 ? -1 : 1) * [2 + rnd() * 1.5, 3 + rnd() * 2, 1 + rnd() * 5][mix - 1], root = 28 + Math.floor(rnd() * 8);
      const bass = pick(rnd, A_BASS), rim = pick(rnd, B_RIM), tom = pick(m.human, [[7, 15], [7, 10], [11, 15], [2, 15]]), start = 0.18 + rnd() * 0.5, voicing = pick(m.human, [[0, 3, 7, 10, 14], [0, 3, 7, 10, 17], [0, 7, 10, 14, 15]]), stab = pick(m.human, [[3], [6], [3, 10]]);
      rk.master.tempo(bpm);
      a = new Deck(m, bpm, 0, (s, t, speed, bar) => {
        if (s % 4 === 0) { rk.note({ strip: 0, pitch: 36, velocity: 0.9, when: t }); pump(rk, 3, t, CHORD); }
        if (s === 4 || s === 12) rk.note({ strip: 0, pitch: 39, velocity: 0.62, when: t });
        if (s % 4 === 2) rk.note({ strip: 0, pitch: 46, velocity: 0.55, when: t }); else rk.note({ strip: 0, pitch: 42, velocity: s % 2 ? 0.2 : 0.32, when: t });
        if (bass[s]) rk.note({ strip: 1, pitch: root + (s > 12 ? 12 : 0), velocity: s % 4 === 2 ? 0.85 : 0.66, duration: 0.1, when: t });
        if (stab.includes(s) && bar % 2 === 0) chord(rk, 3, root + 24 + (bar % 8 === 6 ? -2 : 0), voicing, { velocity: 0.62, duration: 0.2, when: t });
      });
      b = new Deck(m, bpm / (1 + off / 100), start, (s, t, speed) => {
        const tune = 12 * Math.log2(speed);                                                       // a faster record is a higher one
        if (s % 4 === 0) rk.note({ strip: 2, pitch: 36, velocity: 0.85, when: t, tune });
        if (rim.includes(s)) rk.note({ strip: 2, pitch: 37, velocity: s === rim[0] ? 0.85 : 0.68, when: t, tune });
        if (tom.includes(s)) rk.note({ strip: 2, pitch: s % 4 === 3 ? 48 : 45, velocity: 0.42, when: t, tune });
        rk.note({ strip: 2, pitch: 70, velocity: [0.52, 0.28, 0.42, 0.3][s % 4], when: t, tune });
        if (basses && (s % 8 === 2 || s % 8 === 7)) rk.note({ strip: 4, pitch: root + (s === 15 ? 3 : 0), velocity: 0.75, duration: s % 8 === 2 ? 0.3 : 0.16, when: t, tune });
      });
      began = m.now(); clearInterval(timer); timer = setInterval(tick, 20); m.clocks.push({ stop: () => clearInterval(timer) });
      m.say(mix === 1 ? "Yours is on the right." : "");
      m.actions([["let go", letGo]]);
    }
    // Hands off, a second line appears: record A, with the gap drawn three times its size. One line is a lock, two lines opening like scissors is a mix coming apart.
    m.onframe = (t) => { if (!b) return; const turned = b.pos * 60 / b.bpm * 200; label.setAttribute("transform", "rotate(" + (turned % 360).toFixed(1) + " 100 100)"); other.setAttribute("visibility", hands ? "hidden" : "visible"); if (!hands) other.setAttribute("transform", "rotate(" + ((turned - gap() * 60 / b.bpm * 600) % 360).toFixed(1) + " 100 100)"); if (hands) run.setAttribute("value", clamp((m.now() - began) / RUNOUT, 0, 1)); };

    function letGo() {
      if (!hands) return; hands = false; b.push = 0; fader.lock(); m.actions([["let go", () => {}, { off: true }]]);
      const from = a.pos, trail = [ms()]; trails.push(trail);
      m.say("Hands off.");
      const watch = setInterval(() => {
        const done = Math.floor(a.pos - from); if (done >= trail.length) trail.push(ms());
        run.setAttribute("value", clamp((a.pos - from) / HOLD, 0, 1));
        if (done >= HOLD) { clearInterval(watch); landed(); }
      }, 40);
      m.clocks.push({ stop: () => clearInterval(watch) });
    }
    function landed() {
      const d = ms(), off = Math.abs(d); results.push(off); swap(true); fader.truth((a.bpm / b.bpm - 1) * 100);
      m.say(el("strong", {}, fmt(off) + " ms " + (off < 1 ? "" : d < 0 ? "behind" : "ahead")));
      m.actions([[mix < MIXES ? "next mix" : "finish", () => { if (mix < MIXES) next(); else { clearInterval(timer); m.quiet(); done(); } }]]);
    }
    function done() {
      // Each mix as a line: straight along the string is locked, wandering off is the drift.
      const W = 340, H = 64, g = svg("svg", { viewBox: "0 0 " + W + " " + H * MIXES, class: "smm-trace", role: "img", "aria-label": "How far apart the records were over 32 beats: " + results.map((x) => fmt(x) + " ms").join(", ") });
      trails.forEach((t, i) => { const mid = H * i + H / 2, y = (v) => mid - clamp(v / 60, -1, 1) * (H / 2 - 6);
        g.append(svg("path", { d: "M0 " + mid + "H" + W, class: "ln thin" }), svg("path", { d: "M" + t.map((v, k) => (k / (t.length - 1) * (W - 60)).toFixed(1) + " " + y(v).toFixed(1)).join("L"), class: "ln spot" }));
        const tx = svg("text", { x: W, y: mid - 5, "text-anchor": "end", class: "tx" }); tx.textContent = fmt(results[i]) + " ms"; g.append(tx); });
      m.finish({ value: mean(results), trace: g, share: results.map((r) => (r <= 10 ? "●" : "○")).join("") });
    }
    m.onkey = (e) => { if (e.key === "[") nudge(-0.03); if (e.key === "]") nudge(0.03); };
    m.test = { state: () => ({ hands, gap: ms(), want: (a.bpm / b.bpm - 1) * 100, mix }), solve() { fader.set((a.bpm / b.bpm - 1) * 100); b.speed = a.bpm / b.bpm; b.push = -gap(); }, letGo };
    next();
  },
});
