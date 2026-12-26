import "../rk/rk.js";
import { ORDER, GAMES } from "./games.js";
import { scores, scoreText } from "./day.js";
// Each game shows what it's about until it has a score for today. Runs again on the way back from a game (the browser may have kept the page).
function show() { for (const id of ORDER) { const v = scores.today(id); document.querySelector('[data-game="' + id + '"] .menu-tag').textContent = v == null ? GAMES[id].tag : scoreText(id, v); } }
show(); addEventListener("pageshow", show);
