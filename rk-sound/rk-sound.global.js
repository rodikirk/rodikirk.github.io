// rk-sound 0.2.0. Built from web/src by web/build.mjs; edit the sources, not this file.
(function () {
const RK_BASE = ((document.currentScript && document.currentScript.src) || location.href).replace(/[^/]*$/, "");
const RK_VERSION = "0.2.0";
// rk-core: the binding to the WebAssembly engine. The build puts this text in front of the audio
// worklet and the page module, so it uses no import or export of its own. It runs in three places: the
// audio worklet (live sound), the page (offline rendering) and Node (tests).

const RK_MASTER = -1;
const RK_CHAIN = -2;         // the send chain, as a bus for effects
const RK_INSERT_SLOTS = 4;   // effects in a row on each strip and on the master
const RK_PARAM = {"stripGain":0,"stripPan":1,"stripMute":2,"stripFilterMode":3,"stripFilterCutoff":4,"stripFilterRes":5,"stripTranspose":6,"stripSendReverb":7,"stripSendRoom":8,"stripSendDelay":9,"stripAuxTarget":10,"stripChorus":11,"stripDrive":12,"stripGritRate":13,"stripGritBits":14,"stripSpeakerLift":15,"stripInput":16,"stripGlide":17,"stripSendChain":18,"masterGain":100,"masterProfile":101,"masterTempo":102,"tapeDrive":103,"tapeWow":104,"tapeFlutter":105,"compThreshold":106,"compRatio":107,"compAttack":108,"compRelease":109,"compMakeup":110,"compMix":111,"limitCeiling":112,"delayTime":113,"delaySync":114,"delayFeedback":115,"delayTone":116,"delayPingpong":117,"delayLevel":118,"reverbSize":119,"reverbDecay":120,"reverbDamp":121,"reverbPredelay":122,"reverbLowcut":123,"reverbLevel":124,"roomSize":125,"roomDecay":126,"roomDamp":127,"roomPredelay":128,"roomLowcut":129,"roomLevel":130,"extSendTarget":131,"inputLevel":132,"chainLevel":133};       // parameter name -> number, generated from rk_sound.h by the build
const RK_DECK = { stop: 0, start: 1, spinback: 2, scratch: 3, recordLevel: 4 };
const RK_NOTE_SET = { pitch: 0, gain: 1 };
// Where the time sits in each kind of command message.
const RK_WHEN_INDEX = { n: 5, o: 2, s: 5, a: 2, p: 4, feed: 4, d: 4, use: 3, deckLoad: 3, fx: 4, fxp: 6, ip: 4 };
// The version of the files this text is built into. The page script, the worklet file and the engine
// file are fetched one by one, and a browser can hold an old copy of one of them; each says its version
// when sound starts and the page checks that they agree. The build writes rk_sound.h's version here (a
// web test fails if the two differ).
const RK_CORE_VERSION = "0.2.0";
// A short stamp of the build these files came from: the build works it out from the sources and the
// engine file, so two builds with the same version number can still be told apart. The page also puts
// it on the addresses of the worklet and engine files, so a browser cannot hand back an older copy.
// Empty when run straight from the sources.
const RK_BUILD = "5693f94f19";
// A short fingerprint of the parameter numbers this text was built with. Two builds can carry the same
// version and still number the controls differently; the page compares its own with the worklet's.
function rkParamSum() {
  let h = 2166136261;
  for (const name of Object.keys(RK_PARAM).sort()) {
    const text = name + "=" + RK_PARAM[name] + ";";
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return (h >>> 0).toString(16);
}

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
    // quality: "full" (the default) or "light": about half the processor time, for busy pages and old phones.
    this.quality = cfg.quality === "light" || cfg.quality === 1 ? "light" : "full";
    this.engine = this.x.rkw_create(sampleRate, cfg.strips | 0, (cfg.seed >>> 0) || 0, +cfg.deckSeconds || 0, stripDecks >>> 0, this.quality === "light" ? 1 : 0);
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
    this._own = [];          // strip -> true once it has been given an instrument of its own
    this._saidOnce = new Set();
    this.needsCollect = false;
    this._block = -1;        // the length of blockL and blockR; -1 when they must be made again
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
      this._block = -1;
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
  // The same, for mistakes that can come with every note: each one is reported the first time only.
  _once(text) {
    if (this._saidOnce.has(text)) return;
    if (this._saidOnce.size < 256) this._saidOnce.add(text);
    this._problem(text);
  }
  lastError() { return this._cstr(this.x.rk_last_error(this.engine)); }
  version() { return this._cstr(this.x.rk_version()); }

  // ---- content ----
  // channels: one or two Float32Arrays.
  addSample(name, channels, rate) {
    const nch = Math.min(2, channels.length), frames = channels[0].length;
    // Each list is copied across in one go and the engine reads them as they are: this runs between
    // audio blocks, and weaving the two lists together sample by sample took four times as long.
    const p = this.x.malloc(Math.max(1, frames * nch) * 4), ns = this._str(name);
    const put = (src, at) => {   // a second list of another length is cut or filled out with silence
      const m = new Float32Array(this.x.memory.buffer, at, frames);
      if (src.length >= frames) m.set(src.length === frames ? src : src.subarray(0, frames)); else { m.fill(0); m.set(src); }
    };
    put(channels[0], p);
    if (nch > 1) put(channels[1], p + frames * 4);
    const idx = this.x.rkw_sample_add_lists(this.engine, ns, p, nch > 1 ? p + frames * 4 : 0, frames, rate);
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
  useInstrument(strip, inst, time) {
    const slot = this.slot(inst);
    if (slot === -2) { this._once("strip " + strip + ' was asked to use the instrument "' + inst + '", which is not loaded'); return false; }
    if (this.x.rkw_strip_use_instrument(this.engine, strip, slot, time || 0) !== 1) { this._once("strip " + strip + " could not be given that instrument: there is no such strip, or no instrument in that place"); return false; }
    this._own[strip | 0] = true;
    return true;
  }
  collect() { this.x.rk_collect(this.engine); }

  // ---- reels: sound held in memory, for heads and grain voices. reel: 0 to 7 ----
  _reelCheck(ok) { if (!ok) throw new Error("rk-sound: " + this.lastError()); this.needsCollect = true; return true; }
  // An empty reel of `seconds` (up to 360), mono or stereo.
  reelAlloc(reel, seconds, channels) { return this._reelCheck(this.x.rkw_reel_alloc(this.engine, reel | 0, +seconds, channels === 1 ? 1 : 2) === 1); }
  // channels: one or two Float32Arrays at `rate`. minSeconds: make the reel at least this long (room to record).
  reelLoad(reel, channels, rate, minSeconds) {
    const frames = channels[0].length, two = channels.length > 1;
    const p = this.x.malloc(Math.max(1, frames) * 4 * (two ? 2 : 1));
    new Float32Array(this.x.memory.buffer, p, frames).set(channels[0]);
    if (two) new Float32Array(this.x.memory.buffer, p + frames * 4, frames).set(channels[1]);
    const ok = this.x.rkw_reel_load(this.engine, reel | 0, p, two ? p + frames * 4 : 0, frames, rate, +minSeconds || 0) === 1;
    this.x.free(p);
    return this._reelCheck(ok);
  }
  // From the bytes of a WAV file (read by the engine, so the same samples as the native apps get).
  reelLoadWav(reel, bytes, minSeconds) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const p = this.x.malloc(Math.max(1, u8.length));
    new Uint8Array(this.x.memory.buffer, p, u8.length).set(u8);
    const ok = this.x.rkw_reel_load_wav(this.engine, reel | 0, p, u8.length, +minSeconds || 0) === 1;
    this.x.free(p);
    return this._reelCheck(ok);
  }
  // From a sample already loaded, by name.
  reelFromSample(reel, name, minSeconds) {
    const i = this.findSample(name);
    if (i < 0) throw new Error('rk-sound: no sample called "' + name + '"');
    return this._reelCheck(this.x.rkw_reel_from_sample(this.engine, reel | 0, i, +minSeconds || 0) === 1);
  }
  reelFree(reel) { return this._reelCheck(this.x.rkw_reel_free(this.engine, reel | 0) === 1); }
  reelInfo(reel) {
    const frames = this.x.rkw_reel_frames(this.engine, reel | 0);
    return { frames, seconds: frames / this.sampleRate, channels: this.x.rk_reel_channels(this.engine, reel | 0), sampleRate: this.sampleRate };
  }
  // A copy of part of a reel: { channels: [Float32Array, ...], sampleRate }. start and frames in frames.
  reelRead(reel, start, frames) {
    const info = this.reelInfo(reel);
    const from = Math.max(0, Math.min(info.frames, Math.round(start || 0)));
    const n = Math.max(0, Math.min(info.frames - from, frames == null ? info.frames : Math.round(frames)));
    const two = info.channels > 1, p = this.x.malloc(Math.max(1, n) * 4 * (two ? 2 : 1));
    const got = this.x.rkw_reel_read(this.engine, reel | 0, from, p, two ? p + n * 4 : 0, n);
    const channels = [new Float32Array(this.x.memory.buffer, p, got).slice()];
    if (two) channels.push(new Float32Array(this.x.memory.buffer, p + n * 4, got).slice());
    this.x.free(p);
    return { channels, sampleRate: this.sampleRate };
  }
  // The shape of part of a reel, for drawing: `points` pairs of lowest and highest sample (left channel,
  // or the two mixed).
  reelPeaks(reel, start, frames, points) {
    const r = this.reelRead(reel, start, frames), a = r.channels[0], b = r.channels[1], n = a.length, count = Math.max(1, points | 0);
    const out = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      let lo = 0, hi = 0;
      const from = Math.floor((i * n) / count), to = Math.max(from + 1, Math.floor(((i + 1) * n) / count));
      for (let k = from; k < to && k < n; k++) { const v = b ? 0.5 * (a[k] + b[k]) : a[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      out[i * 2] = lo; out[i * 2 + 1] = hi;
    }
    return out;
  }
  // Four numbers the effect in a slot reports for drawing. A head: position (s), loop start (s), loop
  // length (s), recording (0 or 1). Glue: dB of gain reduction.
  insertMeter(bus, slot) { return this.insertMeterInto(bus, slot, [0, 0, 0, 0], 0); }
  // The same four numbers written into a list the caller already has, starting at `at`: the audio
  // thread reads them many times a second and should not make a new list each time.
  insertMeterInto(bus, slot, out, at) {
    const e = this.engine, x = this.x;
    for (let i = 0; i < 4; i++) out[at + i] = x.rk_insert_meter(e, bus, slot | 0, i);
    return out;
  }
  // One call by name, for the messages the page sends: returns its result or throws.
  reelCall(op, args) {
    switch (op) {
      case "alloc": return this.reelAlloc(args[0], args[1], args[2]);
      case "load": return this.reelLoad(args[0], args[1], args[2], args[3]);
      case "wav": return this.reelLoadWav(args[0], args[1], args[2]);
      case "fromSample": return this.reelFromSample(args[0], args[1], args[2]);
      case "free": return this.reelFree(args[0]);
      case "info": return this.reelInfo(args[0]);
      case "read": return this.reelRead(args[0], args[1], args[2]);
      case "peaks": return this.reelPeaks(args[0], args[1], args[2], args[3]);
    }
    throw new Error("rk-sound: no reel call named " + op);
  }

  // ---- commands; times are sample counts on the engine's clock, 0 = now ----
  note(strip, inst, pitch, velocity, start, length, id, pan, send, tune, decay, bright) {
    const slot = this.slot(inst);
    if (slot === -2) { this._once('a note asked for the instrument "' + inst + '", which is not loaded, so it was not played'); return false; }
    if (slot === -1 && !this._own[strip | 0]) this._once("a note was sent to strip " + (strip | 0) + ", which has no instrument of its own: call strip(" + (strip | 0) + ").use(id) first, or name an instrument in the note");
    this.x.rkw_note(this.engine, strip | 0, slot, pitch, velocity, start || 0, length == null ? -1 : length, id >>> 0,
      pan || 0, send == null ? -1 : send, tune || 0, decay || 0, bright == null ? -1 : bright);
    return true;
  }
  noteOff(id, time) { this.x.rkw_note_off(this.engine, id >>> 0, time || 0); }
  noteSet(id, what, value, glide, time) { this.x.rkw_note_set(this.engine, id >>> 0, what, value, glide || 0, time || 0); }
  allNotesOff(strip, time) { this.x.rkw_all_notes_off(this.engine, strip == null ? -1 : strip, time || 0); }
  // Forgets the notes that were sent ahead and have not started, on one strip or (no strip, or -1) on all.
  // Notes already sounding carry on. The engine takes its time here as a whole 64-bit number, which
  // JavaScript writes as 0n: "as soon as possible".
  cancelNotes(strip) {
    if (!this.x.rkw_cancel_notes) { this._once("this engine file is an older one that cannot forget notes sent ahead"); return false; }
    this.x.rkw_cancel_notes(this.engine, strip == null ? -1 : strip, 0);
    return true;
  }
  setParam(target, param, value, time) {
    if (!Number.isFinite(value)) { this._problem("a parameter was given a value that is not a number, and left as it was"); return; }
    this.x.rkw_set_param(this.engine, target, param, value, time || 0);
  }
  // Sends one strip's sound into another (see rk_strip_feed in rk_sound.h).
  stripFeed(from, to, level, time) {
    if (!Number.isFinite(level)) { this._problem("a strip-to-strip level was not a number, and left as it was"); return; }
    if (!this.x.rkw_strip_feed(this.engine, from, to, level, time || 0)) this._problem(`strip ${from} cannot be sent into strip ${to}: a strip cannot feed itself, and both must exist`);
  }
  deck(bus, op, value, time) { this.x.rkw_deck(this.engine, bus, op, value || 0, time || 0); }
  deckLoad(bus, sampleIndex, time) { return this.x.rkw_deck_load(this.engine, bus, sampleIndex, time || 0) === 1; }

  // ---- what is there: every parameter, voice type and effect type, with ranges and descriptions ----
  describeText() { return this._cstr(this.x.rk_describe(this.engine)); }
  describe() { return JSON.parse(this.describeText()); }
  // The tables that turn effect, voice and control names into numbers. They are made the first time a
  // name is used; the audio worklet makes them when it starts, so that no block has to stop and build them.
  prepare() {
    if (this._fx) return;
    const d = this.describe();
    this._fx = new Map();
    for (const fx of d.effects) {
      const params = new Map();
      fx.params.forEach((q, i) => params.set(q.name, i));
      this._fx.set(fx.name, { index: fx.index, params });
    }
    this._vt = new Map();
    for (const v of d.voices.concat(d.builtin || [])) {
      const params = new Map();
      v.params.forEach((q, i) => params.set(q.name, i));
      this._vt.set(v.name, params);
    }
  }
  _effect(name) { this.prepare(); return this._fx.get(name); }
  // Sets one control (by name) of an instrument that uses an added voice type, for the notes sounding
  // and the ones to come. False if the instrument or the control is not known.
  instrumentSet(id, control, value, time) {
    this.prepare();
    const slot = this._ids.get(id), params = this._vt.get(this._types.get(id));
    const i = params ? params.get(control) : undefined;
    if (slot === undefined) { this._problem('no instrument called "' + id + '" is loaded'); return false; }
    if (i === undefined) { this._problem('instrument "' + id + '" has no control called "' + control + '"'); return false; }
    if (!Number.isFinite(value)) { this._problem('"' + control + '" was given a value that is not a number'); return false; }
    this.x.rkw_instrument_set(this.engine, slot, i, value, time || 0);
    return true;
  }
  // Puts an effect type (by name) in one of a bus's slots; null takes it out. bus: a strip number,
  // RK_MASTER or RK_CHAIN. slot: 0 to 3; they run in order.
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
  // blockL and blockR: what was just rendered, as lists of exactly `frames` samples. They are kept from
  // one call to the next and only made again when the length or the engine's memory changes, so a caller
  // that copies a block out many times a second makes no garbage doing it.
  blocks(frames) {
    if (this._block !== frames) {
      this._block = frames;
      this.blockL = new Float32Array(this._heap, this._buf, frames);
      this.blockR = new Float32Array(this._heap, this._buf + this.capacity * 4, frames);
    }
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
  // How many times the engine has had to clear a value that was not a number (the notes sounding then are lost).
  recovered() { return this.x.rk_recovered ? this.x.rk_recovered(this.engine) : 0; }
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
    case "x": c.cancelNotes(m[1]); return true;
    case "p": c.setParam(m[1], m[2], m[3], at(m[4])); return true;
    case "feed": c.stripFeed(m[1], m[2], m[3], at(m[4])); return true;
    case "d": c.deck(m[1], m[2], m[3], at(m[4])); return true;
    case "use": c.useInstrument(m[1], m[2], at(m[3])); return true;
    case "deckLoad": {
      if (m[2] == null) { c.deckLoad(m[1], -1, at(m[3])); return true; }
      const sample = c.findSample(m[2]);
      if (sample < 0) c._once('a deck was asked to play the sample "' + m[2] + '", which is not loaded, so the deck was left as it was');
      else c.deckLoad(m[1], sample, at(m[3]));
      return true;
    }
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
  // "playback" plays past an iPhone's mute switch and stops the visitor's own music; "ambient" mixes with
  // their music and obeys the switch (for a page that only makes small sounds).
  const base = opt.session === "ambient" ? "ambient" : "playback";
  let kind = base;   // "play-and-record" while the page uses the microphone
  const session = () => { try { if (nav && nav.audioSession) nav.audioSession.type = kind; } catch (e) {} };
  const resume = () => {
    if (ctx.state === "running" || ctx.state === "closed") return;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  };
  // An iPhone can bring a page back from another app with the context "running", its clock stopped and no
  // sound (WebKit bugs 263627, 276016, 291892). So when the page comes back, and at the next tap, the clock
  // is watched for a moment. If it has not moved, the context is stopped and started again; if that does
  // not help the page is told, and every tap after that tries again.
  const timer = win && typeof win.setTimeout === "function" ? (fn, ms) => win.setTimeout(fn, ms) : null;
  let watching = false, stuck = false, due = false, gone = false;
  // The page is told when it changes, and always after a restart (it was told one was being tried).
  const say = (now, always) => { if (now !== stuck || always) { stuck = now; if (opt.onstall) opt.onstall(stuck); } };
  const restart = () => {
    try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  };
  const watch = (mayRestart) => {
    if (!timer || watching || gone || ctx.state !== "running") return;
    watching = true;
    const t0 = ctx.currentTime;
    const moved = () => gone || ctx.state !== "running" || ctx.currentTime !== t0;
    timer(() => {
      if (moved()) { watching = false; if (!gone) say(false, !mayRestart); return; }
      timer(() => {
        watching = false;
        if (moved()) { if (!gone) say(false, !mayRestart); return; }
        if (!mayRestart) { say(true); return; }
        if (opt.onstall) opt.onstall("restarting");
        restart();
        // Where only a tap can start sound the context is now honestly suspended, and the next tap starts it.
        timer(() => { if (gone) return; if (ctx.state === "running") watch(false); else say(false, true); }, 150);
      }, 400);
    }, 300);
  };
  let primed = false;
  const gesture = () => {
    session();
    if (stuck) { if (opt.onstall) opt.onstall("restarting"); restart(); if (ctx.state === "running") watch(false); else say(false, true); }
    else if (due) { due = false; watch(true); }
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
    due = true;
    watch(true);
  };
  session();
  const events = ["pointerdown", "pointerup", "touchend", "mousedown", "keydown", "click"];
  for (const ev of events) doc.addEventListener(ev, gesture, { capture: true, passive: true });
  doc.addEventListener("visibilitychange", visible);
  if (win) { win.addEventListener("pageshow", visible); win.addEventListener("focus", visible); }
  return {
    gesture,
    // The microphone asks for "play-and-record"; nothing given puts back the page's own kind.
    session(type) { kind = type || base; session(); },
    dispose() {
      gone = true;
      for (const ev of events) doc.removeEventListener(ev, gesture, { capture: true });
      doc.removeEventListener("visibilitychange", visible);
      if (win) { win.removeEventListener("pageshow", visible); win.removeEventListener("focus", visible); }
    },
  };
}

// ---------------------------------------------------------------------------------------------------
// The house settings of master.colour(): a desk channel pushed a little, into a 15 inch-a-second tape
// machine with a slight drift and no hiss. tapeDrive is the simple tape stage's own default, put back
// when the colour is taken off (a web test checks it against the engine's).
const RK_COLOUR = {
  desk: { drive: 0.3, iron: 0.5, colour: 0.5 },
  machine: { speed: 15, drive: 0.25, bias: 1, bump: 0.5, wobble: 0.08, hiss: 0 },
  tapeDrive: 0.15,
};

// ---------------------------------------------------------------------------------------------------
// "strip.filter.cutoff" or "stripFilterCutoff" -> the name RK_PARAM uses.
const rkParamKey = (name) => String(name).replace(/\.([a-z])/g, (m, c) => c.toUpperCase());
const RK_FILTER_MODE = { off: 0, lp: 1, hp: 2, bp: 3 };
const RK_SEND_TARGET = { delay: 0, reverb: 1, room: 2, chain: 3 };
const rkIsWav = (u8) => u8.length > 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46;
// The sample rate a WAV file says it has, or 0 if it does not say (the engine then reports what is wrong).
function rkWavRate(u8) {
  const u32 = (o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
  for (let pos = 12; pos + 8 <= u8.length;) {
    const size = u32(pos + 4);
    if (u8[pos] === 0x66 && u8[pos + 1] === 0x6d && u8[pos + 2] === 0x74 && u8[pos + 3] === 0x20 && pos + 24 <= u8.length) return u32(pos + 12);
    pos += 8 + size + (size & 1);
  }
  return 0;
}
// quality "auto": "light" on phones and tablets, "full" everywhere else. A browser that says outright
// that it is a mobile one (navigator.userAgentData.mobile) is believed. Otherwise it takes a touch screen
// and a phone or tablet's name in the user agent: an iPad calls itself a Mac, so a Mac with a touch
// screen counts, and Android tablets do not say "mobile" but do say "Android".
function rkPickQuality(quality, nav) {
  if (quality !== "auto") return quality;
  const n = nav || {}, ua = String(n.userAgent || "");
  if (n.userAgentData && n.userAgentData.mobile === true) return "light";
  const named = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle/i.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1);
  return n.maxTouchPoints > 0 && named ? "light" : "full";
}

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
    if (loading) this.rk._after(loading, go); else go();
    return this;
  }
  gain(v, when) { return this._p("stripGain", v, when); }
  pan(v, when) { return this._p("stripPan", v, when); }
  // How long gain and pan take to reach a new value, in seconds (0.005 at first): glide(2).gain(0) is a two-second fade.
  glide(seconds, when) { return this._p("stripGlide", seconds, when); }
  mute(on, when) { return this._p("stripMute", on ? 1 : 0, when); }
  transpose(semitones, when) { return this._p("stripTranspose", semitones, when); }
  // mode: "off", "lp", "hp" or "bp"
  filter(mode, cutoff, res, when) {
    if (cutoff != null) this._p("stripFilterCutoff", cutoff, when);
    if (res != null) this._p("stripFilterRes", res, when);
    const number = mode in RK_FILTER_MODE ? RK_FILTER_MODE[mode] : mode === 0 || mode === 1 || mode === 2 || mode === 3 ? mode : -1;
    if (number < 0) { this.rk._mistake('strip.filter: there is no mode called "' + mode + '" (use "off", "lp", "hp" or "bp"), so the mode was left as it was'); return this; }
    return this._p("stripFilterMode", number, when);
  }
  sends(s, when) {
    if (s.reverb != null) this._p("stripSendReverb", s.reverb, when);
    if (s.room != null) this._p("stripSendRoom", s.room, when);
    if (s.delay != null) this._p("stripSendDelay", s.delay, when);
    if (s.chain != null) this._p("stripSendChain", s.chain, when);   // the send chain: rk.chain
    return this;
  }
  chorus(mode, when) { return this._p("stripChorus", mode | 0, when); }           // 0 off, 1, 2, 3 = both, 4 = string-machine ensemble
  drive(v, when) { return this._p("stripDrive", v, when); }
  grit(rateHz, bits, when) { this._p("stripGritBits", bits || 12, when); return this._p("stripGritRate", rateHz || 0, when); }
  lift(v, when) { return this._p("stripSpeakerLift", v, when); }
  // How much of the sound coming in from outside (rk.input(), rk.microphone()) enters this strip, before
  // its effect slots: strip.listen(1) and a head inserted here can record it.
  listen(level, when) { return this._p("stripInput", level == null ? 1 : level, when); }
  // Sends this strip's sound into another strip as well as to the mix: strip(0).sendTo(3, 0.5). It is
  // taken after this strip's effect slots and before its gain, pan and mute, and arrives before the other
  // strip's effect slots, 32 samples late. Strips can send to each other in a circle. Level 0 stops it.
  sendTo(other, level, when) {
    this.rk._post(["feed", this.index, typeof other === "number" ? other : other.index, level == null ? 1 : level, when]);
    return this;
  }
  note(o) { o.strip = this.index; return this.rk.note(o); }
  allNotesOff(when) { this.rk.allNotesOff(this.index, when); return this; }
  cancelNotes() { this.rk.cancelNotes(this.index); return this; }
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
  // Several controls at once: insert.setAll({ rec: 1, play: 1, length: 2 }).
  setAll(values, when) { for (const name in values) this.set(name, values[name], when); return this; }
  // What the effect reports for drawing, about 30 times a second: fn([a, b, c, d]). A head reports its
  // position, loop start and loop length in seconds and whether it is recording; glue, the dB it is
  // turning the sound down. watch(null) stops.
  watch(fn) { this.rk._watch(this.bus, this.slot, fn); return this; }
}

// A reel: sound held in memory, up to six minutes. Heads play it and record onto it; grain voices play
// from it. rk.reel(0) to rk.reel(7). Every call returns a promise.
class RKReel {
  constructor(rk, index) { this.rk = rk; this.index = index; }
  // An empty reel to record onto.
  alloc(seconds, channels) { return this.rk._call("reel", ["alloc", this.index, +seconds, channels === 1 ? 1 : 2]).then(() => this); }
  // src: the name of a loaded sample, a URL, an ArrayBuffer of file bytes, an AudioBuffer, or
  // { channels: [Float32Array...], sampleRate }. options.minSeconds makes the reel at least that long, so
  // there is room to record after the sound. It is converted to the engine's rate once, here. Live
  // (RKSound), sound at another rate is converted on the page before the audio thread sees it, by the
  // engine's own converter, so the samples are the same and the sound that is playing does not stop. The
  // one exception is a reel made from a loaded sample's name: that is converted on the audio thread.
  async load(src, options) {
    const rk = this.rk, min = (options && options.minSeconds) || 0;
    let s = src;
    if (typeof s === "string" && rk._samples.has(s)) { await rk._samples.get(s); await rk._call("reel", ["fromSample", this.index, s, min]); return this; }
    if (typeof s === "string") s = await rk._fetch(s);
    let converted = null;   // the sound at the engine's rate, where the page had to convert it (see _atEngineRate)
    if (s instanceof ArrayBuffer || ArrayBuffer.isView(s)) {
      const u8 = s instanceof ArrayBuffer ? new Uint8Array(s) : new Uint8Array(s.buffer, s.byteOffset, s.byteLength);
      if (rkIsWav(u8)) {
        converted = await rk._atEngineRate(u8, rkWavRate(u8));
        if (!converted) { await rk._call("reel", ["wav", this.index, u8.slice(), min]); return this; }
      } else s = await rk._decode(u8.slice().buffer);
    }
    if (!converted) {
      if (s && typeof s.getChannelData === "function") {
        const ch = [];
        for (let c = 0; c < Math.min(2, s.numberOfChannels); c++) ch.push(s.getChannelData(c).slice());
        s = { channels: ch, sampleRate: s.sampleRate };
      }
      if (!s || !s.channels || !s.channels.length) throw new Error("rk-sound: reel.load needs a sample's name, a URL, file bytes, an AudioBuffer or { channels, sampleRate }");
      converted = await rk._atEngineRate(s, s.sampleRate);
    }
    // Sound the page converted is its own copy, so it is handed over to the audio thread without being copied again.
    if (converted) await rk._call("reel", ["load", this.index, converted.channels, converted.sampleRate, min], converted.channels.map((c) => c.buffer));
    else await rk._call("reel", ["load", this.index, s.channels, s.sampleRate, min]);
    return this;
  }
  free() { return this.rk._call("reel", ["free", this.index]).then(() => this); }
  // { frames, seconds, channels, sampleRate }; frames is 0 when there is no reel here.
  info() { return this.rk._call("reel", ["info", this.index]); }
  // A copy of part of it (all of it by default), to save or look at: { channels, sampleRate }.
  read(start, seconds) {
    const sr = this.rk.sampleRate || (this.rk.context && this.rk.context.sampleRate) || 48000;
    return this.rk._call("reel", ["read", this.index, Math.round((start || 0) * sr), seconds == null ? null : Math.round(seconds * sr)]);
  }
  // Its shape for drawing: a Float32Array of `points` pairs, lowest and highest sample.
  peaks(points, start, seconds) {
    const sr = this.rk.sampleRate || (this.rk.context && this.rk.context.sampleRate) || 48000;
    return this.rk._call("reel", ["peaks", this.index, Math.round((start || 0) * sr), seconds == null ? null : Math.round(seconds * sr), points || 512]);
  }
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
    this._reels = [];
    this._watchers = new Map();  // "bus:slot" -> function
    this._sampleFrom = new Map();   // sample name -> what it was loaded from
    this._said = new Set();      // mistakes already reported (each kind is reported once)
    this._stripDecks = null;     // the strips that were given a deck, once known
    this._cancels = 0;           // how many times cancelNotes() was called for every strip,
    this._stripCancels = [];     // and for each strip: a note waiting for its instrument checks these before it plays
    this.presets = new Map();    // id -> the loaded preset object
    this.presetBase = "";
    const rk = this;
    const set = (name, v, when) => { if (v != null) rk._post(["p", RK_MASTER, RK_PARAM[name], v, when]); };
    const colour = { desk: null, machine: null };   // the effects master.colour() has put in
    let tapeDrive = null;                             // the simple tape stage's drive, as the page last asked for it
    this.master = {
      gain(v, when) { set("masterGain", v, when); return this; },
      profile(name, when) {   // "headphones" or "speaker"
        if (name !== "speaker" && name !== "headphones") { rk._mistake('master.profile: there is no profile called "' + name + '" (use "headphones" or "speaker"), so it was left as it was'); return this; }
        set("masterProfile", name === "speaker" ? 1 : 0, when); return this;
      },
      tempo(bpm, when) { set("masterTempo", bpm, when); return this; },
      // The simple tape stage. While master.colour() has its tape machine in, the drive asked for here is
      // remembered and not applied (two tapes in a row is too much); wow and flutter always are.
      tape(o, when) {
        if (o.drive != null) tapeDrive = o.drive;
        if (!colour.machine) set("tapeDrive", o.drive, when);
        set("tapeWow", o.wow, when); set("tapeFlutter", o.flutter, when); return this;
      },
      // The whole "desk and tape" master bus in one call: a desk channel, then a reel-to-reel tape machine,
      // in the master's last two effect places (2 and 3), taking the place of the simple tape stage.
      //   rk.master.colour()                                            the house settings (RK_COLOUR)
      //   rk.master.colour({ desk: { drive: 0.5 }, machine: { speed: 7.5, hiss: 0.1 } })   anything left out is the house setting
      //   rk.master.colour({ machine: false })                          the desk alone
      //   rk.master.colour(false)                                       off: the simple tape stage, as the page last set it
      // The tape machine holds its level as it is pushed, so the mix stays about as loud (see the README for the measured figures).
      colour(o, when) {
        const want = o === false ? { desk: false, machine: false } : (o || {});
        const put = (key, slot) => {
          const values = want[key];
          if (values === false) { if (colour[key]) { colour[key].remove(when); colour[key] = null; } return; }
          if (!colour[key]) colour[key] = rk._insert(RK_MASTER, key, when, slot);
          colour[key].setAll(Object.assign({}, RK_COLOUR[key], values && typeof values === "object" ? values : null), when);
        };
        put("desk", 2); put("machine", 3);
        set("tapeDrive", colour.machine ? 0 : (tapeDrive != null ? tapeDrive : RK_COLOUR.tapeDrive), when);
        return this;
      },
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
      // How much of the sound coming in from outside goes straight to the mix (1 by default; 0 to hear it
      // only through the strips that listen to it).
      inputLevel(v, when) { set("inputLevel", v, when); return this; },
      // Where outside audio fed to the send input goes: "delay", "reverb", "room" or "chain".
      sendTarget(name, when) {
        if (!(name in RK_SEND_TARGET)) { rk._mistake('master.sendTarget: there is no target called "' + name + '" (use "delay", "reverb", "room" or "chain"), so it was left as it was'); return this; }
        set("extSendTarget", RK_SEND_TARGET[name], when); return this;
      },
      // Puts an effect type in one of the master's slots (0 to 3), before the deck, tape and compressor.
      insert(effect, when, slot) { return rk._insert(RK_MASTER, effect, when, slot); },
    };
    // The send chain: up to four effects in a row that every strip can send to, strip.sends({ chain: 0.4 }).
    // What comes out of the last one goes back into the mix, before the master's own effects, so it is
    // glued to the rest by the tape and the compressor. A chain with nothing in it returns nothing.
    //   rk.chain.insert("machine"); rk.chain.insert("tank", null, 1).set("decay", 4);
    // An effect with a `mix` control starts here at mix 1 (only the effect is heard), as a send wants.
    this.chain = {
      level(v, when) { set("chainLevel", v, when); return this; },
      insert(effect, when, slot) { return rk._insert(RK_CHAIN, effect, when, slot); },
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
  // A mistake in a call that the page side can see for itself (a strip that is not there, a word that is
  // not in the list, a value that is not a number). The page is told through onerror, once for each kind,
  // however many times it is made: a sequencer repeating one mistake should not flood the page.
  _mistake(text) {
    if (this._said.has(text)) return;
    if (this._said.size < 200) this._said.add(text);
    this._problems(["rk-sound: " + text]);
  }
  // Runs fn once something that is loading has arrived (and not at all if it failed, or the engine has gone).
  _after(loading, fn) { loading.then(() => { if (!this._gone) fn(); }, () => {}); }
  // A command's time must be a number. A note with a time that is not one is not played; anything else
  // (a setting, a note-off) happens now, so nothing is left hanging. Either way the page is told.
  _timeOk(m) {
    const at = RK_WHEN_INDEX[m[0]], when = m[at];
    if (when == null || Number.isFinite(+when)) return true;
    if (m[0] === "n") { this._mistake("a note was given a time (when) that is not a number, so it was not played"); return false; }
    this._mistake("a call was given a time (when) that is not a number, so it was done at once");
    m[at] = undefined;
    return true;
  }
  _stripOk(i) {
    if (!this.strips || (Number.isInteger(+i) && +i >= 0 && +i < this.strips)) return true;
    this._mistake("there is no strip " + i + ": this engine has strips 0 to " + (this.strips - 1));
    return false;
  }
  // Sound to go into a reel, at `rate`. Live, RKSound turns it into sound at the engine's rate here on
  // the page and returns that; null means it can go to the engine as it is.
  _atEngineRate(sound, rate) { return null; }

  // A reel by number, 0 to 7: rk.reel(0).alloc(8), rk.reel(1).load("breaks/one.wav").
  reel(i) { return this._reels[i] || (this._reels[i] = new RKReel(this, i | 0)); }
  _watch(bus, slot, fn) {
    const key = bus + ":" + slot;
    if (fn) this._watchers.set(key, fn); else this._watchers.delete(key);
    this._watchChanged(bus, slot, !!fn);
  }
  _watched(list) {
    for (const w of list || []) { const fn = this._watchers.get(w[0] + ":" + w[1]); if (fn) fn(w.slice(2)); }
  }

  nextId() { this._id = (this._id % 0x7fffffff) + 1; return this._id; }
  strip(i) { this._stripOk(i); return this._strips[i] || (this._strips[i] = new RKStrip(this, i)); }
  // bus: "master" (or nothing), or the number of a strip that was given a deck.
  deck(bus) {
    const b = bus == null || bus === "master" ? RK_MASTER : bus;
    if (b !== RK_MASTER && this._stripDecks && !this._stripDecks.includes(+b)) this._mistake("strip " + b + " has no deck: ask for one when the engine is made, with stripDecks: [" + b + "]");
    if (!this._decks.has(b)) this._decks.set(b, new RKDeck(this, b));
    return this._decks.get(b);
  }

  // Plays a note. o: { strip, instrument, pitch, velocity, when, duration, id, pan, send, tune, decay, bright }
  //   instrument: an id; leave it out for the strip's own.  pitch: MIDI note number (a kit: the pad).
  //   duration: seconds; leave it out to hold (give an id and call noteOff) or for one-shot drums.
  // A value that is not a number is not passed on: the note is not played if it is the pitch, the
  // velocity or the duration, and plays without it if it is one of the others. The page is told.
  note(o) {
    const pitch = o.pitch == null ? 60 : o.pitch, velocity = o.velocity == null ? 0.8 : o.velocity;
    if (!this._stripOk(o.strip | 0)) return o.id;
    if (!Number.isFinite(+pitch) || !Number.isFinite(+velocity)) { this._mistake("a note's pitch or velocity was not a number, so it was not played"); return o.id; }
    let duration = o.duration;
    if (duration === Infinity) duration = undefined;   // for ever: the same as leaving it out
    else if (duration != null && !Number.isFinite(+duration)) { this._mistake("a note's duration was not a number, so it was not played"); return o.id; }
    else if (duration < 0) { this._mistake("a note's duration was less than nothing; it was played as short as a note can be"); duration = 0; }
    const m = ["n", o.strip | 0, o.instrument == null ? -1 : o.instrument, pitch, velocity, o.when, duration, o.id | 0, o.pan, o.send, o.tune, o.decay, o.bright];
    for (let i = 8; i < 13; i++) if (m[i] != null && !Number.isFinite(+m[i])) { this._mistake("a note's " + ["pan", "send", "tune", "decay", "bright"][i - 8] + " was not a number, and was left out"); m[i] = undefined; }
    // An instrument that is still loading: the note waits for it, and plays when it arrives if that is soon.
    const loading = typeof o.instrument === "string" ? this._loading.get(o.instrument) : null;
    if (loading) {
      const asked = this._clock(), strip = m[1], mark = this._cancels + (this._stripCancels[strip] || 0);
      this._after(loading, () => { if (this._cancels + (this._stripCancels[strip] || 0) === mark) this._held(m, asked); });   // unless cancelNotes() came meanwhile
    } else this._post(m);
    return o.id;
  }
  // A note that waited for its instrument to load. Offline it plays unless its time is long past.
  _clock() { return this.now(); }
  _held(m, asked) { if (!(m[5] > 0) || m[5] > this.now() - 0.25) this._post(m); }
  noteOff(id, when) { this._post(["o", id, when]); }
  // what: "pitch" (MIDI note number) or "gain" (1 = unchanged); glides over `glide` seconds.
  noteSet(id, what, value, glide, when) {
    if (!(what in RK_NOTE_SET)) { this._mistake('noteSet: there is nothing called "' + what + '" to set on a note (use "pitch" or "gain")'); return; }
    if (!Number.isFinite(+value)) { this._mistake("noteSet was given a value that is not a number, and the note was left as it was"); return; }
    this._post(["s", id, RK_NOTE_SET[what], value, glide, when]);
  }
  allNotesOff(strip, when) { this._post(["a", strip == null ? -1 : strip, when]); }
  // Forgets every note that was sent ahead (given a `when` still to come, or waiting for its instrument to
  // load) and has not started: on one strip, or with no strip on all of them. For a stop button on a page
  // that plans ahead. Notes already sounding carry on; allNotesOff() stops those. Settings sent ahead stay.
  cancelNotes(strip) {
    const s = strip == null ? -1 : strip | 0;
    if (s < 0) this._cancels++; else this._stripCancels[s] = (this._stripCancels[s] || 0) + 1;
    this._post(["x", s]);
  }
  // Any parameter by name: "strip.filter.cutoff" as describe() lists it, or "stripFilterCutoff".
  // strip: a strip number, for strip parameters.
  param(name, value, strip, when) {
    const key = rkParamKey(name);
    if (!(key in RK_PARAM)) throw new Error("rk-sound: no parameter called " + name);
    const onStrip = key.indexOf("strip") === 0;
    if (onStrip && strip == null) this._mistake('param("' + name + '") sets a strip and was not told which, so it set strip 0: give the strip number after the value');
    else if (onStrip) this._stripOk(strip);
    this._post(["p", onStrip ? strip | 0 : RK_MASTER, RK_PARAM[key], +value, when]);
    return this;
  }
  // Sets one control of an instrument that uses an added voice type (see describe().voices), for the
  // notes sounding and the ones to come: rk.setInstrument("west-pluck", "fold", 0.8). Like a norns
  // engine command. Loading the instrument again puts back the values in its file.
  setInstrument(id, control, value, when) {
    const m = ["ip", String(id), String(control), +value, when];
    const loading = this._loading.get(id);
    if (loading) this._after(loading, () => this._post(m)); else this._post(m);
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
    let id, text;
    try {
      if (typeof obj === "string") { text = obj; id = JSON.parse(obj).id; } else { id = obj.id; text = JSON.stringify(obj); }
    } catch (e) {
      // Said through the promise alone, like every other loading error.
      return Promise.reject(new Error(typeof obj === "string" ? "rk-sound: loadInstrument was given text that is not JSON (" + e.message + ")" : "rk-sound: loadInstrument needs an instrument object, or one as JSON text"));
    }
    const p = this._call("inst", [text]);
    if (id == null) return p;   // the engine refuses it by name
    this._loading.set(id, p);
    const done = () => { if (this._loading.get(id) === p) this._loading.delete(id); };
    p.then(done, done);
    return p;
  }
  // src: a URL, an ArrayBuffer of file bytes, an AudioBuffer, or { channels: [Float32Array...], sampleRate }.
  // WAV files go to the engine untouched (the same samples as the native apps); other formats are decoded
  // by the browser.
  // A name can be loaded once: asking again gives back the first sound. If the second ask names a
  // different sound, the page is told, because the engine cannot swap a sample for another.
  loadSample(name, src) {
    if (this._samples.has(name)) {
      if (this._sampleFrom.get(name) !== src) this._mistake('a sample called "' + name + '" is already loaded, and a sample cannot be replaced: the new sound was not loaded. Give it another name');
      return this._samples.get(name);
    }
    this._sampleFrom.set(name, src);
    const p = (async () => {
      let s = src;
      if (typeof s === "string") s = await this._fetch(s);
      if (s instanceof ArrayBuffer || ArrayBuffer.isView(s)) {
        const u8 = s instanceof ArrayBuffer ? new Uint8Array(s) : new Uint8Array(s.buffer, s.byteOffset, s.byteLength);
        if (rkIsWav(u8)) return this._call("wav", [name, u8.slice()]);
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
    p.catch(() => { this._samples.delete(name); this._sampleFrom.delete(name); });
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
  // quality ("full", the default, or "light": about half the processor time, with less protection against
  // false tones on very high notes; pick it for busy pages and old phones; or "auto": light on phones and
  // tablets, full elsewhere),
  // lateLimit (seconds, 0.15 by default: a note asked for at a time more than this far in the past is
  // dropped, not played late; 0 or Infinity plays every note however late. Notes with no time are
  // never late. Late settings and note-offs are never dropped: they happen at once),
  // latencyHint and sampleRate (for the AudioContext made here; "interactive" and the device's own rate
  // by default), onerror (the same as setting rk.onerror straight away),
  // env ({ window, document, navigator }, for tests).
  constructor(options) {
    super();
    const o = options || {};
    this.env = o.env || { window: globalThis.window, document: globalThis.document, navigator: globalThis.navigator };
    this.base = o.baseUrl || RK_BASE;
    this.presetBase = o.presetBase || this.base + "presets/";
    this.onerror = o.onerror || null;
    this.latency = 0;            // seconds between a note's time and when it leaves the engine
    this.onmeter = null;         // set to (m) => {} and call meter(seconds): m = { strips: [...], master, reduction, voices, dropped, recovered }
    this._tape = null;           // how the tape was running when last heard from: { at, lag, speed }
    this.onstart = null;         // called each time sound actually starts running
    this.onstop = null;          // called when sound has stopped though the browser says it is running (see stalled)
    this.stalled = false;        // true while the audio clock is stuck; a tap tries to restart it
    this._mics = 0;
    this._restarting = false;
    this.failed = null;          // why there is no sound, once it is known there will be none (the text onerror was given)
    this.closed = false;         // true after close()
    this.lateDropped = 0;        // notes dropped so far for being late (see lateLimit)
    this.eventsDropped = 0;      // notes and changes the engine lost so far because its list of things to come was full
    this.recovered = 0;          // times so far the engine had to clear a value that was not a number, dropping the notes then sounding
    this.strips = o.strips > 0 ? Math.min(8, o.strips | 0) : 5;
    this._stripDecks = (o.stripDecks || []).map(Number);
    this._quality = rkPickQuality(o.quality, this.env.navigator);
    this._lateLimit = o.lateLimit >= 0 ? +o.lateLimit : 0.15;
    this._gone = null;           // why calls can no longer be answered: the engine failed or was closed
    this._ready = false;
    this._queue = [];
    this._queued = new Map();   // a waiting setting -> its place in the queue
    this._missed = [];
    this._pending = new Map();  // calls the worklet has not answered yet
    this._waiting = new Set();  // fetches and decodes under way
    this._counts = {};          // late notes and lost events not yet reported
    this._inputs = [];
    this._seq = 1;
    this._node = new Promise((res, rej) => { this._gotNode = res; this._noNode = rej; });
    this._node.catch(() => {});
    const win = this.env.window || {}, AC = win.AudioContext || win.webkitAudioContext;
    let problem = null;
    this._ownContext = !o.context;
    this.context = o.context || null;
    if (!this.context) {
      if (!AC) problem = "this browser has no Web Audio";
      else {
        const init = { latencyHint: o.latencyHint || "interactive" };
        if (o.sampleRate) init.sampleRate = o.sampleRate;
        try { this.context = new AC(init); } catch (e) { problem = "the browser would not open an audio output (" + (e && e.message || e) + ")"; }
      }
    }
    this._onState = () => this._stateChanged();
    if (this.context) {
      this.unlocker = rkInstallUnlock(this.context, this.env, { pauseWhenHidden: o.pauseWhenHidden, session: o.session, onstall: (stuck) => this._stalled(stuck) });
      this.context.addEventListener("statechange", this._onState);
    } else this.unlocker = { gesture() {}, session() {}, dispose() {} };
    // Resolves to this engine once it can play. If it cannot start (a file did not arrive, the browser
    // lacks something, the files are from different builds), it rejects with a plain reason, onerror is
    // given the same text, rk.failed holds it, and every load already asked for or asked for later
    // rejects with it too.
    this.ready = this._start(o, problem);
    this.ready.catch(() => {});   // the page has been told through onerror; it need not also catch this
  }
  static start(options) { return new RKSound(options); }
  static create(options) { return new RKSound(options).ready; }

  async _start(o, problem) {
    try {
      await null;   // a failure is never reported before the page has had its chance to set onerror
      if (problem) throw new Error(problem);
      return await this._boot(o);
    } catch (e) {
      throw this._fail(new Error("rk-sound: the sound engine did not start: " + String(e && e.message || e).replace(/^rk-sound: /, "")));
    }
  }
  async _boot(o) {
    const ctx = this.context, win = this.env.window;
    if (typeof WebAssembly !== "object" || typeof WebAssembly.Module !== "function") throw new Error("WebAssembly is turned off in this browser");
    if (!ctx.audioWorklet || typeof ctx.audioWorklet.addModule !== "function" || !win.AudioWorkletNode) throw new Error("this browser gives the page no AudioWorklet (that needs an https or localhost page, and a browser from 2020 or later)");
    // The build's stamp goes on both addresses, so a browser cannot answer with a copy kept from an older build.
    const stamp = RK_BUILD ? "?v=" + RK_BUILD : "";
    const wasmUrl = this.base + "rk-sound.wasm" + stamp, workletUrl = this.base + "rk-processor.js" + stamp;
    const [bytes] = await Promise.all([
      o.wasm ? Promise.resolve(o.wasm) : this._fetch(wasmUrl),
      Promise.resolve().then(() => ctx.audioWorklet.addModule(workletUrl)).catch((e) => { throw new Error("could not load " + workletUrl + " (" + (e && e.message || e) + ")"); }),
    ]);
    if (this._gone) throw new Error(this._gone);
    if (!(bytes instanceof WebAssembly.Module)) {
      // A server that answers a missing file with a web page (many do) would otherwise give an error about "magic words".
      const u8 = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (u8.length < 8 || u8[0] !== 0 || u8[1] !== 0x61 || u8[2] !== 0x73 || u8[3] !== 0x6d) throw new Error((o.wasm ? "the engine file given" : wasmUrl) + " is not the engine file (the server sent something else, such as a web page)");
    }
    this._wasm = bytes;
    const node = this.node = new win.AudioWorkletNode(ctx, "rk-sound", {
      numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2],
      processorOptions: { wasm: bytes, config: { strips: o.strips, seed: o.seed, deckSeconds: o.deckSeconds, stripDecks: o.stripDecks, quality: this._quality, lateLimit: this._lateLimit } },
    });
    await new Promise((res, rej) => {
      this._booting = { res, rej };
      node.port.onmessage = (e) => this._onMessage(e.data);
      // Before the engine is ready this means it could not start. After, it means the audio thread has stopped calling it.
      node.onprocessorerror = () => {
        if (this._booting) this._booting.rej(new Error("the audio worklet failed to start"));
        else this._fail(new Error("rk-sound: the sound engine has stopped after an error on the audio thread. Reload the page to get sound back"));
      };
    });
    node.connect(o.destination || ctx.destination);
    this._gotNode(node);
    this._ready = true;
    this._stateChanged();
    return this;
  }
  // Sound cannot start, or has stopped for good: everything that is waiting is told why, and so is the page.
  // Returns the error to reject with. After close() nothing is reported.
  _fail(e) {
    if (this._gone) return new Error(this._gone);
    const text = String(e && e.message || e);
    this.failed = /^rk-sound: /.test(text) ? text : "rk-sound: " + text;
    this._shut(this.failed);
    this._problems([this.failed]);
    return new Error(this.failed);
  }
  // Ends everything that waits on the engine and lets the worklet go.
  _shut(why) {
    this._gone = why;
    this._ready = false;
    const error = () => new Error(why);
    this._noNode(error());
    if (this._booting) { const b = this._booting; this._booting = null; b.rej(error()); }
    for (const p of this._pending.values()) p.reject(error());
    this._pending.clear();
    for (const reject of [...this._waiting]) reject(error());
    this._waiting.clear();
    this._queue = []; this._queued.clear(); this._missed = [];
    for (const kind in this._counts) if (this._counts[kind].timer) clearTimeout(this._counts[kind].timer);
    this._counts = {};
    this._dropHelper();
    const node = this.node;
    if (node) {
      try { node.port.postMessage(["close"]); } catch (e) {}   // the worklet frees the engine and stops
      try { node.disconnect(); } catch (e) {}
      node.port.onmessage = null;
      node.onprocessorerror = null;
    }
  }
  _onMessage(m) {
    if (m[0] === "ready") {
      const boot = this._booting;
      if (!boot) return;
      this._booting = null;
      this.latency = m[1] / this.context.sampleRate; this.version = m[2]; this.strips = m[3]; this._info = JSON.parse(m[4]); this.quality = m[5];
      // The three files are fetched one by one and a browser can keep an old copy of any of them. Old and
      // new together fail in ways that say nothing (a call that never answers, a control that sets another).
      const mixed = rkBuildsDiffer(RK_VERSION, m[6], m[2], m[7], this._info, m[8]);
      if (mixed) boot.rej(new Error(mixed)); else boot.res();
    }
    else if (m[0] === "failed") { if (this._booting) this._booting.rej(new Error(m[1])); }
    else if (m[0] === "tape") this._tape = { at: m[1], lag: m[2], speed: m[3] };
    else if (m[0] === "tick") { if (this.ontick) this.ontick(m[1]); }
    else if (m[0] === "done") {
      const p = this._pending.get(m[1]);
      this._pending.delete(m[1]);
      if (p) { if (m[3]) p.reject(new Error(m[3])); else p.resolve(m[2]); }
    } else if (m[0] === "meter") {
      this._watched(m[6]);
      if (this.onmeter) this.onmeter({ strips: m[1], master: m[2], reduction: m[3], voices: m[4], dropped: m[5], recovered: m[7] });
    }
    else if (m[0] === "problems") this._problems(m[1]);
    else if (m[0] === "counts") { if (m[1]) this._count("late", m[1]); if (m[2]) this._count("lost", m[2]); if (m[3]) this._count("cleared", m[3]); }
    else if (m[0] === "error") this._problems(["rk-sound: the sound engine hit an error and left a moment of silence (" + m[1] + ")" + (m[2] > 1 ? "; this happened " + m[2] + " times" : "")]);
    else if (m[0] === "stopped") this._fail(new Error("rk-sound: the sound engine has stopped: it failed " + m[2] + " times in a row (" + m[1] + "). Reload the page to get sound back"));
  }
  // Late notes and lost events are counted, and the page is told how many at most once a second.
  _count(kind, n) {
    if (kind === "late") this.lateDropped += n; else if (kind === "lost") this.eventsDropped += n; else this.recovered += n;
    const c = this._counts[kind] || (this._counts[kind] = { n: 0, timer: null, soon: false, last: -Infinity });
    c.n += n;
    if (c.timer || c.soon) return;
    const say = () => {
      c.timer = null; c.soon = false;
      const k = c.n;
      if (!k || this._gone) return;
      c.n = 0; c.last = Date.now();
      this._problems([kind === "cleared"
        ? "rk-sound: the engine cleared a bad value" + (k === 1 ? "" : " " + k + " times") + "; sounding notes were dropped"
        : kind === "late"
        ? "rk-sound: " + k + (k === 1 ? " late note was" : " late notes were") + " dropped (by the time " + (k === 1 ? "it" : "each") + " could be played, its time was more than " + this._lateLimit + " s in the past; see lateLimit)"
        : "rk-sound: " + k + (k === 1 ? " scheduled note or change was" : " scheduled notes or changes were") + " lost: the engine's list of things to come was full"]);
    };
    // The first is said as soon as this turn of the page's work is over, so that drops counted one by one
    // in the same moment (a dozen taps let go together) are said as one number.
    const wait = c.last + 1000 - Date.now();
    if (wait <= 0) { c.soon = true; Promise.resolve().then(say); } else c.timer = setTimeout(say, wait);
  }
  get running() { return this._ready && !this.stalled && this.context.state === "running"; }
  // Everything that can be set, once ready: { params: [{ name, on, def, min, max, unit }], voices: [{ name,
  // about, params }], effects: [{ name, about, params }] }. Ranges and descriptions come from the engine.
  describe() { return this._info || null; }
  // The time to count from. It is the context's clock until speed() is used; then it is a place on the tape,
  // which stands still while the tape does. Times given to notes and settings are on this clock.
  now() { return this.context ? this.context.currentTime - this.lag : 0; }
  // Seconds the tape has fallen behind the context's clock (below 0 when it has run ahead), and its speed now.
  get lag() { const t = this._tape; return t ? t.lag + (this.context.currentTime - t.at) * (1 - t.speed) : 0; }
  get tapeSpeed() { return this._tape ? this._tape.speed : 1; }
  // Runs the finished sound like a tape at `rate` times its speed, 0 (stopped) to 2. Everything bends together:
  // pitch, time, notes already ringing, echo and reverb. glide: how slowly it gets there, in seconds.
  // Plan notes against now() and they keep to the tape. In the browser only, not in RKOffline.
  speed(rate, glide) { if (!this._alive()) return; this._whenNode((n) => n.port.postMessage(["speed", rate, glide == null ? 0.05 : glide])); }
  // Seconds from a note's `when` to the moment it leaves the speaker: the engine's own delay (rk.latency)
  // plus what the browser says its buffer adds (baseLatency) and what the device adds (outputLatency:
  // tens of milliseconds on a phone, 150 or more on Bluetooth headphones). To draw something in time with
  // a note, draw it when now() reaches when + rk.outputLatency. Read it each time: it changes when
  // headphones are connected. A browser that does not report a part has it counted as 0, so there the
  // figure is too small. It is for the tape at normal speed (see speed()).
  get outputLatency() {
    const c = this.context || {}, part = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
    return this.latency + part(c.baseLatency) + part(c.outputLatency);
  }
  // How late a note may be and still play, in seconds (see the options). Can be changed at any time.
  get lateLimit() { return this._lateLimit; }
  set lateLimit(seconds) {
    this._lateLimit = seconds >= 0 ? +seconds : 0.15;
    if (!this._gone) this._whenNode((n) => n.port.postMessage(["late", this._lateLimit]));
  }
  // Call from a tap or key handler if you want to start sound yourself; taps anywhere do it anyway.
  unlock() { this.unlocker.gesture(); return this.ready; }

  // After close() every call says so. After a failed start they do nothing: the page has been told once.
  _alive() {
    if (this.closed) throw new Error(this._gone);
    return !this._gone;
  }
  _post(m) {
    if (!this._alive() || !this._timeOk(m)) return;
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
  // A note that waited for its instrument to load. One with a time goes on to the audio thread, which
  // drops it if that time is too long past. One asked for "now" plays if the wait was short; after a long
  // wait it is dropped, or every tap made while a kit was downloading would sound at once when it arrived.
  // The wait is measured on the context's clock, which keeps going when the tape is slowed or stopped.
  _clock() { return this.context ? this.context.currentTime : 0; }
  _held(m, asked) {
    const late = this._lateLimit > 0 && this._lateLimit < Infinity;
    if (late && !(m[5] > 0) && this.running && this._clock() - asked > this._lateLimit) { this._count("late", 1); return; }
    this._post(m);
  }
  _stateChanged() {
    if (!this.running) return;
    const now = this.now(), port = this.node.port;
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
    if (this.onstart && !this.stalled && !this._restarting) this.onstart();   // during a restart, onstart waits until the clock is seen to move
  }
  // The audio clock stopped though the context says "running", or started again.
  _stalled(state) {
    if (this._gone) return;
    if (state === "restarting") { this._restarting = true; return; }   // the context is being stopped and started: say nothing yet
    const back = !state && (this.stalled || this._restarting);
    this._restarting = false;
    if (state && !this.stalled) {
      this.stalled = true;
      if (this.onstop) this.onstop();
      this._problems(["rk-sound: sound has stopped although the browser says it is running (an iPhone back from another app can do this). The next tap tries to start it again"]);
    } else if (!state) {
      this.stalled = false;
      if (back && this._ready && this.context.state === "running" && this.onstart) this.onstart();
    }
  }
  // A call the worklet answers. It rejects at once if the engine has failed or been closed, and is
  // rejected if that happens while it waits.
  _call(type, args, transfer) {
    if (this._gone) return Promise.reject(new Error(this._gone));
    return new Promise((resolve, reject) => {
      const id = this._seq++;
      this._pending.set(id, { resolve, reject });
      this._node.then((node) => { if (this._pending.has(id)) node.port.postMessage([type, id].concat(args), transfer || []); }, () => {});
    });
  }
  // The same for work done on the page (a fetch, a decode).
  _track(start) {
    if (this._gone) return Promise.reject(new Error(this._gone));
    return new Promise((resolve, reject) => {
      this._waiting.add(reject);
      let work;
      try { work = Promise.resolve(start()); } catch (e) { work = Promise.reject(e); }
      work.then((v) => { this._waiting.delete(reject); resolve(v); }, (e) => { this._waiting.delete(reject); reject(e); });
    });
  }
  _whenNode(fn) { this._node.then(fn, () => {}); }
  _fetch(url) { return this._track(() => rkFetch((u) => this.env.window.fetch(u), url)); }
  _decode(buffer) { return this._track(() => this.context.decodeAudioData(buffer)); }

  // Sound for a reel at a rate that is not the context's is converted here, on the page, by a second
  // small engine made from the same engine file: it loads the sound into a reel of its own, which
  // converts it, and the result is read back and sent to the audio thread already at its rate. The
  // samples are the ones the audio thread's engine would have made, and the sound that is playing does not stop
  // while a long file is converted (the page itself is busy for that time).
  async _atEngineRate(sound, rate) {
    await this._node;
    if (rate === this.context.sampleRate || !(rate > 0)) return null;   // nothing to convert; or no rate, and the engine says what is wrong
    const core = await this._helper();
    try {
      if (ArrayBuffer.isView(sound)) core.reelLoadWav(0, sound, 0);
      else core.reelLoad(0, sound.channels.slice(0, 2), rate, 0);
      return core.reelRead(0);
    } finally {
      // Empty the helper so it holds nothing between uses: the free takes effect in a rendered block.
      try { core.reelFree(0); core.render(128); core.collect(); } catch (e) {}
      this._restHelper();
    }
  }
  async _helper() {
    if (this._helperTimer) { clearTimeout(this._helperTimer); this._helperTimer = null; }
    if (!this._helperCore) {
      if (!this._module) this._module = this._wasm instanceof WebAssembly.Module ? Promise.resolve(this._wasm) : WebAssembly.compile(this._wasm);
      const module = await this._module;
      if (this._gone) throw new Error(this._gone);
      if (!this._helperCore) this._helperCore = new RKCore(module, this.context.sampleRate, { strips: 1, quality: this._quality });
    }
    return this._helperCore;
  }
  // The helper is kept for ten seconds in case more sound follows (a set of slices), then let go. One
  // that grew large converting a long file is let go at once, so its memory comes back.
  _restHelper() {
    const core = this._helperCore;
    if (!core) return;
    if (this._helperTimer) clearTimeout(this._helperTimer);
    if (this._gone || core.x.memory.buffer.byteLength > 96 * 1048576) this._dropHelper();
    else this._helperTimer = setTimeout(() => this._dropHelper(), 10000);
  }
  _dropHelper() {
    if (this._helperTimer) { clearTimeout(this._helperTimer); this._helperTimer = null; }
    if (this._helperCore) { try { this._helperCore.destroy(); } catch (e) {} this._helperCore = null; }
  }

  // Sends meter readings to this.onmeter every `seconds` (0 turns them off).
  meter(seconds) { if (!this._alive()) return; this._meterOn = seconds > 0; this._whenNode((n) => n.port.postMessage(["meter", seconds || 0])); }
  _watchChanged(bus, slot, on) {
    if (!this._alive()) return;
    if (on && !this._meterOn) this.meter(1 / 30);
    this._whenNode((n) => n.port.postMessage(["watch", bus, slot, on]));
  }
  // Calls this.ontick(time) from the audio thread's own clock every `seconds` (0 stops). Unlike a page
  // timer it keeps its pace when the page is in the background. The script clock runs on it.
  tick(seconds) { if (!this._alive()) return; this._whenNode((n) => n.port.postMessage(["tick", seconds || 0])); }
  // Asks for the microphone and brings it in as outside sound. options: strip (a strip that should
  // listen to it, for a head there to record), monitor (true to also hear it straight in the mix),
  // level, constraints (extra getUserMedia audio settings). The browser's own echo cancelling, noise
  // suppression and automatic gain are turned off, so what is recorded is what came in.
  // Resolves to { stream, node, stop() }.
  async microphone(options) {
    if (this._gone) throw new Error(this._gone);
    const o = options || {}, nav = this.env.navigator;
    if (!nav || !nav.mediaDevices || !nav.mediaDevices.getUserMedia) throw new Error("rk-sound: this browser gives pages no microphone");
    this.unlocker.session("play-and-record");
    this._mics++;
    const letGo = () => { if (--this._mics <= 0) { this._mics = 0; this.unlocker.session(null); } };   // back to playing only: an iPhone leaves its call-style output
    try { return await this._microphone(o, nav, letGo); } catch (e) { letGo(); throw e; }
  }
  async _microphone(o, nav, letGo) {
    const audio = Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, o.constraints || {});
    const stream = await nav.mediaDevices.getUserMedia({ audio });
    if (this._gone) { for (const t of stream.getTracks()) t.stop(); throw new Error(this._gone); }
    const source = this.context.createMediaStreamSource(stream), node = this.input(0);
    if (o.level != null) node.gain.value = o.level;
    source.connect(node);
    this.master.inputLevel(o.monitor ? 1 : 0);
    if (o.strip != null) this.strip(o.strip).listen(1);
    let stopped = false;
    return { stream, node, stop: () => { if (stopped) return; stopped = true; source.disconnect(); for (const t of stream.getTracks()) t.stop(); letGo(); } };
  }
  // A node to connect other Web Audio sources to: they join the master bus (and so the tape, compressor
  // and limiter), and `wet` of them feeds the send effect (see master.sendTarget; the delay by default).
  input(wet) {
    if (this._gone) throw new Error(this._gone);
    const g = this.context.createGain();
    this._inputs.push(g);
    this._whenNode((node) => {
      g.connect(node, 0, 0);
      if (wet > 0) { const s = this.context.createGain(); s.gain.value = wet; this._inputs.push(s); g.connect(s); s.connect(node, 0, 1); }
    });
    return g;
  }
  // Ends this engine and gives back what it holds: the tap and page listeners come off, its nodes are
  // disconnected, the worklet frees the engine and stops being called, calls that are waiting are
  // rejected, and the AudioContext is closed if this engine made it (one passed in as options.context is
  // left open). After this, calls throw, or reject if they return a promise; make a new engine to play again.
  close() {
    if (this.closed) return;
    this.closed = true;
    this.unlocker.dispose();
    if (this.context) this.context.removeEventListener("statechange", this._onState);
    this._shut("rk-sound: this engine was closed; make a new one to play again");
    for (const g of this._inputs) { try { g.disconnect(); } catch (e) {} }
    this._inputs = [];
    const ctx = this.context;
    if (this._ownContext && ctx && ctx.state !== "closed" && typeof ctx.close === "function") {
      try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
  }
}

// Compares what the three files say of themselves when sound starts. Returns nothing if they agree, or
// the message for the page if they do not.
function rkBuildsDiffer(page, worklet, engine, workletParams, info, workletBuild) {
  const said = (v) => (v == null ? "an older build that does not say" : String(v));
  const end = ". Reload the page without the cache (hold Shift and press reload) so that they match";
  if (worklet === page && engine === page && RK_BUILD && workletBuild !== RK_BUILD) {
    return "the page script and the worklet file (rk-processor.js) are both " + said(page) + " but come from different builds (" + RK_BUILD + " and " + (workletBuild || "one that does not say") + ")" + end;
  }
  if (worklet !== page || engine !== page) {
    return "the page has files from different builds: the page script is " + said(page) + ", the worklet file (rk-processor.js) is " + said(worklet) + " and the engine file (rk-sound.wasm) is " + said(engine) + end;
  }
  if (workletParams !== rkParamSum()) return "the page script and the worklet file (rk-processor.js) are both " + said(page) + " but number the engine's controls differently, so one is an older copy" + end;
  const wrong = ((info && info.params) || []).find((q) => RK_PARAM[rkParamKey(q.name)] !== q.id);
  if (wrong) return "the page script and the engine file (rk-sound.wasm) are both " + said(page) + " but number the engine's controls differently (" + wrong.name + "), so one is an older copy" + end;
  return null;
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
    this.quality = this.core.quality;
    this.strips = this.core.strips;
    this._stripDecks = (o.stripDecks || []).map(Number);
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
    if (!wasm) wasm = await rkFetch(o.fetch || ((url) => fetch(url)), (o.baseUrl || RK_BASE) + "rk-sound.wasm");   // a missing file says so by name
    return new RKOffline(wasm, o);
  }
  now() { return this.core.time() / this.sampleRate; }
  describe() { return this._info || (this._info = this.core.describe()); }
  _post(m) {
    if (!this._timeOk(m)) return;
    const when = m[RK_WHEN_INDEX[m[0]]];
    if (m[0] === "x") this._timed = this._timed.filter((t) => t[0] !== "n" || (m[1] >= 0 && t[1] !== m[1]));   // the notes waiting here; the engine forgets its own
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
      const r = type === "reel" ? c.reelCall(args[0], args.slice(1)) : type === "inst" ? c.loadInstrument(args[0]) : type === "wav" ? c.addWav(args[0], args[1]) : c.addSample(args[0], args[1], args[2]);
      return Promise.resolve(r);
    } catch (e) { return Promise.reject(e); }
  }
  _fetch(url) { return rkFetch(this._fetchFn, url); }
  _decode(buffer) {
    if (!this.context) throw new Error("rk-sound: offline rendering reads WAV samples only, unless given a context to decode with");
    return this.context.decodeAudioData(buffer);
  }
  _watchChanged() {}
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
    if (this._watchers.size) {
      const list = [];
      for (const key of this._watchers.keys()) { const [bus, slot] = key.split(":").map(Number); list.push([bus, slot].concat(this.core.insertMeter(bus, slot))); }
      this._watched(list);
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
    now() { return this.rk.now(); },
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
    now() { M.audio(); return rk.now(); },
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

// A script layer over rk-sound, for writing small instruments and sequencers the way norns scripts are
// written: pick an engine by name and drive it with named commands, keep time with a beat clock whose
// notes land on exact samples, hold values in a parameter list, and cut tape with softcut-style voices.
//
//   const rk = await RKSound.create({ quality: "light" });
//   const s = rkScript(rk);
//   const engine = await s.engine.load("perc");
//   s.clock.tempo = 96;
//   s.clock.run(async () => {
//     for (;;) { await s.clock.sync(1 / 4); engine.cutoff(400 + Math.random() * 2000); engine.hz(110 * (1 + Math.floor(Math.random() * 4))); }
//   });
//
// The code and sounds here are this project's own. The shape of the API follows norns so its ideas carry
// over; nothing is copied from it.

// ---------------------------------------------------------------------------------------------------
// The engines a script can pick by name. Each is an instrument (given here, or one of the shipped
// presets) and a few extra command names. Every control of the instrument's voice type is a command
// too, under its own name, with its range and description taken from the engine.
//   commands: name -> { control } or { controls: [..] } (a voice control under another name, with an
//             optional map), or { note } (a value the next notes carry: velocity, pan, send).
//   sounds:   name -> command values, for engines with several characters.
//   pads:     name -> note, for kits.
//   gate:     seconds a note from hz() or play() is held.
const RK_ENGINES = {
  perc: {
    about: "One pulse wave through a low-pass filter with a struck envelope. The simplest thing that sounds good; light on the processor.",
    instrument: { type: "synth", gain: -4, voices: 8,
      synth: { saw: 0, pulse: 1, pw: 0.5, filter: "ladder", cut: 800, res: 0.25, comp: 0.6, key: 0, velCut: 0, drift: 0.15, a: 0.002, d: 0.5, s: 0, r: 0.5, vel: 1, level: 0.5 } },
    gate: 0.05,
    commands: {
      cutoff: { control: "cut", about: "Filter cutoff" },
      release: { controls: ["d", "r"], min: 0.01, max: 10, def: 0.5, unit: "s", curve: "log", about: "How long a note rings" },
      gain: { control: "res", min: 0, max: 4, def: 1, map: (v) => v / 4, about: "Filter resonance: 4 is the edge of whistling" },
      amp: { note: "velocity", min: 0, max: 1, def: 0.5, map: (v) => Math.sqrt(v), about: "Loudness of the next notes" },
    },
  },
  poly: {
    about: "A warm polyphonic synth: saw and pulse a few cents apart into the ladder filter, with its own envelopes.",
    instrument: { type: "synth", gain: -8, voices: 8,
      synth: { saw: 0.8, pulse: 0.5, pw: 0.42, sub: 0.2, uni: 2, det: 7, spread: 0.6, filter: "ladder", comp: 0.7, cut: 1100, res: 0.2, fenv: 2.2, key: 0.4,
        fa: 0.005, fd: 0.7, fs: 0.35, fr: 0.5, a: 0.006, d: 0.6, s: 0.75, r: 0.45, drift: 0.4, vel: 0.7, level: 0.5 }, fx: { chorus: 1 } },
    gate: 0.3,
    commands: {
      cutoff: { control: "cut", about: "Filter cutoff" },
      resonance: { control: "res", about: "Filter resonance" },
      envelope: { control: "fenv", about: "How far each note opens the filter" },
      attack: { control: "a", about: "Attack" }, decay: { control: "d", about: "Decay" }, sustain: { control: "s", about: "Sustain level" }, release: { control: "r", about: "Release" },
      detune: { control: "det", about: "How far the two voices are tuned apart" },
    },
  },
  fm: {
    about: "Four sine operators that bend each other's pitch: electric pianos, bells, basses, glass.",
    instrument: { type: "fm", gain: -9, fm: {} },
    gate: 0.4,
    sounds: {
      keys: {},
      bell: { ratio2: 3.5, m21: 3.2, decay1: 6, decay2: 2.5, sus1: 0, sus2: 0, out3: 0.3, ratio3: 1, ratio4: 7.07, m43: 1.5, decay3: 4, decay4: 0.6, sus3: 0, sus4: 0, release: 2, velMod: 0.6, detune: 4 },
      bass: { ratio2: 1, m21: 3, decay2: 0.25, sus2: 0.15, decay1: 1.5, sus1: 0.6, out3: 0.5, ratio3: 0.5, decay3: 1.5, sus3: 0.5, m43: 0, fb: 0.3, release: 0.12, keyScale: 0.2, detune: 0, level: 0.8 },
      glass: { ratio2: 2, m21: 1.2, ratio3: 4, out3: 0.3, ratio4: 9, m43: 0.8, attack: 0.01, decay1: 4, sus1: 0.5, decay2: 1.5, sus2: 0.2, decay3: 2, sus3: 0.1, decay4: 0.4, sus4: 0, release: 1.2, detune: 5, level: 0.4 },
      brass: { ratio2: 1, m21: 2.2, attack: 0.05, decay1: 2, sus1: 0.9, decay2: 0.5, sus2: 0.75, out3: 0, m43: 0, fb: 0.5, release: 0.2, velMod: 0.9, detune: 2 },
      wood: { ratio2: 3.01, m21: 1.4, decay1: 0.35, decay2: 0.08, sus1: 0, sus2: 0, out3: 0, m43: 0, release: 0.2, keyScale: 0.6, detune: 0 },
      organ: { ratio2: 2, out2: 0.6, ratio3: 3, out3: 0.4, ratio4: 4, out4: 0.2, m21: 0, m43: 0, sus1: 1, sus2: 1, sus3: 1, sus4: 1, attack: 0.005, release: 0.06, vel: 0.2, velMod: 0, keyScale: 0, detune: 2, level: 0.2 },
    },
  },
  west: {
    about: "A sine folded over on itself and struck through a low-pass gate: woody, hollow, west-coast.",
    preset: "west-pluck",
    gate: 0.1,
  },
  grain: {
    about: "Clouds of short grains played from a reel: load a sound with engine.load(src), then hold notes.",
    instrument: { type: "grain", gain: -3, grain: { size: 0.12, density: 24, jitter: 0.03, spread: 0.6 } },
    gate: 1,
  },
  pluck: { about: "A plucked string, modelled live.", preset: "pluck", gate: 0.2 },
  bell: { about: "A struck metal bar.", preset: "bell", gate: 0.2 },
  mallet: { about: "A wooden bar and a soft mallet.", preset: "mallet", gate: 0.2 },
  organ: { about: "Nine drawbars, key click and chorus.", preset: "drawbar-organ", gate: 0.3 },
  keys: { about: "An electric piano: round when played soft, barking when played hard.", preset: "electric-piano", gate: 0.4 },
  pad: { about: "A slow, wide pad with chorus.", preset: "juno-pad", gate: 1.5 },
  strings: { about: "String-machine saws with delayed vibrato.", preset: "juno-string", gate: 1.5 },
  stab: { about: "Three detuned saws and a filter that snaps shut.", preset: "saw-stab", gate: 0.15 },
  bass: { about: "Two saws and a sub, driven into the ladder filter.", preset: "moog-bass", gate: 0.2,
    commands: { cutoff: { control: "cut", about: "Filter cutoff" }, resonance: { control: "res", about: "Filter resonance" }, envelope: { control: "fenv", about: "How far each note opens the filter" }, decay: { control: "fd", about: "How fast the filter closes" } } },
  sub: { about: "A sine bass with a little drive.", preset: "sub-bass", gate: 0.25 },
  drums: { about: "A dusty drum machine: engine.trig(\"kick\"), \"snare\", \"hat\", \"open\", \"clap\", \"rim\", \"tom\", \"crash\", \"shaker\".", preset: "boom-bap-kit",
    pads: { kick: 36, rim: 37, snare: 38, clap: 39, hat: 42, open: 46, tom: 45, hightom: 48, crash: 49, shaker: 70 } },
  house: { about: "A clean, punchy drum machine with the same pad names as drums, plus \"ride\".", preset: "house-kit",
    pads: { kick: 36, rim: 37, snare: 38, clap: 39, hat: 42, open: 46, tom: 45, hightom: 48, crash: 49, ride: 51, shaker: 70 } },
};

const rkClamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const rkCancelled = { cancelled: true };   // what a cancelled routine's wait throws

// ---------------------------------------------------------------------------------------------------
// The clock. Routines are ordinary async functions that wait with `await clock.sync(beats)` or
// `await clock.sleep(seconds)`. Each has its own exact time: when a wait ends, the routine's time is the
// beat it waited for, not the moment the browser got round to it, and everything it asks of an engine or
// a tape voice before its next wait is stamped with that time. Routines are woken a little early (the
// lookahead) so the commands reach the audio thread before they are due.
class RKClock {
  constructor(script) {
    this.script = script;
    this.rk = script.rk;
    this.lookahead = 0.1;        // seconds
    this._bpm = 120;
    this._beat0 = 0;
    this._time0 = null;          // set the first time the clock is used
    this._waiting = new Set();
    this._byId = new Map();
    this._current = null;
    this._next = 1;
    this._draining = false;
    this._ticking = false;
    if (typeof this.rk.tick === "function") this.rk.ontick = () => { this._drain(); };
  }
  _anchor() { if (this._time0 === null) this._time0 = this.rk.now(); }
  _beatAt(t) { this._anchor(); return this._beat0 + ((t - this._time0) * this._bpm) / 60; }
  _timeAt(beat) { this._anchor(); return this._time0 + ((beat - this._beat0) * 60) / this._bpm; }
  // The time commands should carry: the running routine's exact time, or nothing ("now") outside one.
  when() { return this._current ? this._current.time : undefined; }
  // Seconds on the engine's clock (rk.now()): exact inside a routine.
  get time() { return this._current ? this._current.time : this.rk.now(); }
  get beats() { return this._beatAt(this.time); }
  get tempo() { return this._bpm; }
  // Changing the tempo keeps the current beat where it is; routines waiting on a beat move with it.
  set tempo(bpm) {
    if (!(bpm > 0)) throw new Error("rk-script: tempo must be a number above 0");
    const t = this.time, b = this._beatAt(t);
    this._beat0 = b; this._time0 = t; this._bpm = +bpm;
    for (const co of this._waiting) if (co.wakeBeat !== null) co.wake = this._timeAt(co.wakeBeat);
    this.rk.master.tempo(+bpm, this.when());
    this._kick();
  }
  // Makes this moment the given beat (0 by default).
  reset(beat) { const t = this.time; this._time0 = t; this._beat0 = beat || 0; for (const co of this._waiting) if (co.wakeBeat !== null) co.wake = this._timeAt(co.wakeBeat); }

  // Starts a routine: fn(...args), usually an async function with a loop in it. Returns its id.
  run(fn, ...args) {
    const co = { id: this._next++, time: this.time, wake: this.time, wakeBeat: null, start: () => fn(...args), resolve: null, reject: null, cancelled: false };
    this._byId.set(co.id, co);
    this._waiting.add(co);
    this._kick();
    return co.id;
  }
  cancel(id) {
    const co = this._byId.get(id);
    if (!co) return;
    co.cancelled = true;
    this._byId.delete(id);
    if (this._waiting.delete(co) && co.reject) co.reject(rkCancelled);
  }
  // Stops every routine.
  stop() { for (const id of Array.from(this._byId.keys())) this.cancel(id); for (const co of Array.from(this._waiting)) { this._waiting.delete(co); if (co.reject) co.reject(rkCancelled); } }
  _wait(wake, wakeBeat) {
    let co = this._current;
    if (!co) co = { id: 0, time: this.rk.now(), cancelled: false };   // called outside a routine: starts counting from now
    if (co.cancelled) return Promise.reject(rkCancelled);
    co.wake = wake(co); co.wakeBeat = wakeBeat ? wakeBeat(co) : null;
    if (co.wakeBeat !== null) co.wake = this._timeAt(co.wakeBeat);
    co.start = null;
    const p = new Promise((res, rej) => { co.resolve = res; co.reject = rej; });
    this._waiting.add(co);
    this._kick();
    return p;
  }
  // Waits for the next beat that is a multiple of `beats` (1/4: the next sixteenth), plus `offset` beats.
  sync(beats, offset) {
    if (!(beats > 0)) throw new Error("rk-script: clock.sync needs a number of beats above 0");
    const off = offset || 0;
    return this._wait(() => 0, (co) => (Math.floor((this._beatAt(co.time) - off) / beats + 1e-7) + 1) * beats + off);
  }
  // Waits this many seconds.
  sleep(seconds) { return this._wait((co) => co.time + Math.max(0, +seconds || 0), null); }

  _kick() {
    if (typeof this.rk.tick === "function") {
      if (!this._ticking && this._waiting.size) { this._ticking = true; this.rk.tick(0.02); }
      this._drain();
    }
  }
  // Wakes every routine due before the horizon, one at a time, earliest first. Each gets a run of
  // microtask turns to do its work before the next is woken, all inside one browser task, so no other
  // handler can run in between and pick up a routine's time by mistake.
  async _drain(horizon) {
    if (this._draining) return;
    this._draining = true;
    try {
      for (let guard = 0; guard < 20000; guard++) {
        const limit = horizon === undefined ? this.rk.now() + this.lookahead : horizon;
        let co = null;
        for (const c of this._waiting) if (c.wake <= limit && (!co || c.wake < co.wake || (c.wake === co.wake && c.id < co.id))) co = c;
        if (!co) break;
        this._waiting.delete(co);
        co.time = co.wake;
        this._current = co;
        if (co.start) {
          const start = co.start;
          co.start = null;
          let r;
          try { r = start(); } catch (err) { r = Promise.reject(err); }
          Promise.resolve(r).then(() => this._byId.delete(co.id), (err) => { this._byId.delete(co.id); if (err !== rkCancelled) this.rk._problems(["rk-script: a clock routine stopped with an error: " + (err && err.message ? err.message : err)]); });
        } else co.resolve();
        for (let i = 0; i < 24; i++) await null;
        this._current = null;
      }
    } finally { this._draining = false; this._current = null; }
    if (this._ticking && !this._waiting.size && typeof this.rk.tick === "function") { this._ticking = false; this.rk.tick(0); }
  }
}

// ---------------------------------------------------------------------------------------------------
// One loaded engine: an instrument on a strip, driven by named commands.
class RKScriptEngine {
  constructor(script, name, spec, id, strip, obj) {
    this.script = script; this.rk = script.rk; this.name = name; this.about = spec.about || obj.about || "";
    this.id = id; this.strip = this.rk.strip(strip); this.type = obj.type || "synth";
    this._spec = spec; this._gate = spec.gate == null ? 0.25 : spec.gate; this._held = new Map();
    this._note = { velocity: 0.8, pan: undefined, send: undefined };
    this._commands = new Map();
    this._values = {};
    this.pads = spec.pads || null;
    this.sounds = Object.keys(spec.sounds || {});
    const info = this.rk.describe(), kinds = info.voices.concat(info.builtin || []);
    const kind = kinds.find((k) => k.name === this.type), section = obj[this.type] || {};
    this._defaults = {};
    for (const p of kind ? kind.params : []) {
      const start = typeof section[p.name] === "number" ? section[p.name] : p.def;
      this._defaults[p.name] = start;
      this._add(p.name, { controls: [p.name], min: p.min, max: p.max, def: start, unit: p.unit, about: p.about, curve: p.curve, stepped: p.stepped });
    }
    for (const n in spec.commands || {}) {
      const c = spec.commands[n], controls = c.controls || (c.control ? [c.control] : null);
      const base = controls ? this._commands.get(controls[0]) : null;
      if (controls && !base) throw new Error('rk-script: engine "' + name + '" names a control its voice does not have: ' + controls[0]);
      this._add(n, Object.assign({}, base || {}, c, { controls, def: c.def != null ? c.def : base ? base.def : 0 }));
      if (c.note && c.def != null) this._note[c.note] = c.map ? c.map(c.def) : c.def;
    }
    this._add("velocity", { note: "velocity", min: 0, max: 1, def: this._note.velocity, about: "How hard the next notes are played" });
    this._add("pan", { note: "pan", min: -1, max: 1, def: 0, about: "Where the next notes sit, left to right" });
    this._add("send", { note: "send", min: 0, max: 1, def: 0, about: "How much of the next notes goes to the strip's send effect" });
    this._add("gate", { own: "_gate", min: 0.005, max: 30, def: this._gate, unit: "s", about: "How long hz() and play() hold a note" });
  }
  _add(name, c) {
    if (this._commands.has(name)) return;
    c.name = name;
    this._commands.set(name, c);
    this._values[name] = c.def;
    // engine.cutoff(1200) sets; engine.cutoff() reads. Names this class already uses stay as they are:
    // reach those commands with set() and get().
    if (!(name in this)) this[name] = (v, when) => (v === undefined ? this._values[name] : this.set(name, v, when));
  }
  // What can be set: [{ name, min, max, def, unit, about, curve, stepped }].
  get commands() {
    return Array.from(this._commands.values()).map((c) => ({ name: c.name, min: c.min, max: c.max, def: c.def, unit: c.unit || "", about: c.about || "", curve: c.curve || "lin", stepped: !!c.stepped }));
  }
  get(name) { return this._values[name]; }
  set(name, value, when) {
    const c = this._commands.get(name);
    if (!c) throw new Error('rk-script: the engine "' + this.name + '" has no command called "' + name + '"');
    if (!Number.isFinite(+value)) throw new Error('rk-script: "' + name + '" was given a value that is not a number');
    const v = rkClamp(+value, c.min, c.max), at = when === undefined ? this.script.clock.when() : when, out = c.map ? c.map(v) : v;
    this._values[name] = v;
    if (c.controls) for (const k of c.controls) { this.rk.setInstrument(this.id, k, out, at); if (!c.map && k !== name) this._values[k] = v; }
    else if (c.note) this._note[c.note] = out;
    else if (c.own) this[c.own] = out;
    return this;
  }
  // One of the engine's named sounds: every voice control back to its start, then the sound's values.
  sound(name, when) {
    const s = (this._spec.sounds || {})[name];
    if (!s) throw new Error('rk-script: the engine "' + this.name + '" has no sound called "' + name + '"; it has ' + (this.sounds.join(", ") || "none"));
    for (const k in this._defaults) this.set(k, k in s ? s[k] : this._defaults[k], when);
    return this;
  }
  _play(pitch, velocity, duration, id) {
    const n = this._note, when = this.script.clock.when();
    // A routine that fell far behind (a tab left in the background) catches up in silence: its late
    // notes are dropped, not played all at once.
    if (when !== undefined && when < this.rk.now() - 0.15) return id;
    this.rk.note({ strip: this.strip.index, instrument: this.id, pitch, velocity: velocity == null ? n.velocity : velocity, when: this.script.clock.when(), duration, id, pan: n.pan, send: n.send });
    return id;
  }
  // A note by frequency, held for the engine's gate time.
  hz(freq, velocity) { return this._play(69 + 12 * Math.log2(Math.max(1, freq) / 440), velocity, this._gate); }
  // A note by MIDI number, held for `duration` seconds (the gate time if left out).
  play(pitch, velocity, duration) { return this._play(pitch, velocity, duration == null ? this._gate : duration); }
  // A held note: on(60) ... off(60). For keyboards.
  on(pitch, velocity) {
    if (this._held.has(pitch)) this.off(pitch);
    const id = this.rk.nextId();
    this._held.set(pitch, id);
    return this._play(pitch, velocity, undefined, id);
  }
  off(pitch) { const id = this._held.get(pitch); if (id) { this._held.delete(pitch); this.rk.noteOff(id, this.script.clock.when()); } return this; }
  allOff() { this._held.clear(); this.rk.allNotesOff(this.strip.index, this.script.clock.when()); return this; }
  // A drum by name ("kick") or pad number.
  trig(pad, velocity) {
    const note = typeof pad === "number" ? pad : (this.pads || {})[pad];
    if (note == null) throw new Error('rk-script: the engine "' + this.name + '" has no pad called "' + pad + '"');
    return this._play(note, velocity, undefined);
  }
  // Grain engines: loads a sound onto a reel for the grains to play. src: a URL, file bytes, an
  // AudioBuffer, { channels, sampleRate }, or the name of a loaded sample. options: reel, minSeconds.
  async load(src, options) {
    if (this.type !== "grain") throw new Error('rk-script: only grain engines load a sound; "' + this.name + '" is a ' + this.type + " engine");
    const o = options || {}, reel = o.reel == null ? this.script._claimReel() : o.reel;
    await this.rk.reel(reel).load(src, o);
    this.reelIndex = reel;
    return this.set("reel", reel);
  }
  // Grain engines: play from a reel a tape voice is recording, `behind` seconds behind its record head.
  live(reel, behind) { this.reelIndex = reel; this.set("reel", reel); this.set("live", 1); return this.set("position", behind == null ? 0.2 : behind); }
}

class RKEngines {
  constructor(script) { this.script = script; this.rk = script.rk; this.catalogue = Object.assign({}, RK_ENGINES); this.loaded = []; }
  // The names a script can pick from.
  get names() { return Object.keys(this.catalogue); }
  list() { return this.names.map((name) => ({ name, about: this.catalogue[name].about || "" })); }
  // Adds an engine of your own to the list: { about, instrument or preset, commands, sounds, pads, gate }.
  add(name, spec) { this.catalogue[name] = spec; return this; }
  // Loads an engine onto a strip and returns it. name: one of `names`, or the id of any shipped preset.
  // options: strip (the next free one by default), sound (one of the engine's named sounds), id.
  async load(name, options) {
    const o = options || {}, rk = this.rk;
    if (rk.ready) await rk.ready;
    const spec = this.catalogue[name] || { preset: name };
    const strip = o.strip == null ? this.script._claimStrip("engine " + name) : this.script._claimStrip("engine " + name, o.strip);
    const id = o.id || name + "@" + strip;
    let obj;
    if (spec.instrument) obj = JSON.parse(JSON.stringify(spec.instrument));
    else {
      let bytes;
      try { bytes = await rk._fetch(rk.presetBase + spec.preset + ".json"); }
      catch (err) {
        if (o.strip == null) this.script._strips.delete(strip);
        if (this.catalogue[name]) throw err;
        throw new Error('rk-script: no engine or preset called "' + name + '". Engines: ' + this.names.join(", "));
      }
      obj = JSON.parse(new TextDecoder().decode(bytes));
    }
    obj.id = id;
    await rk.loadPreset(obj);
    rk.strip(strip).use(id);
    const e = new RKScriptEngine(this.script, name, spec, id, strip, obj);
    this.loaded.push(e);
    if (o.sound) e.sound(o.sound);
    return e;
  }
}

// ---------------------------------------------------------------------------------------------------
// A parameter list, as norns scripts keep: named values with ranges, each calling an action when set.
class RKParams {
  constructor(script) { this.script = script; this._list = []; this._by = new Map(); this.onchange = null; }
  // { id, name, min, max, default, unit, curve ("lin" or "log"), step, options ([names], for a choice), action(value) }
  add(p) {
    if (this._by.has(p.id)) throw new Error('rk-script: there is already a parameter called "' + p.id + '"');
    const q = Object.assign({ name: p.id, min: 0, max: 1, unit: "", curve: "lin" }, p);
    if (q.options) { q.min = 0; q.max = q.options.length - 1; q.step = 1; }
    q.value = rkClamp(p.default == null ? q.min : p.default, q.min, q.max);
    q.default = q.value;
    this._list.push(q);
    this._by.set(q.id, q);
    return this;
  }
  // Every command of a loaded engine (or the ones named) as parameters, called "<prefix><command>".
  addEngine(engine, names, prefix) {
    const pre = prefix == null ? "" : prefix;
    for (const c of engine.commands) {
      if (names && names.indexOf(c.name) < 0) continue;
      this.add({ id: pre + c.name, name: c.name, min: c.min, max: c.max, default: engine.get(c.name), unit: c.unit, curve: c.curve, step: c.stepped ? 1 : undefined, about: c.about, action: (v) => engine.set(c.name, v) });
    }
    return this;
  }
  _p(id) { const p = this._by.get(id); if (!p) throw new Error('rk-script: no parameter called "' + id + '"'); return p; }
  get list() { return this._list.map((p) => ({ id: p.id, name: p.name, min: p.min, max: p.max, default: p.default, value: p.value, unit: p.unit, curve: p.curve, step: p.step, options: p.options, about: p.about || "" })); }
  get(id) { return this._p(id).value; }
  // The chosen option's name, for a choice.
  string(id) { const p = this._p(id); return p.options ? p.options[Math.round(p.value)] : String(p.value); }
  set(id, value, silent) {
    const p = this._p(id);
    let v = rkClamp(+value, p.min, p.max);
    if (p.step) v = rkClamp(p.min + Math.round((v - p.min) / p.step) * p.step, p.min, p.max);
    if (!Number.isFinite(v)) throw new Error('rk-script: "' + id + '" was given a value that is not a number');
    p.value = v;
    if (!silent) { if (p.action) p.action(v, p); if (this.onchange) this.onchange(id, v); }
    return this;
  }
  // Where the value sits between its ends, 0 to 1 (along a ratio scale for "log"), and back: what a
  // knob or slider should show and send.
  getNorm(id) { const p = this._p(id); return p.curve === "log" && p.min > 0 ? Math.log(p.value / p.min) / Math.log(p.max / p.min) : (p.value - p.min) / (p.max - p.min || 1); }
  setNorm(id, x) { const p = this._p(id), n = rkClamp(+x, 0, 1); return this.set(id, p.curve === "log" && p.min > 0 ? p.min * Math.pow(p.max / p.min, n) : p.min + n * (p.max - p.min)); }
  // Moves it by `d` hundredths of its range (or `d` steps, for a stepped one): an encoder turn.
  delta(id, d) { const p = this._p(id); return p.step ? this.set(id, p.value + d * p.step) : this.setNorm(id, this.getNorm(id) + d / 100); }
  // Calls every action with its current value: after loading, or at start.
  bang() { for (const p of this._list) if (p.action) p.action(p.value, p); return this; }
  // The values as a plain object, to keep (in localStorage, say), and back.
  save() { const o = {}; for (const p of this._list) o[p.id] = p.value; return o; }
  restore(values) { for (const id in values || {}) if (this._by.has(id)) this.set(id, values[id]); return this; }
  // Builds a plain panel of sliders in an element, one a parameter, that stay in step with set().
  panel(element) {
    const doc = element.ownerDocument, rows = new Map();
    const show = (p, out) => { out.textContent = p.options ? p.options[Math.round(p.value)] : (Math.abs(p.value) >= 100 ? p.value.toFixed(0) : Math.abs(p.value) >= 10 ? p.value.toFixed(1) : p.value.toFixed(2)) + (p.unit ? " " + p.unit : ""); };
    for (const p of this._list) {
      const row = doc.createElement("label"), name = doc.createElement("span"), input = doc.createElement("input"), out = doc.createElement("output");
      row.className = "rk-param"; row.title = p.about || "";
      name.textContent = p.name;
      input.type = "range"; input.min = 0; input.max = 1; input.step = p.step ? p.step / (p.max - p.min || 1) : 0.001; input.value = this.getNorm(p.id);
      input.addEventListener("input", () => { this.setNorm(p.id, +input.value); });
      show(p, out);
      row.append(name, input, out);
      element.append(row);
      rows.set(p.id, { input, out });
    }
    const before = this.onchange;
    this.onchange = (id, v) => { const r = rows.get(id); if (r) { r.input.value = this.getNorm(id); show(this._p(id), r.out); } if (before) before(id, v); };
    return this;
  }
}

// ---------------------------------------------------------------------------------------------------
// Tape voices, with softcut's command names: each voice is a head on a strip of its own, playing and
// recording a buffer (a reel) at any speed round a loop. Voices and buffers count from 1, as on norns.
// Both spellings work: cut.loop_start(1, 0) and cut.loopStart(1, 0).
//   What a voice records is what arrives on its strip: sound from outside (level_input_cut), other
//   voices (level_cut_cut), and engines or other strips sent to it (level_strip_cut(engine, voice, amp)).
//   As in softcut, a voice sends to other voices from before its own level and pan, so a voice turned
//   down to nothing can still feed another. Sound passed between voices arrives 32 samples late.
//   A voice's level and pan are its strip's, so they also move anything else on that strip: an engine
//   loaded straight onto a voice's strip, heard through cut.dry(voice, 1).
class RKCut {
  constructor(script) {
    this.script = script; this.rk = script.rk;
    this._voices = new Map();     // voice number -> { strip, head, values }
    this._feeds = new Map();      // "from>to" strip pairs in use
    this._buffers = new Map();    // buffer number -> seconds
    this._phase = null; this._quant = new Map(); this._polling = false;
    this._render = null;
    this.bufferSeconds = 30;      // length of a buffer made on first use (a stereo minute is 23 MB)
    const snake = (s) => s.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
    for (const k of Object.getOwnPropertyNames(RKCut.prototype)) { const s = snake(k); if (s !== k && k[0] !== "_" && typeof this[k] === "function") this[s] = this[k].bind(this); }
  }
  _when() { return this.script.clock.when(); }
  _v(voice) {
    let v = this._voices.get(voice);
    if (v) return v;
    if (!(voice >= 1 && voice <= 6)) throw new Error("rk-script: tape voices are numbered 1 to 6; got " + voice);
    const strip = this.script._claimStrip("tape voice " + voice, undefined, true);
    const head = this.rk.strip(strip).insert("head", undefined, 0);
    v = { strip, head, start: 0, end: 1, buffer: 1 };
    this._voices.set(voice, v);
    // A voice starts silent and stopped, on buffer 1, as softcut's do.
    head.setAll({ reel: 0, play: 0, rec: 0, level: 1, recLevel: 0, keep: 1, rate: 1, start: 0, length: 1, loop: 0, fade: 0.01, rateSlew: 0, levelSlew: 0.005, dry: 0 });
    this.rk.strip(strip).gain(0).pan(0).glide(0.005);
    this._ensureBuffer(1);
    return v;
  }
  _ensureBuffer(b) {
    if (!(b >= 1 && b <= 8)) throw new Error("rk-script: buffers are numbered 1 to 8; got " + b);
    if (!this._buffers.has(b)) { this._buffers.set(b, this.bufferSeconds); this.script._claimReel(b - 1); this._ready = Promise.all([this._ready, this.rk.reel(b - 1).alloc(this.bufferSeconds, 2)]); }
  }
  _set(voice, name, value) { this._v(voice).head.set(name, value, this._when()); return this; }
  // Resolves once the buffers asked for so far exist. Await it before recording.
  ready() { return Promise.resolve(this._ready); }
  // The strip a voice lives on (for its level in the mix, sends, effects after the head, or to load an engine onto).
  strip(voice) { return this.rk.strip(this._v(voice).strip); }
  // The head itself, for controls softcut has no name for: head(1).set("wow", 0.4), "flutter", "drive", "cross", "beats".
  head(voice) { return this._v(voice).head; }

  enable(voice, on) { this._v(voice); if (!on) { this._set(voice, "play", 0); this._set(voice, "rec", 0); } return this; }
  buffer(voice, b) { this._ensureBuffer(b); this._v(voice).buffer = b; return this._set(voice, "reel", b - 1); }
  level(voice, amp) { this.rk.strip(this._v(voice).strip).gain(amp, this._when()); return this; }
  pan(voice, pos) { this.rk.strip(this._v(voice).strip).pan(pos, this._when()); return this; }
  rate(voice, r) { return this._set(voice, "rate", r); }
  rateSlewTime(voice, s) { return this._set(voice, "rateSlew", s); }
  // softcut has one time for level and one for pan; here they are the same time, the last one set.
  levelSlewTime(voice, s) { this.rk.strip(this._v(voice).strip).glide(Math.max(0.001, s), this._when()); return this; }
  panSlewTime(voice, s) { return this.levelSlewTime(voice, s); }
  loop(voice, on) { return this._set(voice, "loop", on ? 1 : 0); }
  _loop(voice) { const v = this._v(voice); this._set(voice, "start", v.start); return this._set(voice, "length", Math.max(0.001, v.end - v.start)); }
  loopStart(voice, s) { this._v(voice).start = +s; return this._loop(voice); }
  loopEnd(voice, s) { this._v(voice).end = +s; return this._loop(voice); }
  fadeTime(voice, s) { return this._set(voice, "fade", s); }
  position(voice, s) { return this._set(voice, "position", s); }
  play(voice, on) { return this._set(voice, "play", on ? 1 : 0); }
  rec(voice, on) { return this._set(voice, "rec", on ? 1 : 0); }
  recLevel(voice, amp) { return this._set(voice, "recLevel", amp); }
  // How much of what is already on the tape stays under a new recording: 1 is sound on sound.
  preLevel(voice, amp) { return this._set(voice, "keep", amp); }
  // How much of the sound from outside (rk.microphone(), rk.input()) a voice hears. softcut names an
  // input channel first; both inputs are taken together here.
  levelInputCut(channel, voice, amp) { this.rk.strip(this._v(voice).strip).listen(amp, this._when()); return this; }
  // One voice into another (or into itself: the repeats of an echo). Two voices sending to each other
  // pass an echo back and forth.
  levelCutCut(from, to, amp) {
    if (from === to) return this._set(to, "feedback", amp);
    return this._feed(this._v(from).strip, to, amp);
  }
  // An engine (or any strip, by number) into a voice: level_strip_cut(perc, 1, 1). The engine stays on its
  // own strip, with its own level and pan.
  levelStripCut(source, voice, amp) {
    // A number, an engine (its strip is engine.strip) or a strip itself.
    const strip = typeof source === "number" ? source : source && source.strip ? source.strip.index : source && source.index;
    if (!(strip >= 0)) throw new Error("rk-script: level_strip_cut takes an engine or a strip number first");
    return this._feed(strip, voice, amp);
  }
  _feed(strip, voice, amp) {
    const to = this._v(voice).strip;
    if (strip === to) throw new Error("rk-script: that engine is on the voice's own strip, so the voice already hears it");
    this._feeds.set(strip + ">" + to, [strip, to]);
    this.rk.strip(strip).sendTo(to, amp, this._when());
    return this;
  }
  _unfeed() { for (const [a, b] of this._feeds.values()) this.rk.strip(a).sendTo(b, 0); this._feeds.clear(); }
  preFilterFc(voice, hz) { return this._set(voice, "cutoff", hz); }
  postFilterFc(voice, hz) { return this._set(voice, "tone", hz); }
  // softcut gives a filter's sharpness as 1 / Q: small is sharp.
  postFilterRq(voice, rq) { return this._set(voice, "res", rkClamp(1 - rq / 2, 0, 0.95)); }
  // How much of its strip's incoming sound a voice passes straight on (none at first, as in softcut).
  // Turn it up to hear an engine loaded onto the voice's own strip.
  dry(voice, amp) { return this._set(voice, "dry", amp); }

  // Loads a sound into a buffer. softcut's start and duration arguments are not used: the whole sound goes in.
  async bufferRead(src, b) { const n = b || 1; this._ensureBuffer(n); await this.ready(); await this.rk.reel(n - 1).load(src, { minSeconds: this.bufferSeconds }); return this; }
  bufferReadMono(src, startSrc, startDst, dur, chSrc, b) { return this.bufferRead(src, b); }
  bufferReadStereo(src) { return this.bufferRead(src, 1); }
  // A copy of a buffer's sound: { channels, sampleRate }.
  async bufferWrite(b, start, seconds) { await this.ready(); return this.rk.reel((b || 1) - 1).read(start, seconds); }
  async bufferClear() { await this.ready(); for (const b of this._buffers.keys()) await this.rk.reel(b - 1).alloc(this.bufferSeconds, 2); return this; }
  async bufferClearChannel(b) { await this.ready(); await this.rk.reel((b || 1) - 1).alloc(this.bufferSeconds, 2); return this; }
  // The shape of part of a buffer for drawing, sent to the function given to event_render as
  // (buffer, start, secondsPerPoint, Float32Array of lowest and highest per point).
  async renderBuffer(b, start, seconds, points) {
    await this.ready();
    const data = await this.rk.reel((b || 1) - 1).peaks(points || 128, start || 0, seconds);
    if (this._render) this._render(b || 1, start || 0, (seconds || 0) / (points || 128), data);
    return data;
  }
  eventRender(fn) { this._render = fn; return this; }
  // Position reports: event_phase(fn) then poll_start_phase(); fn(voice, seconds) is called when a
  // voice's position, rounded down to its phase_quant, changes.
  phaseQuant(voice, seconds) { this._quant.set(voice, seconds); return this; }
  eventPhase(fn) { this._phase = fn; return this; }
  pollStartPhase() {
    this._polling = true;
    for (const [n, v] of this._voices) {
      let last = null;
      v.head.watch((m) => {
        if (!this._polling || !this._phase) return;
        const q = this._quant.get(n) || 0, pos = q > 0 ? Math.floor(m[0] / q + 1e-6) * q : m[0];
        if (pos !== last) { last = pos; this._phase(n, pos); }
      });
    }
    return this;
  }
  pollStopPhase() { this._polling = false; for (const v of this._voices.values()) v.head.watch(null); return this; }
  // Every voice back to stopped and silent.
  reset() { this._unfeed(); for (const n of this._voices.keys()) { this.enable(n, 0); this.level(n, 0); this.rate(n, 1); this.loop(n, 0); } return this; }
}

// ---------------------------------------------------------------------------------------------------
class RKScript {
  constructor(rk) {
    this.rk = rk;
    this._strips = new Map();   // strip -> what uses it
    this._reels = new Set();
    this.clock = new RKClock(this);
    this.engine = new RKEngines(this);
    this.params = new RKParams(this);
    this.cut = new RKCut(this);
  }
  _stripCount() { const d = this.rk.describe && this.rk.describe(); return (d && d.strips) || this.rk.strips || 5; }
  // Engines take strips from the bottom, tape voices from the top.
  _claimStrip(what, wanted, fromTop) {
    const n = this._stripCount();
    if (wanted != null) {
      if (!(wanted >= 0 && wanted < n)) throw new Error("rk-script: there is no strip " + wanted + "; this engine has strips 0 to " + (n - 1));
      if (!this._strips.has(wanted)) this._strips.set(wanted, what);
      return wanted;
    }
    for (let k = 0; k < n; k++) { const i = fromTop ? n - 1 - k : k; if (!this._strips.has(i)) { this._strips.set(i, what); return i; } }
    throw new Error("rk-script: no strip left for " + what + ". All " + n + " are in use; start rk-sound with more (strips: 8 at most)");
  }
  // Grain engines take reels from the top; tape buffers are reels 0 and up.
  _claimReel(wanted) {
    if (wanted != null) { this._reels.add(wanted); return wanted; }
    for (let i = 7; i >= 0; i--) if (!this._reels.has(i)) { this._reels.add(i); return i; }
    throw new Error("rk-script: no reel left; there are 8");
  }
  // Offline (RKOffline) only: renders the next `seconds`, running the clock's routines as it goes, so a
  // script can be rendered to a file or checked in a test. Returns { left, right, sampleRate }.
  async render(seconds) {
    const rk = this.rk, sr = rk.sampleRate;
    if (!sr || typeof rk.render !== "function") throw new Error("rk-script: render() is for offline rendering (RKOffline)");
    const total = Math.max(0, Math.round(seconds * sr)), left = new Float32Array(total), right = new Float32Array(total);
    for (let done = 0; done < total;) {
      const n = Math.min(960, total - done);
      await this.clock._drain(rk.now() + n / sr);
      const r = rk.render(n / sr);
      left.set(r.left.subarray(0, n), done);
      right.set(r.right.subarray(0, n), done);
      done += n;
    }
    return { left, right, sampleRate: sr };
  }
  // Stops every routine and every note.
  stop() { this.clock.stop(); this.rk.allNotesOff(); return this; }
  // Stops everything and gives back the strips, tape voices, buffers and parameters, ready for another
  // script on the same engine.
  reset() {
    this.stop();
    this.cut._unfeed();
    for (const v of this.cut._voices.values()) { v.head.watch(null); v.head.remove(); this.rk.strip(v.strip).listen(0).glide(0.005); }
    for (const reel of this._reels) this.rk.reel(reel).free().catch(() => {});
    for (const strip of this._strips.keys()) {
      const st = this.rk.strip(strip);
      st.gain(1).pan(0).filter("off").sends({ reverb: 0, room: 0, delay: 0 });
      for (let slot = 0; slot < 4; slot++) st.insert(null, undefined, slot);   // effects a script put in its strips
    }
    this._strips.clear(); this._reels.clear();
    this.engine.loaded = [];
    this.params = new RKParams(this);
    this.cut = new RKCut(this);
    return this;
  }
}
// rkScript(rk): the script layer for a running RKSound (or an RKOffline). One per rk.
function rkScript(rk) { return rk._script || (rk._script = new RKScript(rk)); }

Object.assign(window, { RKSound, RKOffline, RKCore, RK_PARAM, RK_COLOUR, rkInstallUnlock, rkConvertSynth1, rkWidgetAudio, rkMono, rkScript, RK_ENGINES, RK_VERSION });
})();
