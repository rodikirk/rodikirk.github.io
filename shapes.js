// shapes: every key is a sound and a shape of its own, laid out for two hands. (It was called keys.)
//
// The drums are on the outside and the notes run through the middle, low at the bottom left to high at the top right.
// Kick, snare, hat and open hat are on both sides, so either hand can keep a beat while the other plays: a hand's kick
// and snare share a finger, and its hats sit under the next one. Clap and low tom are only on the left, shaker and high
// tom only on the right. The hats and the shaker cut each other off, as one pair of cymbals would.
// The notes change as they climb: a double bass, a nylon string, a vibraphone. They are the next eighteen notes up from D
// of whatever scale the creature in the corner is.
//
// Every sound is a character, and what it looks like comes from what it sounds like (see characters.js).
//
// A keyboard plays WIDE, which is its three rows of ten. A phone held upright plays TALL: the drums along the bottom, four
// across, and above them a row for each sound, low to high from left to right. Every sound shows where you touched. Enter is the loop pedal, space the next colour, backspace clears the loop.
const WIDE = [
  ["open", "snare", 12, 13, 14, 15, 16, 17, "snare", "open"],
  ["hat", "kick", 6, 7, 8, 9, 10, 11, "kick", "hat"],
  ["clap", "low", 0, 1, 2, 3, 4, 5, "high", "shaker"],
];
const TALL = [
  [12, 13, 14, 15, 16, 17],
  [6, 7, 8, 9, 10, 11],
  [0, 1, 2, 3, 4, 5],
  ["low", "clap", "high", "shaker"],
  ["kick", "snare", "hat", "open"],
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
const D2 = 38;
let anims = [], pads = [], end0 = 0, drumSize = 1, noteSize = 1;   // end0: where the pads end, above the row with the creature and the loop pedal
let picker, notes = Scales.named("pent minor").scale;   // the creature and its pop-up: scale-picker.js. Not `scale`: p5 has that name
const above = (n) => Scales.pitch(notes, n);              // the nth note, in semitones above D2
let loop = { state: "off", start: 0, len: 0, events: [], lastPhase: 0 }; // off | rec | play | dub

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome();
  picker = ScalePicker.mount({ button: document.getElementById("who"), start: "pent minor", choose: (s) => {
    notes = s.scale; anims = anims.filter((a) => DRUMS[a.what]);
    // A loop goes on in the new scale. Without one, you hear an octave of it.
    clearTimeout(climb); let n = notes.length; const next = () => { play(n, false, 0.6); if (++n <= notes.length * 2) climb = setTimeout(next, 130); };
    if (loop.state === "off") next();
  } });
  layout();
  // The pedal goes down with the finger, not when it lifts, so the loop closes on the beat. From the keyboard it is an ordinary button.
  const loopEl = document.getElementById("loop");
  loopEl.addEventListener("pointerdown", () => { if (!picker.open) pedal(); }); loopEl.addEventListener("click", (e) => { if (!e.detail) pedal(); });
  for (const type of ["pointerdown", "click"]) document.getElementById("unloop").addEventListener(type, clearLoop);   // on the way down, as a tap soon after the last one gives no click
  hint();
}
// Nothing on the page says that it plays, so a few shapes come up by themselves once, without sound.
let touched = false;
function hint() { [0, 8, 16].forEach((what, i) => setTimeout(() => { const p = !touched && !document.hidden && pads.find((p) => p.what === what); if (p) spawn(p, 0.5); }, 700 + i * 220)); }
let climb = 0;
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
function layout() {
  const grid = width < 600 && height > width ? TALL : WIDE, left = width < 600 ? 0 : 40;
  end0 = document.getElementById("who").getBoundingClientRect().top - 4;
  const h = (end0 - barH) / grid.length;
  pads = grid.flatMap((row, r) => { let x = left; const wide = row.map((what) => (DRUMS[what] && grid === WIDE ? 1.45 : 1)), unit = (width - left) / wide.reduce((a, b) => a + b); return row.map((what, c) => {
    // Two columns of drums stand in a zigzag, which leaves each one more room.
    const w = wide[c] * unit, mid = x + w / 2, zig = grid === WIDE && DRUMS[what] ? (c === 0 || c === row.length - 1 ? -0.22 : 0.22) * h : 0; x += w;
    return { what, right: c >= row.length / 2, x: mid, y: barH + (r + 0.5) * h + zig, w, h };
  }); });
  // Small enough on a phone that a note at the edge need not move in over its neighbour to be seen.
  noteSize = min(width, height) * (grid === TALL ? 0.7 : height < 480 ? 0.85 : 1);
  // As big as the drums can be without any two covering each other.
  const drums = pads.filter((p) => DRUMS[p.what]);
  const touching = () => { const at = drums.map(stand); return drums.some((a, i) => drums.some((b, j) => j > i && Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) < drumSize * (ROOM[a.what] + ROOM[b.what]))); };
  drumSize = min(width, height); while (drumSize > 40 && touching()) drumSize *= 0.98;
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
  const pitch = D2 + above(what), hz = 440 * 2 ** ((pitch - 69) / 12), pan = ((what % 6) / 5 - 0.5) * 0.8;   // each sound runs from left to right
  if (what < 6) rk.note({ strip: 2, instrument: "upright-bass", pitch, velocity: Math.sqrt(vel), pan: pan * 0.4 });
  else if (what < 12) Audio.pluck(hz, vel, 0.24 + (what - 6) * 0.04, 0.15, undefined, pan);
  else Audio.bell(hz, vel, 1.6, 0.3, undefined, pan);
}
function play(what, right, vel = 0.8) {
  ring(what, right, vel);
  const p = pads.find((p) => p.what === what && p.right === right) || pads.find((p) => p.what === what); if (!p) return;
  spawn(p, vel); if (!DRUMS[what]) picker.answer(above(what), p.y);
}
// It stands where its key is, moved in from the edge far enough to be seen whole.
function stand(p) {
  const big = DRUMS[p.what] ? drumSize * ROOM[p.what] : noteSize * reach(p.what) * 0.86;
  return { x: constrain(p.x, big, width - big), y: constrain(p.y, barH + big, (DRUMS[p.what] ? end0 : height) - big) };
}
function spawn(p, vel) {
  const what = p.what, drum = DRUMS[what], now = millis();
  // Struck again, it starts again. Cut off by another sound, it shuts.
  anims = anims.filter((a) => a.what !== what);
  if (drum) for (const a of anims) if (a.choke === drum.choke && !a.cut) a.cut = now;
  side = -side;
  anims.push({ what, choke: drum && drum.choke, t0: now, life: lifeOf(what) * 1000, loud: Math.sqrt(vel / 0.8), side, ...stand(p) });
}
let side = 1;   // the foot it lands on: left, then right

