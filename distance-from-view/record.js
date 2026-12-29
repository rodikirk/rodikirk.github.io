// The record. Each part of the song is a row of the wall.
//   Sideways       changes the part's style, and it stays where you leave it (unless "snap back" is on)
//   Up             throws it into a big spring reverb (spring.js), more of it the further you pull. Let go and it rings out. A quick flick knocks the spring
//   Down           plays it backwards. Let go and the part carries on
// Solo plays one part alone, and mute leaves one out, to judge each version by itself. Nothing here needs a tempo: every place is in seconds.
const $ = (id) => document.getElementById(id), all = (v) => PARTS.map(() => v);
let song = 0; const whole = () => SONGS[song].seconds;
const S = { pos: all(0), wet: all(0), ring: all(0), hit: all(0), back: all(null), heard: all(true), t: 0, long: whole(), live: false, now: 0, away: 0, small: false, compact: false, x0: 0, w: 1 };
const rest = (st) => ({ ...S, pos: all(st - 2), wet: all(0), ring: all(0), hit: all(0), back: all(null), heard: all(true), live: false, away: 0, now: 0, small: true, compact: false });
// How each version is drawn and what it is called. Until a style has a version it looks and sounds like the original.
const WAVES = SONGS.map((s) => Object.fromEntries(PARTS.map((p) => [p.name, STYLES.map(() => s.waves[p.name])]))), WORDS = SONGS.map((_, n) => Object.fromEntries(PARTS.map((p) => [p.name, STYLES.map(() => NAMES[p.name][n + 1])])));

// ---------- the page ----------
let home = 2; const goal = all(0), pull = all(0), snap = document.querySelector("#snap input");
STYLES.forEach((s, i) => { const b = document.createElement("button"); b.type = "button"; b.append(document.createElement("canvas"), s.name); b.onclick = () => { home = i; goal.fill(i - 2); pressed(); }; $("styles").append(b); });
function dress() { [...$("styles").children].forEach((b, i) => Wall.tile(b.firstChild, rest(i))); sign($("sign"), "distance from view", C.chalk); pressed(); }
const pressed = () => [...$("styles").children].forEach((b, i) => b.setAttribute("aria-pressed", goal.every((v) => v === i - 2)));
const HELP = "Pull a part sideways to change its style. Pull it up for spring reverb, or down to play it backwards.";
$("say").textContent = HELP; addEventListener("resize", dress);
snap.addEventListener("change", () => { if (snap.checked) goal.fill(home - 2); pressed(); });

// ---------- solo and mute ----------
// One solo at a time. Soloing a muted part unmutes it, and muting the soloed part ends the solo.
const mute = all(false); let solo = -1;
function sounding(i) { return solo < 0 ? !mute[i] : solo === i; }
const strips = PARTS.map((p, i) => {
  const d = document.createElement("div"), make = (name, act) => { const b = document.createElement("button"); b.type = "button"; b.textContent = name; b.setAttribute("aria-label", name + " " + p.name); b.onclick = () => { act(); listen(); }; d.append(b); return b; };
  const s = make("solo", () => { solo = solo === i ? -1 : i; mute[i] = false; }), m = make("mute", () => { mute[i] = solo === i || !mute[i]; if (solo === i) solo = -1; });
  $("strips").append(d); return { d, s, m, was: "" };
});
function listen() { strips.forEach((q, i) => { S.heard[i] = sounding(i); q.s.setAttribute("aria-pressed", solo === i); q.m.setAttribute("aria-pressed", mute[i]); if (strip) strip[i].gain.setTargetAtTime(sounding(i) ? 1 : 0, ctx.currentTime, 0.006); }); }
// The buttons stand at the end of their part's row: dark on bare wall, pale where the paint has reached them.
function place() {
  const slim = S.compact, P = plan($("wall").clientWidth, $("wall").clientHeight, slim); strips.forEach((q, i) => {
    const painted = slim || cover(S.pos[i]) > 0.93, y = P.top + i * P.row + (slim ? P.row - P.hold : 0), h = slim ? P.hold : P.row, now = [y.toFixed(1), h.toFixed(1), painted].join(); if (now === q.was) return; q.was = now;
    q.d.style.cssText = `top:${y}px;height:${h}px;--ink:var(${painted ? "--chalk" : "--bare"});--back:var(${painted ? "--black" : "--chalk"})`;
  });
}

