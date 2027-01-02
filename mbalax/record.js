// The record. The bill names each part, and the line-up shows what it is playing. Both are the same three parts, so
// either can be pulled.
//   Sideways       changes the part's style, and it stays where you leave it (unless "spring back" is on)
//   Up             repeats what is sounding in triplets, faster the further you pull. Let go and the part carries on, over the tail of the repeat (tail.js)
//   Down           plays it backwards. Let go and the part carries on
// The songs play from bar 1 to the end, and one after another. Only while versions are being chosen (admin.js) does it go round one passage of 64 beats.
// Solo plays one part alone, and mute leaves one out, to judge each version by itself.
const $ = (id) => document.getElementById(id), N = PARTS.length, all = (v) => PARTS.map(() => v);
let LOOP = 64, loop = true, FULL = null;   // LOOP: how many beats what is playing has. FULL: where the whole songs are (songs.json, song.py)
const ROLL = [4 / 3, 2 / 3, 1 / 3, 1 / 6], TIMES = [2, 3, 5, 8];   // how long each repeat is, in beats. All are triplets: half note, quarter, eighth, sixteenth. TIMES: how many letters stand for it
const S = { pos: all(0), lean: all(0), lift: all(0), hit: all(0), flip: all(1), roll: all(null), back: all(null), grab: all(0.5), beat: 0, live: false };
const rest = (st) => ({ ...S, pos: all(st - 2), lean: all(0), lift: all(0), hit: all(0), flip: all(1), roll: all(null), live: false, small: true });

// ---------- the bill ----------
const share = (p, n, k) => { const all = (p.by = p.by || {})[n] = p.by[n] || Array.from({ length: n }, (_, j) => p.hits.filter((h) => Math.floor((h[0] / p.beats) * n) === j).reduce((a, h) => a + h[1], 0)); return all[k] / Math.max(...all); };
const tallOf = (q) => { let a = 1e9, b = -1e9; for (const [, v] of q) for (let i = 1; i < v.length; i += 2) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } return [a, b]; };
// Every letter fills its block, as wood type cut to fit would.
function letter(g, path, x, y, w, h, skew = 0) {
  const [a, b] = box(path), [c, d] = tallOf(path), sx = w / (b - a), sy = h / (d - c), P = (v) => { const out = []; for (let i = 0; i < v.length; i += 2) { const up = (v[i + 1] - c) * sy; out.push(x + (v[i] - a) * sx + up * skew, y - up); } return out; };
  g.beginPath(); for (const [o, v] of path) { const q = P(v); o === "moveTo" ? g.moveTo(...q) : o === "lineTo" ? g.lineTo(...q) : o === "qCurveTo" ? g.quadraticCurveTo(...q) : o === "curveTo" ? g.bezierCurveTo(...q) : g.closePath(); }
}
// The letters in a line now. Between two styles it starts in one and ends in the other.
function letters(p, i, S) {
  const [a, b, f] = between(S.pos[i]), A = called(p.name, a), B = called(p.name, b), ka = Math.round((1 - f) * A.length), kb = f > 0 ? Math.round(f * B.length) : 0, out = [];
  for (let k = 0; k < ka; k++) out.push({ ch: A[k], st: a, k, n: A.length }); for (let k = B.length - kb; k < B.length; k++) out.push({ ch: B[k], st: b, k, n: B.length });
  if (S.roll[i]) { const at = Math.min(out.length - 1, Math.floor((mod(S.roll[i].from, p.beats) / p.beats) * out.length)), one = out[at]; return [...out.slice(0, at), ...Array.from({ length: TIMES[S.roll[i].step] }, (_, e) => ({ ...one, e }))]; }   // "drums" becomes "drummmm"
  return out;
}
function rows(H, S) { const want = PARTS.map((p, i) => (p.bars + 0.9) * (1 + 0.55 * Math.abs(S.lift[i]))), sum = want.reduce((a, b) => a + b, 0); return want.map((v) => (v / sum) * H); }
function drawBill(g, W, H, S) {
  let y = 0;
  rows(H, S).forEach((h, i) => {
    const p = PARTS[i], set = letters(p, i, S), n = set.length, dim = !S.small && !sounding(i), r = S.roll[i], live = !S.live ? -1 : r ? n - TIMES[r.step] + (Math.floor((S.beat - r.from) / ROLL[r.step]) % TIMES[r.step] + TIMES[r.step]) % TIMES[r.step] : Math.floor((mod(S.beat, p.beats) / p.beats) * n);
    // Each letter is as wide as its share of the rhythm is busy. Minimal is an even pulse, so all of its letters are the same.
    const want = set.map((q, k) => { const busy = share(p, q.n, q.k); return (r && k >= n - TIMES[r.step] ? 0.7 * 0.9 ** (q.e || 0) : q.st === MINIMAL ? 1 : q.st === ORCHESTRA ? 0.8 + 0.4 * busy : 0.62 + 0.75 * busy) * (q.st === HANDS || q.st === ORCHESTRA ? ("il1".includes(q.ch) ? 0.6 : 1) : "i1".includes(q.ch) ? 0.3 : 1) * (k === live ? 1 + 0.35 * S.hit[i] : 1); }), sum = want.reduce((a, b) => a + b, 0);
    g.save(); g.translate(W / 2, 0); g.scale(S.flip[i], 1); g.translate(-W / 2, 0);   // backwards is backwards
    let x = 0;
    if (Math.abs(S.flip[i]) < 0.995) { g.save(); g.setTransform(g.getTransform().multiply(new DOMMatrix().translate(W / 2, 0).scale(1 / (S.flip[i] || 0.001), 1).translate(-W / 2, 0))); g.fillStyle = STYLES[set[0].st].g; g.fillRect(0, y, W, h + 1); g.restore(); }
    set.forEach((q, k) => {
      const w = (want[k] / sum) * W, s = STYLES[q.st], pad = Math.max(1.2, W * 0.007), iw = Math.max(1, w - pad * 2), ih = Math.max(1, h - pad * 2.4), by = y + h - pad * 1.2, cap = q.ch.toUpperCase();
      g.save(); g.beginPath(); g.rect(x, y, w + 0.8, h + 0.8); g.clip(); g.fillStyle = s.g; g.fillRect(x, y, w + 1, h + 1); g.fillStyle = g.strokeStyle = dim ? faint(s) : s.s;
      if (q.st === HANDS) { g.translate(x + w / 2, y + h / 2); g.rotate((hash(i, k, 5) - 0.5) * 0.08); letter(g, TYPE.b9[q.ch].p, -iw * 0.48, ih * 0.485, iw * 0.96, ih * 0.97); g.fill(); }
      else if (q.st === BAND) { const lean = Math.min(0.2, (iw * 0.2) / ih); letter(g, capital(cap, true, (iw - lean * ih) / ih), x + pad, by, iw - lean * ih, ih, lean); g.fill(); }
      else if (q.st === ORCHESTRA) { letter(g, TYPE.b4[q.ch].p, x + pad * 1.6, by - ih * 0.02, iw - pad * 1.2, ih * 0.96); g.fill(); }
      else { const stem = q.st === MINIMAL && "i1".includes(q.ch) ? Math.min(iw, ih * (q.ch === "i" ? 0.13 : 0.4)) : iw; letter(g, capital(cap, q.st !== MINIMAL, stem / ih), x + pad + (iw - stem) / 2, by, stem, ih); g.fill(); }   // a light I is one thin stroke, not a slab
      if (k === live) { g.setTransform(g.getTransform()); g.strokeStyle = s.g; g.lineWidth = Math.max(2, H / 200); g.beginPath(); g.moveTo(x, y + h / 2); g.quadraticCurveTo(x + w / 2, y + h / 2 + S.hit[i] * h * 0.16, x + w, y + h / 2); g.stroke(); }
      g.restore(); x += w;
    });
    g.restore(); y += h;
  });
}

