// acid: a bassline that writes itself, after acid-test for monome norns (Zack Scholl, github.com/schollz/acid-test).
//
// The line is one string, bent into sixteen steps. Each step is a flat place on it: thin where there is a rest,
// heavy for a note, heavier for an accent. A bead runs along the string and sounds what it crosses. Where a step
// slides, the note is not struck again: the pitch runs along the string to the next one, as on a 303.
//
// Hands: drag a step up or down, tap it out or in, or drag sideways to draw. The two rows of beads underneath are
// accents and slides. An accent bead goes round three states: accent, a plain note, a rest. vary, new and odds
// change the line; back undoes any of it. On a phone, tilt makes the way it leans the speed of the tape.
//
// acid-line.js writes the notes and acid-sound.js holds the voices. This file is the clock, the string and the page.

const L = AcidLine, N = L.STEPS;
const LANE = 44, LOOKAHEAD = 0.12, PER = 12, HISTORY = 200;   // PER: points of string to a step
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sideways = matchMedia("(orientation: landscape) and (max-height: 480px)");
const wide = matchMedia("(min-width: 1320px)");
const small = matchMedia("(max-width: 720px) and (max-height: 620px), (orientation: landscape) and (max-height: 480px)");   // no room for the filter beside the string
const pageNow = () => performance.now() / 1000;
const $ = (id) => document.getElementById(id);

let picker, mode = Scales.named("minor");   // the scale, and its creature and pop-up: scale-picker.js
let odds = L.odds(), { throws, line: steps } = L.fresh(odds, mode.scale.length);   // not `line` or `scale`: p5 has those names
let past = [];
let bpm = 124, swing = 50, voice = 0, drums = false, evolve = 0, tone = 0.48, squelch = 0.68;

// ---------- sound: a voice and a kit of rk-sound's, each on its own strip ----------
RK_SOUND_OPTIONS.strips = 3;   // strip 0 is the site's own
const ACID = 1, KIT = 2, ECHO = 0.4, PLATE = 0.9;   // ECHO: how much the echo feeds back. PLATE: the size of the reverb
let ready = false, clockOff = null, held = 0;   // held: a note left down to run into the next step, which slides from it
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) {
    ready = true;
    rk.loadInstrument(AcidSound.KIT); for (const v of AcidSound.VOICES) rk.loadInstrument(AcidSound.patch(v, tone, squelch));
    rk.master.tempo(bpm * speed);
    rk.master.delay({ sync: 0.75, feedback: ECHO, tone: 2000, pingpong: 0.6, level: 1 });
    rk.master.reverb({ size: PLATE, decay: 1.6, damp: 4500, lowcut: 250, level: 1 });
    rk.master.tape({ drive: 0.35, wow: 0.04, flutter: 0.03 });
    rk.strip(ACID).drive(0.4).lift(1).sends({ delay: 0.16, reverb: 0.06, room: 0.05 });
    rk.strip(KIT).drive(0.15).sends({ room: 0.1 });
  }
  return rk;
}
// The filter follows tone and squelch while notes sound, and wanders a little by itself.
let patched = 0;
function patches() {
  const rk = Audio.rk; if (!rk || !ready) return;
  const t = pageNow(), wander = 0.6 * Math.sin(t * 0.53) + 0.4 * Math.sin(t * 1.31 + 1); patched = t;
  const set = AcidSound.filter(tone, squelch, wander, speed); for (const k in set) rk.setInstrument(instrument(), k, set[k]);
}
const pitchOf = (s) => L.BASE + Scales.pitch(mode.scale, s.d), nameOf = (s) => L.noteName(pitchOf(s), mode.sharp), topD = () => L.max(mode.scale.length);
const instrument = () => `a-${AcidSound.VOICES[voice]}`, hard = (s) => (s.accent ? AcidSound.ACCENT : AcidSound.PLAIN);
// Silence, including a note handed to the engine that has not started yet.
function hush() { const rk = Audio.rk; if (rk && ready) { rk.allNotesOff(ACID); if (held) rk.noteOff(held, rk.now() + LOOKAHEAD + 0.05); } held = 0; }
function release(when) { const rk = sound(); if (rk && held) rk.noteOff(held, when); held = 0; }
// A step that carries on from the one before is played while that one is still down, and the voice slides to it.
function playStep(i, T, step) {
  const rk = sound(); if (!rk || clockOff === null) return;
  const s = steps[i], when = T + clockOff;
  if (held && !L.joins(steps, i)) release(when);   // the line changed under a note that was going to run on
  held = 0; if (s.kind === L.REST) return;
  const on = L.joins(steps, (i + 1) % N), id = rk.nextId();
  rk.note({ id, strip: ACID, instrument: instrument(), pitch: pitchOf(s) + bend(), velocity: hard(s), when, duration: step * (on ? AcidSound.SLIDE : AcidSound.NOTE) });
  sounding.push({ id, when, pitch: pitchOf(s) }); if (sounding.length > 4) sounding.shift();
  if (on) held = id;
}
function hit(i, T) { const rk = sound(); if (rk && clockOff !== null) for (const [pitch, velocity] of AcidSound.drums(i)) rk.note({ strip: KIT, instrument: "a-kit", pitch, velocity, tune: bend(), when: T + clockOff }); }
// Heard when the line is stopped and a hand changes it.
function preview(i) {
  const rk = sound(), s = steps[i]; if (!rk || playing || s.kind === L.REST) return;
  wake(); rk.note({ strip: ACID, instrument: instrument(), pitch: pitchOf(s) + bend(), velocity: hard(s), when: rk.now() + Math.max(0, readyAt - pageNow()), duration: 0.16 });
}

