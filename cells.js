// cells: Conway's Game of Life as a sequencer, after zellen for monome norns (Sven Arweiler,
// github.com/sarweiler/zellen). The idea is his; this is written from scratch for the web.
//
// The board is a set of strings. A living cell is a bead on a string. Each generation, the cells that were
// just born (in "reborn", also those with exactly three neighbours) are played one after another, a sixteenth
// each, sweeping left to right. When the last has sounded the next generation is worked out and played.
// So the length of every phrase is the number of births, and the pattern writes the tune.
//
// Pitch: right is higher, up is higher (steps of D minor pentatonic). The first note of each generation
// also gets a bass note, chosen from the cell's column over its row, as zellen's second voice is.
// The board wraps round at every edge, so a glider never leaves.
//
// Hands: tap or drag to add and remove beads. Every note inks the next letter of the bio.

const DEAD = 0, ALIVE = 1, BORN = 2, REBORN = 3, DYING = 4;
const lives = (s) => s === ALIVE || s === BORN || s === REBORN;
const CELL = 44, LOOKAHEAD = 0.15, POINTS = 72, HISTORY = 256;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sideways = matchMedia("(orientation: landscape) and (max-height: 480px)");
const wide = matchMedia("(min-width: 1100px)");
const now = () => performance.now() / 1000;
const $ = (id) => document.getElementById(id);

