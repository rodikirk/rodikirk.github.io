// amen: the Amen break on strings you can grab. One bar to a string, one hit to an eighth note.
//
//   Hold a hit       it repeats, in time, for as long as you hold it
//   Pull it up       it repeats faster, as far as 1/32 notes (UP). The pitch climbs all the way, and past the fastest repeat a
//                    tremolo gets deeper and deeper
//   Pull it down     slowed like a tape, so the pitch falls too (DOWN)
//   Pull it along    to the right loops everything from there to your finger. To the left plays it backwards
//   Two fingers      loop what is between them. The one that landed first is where it starts
//   Let go           the last of it is thrown into the echo, the faster the further, and the break goes on from where it would
//                    have been: the hollow bead shows where that is
//   Where            on the string is loudest, away from it softer, and it is heard from the side you are on
//   Play, pause      the whole sound is a tape: it winds down and up, and goes on from where it stopped (spin)
//
// Nothing is ever out of time: what you do starts on the next 32nd note, and the break comes back on the next eighth. The
// drummer's own push and pull is kept, whatever is played (late).
// What is in the break and the odds are in amen-break.js; where each hit starts is in amen-hits.js.

const { CELLS, HITS } = Break, NATURAL = (AMEN.length / AMEN.rate) / CELLS;   // seconds an eighth note lasts on the record
const UP = [1, 2, 3, 4], DOWN = [1, 2, 4], TOP = 6;   // hits in each eighth note, a step at a time. TOP: how many steps up there are, the last ones all tremolo
const CLIMB = 2, SWELL = 4;   // semitones a step. SWELL: how many repeats one swing of the tremolo takes
const NAMES = { 2: "1/16", 3: "1/16 triplet", 4: "1/32" };
const KEYS = ["Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8", "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI", "KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK", "KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma"].join(" ").split(" ");
const TWO_PI1 = 2 * Math.PI;   // p5 has none until it has started
const $ = (id) => document.getElementById(id), mod = (n, m) => ((n % m) + m) % m;

