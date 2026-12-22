#!/usr/bin/env python3
"""Build every page of the site.

    python3 _build.py            the site, ready to publish
    python3 _build.py --preview  the same, with the CV link in place even if there is no CV yet

Reads   site.json        the widgets, their catalogue numbers, and which one the front page opens with
        content.json     the portfolio's words (edit in editor.html, export, save over it)
        _pieces/<id>.html   the markup a widget needs, if it needs any
Writes  index.html, one page per widget, portfolio/, cv/, content.js, and redirects from old addresses.

Links to the site's own files carry ?v=<fingerprint>, so a changed file is always fetched and nobody bumps a number.
"""
import hashlib, html, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PREVIEW = "--preview" in sys.argv
E = lambda s: html.escape(s, quote=True)
P = lambda *a: os.path.join(ROOT, *a)
read = lambda *a: open(P(*a), encoding="utf-8").read()

site = json.loads(read("site.json"))
content = json.loads(read("content.json"))
RK = json.loads(read("rk", "VERSION.json"))["version"]
SHOWN = [p for p in site["pieces"] if not p.get("off")]
CV = site.get("cv") or ("cv/" if PREVIEW else "")
if CV and not PREVIEW and not re.match(r"https?:", CV) and not os.path.isfile(P(CV)):
    sys.exit(f"site.json says the CV is {CV}, but there is no such file.")


def write(path, text):
    os.makedirs(os.path.dirname(P(path)) or ROOT, exist_ok=True)
    with open(P(path), "w", encoding="utf-8") as f:
        f.write(text)


def v(path):
    """A link to one of the site's files, with its fingerprint. rk/ goes by rk-design's version."""
    tag = RK if path.startswith("rk/") else hashlib.sha256(open(P(path), "rb").read()).hexdigest()[:8]
    return f"{path}?v={tag}"


def rich(s):
    """Escape body text but keep <em> (and turn <i> into <em>)."""
    s = re.sub(r"<(/?)i>", r"<\1em>", s)
    parts = re.split(r"(</?em>)", s)
    return "".join(p if p in ("<em>", "</em>") else html.escape(html.unescape(p), quote=False) for p in parts)


# ---------- shared by every page ----------
def css(path, up=""):
    return f'<link rel="stylesheet" href="{up}{v(path)}">'


def js(path, up="", how=" defer"):
    return f'<script src="{up}{v(path)}"{how}></script>'


def icons(up=""):
    return f"""<meta name="theme-color" content="#e8b23a">
<link rel="icon" href="{up}favicon.svg" type="image/svg+xml">
<link rel="icon" href="{up}favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{up}apple-touch-icon.png">"""


META = '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">'


def signature(up=""):
    """Small print. When there is a CV, the catalogue number is the way to it: a link that does not say so on sight."""
    if not CV:
        return '<p class="rk-small rk-dim rk-sig" data-cat="rk 001">Auckland</p>'
    href = CV if re.match(r"https?:", CV) else up + CV
    return f'<p class="rk-small rk-dim sig">Auckland <a class="rk-label" href="{E(href)}" rel="nofollow" aria-label="CV">· rk 001</a></p>'


def bar(piece=None, up="", portfolio=False):
    """The bar along the top of every page, and the menu that drops from it."""
    if piece:
        what = f'<span class="bar-what"><span class="rk-label">{piece["cat"]}</span><b>{piece["id"]}</b></span>'
    else:
        what = '<span class="bar-what"><b>play</b></span>'
    # A widget that spells the name itself does not need it said twice.
    name = "" if piece and piece.get("named") else f'\n  <a class="bar-name" href="{up or "./"}" aria-label="Rodi Kirk, home"><rk-name of="rodi kirk"></rk-name></a>'
    sound = "" if portfolio else '\n  <label class="sound"><span>sound</span><input type="checkbox" role="switch" class="rk-switch"></label>'
    rows = "\n".join(
        f'    <li><a href="{up}{p["id"]}.html"{" aria-current=\"page\"" if p is piece else ""}><span class="rk-label rk-dim">{p["cat"]}</span><b>{p["id"]}</b><span class="rk-small rk-dim">{E(p["line"])}</span></a><rk-string quiet></rk-string></li>'
        for p in SHOWN)
    field = '<button class="fieldbtn" type="button" aria-label="Next colour"><rk-mark kind="rk"></rk-mark></button>'
    return f"""<nav class="bar" aria-label="site">
  {field}{name if portfolio or not piece else ""}
  <button class="bar-pick" type="button" popovertarget="set"><rk-symbol name="menu"></rk-symbol>{what}</button>{name if piece else ""}
  <a class="rk-door bar-door" href="{up}portfolio/"{' aria-current="page"' if portfolio else ""}>portfolio</a>{sound}
  <rk-string quiet></rk-string>
</nav>
<div class="menu" id="set" popover aria-label="things to play">
  <ul>
{rows}
  </ul>
  <div class="menu-foot">{field}{signature(up)}</div>
</div>"""


