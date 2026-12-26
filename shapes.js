// shapes: every key is a sound and a shape of its own, laid out for two hands. (It was called keys.)
//
// The drums are on the outside and the notes run through the middle, low at the bottom left to high at the top right.
// Kick, snare, hat and open hat are on both sides, so either hand can keep a beat while the other plays: a hand's kick
// and snare share a finger, and its hats sit under the next one. Clap and low tom are only on the left, shaker and high
// tom only on the right. The hats and the shaker cut each other off, as one pair of cymbals would.
// The notes change as they climb: a double bass, a nylon string, a vibraphone. They are the next eighteen notes up from D
// of whatever scale the creature in the corner is.
//
// Every sound is a character, and what it looks like comes from what it sounds like (see characters.js). They are all there
// from the start, asleep: small and faint. Play one and it wakes, and when its sound is over it lies down again in full
// colour, so what you have just played can be seen. When you begin something new after a rest, the last one fades.
//
// Hands: touch one in the middle and it is loud and round, near its edge soft and bright. Draw a finger across and every
// one on the way sounds, louder the quicker you go. Hold one and it rolls, swelling. Hold two and they take turns, joined by
// a string; hold more and it goes round them all, in the order they were touched. With a loop going, it goes round in time.
//
// A keyboard plays WIDE, which is its three rows of ten. A phone held upright plays TALL: the drums along the bottom, four
// across, and above them a row for each sound, low to high from left to right. Space sets what you last played going round,
// or stops it, or starts it again. Enter is the loop pedal, backspace clears the loop.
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
const D2 = 38, HOLD = 0.4, TURN = 0.125, REST = 3;   // seconds: held this long it rolls; between the strokes of a roll; and a pause that ends what you were playing
// What space plays if nothing has been played yet: [sound, sixteenth, loudness].
const OPENING = [["kick", 0, 0.8], [0, 0, 0.7], [7, 3, 0.6], ["hat", 4, 0.5], [9, 6, 0.6], ["snare", 8, 0.6], [14, 8, 0.6], ["kick", 10, 0.5], [0, 10, 0.55], [8, 12, 0.6], ["hat", 12, 0.5],
  ["kick", 16, 0.8], [3, 16, 0.7], [10, 19, 0.6], ["hat", 20, 0.5], [7, 22, 0.6], ["snare", 24, 0.6], [16, 24, 0.5], [1, 26, 0.6], ["kick", 26, 0.5], ["hat", 28, 0.5], [12, 30, 0.5]];