// ---------- sound: rk-sound voices, tuned from its presets and trimmed to the same loudness ----------
RK_SOUND_OPTIONS.strips = 3;   // strip 0 is the site's own
const VOICE = 1, BASS = 2;
// Notes are left to ring. `voices` is as many as the engine has of each kind, less a spare or two for a note that is
// fading to make room: the oldest goes first, and at the opening tempo it is over 40 dB down by then. The engine has
// only 16 plucked strings; giving low notes their own share of them was tried, and cut them sooner.
// `hold` is how long the key is down and `ring` the decay, both in seconds, as [high notes, low notes].
const VOICES = [
  { name: "string", voices: 15, hold: [8, 8], chorus: 0, type: "pluck", gain: 1.9, pluck: { decay: 2.6, bright: 0.6, pick: 0.2, damp: 0, keyDecay: 0.5, velBright: 0.4, vel: 0.8, level: 0.6 } },
  { name: "wood", voices: 16, hold: [0.2, 0.2], ring: [0.9, 1.8], chorus: 0, type: "west", gain: -1.7, west: { fold: 0.26, foldEnv: 0.35, foldVel: 0.4, sym: 0.15, body: 0.35, fm: 0, fmRatio: 2, attack: 0.002, decay: 0.9, hold: 0, lpg: 1, tone: 60, res: 0.12, drift: 0.2, vel: 0.8, level: 0.5 } },
  { name: "bell", voices: 22, hold: [0.3, 0.3], chorus: 0, type: "additive", gain: -8, additive: { partials: [[1, 1, 1], [2.756, 0.42, 0.45], [5.404, 0.2, 0.24], [8.933, 0.08, 0.13], [0.5, 0.18, 1.3], [2, 0.25, 0.6]], decay: 1.6, keyDecay: 0.35, a: 0.001, strike: 0.12, strikeHz: 4500, strikeDecay: 0.01, velBright: 0.6, spread: 0.35, vel: 0.8, level: 0.5 } },
  { name: "keys", voices: 24, hold: [0.5, 1.8], chorus: 1, type: "synth", gain: -11.3, synth: { sine: 1, saw: 0, fmRatio: 1, fmAmt: 0.5, fmEnv: 2.2, fmVel: 0.6, fa: 0.001, fd: 0.5, fs: 0.16, fr: 0.3, filter: "svf", cut: 3800, res: 0.05, key: 0.6, fenv: 1, velCut: 1.2, a: 0.002, d: 2.8, s: 0.12, r: 0.6, uni: 2, det: 2.5, spread: 0.35, lfoAmp: 0.22, lfoRate: 4.6, drift: 0.15, vel: 0.75, level: 0.5 } },
  { name: "organ", voices: 22, hold: [0.14, 0.3], chorus: 2, type: "additive", gain: -16.1, additive: { partials: [[0.5, 0.8], [1.5, 0.7], [1, 1], [2, 0.5], [3, 0.25], [4, 0.2], [5, 0.1], [6, 0.08], [8, 0.12], [2, 0.45, 1, 0]], s: 1, decay: 0.35, keyDecay: 0, a: 0.003, r: 0.08, damp: true, strike: 0.12, strikeHz: 3000, strikeDecay: 0.008, vibRate: 6.6, vibDepth: 5, trem: 0.1, velBright: 0, vel: 0.5, spread: 0, level: 0.5 } },
];
// More saw and drive than a hi-fi bass, so it still speaks on a phone. It dies away by itself, like a string.
const BASSLINE = { id: "c-bass", type: "synth", gain: -6, voices: 12, synth: { tri: 0.8, saw: 0.7, filter: "ladder", cut: 620, res: 0.15, fenv: 2, fa: 0.001, fd: 0.4, fs: 0.2, key: 0.3, velCut: 0.8, drive: 0.5, a: 0.004, d: 2.4, s: 0, r: 0.6, vel: 0.6, drift: 0.15, level: 0.5 } };
let voice = 0, swing = 54;   // swing: where the second of each pair of sixteenths falls. 50 is straight, 67 a triplet
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) {
    ready = true;
    for (const { name, hold, ring, chorus, ...v } of VOICES) rk.loadInstrument({ id: "c-" + name, ...v });
    rk.loadInstrument(BASSLINE);
    // A dotted-eighth tape echo that bounces and darkens, into a long plate with its lows kept clear, all through warm tape.
    rk.master.tempo(bpm);
    rk.master.delay({ sync: 0.75, feedback: 0.42, tone: 2200, pingpong: 0.7, level: 1 });
    rk.master.reverb({ size: 1.1, decay: 2.8, damp: 4800, predelay: 0.02, lowcut: 200, level: 1 });
    rk.master.tape({ drive: 0.4, wow: 0.1, flutter: 0.05 });
    rk.strip(VOICE).sends({ room: 0.08, reverb: 0.26, delay: 0.26 });
    rk.strip(BASS).sends({ room: 0.04, reverb: 0.05 });
    rk.param("strip.aux.target", 1, VOICE);   // a note's own send goes to the plate
    setChorus(rk);
  }
  return rk;
}
function setChorus(rk) { rk.strip(VOICE).chorus(VOICES[voice].chorus); }
let clockOff = null;   // audio clock minus page clock, smoothed, so notes land on the grid and not on the frame
const pitchAt = (k) => { const n = (k % C) + (R - 1 - Math.floor(k / C)); return 38 + 12 * Math.floor(n / SCALE.length) + SCALE[n % SCALE.length]; };
// far: softer and deeper in the plate, for dying cells and for beads taken away.
function noteAt(k, vel, T, far = mode === "dying") {
  const rk = sound(); if (!rk) return;
  const v = VOICES[voice], pitch = pitchAt(k), low = constrain((66 - pitch) / 24, 0, 1), between = ([a, b]) => a + (b - a) * low;
  rk.note({ strip: VOICE, instrument: "c-" + v.name, pitch, velocity: far ? vel * 0.8 : vel, duration: between(v.hold), decay: v.ring && between(v.ring), send: far ? 0.2 : 0, pan: C > 1 ? ((k % C) / (C - 1) - 0.5) * 0.9 : 0, when: T === undefined ? undefined : T + clockOff });
}
function bassAt(k, T) {
  const rk = sound(); if (!rk) return;
  const deg = Math.floor(((k % C) + 1) / (Math.floor(k / C) + 1)) % SCALE.length;
  rk.note({ strip: BASS, instrument: "c-bass", pitch: 38 + SCALE[deg], velocity: 0.7, duration: 3, when: T + clockOff });
}

