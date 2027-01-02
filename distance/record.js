// The record. Each part of the song is a row of the wall.
//   Sideways       changes the part's style, and it stays where you leave it (unless "snap back" is on)
//   Up             throws it into a big spring reverb (spring.js), more of it the further you pull. Let go and it rings out. A quick flick knocks the spring
//   Down           plays it backwards. Let go and the part carries on
//   Tap            goes to that place in the song: the row is the whole song from left to right. The arrow keys go 10 s back or on
// Solo plays one part alone, and mute leaves one out, to judge each version by itself. Nothing here needs a tempo: every place is in seconds.
const $ = (id) => document.getElementById(id), all = (v) => PARTS.map(() => v);
let song = 0, form = "whole"; const whole = () => (form === "loop" ? SONGS[song] : SONGS[song].whole).seconds, around = (p) => (form === "loop" ? mod(p, whole()) : clamp(p, 0, whole()));
const S = { pos: all(0), wet: all(0), ring: all(0), hit: all(0), back: all(null), heard: all(true), t: 0, long: whole(), live: false, now: 0, away: 0, small: false, compact: false, x0: 0, w: 1 };
const rest = (st) => ({ ...S, pos: all(st - 2), wet: all(0), ring: all(0), hit: all(0), back: all(null), heard: all(true), live: false, away: 0, now: 0, small: true, compact: false });
// How each version is drawn and what it is called. Until a style has a version it looks and sounds like the original.
const table = (f) => SONGS.map((s, n) => Object.fromEntries(PARTS.map((p) => [p.name, STYLES.map(() => f(s, p.name, n + 1))])));
const WAVES = { loop: table((s, p) => s.waves[p]), whole: table((s, p) => s.whole.waves[p]) }, WORDS = { loop: table((s, p, n) => NAMES[p][n]), whole: table((s, p, n) => NAMES[p][n]) };

// ---------- the page ----------
let home = 2; const goal = all(0), pull = all(0), snap = document.querySelector("#snap input");
STYLES.forEach((s, i) => { const b = document.createElement("button"); b.type = "button"; b.append(document.createElement("canvas"), s.says); b.onclick = () => { home = i; goal.fill(i - 2); pressed(); }; $("styles").append(b); });
function dress() { [...$("styles").children].forEach((b, i) => Wall.tile(b.firstChild, rest(i))); sign($("sign"), "distance from view", C.chalk); pressed(); }
const pressed = () => [...$("styles").children].forEach((b, i) => b.setAttribute("aria-pressed", goal.every((v) => v === i - 2)));
const HELP_LOOP = "Pull a part sideways to change its style. Pull it up for spring reverb, or down to play it backwards.", HELP = "Pull a part sideways for its style, up for spring reverb, or down for backwards. Tap the wall to jump.", help = () => (form === "loop" ? HELP_LOOP : HELP);
$("say").textContent = help(); addEventListener("resize", dress);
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
    grabs.set(e.pointerId, { i, x: e.clientX, y: e.clientY, pos: S.pos[i], unit: Math.min(110, r.width / 6), axis: "", ly: e.clientY, lt: e.timeStamp, t: e.timeStamp, knocked: false });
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
    if (g.axis) $("say").textContent = g.axis === "style" ? called(g.i, Math.round(goal[g.i]) + 2) + ", " + STYLES[Math.round(goal[g.i]) + 2].says : doing[g.i] ? "backwards" : pull[g.i] > 0 ? "spring reverb" : help();
  });
  for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, (e) => {
    const g = grabs.get(e.pointerId); if (!g) return; grabs.delete(e.pointerId); move(g.i, false); pull[g.i] = 0; throwIn(g.i);
    if (g.axis === "style") { if (snap.checked) goal[g.i] = home - 2; else if (Math.abs(goal[g.i] - Math.round(goal[g.i])) < 0.25) goal[g.i] = Math.round(goal[g.i]); }   // it catches on a style when you let go close to one
    if (!grabs.size) $("say").textContent = help(); pressed();
    if (!g.axis && t === "pointerup" && form === "whole" && going && e.timeStamp - g.t < 500) { const u = (g.x - c.getBoundingClientRect().left - S.x0) / S.w; if (u > -0.03 && u < 1.02) jump(() => clamp(u, 0, 0.998) * whole()); }   // a tap: on to that place in the song
  });
}

