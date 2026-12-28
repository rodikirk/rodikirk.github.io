// fifths: a melody drawn inside a ring. The ring is the circle of fifths: turn it and the melody moves to another key.
//
// The idea is fifths by dessertplanet, a script for monome crow: a melody is pulled to the notes of a key, two more notes are
// built on each, and the key moves by fifths. None of its code is here.
//
// Hands: draw inside the ring and it goes round as you drew it. High is high, and a quick hand is loud and bright. Turn the
// ring, throw it, or tap a place on it. One hand can draw while the other turns.
// The ring: its thick part is the notes of the scale, each where it stands on the circle of fifths, so every scale has a ring of
// its own. The bead with a letter is the key. What was not in the key you started in is in the spot colour.
// Keys: space plays and stops, left and right turn the ring, up and down change the scale, n draws a new melody.
(() => {
const $ = (id) => document.getElementById(id), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mod = (a, n) => ((a % n) + n) % n, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), TAU = Math.PI * 2, STEP = TAU / 12, S = FifthsSound;
const wall = () => performance.now() / 1000, ease = (t) => t * t * (3 - 2 * t);
const st = { scale: Scales.named("major"), voice: "kalimba", shape: { ...S.OPENING }, speed: 0.5, chord: 0.4, reach: 2, bass: true, drift: 0, playing: false };
const say = (text) => { $("told").textContent = text; };

// ---------- the music ----------
const ROOT = 62, MIDDLE = 66;   // D4; and the note at the middle of the ring
const LETTERS = ["D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F", "C", "G"], SPOKEN = ["D", "A", "E", "B", "F sharp", "D flat", "A flat", "E flat", "B flat", "F", "C", "G"];   // by fifths, from D
const place = (n) => mod(n * 7, 12);                       // where a note stands on the circle, from the root: a fifth is one step
const root = (key) => mod(7 * key, 12);                    // the key's own note, in semitones above D
const has = (p, key) => st.scale.scale.includes(mod(p - ROOT - root(key), 12));
const nearest = (p, key) => { for (let d = 0; d < 7; d++) { if (has(p - d, key)) return p - d; if (has(p + d, key)) return p + d; } return p; };
const above = (p, key) => { for (let n = 0; n < 2;) if (has(++p, key)) n++; return p; };   // the next note but one, up the scale
const chordOn = (p, key) => { const a = nearest(p, key), b = above(a, key); return [a, b, above(b, key)]; };
const pitchAt = (y) => MIDDLE - (y / 0.72) * 6 * st.reach, heightOf = (p) => (MIDDLE - p) / (6 * st.reach) * 0.72;   // y: -0.72 at the top of the ring's inside, 0.72 at the foot
const low = (key) => { let p = ROOT - 24 + root(key); while (p > 43) p -= 12; return p; };

// ---------- the sound ----------
let ready = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!ready) { ready = true; S.load(rk); S.room(rk); S.shape(rk, st.voice, st.shape); }
  return rk;
}
let recent = [];   // when the last notes were struck
// How long a key is held. The thicker the notes come the shorter: the voice has twelve to give, and the engine's list of notes to end is not endless.
function held() { const t = wall(); recent = recent.filter((x) => t - x < 1); recent.push(t); return Math.min(S.seconds(st.shape.length), 12 / recent.length); }
let last = null, heard = [];   // the note that is sounding; what to show when it is heard
// One note of the melody, and the two above it, a touch later and off to the sides.
function strike(raw, vel, x, when) {
  const key = Math.round(k), c = chordOn(raw, key), rk = sound(), from = rk && Audio.running ? Math.max(when ?? 0, rk.now()) : undefined, long = held();
  last = { raw, c, vel, x };
  if (rk) c.forEach((pitch, i) => { if (i && st.chord < 0.02) return; rk.note({ strip: S.STRIP, instrument: S.id(st.voice), pitch, velocity: clamp(vel * (i ? 0.25 + 0.75 * st.chord : 1), 0.05, 1), bright: clamp(0.25 + 0.6 * vel, 0, 1), duration: long, pan: clamp(x * 0.9 + [0, -0.32, 0.32][i], -0.9, 0.9), when: from === undefined ? undefined : from + i * 0.016 }); });
  heard.push({ t: from === undefined ? wall() : wall() + from - rk.now() + (rk.outputLatency || 0), c, vel, key });
}
function bass(vel = 0.6) { const rk = sound(); if (!rk || !st.bass) return; rk.note({ strip: S.LOW, instrument: S.BASS, pitch: low(Math.round(k)), velocity: vel, bright: 0.25, duration: 2.4 }); }

