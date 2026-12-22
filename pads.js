// pads: eight pads to finger drum on, four along the top and four along the bottom, made for a phone on its side.
//
// The left hand has the kick and snare under one finger and the tom and clap under the next. The right hand has the hats
// under one finger and the tones under the next: a double bass below, a vibraphone above. A tone pad is four notes side by
// side. The bass has the first four of the creature's scale and the vibraphone goes on from there, so every scale is
// heard whole. What each sound looks like is in characters.js, which shapes uses too.
//
// Held upright, the pads lie on their side, so the phone has to be turned to read them. That works with the phone's
// rotation locked as well. Until the first hit they swing over now and then, to show which way.
//
// To answer fast, a press goes to the sound engine before anything else happens, and nothing else on the page hears it.
// pads.html?ms shows where the time goes.

// ---------- the kit: change the sounds here ----------
// `level` evens out the engine's light quality, in which hats and claps are louder. Pads in one choke group cut each other
// off; a pad alone in its group cuts off its own last hit. A tone pad has `from`, the first of its four notes, `up` in
// semitones, and `look`, the character it starts from (characters.js).
const KIT = [
  { what: "clap", pad: 39, choke: 4, pan: -0.3, level: 0.74 }, { what: "snare", pad: 38, choke: 2, level: 0.95 }, { what: "open", pad: 46, choke: 1, vel: 0.7, pan: 0.3, level: 0.69 }, { tone: "vibes", from: 4, up: 24, look: 12 },
  { what: "low", pad: 45, choke: 5, vel: 0.8, pan: -0.3 }, { what: "kick", pad: 36, choke: 3 }, { what: "hat", pad: 42, choke: 1, vel: 0.85, pan: 0.3, level: 0.67 }, { tone: "upright-bass", from: 0, up: 0, look: 0 },
];
const D2 = 38, COLS = 4, ROWS = 2, NOTES = 4;
// Keys by where they are, not by the letter on them. The tones have a key for each note.
const CODES = { KeyE: [0], KeyR: [1], KeyU: [2], KeyI: [3, 0], KeyO: [3, 1], KeyP: [3, 2], BracketLeft: [3, 3], KeyD: [4], KeyF: [5], KeyJ: [6], KeyK: [7, 0], KeyL: [7, 1], Semicolon: [7, 2], Quote: [7, 3] };

let picker, notes = Scales.named("pent minor").scale, climb = 0;   // the creature and its pop-up: scale-picker.js
const above = (n) => Scales.pitch(notes, n);                        // the nth note, in semitones above D2
const seconds = () => performance.now() / 1000;
const $ = (id) => document.getElementById(id);

// ---------- sound: the drums on strip 1, the double bass on strip 2, the bars on the site's own ----------
// Light quality answers 0.9 ms sooner and takes half the processor time.
Object.assign(RK_SOUND_OPTIONS, { strips: 3, quality: "light" });
{
  // Once sound is running, a press has nothing to unlock.
  const start = Audio.unlock; let first = true;
  Audio.unlock = function () {
    if (this.running) return this.ctx;
    const ctx = start.call(this), rk = this.rk;
    if (first && rk) {
      first = false;
      // The open hat rings for longer than the preset's, so there is something to cut off.
      rk.loadPreset("boom-bap-kit").then((kit) => rk.loadInstrument({ ...kit, pads: kit.pads.map((p) => {
        const own = KIT.find((k) => k.pad === p.note); if (!own) return p;
        return { ...p, choke: own.choke, drum: { ...p.drum, level: p.drum.level * (own.level || 1), ...(p.note === 46 ? { ndecay: 0.9 } : {}) } };
      }) }));
      rk.strip(1).use("boom-bap-kit");
      rk.loadPreset("upright-bass"); rk.strip(2).use("upright-bass");
    }
    return ctx;
  };
}
Audio.unlock();   // load now, so that the first tap has only to switch it on
addEventListener("pointerup", () => { if (Audio.rk) Audio.rk.unlock(); }, true);   // after a phone call, say

