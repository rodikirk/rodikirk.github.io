// acid-sound: the two voices and the drums, as rk-sound instruments. No clock or drawing.
// acid-test has two voices as well, a saw and a square, each through a ladder filter that wanders by itself.
const AcidSound = (() => {
  const VOICES = ["saw", "square"];
  // tone and squelch are 0 to 1. wander is -1 to 1 and moves the filter a little, as his does.
  // hot is an accented note: more resonance, and an envelope that snaps shut faster.
  function patch(voice, hot, tone, squelch, wander = 0) {
    const square = voice === "square", cut = 130 * 2 ** (tone * 4.2 + wander * 0.3), res = Math.min(0.93, 0.25 + 0.6 * squelch + (hot ? 0.07 : 0) + wander * 0.03);
    return { format: "rk-sound-1", id: `a-${voice}${hot ? "-hot" : ""}`, name: voice, category: "bass", type: "synth", voices: 3,
      gain: (square ? -7.4 : -4.6) + (hot ? 1.5 : 0),
      synth: { saw: square ? 0 : 1, pulse: square ? 1 : 0, pw: 0.5, filter: "ladder", cut, res, comp: 0.45, drive: 0.55, key: 0.35, velCut: 0.6,
        fenv: 1.3 + 2 * squelch + (hot ? 0.7 : 0), fa: 0.001, fd: hot ? 0.2 : 0.38, fs: 0, fr: 0.1, a: 0.002, d: 1.6, s: 0.45, r: 0.035, drift: 0.12, vel: 0.4, level: 0.5 } };
  }
  const KIT = { format: "rk-sound-1", id: "a-kit", name: "drums", category: "kit", type: "kit", voices: 12, gain: 1.5, pads: [
    { note: 36, drum: { tone: 1, f0: 230, f1: 47, sweep: 0.07, tdecay: 0.36, noise: 0.12, nmode: "lp", nfreq: 2400, nq: 0.7, ndecay: 0.012, vel: 1, level: 1 } },
    { note: 39, drum: { tone: 0, noise: 1, nmode: "bp", nfreq: 1500, nq: 0.9, bursts: 3, burstGap: 0.011, burstDecay: 0.022, tailLevel: 0.6, ndecay: 0.16, vel: 1, level: 0.75 } },
    { note: 42, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 8000, nq: 0.71, ndecay: 0.04, vel: 1, level: 0.6 } },
    { note: 46, drum: { tone: 0, noise: 0.5, nmode: "hp", nfreq: 7000, nq: 0.71, ndecay: 0.2, vel: 1, level: 0.7 } },
  ] };
  // What the drums do on step i of a bar: [pad, velocity].
  const drums = (i) => [i % 4 === 0 && [36, 0.95], i % 8 === 4 && [39, 0.55], i % 4 === 2 ? [46, 0.55] : [42, i % 2 ? 0.3 : 0.42]].filter(Boolean);
  return { VOICES, patch, KIT, drums };
})();
if (typeof module !== "undefined") module.exports = AcidSound;
