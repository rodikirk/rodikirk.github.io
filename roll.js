// roll: a player with two hands, drawn as a piano roll made of strings. The left hand's notes are separate
// strings, stacked as chords. The right hand's tune is a row of heavier ones.
// What is still to come is drawn thin; the upright string plucks each note as it passes, and what has been
// played stays inked. (The tune is made from the name, but the letters are not shown: see roll-music.js.)
//
// Hands: the two beads on the upright string are the left and right hand. Drag one up or down to move where
// it plays, sideways to make it busier (right) or quieter (left). Drag across the notes to strum them.
// play / stop, like a tape machine; lead, harmony and palette change what the hands play. vary changes a few things and keeps the piece; new writes another. Colour: a strum or a new
// piece steps to the next one, as on the other pages.
//
// After Hands by Daniel Rigler (github.com/danielrigler/hands), a script for the norns. No code is taken from it.
// roll-music.js writes the notes and roll-sounds.js holds the sounds. This file is the clock, the sound, the drawing and the hands.
(() => {
  const M = RollMusic, Snd = RollSounds;
  const LOOK = 0.12;                     // seconds ahead that notes are handed to the engine
  const STOP = 0.75;                     // seconds the tape takes to stop
  const WIND = 0.6, REST_SPEED = 0.2;    // seconds it takes to get up to speed, and the speed it starts from
  const PITCH = [27, 98];                // bottom and top of the roll
  const HAND = { lo: "left hand", hi: "right hand" };
  RK_SOUND_OPTIONS.strips = 3;           // 0 the site's own voices, 1 left hand, 2 right hand

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);
  const page = () => performance.now() / 1000;
  const fresh = () => (Math.random() * 4294967296) >>> 0;

  let piece = M.create(fresh()), start = 0, take = 0, written = 0;   // the piece, where it starts, how many stretches are written
  let notes = [], chords = [], hands = M.settle(M.REST), dirty = false;
  let pos = calm ? 0 : -0.5, anchor = { pos: 0, at: 0, wind: false }, playing = false, cue = 0, slowing = 0, last = page(), clockOff = null, onAudio = false;
  let box = { top: 0, bottom: 0, left: 0, now: 0, reach: 60, step: 20, size: 30 };
  let engaged = false, played = false, strum = null, line = { u: new Float32Array(49), v: new Float32Array(49) };
  const drags = new Map(), shown = { lo: { at: hands.lo.at, busy: 0.5 }, hi: { at: hands.hi.at, busy: 0.5 } };
  const six = () => 60 / piece.bpm / 4;                              // seconds in a sixteenth
  let pair = Snd.HOME[piece.kind].slice(), chosen = false;           // [harmony, lead], and whether you picked them

  // ---------- sound ----------
  let wired = null, loaded = false;
  function sound() {
    const rk = Audio.rk; if (!rk) return null;
    if (wired !== rk) {
      wired = rk;
      Promise.all([...Snd.OWN.map((o) => rk.loadInstrument(o)), rk.loadPresets(Snd.PRESETS)]).then(() => { loaded = true; voices(); }, (e) => console.error(e));
      rk.master.delay({ sync: 0.75, feedback: 0.36, tone: 2300, pingpong: 0.5, level: 1 });
      rk.master.reverb({ size: 1.1, decay: 2.2, damp: 5000, level: 1 });
      rk.master.tape({ drive: 0.2, wow: 0.08, flutter: 0.04 });
      rk.master.tempo(piece.bpm);
    }
    return rk;
  }
  function voices() {
    const rk = sound(); if (!rk || !loaded) return;
    ["lo", "hi"].forEach((h, i) => { const s = Snd.sound(h, pair[i]); rk.strip(i + 1).use(s.id).gain(s.level).pan(h === "lo" ? -0.12 : 0.12); });
    rk.master.tempo(piece.bpm);
  }
  const sounding = () => loaded && Audio.running && clockOff !== null;
  const clock = () => (onAudio ? page() + clockOff : page());
  // Starting is a tape getting up to speed: for the first WIND seconds the music runs slow and low, and catches up.
  // ran: seconds of music after u seconds of tape. unran is the other way round.
  const CAUGHT = WIND * (1 + REST_SPEED) / 2, GAIN = (1 - REST_SPEED) / (2 * WIND);
  const ran = (u) => (!anchor.wind || u < 0 ? u : u < WIND ? REST_SPEED * u + GAIN * u * u : u - WIND + CAUGHT);
  const unran = (s) => (!anchor.wind || s < 0 ? s : s < CAUGHT ? (Math.sqrt(REST_SPEED * REST_SPEED + 4 * GAIN * s) - REST_SPEED) / (2 * GAIN) : s + WIND - CAUGHT);
  const flat = (u) => (anchor.wind && u < WIND ? 12 * Math.log2(REST_SPEED + (1 - REST_SPEED) * Math.max(0, u) / WIND) : 0);   // semitones under pitch
  const timeOf = (t) => anchor.at + unran((t - anchor.pos) * six());
  function drop() { anchor = { pos, at: clock(), wind: false }; }
  // Hand one note to the engine. While the tape is getting up to speed the note starts flat and is pulled up to pitch.
  function sing(rk, n, when, length) {
    const id = rk.nextId(), u = when - anchor.at, bend = playing && onAudio ? flat(u) : 0;
    rk.note({ id, strip: n.part === "lo" ? 1 : 2, pitch: n.p + bend, velocity: n.v, duration: length, when });
    if (bend) for (let k = u; k < WIND; k += 0.04) rk.noteSet(id, "pitch", n.p + flat(k + 0.04), 0.05, anchor.at + k);
  }
  // Play again what is under the string now: when the tape starts in the middle of a note, or a hand changes sound.
  function again(parts, when) {
    const rk = sound(); if (!rk || !sounding()) return;
    for (const n of notes) if (parts.includes(n.part) && n.t < pos && n.t + n.d > pos + 1) sing(rk, n, when, (n.t + n.d - pos) * six());
  }

  // ---------- the piece ----------
  function put(n) {
    const out = M.write(piece, n, hands);
    for (const x of out.notes) notes.push({ ...x, id: take + ":" + x.id, take, t: x.t + start, y: null, amp: 0, struck: 0, flash: 0, sent: false, hit: false });
    for (const c of out.chords) chords.push({ ...c, t: c.t + start });
  }
  function ahead() { const far = pos + (width - box.left) / box.step + 8; while (start + written * M.SPAN < far) put(written++); }
  // Throw away what has not been played yet and write it again: the hands have moved, or the piece has changed.
  const edge = () => pos + (playing ? LOOK / six() + 0.01 : 0);
  function rewrite() {
    const cut = edge(), old = new Map(notes.map((n) => [n.id, n]));
    const keep = notes.filter((n) => n.t < cut || n.sent), kept = new Set(keep.map((n) => n.id));
    const from = Math.max(0, Math.floor((cut - start) / M.SPAN)), firstT = start + from * M.SPAN, to = Math.max(written, from + 1);
    chords = chords.filter((c) => c.t < Math.max(cut, firstT)); const known = chords.length ? chords[chords.length - 1].t : -Infinity;
    notes = []; for (let n = from; n < to; n++) put(n); written = to;
    chords = chords.filter((c, i, a) => i === 0 || c.t > a[i - 1].t || c.t > known);
    notes = keep.concat(notes.filter((n) => n.t >= cut && !kept.has(n.id)));
    for (const n of notes) { const o = old.get(n.id); if (o && o !== n) { n.y = o.y; n.amp = o.amp; n.struck = o.struck; n.flash = o.flash; } }
  }
  function begin(next) {
    const cut = edge(); piece = next; take++;
    notes = notes.filter((n) => n.t < cut || n.sent); chords = chords.filter((c) => c.t < cut);
    start = playing ? Math.ceil((cut + 1) / 4) * 4 : Math.ceil(pos + (calm ? 0 : 2)); written = 0;
    for (const n of notes) if (n.t + n.d > start) n.d = Math.max(0.5, start - n.t);
    if (playing) { drop(); const rk = sound(); if (rk && sounding()) for (const s of [1, 2]) rk.allNotesOff(s, timeOf(start)); }
    voices(); ahead(); readout(true);
  }
  const say = (text) => { $("roll-say").textContent = text; };
  const about = () => `${M.keyName(piece)}, ${piece.bpm} beats a minute`;
  function vary() { piece = M.vary(piece, fresh()); rewrite(); wave(); say("Varied."); }
  function renew() { begin(M.create(fresh(), { kind: piece.kind })); nextTheme(); wave(); say(`New piece: ${about()}.`); }
  function setKind(kind) {
    if (kind === piece.kind) return;
    if (!chosen) pair = Snd.HOME[kind].slice(); else if (!Snd.fits(kind, pair[0])) pair = [Snd.next("lo", pair, kind), pair[1]];   // a slow chord needs a sound that lasts
    labels(); begin(M.create(fresh(), { kind, like: piece })); doors(); wave(); say(`${kind}: ${about()}.`);
  }
  // Change what one hand plays, or both. It is heard at once: held notes are taken over by the new sound.
  function setPair(next) {
    const parts = ["lo", "hi"].filter((h, i) => next[i] !== pair[i]); pair = next.slice(); chosen = true; labels(); voices();
    const rk = sound(); say(`Lead ${pair[1]}, harmony ${pair[0]}.`);
    if (!rk || !sounding() || !parts.length) return;
    const when = rk.now() + 0.03;
    if (playing) { for (const h of parts) rk.allNotesOff(h === "lo" ? 1 : 2, rk.now()); again(parts, when); return; }
    // Stopped: let the hand play its next notes, so the new sound is heard.
    parts.forEach((h) => { const from = notes.find((n) => n.part === h && n.t >= pos - 0.01 && (h === "lo" || n.line !== null)); if (from) for (const n of notes) if (n.part === h && (n === from || (h === "lo" && Math.abs(n.t - from.t) < 4))) { strike(n, 5); sing(rk, n, when + (h === "hi" && parts.length > 1 ? 0.25 : 0), 0.6); } });
  }
  function labels() { $("roll-lead").querySelector("b").textContent = pair[1]; $("roll-harmony").querySelector("b").textContent = pair[0]; }

  // ---------- play and stop ----------
  function play() {
    engaged = true; if (playing || cue) return;
    Audio.unlock(); const rk = sound(); clearTimeout(stopping); stopping = 0; rearm();
    slowing = 0; cue = page() + 2.5; button();                       // wait for sound to be ready; without it, play in silence
  }
  let stopping = 0, held = false, ready = 0;   // held: the deck is stopped. ready: when it can be heard again
  // Start the motor again. The deck gives out a moment of the old music as it does, so that moment is silent.
  function rearm() {
    const rk = Audio.rk; if (!rk || !held) return; held = false;
    const t = rk.now(); rk.allNotesOff(1); rk.allNotesOff(2);
    rk.master.gain(0, t); rk.deck("master").start(0.02, t + 0.03); rk.master.gain(Audio.muted ? 0 : 0.8, t + 0.13); ready = t + 0.14;   // 0.8 is the site's level, set in rkWidgetAudio
    setTimeout(() => { if (Audio.muted) rk.master.gain(0); }, 200);                                                  // in case the sound was turned off meanwhile
  }
  function halt() {
    if (!playing && !cue) return;
    const rk = sound(), was = playing; playing = false; cue = 0; button(); if (!was) return;
    slowing = 1;
    // The tape stops, with everything on it. Once it is still, let the notes go and start the motor again, so a strum is heard.
    if (rk && Audio.running) { rk.deck("master").stop(STOP); held = true; stopping = setTimeout(() => { rk.allNotesOff(1); rk.allNotesOff(2); stopping = setTimeout(rearm, 700); }, STOP * 1000 + 60); }
  }
  const toggle = () => (playing || cue ? halt() : play());
  function button() { const on = playing || !!cue, b = $("roll-play"); b.querySelector("rk-symbol").setAttribute("name", on ? "stop" : "play"); b.querySelector("span").textContent = on ? "stop" : "play"; }

  // ---------- page ----------
  function doors() {
    const group = $("roll-kinds");
    if (!group.children.length) for (const k of M.KINDS) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = k; b.dataset.kind = k; b.setAttribute("role", "radio");
      b.addEventListener("click", () => setKind(k)); group.appendChild(b);
    }
    for (const b of group.children) { const on = b.dataset.kind === piece.kind; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }
  }
  const PC = ["c", "c#", "d", "eb", "e", "f", "f#", "g", "ab", "a", "bb", "b"];
  const pitchName = (p) => PC[p % 12] + (Math.floor(p / 12) - 1);
  let lastText = "";
  function readout(force) {
    const at = [...drags.values()].map((d) => d.hand)[0] || (document.activeElement && document.activeElement.matches(".roll-hand:focus-visible") ? document.activeElement.id.slice(5) : null);
    let ch = null; for (const c of chords) if (c.t <= Math.max(pos, start) + 0.01) ch = c;
    const text = at ? `${HAND[at]} · ${pitchName(hands[at].at)} · busy ${Math.round(hands[at].busy * 100)}%` : `${piece.bpm} bpm${ch ? " · " + ch.name : ""}`;
    if (text !== lastText || force) { $("roll-now").textContent = lastText = text; $("roll-key").textContent = M.keyName(piece); }
  }
  function sliders() {
    for (const h of ["lo", "hi"]) {
      const el = $("hand-" + h), [a, b] = M.RANGE[h];
      el.setAttribute("aria-valuemin", a); el.setAttribute("aria-valuemax", b); el.setAttribute("aria-valuenow", hands[h].at);
      el.setAttribute("aria-valuetext", `around ${pitchName(hands[h].at)}, busy ${Math.round(hands[h].busy * 100)} percent`);
    }
  }
  function move(hand, at, busy) {
    const next = M.settle({ ...hands, [hand]: { at, busy } }, hand);
    if (["lo", "hi"].every((h) => next[h].at === hands[h].at && Math.abs(next[h].busy - hands[h].busy) < 0.005)) return;
    hands = next; dirty = true; sliders();
  }

  function layout() {
    const top = document.querySelector(".roll-top").getBoundingClientRect(), foot = document.querySelector(".roll-foot").getBoundingClientRect();
    const wide = width > 720, left = wide ? 22 : 0, tall = foot.top - top.bottom;
    box.top = top.bottom + 12; box.bottom = foot.top - (tall < 260 ? 10 : 22); box.left = left;
    box.step = constrain(width / 62, 10, 22); box.now = left + (width - left) * 0.3; box.reach = min(72, width * 0.14);
    const span = max(16, Math.floor((width - left - 32) / box.step / 16) * 16); box.page = span;
  }
  // Where a moment and a pitch are on the screen. With reduced motion the paper stays still and the string crosses it, a page at a time.
  const origin = () => Math.floor(pos / box.page) * box.page;
  const nowX = () => (calm ? box.left + 16 + (pos - origin()) * box.step : box.now);
  const X = (t) => (calm ? box.left + 16 + (t - origin()) * box.step : box.now + (t - pos) * box.step);
  const Y = (p) => { const a = box.bottom - 12, b = box.top + 14; return a + (b - a) * (p - PITCH[0]) / (PITCH[1] - PITCH[0]); };
  const pitchAt = (y) => { const a = box.bottom - 12, b = box.top + 14; return PITCH[0] + (y - a) / (b - a) * (PITCH[1] - PITCH[0]); };
  // The upright string, pulled aside by the hands and shaken by the notes.
  function lineX(y) {
    let x = nowX(); for (const h of ["lo", "hi"]) x += (shown[h].busy - 0.5) * 2 * box.reach * Math.exp(-(((y - Y(shown[h].at)) / 44) ** 2));
    const f = constrain((y - box.top) / (box.bottom - box.top), 0, 1) * 48, j = min(47, Math.floor(f)), k = f - j;
    return x + line.u[j] * (1 - k) + line.u[j + 1] * k;
  }
  function shake(y, amp) { if (calm) return; const c = (y - box.top) / (box.bottom - box.top) * 48; for (let j = 1; j < 48; j++) line.v[j] += amp * Math.exp(-(((j - c) / 1.8) ** 2)); }

  function strike(n, amp) { n.amp = calm ? 0 : amp; n.struck = page(); n.flash = 1; }
  // The hint is the tune itself: its notes are plucked in turn, in silence.
  function wave() { const x = notes.filter((n) => n.line !== null && X(n.t) > 0 && X(n.t) < width && n.t >= pos).slice(0, 8); x.forEach((n, i) => setTimeout(() => strike(n, 4), i * 70)); }

  // ---------- frame ----------
  function tick() {
    const t = page(), dt = t - last; last = t;
    if (Audio.ctx && Audio.running) { const d = Audio.ctx.currentTime - t; clockOff = clockOff === null || Math.abs(d - clockOff) > 0.05 ? d : clockOff + (d - clockOff) * 0.02; }
    if (Audio.rk) sound();
    if (cue && (sounding() || t > cue)) { cue = 0; onAudio = sounding(); playing = true; anchor = { pos, at: Math.max(clock() + 0.06, sounding() ? ready : 0), wind: true }; again(["lo", "hi"], anchor.at); }
    if (playing) {
      if (onAudio !== sounding() || dt > 0.25) { onAudio = sounding(); drop(); }
      pos = Math.max(pos, anchor.pos + ran(clock() - anchor.at) / six());
    } else if (slowing > 0) { slowing = Math.max(0, slowing - Math.min(dt, 0.1) / STOP); pos += slowing * Math.min(dt, 0.1) / six(); }
    if (dirty) { dirty = false; rewrite(); }
    ahead();
    const rk = playing && onAudio ? sound() : null, soon = pos + LOOK / six();
    for (const n of notes) {
      if (playing && !n.sent && n.t < soon) {
        n.sent = true; const when = timeOf(n.t) + n.off;
        if (rk && when > Audio.ctx.currentTime - 0.03) sing(rk, n, Math.max(when, Audio.ctx.currentTime), timeOf(n.t + n.d) - timeOf(n.t));
      }
      if (!n.hit && n.t <= pos) { n.hit = true; if (playing || slowing) { strike(n, 3 + n.v * 5); shake(Y(n.p), (n.part === "lo" ? 1.6 : 1.1) * n.v); } }
    }
    const gone = pos - (calm ? box.page : (box.now + 80) / box.step);
    if (notes.length && notes[0].t + 40 < gone) { notes = notes.filter((n) => n.t + n.d > gone); while (chords.length > 1 && chords[1].t < gone) chords.shift(); }
    for (let s = 0; s < 2; s++) { for (let j = 1; j < 48; j++) line.v[j] += 0.4 * (line.u[j - 1] + line.u[j + 1] - 2 * line.u[j]); for (let j = 1; j < 48; j++) { line.v[j] *= 0.97; line.u[j] += line.v[j] * 0.5; } }
    for (const h of ["lo", "hi"]) { const k = calm ? 1 : 0.35; shown[h].at += (hands[h].at - shown[h].at) * k; shown[h].busy += (hands[h].busy - shown[h].busy) * k; }
  }

  const isLive = (n) => n.hit && pos < n.t + n.d && (playing || slowing > 0);
  const settleY = (n) => { const to = Y(n.p); n.y = n.y === null || calm ? to : n.y + (to - n.y) * 0.3; };
  // A string from x0 to x1, shaking if it was struck a moment ago.
  function stringPath(n, x0, x1) {
    const g = drawingContext, age = page() - n.struck, amp = n.amp * Math.exp(-age * 4.5);
    g.moveTo(x0, n.y); if (amp < 0.15) { g.lineTo(x1, n.y); return; }
    const w = Math.cos(age * 58) * min(amp, (x1 - x0) * 0.16, max(0, x1 - x0 - 14) * 0.12);   // a short, heavy string barely bends
    for (let i = 1; i <= 16; i++) { const s = i / 16; g.lineTo(x0 + (x1 - x0) * s, n.y + w * Math.sin(s * PI) + w * 0.3 * Math.sin(s * PI * 3)); }
  }
  // A string for every note. The tune's are the heavy ones; the left hand's, and the echoes in loops, are fine.
  function drawNote(n, c) {
    settleY(n); const x0 = X(n.t), x1 = max(X(n.t + n.d) - 2, x0 + 5); if (x1 < -20 || x0 > width + 20) return;
    const g = drawingContext, live = isLive(n), tune = n.line !== null; n.flash *= 0.93;
    g.strokeStyle = live ? c.spot : n.hit || tune ? c.fg : c.dim;
    g.lineWidth = tune ? (live ? 9 : n.hit ? 7 : 4) + n.flash * 2 : live ? 3 : n.hit ? 2 : 1.25;
    g.beginPath(); stringPath(n, x0, x1); g.stroke();
  }

  window.setup = () => {
    const c = createCanvas(windowWidth, windowHeight); c.elt.setAttribute("aria-hidden", "true");
    chrome("roll", { hint: null }); doors(); labels(); sliders(); readout(true); layout(); ahead();
    if (document.fonts) document.fonts.ready.then(layout);
    setTimeout(() => !engaged && wave(), 900); setTimeout(() => !engaged && wave(), 9000);
  };
  window.windowResized = () => { resizeCanvas(windowWidth, windowHeight); layout(); };

  window.draw = () => {
    tick(); readout();
    const c = theme(), g = drawingContext; background(c.bg);
    g.lineCap = "butt"; g.lineJoin = "round";
    // the ruler: a mark on every beat, a taller one on the bar
    g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(box.left, box.bottom); g.lineTo(width, box.bottom);
    const first = pos - (calm ? pos - origin() : (box.now - box.left) / box.step);
    for (let b = Math.ceil((first - start) / 4) * 4 + start; X(b) < width; b += 4) { const x = Math.round(X(b)) + 0.5; if (x < box.left) continue; g.moveTo(x, box.bottom); g.lineTo(x, box.bottom - ((((b - start) % 16) + 16) % 16 === 0 ? 10 : 4)); }
    g.stroke();
    g.save(); g.beginPath(); g.rect(box.left, 0, width, height); g.clip();   // keep the paper clear of the spine
    for (const n of notes) if (n.line === null) drawNote(n, c);
    for (const n of notes) if (n.line !== null) drawNote(n, c);
    g.restore();
    // the upright string and the two hands on it
    g.strokeStyle = c.fg; g.lineWidth = 1.5; g.beginPath(); for (let y = box.top; y <= box.bottom; y += 3) g.lineTo(lineX(y), y); g.lineTo(lineX(box.bottom), box.bottom); g.stroke();
    for (const h of ["lo", "hi"]) {
      const y = Y(shown[h].at), x = lineX(y), held = [...drags.values()].some((d) => d.hand === h), r = held ? 12 : 9;
      g.beginPath(); g.arc(x, y, r + 3, 0, TWO_PI); g.fillStyle = c.bg; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TWO_PI); g.fillStyle = c.fg; g.fill();
      $("hand-" + h).style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  };

  // ---------- input ----------
  const onUI = (e) => e.target.closest && e.target.closest("a, button, .set, .rk-doors");
  function handAt(x, y) { let best = null, bd = 30; for (const h of ["lo", "hi"]) { const hy = Y(shown[h].at), d = Math.hypot(x - lineX(hy), y - hy); if (d < bd) { bd = d; best = h; } } return best; }
  function strumNote(n, vel) {
    const rk = sound(); strike(n, 7); played = true;
    if (rk) rk.note({ strip: n.part === "lo" ? 1 : 2, pitch: n.p, velocity: vel, duration: Math.max(0.25, Math.min(1.2, n.d * six())) });
  }
  const spans = (n, x) => x > X(n.t) - 8 && x < Math.max(X(n.t + n.d), X(n.t) + 24);
  window.addEventListener("pointerdown", (e) => {
    if (onUI(e) || e.button > 0) return;
    const x = e.clientX, y = e.clientY, hand = handAt(x, y), first = !engaged; engaged = true;
    if (hand && ![...drags.values()].some((d) => d.hand === hand)) { const hy = Y(shown[hand].at); drags.set(e.pointerId, { hand, dx: nowX() + (shown[hand].busy - 0.5) * 2 * box.reach - x, dy: hy - y }); }
    else if (!strum) {
      strum = { id: e.pointerId, x, y };
      let best = null, bd = 18; for (const n of notes) if (spans(n, x) && n.y !== null) { const d = Math.abs(y - n.y); if (d < bd) { bd = d; best = n; } }
      if (best) strumNote(best, 0.6);
    }
    if (first) play();                                               // the first touch anywhere starts it
  });
  window.addEventListener("pointermove", (e) => {
    const d = drags.get(e.pointerId), x = e.clientX, y = e.clientY;
    if (d) move(d.hand, pitchAt(y + d.dy), 0.5 + (x + d.dx - nowX()) / (2 * box.reach));
    else if (strum && strum.id === e.pointerId) {
      const speed = Math.hypot(x - strum.x, y - strum.y);
      for (const n of notes) if (n.y !== null && (strum.y - n.y) * (y - n.y) < 0 && spans(n, x)) strumNote(n, constrain(0.35 + speed / 90, 0.35, 0.8));
      strum.x = x; strum.y = y;
    }
  });
  function release(e) {
    if (drags.delete(e.pointerId)) return;
    if (!strum || strum.id !== e.pointerId) return;
    strum = null; if (played) nextTheme(); played = false;
  }
  window.addEventListener("pointerup", release); window.addEventListener("pointercancel", release);

  document.addEventListener("DOMContentLoaded", () => {
    $("roll-play").addEventListener("click", toggle);
    $("roll-vary").addEventListener("click", vary);
    $("roll-new").addEventListener("click", renew);
    $("roll-lead").addEventListener("click", () => setPair([pair[0], Snd.next("hi", pair, piece.kind)]));
    $("roll-harmony").addEventListener("click", () => setPair([Snd.next("lo", pair, piece.kind), pair[1]]));
    $("roll-palette").addEventListener("click", () => setPair(Snd.pair(pair, piece.kind)));
    $("roll-kinds").addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
      e.preventDefault(); const i = (M.KINDS.indexOf(piece.kind) + step + 3) % 3; setKind(M.KINDS[i]); $("roll-kinds").children[i].focus();
    });
    for (const h of ["lo", "hi"]) $("hand-" + h).addEventListener("keydown", (e) => {
      const { at, busy } = hands[h], [a, b] = M.RANGE[h];
      const to = { ArrowUp: [at + 1, busy], ArrowDown: [at - 1, busy], PageUp: [at + 7, busy], PageDown: [at - 7, busy], Home: [a, busy], End: [b, busy], ArrowRight: [at, busy + 0.1], ArrowLeft: [at, busy - 0.1] }[e.key];
      if (to) { e.preventDefault(); move(h, ...to); }
    });
    window.addEventListener("keydown", (e) => {
      if (e.key !== " " || e.repeat || (e.target.closest && e.target.closest("button, a, input"))) return;
      e.preventDefault(); toggle();
    });
  });
})();
