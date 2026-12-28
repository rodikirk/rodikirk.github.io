# rodikirk.com

Personal site for Rodi Kirk. Catalogue number rk 001. Static HTML, CSS and JS (p5.js + Web Audio), one small build script (`_build.py`, Python, nothing to install). Served by GitHub Pages from `master` (`CNAME` → www.rodikirk.com). `.nojekyll` makes files serve as-is.

## Structure

Every page is built by `python3 _build.py`. **Never edit a built page**; edit what it is built from.

```
site.json             the list the site is built from: the widgets, their numbers, and the one that opens
content.json          the portfolio's words (edit in editor.html)
_pieces/<id>.html     the markup a widget needs, if any
_build.py             writes every page below, with a fingerprint on each file link (no ?v= to bump by hand)

index.html            built. The front page: the opening widget
<id>.html             built. One page per widget
portfolio/            built. One project to a screen, in sections for music, Melodics, education and design
music/ melodics/ education/ design/ sketches.html   built. Redirects from the old addresses

bar.css / bar.js      the bar along the top of every page, and the menu that drops from it (the widgets, then the portfolio)
place.js              going from one widget to the next without loading a page
common.js             for widgets: the sound engine, the sound switch, barH
scales.js             the twelve scales the widgets share, and how to climb them
scale-picker.js/.css  the creature that is the scale, and the pop-up to choose another (every widget in the menu but in c)
loop-pedal.js/.css    record what you play and add to it (strings and shapes)
tape-echo.js          a tape echo any sketch can send its sound to: one loop of tape, one control for how much and how long (fifths)
accents.js            how hard each step is leant on: accents from an evolving polymeter (cells and ticker)
characters.js         what each sound looks like: shapes and pads draw from it
phone.css             what every widget does on a phone. Loaded last
theme.js              the field of colour: reads colours from rk.css; theme(), nextTheme()
style.css             layout shared by the widgets
sub.css, portfolio.js the portfolio: its layout, and the page taking each screen's colour
portfolio-art.js      the portfolio's drawings: the Melodics app, and the three ideas behind it
rk/, rk-sound/        rk-design and rk-sound, copied in
<id>.js, <id>.css     each widget
amen-break.m4a/.wav/.js, amen-hits.js   the Amen break (the page loads the m4a, a third of the size, and the wav if that fails), its odds, and where each hit starts. Remake amen-hits.js: uv run --with numpy --no-project python _build_amen_hits.py
ticker-rates.js       a year of ECB rates for ticker. Refresh: python3 _build_ticker_rates.py
assets/portfolio/      the portfolio's pictures, up to 1300 px
assets/thumbs/        square pictures of the sketches, for the portfolio
assets/share/         the picture a shared link shows, one per page
sitemap.xml, robots.txt   built. For search engines
games/                small music machines (rk 003), at rodikirk.com/games. Reached from its screen in the portfolio, not from the menu. A copy: made in the music-games repo and put here by its tools/publish.py. Never edit it here
```

## The widgets

**What finished means** is in `STANDARD.md`. Every widget in the menu should meet it.

Each has a catalogue number, `rks 001` and up, given in the order they were started and never reused. The build stops at a missing, repeated or skipped one. The same numbers are in rk-design's catalogue: once a new sketch is live, run `node tools/catalogue.mjs sketches` in rk-design and it is added there. The number shows on the spine, not in the menu. It is also the widget's key: 7 opens rks 007 (not on shapes, where every key plays). `orbits` is rks 004 and is off the site (`"off": true`); its code is in the git history before 49e2c01. `record`, `bounce` and `roll` are out of the menu for now (`"hidden": true`): their pages still open by address. Take the word out to bring one back. `shapes` was called keys until 22 December 2026 (`"was": "keys"` forwards the old address).

**Add one:** put `<id>.js` here (and `<id>.css`, `_pieces/<id>.html` if it needs them), add a line to `pieces` in `site.json` with the next number (the build says which if it is wrong), run `python3 _build.py`. In its setup call `chrome()`, then lay out below `barH` (or `var(--bar)` in CSS). Ignore presses on `.bar, .menu`, and on `.who, .picker` if it has the scale picker (how to add that is at the top of `scale-picker.js`). **Things stay where they are from page to page:** the scale stands at the left of the bottom row (scale-picker.css puts it there), and at the other end of that row is the one extra a widget has (type, loop, the layout, how it works, steps). Play and its buttons are beside the scale, or on a phone held upright in a row above it. `--low` in `bar.css` is how far that row stands off the edge. The bar says "rodi kirk" on every page but in c. Set `"name"` if its name is not its file's name, as with `in-c` ("in c").

