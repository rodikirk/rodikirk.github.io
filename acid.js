// acid: a bassline that writes itself, after acid-test for monome norns (Zack Scholl, github.com/schollz/acid-test).
//
// The line is one string, bent into sixteen steps: thin where there is a rest, heavy for a note, heavier for an accent.
// Its shape is the filter's: round while it is closed, square when it is open, ringing at the corners when it squelches.
// A bead runs along the string and sounds what it crosses. Where a step slides, the note is not struck again: the pitch
// runs along the string to the next one, as on a 303.
//
// Hands: pull the string anywhere off its notes, up and down for cutoff, left and right for resonance. Drag a note up or down.
// Tap it to make it louder, tap again to silence it, and again to bring it back. Stroke from one note to the next and they
// slide; the same stroke again parts them. vary and new change the line; back undoes any of it. Space plays and stops.
// On a phone, tilt makes the way it leans the speed of the tape.
//
// acid-line.js writes the notes and acid-sound.js holds the voices. This file is the clock, the string and the page.

const L = AcidLine, N = L.STEPS;
const LOOKAHEAD = 0.12, PER = 16, HISTORY = 200;   // PER: points of string to a step
const calm = matchMedia("(prefers-reduced-motion: reduce)");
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
let patched = 0, lean = 0, stale = false;   // lean: a finger on the string opens the filter a little, more the further off it lands. stale: the filter has moved and the sound has not been told
function patches() {
  const rk = Audio.rk; if (!rk || !ready) return;
  const t = pageNow(), wander = 0.6 * Math.sin(t * 0.53) + 0.4 * Math.sin(t * 1.31 + 1); patched = t; stale = false;
  const set = AcidSound.filter(Math.min(1, tone + lean), squelch, wander, speed); for (const k in set) rk.setInstrument(instrument(), k, set[k]);
}
function followFilter(t, dt) {
  let to = 0; for (const h of hands.values()) to = Math.max(to, h.note ? 0.04 + 0.2 * (h.off / NEAR) : 0.1 + 0.25 * Math.min(1, h.off / 200));
  const was = lean; lean = Math.abs(to - lean) < 0.004 ? to : lean + (to - lean) * (1 - Math.exp(-dt / (to > lean ? 0.03 : 0.22)));
  if (lean !== was) stale = true; if (stale && t - patched > 0.03) patches();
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
  sounding.push({ id, i, when, pitch: pitchOf(s) }); if (sounding.length > 4) sounding.shift();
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
    wound = 0; queue = []; head = null; stir(); hush(); rk.allNotesOff(KIT); $("now").textContent = ""; liveChain(null);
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
// Which lean is which speed is in tilt.js. The clock, the pitch, the envelopes and the filter all go by the one speed, and the echo follows the tempo, so it slides too.
let speed = 1, rousing = false, rest = 0, lastT = 0, sounding = [], bent = 0;   // rest: music left before the next step, kept while the tape is stopped. lastT: the last step handed over. rousing: the tape is winding up from a start
const bend = () => Math.max(-36, 12 * Math.log2(speed || 0.01));   // the speed, in semitones
function turnTape(t, dt) {
  if (wound || (rousing && (t < readyAt || waiting(t)))) return;   // it is already stopping, or not yet turning
  const want = Tilt.speed; let to = speed + (want - speed) * (1 - Math.exp(-dt / (rousing ? 0.11 : Tilt.MOTOR)));
  if (Math.abs(want - to) < 0.003) to = want; if (to < 0.05 && want < 0.05) to = 0; if (to === want) rousing = false;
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
function strum() { if (playing || !sound()) return; wake(); hush(); queue = []; left = N; startedAt = pageNow(); nextT = Math.max(startedAt + 0.06, readyAt); count = bar = 0; }

// ---------- the clock ----------
let playing = false, startedAt = 0, nextT = 0, count = 0, bar = 0, queue = [], head = null;
const waiting = (t) => !!Audio.rk && !Audio.running && t - startedAt < 1;   // the first tap is still starting the sound
function run(t) {
  if (!playing && !left && !wound) return;
  // Wait for the sound to start (but not for ever), so the opening notes are heard.
  if (waiting(t)) { nextT = t + 0.06; return; }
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
    if (e.end) { head = null; bead = 0; stir(); $("now").textContent = ""; continue; }
    head = e; e.gone = (t - e.T) * speed; const s = steps[e.i];
    if (s.kind !== L.REST) { if (!L.joins(steps, e.i) || s.slide) shake(e.i, s.accent ? 1.3 : 0.8); if (!pulling()) $("now").textContent = nameOf(s); picker.answer(pitchOf(s) - L.BASE, yOf(rowOf(e.i), place(s.d))); }
    liveChain(s);
  }
}
function setPlaying(on) {
  const slow = !on && playing && ready && Audio.running && clockOff !== null && !still;
  playing = on; left = 0; stir(); touched = true;
  if (slow) windDown();   // the line runs on while the tape slows
  else {
    wake(); queue = []; head = null; hush();
    // It goes on from where the bead stands, and the tape winds up to speed: the first notes come slow and low, and rise.
    if (on) { startedAt = pageNow(); nextT = Math.max(startedAt + 0.04, readyAt); count = Math.floor(bead) % N; bar = 0; speed = Math.min(speed, 0.3); rousing = true; }
    else { $("now").textContent = ""; liveChain(null); }
  }
  const s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "stop" : "play"); s.setAttribute("label", on ? "stop" : "play");
}

