// The field of colour, from rk-design (rk/rk.css holds every colour; nothing is written here).
// A plain script, loaded in the head after rk.css, so the page is in the right field before it paints
// and the sketches can ask for colours while they draw: theme().bg, theme().fg, nextTheme().
var FIELDS = ["ink", "clay", "ochre", "bush", "blue", "pink", "cream", "sand"];
var HOME_FIELD = "ochre";
// A page can ask to open in a field of its own (site.json, "opens"). That is not remembered, so it does not follow you to the next page.
const OPENS = document.documentElement.getAttribute("data-rk-open");
let themeIndex = (() => {
  if (FIELDS.includes(OPENS)) return FIELDS.indexOf(OPENS);
  try {
    const name = localStorage.getItem("rk-field"); if (FIELDS.includes(name)) return FIELDS.indexOf(name);
    const old = parseInt(localStorage.getItem("rk-theme"), 10); if (old >= 0 && old < 7) return old;   // a returning visitor keeps their colour
  } catch (e) {}
  return FIELDS.indexOf(HOME_FIELD);
})();
document.documentElement.setAttribute("data-rk-field", FIELDS[themeIndex]);

// Colours are read back from the stylesheet, once per field.
function readField(name) {
  const probe = document.createElement("i"); probe.setAttribute("data-rk-field", name); probe.hidden = true; document.documentElement.appendChild(probe);
  const cs = getComputedStyle(probe), v = (k) => cs.getPropertyValue("--rk-" + k).trim();
  const f = { name, bg: v("ground"), fg: v("ink"), spot: v("spot"), dim: v("dim"), line: v("line") }; probe.remove(); return f;
}
var THEMES = FIELDS.map((n) => null);
for (let i = 0; i < FIELDS.length; i++) Object.defineProperty(THEMES, i, { get() { return (this["_" + i] ||= readField(FIELDS[i])); } });
const theme = () => THEMES[themeIndex];

function setTheme(i) {
  themeIndex = ((i % FIELDS.length) + FIELDS.length) % FIELDS.length;
  const name = FIELDS[themeIndex];
  if (window.RKField) window.RKField.set(name);   // also redraws the favicon and the browser bar
  else { document.documentElement.setAttribute("data-rk-field", name); try { localStorage.setItem("rk-field", name); } catch (e) {} }
}
function nextTheme() { setTheme(themeIndex + 1); }
// rk-design starts a moment later in the remembered field: put the page back in its own before anything is painted.
if (FIELDS.includes(OPENS)) document.addEventListener("rk-field", () => queueMicrotask(() => window.RKField.set(OPENS, false)), { once: true });
document.addEventListener("rk-field", (e) => { const i = FIELDS.indexOf(e.detail.name); if (i >= 0) themeIndex = i; });
// Five more colours to draw with, the same five every time: of the other fields, those that stand out most from this one and from its ink.
let fiveColours = { field: -1, list: [] };
function fieldColour(n) {
  if (fiveColours.field !== themeIndex) {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])), now = theme();
    const best = THEMES.map((t, i) => ({ i, c: t.bg, d: Math.min(far(t.bg, now.bg), far(t.bg, now.fg)) })).filter((t) => t.i !== themeIndex).sort((a, b) => b.d - a.d).slice(0, 5).sort((a, b) => a.i - b.i);
    fiveColours = { field: themeIndex, list: best.map((t) => t.c) };
  }
  return fiveColours.list[n % 5];
}
// The field button (the mark, top left of every page) steps to the next colour.
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".fieldbtn")) nextTheme(); });
// Canvas text needs the fonts loaded before it draws.
if (document.fonts) { document.fonts.load('900 40px "Besley"'); document.fonts.load('500 40px "Besley"'); document.fonts.load('600 12px "Archivo"'); }
