// cells: Conway's Game of Life as a sequencer, after zellen for monome norns (Sven Arweiler,
// github.com/sarweiler/zellen). The idea is his; this is written from scratch for the web.
//
// The board is a set of strings. A living cell is a bead on a string. Each generation, the cells that were
// just born (in "reborn", also those with exactly three neighbours) are played one after another, a sixteenth
// each, sweeping left to right. When the last has sounded the next generation is worked out and played.
// So the length of every phrase is the number of births, and the pattern writes the tune.
//
// Pitch: right is higher, up is higher, in steps of the scale you choose (scales.js). The first note of each generation
// also gets a bass note, chosen from the cell's column over its row, as zellen's second voice is.
// The board wraps round at every edge, so a glider never leaves.
//
// Loud and soft: nothing is thrown at random. Wheels of different lengths turn under the notes, and a note is loud where
// a wheel has an accent and loudest where they meet (see "the accents").
//
// Hands: touch an empty place to put a bead on the string, touch a bead to take it off. Drag to draw beads, or to sweep them
// away; a quick sweep is a wide one. A quicker drag is louder and brighter, and so is a touch near the string. While a finger is
// on the board the generation waits for it, and goes round again. Touch the space beside the board to strum what is on it.
// Play winds the sound up as a tape does, and stop lets it run down (see "starting and stopping").

const DEAD = 0, ALIVE = 1, BORN = 2, REBORN = 3, DYING = 4;
const lives = (s) => s === ALIVE || s === BORN || s === REBORN;
const CELL = 44, LOOKAHEAD = 0.15, POINTS = 72, TAU = Math.PI * 2, HISTORY = 256;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sideways = matchMedia("(orientation: landscape) and (max-height: 480px)");
const wall = () => performance.now() / 1000, now = () => wall() - Tilt.lag;   // now: tape time, which slows and stops with the tape
const $ = (id) => document.getElementById(id);

// ---------- sound: rk-sound's presets, struck and plucked ----------
RK_SOUND_OPTIONS.strips = 3;   // strip 0 is the site's own
const VOICE = 1, BASS = 2;
// Notes are left to ring. `voices` is how many can overlap: the engine has 16 plucked strings and 24 of the struck kind,
// shared with the bass (4) and the menu's strings. Leave two over: a note that finds every one busy is lost. `hold` is how long the key is down and `ring` the decay, in seconds, as [high notes, low notes].
// `up` lifts a small instrument to where it speaks, in semitones: low down, a phone would play none of it.
// Cells already near the top stay where they are, so nothing gets piercing.
const VOICES = [
  { name: "string", id: "harp", voices: 10, hold: [8, 8], ring: [2.4, 4], level: 1 },
  { name: "wood", id: "kalimba", voices: 20, up: 12, hold: [2, 2], level: 1 },
  { name: "bell", id: "music-box", voices: 22, up: 12, hold: [3, 3], level: 1 },
  { name: "keys", id: "felt-keys", voices: 20, hold: [0.9, 1.8], level: 1 },
  { name: "vibes", id: "vibes", voices: 20, hold: [1, 1.8], level: 1 },
];
let voice = 0, swing = 54;   // swing: where the second of each pair of sixteenths falls. 50 is straight, 67 a triplet
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) {
    ready = true;
    for (const v of VOICES) rk.loadPreset(v.id).then((p) => rk.loadInstrument({ ...p, voices: v.voices }));
    rk.loadPreset("upright-bass");
    // A dotted-eighth tape echo that bounces and darkens, into a long plate with its lows kept clear, all through warm tape.
    rk.master.tempo(bpm);
    rk.master.delay({ sync: 0.75, feedback: 0.42, tone: 2200, pingpong: 0.7, level: 1 });
    rk.master.reverb({ size: 1.1, decay: 2.8, damp: 4800, predelay: 0.02, lowcut: 200, level: 1 });
    rk.master.tape({ drive: 0.4, wow: 0.1, flutter: 0.05 });
    rk.strip(VOICE).sends({ room: 0.08, reverb: 0.26, delay: 0.26 });
    rk.strip(BASS).use("upright-bass").sends({ room: 0.12, reverb: 0.05 });
    rk.param("strip.aux.target", 1, VOICE);   // a note's own send goes to the plate
    setLevel(rk);
  }
  return rk;
}
function setLevel(rk) { rk.strip(VOICE).gain(VOICES[voice].level); }
let clockOff = null;   // audio clock minus page clock, smoothed, so notes land on the grid and not on the frame
// The creature in the corner is the scale. A step right is the next note of it. A step up is too, but in a scale of seven it
// is the one after, a third: so neighbours still sound well together, and the board still spans four octaves.
const LOW = 38;   // D2
let picker, scale = Scales.named("pent minor").scale;
const pitchAt = (k) => { const n = (k % C) + (R - 1 - Math.floor(k / C)) * (scale.length > 6 ? 2 : 1); return LOW + 12 * Math.floor(n / scale.length) + scale[n % scale.length]; };
// far: softer and deeper in the plate, for dying cells and for beads taken away. bright: 0 to 1, for a string that is touched.
const panOf = (k) => (C > 1 ? ((k % C) / (C - 1) - 0.5) * 0.9 : 0);
function noteAt(k, vel, T, far = mode === "dying", bright) { play(pitchAt(k), panOf(k), vel, T, far, bright); }
function play(at, pan, vel, T, far, bright) {
  const rk = sound(); if (!rk) return;
  const v = VOICES[voice], pitch = at + (at > 82 ? 0 : v.up || 0), low = constrain((66 - pitch) / 24, 0, 1), between = ([a, b]) => a + (b - a) * low;
  rk.note({ strip: VOICE, instrument: v.id, pitch, velocity: far ? vel * 0.8 : vel, duration: between(v.hold), decay: v.ring && between(v.ring), send: far ? 0.2 : 0, pan, bright, when: T === undefined ? undefined : T + clockOff });
}
function bassAt(k, T, vel = 0.7) {
  const rk = sound(); if (!rk) return;
  const deg = Math.floor(((k % C) + 1) / (Math.floor(k / C) + 1)) % scale.length;
  rk.note({ strip: BASS, instrument: "upright-bass", pitch: LOW + scale[deg], velocity: vel, duration: 3, when: T + clockOff });
}