// ---------- where things are: one row of sixteen steps, or two rows of eight where the page is tall ----------
let cols = 16, rows = 1, cw = 1, area = { x: 0, w: 1 }, blocks = [], trayAt = 0;
function layout() {
  if (!tray) return;
  const low = tray.getBoundingClientRect().top, spine = document.querySelector("rk-spine")?.offsetWidth || 0; trayAt = low;
  const side = width > 720 ? 20 : constrain((width - 8 * 44) / 2, 5, 12); area = { x: spine + side, w: width - spine - side * 2 };
  const room = low - barH; cols = area.w / 16 >= 41 && room < area.w ? 16 : 8; rows = N / cols; cw = area.w / cols;
  const h = room / rows, pad = constrain(h * 0.18, 26, 100);
  blocks = Array.from({ length: rows }, (_, r) => ({ y: barH + r * h, h, pad }));
  Object.assign($("board").style, { left: spine + "px", top: barH + "px", width: width - spine + "px", height: room + "px" });
  strings = Array.from({ length: rows }, () => ({ u: new Float32Array(cols * PER + 1), v: new Float32Array(cols * PER + 1), side: 1 }));
  stir();
}
const rowOf = (i) => Math.floor(i / cols), stepX = (i) => area.x + (i % cols) * cw;
const place = (d) => (d - L.MIN) / (topD() - L.MIN);   // a note's height, 0 to 1
const yOf = (r, h) => blocks[r].y + blocks[r].pad + (1 - h) * (blocks[r].h - 2 * blocks[r].pad);

