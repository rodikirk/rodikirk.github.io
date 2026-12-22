// pads: a drum kit and two tones to finger drum on, in four layouts (LAYS), made for a phone. The button with the layout's
// name goes to the next one. The page remembers the last, and pads.html?pads=thumbs opens on that one.
//
// A tone pad is four notes side by side. The double bass has the first four of the creature's scale and the vibraphone goes
// on from there, so every scale is heard whole. What each sound looks like is in characters.js, which shapes uses too.
//
// Hold the phone the other way from the layout and the pads lie on their side, so it has to be turned to read them. That
// works with the phone's rotation locked as well. Until the first hit they swing over now and then, to show which way.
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
const D2 = 38, NOTES = 4, CLAP = 0, SNARE = 1, OPEN = 2, VIBES = 3, LOW = 4, KICK = 5, HAT = 6, BASS = 7;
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

// ---------- layouts: where the pads are ----------
// The pads fill the stage with no gaps, so a finger always lands on one. A sound can have more than one pad.
// `lines` are the lines across, from 0 at the top to 1 at the bottom; `sag` is how far each hangs in the middle, as a finger's
// reach does. A row is a list of [sound, where it ends], from 0 at the left to 1 at the right.
const LAYS = {
  // Fingers, phone flat and on its side. Thumbs meet on the kick, index fingers on the snare, middle fingers on the hats.
  fingers: { lines: [0, 0.23, 0.6, 1], sag: [0, 0, 0.07, 0], track: 1, rows: [[[BASS, 0.5], [VIBES, 1]], [[OPEN, 0.13], [HAT, 0.33], [SNARE, 0.67], [HAT, 0.87], [OPEN, 1]], [[LOW, 0.17], [KICK, 0.83], [CLAP, 1]]] },
  // Thumbs, phone held in both hands. Each thumb has its main sound in the corner and two more round it.
  thumbs: { lines: [0, 0.25], sag: [0, 0], track: 1, rows: [[[BASS, 0.5], [VIBES, 1]]], fans: [[KICK, SNARE, CLAP], [HAT, OPEN, LOW]] },
  // One hand, phone flat and upright: Yamaha's order, from the thumb up.
  upright: { tall: true, lines: [0, 0.11, 0.22, 0.42, 0.61, 0.74, 1], sag: [0, 0, 0, 0.02, 0.025, 0.025, 0], track: 2, rows: [[[VIBES, 1]], [[BASS, 1]], [[HAT, 0.34], [OPEN, 0.66], [HAT, 1]], [[SNARE, 1]], [[LOW, 0.5], [CLAP, 1]], [[KICK, 1]]] },
  // Four by two. The left hand has kick and snare, then tom and clap; the right has the hats, then the tones.
  grid: { lines: [0, 0.5, 1], sag: [0, 0, 0], track: 1, rows: [[[CLAP, 0.25], [SNARE, 0.5], [OPEN, 0.75], [VIBES, 1]], [[LOW, 0.25], [KICK, 0.5], [HAT, 0.75], [BASS, 1]]] },
};
const kept = () => { try { return localStorage.getItem("rk-pads"); } catch (e) { return null; } };
let lay = [new URLSearchParams(location.search).get("pads"), kept(), "upright"].find((n) => Object.hasOwn(LAYS, n));
let plates = [], strings = [], first = [], track = 0;   // the pads, the lines between them, each sound's first pad, the height the loop runs along

