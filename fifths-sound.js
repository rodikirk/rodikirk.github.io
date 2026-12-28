// fifths-sound: the voices of fifths, and the six things that shape one. No clock or drawing.
//
// The voices are rk-sound's presets, copied in with ids of their own so that shaping one here changes nothing elsewhere.
// A shape is six numbers from 0 to 1:
//   soft    how gently it is struck        tone    how bright it is
//   length  how long it rings              wobble  how worn the tape is
//   echo    how much comes back, and for how long (tape-echo.js)      space   how big the room is
const FifthsSound = (() => {
  const PATCHES = [
    {"format": "rk-sound-1", "id": "fifths-felt", "name": "felt", "category": "keys", "type": "additive", "gain": -13.51, "voices": 12, "restrike": true, "additive": {"partials": [[1, 1, 1], [1.0005, 0.45, 0.8], [2.0016, 0.5, 0.62], [3.0054, 0.22, 0.45], [4.0128, 0.13, 0.34], [5.0249, 0.07, 0.27], [6.043, 0.045, 0.22], [7.0683, 0.022, 0.18], [8.1018, 0.014, 0.15], [10.198, 0.006, 0.11]], "decay": 6.5, "keyDecay": 0.45, "a": 0.004, "s": 0, "r": 0.22, "damp": true, "strike": 4, "strikeHz": 650, "strikeDecay": 0.03, "velBright": 0.85, "spread": 0.25, "vel": 0.75, "level": 0.5}},
    {"format": "rk-sound-1", "id": "fifths-nylon", "name": "nylon", "category": "keys", "type": "pluck", "gain": -0.13, "voices": 12, "restrike": true, "pluck": {"decay": 3.0, "bright": 0.48, "pick": 0.25, "damp": 0.3, "keyDecay": 0.3, "velBright": 0.7, "vel": 0.8, "level": 0.6, "keyBright": 0.75, "noise": 0.12}},
    {"format": "rk-sound-1", "id": "fifths-wood", "name": "wood", "category": "keys", "type": "additive", "gain": -3.72, "additive": {"partials": [[1, 1, 1], [3.99, 0.32, 0.28], [9.3, 0.08, 0.1]], "decay": 0.9, "keyDecay": 0.5, "a": 0.001, "strike": 0.35, "strikeHz": 1600, "strikeDecay": 0.012, "velBright": 0.7, "spread": 0.15, "vel": 0.8, "level": 0.5}, "restrike": true, "voices": 12},
    {"format": "rk-sound-1", "id": "fifths-kalimba", "name": "kalimba", "category": "keys", "type": "additive", "gain": -6.46, "voices": 12, "restrike": true, "additive": {"partials": [[1, 1, 1], [2, 0.06, 0.5], [6.27, 0.35, 0.2], [17.55, 0.16, 0.07]], "decay": 1.7, "keyDecay": 0.4, "a": 0.001, "strike": 2.5, "strikeHz": 900, "strikeDecay": 0.025, "velBright": 0.75, "spread": 0.2, "vel": 0.8, "level": 0.5}},
    {"format": "rk-sound-1", "id": "fifths-vibes", "name": "vibes", "category": "keys", "type": "additive", "gain": -9.13, "voices": 12, "restrike": true, "additive": {"partials": [[1, 1, 1], [4, 0.34, 0.32], [10, 0.1, 0.1], [2, 0.03, 0.6]], "decay": 7, "keyDecay": 0.4, "a": 0.001, "strike": 1.5, "strikeHz": 2000, "strikeDecay": 0.012, "velBright": 0.75, "spread": 0.5, "vibRate": 5.2, "trem": 0.3, "vel": 0.8, "level": 0.5, "damp": true, "r": 1.2}},
    {"format": "rk-sound-1", "id": "fifths-music-box", "name": "music box", "category": "keys", "type": "additive", "gain": -8.17, "voices": 12, "restrike": true, "additive": {"partials": [[1, 1, 1], [2, 0.1, 0.6], [6.27, 0.3, 0.3], [17.55, 0.1, 0.12], [0.5, 0.05, 0.9]], "decay": 2.4, "keyDecay": 0.3, "a": 0.0008, "strike": 2, "strikeHz": 6000, "strikeDecay": 0.006, "velBright": 0.6, "spread": 0.45, "vel": 0.7, "level": 0.5}},
    {"format": "rk-sound-1", "id": "fifths-bass", "name": "bass", "category": "bass", "type": "pluck", "gain": -1.87, "voices": 4, "restrike": true, "pluck": {"decay": 2.4, "bright": 0.08, "pick": 0.22, "damp": 0.25, "keyDecay": 0.4, "velBright": 0.5, "vel": 0.7, "level": 0.8, "keyBright": 0.3, "noise": 0.16}},
  ];
  const CHORD = "fifths-chord", BACK = 2; PATCHES.push({ ...PATCHES[0], id: CHORD, name: "chord" });   // the band's chords are on felt, on a strip of their own
  const VOICES = PATCHES.slice(0, -2).map((p) => p.name), BASS = PATCHES[PATCHES.length - 2].id, STRIP = 1, LOW = 0;   // LOW: the strip the bass is on, out of reach of the shape
  const OPENING = { soft: 0.2, tone: 0.5, length: 0.45, wobble: 0.15, echo: 0.3, space: 0.35 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const patch = (voice) => PATCHES.find((p) => p.name === voice), id = (voice) => patch(voice).id;
  const seconds = (length) => 0.16 * 2 ** (length * 5);   // how long a key is held down: 0.16 to 5 s
  const cutoff = (tone) => 420 * 2 ** (tone * 4.8);       // 420 Hz to 11.7 kHz
  // What a shape does to a voice's own controls. A note already ringing keeps its strike; the filter moves under it.
  function controls(voice, s) {
    const p = patch(voice), b = p[p.type], decay = clamp(b.decay * 2 ** ((s.length - 0.45) * 4.4), 0.06, 14);
    if (p.type === "pluck") return { decay, bright: clamp(b.bright + (s.tone - 0.5) * 0.6 - s.soft * 0.25, 0.04, 1), pick: b.pick + (0.5 - b.pick) * s.soft };
    return { decay, a: b.a + 0.16 * s.soft ** 2.4, strike: (b.strike || 0) * (1 - s.soft) ** 1.6 * (0.5 + s.tone) };
  }
  const load = (rk) => Promise.all(PATCHES.map((p) => rk.loadInstrument(p)));
  let tape = null;   // the echo: the melody goes to it, and a little of the chords
  const behind = (seconds) => { if (tape) tape.time(seconds); };
  function room(rk) {
    tape = TapeEcho.on(rk);
    rk.master.reverb({ size: 1.2, decay: 2.8, damp: 4400, predelay: 0.03, lowcut: 200, level: 1.2 });
    rk.strip(STRIP).sends({ room: 0.16 }); rk.strip(LOW).sends({ room: 0.16, reverb: 0.06 });
    rk.strip(BACK).filter("lp", 1500, 0.04).gain(0.62).sends({ room: 0.2, reverb: 0.3 });
    rk.master.colour();   // a desk, then a tape machine, whose drift is the wobble
  }
  // Only what has changed is sent: a finger moves far more often than the engine wants to hear about it.
  const sent = {}, tell = (name, value, send) => { value = +value.toFixed(4); if (sent[name] !== value) { sent[name] = value; send(value); } };
  function shape(rk, voice, s) {
    const lane = rk.strip(STRIP);
    for (const [k, v] of Object.entries(controls(voice, s))) tell(voice + k, v, (x) => rk.setInstrument(id(voice), k, x));
    tell("tone", cutoff(s.tone), (x) => lane.filter("lp", x, 0.04));
    const { dry, send } = tape.wear(s.wobble).mix(s.echo);
    tell("gain", dry * (1 + 0.45 * (0.5 - s.tone) + 0.3 * s.soft), (x) => lane.gain(x));   // a dark sound is a quiet one, and a slow strike loses its knock: some of that is given back
    tell("space", (0.75 * s.space ** 1.3) / dry, (x) => lane.sends({ reverb: x })); tell("echo", send, (x) => { lane.sends({ chain: x }); rk.strip(BACK).sends({ chain: 0.22 * x }); });
    tell("wobble", 0.9 * s.wobble ** 1.4, (x) => rk.set("/master/insert/3/wobble", x));
  }
  return { PATCHES, VOICES, BASS, STRIP, LOW, BACK, CHORD, OPENING, id, seconds, cutoff, controls, load, room, shape, behind };
})();
if (typeof module !== "undefined") module.exports = FifthsSound;