// ---------- the string ----------
// Its shape is what the filter does to a voltage that jumps from note to note. Closed, the corners go round; open, they are
// square. Squelch makes it overshoot and ring at every jump, as the sound does.
const LEAD = 0.42, THIN = 1.3, FAT = 5.5, ACCENTED = 14, SLID = 3.5;   // LEAD: how long before a step the string sets off for it
let strings = [], owed = 0, high = new Float32Array(N * PER + 1), wide = new Float32Array(N * PER + 1);
const eased = steps.map((s) => place(s.d)), fat = new Float32Array(N).fill(THIN), link = new Float32Array(N).fill(THIN);   // how thick each step is now, and the way into it
let shown = 0, shownAt = -9;   // on arrival the string is pulled once, and let go
const thick = (i) => { const s = steps[i], h = pressed(i), as = h ? h.next : s.kind === L.REST ? "rest" : s.accent ? "accent" : "note"; return (as === "rest" ? THIN : as === "accent" ? ACCENTED : FAT) + (h || i === hover ? 1.5 : 0); };
const pressed = (i) => { for (const h of hands.values()) if (h.note && !h.way && h.i === i && pageNow() - h.t0 < HOLD) return h; };
const soft = (x) => { x = constrain(x, 0, 1); return x * x * (3 - 2 * x); };
function bendString() {
  const w = (0.24 + 0.7 * constrain(tone + lean + 0.4 * shown, 0, 1)) * (12 / PER), z = 1 - 0.74 * constrain(squelch + 0.2 * shown, 0, 1);
  let y = eased[N - 3], s = 0;
  for (let j = -2 * PER; j <= N * PER; j++) {
    const to = eased[(Math.floor(j / PER + LEAD) + N) % N];
    for (let k = 0; k < 4; k++) { s += (w * w * (to - y) - 2 * z * w * s) / 4; y += s / 4; }
    if (j < 0) continue;
    const i = Math.min(N - 1, Math.floor(j / PER)), f = j / PER - i, on = soft((f + 0.06) / 0.14) * (1 - soft((f - 0.5) / 0.14)), into = f > 0.5 ? link[(i + 1) % N] * soft((f - 0.46) / 0.1) : link[i] * (1 - soft((f - 0.03) / 0.1));
    high[j] = y; wide[j] = Math.max(THIN + (fat[i] - THIN) * on, into, THIN);
  }
}
function shake(i, amp) {
  const s = strings[rowOf(i)]; stir(); if (!s || calm.matches) return;
  const at = ((i % cols) + 0.35) * PER, top = 4.5 * amp * (s.side = -s.side);
  for (let j = 1; j < s.v.length - 1; j++) s.v[j] += top * Math.exp(-(((j - at) / 4.3) ** 2));
}
// The string goes with a finger that pulls it, and springs back when let go. Gives whether anything still moves.
function moveStrings(dt, t) {
  let most = 0; owed = Math.min(owed + dt, 0.1);
  const k = (t - shownAt) / 0.7, showing = k >= 0 && k < 1 && !calm.matches; shown = showing ? Math.sin(k * Math.PI * 0.5) : shown * Math.exp(-dt * 9);
  while (owed >= 1 / 120) { owed -= 1 / 120; strings.forEach((s, r) => {
    const { u, v } = s, n = v.length - 1;
    for (let j = 1; j < n; j++) v[j] = (v[j] + 0.38 * (u[j - 1] + u[j + 1] - 2 * u[j]) - 0.03 * u[j]) * 0.965;
    for (let j = 1; j < n; j++) u[j] += v[j] * 0.33;
    if (calm.matches) return;
    for (const h of hands.values()) if (h.r === r && h.pull) hold(s, h.at, h.pull);
    if (showing && r === 0) hold(s, cols * PER * 0.45, -26 * shown);
  }); }
  for (const { u, v } of strings) for (let j = 0; j < u.length; j++) most = Math.max(most, Math.abs(u[j]) + Math.abs(v[j]));
  const f = calm.matches ? 1 : 1 - Math.exp(-dt * 22);
  for (let i = 0; i < N; i++) for (const [now, to, unit] of [[eased, place(steps[i].d), 300], [fat, thick(i), 1], [link, L.joins(steps, i) ? (steps[i].slide && steps[i].d !== steps[(i + N - 1) % N].d ? SLID : FAT) : THIN, 1]]) {
    const by = to - now[i]; if (Math.abs(by) * unit < 0.05) now[i] = to; else { now[i] += by * f; most = 1; }
  }
  if (most < 0.03) for (const { u, v } of strings) { u.fill(0); v.fill(0); }
  return most >= 0.03 || showing || shown > 0.01;
}
function hold(s, c, pull) { for (let j = Math.max(1, Math.floor(c - 3 * PER)); j < Math.min(s.u.length - 1, c + 3 * PER); j++) { const w = Math.exp(-(((j - c) / (0.9 * PER)) ** 2)); s.u[j] = s.u[j] * (1 - w) + pull * w; s.v[j] *= 1 - w; } }
const pointAt = (j, r) => { const first = r * cols * PER; return [area.x + ((j - first) / PER) * cw, yOf(r, high[j]) + strings[r].u[j - first]]; };
function lineAt(p) { const r = Math.min(rows - 1, rowOf(p)), j = Math.min(p * PER, N * PER - 0.001), k = Math.floor(j), a = pointAt(k, r), b = pointAt(Math.min(k + 1, (r + 1) * cols * PER), r), f = j - k; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }

// What is on screen now, as plain lines and dots.
function outline() {
  bendString(); const n = cols * PER, by = Math.ceil(n / 118), [x, y] = lineAt(bead);
  return { dots: [[x, y, 10]], lines: blocks.map((_, r) => { const out = []; for (let j = 0; j < n; j += by) out.push(...pointAt(r * n + j, r)); out.push(...pointAt(r * n + n, r)); return out; }) };
}