const BITS = 16, between = (a, b, f) => Array.from({ length: BITS + 1 }, (_, n) => f(a + ((b - a) * n) / BITS));
function build() {
  const L = LAYS[lay], Y = (r, x) => (L.lines[r] + L.sag[r] * 4 * x * (1 - x)) * H; plates = []; strings = [];
  const plate = (k, out, box) => plates.push({ k, out, box }), string = (pts, ...of) => strings.push({ pts, of });
  let above = [];   // the row before: [pad, from, to]
  L.rows.forEach((row, r) => {
    let x0 = 0; const here = row.map(([k, x1]) => {
      const x = x0, i = plates.length; x0 = x1;
      plate(k, [...between(x, x1, (u) => [u * W, Y(r, u)]), ...between(x1, x, (u) => [u * W, Y(r + 1, u)])], [x * W, Y(r, x), x1 * W, Y(r + 1, x)]);
      string([[x * W, Y(r, x)], [x * W, Y(r + 1, x)]], i, x ? i - 1 : i); if (x1 === 1) string([[W, Y(r, 1)], [W, Y(r + 1, 1)]], i);
      return [i, x, x1];
    });
    across(r, above, here); above = here;
  });
  if (L.fans) fans(L, Y, plate, string, above); else across(L.rows.length, above, []);
  // One line across, cut wherever a pad above or below it ends.
  function across(r, over, below) {
    const cuts = [...new Set([...over, ...below].flatMap((p) => [p[1], p[2]]))].sort((a, b) => a - b);
    for (let n = 1; n < cuts.length; n++) { const a = cuts[n - 1], b = cuts[n], m = (a + b) / 2; string(between(a, b, (u) => [u * W, Y(r, u)]), ...[...over, ...below].filter((p) => p[1] < m && p[2] > m).map((p) => p[0])); }
  }
  for (const p of plates) Object.assign(p, KIT[p.k].tone ? { x: (p.box[0] + p.box[2]) / 2, y: (p.box[1] + p.box[3]) / 2, r: (p.box[3] - p.box[1]) / 2 } : roomiest(p.out));
  first = KIT.map((_, k) => plates.findIndex((p) => p.k === k)); track = L.lines[L.track] * H;
}
// Below the top strip, a quarter of an oval in each corner, and what is left on each side in two.
function fans(L, Y, plate, string, over) {
  const top = Y(1, 0), h = H - top, mid = W / 2, a = mid * 0.52, b = h * 0.62, turn = 0.72, split = top + h * 0.4, base = plates.length;
  L.fans.forEach(([near, inner, outer], side) => {
    const X = (x) => (side ? W - x : x), arc = (from, to) => between(from, to, (q) => [X(a * Math.cos(q)), H - b * Math.sin(q)]), n = base + side * 3, other = base + (1 - side) * 3;
    plate(near, [[X(0), H], ...arc(0, Math.PI / 2)]);
    plate(inner, [...arc(0, turn), [X(mid), split], [X(mid), H]]);
    plate(outer, [...arc(turn, Math.PI / 2), [X(0), top], [X(mid), top], [X(mid), split]]);
    string(arc(0, turn), n, n + 1); string(arc(turn, Math.PI / 2), n, n + 2); string([arc(turn, turn)[0], [X(mid), split]], n + 1, n + 2);
    string([[X(0), H], [X(a), H]], n); string([[X(a), H], [X(mid), H]], n + 1); string([[X(0), H], [X(0), H - b]], n); string([[X(0), H - b], [X(0), top]], n + 2);
    string([[X(0), top], [X(mid), top]], over[side][0], n + 2);
    if (!side) { string([[mid, top], [mid, split]], n + 2, other + 2); string([[mid, split], [mid, H]], n + 1, other + 1); }
  });
}
const inside = (out, x, y) => { let c = false; for (let i = 0, j = out.length - 1; i < out.length; j = i++) { const [a, b] = out[i], [p, q] = out[j]; if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
const fromLine = (x, y, [a, b], [p, q]) => { const u = p - a, v = q - b, t = constrain(((x - a) * u + (y - b) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(x - a - t * u, y - b - t * v); };
// The middle of the largest circle that fits in a pad: where its character lives.
function roomiest(out) {
  const xs = out.map((p) => p[0]), ys = out.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let best = { x: cx, y: cy, r: 0 }, most = -Infinity;
  for (let i = 1; i < 32; i++) for (let j = 1; j < 32; j++) {
    const x = x0 + ((x1 - x0) * i) / 32, y = y0 + ((y1 - y0) * j) / 32; if (!inside(out, x, y)) continue;
    const r = Math.min(...out.map((p, n) => fromLine(x, y, p, out[(n + 1) % out.length]))), good = r - 0.08 * Math.hypot(x - cx, y - cy); if (good > most) { most = good; best = { x, y, r }; }
  }
  return best;
}

// ---------- the stage: the pads' own space, W by H. When the phone is held the other way, it is laid on its side ----------
let W = 1, H = 1, midX = 0, midY = 0, upright = false, laid = false, small = 1;   // small: how far it shrinks to fit the wrong way round, before it swings
const GAP = 12;
function layout() {
  const phone = Math.min(width, height) < 600, tall = !!LAYS[lay].tall;
  upright = width < 600 && height > width; laid = phone && tall !== height > width;
  const who = $("who").getBoundingClientRect(), left = upright ? GAP : who.right + 4, top = barH + GAP + 2, w = width - GAP - left, h = (upright ? who.top - 8 : height - GAP) - top;
  [W, H] = laid ? [h, w] : [w, h]; if (tall && !phone) W = Math.min(W, H * 0.66);
  midX = left + w / 2; midY = top + h / 2; small = laid ? Math.min(1, w / W, h / H) : 1;
  build(); edges.clear(); anims = []; wake(400);
}
// From the screen to a pad. A finger just over the edge still counts.
function under(x, y) {
  const dx = x - midX, dy = y - midY, u = (laid ? dy : dx) + W / 2, v = (laid ? -dx : dy) + H / 2;
  if (u < -GAP || u > W + GAP || v < -GAP || v > H + GAP) return null;
  const a = constrain(u, 0.5, W - 0.5), b = constrain(v, 0.5, H - 0.5); let i = plates.findIndex((p) => inside(p.out, a, b));
  if (i < 0) i = plates.reduce((m, p, n) => (Math.hypot(p.x - a, p.y - b) < Math.hypot(plates[m].x - a, plates[m].y - b) ? n : m), 0);
  const p = plates[i]; return { i, zone: KIT[p.k].tone ? constrain(Math.floor(((a - p.box[0]) / (p.box[2] - p.box[0])) * NOTES), 0, NOTES - 1) : 0 };
}
const at = (i, zone) => { const p = plates[i]; return KIT[p.k].tone ? { x: p.box[0] + ((p.box[2] - p.box[0]) * (zone + 0.5)) / NOTES, y: p.y, r: p.r } : { x: p.x, y: p.y, r: p.r }; };
const onScreen = ({ x, y }) => (laid ? [midX - (y - H / 2), midY + x - W / 2] : [midX + x - W / 2, midY + y - H / 2]);
// To another layout. A loop goes on, each hit moving to its sound's new place.
function relay(name) {
  const sounds = loop.events ? loop.events.map((e) => plates[e.i].k) : [];
  clearTimeout(climb); held.clear(); cues = []; lay = name; touched = false; since = 0; layout(); named();
  sounds.forEach((k, n) => { loop.events[n].i = first[k]; });
  try { localStorage.setItem("rk-pads", lay); } catch (e) {}
  const q = new URLSearchParams(location.search); if (q.has("pads")) { q.set("pads", lay); history.replaceState(null, "", "?" + q); }
}
function named() { $("lay").textContent = lay; $("lay").setAttribute("aria-label", lay + ", next layout"); }

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves, and it costs time a finger could be waiting for
  canvas = createCanvas(windowWidth, windowHeight).elt; canvas.setAttribute("aria-hidden", "true");
  chrome();
  picker = ScalePicker.mount({ button: $("who"), start: "pent minor", choose: (s) => {
    notes = s.scale; anims = anims.filter((a) => a.choke); wake(400);
    // A loop goes on in the new scale. Without one, you hear it climb.
    clearTimeout(climb); let n = 0; const next = () => { const k = n < NOTES ? BASS : VIBES; ring(k, n % NOTES, 0.6); show(first[k], n % NOTES, 0.6); if (++n < 2 * NOTES) climb = setTimeout(next, 130); };
    if (loop.state === "off") next();
  } });
  layout(); hands(); told(); named(); $("lay").addEventListener("click", () => { const all = Object.keys(LAYS); relay(all[(all.indexOf(lay) + 1) % all.length]); });
}
let canvas;
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

// ---------- hands ----------
const held = new Map();   // finger or key -> the pad it is on
const timeOf = (e) => { const t = e.timeStamp / 1000, n = seconds(); return Math.abs(n - t) < 0.2 ? t : n; };   // when the finger landed, not when we heard of it
function hit(i, zone, who, e) {
  ring(plates[i].k, zone, 0.8);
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
    if (LOOP && e.key === "Enter") { e.preventDefault(); if (!e.repeat) pedal(timeOf(e)); return; }
    if (LOOP && e.key === "Backspace") { e.preventDefault(); clearLoop(); return; }
    const k = CODES[e.code]; if (!k) return;
    e.preventDefault(); if (!e.repeat && !held.has(e.code)) hit(first[k[0]], k[1] || 0, e.code, e);
  });
  addEventListener("keyup", (e) => { if (held.delete(e.code)) wake(200); });
  addEventListener("blur", () => { held.clear(); wake(200); });
  // The pedal answers the finger landing, so a loop closes on the beat. A click with no finger is a keyboard or a screen reader.
  $("pedal").addEventListener("pointerdown", (e) => pedal(timeOf(e)));
  $("pedal").addEventListener("click", (e) => { if (!e.detail) pedal(timeOf(e)); });
  $("clear").addEventListener("click", clearLoop);
}

// ---------- loop pedal (hidden since 2026-12-23: Rodi did not like how it behaves). To bring it back: LOOP here, `hidden` in
// _pieces/pads.html, and room for it beside #lay in pads.css ----------
const LOOP = false;
// Once to record, again to close the loop, then on and off to add to it.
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
  for (const e of loop.events) for (let due = loop.start + e.at + Math.ceil((from - loop.start - e.at) / loop.len) * loop.len; due < to; due += loop.len) { ring(plates[e.i].k, e.zone, 0.65, due + gap); cues.push({ ...e, due }); }
  loop.sent = to;
}
function told() {
  const [word, say] = { off: ["loop", "record a loop"], rec: ["close", "close the loop"], play: ["add", "add to the loop"], dub: ["done", "stop adding"] }[loop.state], b = $("pedal");
  b.textContent = word; b.setAttribute("aria-label", say); b.toggleAttribute("data-on", loop.state === "rec" || loop.state === "dub"); $("clear").hidden = loop.state === "off";
  $("told").textContent = { off: "", rec: "recording", play: "loop playing", dub: "adding to the loop" }[loop.state];
}