let anims = [], pads = [], end0 = 0, drumSize = 1, noteSize = 1;   // end0: where the pads end, above the row with the creature and the loop pedal
let picker, notes = Scales.named("pent minor").scale;   // the creature and its pop-up: scale-picker.js. Not `scale`: p5 has that name
const above = (n) => Scales.pitch(notes, n);              // the nth note, in semitones above D2
const now = () => performance.now() / 1000;
let pedal;   // loop-pedal.js
// Nothing is drawn while nothing moves, so a page left open does not run a phone warm.
let awake = 0;
function wake() { awake = now() + 4; }   // long enough for the creature to stop shaking

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves, and more than doubles the work
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome();
  picker = ScalePicker.mount({ button: document.getElementById("who"), start: "pent minor", choose: (s) => {
    notes = s.scale; anims = anims.filter((a) => DRUMS[a.what]); wake();
    for (const p of pads) if (!DRUMS[p.what]) { p.stale = true; p.mark = false; }
    // A loop goes on in the new scale. Without one, you hear an octave of it.
    clearTimeout(climb); let n = notes.length; const next = () => { play({ what: n, vel: 0.6 }); if (++n <= notes.length * 2) climb = setTimeout(next, 130); };
    if (!pedal.moving) next();
  } });
  layout(); sound();   // the instruments are loaded before the first touch
  pedal = LoopPedal.mount({ blocked: () => picker.open, play: (k, wait) => play({ ...k, vel: k.vel * 0.85 }, wait) });
  document.fonts.ready.then(layout);
  // An iPhone can change the size of the page without saying so.
  if (window.ResizeObserver) new ResizeObserver(() => { if (width !== innerWidth || height !== innerHeight) windowResized(); }).observe(document.documentElement);
  // Nothing on the page says that it plays, so a few of them stir by themselves once, without sound.
  [0, 8, 16].forEach((what, i) => setTimeout(() => { const p = !touched && !document.hidden && pads.find((p) => p.what === what); if (p) spawn(p, 0.5, true); }, 600 + i * 220));
}
let touched = false, climb = 0;
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
function layout() {
  const grid = width < 600 && height > width ? TALL : WIDE, left = width < 600 ? 0 : 40, old = pads;
  end0 = document.getElementById("who").getBoundingClientRect().top - 4;
  const h = (end0 - barH) / grid.length;
  pads = grid.flatMap((row, r) => { let x = left; const wide = row.map((what) => (DRUMS[what] && grid === WIDE ? 1.45 : 1)), unit = (width - left) / wide.reduce((a, b) => a + b); return row.map((what, c) => {
    // Two columns of drums stand in a zigzag, which leaves each one more room. The notes climb a little as they go up.
    const w = wide[c] * unit, mid = x + w / 2, right = c >= row.length / 2, shift = !DRUMS[what] ? 0.17 - 0.068 * (what % 6) : grid === WIDE ? (c === 0 || c === row.length - 1 ? -0.22 : 0.22) : 0; x += w;
    const was = old.find((p) => p.what === what && p.right === right) || old.find((p) => p.what === what);
    return { what, right, x: mid, y: barH + (r + 0.5 + shift) * h, w, h, side: (r + c) % 2 ? 1 : -1, loud: 1, mark: !!was && was.mark, lit: was ? was.lit : 0, stale: true, sprite: null };
  }); });
  // Small enough on a phone that a note at the edge need not move in over its neighbour to be seen.
  noteSize = min(width, height) * (grid === TALL ? 0.7 : height < 480 ? 0.85 : 1);
  // As big as the drums can be without any two covering each other.
  const drums = pads.filter((p) => DRUMS[p.what]);
  const touching = () => { const at = drums.map((p) => stand(p, 1)); return drums.some((a, i) => drums.some((b, j) => j > i && Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) < drumSize * (ROOM[a.what] + ROOM[b.what]))); };
  drumSize = min(width, height); while (drumSize > 40 && touching()) drumSize *= 0.98;
  for (const p of pads) p.fit = DRUMS[p.what] ? 1 : min(1, (0.5 * p.w) / (noteSize * reach(p.what) * 0.2));   // asleep, no wider than its key
  for (const a of anims) a.pad = pads.find((p) => p.what === a.what) || a.pad;
  wake();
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
// `edge` is how far from its middle it was struck, 0 to 1: a string is brighter there, and a drum's skin is tighter.
function ring({ what, right, vel, edge = 0 }, wait = 0) {
  const rk = sound(); if (!rk) return;
  const drum = DRUMS[what], when = wait ? rk.now() + wait : undefined;
  if (drum) { rk.note({ strip: 1, instrument: "boom-bap-kit", pitch: drum.pad, velocity: Math.sqrt(vel * (drum.vel || 1)), tune: 1.5 * edge, pan: what === "kick" || what === "snare" ? 0 : right ? 0.3 : -0.3, when }); return; }
  const pitch = D2 + above(what), hz = 440 * 2 ** ((pitch - 69) / 12), pan = ((what % 6) / 5 - 0.5) * 0.8;   // each sound runs from left to right
  if (what < 6) rk.note({ strip: 2, instrument: "upright-bass", pitch, velocity: Math.sqrt(vel), bright: 0.08 + 0.22 * edge, pan: pan * 0.4, when });
  else if (what < 12) Audio.pluck(hz, vel, 0.24 + (what - 6) * 0.04 + 0.25 * edge, 0.15, when, pan);
  else Audio.bell(hz, vel, 1.6, 0.3, when, pan);
}
// k: { what, right, vel, edge }. `roll`: it is one stroke of a roll.
function play(k, wait = 0, roll) {
  ring(k, wait); wake();
  const p = pads.find((p) => p.what === k.what && p.right === k.right) || pads.find((p) => p.what === k.what); if (!p) return;
  spawn(p, k.vel, false, roll); if (!DRUMS[k.what]) picker.answer(above(k.what), p.y);
}