def spine(cat="rk 001", name="rodi kirk"):
    return f'<rk-spine cat="{cat}" name="{name}"></rk-spine>'


# ---------- the widgets ----------
def piece_head(p):
    parts = [css("rk/rk.css"), css("bar.css"), css("style.css")] + [css(s) for s in p.get("styles", [])]
    parts += [js("bar.js")] + ([js("p5.min.js")] if p.get("p5") else []) + [js("rk-sound/rk-sound.global.js"), js("common.js")]
    parts += [js(s) for s in p.get("scripts", [])] + [js(p["id"] + ".js")]
    return "\n".join(parts)


def piece_body(p):
    own = P("_pieces", p["id"] + ".html")
    return f'{spine(p["cat"], p["id"])}\n{bar(p)}\n' + (read(own) if os.path.exists(own) else "")


# The colour has to be set before the page paints, so these do not wait.
def early(up=""):
    return "\n".join([js("theme.js", up, ""), js("visit.js", up, ""), f'<script type="module" src="{up}{v("rk/start.js")}"></script>'])


for p in SHOWN:
    # rk.css comes first so theme.js can read the colours from it.
    write(p["id"] + ".html", f"""<!doctype html>
<html lang="en" class="rk">
<head>
{META}
<title>rodi kirk · {p["id"]}</title>
<meta name="description" content="{E(p["description"])}">
<link rel="canonical" href="https://rodikirk.com/{p["id"]}.html">
{icons()}
{piece_head(p)}
{early()}
</head>
<body>
{piece_body(p)}</body>
</html>
""")