// ---------- what you see ----------
let anims = [], side = 1, awake = 0, owed = true, moving = false, touched = false;   // moving: something on the stage has not finished
const wake = (forMs) => { owed = true; awake = Math.max(awake, performance.now() + forMs); };   // nothing is drawn while nothing moves, but a wake always gets one frame, however late it comes
document.addEventListener("rk-field", () => wake(400));
if (document.fonts) document.fonts.ready.then(() => wake(200));
const edges = new Map();   // line -> when a pad beside it was struck, and which way it goes
function show(i, zone, vel) {
  const k = KIT[plates[i].k], what = k.tone ? k.look + zone : k.what, now = millis(), place = at(i, zone);
  anims = anims.filter((a) => a.what !== what);   // struck again, it starts again; cut off by another sound, it shuts
  if (k.choke) for (const a of anims) if (a.choke === k.choke && !a.cut) a.cut = now;
  side = -side;
  anims.push({ what, i, zone, choke: k.choke, place: k.tone && placeOf(k.from + zone), t0: now, life: lifeOf(what) * 1000, loud: Math.sqrt(vel / 0.8), side, ...place });
  for (const l of strings) if (l.of.includes(i)) edges.set(l, { t0: now, by: 7 * vel * outward(l, plates[i]) });
  if (k.tone && picker) picker.answer(above(k.from + zone), onScreen(place)[1]);
  wake(400);
}
// Which way along a line's normal leads out of a pad.
const normal = ({ pts }) => { const [a, b] = pts[0], [p, q] = pts.at(-1), d = Math.hypot(p - a, q - b) || 1; return [-(q - b) / d, (p - a) / d]; };
const outward = (l, p) => { const [x, y] = l.pts[l.pts.length >> 1], [u, v] = normal(l); return (x - p.x) * u + (y - p.y) * v < 0 ? -1 : 1; };
const swing = (key, now) => { const e = edges.get(key); if (!e) return 0; const t = (now - e.t0) / 1000; if (t > 0.8 || calm.matches) { edges.delete(key); return 0; } return e.by * Math.cos(t * 75) * Math.exp(-t * 7); };