// ---------- hands ----------
const grabs = new Map();
{ const c = $("wall");
  c.addEventListener("pointerdown", (e) => {
    const r = c.getBoundingClientRect(), P = plan(r.width, r.height, S.compact), i = clamp(Math.floor((e.clientY - r.top - P.top) / P.row), 0, N - 1);
    if (e.button || [...grabs.values()].some((g) => g.i === i)) return; try { c.setPointerCapture(e.pointerId); } catch (x) {}
    grabs.set(e.pointerId, { i, x: e.clientX, y: e.clientY, pos: S.pos[i], unit: Math.min(110, r.width / 6), axis: "", ly: e.clientY, lt: e.timeStamp, knocked: false });
  });
  c.addEventListener("pointermove", (e) => {
    const g = grabs.get(e.pointerId); if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y, dt = e.timeStamp - g.lt;
    if (!g.axis && Math.hypot(dx, dy) > 9) g.axis = Math.abs(dx) > Math.abs(dy) ? "style" : "move";   // one or the other, never both
    if (g.axis === "style") goal[g.i] = clamp(g.pos + dx / g.unit, -2, 2);
    if (g.axis === "move") {
      const up = -dy; pull[g.i] = clamp((up - 14) / 130, 0, 1); move(g.i, up < -26); throwIn(g.i);
      if (dt > 0) { const fast = (g.ly - e.clientY) / dt; if (fast > 1.3 && up > 24 && !g.knocked) { g.knocked = true; knock(g.i, clamp(fast / 4, 0.3, 1)); } if (fast < 0.1) g.knocked = false; }
    }
    if (dt > 0) { g.ly = e.clientY; g.lt = e.timeStamp; }
    if (g.axis) $("say").textContent = g.axis === "style" ? called(g.i, Math.round(goal[g.i]) + 2) + ", " + STYLES[Math.round(goal[g.i]) + 2].name : doing[g.i] ? "backwards" : pull[g.i] > 0 ? "spring reverb" : HELP;
  });
  for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, (e) => {
    const g = grabs.get(e.pointerId); if (!g) return; grabs.delete(e.pointerId); move(g.i, false); pull[g.i] = 0; throwIn(g.i);
    if (g.axis === "style") { if (snap.checked) goal[g.i] = home - 2; else if (Math.abs(goal[g.i] - Math.round(goal[g.i])) < 0.25) goal[g.i] = Math.round(goal[g.i]); }   // it catches on a style when you let go close to one
    if (!grabs.size) $("say").textContent = HELP; pressed();
  });
}