// ---------- stop: the tape slows to a halt with the line still running on it ----------
const STOP = 0.9;   // seconds the tape takes to stop
let wound = 0, still = false, hushed = false, winding = 0, readyAt = 0;   // wound: when stop was pressed, while the tape slows. still: the deck is stopped. readyAt: when it can be heard again
// Where the tape has got to at page time t. Its speed falls as rk-sound's deck does: fast at first, then friction
// stops it dead, STOP seconds on. By then it has played about a third of STOP of the music.
const TAPE = [0.578257, 0.156518], REACH = TAPE[0] * (1 - Math.exp(-2)) - TAPE[1];
const tape = (t) => { if (!wound) return t; const d = Math.min(Math.max(t - wound, 0), STOP); return wound + TAPE[0] * STOP * (1 - Math.exp((-2 * d) / STOP)) - TAPE[1] * d; };
function windDown() {
  const rk = Audio.rk; wound = pageNow(); still = true; rk.deck("master").stop(STOP);
  // Once it is still, let the notes go and empty the echo and the plate, while nothing can be heard. Then start the motor.
  winding = setTimeout(() => {
    wound = 0; queue = []; head = null; hush(); rk.allNotesOff(KIT); $("now").textContent = ""; liveChain(null);
    rk.master.delay({ feedback: 0 }).reverb({ size: PLATE * 0.98 }); hushed = true;   // a new size starts with an empty plate
    winding = setTimeout(wake, 900);
  }, STOP * 1000 + 60);
}
// Start the motor again. The deck gives out a moment of the old music as it does, so that moment is silent.
function wake() {
  const rk = Audio.rk; if (!rk || !still) return;
  const late = wound ? LOOKAHEAD + 0.1 : 0, t = rk.now();   // stopped short: notes already handed over are still to come
  clearTimeout(winding); winding = 0; still = false; wound = 0; queue = []; head = null;
  hush(); rk.allNotesOff(KIT);
  if (hushed) { hushed = false; rk.master.delay({ feedback: ECHO }).reverb({ size: PLATE }); }
  rk.master.gain(0, t); rk.deck("master").start(0.02, t + 0.03); rk.master.gain(Audio.muted ? 0 : 0.8, t + 0.13 + late); readyAt = pageNow() + 0.14 + late;   // 0.8 is the site's level, set in rkWidgetAudio
  setTimeout(() => { if (Audio.muted) rk.master.gain(0); }, 200 + late * 1000);   // in case the sound was turned off meanwhile
}

// ---------- tilt: how the phone leans is how fast the tape runs ----------
// From straight up to leaning back as a phone is usually held is normal speed. Laying it further back slows it, to a stop at
// FLAT_AT; tipping it past upright, towards you, speeds it up, to FASTEST. Both start gently at the edge. The
// clock, the pitch, the envelopes and the filter all go by the one speed, and the echo follows the tempo, so it slides too.
const EASY = 52, UPRIGHT = -6, FLAT_AT = 80, OVER_AT = -45, FASTEST = 1.5, MOTOR = 0.07;   // degrees from upright. EASY to UPRIGHT: where nothing changes, wide enough for any ordinary grip
let speed = 1, rest = 0, lastT = 0, sounding = [], bent = 0;   // rest: music left before the next step, kept while the tape is stopped. lastT: the last step handed over
const bend = () => Math.max(-36, 12 * Math.log2(speed || 0.01));   // the speed, in semitones
const beyond = (lean, from, to) => constrain((lean - from) / (to - from), 0, 1) ** 1.4;   // how far past an edge it is, 0 to 1
const speedAt = (lean) => 1 - beyond(lean, EASY, FLAT_AT) + (FASTEST - 1) * beyond(lean, UPRIGHT, OVER_AT);
function turnTape(t, dt) {
  if (wound) return;   // it is already stopping
  const want = Tilt.on ? speedAt(Tilt.lean) : 1; let to = speed + (want - speed) * (1 - Math.exp(-dt / MOTOR));
  if (Math.abs(want - to) < 0.003) to = want; if (to < 0.05 && want < 0.05) to = 0;
  if (to === speed) return;
  const was = speed; speed = to;
  if (!to) { if (nextT < Infinity) { rest = Math.max(0, nextT - t) * was; nextT = Infinity; } }
  else if (!was) nextT = t + rest / to;
  else if (nextT > t) nextT = Math.max(t + ((nextT - t) * was) / to, lastT + 0.02);
  const rk = Audio.rk; if (!rk || !ready) return;
  const now = rk.now(), level = Math.min(1, to * 2.5);   // the last of it fades, as on a tape
  if (level < 1 || was * 2.5 < 1) { for (const s of [ACID, KIT]) rk.strip(s).gain(level); rk.master.delay({ level }).reverb({ level }); }
  if (!to) { hush(); sounding = []; if (playing) say("lift it up to play"); return; }
  for (const n of sounding) rk.noteSet(n.id, "pitch", n.pitch + bend(), 0.03, n.when > now ? n.when + 0.001 : undefined);
  rk.master.tempo(bpm * to); if (t - bent > 0.03 || to === want) { bent = t; patches(); }
}
async function pressTilt() {
  const b = $("tilt"); if (Tilt.on) Tilt.stop(); else { b.disabled = true; const got = await Tilt.start(); say(got === "on" ? "lay it back to slow it" : got === "refused" ? "motion is turned off" : "no motion sensor"); b.disabled = false; }
  b.setAttribute("aria-pressed", Tilt.on); b.textContent = Tilt.on ? "tilt on" : "tilt"; b.classList.toggle("rk-dim", !Tilt.on);
}

