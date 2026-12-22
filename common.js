// Shared bits for the homepage sketches: palette, audio engine, nav.
const BIO = "rodi kirk · producer, dj, film scorer · builds tools that help people learn to play · auckland & berlin · ";
const LINES = ["producer", "dj", "film scorer", "educator"];
// Chosen bio (2026-11-12). Name, then the three doors to the sub pages.
const BIO_LINES = ["rodi kirk", "music", "education", "design"];
const SECTIONS = [
  { word: "music", href: "music/" },
  { word: "education", href: "education/" },
  { word: "design", href: "design/" },
];

// Colours, theme() and nextTheme() live in theme.js, which reads them from rk-design (rk/rk.css).

// D minor pentatonic across a few octaves.
const SCALE = [0, 3, 5, 7, 10];
function scaleFreq(step, base = 146.83) { // D3
  const oct = Math.floor(step / SCALE.length);
  const deg = ((step % SCALE.length) + SCALE.length) % SCALE.length;
  return base * Math.pow(2, oct + SCALE[deg] / 12);
}

// ---------- audio ----------
// Sound is rk-sound (rk-sound/, built from ~/dev/rk-sound). rkWidgetAudio gives this site's voices on it:
// bell, pluck, kick, hat, clap, tom, and the turntable deck. Browsers only start sound from a gesture, and
// on phones only the finger lifting counts; the engine keeps notes asked for in that gap and replays them,
// with their rhythm, the moment sound starts.
// A page may add engine options (more strips, decks) to RK_SOUND_OPTIONS before the first tap.
const RK_SOUND_OPTIONS = { baseUrl: "rk-sound/" };
const Audio = rkWidgetAudio(RK_SOUND_OPTIONS);
Audio.onchange = () => { if (Audio.running) document.getElementById("hint")?.remove(); soundSwitch.update(); };

// Start audio from any gesture the browser accepts: mouse press, finger lift, key press.
for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) window.addEventListener(type, () => Audio.unlock(), { capture: true });
// iPhone: treat the page as media playback, so the silent switch doesn't mute it (Safari 17+).
try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}

// Sound switch at the end of the set bar: says the site makes sound, shows whether it's on, mutes.
const soundSwitch = {
  el: null, shownOn: false,
  mount(parent) {
    const l = document.createElement("label"); l.className = "sound";
    l.innerHTML = '<span>sound</span><input type="checkbox" role="switch" class="rk-switch">';
    const b = l.querySelector("input");
    b.addEventListener("change", () => {
      if (!b.checked) Audio.setMuted(true);
      else { Audio.unlock(); Audio.setMuted(false); }
    });
    parent.appendChild(l); this.el = b; this.update();
  },
  update() {
    if (!this.el) return;
    this.shownOn = Audio.on;
    this.el.checked = this.shownOn;
  },
};

// The "set": a slow rolling strip of homepage variants along the bottom, like a DJ's running order.
const SET = [
  { id: "rings", label: "rings", href: "index.html" },
  { id: "strings", label: "strings", href: "strings.html" },
  { id: "keys", label: "keys", href: "keys.html" },
  { id: "bounce", label: "bounce", href: "bounce.html" },
  { id: "ticker", label: "ticker", href: "ticker.html" },
  { id: "roll", label: "roll", href: "roll.html" },
  { id: "cells", label: "cells", href: "cells.html" },
  { id: "more", label: "more sketches", href: "sketches.html" },
];
function chrome(name, { hint = "tap anywhere for sound" } = {}) {
  const set = document.createElement("nav");
  set.className = "set"; set.setAttribute("aria-label", "homepage variants");
  const items = SET.map((v, i) =>
    `<a href="${v.href}"${v.id === name ? ' aria-current="page"' : ""}>${String(i + 1).padStart(2, "0")} ${v.label}${v.id === name ? " ◂ now" : ""}</a>`).join("<span>·</span>");
  // Two copies so the CSS loop is seamless; the second is hidden from screen readers.
  set.innerHTML = `<div class="roll"><div>${items}<span>·</span></div><div aria-hidden="true">${items.replaceAll("<a ", '<a tabindex="-1" ')}<span>·</span></div></div>`;
  document.body.appendChild(set);
  soundSwitch.mount(set);
  // The spine (catalogue number, wide screens only) and the field button (the mark: press for the next colour).
  document.body.insertAdjacentHTML("afterbegin", '<rk-spine cat="rk 001" name="rodi kirk"></rk-spine><button class="fieldbtn" type="button" aria-label="Next colour"><rk-mark kind="rk"></rk-mark></button>');
  if (hint) { const h = document.createElement("div"); h.id = "hint"; h.textContent = hint; document.body.appendChild(h); }
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const i = +e.key - 1; if (SET[i] && name !== "keys") location.href = SET[i].href;
  });
}

// Bio header for keys + bounce: the bio is always in the page (searchable, clickable),
// shown as ghost text that gets inked in one letter per hit.
function bioHeader() {
  const header = document.createElement("header");
  header.className = "bio";
  const href = (h) => (location.protocol === "file:" ? h + "index.html" : h);
  header.innerHTML = `<h1>Rodi Kirk</h1><nav aria-label="sections">${SECTIONS.map((s) => `<a href="${href(s.href)}">${s.word}</a>`).join("")}</nav>`;
  document.body.prepend(header);
  const glyphs = [];
  for (const el of header.querySelectorAll("h1, nav a")) {
    const text = el.textContent; el.textContent = "";
    el.setAttribute("aria-label", text);
    for (const ch of text) {
      const span = document.createElement("span"); span.textContent = ch; span.setAttribute("aria-hidden", "true");
      el.appendChild(span); if (ch !== " ") glyphs.push(span);
    }
  }
  let i = 0;
  return {
    el: header,
    get done() { return i >= glyphs.length; },
    // Ink the next letter; returns it, or null when the bio is complete.
    next() {
      if (i >= glyphs.length) return null;
      const g = glyphs[i++]; g.classList.add("inked");
      g.parentElement.classList.toggle("whole", [...g.parentElement.children].every((c) => c.classList.contains("inked") || c.textContent === " "));
      return g.textContent.toLowerCase();
    },
  };
}

// Local preview only: file:// doesn't serve folder/index.html, so point folder links at it.
if (location.protocol === "file:") document.addEventListener("DOMContentLoaded", () => {
  for (const a of document.querySelectorAll("a[href]")) { const h = a.getAttribute("href"); if (h.endsWith("/")) a.setAttribute("href", h + "index.html"); }
});