// ---------- hands ----------
const held = new Set();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === " " || e.key === "Enter") && e.target.matches("button:focus-visible, a:focus-visible, input:focus-visible")) return;   // it presses what the keyboard is on
  if (e.key === " ") { e.preventDefault(); if (!e.repeat) nextTheme(); return; }
  if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) pedal(); return; }
  if (e.key === "Backspace") { e.preventDefault(); clearLoop(); return; }
  const r = CODES.findIndex((row) => row.includes(e.code)); if (r < 0) return;
  e.preventDefault(); if (held.has(e.code)) return;   // held down is one note
  held.add(e.code);
  const c = CODES[r].indexOf(e.code); hit(WIDE[r][c], c > 4);
});
addEventListener("keyup", (e) => held.delete(e.code));
addEventListener("blur", () => held.clear());
// Every finger is its own press, so two thumbs never set each other off.
addEventListener("pointerdown", (e) => {
  if (!pads.length || (e.target.closest && e.target.closest(".bar, .menu, .who, .picker, .pedals"))) return;
  if (picker.open) return;   // a tap outside the pop-up only closes it
  if (e.clientY > end0) return;
  let best = pads[0], far = Infinity;
  for (const p of pads) { const d = max(abs(e.clientX - p.x) / p.w, abs(e.clientY - p.y) / p.h); if (d < far) { far = d; best = p; } }
  hit(best.what, best.right);
});
function hit(what, right) { touched = true; play(what, right); record(what, right); }

// ---------- loop pedal: once to record, again to close the loop, then on and off to overdub ----------
function pedal() {
  const now = millis();
  if (loop.state === "off") { loop = { state: "rec", start: now, len: 0, events: [], lastPhase: 0 }; }
  else if (loop.state === "rec" && !loop.len) { loop.len = max(400, now - loop.start); loop.state = "play"; loop.lastPhase = (now - loop.start) % loop.len; }
  else if (loop.state === "play") loop.state = "dub";
  else if (loop.state === "dub") loop.state = "play";
}
function clearLoop() { loop = { state: "off", start: 0, len: 0, events: [], lastPhase: 0 }; }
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
  background(theme().bg); picker.draw();
  const now = millis();

  anims = anims.filter((a) => now - a.t0 < a.life && !(a.cut && now - a.cut > SHUT));
  for (const a of [...anims].sort((a, b) => !!a.choke - !!b.choke)) drawCharacter(a, (now - a.t0) / 1000, a.cut ? (now - a.cut) / SHUT : 0, DRUMS[a.what] ? drumSize : noteSize);

  // The loop pedal says what it is doing, and what it holds runs along above it.
  const t = touch.matches, label = { off: t ? "loop" : "loop: enter", rec: t ? "● tap to close" : "● enter to close", play: t ? "tap to add" : "enter to add", dub: "● adding" }[loop.state], el = document.getElementById("loop");
  if (el.textContent !== label) { el.textContent = label; el.toggleAttribute("data-on", loop.state !== "off"); document.getElementById("unloop").hidden = !loop.len; }
  if (loop.len) {
    const ph = ((now - loop.start) % loop.len) / loop.len, b = el.getBoundingClientRect(), x = b.right - 160, y = b.bottom - 6;
    stroke(theme().fg); strokeWeight(2); line(x, y, x + 160 * ph, y);
    noStroke(); fill(theme().fg); for (const e of loop.events) circle(x + 160 * (e.at / loop.len), y - 5, 3);
  }
}
