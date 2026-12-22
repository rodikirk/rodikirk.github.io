// roll-sounds: what the two hands can play. Each sound is an rk-sound instrument: a preset from
// rk-sound/presets/ (named by its id) or one written here in the same format, with its own effects.
// `level` brings every sound to the same loudness in its hand; test/levels.mjs measures it.
// `short` sounds die away too soon to hold a slow chord, so the chords kind passes over them.
const RollSounds = (() => {
  const own = (id, name, body) => ({ format: "rk-sound-1", id: "roll-" + id, name, category: "keys", ...body });
  const OWN = [
    // Dusty: a soft electric piano off a worn tape, through an early sampler.
    own("dusty", "Dusty", { type: "synth", voices: 10, synth: { sine: 1, tri: 0.35, fmRatio: 1, fmAmt: 0.25, fmEnv: 1.1, fd: 0.4, filter: "ladder", cut: 900, res: 0.1, fenv: 0.8, key: 0.4, a: 0.006, d: 3.2, s: 0.25, r: 0.35, lfoPitch: 16, lfoRate: 0.7, drift: 0.8, vel: 0.6, level: 0.5 },
      fx: { grit: { rate: 13000, bits: 10 }, drive: 0.35, room: 0.2, reverb: 0.08 } }),
    // Glass: high sines that swell in and shimmer.
    own("glass", "Glass", { type: "synth", voices: 10, synth: { sine: 1, octave: 1, fmRatio: 3.5, fmAmt: 0.5, fmEnv: 0.5, fa: 0.3, fd: 1.5, fs: 0.4, filter: "off", uni: 2, det: 7, spread: 0.9, a: 0.22, d: 2, s: 0.7, r: 1.4, lfoAmp: 0.3, lfoRate: 3.1, drift: 0.3, vel: 0.5, level: 0.5 },
      fx: { chorus: 1, reverb: 0.5 } }),
    // Chip: two square-wave channels from an old games console.
    own("chip", "Chip", { type: "synth", voices: 10, synth: { pulse: 1, pw: 0.25, filter: "off", a: 0.001, d: 0.25, s: 0.45, r: 0.05, drift: 0, phase: "reset", vel: 0.5, level: 0.4 },
      fx: { grit: { rate: 16000, bits: 6 }, delay: 0.12 } }),
    // Whistle: one breathy sine with vibrato that arrives late.
    own("whistle", "Whistle", { type: "synth", voices: 6, synth: { sine: 1, tri: 0.12, noise: 0.03, filter: "svf", cut: 5000, res: 0.05, a: 0.045, d: 0.4, s: 0.85, r: 0.16, penv: -1.5, pdecay: 0.06, lfoPitch: 24, lfoRate: 5.2, lfoDelay: 0.25, drift: 0.4, vel: 0.5, level: 0.5 },
      fx: { reverb: 0.38, delay: 0.16 } }),
    // Fuzz: saws pushed hard into the filter and the desk.
    own("fuzz", "Fuzz", { type: "synth", voices: 6, synth: { saw: 1, pulse: 0.4, uni: 2, det: 9, spread: 0.3, filter: "ladder", cut: 1500, res: 0.3, fenv: 1.8, fd: 0.25, fs: 0.3, key: 0.6, drive: 0.8, comp: 0.6, a: 0.002, d: 0.3, s: 0.7, r: 0.09, vel: 0.4, level: 0.5 },
      fx: { drive: 0.9, delay: 0.24, room: 0.15 } }),
    // Horn: a filter that opens like a breath.
    own("horn", "Horn", { type: "synth", voices: 6, synth: { saw: 1, tri: 0.3, filter: "ladder", cut: 380, res: 0.08, fenv: 2.4, fa: 0.07, fd: 0.35, fs: 0.55, fr: 0.2, key: 0.7, velCut: 1, a: 0.03, d: 0.3, s: 0.8, r: 0.14, lfoPitch: 9, lfoRate: 5, lfoDelay: 0.3, drift: 0.5, vel: 0.6, level: 0.5 },
      fx: { room: 0.3, reverb: 0.2 } }),
  ];
  const HARMONY = [
    { id: "electric-piano", name: "keys", level: 1.04 }, { id: "juno-pad", name: "pad", level: 0.95 }, { id: "roll-dusty", name: "dusty", level: 0.40 },
    { id: "drawbar-organ", name: "organ", level: 0.43 }, { id: "pluck", name: "nylon", level: 0.79, short: true }, { id: "juno-string", name: "strings", level: 0.83 },
    { id: "saw-stab", name: "stab", level: 1.17, short: true }, { id: "roll-glass", name: "glass", level: 0.19 }, { id: "roll-chip", name: "chip", level: 0.33 },
  ];
  const LEAD = [
    { id: "electric-piano", name: "keys", level: 1.07 }, { id: "bell", name: "bell", level: 1.05 }, { id: "roll-whistle", name: "whistle", level: 0.28 },
    { id: "roll-fuzz", name: "fuzz", level: 0.20 }, { id: "west-pluck", name: "wood", level: 0.83 }, { id: "roll-horn", name: "horn", level: 0.47 },
    { id: "mallet", name: "mallet", level: 1.15 }, { id: "roll-chip", name: "chip", level: 0.50 }, { id: "pluck", name: "nylon", level: 1.35 },
  ];
  // Pairs that belong together, each far from the one before it: [harmony, lead].
  const PALETTES = [["keys", "keys"], ["pad", "bell"], ["dusty", "whistle"], ["organ", "fuzz"], ["nylon", "wood"], ["strings", "nylon"], ["chip", "chip"], ["glass", "mallet"], ["stab", "horn"]];
  // What each kind of piece plays until you choose.
  const HOME = { hands: ["keys", "keys"], chords: ["pad", "bell"], loops: ["keys", "mallet"] };
  const PRESETS = [...new Set([...HARMONY, ...LEAD].map((s) => s.id))].filter((id) => !id.startsWith("roll-"));

  const find = (list, name) => list.find((s) => s.name === name);
  const fits = (kind, name) => !(kind === "chords" && find(HARMONY, name).short);
  const after = (list, i, ok) => { for (let k = 1; k <= list.length; k++) { const x = list[(i + k + list.length) % list.length]; if (ok(x)) return x; } return list[0]; };
  return {
    OWN, HARMONY, LEAD, PALETTES, HOME, PRESETS, fits,
    sound: (hand, name) => find(hand === "lo" ? HARMONY : LEAD, name),
    // The next sound for one hand, and the next pair for both. now is [harmony, lead].
    next(hand, now, kind) { const list = (hand === "lo" ? HARMONY : LEAD).map((s) => s.name), i = list.indexOf(now[hand === "lo" ? 0 : 1]); return after(list, i, (n) => hand === "hi" || fits(kind, n)); },
    pair(now, kind) { const i = PALETTES.findIndex((p) => p[0] === now[0] && p[1] === now[1]); return after(PALETTES, i < 0 ? PALETTES.findIndex((p) => p[0] === now[0]) : i, ([h, l]) => fits(kind, h) && (h !== now[0] || l !== now[1])); },
  };
})();
if (typeof module !== "undefined") module.exports = RollSounds;