// ---------- the melody ----------
// A line is points { x, y, t, s }: a place in the ring (its radius is 1), when the hand was there, and how far along the line that is.
let line = [], notes = [], length = 1, gone = null;
function smooth(o) { for (let n = 0; n < 2; n++) o = o.map((p, i) => (i && i < o.length - 1 ? { x: (o[i - 1].x + 2 * p.x + o[i + 1].x) / 4, y: (o[i - 1].y + 2 * p.y + o[i + 1].y) / 4, t: p.t } : p)); let s = 0; o.forEach((p, i) => { if (i) s += Math.hypot(p.x - o[i - 1].x, p.y - o[i - 1].y); p.s = s; }); return o; }
function at(t) {
  let a = 0, b = line.length - 1; if (t >= line[b].t) return { ...line[b], v: 0 };
  while (b - a > 1) { const m = (a + b) >> 1; if (line[m].t <= t) a = m; else b = m; }
  const p = line[a], q = line[b], f = clamp((t - p.t) / Math.max(0.001, q.t - p.t), 0, 1); return { x: mix(p.x, q.x, f), y: mix(p.y, q.y, f), s: mix(p.s, q.s, f), v: (q.s - p.s) / Math.max(0.008, q.t - p.t) };
}
const GAP = 0.075;   // no two notes closer than this, however quick the hand
const force = (v) => clamp(0.42 + 0.24 * v, 0.42, 0.95);
// The line crosses from one semitone to the next: those are the moments a note may be struck. Whether one is depends on the key, when it comes.
function cut() {
  const end = line[line.length - 1], shut = Math.hypot(end.x - line[0].x, end.y - line[0].y) < 0.12; length = Math.max(0.5, end.t) + (shut ? 0.02 : 0.35);
  notes = []; let was = null, since = -1;
  for (let t = 0; t <= end.t; t += 0.01) { const p = at(t), high = pitchAt(p.y); if (was === null || (Math.abs(high - was) > 0.6 && t - since >= GAP)) { was = Math.round(high); since = t; notes.push({ t, raw: was, x: p.x, vel: force(p.v) }); } }
}
const SHAPES = [   // what it opens with, and what n draws
  [5.2, (u) => [mix(-0.56, 0.56, u) + 0.07 * Math.sin(u * 9), -0.34 * Math.sin(u * 7.2 + 0.4) * (1 - 0.35 * u) + 0.1 * Math.sin(u * 15)]],
  [4.6, (u) => [0.52 * Math.sin(u * TAU), -0.42 * Math.sin(u * TAU * 2 + 0.5)]],
  [3.8, (u) => [-0.52 + 1.04 * u, 0.42 - 0.8 * u + 0.17 * Math.sin(u * 19)]],
  [5.6, (u) => { const r = 0.62 - 0.5 * u; return [r * Math.cos(u * TAU * 2.4 + 2.6), r * Math.sin(u * TAU * 2.4 + 2.6)]; }],
  [4.2, (u) => [-0.5 + u, 0.3 * Math.cos(u * TAU * 2.5) * (0.4 + 0.9 * u)]],
];
let shapeNow = 0;
function draft(i) { shapeNow = i; const [time, f] = SHAPES[i], o = []; for (let n = 0; n <= 170; n++) { const [x, y] = f(n / 170); o.push({ x, y, t: (n / 170) * time }); } return o; }
function set(o, keep) { if (!keep && line.length) gone = { line, t: wall() }; line = smooth(o.map((p) => ({ ...p }))); cut(); }