function ring(i, zone, vel, when) {
  const rk = Audio.rk, k = KIT[i]; if (!rk) return;
  if (k.pad) { rk.note({ strip: 1, instrument: "boom-bap-kit", pitch: k.pad, velocity: Math.sqrt(vel * (k.vel || 1)), pan: k.pan || 0, when }); return; }
  const pitch = D2 + k.up + above(k.from + zone);
  if (k.tone === "vibes") Audio.bell(440 * 2 ** ((pitch - 69) / 12), vel, 1.6, 0.3, when, 0.1 + zone * 0.12);
  else rk.note({ strip: 2, instrument: k.tone, pitch, velocity: Math.sqrt(vel), when });
}

// ---------- the stage: the pads' own space, W by H, wider than it is tall. Upright, it is laid on its side ----------
let W = 1, H = 1, midX = 0, midY = 0, upright = false, pw = 1, ph = 1, small = 1;   // small: how far it shrinks to fit upright, before it swings
const GAP = 12;
function layout() {
  upright = width < 600 && height > width;
  const who = $("who").getBoundingClientRect(), left = upright ? GAP : who.right + 4, top = upright ? who.bottom + GAP : barH + GAP + 2, w = width - GAP - left, h = height - GAP - top;
  [W, H] = upright ? [h, w] : [w, h]; midX = left + w / 2; midY = top + h / 2; pw = W / COLS; ph = H / ROWS; small = Math.min(1, w / W);
  wake(400);
}
// From the screen to a pad. A finger just over the edge still counts.
function under(x, y) {
  const dx = x - midX, dy = y - midY, u = (upright ? dy : dx) + W / 2, v = (upright ? -dx : dy) + H / 2;
  if (u < -GAP || u > W + GAP || v < -GAP || v > H + GAP) return null;
  const c = constrain(Math.floor(u / pw), 0, COLS - 1), i = constrain(Math.floor(v / ph), 0, ROWS - 1) * COLS + c;
  return { i, zone: KIT[i].tone ? constrain(Math.floor(((u - c * pw) / pw) * NOTES), 0, NOTES - 1) : 0 };
}
const at = (i, zone) => ({ x: ((i % COLS) + (KIT[i].tone ? (zone + 0.5) / NOTES : 0.5)) * pw, y: (Math.floor(i / COLS) + 0.5) * ph });

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves, and it costs time a finger could be waiting for
  canvas = createCanvas(windowWidth, windowHeight).elt; canvas.setAttribute("aria-hidden", "true");
  chrome();
  picker = ScalePicker.mount({ button: $("who"), start: "pent minor", choose: (s) => {
    notes = s.scale; anims = anims.filter((a) => a.choke); wake(400);
    // A loop goes on in the new scale. Without one, you hear it climb.
    clearTimeout(climb); let n = 0; const next = () => { const i = n < NOTES ? 7 : 3; ring(i, n % NOTES, 0.6); show(i, n % NOTES, 0.6); if (++n < 2 * NOTES) climb = setTimeout(next, 130); };
    if (loop.state === "off") next();
  } });
  layout(); hands(); told();
}
let canvas;
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

