// rings: four ring-shaped strings. Read across the middle they spell R O D I | K I R K
// (outer ring R…K, inner ring I…K). Each ring carries a ball. Flick a ring along its length and
// its ball starts to orbit; every time a ball passes a letter it plays that ring's note.
//
// Timing: every ring locks to one shared pulse (a sixteenth note). A ring's speed is how many
// sixteenths pass between its hits, picked from RATES. Rings on different rates turn against each
// other (3 against 4, 5 against 4, 7 against 8...) and line up again only after a long cycle. Two rings on
// the same rate never land on the same sixteenth: the second takes the nearest free one, so they interlock.
// Hits that fall on a beat are a little louder, so the bar can be heard under the cycles.
//
// Hands: flick to start a ring or push it up to a faster rate. Hold a ring to slow it like a hand on a
// tape reel: its sound drops in pitch, and when let go it locks to the nearest slower rate (or stops).
// Tap a ball to stop it. Swipe across the rings to strum.
// Same family as strings: thin cream strings that wobble, Besley letters, plucked notes.

const N = 120;                         // segments per ring
const BPM = 92, BAR = (60 / BPM) * 4, PULSE = BAR / 16;  // the shared sixteenth
const RATES = [16, 12, 8, 7, 6, 5, 4, 3, 2];             // sixteenths between hits, slowest to fastest
const LOOKAHEAD = 0.1;
const LEFT = ["r", "o", "d", "i"], RIGHT = ["k", "r", "i", "k"];  // index 0 = outer ring
// [left letter, right letter] as MIDI notes, outer (lowest) to inner. The gap between a ring's two notes shrinks as the
// rings do: a fifth (D A), a fourth (C F), a third (G B), a second (D E). That is dorian, which the page opens with; in
// any other scale each letter takes the nearest note there is.
const D2 = 38, NOTES = [[38, 45], [48, 53], [55, 59], [62, 64]];
let picker;   // the scale's creature and its pop-up: scale-picker.js
function tune(scale) { const all = Scales.fit(NOTES.flat().map((n) => n - D2), scale).map((n) => n + D2); rings.forEach((g, i) => (g.notes = [all[2 * i], all[2 * i + 1]])); }
const HOLD_AFTER = 0.22;               // seconds a still finger rests on a ring before it starts to brake
const BRAKE = 2.2;                     // how fast a held ring slows (per second)

// rk-sound: one strip per ring (1 to 4), each with its own tape deck for the hold.
RK_SOUND_OPTIONS.strips = 5; RK_SOUND_OPTIONS.stripDecks = [1, 2, 3, 4]; RK_SOUND_OPTIONS.deckSeconds = 2;
let fxOn = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!fxOn) {
    fxOn = true;
    // The effects: a small room, a short plate, a dotted-eighth delay in time with the pulse, light tape.
    rk.master.tempo(BPM);
    rk.master.delay({ sync: 0.75, feedback: 0.34, tone: 2400, pingpong: 0.5, level: 1 });
    rk.master.reverb({ size: 0.8, decay: 1.3, damp: 5000, level: 1 });
    rk.master.tape({ drive: 0.2, wow: 0.08, flutter: 0.04 });
    // The outer ring is the lowest and sits closest; each ring in is a little further back in the room.
    for (let i = 1; i <= 4; i++) rk.strip(i).gain(0.85).sends({ room: 0.22, reverb: 0.06 + 0.05 * i, delay: 0.1 + 0.03 * i });
  }
  return rk;
}

