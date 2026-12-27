// rings: ring-shaped strings that spell something. Read across the middle they say R O D I | K I R K (outer ring R…K,
// inner ring I…K), or whatever you type: up to 16 characters, so up to eight rings. Each ring carries a ball. Flick a ring
// along its length and its ball starts to orbit; every time a ball passes a letter it plays that ring's note. A space is a rest.
//
// Timing: every ring locks to one shared pulse (a sixteenth note). A ring's speed is how many
// sixteenths pass between its hits, picked from RATES. Rings on different rates turn against each
// other (3 against 4, 5 against 4, 7 against 8...) and line up again only after a long cycle. Two rings on
// the same rate never land on the same sixteenth while there is a free one: the second takes the nearest, so they interlock.
// Hits that fall on a beat are a little louder, so the bar can be heard under the cycles.
//
// Hands: flick to start a ring or push it up to a faster rate. Hold a ring to slow it like a hand on a
// tape reel: its sound drops in pitch, and when let go it locks to the nearest slower rate (or stops).
// Tap a ball to stop it. Swipe across the rings to strum. Every finger is its own hand, so two rings can be played at once.
// A ring at rest sounds as the finger lands, not as it lifts. A faster stroke is louder and brighter; nearer the letters is brighter too.
// Tap the empty middle, or press space, to set them all turning, or stop them all and start them again as they were.
// On a keyboard, press a letter that is on a ring to pluck it.
// Same family as strings: thin cream strings that wobble, Besley letters, plucked notes.

const TAU = Math.PI * 2, N = 120;      // segments per ring
const COS = Float32Array.from({ length: N }, (_, j) => Math.cos((j / N) * TAU)), SIN = Float32Array.from({ length: N }, (_, j) => Math.sin((j / N) * TAU));
const BPM = 92, BAR = (60 / BPM) * 4, PULSE = BAR / 16;  // the shared sixteenth
const RATES = [16, 12, 8, 7, 6, 5, 4, 3, 2];             // sixteenths between hits, slowest to fastest
const LOOKAHEAD = 0.1;
const HOME = "rodi kirk", MOST = 16;   // what it says until you type, and the most it can say
// [left letter, right letter] as MIDI notes, outer (lowest) ring to inner. The gap between a ring's two notes shrinks over the
// first four rings: a fifth (D A), a fourth (C# F#), a minor third (G# B), a second (D E). That is lydian, which the page opens
// with; in any other scale each letter takes the nearest note there is. More rings go on up from there.
const D2 = 38, NOTES = [[38, 45], [49, 54], [56, 59], [62, 64], [66, 69], [71, 73], [74, 76], [78, 81]];
let picker;   // the scale's creature and its pop-up: scale-picker.js
function tune(scale) { const all = Scales.fit(NOTES.slice(0, rings.length).flat().map((n) => n - D2), scale).map((n) => n + D2); rings.forEach((g, i) => (g.notes = [all[2 * i], all[2 * i + 1]])); }
const COLOUR_EVERY = 8;                // the page changes colour on every eighth touch that plays something
const HOLD_AFTER = 0.22;               // seconds a still finger rests on a ring before it starts to brake
const BRAKE = 2.2;                     // how fast a held ring slows (per second)

// rk-sound: one strip per ring, each with its own tape deck for the hold. There are eight strips, so the eighth ring is on
// strip 0, which the menu plays on too.
RK_SOUND_OPTIONS.strips = 8; RK_SOUND_OPTIONS.stripDecks = [0, 1, 2, 3, 4, 5, 6, 7]; RK_SOUND_OPTIONS.deckSeconds = 2;
const strip = (i) => (i + 1) % 8;
// The engine has 16 plucked strings for the whole page, and a note beyond them is lost. Up to four rings, a ring's two notes
// ring over each other. With more, each ring is one string: a letter stops the one before it.
let fxOn = false, oneString = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!fxOn) {
    fxOn = true;
    // The effects: a small room, a short plate, a dotted-eighth delay in time with the pulse, light tape.
    rk.master.tempo(BPM);
    rk.master.delay({ sync: 0.75, feedback: 0.34, tone: 2400, pingpong: 0.5, level: 1 });
    rk.master.reverb({ size: 0.8, decay: 1.3, damp: 5000, level: 1 });
    rk.master.tape({ drive: 0.2, wow: 0.08, flutter: 0.04 });
    mix(rk);
    fetch("rk-sound/presets/nylon.json").then((r) => r.json()).then((p) => rk.loadInstrument({ ...p, id: "nylon-one", voices: 1 })).then(() => (oneString = true)).catch(() => {});
  }
  return rk;
}
// The outer ring is the lowest and sits closest; each ring in is a little further back in the room. More rings, each a little quieter.
function mix(rk) {
  const n = rings.length, far = 4 / Math.max(4, n), level = 0.85 * Math.sqrt(far);
  for (let i = 0; i < n; i++) rk.strip(strip(i)).gain(level).sends({ room: 0.22, reverb: 0.06 + 0.05 * (i + 1) * far, delay: 0.1 + 0.03 * (i + 1) * far });
}