// ---------- the page ----------
let home = 2; const goal = all(0), speed = all(0), lift = all(0), spring = document.querySelector("#spring input");
function paint(c, draw, state) { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; const W = Math.round(w * d), H = Math.round(h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); draw(g, w, h, state); }
STYLES.forEach((s, i) => { const b = document.createElement("button"); b.type = "button"; b.append(document.createElement("canvas"), s.name); b.onclick = () => { home = i; goal.fill(i - 2); dress(); }; $("styles").append(b); });
function dress() { const s = STYLES[home]; for (const [k, v] of [["--g", s.g], ["--s", s.s], ["--t", s.t]]) document.documentElement.style.setProperty(k, v); [...$("styles").children].forEach((b, i) => paint(b.firstChild, drawBill, rest(i))); pressed(); }
const pressed = () => [...$("styles").children].forEach((b, i) => b.setAttribute("aria-pressed", goal.every((v) => v === i - 2)));
const HELP = "Pull a part sideways to change its style. Pull it up to repeat, or down to play it backwards, and let go to carry on.";
$("say").textContent = HELP; addEventListener("resize", dress);
spring.addEventListener("change", () => { if (spring.checked) goal.fill(home - 2); pressed(); });

// ---------- solo and mute ----------
// One solo at a time. Soloing a muted part unmutes it, and muting the soloed part ends the solo.
const mute = all(false); let solo = -1;
const weight = (pos) => Math.max(0, 1 - Math.abs(pos));   // how loud the 808 is, by how far the drums are from the original
function sounding(i) { return solo < 0 ? !mute[i] : solo === i; }
const strips = PARTS.map((p, i) => {
  const d = document.createElement("div"), make = (name, act) => { const b = document.createElement("button"); b.type = "button"; b.textContent = name; b.setAttribute("aria-label", name + " " + p.name); b.onclick = () => { act(); listen(); }; d.append(b); return b; };
  const s = make("solo", () => { solo = solo === i ? -1 : i; mute[i] = false; }), m = make("mute", () => { mute[i] = solo === i || !mute[i]; if (solo === i) solo = -1; });
  $("strips").append(d); return { d, s, m, was: "" };
});
function listen() { strips.forEach((q, i) => { q.s.setAttribute("aria-pressed", solo === i); q.m.setAttribute("aria-pressed", mute[i]); if (strip) strip[i].gain.setTargetAtTime(sounding(i) ? 1 : 0, ctx.currentTime, 0.006); if (throws) throws[i].gain.setTargetAtTime(sounding(i) ? SEND : 0, ctx.currentTime, 0.006); }); }
// The buttons stand at the end of their part's row, in the colours of the style that is there.
function place() {
  let y = 0; rows($("band").clientHeight, S).forEach((h, i) => { const q = strips[i], [a, b, f] = between(S.pos[i]), s = STYLES[f > 0.04 ? b : a], now = y.toFixed(1) + h.toFixed(1) + s.name; if (now !== q.was) { q.was = now; q.d.style.cssText = `top:${y}px;height:${h}px;--g:${s.g};--t:${s.t}`; } y += h; });
}

// ---------- hands ----------
const grabs = new Map();
for (const c of [$("bill"), $("band")]) {
  c.addEventListener("pointerdown", (e) => {
    const r = c.getBoundingClientRect(), y = e.clientY - r.top; let s = 0; const i = Math.max(0, rows(r.height, S).findIndex((h) => (s += h) > y));
    if (e.button || [...grabs.values()].some((g) => g.i === i)) return; try { c.setPointerCapture(e.pointerId); } catch (x) {}
    S.grab[i] = c.id === "band" ? clamp((e.clientX - r.left) / (r.width - column()), 0.04, 0.96) : 0.5; grabs.set(e.pointerId, { i, x: e.clientX, y: e.clientY, dx: 0, dy: 0, pos: S.pos[i], unit: Math.min(110, r.width / 6), axis: "" });
  });
  c.addEventListener("pointermove", (e) => {
    const g = grabs.get(e.pointerId); if (!g) return; g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
    if (!g.axis && Math.hypot(g.dx, g.dy) > 9) g.axis = Math.abs(g.dx) > Math.abs(g.dy) ? "style" : "move";   // one or the other, never both
    if (g.axis === "style") { goal[g.i] = clamp(g.pos + g.dx / g.unit, -2, 2); }
    if (g.axis === "move") { const up = -g.dy / 34; lift[g.i] = clamp(up / 4, -1, 1); move(g.i, up >= 0.6 ? Math.min(ROLL.length, Math.max(1, Math.round(up))) : up <= -0.8 ? -1 : 0); }
    if (g.axis) $("say").textContent = g.axis === "style" ? called(PARTS[g.i].name, Math.round(goal[g.i]) + 2) + ", " + STYLES[Math.round(goal[g.i]) + 2].name : doing[g.i] > 0 ? "repeat" : doing[g.i] < 0 ? "backwards" : HELP;
  });
  for (const t of ["pointerup", "pointercancel"]) c.addEventListener(t, (e) => {
    const g = grabs.get(e.pointerId); if (!g) return; grabs.delete(e.pointerId); move(g.i, 0); lift[g.i] = 0;
    if (g.axis === "style") { if (spring.checked) goal[g.i] = home - 2; else if (Math.abs(goal[g.i] - Math.round(goal[g.i])) < 0.25) goal[g.i] = Math.round(goal[g.i]); }   // it catches on a style when you let go close to one
    if (!grabs.size) $("say").textContent = HELP; pressed();
  });
}

