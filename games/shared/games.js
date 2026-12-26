// The games: order, field of colour, and every word they say about themselves.
// how: what to do, in one short line, shown before you play.  unit: what the score is measured in.
// tag: what it trains, in a word or two, shown on the menu until there is a score for today.
// more: "up" when a bigger score is better.
export const SITE = { cat: "rk 003", name: "small music machines" };
// The menu, strongest first. RESTING games are off the menu: their pages still open by address. Move a name to bring one back, then run tools/pages.py.
export const HOME = "https://www.rodikirk.com/games/";
export const ORDER = ["chop", "drop", "decks", "motif", "process", "stab", "ghost", "patch", "null", "leap"];
export const RESTING = ["dub", "pocket", "ribbon", "splice", "drift"];
export const GAMES = {
  decks: { field: "ochre", line: "Beatmatch two records by ear", tag: "beatmatching", unit: "ms apart",
    how: "Match the speeds, line up the kicks, let go." },
  pocket: { field: "clay", line: "Find where the drummer sits", tag: "swing", unit: "ms off",
    how: "Shift your kick, snare and swing until it feels like theirs." },
  drop: { field: "ink", line: "Bring it back on the one", tag: "counting bars", unit: "ms from the one",
    how: "The track cuts out. Tap to bring it back on the one." },
  dub: { field: "bush", line: "Ride the echo, count the bars", tag: "echo", unit: "bars", more: "up",
    how: "Hold to drop the band out. Ride the echo. Let go on the one." },
  null: { field: "cream", line: "Rebuild the beat until it cancels", tag: "drum patterns", unit: "nulls",
    how: "Copy their beat. Null it, and you hear only what's wrong." },
  chop: { field: "blue", line: "Play the chopped break back", tag: "breaks", unit: "bars", more: "up",
    how: "Hear a bar, play it back. Keep going until you slip." },
  ghost: { field: "bush", line: "Catch the ghost note early", tag: "dynamics", unit: "dB",
    how: "A quiet hit is getting louder. Tap its step early." },
  ribbon: { field: "bush", line: "Slide to the note", tag: "pitch", unit: "cents off",
    how: "Slide from the first note to the last. Lift to land it." },
  leap: { field: "sand", line: "Play the leap from where you are", tag: "intervals", unit: "leaps", more: "up",
    how: "You get a leap. Play it from your last note, up or down." },
  motif: { field: "pink", line: "Work out the riff by ear", tag: "melody", unit: "tries",
    how: "Five notes, six tries. You hear it once before each." },
  splice: { field: "sand", line: "Put the cut tape back together", tag: "tape", unit: "rolls",
    how: "Hear a tune once, then put the cut tape back in order." },
  process: { field: "clay", line: "Notice when the loop changes", tag: "loops", unit: "loops to notice",
    how: "One note in the loop will move. Tap the one that did." },
  stab: { field: "ochre", line: "Match the chord in the groove", tag: "chords", unit: "semitones out",
    how: "Their chord, then yours. Move your notes to match." },
  drift: { field: "ink", line: "Keep three oscillators pure", tag: "tuning", unit: "cents out",
    how: "Slide until the wobble stops. Then hold it there." },
  patch: { field: "blue", line: "Match the synth patch by ear", tag: "synthesis", unit: "% off",
    how: "Move the controls until yours sounds like theirs." },
};