let clockOff = null;                  // audio clock minus the page clock, smoothed, so locked hits land exactly on the grid
let rings = [], T0 = 0, last = 0, played = false, plays = 0, engaged = false;
const hands = new Map();              // one for each finger that is down: on a ring (g), or strumming (prev)
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const now = () => performance.now() / 1000;

// --- the words ---
// Characters as a reader counts them, so an accent or a macron is not one of its own.
const chars = (s) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map((c) => c.segment) : Array.from(s));
const tidy = (s) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
// Where the words part: half to the left of the middle and half to the right. Between two words if that costs no more than
// one ring over cutting a word in half; and never more than eight a side.
function halves(all) {
  let best = null; const n = all.length;
  for (let k = 1; k < Math.max(2, n); k++) {
    const left = all.slice(0, k), right = all.slice(k); if (left[left.length - 1] === " ") left.pop(); if (right[0] === " ") right.shift();
    const count = Math.max(left.length, right.length), inWord = k < n && all[k - 1] !== " " && all[k] !== " ";
    const cost = count + (inWord ? 1.5 : 0) + (left.length < right.length ? 0.1 : 0);
    if (count <= MOST / 2 && (!best || cost < best.cost)) best = { cost, left, right, count };
  }
  return best;
}
let said = "";
function spell(what) {
  const next = tidy(what) || HOME; if (next === said) return false;
  said = next;
  const { left, right, count } = halves(chars(said).slice(0, MOST));
  for (const g of rings.slice(count)) { letGo(g); g.gone = true; }
  rings.length = Math.min(rings.length, count);
  while (rings.length < count) rings.push({
    i: rings.length, left: "", right: "", fit: [1, 1], notes: NOTES[rings.length], r: 0,
    u: new Float32Array(N), v: new Float32Array(N), still: false,
    theta: -HALF_PI, omega: 0, P: 0, off: 0, dir: 1, lastN: null, flash: [0, 0], shimmer: 0, held: false, tape: 1, sentTape: 1, onGrid: false, ease: 3,
  });
  for (const g of rings) {
    // The left half reads inwards and the right half outwards, so a short half leaves its gap in the middle.
    const a = (left[g.i] || "").trim(), b = (right[right.length - 1 - g.i] || "").trim();
    if (a !== g.left) { g.left = a; g.flash[0] = 1; } if (b !== g.right) { g.right = b; g.flash[1] = 1; }
  }
  if (picker) tune(picker.scale.scale);
  if (fxOn) mix(Audio.rk);
  // Letters outside plain Latin come in a second file.
  if (document.fonts) document.fonts.load(FONT(40), said).then(() => { layout(); }, () => {});
  layout();
  return true;
}
// A ring that is taken away, or whose finger was: put its tape back up to speed.
function letGo(g) { for (const [id, h] of hands) if (h.g === g) hands.delete(id); g.hand = null; if (g.held) endHold(g, now()); }

// The letters one after another: in reading order when you have typed, ring by ring for a new scale. Only if nothing is turning.
let climb = 0;
function recite(order) {
  clearTimeout(climb); if (rings.some((g) => g.P)) return;
  let k = 0; const next = () => { const o = order[k++]; if (!o || o[0].gone) return; const [g, side] = o; ringPluck(g, side ? 0 : PI, 0.4); show(g, side); climb = setTimeout(next, 130); };
  next();
}
const spelled = (list) => list.filter(([g, side]) => (side ? g.right : g.left));
const across = () => spelled([...rings.map((g) => [g, 0]), ...[...rings].reverse().map((g) => [g, 1])]);

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves, and more than doubles the work
  const c = createCanvas(windowWidth, windowHeight);
  c.elt.setAttribute("aria-hidden", "true");
  chrome();
  T0 = last = now();
  spell(HOME); for (const g of rings) g.flash = [0, 0];
  picker = ScalePicker.mount({ button: document.getElementById("who"), start: "lydian", choose: (s) => {
    tune(s.scale); engaged = true; wake();
    recite(spelled(rings.flatMap((g) => [[g, 0], [g, 1]])));
  } });
  tune(picker.scale.scale); sound();   // the string is loaded and the room is set before the first touch
  field();
  layout(true);
  // An iPhone can change the size of the page without saying so, as when it opens while another page's keyboard is going down.
  if (window.ResizeObserver) new ResizeObserver(() => { if (document.activeElement !== wordEl && (width !== innerWidth || height !== innerHeight)) windowResized(); else layout(); }).observe(document.documentElement);
  setTimeout(() => !engaged && hint(false), 900);
  setTimeout(() => !engaged && hint(false), 9000);
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(true); }

