// rk-sound 0.1.0. Built from web/src by web/build.mjs; edit the sources, not this file.
(function () {
const RK_BASE = ((document.currentScript && document.currentScript.src) || location.href).replace(/[^/]*$/, "");
const RK_VERSION = "0.1.0";
// rk-core: the binding to the WebAssembly engine. The build puts this text in front of the audio
// worklet and the page module, so it uses no import or export of its own. It runs in three places: the
// audio worklet (live sound), the page (offline rendering) and Node (tests).

const RK_MASTER = -1;
const RK_INSERT_SLOTS = 4;   // effects in a row on each strip and on the master
const RK_PARAM = {"stripGain":0,"stripPan":1,"stripMute":2,"stripFilterMode":3,"stripFilterCutoff":4,"stripFilterRes":5,"stripTranspose":6,"stripSendReverb":7,"stripSendRoom":8,"stripSendDelay":9,"stripAuxTarget":10,"stripChorus":11,"stripDrive":12,"stripGritRate":13,"stripGritBits":14,"stripSpeakerLift":15,"masterGain":100,"masterProfile":101,"masterTempo":102,"tapeDrive":103,"tapeWow":104,"tapeFlutter":105,"compThreshold":106,"compRatio":107,"compAttack":108,"compRelease":109,"compMakeup":110,"compMix":111,"limitCeiling":112,"delayTime":113,"delaySync":114,"delayFeedback":115,"delayTone":116,"delayPingpong":117,"delayLevel":118,"reverbSize":119,"reverbDecay":120,"reverbDamp":121,"reverbPredelay":122,"reverbLowcut":123,"reverbLevel":124,"roomSize":125,"roomDecay":126,"roomDamp":127,"roomPredelay":128,"roomLowcut":129,"roomLevel":130,"extSendTarget":131};       // parameter name -> number, generated from rk_sound.h by the build
const RK_DECK = { stop: 0, start: 1, spinback: 2, scratch: 3, recordLevel: 4 };
const RK_NOTE_SET = { pitch: 0, gain: 1 };

function rkUtf8(str) {
  // TextEncoder does not exist inside an audio worklet, so encode by hand.
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) c = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

class RKCore {
  // wasm: a WebAssembly.Module, or the file's bytes (ArrayBuffer or typed array).
  constructor(wasm, sampleRate, config) {
    const cfg = config || {};
    const module = wasm instanceof WebAssembly.Module ? wasm : new WebAssembly.Module(wasm);
    const self = this;
    const imports = {
      env: { emscripten_notify_memory_growth() {} },
      wasi_snapshot_preview1: {
        // The engine never prints, but the C library links these. Pretend every write succeeded.
        fd_write(fd, iov, iovcnt, pnum) {
          const m = new DataView(self.x.memory.buffer);
          let n = 0;
          for (let i = 0; i < iovcnt; i++) n += m.getUint32(iov + i * 8 + 4, true);
          m.setUint32(pnum, n, true);
          return 0;
        },
        fd_close() { return 0; },
        fd_seek() { return 0; },
      },
    };
    this.x = new WebAssembly.Instance(module, imports).exports;
    this.x._initialize();
    this.sampleRate = sampleRate;
    let stripDecks = 0;
    for (const i of cfg.stripDecks || []) stripDecks |= 1 << i;
    this.engine = this.x.rkw_create(sampleRate, cfg.strips | 0, (cfg.seed >>> 0) || 0, +cfg.deckSeconds || 0, stripDecks >>> 0);
    if (!this.engine) throw new Error("rk-sound: could not create the engine at " + sampleRate + " Hz");
    this.strips = cfg.strips > 0 ? Math.min(8, cfg.strips | 0) : 5;
    this.latency = this.x.rk_latency(this.engine);
    this.capacity = 0;
    this._buf = 0;
    this._heap = null;
    this._ids = new Map();   // instrument id -> slot
    this.problems = [];      // messages for the page: see _problem
    this._fx = null;         // effect type name -> { index, params: name -> number }
    this._vt = null;         // added voice type name -> control name -> number
    this._types = new Map(); // instrument id -> its type
    this.needsCollect = false;
    this._reserve(1024);
  }

  // Six float buffers (out L/R, in L/R, send L/R) of `frames` each, in the engine's memory.
  _reserve(frames) {
    if (frames <= this.capacity) return;
    if (this._buf) this.x.free(this._buf);
    this.capacity = frames;
    this._buf = this.x.malloc(frames * 4 * 6);
    this._heap = null;
  }
  _views() {
    // The engine's memory can move when it grows (loading a sample), so check before every use.
    if (!this._heap || this._heap !== this.x.memory.buffer) {
      this._heap = this.x.memory.buffer;
      const n = this.capacity, b = this._buf;
      this.outL = new Float32Array(this._heap, b, n);
      this.outR = new Float32Array(this._heap, b + n * 4, n);
      this.inL = new Float32Array(this._heap, b + n * 8, n);
      this.inR = new Float32Array(this._heap, b + n * 12, n);
      this.sendL = new Float32Array(this._heap, b + n * 16, n);
      this.sendR = new Float32Array(this._heap, b + n * 20, n);
    }
  }
  _str(s) {
    const bytes = rkUtf8(String(s));
    const p = this.x.malloc(bytes.length + 1);
    const m = new Uint8Array(this.x.memory.buffer, p, bytes.length + 1);
    for (let i = 0; i < bytes.length; i++) m[i] = bytes[i];
    m[bytes.length] = 0;
    return p;
  }
  _cstr(p) {
    // UTF-8, decoded by hand: TextDecoder does not exist inside an audio worklet.
    const m = new Uint8Array(this.x.memory.buffer);
    let s = "";
    for (let i = p; m[i];) {
      const b = m[i++];
      let c = b, more = 0;
      if (b >= 0xf0) { c = b & 7; more = 3; } else if (b >= 0xe0) { c = b & 15; more = 2; } else if (b >= 0xc0) { c = b & 31; more = 1; }
      while (more-- > 0 && (m[i] & 0xc0) === 0x80) c = (c << 6) | (m[i++] & 63);
      s += String.fromCodePoint(c);
    }
    return s;
  }
  // Something the page asked for could not be done (a misspelt name, a value that is not a number). The
  // sound carries on; the page is told, so a mistake is not silent.
  _problem(text) { if (this.problems.length < 32) this.problems.push("rk-sound: " + text); }
  lastError() { return this._cstr(this.x.rk_last_error(this.engine)); }
  version() { return this._cstr(this.x.rk_version()); }

  // ---- content ----
  // channels: one or two Float32Arrays.
  addSample(name, channels, rate) {
    const nch = Math.min(2, channels.length), frames = channels[0].length;
    const p = this.x.malloc(Math.max(1, frames * nch) * 4), ns = this._str(name);
    const m = new Float32Array(this.x.memory.buffer, p, frames * nch);
    for (let c = 0; c < nch; c++) { const src = channels[c]; for (let i = 0; i < frames; i++) m[i * nch + c] = src[i]; }
    const idx = this.x.rkw_sample_add(this.engine, ns, p, nch, frames, rate);
    this.x.free(p); this.x.free(ns);
    if (idx < 0) throw new Error("rk-sound: " + this.lastError());
    return idx;
  }
  addWav(name, bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const p = this.x.malloc(Math.max(1, u8.length)), ns = this._str(name);
    new Uint8Array(this.x.memory.buffer, p, u8.length).set(u8);
    const idx = this.x.rk_sample_add_wav(this.engine, ns, p, u8.length);
    this.x.free(p); this.x.free(ns);
    if (idx < 0) throw new Error("rk-sound: " + name + ": " + this.lastError());
    return idx;
  }
  findSample(name) { const ns = this._str(name); const i = this.x.rk_sample_find(this.engine, ns); this.x.free(ns); return i; }
  // json: an rk-sound-1 instrument, as an object or a string. Returns its slot.
  loadInstrument(json) {
    const text = typeof json === "string" ? json : JSON.stringify(json);
    const p = this._str(text);
    const slot = this.x.rk_instrument_load(this.engine, p);
    this.x.free(p);
    if (slot < 0) throw new Error("rk-sound: " + this.lastError());
    const obj = typeof json === "string" ? JSON.parse(json) : json;
    this._ids.set(obj.id, slot);
    this._types.set(obj.id, obj.type || "synth");
    return slot;
  }
  // An instrument given as a slot number or an id. -1 means "the strip's own".
  slot(inst) {
    if (typeof inst === "number") return inst;
    if (inst == null) return -1;
    const s = this._ids.get(inst);
    return s === undefined ? -2 : s;
  }
  useInstrument(strip, inst, time) { return this.x.rkw_strip_use_instrument(this.engine, strip, this.slot(inst), time || 0) === 1; }
  collect() { this.x.rk_collect(this.engine); }

  // ---- commands; times are sample counts on the engine's clock, 0 = now ----
  note(strip, inst, pitch, velocity, start, length, id, pan, send, tune, decay, bright) {
    const slot = this.slot(inst);
    if (slot === -2) return false;
    this.x.rkw_note(this.engine, strip | 0, slot, pitch, velocity, start || 0, length == null ? -1 : length, id >>> 0,
      pan || 0, send == null ? -1 : send, tune || 0, decay || 0, bright == null ? -1 : bright);
    return true;
  }
  noteOff(id, time) { this.x.rkw_note_off(this.engine, id >>> 0, time || 0); }
  noteSet(id, what, value, glide, time) { this.x.rkw_note_set(this.engine, id >>> 0, what, value, glide || 0, time || 0); }
  allNotesOff(strip, time) { this.x.rkw_all_notes_off(this.engine, strip == null ? -1 : strip, time || 0); }
  setParam(target, param, value, time) {
    if (!Number.isFinite(value)) { this._problem("a parameter was given a value that is not a number, and left as it was"); return; }
    this.x.rkw_set_param(this.engine, target, param, value, time || 0);
  }
  deck(bus, op, value, time) { this.x.rkw_deck(this.engine, bus, op, value || 0, time || 0); }
  deckLoad(bus, sampleIndex, time) { return this.x.rkw_deck_load(this.engine, bus, sampleIndex, time || 0) === 1; }

  // ---- what is there: every parameter, voice type and effect type, with ranges and descriptions ----
  describeText() { return this._cstr(this.x.rk_describe(this.engine)); }
  describe() { return JSON.parse(this.describeText()); }
  _effect(name) {
    if (!this._fx) {
      this._fx = new Map();
      for (const fx of this.describe().effects) {
        const params = new Map();
        fx.params.forEach((q, i) => params.set(q.name, i));
        this._fx.set(fx.name, { index: fx.index, params });
      }
    }
    return this._fx.get(name);
  }
  // Sets one control (by name) of an instrument that uses an added voice type, for the notes sounding
  // and the ones to come. False if the instrument or the control is not known.
  instrumentSet(id, control, value, time) {
    if (!this._vt) {
      this._vt = new Map();
      for (const v of this.describe().voices) {
        const params = new Map();
        v.params.forEach((q, i) => params.set(q.name, i));
        this._vt.set(v.name, params);
      }
    }
    const slot = this._ids.get(id), params = this._vt.get(this._types.get(id));
    const i = params ? params.get(control) : undefined;
    if (slot === undefined) { this._problem('no instrument called "' + id + '" is loaded'); return false; }
    if (i === undefined) { this._problem('instrument "' + id + '" has no control called "' + control + '"' + (params ? "" : " (only added voice types can be set while playing)")); return false; }
    if (!Number.isFinite(value)) { this._problem('"' + control + '" was given a value that is not a number'); return false; }
    this.x.rkw_instrument_set(this.engine, slot, i, value, time || 0);
    return true;
  }
  // Puts an effect type (by name) in one of a bus's slots; null takes it out. bus: a strip number or
  // RK_MASTER. slot: 0 to 3; they run in order.
  insert(bus, slot, name, time) {
    const fx = name == null ? { index: -1 } : this._effect(name);
    if (!fx) { this._problem('no effect called "' + name + '"'); return false; }
    this.needsCollect = true;
    if (this.x.rkw_bus_insert(this.engine, bus, slot | 0, fx.index, time || 0) === 1) return true;
    this._problem(this.lastError());
    return false;
  }
  // Sets one control of the effect in a bus's slot, by the effect's name and the control's name. If a
  // different effect is in the slot by then, nothing happens.
  insertSet(bus, slot, name, param, value, time) {
    const fx = this._effect(name), i = fx ? fx.params.get(param) : undefined;
    if (i === undefined) { this._problem('the effect "' + name + '" has no control called "' + param + '"'); return false; }
    if (!Number.isFinite(value)) { this._problem('"' + param + '" was given a value that is not a number'); return false; }
    this.x.rkw_insert_set(this.engine, bus, slot | 0, fx.index, i, value, time || 0);
    return true;
  }

  // ---- audio ----
  // Renders into this.outL and this.outR (valid until the next call into the engine).
  render(frames) {
    this._reserve(frames);
    this.x.rk_render(this.engine, this._buf, this._buf + this.capacity * 4, frames);
    this._views();
  }
  // The same, mixing in outside audio: fill inL/inR (joins the master bus) and sendL/sendR (feeds the
  // send effect chosen by the ext.sendTarget parameter) first. Get the views with inputs(frames).
  inputs(frames) { this._reserve(frames); this._views(); return this; }
  renderEx(frames, hasIn, hasSend) {
    const b = this._buf, n = this.capacity * 4;
    this.x.rk_render_ex(this.engine, hasIn ? b + n * 2 : 0, hasIn ? b + n * 3 : 0, hasSend ? b + n * 4 : 0, hasSend ? b + n * 5 : 0, b, b + n, frames);
    this._views();
  }
  time() { return this.x.rkw_time(this.engine); }
  voices() { return this.x.rk_active_voices(this.engine); }
  peak(target) { return this.x.rk_peak(this.engine, target); }
  gainReduction() { return this.x.rk_gain_reduction(this.engine); }
  dropped() { return this.x.rk_dropped(this.engine); }
  destroy() { if (this.engine) { this.x.rk_engine_destroy(this.engine); this.engine = 0; } }
}

// Applies one command message to the engine. `at` turns the message's time (seconds) into a sample time.
// The same messages drive the live worklet and offline rendering.
function rkDispatch(c, m, at) {
  switch (m[0]) {
    case "n": c.note(m[1], m[2], m[3], m[4], at(m[5]), m[6] == null || m[6] < 0 ? -1 : Math.max(1, Math.round(m[6] * c.sampleRate)), m[7], m[8], m[9], m[10], m[11], m[12]); return true;
    case "o": c.noteOff(m[1], at(m[2])); return true;
    case "s": c.noteSet(m[1], m[2], m[3], m[4], at(m[5])); return true;
    case "a": c.allNotesOff(m[1], at(m[2])); return true;
    case "p": c.setParam(m[1], m[2], m[3], at(m[4])); return true;
    case "d": c.deck(m[1], m[2], m[3], at(m[4])); return true;
    case "use": c.useInstrument(m[1], m[2], at(m[3])); return true;
    case "deckLoad": c.deckLoad(m[1], m[2] == null ? -1 : c.findSample(m[2]), at(m[3])); return true;
    case "fx": c.insert(m[1], m[2], m[3], at(m[4])); return true;
    case "fxp": c.insertSet(m[1], m[2], m[3], m[4], m[5], at(m[6])); return true;
    case "ip": c.instrumentSet(m[1], m[2], m[3], at(m[4])); return true;
  }
  return false;
}

// Converts a Champion Sound / music games "rk-synth-1" instrument into an rk-sound-1 instrument.
//
// The old voice had straight-line envelopes, a filter sweep measured in Hz and no key tracking. The new
// one has exponential envelopes and a sweep in octaves, so this is a close starting point, not a copy:
// tune the result by ear in the patch lab.
//   - shape -> the matching oscillator at full level
//   - fmRatio, fmAmt, uni, det, cut: unchanged
//   - res: the old filter's damping was max(0.05, 1 - res); the new res gives the same damping
//   - fenv: the old sweep added fenv x 4000 Hz at the start; the new one is that distance in octaves
//   - a: unchanged. d x 3 and r x 2.5: a fall that eases out takes about that much longer to sound as
//     long as the old straight line to zero
//   - the filter envelope falls over (a + d) x 3, as the old sweep ran over a + d
//   - gain -> level. Three things change the scale: unison voices now add by power and not by average
//     (divide by the square root of the voice count); a centred voice is 3 dB down in each speaker
//     (multiply by 1.414); and a pair of voices now always starts moving into step, which is about 2 dB
//     louder over the first part of a note than the old random start was on average (multiply by 0.78)
//   - send.reverb -> fx.reverb; hold is kept ("web": a note lasts attack + decay + its length)
//   - key tracking, velocity-to-brightness and drift are off, as in the old voice
// Measured against the old voice's own code (mono.js's seven patches at three pitches): see the README.
// The old voice's level moved by several dB from note to note with its random unison phases; the new
// one starts every note the same.
function rkConvertSynth1(old) {
  const o = old.synth || old;
  const r2 = (x) => Math.round(x * 1000) / 1000;
  const shape = { square: "pulse", pulse: "pulse", tri: "tri", triangle: "tri", saw: "saw", sawtooth: "saw", sine: "sine" }[o.shape || "square"] || "pulse";
  const cut = o.cut != null ? o.cut : 1416, fenv = o.fenv != null ? o.fenv : 0.42;
  const a = o.a != null ? o.a : 0.008, d = o.d != null ? o.d : 0.222, uni = Math.max(1, Math.min(7, (o.uni != null ? o.uni : 2) | 0));
  const k = Math.max(0.05, 1 - (o.res != null ? o.res : 0.2));
  const res = Math.max(0, Math.min(1, 1 - Math.sqrt(Math.max(0, k - 0.02) / 1.3942)));
  const synth = {
    saw: 0, pulse: 0, tri: 0, sine: 0,
    fmRatio: o.fmRatio != null ? o.fmRatio : 4, fmAmt: o.fmAmt != null ? o.fmAmt : 0.89,
    uni, det: o.det != null ? o.det : 4, spread: 0,
    filter: "svf", cut, res: r2(res), fenv: r2(Math.log2((cut + fenv * 4000) / cut)),
    fa: 0.001, fd: r2((a + d) * 3), fs: 0, fr: r2((o.r != null ? o.r : 0.65) * 2.5),
    key: 0, velCut: 0, drift: 0,
    a, d: r2(d * 3), s: o.s != null ? o.s : 0.17, r: r2((o.r != null ? o.r : 0.65) * 2.5),
    vel: 0.6, level: r2(((o.gain != null ? o.gain : 0.4) * Math.SQRT2 * (uni === 2 ? 0.78 : 1)) / Math.sqrt(uni)),
    hold: old.hold || "web",
  };
  synth[shape] = 1;
  // The kind is a guess from the name; it decides which loudness the trim tool aims for.
  const label = ((old.id || "") + " " + (old.name || "")).toLowerCase();
  const category = /bass|sub|808/.test(label) ? "bass" : /pad|string/.test(label) ? "pad" : /stab/.test(label) ? "stab" : "keys";
  const out = {
    format: "rk-sound-1",
    id: old.id || "converted",
    name: old.name || old.id || "Converted",
    category,
    type: "synth",
    gain: 0,
    synth,
    about: "Converted from rk-synth-1. A starting point: tune by ear in the patch lab." + (old.notes ? " Original notes: " + old.notes : ""),
  };
  if (old.voices) out.voices = Math.min(32, old.voices | 0);
  const rv = old.send && old.send.reverb;
  if (rv) out.fx = { reverb: rv };
  // Basses take part in the phone-speaker mix's bass lift, as every lane did in Champion Sound.
  if (category === "bass") out.fx = Object.assign(out.fx || {}, { lift: 1 });
  return out;
}

// rk-sound for the page. RKSound plays live through an audio worklet; RKOffline renders to a buffer
// with the same calls. Times given to either are seconds on its clock (AudioContext.currentTime for
// RKSound, seconds from the start for RKOffline); leave a time out and the thing happens now.

// ---------------------------------------------------------------------------------------------------
// Unlocking audio. Browsers only start sound from a tap or key press, and iOS Safari adds three quirks:
// the hardware mute switch silences the page unless it declares itself as media playback, the context
// stops when the page is hidden or a call comes in, and only another tap can restart it.
function rkInstallUnlock(ctx, env, options) {
  const doc = env.document, nav = env.navigator, win = env.window, opt = options || {};
  const session = () => { try { if (nav && nav.audioSession) nav.audioSession.type = "playback"; } catch (e) {} };
  const resume = () => {
    if (ctx.state === "running" || ctx.state === "closed") return;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  };
  let primed = false;
  const gesture = () => {
    session();
    if (!primed) {
      // A one-sample silent buffer, started inside the gesture, opens the output on iOS.
      primed = true;
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) {}
    }
    resume();
  };
  const visible = () => {
    if (doc.visibilityState === "hidden") { if (opt.pauseWhenHidden && ctx.state === "running") { try { ctx.suspend(); } catch (e) {} } return; }
    session();
    resume();   // works on desktop; on iOS the next tap does it (the gesture listeners stay on)
  };
  session();
  const events = ["pointerdown", "pointerup", "touchend", "mousedown", "keydown", "click"];
  for (const ev of events) doc.addEventListener(ev, gesture, { capture: true, passive: true });
  doc.addEventListener("visibilitychange", visible);
  if (win) { win.addEventListener("pageshow", visible); win.addEventListener("focus", visible); }
  return {
    gesture,
    dispose() {
      for (const ev of events) doc.removeEventListener(ev, gesture, { capture: true });
      doc.removeEventListener("visibilitychange", visible);
      if (win) { win.removeEventListener("pageshow", visible); win.removeEventListener("focus", visible); }
    },
  };
}

// ---------------------------------------------------------------------------------------------------
const RK_WHEN_INDEX = { n: 5, o: 2, s: 5, a: 2, p: 4, d: 4, use: 3, deckLoad: 3, fx: 4, fxp: 6, ip: 4 };
// "strip.filter.cutoff" or "stripFilterCutoff" -> the name RK_PARAM uses.
const rkParamKey = (name) => String(name).replace(/\.([a-z])/g, (m, c) => c.toUpperCase());
const RK_FILTER_MODE = { off: 0, lp: 1, hp: 2, bp: 3 };
const RK_SEND_TARGET = { delay: 0, reverb: 1, room: 2 };

// Fetches a file's bytes. A dropped connection or a server error is tried again twice (after 0.2 s and
// 0.8 s): phones on mobile data drop requests, and one lost drum recording should not lose a kit.
async function rkFetch(fetchFn, url) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, attempt === 1 ? 200 : 800));
    try {
      const r = await fetchFn(url);
      if (r.ok) return await r.arrayBuffer();
      last = new Error("rk-sound: could not load " + url + " (" + r.status + ")");
      if (r.status < 500) break;          // a missing file stays missing
    } catch (e) { last = new Error("rk-sound: could not load " + url + " (" + (e && e.message || e) + ")"); }
  }
  throw last;
}

