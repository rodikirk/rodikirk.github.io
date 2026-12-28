// fifths: a melody drawn inside a ring. The ring is the circle of fifths: turn it and the melody moves to another key.
//
// The idea is fifths by dessertplanet, a script for monome crow: a melody is pulled to the notes of a key, two more notes are
// built on each, and the key moves by fifths. None of its code is here.
//
// Inside the ring: left to right is time, two bars of eight steps, and low to high is pitch, a line for every note the key has. Draw,
// and each step takes the note the finger is on; tap a note to take it away. What is not touched stays, and the time does not stop.
// The ring: touch it and the key comes to the finger, then turn it or throw it. One hand can draw while the other turns.
// The ring: its thick part is the notes of the scale, each where it stands on the circle of fifths, so every scale has a ring of
// its own. The bead with a letter is the key. What was not in the key you started in is in the spot colour.
// Keys: space plays and stops, left and right turn the ring, up and down change the scale, n draws a new melody.
(() => {
const $ = (id) => document.getElementById(id), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mod = (a, n) => ((a % n) + n) % n, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), TAU = Math.PI * 2, STEP = TAU / 12, S = FifthsSound;
const wall = () => performance.now() / 1000, ease = (t) => t * t * (3 - 2 * t);
const st = { scale: Scales.named("major"), voice: "kalimba", shape: { ...S.OPENING }, speed: 0.5, chord: 0.4, reach: 1, bass: true, drift: 0, playing: false };
const say = (text) => { $("told").textContent = text; };

// ---------- the music ----------
const ROOT = 62, MIDDLE = 67;   // D4; and the note at the middle of the ring
const LETTERS = ["D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F", "C", "G"], SPOKEN = ["D", "A", "E", "B", "F sharp", "D flat", "A flat", "E flat", "B flat", "F", "C", "G"];   // by fifths, from D
const place = (n) => mod(n * 7, 12);                       // where a note stands on the circle, from the root: a fifth is one step
const root = (key) => mod(7 * key, 12);                    // the key's own note, in semitones above D
const has = (p, key) => st.scale.scale.includes(mod(p - ROOT - root(key), 12));
const nearest = (p, key) => { for (let d = 0; d < 7; d++) { if (has(p - d, key)) return p - d; if (has(p + d, key)) return p + d; } return p; };
const above = (p, key) => { for (let n = 0; n < 2;) if (has(++p, key)) n++; return p; };   // the next note but one, up the scale
const chordOn = (p, key) => { const a = nearest(p, key), b = above(a, key); return [a, b, above(b, key)]; };
const low = (key) => { let p = ROOT - 24 + root(key); while (p > 43) p -= 12; return p; };
// What a note is called in a key: F♯ in D, G♭ in D♭. Anything that would need a double sign goes by its plain name.
function called(p, key) {
  const from = "FCGDAEB".indexOf(LETTERS[mod(key, 12)][0]) + 7 * ({ "♯": 1, "♭": -1 }[LETTERS[mod(key, 12)][1]] || 0), i = from + mod(place(p - ROOT) - key + 5, 12) - 5, signs = Math.floor(i / 7);
  return Math.abs(signs) > 1 ? LETTERS[place(p - ROOT)] : "FCGDAEB"[mod(i, 7)] + ["♭", "", "♯"][signs + 1];
}

// ---------- the sound ----------
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) { ready = true; S.load(rk); S.room(rk); S.shape(rk, st.voice, st.shape); }
  return rk;
}
{ const start = Audio.unlock; Audio.unlock = function () { return this.running ? this.ctx : start.call(this); }; }   // once sound is on, a touch has nothing to unlock
let recent = [];   // when the last notes were struck
// How long a key is held. The thicker the notes come the shorter: the voice has twelve to give, and the engine's list of notes to end is not endless.
function held() { const t = wall(); recent = recent.filter((x) => t - x < 1); recent.push(t); return Math.min(S.seconds(st.shape.length), 12 / recent.length); }
let last = null, heard = [];   // the note that is sounding; what to show when it is heard
// One note of the melody, and the two above it, a touch later and off to the sides. With no `when` it is a hand's: it sounds at once and is shown at once.
// A note of the melody's own is shown when it is heard, which on wireless headphones is a good while after it is sent.
function strike(raw, vel, x, when, step) {
  const c = chordOn(raw, key), rk = sound(), on = rk && Audio.running, from = on ? Math.max(when ?? 0, rk.now()) : undefined, long = held();
  last = { raw, c, vel, x };
  if (rk) c.forEach((pitch, i) => { if (i && st.chord < 0.02) return; rk.note({ strip: S.STRIP, instrument: S.id(st.voice), pitch, velocity: clamp(vel * (i ? 0.25 + 0.75 * st.chord : 1), 0.05, 1), bright: clamp(0.25 + 0.6 * vel, 0, 1), duration: long, pan: clamp(x * 0.9 + [0, -0.32, 0.32][i], -0.9, 0.9), when: from === undefined ? undefined : from + i * 0.01 }); });
  heard.push({ t: when === undefined || !on ? wall() : wall() + from - rk.now() + late(), c, vel, key, step }); heard.sort((a, b) => a.t - b.t);
}
const late = () => (Audio.rk && Audio.running ? Math.min(0.4, Audio.rk.outputLatency || 0) : 0);
function bass(vel = 0.6, when) { const rk = sound(); if (!rk || !st.bass) return; rk.note({ strip: S.LOW, instrument: S.BASS, pitch: low(key), velocity: vel, bright: 0.25, duration: 2.4, when: Audio.running ? when : undefined }); }