// --- where things go ---
// `to` is where the rings belong and `at` is where they are: they slide there, as when the keyboard comes up or a ring is added.
const FONT = (size) => `400 ${size}px Besley, Georgia, serif`;
const at = { x: 0, y: 0, s: 1 }, to = { x: 0, y: 0, s: 1 };
let gap = 0.09, letter = 0.07;        // between rings, and the size of a letter, as parts of s
const C = () => at;
const away = (g) => (rings.length < 5 ? 0.42 : 0.445) - g.i * gap;   // how far out a ring sits
function layout(jump) {
  const n = rings.length, tray = document.querySelector(".tray"), view = window.visualViewport, typing = document.activeElement === wordEl;
  gap = n < 5 ? 0.09 : 0.37 / (n - 1); letter = Math.min(0.07, gap * 0.82);
  // On a phone the keyboard lies over the page. The tray stands on top of it and the rings use what is left above.
  tray.style.transform = "";
  let top = barH, low = tray.getBoundingClientRect(), bottom = height;
  if (typing && view) { const lift = Math.max(0, low.bottom + 8 - view.offsetTop - view.height); if (lift > 0) { tray.style.transform = `translateY(${-lift}px)`; top = Math.max(barH, view.offsetTop); low = tray.getBoundingClientRect(); } }
  // On its side a phone has only a strip left. Then the bar and the tray go while you type, and the letters stand in the strip, large enough to read.
  const strait = typing && !!view && low.top - top < 120 && view.height < height - 80;
  document.documentElement.classList.toggle("strait", strait);
  // The tray's two ends stand in the corners. Where the window is too narrow for the rings to pass between them, the rings stay above.
  const full = Math.min(width, bottom - top), mid = (top + bottom) / 2;
  const hit = [...tray.children].some((e) => { if (e.matches(".picker")) return false; const b = e.getBoundingClientRect(), dx = Math.max(0, b.left - width / 2, width / 2 - b.right), dy = Math.max(0, b.top - mid); return Math.hypot(dx, dy) < full * 0.47; });
  if (tray.style.transform || hit || low.top - top >= width) bottom = low.top;   // or where there is room to spare, as on a phone held upright
  to.x = width / 2; to.y = (top + bottom) / 2; to.s = Math.max(90, Math.min(width, bottom - top));
  if (strait) { to.y = view.offsetTop + view.height / 2; to.s = Math.min(width * 0.9, 460); }
  if (jump || calm) Object.assign(at, to);
  // A letter too wide for its place (an m on the eighth ring) is drawn smaller.
  drawingContext.font = FONT(100);
  for (const g of rings) { g.fit = [g.left, g.right].map((ch) => Math.min(1, (gap * 0.86) / letter / (drawingContext.measureText(ch).width / 100 || 1))); if (jump || calm) g.r = at.s * away(g); g.still = false; }
  wake();
}
// Nothing is drawn while nothing moves, so a page left open does not run a phone warm.
let awake = 0;
function wake() { awake = now() + 4; }   // long enough for the creature to stop shaking

// --- typing ---
// The rings are the field: what you type is written there and nowhere else. The real one is empty each time you come to it,
// so the first letter starts new words. Leave without typing and the old words stay. It lies unseen under the bar, at the top:
// an iPhone pushes the whole page up to show the field you are in, and one at the bottom, by its button, sent the rings off the screen.
const wordEl = document.getElementById("word"), typeEl = document.getElementById("type");
function field() {
  let before = "";
  const say = () => { const n = chars(wordEl.value).length; typeEl.textContent = n ? `${n} of ${MOST}` : "type"; };
  const typed = (e) => {
    // While an accent or a character is being put together, leave the field alone.
    if (!e.isComposing) { const list = chars(wordEl.value); if (list.length > MOST) wordEl.value = list.slice(0, MOST).join(""); }
    engaged = true; say(); spell(wordEl.value);   // emptied, it says rodi kirk again
  };
  wordEl.addEventListener("input", typed); wordEl.addEventListener("compositionend", typed);
  // The button takes you to the field, and pressed again takes you out. The press itself must not move the focus first.
  typeEl.addEventListener("mousedown", (e) => e.preventDefault());
  typeEl.addEventListener("click", () => { if (document.activeElement === wordEl) wordEl.blur(); else wordEl.focus({ preventScroll: true }); });
  wordEl.addEventListener("focus", () => { before = said; layout(); });
  wordEl.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") wordEl.blur();
    if (e.key === "Escape") { spell(before); wordEl.blur(); }
    if (e.key === "Backspace" && !wordEl.value) spell(HOME);
  });
  wordEl.addEventListener("blur", () => {
    wordEl.value = ""; say();
    window.scrollTo(0, 0); layout();   // iPhone: the page may have been pushed up for the keyboard
    if (said !== before) recite(across());
  });
  if (window.visualViewport) for (const type of ["resize", "scroll"]) visualViewport.addEventListener(type, () => { if (document.activeElement === wordEl) layout(); });
}