// ---------- sound: for each song three stems in five styles, all the same length and always running together (build_stems.py). The
// drums have a sixth: the original's 808, which plays only with the original drums ----------
const url = (n, stem, style) => `stems/${n + 1}/${stem}_${style}.flac`, whole = () => LOOP * SEC;
const UP = 0.18, DOWN = 0.88, SEND = 1.4;   // seconds the tape takes to get up to speed, and to run down. SEND: how much of a repeat goes into the tail
let ctx = null, bufs = null, nodes = [], gains = null, bus = null, strip = null, tail = null, master = null, throws = null, out = null, going = false, loading = false, halt = 0; const turned = new Map(), doing = all(0), fx = all(null);
// The motor. It was at speed a, p seconds into the record, at time t, and takes d seconds to reach speed b.
let motor = { t: 0, p: 0, a: 0, b: 0, d: 0 };
const placeAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.p + m.a * u + ((m.b - m.a) * u * u) / (2 * m.d) : m.p + ((m.a + m.b) / 2) * m.d + m.b * (u - m.d); };
const speedAt = (t) => { const m = motor, u = Math.max(0, t - m.t); return u < m.d ? m.a + ((m.b - m.a) * u) / m.d : m.b; };
const timeOf = (beat) => motor.t + motor.d + beat * SEC - placeAt(motor.t + motor.d), beatNow = () => placeAt(ctx.currentTime) / SEC;   // timeOf is for beats after it is up to speed
const ramp = (n, m) => { n.playbackRate.cancelScheduledValues(m.t); n.playbackRate.setValueAtTime(m.a, m.t); n.playbackRate.linearRampToValueAtTime(m.b, m.t + m.d); };
// When it will be p seconds into the record, or null if it stops before that.
function whenAt(p) { const m = motor, end = placeAt(m.t + m.d); if (p >= end) return m.b > 0 ? m.t + m.d + (p - end) / m.b : null; const k = (m.b - m.a) / m.d, far = Math.max(0, p - m.p); return m.t + (Math.abs(k) < 1e-6 ? far / (m.a || 1) : (Math.sqrt(Math.max(0, m.a * m.a + 2 * k * far)) - m.a) / k); }
function turn(to, whole) { const t = ctx.currentTime, a = speedAt(t); motor = { t, p: placeAt(t), a, b: to, d: Math.max(0.02, whole * Math.abs(to - a)) }; for (const n of [...nodes, ...fx.filter(Boolean).flatMap((f) => f.ns)]) ramp(n, motor); for (const d of decks.values()) again(d); }
// Versions chosen with admin.js: takes.json says which file, drawing and word each place has. Without it the page has the first versions.
let known = false, takes = { format: "flac", slots: {} };
const ready = fetch("takes.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((t) => {
  if (!t) return; takes = t;
  for (const [slot, v] of Object.entries(t.slots)) put(slot, v); dress();
}).catch(() => {}).then(songs).then(() => Admin.start()).then(dress).catch((e) => console.error(e)).then(() => { known = true; });
// One place on the record gets another version: its file, its drawing and its word. Without a drawing or a word it has those of the first version.
const firsts = {};
function put(slot, v) {
  const [n, part, style] = slot.split("/"), st = STYLES.findIndex((s) => s.name === style), f = (firsts[slot] = firsts[slot] || { sound: SOUNDS[n - 1][part][st], word: NAMES[n - 1][part][st] });
  SOUNDS[n - 1][part][st] = v.cells ? long(v.cells) : f.sound; NAMES[n - 1][part][st] = v.word || f.word; takes.slots[slot] = v; if (parcel && parcel.n === n - 1) parcel = null;
}
// The same, for the ear: part i's new file for style st takes over in time, whether or not the record is running.
const newest = {};
async function swap(i, st) {
  if (!bufs || !loop) return; const u = fileOf(song, PARTS[i].name, STYLES[st].name), set = bufs, key = i + "/" + st; newest[key] = u;
  const got = await fetch(u); if (!got.ok) throw new Error(u); const b = await ctx.decodeAudioData(await got.arrayBuffer()).then((b) => trim(b, u)); if (newest[key] !== u || bufs !== set) return;
  turned.delete(set[i][st]); set[i][st] = b; if (!gains || !S.live) return;
  const t = ctx.currentTime + 0.03, end = motor.t + motor.d, g = gains[i][st], old = { n: g.n, l: g.l }, l = ctx.createGain(), n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.loopEnd = whole(); n.playbackRate.setValueAtTime(speedAt(t), t); if (end > t) n.playbackRate.linearRampToValueAtTime(motor.b, end);
  n.connect(l).connect(g); n.start(t, mod(placeAt(t), whole())); g.n = n; g.l = l; nodes.push(n); nodes = nodes.filter((q) => q !== old.n); likes.delete(set[i]);
  l.gain.value = 0; l.gain.setTargetAtTime(1, t, 0.04); old.l.gain.setTargetAtTime(0, t, 0.04); old.n.stop(t + 0.4);
}
const fileOf = (n, part, style) => (takes.slots[`${n + 1}/${part}/${style}`] || {}).url || url(n, part, style).replace("flac", takes.format);
// Compressed files have a little of the loop's end before it and of its start after it, and each browser adds its own silence in front. A tick made the
// same way says how much, so every loop is cut to the exact sample.
let early = null;
const tick = () => (early = early || fetch("stems/tick.m4a").then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((t) => { const x = t.getChannelData(0); let at = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i; return at - Math.round(0.2 * ctx.sampleRate); }));
async function trim(b, u) {
  if (u.includes(".flac")) return b;
  const from = Math.max(0, (await tick()) + Math.round(0.1 * ctx.sampleRate)), len = Math.round(whole() * ctx.sampleRate), out = ctx.createBuffer(b.numberOfChannels, len, ctx.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(from, from + len), c); return out;
}
// Only one song's sound is unpacked at a time: each takes about 200 MB. The files of the next one are fetched while the tape runs down.
let parcel = null;
function files(n) {
  if (!parcel || parcel.n !== n) { parcel = { n, got: ready.then(() => Promise.all(PARTS.map((p) => Promise.all([...STYLES.map((s) => fileOf(n, p.name, s.name)), ...(p.name === "drums" ? [fileOf(n, "808", "original")] : [])].map(async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return { u, a: await r.arrayBuffer() }; }))))) }; parcel.got.catch(() => {}); }
  return parcel.got;
}
// Another song: the tape runs down, and comes up again on the new one from its start. Every part stays in the style it was in.
let next = null;
function pick(n) {
  if (n === (next ? next.n : song)) return;
  next = { ...next, n, play: next ? next.play : going || loading }; if (next.play) loop ? files(n) : ahead(n, 0).catch(() => {}); button(); if (S.live) stop(); else change();
}
function change() {
  const { n, play, to } = next, was = S.beat; next = null; for (let i = 0; i < N; i++) move(i, 0); grabs.clear(); lift.fill(0);
  tune(n); S.beat = 0; bufs = null; decks.clear(); turned.clear(); for (const k of raws.keys()) if (!k.startsWith(n + "/")) raws.delete(k);
  if (to !== undefined && to !== loop) { const at = FULL.at[n]; loop = to; S.beat = loop ? mod(was, 64) : at + mod(was, 64); if (!loop) songs(); }   // between a whole song and its passage, it stays where it was
  measure(); dress(); $("say").textContent = HELP; if (play && !loading) start(); else button();
}
function wake() {
  if (!ctx) { try { navigator.audioSession.type = "playback"; } catch (e) {} ctx = new AudioContext(); master = Master.on(ctx); tail = Tail.on(ctx, master); throws = PARTS.map((_, i) => { const g = ctx.createGain(); g.gain.value = sounding(i) ? SEND : 0; g.connect(tail.into); return g; }); } ctx.resume();
}
async function start() {
  if (S.live) { going = true; clearTimeout(halt); out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(1, ctx.currentTime, 0.01); turn(1, UP); button(); return; }   // caught while it was running down
  wake(); if (!known) { loading = true; button(); await ready; loading = false; } tail.time(SEC * 2 / 3);
  if (loop ? !bufs : !enough(pieceAt(S.beat))) {
    loading = true; button(); $("say").textContent = "Loading the song."; let got = null, n;
    try { if (!loop) { let c; do { n = song; c = pieceAt(S.beat); await ready; trouble = null; while (n === song && !loop && c === pieceAt(S.beat) && !enough(c)) { load(); await new Promise((r) => setTimeout(r, 30)); if (trouble) throw trouble; } } while (n !== song || (!loop && c !== pieceAt(S.beat))); if (loop) throw new Error("changed"); } else do { n = song; const raw = await files(n); if (n !== song) continue; parcel = null; got = await Promise.all(raw.map((set) => Promise.all(set.map((f) => ctx.decodeAudioData(f.a).then((b) => trim(b, f.u)))))); } while (n !== song); }   // if another song was picked meanwhile, load that instead
    catch (e) { parcel = null; $("say").textContent = "The sound did not load. Press play to try again."; console.error(e); return; } finally { loading = false; button(); }
    bufs = got; $("say").textContent = HELP;
  }
  const t = ctx.currentTime + 0.06; if (!out) { out = ctx.createGain(); out.connect(master); } out.gain.cancelScheduledValues(0); out.gain.value = 1;
  motor = { t, p: mod(S.beat, LOOP) * SEC, a: 0, b: 1, d: UP }; strip = PARTS.map((_, i) => { const g = ctx.createGain(); g.gain.value = sounding(i) ? 1 : 0; g.connect(out); return g; }); bus = PARTS.map((_, i) => { const g = ctx.createGain(); g.connect(strip[i]); return g; });
  gains = !loop ? PARTS.map((p, k) => Array.from({ length: p.name === "drums" ? 6 : 5 }, () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(bus[k]); return g; })) : bufs.map((set, k) => set.map((b) => { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = b; n.loop = true; n.loopEnd = whole(); g.gain.value = 0; n.playbackRate.value = 0; ramp(n, motor); const l = ctx.createGain(); n.connect(l).connect(g).connect(bus[k]); n.start(t, motor.p); nodes.push(n); g.n = n; g.l = l; return g; }));
  S.live = going = true; balance(true); if (!loop) tend(); button();
}
// It runs down like a tape, and next time it carries on from where it stopped.
function stop() {
  if (!going) return; going = false; button(); turn(0, DOWN); const end = motor.t + motor.d; out.gain.setValueAtTime(1, Math.max(ctx.currentTime, end - 0.12)); out.gain.linearRampToValueAtTime(0, end);
  halt = setTimeout(() => { S.beat = mod(placeAt(end) / SEC, LOOP); silence(); if (next) change(); }, (end - ctx.currentTime) * 1000 + 40);
}
function silence() { clearTimeout(halt); for (let k = 0; k < N; k++) { quiet(k, ctx.currentTime); S.back[k] = null; } if (bus) for (const g of bus) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.005); } for (const n of nodes) n.stop(ctx.currentTime + 0.03); nodes = []; for (const d of decks.values()) lift_off(d); gains = null; S.live = false; }
function button() {
  const on = going || loading || (next && next.play), s = $("play").querySelector("rk-symbol"); s.setAttribute("name", on ? "stop" : "play"); s.setAttribute("label", on ? "stop" : "play"); $("play").disabled = loading;
  [...$("tracks").children].forEach((li, i) => li.firstChild.setAttribute("aria-pressed", i === (next ? next.n : song)));
}
$("play").onclick = () => { if (next) { next.play = !next.play; button(); } else going ? stop() : start(); };
SONGS.forEach((_, i) => { const li = document.createElement("li"), b = document.createElement("button"), n = document.createElement("b"); b.type = "button"; n.textContent = i + 1; b.append(n, " mbalax 0" + (i + 1)); b.onclick = () => pick(i); li.append(b); $("tracks").append(li); });
function reversed(b) { if (!turned.has(b)) { const r = ctx.createBuffer(b.numberOfChannels, Math.min(b.length, Math.round(whole() * b.sampleRate)), b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice(0, r.length).reverse(), c); turned.set(b, r); } return turned.get(b); }
function quiet(k, t) { if (!fx[k]) return; fx[k].g.gain.setTargetAtTime(0, t, 0.004); for (const n of fx[k].ns) n.stop(t + 0.04); fx[k] = null; }
// what: 0 carry on, 1 to 4 repeat faster and faster, -1 backwards. It starts on the next eighth note, and the rest of the record runs on underneath.
function move(i, what) {
  if (doing[i] === what) return; const was = doing[i]; doing[i] = what; const now = S.live ? Math.max(beatNow(), going ? placeAt(motor.t + motor.d) / SEC : 0) : S.beat, from = was > 0 && what > 0 && S.roll[i] ? S.roll[i].from : S.live ? Math.ceil(now * 3 + 0.05) / 3 : Math.floor(now * 3) / 3;
  const d = loop ? null : was > 0 && what > 0 && S.roll[i] ? S.roll[i].d : decks.get(pieceAt(from));
  S.roll[i] = what > 0 ? { from, step: what - 1, d } : null; S.back[i] = what < 0 ? from : null; if (!S.live) return;
  if (!what) { quiet(i, ctx.currentTime); bus[i].gain.cancelScheduledValues(ctx.currentTime); bus[i].gain.setTargetAtTime(1, ctx.currentTime, 0.004); return; }
  if (!going || (!loop && !d)) return;
  const st = !loop && mixes[i] ? mixes[i].to.indexOf(Math.max(...mixes[i].to)) : clamp(Math.round(S.pos[i]) + 2, 0, 4), beat = Math.ceil(now * 6 + 0.1) / 6, t = Math.max(ctx.currentTime, timeOf(was > 0 ? beat : from)), g = ctx.createGain(), off = mod(from, LOOP) * SEC; if (!loop && !has(d, i, st)) return;
  quiet(i, t); g.connect(strip[i]); g.connect(throws[i]);
  if (!loop) { const at = pull(i, st, d, from, what, t, g); bus[i].gain.cancelScheduledValues(ctx.currentTime); bus[i].gain.setTargetAtTime(0, at, 0.003); return; }
  const ns = [[bufs[i][st], 1], ...(bufs[i][5] ? [[bufs[i][5], weight(st - 2)]] : [])].map(([b, v]) => { const n = ctx.createBufferSource(), l = ctx.createGain(); l.gain.value = v; n.loop = true; n.connect(l).connect(g); if (what > 0) { n.buffer = b; const o = Math.min(off, whole() - ROLL[what - 1] * SEC); n.loopStart = o; n.loopEnd = o + ROLL[what - 1] * SEC; n.start(t, o); } else { n.buffer = reversed(b); n.start(t, mod(whole() - off, whole())); } return n; });
  bus[i].gain.cancelScheduledValues(ctx.currentTime); bus[i].gain.setTargetAtTime(0, t, 0.003); fx[i] = { ns, g };
}