// ---------- the melody ----------
// Two bars of eight steps. Left to right is time, low to high is pitch. A step is null (nothing) or { raw, vel, hit }: the note as it
// was drawn, before the key pulls it; how hard; and whether it is struck or is the one before it still ringing.
const N = 16, BAR = 8, BEAT = 4, SIDE = 0.66, HALF = 0.55, SPANS = [7, 12, 18];   // SIDE and HALF: how far out the steps and the notes go, of the ring's radius
let steps = Array(N).fill(null), ys = Array(N).fill(0);   // ys: where each step is drawn, on its way to where it should be
const span = () => SPANS[st.reach - 1], heightOf = (p) => ((MIDDLE - p) / span()) * HALF, pitchAt = (y) => clamp(MIDDLE - (y / HALF) * span(), MIDDLE - span(), MIDDLE + span());
const xOf = (p) => mix(-SIDE, SIDE, p / (N - 1)), stepAt = (x) => clamp(Math.round(((x / SIDE + 1) / 2) * (N - 1)), 0, N - 1);
const force = (v) => clamp(0.46 + 0.16 * v, 0.46, 0.92), lean = (i) => (i % BAR === 0 ? 1.12 : i % BEAT === 0 ? 1 : 0.84);   // the beats are leant on, so the time can be heard
// A step on the same note as the one before it is that note still ringing, unless a tap put it there.
function settle(i) { const s = steps[i], b = steps[i - 1]; if (!s) return; s.hit = !!s.own || !b || nearest(b.raw, key) !== nearest(s.raw, key); if (!s.hit) s.raw = b.raw; }
function put(i, raw, vel, own) { steps[i] = raw === null ? null : { raw, vel, own }; settle(i); settle(i + 1); if (raw !== null) ys[i] = heightOf(nearest(raw, key)); }
// Semitones above D. A dot is the note before it held, a comma is a rest.
const TUNES = ["0 . 4 7 9 . 7 4 2 . 5 9 7 4 2 .", "7 . 4 0 . 4 7 . 9 . 5 2 . 5 4 .", "-1 0 2 . 4 5 7 . 9 7 5 4 2 . 0 .", "9 . . 7 4 . 2 , 0 . 2 4 7 . . ,", "0 7 4 7 2 9 5 9 4 11 7 11 5 9 7 ."];
let tune = 0;
function write(i) { tune = i; TUNES[i].split(" ").forEach((n, j) => { steps[j] = n === "," ? null : n === "." ? { ...steps[j - 1], own: false } : { raw: ROOT + Number(n), vel: 0.66, own: true }; }); steps.forEach((s, j) => { settle(j); if (s) ys[j] = heightOf(nearest(s.raw, key)); }); }

// ---------- the clock ----------
// `pos` is how many steps have gone by, on the engine's own clock. Notes go to the engine a little early, with their time on them.
let pos = 0, due = 0, was = null, onAudio = false, rounds = 0; const AHEAD = 0.06;   // due: the next step to send
const long = () => 0.3 / 2 ** ((st.speed - 0.5) * 2);   // a step, in seconds: 100 beats a minute in the middle
function start() { waits(false); sound(); st.playing = true; pos = due = rounds = 0; was = null; heard = []; showPlay(); wake(); run(); }   // the first note goes now, not with the next frame
function stop() { st.playing = false; if (Audio.rk) Audio.rk.cancelNotes(S.STRIP); showPlay(); wake(); }
function run() {
  if (!st.playing) return; const rk = Audio.rk, on = !!(rk && Audio.running), now = on ? rk.now() : wall(); if (on !== onAudio) { onAudio = on; was = null; }
  if (was !== null) pos += clamp(now - was, 0, 0.25) / long(); was = now;
  while (due < pos + AHEAD / long()) {
    const i = mod(due, N), when = on ? now + (due - pos) * long() : undefined, s = steps[i]; if (!i && due) round();
    if (!pen()) { if (i % BAR === 0) bass(i ? 0.24 : 0.36, when); if (s && s.hit) strike(s.raw, s.vel * lean(i), xOf(i), when, i); }   // while a melody is being drawn only the hand is heard; the time goes on
    due++;
  }
}
// Once round. The ring can turn itself: a step one way or the other, never far from home, as a slow voltage would move it.
const DRIFTS = [["never", 0], ["slowly", 4], ["often", 1]];   // every so many times round
function round() { rounds++; const every = DRIFTS[st.drift][1]; if (!every || rounds % every || ringHand()) return; const far = key - 12 * Math.round(key / 12); turnTo(key + (Math.random() < 0.5 + far * 0.13 ? -1 : 1) * (Math.random() < 0.2 ? 2 : 1), true); }