// --- sound + wobble ---
function bump(g, ang, amp) {
  amp *= Math.min(1, (gap * at.s) / 35); g.still = false; wake();   // rings close together shake less, so they keep apart
  for (let j = 0; j < N; j++) {
    let d = Math.abs(((j / N) * TAU - ang) % TAU); if (d > Math.PI) d = TAU - d;
    g.v[j] += amp * Math.exp(-((d / 0.22) ** 2));
  }
}
// A letter was played: it swells, its ring ripples, and the creature shakes the limb for that note.
function show(g, side) { g.flash[side] = 1; bump(g, side ? 0 : PI, 2); answer(g, side ? 0 : PI); }
function answer(g, ang) { picker.answer(g.notes[Math.cos(ang) < 0 ? 0 : 1] - D2, C().y + g.r * Math.sin(ang)); }
// `touch`: played by a finger, so it is heard where the finger is, and round or bright by where and how hard. A letter that a ball
// passes always sounds the same.
function ringPluck(g, ang, vel, when, tune = 0, touch = false) {
  const rk = sound(); if (!rk) return;
  const across = Math.cos(ang), side = across < 0 ? 0 : 1; // left half plays the left note
  sympathy(g, g.notes[side]);
  rk.note({ strip: strip(g.i), instrument: rings.length > 4 && oneString ? "nylon-one" : "nylon", pitch: g.notes[side], velocity: Math.sqrt(constrain(vel, 0, 1)), tune, pan: touch ? 0.4 * across : side ? 0.35 : -0.35, bright: touch ? 0.28 + 0.2 * Math.abs(across) + 0.3 * Math.max(0, vel - 0.4) : undefined, when });
}
// Strings in one room answer each other: a ring that has the same note, its octave or its fifth trembles too, at that letter.
function sympathy(g, note) {
  if (calm) return;
  for (const o of rings) if (o !== g && !o.hand) o.notes.forEach((n, side) => { const d = Math.abs(n - note) % 12; if (d === 0 || d === 7 || d === 5) bump(o, side ? 0 : PI, d ? 0.35 : 0.7); });
}
// How hard a stroke was, from the finger's speed (pixels a millisecond).
const force = (speed) => 0.36 + 0.5 * Math.min(1, speed / 2.4);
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
  if (taken.size >= P) taken.clear();   // more rings than sixteenths: some have to share
  let best = 0, bd = Infinity;
  for (let c = 0; c < P; c++) { if (taken.has(c)) continue; let d = abs(c - real); d = min(d, P - d); if (d < bd) { bd = d; best = c; } }
  return best;
}
function lockTo(g, index, t, ease = 3) { g.P = RATES[index]; g.off = freePhase(g, t); g.lastN = null; g.onGrid = false; g.ease = ease; g.fresh = false; }
// --- holding a ring: a hand on the tape ---
function startHold(g) { g.held = true; g.tape = 1; g.sentTape = 1; }
function endHold(g, t) {
  g.held = false; g.tape = 1; g.sentTape = 1;
  const rk = sound(); if (rk && Audio.running) rk.deck(strip(g.i)).start(0.25);   // the motor pulls the sound back up to pitch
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
// --- all of them at once ---
// Stop them all, and start them again as they were. If none has turned yet, each takes a rate of its own, outer ones first and slowest.
const OPENING = [16, 12, 8, 6, 5, 7, 4, 3];
let kept = null, rousing = 0;
function together() {
  const starting = rousing; clearTimeout(rousing); rousing = 0; clearTimeout(climb); engaged = true; wake();
  if (rings.some((g) => g.P)) {
    if (!starting) kept = rings.map((g) => ({ P: g.P, dir: g.dir }));   // stopped before they had all started: keep what they were to be
    for (const g of rings) { g.P = 0; g.omega *= 0.6; }
    return;
  }
  const was = kept = kept && kept.length === rings.length && kept.some((k) => k.P) ? kept : rings.map((g) => ({ P: OPENING[g.i], dir: g.i % 2 ? -1 : 1 }));
  let i = 0;
  const next = () => {
    while (i < rings.length && !(was[i] && was[i].P)) i++;
    const g = rings[i]; if (!g) { rousing = 0; return; }
    if (!g.P && !g.hand) spin(g, was[i].dir, RATES.indexOf(was[i].P), 0.45);
    i++; rousing = setTimeout(next, 180);
  };
  next();
}
// From rest, or turned round: a ring winds up to speed. Its tape deck starts slow and the motor pulls it up to pitch,
// in about a sixth of a second; from then on it is in tune, even if the ball is still finding its place (g.fresh).
function spin(g, dir, index, vel, ang = g.theta) {
  const rk = sound();
  g.omega = dir * lockSpeed(RATES[index]) * 0.8; g.dir = dir; g.still = false;
  if (rk && Audio.running) { const at = rk.now() + 0.01; rk.deck(strip(g.i)).scratch(0.7, at).start(0.12, at + 0.03); }
  lockTo(g, index, now(), 6); g.fresh = true;
  if (vel) ringPluck(g, ang, vel, rk ? rk.now() + 0.03 : undefined, 0, true);
}

// --- motion: free spin with friction, or locked to the bar ---
function step(g, t, dt) {
  const before = g.theta;
  g.theta += g.omega * dt;
  const wl = g.P ? g.dir * lockSpeed(g.P) : 0;
  if (g.hand && !g.hand.moved && !g.held && t - g.hand.t0 > HOLD_AFTER) startHold(g);
  if (g.held) {
    // A hand on the reel: the ball and the ring's sound slow together.
    const f = Math.exp(-dt * BRAKE);
    g.omega *= f; g.tape *= f; if (g.tape < 0.03) { g.tape = 0; g.omega = 0; }
    if (Audio.running && abs(g.tape - g.sentTape) > 0.01) { const rk = sound(); if (rk) { rk.deck(strip(g.i)).scratch(g.tape); g.sentTape = g.tape; } }
  } else if (g.P) {
    const target = g.dir * PI * ((t - T0) / PULSE - g.off) / g.P;   // hits land on sixteenth off + m·P
    let e = target - g.theta; e -= PI * Math.round(e / PI);          // either letter will do
    if (abs(e) < 0.05 && abs(g.omega - wl) < 0.2 * abs(wl)) { g.theta += e; g.omega = wl; g.onGrid = true; g.fresh = false; }   // close enough: sit exactly on the grid
    else { g.onGrid = false; g.omega += (wl + constrain(2.5 * e, -0.6 * abs(wl), 0.6 * abs(wl)) - g.omega) * min(1, dt * g.ease); } // otherwise ease the flywheel toward it
  } else {
    g.omega *= Math.exp(-dt * 1.4);
    if (abs(g.omega) < 0.02) g.omega = 0;
  }
  // visual: flash the letter and ripple the ring where the ball passed
  const a = Math.floor(before / PI), b = Math.floor(g.theta / PI);
  if (a !== b) {
    const n = g.omega > 0 ? b : a, side = ((n % 2) + 2) % 2 === 0 ? 1 : 0;
    if (side ? g.right : g.left) show(g, side);   // a gap in the words is a rest
  }
  // audio: schedule the next letter crossing slightly ahead, so locked rhythms are sample-tight
  if (Audio.ctx && engaged && abs(g.omega) > 0.05) {   // before the first touch a ring only shows how it moves
    const nn = g.omega > 0 ? Math.floor(g.theta / PI) + 1 : Math.ceil(g.theta / PI) - 1;
    const wait = (nn * PI - g.theta) / g.omega;
    if (wait >= 0 && wait < LOOKAHEAD && nn !== g.lastN) {
      let vel = 0.35, tune = 0, when = Audio.ctx.currentTime + wait;
      if (g.P) {
        // Louder on the beat, loudest on the bar line.
        const p = Math.round((t + wait - T0) / PULSE), m = ((p % 16) + 16) % 16;   // the sixteenth this hit is on
        vel = 0.46 + (m % 4 === 0 ? 0.12 : 0) + (m === 0 ? 0.1 : 0);
        // Tape speed: while a ring is still catching its rate, its notes are flat or sharp by as much as it is slow or fast.
        if (!g.held && !g.fresh) { tune = constrain(12 * Math.log2(abs(g.omega / wl)), -12, 7); if (abs(tune) < 0.15) tune = 0; }
        // On the grid, time the hit from the grid itself, not from this frame's guess.
        if (g.onGrid && !g.held && clockOff !== null) { const exact = T0 + p * PULSE + clockOff; if (abs(exact - when) < 0.03) when = exact; }
      }
      if (nn % 2 ? g.left : g.right) ringPluck(g, nn * PI, vel, when, tune);
      g.lastN = nn;
    }
  }
}
// The ring itself: a closed string. It moves in steps of 1/120 s whatever the screen's rate, so it looks the same at 30, 60 or 120 frames a second.
function ripple(g, steps) {
  const r = at.s * away(g);
  if (g.still && !g.hand && Math.abs(g.r - r) < 0.05) { g.r = r; return; }
  const { u, v } = g; let most = 0;
  for (let s = 0; s < steps; s++) {
    for (let j = 0; j < N; j++) v[j] += 0.38 * (u[j ? j - 1 : N - 1] + u[j < N - 1 ? j + 1 : 0] - 2 * u[j]);
    // a closed string has no ends to pin it, so give it a gentle pull back to round
    most = 0;
    for (let j = 0; j < N; j++) { v[j] = (v[j] - 0.03 * u[j]) * 0.985; u[j] += v[j] * 0.33; const m = Math.abs(u[j]) + Math.abs(v[j]); if (m > most) most = m; }
    if (g.hand) bendAt(g);
    g.flash[0] *= 0.9487; g.flash[1] *= 0.9487; g.shimmer *= 0.989; g.r += (r - g.r) * 0.12;
  }
  if (most < 0.02 && g.flash[0] < 0.01 && g.flash[1] < 0.01 && g.shimmer < 0.01 && !g.hand) { u.fill(0); v.fill(0); g.flash = [0, 0]; g.shimmer = 0; g.still = true; }
}
const uAt = (g, ang) => { const f = ((((ang % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI) * N, j = Math.floor(f) % N, fr = f - Math.floor(f); return g.u[j] * (1 - fr) + g.u[(j + 1) % N] * fr; };

// --- draw ---
// Straight onto the canvas, not through p5's shapes, which make a new list of points for every ring in every frame.
let owed = 0;
function draw() {
  const t = now(), dt = Math.min(0.1, t - last); last = t;
  if (Audio.ctx) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
  owed += dt * 120; const steps = Math.round(owed); owed -= steps;
  for (let i = 0; i < steps; i++) for (const k of ["x", "y", "s"]) at[k] += (to[k] - at[k]) * 0.12;
  for (const k of ["x", "y", "s"]) if (Math.abs(to[k] - at[k]) < 0.05) at[k] = to[k];
  let moving = at.x !== to.x || at.y !== to.y || at.s !== to.s;
  for (const g of rings) { step(g, t, dt); ripple(g, steps); if (!g.still || g.omega || g.P) moving = true; }
  if (!moving && t > awake) return;
  const x = drawingContext, { bg, fg } = theme(), s = at.s;
  x.globalAlpha = 1; x.fillStyle = bg; x.fillRect(0, 0, width, height);
  picker.draw();
  x.strokeStyle = fg; x.fillStyle = fg; x.lineCap = x.lineJoin = "round"; x.textAlign = "center"; x.textBaseline = "middle";
  for (const g of rings) {
    const sh = g.shimmer > 0.01 ? g.shimmer * (0.5 + 0.5 * Math.sin(t * 1000 / 60)) : 0;
    const size = [0, 1].map((side) => s * letter * g.fit[side] * (1 + g.flash[side] * 0.22));
    // The line stops either side of a letter, which sits in it at 9 or 3 o'clock.
    const clear = (side) => ((side ? g.right : g.left) ? Math.min(0.8, (s * letter * 0.48) / Math.max(1, g.r)) : 0), l = clear(0), r = clear(1);
    x.lineWidth = 1 + sh * 1.2 + (g.hand ? 0.8 : 0); x.globalAlpha = 0.45 + sh * 0.4 + (g.P ? 0.15 : 0);
    x.beginPath(); bow(x, g, r, Math.PI - l, true); bow(x, g, Math.PI + l, TAU - r, l > 0); x.stroke(); x.globalAlpha = 1;
    for (const side of [0, 1]) { const ch = side ? g.right : g.left; if (ch) { x.font = FONT(size[side]); x.fillText(ch, at.x + (side ? 1 : -1) * (g.r + uAt(g, side ? 0 : Math.PI)), at.y - size[side] * 0.08); } }
    // the ball
    const b = g.r + uAt(g, g.theta);
    x.beginPath(); x.arc(at.x + b * Math.cos(g.theta), at.y + b * Math.sin(g.theta), Math.max(10, s * Math.min(0.022, gap * 0.4)) / 2, 0, TAU); x.fill();
  }
}
// What it looks like now, for place.js: each ring a line, opened at its left letter.
function outline() {
  const point = (g, a) => { const r = g.r + uAt(g, a); return [at.x + r * Math.cos(a), at.y + r * Math.sin(a)]; };
  return { lines: rings.map((g) => Array.from({ length: 73 }, (_, i) => point(g, Math.PI + (i / 72) * TAU)).flat()), dots: rings.map((g) => [...point(g, g.theta), Math.max(10, at.s * Math.min(0.022, gap * 0.4)) / 2]) };
}
// Part of a ring, from one angle to another. `lift`: start a new line rather than carry on from the last.
function bow(x, g, from, till, lift) {
  const put = (a, how) => { const r = g.r + uAt(g, a); x[how](at.x + r * Math.cos(a), at.y + r * Math.sin(a)); };
  put(from, lift ? "moveTo" : "lineTo");
  for (let j = Math.floor((from / TAU) * N) + 1; j < (till / TAU) * N; j++) { const r = g.r + g.u[j]; x.lineTo(at.x + r * COS[j], at.y + r * SIN[j]); }
  put(till, "lineTo");
}

// --- input: flick along a ring to spin its ball; swipe across rings to strum; tap a ball to stop it ---
const wrap = (d) => (d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d);
function polar(e) { const dx = e.clientX - at.x, dy = e.clientY - at.y; return { rho: Math.hypot(dx, dy), phi: Math.atan2(dy, dx), x: e.clientX, y: e.clientY }; }
function onUI(e) { return e.target.closest && e.target.closest("a, .bar, .menu, .who, .picker, .word"); }

window.addEventListener("pointerdown", (e) => {
  if (onUI(e) || !rings.length || picker.open || (e.pointerType === "mouse" && e.button)) return;   // a tap outside the pop-up only closes it
  if (document.activeElement === wordEl) { wordEl.blur(); if (e.pointerType !== "mouse") return; }   // and so for the keyboard
  wake();
  const p = polar(e), first = !engaged; engaged = true;
  let best = null, ball = false, near = e.pointerType === "mouse" ? 22 : 26;
  // A ball under the finger wins over a ring that is a little nearer.
  for (const g of rings) { if (g.hand) continue; const r = g.r + uAt(g, g.theta), d = Math.hypot(e.clientX - at.x - r * Math.cos(g.theta), e.clientY - at.y - r * Math.sin(g.theta)); if (d < near) { near = d; best = g; ball = true; } }
  if (!best) for (const g of rings) { const d = Math.abs(p.rho - g.r); if (!g.hand && d < near) { near = d; best = g; } }
  if (best) hands.set(e.pointerId, (best.hand = { g: best, start: p, moved: false, onBall: ball, hist: [{ phi: p.phi, u: 0, t: now() }], u: 0, p, t0: now() }));
  else {
    const inner = rings[rings.length - 1];
    hands.set(e.pointerId, { prev: p, t: now(), start: p, middle: p.rho < inner.r - near });
    if (first && !hands.get(e.pointerId).middle) setTimeout(() => hint(true), 40);
  }
  // A ring at rest answers as it is touched. (On a phone the very first touch can only sound as it lifts: release() sees to that.)
  if (best && !ball && !best.P && Math.abs(best.omega) < 0.3 && Audio.running) {
    const h = best.hand; h.sang = h.t0; ringPluck(best, p.phi, 0.5, undefined, 0, true); answer(best, p.phi); bump(best, p.phi, 2); played = true;
  }
});

window.addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId); if (!h) return;
  const p = polar(e); wake();
  if (h.g) {
    const g = h.g, t = now(), out = p.rho - g.r;
    if (!g.held && Math.hypot(p.x - h.start.x, p.y - h.start.y) > 8) h.moved = true;
    h.u += wrap(p.phi - h.p.phi); h.hist.push({ phi: p.phi, u: h.u, t });
    while (h.hist.length > 2 && h.hist[0].t < t - 0.1) h.hist.shift();
    h.p = p;
    // Pulled straight off its ring, the string slips from the finger, which goes on as a strum. On a phone the rings are so
    // close that every swipe starts on one.
    if (!g.held && Math.abs(out) > Math.max(16, Math.min(30, gap * at.s * 0.75)) && Math.abs(out) > 1.5 * Math.abs(h.u) * g.r) {
      g.hand = null; delete h.g; h.t = t - 0.016; h.prev = { rho: g.r + (h.sang ? 1 : -1) * Math.sign(out) * 0.01, phi: p.phi }; strumTo(h, p);   // it has sounded already if it was at rest
    }
  } else strumTo(h, p);
});
function strumTo(h, p) {
  const t = now(), vel = force(Math.abs(p.rho - h.prev.rho) / Math.max(4, (t - h.t) * 1000)); h.t = t;
  for (const g of rings) if ((h.prev.rho - g.r) * (p.rho - g.r) < 0) { ringPluck(g, p.phi, vel, undefined, 0, true); answer(g, p.phi); bump(g, p.phi, (2 + 4 * vel) * Math.sign(p.rho - h.prev.rho)); played = true; }
  h.prev = p;
}

// While held, the ring bends toward the finger (like pulling a string).
function bendAt(g) {
  const p = g.hand.p, most = Math.min(26, gap * at.s * 0.8), pull = Math.max(-most, Math.min(most, p.rho - g.r)), phi = (p.phi + TAU) % TAU;
  for (let j = 0; j < N; j++) {
    let d = Math.abs((j / N) * TAU - phi); if (d > Math.PI) d = TAU - d; if (d > 1.1) continue;
    const w = Math.exp(-((d / 0.35) ** 2));
    g.u[j] = g.u[j] * (1 - w) + pull * w; g.v[j] *= 1 - w;
  }
}

function release(e) {
  const h = hands.get(e.pointerId); if (!h) return;
  hands.delete(e.pointerId); wake();
  if (h.g) {
    const g = h.g; g.hand = null; g.still = false;
    if (g.held) { endHold(g, now()); played = true; }
    else if (e.type === "pointercancel") { /* the phone took the finger for something of its own */ }
    else if (!h.moved) {
      if (h.onBall && (g.P || g.omega)) { g.P = 0; g.omega *= 0.3; }   // tap the ball: let it coast to a stop
      else if (!h.sang) { ringPluck(g, h.start.phi, 0.55, undefined, 0, true); answer(g, h.start.phi); bump(g, h.start.phi, 3); }
      played = true;
    } else {
      const a = h.hist[0], b = h.hist[h.hist.length - 1], dt = Math.max(0.016, b.t - a.t);
      const w = now() - b.t > 0.1 ? 0 : (b.u - a.u) / dt; // the finger's angular speed, rad/s; none if it had come to rest
      if (Math.abs(w) > 0.8) {
        const dir = Math.sign(w), was = g.P ? RATES.indexOf(g.P) : -1, rk = sound();
        let index = rateFor(Math.abs(w) * 0.75); const vel = force(Math.abs(w) * g.r / 1000);
        if (was >= 0 && dir === g.dir) {
          // A flick along a turning ring pushes it up at least one rate. It overshoots, so its notes
          // are sharp at first and fall back to pitch as it settles, like a tape nudged ahead.
          index = Math.min(RATES.length - 1, Math.max(index, was + 1));
          g.omega = dir * lockSpeed(RATES[index]) * 1.45;
          lockTo(g, index, now(), 1.8); ringPluck(g, h.p.phi, vel, rk ? rk.now() + 0.03 : undefined, 12 * Math.log2(1.45), true);
        } else spin(g, dir, index, h.sang && now() - h.sang < 0.25 ? 0 : vel, h.p.phi);   // still ringing from the touch: the motor bends that note
      } else {
        // Pulled and let go: the further it was pulled the harder it snaps back.
        const pull = Math.abs(h.p.rho - g.r) / Math.min(26, gap * at.s * 0.8);
        if (!h.sang || pull > 0.35) ringPluck(g, h.p.phi, 0.35 + 0.45 * Math.min(1, pull), undefined, 0, true);
      }
      played = true;
    }
  }
  else if (h.middle && e.type === "pointerup" && Math.hypot(e.clientX - h.start.x, e.clientY - h.start.y) < 12) { together(); played = true; }
  if (played && ++plays % COLOUR_EVERY === 0) nextTheme();
  played = false;
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
document.addEventListener("rk-field", wake);
// Back from another tab or app: the balls go straight to where the beat has got to.
document.addEventListener("visibilitychange", () => {
  wake(); if (document.hidden) { if (rings.some((g) => g.P)) together(); for (const g of rings) g.omega = 0; clearTimeout(climb); return; }   // they stop where they are, and the middle starts them again as they were
  const t = last = now(); clockOff = null;
  for (const g of rings) if (g.P && !g.held) { g.theta = g.dir * PI * ((t - T0) / PULSE - g.off) / g.P; g.omega = g.dir * lockSpeed(g.P); g.lastN = null; }
});
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || picker.open || (e.target.closest && e.target.closest("a, button, input, dialog, .menu, .picker"))) return;
  if (e.key === " ") { e.preventDefault(); together(); return; }
  const key = e.key.toLowerCase(), hit = across().filter(([g, side]) => (side ? g.right : g.left) === key); if (!hit.length) return;
  // A letter that is there twice is played in turn.
  const [g, side] = hit[(typed[key] = (typed[key] ?? -1) + 1) % hit.length];
  engaged = true; wake(); ringPluck(g, side ? 0 : PI, 0.55); show(g, side);
});
const typed = {};
window.addEventListener("pageshow", wake);
