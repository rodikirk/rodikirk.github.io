// Strings: six bare strings, tuned to a scale. Strum across them, tap one, or pull one and let it go. The creature in
// the corner is the scale: tap it to choose another, or press left and right to step through them. The loop pedal keeps
// an arpeggio going, and it goes on in the new tuning when you change the scale.
//
// Hands: a string sounds as the finger lands. The whole page plays: between two strings you brush the nearer one, softly.
// Pull a string and let go, and it snaps back, louder the further it was pulled; pulled too far it slips off the finger.
// A faster strum is louder. Near the middle of a string is round, near an end is bright. Every finger is its own hand.
// A bead stays on each string where it was last plucked, and is bigger for a harder one. Space strums the strings from their
// beads, and stops them while they ring. With a loop it stops the loop, or starts it again.
//
// The scales are in scales.js, the creature and its pop-up in scale-picker.js, the tunings and the sound of a string in
// strings-tuning.js, the loop in loop-pedal.js.
const SEG = 60, COUNT = 6, T = StringTuning;
const RATE = 180;                      // steps of the strings a second, whatever the screen's rate
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let strings = [], engaged = false;
const hands = new Map();               // one for each finger that is down. s: the string it holds, if it holds one
let mode = T.MODES.find((m) => m.name === "minor"), notes = mode.home;   // notes: lowest first
const now = () => performance.now() / 1000;
// Colour rule: playing never changes the colour, however you play. Only the bar's own button does.

// Nothing is drawn while nothing moves, so a page left open does not run a phone warm.
let awake = 0;
function wake() { awake = now() + 4; }   // long enough for the creature to stop shaking

// ---------- sound: one rk-sound instrument on its own strip, so the strings have a room to themselves ----------
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) {
    ready = true; rk.loadInstrument(T.PATCH);
    rk.master.reverb({ size: 1.1, decay: 2.8, damp: 4500, predelay: 0.02, lowcut: 200, level: 1 });
    rk.strip(1).sends({ reverb: 0.26, room: 0.12, delay: 0.05 });
  }
  return rk;
}
// `at` is how far along the string: near the middle is round, near an end is bright. It is heard where it was plucked, and the
// low strings stand a little to the left. `wait` is how soon it sounds.
function ring(s, vel, at, dir, wait = 0) {
  picker.answer(s.pitch - T.ROOT, s.y);
  const i = strings.indexOf(s); if (!looping) pedal.record({ i, vel, at, dir });
  const rk = sound(); if (!rk) return;
  s.id = rk.nextId(); s.rang = now();
  rk.note({ strip: 1, instrument: T.PATCH.id, id: s.id, pitch: s.pitch, velocity: constrain(vel, 0.05, 1), bright: constrain(map(abs(at - 0.5), 0, 0.5, 0.3, 0.75) + 0.25 * (vel - 0.6), 0.1, 0.95), pan: map(i, 0, COUNT - 1, 0.2, -0.2) + 0.5 * (at - 0.5), when: wait ? rk.now() + wait : undefined });
}

// ---------- loop: a string and how it was plucked, not a note, so it follows the tuning ----------
let pedal, looping = false;   // looping: the loop is plucking, not a hand
function again({ i, vel, at, dir }, wait) { looping = true; pluck(strings[i], at, vel * 0.85, dir, wait); looping = false; }

// ---------- tuning ----------
function tune(m, to) {
  mode = m; notes = to;
  for (const [i, s] of strings.entries()) s.pitch = T.ROOT + notes[COUNT - 1 - i];
  if (picker.scale.name !== m.name) picker.set(m.name);
  document.getElementById("told").textContent = `${m.name}: ${notes.map((n) => T.spell(m, n)).join(" ")}`;
}
// Every string in turn, low to high, each from its bead.
let strumming = 0;
function strumAll() {
  const mine = ++strumming; engaged = true;
  for (let i = COUNT - 1; i >= 0; i--) setTimeout(() => { const s = strings[i]; if (mine === strumming) pluck(s, s.at ?? 0.3, s.hard || 0.62, 1); }, (COUNT - 1 - i) * 75);
}
// A hand laid across them all.
function hush() { strumming++; for (const s of strings) { s.hushed = true; s.rang = -9; } const rk = sound(); if (rk) rk.allNotesOff(1); wake(); }
let picker;   // the creature and its pop-up: scale-picker.js
function choose(m) { tune(m, m.home); wake(); if (!pedal.moving) strumAll(); }
function controls() {
  picker = ScalePicker.mount({ button: document.getElementById("who"), start: mode.name, choose: (s) => choose(T.MODES.find((m) => m.name === s.name)) });
  window.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest(".bar, .menu, input"))) return;
    e.preventDefault(); picker.turn(by);
  });
  pedal = LoopPedal.mount({ blocked: () => picker.open, play: again, fromFirst: true });
}