// ---------- p5 ----------
let tray, last = 0, played = 0, awake = 0;   // played: where the tape had got to at the last frame. awake: nothing is drawn after this while nothing moves
function stir() { awake = pageNow() + 4; }   // long enough for the creature to stop shaking

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves
  const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true");
  tray = document.querySelector(".tray");
  chrome(); controls(); layout(); sound();   // the voice is loaded and the room is set before the first touch
  if (document.fonts) document.fonts.ready.then(layout);
  last = pageNow();
  // No instructions: until someone touches it, the string is pulled and let go, without sound.
  for (const ms of [600, 9000]) setTimeout(() => { if (!touched) { shownAt = pageNow(); stir(); } }, ms);
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

function draw() {
  const t = pageNow(), dt = Math.min(0.1, t - last); last = t;
  // An iPhone can change the size of the page without saying so, and the tray grows when its letters load.
  if (width !== innerWidth || height !== innerHeight) windowResized(); else if (Math.abs(tray.getBoundingClientRect().top - trayAt) > 0.5) layout();
  if (Audio.ctx && Audio.running) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  if (saidAt && t - saidAt > 3) { $("say").textContent = ""; saidAt = 0; }
  turnTape(t, dt); run(t); followFilter(t, dt);
  const at = tape(t); if (head) head.gone += Math.max(0, at - played) * speed; played = at; settle(at);
  const moving = moveStrings(dt, t);
  if (head) { const go = calm.matches ? 0.3 : constrain(head.gone / head.step, 0, 1); bead = head.i + go * 0.999; }
  if (!moving && !playing && !wound && !queue.length && !hands.size && t > awake) return;
  bendString();
  const x = drawingContext, f = theme(); x.globalAlpha = 1; x.fillStyle = f.bg; x.fillRect(0, 0, width, innerHeight); picker.draw();
  // Straight onto the canvas: one shape, as thick at each point as the note there is loud.
  x.fillStyle = f.fg;
  for (let r = 0; r < rows; r++) {
    const first = r * cols * PER, n = cols * PER, under = []; let [px, py] = pointAt(first, r), [qx, qy] = [px, py];
    x.beginPath();
    for (let j = 0; j <= n; j++) {
      const [nx, ny] = j < n ? pointAt(first + j + 1, r) : [qx, qy], ax = nx - px, ay = ny - py, k = wide[first + j] / 2 / (Math.hypot(ax, ay) || 1);
      x.lineTo(qx + ay * k, qy - ax * k); under.push(qx - ay * k, qy + ax * k); px = qx; py = qy; qx = nx; qy = ny;
    }
    for (let k = under.length - 2; k >= 0; k -= 2) x.lineTo(under[k], under[k + 1]);
    x.closePath(); x.fill();
    x.beginPath(); for (let j = 0; j <= n; j++) if (wide[first + j] > 2.5) { const [cx, cy] = pointAt(first + j, r); x.moveTo(cx, cy); x.arc(cx, cy, wide[first + j] / 2, 0, TWO_PI); } x.fill();   // round where it turns
  }
  if (keyed) { const b = blocks[rowOf(cursor)]; x.strokeStyle = f.fg; x.lineWidth = 2; x.strokeRect(stepX(cursor) + 2, b.y + 6, cw - 4, b.h - 12); }
  // The bead: the one spot-coloured thing. It runs along the string, sits small on a rest, and waits where it stopped.
  const s = steps[Math.floor(bead) % N], [bx, by] = lineAt(bead), big = !head || s.kind === L.REST ? 6 : s.accent ? 13 : 10;
  girth += (big - girth) * (1 - Math.exp(-dt * 30)); x.fillStyle = f.spot; x.beginPath(); x.arc(bx, by, girth, 0, TWO_PI); x.fill();
}
let bead = 0, girth = 6;   // where on the string the bead is, in steps, and how big

