// Strings: six bare strings, tuned to a scale. Strum across them, tap one, or pull one until it slips. The creature in
// the corner is the scale: tap it to choose another, or press left and right to step through them. Random gives a scale and
// a tuning nobody chose. Space strums them all.
// The tunings and the sound of a string are in strings-tuning.js.
const SEG = 60, COUNT = 6, T = StringTuning;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let strings = [], prev = null, held = null, downAt = null, moved = false, tray;
let mode = T.MODES.find((m) => m.name === "minor"), notes = mode.home;   // notes: lowest first
// Colour rule: each gesture that plays the strings (a strum, a tap, a bend) steps to the next colour once,
// when you let go. Hover plucks and choosing a scale never change it; random does.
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
  answer(s);
  const rk = sound(), i = strings.indexOf(s); if (!rk) return;
  rk.note({ strip: 1, instrument: T.PATCH.id, pitch: s.pitch, velocity: constrain(vel, 0.05, 1), bright: map(abs(at - 0.5), 0, 0.5, 0.32, 0.8), pan: map(i, 0, COUNT - 1, 0.35, -0.35) });
}

// ---------- tuning ----------
function tune(m, to) {
  mode = m; notes = to;
  for (const [i, s] of strings.entries()) s.pitch = T.ROOT + notes[COUNT - 1 - i];
  who.textContent = m.name; being = creature(m, being.look);
  for (const b of picker.querySelectorAll("button")) { const on = b.dataset.name === m.name; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }
  document.getElementById("told").textContent = `${m.name}: ${notes.map((n) => T.spell(m, n)).join(" ")}`;
}
// Every string in turn, low to high.
let strumming = 0;
function strumAll() {
  const mine = ++strumming; engaged = true;
  for (let i = COUNT - 1; i >= 0; i--) setTimeout(() => mine === strumming && pluck(strings[i], 0.3, 26, 1, 0.62), (COUNT - 1 - i) * 75);
}
const who = document.getElementById("who"), picker = document.getElementById("picker");
const KIN = { europe: "europe", africa: "africa", east: "egypt, iran, india", islands: "java, japan, okinawa", modular: "modular" };
function choose(m) { tune(m, m.home); strumAll(); }
function turn(by) { const all = T.MODES; choose(all[(all.indexOf(mode) + by + all.length) % all.length]); if (picker.contains(document.activeElement)) picker.querySelector('[aria-checked="true"]').focus(); }
function controls() {
  // The picker is a native popover, opened by the creature: a tap outside or Escape closes it. It stays open while you try
  // one scale after another.
  picker.innerHTML = Object.entries(KIN).map(([k, name]) => `<div class="kin" role="group" aria-label="${name}"><span class="rk-label rk-dim">${name}</span><div class="kinds">${T.MODES.filter((m) => m.kin === k).map((m) => `<button type="button" role="radio" data-name="${m.name}"><canvas aria-hidden="true"></canvas><span>${m.name}</span>${m.place ? `<span class="rk-dim">${m.place}</span>` : ""}</button>`).join("")}</div></div>`).join("");
  picker.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choose(T.MODES.find((m) => m.name === b.dataset.name)); });
  picker.addEventListener("beforetoggle", (e) => { if (e.newState === "open") portraits(); });
  picker.addEventListener("toggle", (e) => { if (e.newState === "open") picker.querySelector('[aria-checked="true"]').scrollIntoView({ block: "nearest" }); });
  document.addEventListener("rk-field", () => { if (picker.matches(":popover-open")) portraits(); });
  window.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest(".bar, .menu, input"))) return;
    e.preventDefault(); turn(by);
  });
  document.getElementById("random").addEventListener("click", () => {
    const others = T.MODES.filter((m) => m !== mode), m = others[Math.floor(Math.random() * others.length)];
    tune(m, T.draw(m)); nextTheme(); strumAll();
  });
}