// ---------- the board ----------
// `cellsNow` is the generation the sequencer is on; `shown` is what the eye sees. The sequencer runs a tenth of a
// second ahead so the sound is on time, and what it does is put in `queue` for the picture to do at that moment.
let C = 0, R = 0, cellsNow = new Uint8Array(0), shown = cellsNow, size = new Float32Array(0);
let box = { x: 0, y: 0, w: 1, h: 1 }, cw = 1, ch = 1;
let past = [], queue = [], turns = 0;   // turns: how many times the pattern has changed
let mode = "born", order = "up", bpm = 88, hold = false;

function evolve(b, c, r) {
  const out = new Uint8Array(c * r);
  for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && lives(b[((y + dy + r) % r) * c + ((x + dx + c) % c)])) n++;
    const k = y * c + x;
    out[k] = lives(b[k]) ? (n === 3 ? REBORN : n === 2 ? ALIVE : DYING) : n === 3 ? BORN : DEAD;
  }
  return out;
}
const sounds = (s, m = mode) => (m === "dying" ? s === DYING : s === BORN || (m === "reborn" && s === REBORN));

// A pattern that has stopped changing, with nothing left in it that this mode plays, will be silent for good.
function settled(b) { const n = evolve(b, C, R); return n.every((s, k) => lives(s) === lives(b[k]) && !sounds(s)); }

// A new pattern is auditioned before it is shown: of a few dozen random ones, keep the one that goes on
// longest before it dies or repeats itself, with phrases that are not too long.
function cast(c, r) {
  let best = null, top = -1; const until = performance.now() + 30;
  for (let i = 0; i < 60 && (i < 6 || performance.now() < until) && top < 120; i++) {
    const b = new Uint8Array(c * r), density = 0.12 + Math.random() * 0.18, mirror = Math.random() < 0.4;
    for (let y = 0; y < r; y++) for (let x = 0; x < (mirror ? Math.ceil(c / 2) : c); x++) if (Math.random() < density) { b[y * c + x] = BORN; if (mirror) b[y * c + c - 1 - x] = BORN; }
    const seen = new Set(); let g = b, life = 0, notes = 0;
    while (life < 160) {
      const key = g.map((s) => (lives(s) ? 1 : 0)).join(""); if (seen.has(key) || !key.includes("1")) break;
      seen.add(key); for (const s of g) if (sounds(s)) notes++;
      g = evolve(g, c, r); life++;
    }
    const mean = notes / Math.max(1, life), score = life * Math.min(1, 14 / Math.max(1, mean));
    if (score > top) { top = score; best = b; }
  }
  return best;
}

function remember() { past.push(cellsNow); if (past.length > HISTORY) past.shift(); $("back").disabled = false; }
function show(b) { cellsNow = b; shown = b.slice(); queue = []; seq = null; due.fill(0); wake(); }

// The accents: a polymeter that evolves (accents.js). The number of living cells picks what comes next.
let accents = Accents.make();