// ---------- hands ----------
const held = new Map();   // finger or key -> the pad it is on
const timeOf = (e) => { const t = e.timeStamp / 1000, n = seconds(); return Math.abs(n - t) < 0.2 ? t : n; };   // when the finger landed, not when we heard of it
function hit(i, zone, who, e) {
  ring(i, zone, 0.8);
  if (ms) ms.push(performance.now() - e.timeStamp);
  held.set(who, i); show(i, zone, 0.8); record(i, zone, timeOf(e)); touched = true;
}
function hands() {
  // Every finger is its own press. Listening before the page does (capture) and stopping there keeps the way clear.
  const menu = $("set");
  addEventListener("pointerdown", (e) => {
    if (e.target !== canvas || picker.open || menu.matches(":popover-open")) return;   // a tap beside a pop-up only closes it
    const p = under(e.clientX, e.clientY); if (!p) return;
    clearTimeout(climb); hit(p.i, p.zone, e.pointerId, e);
    if (Audio.running) e.stopImmediatePropagation();
  }, true);
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (held.delete(e.pointerId)) wake(200); }, true);
  // No double tap, no magnifier, no made-up mouse clicks. Only once sound is on: until then the browser has to see the tap.
  canvas.addEventListener("touchstart", (e) => { if (Audio.running && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === " " || e.key === "Enter") && e.target.matches("button:focus-visible, a:focus-visible, input:focus-visible")) return;   // it presses what the keyboard is on
    if (e.key === " ") { e.preventDefault(); if (!e.repeat) nextTheme(); return; }
    if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) pedal(timeOf(e)); return; }
    if (e.key === "Backspace") { e.preventDefault(); clearLoop(); return; }
    const k = CODES[e.code]; if (!k) return;
    e.preventDefault(); if (!e.repeat && !held.has(e.code)) hit(k[0], k[1] || 0, e.code, e);
  });
  addEventListener("keyup", (e) => { if (held.delete(e.code)) wake(200); });
  addEventListener("blur", () => { held.clear(); wake(200); });
  // The pedal answers the finger landing, so a loop closes on the beat. A click with no finger is a keyboard or a screen reader.
  $("pedal").addEventListener("pointerdown", (e) => pedal(timeOf(e)));
  $("pedal").addEventListener("click", (e) => { if (!e.detail) pedal(timeOf(e)); });
  $("clear").addEventListener("click", clearLoop);
}

// ---------- loop pedal: once to record, again to close the loop, then on and off to add to it ----------
// What it plays is sent to the engine a little ahead with the exact time, so it keeps the feel you played and does not wait for a frame.
let loop = { state: "off" }, gap = null;   // gap: the engine's clock less the page's
const AHEAD = 0.12;
function pedal(t) {
  if (loop.state === "off") loop = { state: "rec", start: t, len: 0, events: [], sent: 0 };
  else if (loop.state === "rec") { loop.len = Math.max(0.4, t - loop.start); loop.sent = loop.start + loop.len; loop.state = "play"; loop.timer = setInterval(send, 25); send(); }
  else loop.state = loop.state === "play" ? "dub" : "play";
  told(); wake(400);
}
function clearLoop() { clearInterval(loop.timer); loop = { state: "off" }; cues = []; told(); wake(400); }
function record(i, zone, t) {
  if (loop.state === "rec") loop.events.push({ i, zone, at: Math.max(0, t - loop.start) });
  else if (loop.state === "dub") loop.events.push({ i, zone, at: (t - loop.start) % loop.len });
}
let cues = [];   // what the loop has sent and the eye has yet to see
function send() {
  if (!Audio.running) return;
  const t = seconds(), g = Audio.rk.now() - t; gap = gap === null || Math.abs(g - gap) > 0.03 ? g : gap + (g - gap) * 0.05;
  const from = Math.max(loop.sent, t - 0.03), to = t + AHEAD;
  for (const e of loop.events) for (let due = loop.start + e.at + Math.ceil((from - loop.start - e.at) / loop.len) * loop.len; due < to; due += loop.len) { ring(e.i, e.zone, 0.65, due + gap); cues.push({ ...e, due }); }
  loop.sent = to;
}
function told() {
  const [word, say] = { off: ["loop", "record a loop"], rec: ["close", "close the loop"], play: ["add", "add to the loop"], dub: ["done", "stop adding"] }[loop.state], b = $("pedal");
  b.textContent = word; b.setAttribute("aria-label", say); b.toggleAttribute("data-on", loop.state === "rec" || loop.state === "dub"); $("clear").hidden = loop.state === "off";
  $("told").textContent = { off: "", rec: "recording", play: "loop playing", dub: "adding to the loop" }[loop.state];
}