// ---------- the board ----------
// `cellsNow` is the generation the sequencer is on; `shown` is what the eye sees. The sequencer runs a tenth of a
// second ahead so the sound is on time, and what it does is put in `queue` for the picture to do at that moment.
let C = 0, R = 0, cellsNow = new Uint8Array(0), shown = cellsNow, size = new Float32Array(0);
let box = { x: 0, y: 0, w: 1, h: 1 }, cw = 1, ch = 1;
let past = [], queue = [], generation = 0;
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
function show(b) { cellsNow = b; shown = b.slice(); queue = []; seq = null; }

// ---------- the sequencer ----------
let playing = false, startedAt = 0, nextT = 0, count = 0, seq = null;
function phrase(b) {
  const list = [];
  for (let x = 0; x < C; x++) for (let y = R - 1; y >= 0; y--) if (sounds(b[y * C + x])) list.push(y * C + x);
  if (order === "down") list.reverse();
  if (order === "random") for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return { list, i: 0, first: true };
}
function tick(T) {
  if (!seq) seq = phrase(cellsNow);
  if (seq.i >= seq.list.length) {
    if (!hold) {
      remember(); cellsNow = evolve(cellsNow, C, R); generation++;
      queue.push({ T, board: cellsNow.slice() });
    }
    seq = phrase(cellsNow);
    if (!seq.list.length) {   // nothing to play: a rest, or the end
      if (!hold && settled(cellsNow)) { queue.push({ T, stop: true }); playing = false; }
      return;
    }
  }
  const k = seq.list[seq.i], beat = count % 16;
  noteAt(k, 0.58 + (beat % 4 === 0 ? 0.14 : 0) + (beat === 0 ? 0.08 : 0) - (beat % 2 ? 0.08 : 0), T);
  if (seq.first) { bassAt(k, T); seq.first = false; }
  queue.push({ T, k });
  // Drunk: mostly forward, sometimes a step back.
  seq.i += order === "drunk" && seq.i > 0 && Math.random() < 0.32 ? -1 : 1;
}
function run(t) {
  if (!playing) return;
  // The first tap is still starting the sound: wait for it (but not for ever), so the opening notes are heard.
  if (Audio.rk && !Audio.running && t - startedAt < 1) { nextT = t + 0.06; return; }
  const step = 60 / bpm / 4;
  // After a stall or a hidden tab, skip the steps that were missed, so the beat stays where it was.
  if (nextT < t - 0.1) { const missed = Math.ceil((t + 0.01 - nextT) / step); nextT += missed * step; count += missed; }
  while (playing && nextT - t < LOOKAHEAD) { tick(nextT + (count % 2 ? ((swing - 50) / 50) * step : 0)); nextT += step; count++; }
}
function settle(t) {
  while (queue.length && queue[0].T <= t) {
    const e = queue.shift();
    if (e.board) shown = e.board;
    else if (e.stop) { setPlaying(false); say(shown.some(lives) ? "The pattern has settled. Press play for a new one." : "The last cell has died. Press play for a new pattern."); }
    else strike(e.k, 1);
  }
}
let head = null;   // the bead that is sounding: the one spot-coloured thing on the board
function strike(k, amp) { head = { k, t: now() }; pluckString(Math.floor(k / C), ((k % C) + 0.5) / C, amp); bio.next(); }