// ---------- page ----------
function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves, and more than doubles the work
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome();
  strings = Array.from({ length: COUNT }, () => ({ y: 0, pitch: 0, u: new Float32Array(SEG + 1), v: new Float32Array(SEG + 1), glow: 0, still: true, hushed: false, at: null, hard: 0, id: 0, rang: -9 }));
  controls(); tune(mode, notes); layout(); sound();   // the string is loaded and the room is set before the first touch
  document.fonts.ready.then(layout);
  // An iPhone can change the size of the page without saying so.
  if (window.ResizeObserver) new ResizeObserver(() => { if (width !== innerWidth || height !== innerHeight) windowResized(); }).observe(document.documentElement);
  for (const ms of [650, 9000]) setTimeout(() => { if (!engaged && !pedal.on) hint(); }, ms);
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
let gap = 90, reach = 26, slip = 90;   // between strings, how close to one a finger takes hold of it, and how far it can be pulled before it slips off
function layout() {
  const top = barH + min(20, height * 0.03); gap = (document.getElementById("who").getBoundingClientRect().top - top) / COUNT;
  strings.forEach((s, i) => (s.y = top + gap * (i + 0.5))); reach = min(26, gap * 0.45); slip = min(90, gap * 0.8);
  wake();
}
const x0 = () => width * 0.08, x1 = () => width * 0.92;
const along = (x) => constrain((x - x0()) / (x1() - x0()), 0.02, 0.98);
const bend = (p, t) => (p < t ? p / t : (1 - p) / (1 - t));   // the shape of a string held at t

// ---------- the strings ----------
// No instructions: the top string is pulled and let go once, silently, by nobody, and once more if nobody has touched the page.
let ghost = null;
function hint() { wake(); const s = strings[0]; s.still = false; if (calm) s.glow = 1; else ghost = { s, at: 0.32, age: 0 }; }

// A damped wave with its ends pinned. The higher it is tuned the tighter it is, and the quicker it shakes.
function shake(s, steps) {
  const g = ghost && ghost.s === s ? ghost : null, h = [...hands.values()].find((h) => h.s === s);
  if (s.still && !g && !h) return;
  const { u, v } = s, c = 0.42 + 0.018 * (s.pitch - T.ROOT), keep = s.hushed ? 0.93 : 0.994; let most = 0;
  for (let k = 0; k < steps; k++) {
    for (let i = 1; i < SEG; i++) v[i] += c * (u[i - 1] + u[i + 1] - 2 * u[i]);
    most = 0;
    for (let i = 1; i < SEG; i++) { v[i] *= keep; u[i] += v[i] * 0.33; if (s.hushed) u[i] *= 0.96; const m = Math.abs(u[i]) + Math.abs(v[i]); if (m > most) most = m; }
    // Pulled: it follows the finger. Only touched, it goes on shaking.
    const pull = g ? min(26, slip * 0.5) * sin(min(1, g.age / 60) * HALF_PI) : h ? h.pull : 0, t = g ? g.at : h ? h.at : 0;
    if (Math.abs(pull) > 3) for (let i = 1; i < SEG; i++) { u[i] += (pull * bend(i / SEG, t) - u[i]) * 0.3; v[i] *= 0.6; }
    if (g && ++g.age > 66) ghost = null;
    s.glow *= 0.973;
  }
  if (most < 0.02 && s.glow < 0.01 && !h && !ghost) { u.fill(0); v.fill(0); s.glow = 0; s.hushed = false; s.still = true; }
}
const uAt = (s, t) => { const f = t * SEG, i = Math.min(SEG - 1, Math.floor(f)); return s.u[i] + (s.u[i + 1] - s.u[i]) * (f - i); };