// ---------- changing the line ----------
const snapshot = () => ({ steps: L.copy(steps), odds, throws, oct: mode.scale.length });
function remember() { past.push(snapshot()); if (past.length > HISTORY) past.shift(); $("back").disabled = false; }
let heat = 0, heatAt = 0;   // vary pressed quickly changes more, as on the norns
function vary(n, quietly) {
  remember(); const out = L.vary(steps, odds, n, mode.scale.length); steps = out.line;
  for (const i of out.changed) shake(i, 0.7);
  if (!quietly) say(n >= N ? "every step changed" : n === 1 ? "1 step changed" : `${n} steps changed`);
}
function pressVary() {
  const t = pageNow(); heat = Math.max(0, heat - (t - heatAt) * 50); heatAt = t;
  vary(Math.min(N, 1 + Math.floor(Math.random() * 2) + Math.floor(heat / 10))); heat += 40; strum();
}
function pressNew() { remember(); ({ throws, line: steps } = L.fresh(odds, mode.scale.length)); nextTheme(); for (let i = 0; i < N; i++) shake(i, 0.5); say("new line"); strum(); }
function pressBack() {
  const p = past.pop(); if (!p) return;
  ({ odds, throws } = p); steps = L.refit(p.steps, p.oct, mode.scale.length); for (let i = 0; i < N; i++) shake(i, 0.3);
  $("back").disabled = !past.length; say("undone"); drawChain(); strum();
}
// Stopped, a new line is played once through, so you hear what you got.
let left = 0;   // steps still to play of that once through
function strum() { if (playing || !sound() || clockOff === null) return; wake(); hush(); queue = []; left = N; nextT = Math.max(pageNow() + 0.06, readyAt); count = bar = 0; }

// ---------- the clock ----------
let playing = false, startedAt = 0, nextT = 0, count = 0, bar = 0, queue = [], head = null;
function run(t) {
  if (!playing && !left && !wound) return;
  // The first tap is still starting the sound: wait for it (but not for ever), so the opening notes are heard.
  if (Audio.rk && !Audio.running && t - startedAt < 1) { nextT = t + 0.06; return; }
  if (!speed) { if (nextT < Infinity) { rest = Math.max(0, nextT - t); nextT = Infinity; } return; }   // the tape is stopped: keep the place
  const step = 60 / bpm / 4 / speed;
  // After a stall or a hidden tab, skip the steps that were missed, so the beat stays where it was.
  if (nextT < t - 0.1) { const missed = Math.ceil((t + 0.01 - nextT) / step); nextT += missed * step; count += missed; release(); }
  while (nextT - t < LOOKAHEAD && (playing || left > 0 || (wound && nextT < wound + STOP * (REACH + 0.03)))) {   // a stopping tape plays no further than that
    const i = count % N, late = ((swing - 50) / 50) * step, T = nextT + (count % 2 ? late : 0), long = step + (count % 2 ? -late : late);
    const b = Math.floor(count / N); if (b !== bar) { bar = b; if (playing && evolve && b % evolve === 0) vary(1, true); }
    playStep(i, T, long); if (drums && (playing || wound)) hit(i, T);
    if (count % 2 === 0) patches();
    queue.push({ T, i, step: long * speed, gone: 0 }); lastT = T; nextT += step; count++;
    if (!playing && !wound && --left === 0) { release(T + long + (clockOff || 0)); queue.push({ T: T + long, end: true }); }
  }
}
function settle(t) {
  while (queue.length && queue[0].T <= t) {
    const e = queue.shift();
    if (e.end) { head = null; $("now").textContent = ""; continue; }
    head = e; e.gone = (t - e.T) * speed; const s = steps[e.i];
    if (s.kind !== L.REST) { if (!L.joins(steps, e.i) || s.slide) shake(e.i, s.accent ? 1.3 : 0.8); $("now").textContent = nameOf(s); picker.answer(pitchOf(s) - L.BASE, yOf(blockOf(e.i), s.d)); }
    liveChain(s);
  }
}
function setPlaying(on) {
  const slow = !on && playing && ready && Audio.running && clockOff !== null && !still;
  playing = on; left = 0;
  if (slow) windDown();   // the line runs on while the tape slows
  else {
    wake(); queue = []; head = null; hush();
    if (on) { startedAt = pageNow(); nextT = Math.max(startedAt + 0.06, readyAt); count = bar = 0; }
    else { $("now").textContent = ""; liveChain(null); }
  }
  const s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "stop" : "play"); s.setAttribute("label", on ? "stop" : "play");
}

