// Shared by every widget: the scale, the sound engine, the sound switch, and the words on the record.
const BIO = "rodi kirk · producer, dj, film scorer · builds tools that help people learn to play · auckland & berlin · ";

// Colours, theme() and nextTheme() live in theme.js, which reads them from rk-design (rk/rk.css).

// D minor pentatonic across a few octaves.
const SCALE = [0, 3, 5, 7, 10];
function scaleFreq(step, base = 146.83) { // D3
  const oct = Math.floor(step / SCALE.length);
  const deg = ((step % SCALE.length) + SCALE.length) % SCALE.length;
  return base * Math.pow(2, oct + SCALE[deg] / 12);
}

// ---------- audio ----------
// Sound is rk-sound (rk-sound/, built from ~/dev/rk-sound). rkWidgetAudio starts it and gives the turntable deck; the
// voices every page can play are below: bell, pluck, kick, hat, clap, tom. Browsers only start sound from a gesture, and
// on phones only the finger lifting counts; the engine keeps notes asked for in that gap and replays them,
// with their rhythm, the moment sound starts.
// A page may add engine options (more strips, decks) to RK_SOUND_OPTIONS before the first tap.
// The site has one audio output for as long as it is open. Each sketch has an engine of its own on it (see Audio.leave).
const RK_SOUND_OPTIONS = { baseUrl: "rk-sound/" };
try { RK_SOUND_OPTIONS.context = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" }); } catch (e) {}
function ownDoor() { const c = RK_SOUND_OPTIONS.context; if (c) (RK_SOUND_OPTIONS.destination = c.createGain()).connect(c.destination); }
ownDoor();
const Audio = rkWidgetAudio(RK_SOUND_OPTIONS);
Audio.onchange = () => soundSwitch.update();

// The shared voices are rk-sound's presets: a nylon string, a vibraphone, and drums with the grit of an early sampler.
// Strings and bars play on strip 0, close and nearly dry. The drums take strip 1 the first time one is hit, so a page
// that plays them must leave that strip alone. `wet` is how much goes to the echo; `pan` is -1 (left) to 1.
{
  const start = Audio.unlock, KIT = "boom-bap-kit", key = (hz) => 69 + 12 * Math.log2(hz / 440), hard = (vel) => Math.sqrt(Math.min(1, Math.max(0, vel)));
  let kit = null;   // the engine that has the drums
  Audio.unlock = function () {
    const first = !this.rk, ctx = window.Place ? Place.core(() => start.call(this)) : start.call(this);   // the engine is the site's, not the sketch's
    if (first && this.rk) {
      this.rk.loadPresets(["nylon", "vibes", KIT]); this.rk.strip(0).sends({ room: 0.2, reverb: 0.12 });   // the kit too, so a first drum hit does not wait for a download (the engine drops a tap that waited over 0.15 s)
      // Every page's mix goes through a desk channel and onto a tape machine (rk-sound's house settings).
      // To hear the site without it, take this line out; one page can turn it off with rk.master.colour(false).
      this.rk.master.colour();
    }
    return ctx;
  };
  Audio.pluck = function (freq, vel = 0.7, bright = 0.5, wet = 0.3, when, pan = 0) { if (this.rk) this.rk.note({ strip: 0, instrument: "nylon", pitch: key(freq), velocity: hard(vel), bright, send: wet * 0.35, pan, when }); };
  Audio.bell = function (freq, vel = 0.6, dur = 1.2, wet = 0.35, when, pan = 0) { if (this.rk) this.rk.note({ strip: 0, instrument: "vibes", pitch: key(freq), velocity: hard(vel), duration: dur, send: wet * 0.35, pan, when }); };
  const hit = (pitch, vel, when, tune = 0, pan = 0) => {
    const rk = Audio.rk; if (!rk) return;
    if (kit !== rk) { kit = rk; rk.loadPreset(KIT); rk.strip(1).use(KIT); }
    rk.note({ strip: 1, instrument: KIT, pitch, velocity: hard(vel), tune, pan, when });
  };
  Audio.kick = (vel = 0.9, when) => hit(36, vel, when);
  Audio.clap = (vel = 0.6, when) => hit(39, vel, when);
  Audio.hat = (vel = 0.4, open = false, when) => hit(open ? 46 : 42, vel, when, 0, 0.2);
  Audio.tom = (freq, vel = 0.8, when) => hit(45, vel, when, 12 * Math.log2(freq / 110), Math.log2(freq / 156) * 0.6);
}
// Fetch and start the engine as the page opens, silently, so that the first touch has only to switch it on. A page sets its
// options in its own script, which runs after this one, so this waits for them all.
addEventListener("DOMContentLoaded", () => Audio.unlock());
// Leaving a sketch: no more notes, but what is sounding rings on into a longer room and fades while the next one opens.
{
  const plain = Object.getOwnPropertyDescriptors(Audio), base = { ...RK_SOUND_OPTIONS };
  Audio.leave = function () {
    const rk = this.rk, door = RK_SOUND_OPTIONS.destination, wasm = rk && rk._wasm;
    if (rk) {
      try { rk.cancelNotes(); rk.master.reverb({ decay: 5 }); for (let i = 0; i < rk.strips; i++) rk.strip(i).sends({ reverb: 0.5 }); } catch (e) {}
      rk.onstart = rk.onstop = null;
      if (door) { const t = door.context.currentTime; door.gain.setValueAtTime(1, t); door.gain.setTargetAtTime(0, t + 0.6, 0.7); }
      Place.core(() => setTimeout(() => { rk.close(); if (door) door.disconnect(); }, 4600));
    }
    const { muted } = this;
    for (const k of Object.keys(RK_SOUND_OPTIONS)) delete RK_SOUND_OPTIONS[k];
    Object.assign(RK_SOUND_OPTIONS, base, wasm ? { wasm } : {}); ownDoor();
    for (const k of Object.keys(this)) if (!(k in plain) && k !== "leave") delete this[k];
    for (const k in plain) if ("value" in plain[k] && typeof plain[k].value === "function") this[k] = plain[k].value;
    this.rk = null; this.ctx = null; this.muted = muted;
  };
}
// Leave the page (another tab or app, a locked phone) and the sketch stops itself; each one does that in its own script. Once
// what was ringing has faded the output is switched off, and it stays off, whoever asks, until the next tap or key.
{
  const c = RK_SOUND_OPTIONS.context; let resting = false, fading = 0;
  if (c) {
    const resume = c.resume.bind(c); c.resume = () => (resting ? Promise.resolve() : resume());
    for (const type of ["pointerdown", "pointerup", "touchend", "keydown", "click"]) window.addEventListener(type, () => { resting = false; }, { capture: true });
    document.addEventListener("visibilitychange", () => {
      clearTimeout(fading); if (document.hidden) fading = setTimeout(() => { resting = true; c.suspend().catch(() => {}); }, 4000);   // longer than a tape takes to stop (acid.js)
    });
    c.addEventListener("statechange", () => soundSwitch.update());
  }
}
window.siteAudio = Audio;   // for bar.js, which also runs on pages without sound

// Start audio from any gesture the browser accepts: mouse press, finger lift, key press.
for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) window.addEventListener(type, () => Audio.unlock(), { capture: true });
// iPhone: treat the page as media playback, so the silent switch doesn't mute it (Safari 17+).
try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}

// Sound switch, in the bar: says the site makes sound, shows whether it's on, mutes.
const soundSwitch = {
  el: null, pressed: 0, began: 0,
  mount(b) {
    addEventListener("pointerdown", () => { this.pressed = performance.now(); }, true);
    b.addEventListener("change", () => {
      // The press that lands on the switch may itself have started the sound, and moved the switch, before it is let go.
      if (!b.checked && this.began > this.pressed) b.checked = true;
      this.began = 0;
      if (!b.checked) Audio.setMuted(true);
      else { Audio.unlock(); Audio.setMuted(false); }
    });
    this.el = b; this.update();
  },
  update() {
    if (!this.el) return;
    if (Audio.on && !this.el.checked) this.began = performance.now();
    this.el.checked = Audio.on;
  },
};

// Every widget calls chrome() once, when it sets up. The bar and its menu are already in the page (_build.py writes
// them, bar.js runs them); this wires the sound switch and measures the bar, so a widget can lay itself out below it.
let barH = 0;
function chrome() { barH = document.querySelector(".bar").offsetHeight; soundSwitch.mount(document.querySelector(".sound input")); }