// Straight onto the canvas, not through p5's shapes.
let last = 0, owed = 0;
function draw() {
  const t = now(); owed += Math.min(0.1, t - last) * RATE; last = t; const steps = Math.floor(owed); owed -= steps;
  for (const s of strings) shake(s, steps);
  if (strings.every((s) => s.still) && !pedal.moving && t > awake) return;
  const x = drawingContext, { bg, fg } = theme(), a = x0(), w = x1() - a;
  x.globalAlpha = 1; x.fillStyle = bg; x.fillRect(0, 0, width, height);
  picker.draw(); pedal.draw();
  x.strokeStyle = x.fillStyle = fg; x.lineCap = x.lineJoin = "round";
  for (const [i, s] of strings.entries()) {
    x.lineWidth = 1 + i * 0.16 + s.glow * 1.5; x.globalAlpha = 0.45 + min(0.55, s.glow * 0.5);   // the low ones are thicker, as on any instrument
    x.beginPath(); x.moveTo(a, s.y); for (let k = 1; k <= SEG; k++) x.lineTo(a + (w * k) / SEG, s.y + s.u[k]); x.stroke();
    if (s.at !== null) { x.globalAlpha = 1; x.beginPath(); x.arc(a + w * s.at, s.y + uAt(s, s.at), 1.5 + 2.5 * s.hard, 0, TWO_PI); x.fill(); }
  }
  x.globalAlpha = 1;
}
// What is on the screen now, as plain lines and dots, for when one sketch turns into another.
function outline() {
  const a = x0(), w = x1() - a;
  return { lines: strings.map((s) => Array.from(s.u, (u, k) => [a + (w * k) / SEG, s.y + u]).flat()),
    dots: strings.filter((s) => s.at !== null).map((s) => [a + w * s.at, s.y + uAt(s, s.at), 1.5 + 2.5 * s.hard]) };
}

// ---------- playing ----------
// Sounded, lit, and set shaking. `snap`: it was pulled, so letting go is all the shaking it needs.
function pluck(s, at, vel, dir, wait, snap) {
  const push = (1 + 4.5 * vel) * dir * min(1, gap / 80);
  if (!calm && !snap) for (let i = 1; i < SEG; i++) s.v[i] += push * bend(i / SEG, at);
  s.glow = 0.4 + 0.6 * vel; s.still = s.hushed = false; s.at = at; s.hard = vel; wake();
  ring(s, vel, at, dir, wait);
  // Strings in one room answer each other: one with the same note, its octave or its fifth trembles too.
  if (!calm) for (const o of strings) if (o !== s && !o.hushed) { const d = abs(o.pitch - s.pitch) % 12; if (d === 0 || d === 7 || d === 5) { o.still = false; for (let i = 1; i < SEG; i++) o.v[i] += 0.12 * push * sin((i / SEG) * PI * (d ? 3 : 2)); } }
}
const force = (speed) => 0.28 + 0.62 * min(1, speed / 4) ** 0.7;   // how hard a stroke is, from the finger's speed (pixels a millisecond)
const snapped = (pull) => 0.32 + 0.63 * min(1, abs(pull) / slip);

// A stroke from one place to the next: each string on the way, in the order the hand meets them, as far apart in time as the hand was.
function sweep(p, q, ms, vel, but) {
  const met = strings.filter((s) => s !== but && (p.y - s.y) * (q.y - s.y) < 0); if (q.y < p.y) met.reverse();
  for (const s of met) { const f = (s.y - p.y) / (q.y - p.y); pluck(s, along(p.x + (q.x - p.x) * f), vel, Math.sign(q.y - p.y), f * min(ms, 24) / 1000); }
  return met.length;
}

// Pointer events (not p5's mouse/touch handlers) so a tap on a phone is one event, not two.
let mouse = null;   // where the mouse was, while no button is down
function onChrome(e) { return e.target.closest && e.target.closest(".bar, .menu, .who, .pedals, .picker"); }