// ---------- where things are: one row of sixteen steps, or two rows of eight on a phone ----------
let cols = 16, rows = 1, cw = 1, area = { x: 0, w: 1 }, blocks = [], eased = steps.map((s) => s.d);
function layout() {
  if (!tray) return;
  // What does not fit goes in the settings sheet.
  const place = (el, home, before) => { if (el.parentElement !== home) before ? home.insertBefore(el, before) : home.append(el); };
  if (wide.matches && !small.matches) { place($("feel"), document.querySelector(".corner")); place($("filter"), tray); place($("pattern"), tray); if ($("sheet").open) $("sheet").close(); }
  else { place($("feel"), $("sheet")); place($("pattern"), $("sheet")); small.matches ? place($("filter"), $("sheet"), $("feel")) : place($("filter"), tray); }
  $("tune").hidden = wide.matches && !small.matches;
  const top = corner.getBoundingClientRect(), low = tray.getBoundingClientRect(), spine = document.querySelector("rk-spine")?.offsetWidth || 0;
  const y0 = (wide.matches && !small.matches ? top.bottom : barH) + 4, y1 = low.top - (sideways.matches ? 2 : width > 720 ? 14 : 8);
  const side = width > 720 ? 16 : constrain((width - 8 * LANE) / 2, 0, 8); area = { x: spine + side, w: width - spine - side * 2 };
  cols = sideways.matches || area.w / 16 >= 41 ? 16 : 8; rows = N / cols; cw = area.w / cols;
  const each = (y1 - y0) / rows, h = Math.min(each - LANE * 2, 560), spare = y1 - y0 - (h + LANE * 2) * rows;
  blocks = Array.from({ length: rows }, (_, r) => { const y = y0 + spare / 2 + r * (h + LANE * 2); return { y, h, accent: y + h, slide: y + h + LANE }; });
  const end = blocks[rows - 1].slide + LANE;
  Object.assign($("board").style, { left: area.x + "px", top: blocks[0].y + "px", width: area.w + "px", height: end - blocks[0].y + "px" });
  const edge = Math.max(12, area.x + 4);
  $("lanes").innerHTML = blocks.flatMap((b) => ["accent", "slide"].map((k) => `<span class="rk-label rk-dim" style="left:${edge}px;top:${b[k] - 2}px">${k}</span>`)).join("");
}
const stepX = (i) => area.x + (i % cols) * cw, blockOf = (i) => blocks[Math.floor(i / cols)];
const padY = (b) => Math.min(18, b.h * 0.12);
const yOf = (b, d) => b.y + padY(b) + ((topD() - d) / (topD() - L.MIN)) * (b.h - 2 * padY(b));
const FLAT = [0.05, 0.7];   // the part of a step that is flat; the rest runs to the next one

// ---------- the string ----------
let strings = [], owed = 0;
function shake(i, amp) {
  const s = strings[Math.floor(i / cols)]; if (!s) return; s.heat = 1; if (calm.matches) return;
  const at = ((i % cols) + 0.35) * PER, top = 4.5 * amp * (s.side = -s.side);
  for (let j = 1; j < s.v.length - 1; j++) s.v[j] += top * Math.exp(-(((j - at) / 3.2) ** 2));
}
function moveStrings(dt) {
  owed = Math.min(owed + dt, 0.1);
  while (owed >= 1 / 60) { owed -= 1 / 60; for (const s of strings) { s.heat *= 0.93; for (let k = 0; k < 2; k++) {
    for (let j = 1; j < s.v.length - 1; j++) s.v[j] = (s.v[j] + 0.38 * (s.u[j - 1] + s.u[j + 1] - 2 * s.u[j]) - 0.03 * s.u[j]) * 0.965;
    for (let j = 1; j < s.v.length - 1; j++) s.u[j] += s.v[j] * 0.33; } } }
}
// Height of the string at a point: p is the step, with how far through it after the point.
function contour(p, r) {
  const b = blocks[r], first = r * cols, i = Math.min(first + cols - 1, Math.max(first, Math.floor(p))), f = p - i, y = yOf(b, eased[i]);
  const next = i + 1 < first + cols ? yOf(b, eased[i + 1]) : y, prev = i > first ? yOf(b, eased[i - 1]) : y;
  if (f > FLAT[1]) return lerp(y, next, (f - FLAT[1]) / (1 - FLAT[1] + FLAT[0]));
  if (f < FLAT[0]) return lerp(prev, y, (f + 1 - FLAT[1]) / (1 - FLAT[1] + FLAT[0]));
  return y;
}
const swayAt = (p, r) => { const s = strings[r], f = constrain((p - r * cols) * PER, 0, s.u.length - 1.001), j = Math.floor(f); return s.u[j] + (s.u[j + 1] - s.u[j]) * (f - j); };
const at = (p, r) => ({ x: area.x + (p - r * cols) * cw, y: contour(p, r) + swayAt(p, r) });
function along(from, to, r) {   // the string between two points, bends included
  const ps = [from, to]; for (let i = Math.floor(from); i <= Math.ceil(to); i++) for (const f of FLAT) if (i + f > from && i + f < to) ps.push(i + f);
  for (let p = Math.ceil(from * PER) / PER; p < to; p += 1 / PER) ps.push(p);
  beginShape(); for (const p of ps.sort((a, b) => a - b)) { const q = at(p, r); vertex(q.x, q.y); } endShape();
}