// ---------- the sequencer ----------
let playing = false, wanted = false, startedAt = 0, nextT = 0, count = 0, seq = null;
function phrase(b) {
  const list = [];
  for (let x = 0; x < C; x++) for (let y = R - 1; y >= 0; y--) if (sounds(b[y * C + x])) list.push(y * C + x);
  if (order === "down") list.reverse();
  if (order === "random") for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return { list, i: 0, first: true };
}
function tick(T) {
  const vel = accents.lean(count, cellsNow.reduce((n, s) => n + (lives(s) ? 1 : 0), 0));
  if (!seq) seq = phrase(cellsNow);
  if (seq.i >= seq.list.length) {
    const kept = hold || fingers.size > 0;   // a hand on the board holds it still
    if (!kept) {
      remember(); cellsNow = evolve(cellsNow, C, R); turns++;
      queue.push({ T, board: cellsNow.slice() });
    }
    seq = phrase(cellsNow);
    if (!seq.list.length) {   // nothing to play: a rest, or the end
      if (!kept && settled(cellsNow)) { queue.push({ T, stop: true }); playing = false; }
      return;
    }
  }
  const k = seq.list[seq.i];
  noteAt(k, vel, T);
  if (seq.first) { bassAt(k, T, 0.5 + vel * 0.3); seq.first = false; }
  queue.push({ T, k, vel });
  // Drunk: mostly forward, sometimes a step back.
  seq.i += order === "drunk" && seq.i > 0 && Math.random() < 0.32 ? -1 : 1;
}
function run(t) {
  if (!playing) return;
  // The first tap is still starting the sound: wait for it (but not for ever), so the opening notes are heard.
  if (Audio.rk && !Audio.running && t - startedAt < 1) { nextT = t + 0.03; return; }
  if (waiting) { waiting = false; reel.up(); }
  const step = 60 / bpm / 4;
  // After a stall or a hidden tab, skip the steps that were missed, so the beat stays where it was.
  if (nextT < t - 0.1) { const missed = Math.ceil((t + 0.01 - nextT) / step); nextT += missed * step; for (let i = 0; i < missed && i < 64; i++) accents.lean(count + i, 0); count += missed; }
  while (playing && nextT - t < LOOKAHEAD) { tick(nextT + (count % 2 ? ((swing - 50) / 50) * step : 0)); nextT += step; count++; }
}
function settle(t) {
  while (queue.length && queue[0].T <= t) {
    const e = queue.shift();
    if (e.board) shown = e.board;
    else if (e.stop) { halt(); say(shown.some(lives) ? "The pattern has settled. Press play for a new one." : "The last cell has died. Press play for a new pattern."); }
    else strike(e.k, e.vel ?? 0.7);
  }
}
let head = null;   // the bead that is sounding: the one spot-coloured thing on the board
function strike(k, amp) { head = { k, t: now(), amp }; answer(k); pluckString(Math.floor(k / C), ((k % C) + 0.5) / C, 0.25 + amp); }
const answer = (k) => picker.answer(pitchAt(k) - LOW, box.y + (Math.floor(k / C) + 0.5) * ch);

// ---------- starting and stopping: like tape ----------
// Play winds the sound up to pitch. Stop lets it run down, echo and all, and the clock and the strings' beads with it, since all of
// them count tape time. Once it is still, what was ringing is put away out of hearing and the tape runs again, ready for a finger.
// With the tilt on, the tape belongs to the tilt: then the notes stop coming and the last ones ring out.
let waiting = false;   // play was pressed, and the first note is still to come
const reel = {
  is: "", t: 0, quiet: false,
  hide(on) { if (on !== this.quiet) Audio.rk.master.gain((this.quiet = on) || Audio.muted ? 0 : 0.8); },   // 0.8 is the site's level: see setMuted in rk-sound
  go(is) { this.is = is; this.t = wall(); wake(); },
  up() { if (!Audio.running) return; this.ready(); if (!Tilt.on) { Audio.rk.speed(0.4, 0); this.go("up"); } },
  down() { if (!Audio.running || Tilt.on) return false; Audio.rk.speed(0, 0.16); this.go("down"); return true; },
  // A finger or a new start: be able to be heard at once.
  ready() { if (this.is === "down") halt(); if (this.is === "away") { this.hide(false); this.is = ""; } },
  // Play again while it was still running down.
  caught() { if (this.is !== "down") return false; Audio.rk.speed(Tilt.speed, 0.11); this.hide(false); this.is = ""; return true; },
  step() {
    if (!this.is) return; const rk = Audio.rk, age = wall() - this.t; wake();
    if (this.is === "up" && age > 0.02) { rk.speed(Tilt.speed, 0.11); this.is = ""; }   // a moment later, or the slow start is never heard
    else if (this.is === "down") { if (rk.tapeSpeed < 0.1) this.hide(true); if (rk.tapeSpeed < 0.02 || age > 1.2) halt(); }
    else if (this.is === "away" && age > 2.5) this.ready();
  },
  still() { if (this.is !== "down") return; const rk = Audio.rk; this.hide(true); rk.allNotesOff(); rk.speed(Tilt.speed, 0); this.go("away"); },
};