class RKStrip {
  constructor(rk, index) { this.rk = rk; this.index = index; }
  _p(name, value, when) { this.rk._post(["p", this.index, RK_PARAM[name], value, when]); return this; }
  // Makes an instrument (by id) the strip's own, and takes its chorus, drive, grit, sends and bass lift.
  use(instrument, when) {
    const go = () => this.rk._post(["use", this.index, instrument, when]);
    const loading = this.rk._loading.get(instrument);
    if (loading) loading.then(go, () => {}); else go();
    return this;
  }
  gain(v, when) { return this._p("stripGain", v, when); }
  pan(v, when) { return this._p("stripPan", v, when); }
  mute(on, when) { return this._p("stripMute", on ? 1 : 0, when); }
  transpose(semitones, when) { return this._p("stripTranspose", semitones, when); }
  // mode: "off", "lp", "hp" or "bp"
  filter(mode, cutoff, res, when) {
    if (cutoff != null) this._p("stripFilterCutoff", cutoff, when);
    if (res != null) this._p("stripFilterRes", res, when);
    return this._p("stripFilterMode", RK_FILTER_MODE[mode] || 0, when);
  }
  sends(s, when) {
    if (s.reverb != null) this._p("stripSendReverb", s.reverb, when);
    if (s.room != null) this._p("stripSendRoom", s.room, when);
    if (s.delay != null) this._p("stripSendDelay", s.delay, when);
    return this;
  }
  chorus(mode, when) { return this._p("stripChorus", mode | 0, when); }           // 0 off, 1, 2, 3 = both
  drive(v, when) { return this._p("stripDrive", v, when); }
  grit(rateHz, bits, when) { this._p("stripGritBits", bits || 12, when); return this._p("stripGritRate", rateHz || 0, when); }
  lift(v, when) { return this._p("stripSpeakerLift", v, when); }
  note(o) { o.strip = this.index; return this.rk.note(o); }
  allNotesOff(when) { this.rk.allNotesOff(this.index, when); return this; }
  get deck() { return this.rk.deck(this.index); }
  // Puts an effect type in one of the strip's slots, after its chorus: strip.insert("loop").set("hold", 1).
  // The names are in rk.describe().effects. insert(null) takes it out. slot: 0 (the default) to 3; the
  // slots run in order, so strip.insert("loop") and strip.insert("crush", 0, 1) is a loop into a crusher.
  insert(effect, when, slot) { return this.rk._insert(this.index, effect, when, slot); }
}