// ---------- hands ----------
// On a note: up and down moves it, a tap goes round louder, silent and back, and a stroke on to the next note joins them.
// Anywhere else you have hold of the whole string: up opens the filter, right makes it squelch. Every finger is its own hand.
const pulling = () => [...hands.values()].some((h) => h.way === "filter");
const hands = new Map(), HOLD = 0.6, NEAR = 30;   // HOLD: a finger down longer than this only listened. NEAR: how near a note is on it
let hover = -1, cursor = 0, keyed = false, touched = false;
function where(x, y) {
  let r = 0; while (r < rows - 1 && y > blocks[r + 1].y) r++;
  const p = constrain((x - area.x) / cw, 0, cols - 0.001), i = r * cols + Math.floor(p), at = r * cols + p;
  const off = Math.min(Math.abs(y - lineAt(i + 0.4)[1]), Math.abs(y - lineAt(at)[1])), b = blocks[r];
  return { r, i, at: p * PER, off, note: off < NEAR, h: 1 - (y - b.y - b.pad) / (b.h - 2 * b.pad) };
}
const toPlace = (h) => constrain(Math.round(L.MIN + h * (topD() - L.MIN)), L.MIN, topD());
function setKind(i, on) { const s = steps[i]; s.kind = s.st[s.st.part ? "highNote" : "lowNote"] = on ? L.NEW : L.REST; shake(i, on ? 0.8 : 0.4); }
function setNote(i, d) { const s = steps[i]; if (s.kind === L.REST) setKind(i, true); s.d = d; shake(i, 0.3); }
function setMark(i, key, on) { const s = steps[i]; if (s.kind === L.REST && on) setKind(i, true); s[key] = on; s.st[key] = +on; shake(i, 0.6); }   // on a rest it brings the note back
const nextOf = (s) => (s.kind === L.REST ? "note" : s.accent ? "rest" : "accent");
function setAs(i, as) { setKind(i, as !== "rest"); setMark(i, "accent", as === "accent"); }
function setSlide(i, on) { if (on) { const p = (i + N - 1) % N; if (steps[p].kind === L.REST) setKind(p, true); } setMark(i, "slide", on); }
const about = (i) => { const s = steps[i]; return `step ${i + 1}, ${s.kind === L.REST ? "rest" : nameOf(s) + (s.accent ? ", accent" : "") + (s.slide ? ", slide" : "")}`; };
const filterSays = () => `cutoff ${Math.round(tone * 100)}, resonance ${Math.round(squelch * 100)}`;
// The two slides and the line are the same filter: move one and the other follows.
function toSlides() { for (const [id, v] of [["cutoff", tone], ["resonance", squelch]]) { const at = Math.round(v * 100); $(id).value = at; $(id).style.setProperty("--at", at + "%"); } }