# ---------- the front page: it holds every widget's markup and writes in the one that opens ----------
inline = lambda x: json.dumps(x, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")
ids = {p["id"] for p in SHOWN}
rule = site["opening"]
named = set(rule.values()) if isinstance(rule, dict) else {rule} - {"random", "daily"}
if bad := (named | set(site["openers"])) - ids:
    sys.exit(f"site.json opens with {', '.join(sorted(bad))}, which is not a widget on the site.")
pages = {p["id"]: [piece_head(p), piece_body(p)] for p in SHOWN}
write("index.html", f"""<!doctype html>
<html lang="en" class="rk">
<head>
{META}
<title>Rodi Kirk · music, education, design</title>
<meta name="description" content="Rodi Kirk is a musician, producer and DJ, Director of Music &amp; Education at Melodics, and a designer of tools that help people learn to play. Based in Auckland.">
<link rel="canonical" href="https://rodikirk.com/">
<meta property="og:type" content="website">
<meta property="og:title" content="Rodi Kirk · music, education, design">
<meta property="og:description" content="Musician, producer and DJ. Director of Music &amp; Education at Melodics. Based in Auckland.">
<meta property="og:url" content="https://rodikirk.com/">
{icons()}
{css("rk/rk.css")}
{early()}
<script>
var PAGES = {inline(pages)};
var OPEN = openWith({inline(rule)}, {inline(site["openers"])}, Object.keys(PAGES));
document.write(PAGES[OPEN][0]);
</script>
<noscript>{css("bar.css")}{css("sub.css")}</noscript>
</head>
<body>
<script>document.write(PAGES[OPEN][1]);</script>
<noscript>{spine()}
{bar()}
<main><h1 class="rk-display">rodi kirk</h1><p class="rk-lead">Musician, producer and DJ. Director of Music &amp; Education at Melodics. Based in Auckland.</p></main></noscript>
</body>
</html>
""")


# ---------- the portfolio: one page, a section each for music, education and design ----------
def item(it):
    link = it.get("link") or {}
    # The arrow is a drawn symbol, so a typed one at the end of a label is dropped.
    label = re.sub(r"\s*→\s*$", "", link.get("label", ""))
    a = (f'\n      <a class="rk-link" href="{E(link["href"])}">{E(label)} <rk-symbol name="arrow-right"></rk-symbol></a>'
         if link.get("href") else "")
    return f"""  <li class="rk-item">
    <img src="../assets/thumbs/{E(it["thumb"])}" alt="{E(it.get("alt", ""))}" width="128" height="128" loading="lazy">
    <div class="rk-item__body">
      <div class="rk-item__head"><h3>{E(it["title"])}</h3><div class="rk-label rk-dim">{E(it["role"])}</div></div>
      <p>{rich(it["body"])}</p>{a}
    </div>
  </li>"""


def section(slug, d):
    string = "\n  <li><rk-string></rk-string></li>\n"
    return f"""<section id="{slug}" aria-labelledby="{slug}-title">
<h2 class="rk-title" id="{slug}-title">{E(slug)}</h2>
<p class="lede rk-lead rk-dim">{rich(d["lede"])}</p>
<ul class="work">
  <li><rk-string></rk-string></li>
{string.join(item(it) for it in d["items"])}
</ul>
</section>"""


def subpage(title, body, description="", canonical="", extra="", up="../", portfolio=False):
    return f"""<!doctype html>
<html lang="en">
<head>
{META}
<title>{E(title)}</title>
{f'<meta name="description" content="{E(description)}">' if description else ""}
{f'<link rel="canonical" href="{canonical}">' if canonical else '<meta name="robots" content="noindex, nofollow">'}
{icons(up)}
{css("rk/rk.css", up)}
{css("bar.css", up)}
{css("sub.css", up)}
{early(up)}
{js("bar.js", up)}{extra}
</head>
<body class="rk">
<a class="rk-hide" href="#main">Skip to the content</a>
{spine()}
{bar(up=up, portfolio=portfolio)}
{body}
</body>
</html>
"""


secs = content["pages"]
doors = "".join(f'<a href="#{s}">{s}</a>' for s in secs)
write("portfolio/index.html", subpage(site["portfolio"]["title"], f"""<main id="main">
<h1 class="rk-display">portfolio</h1>
<nav class="rk-doors jump" aria-label="sections">{doors}</nav>
{chr(10).join(section(s, d) for s, d in secs.items())}
<footer><a class="rk-door" href="mailto:rodi@melodics.com">email</a>{signature("../")}</footer>
</main>""", site["portfolio"]["description"], "https://rodikirk.com/portfolio/", "\n" + js("portfolio.js", "../"), portfolio=True))

# The CV's place, for looking at the link before there is a CV. Only in a preview; never published.
if PREVIEW and not site.get("cv"):
    write("cv/index.html", subpage("CV · Rodi Kirk", '<main id="main">\n<h1 class="rk-display">cv</h1>\n<p class="rk-lead">The CV goes here.</p>\n</main>'))
elif os.path.exists(P("cv", "index.html")) and "The CV goes here." in read("cv", "index.html"):
    shutil.rmtree(P("cv"))


# ---------- old addresses ----------
def moved(path, to, canonical):
    write(path, f'<!doctype html><html lang="en"><meta charset="utf-8"><title>Rodi Kirk</title><meta http-equiv="refresh" content="0; url={to}"><link rel="canonical" href="{canonical}"><a href="{to}">This page has moved.</a></html>\n')


for s in secs:
    moved(f"{s}/index.html", f"../portfolio/#{s}", "https://rodikirk.com/portfolio/")
moved("sketches.html", "./", "https://rodikirk.com/")

write("content.js", "// Generated by _build.py from content.json. Read by editor.html.\nwindow.SITE_CONTENT = " + json.dumps(content, indent=2, ensure_ascii=False) + ";\n")
print(f"{len(SHOWN)} widgets, portfolio ({', '.join(secs)}), opening: {json.dumps(rule)}, cv: {CV or 'none, so no link'}")