// The effect in one of a bus's slots. Each control is set by name, now or at a time. A change set ahead
// of time does nothing if a different effect is in the slot by then.
class RKInsert {
  constructor(rk, bus, slot, effect) { this.rk = rk; this.bus = bus; this.slot = slot; this.effect = effect; }
  set(name, value, when) {
    this.rk._checkControl(this.effect, name);
    this.rk._post(["fxp", this.bus, this.slot, this.effect, String(name), +value, when]);
    return this;
  }
  remove(when) { this.rk._insert(this.bus, null, when, this.slot); return this; }
}

class RKDeck {
  constructor(rk, bus) { this.rk = rk; this.bus = bus; }
  _d(op, value, when) { this.rk._post(["d", this.bus, RK_DECK[op], value, when]); return this; }
  stop(seconds, when) { return this._d("stop", seconds == null ? 0.5 : seconds, when); }          // the record slows to a halt
  start(seconds, when) { return this._d("start", seconds == null ? 0.3 : seconds, when); }       // the motor pulls it back up
  spinback(seconds, when) { return this._d("spinback", seconds == null ? 0.6 : seconds, when); }
  scratch(rate, when) { return this._d("scratch", rate, when); }                                 // hold the record at this speed (1 = normal, negative = backwards)
  load(sampleName, when) { this.rk._post(["deckLoad", this.bus, sampleName, when]); return this; }   // puts a sample on the deck as a looping record
  unload(when) { this.rk._post(["deckLoad", this.bus, null, when]); return this; }
  level(v, when) { return this._d("recordLevel", v, when); }
}