// ---------- what you see ----------
let anims = [], side = 1, awake = 0, moving = false, touched = false;   // moving: something on the stage has not finished
const wake = (forMs) => { awake = Math.max(awake, performance.now() + forMs); };   // nothing is drawn while nothing moves
document.addEventListener("rk-field", () => wake(400));
if (document.fonts) document.fonts.ready.then(() => wake(200));
const edges = new Map();   // "row col across?" -> when that side of a pad was struck, and which way it goes
function show(i, zone, vel) {
  const k = KIT[i], what = k.tone ? k.look + zone : k.what, now = millis(), r = Math.floor(i / COLS), c = i % COLS;
  anims = anims.filter((a) => a.what !== what);   // struck again, it starts again; cut off by another sound, it shuts
  if (k.choke) for (const a of anims) if (a.choke === k.choke && !a.cut) a.cut = now;
  side = -side;
  anims.push({ what, i, zone, choke: k.choke, place: k.tone && placeOf(k.from + zone), t0: now, life: lifeOf(what) * 1000, loud: Math.sqrt(vel / 0.8), side, ...at(i, zone) });
  for (const [key, way] of [[`${r} ${c} h`, -1], [`${r + 1} ${c} h`, 1], [`${r} ${c} v`, -1], [`${r} ${c + 1} v`, 1]]) edges.set(key, { t0: now, by: way * 7 * vel });
  if (k.tone && picker) picker.answer(above(k.from + zone), upright ? midY - W / 2 + at(i, zone).x : midY - H / 2 + at(i, zone).y);
  wake(400);
}
const swing = (key, now) => { const e = edges.get(key); if (!e) return 0; const t = (now - e.t0) / 1000; if (t > 0.8 || calm.matches) { edges.delete(key); return 0; } return e.by * Math.cos(t * 75) * Math.exp(-t * 7); };

// Upright and not yet played: the pads stand the right way up, small, then swing on to their side. Three times, then they stay.
const SHOWN = 1100, SWING = 550, REST = 3200;
let since = 0;
function turned(now) {
  if (!upright) { since = 0; return 0; }
  if (touched || calm.matches) return 1;
  since ||= now; const t = now - since, turn = t % (SHOWN + SWING + REST);
  if (t > 3 * (SHOWN + SWING + REST)) return 1;
  moving = true;
  const p = constrain((turn - SHOWN) / SWING, 0, 1), back = constrain((turn - (SHOWN + SWING + REST - 350)) / 350, 0, 1);
  return (1 - (1 - p) ** 3) * (t < 2 * (SHOWN + SWING + REST) ? 1 - back * back : 1);
}

function draw() {
  const began = performance.now(), t = began / 1000;
  while (cues.length) { const n = cues.findIndex((c) => c.due <= t); if (n < 0) break; const [c] = cues.splice(n, 1); show(c.i, c.zone, 0.65); }
  if (began > awake && !moving) return;
  const now = millis(), ink = theme().fg, faint = theme().line;
  moving = loop.state !== "off"; background(theme().bg); picker.draw();
  anims = anims.filter((a) => now - a.t0 < a.life && !(a.cut && now - a.cut > SHUT));

  push();
  const turn = turned(now); translate(midX, midY); rotate(turn * HALF_PI); scale(small + (1 - small) * (upright ? turn : 1)); translate(-W / 2, -H / 2);
  // A pad fills while a finger is on it, or for a moment when the loop plays it.
  noStroke(); fill(faint); rectMode(CORNER);
  const down = new Set(held.values()); for (const a of anims) if (now - a.t0 < 90) down.add(a.i);
  for (const i of down) rect((i % COLS) * pw, Math.floor(i / COLS) * ph, pw, ph);
  resting(faint, down);
  grid(ink, faint, now);
  const S = Math.min(pw, ph) * 1.75;
  for (const a of [...anims].sort((a, b) => !!a.choke - !!b.choke)) drawCharacter(a, (now - a.t0) / 1000, a.cut ? (now - a.cut) / SHUT : 0, S);
  if (loop.state !== "off") loopBead(t, ink, now);
  pop(); if (anims.length || edges.size) moving = true;
  if (ms) ms.frame(performance.now() - began);
}