// ---------- the ring ----------
// `key` is the key, counted in fifths from the first one and never wrapped. It changes the moment it is asked for. `k` is how far the ring is drawn turned, and comes after.
let k = 0, w = 0, key = 0, goal = null, grown = 1;
function into(n, quiet) {
  if (n === key) return; key = n; tell(); wake(); if (quiet) return; bass(0.62);
  // What is sounding answers at once. With nothing playing, the key's own chord says where you are.
  if (st.playing || pen()) { if (last && chordOn(last.raw, key).join() !== last.c.join()) strike(last.raw, last.vel * 0.8, last.x); } else home();
}
const home = () => strike(nearest(ROOT + root(key) - (root(key) > 6 ? 12 : 0), key), 0.5, 0);
function turnTo(n, quiet) { goal = n; w = 0; into(n, quiet); }
function spin(dt) {
  const h = ringHand();
  if (h) k += (h.to - k) * Math.min(1, dt * 30);
  else if (goal !== null) { k += (goal - k) * Math.min(1, dt * 14); if (Math.abs(goal - k) < 0.004) { k = goal; goal = null; } }
  else if (w || Math.abs(k - Math.round(k)) > 1e-4) { for (let q = 0; q < 4; q++) { const s = dt / 4, slow = Math.abs(w) < 3.2 ? 4 : 0.75; w += (-20 * Math.sin(TAU * k) - w * slow) * s; k += w * s; } if (Math.abs(w) < 0.01 && Math.abs(k - Math.round(k)) < 0.002) { k = Math.round(k); w = 0; } if (hinted !== 1) into(Math.round(k)); }
}
let telling = 0; function tell() { clearTimeout(telling); telling = setTimeout(() => say(`${SPOKEN[mod(key, 12)]} ${st.scale.name}`), 350); }

// ---------- hands ----------
const field = $("field"), g = field.getContext("2d"), hands = new Map(), TURNABLE = 0.87, EDGE = 0.86, GAP = 0.05;   // GAP: a hand strikes no two notes closer than this
const ringHand = () => { for (const h of hands.values()) if (h.ring) return h; return null; }, inside = () => { for (const h of hands.values()) if (!h.ring) return h; return null; }, pen = () => { const h = inside(); return h && h.pen ? h : null; };
let W = 0, H = 0, cx = 0, cy = 0, R = 100, touched = false, waiting = false;   // waiting: a melody has been drawn and the sound is not on yet. An iPhone starts sound from a tap, never from a drag, so the next tap sets it off
const waits = (is) => { waiting = is; $("play").classList.toggle("waits", is); };
const angle = (x, y) => Math.atan2(x - cx, cy - y) / STEP, under = (x, y) => { const px = (x - cx) / R, py = (y - cy) / R; return { x: px, y: py, i: stepAt(px), high: pitchAt(py) }; };
const snap = (high) => nearest(Math.round(high), key);
// The note under the finger, if it has not been heard yet.
function voice(h) { const t = wall(); if (h.late || h.raw === h.said || t - h.struck < GAP) return; h.said = h.raw; h.struck = t; strike(h.raw, force(h.v), xOf(h.i), undefined, h.i); }
field.addEventListener("touchstart", (e) => { if (Audio.running && e.cancelable) e.preventDefault(); }, { passive: false });   // Safari's own gestures wait for a finger near the edge of the screen. Only once sound is on: until then it has to see the tap
field.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button) return; if (picker.open) return;   // a tap beside the pop-up only closes it
  touched = true; if (hinted === 1) k = Math.round(k); hinted = 2; wake(); try { field.setPointerCapture(e.pointerId); } catch (x) {}
  const x = e.clientX, y = e.clientY, t = wall(); if (ms) ms.push(performance.now() - e.timeStamp);
  if (Math.hypot(x - cx, y - cy) > R * TURNABLE) {   // the key comes to the finger at once, and from there it is held
    if (ringHand()) return; const a = angle(x, y), to = key + mod(a - key + 6, 12) - 6; goal = null; w = 0; hands.set(e.pointerId, { ring: true, a, to, moved: 0, v: 0, t });
    if (Math.round(to) !== key) into(Math.round(to)); else { bass(0.5); if (!st.playing) home(); } return;
  }
  if (inside()) return;
  const p = under(x, y), raw = snap(p.high), old = steps[p.i], h = { i: p.i, high: p.high, raw, x, y, t, v: 0.9, far: 0, struck: -9, said: null, late: !Audio.running, again: old && old.hit && nearest(old.raw, key) === raw };
  hands.set(e.pointerId, h); put(p.i, raw, force(h.v), true); voice(h);   // an iPhone's very first touch can only sound as it lifts
});
field.addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId); if (!h) return; wake(); const t = wall(), all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const m of all.length ? all : [e]) {
    if (h.ring) { const a = angle(m.clientX, m.clientY), d = mod(a - h.a + 6, 12) - 6; h.a = a; h.to += d; h.moved += Math.abs(d); h.sum = (h.sum || 0) + d; continue; }
    const d = Math.hypot(m.clientX - h.x, m.clientY - h.y); if (!h.pen && d < 9) continue; h.pen = true; h.far += d; h.x = m.clientX; h.y = m.clientY;
    const p = under(h.x, h.y), from = h.i, n = Math.abs(p.i - from), old = h.high; h.i = p.i; h.high = p.high; h.raw = snap(p.high);
    if (!n) { if (steps[p.i].raw !== h.raw) put(p.i, h.raw, force(h.v), steps[p.i].own); }
    else for (let s = 1; s <= n; s++) put(from + Math.sign(p.i - from) * s, s === n ? h.raw : snap(mix(old, p.high, s / n)), force(h.v));   // a quick hand skips steps; the line does not
  }
  if (h.ring) { if (t > h.t) { h.v = mix(h.v, (h.sum || 0) / Math.max(0.004, t - h.t), 0.5); h.t = t; h.sum = 0; } if (Math.abs(h.to - key) > 0.58) into(Math.round(h.to)); return; }
  if (t - h.t > 0.02) { h.v = mix(h.v, h.far / R / (t - h.t), 0.4); h.far = 0; h.t = t; } if (h.pen) voice(h);
});
const lift = (e) => {
  const h = hands.get(e.pointerId); if (!h) return; hands.delete(e.pointerId); wake(); const t = wall();
  if (h.ring) { if (h.moved < 0.12) goal = Math.round(h.to); else { k = h.to; w = t - h.t > 0.09 || e.type !== "pointerup" ? 0 : clamp(h.v, -11, 11); } return; }
  if (h.pen) { if (!st.playing) { if (Audio.running) start(); else waits(true); } }
  else if (e.type === "pointerup") { if (h.late) { h.late = false; voice(h); } if (h.again) put(h.i, null); }   // a tap on a note takes it away
};
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) field.addEventListener(type, lift);

