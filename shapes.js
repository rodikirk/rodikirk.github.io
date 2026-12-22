// shapes: every key is a sound and a shape of its own, laid out for two hands. (It was called keys.)
//
// The drums are on the outside and the notes run through the middle, low at the bottom left to high at the top right.
// Kick, snare, hat and open hat are on both sides, so either hand can keep a beat while the other plays: a hand's kick
// and snare share a finger, and its hats sit under the next one. Clap and low tom are only on the left, shaker and high
// tom only on the right. The hats and the shaker cut each other off, as one pair of cymbals would.
// The notes change as they climb: a double bass, a nylon string, a vibraphone. D minor pentatonic all the way.
//
// Each sound has its own drawing: drums are short and solid, the bass is big blocks, the string is lines, the vibraphone
// is turning patterns. Each is dealt a little differently every time, and a sound that is cut off takes its shape with it.
//
// A keyboard plays WIDE, which is its three rows of ten. A narrow screen shows TALL: six rows of five, a column of drums
// under each thumb. Enter is the loop pedal, space the next colour, backspace clears the loop.
const WIDE = [
  ["open", "snare", 12, 13, 14, 15, 16, 17, "snare", "open"],
  ["hat", "kick", 6, 7, 8, 9, 10, 11, "kick", "hat"],
  ["clap", "low", 0, 1, 2, 3, 4, 5, "high", "shaker"],
];
const TALL = [
  ["clap", 15, 16, 17, "shaker"],
  ["open", 12, 13, 14, "open"],
  ["hat", 9, 10, 11, "hat"],
  ["snare", 6, 7, 8, "snare"],
  ["kick", 3, 4, 5, "kick"],
  ["low", 0, 1, 2, "high"],
];
// Keys by where they are, not by the letter on them, so other keyboard layouts play the same.
const CODES = [
  ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"],
  ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"],
  ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
];
// Pads in one choke group cut each other off; a pad alone in its group cuts off its own last hit.
const DRUMS = {
  kick: { pad: 36, choke: 3 }, snare: { pad: 38, choke: 2 },
  hat: { pad: 42, choke: 1, vel: 0.85 }, open: { pad: 46, choke: 1, vel: 0.7 }, shaker: { pad: 70, choke: 1 },
  clap: { pad: 39, choke: 4 }, low: { pad: 45, choke: 5, vel: 0.8 }, high: { pad: 48, choke: 6, vel: 0.75 },
};
const LOOPROW = 56;   // the strip above the pads, where the loop pedal is

let anims = [], pads = [], cell = { w: 1, h: 1 };
let loop = { state: "off", start: 0, len: 0, events: [], lastPhase: 0 }; // off | rec | play | dub

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome(); layout();
  textFont("Archivo");
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
function layout() {
  const grid = width < 600 && height > width ? TALL : WIDE, cols = grid[0].length, left = width < 600 ? 0 : 40, top = barH + LOOPROW;
  cell = { w: (width - left) / cols, h: (height - top) / grid.length };
  pads = grid.flatMap((row, r) => row.map((what, c) => ({ what, right: c >= cols / 2, x: left + (c + 0.5) * cell.w, y: top + (r + 0.5) * cell.h })));
}

// ---------- sound: drums on strip 1, the double bass on strip 2, string and bars on the site's own ----------
RK_SOUND_OPTIONS.strips = 3;
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) {
    ready = true;
    rk.loadPreset("boom-bap-kit").then((kit) => {
      const set = Object.values(DRUMS);
      // The open hat rings for longer than the preset's, so there is something to cut off.
      return rk.loadInstrument({ ...kit, pads: kit.pads.map((p) => ({ ...p, choke: (set.find((d) => d.pad === p.note) || p).choke, drum: p.note === 46 ? { ...p.drum, ndecay: 0.9 } : p.drum })) });
    });
    rk.strip(1).use("boom-bap-kit");
    rk.loadPreset("upright-bass"); rk.strip(2).use("upright-bass");
  }
  return rk;
}
function ring(what, right, vel) {
  const rk = sound(); if (!rk) return;
  const drum = DRUMS[what];
  if (drum) { rk.note({ strip: 1, instrument: "boom-bap-kit", pitch: drum.pad, velocity: Math.sqrt(vel * (drum.vel || 1)), pan: what === "kick" || what === "snare" ? 0 : right ? 0.3 : -0.3 }); return; }
  const hz = scaleFreq(what, 73.42), pan = ((what % 6) / 5 - 0.5) * 0.8;   // D2 up; each sound runs from left to right
  if (what < 6) rk.note({ strip: 2, instrument: "upright-bass", pitch: 69 + 12 * Math.log2(hz / 440), velocity: Math.sqrt(vel), pan: pan * 0.4 });
  else if (what < 12) Audio.pluck(hz, vel, 0.24 + (what - 6) * 0.04, 0.15, undefined, pan);
  else Audio.bell(hz, vel, 1.6, 0.3, undefined, pan);
}
function play(what, right, vel = 0.8) {
  ring(what, right, vel);
  const p = pads.find((p) => p.what === what && (p.right === right || typeof what === "number")); if (!p) return;
  spawn(p);
}
function spawn(p) {
  const drum = DRUMS[p.what], seed = drum ? drum.pad : p.what;   // the same drum is the same shape and colour on both sides
  const others = (n) => THEMES[(themeIndex + 1 + (n % (THEMES.length - 1))) % THEMES.length].bg, [life, draw] = SHAPES[p.what];
  if (drum) anims = anims.filter((a) => a.choke !== drum.choke);
  anims.push({ draw, life, choke: drum && drum.choke, x: p.x + random(-20, 20), y: p.y + random(-20, 20), t0: millis(), one: others(seed), two: others(seed + 3), a: random(TWO_PI), r: [random(), random(), random()] });
}