// ---------- p5 ----------
let corner, tray, last = 0, played = 0;   // played: where the tape had got to at the last frame

function setup() {
  const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true");
  corner = document.querySelector(".corner"); tray = document.querySelector(".tray");
  chrome();
  controls(); layout();
  new ResizeObserver(layout).observe(corner); new ResizeObserver(layout).observe(tray);
  if (document.fonts) document.fonts.ready.then(layout);
  last = pageNow();
  // On arrival the string is plucked once along its length, without sound: it can be played.
  for (let i = 0; i < N; i++) setTimeout(() => !playing && shake(i, 0.6), 500 + i * 45);
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

function draw() {
  const t = pageNow(), dt = Math.min(0.1, t - last); last = t;
  if (Audio.ctx && Audio.running) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  if (saidAt && t - saidAt > 3) { $("say").textContent = ""; saidAt = 0; }
  if (strings.length !== rows) strings = Array.from({ length: rows }, () => ({ u: new Float32Array(cols * PER + 1), v: new Float32Array(cols * PER + 1), heat: 0, side: 1 }));
  turnTape(t, dt); run(t);
  const at_ = tape(t); if (head) head.gone += Math.max(0, at_ - played) * speed; played = at_; settle(at_); moveStrings(dt);
  const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 22); for (let i = 0; i < N; i++) eased[i] += (steps[i].d - eased[i]) * ease;
  const f = theme(), rest = color(f.line), ink = color(f.fg), dim = color(f.dim);
  background(f.bg); picker.draw(); strokeJoin(ROUND);
  for (let r = 0; r < rows; r++) {
    const b = blocks[r], first = r * cols;
    noFill(); strokeCap(SQUARE); stroke(lerpColor(dim, ink, Math.min(1, strings[r].heat))); strokeWeight(1); along(first, first + cols, r);
    for (let i = first; i < first + cols; i++) {
      const s = steps[i], on = s.kind !== L.REST, joined = L.joins(steps, i), x = stepX(i) + cw * 0.5;
      if (on) {
        const from = joined && i > first && !(s.slide && steps[i - 1].d !== s.d) ? i - 1 + FLAT[1] : i + FLAT[0];
        noFill(); stroke(ink); strokeWeight(s.accent ? 13 : 5); along(from, i + FLAT[1], r);
        if (joined && s.slide) { strokeWeight(3); if (i > first) along(i - 1 + FLAT[1], i + FLAT[0], r); else along(i, i + FLAT[0], r); if (i === first && rows > 1 && r > 0) along(i - 1 + FLAT[1], i, r - 1); }
      }
      if ((i === hover && !drag) || (i === cursor && keyed)) { noFill(); stroke(i === cursor && keyed ? ink : dim); strokeWeight(i === cursor && keyed ? 2 : 1); rect(stepX(i) + 2, b.y, cw - 4, i === cursor && keyed ? b.h + LANE * 2 : b.h, 2); }
    }
    for (const lane of ["accent", "slide"]) {
      const y = b[lane] + LANE / 2 + 4; stroke(rest); strokeWeight(1); line(area.x, y, area.x + area.w, y);
      for (let i = first; i < first + cols; i++) {
        const s = steps[i], x = stepX(i) + cw * (FLAT[0] + FLAT[1]) / 2, off = s.kind === L.REST;
        if (off) { noStroke(); fill(dim); circle(x, y, 4); }
        else if (s[lane]) { noStroke(); fill(ink); circle(x, y, 15); }
        else { fill(f.bg); stroke(dim); strokeWeight(1.5); circle(x, y, 9); }
      }
    }
  }
  // The bead: the one spot-coloured thing. It runs along the string, and sits small on a rest.
  if (head) {
    const s = steps[head.i], r = Math.floor(head.i / cols), go = calm.matches ? 0.3 : constrain(head.gone / head.step, 0, 1), q = at(head.i + go * 0.98 + 0.02, r);
    noStroke(); fill(f.spot); circle(q.x, q.y, s.kind === L.REST ? 10 : s.accent ? 26 : 20);
  }
}