// ---------- sound: for each song three stems in five styles, all the same length and always running together ----------
const UP = 0.18, DOWN = 0.88, SEND = [1.5, 1.05, 1.6];   // seconds the tape takes to get up to speed, and to run down. SEND: how much of each part goes into the spring at full pull
let ctx = null, bufs = null, nodes = [], gains = null, bus = null, strip = null, dry = null, throws = null, tank = null, out = null, master = null, going = false, loading = false, halt = 0; const turned = new Map(), doing = all(false), fx = all(null);
// The motor. It was at speed a, p seconds into the record, at time t, and takes d seconds to reach speed b.
let motor = { t: 0, p: 0, a: 0, b: 0, d: 0 };
const placeAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.p + m.a * u + ((m.b - m.a) * u * u) / (2 * m.d) : m.p + ((m.a + m.b) / 2) * m.d + m.b * (u - m.d); };
const speedAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.a + ((m.b - m.a) * u) / m.d : m.b; };
const follow = (n, t) => { const end = motor.t + motor.d; n.playbackRate.cancelScheduledValues(t); n.playbackRate.setValueAtTime(speedAt(t), t); if (end > t) n.playbackRate.linearRampToValueAtTime(motor.b, end); };
function turn(to, long) { const t = ctx.currentTime, a = speedAt(t); motor = { t, p: placeAt(t), a, b: to, d: Math.max(0.02, long * Math.abs(to - a)) }; for (const n of [...nodes, ...fx.filter(Boolean).map((f) => f.n)]) follow(n, t); }
// Everything the sound passes through, made once: part, solo and mute, then the straight way out and the way into the spring. The spring goes past
// the tape's own fade, so it rings on after the record stops.
function rig() {
  try { navigator.audioSession.type = "playback"; } catch (e) {} ctx = new AudioContext(); master = Master.on(ctx); master.song(song, 0);
  out = ctx.createGain(); out.connect(master.into); tank = Spring.on(ctx); tank.out.disconnect(); tank.out.connect(master.into); const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  dry = PARTS.map(() => gain(1, out)); throws = PARTS.map(() => gain(0, tank.into)); strip = PARTS.map((_, i) => { const g = gain(sounding(i) ? 1 : 0, dry[i]); g.connect(throws[i]); return g; }); bus = PARTS.map((_, i) => gain(1, strip[i]));
}
// A call, Siri or a locked phone can stop all sound on the page, and Safari does not always start it again by itself.
const wake = () => { if (ctx && going && ctx.state !== "running") ctx.resume().catch(() => {}); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); }); addEventListener("pageshow", wake); addEventListener("focus", wake); addEventListener("pointerup", wake, true);
const throwIn = (i) => { if (!ctx) return; throws[i].gain.setTargetAtTime(SEND[i] * pull[i] ** 1.4, ctx.currentTime, 0.015); dry[i].gain.setTargetAtTime(1 - 0.6 * pull[i], ctx.currentTime, 0.03); };
const knock = (i, v) => { if (!ctx || !sounding(i)) return; ctx.resume(); tank.kick(v); S.ring[i] = Math.max(S.ring[i], v); };
// Which version is in each place: takes.json, written from Rodi's choices (admin.js).
let takes = { format: "flac", slots: {} };
const ready = fetch("takes.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((t) => { if (!t) return; takes = t; for (const [slot, v] of Object.entries(t.slots)) put(slot, v); dress(); }).catch(() => {}).then(() => Admin.start()).then(dress).catch((e) => console.error(e));
// One place on the record gets another version: its file, its drawing and its word.
function put(slot, v) { const [n, part, style] = slot.split("/"), st = STYLES.findIndex((s) => s.name === style); WAVES[n - 1][part][st] = v.wave || SONGS[n - 1].waves[part]; WORDS[n - 1][part][st] = v.word || NAMES[part][n]; takes.slots[slot] = v; if (parcel && parcel.n === n - 1) parcel = null; }
// The same, for the ear: part i's new file for style st takes over in time, whether or not the record is running.
const newest = {};
async function swap(i, st) {
  if (!bufs) return; const u = fileOf(song, PARTS[i].name, STYLES[st].name), set = bufs, key = i + "/" + st; newest[key] = u;
  const got = await fetch(u); if (!got.ok) throw new Error(u); const b = await ctx.decodeAudioData(await got.arrayBuffer()).then((b) => trim(b, u)); if (newest[key] !== u || bufs !== set) return;
  turned.delete(set[i][st]); set[i][st] = b; if (!gains || !S.live) return;
  const t = ctx.currentTime + 0.03, old = gains[i][st], g = ctx.createGain(), n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.loopEnd = whole(); g.gain.value = 0; follow(n, t);
  n.connect(g).connect(bus[i]); n.start(t, mod(placeAt(t), whole())); g.n = n; nodes.push(n); gains[i][st] = g; nodes = nodes.filter((q) => q !== old.n); old.gain.cancelScheduledValues(ctx.currentTime); old.gain.setTargetAtTime(0, t, 0.02); old.n.stop(t + 0.2);
}
const fileOf = (n, part, style) => (takes.slots[`${n + 1}/${part}/${style}`] || {}).url || `stems/${n + 1}/${part}_original.${takes.format}`;
// Compressed files have a little of the loop's end before it and of its start after it, and each browser adds its own silence in front. A tick made the
// same way says how much, so every loop is cut to the exact sample.
let early = null;
async function trim(b, u) {
  if (u.includes(".flac")) return b;
  early = early || fetch("stems/tick.m4a").then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((t) => { const x = t.getChannelData(0); let at = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i; return at - Math.round(0.2 * ctx.sampleRate); });
  const from = Math.max(0, (await early) + Math.round(0.1 * ctx.sampleRate)), len = Math.round(whole() * ctx.sampleRate), cut = ctx.createBuffer(b.numberOfChannels, len, ctx.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) cut.copyToChannel(b.getChannelData(c).subarray(from, from + len), c); return cut;
}
// Only one song's sound is unpacked at a time: each takes about 160 MB. The files of the next one are fetched while the tape runs down.
let parcel = null;
function files(n) {
  if (!parcel || parcel.n !== n) { parcel = { n, got: ready.then(() => Promise.all(PARTS.map((p) => Promise.all(STYLES.map(async (s) => { const u = fileOf(n, p.name, s.name), r = await fetch(u); if (!r.ok) throw new Error(u); return { u, a: await r.arrayBuffer() }; }))))) }; parcel.got.catch(() => {}); }
  return parcel.got;
}
// Another song: the tape runs down, and comes up again on the new one from its start. Every part stays in the style it was in.
let next = null;
function pick(n) {
  if (n === (next ? next.n : song)) return;
  next = { n, play: next ? next.play : going || loading }; if (next.play) files(n); button(); if (S.live) stop(); else change();
}
function change() {
  const { n, play } = next; next = null; for (let i = 0; i < N; i++) { move(i, false); pull[i] = 0; throwIn(i); } grabs.clear();
  song = n; if (master) master.song(n, 0.3); S.t = 0; S.long = whole(); bufs = null; turned.clear(); dress(); $("say").textContent = HELP; if (play && !loading) start(); else button();
}
async function start() {
  if (S.live) { going = true; clearTimeout(halt); out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(1, ctx.currentTime, 0.01); turn(1, UP); button(); return; }   // caught while it was running down
  if (!ctx) rig(); ctx.resume();
  if (!bufs) {
    loading = true; button(); $("say").textContent = "Loading the song."; let got = null, n;
    try { do { n = song; const raw = await files(n); if (n !== song) continue; parcel = null; got = await Promise.all(raw.map((set) => Promise.all(set.map((f) => ctx.decodeAudioData(f.a).then((b) => trim(b, f.u)))))); } while (n !== song); }   // if another song was picked meanwhile, load that instead
    catch (e) { parcel = null; $("say").textContent = "The sound did not load. Press play to try again."; console.error(e); return; } finally { loading = false; button(); }
    bufs = got; $("say").textContent = HELP;
  }
  const t = ctx.currentTime + 0.06; out.gain.cancelScheduledValues(0); out.gain.value = 1; motor = { t, p: S.t, a: 0, b: 1, d: UP }; for (const b of bus) { b.gain.cancelScheduledValues(0); b.gain.value = 1; }
  gains = bufs.map((set, k) => set.map((b, j) => { const n = ctx.createBufferSource(), g = ctx.createGain(), [lo, hi, f] = between(S.pos[k]); n.buffer = b; n.loop = true; n.loopEnd = whole(); g.gain.value = j === lo ? Math.cos((f * Math.PI) / 2) : j === hi ? Math.sin((f * Math.PI) / 2) : 0;   /* not left to frame(): browsers stop that while the page is hidden */ follow(n, t); n.connect(g).connect(bus[k]); n.start(t, motor.p); nodes.push(n); g.n = n; return g; }));
  S.live = going = true; button();
}
// It runs down like a tape, and next time it carries on from where it stopped.
function stop() {
  if (!going) return; going = false; button(); turn(0, DOWN); const end = motor.t + motor.d; out.gain.setValueAtTime(1, Math.max(ctx.currentTime, end - 0.12)); out.gain.linearRampToValueAtTime(0, end);
  halt = setTimeout(() => { S.t = mod(placeAt(end), whole()); for (let k = 0; k < N; k++) { quiet(k, ctx.currentTime); S.back[k] = null; } for (const n of nodes) n.stop(); nodes = []; gains = null; S.live = false; if (next) change(); }, (end - ctx.currentTime) * 1000 + 40);
}
function button() {
  const on = going || loading || (next && next.play), s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "stop" : "play"); s.setAttribute("label", on ? "stop" : "play"); $("play").disabled = loading;
  [...$("tracks").children].forEach((li, i) => li.firstChild.setAttribute("aria-pressed", i === (next ? next.n : song)));
}
$("play").onclick = () => { if (next) { next.play = !next.play; button(); } else going ? stop() : start(); };
SONGS.forEach((s, i) => { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.textContent = s.name; b.onclick = () => pick(i); li.append(b); $("tracks").append(li); });
function reversed(b) { if (!turned.has(b)) { const r = ctx.createBuffer(b.numberOfChannels, Math.min(b.length, Math.round(whole() * b.sampleRate)), b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice(0, r.length).reverse(), c); turned.set(b, r); } return turned.get(b); }
function quiet(k, t) { if (!fx[k]) return; fx[k].g.gain.setTargetAtTime(0, t, 0.004); fx[k].n.stop(t + 0.04); fx[k] = null; }
// Backwards, from where the part is now. The rest of the record runs on underneath, and so does the part itself, silently.
function move(i, back) {
  if (doing[i] === back) return; doing[i] = back; if (!S.live) { S.back[i] = null; return; }
  if (!back) { S.back[i] = null; quiet(i, ctx.currentTime); bus[i].gain.cancelScheduledValues(ctx.currentTime); bus[i].gain.setTargetAtTime(1, ctx.currentTime, 0.004); return; }
  if (!going) return;
  const b = reversed(bufs[i][clamp(Math.round(S.pos[i]) + 2, 0, 4)]), t = ctx.currentTime + 0.02, from = mod(placeAt(t), whole()), g = ctx.createGain(), n = ctx.createBufferSource(); S.back[i] = from; quiet(i, t); g.connect(strip[i]); n.buffer = b; n.loop = true; follow(n, t); n.connect(g); g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, 0.003); n.start(t, mod(whole() - from, whole()));
  bus[i].gain.cancelScheduledValues(ctx.currentTime); bus[i].gain.setTargetAtTime(0, t, 0.003); fx[i] = { n, g };
}