// ---------- the clock ----------
// `pos` is how far through the line it has got, in seconds of the hand that drew it. Notes go to the engine a little early, with their time on them.
let speed = 0, pos = 0, next = 0, turnAt = 0, rounds = 0, passed = null; const AHEAD = 0.05;   // next: the note to come. turnAt: where this time round began
const pace = () => 2 ** ((st.speed - 0.5) * 3);
function start() { waiting = false; sound(); st.playing = true; if (speed < 0.3) speed = 0.3; if (!pos) bass(); showPlay(); wake(); }
function stop() { st.playing = false; showPlay(); wake(); }   // it runs down, and stays where it stopped
function rewind() { pos = 0; next = 0; turnAt = 0; passed = null; last = null; if (Audio.rk) Audio.rk.cancelNotes(S.STRIP); }
function run(dt) {
  speed += ((st.playing ? 1 : 0) - speed) * (1 - Math.exp(-dt / (st.playing ? 0.12 : 0.28))); if (!st.playing && speed < 0.04) speed = 0; if (!speed) return;
  const rate = speed * pace(), rk = Audio.rk; pos += dt * rate;
  while (notes.length && turnAt + notes[next].t < pos + AHEAD * rate) {
    const n = notes[next], raw = n.raw, note = nearest(raw, Math.round(k));
    if (note !== passed) { passed = note; strike(raw, n.vel * (0.5 + 0.5 * speed), n.x, rk && Audio.running ? rk.now() + Math.max(0, (turnAt + n.t - pos) / rate) : undefined); }
    else if (last) last.raw = raw;
    if (++next === notes.length) { next = 0; turnAt += length; passed = null; round(); }
  }
}
// Once round. The ring can turn itself: a step one way or the other, never far from home, as a slow voltage would move it.
const DRIFTS = [["never", 0], ["slowly", 4], ["often", 1]];   // every so many times round
function round() {
  rounds++; const every = DRIFTS[st.drift][1]; if (!every || rounds % every || ringHand()) return;
  setTimeout(() => { if (!st.playing || ringHand()) return; const far = Math.round(k) - home(); goal = Math.round(k) + (Math.random() < 0.5 + far * 0.13 ? -1 : 1) * (Math.random() < 0.2 ? 2 : 1); wake(); }, Math.max(0, (length - notes[notes.length - 1].t) / pace() * 900));
}
const home = () => 12 * Math.round(k / 12);

// ---------- the ring ----------
// `k` is how far it has been turned, in fifths. It is never wrapped. It clicks from key to key, and rolls on if it is thrown.
let k = 0, w = 0, key = 0, goal = null, grown = 1;
function spin(dt) {
  const h = ringHand(), was = k;
  if (h) { k += (h.to - k) * Math.min(1, dt * 24); w = (k - was) / dt; }
  else if (goal !== null) { k += clamp((goal - k) * Math.min(1, dt * 10), -dt * 12, dt * 12); w = 0; if (Math.abs(goal - k) < 0.004) { k = goal; goal = null; } }
  else if (w || Math.abs(k - Math.round(k)) > 1e-4) { for (let q = 0; q < 4; q++) { const s = dt / 4, slow = Math.abs(w) < 3.2 ? 4 : 0.75; w += (-20 * Math.sin(TAU * k) - w * slow) * s; k += w * s; } if (Math.abs(w) < 0.01 && Math.abs(k - Math.round(k)) < 0.002) { k = Math.round(k); w = 0; } }
  const now = Math.round(k); if (now === key) return; key = now;
  // Into another key: what is sounding answers at once. With nothing playing, the key's own chord says where you are.
  bass(0.62); tell();
  if (st.playing || pen()) { if (last && nearest(last.raw, key) !== last.c[0] || last && chordOn(last.raw, key).join() !== last.c.join()) { strike(last.raw, last.vel * 0.8, last.x); passed = last.c[0]; } }
  else if (hinted > 1) strike(nearest(ROOT + root(key), key), 0.45, 0);
}
let telling = 0; function tell() { clearTimeout(telling); telling = setTimeout(() => say(`${SPOKEN[mod(key, 12)]} ${st.scale.name}`), 350); }