// ---------- hands ----------
let hover = -1, cursor = 0, keyed = false, drag = null;
function where(x, y) {
  const c = Math.floor((x - area.x) / cw); if (c < 0 || c >= cols) return null;
  let r = blocks.findIndex((b) => y < b.slide + LANE); if (r < 0) r = rows - 1;
  const b = blocks[r], d = Math.round(topD() - ((y - b.y - padY(b)) / (b.h - 2 * padY(b))) * (topD() - L.MIN));
  return { i: r * cols + c, part: y < b.accent ? "note" : y < b.slide ? "accent" : "slide", d: constrain(d, L.MIN, topD()) };
}
function setNote(i, d) { const s = steps[i]; if (s.d === d && s.kind !== L.REST) return; s.d = d; if (s.kind === L.REST) s.kind = s.st[s.st.part ? "highNote" : "lowNote"] = L.NEW; shake(i, 0.4); preview(i); }
function setKind(i, on) { const s = steps[i]; s.kind = s.st[s.st.part ? "highNote" : "lowNote"] = on ? L.NEW : L.REST; shake(i, on ? 0.8 : 0.4); preview(i); }
function setMark(i, key, on) { const s = steps[i]; if (s.kind === L.REST) setKind(i, true); if (s[key] === on) return; s[key] = on; s.st[key] = +on; shake(i, 0.6); preview(i); }   // on a rest it brings the note back
// A bead in the accent row goes round three states: accent, then a plain note, then a rest.
const turn = (s) => (s.kind === L.REST ? "accent" : s.accent ? "note" : "rest");
function setTurn(i, to) { if (to !== "rest") setMark(i, "accent", to === "accent"); else if (steps[i].kind !== L.REST) setKind(i, false); }
const about = (i) => { const s = steps[i]; return `step ${i + 1}, ${s.kind === L.REST ? "rest" : nameOf(s) + (s.accent ? ", accent" : "") + (s.slide ? ", slide" : "")}`; };
function boardEvents() {
  const el = $("board");
  el.addEventListener("pointerdown", (e) => {
    if (e.button || drag || picker.open) return;   // a tap outside the pop-up only closes it
    keyed = false; const p = where(e.clientX, e.clientY); if (!p) return;
    el.setPointerCapture(e.pointerId); remember(); hover = -1; cursor = p.i;
    drag = { id: e.pointerId, ...p, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, way: null };
    if (p.part === "accent") { drag.to = turn(steps[p.i]); setTurn(p.i, drag.to); }
    else if (p.part === "slide") { drag.on = steps[p.i].kind === L.REST || !steps[p.i].slide; setMark(p.i, "slide", drag.on); }
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) { const p = e.pointerType === "mouse" && !drag && where(e.clientX, e.clientY); hover = p && p.part === "note" ? p.i : -1; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.part === "note" && !drag.way) { if (Math.hypot(dx, dy) < 7) return; drag.way = Math.abs(dx) > Math.abs(dy) ? "draw" : "bend"; drag.grab = steps[drag.i].d - drag.d; }
    if (drag.way === "bend") { const p = where(area.x + 1 + (drag.i % cols) * cw, constrain(e.clientY, blockOf(drag.i).y, blockOf(drag.i).accent - 1)); setNote(drag.i, constrain(p.d + drag.grab, L.MIN, topD())); $("now").textContent = nameOf(steps[drag.i]); return; }
    // Drawing a line, or a row of beads: a quick drag misses nothing.
    const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - drag.px, e.clientY - drag.py) / 10)), b = blockOf(drag.i);
    for (let k = 1; k <= n; k++) {
      const x = drag.px + ((e.clientX - drag.px) * k) / n, y = constrain(drag.py + ((e.clientY - drag.py) * k) / n, b.y, b.accent - 1);
      const p = where(x, drag.part === "note" ? y : b[drag.part] + 5); if (!p) continue;
      if (drag.part === "note") { setNote(p.i, p.d); $("now").textContent = nameOf(steps[p.i]); } else if (p.i !== drag.i) { drag.part === "accent" ? setTurn(p.i, drag.to) : setMark(p.i, "slide", drag.on); }
    }
    drag.px = e.clientX; drag.py = e.clientY;
  });
  const done = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.part === "note" && !drag.way) { if (e.type === "pointerup") setKind(drag.i, steps[drag.i].kind === L.REST); else { past.pop(); $("back").disabled = !past.length; } }
    drag = null; if (!playing) setTimeout(() => !drag && !playing && !queue.length && ($("now").textContent = ""), 900);
  };
  for (const type of ["pointerup", "pointercancel"]) el.addEventListener(type, done);
  el.addEventListener("pointerleave", () => (hover = -1));
  el.addEventListener("focus", () => (keyed = el.matches(":focus-visible"))); el.addEventListener("blur", () => (keyed = false));
  el.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), s = steps[cursor];
    if (k === "arrowleft" || k === "arrowright") cursor = (cursor + (k === "arrowleft" ? N - 1 : 1)) % N;
    else if (k === "arrowup" || k === "arrowdown") { if (!e.repeat) remember(); setNote(cursor, constrain(s.d + (k === "arrowup" ? 1 : -1), L.MIN, topD())); }
    else if (k === "enter") { if (!e.repeat) { remember(); setKind(cursor, s.kind === L.REST); } }
    else if (k === "a" || k === "s") { if (!e.repeat) { remember(); const key = k === "a" ? "accent" : "slide"; setMark(cursor, key, s.kind === L.REST || !s[key]); } }
    else return;
    e.preventDefault(); keyed = true; tell(about(cursor));
  });
}

