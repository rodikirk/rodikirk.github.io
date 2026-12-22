# rodikirk.com

Personal site for Rodi Kirk. Catalogue number rk 001. Static HTML, CSS and JS (p5.js + Web Audio), one small build script (`_build.py`, Python, nothing to install). Served by GitHub Pages from `master` (`CNAME` → www.rodikirk.com). `.nojekyll` makes files serve as-is.

## Structure

Every page is built by `python3 _build.py`. **Never edit a built page**; edit what it is built from.

```
site.json             the list the site is built from: the widgets and their numbers, which one opens, the CV
content.json          the portfolio's words (edit in editor.html)
_pieces/<id>.html     the markup a widget needs, if any
_build.py             writes every page below, with a fingerprint on each file link (no ?v= to bump by hand)

index.html            built. The front page: writes in the widget that opens
<id>.html             built. One page per widget
portfolio/            built. Music, education and design, a section each on one page
music/ education/ design/ sketches.html   built. Redirects from the old addresses

bar.css / bar.js      the bar along the top of every page and the menu that drops from it
visit.js              when and where the visitor is, and the rule for which widget opens
common.js             for widgets: the scale, the sound engine, the sound switch, the bio header, barH
theme.js              the field of colour: reads colours from rk.css; theme(), nextTheme()
style.css             layout shared by the widgets
sub.css, portfolio.js the portfolio
rk/, rk-sound/        rk-design and rk-sound, copied in
<id>.js, <id>.css     each widget
ticker-rates.js       a year of ECB rates for ticker. Refresh: python3 _build_ticker_rates.py
assets/thumbs/        square thumbnails for the portfolio
```

## The widgets

Each has a catalogue number, `rkw 001` and up, given in the order they were started and never reused. The same numbers are in rk-design's catalogue. The number is also its key: 7 opens rkw 007 (not on keys, where every key plays). `orbits` is rkw 004 and is off the site (`"off": true`); its code is in the git history before 49e2c01.

**Add one:** put `<id>.js` here (and `<id>.css`, `_pieces/<id>.html` if it needs them), add a line to `pieces` in `site.json` with the next number, run `python3 _build.py`. In its setup call `chrome()`, then lay out below `barH` (or `var(--bar)` in CSS). Ignore presses on `.bar, .menu`. Set `"named": true` if the widget spells out "rodi kirk" itself; otherwise the bar says it.

**Which one opens:** `opening` in `site.json`.

| Value | What happens |
|---|---|
| `"rings"` | always that one |
| `"random"` | any of `openers`, never the same twice running |
| `"daily"` | one of `openers` a day, the same for everybody |
| `{"5": "strings", "18": "rings"}` | by the hour on the visitor's clock |

Try one without changing anything: `/?open=random`, `/?open=daily`, `/?open=cells`.

**Start from the visit:** any widget can read `VISIT.hour`, `.part` (morning, day, evening, night), `.day`, `.zone` ("Europe/London") and `.seed` (one number a day). It comes from the visitor's own clock; nothing is asked for or sent. ticker uses it to open on the local currency. Test with `?zone=Europe/London&hour=7`.

## The CV

Put the file here and name it in `site.json` (`"cv": "rodi-kirk-cv.pdf"`, or a web address), then build. The small "· rk 001" at the foot of the portfolio and of the menu becomes the link to it. With no CV set there is no link. This hides it from a casual visitor only: this repository is public, so leave out a home address and phone number.

## The look

Colour, type, the mark, the drawn name, the spine and the parts come from [rk-design](https://github.com/rodikirk/rk-design) (private), version 0.4.0, copied into `rk/`. Nothing in this repo sets a colour or a font of its own.

- To update: in rk-design run `make sync-write`. It copies the new build into `rk/`, and rebuilds the pages. Then review, commit and push here.
- `node rk/check.mjs` fails if this copy is behind rk-design or if a file in `rk/` was edited by hand. Never edit `rk/rk.css`, `rk/rk.js` or `rk/fonts/` here; `rk/start.js` is this site's own.
- `favicon.svg`, `favicon-32.png` and `apple-touch-icon.png` are the rk mark in the home field (ochre).
- On the strings page the name is live type cut by its string (`strings.js`, `cutHeight`), the moving twin of the drawn name in the bar.

## Edit the portfolio

1. Open `editor.html` (locally or at rodikirk.com/editor.html), click text to edit, then **export json**.
2. Save the export over `content.json`.
3. `python3 _build.py`, then commit and push.

## Publish

```sh
python3 _build.py
python3 -m http.server 8000   # preview at localhost:8000
git push                      # push to master → Pages deploys (~30–60s)
```