// ---------- sound: strips 1 to 6 take turns ----------
// A note sent to the engine cannot be called back, so a change of mind moves to the next strip and shuts the last one.
const STRIPS = 6;
Object.assign(RK_SOUND_OPTIONS, { strips: STRIPS + 1, quality: "light" });
let ready = false, wanted = null;   // wanted: what to play as soon as there is sound
// The tape's motor: 1 is going, 0 is standing. Tilt runs the same tape through rk.speed, so what it asks for is kept and the two are multiplied.
let motor = 1, tilted = 1, tape = null;
function spin(to, glide) { motor = to; if (tape) tape(tilted * to, glide); }
{
  const start = Audio.unlock; let first = true;
  Audio.unlock = function () {
    if (this.running) return this.ctx;
    const ctx = start.call(this), rk = this.rk;
    if (first && rk) { first = false; tape = rk.speed.bind(rk); rk.speed = (rate, glide) => { tilted = rate; tape(rate * motor, glide); }; load(rk).then(() => { ready = true; }, (e) => { $("say").textContent = "The break did not load. Open the page again to try once more."; console.warn(e); }); }
    return ctx;
  };
}
async function load(rk) {
  const all = Break.versions(await small().catch(async (e) => { console.warn("amen-break.m4a:", e.message, "Loading the WAV."); return Break.read(await bytes("amen-break.wav")); }), AMEN);
  await Promise.all(Object.entries(all).map(([name, v]) => rk.loadSample("amen-" + name, { channels: [v.samples], sampleRate: AMEN.rate }).then(() => rk.loadInstrument(Break.instrument(name, v.starts)))));
  tone(rk);
}
async function bytes(file) { const got = await fetch(file); if (!got.ok) throw new Error(file + ": " + got.status); return got.arrayBuffer(); }
// The recording as AAC, a third of the size. A browser may leave some silence in front of what it decodes, so the first loud peak
// is put back where it is in the WAV. If anything is not as it should be, the WAV is used.
const PEAK = 19666;
async function small() {
  const x = (await new OfflineAudioContext(1, 1, AMEN.rate).decodeAudioData(await bytes("amen-break.m4a"))).getChannelData(0); let at = 0;
  for (let i = PEAK - 400; i < PEAK + 4000; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i;
  const off = at - PEAK; if (!(Math.abs(x[at]) > 0.8) || off < -2 || x.length - off < AMEN.length - 64) throw new Error("not as expected");
  const out = new Float32Array(AMEN.length); out.set(x.subarray(Math.max(0, off), Math.max(0, off) + AMEN.length)); return out;
}
// An old sampler, pushed a little, in a small room.
function tone(rk) { for (let s = 1; s <= STRIPS; s++) rk.strip(s).glide(0.002).grit(32000, 12).drive(0.22).lift(0.5).sends({ room: 0.07, reverb: 0.03 }); echo(); }
// The echo comes back three 16ths later, from side to side. laid: how much of it each strip has now.
const laid = {}, echo = () => { if (Audio.rk) Audio.rk.master.delay({ time: 1.5 * eighth(), feedback: 0.5, pingpong: 1, tone: 2600 }); };
function send1(amount, t) { if ((laid[strip] || 0) === amount) return; laid[strip] = amount; Audio.rk.strip(strip).sends({ delay: amount }, t); }
const now = () => Audio.rk.now();

// ---------- the clock. Places are counted in eighth notes from the start ----------
const AHEAD = 0.09;
const late = AMEN.starts.map((s, k) => s / (AMEN.length / CELLS) - k);   // how far off an even grid each hit was played
const late1 = (n) => late[mod(n, CELLS)];
let bpm = 160, zero = 0, head = 0, playing = false, timer = 0, strip = 1, fresh = 0;
let mode = null, swap = null;   // what is being played, and what takes over at which place
let mem = Break.memory(), m = 0.24, cues = [];
const eighth = () => 30 / bpm;
const timeAt = (p) => { const n = Math.floor(p + 1e-6), f = p - n; return zero + (n + late1(n) + f * (1 + late1(n + 1) - late1(n))) * eighth(); };
const placeAt = (t) => (t - zero) / eighth();
// The first place on a grid of 1/per that can still be reached.
const soon = (per) => { const t = now() + 0.004; let p = Math.floor(placeAt(t) * per - 1) / per; while (timeAt(p) < t) p += 1 / per; return p; };

// An iPhone starts sound as a tap lifts, but not for a finger that has been held or dragged. So wait until there is sound.
function waiting() { if (wanted && ready && Audio.running) { const go = wanted; wanted = null; say(); go(); } }
// From rest. A hit answers at once; play winds the tape up.
const WIND = 0.13, SLOW = 0.17, DOWN_FOR = 1400;   // how slowly the tape gets going and stops (seconds), and how long until it stands (ms)
function begin(p, first) {
  if (!ready || !Audio.running) { wanted = () => begin(p, first && holding()); shown(); return; }
  const rk = Audio.rk; clearTimeout(stopping); clearTimeout(winding); if (playing) rk.cancelNotes();
  for (let s = 1; s <= STRIPS; s++) { const on = rk.strip(s).gain(s === strip ? 1 : 0); if (playing) on.allNotesOff(); }
  zero = now() + 0.012 - (p + late1(p)) * eighth(); head = p; mem = Break.memory(); fresh = p; cues = []; swap = null; opened = p; openedAt = 0; tempo = 0;
  mode = first || { auto: true }; if (first) first.from = p;
  playing = true; clearInterval(timer); timer = setInterval(send, 20); send();
  if (first) spin(1, 0); else { spin(0, 0); motor = 1; winding = setTimeout(() => spin(1, WIND), 30); }
  shown();
}
let stopping = 0, winding = 0, opened = -Infinity, openedAt = 0, tempo = 0;   // opened, openedAt: the place and time the strip now playing took over. tempo: one waiting for a change to go through
const going = () => playing && motor === 1;
function pause(slowly = SLOW) {
  if (!going()) return; clearTimeout(winding); spin(0, slowly);
  stopping = setTimeout(() => { clearInterval(timer); wake(100); }, DOWN_FOR);
  shown();
}
function resume() { clearTimeout(stopping); clearInterval(timer); timer = setInterval(send, 20); spin(1, WIND); shown(); wake(400); }
// From place p on, play something else. Nothing happens to what is playing until p is near, so another change can still replace this one.
function change(p, to) {
  p = Math.max(to.auto || !swap ? p : Math.min(p, swap.p), to.auto ? Math.ceil(opened - 1e-6) : opened);   // what has been handed over already cannot be taken back
  swap = { p, to }; send();
}
function hand() {
  const rk = Audio.rk; head = swap.p; const t = Math.max(timeAt(head), openedAt);
  rk.strip(strip).gain(0, t).allNotesOff(t); strip = (strip % STRIPS) + 1; rk.strip(strip).gain(1, Math.max(now(), t - 0.004));
  cues = cues.filter((c) => c.t < t - 0.001);
  mode = swap.to; swap = null; opened = head; openedAt = t; if (mode.from === undefined) mode.from = head;
  if (tempo) { setTempo(tempo); tempo = 0; }
}
function send() {
  if (!playing) return;
  const until = now() + AHEAD;
  // After a pause (the page was asleep) go on from here, not from everything that was missed.
  if (timeAt(head) < now() - 0.3) { head = Math.ceil(placeAt(now()) + 0.1); if (swap) swap.p = head; else if (mode.auto) mode = { auto: true, from: head }; }
  for (let guard = 0; guard < 200; guard++) {
    if (swap && head >= swap.p - 1e-6) {
      // A second change of mind about the same moment waits for the last word.
      if (timeAt(swap.p) >= (swap.p <= opened + 1e-6 ? now() + 0.05 : until)) return;
      hand();
    }
    if (timeAt(head) >= until) return;
    if (mode.auto && (!mode.step || head >= mode.from + mode.step.len - 1e-6)) {
      head = Math.round(head); const straight = head - fresh < 16;   // the first two bars after play are left alone
      mode.step = Break.next(mem, head, straight ? 0 : m); mode.from = head;
    }
    one(mode.auto ? mode.step : mode);
  }
}
// The next hit, and how long until the one after.
function one(s) {
  const gap = s.long > 1 ? s.long : 1 / s.div, base = Math.ceil(mode.from - 0.5 - 1e-6);
  let to = (Math.floor((head - base) / gap + 1e-6) + 1) * gap + base; if (to - head < gap * 0.5 - 1e-6) to += gap;   // pressed just before the beat: that was the beat
  const end = Math.min(to, swap ? swap.p : Infinity, mode.auto ? mode.from + s.len : Infinity);
  const n = Math.max(0, Math.floor((head - base) / Math.max(1, s.long) + 1e-6)), list = s.cells, cell = list ? list[n % list.length] : s.cell;
  const t = Math.max(timeAt(head), openedAt), hit = Math.round(mod(head, 1) * s.div), fast = s.div >= 4, whole = Math.max(1, (s.len || 1) * s.div), k = Math.round((head - mode.from) * s.div);
  // A roll leans on its first hit and rocks from side to side. The ones it plays by itself swell or die away.
  const vel = (s.loud || 1) * (s.rise ? 0.45 + 0.55 * (s.rise > 0 ? (k + 1) / whole : 1 - k / whole) : s.div > 1 && hit ? 0.78 : 1);
  // How far it is pulled is read afresh for every hit, so pitch, echo and tremolo follow the finger without starting again.
  if (!mode.auto && grabs.size) s.pull = pullNow();
  const pull = s.pull === undefined ? stepsOf(s) : s.pull, deep = mode.auto ? 0 : deepAt(pull), swell = 1 - deep * dip(Math.round(mod(head, CELLS) * s.div));
  const tune = s.long > 1 ? -12 * Math.log2(s.long) : s.rise ? (s.rise * 7 * k) / whole : s.div > 1 ? CLIMB * Math.max(0, pull) : 0;
  send1(s.div > 1 || s.long > 1 ? Math.round(20 * (0.25 + 0.55 * Math.min(1, pull > 0 ? pull / TOP : -pull / 2))) / 20 : 0, Math.max(now(), t - 0.002));
  Audio.rk.note({ strip, instrument: s.back ? "amen-back" : "amen-on", pitch: cell, velocity: Math.sqrt(vel * swell), when: t, duration: Math.max(0.01, timeAt(end) - t), tune: 12 * Math.log2(NATURAL / eighth()) + tune, pan: fast ? (k % 2 ? 0.3 : -0.3) : s.side || 0 });
  cues.push({ t, cell, end: timeAt(end), back: !!s.back, long: s.long, div: s.div, vel: vel * swell });
  head = end;
}
function setTempo(to) {
  to = constrain(to, 80, 220); $("bpm").textContent = to; if (playing && swap) { tempo = to; return; }
  if (playing) { const t = timeAt(head), n = Math.floor(head + 1e-6), f = head - n, g = n + late1(n) + f * (1 + late1(n + 1) - late1(n)); bpm = to; zero = t - g * eighth(); }
  bpm = to; echo(); stir(3);
}

// ---------- hands ----------
// A grab: the cell it landed on, and how far it has been pulled: up in steps, along in cells. pull is up without the steps,
// and notch how many pixels a step is: from a string near the top of the screen they are smaller, so that they all fit.
const stepsOf = (s) => (s.div > 1 ? Math.max(1, UP.indexOf(s.div)) : s.long > 1 ? -DOWN.indexOf(s.long) : 0);
const pullNow = () => [...grabs.values()].map((g) => constrain(g.pull === undefined ? g.up : g.pull, 1 - DOWN.length, TOP)).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
// The tremolo: how deep it is at this pull, and how far down its swing the nth repeat falls.
const deepAt = (pull) => constrain((pull - UP.length + 1) / (TOP - UP.length + 1), 0, 1), dip = (n) => (1 - Math.cos((TWO_PI1 * n) / SWELL)) / 2;
const grabs = new Map(); let grabbed = false, pulled = 0;
function holding() {
  const list = [...grabs.values()]; if (!list.length) return null;
  const [a, b] = list, from = a.cell, to = b ? b.cell + b.along : constrain(a.cell + a.along, 0, CELLS - 1), back = to < from, cells = [];
  for (let c = from; back ? c >= to : c <= to; c += back ? -1 : 1) cells.push(c);
  const up = list.reduce((most, g) => (Math.abs(g.up) > Math.abs(most) ? g.up : most), 0), level = Math.trunc(up);
  return { cells, back, loud: a.loud, side: a.side, div: level > 0 ? UP[Math.min(level, UP.length - 1)] : 1, long: level < 0 ? (back ? 2 : DOWN[Math.min(-level, DOWN.length - 1)]) : 1 };
}
let held = null;   // what the hands are asking for
const same = (a, b) => a && b && a.div === b.div && a.long === b.long && a.back === b.back && a.cells[0] === b.cells[0];
function regrab() {
  const h = holding(); wake(400);
  if (!h) {
    if (!held) return; held = null; say();
    if (playing) change(soon(1), { auto: true }); return;
  }
  const was = held; held = h; say();
  if (!going()) { begin(h.cells[0], h); return; }
  const live = swap ? swap.to : mode;
  // Only the far end moved: it goes on without a break. Anything else starts on the next 32nd.
  if (was && same(was, h)) { if (!live.auto) live.cells = h.cells; return; }
  if (was && was.cells[0] === h.cells[0] && was.back === h.back && !live.auto) h.from = live.from;
  change(soon(4), h);
}
function say() {
  const h = held, words = [];
  if (h) {
    if (h.cells.length > 1) words.push(h.back ? "backwards " + h.cells.length : "loop " + h.cells.length); if (h.div > 1) words.push(NAMES[h.div], "up " + Math.round(CLIMB * Math.max(0, pullNow()))); if (h.long > 1) words.push(h.long > 2 ? "quarter speed" : "half speed");
    if (!words.length) words.push("hold");
  }
  $("say").textContent = words.join(", ");
}
function shown() {
  const on = going() || !!wanted && Audio.running, icon = $("play").querySelector("rk-symbol"); icon.setAttribute("name", on ? "pause" : "play"); icon.setAttribute("label", on ? "pause" : "play");
}
const press = () => { unshow(); if (wanted && Audio.running) { wanted = null; shown(); } else if (going()) pause(); else if (playing) resume(); else begin(0); wake(400); };
function hands() {
  const board = $("board"), menu = $("set"), take = (id, g) => { unshow(); grabs.set(id, { along: 0, up: 0, ...g }); grabbed = true; regrab(); };
  board.addEventListener("pointerdown", (e) => {
    if (e.button || menu.matches(":popover-open")) return; const cell = cellAt(e.clientX, e.clientY); if (cell < 0) return;
    try { board.setPointerCapture(e.pointerId); } catch (x) {}
    over = -1; take(e.pointerId, { ...grip(cell, e.clientX, e.clientY), t: e.timeStamp });
  });
  board.addEventListener("pointermove", (e) => {
    const g = grabs.get(e.pointerId); if (!g) { if (e.pointerType === "mouse") hover(cellAt(e.clientX, e.clientY)); return; }
    const dt = Math.max(1, e.timeStamp - g.t); g.speed += (Math.hypot(e.clientX - g.x - g.dx, e.clientY - g.y - g.dy) / dt - g.speed) * Math.min(1, dt / 40); g.t = e.timeStamp;
    g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
    const along = Math.round(g.dx / cellW), up = -g.dy / g.notch; g.pull = up; wake(200);
    // Once a finger is somewhere it has to mean it to leave: a third of a step past the line.
    const a = Math.abs(g.dx / cellW - g.along) > 0.65 ? along : g.along, u = Math.abs(up - g.up) > 0.75 ? Math.round(up) : g.up;
    if (a !== g.along || u !== g.up) { g.along = a; g.up = u; regrab(); } else say();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) board.addEventListener(type, (e) => letGo(e.pointerId, e.timeStamp));
  board.addEventListener("pointerleave", () => hover(-1));
  // Between the controls there is nothing to play, but the string above feels it.
  addEventListener("pointerdown", (e) => { if (e.target.matches?.(".tray") || (e.target === board && cellAt(e.clientX, e.clientY) < 0)) { rings.push({ r: rows - 1, x: constrain(e.clientX, left, right), by: 6, t0: millis() }); wake(400); } });
  board.addEventListener("touchstart", (e) => { if (Audio.running && e.cancelable) e.preventDefault(); }, { passive: false });   // no magnifier, no made-up clicks
  board.addEventListener("contextmenu", (e) => e.preventDefault());
  // Every number is a hit here, so they do not open the other widgets.
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || menu.matches(":popover-open") || e.target.closest?.("dialog")) return;
    if (e.key === " " && !e.target.matches("button:focus-visible, a:focus-visible, input[type=checkbox]:focus-visible")) { e.preventDefault(); if (!e.repeat) press(); return; }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const keys = [...grabs.values()].filter((g) => g.key); if (!keys.length) return;
      e.preventDefault(); const to = constrain(keys[0].up + (e.key === "ArrowUp" ? 1 : -1), 1 - DOWN.length, TOP); for (const g of keys) g.up = to; regrab(); return;
    }
    const cell = KEYS.indexOf(e.code); if (cell < 0) return;
    e.preventDefault(); e.stopImmediatePropagation(); Audio.unlock(); if (!e.repeat && !grabs.has(e.code)) take(e.code, { cell, key: true });
  }, true);
  addEventListener("keyup", (e) => letGo(e.code));
  addEventListener("blur", () => { if (grabs.size) { grabs.clear(); regrab(); } });
  document.addEventListener("visibilitychange", () => { 
    if (document.hidden) { unshow(); wanted = null; grabs.clear(); regrab(); away = going(); pause(0.02); }
    else if (away) { away = false; resume(); }
  });
  $("play").addEventListener("click", press);
  for (const [id, by] of [["slower", -5], ["faster", 5]]) $(id).addEventListener("click", () => setTempo((tempo || bpm) + by));
  const slide = $("mangle"), at = () => slide.style.setProperty("--at", slide.value + "%");
  slide.addEventListener("input", () => { m = slide.value / 100; fresh = -Infinity; at(); stir(4); }); at();
}
let away = false, over = -1;   // away: it was playing when the page was left. over: the hit under a mouse that is not pressed, which stands up a little
function hover(c) { if (c !== over) { over = c; wake(200); } }
// A finger on a cell. How near the string it is says how loud, and where it is across the page says from which side.
function grip(cell, x, y) {
  return { cell, x, y, dx: 0, dy: 0, pull: 0, speed: 0, up: 0, along: 0, loud: 1 - 0.55 * Math.min(1, Math.abs(y - lineOf(rowOf(cell))) / (rowH / 2)) ** 1.5, side: 0.3 * ((2 * (x - left)) / (right - left) - 1), notch: constrain((y - barH - 14) / (TOP + 0.1), 13, notch) };
}
function letGo(id, when) {
  const g = grabs.get(id); if (!g) return; grabs.delete(id);
  const flick = Math.min(1, when - g.t < 60 ? g.speed / 1.5 : 0);   // how hard it is thrown
  if (!grabs.size && going()) { send1(0.55 + 0.45 * flick, now()); laid[strip] = -1; }
  twang(g, 1 + 0.6 * flick); regrab();
}
function twang(g, by) { if (g.dy) rings.push({ r: rowOf(g.cell), x: constrain(xOf(g.cell) + g.dx, left, right), by: constrain(g.dy * by, -rowH * 0.45, rowH * 0.45), t0: millis(), slow: true }); }
const stir = (by) => { for (let r = 0; r < rows; r++) rings.push({ r, x: lerp1(left, right, 0.3 + 0.15 * r), by: r % 2 ? by : -by, t0: millis() }); wake(400); };