window.addEventListener("pointerdown", (e) => {
  wake(); if (onChrome(e) || picker.open || (e.pointerType === "mouse" && e.button)) return;   // a tap outside the pop-up only closes it
  engaged = true; ghost = null;
  const x = e.clientX, y = e.clientY, s = strings.reduce((a, b) => (abs(b.y - y) < abs(a.y - y) ? b : a)), far = abs(y - s.y), at = along(x);
  const h = { x, y, y0: y, t: now(), t0: now(), speed: 0, pull: 0, at, s: null, near: s, vel: far < reach ? 0.62 : 0.5 - 0.2 * min(1, far / (gap * 0.5)), sang: 0, dir: y < s.y ? 1 : -1 };
  if (far < reach && ![...hands.values()].some((o) => o.s === s)) h.s = s;
  hands.set(e.pointerId, h);
  // On a phone the very first touch can only sound as it lifts: release() sees to that.
  if (Audio.running) { h.sang = h.t; pluck(s, at, h.vel, h.dir); }
});

window.addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId), q = { x: e.clientX, y: e.clientY }, t = now();
  if (h) {
    const ms = Math.max(4, (t - h.t) * 1000), way = q.y - h.y0;
    h.speed += (Math.hypot(q.x - h.x, q.y - h.y) / ms - h.speed) * 0.5; h.t = t;
    if (h.s) {
      const s = h.s; h.at = along(q.x); h.pull = way; wake();
      // Under the finger it is damped, the more the further it is pulled.
      if (h.sang && abs(way) > 8 && Audio.rk) Audio.rk.noteSet(s.id, "gain", 1 - 0.8 * min(1, abs(way) / slip), 0.04);
      // Pulled too far it slips off, and the hand goes on to the next. A quick hand takes it hardly any way at all.
      if (abs(way) > (h.speed > 0.5 ? reach * 0.7 : slip)) {
        h.s = null; h.pull = 0;
        if (h.sang && t - h.sang < 0.2) { s.still = false; if (Audio.rk) Audio.rk.noteSet(s.id, "gain", 1, 0.02); }   // it is still sounding from the touch
        else pluck(s, h.at, max(snapped(way), force(h.speed)), Math.sign(way), 0, true);
        sweep({ x: q.x, y: s.y + Math.sign(way) * 0.01 }, q, 0, force(h.speed), s); h.sang ||= -1;
      }
    } else if (sweep(h, q, ms, force(h.speed), h.sang && t - h.sang < 0.3 ? h.near : null)) h.sang ||= -1;   // not the one it has just sounded by landing near it
    h.x = q.x; h.y = q.y;
  } else if (e.pointerType === "mouse") {
    // Desktop, once sound is on: moving across a string plucks it softly, like a harp. Not on the way to and from the loop button.
    if (mouse && !onChrome(e) && Audio.running && !hands.size && (!pedal.recording || pedal.byKey)) { const ms = Math.max(4, (t - mouse.t) * 1000); if (ms < 100) sweep(mouse, q, ms, 0.5 * force(Math.hypot(q.x - mouse.x, q.y - mouse.y) / ms) + 0.05); }
    mouse = { ...q, t };
  }
});

function release(e) {
  const h = hands.get(e.pointerId); if (!h) return;
  hands.delete(e.pointerId); mouse = null; wake();
  if (h.s) h.s.still = false;
  if (e.type === "pointercancel") return;   // the phone took the finger for something of its own
  const pull = h.s ? abs(h.pull) : 0;
  // Pulled and let go, it snaps. Not after a quick touch that hardly moved: that has sounded already.
  if (pull > (h.sang && now() - h.t0 < 0.25 ? slip * 0.3 : 8)) pluck(h.s, h.at, snapped(h.pull), -Math.sign(h.pull), 0, true);
  else if (!h.sang) pluck(h.near, h.at, h.vel, h.dir);
  else if (pull && Audio.rk) Audio.rk.noteSet(h.s.id, "gain", 1, 0.05);
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
window.addEventListener("keydown", (e) => {
  wake(); if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey || picker.open || (e.target.closest && e.target.closest("a, button, input, dialog"))) return;
  e.preventDefault(); engaged = true;
  if (pedal.on && !pedal.recording) pedal.toggle();
  else if (pedal.recording || !strings.some((s) => now() - s.rang < 5)) strumAll();   // the page shaking a string by itself is not a sound to stop
  else hush();
});
document.addEventListener("rk-field", wake);
document.addEventListener("visibilitychange", () => { last = now(); wake(); if (document.hidden) { hands.clear(); mouse = null; } });
window.addEventListener("pageshow", wake);
