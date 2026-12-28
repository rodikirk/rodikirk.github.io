// fifths: a melody drawn inside a ring. The ring is the circle of fifths: turn it and the melody moves to another key.
//
// The idea is fifths by dessertplanet, a script for monome crow: a melody is pulled to the notes of a key, and the key moves by
// fifths. None of its code is here.
//
// Inside the ring: low to high is pitch, a line for every note the key has. There are two ways to make a melody, chosen in the sheet.
//   draw   the hand's own line, any shape. A bar begins as the finger lands and the band plays under it; on the lift it goes round,
//          each note on the nearest half of a step. A quick hand is loud, and its line is thick
//   pull   one line, left to right in two bars. It is a rope: pull it anywhere and its neighbours come too. Tap a note to take it away
// Every bar has one chord, the one that fits the melody best (fifths-harmony.js), and the bass has its root.
// The ring: its thick part is the notes of the scale, each where it stands on the circle of fifths, so every scale has a ring of
// its own. The bead with a letter is the key. What was not in the key you started in is in the spot colour. It is heavy: it turns by
// itself, slowly, the way it was last pushed, and a hand can lead it but not hurry it. The key moves one fifth at a time, on a beat.
// Keys: space plays and stops, left and right turn the ring, up and down change the scale, n is a new melody.
(() => {
const $ = (id) => document.getElementById(id), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mod = (a, n) => ((a % n) + n) % n, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), TAU = Math.PI * 2, STEP = TAU / 12, S = FifthsSound, Harmony = FifthsHarmony;
const wall = () => performance.now() / 1000, ease = (t) => t * t * (3 - 2 * t);
const st = { scale: Scales.named("major"), voice: "kalimba", shape: { ...S.OPENING }, speed: 0.5, chord: 0.5, reach: 1, bass: true, drift: calm.matches ? 0 : 1, way: -1, mode: 0, playing: false };
const say = (text) => { $("told").textContent = text; };

// ---------- the music ----------
const ROOT = 62, MIDDLE = 67;   // D4; and the note at the middle of the ring
const LETTERS = ["D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F", "C", "G"], SPOKEN = ["D", "A", "E", "B", "F sharp", "D flat", "A flat", "E flat", "B flat", "F", "C", "G"];   // by fifths, from D
const place = (n) => mod(n * 7, 12);                       // where a note stands on the circle, from the root: a fifth is one step
const root = (key) => mod(7 * key, 12);                    // the key's own note, in semitones above D
const has = (p, key) => st.scale.scale.includes(mod(p - ROOT - root(key), 12));
const nearest = (p, key) => { for (let d = 0; d < 7; d++) { if (has(p - d, key)) return p - d; if (has(p + d, key)) return p + d; } return p; };
const low = (n) => { let p = ROOT - 24 + n; while (p > 43) p -= 12; return p; };   // a note where the bass plays it
// What a note is called in a key: F♯ in D, G♭ in D♭. Anything that would need a double sign goes by its plain name.
function called(p, key) {
  const from = "FCGDAEB".indexOf(LETTERS[mod(key, 12)][0]) + 7 * ({ "♯": 1, "♭": -1 }[LETTERS[mod(key, 12)][1]] || 0), i = from + mod(place(p - ROOT) - key + 5, 12) - 5, signs = Math.floor(i / 7);
  return Math.abs(signs) > 1 ? LETTERS[place(p - ROOT)] : "FCGDAEB"[mod(i, 7)] + ["♭", "", "♯"][signs + 1];
}

// ---------- the sound ----------
Object.assign(RK_SOUND_OPTIONS, { strips: 3 });   // the bass, the melody and the chords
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
// One note of the melody. With no `when` it is a hand's: it sounds at once and is shown at once.
// A note of the melody's own is shown when it is heard, which on wireless headphones is a good while after it is sent.
const late = () => (Audio.rk && Audio.running ? Math.min(0.4, Audio.rk.outputLatency || 0) : 0);
function shown(h, when) { const on = when !== undefined && Audio.rk && Audio.running; heard.push({ ...h, key, t: on ? wall() + Math.max(0, when - Audio.rk.now()) + late() : wall() }); heard.sort((a, b) => a.t - b.t); }
function strike(raw, vel, x, when, id) {
  const pitch = nearest(raw, key), rk = sound(), dur = held(); last = { raw, c: [pitch], vel, x };
  if (rk) rk.note({ strip: S.STRIP, instrument: S.id(st.voice), pitch, velocity: clamp(vel, 0.05, 1), bright: clamp(0.25 + 0.6 * vel, 0, 1), duration: dur, pan: clamp(x * 0.9, -0.9, 0.9), when: Audio.running ? when : undefined });
  shown({ c: [pitch], vel, id }, when);
}
function bass(n, vel, when) { const rk = sound(); if (rk && st.bass) rk.note({ strip: S.LOW, instrument: S.BASS, pitch: low(n), velocity: vel, bright: 0.25, duration: 2.4, when: Audio.running ? when : undefined }); }

// ---------- the harmony ----------
let chord = null, voices;   // the chord of this bar, and where its three voices are
// The chord for what is sung from step `from` on, for a bar.
function harmonise(sung, first) { chord = Harmony.choose({ scale: st.scale.scale, root: root(key), melody: sung, before: chord, first }); voices = Harmony.voiced(chord.notes, voices); }
// The chord, played: rolled upwards, or only its upper two voices.
function comp(vel, when, upper) {
  const rk = sound(); if (!rk || !chord || st.chord < 0.02) return; const v = upper ? voices.slice(1) : voices;
  v.forEach((pitch, i) => rk.note({ strip: S.BACK, instrument: S.CHORD, pitch, velocity: clamp(vel * (0.35 + 0.9 * st.chord), 0.05, 1), bright: 0.3, duration: 7 * long() * (upper ? 0.5 : 1), pan: [-0.3, 0, 0.3][i], when: when === undefined || !Audio.running ? undefined : when + i * 0.024 }));
  shown({ c: v, vel: 0.5, chord: true }, when);
}
function rest() { harmonise([], true); comp(0.55); bass(chord.notes[0], 0.5); }   // the key's own chord: with nothing playing it says where you are

// ---------- the melody ----------
// Time is counted in steps, eight to a bar. Whichever way it was made the melody is `notes`: { q, raw, vel, x }, when it is struck, the
// note as the hand gave it before the key pulls it, how hard, and how far to the side. `size` is how many steps go round.
const BAR = 8, BEAT = 2, SIDE = 0.66, HALF = 0.55, SPANS = [7, 12, 18], MOST = 4 * BAR;   // SIDE and HALF: how far out the steps and the notes go, of the ring's radius
const DRAW = 0, PULL = 1;
let notes = [], size = 16, gone = null;
const span = () => SPANS[st.reach - 1], heightOf = (p) => ((MIDDLE - p) / span()) * HALF, pitchAt = (y) => clamp(MIDDLE - (y / HALF) * span(), MIDDLE - span(), MIDDLE + span());
const force = (v) => clamp(0.46 + 0.16 * v, 0.46, 0.92), lean = (q) => (q % BAR === 0 ? 1.12 : q % BEAT === 0 ? 1 : 0.82);   // the beats are leant on, so the time can be heard
// What is sung in the bar from step q: longer notes and notes on a beat say more about its chord.
const sung = (q) => notes.map((n, i) => { const end = i + 1 < notes.length ? notes[i + 1].q : size, from = Math.max(q, n.q), to = Math.min(q + BAR, end); return { note: nearest(n.raw, key) - ROOT, weight: Math.max(0, Math.min(4, to - from)) * (n.q % BEAT ? 0.6 : 1) }; }).filter((m) => m.weight > 0);
// Semitones above D, a step each. A dot is the note before it held, a comma is a rest. And how it goes across, from side to side.
const round1 = (t) => -0.6 * Math.cos((t / 16) * TAU), over = (t) => mix(-0.6, 0.6, t / 15), eight = (t) => 0.58 * Math.sin((t / 16) * TAU), wind = (t) => 0.6 * Math.sin((t / 8) * TAU + 0.6) * (0.55 + 0.45 * Math.cos((t / 16) * TAU));
const TUNES = [["0 . 4 7 9 . 7 4 2 . 5 9 7 4 2 .", round1], ["7 . . 4 9 . 7 . 5 . . 2 4 . . .", eight], ["-1 0 2 . 4 5 7 . 9 7 5 4 2 . . .", over], ["9 . . 7 4 . 2 . 0 . 2 4 7 . . .", round1], ["0 7 4 7 2 9 5 9 4 11 7 11 5 9 7 .", wind]];
let tune = 0;
function write(i) {
  tune = i; const [words, across] = TUNES[i]; steps = Array(N).fill(null);
  words.split(" ").forEach((n, j) => { steps[j] = n === "," ? null : n === "." ? { ...steps[j - 1], own: false } : { raw: ROOT + Number(n), vel: 0.66, own: true }; });
  f = steps.map((s) => (s ? s.raw : MIDDLE)); for (let j = 0; j < N; j++) { settle(j); ys[j] = heightOf(nearest(f[j], key)); }
  if (st.mode === PULL) told(); else trail(across);
}

// ---------- the melody, drawn ----------
// The line is points { x, y, t, v }: a place in the ring (its radius is 1), when, and how quick the hand was. Its notes also have `y`,
// the height the hand was at, and `by`, how far the line is moved there so that it goes through the note.
let line = [];
const between = (o, t, get) => { if (!o.length) return 0; let a = 0, b = o.length - 1; if (t <= o[0].t) return get(o[0]); if (t >= o[b].t) return get(o[b]); while (b - a > 1) { const m = (a + b) >> 1; if (o[m].t <= t) a = m; else b = m; } return mix(get(o[a]), get(o[b]), (t - o[a].t) / Math.max(1e-6, o[b].t - o[a].t)); };
const X1 = (p) => p.x, Y1 = (p) => p.y, BY = (n) => n.by, spotAt = (t) => ({ x: between(line, t, X1), y: between(line, t, Y1) + between(notes, t, BY) });
// A line through the steps' notes, level where it turns.
function trail(across) {
  size = N; notes = steps.map((s, q) => (s && s.hit ? { q, t: q, raw: s.raw, vel: s.vel, x: across(q), by: 0 } : null)).filter(Boolean); notes.forEach((n) => { n.y = heightOf(nearest(n.raw, key)); });
  const p = [...notes, { t: N, y: notes[0].y }], inc = (i) => (p[i + 1].y - p[i].y) / (p[i + 1].t - p[i].t), slope = (i) => { if (!i || i === p.length - 1) return 0; const a = inc(i - 1), b = inc(i); return a * b > 0 ? (2 * a * b) / (a + b) : 0; };
  line = []; const end = across === over ? N - 1 : N; for (let t = 0, i = 0; t <= end; t += 0.125) { while (i < p.length - 2 && p[i + 1].t <= t) i++; const w = p[i + 1].t - p[i].t, u = (t - p[i].t) / w, a = u * u * (3 - 2 * u); line.push({ t, x: across(t), y: p[i].y * (1 - a) + p[i + 1].y * a + w * (slope(i) * u * (1 - u) ** 2 - slope(i + 1) * u * u * (1 - u)), v: 1.1 + 0.5 * Math.sin(t * 0.9) }); }
}
// The hand has lifted. The line is smoothed, its notes go to the nearest half step, and the line's own time goes with them, so that
// the bead is on a note when it sounds. It lasts as many whole bars as it needs.
function finish() {
  for (let n = 0; n < 2; n++) line = line.map((p, i) => (i && i < line.length - 1 ? { ...p, x: (line[i - 1].x + 2 * p.x + line[i + 1].x) / 4, y: (line[i - 1].y + 2 * p.y + line[i + 1].y) / 4, v: (line[i - 1].v + p.v + line[i + 1].v) / 3 } : p));
  const end = line[line.length - 1].t; size = BAR * clamp(Math.ceil((end - 0.8) / BAR), 1, 4);
  const kept = []; for (const n of notes) { const q = Math.round(n.t * 2) / 2; if (q < size && (!kept.length || q > kept[kept.length - 1].q)) kept.push({ ...n, q }); }
  const moved = (t) => { let i = kept.findLastIndex((n) => n.t <= t); if (i < 0) return Math.max(0, t + kept[0].q - kept[0].t); const a = kept[i], b = kept[i + 1]; return b ? mix(a.q, b.q, (t - a.t) / Math.max(1e-6, b.t - a.t)) : Math.min(size, a.q + t - a.t); };
  line = line.map((p) => ({ ...p, t: moved(p.t) })); notes = kept.map((n) => ({ ...n, t: n.q })); for (const n of notes) n.y = between(line, n.t, Y1);
}

// ---------- the melody, pulled ----------
// Two bars of eight steps, left to right. A step is null (nothing) or { raw, vel, own, hit }: `hit` is whether it is struck or is the one
// before it still ringing. `f` is where the rope is at each step, and `raw` the nearest semitone.
const N = 16, REACH = 1.9;
let steps = Array(N).fill(null), f = Array(N).fill(MIDDLE), ys = Array(N).fill(0), yv = Array(N).fill(0);   // ys, yv: where each step is drawn and how fast it is going there
const xOf = (p) => mix(-SIDE, SIDE, p / (N - 1)), stepAt = (x) => clamp(Math.round(((x / SIDE + 1) / 2) * (N - 1)), 0, N - 1);
// A step on the same note as the one before it is that note still ringing, unless it was written or tapped there.
function settle(i) { const s = steps[i], b = steps[i - 1]; if (!s) return; s.hit = !!s.own || !b || nearest(b.raw, key) !== nearest(s.raw, key); if (!s.hit) s.raw = b.raw; }
const told = () => { size = N; notes = steps.map((s, q) => (s && s.hit ? { q, raw: s.raw, vel: s.vel, x: xOf(q) } : null)).filter(Boolean); };
function tug(i, high, vel) {
  const d = high - f[i]; for (let j = 0; j < N; j++) { f[j] = clamp(f[j] + d * Math.exp(-(((j - i) / REACH) ** 2)), MIDDLE - span(), MIDDLE + span()); if (steps[j]) steps[j].raw = Math.round(f[j]); }
  if (steps[i]) steps[i].vel = vel; for (let j = 0; j < N; j++) settle(j); told();
}
function put(i, raw, vel) { steps[i] = raw === null ? null : { raw, vel, own: true }; if (raw !== null) f[i] = raw; settle(i); settle(i + 1); told(); }
// From one way to the other the melody stays, as near as it can.
function swap(mode) {
  if (mode === st.mode) return; st.mode = mode; gone = null;
  if (mode === PULL) { for (let j = 0; j < N; j++) { const n = notes.findLast((x) => x.q < j + 1); steps[j] = n ? { raw: n.raw, vel: n.vel, own: n.q >= j } : null; f[j] = n ? n.raw : MIDDLE; } for (let j = 0; j < N; j++) { settle(j); ys[j] = heightOf(nearest(f[j], key)); } told(); }
  else if (notes.length) trail(over); else line = [];
  base = 0; if (st.playing) start(); wake();
}

// ---------- the clock ----------
// `pos` is how many steps have gone by, on the engine's own clock. What is to sound goes to the engine a little early, with its time on it.
let pos = 0, due = 0, base = 0, was = null, onAudio = false; const AHEAD = 0.06;   // due: the next half step to send. base: a step the melody began on
const long = () => 0.3 / 2 ** ((st.speed - 0.5) * 2);   // a step, in seconds: 100 beats a minute in the middle
const clock = () => (Audio.rk && Audio.running ? Audio.rk.now() : wall()), posNow = () => pos + (was === null ? 0 : clamp(clock() - was, 0, 0.25) / long()), posHeard = () => Math.max(0, posNow() - late() / long());
function start() { waits(false); sound(); echo(); st.playing = true; pos = due = base = 0; was = null; heard = []; chord = null; showPlay(); wake(); run(); }   // the first note goes now, not with the next frame
function stop() { st.playing = false; if (Audio.rk) Audio.rk.cancelNotes(); showPlay(); wake(); }
function run() {
  if (!st.playing) return; const on = !!(Audio.rk && Audio.running), now = clock(); if (on !== onAudio) { onAudio = on; was = null; }
  if (was !== null) pos += clamp(now - was, 0, 0.25) / long(); was = now;
  while (due / 2 < pos + AHEAD / long()) {
    const p = due++ / 2, i = mod(p - base, size), when = on ? now + (p - pos) * long() : undefined, h = pen(), bar = mod(p - base, BAR);
    if (bar % BEAT === 0) band(i, bar, when, h && h.free);
    if (!(h && h.free)) for (const n of notes) if (n.q === i) strike(n.raw, n.vel * lean(i), n.x, when, n.q);   // while a melody is being drawn only the hand is heard over the band
  }
}
// Every beat: the key may move, and the band plays what the bar has.
function band(i, bar, when, drawing) {
  const turned = shift(!bar);
  if (!bar || turned) { harmonise(drawing ? notes.slice(-4).map((n) => ({ note: nearest(n.raw, key) - ROOT, weight: 1 })) : sung(i - bar), !(i - bar)); comp(bar ? 0.5 : 0.62, when); bass(chord.notes[0], bar ? 0.36 : 0.5, when); }
  else if (bar === 4) comp(0.42, when, true); else if (bar === 6) bass(chord.notes[0], 0.24, when);
}
const echo = () => { if (sound()) S.behind(clamp(3 * long() / 2, 0.12, 0.9)); };   // the echo is a step and a half behind, so it falls between the notes

// ---------- the ring ----------
// `key` is the key, counted in fifths from the first one and never wrapped. `k` is how far the ring is turned, `w` how fast it is going.
// The key follows the ring: one fifth at a time, on the next beat if a hand is turning it and on the next bar if it turns itself.
let k = 0, w = 0, key = 0, aim = null, grown = 1;
const DRIFTS = [["never", 0], ["slowly", 4], ["steadily", 2]];   // how many bars it takes to turn a fifth by itself
const top = () => 1 / (3 * long()), idle = () => (st.playing && DRIFTS[st.drift][1] ? st.way / (DRIFTS[st.drift][1] * BAR * long()) : 0);   // the fastest it goes, a fifth in three steps; and how fast it goes by itself
function into(n) { key = n; grown = 0.4; tell(); wake(); }
function shift(bar) { const want = Math.round(k); if (want === key || !(bar || ringHand() || aim !== null || Math.abs(w) > top() * 0.4)) return false; into(key + Math.sign(want - key)); return true; }
function turnTo(n) { st.way = Math.sign(n - k) || st.way; aim = n; wake(); }
function spin(dt) {
  if (hinted === 1) return; const h = ringHand(), to = h ? h.to : aim, own = idle();
  for (let q = 0; q < 4; q++) {   // it gathers way and loses it slowly, whoever is pushing
    const s = dt / 4; if (to !== null) w += (clamp((to - k) * 4, -top(), top()) - w) * Math.min(1, s * 7); else if (own) w += (own - w) * Math.min(1, s * 0.8); k += w * s;
  }
  if (h) { if (Math.abs(w) > 0.1) st.way = Math.sign(w); }
  else if (aim !== null) { if (Math.abs(aim - k) < 0.01 && Math.abs(w) < 0.06) { k = aim; w = 0; aim = null; } }
  else if (!own && (w || k !== Math.round(k))) aim = Math.round(k + w * 0.5);
  if (!st.playing && Math.abs(k - key) > 0.55) { into(key + Math.sign(k - key)); rest(); }
}
let telling = 0; function tell() { clearTimeout(telling); telling = setTimeout(() => say(`${SPOKEN[mod(key, 12)]} ${st.scale.name}`), 350); }

// ---------- hands ----------
const field = $("field"), g = field.getContext("2d"), hands = new Map(), TURNABLE = 0.87, EDGE = 0.86, GAP = 0.06;   // GAP: a hand strikes no two notes closer than this
const ringHand = () => { for (const h of hands.values()) if (h.ring) return h; return null; }, inside = () => { for (const h of hands.values()) if (!h.ring) return h; return null; }, pen = () => { const h = inside(); return h && h.pen ? h : null; };
let W = 0, H = 0, cx = 0, cy = 0, R = 100, touched = false, waiting = false;   // waiting: a melody has been drawn and the sound is not on yet. An iPhone starts sound from a tap, never from a drag, so the next tap sets it off
const waits = (is) => { waiting = is; $("play").classList.toggle("waits", is); };
const angle = (x, y) => Math.atan2(x - cx, cy - y) / STEP;
const under = (x, y) => { let px = (x - cx) / R, py = (y - cy) / R; const r = Math.hypot(px, py); if (r > EDGE) { px *= EDGE / r; py *= EDGE / r; } return { x: px, y: clamp(py, -HALF, HALF), i: stepAt(px), high: pitchAt(py) }; };
const snap = (high) => nearest(Math.round(high), key);
// The note under the finger, if it has not been heard yet. Drawing, it is also written down.
function voice(h) {
  const t = wall(); if (h.raw === h.said || t - h.struck < GAP) return; h.said = h.raw; h.struck = t; const vel = force(h.v);
  if (h.free && h.pen) notes.push({ t: line[line.length - 1].t, raw: h.raw, vel, x: h.p.x, y: h.p.y, by: 0 });
  if (!h.late) strike(h.raw, vel, h.free ? h.p.x : xOf(h.i), undefined, h.free ? undefined : h.i);
}
// Sound has come on under a hand that was already drawing (a mouse's first press does that): the band joins in where the time has got to.
function join(h) { h.late = false; if (!h.free || !h.pen || st.playing) return; sound(); echo(); st.playing = true; base = 0; pos = (wall() - h.t0) / long(); due = Math.ceil(pos * 2); onAudio = true; was = clock(); harmonise(sung(0), true); comp(0.55); bass(chord.notes[0], 0.5); showPlay(); }
// The first of a new line. With nothing playing the band comes in with it, and that is the beginning of a bar.
function begin(h) {
  gone = { line: line.map((p) => ({ ...p, ...spotAt(p.t) })), t: wall() }; const t0 = h.t0;
  if (!st.playing) { if (h.late) { pos = base = 0; h.began = t0; } else { sound(); echo(); st.playing = true; base = 0; pos = (wall() - t0) / long(); due = Math.max(1, Math.ceil(pos * 2)); onAudio = Audio.running; was = clock(); showPlay(); } }
  else { const at = h.at, b = base + Math.floor((at - base + 0.6) / BAR) * BAR; base = b; }
  size = MOST; if (!h.late) h.began = null; line = [{ x: h.p.x, y: h.p.y, t: h.late || !h.at ? 0 : Math.max(0, h.at - base), v: 1 }]; notes = []; h.said = null; h.struck = -9; const was0 = h.late; h.late = true; h.raw = h.first; voice(h); h.late = was0; h.struck = t0;
}
field.addEventListener("touchstart", (e) => { if (Audio.running && e.cancelable) e.preventDefault(); }, { passive: false });   // Safari's own gestures wait for a finger near the edge of the screen. Only once sound is on: until then it has to see the tap
field.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button) return; if (picker.open) return;   // a tap beside the pop-up only closes it
  touched = true; if (hinted === 1) k = key; hinted = 2; wake(); try { field.setPointerCapture(e.pointerId); } catch (x) {}
  const x = e.clientX, y = e.clientY, t = wall(); if (ms) ms.push(performance.now() - e.timeStamp);
  if (Math.hypot(x - cx, y - cy) > R * TURNABLE) {   // the ring starts towards the finger. It is heavy: it comes in its own time
    if (ringHand()) return; const a = angle(x, y), to = k + mod(a - k + 6, 12) - 6; aim = null; hands.set(e.pointerId, { ring: true, a, to, moved: 0, v: 0, t });
    if (st.playing && chord) bass(chord.notes[0], 0.3); else rest(); return;
  }
  if (inside()) return;
  const p = under(x, y), raw = snap(p.high), free = st.mode === DRAW, old = steps[p.i], near = !free && old && Math.abs(nearest(old.raw, key) - raw) < 2;
  const h = { free, p, i: p.i, raw, first: raw, x, y, t, t0: t, at: st.playing ? posHeard() : 0, v: 0.9, far: 0, struck: -9, said: null, late: !Audio.running, again: near && old.hit }; hands.set(e.pointerId, h);
  if (!free) { if (near) h.raw = nearest(old.raw, key); else if (old) tug(p.i, p.high, 0.7); else put(p.i, raw, 0.7); }
  else if (!st.playing && !h.late) { harmonise([{ note: raw - ROOT, weight: 1 }], true); comp(0.62); bass(chord.notes[0], 0.5); }   // the band comes in as the finger lands
  voice(h);   // an iPhone's very first touch can only sound as it lifts
});
field.addEventListener("pointermove", (e) => {
  const h = hands.get(e.pointerId); if (!h) return; wake(); const t = wall(), all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const m of all.length ? all : [e]) {
    if (h.ring) { const a = angle(m.clientX, m.clientY), d = mod(a - h.a + 6, 12) - 6; h.a = a; h.to = clamp(h.to + d, k - 5.5, k + 5.5); h.moved += Math.abs(d); h.sum = (h.sum || 0) + d; continue; }
    const d = Math.hypot(m.clientX - h.x, m.clientY - h.y); if (d < (h.pen ? 2 : 9)) continue; if (!h.pen) { h.pen = true; if (h.free) begin(h); }
    h.far += d; h.x = m.clientX; h.y = m.clientY; const p = under(h.x, h.y), from = h.i, high = h.p.high; h.p = p; h.i = p.i;
    if (h.free) { const at = (h.late ? (t - h.began) / long() : posHeard() - base) - (e.timeStamp - m.timeStamp) / 1000 / long(); line.push({ x: p.x, y: p.y, t: Math.max(line[line.length - 1].t + 0.002, at), v: h.v }); h.raw = snap(p.high); if (at >= MOST - 0.5) { lift(e); return; } }
    else { const n = Math.abs(p.i - from); for (let s = n ? 1 : 0; s <= n; s++) { const i = from + Math.sign(p.i - from) * s; if (steps[i]) tug(i, mix(high, p.high, n ? s / n : 1), force(h.v)); } h.raw = steps[p.i] ? nearest(steps[p.i].raw, key) : h.said; }
  }
  if (h.ring) { if (t > h.t) { h.v = mix(h.v, (h.sum || 0) / Math.max(0.004, t - h.t), 0.5); h.t = t; h.sum = 0; } return; }
  if (t - h.t > 0.02) { h.v = mix(h.v, h.far / R / (t - h.t), 0.4); h.far = 0; h.t = t; } if (h.pen) voice(h);
});
const lift = (e) => {
  const h = hands.get(e.pointerId); if (!h) return; hands.delete(e.pointerId); wake(); const t = wall();
  if (h.ring) { const push = t - h.t > 0.09 || e.type !== "pointerup" ? 0 : clamp(h.v * 0.35, -3, 3); turnTo(Math.round(h.to + push)); return; }   // it goes on to where it was led, and a throw takes it up to three fifths further
  if (h.pen) { if (h.free) finish(); if (!st.playing) { if (Audio.running) start(); else waits(true); } }
  else if (e.type === "pointerup") { if (h.late || h.said === null) { h.late = false; h.said = null; h.struck = -9; voice(h); } if (h.again) { put(h.i, null); } }   // a tap on a note of the rope takes it away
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
const inkOf = (v) => 2.2 + 5 * (force(v) - 0.46) / 0.46;   // how thick the line is where the hand was that quick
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
  if (document.hidden || (!st.playing && !hands.size && aim === null && !w && !owed && t > awake)) return; owed = false;
  const p = inside(), drawing = pen(), free = st.mode === DRAW; if (p && p.late && Audio.running && t - p.t0 > 0.05) join(p); if (drawing) voice(drawing); spin(dt); run();
  // Before a touch, once: the bead goes along the line without a sound, and the ring gives a little.
  let hint = null; if (hinted < 2 && !calm.matches) { const s = (t - opened - 0.5) / 2; if (s >= 0 && s < 1) { hinted = 1; hint = ease(s) * (N - 1); k = key - 0.3 * Math.sin(s * Math.PI) ** 2; w = 0; } else if (s >= 1) { hinted = 2; k = key; w = 0; } }
  while (heard.length && heard[0].t <= t) { const h = heard.shift(); hits.push({ ...h, t }); if (h.chord) continue; if (!calm.matches) vel += 1.8 * h.vel * (Math.random() < 0.5 ? -1 : 1) / Math.sqrt(R / 180); picker.answer(h.c[0] - ROOT - root(h.key), cy + heightOf(h.c[0]) * R); }
  hits = hits.filter((h) => t - h.t < 1.6); grown += (1 - grown) * Math.min(1, dt * 6); if (gone && t - gone.t > 0.4) gone = null;
  // The rope is pulled to its notes and swings a little; a drawn line leans over to go through its own.
  for (let i = 0; i < N; i++) { const to = steps[i] ? heightOf(nearest(steps[i].raw, key)) : heightOf(f[i]); if (calm.matches) { ys[i] = to; continue; } for (let q = 0; q < 4; q++) { const s = dt / 4; yv[i] += ((to - ys[i]) * 700 - yv[i] * 17) * s; ys[i] += yv[i] * s; } }
  if (free) for (const n of notes) n.by += (heightOf(nearest(n.raw, key)) - n.y - n.by) * (calm.matches ? 1 : Math.min(1, dt * 9));
  if (calm.matches) off = 0; else for (let q = 0; q < 4; q++) { const s = dt / 4; vel += (-off * 900 - vel * 16) * s; off += vel * s; }

  const c = theme(), set = st.scale.scale.map(place), home0 = (n) => set.includes(mod(n, 12)), hue = (n) => (home0(place(n - ROOT)) ? c.fg : c.spot);
  const at = hint ?? (st.playing ? mod(posHeard() - base, size) : null);   // where the time is, as it is heard
  g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.lineJoin = "round"; g.lineCap = "butt"; picker.draw();

  // Pitch: a line for every note the key has, the key's own the strongest. When the key turns, the note that changed is the line that moves.
  for (let n = MIDDLE - span() - 1; n <= MIDDLE + span() + 1; n++) {
    const want = has(n, key) && Math.abs(n - MIDDLE) <= span() ? 1 : 0; let a = levels.get(n) ?? want; a = calm.matches ? want : a + (want - a) * Math.min(1, dt * 7); levels.set(n, a); if (a < 0.02) continue;
    const own = mod(n - ROOT - root(key), 12) === 0; pen2(hue(n), a * (p ? (own ? 0.6 : 0.34) : own ? 0.34 : 0.12), own ? 1.5 : 1); level(heightOf(n));
  }
  if (!free) for (let i = 0; i < N; i += BEAT) { pen2(c.fg, i % BAR ? 0.12 : 0.36); upright(X(i)); }

  g.lineCap = "round"; pen2(c.fg, 0.35, 1.2); arc(0, 12);
  for (let n = 0; n < 12; n++) { pen2(c.fg, 0.6); dot(...onRing(n), 2); }
  // The notes of the scale: neighbours on the ring join up. Each is `cell` wide, and what is not at home is in the spot colour.
  const cell = 0.32 * grown;
  for (const pass of [0, 1]) for (const n of set) {
    const joined = set.includes(mod(n + 1, 12)), a = k + n - cell, z = k + n + (joined ? 0.5 : cell), a0 = set.includes(mod(n - 1, 12)) ? k + n - 0.5 : a;
    if (!pass) { pen2(c.fg, 1, 7); arc(a0, z); continue; }
    pen2(c.spot, 1, 7); for (let m = Math.floor(a0 + 0.5); m <= Math.ceil(z); m++) if (!home0(m)) { const from = Math.max(a0, m - 0.5), to = Math.min(z, m + 0.5); if (to > from + 0.01) arc(from, to); }
  }
  for (const h of hits) h.c.forEach((q) => {
    const n = place(q - ROOT), e = Math.exp(-(t - h.t) * (h.chord ? 2.4 : 3.4)) * (h.chord ? 0.5 + st.chord : 1), more = mod(n - key, 12) ? 0 : 12; if (e < 0.05) return;
    const [x, y] = onRing(more ? k : n); pen2(home0(n) ? c.fg : c.spot); dot(x, y, 3.5 + more + (h.chord ? 5 : 10 * (0.6 + 0.6 * h.vel)) * e); if (!more) { pen2(c.bg); dot(x, y, (h.chord ? 2.2 : 4.5) * e); }
  });
  const pull = ringHand(), [hx, hy] = onRing(k), big = pull ? 21 : 17;
  if (pull && Math.abs(pull.to - k) > 0.12) { const [x, y] = onRing(pull.to); pen2(c.bg, 1, 3); arc(Math.min(k, pull.to), Math.max(k, pull.to)); pen2(c.fg); dot(x, y, 8); }   // how far the finger is ahead of it
  pen2(c.bg); dot(hx, hy, big + 4); pen2(c.fg); dot(hx, hy, big);
  if (document.activeElement === field && field.matches(":focus-visible")) { pen2(c.fg, 1, 2); g.beginPath(); g.arc(hx, hy, big + 7, 0, TAU); g.stroke(); }
  pen2(c.bg); letter(LETTERS[mod(key, 12)], hx, hy);

  if (free) freehand(t, c, at, p, hue); else rope(t, c, at, p, hue);
  if (p) {   // under a finger nothing can be seen, so its note goes right across, with its name out at the side
    const n = nearest(p.raw, key), y = heightOf(n), px = free ? cx + p.p.x * R : X(p.i); pen2(hue(n), 1, 2); const half = level(y); if (!free) { pen2(hue(n), 0.4, 1.5); upright(px); pen2(hue(n)); } dot(px, Y(free ? p.p.y : y), 11);
    const x = cx + (px > cx ? -1 : 1) * (half - 8); pen2(c.bg); dot(x, Y(y), 18); pen2(hue(n)); dot(x, Y(y), 15); pen2(c.bg); letter(called(n, key), x, Y(y), 15);
  }
  g.globalAlpha = 1; if ($("sheet").open) sculpt(t); if (ms) ms.frame(performance.now() - t * 1000);
}
const flash = (id, t) => { const h = hits.findLast((z) => !z.chord && z.id === id); return h ? Math.exp(-(t - h.t) * 5) : 0; };
// The drawn line: as thick as the hand was quick, a mark across it at every beat that has no note, a dot where each note is struck.
function freehand(t, c, at, p, hue) {
  const drawing = pen(), end = line.length ? line[line.length - 1].t : 0, begin0 = line.length ? line[0].t : 0, resting = at !== null && !drawing && (at > end || at < begin0);
  if (gone) { pen2(c.fg, 0.5 * (1 - (t - gone.t) / 0.4), 2.6); g.beginPath(); gone.line.forEach((q, i) => g[i ? "lineTo" : "moveTo"](cx + q.x * R, cy + q.y * R)); g.stroke(); }
  if (!line.length) return;
  const here = at === null || drawing ? null : resting ? null : spotAt(at), P = line.map((q) => [cx + q.x * R, cy + (q.y + between(notes, q.t, BY) + (here ? off * Math.exp(-(((q.t - at) / 1.3) ** 2)) : 0)) * R]);
  pen2(c.fg); for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i]; g.lineWidth = inkOf((line[i].v + line[i - 1].v) / 2); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  let tx = -99, ty = 0; for (let b = Math.ceil(begin0 / BEAT) * BEAT, i = 1; b < end; b += BEAT) { while (i < line.length - 1 && line[i].t < b) i++; const [x0, y0] = P[i - 1], [x1, y1] = P[i], d = Math.hypot(x1 - x0, y1 - y0) || 1, u = clamp((b - line[i - 1].t) / Math.max(1e-6, line[i].t - line[i - 1].t), 0, 1), x = mix(x0, x1, u), y = mix(y0, y1, u), l = b % BAR ? 7 : 12, nx = -(y1 - y0) / d, ny = (x1 - x0) / d; if (Math.hypot(x - tx, y - ty) < 14 || notes.some((n) => Math.abs(n.t - b) < 0.3)) continue; tx = x; ty = y; pen2(c.fg, 1, 1.6); g.beginPath(); g.moveTo(x - nx * l, y - ny * l); g.lineTo(x + nx * l, y + ny * l); g.stroke(); }
  for (const n of notes) { const s = spotAt(n.t), e = drawing ? 0 : flash(n.q, t), x = cx + s.x * R, y = cy + s.y * R, r = 4.4 + 3 * (n.vel - 0.46); pen2(c.bg); dot(x, y, r + 2.4 + 7 * e); pen2(hue(nearest(n.raw, key))); dot(x, y, r + 7 * e); }
  if (at === null || drawing) return;
  if (here) { pen2(c.fg); dot(cx + here.x * R, cy + (here.y + off) * R, 9); return; }
  // In the rest at the end it goes back to the beginning, and is there when the bar is.
  const a = spotAt(end), b = spotAt(begin0), all = size - end + begin0, u = ease(clamp((at > end ? at - end : size - end + at) / Math.max(0.01, all), 0, 1)); pen2(c.fg, 0.9, 2); g.beginPath(); g.arc(cx + mix(a.x, b.x, u) * R, cy + mix(a.y, b.y, u) * R, 6, 0, TAU); g.stroke();
}
// The rope: one line, a dot where each note is struck, and an upright that is now.
function rope(t, c, at, p, hue) {
  const head = at === null ? null : at <= N - 0.5 ? at : at - N, by = X(head ?? (p ? p.i : 0)), shake = (x, y) => y + off * R * Math.exp(-(((x - by) / 54) ** 2));
  if (head !== null) { pen2(c.fg, 0.9, 2); upright(X(clamp(head, -0.5, N - 0.5)), 0.05); }
  pen2(c.fg, 1, 3); for (const r of runs()) { g.beginPath(); r.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, shake(x, y))); g.stroke(); }
  steps.forEach((s, i) => { if (!s || !s.hit) return; const e = flash(i, t), y = shake(X(i), Y(ys[i])); pen2(c.bg); dot(X(i), y, 7 + 6 * e); pen2(hue(nearest(s.raw, key))); dot(X(i), y, 4.8 + 6 * e); });
  if (!p && head !== null) { const y = yAt(clamp(head, 0, N - 1)); if (y !== null && head > -0.3 && head < N - 0.7) { pen2(c.fg); dot(X(head), shake(X(head), Y(y)), 7); } }
}
window.outline = () => ({ lines: [...(st.mode === DRAW ? [line.map((q) => { const s = spotAt(q.t); return [cx + s.x * R, cy + s.y * R]; })] : runs()).filter((r) => r.length > 1).map((r) => r.flat()), Array.from({ length: 97 }, (_, i) => [cx + Math.sin((i / 96) * TAU) * R, cy - Math.cos((i / 96) * TAU) * R]).flat()], dots: [[...onRing(k), 17]] });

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
  for (const id of ["length", "echo"]) { const el = $(id); el.value = st.shape[id] * 100; el.style.setProperty("--at", el.value + "%"); }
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
  paint(); return paint;
}
const slide = (id, get, set) => { const el = $(id), paint = () => el.style.setProperty("--at", el.value + "%"); el.value = get() * 100; paint(); el.addEventListener("input", () => { set(el.value / 100); paint(); }); };
slide("echo", () => st.shape.echo, (v) => { st.shape.echo = v; shaped(); }); slide("length", () => st.shape.length, (v) => { st.shape.length = v; shaped(); });
slide("speed", () => st.speed, (v) => { pos = posNow(); was = clock(); st.speed = v; echo(); wake(); }); slide("chord", () => st.chord, (v) => { st.chord = v; if (!st.playing && wall() - tried > 0.5) { tried = wall(); harmonise([], true); comp(0.6); } wake(); });
// Which sound it is: along the first slider, whose word is the sound's name, or by name in the sheet.
const which = () => S.VOICES.indexOf(st.voice), pick = (i) => { if (i === which()) return; st.voice = S.VOICES[i]; tried = 0; send(); shaped(); named(); };
function named() { const el = $("sound"); el.max = S.VOICES.length - 1; el.value = which(); el.style.setProperty("--at", (100 * which()) / el.max + "%"); el.setAttribute("aria-valuetext", st.voice); $("sound-name").textContent = st.voice; paintVoices(); }
const paintVoices = doors($("voices"), S.VOICES, which, (i) => { pick(i); say(st.voice); }); named(); $("sound").addEventListener("input", () => pick(+$("sound").value));
doors($("reach"), ["1", "2", "3"], () => st.reach - 1, (i) => { st.reach = i + 1; levels.clear(); const fold = (n) => { while (n > MIDDLE + span()) n -= 12; while (n < MIDDLE - span()) n += 12; return n; }, had = { 1: 7, 2: 12, 3: 18 }[was1]; was1 = st.reach; for (const s of [...steps, ...notes]) if (s) s.raw = fold(s.raw); f = f.map(fold); for (const q of line) q.y *= had / span(); for (const n of notes) if (n.y !== undefined) n.y *= had / span(); wake(); }); let was1 = st.reach;   // what no longer fits comes in by an octave
$("new").addEventListener("click", () => another()); $("clear").addEventListener("click", () => { steps.fill(null); notes = []; line = []; wake(); say("The melody is cleared."); });
doors($("drift"), DRIFTS.map((d) => d[0]), () => st.drift, (i) => { st.drift = i; wake(); });
doors($("mode"), ["draw", "pull"], () => st.mode, swap);
$("bass").addEventListener("change", (e) => { st.bass = e.target.checked; if (st.bass) bass(chord ? chord.notes[0] : root(key), 0.5); });
const picker = ScalePicker.mount({ button: $("who"), start: st.scale.name, choose: (s) => {
  touched = true; hinted = 2; st.scale = Scales.named(s.name); grown = 0; wake(); say(`${SPOKEN[mod(key, 12)]} ${s.name}`);
  if (st.playing) { harmonise(sung(mod(Math.floor((posNow() - base) / BAR) * BAR, size)), true); comp(0.55); bass(chord.notes[0], 0.4); return; }
  // Still, you hear it climb once.
  clearTimeout(climbing); let n = 0; const up = () => { const p = ROOT + root(key) - (root(key) > 6 ? 12 : 0) + (n < s.scale.length ? [...s.scale].sort((a, b) => a - b)[n] : 12); strike(p, 0.55, (n / s.scale.length - 0.5) * 0.8); wake(); if (++n <= s.scale.length && !st.playing) climbing = setTimeout(up, 130); }; up();
} });
let climbing = 0;
const sheet = $("sheet"); let byKey = false;
$("play").addEventListener("click", () => { touched = true; hinted = 2; st.playing ? stop() : start(); });
$("open").addEventListener("click", (e) => { byKey = e.detail === 0; sheet.showModal(); wake(); sculpt(wall()); }); $("shut").addEventListener("click", () => sheet.close());
sheet.addEventListener("close", () => { if (byKey) $("open").focus({ preventScroll: true }); else setTimeout(() => $("open").blur()); });   // after a tap, space goes back to being play and stop
sheet.addEventListener("click", (e) => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) sheet.close(); } });
function another() { touched = true; hinted = 2; write((tune + 1 + Math.floor(Math.random() * (TUNES.length - 1))) % TUNES.length); start(); wake(); say("A new melody."); }
window.addEventListener("keydown", (e) => {
  if (sheet.open || picker.open || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest(".bar, .menu, input"))) return;
  const turn = { ArrowRight: 1, ArrowLeft: -1 }[e.key], other = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === " " && !(e.target.closest && e.target.closest("button:focus-visible, a"))) { e.preventDefault(); if (!e.repeat) $("play").click(); }
  else if (turn) { e.preventDefault(); touched = true; hinted = 2; turnTo(Math.round(aim ?? k) + turn); }
  else if (other) { e.preventDefault(); picker.turn(other); }
  else if (e.key === "n" && !e.repeat) another();
});
// The page has been left: everything stops where it is.
document.addEventListener("visibilitychange", () => { wake(); if (!document.hidden) return; for (const id of [...hands.keys()]) lift({ pointerId: id, type: "pointercancel" }); st.playing = false; waits(false); w = 0; clearTimeout(climbing); aim = Math.round(k); if (Audio.rk) Audio.rk.cancelNotes(); showPlay(); });
document.addEventListener("rk-field", wake);

chrome(); write(0); measure(); shaped(true); requestAnimationFrame(draw);
if (!Audio.rk) addEventListener("DOMContentLoaded", sound);
document.fonts.ready.then(measure); if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector(".tray"));
setTimeout(() => { if (!touched) { hinted = 0; opened = wall(); wake(); } }, 9000);
if (/[?&]test\b/.test(location.search)) window.fifths = { st, get k() { return k; }, get w() { return w; }, get key() { return key; }, get steps() { return steps; }, get notes() { return notes; }, get size() { return size; }, get base() { return base; }, get path() { return line; }, get chord() { return chord; }, get voices() { return voices; }, get pos() { return pos; }, get last() { return last; }, get waiting() { return waiting; }, long, geo: () => ({ cx, cy, R }), at: (i, p) => [X(i), Y(heightOf(p))], line: () => (st.mode === PULL ? steps.map((s) => (s ? (s.hit ? "" : ".") + called(nearest(s.raw, key), key) : "-")).join(" ") : notes.map((n) => called(nearest(n.raw, key), key) + "@" + n.q).join(" ")), place, has, called };
})();
