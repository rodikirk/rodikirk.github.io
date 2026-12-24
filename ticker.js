// ticker: a currency's year as a string. The line is what 1 New Zealand dollar buys; it is cut into steps,
// each step is moved to the nearest note of a scale, and a bead walks along it playing them.
//
// The idea is The Arp Index by Mark Wheeler (a norns script that plays the stock market). None of its code is
// here. What carries over: pick a company (a currency), pick a time span, pick how many steps, and every
// company has a sound of its own that you can throw again.
//
// Hands: drag along the line to play it yourself; it bends to the finger and rings when let go.
// Keys: space plays, left and right change currency, up and down change the steps, n is a new sound.
(() => {
const NAMES = {
  AUD: "Australian dollar", BRL: "Brazilian real", CAD: "Canadian dollar", CHF: "Swiss franc", CNY: "Chinese yuan", CZK: "Czech koruna",
  DKK: "Danish krone", EUR: "euro", GBP: "British pound", HKD: "Hong Kong dollar", HUF: "Hungarian forint", IDR: "Indonesian rupiah",
  ILS: "Israeli shekel", INR: "Indian rupee", ISK: "Icelandic króna", JPY: "Japanese yen", KRW: "South Korean won", MXN: "Mexican peso",
  MYR: "Malaysian ringgit", NOK: "Norwegian krone", PHP: "Philippine peso", PLN: "Polish złoty", RON: "Romanian leu", SEK: "Swedish krona",
  SGD: "Singapore dollar", THB: "Thai baht", TRY: "Turkish lira", USD: "US dollar", ZAR: "South African rand",
};
const RANGES = [["week", 0, 7], ["month", 1, 0], ["3 months", 3, 0], ["year", 12, 0]];   // name, months back, days back
const ROOT = 62;                         // D4
// The beads. Each walks the same line: `every` is how many sixteenths it waits between steps, so they drift
// against each other the way the rings do. The first is the tune, the second a slow one an octave down. `loud` is how
// softly and how hard each can play.
const BEADS = [{ every: 1, oct: 0, loud: [0.3, 1] }, { every: 4, oct: -1, loud: [0.46, 0.86] }, { every: 3, oct: 1, loud: [0.18, 0.62] }, { every: 2, oct: 0, up: 2, loud: [0.18, 0.66] }];
const LOOKAHEAD = 0.12, STRIP = 1, N = 200;   // seconds planned ahead; the arpeggio's strip; points along the string
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const data = TICKER_RATES, codes = Object.keys(data.rates);
const st = { code: "USD", range: 2, steps: 16, bpm: 92, scale: Scales.named("pent minor").scale, octaves: 2, beads: 2, playing: false };
let view = null, notes = [];             // the slice of rates on screen, and the step notes cut from it

// ---------- rates ----------
function slice() {
  const last = data.days[data.days.length - 1], [, months, days] = RANGES[st.range];
  const d = new Date(last + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - months); d.setUTCDate(d.getUTCDate() - days);
  const start = d.toISOString().slice(0, 10), i0 = Math.max(0, data.days.findIndex((x) => x >= start));
  const prices = data.rates[st.code].slice(i0);
  view = { prices, lo: Math.min(...prices), hi: Math.max(...prices), from: data.days[i0], to: last };
}
// Price at a place along the span (0 to 1), and how high it sits between the lowest and highest (0 to 1).
function priceAt(p) { const f = p * (view.prices.length - 1), i = Math.floor(f), a = view.prices[i], b = view.prices[Math.min(i + 1, view.prices.length - 1)]; return a + (b - a) * (f - i); }
const heightOf = (price) => (view.hi > view.lo ? (price - view.lo) / (view.hi - view.lo) : 0.5);

function cutNotes() {
  const top = st.scale.length * st.octaves;   // the root at the bottom, the root again at the top
  const price = (i) => heightOf(priceAt(i / (st.steps - 1))), moved = (i) => (i ? Math.abs(price(i) - price(i - 1)) : 0);
  const most = Math.max(1e-6, ...Array.from({ length: st.steps }, (_, i) => moved(i)));   // the biggest move from one step to the next
  notes = Array.from({ length: st.steps }, (_, i) => { const deg = Math.round(price(i) * top); return { deg, h: deg / top, glow: 0, move: moved(i) / most }; });
}
const pitchOf = (deg, bead) => ROOT + 12 * bead.oct + Scales.pitch(st.scale, deg + (bead.up || 0));
// The page carries a year of rates. Ask only for the days since; if that fails, the date under the line still says how old they are.
async function topUp() {
  try {
    const last = data.days[data.days.length - 1], r = await fetch("https://api.frankfurter.dev/v2/rates?base=NZD&providers=ECB&from=" + last, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return;
    const byDay = {}; for (const x of await r.json()) (byDay[x.date] ||= {})[x.quote] = x.rate;
    let added = 0;
    for (const day of Object.keys(byDay).sort()) {
      if (day <= last || !codes.every((c) => byDay[day][c] > 0)) continue;
      data.days.push(day); for (const c of codes) data.rates[c].push(byDay[day][c]); added++;
    }
    if (added) refresh();
  } catch (e) {}
}

// ---------- a sound for each currency ----------
// Made by dice inside safe limits, from six kinds of voice. The dice are seeded by the currency's letters, so
// the yen always starts as the same sound; "new sound" throws them again. `gain` levels the kinds (measured).
const sounds = {}; let slot = 0;
function dice(text) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function throwSound(code, turn) {
  const d = dice(code + ":" + turn), r = (lo, hi) => lo + d() * (hi - lo), log = (lo, hi) => lo * Math.pow(hi / lo, d()), one = (a) => a[Math.floor(d() * a.length)];
  const kinds = {
    keys: () => ({ type: "synth", gain: -3.2, synth: { sine: 1, fmRatio: one([1, 2, 3, 4, 7]), fmAmt: r(0.1, 0.6), fmEnv: r(0.8, 2.4), fmVel: 0.5, fa: 0.001, fd: log(0.08, 0.5), fs: r(0.05, 0.2), fr: 0.25,
      filter: "svf", cut: log(1800, 4500), res: 0.05, key: 0.6, fenv: r(0.4, 1.2), velCut: 1, a: 0.002, d: log(0.3, 1.8), s: r(0, 0.15), r: log(0.12, 0.4), uni: 2, det: r(1, 6), spread: 0.4, lfoAmp: r(0, 0.2), lfoRate: r(3, 6), drift: 0.15, vel: 0.7, level: 0.5 } }),
    lead: () => ({ type: "synth", gain: -6.3, synth: { [one(["saw", "pulse"])]: 1, sub: r(0, 0.3), uni: one([1, 2, 3]), det: r(3, 12), spread: 0.6, filter: "ladder", cut: log(260, 900), res: r(0.08, 0.4), fenv: r(1.4, 3.6), fa: 0.001, fd: log(0.08, 0.4), fs: r(0, 0.2), key: 0.6, comp: 0.5, drive: 0.2, velCut: 0.8,
      a: log(0.002, 0.02), d: log(0.2, 0.7), s: r(0, 0.3), r: log(0.08, 0.35), drift: 0.3, vel: 0.6, level: 0.5 } }),
    fold: () => ({ type: "west", gain: -2.7, west: { fold: r(0.1, 0.4), foldEnv: r(0.1, 0.4), foldVel: 0.3, sym: r(0, 0.4), body: r(0.25, 0.5), fm: d() < 0.3 ? r(0.3, 1.4) : 0, fmRatio: one([1.5, 2, 3.5]), attack: 0.002, decay: log(0.25, 1.2), hold: 0, lpg: 1, tone: 60, res: r(0.05, 0.3), drift: 0.2, vel: 0.8, level: 0.5 } }),
    string: () => ({ type: "pluck", gain: 2, pluck: { decay: log(1.2, 4), bright: r(0.35, 0.75), pick: r(0.08, 0.45), damp: r(0.2, 0.5), keyDecay: 0.4, velBright: 0.4, vel: 0.8, level: 0.6 } }),
    mallet: () => ({ type: "additive", gain: -4, additive: { partials: [[1, 1, 1], [one([2.99, 3.99, 4.01]), r(0.1, 0.35), 0.3], [r(8.5, 10), r(0.03, 0.1), 0.1]], decay: log(0.35, 1.2), keyDecay: 0.5, a: 0.001, strike: r(0.1, 0.4), strikeHz: log(1000, 2600), strikeDecay: 0.012, velBright: 0.6, spread: 0.15, vel: 0.8, level: 0.5 } }),
    bell: () => ({ type: "additive", gain: -7.9, additive: { partials: [[1, 1, 1], [r(2.6, 2.9), r(0.15, 0.4), 0.45], [r(5.1, 5.6), r(0.05, 0.18), 0.24], [0.5, r(0, 0.2), 1.2], [2, r(0.05, 0.25), 0.6]], decay: log(0.8, 2.2), keyDecay: 0.4, a: 0.001, strike: 0.1, strikeHz: 4200, strikeDecay: 0.01, velBright: 0.6, spread: 0.3, vel: 0.8, level: 0.5 } }),
  };
  const kind = one(Object.keys(kinds));
  return Object.assign({ format: "rk-sound-1", voices: 12, kind }, kinds[kind]());
}
function soundOf(code) { return (sounds[code] ||= { turn: 0, id: null, patch: throwSound(code, 0) }); }
// Notes already ringing keep the sound they started with: a sound goes into the next of eight places, not over the last one.
function ready(code) {
  const s = soundOf(code), rk = Audio.rk;
  if (rk && !s.id) { const id = "ticker-" + (slot = (slot + 1) % 8); for (const o of Object.values(sounds)) if (o.id === id) o.id = null; s.id = id; rk.loadInstrument({ ...s.patch, id }); }
  return s.id;
}
let wired = false;
function sound() {
  const rk = Audio.rk; if (!rk) return null;
  if (!wired) {
    wired = true;
    // The same room as rings: a small room, a short plate, a dotted-eighth delay in time, light tape.
    rk.master.tempo(st.bpm);
    rk.master.delay({ sync: 0.75, feedback: 0.34, tone: 2400, pingpong: 0.5, level: 1 });
    rk.master.reverb({ size: 0.8, decay: 1.3, damp: 5000, level: 1 });
    rk.master.tape({ drive: 0.2, wow: 0.08, flutter: 0.04 });
    rk.strip(STRIP).sends({ room: 0.18, reverb: 0.16, delay: 0.2 });
  }
  return rk;
}
// A hard note rings on into the next, a soft one is let go early.
function play(i, bead, vel, when) {
  const rk = sound(); if (!rk) return;
  rk.note({ strip: STRIP, instrument: ready(st.code), pitch: pitchOf(notes[i].deg, bead), velocity: vel, duration: sixteenth() / Math.max(0.3, speed) * (0.45 + 0.75 * vel) * Math.min(3, bead.every), pan: (i / (st.steps - 1) - 0.5) * 0.8, when });
}

// ---------- the clock ----------
const sixteenth = () => 60 / st.bpm / 4;
const wall = () => performance.now() / 1000;
const clock = () => (Audio.running ? Audio.ctx.currentTime : wall());
// Tilt changes how fast the clock runs, and nothing else: the notes keep their pitch. `beat` is where the music has got to, in
// seconds at normal speed, and `nextAt` is where the next step falls in it.
let speed = 1, beat = 0, read = 0, held = 0;   // read: when the clock was last read. held: since when the speed has been steady
let pulse = 0, nextAt = 0, onAudio = false, waitUntil = 0, due = [];
const at = BEADS.map(() => -1);          // the step each bead is on
// How hard: the accents are a polymeter that evolves (accents.js), and the price itself picks what comes next. On top of that,
// the further the price moved to reach a step, the harder that step is played.
let accents = Accents.make();
const inFigures = (i) => Math.round(priceAt(i / (st.steps - 1)) * 10 ** places());   // the price at a step, without its point
const force = (bead, lean, i) => { const [lo, hi] = bead.loud; return lo + (hi - lo) * clamp((lean - 0.3) / 0.7 + 0.16 * notes[i].move - 0.04, 0, 1); };
function start() { st.playing = true; pulse = 0; accents = Accents.make(); at.fill(-1); due = []; onAudio = Audio.running; waitUntil = wall() + 1.5; begin(); showPlay(); }
const begin = () => { read = clock(); beat = 0; nextAt = 0.05; };
function stop() { st.playing = false; due = []; if (Audio.rk) Audio.rk.allNotesOff(STRIP); showPlay(); }
function tick() {
  if (!st.playing || document.hidden) return;
  // The first press also starts the sound engine: give it a moment, so the first note is heard and not only seen.
  if (!Audio.running && wall() < waitUntil) return;
  if (Audio.running !== onAudio) { onAudio = Audio.running; begin(); due = []; }
  const now = clock(), dt = now - read; read = now;
  turn(now, dt); beat += dt * speed;
  if (nextAt < beat - 0.03) nextAt = beat + 0.05;   // after the page has slept
  while (nextAt < beat + LOOKAHEAD * speed) {
    const when = now + (nextAt - beat) / speed;
    const lean = accents.lean(pulse, inFigures(Math.max(0, at[0])));
    for (let k = 0; k < st.beads; k++) {
      const b = BEADS[k]; if (pulse % b.every) continue;
      at[k] = (at[k] + 1) % st.steps;
      const vel = force(b, lean, at[k]);
      if (onAudio) play(at[k], b, vel, when);
      due.push({ when, k, i: at[k], vel });
    }
    pulse++; nextAt += sixteenth();
  }
}
// The echo keeps time with the clock, but only once the speed has settled: moving it bends what is in it.
let echoAt = 1;
function turn(now, dt) {
  const want = Tilt.speed; let to = speed + (want - speed) * (1 - Math.exp(-dt / Tilt.MOTOR));
  if (Math.abs(want - to) < 0.003 || (to < 0.05 && want === 0)) to = want;
  if (Math.abs(to - speed) > 0.002) held = now;
  speed = to;
  if (now - held > 0.4 && speed > 0.3 && Math.abs(speed - echoAt) > 0.01 && Audio.rk) Audio.rk.master.tempo(st.bpm * (echoAt = speed));
}
setInterval(tick, 25);

// ---------- the string ----------
const canvas = $("canvas"), g2 = canvas.getContext("2d"), box = $("graph"), plot = $("plot");
let W = 0, H = 0; const PAD = 20;
const base = new Float32Array(N).fill(0.5), u = new Float32Array(N), v = new Float32Array(N);   // resting height (0 to 1), and how far it is off it in pixels
const beads = BEADS.map(() => ({ i: 0, x: null, h: 0.5, big: 0.5 }));   // big: how hard it last played, falling back to the middle
const xOf = (p) => PAD + p * (W - 2 * PAD), yOf = (h) => H - PAD - h * (H - 2 * PAD);
const stepX = (i) => xOf(i / (st.steps - 1));
new ResizeObserver(() => { W = plot.clientWidth; H = plot.clientHeight; const q = Math.min(3, devicePixelRatio || 1); canvas.width = W * q; canvas.height = H * q; g2.setTransform(q, 0, 0, q, 0, 0); }).observe(plot);
function pluck(p, amp) { if (calm.matches) return; const c = p * (N - 1); for (let j = 1; j < N - 1; j++) v[j] += amp * Math.exp(-(((j - c) / 7) ** 2)); }

let lastDraw = 0;
function draw() {
  requestAnimationFrame(draw);
  const t = wall(), dt = Math.min(0.1, t - lastDraw); lastDraw = t; if (!W) return;
  // Beads and glows follow the sound as it leaves the speaker, not when it was planned.
  const heard = clock() - (onAudio ? (Audio.rk.latency || 0) + (Audio.ctx.outputLatency || 0) : 0);
  while (due.length && due[0].when <= heard) {
    const e = due.shift(); if (e.i >= st.steps) continue;
    beads[e.k].i = e.i; beads[e.k].big = e.vel; heardNote(e.i, BEADS[e.k], e.vel); pluck(e.i / (st.steps - 1), (e.k ? 2.6 : 4) * e.vel);
  }
  // The line eases to a new currency or span, then rings about where it rests.
  const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 11);
  for (let j = 0; j < N; j++) base[j] += (heightOf(priceAt(j / (N - 1))) - base[j]) * ease;
  for (let n = Math.max(1, Math.round(dt * 120)); n--;) {
    for (let j = 1; j < N - 1; j++) v[j] += 0.38 * (u[j - 1] + u[j + 1] - 2 * u[j]);
    for (let j = 1; j < N - 1; j++) { v[j] = (v[j] - 0.02 * u[j]) * 0.982; u[j] += v[j] * 0.33; }
  }
  if (finger && !calm.matches) {
    const c = finger.p * (N - 1), pull = clamp(finger.y - yOf(base[Math.round(c)]), -30, 30);
    for (let j = 1; j < N - 1; j++) { const w = Math.exp(-(((j - c) / 12) ** 2)); u[j] = u[j] * (1 - w) + pull * w; v[j] *= 1 - w; }
  }

  picker.draw();
  const c = theme(); g2.clearRect(0, 0, W, H); g2.lineCap = g2.lineJoin = "round";
  g2.strokeStyle = c.fg; g2.lineWidth = finger ? 2 : 1.5; g2.beginPath();
  for (let j = 0; j < N; j++) g2.lineTo(xOf(j / (N - 1)), yOf(base[j]) + u[j]);
  g2.stroke();
  // Each step's note: a short bar at the height of the nearest note, off the line by as much as it was moved.
  const half = clamp((W - 2 * PAD) / st.steps * 0.28, 3, 14);
  notes.forEach((n, i) => {
    n.glow *= Math.exp(-dt * 6); const x = stepX(i), y = yOf(n.h);
    g2.strokeStyle = n.glow > 0.15 ? c.fg : c.dim; g2.lineWidth = 2 + 2 * n.glow; g2.beginPath(); g2.moveTo(x - half, y); g2.lineTo(x + half, y); g2.stroke();
  });
  for (let k = st.beads - 1; k >= 0; k--) {
    const b = beads[k], n = notes[Math.min(b.i, st.steps - 1)], x = stepX(Math.min(b.i, st.steps - 1));
    const jump = b.x === null || calm.matches || x < b.x - 1, f = 1 - Math.exp(-dt * 32);   // back to the start is a jump, not a slide
    b.x = jump ? x : b.x + (x - b.x) * f; b.h = jump ? n.h : b.h + (n.h - b.h) * f;
    const y = yOf(b.h), r = (k ? 5 : 8) * (0.6 + 0.8 * b.big); b.big += (0.5 - b.big) * (1 - Math.exp(-dt * 5));
    g2.fillStyle = c.bg; g2.beginPath(); g2.arc(b.x, y, r + 3, 0, 7); g2.fill();
    g2.beginPath(); g2.arc(b.x, y, r, 0, 7);
    if (k) { g2.strokeStyle = c.fg; g2.lineWidth = 2; g2.stroke(); } else { g2.fillStyle = c.spot; g2.fill(); }
  }
}

// ---------- hands on the line ----------
let finger = null, touched = false;
const where = (e) => { const r = canvas.getBoundingClientRect(); return { p: clamp((e.clientX - r.left - PAD) / (W - 2 * PAD), 0, 1), y: e.clientY - r.top }; };
const stepAt = (p) => Math.round(p * (st.steps - 1));
function heardNote(i, bead, vel) { notes[i].glow = 0.4 + 0.8 * vel; picker.answer(pitchOf(notes[i].deg, bead) - ROOT, box.getBoundingClientRect().top + yOf(notes[i].h)); }
function touch(i, vel) { play(i, BEADS[0], vel); heardNote(i, BEADS[0], vel); }
box.addEventListener("pointerdown", (e) => {
  if (finger || picker.open || (e.pointerType === "mouse" && e.button)) return;   // a tap outside the pop-up only closes it
  touched = true; try { box.setPointerCapture(e.pointerId); } catch (x) {}
  finger = { id: e.pointerId, t: wall(), fast: 1, ...where(e) }; finger.i = stepAt(finger.p); touch(finger.i, 0.75); pluck(finger.p, 3);
});
box.addEventListener("pointermove", (e) => {
  if (!finger || e.pointerId !== finger.id) return;
  // The faster the finger, the harder it plays.
  const w = where(e), to = stepAt(w.p), dir = Math.sign(to - finger.i), t = wall(), fast = Math.abs(w.p - finger.p) / Math.max(0.004, t - finger.t);
  finger.fast += (fast - finger.fast) * 0.4;
  while (finger.i !== to) { finger.i += dir; touch(finger.i, clamp(0.35 + 0.3 * finger.fast, 0.35, 1)); }
  finger.t = t; finger.p = w.p; finger.y = w.y;
});
const lift = (e) => { if (finger && e.pointerId === finger.id) finger = null; };
box.addEventListener("pointerup", lift); box.addEventListener("pointercancel", lift); box.addEventListener("lostpointercapture", lift);

// ---------- controls ----------
const fmt = (n, dp) => n.toLocaleString("en-NZ", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const day = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const latest = () => data.rates[st.code][data.days.length - 1];
const places = () => clamp(3 - Math.floor(Math.log10(latest())), 0, 5);   // four figures, whatever the currency
function refresh() {
  slice(); cutNotes();
  const dp = places();
  $("code").textContent = st.code.toLowerCase(); $("name").textContent = NAMES[st.code] || st.code;
  $("high").textContent = fmt(view.hi, dp); $("low").textContent = fmt(view.lo, dp);
  $("from").textContent = day(view.from); $("to").textContent = day(view.to);
  $("steps").textContent = st.steps;
  box.setAttribute("aria-label", `What 1 New Zealand dollar buys in ${NAMES[st.code] || st.code}, ${day(view.from)} to ${day(view.to)}: from ${fmt(view.prices[0], dp)} to ${fmt(latest(), dp)}, lowest ${fmt(view.lo, dp)}, highest ${fmt(view.hi, dp)}. Played as ${st.steps} notes.`);
}
function showPlay() { const b = $("play"); b.querySelector("rk-symbol").setAttribute("name", st.playing ? "pause" : "play"); b.querySelector("span").textContent = st.playing ? "pause" : "play"; }
function go(by) {   // a currency has its own sound; the page steps to the next colour with it, and back again
  touched = true; st.code = codes[(codes.indexOf(st.code) + by + codes.length) % codes.length]; setTheme(themeIndex + by); refresh(); ready(st.code);
  $("say").textContent = `${NAMES[st.code] || st.code}. 1 New Zealand dollar buys ${fmt(latest(), places())}.`;
  if (!st.playing) touch(0, 0.6);
}
function setSteps(n) { n = clamp(n, 2, 32); if (n === st.steps) return; st.steps = n; at.forEach((a, k) => (at[k] = a % n)); refresh(); }
function reroll() { const s = soundOf(st.code); s.turn++; s.patch = throwSound(st.code, s.turn); s.id = null; ready(st.code); $("say").textContent = "New sound."; if (!st.playing) notes.slice(0, 5).forEach((n, i) => play(i, BEADS[0], 0.65, Audio.running ? Audio.ctx.currentTime + 0.05 + i * sixteenth() : undefined)); }

// Doors: one of a few words. Arrow keys move between them, as radio buttons do.
function doors(el, names, get, set) {
  const paint = () => [...el.children].forEach((b, i) => { const on = i === get(); b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; });
  names.forEach((name, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.textContent = name; b.addEventListener("click", () => { set(i); paint(); }); el.appendChild(b); });
  el.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return;
    e.preventDefault(); e.stopPropagation(); set((get() + by + names.length) % names.length); paint(); el.children[get()].focus();
  });
  paint();
}
function number(less, out, more, key, lo, hi, done) {
  const set = (n) => { st[key] = clamp(n, lo, hi); $(out).textContent = st[key]; done(); };
  $(less).addEventListener("click", () => set(st[key] - 1)); $(more).addEventListener("click", () => set(st[key] + 1)); $(out).textContent = st[key];
}
doors($("ranges"), RANGES.map((r) => r[0]), () => st.range, (i) => { st.range = i; refresh(); });
// The scale's creature and its pop-up: scale-picker.js. Playing, the line goes on in the new scale. Still, you hear it climb once.
let climb = 0;
const picker = ScalePicker.mount({ button: $("who"), start: "pent minor", choose: (s) => {
  touched = true; st.scale = s.scale; refresh(); $("say").textContent = `Scale: ${s.name}.`; clearTimeout(climb);
  let n = 0; const next = () => { const rk = sound(), note = Scales.pitch(st.scale, n); if (rk) rk.note({ strip: STRIP, instrument: ready(st.code), pitch: ROOT + note, velocity: 0.6, duration: 0.15, pan: (n / st.scale.length - 0.5) * 0.6 }); picker.answer(note, innerHeight / 2); if (++n <= st.scale.length && !st.playing) climb = setTimeout(next, 130); };
  if (!st.playing) next();
} });
number("oct-less", "octaves", "oct-more", "octaves", 1, 3, refresh);
number("bead-less", "beads", "bead-more", "beads", 1, BEADS.length, () => { for (let k = st.beads; k < BEADS.length; k++) { at[k] = -1; beads[k].x = null; beads[k].i = 0; } });
// The other currencies stay out of the way until the unit is pressed; a press anywhere else, or escape, puts them back.
const unit = $("unit"), pick = $("pick");
function showPick(on) { if (!on && pick.contains(document.activeElement)) unit.focus({ preventScroll: true }); pick.hidden = !on; unit.setAttribute("aria-expanded", on); }
unit.addEventListener("click", () => showPick(pick.hidden));
document.addEventListener("pointerdown", (e) => { if (!pick.hidden && !$("head").contains(e.target)) showPick(false); });
$("prev").addEventListener("click", () => go(-1)); $("next").addEventListener("click", () => go(1));
$("fewer").addEventListener("click", () => setSteps(st.steps - 1)); $("more").addEventListener("click", () => setSteps(st.steps + 1));
$("reroll").addEventListener("click", reroll);
$("play").addEventListener("click", () => { touched = true; st.playing ? stop() : start(); });
const tempo = $("tempo");
function setTempo() { st.bpm = +tempo.value; $("bpm").textContent = st.bpm; tempo.style.setProperty("--at", ((st.bpm - tempo.min) / (tempo.max - tempo.min)) * 100 + "%"); document.documentElement.style.setProperty("--rk-bpm", st.bpm); if (Audio.rk) Audio.rk.master.tempo(st.bpm * echoAt); }
tempo.value = st.bpm; tempo.addEventListener("input", setTempo); setTempo();
const sheet = $("sheet");
let byKey = false;
$("tune").addEventListener("click", (e) => { byKey = e.detail === 0; sheet.showModal(); }); $("done").addEventListener("click", () => sheet.close());
sheet.addEventListener("close", () => { if (byKey) $("tune").focus({ preventScroll: true }); });   // Safari does not give focus back by itself. After a tap it would only leave a box round the button
sheet.addEventListener("click", (e) => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) sheet.close(); } });
window.addEventListener("keydown", (e) => {
  if (sheet.open || e.metaKey || e.ctrlKey || e.altKey) return;
  const onButton = e.target.closest && e.target.closest("button, a, input");
  if (e.key === " " && !onButton) { e.preventDefault(); if (!e.repeat) $("play").click(); }
  else if (e.key === "Escape") showPick(false);
  else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1);
  else if (e.key === "ArrowUp") { e.preventDefault(); setSteps(st.steps + 1); } else if (e.key === "ArrowDown") { e.preventDefault(); setSteps(st.steps - 1); }
  else if (e.key === "n" && !e.repeat) reroll();
});

chrome(); Tilt.mount(document.querySelector(".tk-controls"), { playing: () => st.playing });
refresh(); requestAnimationFrame(draw); topUp();
// No instructions: until someone touches it, the line shows that it is a string.
for (const ms of [1100, 9000]) setTimeout(() => { if (!touched) pluck(0.5, 5); }, ms);
})();