class RKApi {
  constructor() {
    this._id = 1;
    this._strips = [];
    this._decks = new Map();
    this._loading = new Map();   // instrument id -> promise, while it loads
    this._samples = new Map();   // sample name -> promise
    this._slots = new Map();     // bus -> the RKInsert last put there
    this.presets = new Map();    // id -> the loaded preset object
    this.presetBase = "";
    const rk = this;
    const set = (name, v, when) => { if (v != null) rk._post(["p", RK_MASTER, RK_PARAM[name], v, when]); };
    this.master = {
      gain(v, when) { set("masterGain", v, when); return this; },
      profile(name, when) { set("masterProfile", name === "speaker" ? 1 : 0, when); return this; },   // "headphones" or "speaker"
      tempo(bpm, when) { set("masterTempo", bpm, when); return this; },
      tape(o, when) { set("tapeDrive", o.drive, when); set("tapeWow", o.wow, when); set("tapeFlutter", o.flutter, when); return this; },
      compressor(o, when) {
        set("compThreshold", o.threshold, when); set("compRatio", o.ratio, when); set("compAttack", o.attack, when);
        set("compRelease", o.release, when); set("compMakeup", o.makeup, when); set("compMix", o.mix, when); return this;
      },
      limiter(ceilingDb, when) { set("limitCeiling", ceilingDb, when); return this; },
      delay(o, when) {
        set("delayTime", o.time, when); set("delaySync", o.sync, when); set("delayFeedback", o.feedback, when);
        set("delayTone", o.tone, when); set("delayPingpong", o.pingpong, when); set("delayLevel", o.level, when); return this;
      },
      reverb(o, when) {
        set("reverbSize", o.size, when); set("reverbDecay", o.decay, when); set("reverbDamp", o.damp, when);
        set("reverbPredelay", o.predelay, when); set("reverbLowcut", o.lowcut, when); set("reverbLevel", o.level, when); return this;
      },
      room(o, when) {
        set("roomSize", o.size, when); set("roomDecay", o.decay, when); set("roomDamp", o.damp, when);
        set("roomPredelay", o.predelay, when); set("roomLowcut", o.lowcut, when); set("roomLevel", o.level, when); return this;
      },
      // Where outside audio fed to the send input goes: "delay", "reverb" or "room".
      sendTarget(name, when) { set("extSendTarget", RK_SEND_TARGET[name] || 0, when); return this; },
      // Puts an effect type in one of the master's slots (0 to 3), before the deck, tape and compressor.
      insert(effect, when, slot) { return rk._insert(RK_MASTER, effect, when, slot); },
    };
  }
  _insert(bus, effect, when, slot) {
    const n = slot == null ? 0 : slot | 0;
    if (n < 0 || n >= RK_INSERT_SLOTS) throw new Error("rk-sound: a bus has slots 0 to " + (RK_INSERT_SLOTS - 1));
    if (effect != null) this._checkControl(String(effect), null);
    this._post(["fx", bus, n, effect == null ? null : String(effect), when]);
    const fx = effect == null ? null : new RKInsert(this, bus, n, String(effect));
    this._slots.set(bus + ":" + n, fx);
    return fx;
  }
  // Once the engine has said what it has (describe), a misspelt effect or control name is an error here,
  // where the mistake is. Before that, the engine reports it through onerror.
  _checkControl(effect, control) {
    const info = this.describe && this.describe();
    if (!info) return;
    const fx = info.effects.find((x) => x.name === effect);
    if (!fx) throw new Error('rk-sound: no effect called "' + effect + '"');
    if (control != null && !fx.params.some((q) => q.name === String(control))) throw new Error('rk-sound: the effect "' + effect + '" has no control called "' + control + '"');
  }
  // Called with a message when the engine could not do something the page asked for (a misspelt name, a
  // value that is not a number). Set it to show or log them; by default they go to the console.
  _problems(list) {
    for (const text of list) {
      if (this.onerror) this.onerror(text);
      else if (typeof console !== "undefined") console.warn(text);
    }
  }

  nextId() { this._id = (this._id % 0x7fffffff) + 1; return this._id; }
  strip(i) { return this._strips[i] || (this._strips[i] = new RKStrip(this, i)); }
  // bus: "master" (or nothing), or the number of a strip that was given a deck.
  deck(bus) {
    const b = bus == null || bus === "master" ? RK_MASTER : bus;
    if (!this._decks.has(b)) this._decks.set(b, new RKDeck(this, b));
    return this._decks.get(b);
  }

