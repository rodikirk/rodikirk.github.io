# What a finished sketch is

Rings set this. Each sketch should feel like an object you pick up, not a page with controls.

1. **It answers as the finger lands.** Anything at rest that makes a sound makes it on `pointerdown`, not on the lift. The very first touch on an iPhone can only sound as it lifts, so when `Audio.running` is false, play on release instead. Never both.
2. **The sound is ready before the first touch.** `common.js` starts the engine as the page opens. The sketch loads its own instruments and sets its effects in `setup()`, not on the first note. Nothing sounds before a touch: test `Audio.running`, not `Audio.ctx`.
3. **How you touch is heard.** Speed, distance pulled and place change loudness and brightness, and pan follows the place. Two touches that look different never sound the same.
4. **Nothing is dead.** Every mark on the screen answers a touch, and so does the empty space, with something that fits.
5. **You work it by its own parts.** Prefer bending, pulling, tapping or throwing the drawing over a button, slider or label. Keep a control only if the drawing cannot do the job. Everything a removed control did must still be possible, and by keyboard too.
6. **It starts and stops well.** Starting winds up, stopping coasts or rings out; nothing cuts. Stop, then start, brings back what was there. Space does both on every sketch.
7. **It shows itself.** Within a second of opening it moves once, silently, in the way you would move it. No instructions on the screen.
8. **It is alive at rest, and costs nothing at rest.** What a hand does leaves something to see. When nothing moves, nothing is drawn.
9. **It comes back.** From another tab, a phone call or a turned phone it is in time and in place.
10. **It holds up.** 60 frames a second on a phone slowed four times. Press targets of 44 px. `prefers-reduced-motion` respected. Works from 320 px wide to a desktop, on its side too, and uses the room it has.

Keep: the look (rk-design tokens only), where things stand on the page (README, "Things stay where they are"), the words Rodi wrote, and the sound he chose. Changes to sound are changes to how it answers, not a new voice.
