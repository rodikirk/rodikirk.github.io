#!/usr/bin/env python3
"""Build every page of the site.

    python3 _build.py

Reads   site.json        the widgets, their catalogue numbers, and the one the front page opens with
        content.json     the portfolio's words (edit in editor.html, export, save over it)
        _pieces/<id>.html   the markup a widget needs, if it needs any
Writes  index.html, one page per widget, portfolio/, content.js, and redirects from old addresses.

Links to the site's own files carry ?v=<fingerprint>, so a changed file is always fetched and nobody bumps a number.
"""
import hashlib, html, json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
E = lambda s: html.escape(s, quote=True)
P = lambda *a: os.path.join(ROOT, *a)
read = lambda *a: open(P(*a), encoding="utf-8").read()

site = json.loads(read("site.json"))
content = json.loads(read("content.json"))
RK = json.loads(read("rk", "VERSION.json"))["version"]
for n, p in enumerate(sorted(site["pieces"], key=lambda p: p.get("cat", "")), 1):   # every sketch has a number of its own, in order, with none missed
    if p.get("cat") != f"rks {n:03d}":
        sys.exit(f"site.json: {p['id']} has {p.get('cat') or 'no number'} where rks {n:03d} should be. Numbers run in order and are never reused; the next new one is rks {len(site['pieces']):03d}.")
SHOWN = [p for p in site["pieces"] if not p.get("off")]
MENU = [p for p in SHOWN if not p.get("hidden")]   # a hidden widget keeps its page but is not in the menu
for p in SHOWN:
    p.setdefault("name", p["id"])
HOME = next((p for p in SHOWN if p["id"] == site["opening"]), None) or sys.exit(f"site.json opens with {site['opening']}, which is not a widget on the site.")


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


# ---------- what search engines and shared links read ----------
SITE = "https://www.rodikirk.com/"   # the address the site answers at; the one without www forwards here
ME = {"@type": "Person", "@id": SITE + "#rodi-kirk", "name": "Rodi Kirk", "url": SITE}


def about(title, description, path="", image="home", data=None):
    """Title, description, the page's one address, the card a shared link shows, and the same facts as data."""
    url, card = SITE + path, f"assets/share/{image}.png"
    if not os.path.exists(P(card)):
        sys.exit(f"{card} is missing: every page needs a picture for shared links, 1200 by 630.")
    # "<" is written as a code so no text can close the script early.
    ld = "" if not data else '\n<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", **data}, ensure_ascii=False).replace("<", "\\u003c") + "</script>"
    return f"""<title>{E(title)}</title>
<meta name="description" content="{E(description)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Rodi Kirk">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(description)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}{v(card)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">{ld}"""


def bar(piece=None, up="", portfolio=False):
    """The bar along the top of every page, and the menu that drops from it."""
    if piece:
        what = f'<b>{piece["name"]}</b>'
    else:
        what = '<b>portfolio</b>'
    name = f'\n  <a class="bar-name" href="{up or "./"}" aria-label="Rodi Kirk, home"><rk-name of="rodi kirk"></rk-name></a>'
    # Somebody else's piece says whose it is instead.
    if piece and piece.get("by"):
        name = f'\n  <span class="bar-name bar-by"><span class="sr-only">by</span><rk-name of="{piece["by"]}"></rk-name></span>'
    sound = "" if portfolio else '\n  <label class="sound"><span>sound</span><rk-symbol name="sound-on"></rk-symbol><rk-symbol name="sound-off"></rk-symbol><input type="checkbox" role="switch" class="rk-switch"></label>'
    # What this is: the i beside the name opens a sheet with the words from site.json.
    info = piece and piece.get("info")
    i = '\n  <button class="bar-info" type="button" id="info" aria-haspopup="dialog"><rk-symbol name="info" label="about this sketch"></rk-symbol></button>' if info else ""
    sheet = "" if not info else f"""
<dialog autofocus tabindex="-1" class="rk-sheet about" id="about" aria-labelledby="about-title">
  <div class="sheethead"><h2 class="rk-heading" id="about-title">{piece["name"]}</h2><button class="rk-go rk-go--line" type="button" id="aboutshut"><rk-symbol name="close" label="close"></rk-symbol></button></div>
""" + "\n".join(f'  <p{" class=\"rk-lead\"" if n == 0 else ""}>{rich(t)}</p>' for n, t in enumerate(info)) + f"""
  <p class="rk-label rk-dim">{piece["cat"]}</p>
</dialog>"""
    rows = "\n".join(
        f'    <li><a href="{up}{p["id"]}.html" data-key="{int(p["cat"].split()[1])}"{" aria-current=\"page\"" if p is piece else ""}>{p["name"]}</a><rk-string quiet></rk-string></li>'
        for p in MENU)
    field = '<button class="fieldbtn" type="button" aria-label="Next colour"><rk-mark kind="rk"></rk-mark></button>'
    return f"""<nav class="bar" aria-label="site">
  {field}
  <button class="bar-pick" type="button" popovertarget="set"><rk-symbol name="menu"></rk-symbol>{what}</button>{i}
  <div class="bar-end">{name}{sound}
  </div>
  <rk-string quiet></rk-string>
</nav>
<div class="menu" id="set" popover aria-label="things to play, and the portfolio">
  <ul>
{rows}
  </ul>
  <div class="menu-foot">{field}<a class="rk-door menu-door" href="{up}portfolio/"{' aria-current="page"' if portfolio else ""}>portfolio</a></div>
</div>{sheet}"""


