// in c: Terry Riley's In C on strings, after get_in_the_sea for monome norns (Tom Waters, github.com/tomwaters/get_in_the_sea).
// The 53 patterns are his file's, note for note (in-c-patterns.js). The rest is written from scratch for the web.
//
// Eight players, a string each. A player's string is bent into the pattern they are playing: a flat place for each note,
// higher for a higher note, back to rest for a rest. Where it is bent, from left to right, is where it is heard.
// Players repeat a pattern, move on, rest and come back somewhere else. The long string underneath is the whole piece,
// all 53 patterns end to end, with a bead for whoever is on each.
//
// Hands: drag a pattern to move it between the speakers, tap it to rest it or bring it back, press a name for another voice.
// in-c-players.js decides who plays what and when. This file is the clock, the sound, the drawing and the hands.
(() => {
  const P = InCPatterns, S = InCSounds, V = S.VOICES, SEATS = 8, ROW = 44, LOOKAHEAD = 0.15, MAP = 44;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const sideways = matchMedia("(orientation: landscape) and (max-height: 480px)");
  const wide = matchMedia("(min-width: 1100px)");
  const page = () => performance.now() / 1000;
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  RK_SOUND_OPTIONS.strips = SEATS;                 // a strip to each player; the site's own voices are not used here

  // The shape of each pattern: a flat step per note. Short notes get more than their share of the width, or they would vanish.
  const LOW = Math.min(...P.flat().map((n) => n[0] ?? 999)), HIGH = Math.max(...P.flat().map((n) => n[0] ?? 0));
  const SHAPES = P.map((pat) => {
    const ns = pat.map((n) => n[0]).filter((n) => n !== null), lo = Math.min(...ns), hi = Math.max(...ns), size = pat.reduce((a, n) => a + n[1] ** 0.6, 0); let x = 0;
    return { size, mid: (lo + hi) / 2, range: hi - lo, steps: pat.map(([pitch, d]) => { const a = x; x += d ** 0.6 / size; return { a, b: x, pitch }; }) };
  });
  const BIGGEST = Math.max(...SHAPES.map((s) => s.size));

  const band = InCPlayers.create(P, { count: SEATS, stay: 16, apart: 3 });
  // What is seen and heard of each player. `at` and `on` follow the band, at the moment the sound does.
  const seats = band.players.map((p, i) => ({ i, voice: i, at: p.at, on: p.on, held: false, level: p.on ? 1 : 0, speed: 0.5, pan: p.pan, shownPan: p.pan, grow: 1, k: -1, until: 0, struck: 0, amp: 0, sent: { gain: -1, pan: 9 }, phase: i * 1.7 }));
  let bpm = 112, playing = false, started = false, startedAt = 0, over = false;
  let anchor = { beat: 0, t: 0 }, queue = [], clockOff = null, last = page(), tip = "drag a pattern to move it, tap it to rest it", tipUntil = Infinity;
  const spb = () => 60 / bpm, beatAt = (t) => anchor.beat + (t - anchor.t) / spb(), timeOf = (b) => anchor.t + (b - anchor.beat) * spb();

  // ---------- sound ----------
  let ready = false, asked = false;   // ready: the voices are loaded and dressed
  function sound() {
    const rk = Audio.rk; if (!rk) return null;
    if (!asked) { asked = true; S.room(rk, bpm).then(() => { ready = true; rk.master.tempo(bpm); for (const s of seats) dress(s); }, (e) => console.error(e)); }
    return ready ? rk : null;
  }
  function dress(s) { const rk = Audio.rk; if (rk && ready) { S.dress(rk, s.i, V[s.voice]); s.sent.gain = -1; s.sent.pan = 9; mix(s); } }
  function mix(s) {
    const rk = Audio.rk; if (!rk || !ready) return;
    const gain = V[s.voice].level * (auditioning > page() ? Math.max(s.level, 0.8) : s.level);
    if (Math.abs(gain - s.sent.gain) > 0.004 || (gain === 0 && s.sent.gain !== 0)) rk.strip(s.i).gain(s.sent.gain = gain);
    if (Math.abs(s.shownPan - s.sent.pan) > 0.004) rk.strip(s.i).pan(s.sent.pan = s.shownPan);
  }
  const hush = () => { const rk = Audio.rk; if (rk && ready) for (const s of seats) rk.allNotesOff(s.i); };
  function sing(s, note, when) {
    const rk = sound(); if (!rk || note.pitch === null) return; const n = S.touch(V[s.voice], note, spb());
    rk.note({ strip: s.i, pitch: n.pitch, velocity: n.velocity, duration: n.duration, when: when + n.late });
  }
  // Paused, a few notes let you hear what a hand has changed.
  let auditioning = 0;
  function audition(s) {
    if (playing || clockOff === null || !sound()) return;
    auditioning = page() + 1.2; mix(s); let n = 0;
    P[s.at].some(([pitch], k) => { if (pitch === null) return false; const t = page() + 0.05 + n * 0.13; sing(s, { pitch, k, beat: 0.5, length: 0.5 }, t + clockOff); queue.push({ T: t, type: "note", who: s.i, k, length: 0.25, pitch, heard: true }); return ++n > 3; });
  }

  // ---------- the clock ----------
  function run(t) {
    if (!playing) return;
    // The first tap is still starting the sound: wait for it, but not for ever, so the opening is heard.
    if (Audio.rk && !(Audio.running && ready) && t - startedAt < 2) { anchor = { beat: band.done, t: t + 0.06 }; return; }
    if (timeOf(band.done) < t - 0.1) anchor = { beat: band.done, t: t + 0.05 };   // after a stall, carry on from where it stopped
    for (const e of band.advance(beatAt(t + LOOKAHEAD))) {
      const T = timeOf(e.beat), when = clockOff === null ? undefined : Math.max(T + clockOff, Audio.ctx ? Audio.ctx.currentTime : 0);
      if (e.type === "note" && when !== undefined) sing(seats[e.who], e, when);
      if (e.cut && when !== undefined && Audio.rk) Audio.rk.allNotesOff(e.who, when);
      queue.push({ ...e, T });
    }
  }
  function settle(t) {
    if (!queue.length) return; const now = queue.filter((e) => e.T <= t); if (!now.length) return;
    queue = queue.filter((e) => e.T > t);
    for (const e of now) act(e, t);
  }
  function act(e, t) {
    const s = seats[e.who];
    if (e.type === "end") { over = true; setPlaying(false); tell("That was the last pattern. Press play to go round again."); return; }
    if (e.type === "note") {
      if (!e.heard && s.at !== e.pattern) turn(s, e.pattern);
      s.k = e.k; s.until = e.T + e.length * spb(); if (e.pitch === null) return;
      s.struck = t; s.amp = calm.matches ? 0 : 1; if (s.level > 0.15) bio.next();
    }
    if (e.type === "move") turn(s, e.pattern);
    if (e.type === "in") { s.on = true; s.speed = 1 / (e.fade * spb()); if (s.level < 0.05) s.shownPan = e.pan; s.pan = e.pan; turn(s, e.pattern); label(s); }
    if (e.type === "out") { s.on = false; s.speed = 1 / (e.fade * spb()); label(s); }
  }
  function turn(s, at) { if (s.at !== at) { s.at = at; s.k = -1; s.until = 0; if (!calm.matches && s.level > 0.1) s.grow = 0; } label(s); }

  // ---------- words ----------
  function tell(text) { $("told").textContent = text; tip = text.replace(/\.$/, "").toLowerCase().replace(/\. /g, ", "); tipUntil = page() + 5; }
  const side = (x) => { const n = Math.round(Math.abs(x) * 100); return n < 4 ? "centre" : `${n}% ${x < 0 ? "left" : "right"}`; };
  function label(s) {
    const v = V[s.voice].name, state = s.on ? "playing" : s.held ? "rested by you" : "resting";
    s.el.classList.toggle("resting", !s.on); s.num.textContent = s.at + 1; s.name.textContent = v;
    s.button.setAttribute("aria-label", `${v}, pattern ${s.at + 1}, ${state}. Press for the next voice`);
    s.place.setAttribute("aria-label", `${v}, left to right`); s.place.setAttribute("aria-valuenow", Math.round(s.pan * 100)); s.place.setAttribute("aria-valuetext", `${side(s.pan)}, ${state}`);
  }
  const ends = () => { const on = seats.filter((s) => s.i < band.count && s.on).map((s) => s.at + 1); return on.length ? [Math.min(...on), Math.max(...on)] : null; };
  let read = "";
  function readout(t) {
    const e = ends(), on = seats.filter((s) => s.i < band.count && s.on).length, held = [...fingers.values()].find((f) => f.moved);
    const now = held ? `${V[held.s.voice].name} · ${side(held.s.pan)}` : t < tipUntil ? tip : `${on} playing, ${band.count - on} resting`;
    const where = e ? (e[0] === e[1] ? `${e[0]} of 53` : `${e[0]} to ${e[1]}`) : "", key = now + where; if (key === read) return; read = key;
    $("now").textContent = now; $("where").textContent = where;
    if (e) { $("map").setAttribute("aria-valuenow", e[0]); $("map").setAttribute("aria-valuetext", e[0] === e[1] ? `everyone on pattern ${e[0]} of 53` : `patterns ${e[0]} to ${e[1]} of 53`); }
  }

  // ---------- layout ----------
  let bio, tray, rowH = 60, top = 0, field = { x: 0, w: 1, end: 1 }, map = { x: 0, y: 0, w: 1 };
  function layout() {
    if (!bio) return;
    if (wide.matches !== ($("rules").parentElement === tray)) {
      if (wide.matches) { if ($("sheet").open) $("sheet").close(); tray.append($("rules")); $("info").before($("feel")); }
      else $("sheet").append($("feel"), $("rules"));
    }
    const head = bio.el.getBoundingClientRect(), low = tray.getBoundingClientRect(), spine = document.querySelector("rk-spine")?.offsetWidth || 0;
    const gap = width > 720 ? 16 : 12, names = width > 720 ? 96 : 72;
    const a = sideways.matches ? { x: Math.max(head.right, low.right, $("info").getBoundingClientRect().right) + 12, y: barH + 4, b: height - 4 } : { x: spine + gap, y: head.bottom, b: low.top - 8 };
    const from = a.y + 20, h = a.b - MAP - 4 - from, n = clamp(Math.floor(h / ROW), 3, SEATS);
    if (n !== band.count && !started) { band.count = n; opening(); }
    else if (n !== band.count) { band.seats(n); if (!playing) for (const e of band.advance(band.done + 0.001)) if (e.type === "in") act({ ...e, T: page() }, page()); }
    rowH = Math.min(h / n, 104); top = from + (h - rowH * n) / 2;
    field = { x: a.x + names, w: width - gap - a.x - names, end: width };
    for (const s of seats) {
      s.el.hidden = s.i >= n; if (s.el.hidden) s.on = false;
      Object.assign(s.el.style, { left: a.x + "px", top: top + s.i * rowH + "px", width: width - gap - a.x + "px", height: rowH + "px" }); s.button.style.width = names - 8 + "px";
    }
    map = { x: field.x, y: a.b - MAP, w: field.w };
    Object.assign($("map").style, { left: map.x + "px", top: map.y + "px", width: map.w + "px", height: MAP + "px" });
    Object.assign($("now").style, { left: a.x + "px", top: a.y + 1 + "px" }); Object.assign($("where").style, { left: a.x + "px", top: map.y + 8 + "px" });
  }
  const widthOf = (at) => { const lo = 40 + field.w * 0.03, hi = Math.min(field.w * 0.62, 640); return lo + (hi - lo) * Math.sqrt(SHAPES[at].size / BIGGEST); };
  const leftOf = (s) => field.x + (field.w - widthOf(s.at)) * (s.shownPan + 1) / 2;

  // ---------- drawing ----------
  // A string at rest from x0 to x1, shaking if the pattern beside it was struck a moment ago.
  function stretch(g, x0, x1, y, sway) {
    if (Math.abs(sway) < 0.15 || x1 - x0 < 8) { g.lineTo(x0, y); g.lineTo(x1, y); return; }
    for (let i = 0; i <= 20; i++) g.lineTo(x0 + (x1 - x0) * i / 20, y + sway * Math.sin(Math.PI * i / 20));
  }
  function drawPlayer(s, c, t) {
    const g = drawingContext, y = top + (s.i + 0.5) * rowH, shape = SHAPES[s.at], w = widthOf(s.at), x0 = leftOf(s), up = Math.min(rowH * 0.7, 62) / Math.max(shape.range, 5);
    const lift = s.level * s.grow, high = (p) => (p === null ? y : y - (p - shape.mid) * up * lift - (shape.range < 3 ? lift * 3 : 0));
    const age = t - s.struck, ring = s.amp * Math.exp(-age * 5) * Math.cos(age * 58), sway = ring * 3.5 * s.level, from = field.x, X = (f) => x0 + w * f;
    g.strokeStyle = s.level > 0.5 ? c.fg : c.dim; g.lineWidth = 1.25; g.setLineDash(s.held && !s.on ? [3, 4] : []);
    g.beginPath(); g.moveTo(from, y); stretch(g, from, x0, y, sway); for (const n of shape.steps) { g.lineTo(X(n.a), high(n.pitch)); g.lineTo(X(n.b), high(n.pitch)); } stretch(g, x0 + w, field.end, y, -sway); g.stroke(); g.setLineDash([]);
    if (lift > 0.04) shape.steps.forEach((n, k) => {
      if (n.pitch === null) return; const live = k === s.k && t < s.until && s.level > 0.05, a = X(n.a), b = Math.max(a + 1.5, X(n.b) - Math.min(2, (X(n.b) - a) * 0.3)), h = high(n.pitch);
      g.strokeStyle = live ? c.spot : c.fg; g.lineWidth = (live ? 7 + 4 * Math.exp(-age * 9) : 5) * lift; g.beginPath(); g.moveTo(a, h);
      if (live && b - a > 14) for (let i = 1; i <= 12; i++) g.lineTo(a + (b - a) * i / 12, h + ring * Math.min(4, (b - a) * 0.06) * Math.sin(Math.PI * i / 12)); else g.lineTo(b, h);
      g.stroke();
    });
    if (s.level < 0.5) { const r = 5 * (1 - s.level * 2); g.beginPath(); g.arc(x0 + w / 2, y, r + 0.5, 0, Math.PI * 2); g.fillStyle = c.bg; g.fill(); g.strokeStyle = c.dim; g.lineWidth = 1.5; g.stroke(); }
  }
  // The whole piece as one string. What everyone has played is inked; beads show how many are on a pattern.
  function drawMap(c) {
    const g = drawingContext, cell = map.w / P.length, e = ends(), done = e ? e[0] - 1 : over ? P.length : 0, y0 = map.y + 26, h = 22, Y = (p) => y0 - (p - LOW) / (HIGH - LOW) * h;
    let pitch = SHAPES[0].steps[0].pitch; g.lineJoin = "round";
    for (const [from, to, colour, weight] of [[0, done, c.fg, 1.25], [done, P.length, c.dim, 1]]) {
      g.strokeStyle = colour; g.lineWidth = weight; g.beginPath(); g.moveTo(map.x + from * cell, Y(pitch));
      for (let i = from; i < to; i++) for (const n of SHAPES[i].steps) { if (n.pitch !== null) pitch = n.pitch; g.lineTo(map.x + (i + n.a) * cell, Y(pitch)); g.lineTo(map.x + (i + n.b) * cell, Y(pitch)); }
      g.stroke();
    }
    const heads = new Map(); for (const s of seats) if (s.on && s.i < band.count) heads.set(s.at, (heads.get(s.at) || 0) + 1);
    g.fillStyle = c.fg; for (const [at, n] of heads) { g.beginPath(); g.arc(map.x + (at + 0.5) * cell, map.y + 36, Math.min(2.8, cell * 0.36) * Math.sqrt(n), 0, Math.PI * 2); g.fill(); }
    if (hover >= 0) { g.strokeStyle = c.fg; g.lineWidth = 1; g.beginPath(); g.moveTo(map.x + (hover + 0.5) * cell, map.y); g.lineTo(map.x + (hover + 0.5) * cell, map.y + MAP - 2); g.stroke(); }
  }
  function frame() {
    const t = page(), dt = Math.min(0.1, t - last); last = t;
    if (Audio.ctx && Audio.running) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
    if (Audio.rk) sound();
    run(t); settle(t);
    for (const s of seats) {
      const to = s.on ? 1 : 0; s.level = calm.matches && !playing ? to : s.level < to ? Math.min(to, s.level + dt * s.speed) : Math.max(to, s.level - dt * s.speed);
      s.grow = calm.matches ? 1 : Math.min(1, s.grow + dt / Math.max(0.12, spb() / 2));
      const p = band.players[s.i], drift = playing && !p.placed && !calm.matches ? 0.08 * Math.sin(t * 0.23 + s.phase) : 0, dragged = [...fingers.values()].some((f) => f.s === s);
      s.shownPan += (clamp(s.pan + drift, -1, 1) - s.shownPan) * (dragged || calm.matches ? 1 : 1 - Math.exp(-dt * 3)); mix(s);
    }
    readout(t);
    const c = theme(); background(c.bg); drawingContext.lineCap = "butt"; drawingContext.lineJoin = "miter";
    for (const s of seats) if (s.i < band.count) drawPlayer(s, c, t);
    drawMap(c);
  }

  // ---------- hands ----------
  const fingers = new Map(); let hover = -1;
  function toggleRest(s) {
    // The band may be a moment ahead of the picture; what matters is what is seen.
    const p = band.players[s.i];
    if (s.on) { if (p.on) band.rest(s.i); p.held = true; s.held = true; s.on = false; s.speed = 1 / (0.8 * spb()); }
    else { band.call(s.i); s.held = false; s.on = true; s.speed = 1 / (0.8 * spb()); s.pan = p.pan; if (!playing) { band.advance(band.done); turn(s, p.at); audition(s); } }
    queue = queue.filter((e) => e.who !== s.i || (e.type !== "in" && e.type !== "out"));
    label(s); tell(s.on ? `${V[s.voice].name} is back.` : `${V[s.voice].name} rests.`);
  }
  function movePan(s, pan) { s.pan = clamp(pan, -1, 1); band.put(s.i, s.pan); if (calm.matches) s.shownPan = s.pan; label(s); }
  function seat(s) {
    const el = document.createElement("div"); el.className = "player";
    el.innerHTML = '<button type="button" class="voice"><b></b><span class="rk-label"></span></button><div class="place" role="slider" tabindex="0" aria-valuemin="-100" aria-valuemax="100"></div>';
    s.el = el; s.button = el.firstChild; s.place = el.lastChild; s.num = el.querySelector("b"); s.name = el.querySelector("span"); $("players").append(el);
    s.button.addEventListener("click", () => { do s.voice = (s.voice + 1) % V.length; while (seats.some((o) => o !== s && o.voice === s.voice)); if (Audio.rk && ready) Audio.rk.allNotesOff(s.i); dress(s); label(s); audition(s); });
    const at = s.place;
    at.addEventListener("pointerdown", (e) => { if (e.button) return; at.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { s, x: e.clientX, y: e.clientY, pan: s.shownPan, moved: false }); s.pan = s.shownPan; });
    at.addEventListener("pointermove", (e) => {
      const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x; if (!f.moved && Math.abs(dx) < 6) return;
      f.moved = true; f.x = e.clientX; f.pan = clamp(f.pan + 2 * dx / Math.max(40, field.w - widthOf(s.at)), -1, 1); movePan(s, f.pan);   // a wide pattern has less room to move
    });
    at.addEventListener("pointerup", (e) => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (!f.moved) { if (Math.abs(e.clientY - f.y) < 12) toggleRest(s); } else { tell(`${V[s.voice].name}, ${side(s.pan)}.`); audition(s); } });
    at.addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
    at.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, Home: -2, End: 2 }[e.key];
      if (by) movePan(s, s.pan + by); else if (e.key === "Enter") { if (!e.repeat) toggleRest(s); } else return; e.preventDefault();
    });
    label(s);
  }
  // Send everyone somewhere else in the piece.
  function go(to) {
    over = false; band.go(to); queue = queue.filter((e) => e.type === "in" || e.type === "out");
    if (!playing) band.advance(band.done).forEach(() => {});
    for (const s of seats) turn(s, band.players[s.i].at);
  }
  function mapEvents() {
    const el = $("map"), at = (e) => clamp(Math.floor((e.clientX - map.x) / map.w * P.length), 0, P.length - 1); let down = -1;
    el.addEventListener("pointerdown", (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); down = hover = at(e); });
    el.addEventListener("pointermove", (e) => { if (down >= 0 || e.pointerType === "mouse") hover = at(e); if (down >= 0) { tip = `pattern ${hover + 1}`; tipUntil = page() + 1; } });
    el.addEventListener("pointerup", (e) => { if (down < 0) return; down = -1; const to = at(e); go(to); if (e.pointerType !== "mouse") hover = -1; tell(`Everyone to pattern ${to + 1}.`); });
    el.addEventListener("pointercancel", () => { down = hover = -1; }); el.addEventListener("pointerleave", () => { if (down < 0) hover = -1; });
    el.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key], from = (ends() || [1])[0] - 1;
      if (by) go(clamp(from + by, 0, P.length - 1)); else if (e.key === "Home") go(0); else if (e.key === "End") go(P.length - 1); else return; e.preventDefault();
    });
  }

  // ---------- controls ----------
  // The first pattern again, with everyone where the band has put them.
  function opening() {
    over = false; band.begin(); queue = [];
    for (const s of seats) { const p = band.players[s.i]; Object.assign(s, { at: p.at, on: p.on, held: false, pan: p.pan, k: -1, until: 0, speed: 1 }); if (!started) { s.level = p.on ? 1 : 0; s.shownPan = p.pan; } label(s); }
  }
  function setPlaying(on) {
    if (on && over) { opening(); nextTheme(); }
    playing = on; startedAt = page();
    if (on) { if (!started) { started = true; tipUntil = page() + 8; } Audio.unlock(); anchor = { beat: band.done, t: startedAt + 0.06 }; }
    else { hush(); queue = queue.filter((e) => e.type !== "note"); for (const e of queue) act(e, page()); queue = []; for (const s of seats) s.until = 0; }
    const b = $("play").querySelector("rk-symbol"); b.setAttribute("name", on ? "pause" : "play"); b.setAttribute("label", on ? "pause" : "play");
  }
  function shuffle() {
    const deck = V.map((v, i) => i).sort(() => Math.random() - 0.5); band.scatter(); hush();
    for (const s of seats) { s.voice = deck[s.i]; s.pan = band.players[s.i].pan; dress(s); label(s); }
    nextTheme(); tell("New voices and places.");
  }
  function controls() {
    const press = (id, fn) => $(id).addEventListener("click", fn);
    press("play", () => setPlaying(!playing)); press("new", shuffle);
    press("next", () => { go((at) => at + 1); tell("Everyone on to the next pattern."); });
    press("tune", () => $("sheet").showModal()); press("info", () => $("about").showModal());
    press("shut", () => $("sheet").close()); press("aboutshut", () => $("about").close());
    for (const id of ["sheet", "about"]) $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); });
    const tempo = (by) => { const t = page(), b = playing ? beatAt(t) : band.done; bpm = clamp(bpm + by, 60, 180); anchor = { beat: b, t }; $("bpm").value = bpm; document.documentElement.style.setProperty("--rk-bpm", bpm); if (ready) Audio.rk.master.tempo(bpm); };
    press("slower", () => tempo(-4)); press("faster", () => tempo(4)); tempo(0);
    const slide = (id, set, words) => { const el = $(id), f = () => { const v = +el.value; set(v); el.style.setProperty("--at", (v - el.min) / (el.max - el.min) * 100 + "%"); $(id + "out").value = words(v); el.setAttribute("aria-valuetext", words(v)); }; el.addEventListener("input", f); f(); };
    slide("stay", (v) => { for (const p of band.players) p.due = p.due * v / band.stay; band.stay = v; }, (v) => `${v} beats`);
    slide("apart", (v) => (band.apart = v), (v) => `${v} pattern${v > 1 ? "s" : ""}`);
    window.addEventListener("keydown", (e) => { if (e.key !== " " || e.repeat || e.target.closest("button, input, a, dialog")) return; e.preventDefault(); setPlaying(!playing); });
  }

  // ---------- p5 ----------
  window.setup = () => {
    const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true"); tray = document.querySelector(".tray");
    chrome(); bio = bioHeader(); seats.forEach(seat); controls(); mapEvents(); layout();
    new ResizeObserver(layout).observe(bio.el); new ResizeObserver(layout).observe(tray); if (document.fonts) document.fonts.ready.then(layout);
    last = page();
    seats.forEach((s, n) => setTimeout(() => { if (!started && !calm.matches) { s.struck = page(); s.amp = 1; } }, 600 + n * 80));   // on arrival the strings are strummed once, in silence
  };
  window.windowResized = () => { resizeCanvas(windowWidth, windowHeight); layout(); };
  window.draw = frame;
})();