// ---------- sound: for each song three parts in five styles ----------
// form "whole": the song from start to end. It comes in pieces of 8 s, and only the pieces near the one playing, in the styles near the ones in use, are
// unpacked, so a phone can hold it. form "loop": one passage going round, while versions are being chosen (admin.js).
const UP = 0.18, DOWN = 0.88, SEND = [1.5, 1.05, 1.6];   // seconds the tape takes to get up to speed, and to run down. SEND: how much of each part goes into the spring at full pull
const PIECE = 8, EDGE = 0.1, TAIL = 0.05, LAP = 0.006;   // seconds: a piece, what its file has extra at either end, how much of that is kept after it, and how long one piece hands over to the next
let ctx = null, bus = null, strip = null, ears = null, dry = null, throws = null, tank = null, out = null, master = null, voices = null, going = false, loading = false, halt = 0; const doing = all(false), fx = all(null);
// The motor. It was at speed a, p seconds into the record, at time t, and takes d seconds to reach speed b.
let motor = { t: 0, p: 0, a: 0, b: 0, d: 0 };
const placeAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.p + m.a * u + ((m.b - m.a) * u * u) / (2 * m.d) : m.p + ((m.a + m.b) / 2) * m.d + m.b * (u - m.d); };
const speedAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.a + ((m.b - m.a) * u) / m.d : m.b; };
// The other way round: when the record gets to place p. Never, if it is running down and stops before that.
function timeAt(p) {
  const m = motor, x = p - m.p, far = ((m.a + m.b) / 2) * m.d; if (x <= 0) return m.t; if (x > far) return m.b > 0 ? m.t + m.d + (x - far) / m.b : Infinity;
  const q = (m.b - m.a) / (2 * m.d); return m.t + (Math.abs(q) < 1e-9 ? x / m.a : (Math.sqrt(Math.max(0, m.a * m.a + 4 * q * x)) - m.a) / (2 * q));
}
const follow = (n, t) => { const end = motor.t + motor.d; n.playbackRate.cancelScheduledValues(t); n.playbackRate.setValueAtTime(speedAt(t), t); if (end > t) n.playbackRate.linearRampToValueAtTime(motor.b, end); };
function turn(to, long) { const t = ctx.currentTime, a = speedAt(t); motor = { t, p: placeAt(t), a, b: to, d: Math.max(0.02, long * Math.abs(to - a)) }; again(t); }
// After any change of speed: what is playing follows it, and what was lined up is lined up again for its new time.
function again(t) {
  for (const v of [...voices.flat(), ...fx.filter(Boolean)]) v.q = v.q.filter((x) => { if (x.t0 > t + 0.001) { x.n.stop(); x.e.disconnect(); return false; } follow(x.n, t); handover(x, t); return true; });
  tend();
}
// Everything the sound passes through, made once: style, part, solo and mute, then the straight way out and the way into the spring. The spring goes past
// the tape's own fade, so it rings on after the record stops.
function rig() {
  try { navigator.audioSession.type = "playback"; } catch (e) {} ctx = new AudioContext(); master = Master.on(ctx); master.song(song, 0);
  out = ctx.createGain(); out.connect(master.into); tank = Spring.on(ctx); tank.out.disconnect(); tank.out.connect(master.into); const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  dry = PARTS.map(() => gain(1, out)); throws = PARTS.map(() => gain(0, tank.into)); strip = PARTS.map((_, i) => { const g = gain(sounding(i) ? 1 : 0, dry[i]); g.connect(throws[i]); return g; }); bus = PARTS.map((_, i) => gain(1, strip[i]));
  ears = strip.map((g) => { const a = ctx.createAnalyser(); a.fftSize = 1024; g.connect(a); return a; }); voices = PARTS.map((_, i) => STYLES.map(() => ({ g: gain(0, bus[i]), q: [], share: 0 }))); setInterval(tend, 250);
}
// A call, Siri or a locked phone can stop all sound on the page, and Safari does not always start it again by itself.
const wake = () => { if (ctx && going && ctx.state !== "running") ctx.resume().catch(() => {}); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); }); addEventListener("pageshow", wake); addEventListener("focus", wake); addEventListener("pointerup", wake, true);
const throwIn = (i) => { if (!ctx) return; throws[i].gain.setTargetAtTime(SEND[i] * pull[i] ** 1.4, ctx.currentTime, 0.015); dry[i].gain.setTargetAtTime(1 - 0.6 * pull[i], ctx.currentTime, 0.03); };
const knock = (i, v) => { if (!ctx || !sounding(i)) return; ctx.resume(); tank.kick(v); S.ring[i] = Math.max(S.ring[i], v); };