// Held the wrong way and not yet played: the pads stand the right way up, small, then swing on to their side. Three times, then they stay.
const SHOWN = 1100, SWING = 550, REST = 3200;
let since = 0;
function turned(now) {
  if (!laid) { since = 0; return 0; }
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
  if (!owed && began > awake && !moving) return;
  owed = false;
  const now = millis(), ink = theme().fg, faint = theme().line;
  moving = loop.state !== "off"; background(theme().bg); picker.draw();
  anims = anims.filter((a) => now - a.t0 < a.life && !(a.cut && now - a.cut > SHUT));

  push();
  const turn = turned(now); translate(midX, midY); rotate(turn * HALF_PI); scale(small + (1 - small) * (laid ? turn : 1)); translate(-W / 2, -H / 2);
  // A pad fills while a finger is on it, or for a moment when the loop plays it.
  noStroke(); fill(faint);
  const down = new Set(held.values()); for (const a of anims) if (now - a.t0 < 90) down.add(a.i);
  for (const i of down) { beginShape(); for (const [x, y] of plates[i].out) vertex(x, y); endShape(CLOSE); }
  resting(faint, down);
  grid(ink, faint, now);
  for (const a of [...anims].sort((a, b) => !!a.choke - !!b.choke)) drawCharacter(a, (now - a.t0) / 1000, a.cut ? (now - a.cut) / SHUT : 0, a.r * 3.5);
  if (loop.state !== "off") loopBead(t, ink);
  pop(); if (anims.length || edges.size) moving = true;
  if (ms) ms.frame(performance.now() - began);
}