// ---------- hands ----------
const held = new Set();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === " ") { e.preventDefault(); if (!e.repeat) nextTheme(); return; }
  if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) pedal(); return; }
  if (e.key === "Backspace") { e.preventDefault(); loop = { state: "off", start: 0, len: 0, events: [], lastPhase: 0 }; return; }
  const r = CODES.findIndex((row) => row.includes(e.code)); if (r < 0) return;
  e.preventDefault(); if (held.has(e.code)) return;   // held down is one note
  held.add(e.code);
  const c = CODES[r].indexOf(e.code); hit(WIDE[r][c], c > 4);
});
addEventListener("keyup", (e) => held.delete(e.code));
addEventListener("blur", () => held.clear());
// Every finger is its own press, so two thumbs never set each other off.
addEventListener("pointerdown", (e) => {
  if (!pads.length || (e.target.closest && e.target.closest(".bar, .menu"))) return;
  if (e.clientY < barH + LOOPROW) { if (e.clientX > width - 220) pedal(); return; }
  let best = pads[0], far = Infinity;
  for (const p of pads) { const d = Math.hypot((e.clientX - p.x) / cell.w, (e.clientY - p.y) / cell.h); if (d < far) { far = d; best = p; } }
  hit(best.what, best.right);
});
function hit(what, right) { play(what, right); record(what, right); }

// ---------- loop pedal: once to record, again to close the loop, then on and off to overdub ----------
function pedal() {
  const now = millis();
  if (loop.state === "off") { loop = { state: "rec", start: now, len: 0, events: [], lastPhase: 0 }; }
  else if (loop.state === "rec" && !loop.len) { loop.len = max(400, now - loop.start); loop.state = "play"; loop.lastPhase = (now - loop.start) % loop.len; }
  else if (loop.state === "play") loop.state = "dub";
  else if (loop.state === "dub") loop.state = "play";
}
function record(what, right) {
  if (loop.state === "rec") loop.events.push({ what, right, at: millis() - loop.start });
  else if (loop.state === "dub") loop.events.push({ what, right, at: (millis() - loop.start) % loop.len });
}
function runLoop() {
  if (!loop.len || (loop.state !== "play" && loop.state !== "dub")) return;
  const ph = (millis() - loop.start) % loop.len, prev = loop.lastPhase;
  for (const e of loop.events) {
    const due = prev <= ph ? e.at > prev && e.at <= ph : e.at > prev || e.at <= ph;
    if (due) play(e.what, e.right, 0.65);
  }
  loop.lastPhase = ph;
}

// ---------- drawing ----------
const touch = matchMedia("(pointer: coarse)");
function draw() {
  runLoop();
  background(theme().bg);
  const now = millis();

  anims = anims.filter((a) => now - a.t0 < a.life);
  for (const a of anims) drawAnim(a, (now - a.t0) / a.life);

  // Loop indicator.
  textAlign(RIGHT, BASELINE); textSize(12); noStroke(); fill(theme().fg);
  const t = touch.matches, label = { off: t ? "tap here: loop" : "enter: loop", rec: t ? "● rec  (tap to close)" : "● rec  (enter to close)", play: t ? "▶ loop  (tap: overdub)" : "▶ loop  (enter: overdub, ⌫ clear)", dub: "● overdub" }[loop.state];
  text(label, width - 24, barH + 30);
  if (loop.len) {
    const ph = ((now - loop.start) % loop.len) / loop.len;
    stroke(theme().fg); strokeWeight(2); line(width - 184, barH + 40, width - 184 + 160 * ph, barH + 40);
    noStroke(); for (const e of loop.events) circle(width - 184 + 160 * (e.at / loop.len), barH + 46, 3);
  }
}