  // Plays a note. o: { strip, instrument, pitch, velocity, when, duration, id, pan, send, tune, decay, bright }
  //   instrument: an id; leave it out for the strip's own.  pitch: MIDI note number (a kit: the pad).
  //   duration: seconds; leave it out to hold (give an id and call noteOff) or for one-shot drums.
  note(o) {
    const m = ["n", o.strip | 0, o.instrument == null ? -1 : o.instrument, o.pitch == null ? 60 : o.pitch,
      o.velocity == null ? 0.8 : o.velocity, o.when, o.duration, o.id | 0, o.pan, o.send, o.tune, o.decay, o.bright];
    // An instrument that is still loading: the note waits for it (and plays late rather than not at all).
    const loading = typeof o.instrument === "string" ? this._loading.get(o.instrument) : null;
    if (loading) loading.then(() => { if (!(m[5] > 0) || m[5] > this.now() - 0.25) this._post(m); }, () => {});
    else this._post(m);
    return o.id;
  }
  noteOff(id, when) { this._post(["o", id, when]); }
  // what: "pitch" (MIDI note number) or "gain" (1 = unchanged); glides over `glide` seconds.
  noteSet(id, what, value, glide, when) { this._post(["s", id, RK_NOTE_SET[what], value, glide, when]); }
  allNotesOff(strip, when) { this._post(["a", strip == null ? -1 : strip, when]); }
  // Any parameter by name: "strip.filter.cutoff" as describe() lists it, or "stripFilterCutoff".
  // strip: a strip number, for strip parameters.
  param(name, value, strip, when) {
    const key = rkParamKey(name);
    if (!(key in RK_PARAM)) throw new Error("rk-sound: no parameter called " + name);
    this._post(["p", key.indexOf("strip") === 0 ? strip | 0 : RK_MASTER, RK_PARAM[key], +value, when]);
    return this;
  }
  // Sets one control of an instrument that uses an added voice type (see describe().voices), for the
  // notes sounding and the ones to come: rk.setInstrument("west-pluck", "fold", 0.8). Like a norns
  // engine command. Loading the instrument again puts back the values in its file.
  setInstrument(id, control, value, when) {
    const m = ["ip", String(id), String(control), +value, when];
    const loading = this._loading.get(id);
    if (loading) loading.then(() => this._post(m), () => {}); else this._post(m);
    return this;
  }
  // The same by address, the way a grid, an arc, MIDI or OSC mapping would name it:
  //   "/strip/2/filter/cutoff", "/tape/drive", "/instrument/west-pluck/fold",
  //   "/strip/2/insert/hold", "/master/insert/rate" (slot 0), "/strip/2/insert/1/amount" (slot 1).
  // An insert address sets a control of whatever effect insert() last put in that slot from this page.
  set(address, value, when) {
    const parts = String(address).split("/").filter((x) => x.length);
    if (parts[0] === "instrument" && parts.length === 3) return this.setInstrument(parts[1], parts[2], value, when);
    let strip = null;
    if (parts[0] === "strip") {
      if (!/^[0-9]+$/.test(parts[1] || "")) throw new Error("rk-sound: a strip address needs the strip's number, as in /strip/2/gain; got " + address);
      strip = +parts.splice(1, 1)[0];
    }
    const at = parts.indexOf("insert");
    if (at === 1 && (strip != null || parts[0] === "master")) {
      const numbered = parts.length === 4 && /^[0-9]+$/.test(parts[2]);
      if (parts.length !== 3 && !numbered) throw new Error("rk-sound: an insert address is /strip/2/insert/<control> or /strip/2/insert/<slot>/<control>; got " + address);
      const bus = strip != null ? strip : RK_MASTER, slot = numbered ? +parts[2] : 0, fx = this._slots.get(bus + ":" + slot);
      if (!fx) throw new Error("rk-sound: nothing in the slot at " + address);
      fx.set(parts[parts.length - 1], value, when);
      return this;
    }
    return this.param(parts.join("."), value, strip, when);
  }

  // ---- loading ----
  // An rk-sound-1 instrument object. Loading an id again replaces it under the notes that are playing.
  loadInstrument(obj) {
    const p = this._call("inst", [typeof obj === "string" ? obj : JSON.stringify(obj)]);
    const id = typeof obj === "string" ? JSON.parse(obj).id : obj.id;
    this._loading.set(id, p);
    const done = () => { if (this._loading.get(id) === p) this._loading.delete(id); };
    p.then(done, done);
    return p;
  }
  // src: a URL, an ArrayBuffer of file bytes, an AudioBuffer, or { channels: [Float32Array...], sampleRate }.
  // WAV files go to the engine untouched (the same samples as the native apps); other formats are decoded
  // by the browser.
  loadSample(name, src) {
    if (this._samples.has(name)) return this._samples.get(name);
    const p = (async () => {
      let s = src;
      if (typeof s === "string") s = await this._fetch(s);
      if (s instanceof ArrayBuffer || ArrayBuffer.isView(s)) {
        const u8 = s instanceof ArrayBuffer ? new Uint8Array(s) : new Uint8Array(s.buffer, s.byteOffset, s.byteLength);
        if (u8.length > 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) return this._call("wav", [name, u8.slice()]);
        s = await this._decode(u8.slice().buffer);
      }
      if (s && typeof s.getChannelData === "function") {
        const ch = [];
        for (let c = 0; c < Math.min(2, s.numberOfChannels); c++) ch.push(s.getChannelData(c).slice());
        s = { channels: ch, sampleRate: s.sampleRate };
      }
      return this._call("sample", [name, s.channels, s.sampleRate]);
    })();
    this._samples.set(name, p);
    p.catch(() => this._samples.delete(name));
    return p;
  }
  // p: a preset id (fetched from presetBase), a URL ending in .json, or a preset object. Loads the samples
  // it lists, then the instrument. Resolves to the preset object.
  loadPreset(p) {
    const key = typeof p === "string" ? p : p.id;
    const job = (async () => {
      let obj = p, url = this.presetBase;
      if (typeof p === "string") {
        url = /\.json$/.test(p) || p.indexOf("/") >= 0 ? p : this.presetBase + p + ".json";
        obj = JSON.parse(new TextDecoder().decode(await this._fetch(url)));
      }
      const dir = url.slice(0, url.lastIndexOf("/") + 1);
      const jobs = [];
      for (const name in obj.samples || {}) jobs.push(this.loadSample(name, dir + obj.samples[name]));
      await Promise.all(jobs);
      await this.loadInstrument(obj);
      this.presets.set(obj.id, obj);
      return obj;
    })();
    // Notes and strip.use() that name this id wait for it; the id is known up front for a preset id.
    if (typeof p !== "string" || !(/\.json$/.test(p) || p.indexOf("/") >= 0)) {
      this._loading.set(key, job);
      const done = () => { if (this._loading.get(key) === job) this._loading.delete(key); };
      job.then(done, done);
    }
    return job;
  }
  loadPresets(list) { return Promise.all(list.map((p) => this.loadPreset(p))); }
}

// ---------------------------------------------------------------------------------------------------
// Live sound.
//   const rk = await RKSound.create();            // or RKSound.start() to get the object at once
//   await rk.loadPreset("round-bass");
//   rk.strip(1).use("round-bass");
//   rk.note({ strip: 1, pitch: 36, duration: 0.25, when: rk.now() + 0.1 });
class RKSound extends RKApi {
  // options: context, baseUrl (where rk-sound.wasm and rk-processor.js are), presetBase, destination,
  // strips (1 to 8, default 5), seed, deckSeconds, stripDecks ([2] gives strip 2 a deck), pauseWhenHidden,
  // env ({ window, document, navigator }, for tests).
  constructor(options) {
    super();
    const o = options || {};
    this.env = o.env || { window: globalThis.window, document: globalThis.document, navigator: globalThis.navigator };
    this.base = o.baseUrl || RK_BASE;
    this.presetBase = o.presetBase || this.base + "presets/";
    const AC = this.env.window.AudioContext || this.env.window.webkitAudioContext;
    this.context = o.context || new AC({ latencyHint: "interactive" });
    this.latency = 0;            // seconds between a note's time and when it is heard, from the engine itself
    this.onmeter = null;         // set to (m) => {} and call meter(seconds): m = { strips: [...], master, reduction, voices, dropped }
    this.onstart = null;         // called each time sound actually starts running
    this._ready = false;
    this._queue = [];
    this._queued = new Map();   // a waiting setting -> its place in the queue
    this._missed = [];
    this._pending = new Map();
    this._seq = 1;
    this._node = new Promise((res) => { this._gotNode = res; });
    this.unlocker = rkInstallUnlock(this.context, this.env, { pauseWhenHidden: o.pauseWhenHidden });
    this.context.addEventListener("statechange", () => this._stateChanged());
    this.ready = this._boot(o);
  }
  static start(options) { return new RKSound(options); }
  static create(options) { return new RKSound(options).ready; }

