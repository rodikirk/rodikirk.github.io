// in-c-sounds: ten voices and the room they share. No clock or drawing.
//
// Everything here is struck or plucked, softly: felt, fingers, a wool mallet. You hear each note begin, then a dark round
// tone that dies away. No pads, no slow starts. `octave` is where a voice sits; the pattern itself is never changed.
// `ring` is how long a note is held, in seconds; its own decay is heard inside that. `cut` rounds off the top.
// The sends set how far back a voice stands: felt, nylon, bass and marimba close and nearly dry; bell, harp and vibes further off.
// `level` brings them all to the same loudness (test/levels.mjs). test/space.mjs checks attack, softness and place.
// `voices` is how many notes of a sound can overlap. rk-sound shares 40 between the synth sounds (kalimba, vibes,
// harp), 24 between the additive ones (felt, marimba) and 16 between the rest of a kind, and a note that finds none free is lost, so those add up to a little less. test/notes.mjs checks.
const InCSounds = (() => {
  const v = (name, octave, level, ring, sends, { cut, ...body }) => ({ name, octave, level, ring, sends, cut, patch: { format: "rk-sound-1", id: "in-c-" + name, name, category: "keys", ...body } });
  const VOICES = [
    // A piano with felt on the strings: the thump of the hammer, then the note. The high partials go first.
    v("felt", -1, 0.93, 1.6, { room: 0.22, reverb: 0.08 }, { type: "additive", gain: -13, voices: 11, cut: 3600.0, additive: { partials: [[1, 1, 1], [1.0012, 0.45, 0.8], [2.0016, 0.42, 0.55], [3.0054, 0.16, 0.36], [4.0128, 0.08, 0.26], [5.0249, 0.03, 0.2]], decay: 3, keyDecay: 0.4, a: 0.003, r: 0.35, damp: true, strike: 0.34, strikeHz: 600, strikeDecay: 0.03, velBright: 0.85, spread: 0.1, vel: 0.7, level: 0.5 } }),
    // A nylon string under a fingertip.
    v("nylon", 0, 1.10, 4, { room: 0.2, reverb: 0.11 }, { type: "pluck", gain: 1, voices: 8, cut: 3600.0, pluck: { decay: 3.2, bright: 0.2, pick: 0.25, damp: 0, keyDecay: 0.4, velBright: 0.6, vel: 0.7, level: 0.6 } }),
    // A big wooden bar and a wool mallet.
    v("marimba", -1, 0.62, 3, { room: 0.22, reverb: 0.11 }, { type: "additive", gain: -4, voices: 11, cut: 3600.0, additive: { partials: [[1, 1, 1], [3.98, 0.16, 0.16], [2, 0.04, 0.4]], decay: 1.3, keyDecay: 0.5, a: 0.002, strike: 0.3, strikeHz: 520, strikeDecay: 0.022, velBright: 0.8, spread: 0.08, vel: 0.7, level: 0.5 } }),
    // A struck tine over a tone bar, played gently.
    v("tine", 0, 0.96, 1.4, { reverb: 0.17, delay: 0.05 }, { type: "fm", gain: -13, voices: 8, cut: 4200.0, fm: { ratio1: 1, ratio2: 1, m21: 0.9, decay1: 4, decay2: 0.6, ratio3: 1, ratio4: 14, m43: 0.5, out3: 0.4, decay3: 3, decay4: 0.12, attack: 0.002, release: 0.4, detune: 2, drift: 0.12, velMod: 0.8, keyScale: 0.55, vel: 0.7, level: 0.5 } }),
    // A metal tongue on a wooden box. The overtone is only there for the first moment.
    v("kalimba", 0, 1.36, 1.6, { room: 0.22, reverb: 0.2, delay: 0.06 }, { type: "synth", gain: -11, voices: 11, cut: 5000.0, synth: { saw: 0, sine: 1, fmRatio: 6, fmAmt: 0, fmEnv: 0.8, fmVel: 0.6, fa: 0.001, fd: 0.07, fs: 0, fr: 0.05, filter: "off", a: 0.002, d: 1.3, s: 0, r: 0.3, drift: 0.12, vel: 0.7, level: 0.5 } }),
    // A steel tongue and a soft mallet: almost a pure tone, with a rounded knock.
    v("drum", -1, 0.94, 3, { room: 0.25, reverb: 0.2 }, { type: "west", gain: -4.5, voices: 14, cut: 3400.0, west: { fold: 0.02, foldEnv: 0.14, foldVel: 0.15, sym: 0, body: 0.7, fm: 0, fmRatio: 2, attack: 0.002, decay: 2.8, hold: 0, lpg: 1, tone: 60, res: 0.15, drift: 0.1, vel: 0.7, level: 0.5 } }),
    // A metal bar over a tube, a soft mallet, and the motor turning slowly.
    v("vibes", 0, 1.37, 2.4, { reverb: 0.34, delay: 0.06 }, { type: "synth", gain: -11, voices: 11, cut: 4500.0, synth: { saw: 0, sine: 1, fmRatio: 4, fmAmt: 0, fmEnv: 0.5, fmVel: 0.6, fa: 0.001, fd: 0.16, fs: 0, fr: 0.1, filter: "off", a: 0.002, d: 2.4, s: 0, r: 0.5, lfoAmp: 0.18, lfoRate: 4.4, drift: 0.1, vel: 0.7, level: 0.5 } }),
    // A harp string pulled with the soft of a thumb: a rounded wave whose filter closes in a tenth of a second.
    v("harp", 1, 1.48, 2, { reverb: 0.36, delay: 0.08 }, { type: "synth", gain: -11, voices: 11, cut: 5900.0, synth: { saw: 0, tri: 1, sine: 0.3, filter: "svf", cut: 800, res: 0.02, fenv: 2.6, fa: 0.001, fd: 0.1, fs: 0, fr: 0.1, key: 0.8, velCut: 0.8, a: 0.002, d: 1.5, s: 0, r: 0.4, drift: 0.12, vel: 0.7, level: 0.5 } }),
    // A small bell, touched rather than hit.
    v("bell", 1, 1.24, 2.2, { reverb: 0.45, delay: 0.1 }, { type: "fm", gain: -13, voices: 7, cut: 5900.0, fm: { ratio1: 1, ratio2: 3.5, m21: 0.5, decay1: 2.6, decay2: 0.3, ratio3: 1, ratio4: 7, m43: 0.3, out3: 0.25, decay3: 2.2, decay4: 0.1, attack: 0.002, release: 1, detune: 3, drift: 0.1, velMod: 0.8, keyScale: 0.6, vel: 0.7, level: 0.5 } }),
    // A double bass string pulled with a finger.
    v("bass", -1, 0.78, 3, { room: 0.2, reverb: 0.06 }, { type: "pluck", gain: 0, voices: 5, cut: 2100.0, pluck: { decay: 2.6, bright: 0.08, pick: 0.22, damp: 0, keyDecay: 0.4, velBright: 0.5, vel: 0.7, level: 0.8 } }),
  ];
  // One room for everyone. The reverb waits a moment and stays behind, so the start of each note and the place it comes from are clear.
  function room(rk, bpm) {
    rk.master.tempo(bpm).delay({ sync: 0.75, feedback: 0.32, tone: 1800, pingpong: 0.3, level: 1 }).reverb({ size: 1.2, decay: 2.6, damp: 4200, predelay: 0.035, lowcut: 220, level: 1.35 }).room({ size: 1, level: 1 });
    rk.master.tape({ drive: 0.2, wow: 0.05, flutter: 0.02 }).compressor({ threshold: -14, ratio: 2, attack: 0.04, release: 0.25, makeup: 0 });
    return Promise.all(VOICES.map((v) => rk.loadInstrument(v.patch)));
  }
  const dress = (rk, strip, voice) => rk.strip(strip).use(voice.patch.id).filter(voice.cut ? "lp" : "off", voice.cut).sends({ delay: 0, reverb: 0, room: 0, ...voice.sends });
  // How one note is played: the first of a pattern leans, the beat a little, and nobody is a machine about it.
  function touch(voice, { pitch, k, beat, length }, spb, rand = Math.random) {
    const written = length * spb, soft = length < 0.4 && beat % 0.5 ? 0.09 : 0;
    return { pitch: pitch + 12 * voice.octave, velocity: 0.48 + (k === 0 ? 0.13 : 0) + (beat % 1 === 0 ? 0.08 : 0) - soft + rand() * 0.12, duration: Math.max(voice.ring, written), late: rand() * 0.012 };
  }
  return { VOICES, room, dress, touch };
})();
if (typeof module !== "undefined") module.exports = InCSounds;
