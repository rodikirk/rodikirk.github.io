// rk-sound 0.2.0. Built from web/src by web/build.mjs; edit the sources, not this file.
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

// The audio worklet: owns the engine and renders it. The page talks to it with short array messages.
// Times arrive as seconds on the AudioContext clock and are turned into engine sample times here, on
// the audio thread, where both clocks can be read together.
//
// Tape speed: the finished sound can be played faster or slower than it is made, as tape is, down to a stop.
// Everything bends together: notes that are ringing, the echo, the reverb. The engine then renders more or
// fewer frames than the browser asks for, and they are read back at the speed wanted. Times keep meaning
// places on the tape: they are seconds on the context clock less the `lag`, how far the tape has fallen behind.

// How far ahead of its time a command is handed to the engine, in seconds. Anything due later waits
// here, in a list sorted by time, so a page can schedule a whole piece ahead: the engine's own list has
// 4,096 places and this one has no limit.
const RK_AHEAD = 0.25;
// The farthest ahead a command may be timed, in seconds: the same hour the engine allows.
const RK_FARTHEST = 3600;
// After this many blocks in a row that ended in an error, the worklet gives up and stays silent.
const RK_ERRORS_BEFORE_STOP = 50;

class RKProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options.processorOptions || {}, cfg = o.config || {};
    this.offset = 0;          // context frame - engine sample time
    this.meterEvery = 0;      // frames between meter messages; 0 = off
    this.meterCount = 0;
    this.pendingCollect = false;
    this.pending = [];        // commands received since the last block
    this.pendingAt = 0;       // how many of them this block has dealt with
    this.watched = [];        // [bus, slot, a, b, c, d]: effects whose readings go out with the meters
    this.tickEvery = 0;       // frames between "tick" messages, the script clock's heartbeat; 0 = off
    this.tickCount = 0;
    this.speed = 1; this.speedTo = 1; this.glide = 0.05;   // the tape's speed now, where it is going, and how slowly (seconds)
    this.lag = 0;             // frames the tape is behind the context clock; below 0 when it has run ahead
    this.tape = null;         // frames rendered and not yet played: { l, r, have, pos }. Made when the speed first changes
    this.lastL = 0; this.lastR = 0; this.told = 0;
    // Commands due more than RK_AHEAD from now, soonest on top. Three lists side by side (time, order
    // of arrival, message), so that keeping the list makes no new objects.
    this.heldWhen = [];
    this.heldOrder = [];
    this.heldMsg = [];
    this.arrived = 0;
    this.lateFrames = 0;      // a note this many frames past its time is dropped; 0 = never
    this.late = 0;            // notes dropped for lateness since the page was last told
    this.lostSeen = 0;        // the engine's own count of lost commands when the page was last told
    this.clearedSeen = 0;     // ...and of the times it had to clear a value that was not a number
    this.countsAt = -Infinity;
    this.errors = 0;          // blocks that ended in an error since the page was last told
    this.errorRun = 0;        // ...and in a row
    this.errorText = "";
    this.errorAt = -Infinity;
    this.stopped = false;     // true for good after close, or after too many errors in a row
    // Messages that go out many times a second are kept and filled in again.
    this.meterMsg = ["meter", [], 0, 0, 0, 0, this.watched, 0];
    this.tickMsg = ["tick", 0];
    this._at = (when) => this.at(when);
    this.port.onmessage = (e) => this.onMessage(e.data);
    this.setLateLimit(cfg.lateLimit);
    try {
      this.core = new RKCore(o.wasm, sampleRate, cfg);
      this.core.prepare();
      for (let i = 0; i < this.core.strips; i++) this.meterMsg[1].push(0);
    } catch (err) {
      // The engine file did not compile, or the engine could not be made. Say why; there is nothing to render.
      this.core = null;
      this.stopped = true;
      this.port.postMessage(["failed", String(err && err.message || err)]);
      return;
    }
    this.port.postMessage(["ready", this.core.latency, this.core.version(), this.core.strips, this.core.describeText(), this.core.quality, RK_CORE_VERSION, rkParamSum(), RK_BUILD]);
  }

  // Seconds on the context clock, less the lag -> engine sample time. Nothing given, or the past, means now (0).
  at(when) {
    if (!(when > 0)) return 0;
    const t = Math.round(when * sampleRate) - this.offset;
    return t > 0 ? t : 0;
  }
  setLateLimit(seconds) { this.lateFrames = seconds > 0 && seconds < Infinity ? Math.max(1, Math.round(seconds * sampleRate)) : 0; }

  // Puts a command in the list of things to come.
  hold(m, when) { this.put(m, when, this.arrived++); }
  put(m, when, order) {
    const w = this.heldWhen, q = this.heldOrder, ms = this.heldMsg;
    let i = w.length;
    w.push(when); q.push(order); ms.push(m);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (w[up] < when || (w[up] === when && q[up] < order)) break;
      w[i] = w[up]; q[i] = q[up]; ms[i] = ms[up];
      i = up;
    }
    w[i] = when; q[i] = order; ms[i] = m;
  }
  // Takes out the soonest one (of two with the same time, the one that arrived first).
  unhold() {
    const w = this.heldWhen, q = this.heldOrder, ms = this.heldMsg, first = ms[0];
    const when = w.pop(), order = q.pop(), m = ms.pop(), n = w.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let down = 2 * i + 1;
        if (down >= n) break;
        if (down + 1 < n && (w[down + 1] < w[down] || (w[down + 1] === w[down] && q[down + 1] < q[down]))) down++;
        if (when < w[down] || (when === w[down] && order < q[down])) break;
        w[i] = w[down]; q[i] = q[down]; ms[i] = ms[down];
        i = down;
      }
      w[i] = when; q[i] = order; ms[i] = m;
    }
    return first;
  }

  // Takes the notes that are waiting out of the list, for one strip or (-1) for all. Everything else stays,
  // in the order it had. This makes new lists, which is garbage, but only when a page presses stop.
  forget(strip) {
    const w = this.heldWhen.slice(), q = this.heldOrder.slice(), ms = this.heldMsg.slice();
    this.heldWhen.length = 0; this.heldOrder.length = 0; this.heldMsg.length = 0;
    for (let i = 0; i < ms.length; i++) if (ms[i][0] !== "n" || (strip >= 0 && ms[i][1] !== strip)) this.put(ms[i], w[i], q[i]);
  }

  onMessage(m) {
    const c = this.core;
    if (m[0] === "close") { this.close(); return; }
    if (!c) {
      // Nothing can be done without an engine; a call that waits for an answer gets one.
      if (m[0] === "reel" || m[0] === "inst" || m[0] === "wav" || m[0] === "sample") this.port.postMessage(["done", m[1], undefined, "rk-sound: the sound engine is not running"]);
      return;
    }
    switch (m[0]) {
      // Notes and settings wait for the start of the next block, where the two clocks are read together.
      default: this.pending.push(m); break;
      case "meter": this.meterEvery = m[1] > 0 ? Math.max(128, Math.round(m[1] * sampleRate)) : 0; break;
      case "speed": this.speedTo = Math.min(2, Math.max(0, +m[1] || 0)); if (m[2] >= 0) this.glide = m[2]; break;
      case "tick": this.tickEvery = m[1] > 0 ? Math.max(128, Math.round(m[1] * sampleRate)) : 0; break;
      case "late": this.setLateLimit(m[1]); break;
      case "watch": {
        const list = this.watched;
        for (let i = list.length - 1; i >= 0; i--) if (list[i][0] === m[1] && list[i][1] === m[2]) list.splice(i, 1);
        if (m[3]) list.push([m[1], m[2], 0, 0, 0, 0]);
        break;
      }
      case "reel": {
        // Making, loading and reading reels allocates; like loading, it runs between audio blocks.
        let result, error = null;
        try { result = c.reelCall(m[2], m.slice(3)); } catch (err) { error = String(err && err.message || err); }
        this.port.postMessage(["done", m[1], result, error]);
        break;
      }
      case "inst":
      case "wav":
      case "sample": {
        // Loading allocates. In a browser the engine has one thread, so this runs between audio blocks.
        let result, error = null;
        try {
          if (m[0] === "inst") { result = c.loadInstrument(m[2]); this.pendingCollect = true; }
          else if (m[0] === "wav") result = c.addWav(m[2], m[3]);
          else result = c.addSample(m[2], m[3], m[4]);
        } catch (err) { error = String(err && err.message || err); }
        this.port.postMessage(["done", m[1], result, error]);
        break;
      }
    }
  }

  // The page has finished with this engine: free it and stop being called.
  close() {
    this.stopped = true;
    this.tape = null;
    this.pending.length = 0;
    this.heldWhen.length = 0; this.heldOrder.length = 0; this.heldMsg.length = 0;
    if (this.core) { try { this.core.destroy(); } catch (err) {} this.core = null; }
    this.port.onmessage = null;
    if (typeof this.port.close === "function") this.port.close();
  }

  // A browser stops calling process() for good the first time it throws, and the page hears nothing. So
  // an error is caught here: that block is silent, the page is told, and the next block is tried as usual.
  process(inputs, outputs) {
    if (this.stopped) return false;
    const out = outputs[0];
    if (!out || !out.length) return true;
    try {
      this.render(inputs, out);
      this.errorRun = 0;
    } catch (err) {
      for (let ch = 0; ch < out.length; ch++) out[ch].fill(0);
      this.errors++;
      this.errorText = String(err && err.message || err);
      if (++this.errorRun >= RK_ERRORS_BEFORE_STOP) {
        // It fails every time: say so once and stay silent, without a message for every block.
        this.stopped = true;
        this.port.postMessage(["stopped", this.errorText, this.errorRun]);
        return false;
      }
    }
    // What went wrong lately, said at most once a second however often it happened.
    if (this.errors && currentFrame - this.errorAt >= sampleRate) {
      this.errorAt = currentFrame;
      this.port.postMessage(["error", this.errorText, this.errors]);
      this.errors = 0;
    }
    return true;
  }

  render(inputs, out) {
    const c = this.core, n = out[0].length;
    const t = this.tape, stopped = this.speed === 0 && this.speedTo === 0;
    // Where the tape is, in frames on the clock the page counts by: the context's clock less the lag.
    const here = currentFrame - this.lag;
    this.offset = t ? Math.round(here - (c.time() - t.have + t.pos)) : currentFrame - c.time();
    // Commands whose time has come near go to the engine first: they were sent before anything that
    // arrived since the last block.
    const horizon = (here + n) / sampleRate + RK_AHEAD;
    const p = this.pending;
    let told = p.length > 0;
    while (this.heldMsg.length && this.heldWhen[0] <= horizon) { told = true; rkDispatch(c, this.unhold(), this._at); }
    if (p.length) {
      // pendingAt moves on before each command is applied, so one that throws is not tried again.
      while (this.pendingAt < p.length) {
        const m = p[this.pendingAt++], at = RK_WHEN_INDEX[m[0]], when = at === undefined ? 0 : m[at];
        if (when > horizon) {
          // More than an hour ahead is a mistake, as it is to the engine (milliseconds given for seconds,
          // or a time of "never"): it would wait in the list for good.
          if (when - horizon < RK_FARTHEST) this.hold(m, when);
          else c._once(m[0] === "n" ? "a note was given a time more than an hour ahead, and was not played (times are in seconds, counted as rk.now() counts them)" : "a call was given a time more than an hour ahead, and was ignored (times are in seconds, counted as rk.now() counts them)");
          continue;
        }
        if (m[0] === "x") this.forget(m[1]);   // the notes waiting here, as well as the ones the engine holds
        if (m[0] === "n") {
          // A note asked for now on a tape that has stopped is let go: it would only pile up with the others and sound when it starts.
          if (stopped && !(when > 0)) continue;
          // A note whose time passed too long ago is dropped: played now it would land in a heap with every
          // other late one. Settings and note-offs are never dropped; late, they happen now.
          // (A time below zero is a time too: one from before the clock started, as a page gets when it
          // takes something off rk.now() in its first moments.)
          if ((when > 0 || when < 0) && this.lateFrames && here - when * sampleRate > this.lateFrames) { this.late++; continue; }
        }
        rkDispatch(c, m, this._at);
      }
      p.length = 0;
      this.pendingAt = 0;
    }
    if (c.problems.length) { this.port.postMessage(["problems", c.problems.slice()]); c.problems.length = 0; }
    const dry = inputs[0], send = inputs[1];
    const hasIn = dry && dry.length > 0, hasSend = send && send.length > 0;
    if (t || this.speedTo !== 1) this.playTape(out, n, hasIn && dry, hasSend && send, told);
    else {
      this.make(n, n, hasIn && dry, hasSend && send);
      c.blocks(n);
      out[0].set(c.blockL);
      if (out[1]) out[1].set(c.blockR);
      this.lastL = c.outL[n - 1]; this.lastR = c.outR[n - 1];
    }
    if (this.pendingCollect || c.needsCollect) { this.pendingCollect = false; c.needsCollect = false; c.collect(); }   // frees a replaced instrument, after the block that stopped using it
    // Late notes dropped here, commands the engine had no room for, and bad values it had to clear: the
    // page hears of them at most once a second.
    const lost = c.dropped() >>> 0, cleared = c.recovered() >>> 0;
    if ((this.late || lost !== this.lostSeen || cleared !== this.clearedSeen) && currentFrame - this.countsAt >= sampleRate) {
      this.countsAt = currentFrame;
      this.port.postMessage(["counts", this.late, (lost - this.lostSeen) >>> 0, (cleared - this.clearedSeen) >>> 0]);
      this.late = 0;
      this.lostSeen = lost;
      this.clearedSeen = cleared;
    }
    if (this.meterEvery) {
      this.meterCount += n;
      if (this.meterCount >= this.meterEvery) {
        this.meterCount = 0;
        const msg = this.meterMsg, peaks = msg[1], watched = this.watched;
        for (let i = 0; i < peaks.length; i++) peaks[i] = c.peak(i);
        for (let i = 0; i < watched.length; i++) c.insertMeterInto(watched[i][0], watched[i][1], watched[i], 2);
        msg[2] = c.peak(-1); msg[3] = c.gainReduction(); msg[4] = c.voices(); msg[5] = lost; msg[7] = cleared;
        this.port.postMessage(msg);
      }
    }
    if (this.tickEvery) {
      this.tickCount += n;
      if (this.tickCount >= this.tickEvery) { this.tickCount = 0; this.tickMsg[1] = (currentFrame + n - this.lag) / sampleRate; this.port.postMessage(this.tickMsg); }
    }
  }

  // Renders k engine frames. Outside sound arrives n frames at a time whatever the tape does, so it is stretched to fit.
  make(k, n, dry, send) {
    const c = this.core;
    if (!dry && !send) { c.render(k); return; }
    c.inputs(k);
    if (dry) { this.fit(c.inL, dry[0], k, n); this.fit(c.inR, dry[1] || dry[0], k, n); }
    if (send) { this.fit(c.sendL, send[0], k, n); this.fit(c.sendR, send[1] || send[0], k, n); }
    c.renderEx(k, !!dry, !!send);
  }
  fit(to, from, k, n) {
    if (k === n) { to.set(from); return; }
    for (let i = 0; i < k; i++) { const x = (i * n) / k, j = Math.floor(x), a = from[j]; to[i] = a + (from[Math.min(n - 1, j + 1)] - a) * (x - j); }
  }

  // One block with the tape running at some other speed, or on its way there.
  playTape(out, n, dry, send, told) {
    const c = this.core;
    if (!this.tape) {
      this.tape = { l: new Float32Array(n * 2 + 8), r: new Float32Array(n * 2 + 8), have: 1, pos: 1 };   // one frame already heard, to curve from
      this.tape.l[0] = this.lastL; this.tape.r[0] = this.lastR;
    }
    const t = this.tape, from = this.speed;
    let to = from + (this.speedTo - from) * (this.glide > 0 ? 1 - Math.exp(-n / (this.glide * sampleRate)) : 1);
    if (Math.abs(this.speedTo - to) < 0.0005) to = this.speedTo;
    let a = from, step = (to - from) / n, moved = n * from + (step * n * (n + 1)) / 2;
    // Back at normal speed the tape may be stopped between two frames. Lean on it for one block, so that from then on every frame is played as it was made.
    const settle = from === 1 && to === 1 && t.pos % 1 !== 0;
    if (settle) { moved = n + Math.ceil(t.pos) - t.pos; a = moved / n; }
    if (from === 0 && to === 0) moved = told ? 1 : 0;   // stopped, it creeps when there is something for the engine to take in
    const end = settle ? Math.ceil(t.pos) + n : t.pos + moved, k = Math.floor(end) + 3 - t.have;
    if (k > 0) {
      if (t.have + k > t.l.length) for (const s of ["l", "r"]) { const b = new Float32Array((t.have + k) * 2); b.set(t[s].subarray(0, t.have)); t[s] = b; }
      this.make(k, n, dry, send);
      // Copied one by one: a view of the first k frames would be a new object every block.
      const L = c.outL, R = c.outR, tl = t.l, tr = t.r, at = t.have;
      for (let i = 0; i < k; i++) { tl[at + i] = L[i]; tr[at + i] = R[i]; }
      t.have += k;
    }
    if (from === 0 && to === 0) { out[0].fill(0); if (out[1]) out[1].fill(0); }
    else { this.readTape(out[0], t.l, n, t.pos, a, step); if (out[1]) this.readTape(out[1], t.r, n, t.pos, a, step); }
    const drop = Math.floor(end) - 1;
    t.l.copyWithin(0, drop, t.have); t.r.copyWithin(0, drop, t.have); t.have -= drop; t.pos = end - drop;
    this.lag += n - moved; this.speed = to;
    // The page works the lag out for itself while the speed holds, so it only has to hear about changes.
    if (from !== to || settle) { if (this.told++ % 4 === 0 || to === this.speedTo) this.port.postMessage(["tape", (currentFrame + n) / sampleRate, this.lag / sampleRate, to]); }
    else this.told = 0;
  }
  // Reads n frames of one channel off the tape, from place p, at speed v changing by `step` a frame.
  readTape(o, x, n, p, v, step) {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(p), f = p - j, y0 = x[j - 1], y1 = x[j], y2 = x[j + 1], y3 = x[j + 2];
      let y = y1;
      if (f > 0) y += f * (0.5 * (y2 - y0) + f * (y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3 + f * (0.5 * (y3 - y0) + 1.5 * (y1 - y2))));
      v += step; p += v;
      if (v < 0.12) { const g = Math.max(0, v / 0.12); y *= g * g * (3 - 2 * g); }   // a head hears less and less of a tape that is stopping
      o[i] = y;
    }
  }
}
registerProcessor("rk-sound", RKProcessor);