// ---------- the files ----------
// Which version is in each place: takes.json, written from Rodi's choices (admin.js).
let takes = { format: "flac", slots: {} };
// A file, asked for again a few times if it gets lost on the way.
async function get(u, how) { for (let go = 0; ; go++) { try { const r = await fetch(u, how); if (r.ok || r.status === 404) return r; if (go > 3) return r; } catch (e) { if (go > 3) throw e; } await new Promise((ok) => setTimeout(ok, 250 * 2 ** go)); } }
const ready = get("takes.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((t) => { if (!t) return; takes = t; for (const [slot, v] of Object.entries(t.slots)) put(slot, v); dress(); }).catch(() => {}).then(() => Admin.start()).then(dress).catch((e) => console.error(e));
// One place on the record gets another version: its files, its drawing and its word. Until its whole song is made, the version before it still plays there.
function put(slot, v) {
  const [n, part, style] = slot.split("/"), st = STYLES.findIndex((s) => s.name === style), had = takes.slots[slot]; if (!v.song && had && had.song) v.song = had.song; takes.slots[slot] = v;
  WAVES.loop[n - 1][part][st] = v.wave || SONGS[n - 1].waves[part]; WORDS.loop[n - 1][part][st] = v.word || NAMES[part][n]; if (v.song) { WAVES.whole[n - 1][part][st] = v.song.wave; WORDS.whole[n - 1][part][st] = v.song.word || NAMES[part][n]; }
}
const fileOf = (n, i, st, k, f = form) => { const part = PARTS[i].name, v = takes.slots[`${n + 1}/${part}/${STYLES[st].name}`] || {}; return f === "loop" ? v.url || `stems/${n + 1}/${part}_original.${takes.format}` : v.song ? `${v.song.url}${k}.m4a?v=${v.song.v}` : `stems/${n + 1}/${part}/${k}.m4a`; };
const pieceAt = (p, f = form) => (f === "loop" ? 0 : Math.floor(p / PIECE)), lengthOf = (n, k, f) => (f === "loop" ? SONGS[n].seconds : Math.min(PIECE, SONGS[n].whole.seconds - k * PIECE)), pieces = (n) => Math.ceil(SONGS[n].whole.seconds / PIECE);
// Compressed files have a little of what comes before and after them, and each browser adds its own silence in front. A tick made the same way says how much,
// so everything is cut to the exact sample.
let early = null;
async function trim(b, u, long, more) {
  if (u.includes(".flac")) return b;
  early = early || get("stems/tick.m4a").then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((t) => { const x = t.getChannelData(0); let at = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i; return at - Math.round(0.2 * ctx.sampleRate); }).catch((e) => { early = null; throw e; });
  const from = Math.max(0, (await early) + Math.round(EDGE * ctx.sampleRate)), len = Math.round((long + more) * ctx.sampleRate), cut = ctx.createBuffer(b.numberOfChannels, len, ctx.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) cut.copyToChannel(b.getChannelData(c).subarray(from, from + len), c); return cut;
}
const shelf = new Map();   // file: { b: its sound, once unpacked, got: the promise of it }
function load(n, i, st, k, f = form) {
  const u = fileOf(n, i, st, k, f); let x = shelf.get(u); if (x) return x.got;
  x = { b: null, tries: 0 }; shelf.set(u, x); x.got = (async () => { const r = await get(u); if (!r.ok) throw new Error(u); x.b = await trim(await ctx.decodeAudioData(await r.arrayBuffer()), u, lengthOf(n, k, f), f === "loop" ? 0 : TAIL); return x.b; })();
  x.got.then(tend, () => setTimeout(() => { if (shelf.get(u) === x) shelf.delete(u); }, 1500)); return x.got;   // one that failed is asked for again a little later
}
const inUse = (i) => { const [c, d, g] = between(goal[i]); return [...new Set([g < 0.99 ? c : d, g > 0.01 ? d : c, ...(voices && S.live ? STYLES.map((_, st) => st).filter((st) => voices[i][st].share > 0) : [])])]; };   // where it is going, and whatever can still be heard
const nearby = (i) => { const u = inUse(i); return STYLES.map((_, st) => st).filter((st) => form === "loop" || u.some((v) => Math.abs(v - st) <= 1)); };
const first = (n, p, f = form) => Promise.all(PARTS.flatMap((_, i) => inUse(i).map((st) => load(n, i, st, pieceAt(p, f), f))));

// ---------- keeping it running ----------
// A piece fades in over the first 6 ms of its time, while the one before it, which is the same sound there, fades out.
function handover(x, t) {
  const g = x.e.gain; g.cancelScheduledValues(t); if (t > x.t0) g.setValueAtTime(1, t); else { g.setValueAtTime(x.soft ? 0 : 1, x.t0); if (x.soft > 0.1) g.linearRampToValueAtTime(0.71, x.t0 + x.soft / 2); if (x.soft) g.linearRampToValueAtTime(1, x.t0 + x.soft); }
  const t1 = x.until(); if (x.loop || !isFinite(t1)) return; if (t1 > t) { g.setValueAtTime(1, t1); g.linearRampToValueAtTime(0, t1 + LAP); }
}
function play(q, to, b, at, t, soft, until, more) { const n = ctx.createBufferSource(), e = ctx.createGain(), x = { n, e, t0: t, soft, until, b, ...more }; n.buffer = b; if (x.loop) { n.loop = true; n.loopEnd = whole(); } follow(n, t); n.connect(e).connect(to); handover(x, t); n.start(t, Math.max(0, at)); n.onended = () => { x.over = true; tend(); }; q.push(x); return x; }
// The same style in another version: the old one gives way while the new one comes in, as loud together as either alone.
const SWAP = 0.3, giveWay = (x, t) => { const g = x.e.gain; g.cancelScheduledValues(t); g.setValueAtTime(1, t); g.linearRampToValueAtTime(0.71, t + SWAP / 2); g.linearRampToValueAtTime(0, t + SWAP); x.n.stop(t + SWAP + 0.02); };
const retire = (x, t = ctx.currentTime, soft = 0.02) => { x.e.gain.cancelScheduledValues(t); x.e.gain.setTargetAtTime(0, t, soft); x.n.stop(Math.max(t, x.t0) + soft * 8); };
let tending = false;
function tend() {
  if (tending || !S.live || !voices) return; tending = true; try {
    const now = ctx.currentTime, p = placeAt(now), all8 = form === "loop"; if (!all8 && going && p >= whole()) return ended();
    const k0 = pieceAt(p), last = all8 ? 0 : pieces(song) - 1, keep = new Set(), ask = [[], [], [], []];
    PARTS.forEach((_, i) => { const used = inUse(i), near = nearby(i); STYLES.forEach((_, st) => {
      const v = voices[i][st]; v.q = v.q.filter((x) => !x.over); if (!near.includes(st)) { v.q.forEach((x) => retire(x)); v.q = []; return; }
      for (let k = Math.max(0, k0 - 1); k <= Math.min(last, k0 + 1); k++) {
        const u = fileOf(song, i, st, k), x = shelf.get(u); keep.add(u); if (!x) { if (k >= k0) ask[(used.includes(st) ? 0 : 2) + (k - k0)].push([i, st, k]); continue; } if (k < k0 || !x.b) continue;
        const had = v.q.find((y) => y.k === k); if (had && had.b === x.b) continue;
        const start = k * PIECE, t = Math.max(now + 0.03, k > k0 ? timeAt(start) : 0); if (!isFinite(t)) continue; const from = placeAt(t); if (!all8 && from >= start + lengthOf(song, k, form)) continue;
        play(v.q, v.g, x.b, all8 ? mod(from, whole()) : from - start, t, had ? SWAP : k > k0 ? LAP : k || from > 0.05 ? 0.012 : 0, () => timeAt(start + PIECE), { k, loop: all8 }); if (had) { giveWay(had, t); v.q = v.q.filter((y) => y !== had); }
      }
    }); backing(i, keep); });
    ask.flat().forEach(([i, st, k]) => load(song, i, st, k).catch(() => {}));
    if (!all8 && whole() - p < 12 && song < SONGS.length - 1) for (let i = 0; i < N; i++) for (const st of inUse(i)) { keep.add(fileOf(song + 1, i, st, 0)); load(song + 1, i, st, 0).catch(() => {}); }   // the next song is coming up
    if (next) for (let i = 0; i < N; i++) for (const st of inUse(i)) keep.add(fileOf(next.n, i, st, 0)); if (leap) leap.forEach((u) => keep.add(u));
    for (const u of shelf.keys()) if (!keep.has(u)) shelf.delete(u); weigh();
  } finally { tending = false; }
}
// How much of each style is heard. Every style has a share, and a part's shares add up to 1. A change goes straight from what is heard to what is asked for, never through the styles in between,
// slow at both ends and quickest in the middle; under a finger it keeps up with the finger. While a style's sound has not arrived, what was playing stays.
// The whole change is given to the sound's own clock at once, so it is as smooth on a slow phone as on a fast one.
// ALIKE: how nearly the same wave two styles of a part are, 0 to 1, measured over all versions. Two basses add up to more than two drum kits do; this keeps the middle of a change as loud as its ends.
const ALIKE = { any: [0.22, 0.65, 0.13], original: [0.03, 0.54, 0.03], heavy: [0.43, 0.76, 0.17] }, alike = (i, a, b) => ALIKE[a === 2 || b === 2 ? "original" : a > 2 && b > 2 ? "heavy" : "any"][i], EASE = 7, HELD = 32, paths = all(null);   // EASE, HELD: how fast, a second
// Where a change is, d seconds in: each style's share, and how fast that is moving.
function along(P, d) { const fall = Math.exp(-P.w * d), over = P.w * d > 14; return P.from.map(([s, v], j) => { const x = s - P.want[j], k = v + P.w * x; return over ? [P.want[j], 0] : [clamp(P.want[j] + (x + k * d) * fall, 0, 1), (v - P.w * k * d) * fall]; }); }
function gains(i, now) { let sum = 0; for (let a = 0; a < 5; a++) if (now[a][0]) for (let b = 0; b < 5; b++) if (now[b][0]) sum += a === b ? now[a][0] : alike(i, a, b) * Math.sqrt(now[a][0] * now[b][0]); return now.map(([s]) => (s ? Math.sqrt(s / sum) : 0)); }
function weigh() {
  const now = ctx.currentTime; voices.forEach((set, i) => {
    const P = paths[i], is = P ? along(P, now - P.t) : null, [a, b, f] = between(goal[i]), here = set.map((v) => v.q.some((x) => x.t0 <= now + 0.02 && !x.over)), want = [0, 0, 0, 0, 0]; if (is) set.forEach((v, j) => (v.share = is[j][0])); if (!here.includes(true)) here.fill(true);
    for (const [st, v] of [[a, Math.cos((f * Math.PI) / 2) ** 2], [b, Math.sin((f * Math.PI) / 2) ** 2]]) { if (v < 1e-9) continue; let to = st; if (!here[st]) here.forEach((h, j) => { const more = set[j].share - set[to].share; if (h && (!here[to] || more > 1e-6 || (Math.abs(more) <= 1e-6 && Math.abs(j - st) < Math.abs(to - st)))) to = j; }); want[to] += v; }
    const w = [...grabs.values()].some((g) => g.i === i && g.axis === "style") ? HELD : EASE; if (P && want.every((v, j) => Math.abs(v - P.want[j]) < 1e-4) && (w === P.w || now - P.t > 14 / P.w)) return;
    const Q = (paths[i] = { t: now, w, want, from: is || want.map((v) => [v, 0]) }), step = w === HELD ? 0.012 : 0.02, live = set.map((_, j) => want[j] > 0 || Q.from[j][0] > 0), n = is ? Math.ceil(14 / w / step) : 0;
    const put = (d, how) => { const g = gains(i, along(Q, d)); set.forEach((v, j) => { if (live[j]) v.g.gain[how](g[j], now + d); }); }; set.forEach((v, j) => { v.share = Q.from[j][0]; v.g.gain.cancelScheduledValues(now); if (!live[j]) v.g.gain.setValueAtTime(0, now); });
    put(0, "setValueAtTime"); for (let k = 1; k <= n; k++) put(k === n ? 15 / w : k * step, "linearRampToValueAtTime");
  });
}
const settle = () => { paths.fill(null); for (const v of voices.flat()) v.share = 0; };   // nothing is playing, so the next sound starts where it is asked for
// The same place, for the ear: part i's new version for style st takes over in time, whether or not the record is running.
async function swap(i, st) { if (!ctx || form !== "loop" || !S.live) return; await load(song, i, st, 0); tend(); }
// Another song: the tape runs down, and comes up again on the new one from its start. Every part stays in the style it was in.
let next = null, leap = null;
function pick(n) {
  if (n === (next ? next.n : song)) return;
  next = { n, play: next ? next.play : going || loading }; if (next.play && ctx) first(n, 0).catch(() => {}); button(); if (S.live) stop(); else change();
}
function change() {
  clearTimeout(halt); const { n, play } = next; next = null; for (let i = 0; i < N; i++) { move(i, false); pull[i] = 0; throwIn(i); } grabs.clear();
  song = n; if (master) master.song(n, 0.3); S.t = 0; S.long = whole(); dress(); $("say").textContent = help(); if (play && !loading) start(); else button();
}
// At its end a song makes way for the next one, as on a record. After the last one it stops.
function ended() {
  going = false; silence(); S.live = false; S.t = 0; if (song < SONGS.length - 1) { next = { n: song + 1, play: true }; halt = setTimeout(change, 900); } button();
}
function silence() { const t = ctx.currentTime; for (let k = 0; k < N; k++) { quiet(k, t); S.back[k] = null; } for (const v of voices.flat()) { v.q.forEach((x) => retire(x, t, 0.003)); v.q = []; } }
async function start() {
  if (S.live) { going = true; clearTimeout(halt); out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(1, ctx.currentTime, 0.01); turn(1, UP); button(); return; }   // caught while it was running down
  if (!ctx) rig(); ctx.resume(); loading = true; button(); const wait = setTimeout(() => ($("say").textContent = "Loading the song."), 250);
  try { await ready; for (let n = -1, f = ""; n !== song || f !== form; ) { n = song; f = form; await first(n, S.t); } }   // if another song was picked meanwhile, load that instead
  catch (e) { $("say").textContent = "The sound did not load. Press play to try again."; console.error(e); return; } finally { clearTimeout(wait); loading = false; button(); }
  $("say").textContent = help(); const t = ctx.currentTime + 0.05; out.gain.cancelScheduledValues(0); out.gain.value = 1; motor = { t, p: S.t, a: 0, b: 1, d: UP }; for (const b of bus) { b.gain.cancelScheduledValues(0); b.gain.value = 1; }
  settle(); S.live = going = true; tend(); button();
}
// It runs down like a tape, and next time it carries on from where it stopped.
function stop() {
  if (!going) return; going = false; button(); turn(0, DOWN); const end = motor.t + motor.d; out.gain.setValueAtTime(1, Math.max(ctx.currentTime, end - 0.12)); out.gain.linearRampToValueAtTime(0, end);
  halt = setTimeout(() => { S.t = around(placeAt(end)); silence(); S.live = false; if (next) change(); }, (end - ctx.currentTime) * 1000 + 40);
}
// To another place in the song, or to the other form of it. to: gives the new place from the old one. The record plays on until the sound for it is there.
let jumps = 0;
async function jump(to, f = form) {
  const me = ++jumps, n = song; if (!S.live || !going) { S.t = to(S.t); form = f; S.long = whole(); if (!loading) dress(); return; }
  const near = to(S.t); leap = PARTS.flatMap((_, i) => inUse(i).map((st) => fileOf(n, i, st, pieceAt(near, f), f)));
  try { await first(n, near, f); } catch (e) { console.error(e); } if (me !== jumps) return; leap = null; if (n !== song || !S.live || !going) { if (f !== form && n === song) { S.t = to(S.t); form = f; S.long = whole(); dress(); } else if (f !== form) { form = f; S.t = 0; S.long = whole(); dress(); } return; }
  for (let i = 0; i < N; i++) move(i, false); const t = ctx.currentTime + 0.01, p = clamp(to(S.t), 0, Infinity); for (const v of voices.flat()) { v.q.forEach((x) => retire(x, t, 0.004)); v.q = []; } form = f; S.long = whole(); motor = { t, p, a: 1, b: 1, d: 0 }; tend(); dress();
}
// The versions' switch: on for the loop, off for the whole song, from the same moment in it where there is one.
function shape(f) { const L = SONGS[song], from = L.whole.passage; if (f === (shape.to || form)) return; shape.to = f; jump((p) => (f === "whole" ? p + from : p >= from && p < from + L.seconds ? p - from : 0), f); $("say").textContent = f === "whole" ? HELP : HELP_LOOP; }
function button() {
  const on = going || loading || (next && next.play), s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "stop" : "play"); s.setAttribute("label", on ? "stop" : "play"); $("play").disabled = loading;
  [...$("tracks").children].forEach((li, i) => li.firstChild.setAttribute("aria-pressed", i === (next ? next.n : song)));
}
$("play").onclick = () => { if (next) { next.play = !next.play; button(); } else going ? stop() : start(); };
SONGS.forEach((s, i) => { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.textContent = s.name; b.onclick = () => pick(i); li.append(b); $("tracks").append(li); });
addEventListener("keydown", (e) => { const by = { ArrowLeft: -10, ArrowRight: 10 }[e.key]; if (!by || e.altKey || e.metaKey || e.ctrlKey || form !== "whole" || !going || e.target.closest("input, textarea")) return; e.preventDefault(); jump((p) => clamp(p + by, 0, whole() - 1)); });