// ---------- the strings ----------
let strings = [], owed = 0;
function pluckString(y, at, amp) {
  const s = strings[y]; if (!s) return;
  s.heat = 1; if (calm.matches) return;
  const top = Math.min(9, ch * 0.16) * amp * (s.side = -s.side);
  for (let j = 1; j < POINTS - 1; j++) s.v[j] += top * Math.exp(-(((j / (POINTS - 1) - at) / 0.05) ** 2));
}
function moveStrings(dt) {
  owed = Math.min(owed + dt, 0.1);
  while (owed >= 1 / 60) {
    owed -= 1 / 60;
    for (const s of strings) {
      s.heat *= 0.93;
      for (let i = 0; i < 2; i++) {
        for (let j = 1; j < POINTS - 1; j++) s.v[j] = (s.v[j] + 0.38 * (s.u[j - 1] + s.u[j + 1] - 2 * s.u[j]) - 0.02 * s.u[j]) * 0.975;
        for (let j = 1; j < POINTS - 1; j++) s.u[j] += s.v[j] * 0.33;
      }
    }
  }
}
const swayAt = (y, x) => { const s = strings[y], f = constrain((x - box.x) / box.w, 0, 1) * (POINTS - 1), j = Math.min(POINTS - 2, Math.floor(f)); return s.u[j] + (s.u[j + 1] - s.u[j]) * (f - j); };

// ---------- layout: as many 44 px cells as fit, up to 16 by 8 (or 12 deep on a tall screen) ----------
function layout() {
  // Wide: the pattern's controls sit beside the transport, the sound's in the top corner. Otherwise both are in the sheet.
  if (wide.matches !== ($("pattern").parentElement === tray)) {
    if (wide.matches) { if ($("sheet").open) $("sheet").close(); tray.append($("pattern")); $("info").before($("feel")); }
    else $("sheet").append($("feel"), $("pattern"));
  }
  const top = bio.el.getBoundingClientRect(), low = tray.getBoundingClientRect(), spine = document.querySelector("rk-spine")?.offsetWidth || 0;
  const set = document.querySelector(".set").getBoundingClientRect().top;
  const a = sideways.matches ? { x: Math.max(top.right, low.right) + 16, y: 6, r: width, b: set - 6 } : { x: spine, y: top.bottom + 4, r: width, b: low.top - 8 };
  const w = a.r - a.x, h = a.b - a.y;
  const wantC = constrain(Math.floor(w / CELL), 5, 16), wantR = constrain(Math.floor(h / CELL), 4, h > w ? 12 : 8);
  // Small changes in height (a browser bar sliding away) keep the board as it is.
  if (wantC !== C || h / R < CELL || Math.abs(wantR - R) > 1) regrid(wantC, wantR);
  cw = w / C; ch = Math.min(h / R, 96);
  box = { x: a.x, w, h: ch * R, y: a.y + (h - ch * R) / 2 };
  Object.assign($("board").style, { left: box.x + "px", top: box.y + "px", width: box.w + "px", height: box.h + "px" });
}
// Carry the pattern over to a board of another size, centred.
function regrid(c, r) {
  const move = (b) => { const o = new Uint8Array(c * r), ox = Math.floor((c - C) / 2), oy = Math.floor((r - R) / 2);
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const X = x + ox, Y = y + oy; if (X >= 0 && X < c && Y >= 0 && Y < r) o[Y * c + X] = b[y * C + x]; } return o; };
  const first = !C, carried = move(cellsNow); past = past.map(move);
  C = c; R = r; size = new Float32Array(c * r); head = null; cursor = Math.floor(r / 2) * c + Math.floor(c / 2); hover = -1;
  strings = Array.from({ length: r }, () => ({ u: new Float32Array(POINTS), v: new Float32Array(POINTS), heat: 0, side: 1 }));
  show(first ? cast(c, r) : carried);
  $("board").setAttribute("aria-label", `Board of cells, ${c} across and ${r} down`);
}

