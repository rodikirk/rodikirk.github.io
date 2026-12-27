// in c: Terry Riley's In C on strings, after get_in_the_sea for monome norns (Tom Waters, github.com/tomwaters/get_in_the_sea).
// The 53 patterns are his file's, note for note (in-c-patterns.js). The rest is written from scratch for the web.
//
// Eight players, a string each. A player's string is bent into the pattern they are playing: a flat place for each note,
// higher for a higher note, back to rest for a rest. Where it is bent, from left to right, is where it is heard.
// Players repeat a pattern, move on, rest and come back somewhere else. The long string underneath is the whole piece,
// all 53 patterns end to end, with a bead for whoever is on each.
//
// Hands: a string sounds as you touch it, the note nearest the finger. Tap a player to rest them or bring them back. Drag them
// left or right to move them between the speakers, or throw them there. Hold them and they come forward and the others step back;
// while nothing is playing, they play you their line instead. Pull the string up or down and let it go, or go on across the
// others to strum. Press a name for another voice. Run a finger along the long string to hear the piece, and lift it to send
// everyone there. Touch the empty space and everybody plays a note. Play winds up as a tape does, and stop runs down.
// in-c-players.js decides who plays what and when. This file is the clock, the sound, the drawing and the hands.
(() => {
  const P = InCPatterns, S = InCSounds, V = S.VOICES, SEATS = 8, ROW = 44, LOOKAHEAD = 0.15, POINTS = 72, TAU = Math.PI * 2;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const sideways = matchMedia("(orientation: landscape) and (max-height: 480px)");
  const wall = () => performance.now() / 1000, page = () => wall() - Tilt.lag;   // page: tape time, which slows and stops with the tape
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
  const seats = band.players.map((p, i) => ({ i, voice: i, at: p.at, on: p.on, held: false, level: p.on ? 1 : 0, speed: 0.5, pan: p.pan, shownPan: p.pan, grow: 1, k: -1, until: 0, struck: 0, amp: 0, sent: { gain: -1, pan: 9, near: -1 }, phase: i * 1.7,
    u: new Float32Array(POINTS), v: new Float32Array(POINTS), still: true, side: 1, hand: 0, lean: 0, mapAt: p.at, away: false }));   // u, v: the string's shape and speed. hand: how loud a touch is held up, even at rest. lean: how far forward
  let bpm = 112, playing = false, wanted = false, waiting = false, started = false, startedAt = 0, over = false;
  let anchor = { beat: 0, t: 0 }, queue = [], clockOff = null, last = wall();
  const spb = () => 60 / bpm, beatAt = (t) => anchor.beat + (t - anchor.t) / spb(), timeOf = (b) => anchor.t + (b - anchor.beat) * spb();

  // ---------- sound ----------
  let ready = false, asked = false;   // ready: the voices are loaded and dressed
  function sound() {
    const rk = Audio.rk; if (!rk) return null;
    if (!asked) { asked = true; S.room(rk, bpm).then(() => { ready = true; rk.master.tempo(bpm); for (const s of seats) dress(s); }, (e) => console.error(e)); }
    return ready ? rk : null;
  }
  function dress(s) { const rk = Audio.rk; if (rk && ready) { S.dress(rk, s.i, V[s.voice]); s.sent.gain = -1; s.sent.pan = 9; mix(s); } }
  // Gain, place and distance. Further off is quieter and darker; leant on, a player is louder and brighter, and the others give way.
  let front = 0;   // how far forward the one in front is
  function mix(s) {
    const rk = Audio.rk; if (!rk || !ready) return; const v = V[s.voice], give = front - s.lean;
    const gain = v.level * Math.max(s.level * s.level, 0.9 * s.hand) * (1 + 0.8 * s.lean) * (1 - 0.4 * give), near = (0.55 + 0.45 * Math.max(s.level, s.hand)) * (1 + 0.7 * s.lean) * (1 - 0.25 * give);
    if (Math.abs(gain - s.sent.gain) > 0.004 || (gain === 0 && s.sent.gain !== 0)) rk.strip(s.i).gain(s.sent.gain = gain);
    if (Math.abs(s.shownPan - s.sent.pan) > 0.004) rk.strip(s.i).pan(s.sent.pan = s.shownPan);
    if (v.cut && Math.abs(near - s.sent.near) > 0.02) rk.strip(s.i).filter("lp", v.cut * (s.sent.near = near));
  }
  function sing(s, note, when, vel, pan = 0) {
    const rk = sound(); if (!rk || note.pitch === null) return; const n = S.touch(V[s.voice], note, spb());
    rk.note({ strip: s.i, instrument: V[s.voice].patch.id, pitch: n.pitch, velocity: vel ?? n.velocity, duration: n.duration, pan, when: when === undefined ? undefined : when + n.late });
  }
  // A note played by hand: the k-th of the player's pattern, or the nearest to it that is not a rest. x: where on the page.
  function pluck(s, k, vel, x, T) {
    const pat = P[s.at], all = pat.map((n, i) => i).filter((i) => pat[i][0] !== null).sort((a, b) => Math.abs(a - k) - Math.abs(b - k)); k = all[0];
    const step = SHAPES[s.at].steps[k], at = leftOf(s) + widthOf(s.at) * (step.a + step.b) / 2; x ??= at;
    s.hand = 1; mix(s);
    sing(s, { pitch: pat[k][0], k: 1, beat: 0.5, length: 0.5 }, T === undefined || clockOff === null ? undefined : T + clockOff, vel, T === undefined ? 0.5 * clamp((x - at) / field.w, -1, 1) : 0);
    if (T === undefined) hit(s, k, 0.2, x, 0.4 + vel); else queue.push({ T, type: "note", who: s.i, k, length: 0.4, pitch: pat[k][0], heard: true });
    wake();
  }
  const noteUnder = (s, x) => { const f = (x - leftOf(s)) / widthOf(s.at), steps = SHAPES[s.at].steps; let best = 0, far = 9; steps.forEach((n, k) => { const d = n.pitch === null ? 9 : Math.max(0, n.a - f, f - n.b); if (d < far) { far = d; best = k; } }); return best; };
  // Everybody who is on, one after another from left to right.
  function strum(vel = 0.5, gap = 0.07) { reel.ready(); const t = page() + 0.01; seats.filter((s) => s.i < band.count && s.on).sort((a, b) => a.pan - b.pan).forEach((s, n) => pluck(s, 0, vel, undefined, t + n * gap)); }
  // Nothing is playing and somebody is held: they play their line, round and round, until let go.
  let solo = null;
  function rehearse(t) {
    if (!solo || clockOff === null || !Audio.running) return; const s = solo.s, pat = P[s.at]; s.hand = 1;
    while (solo.t < t + 0.1) { if (solo.k >= pat.length) solo.k = 0; const [pitch, d] = pat[solo.k]; if (pitch !== null) { sing(s, { pitch, k: solo.k, beat: solo.k ? 0.5 : 0, length: d }, solo.t + clockOff); queue.push({ T: solo.t, type: "note", who: s.i, k: solo.k, length: d, pitch, heard: true }); } solo.t += d * spb(); solo.k++; }
  }

  // ---------- starting and stopping: like tape ----------
  // Play winds the sound up to pitch. Stop lets it run down, echo and all, and the players with it, since they count tape time. Once
  // it is still, what was ringing is put away out of hearing and the tape runs again, ready for a finger. With the tilt on, the tape
  // belongs to the tilt: then the notes stop coming and the last ones ring out. The same as in cells.js.
  const reel = {
    is: "", t: 0, quiet: false,
    hide(on) { if (on !== this.quiet) Audio.rk.master.gain((this.quiet = on) || Audio.muted ? 0 : 0.8); },   // 0.8 is the site's level: see setMuted in rk-sound
    go(is) { this.is = is; this.t = wall(); wake(); },
    up() { if (!Audio.running) return; this.ready(); if (!Tilt.on) { Audio.rk.speed(0.4, 0); this.go("up"); } },
    down() { if (!Audio.running || Tilt.on) return false; Audio.rk.speed(0, 0.18); this.go("down"); return true; },
    // A finger or a new start: be able to be heard at once.
    ready() { if (this.is === "down") halt(); if (this.is === "away") { this.hide(false); this.is = ""; } },
    // Play again while it was still running down.
    caught() { if (this.is !== "down") return false; Audio.rk.speed(Tilt.speed, 0.11); this.hide(false); this.is = ""; return true; },
    step() {
      if (!this.is) return; const rk = Audio.rk, age = wall() - this.t; wake();
      if (this.is === "up" && age > 0.02) { rk.speed(Tilt.speed, 0.13); this.is = ""; }   // a moment later, or the slow start is never heard
      else if (this.is === "down") { if (rk.tapeSpeed < 0.1) this.hide(true); if (rk.tapeSpeed < 0.02 || age > 1.3) halt(); }
      else if (this.is === "away" && age > 2.5) this.ready();
    },
    still() { if (this.is !== "down") return; const rk = Audio.rk; this.hide(true); rk.allNotesOff(); rk.speed(Tilt.speed, 0); this.go("away"); },
  };

  // ---------- the clock ----------
  function run(t) {
    if (!playing) return;
    // The first tap is still starting the sound: wait for it, but not for ever, so the opening is heard.
    if (Audio.rk && !(Audio.running && ready) && t - startedAt < 2) { anchor = { beat: band.done, t: t + 0.03 }; return; }
    if (waiting) { waiting = false; reel.up(); }
    if (timeOf(band.done) < t - 0.1) anchor = { beat: band.done, t: t + 0.05 };   // after a stall, carry on from where it stopped
    for (const e of band.advance(beatAt(t + LOOKAHEAD))) {
      const T = timeOf(e.beat), when = clockOff === null ? undefined : Math.max(T + clockOff, Audio.rk ? Audio.rk.now() : 0);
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
    if (e.type === "end") { over = true; halt(); tell("That was the last pattern. Press play to go round again."); return; }
    if (e.type === "note") {
      if (!e.heard && s.at !== e.pattern) turn(s, e.pattern);
      if (e.pitch === null) { s.k = e.k; s.until = 0; return; } hit(s, e.k, e.length, undefined, 1);
    }
    if (e.type === "move") turn(s, e.pattern);
    if (e.type === "in") { s.on = true; s.speed = 1 / (e.fade * spb()); if (s.level < 0.05 && !s.hand) s.shownPan = e.pan; s.pan = e.pan; turn(s, e.pattern); label(s); }
    if (e.type === "out") { s.on = false; s.speed = 1 / (e.fade * spb()); label(s); }
  }
  // A note is heard: it lights, and the string shakes where it is, or where the finger is.
  function hit(s, k, length, x, amp) {
    s.k = k; s.until = page() + length * spb(); s.struck = page(); s.amp = amp; wake(); if (calm.matches) return;
    const step = SHAPES[s.at].steps[k] || SHAPES[s.at].steps[0], at = ((x ?? leftOf(s) + widthOf(s.at) * (step.a + step.b) / 2) - field.x) / (field.end - field.x), top = Math.min(6, rowH * 0.1) * amp * Math.max(0.3, s.level) * (s.side = -s.side);
    for (let j = 1; j < POINTS - 1; j++) s.v[j] += top * Math.exp(-(((j / (POINTS - 1) - at) / 0.05) ** 2)); s.still = false;
  }
  function turn(s, at) { if (s.at !== at) { s.at = at; s.k = -1; s.until = 0; if (!calm.matches && s.level > 0.1) s.grow = 0; } label(s); }

  // ---------- words ----------
  const tell = (text) => { $("told").textContent = text; };   // for a screen reader: nothing is written on the page
  const side = (x) => { const n = Math.round(Math.abs(x) * 100); return n < 4 ? "centre" : `${n}% ${x < 0 ? "left" : "right"}`; };
  function label(s) {
    const v = V[s.voice].name, state = s.on ? "playing" : s.held ? "rested by you" : "resting";
    s.el.classList.toggle("resting", !s.on); s.name.textContent = v;
    s.button.setAttribute("aria-label", `${v}, pattern ${s.at + 1}, ${state}. Press for the next voice`);
    s.place.setAttribute("aria-label", `${v}, left to right`); s.place.setAttribute("aria-valuenow", Math.round(s.pan * 100)); s.place.setAttribute("aria-valuetext", `${side(s.pan)}, ${state}`);
  }
  const ends = () => { const on = seats.filter((s) => s.i < band.count && s.on).map((s) => s.at + 1); return on.length ? [Math.min(...on), Math.max(...on)] : null; };
  let read = "";
  function readout() {
    const e = ends(), key = String(e); if (!e || key === read) return; read = key;
    $("map").setAttribute("aria-valuenow", e[0]); $("map").setAttribute("aria-valuetext", e[0] === e[1] ? `everyone on pattern ${e[0]} of 53` : `patterns ${e[0]} to ${e[1]} of 53`);
  }

  // ---------- layout ----------
  let tray, MAP = 44, rowH = 60, top = 0, field = { x: 0, w: 1, end: 1 }, map = { x: 0, y: 0, w: 1 };
  function layout() {
    if (!tray) return;
    const low = tray.getBoundingClientRect(), spine = document.querySelector("rk-spine")?.offsetWidth || 0;
    MAP = height > 700 ? Math.min(72, Math.round(height * 0.07)) : 44;
    const gap = width > 720 ? 16 : 12, names = width > 720 ? 96 : 72;
    const a = sideways.matches ? { x: low.right + 12, y: barH + 4, first: 4, b: height - 4 } : { x: spine + gap, y: barH, first: 6, b: low.top - 8 };
    const from = a.y + a.first, h = a.b - MAP - 4 - from, n = clamp(Math.floor(h / ROW), 3, SEATS);
    if (n !== band.count && !started) { band.count = n; opening(); }
    else if (n !== band.count) { for (const s of seats) if (s.i >= n && s.on) s.away = true; band.seats(n); if (!playing) for (const e of band.advance(band.done + 0.001)) if (e.type === "in") act({ ...e, T: page() }, page()); for (const s of seats) if (s.i < n && s.away) { s.away = false; back(s); } }   // a phone on its side seats fewer: who had to go comes back with the room
    rowH = Math.min(h / n, 104); top = from + (h - rowH * n) / 2;
    field = { x: a.x + names, w: Math.max(1, width - gap - a.x - names), end: width };   // never below 1: while a phone is being turned, the width is still the old one
    for (const s of seats) {
      s.el.hidden = s.i >= n; if (s.el.hidden) s.on = false;
      Object.assign(s.el.style, { left: a.x + "px", top: top + s.i * rowH + "px", width: width - gap - a.x + "px", height: rowH + "px" }); s.button.style.width = names - 8 + "px";
    }
    map = { x: field.x, y: a.b - MAP, w: field.w };
    Object.assign($("map").style, { left: map.x + "px", top: map.y + "px", width: map.w + "px", height: MAP + "px" }); wake();
  }
  const widthOf = (at) => { const lo = 40 + field.w * 0.03, hi = Math.min(field.w * 0.62, 640); return lo + (hi - lo) * Math.sqrt(SHAPES[at].size / BIGGEST); };
  const leftOf = (s) => field.x + (field.w - widthOf(s.at)) * (s.shownPan + 1) / 2;

  // ---------- drawing ----------
  const swayAt = (s, x) => { if (s.still) return 0; const f = clamp((x - field.x) / (field.end - field.x), 0, 1) * (POINTS - 1), j = Math.min(POINTS - 2, Math.floor(f)); return s.u[j] + (s.u[j + 1] - s.u[j]) * (f - j); };
  // A level stretch of a player's string from x0 to x1, with whatever shape a note or a finger has given it.
  function stretch(g, s, x0, x1, y) { if (!s.still) for (let x = x0, d = (field.end - field.x) / (POINTS - 1); x < x1; x += d) g.lineTo(x, y + swayAt(s, x)); else g.lineTo(x0, y); g.lineTo(x1, y + swayAt(s, x1)); }
  const lineOf = (s) => top + (s.i + 0.5) * rowH;
  function drawPlayer(s, c, t) {
    const g = drawingContext, y = lineOf(s), shape = SHAPES[s.at], w = widthOf(s.at), x0 = leftOf(s), up = Math.min(rowH * 0.7, 62) / Math.max(shape.range, 5) * (1 + 0.25 * s.lean);
    const lift = s.level * s.grow, high = (p) => (p === null ? y : y - (p - shape.mid) * up * lift - (shape.range < 3 ? lift * 3 : 0)), age = t - s.struck, X = (f) => x0 + w * f;
    g.globalAlpha = 1 - 0.45 * (front - s.lean);
    g.strokeStyle = s.level > 0.5 ? c.fg : c.dim; g.lineWidth = 1.25 + s.lean; g.setLineDash(s.held && !s.on ? [3, 4] : []);
    g.beginPath(); g.moveTo(field.x, y); stretch(g, s, field.x, x0, y); for (const n of shape.steps) stretch(g, s, X(n.a), X(n.b), high(n.pitch)); stretch(g, s, x0 + w, field.end, y); g.stroke(); g.setLineDash([]);
    const shown = Math.max(lift, 0.5 * s.hand * (1 - s.level));   // touched at rest, the notes show for a moment on the string
    if (shown > 0.04) shape.steps.forEach((n, k) => {
      if (n.pitch === null) return; const live = k === s.k && t < s.until, a = X(n.a), b = Math.max(a + 1.5, X(n.b) - Math.min(2, (X(n.b) - a) * 0.3));
      g.strokeStyle = live ? c.spot : c.fg; g.lineWidth = (live ? 7 + 4 * Math.exp(-age * 9) : 5) * shown * (1 + 0.5 * s.lean); g.beginPath(); g.moveTo(a, high(n.pitch) + swayAt(s, a)); stretch(g, s, a, b, high(n.pitch)); g.stroke();
    });
    if (s.level < 0.5 && shown < 0.3) { const r = 5 * (1 - s.level * 2); g.beginPath(); g.arc(x0 + w / 2, y + swayAt(s, x0 + w / 2), r + 0.5, 0, TAU); g.fillStyle = c.bg; g.fill(); g.strokeStyle = c.dim; g.lineWidth = 1.5; g.stroke(); }
    g.globalAlpha = 1;
  }
  // The strings move in steps of 1/60 s whatever the screen's rate. Under a finger the string goes where the finger is.
  let owed = 0;
  function moveStrings(dt) {
    owed = Math.min(owed + dt, 0.1);
    while (owed >= 1 / 60) {
      owed -= 1 / 60;
      for (const s of seats) {
        const hands = calm.matches ? [] : [...fingers.values()].filter((f) => f.s === s); if (s.still && !hands.length) continue;
        let most = 0; const { u, v } = s;
        for (let i = 0; i < 2; i++) {
          for (let j = 1; j < POINTS - 1; j++) v[j] = (v[j] + 0.38 * (u[j - 1] + u[j + 1] - 2 * u[j]) - 0.02 * u[j]) * 0.975;
          for (let j = 1; j < POINTS - 1; j++) { u[j] += v[j] * 0.33; most = Math.max(most, Math.abs(u[j]) + Math.abs(v[j])); }
        }
        for (const f of hands) { const at = (f.x - field.x) / (field.end - field.x) * (POINTS - 1), wide = Math.max(2, 60 / (field.end - field.x) * POINTS); for (let j = 1; j < POINTS - 1; j++) { const w = Math.exp(-(((j - at) / wide) ** 2)); u[j] += (f.pull - u[j]) * w * 0.5; v[j] *= 1 - w; } }
        s.still = most < 0.02 && !hands.length; if (s.still) { u.fill(0); v.fill(0); }
      }
    }
  }
  // The whole piece as one string. What everyone has played is inked; beads show how many are on a pattern.
  function drawMap(c) {
    const g = drawingContext, cell = map.w / P.length, e = ends(), done = e ? e[0] - 1 : over ? P.length : 0, h = MAP / 2, y0 = map.y + h + 4, Y = (p) => y0 - (p - LOW) / (HIGH - LOW) * h;
    let pitch = SHAPES[0].steps[0].pitch; g.lineJoin = "round";
    for (const [from, to, colour, weight] of [[0, done, c.fg, 1.25], [done, P.length, c.dim, 1]]) {
      g.strokeStyle = colour; g.lineWidth = weight; g.beginPath(); g.moveTo(map.x + from * cell, Y(pitch));
      for (let i = from; i < to; i++) for (const n of SHAPES[i].steps) { if (n.pitch !== null) pitch = n.pitch; g.lineTo(map.x + (i + n.a) * cell, Y(pitch)); g.lineTo(map.x + (i + n.b) * cell, Y(pitch)); }
      g.stroke();
    }
    // Everyone's bead is on their pattern, or runs to the finger that is on the string. Beads together make a bigger one.
    g.fillStyle = c.fg; const at = seats.filter((s) => s.i < band.count && s.on), r = clamp(cell * 0.36, 1.7, 5);
    for (const s of at) { const n = at.filter((o) => Math.abs(o.mapAt - s.mapAt) < 0.3).length, mine = [...fingers.values()].some((f) => f.s === s); g.beginPath(); g.arc(map.x + (s.mapAt + 0.5) * cell, map.y + MAP - 8, r * Math.sqrt(n) * (mine ? 1.6 : 1), 0, TAU); g.fill(); }
    if (hover >= 0) { g.strokeStyle = c.fg; g.lineWidth = 1; g.beginPath(); g.moveTo(map.x + (hover + 0.5) * cell, map.y); g.lineTo(map.x + (hover + 0.5) * cell, map.y + MAP - 2); g.stroke(); }
  }
  // Nothing is drawn while nothing moves, so a page left open does not run a phone warm.
  let awake = 0;
  function wake() { awake = wall() + 1; }
  const ease = (from, to, dt, time) => (calm.matches || Math.abs(to - from) < 0.002 ? to : from + (to - from) * (1 - Math.exp(-dt / time)));
  function frame() {
    const t = page(), real = wall(), dt = Math.min(0.1, real - last); last = real;
    if (Audio.ctx && Audio.running) { const d = Audio.rk.now() - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
    if (Audio.rk) sound();
    reel.step(); run(t); rehearse(t); settle(t);
    for (const [, f] of fingers) if (!f.mode && real - f.t0 > 0.28) lean(f);
    if (playing || fingers.size || queue.length || scrub) wake();
    if (real > awake) return;
    front = Math.max(...seats.map((s) => s.lean));
    for (const s of seats) {
      const to = s.on ? 1 : 0, was = s.level, leant = [...fingers.values()].some((f) => f.s === s && f.mode === "lean"), dragged = [...fingers.values()].some((f) => f.s === s && f.mode === "move");
      s.level = calm.matches && !playing ? to : s.level < to ? Math.min(to, s.level + dt * s.speed) : Math.max(to, s.level - dt * s.speed);
      s.grow = calm.matches ? 1 : Math.min(1, s.grow + dt / Math.max(0.12, spb() / 2));
      s.hand = Math.max(0, s.hand - dt / (s.on ? 1 : 2.2)); s.lean = ease(s.lean, leant && s.level > 0 ? 1 : 0, dt, leant ? 0.22 : 0.6);
      s.mapAt = ease(s.mapAt, scrub ? scrub.at : s.at, dt, scrub ? 0.05 + s.i * 0.012 : 0.12);
      const p = band.players[s.i], drift = playing && !p.placed && !calm.matches ? 0.08 * Math.sin(t * 0.23 + s.phase) : 0, pan = clamp(s.pan + drift, -1, 1), had = s.shownPan;
      s.shownPan = Math.abs(pan - had) < 0.0005 ? pan : had + (pan - had) * (dragged || calm.matches ? 1 : 1 - Math.exp(-dt * 5)); mix(s);
      if (s.level !== was || s.shownPan !== had || s.grow < 1 || s.hand || s.lean || !s.still || s.mapAt !== s.at) wake();
    }
    moveStrings(dt); readout();
    const c = theme(), g = drawingContext; g.globalAlpha = 1; g.fillStyle = c.bg; g.fillRect(0, 0, width, height); g.lineCap = "butt"; g.lineJoin = "miter";
    for (const s of seats) if (s.i < band.count) drawPlayer(s, c, t);
    drawMap(c);
  }

  // ---------- hands ----------
  const fingers = new Map(); let hover = -1;
  const FADE = 3;   // beats, for a player rested or brought back by hand: long enough to be heard going and coming
  function rest(s) { const p = band.players[s.i]; if (p.on) band.rest(s.i, FADE); p.held = true; s.held = true; s.on = false; s.hand = 0; after(s); }
  function back(s) { const p = band.players[s.i]; band.call(s.i, FADE - 1); s.held = false; s.on = true; if (!playing) { band.advance(band.done); turn(s, p.at); } after(s); }
  // The band may be a moment ahead of the picture; what matters is what is seen.
  function after(s) { s.speed = 1 / ((s.on ? FADE - 1 : FADE) * spb()); queue = queue.filter((e) => e.who !== s.i || (e.type !== "in" && e.type !== "out")); label(s); tell(s.on ? `${V[s.voice].name} is back.` : `${V[s.voice].name} rests.`); wake(); }
  const toggleRest = (s) => (s.on ? rest(s) : back(s));
  // Held still: a player steps forward. One who was resting comes in; if nothing is playing, they play their line.
  function lean(f) { f.mode = "lean"; const s = f.s; if (!playing) solo = { s, t: page() + 0.08, k: 0 }; else if (!s.on) back(s); }
  function movePan(s, pan) { s.pan = clamp(pan, -1, 1); band.put(s.i, s.pan); if (calm.matches) s.shownPan = s.pan; label(s); wake(); }
  function seat(s) {
    const el = document.createElement("div"); el.className = "player";
    el.innerHTML = '<button type="button" class="voice"><span class="rk-label"></span></button><div class="place" role="slider" tabindex="0" aria-valuemin="-100" aria-valuemax="100"></div>';
    s.el = el; s.button = el.firstChild; s.place = el.lastChild; s.name = el.querySelector("span"); $("players").append(el);
    // The voice changes as the name is touched, and you hear it. A key press comes as a click.
    const next = () => { do s.voice = (s.voice + 1) % V.length; while (seats.some((o) => o !== s && o.voice === s.voice)); reel.ready(); dress(s); label(s); pluck(s, 0, 0.6); };
    s.button.addEventListener("pointerdown", (e) => { if (!e.button) next(); }); s.button.addEventListener("click", (e) => { if (e.detail === 0) next(); });
    const at = s.place;
    at.addEventListener("pointerdown", (e) => {
      if (e.button) return; at.setPointerCapture(e.pointerId); reel.ready(); const off = Math.abs(e.clientY - lineOf(s)) / (rowH / 2);
      fingers.set(e.pointerId, { s, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, t0: wall(), pan: s.shownPan, pull: 0, vx: 0, mode: "" });
      pluck(s, noteUnder(s, e.clientX), 0.72 - 0.28 * Math.min(1, off), e.clientX);
    });
    at.addEventListener("pointermove", (e) => {
      const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, dt = Math.max(4, e.timeStamp - f.t), ax = Math.abs(e.clientX - f.x0), ay = Math.abs(e.clientY - f.y0);
      if (!f.mode && Math.max(ax, ay) > 7) { f.mode = ax > ay ? "move" : "strum"; if (f.mode === "move") s.pan = s.shownPan; }
      f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp;
      if (f.mode === "move") { const by = 2 * dx / Math.max(40, field.w - widthOf(s.at)); f.vx += (by / dt - f.vx) * 0.5; f.pan = clamp(f.pan + by, -1, 1); movePan(s, f.pan); }   // a wide pattern has less room to move
      if (f.mode !== "strum") return;
      // Up or down: the string comes with the finger until it slips off, and then each one that is crossed sounds.
      const far = f.s ? f.y - f.y0 : 0;
      if (f.s && Math.abs(far) > rowH * 0.42) { const was = f.s; f.s = null; if (wall() - f.t0 > 0.15) pluck(was, noteUnder(was, f.x), 0.5 + 0.35 * Math.min(1, Math.abs(dy) / dt / 1.5), f.x); f.crossed = f.y - Math.sign(far) * 0.5; return; }
      if (f.s) { f.pull = far; return; }
      for (const o of seats) if (o.i < band.count && (f.crossed - lineOf(o)) * (f.y - lineOf(o)) < 0) pluck(o, noteUnder(o, f.x), 0.36 + 0.45 * Math.min(1, Math.abs(dy) / dt / 1.8), f.x);
      f.crossed = f.y;
    });
    const lift = (e) => {
      const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); wake(); if (solo && solo.s === s) solo = null; if (e.type === "pointercancel") return;
      if (!f.mode) toggleRest(s);
      else if (f.mode === "move") { if (e.timeStamp - f.t < 60) movePan(s, s.pan + f.vx * 60); tell(`${V[s.voice].name}, ${side(s.pan)}.`); }   // thrown: it goes on a little way
      else if (f.mode === "strum" && f.s && Math.abs(f.pull) > 6) pluck(s, noteUnder(s, f.x), 0.4 + 0.45 * Math.min(1, Math.abs(f.pull) / (rowH * 0.42)), f.x);   // pulled and let go: the further, the harder
    };
    at.addEventListener("pointerup", lift); at.addEventListener("pointercancel", lift);
    at.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, Home: -2, End: 2 }[e.key];
      if (by) movePan(s, s.pan + by); else if (e.key === "Enter") { if (!e.repeat) { reel.ready(); pluck(s, 0, 0.6); toggleRest(s); } } else return; e.preventDefault();
    });
    label(s);
  }
  // Send everyone somewhere else in the piece.
  function go(to) {
    over = false; band.go(to); queue = queue.filter((e) => e.type === "in" || e.type === "out");
    if (!playing) band.advance(band.done);
    for (const s of seats) turn(s, band.players[s.i].at);
    if (!playing) strum(0.45);
  }
  let scrub = null;   // a finger on the long string: the pattern it is on, and the last note it passed
  function mapEvents() {
    const el = $("map"), place = (e) => clamp((e.clientX - map.x) / map.w, 0, 0.99999) * P.length;
    // Each note the finger comes to is played by whoever is nearest the middle, and heard where the finger is.
    function pass(e) {
      const p = place(e), at = Math.floor(p), steps = SHAPES[at].steps, k = Math.max(0, steps.findIndex((n) => p - at < n.b)), key = at * 100 + k, first = scrub.key === undefined; hover = scrub.at = at; wake();
      const speed = Math.abs(e.clientX - scrub.x) / Math.max(4, e.timeStamp - scrub.t); if (key === scrub.key || (!first && (wall() - scrub.last < 0.055 || !Audio.running))) return;
      Object.assign(scrub, { key, x: e.clientX, t: e.timeStamp, last: wall() }); const s = seats.filter((o) => o.i < band.count).sort((a, b) => b.on - a.on || Math.abs(a.pan) - Math.abs(b.pan))[0], pitch = steps[k].pitch ?? steps.find((n) => n.pitch !== null).pitch;
      s.hand = 1; mix(s); sing(s, { pitch, k: 1, beat: 0.5, length: 0.5 }, undefined, first ? 0.6 : 0.4 + 0.25 * Math.min(1, speed), 1.4 * (p / P.length - 0.5) - s.shownPan * 0.5);
    }
    el.addEventListener("pointerdown", (e) => { if (e.button || scrub) return; el.setPointerCapture(e.pointerId); reel.ready(); scrub = { id: e.pointerId, at: 0, x: e.clientX, t: e.timeStamp, last: 0 }; pass(e); });
    el.addEventListener("pointermove", (e) => { if (scrub ? scrub.id === e.pointerId : e.pointerType === "mouse") { if (scrub) pass(e); else { hover = Math.floor(place(e)); wake(); } } });
    el.addEventListener("pointerup", (e) => { if (!scrub || scrub.id !== e.pointerId) return; const to = scrub.at; scrub = null; go(to); if (e.pointerType !== "mouse") hover = -1; tell(`Everyone to pattern ${to + 1}.`); });
    el.addEventListener("pointercancel", () => { scrub = null; hover = -1; wake(); }); el.addEventListener("pointerleave", () => { if (!scrub) { hover = -1; wake(); } });
    el.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key], from = (ends() || [1])[0] - 1; reel.ready();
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
    if (on === wanted) return; icon(on); wake(); solo = null;
    if (!on) { if (!playing || !reel.down()) halt(); return; }
    if (reel.caught()) return;
    if (over) { opening(); nextTheme(); }
    playing = waiting = started = true; startedAt = page(); Audio.unlock(); reel.ready(); anchor = { beat: band.done, t: startedAt + 0.03 };
  }
  function icon(on) { wanted = on; const b = $("play").querySelector("rk-symbol"); b.setAttribute("name", on ? "pause" : "play"); b.setAttribute("label", on ? "pause" : "play"); }
  // It has stopped. Notes that were planned and not yet heard are dropped; who has come, gone or moved on has still done so.
  function halt() {
    if (Audio.rk) Audio.rk.cancelNotes(); reel.still(); playing = waiting = false; icon(false);
    const rest = queue.filter((e) => e.type !== "note" && e.type !== "end"); queue = []; for (const e of rest) act(e, page());
  }
  function shuffle() {
    const deck = V.map((v, i) => i).sort(() => Math.random() - 0.5); band.scatter();
    for (const s of seats) { s.voice = deck[s.i]; s.pan = band.players[s.i].pan; dress(s); label(s); }
    nextTheme(); if (!playing) strum(0.55); tell("New voices and places.");
  }
  function controls() {
    const press = (id, fn) => $(id).addEventListener("click", (e) => { if (id !== "play") reel.ready(); wake(); fn(e); });
    press("play", () => setPlaying(!wanted)); press("new", shuffle);
    press("next", () => { go((at) => at + 1); tell("Everyone on to the next pattern."); });
    press("tune", () => $("sheet").showModal());
    press("shut", () => $("sheet").close());
    press("sheet", (e) => { if (e.target === $("sheet")) $("sheet").close(); });
    const tempo = (by) => { const t = page(), b = playing ? beatAt(t) : band.done; bpm = clamp(bpm + by, 60, 180); anchor = { beat: b, t }; $("bpm").value = bpm; document.documentElement.style.setProperty("--rk-bpm", bpm); if (ready) Audio.rk.master.tempo(bpm); };
    press("slower", () => tempo(-4)); press("faster", () => tempo(4)); tempo(0);
    const slide = (id, set, words) => { const el = $(id), f = () => { const v = +el.value; set(v); el.style.setProperty("--at", (v - el.min) / (el.max - el.min) * 100 + "%"); el.setAttribute("aria-valuetext", words(v)); }; el.addEventListener("input", f); f(); };
    slide("stay", (v) => { for (const p of band.players) p.due = p.due * v / band.stay; band.stay = v; }, (v) => `${v} beats`);
    slide("apart", (v) => (band.apart = v), (v) => `${v} pattern${v > 1 ? "s" : ""}`);
    window.addEventListener("keydown", (e) => { if (e.key !== " " || e.repeat || e.target.closest("button, input, a, dialog")) return; e.preventDefault(); setPlaying(!wanted); });
    // The space round the strings is part of it: touch it and everybody plays a note.
    window.addEventListener("pointerdown", (e) => { if (!e.button && (e.target === document.documentElement || e.target.matches("body, canvas, main, .tray, .transport"))) strum(0.42); });
    document.addEventListener("rk-field", () => { awake = wall() + 4; }); window.addEventListener("pageshow", wake); document.addEventListener("visibilitychange", () => { if (document.hidden && wanted) halt(); clockOff = null; last = wall(); wake(); });
  }

  // ---------- p5 ----------
  window.setup = () => {
    pixelDensity(Math.min(2, window.devicePixelRatio || 1));   // a third pixel is not seen in something that moves
    const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true"); tray = document.querySelector(".tray");
    chrome(); seats.forEach(seat); controls(); mapEvents(); Tilt.mount(tray, { tape: true, playing: () => playing }); layout();
    new ResizeObserver(layout).observe(tray); if (document.fonts) document.fonts.ready.then(layout);
    last = wall();
    // On arrival the strings are strummed once and one player is moved aside and back, in silence: these can be played, and moved.
    if (calm.matches) return; const quiet = () => !started && !fingers.size;
    seats.forEach((s, n) => setTimeout(() => { if (quiet()) hit(s, 0, 0, undefined, 0.8); }, 400 + n * 60));
    const s = seats.find((o) => o.on && Math.abs(o.pan) < 0.75) || seats.find((o) => o.on); if (s) { const home = s.pan, by = home > 0 ? -0.35 : 0.35; setTimeout(() => { if (quiet() && s.pan === home) { s.pan += by; wake(); setTimeout(() => { if (s.pan === home + by) { s.pan = home; wake(); } }, 420); } }, 900); }
  };
  window.windowResized = () => { resizeCanvas(windowWidth, windowHeight); layout(); };
  window.draw = frame;
  // What is on the screen now, for the page to turn into another sketch: each player's string, the long one, and the beads.
  window.outline = () => {
    const lines = [], dots = [];
    for (const s of seats) if (s.i < band.count) {
      const y = lineOf(s), sh = SHAPES[s.at], w = widthOf(s.at), x0 = leftOf(s), up = Math.min(rowH * 0.7, 62) / Math.max(sh.range, 5) * s.level, every = Math.ceil(sh.steps.length / 56), at = [field.x, y, x0, y];
      sh.steps.forEach((n, k) => { if (k % every) return; const h = n.pitch === null ? y : y - (n.pitch - sh.mid) * up; at.push(x0 + w * n.a, h, x0 + w * (sh.steps[Math.min(sh.steps.length, k + every) - 1].b), h); });
      lines.push([...at, x0 + w, y, field.end, y]); if (s.level < 0.5) dots.push([x0 + w / 2, y, 5]); else dots.push([map.x + (s.mapAt + 0.5) * map.w / P.length, map.y + MAP - 8, 3]);
    }
    const long = []; for (let i = 0; i < 120; i++) { const p = i / 119 * (P.length - 0.001), n = SHAPES[Math.floor(p)].steps.find((o) => p % 1 < o.b && o.pitch !== null) || { pitch: LOW }; long.push(map.x + i / 119 * map.w, map.y + MAP / 2 + 4 - (n.pitch - LOW) / (HIGH - LOW) * MAP / 2); }
    return { lines: [...lines, long], dots };
  };
})();