// ---------- backwards ----------
// From where the part is now. The rest of the record runs on underneath, and so does the part itself, silently.
const turned = new WeakMap(); function reversed(b) { if (!turned.has(b)) { const r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice().reverse(), c); turned.set(b, r); } return turned.get(b); }
function quiet(k, t) { if (!fx[k]) return; for (const x of fx[k].q) retire(x, t, 0.004); fx[k] = null; }
function move(i, back) {
  if (doing[i] === back) return; doing[i] = back; if (!S.live) { S.back[i] = null; return; } const now = ctx.currentTime;
  if (!back) { S.back[i] = null; quiet(i, now); bus[i].gain.cancelScheduledValues(now); bus[i].gain.setTargetAtTime(1, now, 0.004); return; }
  if (!going) return; const t = now + 0.02; quiet(i, t); fx[i] = { q: [], t, from: around(placeAt(t)), at: placeAt(t), st: clamp(Math.round(S.pos[i]) + 2, 0, 4) }; S.back[i] = fx[i].from; bus[i].gain.cancelScheduledValues(now); bus[i].gain.setTargetAtTime(0, t, 0.003); tend();
}
// Lines up what part i needs to go on backwards: the piece it is in, and the one before that.
function backing(i, keep) {
  const F = fx[i]; if (!F) return; F.q = F.q.filter((x) => !x.over); const now = Math.max(F.t, ctx.currentTime + 0.02), place = (t) => F.from - (placeAt(t) - F.at), when = (p) => timeAt(F.at + F.from - p);
  if (form === "loop") { const u = fileOf(song, i, F.st, 0), x = shelf.get(u); keep.add(u); if (x && x.b && !F.q.length) play(F.q, strip[i], reversed(x.b), mod(whole() - place(now), whole()), now, 0.006, () => Infinity, { k: 0, loop: true }); return; }
  const k0 = Math.floor((place(now) - LAP) / PIECE); for (let k = k0; k >= Math.max(0, k0 - 1); k--) {
    const u = fileOf(song, i, F.st, k), x = shelf.get(u); keep.add(u); if (!x) { load(song, i, F.st, k).catch(() => {}); continue; } if (!x.b || F.q.some((y) => y.k === k)) continue;
    const top = (k + 1) * PIECE + LAP, t = k < k0 ? when(top) : now; if (!isFinite(t)) continue; play(F.q, strip[i], reversed(x.b), x.b.duration - (Math.min(place(t), top) - k * PIECE), t, LAP, () => (k ? when(k * PIECE + LAP) : when(0)), { k });
  }
}