// ---------- the odds: one chain at a time, drawn as beads joined by strings ----------
let chain = L.CHAINS[2], from = 0, leaning = false;
const doorsOf = (group, items, pick) => {   // arrow keys and one tab stop, as a radio group should have
  group.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return;
    e.preventDefault(); const all = items(), d = all[(all.indexOf(document.activeElement) + by + all.length) % all.length]; pick(d); d.focus();
  });
  group.addEventListener("click", (e) => { const d = e.target.closest('[role="radio"]'); if (d) pick(d); });
};
const chosen = (all, on) => { for (const d of all) { d.setAttribute("aria-checked", d === on); d.tabIndex = d === on ? 0 : -1; } };
function oddsSheet() {
  const groups = [...new Set(L.CHAINS.map((c) => c.group))];
  $("chains").innerHTML = groups.map((g) => `<div class="chainrow"><span class="rk-label rk-dim">${g}</span><div class="rk-doors">${L.CHAINS.filter((c) => c.group === g).map((c) => `<button type="button" role="radio" data-id="${c.id}" aria-label="${g}, ${c.name}">${c.name}</button>`).join("")}</div></div>`).join("");
  const doors = () => [...$("chains").querySelectorAll('[role="radio"]')], beads = () => [...$("states").children];
  doorsOf($("chains"), doors, (d) => { chain = L.CHAINS.find((c) => c.id === d.dataset.id); from = 0; chosen(doors(), d); buildChain(); });
  doorsOf($("states"), beads, (d) => { from = +d.dataset.k; drawChain(); });
  chosen(doors(), doors().find((d) => d.dataset.id === chain.id)); buildChain();
  $("leans").addEventListener("input", (e) => {
    if (!leaning) { remember(); leaning = true; }
    const before = L.write(odds, throws, mode.scale.length); odds = L.lean(odds, chain.id, from, +e.target.dataset.k, e.target.value / 100);
    steps = L.follow(steps, before, L.write(odds, throws, mode.scale.length)); drawChain(e.target);
  });
  $("leans").addEventListener("change", () => { leaning = false; strum(); });
}
function buildChain() {
  const n = chain.states.length;
  $("states").innerHTML = chain.states.map((s, k) => `<button type="button" role="radio" data-k="${k}" style="left:${spot(k, n) * 100}%;top:58%">${s}</button>`).join("");
  $("leans").innerHTML = chain.states.map((s, k) => `<label class="leanrow"><span class="rk-label">${s}</span><input type="range" class="rk-slide" min="0" max="100" data-k="${k}"><output class="rk-figure"></output></label>`).join("");
  drawChain();
}
const spot = (k, n) => (n === 2 ? [0.27, 0.73][k] : [0.18, 0.5, 0.82][k]);
function drawChain(skip) {
  if (!$("states").children.length) return;
  const rowsOf = odds[chain.id], n = rowsOf.length, w = $("figure").clientWidth || 340, h = $("figure").clientHeight || 176, y = h * 0.58, R = 28;
  chosen([...$("states").children], $("states").children[from]);
  $("after").textContent = `after ${chain.states[from]}`;
  let out = "";
  const order = [...Array(n).keys()].filter((a) => a !== from).concat(from);   // the chosen state's strings are drawn last, on top
  for (const a of order) for (let b = 0; b < n; b++) {
    const p = rowsOf[a][b], xa = spot(a, n) * w, xb = spot(b, n) * w, on = a === from, ink = on ? "var(--rk-ink)" : "var(--rk-line)", sw = on ? 1 + p * 7 : 1 + p * 3;
    let d, tip;
    if (a === b) {   // back to itself: a loop on the outside of an end bead, above a middle one
      const mid = n === 3 && a === 1, out_ = a === 0 ? -1 : 1, cx = mid ? xa : xa + out_ * (R + 9), cy = mid ? y - R - 9 : y;
      d = `M${cx - 13} ${cy}a13 13 0 1 1 26 0a13 13 0 1 1 -26 0`; tip = null;
    } else {   // rightwards goes over, leftwards goes under
      const s = b > a ? -1 : 1, far = Math.abs(b - a) > 1, lift = far ? (s < 0 ? h * 0.98 : h * 0.62) : n === 2 ? h * 0.44 : h * 0.3, x1 = xa + (far ? 0 : -s * R * 0.5), x2 = xb - (far ? 0 : -s * R * 0.5), y1 = y + s * R * (far ? 0.8 : 0.5);
      d = `M${x1} ${y1}Q${(x1 + x2) / 2} ${y1 + s * lift * 0.9} ${x2} ${y1}`; tip = [(x1 + x2) / 2, y1 + s * lift * 0.45, -s];
    }
    if (p < 0.005) continue;
    out += `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${sw.toFixed(2)}"/>`;
    if (tip) { const k = 5 + sw * 0.6; out += `<path d="M${tip[0] - tip[2] * k} ${tip[1] - k}L${tip[0] + tip[2] * k} ${tip[1]}L${tip[0] - tip[2] * k} ${tip[1] + k}z" fill="${ink}"/>`; }
  }
  $("arcs").innerHTML = out;
  rowsOf[from].forEach((p, k) => {
    const row = $("leans").children[k], el = row.querySelector("input"), v = Math.round(p * 100);
    if (el !== skip) el.value = v; el.style.setProperty("--at", el.value + "%"); row.querySelector("output").textContent = v + "%";
    el.setAttribute("aria-label", `after ${chain.states[from]}, ${chain.states[k]}`); el.setAttribute("aria-valuetext", v + " percent");
  });
}
function liveChain(s) {
  if (!$("oddsheet").open) return;
  const heard = s && (chain.group === "each step" || (chain.group === "high part") === !!s.st.part);   // a part's odds only show when that part is heard
  [...$("states").children].forEach((b, k) => b.classList.toggle("live", !!heard && s.st[chain.id] === k));
}

