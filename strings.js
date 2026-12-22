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
function choose(m) { tune(m, m.home); strumAll(); }
function turn(by) { const all = T.MODES; choose(all[(all.indexOf(mode) + by + all.length) % all.length]); if (picker.contains(document.activeElement)) picker.querySelector('[aria-checked="true"]').focus(); }
function controls() {
  // The picker is a native popover, opened by the creature: a tap outside or Escape closes it. It stays open while you try
  // one scale after another.
  picker.innerHTML = T.MODES.map((m) => `<button type="button" role="radio" data-name="${m.name}"><canvas aria-hidden="true"></canvas>${m.name}</button>`).join("");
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

// ---------- the creatures: each scale its own ----------
// What they share: the octave goes once round, from D at the top, clockwise, with one limb for each note of the scale at that
// note's place. So five notes make a simple creature and seven a busy one, and a wide gap in the scale is a gap you can see.
//   what it is         its body comes from how the scale sounds: see LOOKS
//   how dark it is     its eyelid: lydian is wide awake, tezeta minor half asleep
//   the string you hit the limb for that note shakes for as long as it rings, and the eye looks at the string
let being = { limbs: [], look: 0 };
function creature(m, look = 0, born = millis()) {
  const limbs = m.scale.map((n) => ({ at: (n / 12) * Math.PI * 2 - Math.PI / 2, n, hit: -1e9, home: n === 0 }));
  // Darkness: how far, on average, its notes lie below the middle of the road (dorian).
  const mean = m.scale.reduce((a, b) => a + b) / m.scale.length, even = (12 * (m.scale.length - 1)) / (2 * m.scale.length);
  return { limbs, name: m.name, colour: T.MODES.indexOf(m) + 4, lid: constrain(0.14 + (even - mean) * 0.36, 0, 0.6), look, side: 1, born };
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
// Each body is drawn round (0, 0). `c` has the limbs (`at` its angle now, `far` how far out it reaches, `e` how much it is
// shaking), R the size, the creature's two colours (body, other) and the ink. `eye` is its size, `pair` two of them.
const at = (a, far) => [Math.cos(a) * far, Math.sin(a) * far];
// A soft outline that swells wherever there is a note. `edge` adds to it all the way round.
function softly(c, size, turnBy = 0, edge = () => 0) {
  beginShape();
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * TWO_PI; let far = 0.5;
    for (const l of c.limbs) { const d = Math.abs(((a - l.rest - turnBy + Math.PI * 5) % (Math.PI * 2)) - Math.PI); far = Math.max(far, 0.5 + (l.far / c.R - 0.5) * Math.exp(-((d / 0.2) ** 2))); }
    vertex(...at(a, (far + edge(i)) * size * c.R));
  }
  endShape(CLOSE);
}
const solid = (colour, edge = 0) => { fill(colour); if (edge) { stroke(colour); strokeWeight(edge); } else noStroke(); };
const LOOKS = {
  // Soft and plain: one body, nothing sharp.
  minor: { draw(c) { solid(c.body, c.R * 0.08); softly(c, 0.96); } },
  // Seven steps nearly the same: seven tongues nearly the same, each with a bead that buzzes.
  mbira: { eye: 0.56, draw(c) {
    c.limbs.forEach((l, i) => { stroke(i % 2 ? c.other : c.body); strokeWeight(c.R * 0.27); line(0, 0, ...at(l.at, c.R * 0.8 + l.e * l.w * c.R * 0.08)); });
    noStroke(); for (const l of c.limbs) { fill(c.ink); const [x, y] = at(l.at, c.R * 0.82 + l.e * l.w * c.R * 0.08); circle(x + l.e * l.w * c.R * 0.05, y, c.R * 0.11); }
    solid(c.body); circle(0, 0, c.R * 0.95);
  } },
  // Its quarter tones sit between the notes: one body twice, half a semitone apart.
  rast: { draw(c) { solid(c.other, c.R * 0.06); softly(c, 0.97, Math.PI / 12); solid(c.body, c.R * 0.06); softly(c, 0.86, -Math.PI / 24); } },
  // Bright and settled: a sun.
  major: { eye: 0.66, draw(c) {
    solid(c.other, c.R * 0.07); for (const l of c.limbs) triangle(...at(l.at - 0.17, c.R * 0.73), ...at(l.at + 0.17, c.R * 0.73), ...at(l.at, l.far));
    solid(c.body); circle(0, 0, c.R * 1.2);
  } },
  // It floats: open rings on thin stalks, and a big eye. The raised fourth is the ring that is full.
  lydian: { eye: 0.8, draw(c) {
    for (const l of c.limbs) { const [x, y] = at(l.at, l.far - c.R * 0.08), four = l.n === 6; stroke(c.body); strokeWeight(c.R * 0.05); line(0, 0, x, y); if (four) fill(c.other); else fill(c.ground); stroke(four ? c.other : c.body); strokeWeight(c.R * 0.07); circle(x, y, c.R * (four ? 0.3 : 0.2) * (1 + 0.5 * l.e)); }
    solid(c.body); circle(0, 0, c.R * 1.0);
  } },
  // Open and easy: five round petals.
  "pent major": { eye: 0.56, skin: "other", draw(c) {
    noStroke(); for (const l of c.limbs) { fill(l.home ? c.other : c.body); circle(...at(l.at, c.R * 0.62), c.R * 0.66 * (1 + 0.2 * l.e * l.w)); }
    solid(c.other); circle(0, 0, c.R * 0.76);
  } },
  // Tezeta means memory: a leaf for each note, with a smaller one inside it.
  tezeta: { eye: 0.5, draw(c) {
    const leaf = (l, far, wide) => { const tip = at(l.at, far); beginShape(); vertex(0, 0); quadraticVertex(...at(l.at - wide, far * 0.62), ...tip); quadraticVertex(...at(l.at + wide, far * 0.62), 0, 0); endShape(CLOSE); };
    for (const l of c.limbs) { solid(c.body, c.R * 0.04); leaf(l, l.far, 0.75); solid(c.other); leaf(l, l.far * 0.82, 0.38); }
    solid(c.body); circle(0, 0, c.R * 0.74);
  } },
  // A major scale that leans back: every arm swings the same way.
  mixolydian: { draw(c) {
    const curl = (l, colour, thick) => { noFill(); stroke(colour); strokeWeight(c.R * thick); bezier(0, 0, ...at(l.at - 0.5, c.R * 0.55), ...at(l.at - 0.35, l.far * 0.98), ...at(l.at + 0.12, l.far - c.R * 0.12)); };
    for (const l of c.limbs) curl(l, c.body, 0.24);
    noStroke(); fill(c.other); for (const l of c.limbs) circle(...at(l.at + 0.12, l.far - c.R * 0.12), c.R * 0.13 * (1 + l.e));
    solid(c.body); circle(0, 0, c.R * 0.98);
  } },
  // The one scale that is the same up as down: a cut stone with two matching halves, and two eyes.
  dorian: { eye: 0.44, pair: 0.27, draw(c) {
    const half = (list, colour) => { solid(colour, c.R * 0.06); beginShape(); vertex(0, 0); for (const l of list) vertex(...at(l.at, l.far * 0.95)); vertex(0, c.R * 0.8); endShape(CLOSE); };
    half(c.limbs.filter((l) => l.n < 6), c.body); half([c.limbs[0], ...c.limbs.filter((l) => l.n > 6).reverse()], c.other);
  } },
  // Sturdy: five thick legs with feet.
  "pent minor": { eye: 0.5, draw(c) {
    for (const l of c.limbs) { stroke(c.body); strokeWeight(c.R * 0.36); line(0, 0, ...at(l.at, l.far - c.R * 0.2)); noStroke(); fill(c.other); circle(...at(l.at, l.far - c.R * 0.18), c.R * 0.36 * (1 + 0.25 * l.e)); }
    solid(c.body); circle(0, 0, c.R * 0.86);
  } },
  // It wavers: three strings one inside the other, never quite still.
  blues: { hollow: true, draw(c) { noFill(); for (let j = 0; j < 3; j++) { stroke(j === 1 ? c.ink : j ? c.other : c.body); strokeWeight(c.R * (0.075 - j * 0.012)); softly(c, 1 - j * 0.2, 0, (i) => (0.012 + 0.04 * c.all * Math.cos(c.t / 22 + j)) * Math.sin(i * 0.36 + j * 2)); } } },
  // Sparse and uneasy: folded paper, all points and gaps.
  iwato: { draw(c) {
    const n = c.limbs.length, tip = (i) => at(c.limbs[(i + n) % n].at, c.limbs[(i + n) % n].far);
    const fold = (i) => { const a = c.limbs[i].rest, b = c.limbs[(i + 1) % n].rest + (i === n - 1 ? Math.PI * 2 : 0); return at((a + b) / 2, c.R * (0.62 - 0.08 * Math.min(4, b - a))); };
    for (let i = 0; i < n; i++) { solid(c.body, 1); triangle(0, 0, ...tip(i), ...fold(i)); solid(c.other, 1); triangle(0, 0, ...tip(i), ...fold((i + n - 1) % n)); }
  } },
  // One note after another in its own colour.
  prism: { draw(c) {
    c.limbs.forEach((l, i) => { solid(c.hue(i)); triangle(...at(l.at, l.far), ...at(l.at - 0.36, c.R * 0.46), ...at(l.at + 0.36, c.R * 0.46)); });
    solid(c.body); circle(0, 0, c.R * 0.96);
  } },
  // Heat and edges: two layers of ruffle.
  flamenco: { draw(c) { const ruffle = (i) => 0.055 * (Math.abs((i % 10) - 5) / 2.5 - 1); solid(c.other, c.R * 0.02); softly(c, 0.98, 0, ruffle); solid(c.body, c.R * 0.02); softly(c, 0.76, 0, (i) => ruffle(i + 5)); } },
  // Its notes huddle in twos and threes: thin legs with beads on, bunched together.
  ambassel: { draw(c) {
    for (const l of c.limbs) {
      const far = l.far * 0.94, [x, y] = at(l.at, far);
      noFill(); stroke(c.body); strokeWeight(c.R * 0.1); bezier(0, 0, ...at(l.rest, far * 0.5), ...at(l.rest, far * 0.7), x, y);
      noStroke(); fill(l.home ? c.other : c.ink); circle(x, y, c.R * (l.home ? 0.3 : 0.2) * (1 + 0.5 * l.e));
    }
    solid(c.body); circle(0, 0, c.R * 1.02);
  } },
  // Sad: whatever way a limb goes, the drop at the end of it hangs down.
  "tezeta minor": { eye: 0.58, draw(c) {
    for (const l of c.limbs) {
      const [x, y] = at(l.at, l.far - c.R * 0.08), k = c.R * 0.125 * (1 + 0.3 * l.e);
      noFill(); stroke(c.body); strokeWeight(c.R * 0.08); line(0, 0, x, y - k * 1.2);
      solid(c.other); beginShape(); vertex(x, y - k * 1.7); bezierVertex(x + k * 0.5, y - k * 0.7, x + k, y - k * 0.3, x + k, y + k * 0.35); bezierVertex(x + k, y + k * 1.6, x - k, y + k * 1.6, x - k, y + k * 0.35); bezierVertex(x - k, y - k * 0.3, x - k * 0.5, y - k * 0.7, x, y - k * 1.7); endShape(CLOSE);
    }
    solid(c.body); circle(0, 0, c.R * 0.9);
  } },
};
function drawBeing(being, x, y, room) {
  const look = LOOKS[being.name], t = millis(), grown = calm ? 1 : 1 - Math.exp(-(t - being.born) / 70), R = room * 0.44 * grown;
  // Each limb: how much it is shaking now, and which way.
  const limbs = being.limbs.map((l) => {
    const age = (t - l.hit) / 1000, e = calm ? (age < 0.5 ? 0.4 : 0) : Math.exp(-age * 2.6), w = calm ? 1 : Math.cos(age * (15 + l.n * 1.4));
    return { ...l, e, w, rest: l.at, at: l.at + 0.12 * e * w, far: ((l.home ? 1 : 0.84) + 0.16 * e * w) * R };
  });
  const all = Math.min(1, limbs.reduce((a, l) => a + l.e, 0));
  const c = { limbs, R, all, t, ink: theme().fg, ground: theme().bg, hue: (n) => fieldColour(being.colour + n), body: fieldColour(being.colour), other: fieldColour(being.colour + 2) };
  push(); translate(x, y); rotate(calm ? 0 : being.side * 0.09 * all * Math.cos((t - Math.max(...being.limbs.map((l) => l.hit), 0)) / 90));
  strokeJoin(ROUND); strokeCap(ROUND);
  look.draw(c);
  // The eye: it looks up at the string, and its lid comes down as the scale gets darker.
  const E = R * (look.eye || 0.62), up = being.look ? constrain((being.look - y) / (height * 0.5), -1, 0) : -0.3, lid = constrain(being.lid - 0.25 * all, 0, 1);
  for (const side of look.pair ? [-1, 1] : [0]) {
    const ex = side * (look.pair || 0) * R, skin = look.hollow ? c.ground : side < 0 ? c.other : look.skin === "other" ? c.other : c.body;
    noStroke(); fill(c.ink); circle(ex, 0, E);
    fill(c.ground); circle(ex + E * 0.05, up * E * 0.12 + lid * E * 0.16, E * 0.44);
    if (lid > 0.02) { const h = Math.acos(constrain(1 - 2 * lid, -1, 1)); fill(skin); arc(ex, 0, E * 1.06, E * 1.06, -HALF_PI - h, -HALF_PI + h, CHORD); if (look.hollow) { noFill(); stroke(c.ink); strokeWeight(R * 0.035); circle(ex, 0, E); } }
  }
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