  async _boot(o) {
    const ctx = this.context;
    const [bytes] = await Promise.all([
      o.wasm ? Promise.resolve(o.wasm) : this._fetch(this.base + "rk-sound.wasm"),
      ctx.audioWorklet.addModule(this.base + "rk-processor.js"),
    ]);
    const Node = this.env.window.AudioWorkletNode;
    const node = new Node(ctx, "rk-sound", {
      numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2],
      processorOptions: { wasm: bytes, config: { strips: o.strips, seed: o.seed, deckSeconds: o.deckSeconds, stripDecks: o.stripDecks } },
    });
    await new Promise((res, rej) => {
      node.port.onmessage = (e) => this._onMessage(e.data, res);
      node.onprocessorerror = (e) => rej(new Error("rk-sound: the audio worklet failed to start"));
    });
    node.connect(o.destination || ctx.destination);
    this.node = node;
    this._gotNode(node);
    this._ready = true;
    this._stateChanged();
    return this;
  }
  _onMessage(m, onReady) {
    if (m[0] === "ready") { this.latency = m[1] / this.context.sampleRate; this.version = m[2]; this.strips = m[3]; this._info = JSON.parse(m[4]); onReady(); }
    else if (m[0] === "done") {
      const p = this._pending.get(m[1]);
      this._pending.delete(m[1]);
      if (p) { if (m[3]) p.reject(new Error(m[3])); else p.resolve(m[2]); }
    } else if (m[0] === "meter" && this.onmeter) this.onmeter({ strips: m[1], master: m[2], reduction: m[3], voices: m[4], dropped: m[5] });
    else if (m[0] === "problems") this._problems(m[1]);
  }
  get running() { return this._ready && this.context.state === "running"; }
  // Everything that can be set, once ready: { params: [{ name, on, def, min, max, unit }], voices: [{ name,
  // about, params }], effects: [{ name, about, params }] }. Ranges and descriptions come from the engine.
  describe() { return this._info || null; }
  now() { return this.context.currentTime; }
  // Call from a tap or key handler if you want to start sound yourself; taps anywhere do it anyway.
  unlock() { this.unlocker.gesture(); return this.ready; }

  _post(m) {
    if (this.running) { this.node.port.postMessage(m); return; }
    // Not running yet (still loading, or waiting for the first tap). Settings are kept in order. A note
    // asked for "now" is kept briefly and replayed when sound starts, so a first tap is still heard.
    if (m[0] === "n" && !(m[5] > 0)) {
      this._missed.push({ m, t: performance.now() });
      if (this._missed.length > 16) this._missed.shift();
      return;
    }
    // A setting sent again for "now" replaces the one that is waiting (a slider dragged before the first
    // tap), so the wait cannot pile up more than the engine takes at once.
    const untimed = !(m[RK_WHEN_INDEX[m[0]]] > 0);
    const key = !untimed ? null : m[0] === "p" ? "p:" + m[1] + ":" + m[2] : m[0] === "fxp" ? "f:" + m[1] + ":" + m[2] + ":" + m[3] + ":" + m[4] : m[0] === "ip" ? "i:" + m[1] + ":" + m[2] : null;
    if (key !== null) {
      const at = this._queued.get(key);
      if (at !== undefined) { this._queue[at] = m; return; }
      this._queued.set(key, this._queue.length);
    } else if (m[0] === "fx" || m[0] === "use") this._queued.clear();   // what the keys stood for may have changed
    if (this._queue.length < 3000) this._queue.push(m);
    else this._problems(["rk-sound: too many commands are waiting for sound to start; one was dropped"]);
  }
  _stateChanged() {
    if (!this.running) return;
    const now = this.context.currentTime, port = this.node.port;
    for (const m of this._queue) { if (m[0] === "n" && m[5] < now - 0.05) continue; port.postMessage(m); }
    this._queue = [];
    this._queued.clear();
    const t = performance.now(), recent = this._missed.filter((x) => t - x.t < 1500);
    this._missed = [];
    if (recent.length) {
      // Keep their rhythm, squeezed into 0.4 s at most.
      const t0 = recent[0].t, span = Math.max(1, recent[recent.length - 1].t - t0), squeeze = Math.min(1, 400 / span);
      for (const x of recent) { const m = x.m.slice(); m[5] = now + 0.03 + ((x.t - t0) * squeeze) / 1000; port.postMessage(m); }
    }
    if (this.onstart) this.onstart();
  }
  async _call(type, args, transfer) {
    const node = await this._node;
    const id = this._seq++;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      node.port.postMessage([type, id].concat(args), transfer || []);
    });
  }
  _fetch(url) { return rkFetch((u) => this.env.window.fetch(u), url); }
  _decode(buffer) { return this.context.decodeAudioData(buffer); }

  // Sends meter readings to this.onmeter every `seconds` (0 turns them off).
  meter(seconds) { this._node.then((n) => n.port.postMessage(["meter", seconds || 0])); }
  // A node to connect other Web Audio sources to: they join the master bus (and so the tape, compressor
  // and limiter), and `wet` of them feeds the send effect (see master.sendTarget; the delay by default).
  input(wet) {
    const g = this.context.createGain();
    this._node.then((node) => {
      g.connect(node, 0, 0);
      if (wet > 0) { const s = this.context.createGain(); s.gain.value = wet; g.connect(s); s.connect(node, 0, 1); }
    });
    return g;
  }
  close() { this.unlocker.dispose(); if (this.node) this.node.disconnect(); }
}

// ---------------------------------------------------------------------------------------------------
// Offline rendering: the same calls, rendered to a buffer as fast as the machine allows.
//   const off = await RKOffline.create({ sampleRate: 48000 });
//   await off.loadPreset("boom-bap-kit"); off.strip(0).use("boom-bap-kit");
//   off.note({ strip: 0, pitch: 36, when: 0 });
//   const { left, right } = off.render(4);     // 4 seconds; call again to carry on
class RKOffline extends RKApi {
  // options: wasm (bytes or a WebAssembly.Module; required outside a browser), baseUrl, presetBase,
  // sampleRate (default 48000), strips, seed, deckSeconds, stripDecks, context (to decode non-WAV samples),
  // fetch (a replacement for the global fetch, for Node).
  constructor(wasm, options) {
    super();
    const o = options || {};
    this.sampleRate = o.sampleRate || 48000;
    this.core = new RKCore(wasm, this.sampleRate, o);
    this.latency = this.core.latency / this.sampleRate;
    this.base = o.baseUrl || RK_BASE;
    this.presetBase = o.presetBase || this.base + "presets/";
    this.context = o.context || null;
    this._fetchFn = o.fetch || ((url) => fetch(url));
    this._timed = [];
    this._at = (when) => (when > 0 ? Math.round(when * this.sampleRate) : 0);
  }
  static async create(options) {
    const o = options || {};
    let wasm = o.wasm;
    if (!wasm) { const r = await (o.fetch || fetch)((o.baseUrl || RK_BASE) + "rk-sound.wasm"); wasm = await r.arrayBuffer(); }
    return new RKOffline(wasm, o);
  }
  now() { return this.core.time() / this.sampleRate; }
  describe() { return this._info || (this._info = this.core.describe()); }
  _post(m) {
    const when = m[RK_WHEN_INDEX[m[0]]];
    if (when > this.now() + 0.25) this._timed.push(m);   // fed to the engine as the render reaches it
    else { rkDispatch(this.core, m, this._at); this._report(); }
  }
  _report() {
    const list = this.core.problems;
    if (list.length) { const copy = list.slice(); list.length = 0; this._problems(copy); }
  }
  _call(type, args) {
    try {
      const c = this.core;
      const r = type === "inst" ? c.loadInstrument(args[0]) : type === "wav" ? c.addWav(args[0], args[1]) : c.addSample(args[0], args[1], args[2]);
      return Promise.resolve(r);
    } catch (e) { return Promise.reject(e); }
  }
  _fetch(url) { return rkFetch(this._fetchFn, url); }
  _decode(buffer) {
    if (!this.context) throw new Error("rk-sound: offline rendering reads WAV samples only, unless given a context to decode with");
    return this.context.decodeAudioData(buffer);
  }
  // Renders the next `seconds`. Returns { left, right, sampleRate }.
  render(seconds) {
    const total = Math.max(0, Math.round(seconds * this.sampleRate));
    const left = new Float32Array(total), right = new Float32Array(total);
    this._timed.sort((a, b) => a[RK_WHEN_INDEX[a[0]]] - b[RK_WHEN_INDEX[b[0]]]);
    for (let done = 0; done < total;) {
      const n = Math.min(4096, total - done);
      const horizon = this.now() + n / this.sampleRate + 0.25;
      let k = 0;
      while (k < this._timed.length && this._timed[k][RK_WHEN_INDEX[this._timed[k][0]]] <= horizon) rkDispatch(this.core, this._timed[k++], this._at);
      if (k) { this._timed.splice(0, k); this._report(); }
      this.core.render(n);
      left.set(this.core.outL.subarray(0, n), done);
      right.set(this.core.outR.subarray(0, n), done);
      this.core.collect();
      done += n;
    }
    return { left, right, sampleRate: this.sampleRate };
  }
  // The same as an AudioBuffer, for playing or exporting in the page.
  renderBuffer(seconds, context) {
    const r = this.render(seconds), ctx = context || this.context;
    const b = ctx.createBuffer(2, r.left.length, this.sampleRate);
    b.getChannelData(0).set(r.left);
    b.getChannelData(1).set(r.right);
    return b;
  }
  destroy() { this.core.destroy(); }
}