def spine(cat="rk 001", name="rodi kirk"):
    return f'<rk-spine cat="{cat}" name="{name}"></rk-spine>'


# ---------- the widgets ----------
def piece_head(p):
    parts = [css("rk/rk.css"), css("bar.css"), css("style.css")] + [css(s) for s in p.get("styles", [])] + [css("phone.css")]
    parts += [js("bar.js")] + ([js("p5.min.js")] if p.get("p5") else []) + [js("rk-sound/rk-sound.global.js"), js("common.js")]
    parts += [js(s) for s in p.get("scripts", [])] + [js(p["id"] + ".js")]
    return "\n".join(parts)


def piece_body(p, heading="", says=""):
    own = P("_pieces", p["id"] + ".html")
    own = read(own) if os.path.exists(own) else ""
    title = "" if "<h1" in own else f'<h1 class="sr-only">{heading or p["name"]}</h1>\n'   # every page has a heading, seen or not
    # The page is a drawing, so it is described in words too, under the heading, for a screen reader and for a search engine.
    words = f'<p class="sr-only">{E(says or p["description"])}</p>\n'
    own = title + words + own if title else own.replace("</h1>", "</h1>\n" + words.strip(), 1)
    return f'{spine(p["cat"], p["name"])}\n{bar(p)}\n{own}'


# The colour has to be set before the page paints, so these do not wait.
def early(up="", place=False):
    return "\n".join([js("theme.js", up, "")] + ([js("place.js", up, "")] if place else []) + [ f'<script type="module" src="{up}{v("rk/start.js")}"></script>'])


def opens(p):
    return f' data-rk-open="{p["opens"]}"' if p.get("opens") else ""


for p in SHOWN:
    # rk.css comes first so theme.js can read the colours from it.
    write(p["id"] + ".html", f"""<!doctype html>
<html lang="en" class="rk"{opens(p)}>
<head>
{META}
{about(f'{p["name"]} · {p["short"]} · Rodi Kirk', p["description"], p["id"] + ".html", p["id"], {"@type": "WebApplication", "name": p["name"], "url": SITE + p["id"] + ".html", "description": p["description"], "applicationCategory": "MultimediaApplication", "operatingSystem": "Any", "isAccessibleForFree": True, "creator": ME})}
{icons()}
{piece_head(p)}
{early(place=True)}
</head>
<body>
{piece_body(p)}</body>
</html>
""")

# ---------- the front page: the opening widget, under the site's own title ----------
WHO = site["person"]
write("index.html", f"""<!doctype html>
<html lang="en" class="rk"{opens(HOME)}>
<head>
{META}
{about(WHO["title"], WHO["description"], data={"@graph": [{"@type": "WebSite", "@id": SITE + "#site", "name": "Rodi Kirk", "url": SITE, "publisher": {"@id": ME["@id"]}}, {**ME, **{k: WHO[k] for k in ("description", "jobTitle", "alternateName", "sameAs")}, "worksFor": {"@type": "Organization", "name": "Melodics", "url": "https://melodics.com"}, "address": {"@type": "PostalAddress", "addressLocality": "Auckland", "addressCountry": "NZ"}}]})}
{icons()}
{piece_head(HOME)}
{early(place=True)}
</head>
<body>
{piece_body(HOME, "Rodi Kirk", WHO["description"])}</body>
</html>
""")


# ---------- the portfolio: one page of full screens, in sections for music, Melodics, education and design ----------
def links(of):
    """The links under an entry, side by side. The arrow is a drawn symbol, so a typed one at the end of a label is dropped."""
    made = [f'<a class="rk-link" href="{E(l["href"])}">{E(re.sub(r"\s*→\s*$", "", l["label"]))} <rk-symbol name="arrow-right"></rk-symbol></a>' for l in of.get("links", []) if l.get("href")]
    return f'\n      <div class="links">{"".join(made)}</div>' if made else ""


def picture(it):
    """A picture, or one of the drawings in portfolio-art.js."""
    if it.get("art"):
        return f'<div class="art" data-art="{E(it["art"])}"></div>'
    path = "assets/portfolio/" + it["pic"]
    w, h = size(path)
    return f'<img src="../{v(path)}" alt="{E(it.get("alt", ""))}" width="{w}" height="{h}" loading="lazy">'


