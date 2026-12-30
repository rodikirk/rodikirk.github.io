// The controls for choosing versions, on the record itself. They only appear where the page can reach home (the Mac that makes the versions, on Rodi's
// private network): when the page is served from there, or once it has been opened with #admin=<its address>, which this device then remembers. #admin=off forgets it.
// Each part's row becomes: back, the version you are hearing, on. What a part is left on is the choice. The website changes when you press publish.
const Admin = (() => {
  const KEY = "distance-from-view-home", here = location.port === "8814" || /\.ts\.net$/.test(location.hostname), asked = /^#admin=([a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d+)?|off)$/.exec(location.hash);
  let at = null, data = null, on = false, part = -1, rows = [], reach = true, waiting = new Map(), told = "", busy = all0();
  function all0() { return [0, 0, 0]; }
  try { if (asked) { asked[1] === "off" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, asked[1]); history.replaceState(null, "", location.pathname + location.search); } const saved = localStorage.getItem(KEY); at = here ? "" : saved ? `https://${saved}/` : null; } catch (e) { at = here ? "" : null; }
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), styleOf = (i) => clamp(Math.round(goal[i]) + 2, 0, 4), slotOf = (i) => `${song + 1}/${PARTS[i].name}/${STYLES[styleOf(i)].name}`;
  // ---------- talking to home ----------
  async function ask(body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
    try { const r = await fetch(at + (body ? "api/do" : "api/state"), body ? { method: "POST", headers: { "Content-Type": "application/json", "X-Takes": "1" }, body: JSON.stringify(body), signal: stop.signal } : { cache: "no-store", signal: stop.signal }), v = await r.json(); reach = true; if (!r.ok) throw new Error(v.error || "home said no"); data = v; for (const id of [...waiting.keys()]) { const t = data.takes.find((q) => q.id === id); if (t && (t.ready || t.failed)) { told = t.ready ? `Ready: ${t.label}, ${t.part}, ${t.style}.` : `Failed: ${t.label}.`; waiting.delete(id); } } return v; }
    catch (e) { if (e.name === "AbortError" || e instanceof TypeError) reach = false; else told = "That did not work: " + e.message; return null; } finally { clearTimeout(t); }
  }
  // ---------- versions ----------
  function versions(slot) {
    const [n, p, style] = slot.split("/"); if (!data || style === "original") return [];
    return data.takes.filter((t) => t.song === +n && t.part === p && t.style === style && t.ready && t.mark !== "no");
  }
  const chosenIn = (slot) => data.chosen[slot];
  const stamp = (id) => (data.takes.find((t) => t.id === id) || {}).v || 0;   // when its sound last changed
  const kept = new Map(), grown = (slot) => { const t = data.takes.find((q) => q.id === chosenIn(slot)), v = takes.slots[slot]; return !!t && !!t.full && !!v && (!v.song || v.song.id !== t.id || v.song.v !== t.full); };   // grown: home has finished a whole song for this place since
  async function bring(slot, id) {
    if (!kept.has(id)) { const r = await fetch(`${at}take/${id}.json`); if (!r.ok) throw new Error(id); kept.set(id, await r.json()); }
    const v = { ...kept.get(id) }; if (v.song) v.song = { ...v.song, url: at + v.song.url }; put(slot, { id, url: `${at}take/${id}.flac?v=${stamp(id)}`, ...v });
  }
  async function step(i, by) {
    const slot = slotOf(i), V = versions(slot); if (loading || V.length < 2) return; const k = Math.max(0, V.findIndex((t) => t.id === chosenIn(slot))), to = V[mod(k + by, V.length)]; await use(i, slot, to.id);
    const then = V[mod(k + by * 2, V.length)]; if (S.live) fetch(`${at}take/${then.id}.flac?v=${then.v}`).catch(() => {});       // the one after, so the next tap is quick
  }
  async function use(i, slot, id) {
    data.chosen[slot] = id; told = ""; busy[i]++; draw(); const saved = ask({ what: "use", slot, id });
    try { await bring(slot, id); if (slot.startsWith(song + 1 + "/")) await swap(i, STYLES.findIndex((s) => slot.endsWith("/" + s.name))); } catch (e) { told = "That version did not load."; console.error(e); }
    busy[i]--; await saved; draw(); dress();
  }
  const facts = (t, slot) => [t.strength ? `strength ${Math.round(t.strength * 100)}` : "", t.groove != null ? `groove ${Math.round(t.groove * 100)}%` : "", t.notes != null ? `notes ${Math.round(t.notes * 100)}%` : ""].filter(Boolean).join(", ");
  // ---------- the page ----------
  let desk, panel, bits;
  function build() {
    strips.forEach((q, i) => {
      const back = make("button", "step"), label = make("p", "which"), name = make("b"), sub = make("span"), next = make("button", "step"), more = make("button", "more", "words"), row = make("div", "keys"); label.append(name, sub);
      for (const [b, icon, text, by] of [[back, "‹", "version before, ", -1], [next, "›", "next version, ", 1]]) { b.textContent = icon; b.setAttribute("aria-label", text + PARTS[i].name); b.onclick = () => step(i, by); }
      more.onclick = () => { part = part === i ? -1 : i; draw(); panel.scrollTop = 0; }; more.setAttribute("aria-label", "words for " + PARTS[i].name); row.append(make("em", "", PARTS[i].name), q.s, q.m, more); q.d.append(back, label, next, row); rows.push({ back, name, sub, next, more, d: q.d, was: "" });
    });
    desk = make("div"); desk.id = "desk"; const edit = make("label"), sw = make("input", "rk-switch"), go = make("button", "rk-go"), news = make("p"); sw.type = "checkbox"; sw.setAttribute("role", "switch"); edit.append(sw, make("span", "", "versions")); news.setAttribute("role", "status"); sw.onchange = () => { on = sw.checked; if (on && goal.every((v) => !v)) $("styles").children[1].click(); if (!on) part = -1; shape(on ? "loop" : "whole"); draw(); }; go.onclick = async () => { go.disabled = true; await ask({ what: "publish" }); draw(); }; desk.append(edit, go, news); $("hands").append(desk);
    panel = make("section"); panel.id = "words"; panel.hidden = true;
    panel.innerHTML = `<header><h2></h2><button type="button" id="shut">close</button></header><p id="facts"></p><p id="text"></p><div class="keys"><button type="button" class="rk-go" id="perm">two permutations</button><button type="button" class="rk-go rk-go--line" id="bin">throw away</button></div>
      <form><h3>Write a new one</h3><label>What should it sound like?<textarea name="text" rows="4" maxlength="900"></textarea></label><button type="button" id="copy">start from the words above</button>
      <label><span>Strength <output>70</output></span><input class="rk-slide" type="range" name="strength" min="45" max="92" value="70"><small><i>closer to yours</i><i>further away</i></small></label>
      <label class="tick"><input type="checkbox" name="all"> all three songs</label><button class="rk-go" type="submit">make it</button></form>`;
    $("foot").before(panel); const q = (s) => panel.querySelector(s), f = q("form"); bits = { h: q("h2"), facts: q("#facts"), text: q("#text"), perm: q("#perm"), bin: q("#bin"), copy: q("#copy"), f };
    const now = () => { const slot = slotOf(part), V = versions(slot); return [slot, V.find((t) => t.id === chosenIn(slot)) || V[0]]; }, level = (v) => { f.strength.value = v; f.querySelector("output").textContent = v; };
    f.strength.oninput = () => level(f.strength.value); q("#shut").onclick = () => { part = -1; draw(); }; bits.copy.onclick = () => { const t = now()[1]; f.text.value = plain(t.text); if (t.strength) level(Math.round(t.strength * 100)); f.text.focus(); };
    const order = async (body, say) => { const had = new Set(data.takes.map((t) => t.id)); if (!(await ask(body))) return draw(); for (const t of data.takes) if (!had.has(t.id)) waiting.set(t.id, 1); told = say; draw(); };
    bits.perm.onclick = () => order({ what: "more", id: now()[1].id }, "Making two permutations.");
    bits.bin.onclick = async () => { const [slot, t] = now(), i = part, V = versions(slot), k = V.findIndex((v) => v.id === t.id); if (V.length < 2) return; await use(i, slot, V[k ? k - 1 : 1].id); await ask({ what: "mark", id: t.id, mark: "no" }); draw(); };
    f.onsubmit = async (e) => { e.preventDefault(); if (!f.text.value.trim()) return f.text.focus(); const [, p, style] = slotOf(part).split("/"); await order({ what: "new", part: p, style, songs: f.all.checked ? [1, 2, 3] : [song + 1], text: f.text.value, strength: f.strength.value / 100 }, "Making it."); if (reach) f.text.value = ""; };
  }
  const plain = (s) => (s || "").replace(/^TrackType: Instrument, (Format: Duo, )?/, "");
  function draw() {
    if (!desk) return; S.compact = on; document.body.classList.toggle("choosing", on); document.body.classList.toggle("reading", on && part >= 0); const [go, news] = [desk.children[1], desk.children[2]]; panel.hidden = !on || part < 0;
    if (data) rows.forEach((r, i) => {
      const slot = slotOf(i), V = versions(slot), k = Math.max(0, V.findIndex((t) => t.id === chosenIn(slot))), t = V[k]; r.back.disabled = r.next.disabled = V.length < 2; r.more.disabled = !t; r.more.setAttribute("aria-pressed", part === i);
      r.name.textContent = t ? t.label : "your original"; r.sub.textContent = !t ? "pick a style to choose versions" : busy[i] ? "loading" : [`${k + 1} of ${V.length}`, t.strength ? `strength ${Math.round(t.strength * 100)}` : ""].filter(Boolean).join(", ");
      if (part === i && !t) part = -1;
      if (part === i) { bits.h.textContent = t.label; bits.facts.textContent = [`${k + 1} of ${V.length}`, facts(t, slot)].filter(Boolean).join(", "); bits.text.textContent = plain(t.text) || "No words kept for this one."; bits.bin.disabled = V.length < 2; bits.copy.disabled = !t.text; }
    });
    const W = data && data.site, n = W ? W.waiting.length : 0, working = W && W.state === "working"; go.hidden = !on; go.disabled = !reach || working || !n || W.unmade > 0; go.textContent = working ? "publishing" : n ? `publish ${n}` : "published";
    const Q = data && data.status, stale = Q && data.now - Q.at > 400; news.hidden = !on; news.textContent = !reach ? "Home is not answering. Check that Tailscale is on and iCloud Private Relay is off." : !data ? "" : [told, W.state.startsWith("failed") ? "Publishing failed: " + W.state.slice(8) : W.state === "done" && data.now - W.at < 120 ? "On the site in about a minute." : "", W.unmade ? `Home is still making whole songs for ${W.unmade} of your picks. Publish when it is done.` : "", stale ? "Home has stopped making versions." : waiting.size ? `${waiting.size} on the way.` : Q.what === "passage" ? `Home is making ${Q.left} more versions.` : ""].filter(Boolean).join(" ");
  }
  // Called once by the record, after it has read what is on the site and before it loads any sound.
  async function start() {
    if (at === null) return; build(); draw(); const first = ask(); await Promise.race([first, wait(5000)]); const catchUp = async () => { if (!data) return; const want = new Set([...Object.keys(data.chosen), ...Object.keys(takes.slots)]); await Promise.all([...want].map(async (slot) => { try { const v = takes.slots[slot], id = chosenIn(slot), has = v && v.id; if (id && (id !== has || grown(slot))) { kept.delete(id); await bring(slot, id); if (slot.startsWith(song + 1 + "/")) { const [, p, s] = slot.split("/"); await swap(PARTS.findIndex((q) => q.name === p), STYLES.findIndex((q) => q.name === s)); } } } catch (e) { console.error(e); } })); };
    if (data) await Promise.race([catchUp(), wait(6000)]); else first.then(async () => { await catchUp(); dress(); draw(); });
    if (here) { desk.querySelector("input").click(); } draw();
    setInterval(async () => { if (document.visibilityState === "visible" && !busy.some(Boolean)) { const had = !!data; await ask(); if (data && (!had || Object.keys(data.chosen).some(grown))) { await catchUp(); dress(); } draw(); } }, 12000);
  }
  let seen = ""; const watch = () => { if (!on) return; const k = song + goal.map((v) => Math.round(v)).join(); if (k !== seen) { seen = k; draw(); } };   // the rows follow the song and the styles
  return { start, watch };
})();