// Who lives where: each pad's character, asleep, until it is struck.
const POSE = { kick: 0.9, snare: 0.9, hat: 0.03, open: 0.12, clap: 0.03, low: 0.9, high: 0.9, shaker: 0 };
function resting(faint, down) {
  const busy = new Set(anims.map((a) => a.i + " " + a.zone));
  plates.forEach((plate, i) => {
    const k = KIT[plate.k], c = down.has(i) ? theme().bg : faint;
    for (let z = 0; z < (k.tone ? NOTES : 1); z++) {
      if (busy.has(i + " " + z)) continue;
      const p = at(i, z); push(); translate(p.x, p.y);
      if (k.tone) { const R = Math.min((plate.box[2] - plate.box[0]) / NOTES, p.r * 2) * (k.look ? 0.27 : 0.33); if (k.look) lines(c, 3); else { fill(c); noStroke(); } trace(FORMS[placeOf(k.from + z)], R); }
      else DRUMMERS[k.what](POSE[k.what], 0, p.r * 2.6, c, k.what === "clap" ? c : down.has(i) ? faint : theme().bg, 0);
      pop();
    }
  });
}
// The lines between the pads are strings: those round a pad ring when it is struck.
function grid(ink, faint, now) {
  lines(faint, 1.5);
  for (const p of plates) if (KIT[p.k].tone) for (let z = 1; z < NOTES; z++) { const [a, b, c, d] = p.box, x = a + ((c - a) * z) / NOTES; line(x, b + (d - b) * 0.12, x, d - (d - b) * 0.12); }
  lines(ink, 2); noFill();
  for (const l of strings) {
    const d = swing(l, now), n = l.pts.length;
    if (!d && n === 2) { line(...l.pts[0], ...l.pts[1]); continue; }
    const [u, v] = normal(l); beginShape();
    for (let i = 0; i <= BITS; i++) { const f = i / BITS, [x, y] = n === 2 ? [lerp(l.pts[0][0], l.pts[1][0], f), lerp(l.pts[0][1], l.pts[1][1], f)] : l.pts[i], s = d * 4 * f * (1 - f); vertex(x + u * s, y + v * s); }
    endShape();
  }
}
// The loop runs along one line across: a bead for where it is, a dot for each hit, on the side of the line its pad is on.
function loopBead(t, ink) {
  const part = loop.len ? ((((t - loop.start) % loop.len) + loop.len) % loop.len) / loop.len : 0;
  if (loop.len) for (const e of loop.events) bead((e.at / loop.len) * W, track + (plates[e.i].y < track ? -8 : 8), 5, ink);
  bead(part * W, track, 15, theme().spot);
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
