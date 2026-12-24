// Draws program weeks. Shared by the free week 1 page and the paid full program page.
import { WARMUP, COOLDOWN } from "../portal/templates.js?v=2";
import { EFFORT } from "./teasers.js?v=2";
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const table = (xs) => `<table><thead><tr><th>Exercise</th><th>Sets / time</th><th>Notes</th></tr></thead><tbody>${xs.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.rx)}</td><td>${esc(x.notes)}</td></tr>`).join("")}</tbody></table>`;
export const warmup = () => `<h2 class="display">Warm-up (8-10 min)</h2><div class="day">${table(WARMUP)}</div><p class="note"><strong>Cool-down:</strong> ${esc(COOLDOWN)}</p><p class="note">${esc(EFFORT)}</p>`;
export const week = (w, n) => `<section class="wk-block"><h2 class="display">Week ${n}</h2>${w.note ? `<p class="note">${esc(w.note)}</p>` : ""}<div class="days">${w.days.map((d) => `<div class="day"><div class="day-head"><h3>${esc(d.name)}</h3></div>${d.note ? `<p class="intro">${esc(d.note)}</p>` : ""}${table(d.exercises)}</div>`).join("")}</div></section>`;
export const notes = (t) => `<h2 class="display">Coach's notes</h2><ul class="clean">${t.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
export const guide = (t) => (t.guide || []).map((g) => `<h2 class="display">${esc(g.h)}</h2><ul class="clean">${g.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`).join("");
export const swaps = (t) => (t.swaps?.length ? `<h2 class="display">Swap list</h2><div class="day"><table><thead><tr><th>Don't have this?</th><th>Do this</th></tr></thead><tbody>${t.swaps.map((x) => `<tr><td>${esc(x.a)}</td><td>${esc(x.b)}</td></tr>`).join("")}</tbody></table></div>` : "");