// ---------- the shapes ----------
// Each is [how long it lasts in ms, how to draw it]. p runs 0 to 1; e is the same but quick at first, as a plucked string
// is. S is the short side of the screen. k is the shape itself: its colours one and two, a random angle a, and three random
// numbers r, which deal the variations. The origin is where the sound is; `free` is the way back to the whole screen.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (p) => 1 - Math.pow(1 - p, 3);
const swell = (q) => (q <= 0 || q >= 1 ? 0 : q < 0.15 ? ease(q / 0.15) : 1 - Math.pow((q - 0.15) / 0.85, 1.6));   // up fast, away slowly
const late = (p, i, n, by = 0.4) => (p - (i / n) * by) / (1 - by);   // the i-th of n starts a little later than the one before
const pick = (r, list) => list[Math.floor(r * list.length)];
const solid = (c) => { noStroke(); fill(c); };
const lines = (c, w) => { noFill(); stroke(c); strokeWeight(Math.max(0.01, w)); };
function poly(n, r, turn = 0, step = 1) { beginShape(); for (let i = 0; i < n; i++) { const t = turn + (i * step * TWO_PI) / n; vertex(cos(t) * r, sin(t) * r); } endShape(CLOSE); }
// A curve that draws itself, then is let go from the end it started at.
function trace(p, n, at) { const to = ease(min(1, p * 1.6)), from = max(0, (p - 0.45) / 0.55); beginShape(); for (let i = Math.floor(from * n); i <= to * n; i++) { const [x, y] = at(i / n); vertex(x, y); } endShape(); }