// ---------- p5 ----------
let bio, tray, last = 0;
function setup() {
  const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true");
  tray = document.querySelector(".tray");
  chrome("cells", { hint: null });
  bio = bioHeader();
  controls(); layout();
  new ResizeObserver(layout).observe(bio.el); new ResizeObserver(layout).observe(tray);
  if (document.fonts) document.fonts.ready.then(layout);
  last = now();
  // On arrival the strings are strummed once, without sound: these can be played.
  strings.forEach((s, y) => setTimeout(() => !head && pluckString(y, 0.5, 0.7), 500 + y * 70));
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

function draw() {
  const t = now(), dt = Math.min(0.1, t - last); last = t;
  if (Audio.ctx) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  run(t); settle(t); moveStrings(dt);
  const f = theme(), rest = color(f.line), ink = color(f.fg), unit = Math.min(cw, ch);
  background(f.bg);
  // the strings, each brighter while it rings
  noFill();
  for (let y = 0; y < R; y++) {
    const s = strings[y], yy = box.y + (y + 0.5) * ch;
    stroke(lerpColor(rest, ink, Math.min(1, s.heat))); strokeWeight(1);
    beginShape(); for (let j = 0; j < POINTS; j++) vertex(box.x + (j / (POINTS - 1)) * box.w, yy + s.u[j]); endShape();
  }
  const lit = head && t - head.t < 0.28 ? head.k : -1, ease = calm.matches ? 1 : 1 - Math.exp(-dt * 20);
  for (let k = 0; k < C * R; k++) {
    const x = box.x + ((k % C) + 0.5) * cw, row = Math.floor(k / C), y = box.y + (row + 0.5) * ch + swayAt(row, x), s = shown[k];
    const want = k === lit ? 0.34 : s === ALIVE ? 0.17 : s === BORN || s === REBORN ? 0.25 : s === DYING ? 0.15 : 0;
    size[k] += (want - size[k]) * ease;
    const r = size[k] * unit;
    if (r < 0.6) { noStroke(); fill(f.dim); circle(x, y, 3); }                                                // an empty place on the string
    else if (k === lit) { noStroke(); fill(f.spot); circle(x, y, r * 2); }                                    // sounding
    else if (s === DYING || s === DEAD) { fill(f.bg); stroke(ink); strokeWeight(1.5); circle(x, y, r * 2); }  // dying: hollow
    else {
      noStroke(); fill(ink); circle(x, y, r * 2);
      if (s === REBORN) { noFill(); stroke(ink); strokeWeight(1.5); circle(x, y, r * 2 + unit * 0.16); }       // reborn: a ring round it
    }
    if (k === hover && !lives(s) && k !== lit) { noFill(); stroke(f.dim); strokeWeight(1.5); circle(x, y, unit * 0.5); }
    if (k === cursor && keyed) { noFill(); stroke(ink); strokeWeight(2); rectMode(CENTER); rect(x, box.y + (row + 0.5) * ch, cw - 6, ch - 6, 2); }
  }
}

// ---------- hands ----------
let hover = -1, cursor = 0, keyed = false; const fingers = new Map();
const cellAt = (x, y) => { const c = Math.floor((x - box.x) / cw), r = Math.floor((y - box.y) / ch); return c < 0 || r < 0 || c >= C || r >= R ? -1 : r * C + c; };
function setCell(k, alive) {
  if (k < 0 || lives(cellsNow[k]) === alive) return;
  // The sequencer may be a moment ahead of the picture, so change every copy.
  for (const b of [cellsNow, shown, ...queue.filter((e) => e.board).map((e) => e.board)]) b[k] = alive ? BORN : DEAD;
  if (!playing) seq = null;
  if (alive) { noteAt(k, 0.62); strike(k, 0.8); }
  else { noteAt(k, 0.45, undefined, true); pluckString(Math.floor(k / C), ((k % C) + 0.5) / C, 0.4); }   // taken away: softer, and further off
}
function boardEvents() {
  const el = $("board");
  el.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    keyed = false; const k = cellAt(e.clientX, e.clientY); if (k < 0) return;
    el.setPointerCapture(e.pointerId);
    const add = !lives(cellsNow[k]); fingers.set(e.pointerId, { add, x: e.clientX, y: e.clientY }); setCell(k, add); hover = -1;
  });
  el.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) { hover = e.pointerType === "mouse" ? cellAt(e.clientX, e.clientY) : -1; return; }
    const n = Math.ceil(Math.hypot(e.clientX - f.x, e.clientY - f.y) / 12);   // a quick drag misses nothing
    for (let i = 1; i <= n; i++) setCell(cellAt(f.x + ((e.clientX - f.x) * i) / n, f.y + ((e.clientY - f.y) * i) / n), f.add);
    f.x = e.clientX; f.y = e.clientY;
  });
  for (const type of ["pointerup", "pointercancel"]) el.addEventListener(type, (e) => fingers.delete(e.pointerId));
  el.addEventListener("pointerleave", () => (hover = -1));
  el.addEventListener("focus", () => (keyed = el.matches(":focus-visible"))); el.addEventListener("blur", () => (keyed = false));
  el.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (by) cursor = ((Math.floor(cursor / C) + by[1] + R) % R) * C + (((cursor % C) + by[0] + C) % C);
    else if (e.key === "Enter") { if (!e.repeat) setCell(cursor, !lives(cellsNow[cursor])); }
    else return;
    e.preventDefault(); keyed = true;
    say(`column ${(cursor % C) + 1}, row ${Math.floor(cursor / C) + 1}, ${lives(cellsNow[cursor]) ? "alive" : "empty"}`);
  });
}

