# rodikirk.com (rk 001)

Static site, served by GitHub Pages from `master`. A push to `master` is a public deploy. Rodi tests in production: when he asks for a change, build it, check it (the build, `node rk/check.mjs`, and the page in a browser) and push it to `master` without asking first. Other sessions work here too, so fetch first and never force a push.

Look: this site uses rk-design (~/dev/rk-design). Read its DESIGN.md and this site's sleeve sheet (catalogue/sheets/rk-001.md) before any UI work.
Use only rk-design tokens, type styles and parts. No new colours, fonts, radii, shadows or gradients; if something is missing, add it to rk-design first.
Run rk-design's avoid list (rules/avoid.json) over any new styles before calling UI work done.

Every page is built: edit `site.json`, `content.json` or `_pieces/`, then run `python3 _build.py`. Never edit a built .html by hand, and never bump a `?v=`. README.md says how to add a widget.

Sound: every widget plays through rk-sound (~/dev/rk-sound). `rk-sound/` holds a copy of its web build (`make web`, then copy `rk-sound.global.js`, `rk-processor.js`, `rk-sound.wasm` from `web/dist/`). `common.js` sets it up as `Audio`; the voices the pages share (`Audio.pluck`, `bell`, `kick`...) are set there too, from rk-sound's presets; copy a preset's file into `rk-sound/presets/` before using it. Sound needs a web server (not file://).

The copy of rk-design in `rk/` is synced from rk-design (`make sync-write` there). Do not edit it here. Run `node rk/check.mjs` before pushing: it fails if the copy is behind or was edited by hand.