let clockOff = null;                  // audio clock minus the page clock, smoothed, so locked hits land exactly on the grid
let rings = [], T0 = 0, last = 0, grab = null, strum = null, played = false, engaged = false;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const now = () => performance.now() / 1000;
const S = () => min(width, height - barH);
const C = () => ({ x: width / 2, y: (height + barH) / 2 });

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome();
  T0 = last = now();
  rings = LEFT.map((l, i) => ({
    i, left: l, right: RIGHT[i], notes: NOTES[i],
    u: new Float32Array(N), v: new Float32Array(N),
    theta: -HALF_PI, omega: 0, P: 0, off: 0, dir: 1, lastN: null, flash: [0, 0], shimmer: 0, held: false, tape: 1, sentTape: 1, onGrid: false, ease: 3,
  }));
  layout();
  picker = ScalePicker.mount({ button: document.getElementById("who"), start: "dorian", choose: (s) => {
    tune(s.scale); engaged = true;
    // Turning, the rings go on in the new scale. Still, you hear its letters once, from the outer ring in.
    clearTimeout(climb); let k = 0; const next = () => { const g = rings[k >> 1], ang = k % 2 ? 0 : PI; ringPluck(g, ang, 0.4); show(g, k % 2); if (++k < 8) climb = setTimeout(next, 130); };
    if (rings.every((g) => !g.P)) next();
  } });
  setTimeout(() => !engaged && hint(false), 900);
  setTimeout(() => !engaged && hint(false), 9000);
}
let climb = 0;
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }
function layout() { const s = S(); rings.forEach((g, i) => (g.r = s * (0.42 - i * 0.09))); }

// --- sound + wobble ---
function bump(g, ang, amp) {
  for (let j = 0; j < N; j++) {
    let d = abs(((j / N) * TWO_PI - ang) % TWO_PI); if (d > PI) d = TWO_PI - d;
    g.v[j] += amp * Math.exp(-((d / 0.22) ** 2));
  }
}
// A letter was played: it swells, its ring ripples, and the creature shakes the limb for that note.
function show(g, side) { g.flash[side] = 1; bump(g, side ? 0 : PI, 2); answer(g, side ? 0 : PI); }
function answer(g, ang) { picker.answer(g.notes[Math.cos(ang) < 0 ? 0 : 1] - D2, C().y + g.r * Math.sin(ang)); }
function ringPluck(g, ang, vel, when, tune = 0) {
  const rk = sound(); if (!rk) return;
  const side = Math.cos(ang) < 0 ? 0 : 1; // left half plays the left note
  rk.note({ strip: g.i + 1, instrument: "nylon", pitch: g.notes[side], velocity: Math.sqrt(constrain(vel, 0, 1)), tune, pan: side ? 0.35 : -0.35, when });
}
// --- rates and phases ---
const lockSpeed = (P) => PI / (P * PULSE);   // rad/s: one letter every P sixteenths
// The rate nearest to a speed (rad/s), as an index into RATES.
function rateFor(speed) {
  const want = PI / (max(speed, 0.01) * PULSE); let best = 0;
  RATES.forEach((P, i) => { if (abs(Math.log(P / want)) < abs(Math.log(RATES[best] / want))) best = i; });
  return best;
}
// Which sixteenth the ring's hits sit on: the one nearest to where its ball is now, skipping any already
// used by another ring on the same rate.
function freePhase(g, t) {
  const P = g.P, q = (t - T0) / PULSE;
  let real = (q - g.dir * g.theta * P / PI) % P; if (real < 0) real += P;
  const taken = new Set(rings.filter((o) => o !== g && o.P === P).map((o) => ((o.off % P) + P) % P));
  let best = 0, bd = Infinity;
  for (let c = 0; c < P; c++) { if (taken.has(c)) continue; let d = abs(c - real); d = min(d, P - d); if (d < bd) { bd = d; best = c; } }
  return best;
}
function lockTo(g, index, t, ease = 3) { g.P = RATES[index]; g.off = freePhase(g, t); g.lastN = null; g.onGrid = false; g.ease = ease; }
// --- holding a ring: a hand on the tape ---
function startHold(g) { g.held = true; g.tape = 1; g.sentTape = 1; }
function endHold(g, t) {
  g.held = false; g.tape = 1; g.sentTape = 1;
  const rk = sound(); if (rk && Audio.running) rk.deck(g.i + 1).start(0.25);   // the motor pulls the sound back up to pitch
  if (!g.P) return;
  if (abs(g.omega) < 0.5 * lockSpeed(RATES[0])) { g.P = 0; return; }           // held nearly to a stop: let it coast out
  lockTo(g, rateFor(abs(g.omega)), t);
}
function hint(audible) {
  const g = rings[0];
  if (!calm) { bump(g, -HALF_PI, -2.5); if (!g.P) g.omega = 1.4; }
  g.shimmer = 1;
  if (audible) ringPluck(g, PI, 0.3);
}