// ---------- drawing ----------
let awake = 0, drew = 0, hinted = 0, opened = wall(), off = 0, vel = 0, hits = [], owed = true; function wake() { awake = wall() + 4; owed = true; }   // a frame is owed after every wake, however late it comes
function measure() {
  const q = Math.min(2, devicePixelRatio || 1), top = barH + 26, foot = Math.min(...[...document.querySelectorAll(".tray > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => r.top)), left = parseFloat(getComputedStyle(document.querySelector(".tray")).left) || 12;
  W = innerWidth; H = innerHeight; field.width = W * q; field.height = H * q; g.setTransform(q, 0, 0, q, 0, 0);
  const parts = [...document.querySelectorAll(".tray > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width), side = H < 480 && W > H;
  const base = side ? H - 14 : foot - 24; R = Math.max(70, Math.min((W - 52) / 2, (base - top) / 2)); cx = side ? (parts[0].right + Math.min(...parts.slice(1).map((r) => r.left))) / 2 : (W + (W > 720 ? left - 12 : 0)) / 2; cy = (top + base) / 2;
  if (side) R = Math.min(R, ...parts.map((r) => Math.hypot(clamp(cx, r.left, r.right) - cx, clamp(cy, r.top, r.bottom) - cy) - 24));   // on its side the ring takes the whole height, between the buttons
  wake();
}
const pen2 = (c, a = 1, wide = 1) => { g.strokeStyle = g.fillStyle = c; g.globalAlpha = a; g.lineWidth = wide; }, dot = (x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
const onRing = (n) => [cx + Math.sin(n * STEP) * R, cy - Math.cos(n * STEP) * R], X = (p) => cx + xOf(p) * R, Y = (y) => cy + y * R;
const arc = (a, b) => { g.beginPath(); g.arc(cx, cy, R, a * STEP - TAU / 4, b * STEP - TAU / 4); g.stroke(); };
const level = (y) => { const half = Math.sqrt(Math.max(0, EDGE * EDGE - y * y)) * R; g.beginPath(); g.moveTo(cx - half, Y(y)); g.lineTo(cx + half, Y(y)); g.stroke(); return half; };   // right across the inside of the ring
const upright = (x, more = 0) => { g.beginPath(); g.moveTo(x, Y(-HALF - more)); g.lineTo(x, Y(HALF + more)); g.stroke(); };
// The line at p steps: through every note, level where it turns, so it never goes past one.
const slope = (i) => { if (!steps[i - 1] || !steps[i + 1]) return 0; const a = ys[i] - ys[i - 1], b = ys[i + 1] - ys[i]; return a * b > 0 ? (2 * a * b) / (a + b) : 0; };
function yAt(p) { const i = Math.floor(p), f = p - i; if (f < 1e-6 || !steps[i + 1]) return steps[i] && f < 0.7 ? ys[i] : null; if (!steps[i]) return f > 0.7 ? ys[i + 1] : null; const a = f * f * (3 - 2 * f); return ys[i] * (1 - a) + ys[i + 1] * a + slope(i) * f * (1 - f) ** 2 - slope(i + 1) * f * f * (1 - f); }
function runs() { const o = []; let r = null; for (let i = 0; i < N; i++) { if (!steps[i]) { r = null; continue; } if (!r) o.push((r = [])); r.push([X(i), Y(ys[i])]); if (steps[i + 1]) for (let f = 1; f < 8; f++) r.push([X(i + f / 8), Y(yAt(i + f / 8))]); } return o; }
const levels = new Map();   // how much of each note's line is showing
function letter(name, x, y, big = 16) { g.font = `600 ${big}px "Archivo", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; const [a, sign] = name; g.fillText(a, x - (sign ? 4 : 0), y + 1); if (sign) { g.font = `600 ${big - 2}px sans-serif`; g.fillText(sign, x + 7, y - 2); } }   // the typeface has no sharps or flats
function draw() {
  if (!field.isConnected) return; requestAnimationFrame(draw);
  const t = wall(), dt = clamp(t - drew, 0.001, 0.05); drew = t; if (innerWidth !== W || innerHeight !== H) measure();
  if (waiting && Audio.running) start();
  if (document.hidden || (!st.playing && !hands.size && goal === null && !w && !owed && t > awake)) return; owed = false;
  const p = inside(), drawing = pen(); if (drawing) voice(drawing); spin(dt); run();
  // Before a touch, once: the bead goes along the line without a sound, and the ring gives a little.
  let hint = null; if (hinted < 2 && !calm.matches) { const s = (t - opened - 0.5) / 1.8; if (s >= 0 && s < 1) { hinted = 1; hint = ease(s) * (N - 1); k = key + 0.3 * Math.sin(s * Math.PI) ** 2; w = 0; } else if (s >= 1) { hinted = 2; k = key; w = 0; } }
  while (heard.length && heard[0].t <= t) { const h = heard.shift(); hits.push({ ...h, t }); if (!calm.matches) vel += 1.5 * h.vel * (Math.random() < 0.5 ? -1 : 1) / Math.sqrt(R / 180); picker.answer(h.c[0] - ROOT - root(h.key), cy + heightOf(h.c[0]) * R); }
  hits = hits.filter((h) => t - h.t < 1.3); grown += (1 - grown) * Math.min(1, dt * 12);
  steps.forEach((s, i) => { if (s) ys[i] += (heightOf(nearest(s.raw, key)) - ys[i]) * (calm.matches ? 1 : Math.min(1, dt * 20)); });
  if (calm.matches) off = 0; else for (let q = 0; q < 4; q++) { const s = dt / 4; vel += (-off * 900 - vel * 20) * s; off += vel * s; }

  const c = theme(), set = st.scale.scale.map(place), home0 = (n) => set.includes(mod(n, 12)), hue = (n) => (home0(place(n - ROOT)) ? c.fg : c.spot);
  const at = hint ?? (st.playing ? mod(Math.max(0, pos - late() / long()), N) : null), head = at === null ? null : at <= N - 0.5 ? at : at - N;   // where the time is, as it is heard
  g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.lineJoin = "round"; g.lineCap = "butt"; picker.draw();

  // Pitch: a line for every note the key has, the key's own the strongest. When the key turns, the note that changed is the line that moves.
  for (let n = MIDDLE - span() - 1; n <= MIDDLE + span() + 1; n++) {
    const want = has(n, key) && Math.abs(n - MIDDLE) <= span() ? 1 : 0; let a = levels.get(n) ?? want; a = calm.matches ? want : a + (want - a) * Math.min(1, dt * 14); levels.set(n, a); if (a < 0.02) continue;
    const own = mod(n - ROOT - root(key), 12) === 0; pen2(hue(n), a * (own ? 0.6 : drawing ? 0.34 : 0.17), own ? 1.5 : 1); level(heightOf(n));
  }
  // Time: a line for every beat, the bars stronger; and the one that moves is now.
  for (let i = 0; i < N; i += BEAT) { pen2(c.fg, i % BAR ? 0.2 : 0.42); upright(X(i)); }
  if (head !== null) { pen2(c.fg, 0.9, 2); upright(X(clamp(head, -0.5, N - 0.5)), 0.05); }

  g.lineCap = "round"; pen2(c.fg, 0.35, 1.2); arc(0, 12);
  for (let n = 0; n < 12; n++) { pen2(c.fg, 0.6); dot(...onRing(n), 2); }
  // The notes of the scale: neighbours on the ring join up. Each is `cell` wide, and what is not at home is in the spot colour.
  const cell = 0.32 * grown;
  for (const pass of [0, 1]) for (const n of set) {
    const joined = set.includes(mod(n + 1, 12)), a = k + n - cell, z = k + n + (joined ? 0.5 : cell), a0 = set.includes(mod(n - 1, 12)) ? k + n - 0.5 : a;
    if (!pass) { pen2(c.fg, 1, 7); arc(a0, z); continue; }
    pen2(c.spot, 1, 7); for (let m = Math.floor(a0 + 0.5); m <= Math.ceil(z); m++) if (!home0(m)) { const from = Math.max(a0, m - 0.5), to = Math.min(z, m + 0.5); if (to > from + 0.01) arc(from, to); }
  }
  for (const h of hits) h.c.forEach((q, i) => {
    if (i && st.chord < 0.02) return; const n = place(q - ROOT), e = Math.exp(-(t - h.t) * (i ? 5 : 3.4)) * (i ? 0.5 + st.chord : 1), more = mod(n - key, 12) ? 0 : 12; if (e < 0.05) return;
    const [x, y] = onRing(n); pen2(home0(n) ? c.fg : c.spot); dot(x, y, 3.5 + more + (i ? 4 : 10 * (0.6 + 0.6 * h.vel)) * e); if (!more) { pen2(c.bg); dot(x, y, (i ? 1.6 : 4.5) * e); }
  });
  const [hx, hy] = onRing(k), big = ringHand() ? 21 : 17; pen2(c.bg); dot(hx, hy, big + 4); pen2(c.fg); dot(hx, hy, big);
  if (document.activeElement === field && field.matches(":focus-visible")) { pen2(c.fg, 1, 2); g.beginPath(); g.arc(hx, hy, big + 7, 0, TAU); g.stroke(); }
  pen2(c.bg); letter(LETTERS[mod(key, 12)], hx, hy);

  // The melody: one line, and a dot where each note is struck. It quivers where it is played.
  const by = p ? X(p.i) : X(head ?? 0), shake = (x, y) => y + off * R * Math.exp(-(((x - by) / 54) ** 2));
  pen2(c.fg, 1, 2.8); for (const r of runs()) { g.beginPath(); r.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, shake(x, y))); g.stroke(); }
  steps.forEach((s, i) => { if (!s || !s.hit) return; const n = nearest(s.raw, key), h = hits.findLast((z) => z.step === i), e = h ? Math.exp(-(t - h.t) * 6) : 0, y = shake(X(i), Y(ys[i])); pen2(c.bg); dot(X(i), y, 7 + 6 * e); pen2(hue(n)); dot(X(i), y, 4.8 + 6 * e); });
  if (p) {   // under a finger nothing can be seen, so where it is goes right across: its note, its step, and the note's name out at the side
    const n = nearest(p.raw, key), y = heightOf(n); pen2(hue(n), 1, 2); const half = level(y); pen2(hue(n), 0.4, 1.5); upright(X(p.i)); pen2(hue(n)); dot(X(p.i), Y(y), 11);
    const x = cx + (X(p.i) > cx ? -1 : 1) * (half - 8); pen2(c.bg); dot(x, Y(y), 18); pen2(hue(n)); dot(x, Y(y), 15); pen2(c.bg); letter(called(n, key), x, Y(y), 15);
  } else if (head !== null) { const y = yAt(clamp(head, 0, N - 1)); if (y !== null && head > -0.3 && head < N - 0.7) { pen2(c.fg); dot(X(head), shake(X(head), Y(y)), 7); } }
  g.globalAlpha = 1; if ($("sheet").open) sculpt(t); if (ms) ms.frame(performance.now() - t * 1000);
}
window.outline = () => ({ lines: [...runs().filter((r) => r.length > 1).map((r) => r.flat()), Array.from({ length: 97 }, (_, i) => [cx + Math.sin((i / 96) * TAU) * R, cy - Math.cos((i / 96) * TAU) * R]).flat()], dots: [[...onRing(k), 17]] });

// ---------- fifths.html?ms: how long it takes, as on pads ----------
const ms = new URLSearchParams(location.search).has("ms") && (() => {
  const box = Object.assign(document.createElement("p"), { id: "ms", className: "rk-figure" }), list = [], frames = []; document.body.append(box); const mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : 0);
  setInterval(() => { const rk = Audio.rk, a = rk && rk.context, n = (x) => (x * 1000 || 0).toFixed(1); box.textContent = `touch ${mid(list).toFixed(1)} (worst ${Math.max(0, ...list).toFixed(1)})  engine ${n(rk && rk.latency)}  phone ${n(a && (a.outputLatency || a.baseLatency))}\nframe ${mid(frames).toFixed(1)} (worst ${Math.max(0, ...frames).toFixed(1)})  ${rk ? rk.quality || "" : ""} ${a ? a.sampleRate + " " + a.state : ""}`; }, 500);
  return { push(x) { list.push(x); if (list.length > 40) list.shift(); }, frame(x) { frames.push(x); if (frames.length > 120) frames.shift(); } };
})();

// ---------- shaping the sound ----------
// The sound as one line: struck, ringing, then what the room gives back. Three beads pull it, each two ways.
const knobs = [...document.querySelectorAll(".knob")], shapeBox = $("shape"), drawn = $("drawn"), g3 = drawn.getContext("2d");
const ZONES = [[0.05, 0.23], [0.34, 0.6], [0.68, 0.84]], WORDS = { soft: ["hard", "soft"], tone: ["dark", "bright"], length: ["short", "long"], wobble: ["steady", "worn"], echo: ["no echo", "echo"], space: ["close", "far"] };
const FOOT = 0.86, HEAD = 0.14, yOf = (v) => mix(FOOT, HEAD, v);
const word = (id) => { const v = st.shape[id]; return v < 0.34 ? WORDS[id][0] : v > 0.66 ? WORDS[id][1] : `between ${WORDS[id][0]} and ${WORDS[id][1]}`; };
let tried = 0, unsent = false;
// Something changed: the engine is told with the next frame, and with nothing playing one note shows what it did.
function send() { unsent = false; const rk = sound(); if (rk) S.shape(rk, st.voice, st.shape); }
function shaped(quiet) {
  if (quiet) send(); else if (!unsent) { unsent = true; requestAnimationFrame(send); }
  for (const id of ["tone", "length"]) { const el = $(id); el.value = st.shape[id] * 100; el.style.setProperty("--at", el.value + "%"); }
  knobs.forEach((b, i) => { const { x, y } = b.dataset; b.style.left = mix(...ZONES[i], st.shape[x]) * 100 + "%"; b.style.top = yOf(st.shape[y]) * 100 + "%"; b.setAttribute("aria-label", `${["strike", "ring", "room"][i]}: ${word(x)}, ${word(y)}`); });
  if (!quiet) { hinted = 2; wake(); if (!st.playing && wall() - tried > 0.28) { tried = wall(); strike(nearest(ROOT + root(key), key), 0.65, 0); } }
}
knobs.forEach((b, i) => {
  const move = (dx, dy) => { const { x, y } = b.dataset; st.shape[x] = clamp(dx, 0, 1); st.shape[y] = clamp(dy, 0, 1); shaped(); };
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} b.held = e.pointerId; });
  b.addEventListener("pointermove", (e) => { if (b.held !== e.pointerId) return; const r = shapeBox.getBoundingClientRect(), [lo, hi] = ZONES[i]; move(((e.clientX - r.left) / r.width - lo) / (hi - lo), ((e.clientY - r.top) / r.height - FOOT) / (HEAD - FOOT)); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(type, () => { b.held = null; });
  b.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); move(st.shape[b.dataset.x] + d[0] * 0.05, st.shape[b.dataset.y] + d[1] * 0.05); say(b.getAttribute("aria-label")); });
});
function sculpt(t) {
  const w3 = drawn.clientWidth, h3 = drawn.clientHeight, q = Math.min(2, devicePixelRatio || 1), c = theme(), s = st.shape; if (!w3) return;
  if (drawn.width !== Math.round(w3 * q) || drawn.height !== Math.round(h3 * q)) { drawn.width = Math.round(w3 * q); drawn.height = Math.round(h3 * q); } g3.setTransform(q, 0, 0, q, 0, 0); g3.clearRect(0, 0, w3, h3);
  const P = knobs.map((b, i) => [mix(...ZONES[i], s[b.dataset.x]) * w3, yOf(s[b.dataset.y]) * h3]), foot = FOOT * h3, h = hits[hits.length - 1], lit = h ? Math.exp(-(t - h.t) * 4) : 0, start = 0.015 * w3;
  g3.lineCap = g3.lineJoin = "round"; g3.strokeStyle = c.line; g3.lineWidth = 1; g3.beginPath(); g3.moveTo(start, foot); g3.lineTo(w3 * 0.985, foot); g3.stroke();
  g3.strokeStyle = c.fg; g3.lineWidth = 2.4 + 1.6 * lit; g3.beginPath(); g3.moveTo(start, foot);
  const bow = s.soft; g3.bezierCurveTo(mix(start, P[0][0], 0.1 + 0.5 * bow), foot - (1 - bow) * (foot - P[0][1]) * 0.5, mix(P[0][0], start, 0.6 * bow), P[0][1], ...P[0]);   // a hard strike goes straight up, a soft one swells
  // It dies away to the second bead, wavering as much as the tape does.
  const n = 90, [ax, ay] = P[0], [bx, by] = P[1]; for (let i = 1; i <= n; i++) { const u = i / n, fall = (Math.exp(-3.2 * u) - Math.exp(-3.2)) / (1 - Math.exp(-3.2)); g3.lineTo(mix(ax, bx, u), by + (ay - by) * fall + Math.sin(u * 26 + (calm.matches ? 0 : t * 5)) * 7 * s.wobble * Math.sin(u * Math.PI)); }
  // The room: the first thing it gives back is as high as the third bead, and there are as many more as there is echo.
  const [rx, ry] = P[2], humps = 1 + Math.round(s.echo * 3), wide = (w3 * 0.985 - bx) / (humps + 0.6);
  g3.bezierCurveTo(mix(bx, rx, 0.45), by, mix(bx, rx, 0.55), ry, rx, ry);
  let x = rx, y = ry; const left = Math.max(12, w3 * 0.985 - rx); for (let i = 1; i <= humps; i++) { const x2 = rx + (left * i) / humps, dip = foot - (foot - y) * 0.35, y2 = i === humps ? foot : foot - (foot - ry) * 0.62 ** i, m = (x + x2) / 2; if (i < humps) { g3.quadraticCurveTo(mix(x, m, 0.5), dip, m, dip); g3.quadraticCurveTo(mix(m, x2, 0.5), y2, x2, y2); } else g3.quadraticCurveTo(mix(x, x2, 0.35), foot, x2, foot); x = x2; y = y2; }
  g3.stroke(); P.forEach(([px, py], i) => { g3.fillStyle = c.bg; g3.beginPath(); g3.arc(px, py, 14, 0, TAU); g3.fill(); g3.fillStyle = c.fg; g3.beginPath(); g3.arc(px, py, knobs[i].held != null ? 12 : 9.5, 0, TAU); g3.fill(); });
}

// ---------- controls ----------
function showPlay() { const s = $("play").querySelector("rk-symbol"), is = st.playing ? "pause" : "play"; s.setAttribute("name", is); s.setAttribute("label", is); }
function doors(el, names, get, set) {   // one of a few words. Arrow keys move between them, as radio buttons do
  const paint = () => [...el.children].forEach((b, i) => { const on = i === get(); b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; });
  names.forEach((name, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.textContent = name; b.addEventListener("click", () => { set(i); paint(); }); el.appendChild(b); });
  el.addEventListener("keydown", (e) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); set((get() + by + names.length) % names.length); paint(); el.children[get()].focus(); });
  paint();
}
const slide = (id, get, set) => { const el = $(id), paint = () => el.style.setProperty("--at", el.value + "%"); el.value = get() * 100; paint(); el.addEventListener("input", () => { set(el.value / 100); paint(); }); };
slide("tone", () => st.shape.tone, (v) => { st.shape.tone = v; shaped(); }); slide("length", () => st.shape.length, (v) => { st.shape.length = v; shaped(); });
slide("speed", () => st.speed, (v) => { st.speed = v; wake(); }); slide("chord", () => st.chord, (v) => { st.chord = v; if (!st.playing) shaped(); });
doors($("voices"), S.VOICES, () => S.VOICES.indexOf(st.voice), (i) => { st.voice = S.VOICES[i]; tried = 0; send(); shaped(); say(st.voice); });
doors($("reach"), ["1", "2", "3"], () => st.reach - 1, (i) => { st.reach = i + 1; levels.clear(); for (const s of steps) if (s) { while (s.raw > MIDDLE + span()) s.raw -= 12; while (s.raw < MIDDLE - span()) s.raw += 12; } wake(); });   // what no longer fits comes in by an octave
$("new").addEventListener("click", () => another()); $("clear").addEventListener("click", () => { steps.fill(null); wake(); say("The melody is cleared."); });
doors($("drift"), DRIFTS.map((d) => d[0]), () => st.drift, (i) => { st.drift = i; rounds = 0; });
$("bass").addEventListener("change", (e) => { st.bass = e.target.checked; if (st.bass) bass(); });
const picker = ScalePicker.mount({ button: $("who"), start: st.scale.name, choose: (s) => {
  touched = true; hinted = 2; st.scale = Scales.named(s.name); grown = 0; wake(); say(`${SPOKEN[mod(key, 12)]} ${s.name}`);
  if (st.playing) { if (last) strike(last.raw, last.vel * 0.8, last.x); return; }
  // Still, you hear it climb once.
  clearTimeout(climbing); let n = 0; const up = () => { const p = ROOT + root(key) - (root(key) > 6 ? 12 : 0) + (n < s.scale.length ? [...s.scale].sort((a, b) => a - b)[n] : 12); const chord = st.chord; st.chord = 0; strike(p, 0.55, (n / s.scale.length - 0.5) * 0.8); st.chord = chord; wake(); if (++n <= s.scale.length && !st.playing) climbing = setTimeout(up, 130); }; up();
} });
let climbing = 0;
const sheet = $("sheet"); let byKey = false;
$("play").addEventListener("click", () => { touched = true; hinted = 2; st.playing ? stop() : start(); });
$("open").addEventListener("click", (e) => { byKey = e.detail === 0; sheet.showModal(); wake(); sculpt(wall()); }); $("shut").addEventListener("click", () => sheet.close());
sheet.addEventListener("close", () => { if (byKey) $("open").focus({ preventScroll: true }); else setTimeout(() => $("open").blur()); });   // after a tap, space goes back to being play and stop
sheet.addEventListener("click", (e) => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) sheet.close(); } });
function another() { touched = true; hinted = 2; write((tune + 1 + Math.floor(Math.random() * (TUNES.length - 1))) % TUNES.length); if (!st.playing) start(); wake(); say("A new melody."); }
window.addEventListener("keydown", (e) => {
  if (sheet.open || picker.open || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest(".bar, .menu, input"))) return;
  const turn = { ArrowRight: 1, ArrowLeft: -1 }[e.key], other = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === " " && !(e.target.closest && e.target.closest("button:focus-visible, a"))) { e.preventDefault(); if (!e.repeat) $("play").click(); }
  else if (turn) { e.preventDefault(); touched = true; hinted = 2; turnTo(key + turn); }
  else if (other) { e.preventDefault(); picker.turn(other); }
  else if (e.key === "n" && !e.repeat) another();
});
// The page has been left: everything stops where it is.
document.addEventListener("visibilitychange", () => { wake(); if (!document.hidden) return; for (const id of [...hands.keys()]) lift({ pointerId: id, type: "pointercancel" }); st.playing = false; waits(false); w = 0; clearTimeout(climbing); if (Audio.rk) Audio.rk.cancelNotes(); showPlay(); });
document.addEventListener("rk-field", wake);

chrome(); write(0); measure(); shaped(true); requestAnimationFrame(draw);
if (!Audio.rk) addEventListener("DOMContentLoaded", sound);
document.fonts.ready.then(measure); if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector(".tray"));
setTimeout(() => { if (!touched) { hinted = 0; opened = wall(); wake(); } }, 9000);
if (/[?&]test\b/.test(location.search)) window.fifths = { st, get k() { return k; }, get key() { return key; }, get steps() { return steps; }, get pos() { return pos; }, get last() { return last; }, get waiting() { return waiting; }, geo: () => ({ cx, cy, R }), at: (i, p) => [X(i), Y(heightOf(p))], line: () => steps.map((s) => (s ? (s.hit ? "" : ".") + called(nearest(s.raw, key), key) : "-")).join(" "), chordOn, place, has, called };
})();