**pads** (rks 012) is a drum kit and two tones for finger drumming on a phone, in four layouts: `fingers` (flat, on its side), `thumbs` (held in both hands), `upright` (one hand) and `grid` (four by two). It opens in the one that suits the screen: `upright` on an upright phone or tablet, `fingers` on a phone on its side, `grid` on anything wider, and changes as the screen does. With a mouse and keys it always opens on `grid`, and another choice is not kept. The button with the layout's name goes to the next, and that is kept until you come round to the one that suits. Where you hit is heard (the middle of a pad is loud and full, the edge softer, shorter and higher), a drag on a drum is a roll, a drag along the notes plays each one, and a finger left on a drum quietens it. The rules are at the top of `pads.js`. On a computer each pad shows its key (`CODES`); space is the kick. Its sounds are the `KIT` table and its layouts are `LAYS`. Its loop pedal is hidden for now (`LOOP`). `pads.html?ms` shows its timing: touch (finger landing to note sent), engine, phone (what the browser reports for its own output) and the time to draw a frame, in milliseconds.

**amen** (rks 013) is the Amen break on four strings, to grab: hold a hit to repeat it, pull it up for faster repeats, rising pitch and tremolo, down to slow it like a tape, along to loop or reverse. Letting go throws it into the echo, a flick further. The nearer the string you land, the louder. Soon after the page opens a hand that is not there shows the pulls once, without a sound (`PATH`). Play and pause wind the whole sound up and down like a tape, on top of tilt (`spin`), and it goes on from where it stopped. The more it is mangled, the slacker the strings hang. After Zack Scholl's `amen` and `amenbreak` (MIT). The gestures and the timing rules are at the top of `amen.js`, the odds in `amen-break.js`. The drums have no symbols: each is a way for the string to move (`DRUMS`), an envelope that starts hard and tapers away. How big, long and fine each one is comes from the recording (`_build_amen_hits.py`). It plays the original recording. To use another, make the wav, run that script, set `PEAK` in `amen.js` to its first loud peak, and make the m4a: `afconvert -f m4af -d aac -b 192000 -q 127 -s 2 amen-break.wav amen-break.m4a`.

**fifths** (rks 014) is a melody drawn inside a ring, and the ring is the circle of fifths. Low to high is pitch, with a faint line for each note the key has. There are two ways to make the melody, chosen in the sheet. *Draw*: any shape; a bar begins as the finger lands, the band plays under it, and on the lift it goes round in whole bars with each note on the nearest half step. *Pull*: one line of two bars that behaves like a rope; tap a note to take it away. Each bar has one chord, picked by `fifths-harmony.js` to fit the melody, with the bass on its root. The ring is heavy: it turns by itself, slowly, the way it was last pushed, and a hand can lead it but not hurry it. The key moves one fifth at a time, on a beat, so a big turn passes through the keys between. The thick part of the ring is the scale's own notes where they stand by fifths, so every scale has its own shape, and what is not in the home key is in the spot colour. Three sliders are always on screen: which of six voices it is (its name is the slider's word), how long a note rings, and the tape echo (`tape-echo.js`: how much, and with it how long it goes on). The settings button opens the rest: the voices by name, and one line with three beads to pull (strike, ring, room), each two ways. How a shape changes a voice is in `fifths-sound.js`. Every touch sounds as the finger lands; the bead is where the time is as it is heard, wireless headphones included. `fifths.html?ms` shows how long a phone takes, as on pads. After dessertplanet's `fifths` for monome crow; none of its code is here. `fifths.html?test` puts its state on `window.fifths` for tests.

**cells** (rks 009) is the Game of Life on strings. Touch an empty place to add a bead, touch a bead to take it off, drag to draw beads or sweep them away (a quick sweep takes the strings beside it too). A finger left on the board holds the generation, so its phrase goes round again. The space round the board strums what is on it. Voice, tempo, swing, what plays, the order, hold and clear are in the settings on every screen. A phone turned on its side has fewer strings; the whole pattern is kept until something changes.

**in c** (rks 010) is Terry Riley's piece for eight players on strings. A string sounds as you touch it. Tap rests a player or brings them back, drag or throw moves them, hold brings them forward (with nothing playing, they play their line), and up or down pulls the string or strums across them. Run a finger along the long string to hear the piece; lift it to send everyone there. Who plays what is in `in-c-players.js`.

**Stopping like tape:** on cells and in c, play winds the sound up and stop runs it down with rk-sound's `speed()` (`reel` in both files). While the tilt is on it leaves the tape alone. If a page is left while the tape is stopping, set `speed(1)` and the master level back.

**acid** (rks 011) is a bassline you hold by its line. The line's shape is the filter's: `bendString` in `acid.js` runs the steps through the same kind of filter, so it is round when closed, square when open, and rings with squelch. The cutoff and resonance slides are always on screen, and pulling the line anywhere off its notes moves them too (up and down, left and right). Drag a note to move it, tap it to go round louder, silent and back, stroke from one note to the next to slide. The rest is behind the settings button. By keyboard: tab to the line; the keys are in the hidden help in `_pieces/acid.html`.