// Drop-in sound objects for the two older code bases, so they can move to rk-sound without changing
// their call sites: the website widgets' `Audio` object and the music games' `MONO` sound functions.
// Both start the engine on the first call, like the originals did inside their first-tap handler.

const rkHzToNote = (hz) => 69 + 12 * Math.log2(Math.max(1, hz) / 440);
// The old code scaled loudness in a straight line with its volume number. These instruments have
// "vel": 1, which squares the velocity, so sending the square root gives the same straight line.
const rkLin = (v) => Math.sqrt(Math.max(0, Math.min(1, v)));

// ---------------------------------------------------------------------------------------------------
// The website widgets (rodikirk.com common.js). Same names, arguments and defaults.
const RK_WIDGET_INSTRUMENTS = [
  { id: "w-bell", type: "additive", voices: 16,
    additive: { partials: [[1, 1], [2.76, 0.18], [5.4, 0.05]], a: 0.004, decay: 0.9, keyDecay: 0, velBright: 0, spread: 0, vel: 1, level: 0.5 } },
  { id: "w-pluck", type: "pluck", voices: 12, pluck: { decay: 3, bright: 0.5, pick: 0, keyDecay: 0.5, velBright: 0, vel: 1, level: 0.6 } },
  { id: "w-kit", type: "kit", voices: 16, pads: [
    { note: 36, drum: { tone: 1, f0: 140, f1: 42, sweep: 0.12, tdecay: 0.34, vel: 1, level: 1 } },
    { note: 42, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 7000, nq: 0.71, ndecay: 0.045, vel: 1, level: 1 } },
    { note: 46, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 7000, nq: 0.71, ndecay: 0.26, vel: 1, level: 1 } },
    { note: 39, drum: { tone: 0, noise: 1, nmode: "bp", nfreq: 1400, nq: 0.8, bursts: 3, burstGap: 0.011, burstDecay: 0.023, tailLevel: 0.7, ndecay: 0.17, vel: 1, level: 1 } },
    { note: 45, drum: { tone: 0.8, f0: 176, f1: 110, sweep: 0.08, tdecay: 0.375, vel: 1, level: 1 } },
  ] },
];

function rkWidgetAudio(options) {
  const o = options || {};
  const store = (() => { try { return globalThis.localStorage; } catch (e) { return null; } })();
  const A = {
    ctx: null, rk: null,
    muted: (() => { try { return store.getItem("rk-muted") === "1"; } catch (e) { return false; } })(),
    onchange: null,   // called when sound starts or the mute changes (the site's sound switch)
    get running() { return !!this.rk && this.rk.running; },
    get on() { return this.running && !this.muted; },
    unlock() {
      if (!this.rk) {
        const rk = this.rk = RKSound.start(Object.assign({ strips: 2 }, o));
        this.ctx = rk.context;
        for (const inst of RK_WIDGET_INSTRUMENTS) rk.loadInstrument(inst);
        // The site's own master chain: its compressor settings (-14 dB at 4:1), no tape, level 0.8.
        rk.master.tape({ drive: 0 }).compressor({ threshold: -14, ratio: 4, attack: 0.01, release: 0.14, makeup: 0 });
        rk.master.delay({ time: 0.33, feedback: 0.38, tone: 2200, level: 1 }).gain(this.muted ? 0 : 0.8);
        rk.onstart = () => { if (this.onchange) this.onchange(); };
      }
      this.rk.unlock();
      return this.ctx;
    },
    setMuted(m) {
      this.muted = m;
      try { store.setItem("rk-muted", m ? "1" : "0"); } catch (e) {}
      if (this.rk) this.rk.master.gain(m ? 0 : 0.8);
      if (this.onchange) this.onchange();
    },
    now() { return this.ctx.currentTime; },
    // A node for a widget's own Web Audio sources. They go through the engine's compressor and limiter,
    // and `wet` of them into its delay, as before.
    dest(wet = 0.3) { return this.rk.input(wet * 0.35); },
    noise(seconds = 1) {
      if (this._noise) return this._noise;
      const b = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return (this._noise = b);
    },
    bell(freq, vel = 0.6, dur = 1.2, wet = 0.35, when) {
      if (!this.rk) return;
      this.rk.note({ strip: 0, instrument: "w-bell", pitch: rkHzToNote(freq), velocity: rkLin(vel), decay: dur * 0.75, send: wet * 0.35, when });
    },
    kick(vel = 0.9, when) { if (this.rk) this.rk.note({ strip: 0, instrument: "w-kit", pitch: 36, velocity: rkLin(vel), send: 0.05 * 0.35, when }); },
    hat(vel = 0.4, open = false, when) { if (this.rk) this.rk.note({ strip: 0, instrument: "w-kit", pitch: open ? 46 : 42, velocity: rkLin(vel), send: 0.15 * 0.35, when }); },
    clap(vel = 0.6, when) { if (this.rk) this.rk.note({ strip: 0, instrument: "w-kit", pitch: 39, velocity: rkLin(vel), send: 0.4 * 0.35, when }); },
    pluck(freq, vel = 0.7, bright = 0.5, wet = 0.3, when) {
      if (!this.rk) return;
      this.rk.note({ strip: 0, instrument: "w-pluck", pitch: rkHzToNote(freq), velocity: rkLin(vel), bright, send: wet * 0.35, when });
    },
    // keys.js had its own tom; it is here so that page needs no Web Audio code of its own.
    tom(freq, vel = 0.8, when) {
      if (this.rk) this.rk.note({ strip: 0, instrument: "w-kit", pitch: 45, velocity: rkLin(vel), tune: 12 * Math.log2(freq / 110), send: 0.25 * 0.35, when });
    },
    // The turntable widget: the engine's deck on the master bus, or with a loaded record.
    get deck() { return this.rk ? this.rk.deck("master") : null; },
  };
  return A;
}

// ---------------------------------------------------------------------------------------------------
// The music games (music-games shared/mono.js). The sound functions of MONO, same names and arguments.
// Use: Object.assign(MONO, rkMono({ baseUrl: "rk-sound/" }));
const RK_MONO_SYNTH = { shape: "square", fmRatio: 4, fmAmt: 0.89, cut: 1416, res: 0.2, fenv: 0.42, a: 0.008, d: 0.222, s: 0.17, r: 0.65, uni: 2, det: 4, gain: 0.4 };
const RK_MONO_PATCHES = {
  pluck: { shape: "saw", fmRatio: 2, fmAmt: 0.35, cut: 1900, res: 0.22, fenv: 0.55, a: 0.004, d: 0.18, s: 0.0, r: 0.28 },
  marimba: { shape: "sine", fmRatio: 3, fmAmt: 0.65, cut: 3600, res: 0.10, fenv: 0.70, a: 0.002, d: 0.26, s: 0.0, r: 0.22 },
  bell: { shape: "sine", fmRatio: 3.5, fmAmt: 1.30, cut: 5200, res: 0.10, fenv: 0.30, a: 0.002, d: 0.55, s: 0.0, r: 0.65 },
  keys: { shape: "tri", fmRatio: 2, fmAmt: 0.40, cut: 2200, res: 0.18, fenv: 0.42, a: 0.006, d: 0.30, s: 0.22, r: 0.40 },
  pad: { shape: "tri", fmRatio: 1, fmAmt: 0.20, cut: 1500, res: 0.15, fenv: 0.20, a: 0.05, d: 0.40, s: 0.55, r: 0.80 },
  pure: { shape: "sine", fmRatio: 1, fmAmt: 0.0, cut: 6000, res: 0.05, fenv: 0.0, a: 0.008, d: 0.30, s: 0.45, r: 0.50 },
};
function rkTonePartials(type) {
  const p = [];
  if (type === "sine") p.push([1, 1, 1]);
  else if (type === "square") for (let n = 1; n <= 23; n += 2) p.push([n, 1.273 / n, 1]);
  else if (type === "sawtooth" || type === "saw") for (let n = 1; n <= 12; n++) p.push([n, 0.637 / n, 1]);
  else for (let n = 1; n <= 11; n += 2) p.push([n, 0.811 / (n * n), 1]);   // triangle
  return p;
}