// While the line is stopped, a note sounds under the finger for as long as it is there, and bends with it.
function sing(h, seconds) {
  const rk = sound(), s = steps[h.i]; if (!rk || playing) return;
  if (left || wound) { left = 0; queue = []; head = null; hush(); }
  wake(); const gone = h.note && h.next === "rest";
  const velocity = !h.note ? 0.5 + 0.2 * Math.min(1, h.off / 160) : h.next === "accent" ? AcidSound.ACCENT : gone ? 0.5 : AcidSound.PLAIN;
  h.id = rk.nextId(); h.sang = pageNow(); picker.answer(pitchOf(s) - L.BASE, h.y);
  rk.note({ id: h.id, strip: ACID, instrument: instrument(), pitch: pitchOf(s) + bend(), velocity, when: Audio.running && readyAt > h.sang ? rk.now() + readyAt - h.sang : undefined, duration: gone ? 0.05 : seconds || 8 });
}
// The note under the finger goes to another pitch, by way of all those between. Playing, so does the step if it is the one sounding.
function glide(h, i) {
  const rk = Audio.rk, s = steps[i], to = pitchOf(s) + bend(); if (!rk) return;
  if (h.id && !playing) rk.noteSet(h.id, "pitch", to, 0.03);
  else for (const n of sounding) if (n.i === i && head && head.i === i) { n.pitch = pitchOf(s); rk.noteSet(n.id, "pitch", to, 0.03); }
  $("now").textContent = nameOf(s); picker.answer(pitchOf(s) - L.BASE, h.y);
}
const edit = (h) => { if (!h.edited) { h.edited = true; remember(); } };
function boardEvents() {
  const el = $("board");
  el.addEventListener("pointerdown", (e) => {
    if (e.button || picker.open) return;   // a tap outside the pop-up only closes it
    stir(); touched = true; keyed = false; shownAt = -9; hover = -1;
    const p = where(e.clientX, e.clientY), h = { ...p, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, t0: pageNow(), way: null, pull: 0, id: 0 };
    try { el.setPointerCapture(e.pointerId); } catch (x) {}
    h.next = nextOf(steps[h.i]); hands.set(e.pointerId, h); cursor = h.i; shake(h.i, 0.5);
    // On a phone the very first touch can only sound as it lifts.
    if (Audio.running) sing(h); else h.late = true;
  });
  el.addEventListener("pointermove", (e) => {
    const h = hands.get(e.pointerId);
    if (!h) { if (e.pointerType === "mouse") { const p = where(e.clientX, e.clientY), i = p.note ? p.i : -1; if (i !== hover) { hover = i; el.style.cursor = i < 0 ? "grab" : "pointer"; stir(); } } return; }
    const x = e.clientX, y = e.clientY, dx = x - h.x, dy = y - h.y;
    if (!h.way) { if (Math.hypot(dx, dy) < 7) return; h.way = !h.note ? "filter" : Math.abs(dx) > Math.abs(dy) ? "join" : "bend"; h.grab = place(steps[h.i].d) - h.h; h.col = h.i % cols; }
    if (h.way === "filter") {
      tone = constrain(tone - (y - h.py) / Math.min(320, trayAt - barH), 0, 1); squelch = constrain(squelch + (x - h.px) / Math.min(420, area.w * 0.8), 0, 1);
      stale = true; h.at = where(x, y).at; h.pull = constrain(dy * 0.5, -34, 34); $("now").textContent = filterSays(); toSlides();
    } else if (h.way === "bend") {
      const b = blocks[h.r], to = 1 - (y - b.y - b.pad) / (b.h - 2 * b.pad) + h.grab, d = toPlace(to), s = steps[h.i];
      if (d !== s.d || s.kind === L.REST) { edit(h); setNote(h.i, d); glide(h, h.i); }
      h.at = (h.i % cols + 0.35) * PER; h.pull = constrain((place(d) - to) * (b.h - 2 * b.pad), -16, 16);
    } else {
      // Past the last note of a row the stroke goes on into the next row, and before the first it comes from the one above.
      const p = (x - area.x) / cw, col = p > cols - 0.25 ? cols : p < 0.2 ? -1 : constrain(Math.floor(p), 0, cols - 1);
      while (h.col !== col) {
        const up = col > h.col, into = (h.r * cols + h.col + (up ? 1 : 0) + N) % N; h.col += up ? 1 : -1;
        edit(h); if (h.on === undefined) h.on = !(steps[into].slide && L.joins(steps, into)); setSlide(into, h.on);
        glide(h, up ? into : (into + N - 1) % N);
      }
    }
    h.px = x; h.py = y;
  });
  const done = (e) => {
    const h = hands.get(e.pointerId); if (!h) return; hands.delete(e.pointerId); stir();
    const rk = Audio.rk, lifted = e.type === "pointerup";
    if (h.late && lifted) sing(h, 0.2); else if (h.id && rk) rk.noteOff(h.id, rk.now() + Math.max(0.02, 0.09 - (pageNow() - h.sang)));
    if (lifted && h.note && !h.way && pageNow() - h.t0 < HOLD) { edit(h); setAs(h.i, h.next); }
    if (!playing) setTimeout(() => !hands.size && !playing && !queue.length && ($("now").textContent = ""), 900);
  };
  for (const type of ["pointerup", "pointercancel"]) el.addEventListener(type, done);
  el.addEventListener("pointerleave", () => { if (hover >= 0) { hover = -1; stir(); } });
  el.addEventListener("focus", () => { keyed = el.matches(":focus-visible"); stir(); }); el.addEventListener("blur", () => { keyed = false; stir(); });
  el.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), s = steps[cursor], way = { arrowup: 1, arrowdown: -1, arrowright: 1, arrowleft: -1 }[k], along = k === "arrowleft" || k === "arrowright";
    const change = (fn) => { if (!e.repeat) remember(); fn(); preview(cursor); };
    let says = "";
    if (way && e.shiftKey) { if (along) squelch = constrain(squelch + way * 0.05, 0, 1); else tone = constrain(tone + way * 0.05, 0, 1); stale = true; toSlides(); $("now").textContent = says = filterSays(); if (!e.repeat) preview(cursor); }
    else if (along) cursor = (cursor + way + N) % N;
    else if (way) change(() => setNote(cursor, constrain(s.d + way, L.MIN, topD())));
    else if (e.repeat) return;
    else if (k === "enter") change(() => setKind(cursor, s.kind === L.REST));
    else if (k === "a") change(() => setMark(cursor, "accent", s.kind === L.REST || !s.accent));
    else if (k === "s") change(() => setSlide(cursor, s.kind === L.REST || !s.slide));
    else return;
    e.preventDefault(); touched = keyed = true; stir(); tell(says || about(cursor));
  });
  // Another tab, or a call: no finger is still down when it comes back.
  document.addEventListener("visibilitychange", () => { stir(); if (document.hidden) { if (playing) setPlaying(false); for (const h of hands.values()) if (h.id && Audio.rk) Audio.rk.noteOff(h.id); hands.clear(); } });
  document.addEventListener("rk-field", stir);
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
    steps = L.follow(steps, before, L.write(odds, throws, mode.scale.length)); drawChain(e.target); stir();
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
  const press = (id, fn) => $(id).addEventListener("click", () => { touched = true; stir(); fn(); }), toggle = () => setPlaying(!playing);
  press("play", toggle); press("vary", pressVary); press("new", pressNew); press("back", pressBack);
  press("tune", () => $("sheet").showModal()); press("odds", () => { $("sheet").close(); $("oddsheet").showModal(); drawChain(); });
  press("shut", () => $("sheet").close()); press("oddsshut", () => $("oddsheet").close());
  press("oddsreset", () => { remember(); const before = L.write(odds, throws, mode.scale.length); odds = L.odds(); steps = L.follow(steps, before, L.write(odds, throws, mode.scale.length)); drawChain(); strum(); });
  for (const id of ["sheet", "oddsheet"]) $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); });

  // These buttons say what is on; press for the next.
  const cycle = (id, what, name, next) => { const show = () => { $(id).textContent = name(); $(id).setAttribute("aria-label", `${what}: ${name()}. Press for the next`); }; press(id, () => { next(); show(); }); show(); };
  const first = () => preview(Math.max(0, steps.findIndex((s) => s.kind !== L.REST)));
  cycle("voice", "voice", () => AcidSound.VOICES[voice], () => { voice = (voice + 1) % AcidSound.VOICES.length; patches(); first(); });
  picker = ScalePicker.mount({ button: $("who"), start: mode.name, choose: (s) => { steps = L.refit(steps, mode.scale.length, s.scale.length); mode = s; stir(); strum(); } });
  const tempo = (by) => { bpm = constrain(bpm + by, 80, 160); $("bpm").value = bpm; document.documentElement.style.setProperty("--rk-bpm", bpm); if (ready) Audio.rk.master.tempo(bpm * speed); };
  if (Tilt.can) { $("tilt").hidden = false; press("tilt", pressTilt); if (window.tiltOn) pressTilt().then(() => say("")); }   // it was on in the sketch before this one
  press("slower", () => tempo(-2)); press("faster", () => tempo(2)); tempo(0);
  $("drums").addEventListener("change", (e) => (drums = e.target.checked));
  const slide = (id, min, max, set) => { const go = () => { const v = +$(id).value; $(id).style.setProperty("--at", ((v - min) / (max - min)) * 100 + "%"); set(v); }; $(id).addEventListener("input", go); go(); };
  slide("cutoff", 0, 100, (v) => { tone = v / 100; stale = true; stir(); }); slide("resonance", 0, 100, (v) => { squelch = v / 100; stale = true; stir(); });
  for (const id of ["cutoff", "resonance"]) $(id).addEventListener("change", () => { patches(); if (!playing) first(); });
  slide("swing", 50, 75, (v) => { swing = v; $("swingout").value = v + "%"; });
  const doors = [...$("evolve").children], pick = (d) => { evolve = +d.dataset.v; chosen(doors, d); }; doorsOf($("evolve"), () => doors, pick); pick(doors[0]);
  window.addEventListener("keydown", (e) => {
    if (e.key !== " " || e.repeat || e.target.closest("button, input, a, dialog")) return;
    e.preventDefault(); toggle();
  });
}
