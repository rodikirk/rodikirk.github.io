// What each part is called in each style, song by song. One word each: letters a to z and figures 0 to 9. Taken from the sounds the songs were restyled
// with, and stand-ins until Rodi's own table. The 808 goes by the drums' name.
//           hands       band       original   minimal      orchestra
const NAMES = [{
  melody: ["kalimba", "guitar", "marimba", "vibes", "violins"],
  synth: ["kora", "organ", "synth", "keys", "clarinet"],
  drums: ["sabar", "drumkit", "drums", "claves", "bongos"],
}, {
  melody: ["kalimba", "wurli", "keys", "vibes", "piano"],
  synth: ["ngoni", "wahwah", "synth", "guitar", "violas"],
  drums: ["sabar", "drumkit", "drums", "claves", "bongos"],
}, {
  melody: ["balafon", "guitar", "marimba", "vibes", "violins"],
  synth: ["ngoni", "fuzz", "synth", "organ", "clarinet"],
  drums: ["sabar", "drumkit", "drums", "claves", "bongos"],
}];
const called = (part, style) => NAMES[song][part][style];