**ticker** (rks 007) plays the price of the New Zealand dollar. A finger on the line takes the beads to it: move to hear the prices, hold to repeat one, let go and it plays on from there. The figure at the top is the price under the bead, and its day. Tab to the line and the arrow keys go along it.

**rings** (rks 006) spells rodi kirk, or what you type: press "type", and up to 16 characters go straight onto up to eight rings. What is typed is not kept. A ring at rest sounds as you touch it, and a faster stroke is louder and brighter. Tap the empty middle, or press space, to start them all or stop them; a letter key plucks its ring. The rules are at the top of `rings.js`: half the words go left of the middle and half right (`halves`), and a space is a rest.

**strings** (rks 001) is six strings. One sounds as the finger lands; anywhere between two brushes the nearer one. Pull and let go and it snaps, louder the further it was pulled; a faster strum is louder. A bead stays where each was last plucked, and space strums them from their beads, or stops them. The strings move in steps of 1/180 s whatever the screen's rate.

**shapes** (rks 005) is thirty keys, each a character. They are on the page from the start, small and faint, and what you have just played stays in full colour. In the middle of one is loud and round, near its edge soft and bright. Draw across them for a run, hold one to roll it, hold two or more and they take turns (`roll`). Space sets what you last played going round as a loop, or `OPENING` if nothing has been played. The colour is changed by the mark in the bar; space used to do it.

**The loop pedal** (strings and shapes): press to record, to close, then to add. The word beside it is stop while the loop runs, and clear once it is stopped. Space stops and starts it too.

**Search engines and shared links:** `_build.py` writes each page's title, description, address, the card a shared link shows, and the same facts as data, plus `sitemap.xml` (home, what is in the menu, the portfolio) and `robots.txt`. The words come from `site.json`: `short` and `description` for a widget, `person` for the front page. The site's address is `SITE` in `_build.py`; it has the www, because the one without forwards there. Every widget needs a picture in `assets/share/<id>.png`, 1200 by 630, or the build stops. The name Rodi Kirk is the only one shown; his other names are in `person`, for search engines.

**What a widget is:** `info` in `site.json`, a paragraph each, the first set larger. `_build.py` puts an i beside the name in the bar, on every page in the same place, and the sheet it opens; `bar.js` opens and closes it and keeps presses and keys from reaching the widget behind. Leave `info` out and there is no i.

**Tilt:** `tilt.js` says how far a phone leans from upright, for any widget that lists it in `scripts`. Call `Tilt.start()` from a tap: an iPhone asks permission first. Which lean is which speed is set there, once, for every page. `Tilt.mount()` puts the button in a tray (`tilt.css`). On cells, in c and amen it is the speed of the tape, by rk-sound's `speed()`: count time there with `Tilt.lag` or `rk.now()`. Acid bends its own notes. On ticker it is the speed of the clock only, and the notes keep their pitch. Neither the simulator nor a desktop browser has the sensor, so try it on a phone.

**One place:** choosing a widget from the menu does not load a page. `place.js` fetches the next page, sweeps up what the last widget started (listeners, timers, observers), swaps the markup and the styles, and runs the next one's scripts inside a function. What was sounding rings on and fades (`Audio.leave()` in `common.js`), the audio output stays open so the first touch sounds at once, and the lines of one turn into the lines of the next. Every widget still opens by itself at its own address, and if a change fails the page is loaded. For this a widget needs a function `outline()` that says what it looks like: `{ lines: [[x, y, x, y, ...], ...], dots: [[x, y, r], ...] }`. It must not wait for "load" or "DOMContentLoaded". It can listen for "place-leave" on the document if it has something of its own to put away.

**Colours:** going from one widget to another picks a colour at random, never one of the last three (`field()` in `place.js`). Loading a page keeps the last colour, unless `opens` in `site.json` names one (strings).

**Which one opens:** `opening` in `site.json`. It is rings.

## Edit the portfolio

1. Open `editor.html` (locally or at rodikirk.com/editor.html), click text to edit, then **export json**.
2. Save the export over `content.json`.
3. `python3 _build.py`, then commit and push.

Each entry is one screen: `id` (its address, `/portfolio/#id`), `field` (the colour the page takes while it is read; neighbours should differ), `title`, `role`, `body`, `links`, and either `pic` (a picture in `assets/portfolio/`, with `alt`) or `art` (a drawing in `portfolio-art.js`). `intro` is a screen that opens a section and lists what follows; Melodics has one, to say what the app is.

**The sketches** at the end of design are every widget in the menu, newest first, straight from `site.json`. Each needs a picture, `assets/thumbs/sketch-<id>.jpg`, or the build stops. Take a new one when a widget's look changes.

**The email address** at the foot is `email`, under `portfolio` in `site.json`.

## Publish

```sh
python3 _build.py
python3 -m http.server 8000   # preview at localhost:8000
git push                      # push to master → Pages deploys (~30–60s)
```
