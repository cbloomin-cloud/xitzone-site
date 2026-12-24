/* The Kitchen: spins up healthy recipes sized to someone's goal, plans a whole day, writes the grocery list and walks them through cooking.
   Food facts and dishes live in food.js. Everything stays on this device. */
import { FOOD, DISH, DIET, AVOID, GOAL, SHORT, spin, size, facts, steps, qty, name, usable, noList, ok } from "./food.js?v=1";
let X, tab = "make", R = null, lock = {}, serv = 1, day = null, msg = "", spinT = 0, seen = [], cook = null;
const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], root = () => document.getElementById("lb-kitchen"), D = () => X.data(), S = () => (D().eat ||= { goal: "steady", diet: "any", avoid: [], time: 45, meal: "main", nums: 1, book: [] }), n0 = (x) => Math.round(x).toLocaleString("en-US");
const up = (s) => s[0].toUpperCase() + s.slice(1);
const MEALS = [["breakfast", "Breakfast"], ["main", "Lunch or dinner"], ["snack", "Snack"]];
const mine = () => (S().useMine === false ? null : X.H.macros?.() || null);
/* The target for one meal. Saved macros win over the quick goal sizes. A snack is a small slice of the day. */
export function target(meal, m = mine(), goal = S().goal) {
  const g = GOAL[goal] || GOAL.steady; if (!m) return meal === "snack" ? { k: g[3], p: g[4] } : { k: meal === "breakfast" ? g[1] * 0.85 : g[1], p: meal === "breakfast" ? g[2] * 0.8 : g[2] };
  if (meal === "snack") return { k: Math.min(400, m.k * 0.12), p: Math.min(30, m.p * 0.13) }; const part = meal === "breakfast" ? 0.26 : 0.31; return { k: Math.max(300, Math.min(1100, m.k * part)), p: Math.max(20, Math.min(70, m.p * part)) };
}
const ask = (meal = S().meal) => ({ ...S(), meal, T: target(meal), last: seen });
const doSpin = (q = ask()) => { const r = spin(q, lock); if (r) { seen.push(name(r)); if (seen.length > 5) seen.shift(); } return r; };