// ---------- controls ----------
function say(text) { $("say").textContent = text; }
function setPlaying(on) {
  playing = on;
  if (on) { startedAt = now(); nextT = startedAt + 0.06; count = 0; }
  const s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "pause" : "play"); s.setAttribute("label", on ? "pause" : "play");
}
function fresh() { remember(); generation = 0; show(cast(C, R)); nextTheme(); }
function controls() {
  boardEvents();
  const press = (id, fn) => $(id).addEventListener("click", fn);
  const toggle = () => { if (!playing && !phrase(cellsNow).list.length && settled(cellsNow)) fresh(); setPlaying(!playing); };
  press("play", toggle);
  press("next", () => {
    remember(); show(evolve(cellsNow, C, R)); generation++;
    // Paused, the new generation is strummed so you hear what you got. Playing, the sequencer picks it up.
    if (!playing && clockOff !== null) phrase(shown).list.slice(0, 10).forEach((k, i) => { const T = now() + 0.04 + i * 0.045; noteAt(k, 0.5, T); queue.push({ T, k }); });
  });
  press("back", () => { const b = past.pop(); if (b) { show(b); generation = Math.max(0, generation - 1); } $("back").disabled = !past.length; });
  press("new", () => { fresh(); say("New pattern."); });
  press("clear", () => { remember(); show(new Uint8Array(C * R)); setPlaying(false); if ($("sheet").open) $("sheet").close(); say("Board cleared. Back brings it back."); });
  press("tune", () => $("sheet").showModal());
  press("info", () => $("about").showModal());
  press("shut", () => $("sheet").close()); press("aboutshut", () => $("about").close());
  for (const id of ["sheet", "about"]) $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); });
  $("back").disabled = true;
  $("hold").addEventListener("change", (e) => (hold = e.target.checked));
  // The button says which voice is on; press it for the next. Paused, three notes let you hear it.
  const named = () => { $("voice").textContent = VOICES[voice].name; $("voice").setAttribute("aria-label", `voice: ${VOICES[voice].name}. Press for the next`); };
  press("voice", () => {
    voice = (voice + 1) % VOICES.length; named();
    const rk = sound(); if (rk) setChorus(rk);
    if (!playing && clockOff !== null) [0.3, 0.45, 0.6].forEach((at, i) => noteAt(Math.floor(R / 2) * C + Math.floor(C * at), 0.6, now() + 0.05 + i * 0.11, false));
  });
  named();
  const lean = () => { swing = +$("swing").value; $("swing").style.setProperty("--at", (swing - 50) * 4 + "%"); $("swingout").value = swing + "%"; };
  $("swing").addEventListener("input", lean); lean();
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