// ---------- whole songs. Each part and style is cut into pieces of 32 beats (song.py). The piece that is playing and the next one are unpacked, all styles of
// them, and they are joined over a few milliseconds of the sound they share. ----------
let listed = ""; const CUT = 32, PRE = 0.1, JOIN = 0.008, decks = new Map(), raws = new Map(), WHOLE = [];
const pieceAt = (beat) => clamp(Math.floor(beat / CUT + 1e-6), 0, Math.ceil(LOOP / CUT) - 1);
async function songs() { try { const r = await fetch("songs.json", { cache: "no-store" }); const t = r.ok ? await r.text() : ""; if (t && t !== listed) { listed = t; FULL = JSON.parse(t); decks.clear(); raws.clear(); WHOLE.length = 0; if (loop && !bufs && !S.live) loop = false; measure(); } } catch (e) { console.error(e); } }
// How long what is playing is, and its drawings and hits.
function measure() {
  LOOP = loop ? 64 : FULL.beats[song]; EIGHTHS = LOOP * 3; $("where").hidden = loop; $("where").max = LOOP; line(true); if (loop) return; const n = song;
  WHOLE[n] = WHOLE[n] || (async () => {
    const got = await Promise.all(PARTS.map((p) => Promise.all(STYLES.map(async (s) => { const q = FULL.slots[`${n + 1}/${p.name}/${s.name}`], r = await fetch(`${q.url}song.json?v=${q.v}`); if (!r.ok) throw new Error(q.url); return (await r.json()).cells; }))));
    WHOLE[n].cells = Object.fromEntries(PARTS.map((p, i) => [p.name, got[i].map(long)])); WHOLE[n].hits = got.map((g) => g[ORIGINAL].map((c, k) => [(k + c[0] / 100) / 3, c[1] / 100, c[5]]).filter((h) => h[2] >= 36 && h[1] >= 0.12)); if (n === song && !loop) hits();
  })().catch((e) => { console.error(e); WHOLE[n] = null; });
  if (WHOLE[n] && WHOLE[n].hits) hits(); else for (const p of PARTS) p.all = [];
}
function hits() { PARTS.forEach((p, i) => { p.all = WHOLE[song].hits[i]; }); }
const FLAT = Object.assign([{ k: 0, n: 0, at: 0, loud: 0, ring: 0, fine: 0, low: 0 }], { of: Array(5000).fill(0) });
function drawn(part, st) { return loop ? SOUNDS[song][part][st] : (WHOLE[song] && WHOLE[song].cells && WHOLE[song].cells[part][st]) || FLAT; }
const MAKES = (i) => (PARTS[i].name === "drums" ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4]);   // 5 is the 808, which comes with the original drums
function file(n, c, i, j) {
  const key = n + "/" + c, at = i + "/" + j; if (!raws.has(key)) raws.set(key, new Map()); const got = raws.get(key);
  if (!got.has(at)) { const f = ready.then(async () => { const q = FULL.slots[`${n + 1}/${j === 5 ? "808/original" : PARTS[i].name + "/" + STYLES[j].name}`]; if (!q.pieces[c]) return null; const u = `${q.url}${c}.m4a?v=${q.v}`, r = await fetch(u); if (!r.ok) throw new Error(u); return r.arrayBuffer(); }); got.set(at, f); f.catch(() => { if (got.get(at) === f) got.delete(at); }); }
  return got.get(at);
}
const raw = (n, c) => Promise.all(PARTS.map((_, i) => Promise.all(MAKES(i).map((j) => file(n, c, i, j)))));
// The styles each part is in, or on its way to: these are fetched before the others, so that a slow connection can start sooner and keep up.
const wanted = (i) => { const [a, b, f] = between(goal[i]); return (f < 0.001 ? [a] : f > 0.999 ? [b] : [a, b]).flatMap((j) => (j === ORIGINAL && PARTS[i].name === "drums" ? [j, 5] : [j])); };
const ahead = (n, c) => Promise.all(PARTS.map((_, i) => Promise.all(wanted(i).map((j) => file(n, c, i, j)))));
const has = (d, i, j) => !!d && d.set[i][j] !== undefined, enough = (c) => { const d = decks.get(c); return !!d && PARTS.every((_, i) => wanted(i).every((j) => has(d, i, j))); };   // null is a silent piece, undefined one that is not here yet
let lead = 0;   // seconds the browser adds in front of every piece
const deck = (c) => { if (!decks.has(c)) decks.set(c, { n: song, c, set: PARTS.map(() => Array(5)), nodes: null, t: 0, full: false }); return decks.get(c); };
// What to fetch next: one thing at a time, so that on a slow connection a style you ask for never waits long, and the song never runs out.
const style = (j) => (j === 5 ? ORIGINAL : j);
function lacking(here, just) {   // [part, styles] still to come, the nearest to what is wanted first. just: only what is wanted
  const out = []; PARTS.forEach((_, i) => { const w = wanted(i), by = new Map(); for (const j of MAKES(i)) if (!here(i, j) && (!just || w.includes(j))) by.set(style(j), [...(by.get(style(j)) || []), j]); for (const [j, js] of by) out.push([i, js, w.includes(j) ? 0 : Math.abs(j - goal[i] - 2)]); });
  return out.sort((a, b) => a[2] - b[2]);
}
function due() {
  const b = S.live ? beatNow() : S.beat, c = pieceAt(b), last = Math.ceil(LOOP / CUT) - 1, d = deck(c), e = S.live && c < last && !decks.has(c - 1) ? deck(c + 1) : decks.get(c + 1), left = S.live && going ? ((c + 1) * CUT - b) * SEC : 1e9;
  const need = (q, just) => (q ? lacking((i, j) => has(q, i, j), just) : []), now = need(d, true), soon = need(e, true), all = need(d), then = need(e);
  if (now.length && (left > 3 || !soon.length)) return [d, now];
  if (soon.length && (left < 10 || !all.length)) return [e, left < 6 ? soon : soon.slice(0, 1)];
  if (now.length) return [d, now]; if (all.length) return [d, all.slice(0, 1)]; if (then.length) return [e, then.slice(0, 1)]; if (!S.live || (c < last && !e)) return null;
  const to = c + 2 <= last ? [song, c + 2] : c === last && song + 1 < SONGS.length ? [song + 1, 0] : null, got = to && raws.get(to.join("/")), more = to ? lacking((i, j) => !!got && got.has(i + "/" + j)) : []; return more.length ? [{ n: to[0], c: to[1], file: true }, more.slice(0, 1)] : null;
}
let fetching = null, trouble = null;
function load() {
  return (fetching = fetching || (async () => {
    lead = Math.max(0, await tick()) / ctx.sampleRate;
    while (!loop) {
      const q = due(); if (!q) break; const [d, parts] = q;
      try {
        await Promise.all(parts.map(async ([i, js]) => { const got = await Promise.all(js.map((j) => file(d.n, d.c, i, j).then((a) => (d.file || !a ? null : ctx.decodeAudioData(a.slice(0)))))); if (!d.file) { js.forEach((j, k) => { d.set[i][j] = got[k]; }); if (decks.get(d.c) === d) lay(d); } }));
        if (!d.file) { d.full = !lacking((i, j) => has(d, i, j)).length; balance(); }
      } catch (e) { console.error(e); if (!S.live) { trouble = e; break; } await new Promise((r) => setTimeout(r, 1000)); }
    }
  })().catch((e) => { trouble = e; }).finally(() => { fetching = null; }));
}
// Puts a piece on the tape: from its first beat, or from where the song has got to if that is later. Called again when more of its styles have come.
function lay(d) {
  if (!S.live || loop) return; const todo = d.set.flatMap((set, k) => set.map((b, j) => [b, k, j])).filter(([b, k, j]) => b && !(d.nodes && d.nodes.some((q) => q.k === k && q.j === j))); if (!todo.length) { d.nodes = d.nodes || []; return; }
  const from = d.c * CUT * SEC, soon = Math.max(ctx.currentTime + 0.02, motor.t), join = d.c && placeAt(soon) < from - JOIN, t = join ? whenAt(from - JOIN) : soon; if (t === null || placeAt(t) >= Math.min(LOOP, (d.c + 1) * CUT) * SEC) return;
  const p = placeAt(t), end = motor.t + motor.d; if (!d.nodes || !d.nodes.length) d.t = t;
  const fresh = todo.map(([b, k, j]) => { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = b; g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + JOIN); n.playbackRate.setValueAtTime(speedAt(t), t); if (end > t) n.playbackRate.linearRampToValueAtTime(motor.b, end); n.connect(g).connect(gains[k][j]); n.start(t, lead + PRE + p - from); return { n, g, k, j, t }; });
  d.nodes = [...(d.nodes || []), ...fresh]; leave(d, fresh);
}
// It hands over to the next piece just before that one's first beat.
function leave(d, some = d.nodes) { const last = d.c === Math.ceil(LOOP / CUT) - 1, at = last ? null : whenAt((d.c + 1) * CUT * SEC - JOIN); for (const { n, g, t } of some) { const e = at === null ? null : Math.max(at, t + JOIN); if (e !== null) { g.gain.setValueAtTime(1, e); g.gain.linearRampToValueAtTime(0, e + JOIN); } n.stop(e === null ? ctx.currentTime + 1e5 : e + JOIN + 0.01); } }
function lift_off(d) { if (d.nodes) for (const { n } of d.nodes) n.stop(ctx.currentTime + (d.t > ctx.currentTime ? 0 : 0.03)); d.nodes = null; }
// The motor has changed speed: what is playing follows, and what was waiting for its time gets a new one.
function again(d) {
  if (!d.nodes) return lay(d); const now = ctx.currentTime; if (d.t > now) { lift_off(d); return lay(d); }
  d.nodes = d.nodes.filter((q) => { if (q.t <= now) return true; q.n.stop(now); q.g.disconnect(); return false; });   // a style that came this very moment is laid again
  for (const { n, g, t } of d.nodes) { ramp(n, motor); if (now >= t + JOIN) { g.gain.cancelScheduledValues(now); } } leave(d); lay(d);
}
// Keeps the next piece ready, lets go of the last one (after 8 beats, in case a part is turned backwards into it; never more than two are unpacked), and goes on to the next song at the end. Also runs when the page is not being drawn.
function tend() {
  if (!S.live || loop) return; const b = beatNow(), c = pieceAt(b), last = Math.ceil(LOOP / CUT) - 1; for (const [k, d] of decks) if (k > c + 1 || k < c - 1 || (k < c && b > c * CUT + 8)) { if (k > c) lift_off(d); decks.delete(k); }
  for (const k of raws.keys()) { const [n, q] = k.split("/").map(Number); if (n === song ? q < c - 1 : !(next && next.n === n) && !(n === song + 1 && c === last)) raws.delete(k); }
  for (const d of decks.values()) lay(d);
  load(); balance();
  if (going && b >= LOOP) { silence(); going = false; next = song + 1 < SONGS.length ? { n: song + 1, play: true } : { n: 0, play: false }; change(); }
}
setInterval(tend, 250);
// Somewhere else in the song.
function seek(beat) { const on = going || loading; if (S.live) silence(); going = false; S.beat = clamp(beat, 0, LOOP - 2); for (let i = 0; i < N; i++) move(i, 0); decks.forEach((d, c) => { if (Math.abs(c - pieceAt(S.beat)) > 1) decks.delete(c); }); line(true); if (on && !loading) start(); else button(); }
let dragging = false; const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); let shown = -1;
function line(now) { const w = $("where"), b = dragging ? +w.value : S.beat, at = Math.round((b / LOOP) * 1000) / 10; if (at === shown && !now) return; shown = at; if (!dragging) { w.value = b; } w.style.setProperty("--at", at + "%"); w.setAttribute("aria-valuetext", clock(b * SEC) + " of " + clock(LOOP * SEC)); }
$("where").addEventListener("input", () => { dragging = true; line(true); }); $("where").addEventListener("change", () => { const b = +$("where").value; dragging = false; seek(b); });
// While versions are being chosen it goes round one passage.
function looping(v) { if ((next && next.to !== undefined ? next.to : loop) === v || !FULL) return; next = { n: song, play: going || loading, ...next, to: v }; if (S.live) stop(); else if (!loading) change(); }
// A repeat or a backwards turn of part i, for a whole song. Backwards runs on into the pieces before.
function pull(i, st, d, from, what, t, g) {
  const f = (fx[i] = { ns: [], g }), voices = (set) => [[set[st], 1], ...(set[5] ? [[set[5], weight(st - 2)]] : [])].filter(([b, v]) => b && v > 0), off = (c) => lead + PRE + (from - c * CUT) * SEC;
  const play = (b, v, t, at) => { const n = ctx.createBufferSource(), l = ctx.createGain(); n.buffer = b; l.gain.value = 0; l.gain.setValueAtTime(0, t); l.gain.linearRampToValueAtTime(v, t + 0.003); n.connect(l).connect(g); f.ns.push(n); return [n, l, at]; };
  if (what > 0) { for (const [b, v] of voices(d.set[i])) { const [n] = play(b, v, t), o = off(d.c); n.loop = true; n.loopStart = o; n.loopEnd = o + ROLL[what - 1] * SEC; n.start(t, o); } return t; }
  const turnBack = (set, c, t, first) => { const long = (first ? from - c * CUT : CUT) * SEC, end = t + long, late = Math.max(0, ctx.currentTime + (first ? 0.05 : 0.02) - t); if (late > long) return end; for (const [b, v] of voices(set)) { const r = turnedPart(b, lead + PRE - 0.03, long + 0.03), [n, l] = play(r, v, t + late); n.start(t + late, late); l.gain.setValueAtTime(v, Math.max(t + 0.003, end)); l.gain.linearRampToValueAtTime(0, Math.max(t + 0.003, end) + 0.003); n.stop(end + 0.02); } return end; };
  const begin = Math.max(t, ctx.currentTime + 0.05), first = turnBack(d.set[i], d.c, t, true);
  (async () => { let c = d.c, end = first; const n = song; while (c-- > 0) { const e = decks.get(c), set = Array(5); for (const j of st === ORIGINAL && PARTS[i].name === "drums" ? [st, 5] : [st]) set[j] = has(e, i, j) ? e.set[i][j] : await file(n, c, i, j).then((a) => a && ctx.decodeAudioData(a.slice(0))); if (fx[i] !== f) return; end = turnBack(set, c, end, false); await new Promise((r) => setTimeout(r, Math.max(0, end - ctx.currentTime - 5) * 1000)); if (fx[i] !== f) return; } })().catch((e) => console.error(e)); return begin;
}
// sec seconds of a piece from at, back to front. Turning takes a phone a moment, so only what is needed is turned, and it starts a little later if it has to.
function turnedPart(b, at, sec) { const o = Math.max(0, Math.round(at * b.sampleRate)), m = Math.min(b.length - o, Math.round(sec * b.sampleRate)), r = ctx.createBuffer(b.numberOfChannels, m, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice(o, o + m).reverse(), c); return r; }
// How loud each style of each part is. Under a finger it follows the finger through the styles between. Let go, or tapped, it fades straight from what is heard to the
// style it is going to, without passing through the ones between, over one beat. Two versions of a part play the same notes, so some are nearly the same
// wave and would swell by up to 3 dB half way: how alike they are is measured, and the sum is kept equally loud. The whole fade is given to the audio clock at
// once, so a page that draws slowly, or not at all, still fades smoothly.
// While a song is still loading, a style may not be here yet: then the part stays in the one it is in until it is.
const STEPS = 16, mixes = [], likes = new WeakMap(); let waiting = -1;
function alike(set) {   // how alike versions a and b of a part are, 0 to 1
  if (!set) return () => 0; if (!likes.has(set)) likes.set(set, new Map()); const seen = likes.get(set), two = (a, b) => { let v = 0; for (let c = 0; c < Math.min(2, a.numberOfChannels, b.numberOfChannels); c++) { const x = a.getChannelData(c), y = b.getChannelData(c), n = Math.min(x.length, y.length); for (let i = 0; i < n; i += 11) v += x[i] * y[i]; } return v; };
  return (a, b) => { if (!set[a] || !set[b]) return 0; const key = Math.min(a, b) + "" + Math.max(a, b); if (!seen.has(key)) { const p = two(set[a], set[a]) * two(set[b], set[b]); seen.set(key, p > 1e-12 ? clamp(two(set[a], set[b]) / Math.sqrt(p), 0, 1) : 0); } return seen.get(key); };
}
const none = () => Array(5).fill(0), only = (j) => none().map((_, q) => (q === j ? 1 : 0));
function even(w, like) { let p = 0; for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (w[a] && w[b]) p += w[a] * w[b] * (a === b ? 1 : like(a, b)); return p > 1e-9 ? w.map((v) => v / Math.sqrt(p)) : w; }
function shape(pos) { const [a, b, f] = between(pos), w = none(); if (f < 0.999) w[a] = Math.cos((f * Math.PI) / 2); if (f > 0.001) w[b] = Math.sin((f * Math.PI) / 2); return w; }
function mixAt(m, t) { const u = m.d ? clamp((t - m.t) / m.d, 0, 1) : 1, q = ((1 - Math.cos(u * Math.PI)) * Math.PI) / 4; return u === 1 ? m.to : even(m.to.map((v, j) => Math.cos(q) * m.from[j] + Math.sin(q) * v), m.like); }
function balance(now) {
  if (!gains) return; const t = ctx.currentTime, at = (w, j) => w[j === 5 ? ORIGINAL : j], d = loop ? null : decks.get(pieceAt(beatNow())); let late = -1;   // the 808 goes with the original drums
  gains.forEach((set, k) => {
    const bufsOf = loop ? bufs && bufs[k] : d && d.set[k], here = (j) => loop || (bufsOf && bufsOf[j] !== undefined && (j !== ORIGINAL || set.length < 6 || bufsOf[5] !== undefined)), m = mixes[k], held = !now && [...grabs.values()].some((g) => g.i === k && g.axis === "style"), pos = held ? S.pos[k] : goal[k];
    if (!loop && !bufsOf) return; if (!wanted(k).every((j) => j === 5 || here(j))) late = Math.round(goal[k]) + 2;
    const key = (held ? "held" : "to") + pos + [0, 1, 2, 3, 4].map((j) => (here(j) ? 1 : 0)).join(""); if (!now && m && m.key === key) return;
    const can = (w) => { const v = w.map((x, j) => (here(j) ? x : 0)); return v.some((x) => x > 0.01) ? v : null; }, like = alike(bufsOf), near = [0, 1, 2, 3, 4].filter(here).sort((a, b) => Math.abs(a - 2 - pos) - Math.abs(b - 2 - pos))[0];
    const w = can(shape(pos)) || (m && !now && can(m.to)) || (near === undefined ? null : only(near)); if (!w) return; const to = even(w, like);
    if (now || !m) { mixes[k] = { key, to, from: to, like, t, d: 0 }; set.forEach((g, j) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(at(to, j), t); }); return; }
    if (held) { mixes[k] = { key, to, from: to, like, t, d: 0 }; set.forEach((g, j) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(at(to, j), t, 0.035); }); return; }
    if (!m.key.startsWith("held") && to.every((v, j) => Math.abs(v - m.to[j]) < 1e-3)) { m.key = key; return; }   // it is there, or on its way
    const from = mixAt(m, t), far = Math.min(1, Math.hypot(...to.map((v, j) => v - from[j])) / Math.SQRT2), f = (mixes[k] = { key, to, from, like, t, d: Math.max(0.12, SEC * Math.sqrt(far)) }), step = f.d / STEPS;
    const ws = Array.from({ length: STEPS }, (_, s) => mixAt(f, t + (s + 1) * step + 1e-6)); ws[STEPS - 1] = to;
    set.forEach((g, j) => { g.gain.cancelScheduledValues(t); ws.forEach((w, s) => g.gain.setTargetAtTime(at(w, j), t + s * step, step / 2)); });
  });
  if (late !== waiting && !grabs.size) { waiting = late; $("say").textContent = late < 0 ? HELP : "Loading " + STYLES[late].name + "."; }
}