// ---------- it shows itself: soon after the page opens a hand that is not there pulls a snare up, down and along, without a sound ----------
const PATH = [[0.15, 0, 0], [0.7, 3.3, 0], [0.95, 3.3, 0], [1.6, -2, 0], [1.8, -2, 0], [2.1, 0, 0.1], [2.6, 0, 2], [2.9, 0, 2]];   // at this second, this many steps up and cells along
function shows() {
  if (grabbed || playing || wanted || document.hidden || calm.matches) return;
  const cell = 18; grabs.set("show", { ...grip(cell, along(cell, 0.35), lineOf(rowOf(cell))), t0: millis() }); wake(3000);
}
function unshow() { if (grabs.delete("show")) held = null; }
function showing(t) {
  const g = grabs.get("show"); if (!g) return; const s = (t - g.t0) / 1000, n = PATH.findIndex((p) => p[0] > s);
  if (n < 0) { unshow(); g.dy = -rowH * 0.25; twang(g, 1); return; }
  const [t1, u1, a1] = PATH[n], [t0, u0, a0] = PATH[n - 1] || [0, 0, 0], f = (s - t0) / (t1 - t0), k = f * f * (3 - 2 * f);
  g.pull = lerp1(u0, u1, k); g.dy = -g.pull * g.notch; g.dx = lerp1(a0, a1, k) * cellW; g.up = Math.round(g.pull); g.along = Math.round(g.dx / cellW); held = holding(); wake(200);
}