// ---------- hands ----------
const field = $("field"), g = field.getContext("2d"), hands = new Map(), TURNABLE = 0.85, EDGE = 0.76;
const ringHand = () => { for (const h of hands.values()) if (h.ring) return h; return null; }, pen = () => { for (const h of hands.values()) if (h.pen) return h; return null; };
let W = 0, H = 0, cx = 0, cy = 0, R = 100, touched = false, waiting = false;   // waiting: a melody has been drawn and the sound is not on yet. An iPhone starts sound from a tap, never from a drag, so the next tap sets it off
const spot = (x, y) => { let a = (x - cx) / R, b = (y - cy) / R; const r = Math.hypot(a, b); if (r > EDGE) { a *= EDGE / r; b *= EDGE / r; } return { x: a, y: b }; };
const angle = (x, y) => Math.atan2(x - cx, cy - y) / STEP;
const ink = (h, p, v) => { h.raw = Math.round(pitchAt(p.y)); h.struck = wall(); strike(h.raw, force(v), p.x); };
field.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button) return; if (picker.open) return;   // a tap beside the pop-up only closes it
  touched = true; hinted = 2; wake(); try { field.setPointerCapture(e.pointerId); } catch (x) {}
  const x = e.clientX, y = e.clientY, t = wall();
  if (Math.hypot(x - cx, y - cy) > R * TURNABLE) { if (ringHand()) return; const a = angle(x, y); hands.set(e.pointerId, { ring: true, a, a0: a, to: k, moved: 0, v: 0, t }); goal = null; return; }
  if ([...hands.values()].some((h) => !h.ring)) return;
  const p = spot(x, y), h = { t, rec: [{ ...p, t: 0 }], far: 0, late: !Audio.running }; hands.set(e.pointerId, h);
  if (!h.late) ink(h, p, 0.6);   // an iPhone's very first touch can only sound as it lifts
});
field.addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId); if (!h) return; wake();
  for (const m of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
    if (h.ring) { const a = angle(m.clientX, m.clientY), d = mod(a - h.a + 6, 12) - 6; h.a = a; h.to += d; h.moved += Math.abs(d); h.sum = (h.sum || 0) + d; continue; }
    const p = spot(m.clientX, m.clientY), l = h.rec[h.rec.length - 1], d = Math.hypot(p.x - l.x, p.y - l.y); if (d * R < 3) continue;
    h.far += d; h.rec.push({ ...p, t: Math.max(l.t + 0.001, wall() - h.t - (e.timeStamp - m.timeStamp) / 1000), });
  }
  const t = wall();
  if (h.ring) { if (t > h.t) { h.v = mix(h.v, (h.sum || 0) / Math.max(0.004, t - h.t), 0.5); h.t = t; h.sum = 0; } return; }
  if (!h.pen) { if (h.far * R < 12) return; h.pen = true; gone = { line, t }; st.playing = false; speed = 0; rewind(); showPlay(); }   // now it is a new melody, and the old one fades
  line = smooth(h.rec.map((q) => ({ ...q })));
  const n = h.rec.length, p = h.rec[n - 1], b = h.rec[Math.max(0, n - 5)], high = pitchAt(p.y);
  if (!h.late && Math.abs(high - (h.raw ?? 0)) > 0.6 && t - (h.struck || 0) > GAP) { const raw = Math.round(high); if (last && nearest(raw, key) === last.c[0]) h.raw = raw; else ink(h, p, Math.hypot(p.x - b.x, p.y - b.y) / Math.max(0.02, p.t - b.t)); }
});
const lift = (e) => {
  const h = hands.get(e.pointerId); if (!h) return; hands.delete(e.pointerId); wake(); const t = wall();
  if (h.ring) { if (h.moved < 0.12) goal = Math.round(k + mod(h.a0 - k + 6, 12) - 6); else w = t - h.t > 0.09 || e.type !== "pointerup" ? 0 : clamp(h.v, -11, 11); return; }   // a tap brings the key there, the short way round
  if (h.pen) { h.rec[h.rec.length - 1].t = Math.max(h.rec[h.rec.length - 1].t, Math.min(t - h.t, h.rec[h.rec.length - 1].t + 1)); set(h.rec, true); rewind(); if (Audio.running) start(); else waiting = true; }
  else if (h.late && e.type === "pointerup") ink(h, h.rec[0], 0.6);
};
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) field.addEventListener(type, lift);