def size(path):
    """How big a JPEG is, so the page can leave room for it before it loads."""
    d, i = open(P(path), "rb").read(), 2
    while d[i + 1] not in (0xC0, 0xC1, 0xC2):
        i += 2 + int.from_bytes(d[i + 2:i + 4], "big")
    return int.from_bytes(d[i + 7:i + 9], "big"), int.from_bytes(d[i + 5:i + 7], "big")


def screen(it, pic, extra=""):
    """One project, filling the window. The page takes its field of colour while it is the one being read (portfolio.js). `more` is the paragraphs after the first."""
    more = "".join(f"\n    <p>{rich(t)}</p>" for t in it.get("more", []))
    return f"""<article class="one" id="{it["id"]}" data-field="{it["field"]}">
  <div class="words">
    <h3 class="rk-display">{E(it["title"])}</h3>
    <div class="rk-label rk-dim">{E(it["role"])}</div>
    <p class="rk-lead">{rich(it["body"])}</p>{more}{extra}{links(it)}
  </div>
  <div class="pic">{pic}</div>
</article>"""


def sketches(d):
    """Every widget in the menu, newest first, so the list is never behind the site."""
    tiles = []
    for p in sorted(MENU, key=lambda p: p["cat"], reverse=True):
        pic = f'assets/thumbs/sketch-{p["id"]}.jpg'
        if not os.path.exists(P(pic)):
            sys.exit(f"{pic} is missing: every widget in the menu needs a square picture for the portfolio, 400 by 400.")
        tiles.append(f'<li><a href="../{p["id"]}.html"><img src="../{v(pic)}" alt="" width="400" height="400" loading="lazy"><span>{E(p["name"])}</span></a></li>')
    return screen({**d, "id": "sketches"}, f'<ul class="sketches">{"".join(tiles)}</ul>')


def section(slug, d):
    """A section's screens. Melodics opens with one that says what the app is, and points to the ones after it."""
    made = []
    if d.get("intro"):
        to = "".join(f'<li><a href="#{it["id"]}">{E(it["title"])}</a></li>' for it in d["items"])
        made.append(screen(d["intro"], picture(d["intro"]), f'\n    <ul class="ideas">{to}</ul>'))
    made += [screen(it, picture(it)) for it in d["items"]] + ([sketches(d["sketches"])] if d.get("sketches") else [])
    return f"""<section id="{slug}" aria-labelledby="{slug}-title">
<h2 class="rk-hide" id="{slug}-title">{E(slug)}</h2>
{chr(10).join(made)}
</section>"""


def subpage(title, body, description, path, extra="", up="../", portfolio=False, field=""):
    return f"""<!doctype html>
<html lang="en"{f' data-rk-open="{field}"' if field else ""}>
<head>
{META}
{about(title, description, path, "portfolio", {"@type": "ProfilePage", "name": title, "url": SITE + path, "description": description, "mainEntity": ME})}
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
<h1 class="rk-hide">portfolio</h1>
<nav class="rk-doors jump" aria-label="sections">{doors}</nav>
{chr(10).join(section(s, d) for s, d in secs.items())}
<footer><p class="rk-lead"><a href="mailto:{E(site["portfolio"]["email"])}">{E(site["portfolio"]["email"])}</a></p><p class="rk-small rk-dim rk-sig" data-cat="rk 001">Auckland</p></footer>
</main>""", site["portfolio"]["description"], "portfolio/", "\n" + js("portfolio.js", "../") + "\n" + js("portfolio-art.js", "../"), portfolio=True, field=next(iter(secs.values()))["items"][0]["field"]))


# ---------- old addresses ----------
def moved(path, to, canonical):
    write(path, f'<!doctype html><html lang="en"><meta charset="utf-8"><title>Rodi Kirk</title><meta http-equiv="refresh" content="0; url={to}"><link rel="canonical" href="{canonical}"><a href="{to}">This page has moved.</a></html>\n')


for s in secs:
    moved(f"{s}/index.html", f"../portfolio/#{s}", SITE + "portfolio/")
moved("sketches.html", "./", SITE)
for p in SHOWN:
    if p.get("was"):
        moved(p["was"] + ".html", p["id"] + ".html", f"{SITE}{p['id']}.html")

# ---------- for search engines: the pages worth listing (what is in the menu) and where that list is ----------
pages = [""] + [p["id"] + ".html" for p in MENU] + ["portfolio/"]
if os.path.exists(P("games", "index.html")):   # the games are made in their own repo and copied in; their menu says which are listed
    pages += ["games/"] + [f"games/{g}.html" for g in re.findall(r'data-game="(\w+)"', read("games", "index.html"))]
write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE}{p}</loc></url>\n" for p in pages) + "</urlset>\n")
write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n")

write("content.js", "// Generated by _build.py from content.json. Read by editor.html.\nwindow.SITE_CONTENT = " + json.dumps(content, indent=2, ensure_ascii=False) + ";\n")
print(f"{len(SHOWN)} widgets, {len(MENU)} in the menu, portfolio ({', '.join(secs)}), opening: {HOME['id']}")
