// Strings: six bare strings, tuned to a mode. Strum across them, tap one, or pull one until it slips. Pick another mode,
// or press random for a mode and a tuning nobody chose. Space strums them all.
// The tunings and the sound of a string are in strings-tuning.js.
const SEG = 60, COUNT = 6, T = StringTuning;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let strings = [], prev = null, held = null, downAt = null, moved = false, tray;
let mode = T.MODES.find((m) => m.name === "minor"), notes = mode.home;   // notes: lowest first
// Colour rule: each gesture that plays the strings (a strum, a tap, a bend) steps to the next colour once,
// when you let go. Hover plucks and choosing a mode never change it; random does.
let played = false;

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
// `at` is how far along the string: near the middle is round, near an end is bright. Strings stand a little apart, low to the left.
function ring(s, vel, at) {
  const rk = sound(), i = strings.indexOf(s); if (!rk) return;
  rk.note({ strip: 1, instrument: T.PATCH.id, pitch: s.pitch, velocity: constrain(vel, 0.05, 1), bright: map(abs(at - 0.5), 0, 0.5, 0.32, 0.8), pan: map(i, 0, COUNT - 1, 0.35, -0.35) });
}

// ---------- tuning ----------
function tune(m, to) {
  mode = m; notes = to;
  for (const [i, s] of strings.entries()) s.pitch = T.ROOT + notes[COUNT - 1 - i];
  for (const d of document.getElementById("modes").children) { const on = d.textContent === m.name; d.setAttribute("aria-checked", on); d.tabIndex = on ? 0 : -1; }
  document.getElementById("told").textContent = `${m.name}: ${notes.map((n) => T.spell(m, n)).join(" ")}`;
}
// Every string in turn, low to high.
let strumming = 0;
function strumAll() {
  const mine = ++strumming; engaged = true;
  for (let i = COUNT - 1; i >= 0; i--) setTimeout(() => mine === strumming && pluck(strings[i], 0.3, 26, 1, 0.62), (COUNT - 1 - i) * 75);
}
function controls() {
  const group = document.getElementById("modes");
  group.innerHTML = T.MODES.map((m) => `<button type="button" role="radio">${m.name}</button>`).join("");
  const doors = [...group.children], pick = (d) => { const m = T.MODES[doors.indexOf(d)]; tune(m, m.home); strumAll(); };
  group.addEventListener("click", (e) => { const d = e.target.closest("button"); if (d) pick(d); });
  group.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return;
    e.preventDefault(); const d = doors[(doors.indexOf(document.activeElement) + by + doors.length) % doors.length]; pick(d); d.focus();
  });
  document.getElementById("random").addEventListener("click", () => {
    const others = T.MODES.filter((m) => m !== mode), m = others[Math.floor(Math.random() * others.length)];
    tune(m, T.draw(m)); nextTheme(); strumAll();
  });
}

// ---------- page ----------
function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome(); // no instructions: the top string shows you (see hintPluck)
  tray = document.querySelector(".tray");
  strings = Array.from({ length: COUNT }, () => ({ y: 0, pitch: 0, u: new Float32Array(SEG + 1), v: new Float32Array(SEG + 1), glow: 0 }));
  controls(); tune(mode, notes); layout();
  new ResizeObserver(layout).observe(tray); document.fonts.ready.then(layout);
  scheduleHints();
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
let reach = 22, slip = 90;   // how close to a string counts as on it, and how far it can be pulled before it slips off the finger
function layout() {
  const top = barH + min(20, height * 0.03), step = (tray.getBoundingClientRect().top - top) / COUNT;
  strings.forEach((s, i) => (s.y = top + step * (i + 0.5))); reach = min(22, step * 0.42); slip = min(90, step * 0.8);
}
function x0() { return width * 0.08; }
function x1() { return width * 0.92; }

function draw() {
  background(theme().bg);
  for (const s of strings) {
    // Damped wave equation on SEG segments, pinned ends.
    for (let k = 0; k < 3; k++) {
      for (let i = 1; i < SEG; i++) s.v[i] += 0.45 * (s.u[i - 1] + s.u[i + 1] - 2 * s.u[i]);
      for (let i = 1; i < SEG; i++) { s.v[i] *= 0.994; s.u[i] += s.v[i] * 0.33; }
    }
    if (held && held.s === s) bendTo(s, ptr.x, ptr.y);
    s.glow *= 0.92;
    const a = x0(), segW = (x1() - a) / SEG;
    noFill(); stroke(theme().fg); strokeWeight(1 + s.glow * 1.5); drawingContext.globalAlpha = 0.45 + min(0.55, s.glow * 0.5);
    beginShape(); for (let i = 0; i <= SEG; i++) vertex(a + i * segW, s.y + s.u[i]); endShape();
    drawingContext.globalAlpha = 1;
  }
}

