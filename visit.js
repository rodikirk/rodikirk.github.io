// The visit: when and roughly where the visitor is, worked out in their own browser. Nothing is asked for and nothing is sent.
// Any widget can start from it: VISIT.hour, VISIT.part, VISIT.zone ("Europe/London"), VISIT.day ("2026-12-22"), VISIT.seed (one number a day).
// Try another place or hour with ?zone=Europe/London or ?hour=7.
var VISIT = (() => {
  const ask = new URLSearchParams(location.search), now = new Date(), two = (n) => String(n).padStart(2, "0");
  let zone = ""; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  const h = parseInt(ask.get("hour"), 10), hour = h >= 0 && h < 24 ? h : now.getHours();
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  let seed = 2166136261; for (const c of day) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  return { ask, hour, day, seed, zone: ask.get("zone") || zone, part: hour < 5 ? "night" : hour < 12 ? "morning" : hour < 18 ? "day" : hour < 22 ? "evening" : "night" };
})();

// Which widget the front page opens with. The rule comes from site.json; ?open= tries another.
function openWith(rule, openers, all) {
  const asked = VISIT.ask.get("open"); if (asked && (all.includes(asked) || asked === "random" || asked === "daily")) rule = asked;
  let last = null; try { last = localStorage.getItem("rk-opened"); } catch (e) {}
  let id = rule;
  if (rule === "random") { const from = openers.filter((x) => x !== last); id = (from.length ? from : openers)[Math.floor(Math.random() * (from.length || openers.length))]; }
  else if (rule === "daily") id = openers[Math.floor(Date.parse(VISIT.day) / 864e5) % openers.length];
  else if (typeof rule === "object") {   // hours: the latest one that has come round; before the first, last night's
    const hours = Object.keys(rule).map(Number).sort((a, b) => a - b), past = hours.filter((x) => x <= VISIT.hour);
    id = rule[past.length ? past[past.length - 1] : hours[hours.length - 1]];
  }
  if (!all.includes(id)) id = all[0];
  try { localStorage.setItem("rk-opened", id); } catch (e) {}
  return id;
}
