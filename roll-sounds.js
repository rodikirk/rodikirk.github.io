// roll-sounds: what the two hands can play. Each sound is an rk-sound instrument: a preset from
// rk-sound/presets/ (named by its id) or one written here in the same format, with its own effects.
// Four kinds of voice make them: FM (keys, bell, glass, dusty), grains (cloud), the analogue synth and
// the plucked, struck and folded ones in the presets. `fx` puts effects on the strip: lofi, glue, haze.
// `level` brings every sound to the same loudness in its hand, effects and all; test/levels.mjs in the
// widget's own folder measures it.
// `short` sounds die away too soon to hold a slow chord, so the chords kind passes over them.
const RollSounds = (() => {
  const own = (id, name, body) => ({ format: "rk-sound-1", id: "roll-" + id, name, category: "keys", ...body });
  const OWN = [
    // Keys: an electric piano. Two pairs of sines, one for the body and one for the tine, which fades first.
    own("keys", "Keys", { type: "fm", gain: -13, voices: 12, fm: { ratio1: 1, ratio2: 1, m21: 1.7, decay1: 4.5, decay2: 1.6, ratio3: 1, ratio4: 14, m43: 0.9, out3: 0.55, decay3: 3.5, decay4: 0.3, attack: 0.002, release: 0.28, detune: 4, drift: 0.2, velMod: 0.8, keyScale: 0.45, vel: 0.65, level: 0.5 },
      fx: { chorus: 1, reverb: 0.14 } }),
    // Bell: a struck bar with a long clear tail; the metal in it is gone in half a second.
    own("bell", "Bell", { type: "fm", gain: -12, voices: 12, fm: { ratio1: 1, ratio2: 3.5, m21: 1.1, decay1: 5, decay2: 1.4, ratio3: 4, ratio4: 11, m43: 0.7, out3: 0.22, decay3: 1.8, decay4: 0.25, attack: 0.001, release: 1.8, detune: 5, drift: 0.12, velMod: 0.7, keyScale: 0.5, vel: 0.7, level: 0.5 },
      fx: { reverb: 0.35, delay: 0.1 } }),
    // Glass: high sines that swell in and beat slowly against each other.
    own("glass", "Glass", { type: "fm", gain: -16, voices: 12, fm: { ratio1: 2, ratio2: 7, m21: 0.5, decay1: 6, sus1: 0.7, decay2: 3, sus2: 0.35, ratio3: 2, ratio4: 4, m43: 0.35, out3: 0.8, decay3: 6, sus3: 0.65, decay4: 4, sus4: 0.3, attack: 0.24, release: 1.6, detune: 9, drift: 0.3, velMod: 0.5, keyScale: 0.5, vel: 0.5, level: 0.4 },
      fx: { chorus: 1, reverb: 0.35 } }),
    // Dusty: the same family as keys, softer, off a worn tape and through an early sampler.
    own("dusty", "Dusty", { type: "fm", gain: -13, voices: 12, fm: { ratio1: 1, ratio2: 1, m21: 1, decay1: 3.5, decay2: 0.9, ratio3: 1, ratio4: 3, m43: 0.5, out3: 0.4, decay3: 2.6, decay4: 0.35, attack: 0.005, release: 0.35, detune: 11, drift: 0.8, velMod: 0.6, keyScale: 0.5, vel: 0.6, level: 0.5 },
      fx: { drive: 0.3, room: 0.2, reverb: 0.08 } }),
    // Cloud: a few seconds of soft voices (see REEL), played as a drift of small overlapping pieces.
    own("cloud", "Cloud", { type: "grain", voices: 8, grain: { reel: 0, position: 0.2, speed: 0.11, size: 0.28, density: 13, jitter: 0.12, densityJitter: 0.5, root: 60, spread: 0.9, detune: 7, over: 0.16, sub: 0.12, attack: 0.3, release: 1.3, cutoff: 5200, vel: 0.5, level: 0.6 },
      fx: { chorus: 1, reverb: 0.25 } }),
    // Chip: two square-wave channels from an old games console.
    own("chip", "Chip", { type: "synth", gain: -9, voices: 10, synth: { pulse: 1, pw: 0.25, filter: "off", a: 0.001, d: 0.25, s: 0.45, r: 0.05, drift: 0, phase: "reset", vel: 0.5, level: 0.4 },
      fx: { delay: 0.12 } }),
    // Whistle: one breathy sine with vibrato that arrives late.
    own("whistle", "Whistle", { type: "synth", gain: -11, voices: 6, synth: { sine: 1, tri: 0.12, noise: 0.03, filter: "svf", cut: 5000, res: 0.05, a: 0.045, d: 0.4, s: 0.85, r: 0.16, penv: -1.5, pdecay: 0.06, lfoPitch: 24, lfoRate: 5.2, lfoDelay: 0.25, drift: 0.4, vel: 0.5, level: 0.5 },
      fx: { reverb: 0.38, delay: 0.16 } }),
    // Fuzz: saws pushed hard into the filter and the desk.
    own("fuzz", "Fuzz", { type: "synth", gain: -14, voices: 6, synth: { saw: 1, pulse: 0.4, uni: 2, det: 9, spread: 0.3, filter: "ladder", cut: 1500, res: 0.3, fenv: 1.8, fd: 0.25, fs: 0.3, key: 0.6, drive: 0.8, comp: 0.6, a: 0.002, d: 0.3, s: 0.7, r: 0.09, vel: 0.4, level: 0.5 },
      fx: { drive: 0.9, delay: 0.24, room: 0.15 } }),
    // Horn: a filter that opens like a breath.
    own("horn", "Horn", { type: "synth", gain: -7, voices: 6, synth: { saw: 1, tri: 0.3, filter: "ladder", cut: 380, res: 0.08, fenv: 2.4, fa: 0.07, fd: 0.35, fs: 0.55, fr: 0.2, key: 0.7, velCut: 1, a: 0.03, d: 0.3, s: 0.8, r: 0.14, lfoPitch: 9, lfoRate: 5, lfoDelay: 0.3, drift: 0.5, vel: 0.6, level: 0.5 },
      fx: { room: 0.3, reverb: 0.2 } }),
  ];
  const HARMONY = [
    { id: "roll-glass", name: "glass", level: 0.64, fx: { haze: { mix: 0.3, shimmer: 0.3, feedback: 0.74, damp: 5000, low: 200 } } },
    { id: "roll-keys", name: "keys", level: 0.79 }, { id: "juno-pad", name: "pad", level: 0.97 },
    { id: "roll-dusty", name: "dusty", level: 0.78, fx: { lofi: { mix: 0.9, rate: 15000, bits: 9, smooth: 0.6, hiss: 0.12, dust: 0.12 } } },
    { id: "drawbar-organ", name: "organ", level: 0.43, fx: { glue: { mix: 0.6, makeup: 3 } } }, { id: "pluck", name: "nylon", level: 0.80, short: true },
    { id: "roll-cloud", name: "cloud", level: 1.16, fx: { haze: { mix: 0.22, feedback: 0.7, low: 160 } } }, { id: "juno-string", name: "strings", level: 0.84 },
    { id: "saw-stab", name: "stab", level: 1.15, short: true, fx: { glue: { mix: 0.8, makeup: 4 } } }, { id: "roll-chip", name: "chip", level: 0.88, fx: { lofi: { mix: 1, rate: 16000, bits: 6, compand: 0, hiss: 0, smooth: 0.2 } } },
  ];
  const LEAD = [
    { id: "roll-bell", name: "bell", level: 0.89, fx: { haze: { mix: 0.4, shimmer: 0.35 } } }, { id: "roll-keys", name: "keys", level: 0.96 }, { id: "roll-whistle", name: "whistle", level: 0.88 },
    { id: "roll-fuzz", name: "fuzz", level: 0.41, fx: { glue: { mix: 1, makeup: 4, drive: 0.5 }, haze: { mix: 0.18 } } }, { id: "west-pluck", name: "wood", level: 0.90 }, { id: "roll-horn", name: "horn", level: 0.93 },
    { id: "mallet", name: "mallet", level: 1.09 }, { id: "roll-chip", name: "chip", level: 1.16, fx: { lofi: { mix: 1, rate: 16000, bits: 6, compand: 0, hiss: 0, smooth: 0.2 } } }, { id: "pluck", name: "nylon", level: 1.32 },
  ];
  // The lead sits in a bigger space than the harmony: more tape echo and plate on top of the sound's own, and
  // haze, a long blurred echo, behind them. It rolls off the lows, so the chords stay clear.
  const SPACE = { delay: 0.24, reverb: 0.22, haze: { mix: 0.28, time: 0.62, size: 1.7, diffusion: 0.7, feedback: 0.72, mod: 0.3, damp: 4800, low: 260, shimmer: 0 } };
  const SLOTS = ["lofi", "glue", "haze"];   // the order they run in on a strip
  // Pairs that belong together, each far from the one before it: [harmony, lead].
  const PALETTES = [["glass", "bell"], ["dusty", "whistle"], ["organ", "fuzz"], ["nylon", "wood"], ["cloud", "mallet"], ["strings", "nylon"], ["chip", "chip"], ["pad", "bell"], ["stab", "horn"], ["keys", "keys"]];
  // What each kind of piece plays until you choose. The page opens on chords.
  const HOME = { hands: ["keys", "keys"], chords: ["glass", "bell"], loops: ["keys", "mallet"] };
  const PRESETS = [...new Set([...HARMONY, ...LEAD].map((s) => s.id))].filter((id) => !id.startsWith("roll-"));

  // What cloud is made of: four seconds of a soft choir on C4. Each overtone sits a hair off true and swells in its own time.
  // It is made at the engine's own rate: converting it there takes over a second and holds up the first note.
  const REEL = { index: 0, make(rate) {
    const n = Math.round(rate * 4), channels = [new Float32Array(n), new Float32Array(n)];
    channels.forEach((c, side) => { for (let h = 1; h <= 9; h++) {
      const level = 0.3 / Math.pow(h, 1.25) * (h % 2 ? 1 : 0.75), w = 2 * Math.PI * 261.6256 * h * (1 + (side ? 1 : -1) * 0.0007 * ((h * 5) % 3 - 1)) / rate, slow = 2 * Math.PI * (1 + (h * 3) % 4) / n;
      // Each sine is the two samples before it: far quicker than asking for every one.
      const k = 2 * Math.cos(w), m = 2 * Math.cos(slow); let a1 = Math.sin(h * 2.1 - w), a2 = Math.sin(h * 2.1 - 2 * w), b1 = Math.sin(h * 1.7 + side - slow), b2 = Math.sin(h * 1.7 + side - 2 * slow);
      for (let i = 0; i < n; i++) { const a = k * a1 - a2, b = m * b1 - b2; a2 = a1; a1 = a; b2 = b1; b1 = b; c[i] += level * (0.65 + 0.35 * b) * a; }
    } });
    return { channels, sampleRate: rate };
  } };
  const PLATE = 1.2;
  // Empty the echoes and the plate, while the tape is held still and nothing can be heard. Otherwise what was
  // left ringing comes back when the tape is let go. unhush puts the echo back; dress puts the haze back.
  function hush(rk) {
    const now = worn.get(rk) || {}; rk.master.delay({ feedback: 0 }).reverb({ size: PLATE * 0.98 });   // a new size starts with an empty plate
    for (const key in now) if (now[key].startsWith("haze")) { const [strip, slot] = key.split(":"); rk.strip(+strip).insert(null, undefined, +slot); now[key] = ""; }
  }
  const unhush = (rk) => rk.master.delay({ feedback: 0.46 }).reverb({ size: PLATE });
  // Get everything ready to play: the room both hands share, then the sounds.
  function load(rk) {
    rk.master.delay({ sync: 0.75, feedback: 0.46, tone: 2600, pingpong: 0.6, level: 1 }).reverb({ size: PLATE, decay: 3, damp: 5000, level: 1 });
    return Promise.all([rk.reel(REEL.index).load(REEL.make(rk.sampleRate || (rk.context && rk.context.sampleRate) || 48000)), ...OWN.map((o) => rk.loadInstrument(o)), rk.loadPresets(PRESETS)]);
  }
  // Give a hand's strip a sound: the instrument, its effects and its space. Asking for the same sound again leaves the echoes ringing.
  const worn = new WeakMap();   // engine -> what is in each strip's slots
  function dress(rk, strip, hand, s) {
    if (!worn.has(rk)) worn.set(rk, {});
    const now = worn.get(rk), at = rk.strip(strip).use(s.id).gain(s.level), fx = { ...s.fx };
    if (hand === "hi") {
      fx.haze = { ...SPACE.haze, ...fx.haze };
      const own = (OWN.find((o) => o.id === s.id) || rk.presets.get(s.id) || {}).fx || {};
      at.sends({ delay: (own.delay || 0) + SPACE.delay, reverb: (own.reverb || 0) + SPACE.reverb });
    }
    SLOTS.forEach((name, slot) => {
      const key = strip + ":" + slot, want = fx[name] ? name + JSON.stringify(fx[name]) : ""; if ((now[key] || "") === want) return;
      now[key] = want; const box = at.insert(want ? name : null, undefined, slot); if (want) box.setAll(fx[name]);
    });
    return at;
  }

  const find = (list, name) => list.find((s) => s.name === name);
  const fits = (kind, name) => !(kind === "chords" && find(HARMONY, name).short);
  const after = (list, i, ok) => { for (let k = 1; k <= list.length; k++) { const x = list[(i + k + list.length) % list.length]; if (ok(x)) return x; } return list[0]; };
  return {
    OWN, HARMONY, LEAD, PALETTES, HOME, PRESETS, load, dress, hush, unhush, fits,
    sound: (hand, name) => find(hand === "lo" ? HARMONY : LEAD, name),
    // The next sound for one hand, and the next pair for both. now is [harmony, lead].
    next(hand, now, kind) { const list = (hand === "lo" ? HARMONY : LEAD).map((s) => s.name), i = list.indexOf(now[hand === "lo" ? 0 : 1]); return after(list, i, (n) => hand === "hi" || fits(kind, n)); },
    pair(now, kind) { const i = PALETTES.findIndex((p) => p[0] === now[0] && p[1] === now[1]); return after(PALETTES, i < 0 ? PALETTES.findIndex((p) => p[0] === now[0]) : i, ([h, l]) => fits(kind, h) && (h !== now[0] || l !== now[1])); },
  };
})();
if (typeof module !== "undefined") module.exports = RollSounds;