// ---------- controls ----------
let saidAt = 0;
function say(text) { $("say").textContent = text; saidAt = pageNow(); }
function tell(text) { $("told").textContent = text; }
function controls() {
  boardEvents(); oddsSheet();
  const press = (id, fn) => $(id).addEventListener("click", fn), toggle = () => setPlaying(!playing);
  press("play", toggle); press("vary", pressVary); press("new", pressNew); press("back", pressBack);
  press("tune", () => $("sheet").showModal()); press("odds", () => { $("oddsheet").showModal(); drawChain(); });
  press("shut", () => $("sheet").close()); press("oddsshut", () => $("oddsheet").close());
  press("oddsreset", () => { remember(); const before = L.write(odds, throws, mode.scale.length); odds = L.odds(); steps = L.follow(steps, before, L.write(odds, throws, mode.scale.length)); drawChain(); strum(); });
  for (const id of ["sheet", "oddsheet"]) $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); });

  // These buttons say what is on; press for the next.
  const cycle = (id, what, name, next) => { const show = () => { $(id).textContent = name(); $(id).setAttribute("aria-label", `${what}: ${name()}. Press for the next`); }; press(id, () => { next(); show(); }); show(); };
  const first = () => preview(Math.max(0, steps.findIndex((s) => s.kind !== L.REST)));
  cycle("voice", "voice", () => AcidSound.VOICES[voice], () => { voice = (voice + 1) % AcidSound.VOICES.length; patches(); first(); });
  picker = ScalePicker.mount({ button: $("who"), start: mode.name, choose: (s) => { steps = L.refit(steps, mode.scale.length, s.scale.length); mode = s; strum(); } });
  const tempo = (by) => { bpm = constrain(bpm + by, 80, 160); $("bpm").value = bpm; document.documentElement.style.setProperty("--rk-bpm", bpm); if (ready) Audio.rk.master.tempo(bpm * speed); };
  if (Tilt.can) { $("tilt").hidden = false; press("tilt", pressTilt); }
  press("slower", () => tempo(-2)); press("faster", () => tempo(2)); tempo(0);
  $("drums").addEventListener("change", (e) => (drums = e.target.checked));
  const slide = (id, min, max, set) => { const go = () => { const v = +$(id).value; $(id).style.setProperty("--at", ((v - min) / (max - min)) * 100 + "%"); set(v); }; $(id).addEventListener("input", go); go(); };
  const filter = () => { if (pageNow() - patched > 0.03) patches(); };
  slide("tone", 0, 100, (v) => { tone = v / 100; filter(); }); slide("squelch", 0, 100, (v) => { squelch = v / 100; filter(); });
  for (const id of ["tone", "squelch"]) $(id).addEventListener("change", () => { patches(); if (!playing) first(); });
  slide("swing", 50, 75, (v) => { swing = v; $("swingout").value = v + "%"; });
  const doors = [...$("evolve").children], pick = (d) => { evolve = +d.dataset.v; chosen(doors, d); }; doorsOf($("evolve"), () => doors, pick); pick(doors[0]);
  window.addEventListener("keydown", (e) => {
    if (e.key !== " " || e.repeat || e.target.closest("button, input, a, dialog")) return;
    e.preventDefault(); toggle();
  });
}
