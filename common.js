// Shared by every widget: the scale, the sound engine, the sound switch, the bio.
const BIO = "rodi kirk · producer, dj, film scorer · builds tools that help people learn to play · auckland & berlin · ";
// The bio the widgets write (chosen 2026-11-12): the name, then the three parts of the portfolio.
const SECTIONS = [
  { word: "music", href: "portfolio/#music" },
  { word: "education", href: "portfolio/#education" },
  { word: "design", href: "portfolio/#design" },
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
Audio.onchange = () => soundSwitch.update();
window.siteAudio = Audio;   // for bar.js, which also runs on pages without sound

// Start audio from any gesture the browser accepts: mouse press, finger lift, key press.
for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) window.addEventListener(type, () => Audio.unlock(), { capture: true });
// iPhone: treat the page as media playback, so the silent switch doesn't mute it (Safari 17+).
try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}

// Sound switch, in the bar: says the site makes sound, shows whether it's on, mutes.
const soundSwitch = {
  el: null,
  mount(b) {
    b.addEventListener("change", () => {
      if (!b.checked) Audio.setMuted(true);
      else { Audio.unlock(); Audio.setMuted(false); }
    });
    this.el = b; this.update();
  },
  update() {
    if (this.el) this.el.checked = Audio.on;
  },
};

// Every widget calls chrome() once, when it sets up. The bar and its menu are already in the page (_build.py writes
// them, bar.js runs them); this wires the sound switch and measures the bar, so a widget can lay itself out below it.
let barH = 0;
function chrome() { barH = document.querySelector(".bar").offsetHeight; soundSwitch.mount(document.querySelector(".sound input")); }

// Bio header for keys + bounce: the bio is always in the page (searchable, clickable),
// shown as ghost text that gets inked in one letter per hit.
function bioHeader() {
  const header = document.createElement("header");
  header.className = "bio";
  header.innerHTML = `<h1>Rodi Kirk</h1><nav aria-label="sections">${SECTIONS.map((s) => `<a href="${s.href}">${s.word}</a>`).join("")}</nav>`;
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