function rkMono(options) {
  const o = options || {};
  const SHAPE = { triangle: "tri", tri: "tri", sawtooth: "saw", saw: "saw", sine: "sine", square: "square" };
  let rk = null, synth = Object.assign({}, RK_MONO_SYNTH), hatIndex = 0;
  const shapes = new Set(), tones = new Set(), drones = new Set();
  const synthId = (shape) => (shape ? "m-synth-" + shape : "m-synth");
  const loadSynth = (shape) => {
    const inst = rkConvertSynth1({ id: synthId(shape), synth: shape ? Object.assign({}, synth, { shape }) : synth, hold: "web" });
    inst.synth.vel = 1;
    inst.voices = 24;
    rk.loadInstrument(inst);
  };
  const M = {
    get rk() { return rk; },
    audio() {
      if (!rk) {
        rk = RKSound.start(Object.assign({ strips: 3 }, o));
        // Strip 0 drums with a little room, strip 1 the synth and strip 2 tones, both with the long reverb.
        const fd = rk.presetBase + "samples/fd/";
        const files = { "fd-kick": "kick.wav", "fd-snare": "snare.wav", "fd-snare-ghost": "snare-ghost.wav", "fd-hat": "hat.wav", "fd-hat-2": "hat-2.wav", "fd-hat-open": "hat-open.wav" };
        const jobs = Object.keys(files).map((name) => rk.loadSample(name, fd + files[name]));
        const kit = Promise.all(jobs).then(() => rk.loadInstrument({ id: "m-kit", type: "kit", voices: 16, sampler: { vel: 1, level: 1 }, pads: [
          { note: 36, sample: "fd-kick" }, { note: 37, sample: "fd-snare-ghost" }, { note: 38, sample: "fd-snare" },
          { note: 42, sample: "fd-hat" }, { note: 44, sample: "fd-hat-2" }, { note: 46, sample: "fd-hat-open" }] }));
        rk._loading.set("m-kit", kit);
        kit.then(() => rk._loading.delete("m-kit"), () => rk._loading.delete("m-kit"));
        rk.loadInstrument({ id: "m-perc", type: "kit", voices: 8, pads: [
          { note: 76, drum: { tone: 1, wave: "tri", f0: 1854, f1: 1800, sweep: 0.014, tone2: 0.4, ratio2: 1.48, tdecay: 0.045, vel: 1, level: 1 } }] });
        loadSynth(null);
        rk.strip(0).sends({ room: 0.10 });
        rk.strip(1).sends({ reverb: 0.20 });
        rk.strip(2).sends({ reverb: 0.20 });
        // mono.js's master chain: saturation, limiter at 0.9, level 0.85, and no bus compressor.
        rk.master.reverb({ decay: 2.4, predelay: 0.012, damp: 4500 }).tape({ drive: 0.15 }).compressor({ mix: 0 }).limiter(-0.9).gain(0.85);
      }
      rk.unlock();
      return rk.context;
    },
    now() { return M.audio().currentTime; },
    midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); },
    // A plain tone for clicks and blips. opts: { time, dur, freq, type, vol }
    tone(opts) {
      M.audio();
      const t = opts || {}, type = SHAPE[t.type || "triangle"] ? (t.type || "triangle") : "triangle", id = "m-tone-" + type;
      if (!tones.has(id)) {
        tones.add(id);
        rk.loadInstrument({ id, type: "additive", voices: 12, additive: { partials: rkTonePartials(type), a: 0.005, decay: 0.4, keyDecay: 0, velBright: 0, spread: 0, vel: 1, level: 1 } });
      }
      const hz = (t.freq || 440) * Math.pow(2, (t.detune || 0) / 1200);
      rk.note({ strip: 2, instrument: id, pitch: rkHzToNote(hz), velocity: rkLin(t.vol != null ? t.vol : 0.5), decay: (t.dur || 0.5) * 0.75, when: t.time });
      return { stop() {} };
    },
    // The synth. opts: { time, dur, vol, type }
    voice(freq, opts) {
      M.audio();
      const v = opts || {}, shape = v.type ? SHAPE[v.type] || null : null;
      if (shape && !shapes.has(shape)) { shapes.add(shape); loadSynth(shape); }
      rk.note({ strip: 1, instrument: synthId(shape), pitch: rkHzToNote(freq), velocity: rkLin(v.vol != null ? v.vol : 0.5), duration: v.dur != null ? v.dur : 0.4, when: v.time });
    },
    note(midi, opts) { M.voice(M.midiToFreq(midi), opts); },
    // Changes the synth's character: a preset name (pluck, marimba, bell, keys, pad, pure) or a patch object.
    patch(name) {
      const p = typeof name === "string" ? RK_MONO_PATCHES[name] : name;
      if (!p) return;
      Object.assign(synth, p);
      if (rk) { loadSynth(null); for (const s of shapes) loadSynth(s); }
    },
    // A held tone. opts: { vol, type, freq, cut, time }. Returns { setFreq(hz, glide), setVol(v, glide), stop() }.
    drone(opts) {
      M.audio();
      const d = opts || {}, shape = SHAPE[d.type || "sawtooth"] || "saw", cut = d.cut || 0, id = "m-drone-" + shape + "-" + cut;
      if (!drones.has(id)) {
        drones.add(id);
        const s = { saw: 0, pulse: 0, tri: 0, sine: 0, filter: cut ? "svf" : "off", cut: cut || 2000, res: 0.2, key: 0, velCut: 0, drift: 0, a: 0.005, d: 0.1, s: 1, r: 0.02, vel: 1, level: 1 };
        s[shape === "square" ? "pulse" : shape] = 1;
        rk.loadInstrument({ id, type: "synth", voices: 4, synth: s });
      }
      const vol = d.vol != null ? d.vol : 0.2, nid = rk.nextId();
      rk.note({ strip: 2, instrument: id, pitch: rkHzToNote(d.freq || 220), velocity: rkLin(vol), id: nid, when: d.time });
      return {
        setFreq(hz, glide) { rk.noteSet(nid, "pitch", rkHzToNote(hz), 3 * (glide != null ? glide : 0.01)); },
        setVol(v, glide) { rk.noteSet(nid, "gain", vol > 0 ? v / vol : 0, 3 * (glide != null ? glide : 0.02)); },
        stop() { rk.noteOff(nid); },
      };
    },
    kick(time, vol) { M.audio(); rk.note({ strip: 0, instrument: "m-kit", pitch: 36, velocity: rkLin(vol != null ? vol : 0.9), when: time }); },
    snare(time, vol) { M.audio(); rk.note({ strip: 0, instrument: "m-kit", pitch: 38, velocity: rkLin(vol != null ? vol : 0.7), when: time }); },
    snareGhost(time, vol) { M.audio(); rk.note({ strip: 0, instrument: "m-kit", pitch: 37, velocity: rkLin(vol != null ? vol : 0.5), when: time }); },
    // The closed hat alternates between its loud and soft pads; open = true plays the open hat.
    hat(time, vol, open) {
      if (open) return M.openhat(time, vol);
      M.audio();
      rk.note({ strip: 0, instrument: "m-kit", pitch: hatIndex++ % 2 === 0 ? 42 : 44, velocity: rkLin(vol != null ? vol : 0.32), when: time });
    },
    openhat(time, vol) { M.audio(); rk.note({ strip: 0, instrument: "m-kit", pitch: 46, velocity: rkLin(vol != null ? vol : 0.32), when: time }); },
    // opts: { time, freq, vol, dur }
    woodblock(opts) {
      M.audio();
      const w = opts || {};
      rk.note({ strip: 2, instrument: "m-perc", pitch: 76, velocity: rkLin(w.vol != null ? w.vol : 0.4), tune: 12 * Math.log2((w.freq || 1800) / 1800), decay: (w.dur || 0.06) * 0.75, when: w.time });
    },
    click(time, accent) { M.woodblock({ time, freq: accent ? 2400 : 1700, vol: accent ? 0.3 : 0.2, dur: 0.035 }); },
  };
  return M;
}

Object.assign(window, { RKSound, RKOffline, RKCore, RK_PARAM, rkInstallUnlock, rkConvertSynth1, rkWidgetAudio, rkMono, RK_VERSION });
})();