// ---------- the strings ----------
let strings = [], owed = 0;
function pluckString(y, at, amp) {
  const s = strings[y]; if (!s) return; wake();
  s.heat = 1; if (calm.matches) return;
  const top = Math.min(9, ch * 0.16) * amp * (s.side = -s.side);
  for (let j = 1; j < POINTS - 1; j++) s.v[j] += top * Math.exp(-(((j / (POINTS - 1) - at) / 0.05) ** 2));
  s.still = false;
}
function moveStrings(dt) {
  owed = Math.min(owed + dt, 0.1);
  while (owed >= 1 / 60) {
    owed -= 1 / 60;
    strings.forEach((s, y) => {
      s.heat *= 0.93; let most = 0; const hands = calm.matches ? [] : [...fingers.values()].filter((f) => f.row === y);
      if (s.still && !hands.length) return;
      for (let i = 0; i < 2; i++) {
        for (let j = 1; j < POINTS - 1; j++) s.v[j] = (s.v[j] + 0.38 * (s.u[j - 1] + s.u[j + 1] - 2 * s.u[j]) - 0.02 * s.u[j]) * 0.975;
        for (let j = 1; j < POINTS - 1; j++) { s.u[j] += s.v[j] * 0.33; most = Math.max(most, Math.abs(s.u[j]) + Math.abs(s.v[j])); }
      }
      // Under a finger the string goes where the finger is. Let go, it swings back.
      for (const f of hands) {
        const pull = constrain(f.y - box.y - (y + 0.5) * ch, -0.36 * ch, 0.36 * ch), at = (f.x - box.x) / box.w;
        for (let j = 1; j < POINTS - 1; j++) { const w = Math.exp(-(((j / (POINTS - 1) - at) * box.w / (1.1 * cw)) ** 2)); s.u[j] += (pull - s.u[j]) * w * 0.5; s.v[j] *= 1 - w; }
      }
      s.still = most < 0.02 && !hands.length; if (s.still) { s.u.fill(0); s.v.fill(0); }
    });
  }
}
const swayAt = (y, x) => { const s = strings[y]; if (s.still) return 0; const f = constrain((x - box.x) / box.w, 0, 1) * (POINTS - 1), j = Math.min(POINTS - 2, Math.floor(f)); return s.u[j] + (s.u[j + 1] - s.u[j]) * (f - j); };

// ---------- layout: as many 44 px cells as fit, up to 16 by 8 (or 12 deep on a tall screen) ----------
function layout() {
  const low = tray.getBoundingClientRect(), spine = document.querySelector("rk-spine")?.offsetWidth || 0;
  const a = sideways.matches ? { x: low.right + 16, y: barH + 6, r: width, b: height - 6 } : { x: spine, y: barH + 4, r: width, b: low.top - 8 };
  const w = a.r - a.x, h = a.b - a.y;
  const wantC = constrain(Math.floor(w / CELL), 5, 16), wantR = constrain(Math.floor(h / CELL), 4, h > w ? 12 : 8);
  // Small changes in height (a browser bar sliding away) keep the board as it is.
  if (wantC !== C || h / R < CELL || Math.abs(wantR - R) > 1) regrid(wantC, wantR);
  cw = w / C; ch = Math.min(h / R, 96);
  box = { x: a.x, w, h: ch * R, y: a.y + (h - ch * R) / 2 };
  Object.assign($("board").style, { left: box.x + "px", top: box.y + "px", width: box.w + "px", height: box.h + "px" }); wake();
}
// Carry the pattern over to a board of another size, centred. A phone on its side has fewer strings: until something is played or
// changed the whole pattern is kept, so it is all there again when the phone is turned back.
let whole = null;
function regrid(c, r) {
  if (!whole || whole.now !== cellsNow || whole.turns !== turns) whole = { c: C, r: R, board: cellsNow, past };
  const move = (b) => { const o = new Uint8Array(c * r), ox = Math.floor((c - whole.c) / 2), oy = Math.floor((r - whole.r) / 2);
    for (let y = 0; y < whole.r; y++) for (let x = 0; x < whole.c; x++) { const X = x + ox, Y = y + oy; if (X >= 0 && X < c && Y >= 0 && Y < r) o[Y * c + X] = b[y * whole.c + x]; } return o; };
  const first = !C, carried = move(whole.board); past = whole.past.map(move);
  C = c; R = r; size = new Float32Array(c * r); due = new Float64Array(c * r); fingers.clear(); head = null; cursor = Math.floor(r / 2) * c + Math.floor(c / 2); hover = -1;
  strings = Array.from({ length: r }, () => ({ u: new Float32Array(POINTS), v: new Float32Array(POINTS), heat: 0, side: 1, still: true }));
  show(first ? cast(c, r) : carried); whole.now = cellsNow; whole.turns = turns; if (first) whole = null;
  $("board").setAttribute("aria-label", `Board of cells, ${c} across and ${r} down`);
}