// ---------- where things are ----------
let cols = 8, rows = 4, edge = 0, left = 0, right = 0, top0 = 0, rowH = 1, cellW = 1, notch = 30, size = 100;
function layout() {
  const flat = height < 480, phone = width <= 720; cols = flat ? 16 : 8; rows = CELLS / cols;
  edge = phone ? 0 : document.querySelector("rk-spine").offsetWidth; left = phone ? 12 : 46; right = width - (phone ? 12 : 24); top0 = barH + (flat ? 14 : 26);
  const end = $("play").getBoundingClientRect().top - (flat ? 4 : phone ? 24 : 14);
  rowH = (end - top0) / rows; cellW = (right - left) / cols; notch = constrain(rowH * 0.24, 22, 38);
  size = Math.min(cellW * 1.8, rowH * 0.84, 190); measure(); wake(300);
}
const rowOf = (c) => Math.floor(c / cols), lineOf = (r) => top0 + rowH * (r + 0.5);
// A stretched hit really takes more of its string, and the others move up. edges[r] is where the cells of string r begin and end.
const room = new Array(CELLS).fill(1); let edges = [];
function measure() {
  edges = Array.from({ length: rows }, (_, r) => {
    const mine = room.slice(r * cols, (r + 1) * cols), all = mine.reduce((a, b) => a + b, 0), out = [left]; for (const w of mine) out.push(out.at(-1) + (w / all) * (right - left)); return out;
  });
}
// The place f (0 to 1) of the way through cell c.
const along = (c, f = 0.5) => { const e = edges[rowOf(c)], k = c % cols; return e[k] + (e[k + 1] - e[k]) * f; };
const xOf = (c) => along(c);
function cellAt(x, y) {
  if (y > $("play").getBoundingClientRect().top) return -1; const r = constrain(Math.floor((y - top0) / rowH), 0, rows - 1); let k = 0; while (k < cols - 1 && x >= edges[r][k + 1]) k++;
  return r * cols + k;
}

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  createCanvas(windowWidth, windowHeight).elt.setAttribute("aria-hidden", "true");
  chrome(); Tilt.mount(document.querySelector(".tray"), { tape: true, playing: going }); layout(); hands(); Audio.unlock();
  setTimeout(shows, 700); setTimeout(shows, 9000);
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); layout(); }

