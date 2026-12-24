// Draws program weeks. Shared by the free week 1 page and the paid full program page.
import { WARMUP, COOLDOWN } from "../portal/templates.js?v=2";
import { EFFORT } from "./teasers.js?v=3";
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const table = (xs) => `<table><thead><tr><th>Exercise</th><th>Sets / time</th><th>Notes</th></tr></thead><tbody>${xs.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.rx)}</td><td>${esc(x.notes)}</td></tr>`).join("")}</tbody></table>`;
export const warmup = () => `<h2 class="display">Warm-up (8-10 min)</h2><div class="day">${table(WARMUP)}</div><p class="note"><strong>Cool-down:</strong> ${esc(COOLDOWN)}</p><p class="note">${esc(EFFORT)}</p>`;
export const week = (w, n) => `<section class="wk-block"><h2 class="display">Week ${n}</h2>${w.note ? `<p class="note">${esc(w.note)}</p>` : ""}<div class="days">${w.days.map((d) => `<div class="day"><div class="day-head"><h3>${esc(d.name)}</h3></div>${d.note ? `<p class="intro">${esc(d.note)}</p>` : ""}${table(d.exercises)}</div>`).join("")}</div></section>`;
export const notes = (t) => `<h2 class="display">Coach's notes</h2><ul class="clean">${t.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
export const guide = (t) => (t.guide || []).map((g) => `<h2 class="display">${esc(g.h)}</h2><ul class="clean">${g.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`).join("");
export const swaps = (t) => (t.swaps?.length ? `<h2 class="display">Swap list</h2><div class="day"><table><thead><tr><th>Don't have this?</th><th>Do this</th></tr></thead><tbody>${t.swaps.map((x) => `<tr><td>${esc(x.a)}</td><td>${esc(x.b)}</td></tr>`).join("")}</tbody></table></div>` : "");

// A look inside before signing up: the start of a real week 1 workout, then a map of all 12 weeks.
// The rest of the workout is drawn as grey bars, so nothing from behind the form is hiding in the page.
export function peek(t, cta) {
  const days = t.weeks[0].days, d = days[0], n = d.exercises.length, open = Math.min(3, Math.max(2, n - 1)), left = n - open;
  const rows = d.exercises.slice(0, open).map((x, i) => `<li><i>${i + 1}</i><b>${esc(x.name)}</b><span>${esc(x.rx)}</span></li>`).join("");
  const hid = Array.from({ length: Math.min(3, left) }, (_, i) => `<li class="hid" aria-hidden="true"><i>${open + i + 1}</i><b style="width:${[62, 46, 54][i]}%"></b><span></span></li>`).join("");
  const map = t.phases.map(([wk, name, text], p) => `<li class="pk-p${p}"><div>${[1, 2, 3, 4].map((k) => { const w = p * 4 + k; return `<em${w === 1 ? ' class="free"' : ""}>${w}</em>`; }).join("")}</div><small>${esc(wk)}</small><b>${esc(name)}</b><p>${esc(text)}</p></li>`).join("");
  return `<div class="peek"><div class="pk-sheet"><div class="pk-top"><span>Week 1</span><b>${esc(d.name)}</b></div><ol>${rows}${hid}</ol><div class="pk-more">${left ? `<p>${left} more in this workout</p>` : ""}${cta}</div></div>
  <div class="pk-side"><h4>Your week</h4><ul class="pk-week">${days.map((x) => { const [a, ...b] = x.name.split(": "); return `<li><b>${esc(a)}</b>${esc(b.join(": "))}</li>`; }).join("")}</ul></div>
  <div class="pk-map"><h4>All 12 weeks</h4><ol>${map}</ol></div></div>`;
}