// Who lives where: each pad's character, asleep, until it is struck.
const POSE = { kick: 0.9, snare: 0.9, hat: 0.03, open: 0.12, clap: 0.03, low: 0.9, high: 0.9, shaker: 0 };
function resting(faint, down) {
  const S = Math.min(pw, ph) * 1.3, busy = new Set(anims.map((a) => a.i + " " + a.zone));
  KIT.forEach((k, i) => {
    const c = down.has(i) ? theme().bg : faint;
    for (let z = 0; z < (k.tone ? NOTES : 1); z++) {
      if (busy.has(i + " " + z)) continue;
      const p = at(i, z); push(); translate(p.x, p.y);
      if (k.tone) { const R = Math.min(pw / NOTES, ph) * (k.look ? 0.27 : 0.33); if (k.look) lines(c, 3); else { fill(c); noStroke(); } trace(FORMS[placeOf(k.from + z)], R); }
      else DRUMMERS[k.what](POSE[k.what], 0, S, c, k.what === "clap" ? c : down.has(i) ? faint : theme().bg, 0);
      pop();
    }
  });
}
// The lines between the pads are strings: the four round a pad ring when it is struck.
function grid(ink, faint, now) {
  lines(faint, 1.5);
  KIT.forEach((k, i) => { if (k.tone) for (let z = 1; z < NOTES; z++) { const x = ((i % COLS) + z / NOTES) * pw, y = Math.floor(i / COLS) * ph; line(x, y + ph * 0.12, x, y + ph * 0.88); } });
  lines(ink, 2);
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const x = c * pw, y = r * ph;
    if (c < COLS) { const d = swing(`${r} ${c} h`, now); if (d) bow(x, y, x + pw, y, 0, d); else line(x, y, x + pw, y); }
    if (r < ROWS) { const d = swing(`${r} ${c} v`, now); if (d) bow(x, y, x, y + ph, d, 0); else line(x, y, x, y + ph); }
  }
}
function bow(x, y, a, b, dx, dy) { beginShape(); vertex(x, y); quadraticVertex((x + a) / 2 + dx * 2, (y + b) / 2 + dy * 2, a, b); endShape(); }
// The loop is the string between the rows: a bead for where it is, a dot for each hit, on the side of the row it is in.
function loopBead(t, ink, now) {
  const part = loop.len ? ((((t - loop.start) % loop.len) + loop.len) % loop.len) / loop.len : 0, x = part * W, c = Math.min(COLS - 1, Math.floor(x / pw)), f = x / pw - c;
  if (loop.len) for (const e of loop.events) bead((e.at / loop.len) * W, H / 2 + (e.i < COLS ? -8 : 8), 5, ink);
  bead(x, H / 2 + 4 * f * (1 - f) * swing(`1 ${c} h`, now), 15, theme().spot);
}

// ---------- pads.html?ms: how long it takes ----------
const ms = new URLSearchParams(location.search).has("ms") && (() => {
  const box = Object.assign(document.createElement("p"), { id: "ms", className: "rk-figure" }), list = [], frames = []; document.body.append(box);
  const mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : 0);
  setInterval(() => {
    const rk = Audio.rk, c = rk && rk.context, n = (x) => (x * 1000 || 0).toFixed(1), out = c ? c.outputLatency || c.baseLatency || 0 : 0;
    box.textContent = `touch ${mid(list).toFixed(1)} (worst ${Math.max(0, ...list).toFixed(1)})  engine ${n(rk && rk.latency)}  phone ${n(out)}\nframe ${mid(frames).toFixed(1)} (worst ${Math.max(0, ...frames).toFixed(1)})  ${rk ? rk.quality || "" : ""} ${c ? c.sampleRate + " " + c.state : ""}`;
  }, 500);
  return { push(x) { list.push(x); if (list.length > 40) list.shift(); }, frame(x) { frames.push(x); if (frames.length > 120) frames.shift(); } };
})();