const SHAPES = {
  // drums: short and solid
  kick: [500, (p, e, S, k) => { solid(k.one); circle(0, 0, S * 0.36 * swell(p)); lines(k.one, 14 * (1 - p)); circle(0, 0, S * (0.36 + 0.4 * e)); }],
  snare: [450, (p, e, S, k) => { const n = pick(k.r[0], [10, 14, 18, 24]), r = S * (0.06 + 0.24 * e); lines(k.one, 9 * (1 - p)); for (let i = 0; i < n; i++) { const t = k.a + (i / n) * TWO_PI, l = S * 0.13 * (1 - p) * (i % 2 ? 0.55 : 1); line(cos(t) * r, sin(t) * r, cos(t) * (r + l), sin(t) * (r + l)); } }],
  hat: [320, (p, e, S, k) => { solid(k.one); const n = pick(k.r[0], [6, 8, 10]); for (let i = 0; i < n; i++) { const t = k.a + i * 2.4, r = S * 0.17 * e * (0.4 + (0.6 * (i + 1)) / n); circle(cos(t) * r, sin(t) * r, S * 0.034 * (1 - p)); } }],
  open: [1100, (p, e, S, k) => { lines(k.one, 3.5 * (1 - p)); const n = 28; for (let i = 0; i < n; i++) { const t = k.a + (i / n) * TWO_PI + sin(p * 9 + i) * 0.05, l = S * (0.12 + 0.2 * e) * (0.7 + 0.3 * sin(i * 2.4 + p * 12)); line(cos(t) * S * 0.05, sin(t) * S * 0.05, cos(t) * l, sin(t) * l); } }],
  shaker: [380, (p, e, S, k) => { lines(k.one, 5 * (1 - p)); const g = S * 0.045; for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) { const j = sin(p * 26 + y * 1.3) * g * 0.6; line(x * g * 1.5 + j - g * 0.3, y * g, x * g * 1.5 + j + g * 0.3, y * g); } }],
  clap: [450, (p, e, S, k) => { rotate(k.a); for (let i = 0; i < 3; i++) { const q = late(p, i, 3, 0.35); if (q <= 0) continue; const l = S * 0.34 * ease(min(1, q)); lines(i === 1 ? k.two : k.one, 13 * (1 - q)); line(-l, (i - 1) * S * 0.075, l, (i - 1) * S * 0.075); } }],
  low: [600, (p, e, S, k) => { rotate(k.a + e * PI); rectMode(CENTER); solid(k.one); square(0, 0, S * 0.3 * swell(p)); solid(k.two); square(0, 0, S * 0.12 * swell(late(p, 1, 1, 0.12))); }],
  high: [550, (p, e, S, k) => { solid(k.one); poly(3, S * 0.2 * swell(p), k.a - e * PI); solid(k.two); poly(3, S * 0.08 * swell(late(p, 1, 1, 0.12)), k.a - e * PI + PI); }],

  // double bass: big flat blocks
  0: [1000, (p, e, S, k, free) => { free(); solid(k.one); const down = k.r[0] < 0.35, long = down ? height : width, h = S * (0.16 + 0.12 * k.r[1]), a = p < 0.5 ? 0 : long * (p - 0.5) * 2, b = long * min(1, p * 2); rectMode(CORNER); if (down) rect(k.x - h / 2, a, h, b - a); else rect(a, k.y - h / 2, b - a, h); }],
  1: [1100, (p, e, S, k) => { rotate(k.a); const d = S * 0.44 * swell(p), slide = S * 0.16 * e; solid(k.one); arc(slide, -2, d, d, PI, TWO_PI); solid(k.two); arc(-slide, 2, d, d, 0, PI); }],
  2: [1100, (p, e, S, k) => { const n = pick(k.r[0], [3, 4, 5, 6]), g = (S * 0.52) / n; rectMode(CENTER); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 0) { solid((x * y) % 3 ? k.one : k.two); square((x - (n - 1) / 2) * g, (y - (n - 1) / 2) * g, g * swell(late(p, x + y, 2 * n))); } }],
  3: [1100, (p, e, S, k) => { if (k.r[1] < 0.5) scale(-1, 1); if (k.r[2] < 0.4) rotate(HALF_PI); solid(k.one); rectMode(CORNER); const n = 5 + Math.floor(k.r[0] * 3), h = (S * 0.46) / n; for (let i = 0; i < n; i++) { const q = late(p, i, n), l = S * (0.2 + 0.1 * i) * ease(constrain(q * 2, 0, 1)), cut = l * max(0, q * 2 - 1); if (q > 0 && q < 1) rect(cut - S * 0.3, (i - n / 2) * h, l - cut, h * 0.62); } }],
  4: [1200, (p, e, S, k) => { const d = S * 0.46 * swell(p), way = k.r[0] < 0.5 ? 1 : -1, g = d * 0.26; for (let i = 0; i < 4; i++) { push(); translate((i % 3 ? 1 : -1) * g, (i < 2 ? -1 : 1) * g); rotate(way * e * PI + i * HALF_PI + (k.r[1] < 0.5 ? 0 : PI)); solid(i % 2 ? k.one : k.two); arc(-g, -g, g * 4, g * 4, 0, HALF_PI); pop(); } }],
  5: [1100, (p, e, S, k) => { rotate((k.r[0] < 0.5 ? 0 : QUARTER_PI) + e * HALF_PI); rectMode(CENTER); solid(k.one); const l = S * 0.5 * swell(p), w = S * (0.08 + 0.08 * k.r[1]) * swell(p); rect(0, 0, l, w); rect(0, 0, w, l); solid(k.two); circle(0, 0, w * 0.6); }],

  // nylon string: lines
  6: [1300, (p, e, S, k, free) => { free(); const m = pick(k.r[0], [1, 2, 3, 4, 5]), n = pick(k.r[1], [1, 2, 3]); for (let j = 0; j < n; j++) { lines(j === 1 ? k.two : k.one, 4.5 * (1 - p) + 0.4); const h = S * 0.13 * Math.pow(1 - p, 1.5) * cos(p * 46 + j * 0.9); beginShape(); for (let i = 0; i <= 90; i++) vertex((i / 90) * width, k.y + (j - (n - 1) / 2) * S * 0.05 + h * sin((i / 90) * PI * m)); endShape(); } }],
  7: [1100, (p, e, S, k) => { rotate(k.a); lines(k.one, 3.5 * (1 - p)); const n = 13 + Math.floor(k.r[0] * 10), wide = PI * (0.35 + 0.5 * k.r[1]) * e; for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * wide; line(0, 0, cos(t) * S * 0.42, sin(t) * S * 0.42); } }],
  8: [1400, (p, e, S, k) => { rotate(k.a + p * 0.5); lines(k.one, 2.6 * (1 - p)); const n = 36, by = pick(k.r[0], [2, 3, 4, 5, 7]), r = S * 0.27 * (0.6 + 0.4 * e); for (let i = 0; i < n * min(1, p * 3); i++) { const a = (i / n) * TWO_PI, b = ((i * by) / n) * TWO_PI; line(cos(a) * r, sin(a) * r, cos(b) * r, sin(b) * r); } }],
  9: [1200, (p, e, S, k) => { rotate(pick(k.r[0], [0, HALF_PI, QUARTER_PI, -QUARTER_PI])); const n = 7, w = S * 0.3; for (let j = 0; j < n; j++) { lines(j % 3 === 1 ? k.two : k.one, 4 * (1 - p)); beginShape(); for (let i = 0; i <= 40; i++) { const u = i / 40; vertex((u - 0.5) * 2 * w * e, (j - 3) * S * 0.045 + sin(u * TWO_PI * (1.5 + k.r[1] * 2) + p * 9 + j * 0.5) * S * 0.03 * (1 - p)); } endShape(); } }],
  10: [1400, (p, e, S, k) => { rotate(k.a); lines(k.one, 5 * (1 - p) + 0.5); const [a, b] = pick(k.r[0], [[3, 2], [3, 4], [5, 4], [5, 3], [1, 2], [5, 6]]), r = S * 0.24; trace(p, 220, (u) => [sin(u * TWO_PI * a) * r, sin(u * TWO_PI * b + HALF_PI) * r]); }],
  11: [1400, (p, e, S, k) => { rotate(k.a); if (k.r[1] < 0.5) scale(-1, 1); lines(k.one, 6 * (1 - p) + 0.5); const turns = 3 + k.r[0] * 4; trace(p, 200, (u) => [cos(u * turns * TWO_PI) * S * 0.29 * u, sin(u * turns * TWO_PI) * S * 0.29 * u]); }],

  // vibraphone: patterns that turn
  12: [1200, (p, e, S, k) => { const n = pick(k.r[0], [5, 6, 7, 8, 10]); rotate(k.a + e * 0.8); for (let i = 0; i < n; i++) { solid(n % 2 === 0 && i % 2 ? k.two : k.one); ellipse(S * 0.15 * e, 0, S * 0.2 * e, S * 0.4 * (1 - p) / n); rotate(TWO_PI / n); } }],
  13: [1500, (p, e, S, k) => { solid(k.one); rotate(k.a); const n = 80, turn = pick(k.r[0], [2.39996, 2.39996, 2.42, 2.35, 2.2]); for (let i = 1; i < n; i++) { const r = S * 0.031 * Math.sqrt(i), t = i * turn + p * 0.6; circle(cos(t) * r, sin(t) * r, S * 0.026 * swell(late(p, i, n, 0.5))); } }],
  14: [1400, (p, e, S, k) => { const n = 5; for (let i = 0; i < n; i++) { const q = late(p, i, n, 0.5); if (q <= 0 || q >= 1) continue; lines(i % 2 ? k.two : k.one, 9 * (1 - q)); const d = S * 0.62 * ease(q); if (k.r[0] < 0.6) circle(0, 0, d); else poly(pick(k.r[1], [3, 4, 6]), d / 2, k.a); } }],
  15: [1300, (p, e, S, k) => { const [n, by] = pick(k.r[0], [[5, 2], [7, 3], [7, 2], [8, 3], [9, 4]]); for (let i = 0; i < 3; i++) { lines(i === 1 ? k.two : k.one, 4.5 * (1 - p)); poly(n, S * 0.28 * e * (1 - i * 0.28), k.a + (i % 2 ? -1 : 1) * e, by); } }],
  16: [1300, (p, e, S, k) => { const n = 7, g = S * 0.07, tilt = k.r[0] < 0.5; if (tilt) rotate(QUARTER_PI); rectMode(CENTER); for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = Math.hypot(x, y), z = g * 0.78 * swell(late(p, d, 4.3, 0.55)); solid(Math.round(d) % 2 ? k.two : k.one); if (k.r[1] < 0.6) circle(x * g, y * g, z); else square(x * g, y * g, z); } }],
  17: [1400, (p, e, S, k) => { const w = S * 0.034; strokeCap(SQUARE); for (let i = 0; i < 5; i++) { lines(i % 2 ? k.two : k.one, w * 0.7 * swell(p)); const t = k.a + (i % 2 ? -1 : 1) * e * (1.2 + i * 0.35), long = PI * (0.5 + 0.9 * ((k.r[0] * 7 + i * 0.37) % 1)); arc(0, 0, w * 2 * (i + 1.5) * 1.3, w * 2 * (i + 1.5) * 1.3, t, t + long); } strokeCap(ROUND); }],
};
function drawAnim(k, p) {
  if (calm.matches) p = 0.3;   // no movement: the shape shows, then is gone
  push(); translate(k.x, k.y);
  k.draw(p, ease(p), min(width, height), k, () => translate(-k.x, -k.y));
  pop();
}