// ---------- drawing ----------
let awake = 0, drew = 0, hinted = 0, opened = wall(), off = 0, vel = 0, hits = [], owed = true; function wake() { awake = wall() + 4; owed = true; }   // a frame is owed after every wake, however late it comes
function measure() {
  const q = Math.min(2, devicePixelRatio || 1), top = barH + 26, foot = Math.min(...[...document.querySelectorAll(".tray > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => r.top)), left = parseFloat(getComputedStyle(document.querySelector(".tray")).left) || 12;
  W = innerWidth; H = innerHeight; field.width = W * q; field.height = H * q; g.setTransform(q, 0, 0, q, 0, 0);
  const parts = [...document.querySelectorAll(".tray > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width), side = H < 480 && W > H;
  const base = side ? H - 14 : foot - 24; R = Math.max(70, Math.min((W - 44) / 2, (base - top) / 2)); cx = side ? (parts[0].right + Math.min(...parts.slice(1).map((r) => r.left))) / 2 : (W + (W > 720 ? left - 12 : 0)) / 2; cy = (top + base) / 2;
  if (side) R = Math.min(R, ...parts.map((r) => Math.hypot(clamp(cx, r.left, r.right) - cx, clamp(cy, r.top, r.bottom) - cy) - 24));   // on its side the ring takes the whole height, between the buttons
  wake();
}
const pen2 = (c, a = 1, wide = 1) => { g.strokeStyle = g.fillStyle = c; g.globalAlpha = a; g.lineWidth = wide; }, dot = (x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
const onRing = (n) => [cx + Math.sin(n * STEP) * R, cy - Math.cos(n * STEP) * R];
const arc = (a, b) => { g.beginPath(); g.arc(cx, cy, R, a * STEP - TAU / 4, b * STEP - TAU / 4); g.stroke(); };
function trace(o, bent, s) {
  const p = o.map((q) => { const d = ((q.s - s) * R) / 54; return [cx + q.x * R, cy + (q.y + (bent ? off * Math.exp(-d * d) : 0)) * R]; });
  g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(...p[p.length - 1]); g.stroke();
}
function draw() {
  if (!field.isConnected) return; requestAnimationFrame(draw);
  const t = wall(), dt = clamp(t - drew, 0.001, 0.05); drew = t; if (innerWidth !== W || innerHeight !== H) measure();
  if (waiting && Audio.running) { waiting = false; start(); }
  if (document.hidden || (!st.playing && !speed && !hands.size && goal === null && !w && !owed && t > awake)) return; owed = false;
  spin(dt); if (!pen()) run(dt);
  // Before a touch, once: the bead goes along the line without a sound, and the ring gives a little.
  let hint = null; if (hinted < 2 && !calm.matches) { const s = (t - opened - 0.5) / 1.5; if (s >= 0 && s < 1) { hinted = 1; hint = ease(s) * line[line.length - 1].t; k = 0.3 * Math.sin(s * Math.PI) ** 2; w = 0; } else if (s >= 1) { hinted = 2; k = w = 0; } }
  while (heard.length && heard[0].t <= t) { const h = heard.shift(), r = root(h.key); hits.push({ ...h, t }); if (!calm.matches) vel += 2.2 * h.vel * (Math.random() < 0.5 ? -1 : 1) / Math.sqrt(R / 180); picker.answer(h.c[0] - ROOT - r, cy + heightOf(h.c[0]) * R); }
  hits = hits.filter((h) => t - h.t < 1.3); if (gone && t - gone.t > 0.45) gone = null; grown += (1 - grown) * Math.min(1, dt * 12);

  const c = theme(), p = pen(), end = line[line.length - 1], on = mod(pos, length), rest = !p && hint === null && on > end.t, b = p ? { ...end } : at(hint ?? Math.min(on, end.t));
  // The line is drawn to the note that is sounding: it bends to meet it, and quivers as it lands.
  const want = !p && speed && last && !rest ? clamp(heightOf(last.c[0]) - b.y, -0.2, 0.2) * speed : 0;
  if (calm.matches) off = want; else for (let q = 0; q < 4; q++) { const s = dt / 4; vel += ((want - off) * 900 - vel * 20) * s; off += vel * s; }
  g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.lineJoin = "round"; picker.draw();

  g.lineCap = "round"; pen2(c.fg, 0.35, 1.2); arc(0, 12);
  for (let n = 0; n < 12; n++) { pen2(c.fg, 0.6); dot(...onRing(n), 2); }
  // The notes of the scale: neighbours on the ring join up. Each is `cell` wide, and what is not at home is in the spot colour.
  const set = st.scale.scale.map(place), cell = 0.32 * grown, home0 = (n) => set.includes(mod(n, 12)); g.lineCap = "round";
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
  pen2(c.bg); g.font = '600 16px "Archivo", sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; const [name, sign] = LETTERS[mod(key, 12)];
  g.fillText(name, hx - (sign ? 4 : 0), hy + 1); if (sign) { g.font = "600 14px sans-serif"; g.fillText(sign, hx + 7, hy - 2); }   // the typeface has no sharps or flats

  if (gone) { pen2(c.fg, 0.5 * (1 - (t - gone.t) / 0.45), 2.6); trace(gone.line, false, 0); }
  if (line.length > 1) { pen2(c.fg, 1, 2.8); trace(line, true, b.s); }
  if (!rest || !speed) { const h = hits[hits.length - 1], e = h ? Math.exp(-(t - h.t) * 5) : 0, away = last && (speed || p) && !home0(place(last.c[0] - ROOT)); pen2(away ? c.spot : c.fg); dot(cx + b.x * R, cy + (b.y + off) * R, 8 + 5 * e); }
  g.globalAlpha = 1; if ($("sheet").open) sculpt(t);
}
window.outline = () => ({ lines: [line.flatMap((q) => [cx + q.x * R, cy + q.y * R]), Array.from({ length: 97 }, (_, i) => [cx + Math.sin((i / 96) * TAU) * R, cy - Math.cos((i / 96) * TAU) * R]).flat()], dots: [[...onRing(k), 17]] });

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
doors($("reach"), ["1", "2", "3"], () => st.reach - 1, (i) => { st.reach = i + 1; const was = next; cut(); next = Math.max(0, notes.findIndex((n) => turnAt + n.t > pos)); if (!notes[next] || next < 0) next = Math.min(was, notes.length - 1); wake(); });
doors($("drift"), DRIFTS.map((d) => d[0]), () => st.drift, (i) => { st.drift = i; rounds = 0; });
$("bass").addEventListener("change", (e) => { st.bass = e.target.checked; if (st.bass) bass(); });
const picker = ScalePicker.mount({ button: $("who"), start: st.scale.name, choose: (s) => {
  touched = true; hinted = 2; st.scale = Scales.named(s.name); grown = 0; passed = null; wake(); say(`${SPOKEN[mod(key, 12)]} ${s.name}`);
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
function another() { hinted = 2; set(draft((shapeNow + 1 + Math.floor(Math.random() * (SHAPES.length - 1))) % SHAPES.length)); rewind(); start(); say("A new melody."); }
window.addEventListener("keydown", (e) => {
  if (sheet.open || picker.open || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest(".bar, .menu, input"))) return;
  const turn = { ArrowRight: 1, ArrowLeft: -1 }[e.key], other = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === " " && !(e.target.closest && e.target.closest("button:focus-visible, a"))) { e.preventDefault(); if (!e.repeat) $("play").click(); }
  else if (turn) { e.preventDefault(); touched = true; hinted = 2; goal = Math.round(goal ?? k) + turn; wake(); }
  else if (other) { e.preventDefault(); picker.turn(other); }
  else if (e.key === "n" && !e.repeat) another();
});
// The page has been left: everything stops where it is.
document.addEventListener("visibilitychange", () => { wake(); if (!document.hidden) return; for (const id of [...hands.keys()]) lift({ pointerId: id, type: "pointercancel" }); st.playing = waiting = false; speed = 0; w = 0; clearTimeout(climbing); if (Audio.rk) Audio.rk.cancelNotes(); showPlay(); });
document.addEventListener("rk-field", wake);

chrome(); set(draft(0)); measure(); shaped(true); requestAnimationFrame(draw);
if (!Audio.rk) addEventListener("DOMContentLoaded", sound);
document.fonts.ready.then(measure); if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector(".tray"));
setTimeout(() => { if (!touched) { hinted = 0; opened = wall(); wake(); } }, 9000);
if (/[?&]test\b/.test(location.search)) window.fifths = { st, get k() { return k; }, get key() { return key; }, get notes() { return notes; }, get line() { return line; }, get pos() { return pos; }, get last() { return last; }, geo: () => ({ cx, cy, R }), chordOn, place, has };
})();