// ---------- every frame ----------
let last = performance.now(); const wave = new Float32Array(1024), most = all(0);
// How loud part i is this moment, 0 to 1, against the loudest it has been lately.
function level(i, dt) { ears[i].getFloatTimeDomainData(wave); let e = 0; for (const v of wave) e += v * v; e = Math.sqrt(e / wave.length); most[i] = Math.max(e, 0.02, most[i] * Math.exp(-dt / 12)); return (e / most[i]) ** 0.8; }
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; S.now = t / 1000; if (S.live) S.t = around(placeAt(ctx.currentTime - (ctx.outputLatency || 0))); S.away += ((S.live ? 1 : 0) - S.away) * Math.min(1, dt * 5);
  const held = all(false); for (const g of grabs.values()) if (g.axis === "style") held[g.i] = true;
  PARTS.forEach((_, i) => {
    S.pos[i] += (goal[i] - S.pos[i]) * Math.min(1, dt * (held[i] ? 30 : 9)); if (Math.abs(goal[i] - S.pos[i]) < 0.004) S.pos[i] = goal[i]; S.wet[i] += (pull[i] - S.wet[i]) * Math.min(1, dt * 18); if (S.wet[i] < 0.002) S.wet[i] = 0;
    const loud = S.live && S.heard[i] ? level(i, dt) : 0; S.hit[i] += (loud - S.hit[i]) * Math.min(1, dt * (loud > S.hit[i] ? 40 : 9));
    S.ring[i] = Math.max(S.ring[i] * Math.exp(-dt * 1.3), S.wet[i] * S.hit[i]); if (S.ring[i] < 0.004) S.ring[i] = 0;
  });
  if (S.live) weigh();
  Wall.render(S); place(); Admin.watch(); requestAnimationFrame(frame);
}
listen(); button(); dress(); Wall.start($("wall")).then(() => { Wall.render(S); dress(); }).catch((e) => console.error(e)); requestAnimationFrame(frame);