// ---------- the characters: asleep, or awake for as long as their sound lasts ----------
// Where one stands: where its key is, moved in from the edge far enough to be seen whole. `big`: how much of its full size it is now.
function stand(p, big) {
  const r = DRUMS[p.what] ? drumSize * ROOM[p.what] : noteSize * reach(p.what) * 0.86 * big;
  return { x: constrain(p.x, r, width - r), y: constrain(p.y, barH + r, (DRUMS[p.what] ? end0 : height) - r) };
}
const lastsFor = (what) => lifeOf(what) * (DRUMS[what] ? 0.85 : 1);   // a drum lies down before it has shrunk to nothing
const sizeAt = (what, t) => (DRUMS[what] ? 1 : 0.3 + 0.7 * Math.pow(10, -0.45 * Math.max(0, t) / FALL[what]));   // as in drawNote
let side = 1;   // the foot it lands on: left, then right
// `quiet`: it only stirs, and nobody has played it. `roll`: it is up already, so it does not grow from nothing again.
function spawn(p, vel, quiet, roll) {
  const drum = DRUMS[p.what], t = now(), was = anims.find((a) => a.what === p.what); wake();
  // Struck again, it starts again. Cut off by another sound, it shuts.
  anims = anims.filter((a) => a !== was);
  if (drum) for (const a of anims) if (a.choke === drum.choke && !a.cut) a.cut = t;
  side = -side; if (!quiet) p.mark = true;
  Object.assign(p, { side, loud: Math.sqrt(vel / 0.8), stale: true });
  anims.push({ what: p.what, pad: p, choke: drum && drum.choke, t0: t - (roll && was ? 0.05 : 0), life: lifeOf(p.what) * 1000, loud: p.loud, side, x: 0, y: 0, dx: was ? was.dx : 0, dy: was ? was.dy : 0 });
}
// How one looks asleep is how it looks as its sound ends. It is drawn once, on the page's canvas before anything else is, and kept as a picture.
function doze(p) {
  const drum = DRUMS[p.what], S = drum ? drumSize : noteSize, d = pixelDensity(), half = Math.ceil(drum ? S * ROOM[p.what] * 0.8 : S * reach(p.what) * 0.6), x = drawingContext;
  const c = (p.sprite ||= document.createElement("canvas")); c.width = c.height = 2 * half * d; p.half = half; p.stale = false;
  x.globalAlpha = 1; x.clearRect(0, 0, 2 * half + 1, 2 * half + 1);
  drawCharacter({ what: p.what, x: half, y: half, side: p.side, life: lifeOf(p.what) * 1000, loud: p.loud * (calm.matches ? 0.4 : 1) }, lastsFor(p.what), 0, S);
  c.getContext("2d").drawImage(x.canvas, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
}
const FAINT = 0.32;

let last = 0;
function draw() {
  const t = now(), dt = Math.min(0.1, t - last), x = drawingContext, up = new Set(); last = t;
  roll(t);
  anims = anims.filter((a) => t - a.t0 < lastsFor(a.what) && !(a.cut && t - a.cut > SHUT / 1000));
  let moving = anims.length || hands.size || pedal.moving || t < awake;
  for (const p of pads) { const to = p.mark ? 1 : 0; if (p.lit !== to) { p.lit = to || calm.matches ? to : Math.max(0, p.lit - dt * 1.6); moving = true; } if (p.stale) moving = true; }
  if (!moving) return;
  for (const a of anims) up.add(a.pad);
  for (const p of pads) if (p.stale && !up.has(p)) doze(p);
  x.globalAlpha = 1; background(theme().bg); picker.draw();
  for (const p of pads) if (!up.has(p)) { const s = stand(p, 0.3), r = p.half * p.fit * (0.75 + 0.25 * p.lit); x.globalAlpha = FAINT + (1 - FAINT) * p.lit; x.drawImage(p.sprite, s.x - r, s.y - r, 2 * r, 2 * r); }
  x.globalAlpha = 1;
  // Awake, it leans to the finger, and comes back when it is let go.
  for (const a of anims) {
    const h = [...hands.values()].find((h) => h.pad === a.pad && h.x !== undefined), s = stand(a.pad, sizeAt(a.what, t - a.t0)), k = 1 - Math.exp(-dt * 14);
    if (!calm.matches) { a.dx += ((h ? 0.5 * (h.x - s.x) : 0) - a.dx) * k; a.dy += ((h ? 0.5 * (h.y - s.y) : 0) - a.dy) * k; }
    a.x = s.x + a.dx; a.y = s.y + a.dy;
  }
  tie(t);
  for (const a of [...anims].sort((a, b) => !!a.choke - !!b.choke)) drawCharacter(a, t - a.t0, a.cut ? 0.5 * (t - a.cut) / (SHUT / 1000) : 0, DRUMS[a.what] ? drumSize : noteSize);
  pedal.draw();
}
// The string that joins those that are taking turns. It shakes with each turn.
function tie(t) {
  const at = turning(t).map((h) => anims.find((a) => a.pad === h.pad) || stand(h.pad, 0.3)); if (at.length < 2) return;
  const x = drawingContext, age = t - turned, bow = calm.matches ? 0 : 14 * Math.exp(-age * 9) * Math.cos(age * 60);
  x.strokeStyle = theme().fg; x.lineWidth = 1.5; x.globalAlpha = 0.6; x.beginPath();
  for (let i = 0; i < (at.length > 2 ? at.length : 1); i++) { const a = at[i], b = at[(i + 1) % at.length], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; x.moveTo(a.x, a.y); x.quadraticCurveTo((a.x + b.x) / 2 - ((b.y - a.y) / d) * bow, (a.y + b.y) / 2 + ((b.x - a.x) / d) * bow, b.x, b.y); }
  x.stroke(); x.globalAlpha = 1;
}
// What is on the screen now, as plain lines and dots, for when one sketch turns into another: first those awake, then those just played.
function outline() {
  const t = now(), lines = [], dots = [];
  for (const p of [...pads].sort((a, b) => rank(b) - rank(a))) {
    const a = anims.find((a) => a.pad === p), big = a ? sizeAt(p.what, t - a.t0) : 0.3, s = a && a.x ? a : stand(p, big);
    if (DRUMS[p.what]) { dots.push([s.x, s.y, drumSize * 0.05]); continue; }
    const R = noteSize * reach(p.what) * 0.82 * big * p.loud, form = FORMS[placeOf(p.what)];
    if (lines.length < 12) lines.push(Array.from({ length: 61 }, (_, i) => { const q = form[(i * 2) % STEPS]; return [s.x + q[0] * R, s.y + q[1] * R]; }).flat());
    dots.push([s.x, s.y, Math.max(1, R * 0.17)]);
  }
  return { lines, dots };
}
const rank = (p) => (anims.some((a) => a.pad === p) ? 2 : p.mark ? 1 : 0);

// ---------- hands ----------
const hands = new Map();   // one for each finger or key that is down, in the order they came: { pad, since, x, y, t, vel, edge }
// How far a place is from a pad, 0 in its middle and 0.5 at its edge.
const off = (p, x, y) => max(abs(x - p.x) / p.w, abs(y - p.y) / p.h);
const nearest = (x, y) => pads.reduce((a, b) => (off(b, x, y) < off(a, x, y) ? b : a));
const touch = (h) => { h.edge = min(1, 2 * off(h.pad, h.x, h.y)); };
// Something a hand played. It is kept, so that space can play it again.
let phrase = null, mine = false;   // phrase: [{ what, at }]. mine: the loop there is was made by space
function strike(h, vel, wait = 0, roll) {
  const k = { what: h.pad.what, right: h.pad.right, vel, edge: h.edge || 0 }, t = now() + wait;
  touched = true;
  if (!pedal.moving) {
    if (!phrase || t - phrase[phrase.length - 1].at > REST) { phrase = []; if (!pedal.on || mine) for (const p of pads) p.mark = false; }
    phrase.push({ what: k, at: t }); if (phrase.length > 64) phrase.shift();
  }
  if (pedal.recording) mine = false;
  play(k, wait, roll); pedal.record(k);
}
function goRound() {
  if (pedal.on && !(mine && !pedal.moving && phrase && phrase.length > 1)) { pedal.toggle(); return; }
  if (phrase && phrase.length > 1) {
    // As it was played, with a gap before it comes round that is like the gaps in it.
    const t0 = phrase[0].at, gaps = phrase.slice(1).map((e, i) => e.at - phrase[i].at).filter((g) => g > 0.06).sort((a, b) => a - b), tail = constrain(gaps[gaps.length >> 1] || 0.4, 0.15, 1);
    pedal.fill(phrase.map((e) => ({ what: e.what, at: e.at - t0 })), phrase[phrase.length - 1].at - t0 + tail);
  } else pedal.fill(OPENING.map(([what, at, vel]) => ({ what: { what, vel, right: at >= 16 }, at: at * 0.15 })), 32 * 0.15);
  mine = true; phrase = null; touched = true;
}
// Those that have been held long enough take turns. The strokes are sent a little early, with their exact time.
let turn = 0, due = 0, turned = 0, since = 0;
const turning = (t) => [...hands.values()].filter((h) => t - h.since > HOLD);
function roll(t) {
  const held = turning(t); if (!held.length || document.hidden || !Audio.running) { due = 0; return; }
  const beat = pedal.beat(TURN), every = beat ? beat.every : TURN;
  if (!due) { due = t + (beat ? beat.wait : 0); turn = 0; since = t; }
  if (due < t - 0.1) due = t;
  while (due < t + 0.05) {
    const h = held[turn % held.length], swell = min(1, (t - since) / 1.6);
    if (held.length > 1 || !(h.pad.what < 6) || turn % 2 === 0) { strike(h, (0.28 + 0.42 * swell) * (1 - 0.35 * (h.edge || 0)), Math.max(0, due - t), true); turned = t; }   // the double bass rolls at half the speed
    turn++; due += every;
  }
}

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === " " && e.target.matches("button:focus-visible, a:focus-visible, input:focus-visible")) return;   // it presses what the keyboard is on
  if (e.key === " ") { e.preventDefault(); if (!e.repeat && !picker.open) { wake(); goRound(); } return; }
  const r = CODES.findIndex((row) => row.includes(e.code)); if (r < 0) { wake(); return; }
  e.preventDefault(); if (hands.has(e.code)) return;
  const c = CODES[r].indexOf(e.code), what = WIDE[r][c], pad = pads.find((p) => p.what === what && p.right === c > 4) || pads.find((p) => p.what === what);
  const h = { pad, since: now() }; hands.set(e.code, h); strike(h, 0.8);
});
addEventListener("keyup", (e) => hands.delete(e.code));
addEventListener("blur", () => hands.clear());
// Every finger is its own press, so two thumbs never set each other off.
addEventListener("pointerdown", (e) => {
  wake();
  if (!pads.length || (e.target.closest && e.target.closest(".bar, .menu, .who, .picker, .pedals"))) return;
  if (picker.open || (e.pointerType === "mouse" && e.button)) return;   // a tap outside the pop-up only closes it
  const x = e.clientX, y = e.clientY, h = { pad: nearest(x, y), since: now(), x, y, t: now(), speed: 0 }; touch(h);
  hands.set(e.pointerId, h); strike(h, 0.9 - 0.42 * h.edge);
});
addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId); if (!h) return;
  const t = now(), ms = Math.max(4, (t - h.t) * 1000), far = Math.hypot(e.clientX - h.x, e.clientY - h.y), n = Math.ceil(far / 12), x0 = h.x, y0 = h.y;
  h.speed += (far / ms - h.speed) * 0.5; h.t = t;
  // Along the way in small steps, so that a quick hand misses none.
  for (let i = 1; i <= n; i++) {
    h.x = x0 + ((e.clientX - x0) * i) / n; h.y = y0 + ((e.clientY - y0) * i) / n;
    const p = nearest(h.x, h.y); if (p === h.pad || off(p, h.x, h.y) > off(h.pad, h.x, h.y) - 0.05) continue;
    h.pad = p; h.since = t; h.edge = 0.3; strike(h, 0.3 + 0.55 * min(1, h.speed / 3) ** 0.7, ((i / n) * min(ms, 24)) / 1000);
  }
  touch(h);
});
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { hands.delete(e.pointerId); wake(); });
document.addEventListener("rk-field", () => { for (const p of pads) p.stale = true; wake(); });
document.addEventListener("visibilitychange", () => { last = now(); wake(); if (document.hidden) hands.clear(); });
addEventListener("pageshow", wake);