// ---------- every frame ----------
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; S.now = t / 1000; if (S.live) S.t = mod(placeAt(ctx.currentTime - (ctx.outputLatency || 0)), whole()); S.away += ((S.live ? 1 : 0) - S.away) * Math.min(1, dt * 5);
  const held = all(false); for (const g of grabs.values()) if (g.axis === "style") held[g.i] = true;
  PARTS.forEach((_, i) => {
    S.pos[i] += (goal[i] - S.pos[i]) * Math.min(1, dt * (held[i] ? 30 : 9)); if (Math.abs(goal[i] - S.pos[i]) < 0.004) S.pos[i] = goal[i]; S.wet[i] += (pull[i] - S.wet[i]) * Math.min(1, dt * 18); if (S.wet[i] < 0.002) S.wet[i] = 0;
    const [a, b, f] = between(S.pos[i]), at = S.back[i] === null ? S.t : mod(2 * S.back[i] - S.t, S.long), j = Math.min(479, Math.floor((at / S.long) * 480)), loud = S.live && S.heard[i] ? mix(drawn(i, a)[j][0], drawn(i, b)[j][0], f) / 99 : 0; S.hit[i] += (loud - S.hit[i]) * Math.min(1, dt * (loud > S.hit[i] ? 40 : 9));
    S.ring[i] = Math.max(S.ring[i] * Math.exp(-dt * 1.3), S.wet[i] * S.hit[i]); if (S.ring[i] < 0.004) S.ring[i] = 0;
  });
  if (gains) gains.forEach((set, k) => { const [a, b, f] = between(S.pos[k]); set.forEach((g, j) => g.gain.setTargetAtTime(j === a ? Math.cos((f * Math.PI) / 2) : j === b ? Math.sin((f * Math.PI) / 2) : 0, ctx.currentTime, 0.02)); });
  Wall.render(S); place(); Admin.watch(); requestAnimationFrame(frame);
}
listen(); button(); dress(); Wall.start($("wall")).then(() => { Wall.render(S); dress(); }).catch((e) => console.error(e)); requestAnimationFrame(frame);
