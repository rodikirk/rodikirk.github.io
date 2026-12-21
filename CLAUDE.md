# rodikirk.com (rk 001)

Static site, served by GitHub Pages from `master`. A push to `master` is a public deploy: work on a branch and let Rodi review first.

Look: this site uses rk-design (~/dev/rk-design). Read its DESIGN.md and this site's sleeve sheet (catalogue/sheets/rk-001.md) before any UI work.
Use only rk-design tokens, type styles and parts. No new colours, fonts, radii, shadows or gradients; if something is missing, add it to rk-design first.
Run rk-design's avoid list (rules/avoid.json) over any new styles before calling UI work done.

The sub pages are built: edit `content.json`, run `python3 _build_subpages.py`. See README.md.