// --- motion: free spin with friction, or locked to the bar ---
function step(g, t, dt) {
  const before = g.theta;
  g.theta += g.omega * dt;
  const wl = g.P ? g.dir * lockSpeed(g.P) : 0;
  if (grab && grab.g === g && !grab.moved && !g.held && t - grab.t0 > HOLD_AFTER) startHold(g);
  if (g.held) {
    // A hand on the reel: the ball and the ring's sound slow together.
    const f = Math.exp(-dt * BRAKE);
    g.omega *= f; g.tape *= f; if (g.tape < 0.03) { g.tape = 0; g.omega = 0; }
    if (Audio.running && abs(g.tape - g.sentTape) > 0.01) { const rk = sound(); if (rk) { rk.deck(g.i + 1).scratch(g.tape); g.sentTape = g.tape; } }
  } else if (g.P) {
    const target = g.dir * PI * ((t - T0) / PULSE - g.off) / g.P;   // hits land on sixteenth off + m·P
    let e = target - g.theta; e -= PI * Math.round(e / PI);          // either letter will do
    if (abs(e) < 0.05 && abs(g.omega - wl) < 0.2 * abs(wl)) { g.theta += e; g.omega = wl; g.onGrid = true; }   // close enough: sit exactly on the grid
    else { g.onGrid = false; g.omega += (wl + constrain(2.5 * e, -0.6 * abs(wl), 0.6 * abs(wl)) - g.omega) * min(1, dt * g.ease); } // otherwise ease the flywheel toward it
  } else {
    g.omega *= Math.exp(-dt * 1.4);
    if (abs(g.omega) < 0.02) g.omega = 0;
  }
  // visual: flash the letter and ripple the ring where the ball passed
  const a = Math.floor(before / PI), b = Math.floor(g.theta / PI);
  if (a !== b) {
    const n = g.omega > 0 ? b : a, side = ((n % 2) + 2) % 2 === 0 ? 1 : 0;
    show(g, side);
  }
  // audio: schedule the next letter crossing slightly ahead, so locked rhythms are sample-tight
  if (Audio.ctx && abs(g.omega) > 0.05) {
    const nn = g.omega > 0 ? Math.floor(g.theta / PI) + 1 : Math.ceil(g.theta / PI) - 1;
    const wait = (nn * PI - g.theta) / g.omega;
    if (wait >= 0 && wait < LOOKAHEAD && nn !== g.lastN) {
      let vel = 0.35, tune = 0, when = Audio.ctx.currentTime + wait;
      if (g.P) {
        // Louder on the beat, loudest on the bar line.
        const p = Math.round((t + wait - T0) / PULSE), m = ((p % 16) + 16) % 16;   // the sixteenth this hit is on
        vel = 0.46 + (m % 4 === 0 ? 0.12 : 0) + (m === 0 ? 0.1 : 0);
        // Tape speed: while a ring is still catching its rate, its notes are flat or sharp by as much as it is slow or fast.
        if (!g.held) { tune = constrain(12 * Math.log2(abs(g.omega / wl)), -12, 7); if (abs(tune) < 0.15) tune = 0; }
        // On the grid, time the hit from the grid itself, not from this frame's guess.
        if (g.onGrid && !g.held && clockOff !== null) { const exact = T0 + p * PULSE + clockOff; if (abs(exact - when) < 0.03) when = exact; }
      }
      ringPluck(g, nn * PI, vel, when, tune);
      g.lastN = nn;
    }
  }
  // the ring itself: a closed string
  for (let s = 0; s < 2; s++) {
    for (let j = 0; j < N; j++) g.v[j] += 0.38 * (g.u[(j + N - 1) % N] + g.u[(j + 1) % N] - 2 * g.u[j]);
    // a closed string has no ends to pin it, so give it a gentle pull back to round
    for (let j = 0; j < N; j++) { g.v[j] = (g.v[j] - 0.03 * g.u[j]) * 0.985; g.u[j] += g.v[j] * 0.33; }
  }
  if (grab && grab.g === g) bendAt(g);
  g.flash[0] *= 0.9; g.flash[1] *= 0.9; g.shimmer *= 0.978;
}
const uAt = (g, ang) => { const f = ((((ang % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI) * N, j = Math.floor(f) % N, fr = f - Math.floor(f); return g.u[j] * (1 - fr) + g.u[(j + 1) % N] * fr; };

// --- draw ---
function draw() {
  const t = now(), dt = min(0.1, t - last); last = t;
  if (Audio.ctx) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  background(theme().bg);
  picker.draw();
  const c = C(), fg = theme().fg, s = S();
  for (const g of rings) {
    step(g, t, dt);
    const sh = g.shimmer > 0.01 ? g.shimmer * (0.5 + 0.5 * Math.sin(millis() / 60)) : 0;
    noFill(); stroke(fg); strokeWeight(1 + sh * 1.2 + (grab && grab.g === g ? 0.8 : 0));
    drawingContext.globalAlpha = 0.45 + sh * 0.4 + (g.P ? 0.15 : 0);
    beginShape(); for (let j = 0; j <= N; j++) { const a = (j / N) * TWO_PI, r = g.r + g.u[j % N]; vertex(c.x + r * Math.cos(a), c.y + r * Math.sin(a)); } endShape();
    drawingContext.globalAlpha = 1;
    // letters sit on the ring at 9 and 3 o'clock, knocking the line out behind them
    textFont("Besley"); textAlign(CENTER, CENTER);
    [[PI, g.left, 0], [0, g.right, 1]].forEach(([a, ch, side]) => {
      const r = g.r + uAt(g, a), x = c.x + r * Math.cos(a), y = c.y + r * Math.sin(a);
      const size = s * 0.07 * (1 + g.flash[side] * 0.22);
      noStroke(); fill(theme().bg); rectMode(CENTER); rect(x, y, size * 0.75, size * 0.9);
      fill(fg); textSize(size); text(ch, x, y - size * 0.08);
    });
    // the ball
    const r = g.r + uAt(g, g.theta);
    noStroke(); fill(fg); circle(c.x + r * Math.cos(g.theta), c.y + r * Math.sin(g.theta), max(10, s * 0.022));
  }
}

// --- input: flick along a ring to spin its ball; swipe across rings to strum; tap a ball to stop it ---
function polar(e) { const c = C(), dx = e.clientX - c.x, dy = e.clientY - c.y; return { rho: Math.hypot(dx, dy), phi: Math.atan2(dy, dx), x: e.clientX, y: e.clientY }; }
function onUI(e) { return e.target.closest && e.target.closest("a, .bar, .menu, .who, .picker"); }

window.addEventListener("pointerdown", (e) => {
  if (onUI(e) || !rings.length || picker.open) return;   // a tap outside the pop-up only closes it
  const p = polar(e), first = !engaged; engaged = true;
  let best = null;
  for (const g of rings) { const d = abs(p.rho - g.r); if (d < 22 && (!best || d < abs(p.rho - best.r))) best = g; }
  if (best) {
    const r = best.r + uAt(best, best.theta), bx = C().x + r * Math.cos(best.theta), by = C().y + r * Math.sin(best.theta);
    grab = { g: best, start: p, moved: false, onBall: dist(p.x, p.y, bx, by) < 22, hist: [{ phi: p.phi, t: now() }], unwrap: p.phi, p, t0: now() };
  } else {
    strum = { prev: p };
    if (first) setTimeout(() => hint(true), 40);
  }
});

window.addEventListener("pointermove", (e) => {
  const p = polar(e);
  if (grab) {
    if (!grab.g.held && dist(p.x, p.y, grab.start.x, grab.start.y) > 8) grab.moved = true;
    let d = p.phi - grab.hist[grab.hist.length - 1].phi; if (d > PI) d -= TWO_PI; if (d < -PI) d += TWO_PI;
    grab.unwrap += d; grab.hist.push({ phi: p.phi, u: grab.unwrap, t: now() });
    while (grab.hist.length > 2 && grab.hist[0].t < now() - 0.1) grab.hist.shift();
    grab.p = p;
  } else if (strum) {
    for (const g of rings) {
      if ((strum.prev.rho - g.r) * (p.rho - g.r) < 0) { ringPluck(g, p.phi, 0.55); answer(g, p.phi); bump(g, p.phi, 4 * Math.sign(p.rho - strum.prev.rho)); played = true; }
    }
    strum.prev = p;
  }
});

// While held, the ring bends toward the finger (like pulling a string).
function bendAt(g) {
  const pull = constrain(grab.p.rho - g.r, -26, 26);
  for (let j = 0; j < N; j++) {
    let d = abs((j / N) * TWO_PI - ((grab.p.phi + TWO_PI) % TWO_PI)); if (d > PI) d = TWO_PI - d;
    const w = Math.exp(-((d / 0.35) ** 2));
    g.u[j] = g.u[j] * (1 - w) + pull * w; g.v[j] *= 1 - w;
  }
}

function release() {
  if (grab) {
    const g = grab.g;
    if (g.held) { endHold(g, now()); played = true; }
    else if (!grab.moved) {
      if (grab.onBall && (g.P || g.omega)) { g.P = 0; g.omega *= 0.3; }   // tap the ball: let it coast to a stop
      else { ringPluck(g, grab.start.phi, 0.55); answer(g, grab.start.phi); bump(g, grab.start.phi, 3); }
      played = true;
    } else {
      const h = grab.hist, a = h[0], b = h[h.length - 1], dt = max(0.016, b.t - a.t);
      const w = ((b.u ?? b.phi) - (a.u ?? a.phi)) / dt; // pointer's angular speed, rad/s
      if (abs(w) > 0.8) {
        const dir = Math.sign(w), was = g.P ? RATES.indexOf(g.P) : -1, rk = sound();
        let index = rateFor(abs(w) * 0.75), tune = 0;
        if (was >= 0 && dir === g.dir) {
          // A flick along a turning ring pushes it up at least one rate. It overshoots, so its notes
          // are sharp at first and fall back to pitch as it settles, like a tape nudged ahead.
          index = min(RATES.length - 1, max(index, was + 1));
          g.omega = dir * lockSpeed(RATES[index]) * 1.45; tune = 12 * Math.log2(1.45);
        } else {
          // From rest, or turned round: it winds up to speed, and the ring's sound winds up with it
          // (its tape deck starts slow and the motor pulls it up to pitch).
          g.omega = dir * lockSpeed(RATES[index]) * 0.5;
          if (rk && Audio.running) { const at = rk.now() + 0.01; rk.deck(g.i + 1).scratch(0.6, at).start(0.35, at + 0.05); }
        }
        g.dir = dir; lockTo(g, index, now(), 1.8);
        ringPluck(g, grab.p.phi, 0.6, rk ? rk.now() + 0.03 : undefined, tune);
      } else ringPluck(g, grab.p.phi, 0.6);
      played = true;
    }
    grab = null;
  }
  strum = null;
  if (played) nextTheme();
  played = false;
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