// ---------- the creature: a picture of the scale ----------
// The octave goes once round it, from D at the top, clockwise. It has one limb for each note of the scale, at that note's
// place, so five notes make a simple creature and seven a busy one, and a wide gap in the scale is a gap you can see.
//   where it is from   what it is made of: Europe is one soft body, Africa is spokes with beads on, Egypt to India is
//                      strings one inside the other, the islands are folded paper, and prism is a spread of colours
//   how dark it is     its eyelid: lydian is wide awake, iwato half asleep
//   the string you hit the limb for that note shakes for as long as it rings, and the eye looks at the string
let being = { limbs: [], look: 0 };
function creature(m, look = 0, born = millis()) {
  const limbs = m.scale.map((n) => ({ at: (n / 12) * Math.PI * 2 - Math.PI / 2, n, hit: -1e9, home: n === 0 }));
  // Darkness: how far, on average, its notes lie below the middle of the road (dorian).
  const mean = m.scale.reduce((a, b) => a + b) / m.scale.length, even = (12 * (m.scale.length - 1)) / (2 * m.scale.length);
  return { limbs, kin: m.kin, colour: T.MODES.indexOf(m) + 4, lid: constrain(0.14 + (even - mean) * 0.36, 0, 0.6), look, side: 1, born };
}
// A string was struck: the limb that is its note answers.
function answer(s) {
  const n = T.step(s.pitch - T.ROOT), limb = being.limbs.find((l) => Math.abs(l.n - n) < 0.02); if (!limb) return;
  limb.hit = millis(); being.side = -being.side; being.look = s.y;
}
function drawWho() {
  const box = who.getBoundingClientRect(), room = parseFloat(getComputedStyle(who).getPropertyValue("--room"));
  drawBeing(being, box.left + room / 2, box.top + box.height / 2, room);
}
// The small ones in the picker, sitting still. Each is drawn in the corner of the big canvas and copied from there; the next
// frame paints over it before anyone sees.
const SMALL = 72;
function portraits() {
  const big = drawingContext, d = pixelDensity();
  for (const c of picker.querySelectorAll("canvas")) {
    clear(); drawBeing(creature(T.MODES.find((m) => m.name === c.parentElement.dataset.name), 0, -1e9), SMALL / 2, SMALL / 2, SMALL);
    c.width = c.height = SMALL * d; c.getContext("2d").drawImage(big.canvas, 0, 0, SMALL * d, SMALL * d, 0, 0, SMALL * d, SMALL * d);
  }
  background(theme().bg);
}
function drawBeing(being, x, y, room) {
  const t = millis(), ink = theme().fg, body = fieldColour(being.colour), kin = being.kin, still = calm;
  // Each limb: how much it is shaking now, and which way.
  const live = being.limbs.map((l) => { const age = (t - l.hit) / 1000, e = still ? (age < 0.5 ? 0.4 : 0) : Math.exp(-age * 2.6); return { ...l, e, w: still ? 1 : Math.cos(age * (15 + l.n * 1.4)), r: l.home ? 1 : 0.84 }; });
  const all = Math.min(1, live.reduce((a, l) => a + l.e, 0)), grown = still ? 1 : 1 - Math.exp(-(t - being.born) / 70);
  const R = room * 0.44 * grown, reachOf = (l) => l.r + 0.16 * l.e * l.w;
  push(); translate(x, y); rotate(still ? 0 : being.side * 0.09 * all * Math.cos((t - Math.max(...being.limbs.map((l) => l.hit), 0)) / 90));
  strokeJoin(ROUND); strokeCap(ROUND);
  // A soft outline that swells wherever there is a note.
  const soft = (k, shake) => { beginShape(); for (let i = 0; i < 240; i++) {
    const a = (i / 240) * TWO_PI; let far = 0.5;
    for (const l of live) { const d = Math.abs(((a - l.at + Math.PI * 5) % (Math.PI * 2)) - Math.PI); far = Math.max(far, 0.5 + (reachOf(l) - 0.5) * Math.exp(-((d / 0.2) ** 2))); }
    far *= k * (1 + shake * Math.sin(i * 0.36 + k * 9)); vertex(Math.cos(a) * far * R, Math.sin(a) * far * R);
  } endShape(CLOSE); };
  if (kin === "europe") { fill(body); stroke(body); strokeWeight(R * 0.08); soft(0.96, 0); }
  if (kin === "africa") {
    for (const l of live) {
      const a = l.at + 0.16 * l.e * l.w, far = l.r * R * 0.94, bx = Math.cos(a) * far, by = Math.sin(a) * far;
      noFill(); stroke(body); strokeWeight(R * 0.1); bezier(0, 0, Math.cos(l.at) * far * 0.5, Math.sin(l.at) * far * 0.5, Math.cos(l.at) * far * 0.7, Math.sin(l.at) * far * 0.7, bx, by);
      noStroke(); fill(l.home ? fieldColour(being.colour + 2) : ink); circle(bx, by, R * (l.home ? 0.3 : 0.2) * (1 + 0.5 * l.e));
    }
    noStroke(); fill(body); circle(0, 0, R * 1.02);
  }
  if (kin === "islands") {
    const n = live.length, tip = (i) => { const l = live[(i + n) % n], far = reachOf(l) * R; return [Math.cos(l.at) * far, Math.sin(l.at) * far]; };
    const fold = (i) => { const a = live[i].at, b = live[(i + 1) % n].at + (i === n - 1 ? Math.PI * 2 : 0), m = (a + b) / 2, far = R * (0.62 - 0.08 * Math.min(4, b - a)); return [Math.cos(m) * far, Math.sin(m) * far]; };
    noStroke();
    for (let i = 0; i < n; i++) { const [ax, ay] = tip(i), [bx, by] = fold(i), [cx, cy] = fold((i + n - 1) % n); fill(body); stroke(body); strokeWeight(1); triangle(0, 0, ax, ay, bx, by); fill(fieldColour(being.colour + 2)); stroke(fieldColour(being.colour + 2)); triangle(0, 0, ax, ay, cx, cy); }
  }
  if (kin === "east") { noFill(); for (let j = 0; j < 3; j++) { stroke(j === 1 ? ink : body); strokeWeight(R * (0.06 - j * 0.012)); soft(1 - j * 0.23, 0.05 * all * Math.cos(t / 22 + j)); } }
  if (kin === "modular") {
    noStroke();
    live.forEach((l, i) => { const far = reachOf(l) * R, a = l.at + 0.1 * l.e * l.w, tri = (w, r, n) => { fill(fieldColour(n)); triangle(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a - w) * R * 0.46, Math.sin(a - w) * R * 0.46, Math.cos(a + w) * R * 0.46, Math.sin(a + w) * R * 0.46); }; tri(0.36, far, being.colour + i); });
    fill(body); circle(0, 0, R * 0.96);
  }
  // The eye: it looks up at the string, and its lid comes down as the scale gets darker.
  const E = R * 0.62, top = being.look ? constrain((being.look - y) / (height * 0.5), -1, 0) : -0.3, lid = constrain(being.lid - 0.25 * all, 0, 1);
  noStroke(); fill(ink); circle(0, 0, E);
  fill(theme().bg); circle(E * 0.05, top * E * 0.12 + lid * E * 0.16, E * 0.44);
  if (lid > 0.02) { const h = Math.acos(constrain(1 - 2 * lid, -1, 1)); fill(kin === "east" ? theme().bg : body); arc(0, 0, E * 1.06, E * 1.06, -HALF_PI - h, -HALF_PI + h, CHORD); if (kin === "east") { noFill(); stroke(ink); strokeWeight(R * 0.035); circle(0, 0, E); } }
  pop();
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
  drawWho();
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
  if (audible) ring(s, 0.5, 0.32); else answer(s);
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
function onChrome(e) { return e.target.closest && e.target.closest(".bar, .menu, .tray, .picker"); }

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
