// keys: every key is a sound and a shape, laid out for two hands.
//
// The drums are on the outside and the notes run through the middle, low at the bottom left to high at the top right.
// Kick, snare, hat and open hat are on both sides, so either hand can keep a beat while the other plays: a hand's kick
// and snare share a finger, and its hats sit under the next one. Clap and low tom are only on the left, shaker and high
// tom only on the right. The hats and the shaker cut each other off, as one pair of cymbals would.
// The notes change as they climb: a double bass, a nylon string, a vibraphone. D minor pentatonic all the way.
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
  kick: { pad: 36, choke: 3, shape: "ring" }, snare: { pad: 38, choke: 2, shape: "burst" },
  hat: { pad: 42, choke: 1, shape: "dots", vel: 0.85 }, open: { pad: 46, choke: 1, shape: "petal", vel: 0.7 }, shaker: { pad: 70, choke: 1, shape: "wipe" },
  clap: { pad: 39, choke: 4, shape: "strike" }, low: { pad: 45, choke: 5, shape: "spin", vel: 0.8 }, high: { pad: 48, choke: 6, shape: "spin", vel: 0.75 },
};
const SHAPES = ["ring", "burst", "wipe", "spin", "strike", "dots", "petal"];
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
  pads = grid.flatMap((row, r) => row.map((what, c) => ({ what, right: c >= cols / 2, x: left + (c + 0.5) * cell.w, y: top + (r + 0.5) * cell.h, glow: 0 })));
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
  p.glow = 1; spawn(p);
}
function spawn(p) {
  const drum = DRUMS[p.what], seed = drum ? drum.pad : p.what;   // the same drum is the same shape and colour on both sides
  const col = THEMES[(themeIndex + 1 + (seed % (THEMES.length - 1))) % THEMES.length].bg;
  anims.push({ shape: drum ? drum.shape : SHAPES[p.what % SHAPES.length], x: p.x, y: p.y, t0: millis(), life: drum ? 500 : 900, col, seed, a: random(TWO_PI) });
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
  drawPads();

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
// Where the sounds are: a ring for a drum, a bead for a note, smaller as it gets higher.
function drawPads() {
  const size = min(cell.w, cell.h);
  for (const p of pads) {
    p.glow *= 0.9; drawingContext.globalAlpha = 0.4 + 0.6 * p.glow;
    if (DRUMS[p.what]) { noFill(); stroke(theme().fg); strokeWeight(1 + p.glow); circle(p.x, p.y, size * (p.what === "kick" ? 0.4 : p.what === "snare" ? 0.3 : 0.2)); }
    else { noStroke(); fill(theme().fg); circle(p.x, p.y, map(p.what, 0, 17, 16, 5) * (1 + p.glow * 0.5)); }
  }
  drawingContext.globalAlpha = 1;
}

function ease(p) { return 1 - pow(1 - p, 3); }

function drawAnim(a, p) {
  const e = ease(p), fade = 1 - p, S = min(width, height);
  push(); translate(a.x, a.y);
  const c = color(a.col);
  switch (a.shape) {
    case "ring":
      noFill(); stroke(c); strokeWeight(14 * fade + 1); circle(0, 0, S * 0.5 * e); break;
    case "burst":
      noStroke(); fill(c);
      for (let i = 0; i < 12; i++) { const ang = a.a + (i / 12) * TWO_PI, r = S * 0.28 * e; circle(cos(ang) * r, sin(ang) * r, 18 * fade); }
      break;
    case "wipe": {
      pop(); push(); noStroke(); fill(c);
      const h = height * 0.22, y = a.y - h / 2;
      const x0 = p < 0.5 ? 0 : width * (p - 0.5) * 2, x1 = width * min(1, p * 2);
      rect(x0, y, x1 - x0, h); break;
    }
    case "spin":
      rotate(a.a + e * PI); noStroke(); fill(c); rectMode(CENTER);
      square(0, 0, S * 0.22 * (1 - e * 0.6)); break;
    case "strike":
      rotate(a.a); stroke(c); strokeWeight(8 * fade + 1); line(-S * 0.6 * e, 0, S * 0.6 * e, 0); break;
    case "dots":
      noStroke(); fill(c); randomSeed(a.seed);
      for (let i = 0; i < 24; i++) circle(random(-1, 1) * S * 0.3 * e, random(-1, 1) * S * 0.3 * e, 10 * fade + 2);
      randomSeed(millis()); break;
    case "petal":
      noStroke(); fill(c); rotate(a.a);
      for (let i = 0; i < 6; i++) { rotate(TWO_PI / 6); ellipse(S * 0.1 * e, 0, S * 0.18 * e, S * 0.05 * fade); }
      break;
  }
  pop();
}