// ---------- what you see ----------
let awake = 0, owed = true, rings = [], alive = new Map(), now1 = null, moving = [];   // now1: the hit sounding. moving: the rings on each string
const wake = (ms) => { owed = true; awake = Math.max(awake, performance.now() + ms); };
document.addEventListener("rk-field", () => wake(400));
if (document.fonts) document.fonts.ready.then(() => wake(200));

// ---------- the drums. There are no symbols: each one is a way for the string itself to move ----------
// Every sound is an envelope: it starts hard and tapers away, and the line thins as it goes.
//   kick    slow, wide swings
//   snare   a rough burst
//   ghost   the same, whispered
//   hat     a tick that is gone at once
//   open    the crash: a long shimmer
// No two were played the same, so no two are drawn the same: how big, how long and how fine each one is comes from the record
// (loud, ring and fine in amen-hits.js).
// What is done to a sound is done to its envelope: a roll cuts it short and repeats it, tremolo makes some repeats smaller,
// slowing it gives it more string, and backwards it swells up and stops dead. When a hit sounds it grows and settles, and the rest of the string stays still.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const lines = (c, w) => { noFill(); stroke(c); strokeWeight(w); }, bead = (x, y, d, c) => { noStroke(); fill(c); circle(x, y, d); };
// teeth: how many swings, and gap: how close together they may stand, in pixels. tall, thick: at its loudest. fade: how fast it tapers.
// start: how much of it says which drum it is. shake: how fast, in radians a second. life: in seconds. heave: how far the string goes with it
const DRUMS = {
  kick: { teeth: 2.2, gap: 9, tall: 0.62, thick: 3.8, fade: 2.3, start: 0.5, shake: 26, life: 0.4, heave: 3 },
  snare: { teeth: 8, gap: 6, tall: 0.6, thick: 2.4, fade: 2.9, start: 0.3, shake: 60, life: 0.36, heave: 2 },
  ghost: { teeth: 5, gap: 5.5, tall: 0.24, thick: 1.2, fade: 2.9, start: 0.4, shake: 60, life: 0.22, heave: 0 },
  hat: { teeth: 7, gap: 5, tall: 0.4, thick: 1.8, fade: 8, start: 0.3, shake: 90, life: 0.18, heave: 0 },
  open: { teeth: 17, gap: 4.6, tall: 0.56, thick: 1.8, fade: 1.9, start: 0.25, shake: 70, life: 0.8, heave: 1 },
};
const most = {}; HITS.forEach((hits, c) => hits.forEach((what, i) => { most[what] = Math.max(most[what] || 0, playedAt(c, i)); }));
function playedAt(c, i) { const l = AMEN.loud[c]; return HITS[c].length > 1 ? l[i] : Math.max(...l); }
const tri = (v) => 1 - 4 * Math.abs((((v % 1) + 1) % 1) - 0.5);
// What is particular to each hit: how fast it fades, against the others on the same drum, and how many teeth it has.
const which = (c, i) => (HITS[c].length > 1 ? i : 2), spans = {};
HITS.forEach((hits, c) => hits.forEach((what, i) => { const v = AMEN.ring[c][which(c, i)], [a, b] = spans[what] || [1, 0]; spans[what] = [Math.min(a, v), Math.max(b, v)]; }));
const fades = HITS.map((hits, c) => hits.map((what, i) => { const [a, b] = spans[what]; return DRUMS[what].fade * lerp1(1.35, 0.75, b > a ? (AMEN.ring[c][which(c, i)] - a) / (b - a) : 0.5); }));
function lerp1(a, b, f) { return a + (b - a) * f; }   // p5 has no lerp until it has started
const teethOf = (c, i, w) => { const what = HITS[c][i], d = DRUMS[what]; return what === "kick" ? d.teeth : Math.max(2, Math.min(Math.round(d.teeth * (0.75 + 0.5 * AMEN.fine[c][which(c, i)])), Math.round(w / d.gap))); };
// The envelope, u (0 to 1) of the way through.
const envelope = (u, fade) => Math.min(1, u * 45) * Math.exp(-u * fade) * Math.min(1, (1 - u) * 6);
// How far off its line the string is there, for a drum with n teeth. A kick falls in pitch, so its swings get wider.
const bend = (what, u, n, fade) => DRUMS[what].tall * envelope(u, fade) * (what === "kick" ? Math.sin(TWO_PI * n * u ** 0.95) * 1.2 : -tri(u * n + 0.25));
// What is being done to cell c now, by a hand or by the break itself.
function done(c) {
  if (held) return held.cells.includes(c) ? held : null;
  return playing && now1 && now1.cell === c && (now1.div > 1 || now1.back) ? now1 : null;
}
function strike(c) {
  const t = millis(), long = c.end - c.t, hits = HITS[c.cell];
  hits.forEach((what, i) => {
    const wait = hits.length > 1 ? (i !== +c.back ? 0.5 : 0) * eighth() * 1000 * c.long : 0; if (wait / 1000 > long - 0.02) return;
    const d = DRUMS[what]; alive.set(c.cell * 2 + i, { t0: t + wait, life: d.life * 1000 * (c.long > 1 ? c.long * 0.8 : 1), slow: c.long, loud: Math.sqrt(c.vel) });
    if (d.heave) rings.push({ r: rowOf(c.cell), x: along(c.cell, (i + 0.5) / hits.length), by: d.heave * c.vel, t0: t + wait, slow: what === "kick" });
  });
  if (rings.length > 48) rings.splice(0, rings.length - 48);
}
// One string, as a list of [x, y, thickness].
function trace(r, t) {
  const out = [], put = (x, y, w) => out.push([x, lineOf(r) + off(r, x, t) + y, w]), step = width < 721 ? 0.8 : 1.2;
  for (let x = edge; x < left; x += 8) put(x, 0, 0);
  for (let c = r * cols; c < (r + 1) * cols; c++) {
    const hits = HITS[c], x0 = along(c, 0), w = along(c, 1) - x0, to = done(c), n = hits.length, hold = held && to ? 0.82 : c === over ? 0.74 : 0.6;
    const energy = hits.map((what, i) => { const a = alive.get(c * 2 + i); if (!a || t < a.t0) return [hold, 0]; const s = t - a.t0, e = a.loud * Math.max(0, 1 - s / a.life) ** 1.5, shake = calm.matches ? 0 : 0.1 * e * Math.cos((s / 1000) * DRUMS[what].shake / a.slow); return [hold + (1.08 - hold) * e + shake, e]; });
    const keep = to && to.div > 1 ? Math.max(1 / to.div, DRUMS[hits[0]].start / n) : 1, cut = to ? Math.min(to.div, Math.max(2, Math.floor(w / 9))) : 1, deep = held && to && to.div > 1 ? deepAt(pullNow()) : 0;
    // The line is never so thick that it closes the space between two swings, however short the roll.
    const full = w / n / (cut * keep), teeth = hits.map((_, i) => teethOf(c, i, full)), widest = teeth.map((k) => Math.max(0, 0.2 * full / k - 1)), reach = rowH * 0.5;
    for (let x = 0; x < w; x += step) {
      let u = x / w, less = 1; if (cut > 1) { less = 1 - 0.9 * deep * dip(Math.floor(u * cut)); u = (u * cut) % 1; } if (to && to.back) u = 1 - u; const short = cut > 1 ? less * (1 - u) ** 0.6 : 1; u = Math.min(0.9999, u * keep);   // each repeat tapers too
      const i = Math.floor(u * n), what = hits[i], v = u * n - i, [high, e] = energy[i], loud = 0.6 + 0.5 * (playedAt(c, i) / most[what]), y = bend(what, v, teeth[i], fades[c][i]) * size * loud * high * short * (n > 1 ? 0.88 : 1);
      put(x0 + x, reach * Math.tanh(y / reach), Math.min(widest[i], DRUMS[what].thick * loud * (0.8 + 0.3 * e) * Math.min(1.1, 0.5 + size / 200)) * Math.min(1, v * 9) * Math.exp(-v * fades[c][i] * 0.8) * short);
    }
  }
  for (let x = right; x < width + 8; x += 8) put(x, 0, 0);
  return out;
}
// Drawn as one line whose thickness changes, in as few strokes as will do.
function ink(points, colour) {
  const g = drawingContext, k = (w) => Math.round((1.8 + w) * 2) / 2; g.save(); g.strokeStyle = colour; g.lineJoin = g.lineCap = "round"; let at = -1;
  points.forEach(([x, y, w], i) => { if (k(w) !== at) { if (i) { g.lineTo(x, y); g.stroke(); } at = k(w); g.lineWidth = at; g.beginPath(); g.moveTo(x, y); } else g.lineTo(x, y); });
  g.stroke(); g.restore();
}
// How far the whole string is off its line at x. The hand pulls it into a corner, and the big drums nudge it.
function off(r, x, t) {
  let y = 0.13 * m * rowH * Math.sin((Math.PI * (r + 2) * (x - edge)) / (width - edge)) * (r % 2 ? 1 : -1);   // the more it is mangled, the slacker the strings
  for (const g of moving[r] || []) {
    const s = (t - g.t0) / 1000;
    const d = x < g.x ? (x - edge) / (g.x - edge) : (width - x) / (width - g.x); y += g.by * d * (calm.matches ? 0 : Math.cos(s * (g.slow ? 46 : 80)) * Math.exp(-s * (g.slow ? 5 : 9)));
  }
  if (held && pull) {
    const [a, b] = pull.span[r] || []; if (a === undefined) return y;
    y += pull.by * (x < a ? (x - edge) / (a - edge) : x > b ? (width - x) / (width - b) : 1);
  }
  return y;
}
let pull = null;
function pulling() {
  if (!held) { pull = null; return; }
  const all = [...grabs.values()], g = all.reduce((x, y) => (Math.abs(y.dy || 0) > Math.abs(x.dy || 0) ? y : x), all[0]), span = {};
  for (const c of held.cells) { const r = rowOf(c), a = along(c, 0), b = along(c, 1); span[r] = span[r] ? [Math.min(span[r][0], a), Math.max(span[r][1], b)] : [a, b]; }
  const on = Object.keys(span).map(Number);   // the top string stays clear of the title, and the bottom one of the controls
  pull = { span, by: constrain(g.key ? -g.up * rowH * 0.08 : g.dy, -rowH * (on.includes(0) ? 0.18 : 0.34), rowH * (on.includes(rows - 1) ? 0.12 : 0.28)) };
}
// Stretched cells ask for more string, and get it smoothly.
function make(t) {
  const long = held ? held.long : playing && now1 ? now1.long : 1; let moving = false;
  for (let c = 0; c < CELLS; c++) {
    const mine = held ? held.cells.includes(c) : !!now1 && now1.cell === c, want = mine && long > 1 ? (long > 2 ? 2.8 : 1.8) : 1, next = calm.matches || Math.abs(want - room[c]) < 0.01 ? want : lerp(room[c], want, 0.22);
    if (next !== room[c]) { room[c] = next; moving = true; }
  }
  if (moving) { measure(); wake(100); }
}
function draw() {
  waiting();
  const t = millis(), sound = playing && Audio.rk ? now() - Audio.rk.latency : 0, turning = playing && Audio.rk.tapeSpeed > 0;
  showing(t);
  while (cues.length && cues[0].t <= sound) { now1 = cues.shift(); strike(now1); }
  if (!owed && !turning && performance.now() > awake && !rings.length && !alive.size) return;
  owed = false; make(t); pulling();
  rings = rings.filter((g) => t - g.t0 < (g.slow ? 900 : 500)); for (const [k, a] of alive) if (t - a.t0 > a.life) { alive.delete(k); owed = true; }
  moving = Array.from({ length: rows }, (_, r) => rings.filter((g) => g.r === r && t >= g.t0));
  const { bg, fg, line: faint, spot } = theme(); background(bg);
  // Where each beat falls
  lines(faint, 1.5); for (let c = 0; c < CELLS; c += 2) { const x = along(c, 0), y = lineOf(rowOf(c)) + Math.min(rowH * 0.42, size * 0.62); line(x, y, x, y + 6); }
  for (let r = 0; r < rows; r++) ink(trace(r, t), fg);
  if (playing && sound >= zero - 0.1) beads(sound, t, bg, fg, spot);
  if (held) ladder(fg, faint);
  const hand = grabs.get("show"); if (hand) { noFill(); stroke(fg); strokeWeight(2); circle(hand.x + hand.dx, hand.y + hand.dy, 30); }
}
// How far a finger has pulled, beside the finger: a mark for each speed, then a line for the tremolo. The dark one is where it is.
function ladder(fg, faint) {
  const g = [...grabs.values()].filter((g) => !g.key).sort((a, b) => Math.abs(b.pull) - Math.abs(a.pull))[0]; if (!g) return;
  const side = g.x + g.dx > width - 90 ? -1 : 1, x = constrain(g.x + g.dx + side * 46, 20, width - 20), at = (n) => g.y - n * g.notch, last = UP.length - 1, now = constrain(g.up, 1 - DOWN.length, last), pull = pullNow();
  lines(faint, 2); line(x, at(last), x, at(TOP));
  for (let i = 1 - DOWN.length; i <= last; i++) line(x, at(i), x + side * (i ? 10 : 16), at(i));
  const y = at(deepAt(pull) ? pull : now); lines(fg, 4); line(x, y, x + side * 22, y);
}
// The bead is what you hear. While you hold something, a hollow one goes on without you.
function beads(sound, t, bg, fg, spot) {
  const at = (cell, f) => { const x = along(cell, f), r = rowOf(cell); return [x, lineOf(r) + off(r, x, t)]; };
  if (held) { const p = mod(placeAt(sound), CELLS), [x, y] = at(Math.floor(p), p % 1); stroke(fg); strokeWeight(2); fill(bg); circle(x, y, 13); }
  if (!now1) return;
  const f = constrain((sound - now1.t) / (eighth() * now1.long), 0, 1), [x, y] = at(now1.cell, now1.back ? 1 - f : f); bead(x, y, 15, spot);
}

// What is on the screen now, as plain lines and dots, for the change from one sketch to the next: each string in a few lengths.
function outline() {
  const t = millis(), parts = 12 / rows, lines = [], dots = [];
  for (let r = 0; r < rows; r++) {
    const all = trace(r, t), n = parts * 119;
    for (let k = 0; k < parts; k++) lines.push(Array.from({ length: 120 }, (_, i) => all[Math.round(((k * 119 + i) / n) * (all.length - 1))].slice(0, 2)).flat());
  }
  if (playing && now1) dots.push([xOf(now1.cell), lineOf(rowOf(now1.cell)), 7.5]);
  return { lines, dots };
}