// ---------- every frame ----------
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000), was = S.beat; last = t; if (S.live) S.beat = placeAt(ctx.currentTime - (ctx.outputLatency || 0)) / SEC;
  const held = all(null); for (const g of grabs.values()) if (g.axis === "style") held[g.i] = g;
  PARTS.forEach((p, i) => {
    const to = held[i] ? clamp(held[i].dx / (held[i].unit * 1.6), -1.2, 1.2) : 0;
    if (held[i]) { S.lean[i] += (to - S.lean[i]) * Math.min(1, dt * 30); speed[i] = 0; } else { speed[i] += (-S.lean[i] * 420 - speed[i] * 13) * dt; S.lean[i] += speed[i] * dt; }
    S.pos[i] += (goal[i] - S.pos[i]) * Math.min(1, dt * (held[i] ? 30 : 9)); if (Math.abs(goal[i] - S.pos[i]) < 0.004) S.pos[i] = goal[i];
    S.lift[i] += (lift[i] - S.lift[i]) * Math.min(1, dt * 16); S.flip[i] += ((doing[i] < 0 ? -1 : 1) - S.flip[i]) * Math.min(1, dt * 22); if (Math.abs(Math.abs(S.flip[i]) - 1) < 0.004) S.flip[i] = Math.sign(S.flip[i]);
    S.hit[i] *= Math.exp(-dt * 9);
    if (S.live) { const r = S.roll[i]; if (r) { if (Math.floor((S.beat - r.from) / ROLL[r.step]) !== Math.floor((was - r.from) / ROLL[r.step])) S.hit[i] = 0.9; } else for (const h of p.all) { const at = h[0] + Math.floor(was / LOOP) * LOOP; if ((at > was && at <= S.beat) || (at + LOOP > was && at + LOOP <= S.beat)) S.hit[i] = Math.max(S.hit[i], h[1]); } }
  });
  balance(); if (!loop) line();
  paint($("bill"), drawBill, S); paint($("band"), drawStrings, S); place(); Admin.watch(); requestAnimationFrame(frame);
}
dress(); listen(); button(); requestAnimationFrame(frame);