// ---------- p5 ----------
let tray, last = 0, awake = 0;
// Nothing is drawn while nothing moves, so a page left open does not run a phone warm.
function wake() { awake = wall() + 4; }   // long enough for the creature to stop shaking
function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves
  const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true");
  tray = document.querySelector(".tray");
  chrome();
  controls(); Tilt.mount(tray, { tape: true, playing: () => playing }); layout(); sound();
  new ResizeObserver(layout).observe(tray);
  if (document.fonts) document.fonts.ready.then(layout);
  last = wall();
  land(0.055); for (let k = 0; k < C * R; k++) if (due[k]) due[k] += 0.35;   // on arrival the beads land on the strings, without sound
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

let due = new Float64Array(0);   // when a bead that is on its way lands (wall time), 0 once it has
let loose = [];                  // beads knocked off their strings, falling
function drop(k, vx, vy) {
  if (calm.matches || loose.length > 90) return; const row = Math.floor(k / C), x = box.x + ((k % C) + 0.5) * cw;
  loose.push({ x, y: box.y + (row + 0.5) * ch + swayAt(row, x), vx, vy, r: Math.max(size[k], 0.12) * Math.min(cw, ch), t: wall() }); size[k] = 0;
}

// Straight onto the canvas, not through p5's shapes, which make a new list of points for every string in every frame.
function draw() {
  const t = now(), real = wall(), dt = Math.min(0.1, real - last); last = real;
  if (Audio.ctx) { const d = Audio.rk.now() - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  reel.step(); run(t); settle(t);
  if (playing || fingers.size || loose.length || queue.length) wake();
  if (real > awake) return;
  moveStrings(dt);
  const f = theme(), g = drawingContext, unit = Math.min(cw, ch), spot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  g.globalAlpha = 1; g.fillStyle = f.bg; g.fillRect(0, 0, width, height); g.lineJoin = g.lineCap = "round";
  picker.draw();
  // the strings, each brighter while it rings
  for (let y = 0; y < R; y++) {
    const s = strings[y], yy = box.y + (y + 0.5) * ch;
    g.beginPath(); g.moveTo(box.x, yy);
    if (s.still) g.lineTo(box.x + box.w, yy); else for (let j = 1; j < POINTS; j++) g.lineTo(box.x + (j / (POINTS - 1)) * box.w, yy + s.u[j]);
    g.lineWidth = 1; g.strokeStyle = f.line; g.stroke(); if (s.heat > 0.01) { g.globalAlpha = s.heat; g.strokeStyle = f.fg; g.stroke(); g.globalAlpha = 1; }
  }
  const lit = head && t - head.t < 0.28 ? head.k : -1, ease = calm.matches ? 1 : 1 - Math.exp(-dt * 20);
  for (let k = 0; k < C * R; k++) {
    const x = box.x + ((k % C) + 0.5) * cw, row = Math.floor(k / C), y = box.y + (row + 0.5) * ch + swayAt(row, x), s = shown[k];
    if (due[k] && real >= due[k]) { due[k] = 0; pluckString(row, ((k % C) + 0.5) / C, 0.6); }
    const want = due[k] ? 0 : k === lit ? 0.24 + 0.17 * head.amp : s === ALIVE ? 0.17 : s === BORN || s === REBORN ? 0.25 : s === DYING ? 0.15 : 0;
    size[k] += (want - size[k]) * ease;
    const r = size[k] * unit;
    if (r < 0.6) { spot(x, y, 1.5); g.fillStyle = f.dim; g.fill(); }                                                              // an empty place on the string
    else if (k === lit) { spot(x, y, r); g.fillStyle = f.spot; g.fill(); }                                                        // sounding
    else if (s === DYING || s === DEAD) { spot(x, y, r); g.fillStyle = f.bg; g.fill(); g.strokeStyle = f.fg; g.lineWidth = 1.5; g.stroke(); }   // dying: hollow
    else {
      spot(x, y, r); g.fillStyle = f.fg; g.fill();
      if (s === REBORN) { spot(x, y, r + unit * 0.08); g.strokeStyle = f.fg; g.lineWidth = 1.5; g.stroke(); }                     // reborn: a ring round it
    }
    if (k === hover && !lives(s) && k !== lit) { spot(x, y, unit * 0.25); g.strokeStyle = f.dim; g.lineWidth = 1.5; g.stroke(); }
    if (k === cursor && keyed) { g.strokeStyle = f.fg; g.lineWidth = 2; g.strokeRect(x - cw / 2 + 3, box.y + row * ch + 3, cw - 6, ch - 6); }
  }
  // beads on their way down
  loose = loose.filter((b) => real - b.t < 0.6); g.fillStyle = f.fg;
  for (const b of loose) { const a = real - b.t; spot(b.x + b.vx * 90 * a, b.y + b.vy * 90 * a + 900 * a * a, b.r * (1 - a / 0.6)); g.fill(); }
}
document.addEventListener("rk-field", wake); window.addEventListener("pageshow", wake);
document.addEventListener("visibilitychange", () => { if (document.hidden && wanted) halt(); clockOff = null; last = wall(); wake(); });

// What is on the screen now, for the page to turn into another sketch: the strings, and the beads on them.
function outline() {
  const lines = strings.map((s, y) => Array.from({ length: POINTS }, (_, j) => [box.x + (j / (POINTS - 1)) * box.w, box.y + (y + 0.5) * ch + s.u[j]]).flat()), dots = [];
  for (let k = 0; k < C * R && dots.length < 60; k++) if (lives(shown[k])) { const row = Math.floor(k / C), x = box.x + ((k % C) + 0.5) * cw; dots.push([x, box.y + (row + 0.5) * ch + swayAt(row, x), 0.25 * Math.min(cw, ch)]); }
  return { lines, dots };
}

// ---------- hands ----------
let hover = -1, cursor = 0, keyed = false; const fingers = new Map();
const cellAt = (x, y) => { const c = Math.floor((x - box.x) / cw), r = Math.floor((y - box.y) / ch); return c < 0 || r < 0 || c >= C || r >= R ? -1 : r * C + c; };
// force: how hard, 0 to 1. dir: which way the hand was going, for a bead that is knocked off. T: when it sounds, if not now.
function setCell(k, alive, force = 0.6, dir = [0, -1], T) {
  if (k < 0) return;
  const had = lives(cellsNow[k]), vel = 0.36 + 0.44 * force, bright = 0.25 + 0.5 * force; due[k] = 0;
  if (had === alive) { if (alive) { noteAt(k, vel, T, false, bright); strike(k, 0.5 + 0.4 * force); } else pluckString(Math.floor(k / C), ((k % C) + 0.5) / C, 0.15 + 0.2 * force); return; }   // already so: it only sounds
  if (!alive) drop(k, ...dir);
  // The sequencer may be a moment ahead of the picture, so change every copy.
  for (const b of [cellsNow, shown, ...queue.filter((e) => e.board).map((e) => e.board)]) b[k] = alive ? BORN : DEAD;
  turns++; if (!playing) seq = null;
  if (alive) { noteAt(k, vel, T, false, bright); strike(k, 0.5 + 0.4 * force); }
  else { noteAt(k, vel * 0.75, T, true, bright * 0.7); answer(k); pluckString(Math.floor(k / C), ((k % C) + 0.5) / C, 0.25 + 0.3 * force); }   // taken away: softer, and further off
}
function boardEvents() {
  const el = $("board");
  el.addEventListener("pointerdown", (e) => {
    if (e.button || picker.open) return;   // a tap outside the pop-up only closes it
    keyed = false; const k = cellAt(e.clientX, e.clientY); if (k < 0) return;
    el.setPointerCapture(e.pointerId); reel.ready();
    const add = !lives(cellsNow[k]), row = Math.floor(k / C), off = Math.abs(e.clientY - box.y - (row + 0.5) * ch) / (ch / 2);
    fingers.set(e.pointerId, { add, x: e.clientX, y: e.clientY, t: e.timeStamp, speed: 0, k, row }); setCell(k, add, 0.85 - 0.6 * off); hover = -1;
  });
  el.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) { const was = hover; hover = e.pointerType === "mouse" ? cellAt(e.clientX, e.clientY) : -1; if (hover !== was) wake(); return; }
    const dx = e.clientX - f.x, dy = e.clientY - f.y, far = Math.hypot(dx, dy); if (!far) return;
    const speed = far / Math.max(4, e.timeStamp - f.t); f.speed = f.moved ? f.speed + (speed - f.speed) * 0.5 : speed; f.moved = true;   // pixels a millisecond, smoothed
    const n = Math.ceil(far / 12), force = Math.min(1, 0.15 + f.speed / 2), dir = [(dx / far) * (2 + 3 * force), (dy / far) * (2 + 3 * force)];
    let nth = 0; const next = () => (nth++ && clockOff !== null ? now() + (nth - 1) * 0.014 : undefined);   // beads met in the same instant sound one after another; too many at once and the engine loses some
    for (let i = 1; i <= n; i++) {   // a quick drag misses nothing
      const x = f.x + (dx * i) / n, y = f.y + (dy * i) / n, k = cellAt(x, y); if (k === f.k) continue; f.k = k; f.row = k < 0 ? -1 : Math.floor(k / C);
      setCell(k, f.add, force, dir, next());
      if (!f.add && f.speed > 1.4) for (const by of [-1, 1]) { const o = Math.abs(dx) > Math.abs(dy) ? cellAt(x, y + by * ch) : cellAt(x + by * cw, y); if (o >= 0 && lives(cellsNow[o])) setCell(o, false, 0.2, dir, next()); }   // a quick sweep takes the neighbours too
    }
    f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp;
  });
  for (const type of ["pointerup", "pointercancel"]) el.addEventListener(type, (e) => { const f = fingers.get(e.pointerId); if (f && strings[f.row]) strings[f.row].still = false; fingers.delete(e.pointerId); wake(); });
  el.addEventListener("pointerleave", () => { hover = -1; wake(); });
  el.addEventListener("focus", () => { keyed = el.matches(":focus-visible"); wake(); }); el.addEventListener("blur", () => { keyed = false; wake(); });
  el.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (by) cursor = ((Math.floor(cursor / C) + by[1] + R) % R) * C + (((cursor % C) + by[0] + C) % C);
    else if (e.key === "Enter") { if (!e.repeat) { reel.ready(); setCell(cursor, !lives(cellsNow[cursor])); } }
    else return;
    e.preventDefault(); keyed = true; wake();
    say(`column ${(cursor % C) + 1}, row ${Math.floor(cursor / C) + 1}, ${lives(cellsNow[cursor]) ? "alive" : "empty"}`);
  });
  // The space round the board is part of it: touch it and the beads are strummed.
  window.addEventListener("pointerdown", (e) => { if (!e.button && !picker.open && (e.target === document.documentElement || e.target.matches("body, canvas, main, .tray, .transport"))) { for (let y = 0; y < R; y++) pluckString(y, 0.5, 0.3); strum(0.42); } });
}

