# rodikirk.com

Personal site for Rodi Kirk. Catalogue number rk 001. Static HTML, CSS and JS (p5.js + Web Audio), no build step for the pages themselves. Served by GitHub Pages from `master` (`CNAME` → www.rodikirk.com). `.nojekyll` makes files serve as-is.

## Structure

```
index.html            home: "rings". Flick a ring, its ball plays the letters; rings lock to a shared pulse
rings.js              home interaction (rates, phases, hold to slow, flick to speed up, effects)
rk/                   rk-design, copied in: rk.css, rk.js, fonts (see "The look" below)
theme.js              the field of colour: reads colours from rk.css; theme(), nextTheme()
common.js             Web Audio voices, the rolling "set" bar, bio header
style.css             home + sketch layout (bump ?v= in the html when changing it)
strings.html / .js    homepage variant: name + music / education / design ride four tuned strings
keys.html / .js       homepage variant: every key is a sound + shape and inks the bio
bounce.html / .js     homepage variant: throw the ball, hits land on 16ths and print the bio
ticker.html / .js / .css   sketch: the NZ dollar's price as a string, stepped through as an arpeggio (after Mark Wheeler's The Arp Index)
ticker-rates.js       a year of ECB rates for ticker; the page fetches the days since from frankfurter.dev. Refresh: python3 _build_ticker_rates.py
roll.html / .js / .css     sketch: two hands play generated music on a scrolling piano roll (after Daniel Rigler's hands)
roll-music.js         writes roll's notes
roll-sounds.js        roll's sounds and pairs; the presets it uses are copied from rk-sound into rk-sound/presets/
cells.html / .js / .css   sketch: the Game of Life as a sequencer, beads on strings (after Sven Arweiler's zellen)
sketches.html         "more sketches" list (record, bounce v1 in _archive/v1)
music/ education/ design/   sub pages, generated from content.json
sub.css               sub page layout
assets/thumbs/        square thumbnails for the sub pages
```

## The look

Colour, type, the mark, the drawn name, the spine and the parts come from [rk-design](https://github.com/rodikirk/rk-design) (private), version 0.4.0, copied into `rk/`. Nothing in this repo sets a colour or a font of its own.

- To update: in rk-design run `make sync-write`. It copies the new build into `rk/`, bumps `?v=` on the links and rebuilds the sub pages. Then review, commit and push here.
- `node rk/check.mjs` fails if this copy is behind rk-design or if a file in `rk/` was edited by hand. Never edit `rk/rk.css`, `rk/rk.js` or `rk/fonts/` here; `rk/start.js` is this site's own.
- `favicon.svg`, `favicon-32.png` and `apple-touch-icon.png` are the rk mark in the home field (ochre).
- On the strings page the name is live type cut by its string (`strings.js`, `cutHeight`), the moving twin of the drawn name on the other pages.

## Edit the sub pages

1. Open `editor.html` (locally or at rodikirk.com/editor.html), click text to edit, then **export json**.
2. Save the export over `content.json`.
3. `python3 _build_subpages.py` rebuilds `music/`, `education/`, `design/` and `content.js`.
4. Commit and push.

## Publish

```sh
python3 -m http.server 8000   # preview at localhost:8000
git push                      # push to master → Pages deploys (~30–60s)
```