function bendTo(s, mx, my) {
  const t = constrain((mx - x0()) / (x1() - x0()), 0.02, 0.98);
  const pull = constrain(my - held.y0, -slip, slip); // relative to where it was grabbed, so a tap doesn't jump
  for (let i = 0; i <= SEG; i++) {
    const p = i / SEG;
    s.u[i] = pull * (p < t ? p / t : (1 - p) / (1 - t)); s.v[i] = 0;
  }
  held.t = t; held.pull = pull;
}

// Hint by doing, not telling. The top string plucks itself once after load (silently: browsers block sound until
// the first tap), once more if nobody has touched the page after a while, and audibly on a first tap that didn't
// land on a string, so that tap makes a sound.
let engaged = false;
function hintPluck(audible) {
  const s = strings[0];
  if (!calm) for (let i = 1; i < SEG; i++) { const p = i / SEG, t = 0.32; s.v[i] += 2.2 * (p < t ? p / t : (1 - p) / (1 - t)); }
  s.glow = 1;
  if (audible) ring(s, 0.5, 0.32);
}
function scheduleHints() {
  setTimeout(() => { if (!engaged) hintPluck(false); }, 900);
  setTimeout(() => { if (!engaged) hintPluck(false); }, 9000);
}
window.addEventListener("keydown", (e) => {
  engaged = true;
  if (e.key !== " " || e.repeat || (e.target.closest && e.target.closest("a, button, input"))) return;
  e.preventDefault(); strumAll(); nextTheme();
});

function pluck(s, t, strength, dir, vel) {
  const amp = constrain(strength, 8, 60) * dir;
  if (!calm) for (let i = 1; i < SEG; i++) {
    const p = i / SEG; s.v[i] += amp * 0.25 * (p < t ? p / t : (1 - p) / (1 - t)) * 0.4;
  }
  s.glow = 1;
  ring(s, vel ?? constrain(strength / 40, 0.35, 1), t);
  if (ptr.down) played = true;
}

function crossings(px, py, qx, qy, strength, vel) {
  const hit = strings.filter((s) => (py - s.y) * (qy - s.y) < 0 && qx > x0() && qx < x1());
  if (qy < py) hit.reverse();   // in the order the hand meets them
  for (const s of hit) pluck(s, (qx - x0()) / (x1() - x0()), strength, Math.sign(qy - py), vel);
}

// Pointer events (not p5's mouse/touch handlers) so a tap on a phone is one event, not two.
let ptr = { x: 0, y: 0, down: false };
function onChrome(e) { return e.target.closest && e.target.closest(".bar, .menu, .tray"); }

window.addEventListener("pointerdown", (e) => {
  if (onChrome(e)) return;
  ptr = { x: e.clientX, y: e.clientY, down: true };
  prev = { x: ptr.x, y: ptr.y }; downAt = { x: ptr.x, y: ptr.y }; moved = false;
  const first = !engaged; engaged = true;
  const s = strings.find((s) => abs(ptr.y - s.y) < reach);
  if (s && ptr.x > x0() && ptr.x < x1()) { held = { s, y0: ptr.y }; return; }
  if (first) setTimeout(() => hintPluck(true), 40); // first tap missed the strings: answer it with the top string
});

window.addEventListener("pointermove", (e) => {
  const q = { x: e.clientX, y: e.clientY };
  if (ptr.down && prev) {
    if (dist(downAt.x, downAt.y, q.x, q.y) > 8) moved = true;
    if (held && abs(q.y - held.y0) > slip) {   // pulled too far: it slips off and rings, and the hand goes on to the next
      const s = held.s, way = Math.sign(q.y - held.y0); held = null; s.glow = 1; played = true;
      ring(s, 0.7, constrain((q.x - x0()) / (x1() - x0()), 0, 1)); prev = { x: q.x, y: s.y + way };
    }
    if (!held) crossings(prev.x, prev.y, q.x, q.y, dist(prev.x, prev.y, q.x, q.y));
    prev = q;
  } else if (e.pointerType === "mouse" && Audio.ctx && !onChrome(e)) {
    // Desktop, once sound is on: moving across a string plucks it softly, like a harp.
    crossings(ptr.x, ptr.y, q.x, q.y, 14, 0.4);
  }
  ptr.x = q.x; ptr.y = q.y;
});

function release() {
  if (held) {
    const s = held.s, pull = abs(held.pull || 0);
    s.glow = 1;
    if (!moved) pluck(s, held.t ?? 0.5, 30, 1); // a tap plucks
    else if (pull > 4) { ring(s, constrain(pull / 70, 0.35, 1), held.t); played = true; }
    held = null;
  }
  if (played) nextTheme();
  played = false; ptr.down = false; prev = null; downAt = null;
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