function draw(focus) {
  const r = root(), s = S(); clearInterval(spinT);
  r.innerHTML = `<div class="pad"><div class="lbdark kttop"><canvas width="96" height="72" aria-hidden="true"></canvas><div><h2 tabindex="-1">What's cooking?</h2><p>Pick a goal, spin the wheels, and get a real recipe sized for you.</p></div></div>
  ${X.tabs([["make", "Make a meal"], ["day", "My whole day"], ["book", `Cookbook${s.book.length ? ` (${s.book.length})` : ""}`]], tab)}<div data-b></div></div>`;
  bowl($("canvas", r), R || { p: "salmon", c: "rice", v: ["broc", "tom"], x: ["avo"] });
  $$("[data-tab]", r).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; msg = ""; draw(); $(`[data-tab="${tab}"]`, r).focus(); }));
  ({ make, day: whole, book })[tab]($("[data-b]", r)); if (focus) { r.scrollTop = 0; $("h2", r).focus(); }
}
const keep = () => { const y = root().scrollTop; draw(); root().scrollTop = y; };
function prefs(day) {
  const s = S(), o = X.opts, m = X.H.macros?.();
  return `<div class="lbf"><div class="lbg"><label>Your goal<select data-s="goal">${o(Object.entries(GOAL).map(([k, x]) => [k, x[0]]), s.goal)}</select></label>${day ? "" : `<label>Which meal?<select data-s="meal">${o(MEALS, s.meal)}</select></label>`}<label>How you eat<select data-s="diet">${o(Object.entries(DIET).map(([k, x]) => [k, x[0]]), s.diet)}</select></label><label>Time to cook<select data-s="time">${o([[15, "15 minutes or less"], [30, "30 minutes or less"], [45, "Up to 45 minutes"]], s.time)}</select></label></div>
  <details class="ktno"${s.avoid.length ? " open" : ""}><summary>Allergies or foods to leave out${s.avoid.length ? ` (${s.avoid.length})` : ""}</summary><div>${AVOID.map(([k, t]) => `<label class="lbck"><input type="checkbox" data-no="${k}"${s.avoid.includes(k) ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></details>
  ${m ? `<label class="lbck"><input type="checkbox" data-mine${s.useMine === false ? "" : " checked"}><span>Size it to my macros (${n0(m.k)} calories, ${m.p} g protein a day)</span></label>` : ""}</div>`;
}
function wire(b, again) {
  const s = S(), go = () => { X.save(); again(); };
  $$("[data-s]", b).forEach((e) => (e.onchange = () => { const k = e.dataset.s; s[k] = k === "time" ? +e.value : e.value; if (k === "meal" || k === "diet") lock = {}; go(); $(`[data-s="${k}"]`, root())?.focus(); }));
  $$("[data-no]", b).forEach((e) => (e.onchange = () => { s.avoid = $$("[data-no]:checked", b).map((x) => x.dataset.no); lock = {}; go(); $(`[data-no="${e.dataset.no}"]`, root())?.focus(); })); const m = $("[data-mine]", b); if (m) m.onchange = () => { s.useMine = m.checked; go(); };
}
function make(b) {
  const s = S(); if (!R) R = doSpin();
  b.innerHTML = `${prefs()}${R ? `<div class="ktreels" role="group" aria-label="Recipe wheels">${[["p", "Protein", SHORT[R.p]], ["c", "Carb", SHORT[R.c] || FOOD[R.c].n.replace("Canned ", "").split(",")[0]], ["d", "Style", up(dish(R).n)]].map(([k, t, v]) => `<button type="button" data-l="${k}" aria-pressed="${!!lock[k]}"><small>${t}</small><b>${v}</b><span>${lock[k] ? "Locked" : "Tap to lock"}</span></button>`).join("")}</div><div class="lbrow"><button class="lbgo ktspin" type="button" data-spin>Spin it</button></div><p class="mcnote" role="status"${msg ? "" : " hidden"}>${msg}</p>${card(R)}` : `<p class="mcnote">Nothing fits all of that yet. Try more time, or leave out fewer foods.</p>`}<p class="rmtip">Nutrition is an estimate based on USDA food data. Brands vary. If you have a food allergy, read every label.</p>`;
  wire(b, () => { R = doSpin(); msg = ""; keep(); });
  $$("[data-l]", b).forEach((x) => (x.onclick = () => { const k = x.dataset.l; if (lock[k]) delete lock[k]; else lock[k] = R[k]; keep(); $(`[data-l="${k}"]`, root()).focus(); }));
  const go = $("[data-spin]", b); if (go) go.onclick = () => {
    const n = doSpin(); if (!n) { msg = "Those locks don't go together. Unlock one and spin again."; return keep(); } msg = "";
    const land = () => { R = n; keep(); $("[data-spin]", root())?.focus(); }; if (X.H.reduced) return land();
    go.disabled = true; const w = $$(".ktreels b", b), all = usable(ask()); let t = 0; w.forEach((e, i) => { if (!lock["pcd"[i]]) e.parentNode.classList.add("roll"); });
    spinT = setInterval(() => { if (!go.isConnected) return clearInterval(spinT); t++; const d = all[Math.floor(Math.random() * all.length)] || dish(R), no = noList(S().diet, S().avoid), any = (l) => { const z = l.filter((i) => ok(i, no)); return SHORT[z[Math.floor(Math.random() * z.length)]]; }; const show = [any(d.p), any(d.c), up(d.n)], end = [SHORT[n.p], SHORT[n.c], up(dish(n).n)]; w.forEach((e, i) => { if (lock["pcd"[i]]) return; const stop = t > 6 + i * 5; e.textContent = (stop ? end[i] : show[i]) || e.textContent; if (stop) e.parentNode.classList.remove("roll"); }); if (t > 19) { clearInterval(spinT); land(); } }, 70);
  };
  wireCard(b, R);
}
const dish = (r) => DISH.find((x) => x.id === r.d);
function card(r, bare) {
  const d = dish(r), f = r.facts, s = S(), st = steps(r), saved = s.book.some((x) => x.id === idOf(r));
  return `<article class="ktcard"><h3>${name(r)}</h3><p>${d.min} minutes. ${GOAL[s.goal][5]}</p>${s.nums ? `<div class="mctri">${[["Protein", f.p, "#A63816"], ["Carbs", f.c, "#7A5A06"], ["Fat", f.f, "#3F6B22"]].map(([t, g, c]) => `<div style="background:${c}"><span>${t}</span><b>${Math.round(g)} g</b></div>`).join("")}</div><p><b>About ${n0(Math.round(f.k / 10) * 10)} calories</b> and ${Math.round(f.b)} g of fiber a serving.</p>` : ""}
  <div class="ktcols"><div><h4>Ingredients</h4><label class="ktserv">Servings <select data-sv>${X.opts([1, 2, 3, 4, 5, 6].map((n) => [n, n]), serv)}</select></label><ul class="ktlist">${r.items.map(([i, g]) => `<li><b>${qty(i, g * serv)}</b> ${FOOD[i].n}</li>`).join("")}<li><b>To taste</b> ${d.sp}</li></ul></div>
  <div><h4>How to make it</h4><ol>${st.map(([t, x]) => `<li><b>${t}.</b> ${x}</li>`).join("")}</ol></div></div>
  <div class="lbrow"><button class="lbgo" type="button" data-cook>Cook with me</button><button class="lbbtn" type="button" data-save>${saved ? "Saved" : "Save to my cookbook"}</button><button class="lbbtn" type="button" data-list>Copy grocery list</button>${bare ? "" : `<button class="lblink" type="button" data-nums>${s.nums ? "Hide the numbers" : "Show the numbers"}</button>`}</div></article>`;
}
const idOf = (r) => [r.d, r.p, r.c, ...r.v].join("-");
export function groceries(list, n = 1) {
  const t = {}, by = {}, sp = new Set(); list.forEach((r) => { r.items.forEach(([i, g]) => (t[i] = (t[i] || 0) + g * n)); dish(r).sp.split(", ").forEach((x) => sp.add(x)); });
  Object.entries(t).forEach(([i, g]) => { const a = FOOD[i].aisle; if (a) (by[a] ||= []).push([i, g]); }); return { by, sp: [...sp].filter((x) => !/^(salt|pepper|pinch of salt|ice)$/.test(x)) };
}
export const listText = (list, n = 1) => { const { by, sp } = groceries(list, n); return `GROCERY LIST (xitzone.com/#kitchen)\n${list.map(name).join("\n")}\n${Object.entries(by).map(([a, l]) => `\n${a.toUpperCase()}\n${l.map(([i, g]) => `- ${FOOD[i].n}: ${qty(i, g)}`).join("\n")}`).join("\n")}\n\nCHECK YOUR SPICE RACK\n${sp.map((x) => `- ${x}`).join("\n")}`; };
async function copy(t) { try { await navigator.clipboard.writeText(t); msg = "Copied. Paste it into your notes or a text."; } catch (e) { msg = "Your browser blocked copying. Take a screenshot instead."; } keep(); }
function wireCard(b, r) {
  if (!r) return; const s = S(), sv = $("[data-sv]", b); if (sv) sv.onchange = () => { serv = +sv.value; keep(); $("[data-sv]", root()).focus(); };
  const on = (k, f) => { const x = $(`[data-${k}]`, b); if (x) x.onclick = f; };
  on("cook", () => start(r)); on("list", () => copy(listText([r], serv))); on("nums", () => { s.nums = s.nums ? 0 : 1; X.save(); keep(); });
  on("save", () => { const id = idOf(r), i = s.book.findIndex((x) => x.id === id); if (i >= 0) s.book.splice(i, 1); else if (s.book.length >= 40) msg = "Your cookbook is full. Remove one first."; else s.book.unshift({ id, d: r.d, p: r.p, c: r.c, v: r.v, x: r.x, items: r.items }); X.save(); keep(); });
}
function start(r) { X.play("kitchen", name(r), [{ name: "Get set", big: "Go", cue: `Wash your hands and get everything out: ${r.items.filter(([i]) => FOOD[i].aisle).map(([i]) => FOOD[i].n.split(",")[0].toLowerCase()).join(", ")}.` }, ...steps(r).flatMap(([t, x, sec]) => (sec ? [{ name: t, big: "Do it", cue: x }, { name: t, sec, rest: 1, cue: "Timer's running. Check it a little early. Every stove is different." }] : [{ name: t, big: "Do it", cue: x }])), { name: "Eat", big: "Enjoy", cue: "Sit down, slow down, and enjoy it. Put leftovers in the fridge within 2 hours." }], "food"); }

/* ------------------------------------------------------------------ a whole day */
const PARTS = [["breakfast", "Breakfast"], ["main", "Lunch"], ["snack", "Snack"], ["main", "Dinner"]];
const part = (i) => { const l = lock; lock = {}; const r = doSpin(ask(PARTS[i][0])); lock = l; return r; };
function whole(b) {
  const s = S(), key = JSON.stringify([s.goal, s.diet, s.avoid, s.time, s.useMine, X.H.macros?.()]); if (!day || day.key !== key) day = { key, r: PARTS.map((_, i) => part(i)) };
  const l = day.r.filter(Boolean), t = facts(l.flatMap((r) => r.items)), m = mine();
  b.innerHTML = `${prefs(1)}${s.nums && l.length ? `<div class="rmbig"><div><span>Your day adds up to about</span><b>${n0(Math.round(t.k / 10) * 10)} calories</b><span>${Math.round(t.p)} g protein, ${Math.round(t.c)} g carbs, ${Math.round(t.f)} g fat, ${Math.round(t.b)} g fiber${m ? `. Your target is ${n0(m.k)} calories and ${m.p} g protein` : ""}.</span></div></div>${m && t.k < m.k * 0.9 ? `<p class="mcnote">You need a bit more than this. Add another snack or a bigger dinner.</p>` : ""}${!m ? `<p>These are general portions, not a daily target. Want it sized for you? <button class="lblink" type="button" data-open="macro">Get my macros first</button></p>` : ""}` : ""}
  ${day.r.map((r, i) => `<div class="ktpart"><div><small>${PARTS[i][1]}</small><b>${r ? name(r) : "Nothing fits those choices"}</b>${r && s.nums ? `<span>${n0(Math.round(r.facts.k / 10) * 10)} calories, ${Math.round(r.facts.p)} g protein</span>` : ""}</div>${r ? `<div><button class="lbbtn" type="button" data-see="${i}" aria-label="See the ${PARTS[i][1].toLowerCase()} recipe">Recipe</button><button class="lblink" type="button" data-swap="${i}" aria-label="Swap ${PARTS[i][1].toLowerCase()}">Swap</button></div>` : ""}</div>`).join("")}
  <p class="mcnote" role="status"${msg ? "" : " hidden"}>${msg}</p><div class="lbrow"><button class="lbgo" type="button" data-new>Plan a new day</button><button class="lbbtn" type="button" data-all>Copy the grocery list</button></div><p class="rmtip">Nutrition is an estimate based on USDA food data. If you have a food allergy, read every label.</p>`;
  wire(b, () => { day = null; msg = ""; keep(); }); $("[data-new]", b).onclick = () => { day = null; msg = ""; keep(); $("[data-new]", root()).focus(); }; $("[data-all]", b).onclick = () => copy(listText(l));
  $$("[data-swap]", b).forEach((x) => (x.onclick = () => { day.r[+x.dataset.swap] = part(+x.dataset.swap); msg = ""; keep(); $(`[data-swap="${x.dataset.swap}"]`, root())?.focus(); }));
  $$("[data-see]", b).forEach((x) => (x.onclick = () => { R = day.r[+x.dataset.see]; S().meal = PARTS[+x.dataset.see][0]; lock = {}; tab = "make"; msg = ""; draw(); $(".ktcard", root()).scrollIntoView({ block: "start" }); }));
}
function book(b) {
  const l = S().book; b.innerHTML = l.length ? `${l.map((r, i) => `<div class="ktpart"><div><b>${name(r)}</b><span>${dish(r).min} minutes</span></div><div><button class="lbbtn" type="button" data-see="${i}">Open</button><button class="lblink" type="button" data-rm="${i}" aria-label="Remove ${name(r)}">Remove</button></div></div>`).join("")}<p class="mcnote" role="status"${msg ? "" : " hidden"}>${msg}</p><div class="lbrow"><button class="lbbtn" type="button" data-all>Copy a grocery list for all of them</button></div>` : `<h3>Nothing saved yet</h3><p>Find something good and tap Save to my cookbook. It'll be right here.</p>`;
  $$("[data-see]", b).forEach((x) => (x.onclick = () => { const r = l[+x.dataset.see]; R = { ...r, facts: facts(r.items) }; const m = dish(r).at.split(" "); if (!m.includes(S().meal)) S().meal = m[0]; lock = {}; tab = "make"; draw(); $(".ktcard", root()).scrollIntoView({ block: "start" }); })); $$("[data-rm]", b).forEach((x) => (x.onclick = () => { l.splice(+x.dataset.rm, 1); X.save(); draw(); })); const a = $("[data-all]", b); if (a) a.onclick = () => copy(listText(l));
}
/* a pixel bowl filled with what's really in the recipe */
function bowl(cv, r) {
  const g = cv.getContext("2d"), px = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, f = [r.p, r.c, ...r.v, ...r.x].filter((i) => FOOD[i]?.aisle && !["oil", "sesoil"].includes(i)).map((i) => FOOD[i].col); let z = r.p.length * 7 + r.c.length * 13; const rnd = () => (z = (z * 73 + 41) % 997) / 997;
  px("#1B1917", 0, 0, 96, 72); for (let y = 0; y < 18; y += 3) { const w = Math.round(38 * Math.sqrt(1 - ((y - 17) / 20) ** 2)); for (let x = -w; x < w; x += 3) { const s = Math.floor(((x + w) / (2 * w)) * f.length * 0.999), c = f[(s + (rnd() > 0.75 ? 1 : 0)) % f.length]; px(c, 48 + x, 16 + y, 3, 3); if (rnd() > 0.7) px("rgba(0,0,0,.18)", 48 + x, 16 + y, 3, 3); } }
  for (let y = 0; y < 26; y += 2) { const w = Math.round(41 * Math.sqrt(1 - (y / 30) ** 2)); px(y < 3 ? "#F3EFE8" : "#B8432A", 48 - w, 34 + y, w * 2, 2); px("rgba(255,255,255,.18)", 48 - w + 5, 34 + y, 5, 2); } px("#8A2F1D", 34, 60, 28, 4);
  [[36, 8], [48, 4], [60, 8]].forEach(([x, y]) => { px("#8C867A", x, y, 2, 3); px("#8C867A", x + 2, y - 3, 2, 3); });
}
export function init(x) {
  X = x; return { open: () => draw(), wipe() { R = null; day = null; lock = {}; tab = "make"; serv = 1; seen = []; },
    go(o) { const s = S(); if (o && typeof o === "object") { ["goal", "diet", "meal", "time"].forEach((k) => { if (o[k]) s[k] = o[k]; }); lock = {}; if (o.p) { const w = usable({ ...ask(), diet: s.diet }).some((d) => d.p.includes(o.p)); if (w && ok(o.p, noList(s.diet, s.avoid))) lock.p = o.p; } R = doSpin() || (lock = {}, doSpin()); tab = "make"; } else if (["make", "day", "book"].includes(o)) tab = o; X.save(); draw(); } };
}