// ---------- controls ----------
function say(text) { $("say").textContent = text; }
function setPlaying(on) {
  if (on === wanted) return;
  icon(on); wake();
  if (!on) { if (!playing || !reel.down()) halt(); return; }
  if (reel.caught()) return;
  playing = waiting = true; startedAt = now(); nextT = startedAt + 0.03; count = 0; accents = Accents.make(); reel.ready();
}
function icon(on) { wanted = on; const s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "pause" : "play"); s.setAttribute("label", on ? "pause" : "play"); }
// It has stopped. Notes that were planned and not yet heard are taken back, so that play goes on from the last one you heard.
function halt() {
  if (Audio.rk) Audio.rk.cancelNotes(); reel.still();
  const unheard = queue.filter((e) => e.k !== undefined).length, turned = queue.filter((e) => e.board).pop();
  if (turned) shown = turned.board; if (seq) { seq.i = turned ? 0 : Math.max(0, seq.i - unheard); seq.first = seq.i === 0; }
  queue = []; playing = waiting = false; icon(false);
}
// What is on the board, strummed from left to right: a note for each column, the ones that were just born first.
function strum(vel = 0.5, gap = 0.045) {
  reel.ready(); if (clockOff === null) return;
  const from = now() + 0.01; let n = 0;
  for (let x = 0; x < C; x++) {
    const col = Array.from({ length: R }, (_, y) => y * C + x).filter((k) => lives(shown[k])), k = col.find((k) => shown[k] !== ALIVE) ?? col[0]; if (k === undefined) continue;
    const T = from + n++ * gap; noteAt(k, vel * (n % 4 === 1 ? 1.15 : 0.9), T, false); queue.push({ T, k, vel: vel * 0.8 });
  }
  queue.sort((a, b) => a.T - b.T); wake();
}
// A new pattern lands on the strings from left to right. If nothing is playing, you hear it.
function land(gap = 0.045) { if (calm.matches) return; const t = wall() + 0.02; for (let k = 0; k < C * R; k++) if (lives(shown[k])) { size[k] = 0; due[k] = t + (k % C) * gap; } }
function fresh() { remember(); turns++; show(cast(C, R)); land(); nextTheme(); }
function controls() {
  boardEvents();
  picker = ScalePicker.mount({ button: $("who"), start: "pent minor", choose: (s) => {
    scale = s.scale; say(`Scale: ${s.name}.`); reel.ready(); wake();
    // Playing, the next note is already in it. Paused, you hear it climb once.
    if (!playing) [...scale, 12].forEach((n, i) => { play(LOW + 24 + n, (i / scale.length - 0.5) * 0.6, 0.55, clockOff === null ? undefined : now() + 0.05 + i * 0.12, false); setTimeout(() => { wake(); picker.answer(n, height / 2); }, 50 + i * 120); });
  } });
  const press = (id, fn) => $(id).addEventListener("click", () => { if (id !== "play") reel.ready(); wake(); fn(); });
  const toggle = () => { if (!playing && !phrase(cellsNow).list.length && settled(cellsNow)) fresh(); setPlaying(!wanted); };
  press("play", toggle);
  // Paused, whatever comes is strummed so you hear what you got. Playing, the sequencer picks it up.
  press("next", () => { remember(); show(evolve(cellsNow, C, R)); turns++; if (!playing) strum(); });
  press("back", () => { const b = past.pop(); if (b) { show(b); turns++; if (!playing) strum(0.4); } $("back").disabled = !past.length; });
  press("new", () => { fresh(); if (!playing) strum(); say("New pattern."); });
  press("clear", () => {
    remember(); const all = []; for (let k = 0; k < C * R; k++) if (lives(shown[k])) { all.push(k); drop(k, 0, -1); }
    if (!playing && clockOff !== null) all.slice(0, 8).forEach((k, i) => noteAt(k, 0.4, now() + 0.01 + i * 0.05, true));   // swept off, softly
    show(new Uint8Array(C * R)); turns++; setPlaying(false); $("sheet").close(); say("Board cleared. Back brings it back.");
  });
  press("tune", () => $("sheet").showModal());
  press("shut", () => $("sheet").close());
  $("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) $("sheet").close(); });
  $("back").disabled = true;
  $("hold").addEventListener("change", (e) => (hold = e.target.checked));
  // The button says which voice is on; press it for the next. Paused, three notes let you hear it.
  const named = () => { $("voice").textContent = VOICES[voice].name; $("voice").setAttribute("aria-label", `voice: ${VOICES[voice].name}. Press for the next`); };
  press("voice", () => {
    voice = (voice + 1) % VOICES.length; named();
    const rk = sound(); if (rk) setLevel(rk);
    if (!playing && clockOff !== null) [0.3, 0.45, 0.6].forEach((at, i) => noteAt(Math.floor(R / 2) * C + Math.floor(C * at), 0.6, now() + 0.05 + i * 0.11, false));
  });
  named();
  const swung = () => { swing = +$("swing").value; $("swing").style.setProperty("--at", (swing - 50) * 4 + "%"); $("swingout").value = swing + "%"; };
  $("swing").addEventListener("input", swung); swung();
  const tempo = (by) => { bpm = constrain(bpm + by, 60, 160); $("bpm").value = bpm; document.documentElement.style.setProperty("--rk-bpm", bpm); if (ready) Audio.rk.master.tempo(bpm); };
  press("slower", () => tempo(-4)); press("faster", () => tempo(4)); tempo(0);

  for (const group of document.querySelectorAll("[data-set]")) {
    const doors = [...group.children];
    const pick = (d) => {
      if (group.dataset.set === "mode") mode = d.dataset.v; else order = d.dataset.v;
      seq = null;
      for (const o of doors) { o.setAttribute("aria-checked", o === d); o.tabIndex = o === d ? 0 : -1; }
    };
    doors.forEach((d) => d.addEventListener("click", () => pick(d)));
    group.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return;
      e.preventDefault(); const d = doors[(doors.indexOf(document.activeElement) + by + doors.length) % doors.length]; pick(d); d.focus();
    });
    pick(doors.find((d) => d.dataset.v === (group.dataset.set === "mode" ? mode : order)));
  }
  window.addEventListener("keydown", (e) => {
    if (e.key !== " " || e.repeat || e.target.closest("button, input, a, dialog")) return;
    e.preventDefault(); toggle();
  });
}
