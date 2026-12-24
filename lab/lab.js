/* Xitzone Health Lab: hub, Xitzone Score, Workout Builder, Engine Lab, Fix-It Mobility, Reset Room.
   Results are kept on the visitor's device. They are copied to the member's own account only if they turned that on (see member.js).
   The "Send to Cayd" form sends only when they press it. */
import { MOVES, HOLDS, WARM, COOL, AREAS, CARDIO, QS, PUSH, PLAN } from "./data.js?v=1";
import { init as raceLab } from "./race.js?v=2";
import { init as kitchenApp } from "./kitchen.js?v=1";
import { init as gymApp } from "./gyms.js?v=1";
import { init as moveApp, guideFor } from "./moves.js?v=1";
import { init as combineApp } from "./combine.js?v=1";
import { init as lockerApp } from "./locker.js?v=1";

const KEY = "xz_lab", root = (id) => document.getElementById("lb-" + id), $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
let H, D = {};
try { D = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
if (!Array.isArray(D.log)) D.log = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} };
const esc = (s) => H.esc(String(s)), mmss = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
const num = (v) => parseFloat(String(v).replace(",", ".")) || 0, day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const monday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return +d; };
const did = (t) => D.log.filter((x) => x.t === t && x.at >= monday()).length;
function log(t, name, min) { D.log.unshift({ t, name, min, at: Date.now() }); D.log = D.log.slice(0, 200); save(); if (root("lab").innerHTML) hub(); }
const tabs = (list, on) => `<div class="lbtabs"><div class="rmseg" role="group" aria-label="Show">${list.map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${k === on}">${t}</button>`).join("")}</div></div>`;
const opts = (list, on) => list.map(([k, t]) => `<option value="${k}"${String(k) === String(on) ? " selected" : ""}>${t}</option>`).join("");

/* ------------------------------------------------------------------ sound */
let AC, sound = true;
function beep(f = 660, ms = 140) { if (!sound) return; try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); AC.resume?.(); const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + ms / 1000); } catch (e) {} }
let lock; const awake = async (on) => { try { if (on) lock ||= await navigator.wakeLock?.request("screen"); else { await lock?.release(); lock = null; } } catch (e) { lock = null; } };

/* ------------------------------------------------------------------ safety check before the first guided session */
function ready(id, go) {
  const r = root(id);
  if (D.flag) {
    r.innerHTML = `<div class="pad"><div class="mcstop"><h2 tabindex="-1">Check with your doctor first</h2><p>On your Xitzone Score you said a health condition, pregnancy, surgery or a doctor's advice might affect exercise. Get the OK before you start this one.</p><p><b>Chest pain, fainting or trouble breathing right now? Call 911.</b></p><div class="lbrow"><button class="lbgo" type="button" data-clear>My doctor said I can exercise</button><button class="lbbtn" type="button" data-back>Go back</button></div></div></div>`;
    $("[data-clear]", r).onclick = () => { D.flag = false; save(); ready(id, go); };
  } else if (!D.ok) {
    r.innerHTML = `<div class="pad"><h2 tabindex="-1">Quick safety check</h2><p>You only do this once.</p><div class="lbf"><label class="lbck"><input type="checkbox"><span>I'm 18 or older. No doctor has told me to avoid exercise, and I don't get chest pain, dizziness or fainting when I'm active. I'll go at my own pace, stop if something hurts, and I understand I'm exercising at my own risk.</span></label></div><p class="lberr" role="alert"></p><div class="lbrow"><button class="lbgo" type="button" data-ok>Let's go</button><button class="lbbtn" type="button" data-back>Go back</button></div><p class="rmtip">Not sure? Talk to your doctor before you start.</p></div>`;
    $("[data-ok]", r).onclick = () => { if (!$("input", r).checked) { $(".lberr", r).textContent = "Check the box if all of that is true for you."; return; } D.ok = Date.now(); save(); go(); };
  } else return go();
  $("[data-back]", r).onclick = () => APPS[id]();
  r.scrollTop = 0; $("h2", r).focus();
}

/* ------------------------------------------------------------------ guided player. Steps: {name, sec} counts down, {name, big} waits for Done */
let P = null;
function play(id, title, steps, t, cb) {
  stop(); P = { id, title, steps, t, cb, i: -1, on: true, t0: Date.now(), away: 0, last: 0 };
  beep(1, 1); awake(true); go(0); P.timer = setInterval(tick, 200);
}
function stop() { if (!P) return; clearInterval(P.timer); P = null; awake(false); }
function go(i, late = 0) {
  if (i >= P.steps.length) return finish();
  P.i = Math.max(0, i); const s = P.steps[P.i]; P.last = 0; if (s.sec) { P.left = s.sec * 1000 - late; P.end = Date.now() + P.left; } draw();
}
function draw() {
  const s = P.steps[P.i], n = P.steps[P.i + 1], r = root(P.id), same = r.querySelector(".lbplay");
  r.innerHTML = `<div class="lbplay ${s.rest ? "rest" : ""}"><div class="top"><button type="button" data-p="end">End</button><span>${esc(P.title)}</span><button type="button" data-p="snd" aria-pressed="${sound}">Sound ${sound ? "on" : "off"}</button></div>
    <div class="lbbar" role="img" aria-label="Step ${P.i + 1} of ${P.steps.length}"><i style="width:${(P.i / P.steps.length) * 100}%"></i></div>
    <h2 tabindex="-1" aria-live="polite">${esc(s.name)}</h2>${s.sub ? `<p style="margin:0">${esc(s.sub)}</p>` : ""}<div class="lbtime ${s.sec ? "" : "word"}">${s.sec ? mmss(Math.ceil(P.left / 1000)) : esc(s.big)}</div><p>${esc(s.cue || "")}</p><p class="next">${n ? `Next: ${esc(n.name)}${n.sub ? `, ${esc(n.sub)}` : ""}` : "Last one"}</p>
    <div class="lbctl"><button class="lbbtn" type="button" data-p="prev"${P.i ? "" : " disabled"}>Back</button>${s.sec ? `<button class="lbgo" type="button" data-p="pause">${P.on ? "Pause" : "Resume"}</button><button class="lbbtn" type="button" data-p="next">Skip</button>` : `<button class="lbgo" type="button" data-p="next">Done</button>`}</div></div>`;
  if (!same) r.scrollTop = 0;
  $$("[data-p]", r).forEach((b) => (b.onclick = () => ctl(b.dataset.p)));
}
function ctl(k) {
  if (!P) return; const id = P.id;
  if (k === "end") { stop(); APPS[id](); return; }
  if (k === "snd") { sound = !sound; draw(); if (sound) beep(); return; }
  if (k === "pause") { P.on ? hold() : resume(); $('[data-p="pause"]', root(id)).focus(); return; }
  if (!P.on) resume(); go(P.i + (k === "next" ? 1 : -1)); if (P) $(".lbgo", root(id)).focus();
}
function hold() { if (!P?.on) return; P.on = false; P.off = Date.now(); if (P.steps[P.i].sec) P.left = P.end - Date.now(); awake(false); draw(); }
function resume() { P.on = true; P.away += Date.now() - P.off; P.end = Date.now() + P.left; awake(true); draw(); }
function tick() {
  if (!P?.on || !P.steps[P.i].sec) return;
  P.left = P.end - Date.now(); const s = Math.ceil(P.left / 1000);
  if (P.left <= 0) { beep(990, 320); go(P.i + 1, Math.min(-P.left, (P.steps[P.i + 1]?.sec || 0) * 1000)); return; }
  const el = $(".lbtime", root(P.id)); if (el) el.textContent = mmss(s);
  if (s <= 3 && s !== P.last) { P.last = s; beep(560, 90); }
}
function finish() {
  const { id, title, t, t0, away, cb } = P, min = Math.round((Date.now() - t0 - away) / 60000), r = root(id), counted = Date.now() - t0 - away > 60000; stop();
  if (counted) { log(t, title, Math.max(1, min)); cb?.(); }
  beep(784, 200); setTimeout(() => beep(1046, 400), 200);
  const key = Object.keys(PLAN).find((k) => LOGS[k] === t), mv = key && D.score?.plan.includes(key) ? PLAN[key] : null;
  r.innerHTML = `<div class="pad"><div class="lbdark"><h2 tabindex="-1">Nice work.</h2><p>${counted ? `${esc(title)} is done. ${Math.max(1, min)} ${min > 1 ? "minutes" : "minute"} in the bank.` : `You skipped through ${esc(title)}, so it won't count toward your week.`}</p>${mv && counted ? `<p><b style="color:#fff">${mv[0]}: ${Math.min(did(t), mv[2])} of ${mv[2]} this week.</b></p>` : ""}<div class="lbrow"><button class="lbgo" type="button" data-open="lab">See my week</button><button class="lbbtn" type="button" data-back>Do another</button></div></div>${upsell(t)}</div>`;
  $("[data-back]", r).onclick = () => APPS[id](); r.scrollTop = 0; $("h2", r).focus();
}
const LOGS = { strength: "strength", cardio: "cardio", move: "mobility", sleep: "sleep", stress: "calm", food: "food" };
const upsell = (t) => t === "strength" || t === "cardio" ? `<h3>Want a plan instead of one-offs?</h3><p>Every 12-week program has a free first week.</p><button class="lbbtn" type="button" data-open="programs">See the programs</button>` : t === "calm" ? `<h3>Want to go deeper?</h3><p>WARP is six weeks of one-on-one brain and body training for people who perform under pressure.</p><button class="lbbtn" type="button" data-open="warp">See WARP</button>` : "";

/* ------------------------------------------------------------------ Health Lab hub */
const TILES = [["score", "i-score", "Xitzone Score", "Find your weak spot in about 4 minutes."], ["locker", "i-locker", "My Locker", "Your scores, badges and next step in one place."], ["combine", "i-combine", "The Combine", "Six home fitness tests. Earn your player card."], ["moves", "i-moves", "Movement Library", "Learn the main lifts, step by step."], ["build", "i-build", "Workout Builder", "A full workout for your time, gear and goal."], ["engine", "i-engine", "Engine Lab", "Heart zones, race paces and guided cardio."], ["race", "i-race", "Race Lab", "Your own 5K, half or marathon plan, built in seconds."], ["fix", "i-fix", "Fix-It Mobility", "Tap what's stiff. Get a guided routine."], ["reset", "i-reset", "Reset Room", "Breathe, focus, test your reactions, sleep."], ["kitchen", "i-kitchen", "The Kitchen", "Spin up a healthy recipe that fits your goal."], ["macro", "i-macro", "Macros", "Dial in your calories and protein."], ["max", "i-max", "1-Rep Max", "Your max, percents and plate loader."], ["gyms", "i-gyms", "Gym Radar", "Find a gym near you and pick a good one."]];
const tiles = (l) => `<div class="lbtiles">${l.map(([id, ic, t, d]) => `<button type="button" data-open="${id}"><svg aria-hidden="true"><use href="#${ic}"/></svg><b>${t}</b><span>${d}</span></button>`).join("")}</div>`;
const ring = (n) => `<div class="lbring" style="background:conic-gradient(#E9805F ${n}%,#3A3631 0)"><b>${n}<small>out of 100</small></b></div>`;
const bars = (a) => { const low = Math.min(...Object.values(a)); return `<div class="lbareas">${Object.entries(a).map(([k, v]) => `<div class="${v === low ? "low" : ""}">${PLAN[k][0]}<span><i style="width:${v}%"></i></span><b>${v}</b></div>`).join("")}</div>`; };
function planList() {
  return `<ul class="lbplan">${D.score.plan.map((k) => { const [name, text, need, app, opt, why] = PLAN[k], n = did(LOGS[k]), ok = n >= need; return `<li><div><b>${text}</b><p>${why}</p><div class="lbdots" role="img" aria-label="${Math.min(n, need)} of ${need} done">${Array.from({ length: need }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div></div><div class="do">${ok ? `<span class="ok">Done this week</span>` : `<button class="lbgo" type="button" data-go="${app}" data-opt="${opt}">Start</button><button class="lblink" type="button" data-plus="${k}" aria-label="I did one already: ${name}">I did one</button>`}</div></li>`; }).join("")}</ul>`;
}
function wirePlan(r, again) {
  $$("[data-go]", r).forEach((b) => (b.onclick = () => { want = b.dataset.opt; H.openWin(b.dataset.go); if (b.dataset.go !== "macro" && !P) APPS[b.dataset.go](); }));
  $$("[data-plus]", r).forEach((b) => (b.onclick = () => { log(LOGS[b.dataset.plus], "Added by me", 0); again(); }));
}
function hub() {
  const r = root("lab"), s = D.score, wk = D.log.filter((x) => x.at >= monday()), min = wk.reduce((a, x) => a + x.min, 0), old = s && Date.now() - s.at > 28 * 864e5;
  r.innerHTML = `<div class="pad">${s ? `<div class="lbdark lbres">${ring(s.total)}<div>${bars(s.areas)}<div class="lbrow"><button class="lbbtn" type="button" data-open="score">${old ? "Time to retake it" : "See my results"}</button></div></div></div>
    <h3>Your week</h3><p>${min ? `${min} ${min === 1 ? "minute" : "minutes"} logged since Monday.` : "A fresh week. Pick one and start small."}</p>${planList()}`
    : `<div class="lbdark"><h2>Where should you start?</h2><p>Answer ${QS.length} quick questions about strength, cardio, movement, sleep, stress and food. You get a score, your weak spot, and a simple plan for the week.</p><div class="lbrow"><button class="lbgo" type="button" data-open="score">Get my Xitzone Score</button></div></div>`}
    <h3>Your tools</h3>${tiles(s ? TILES.slice(1) : TILES)}
    <h3>Ready for a real plan?</h3>${tiles([["programs", "i-folder", "12-week programs", "Eleven to pick from. Week 1 is free."], ["coach", "i-setup", "Train with Cayd", "Your own program and form checks."], ["warp", "i-warp", "WARP", "Private brain and body training."]])}
    <p class="rmtip" style="margin-top:20px">${H.keeps()} This is fitness education, not medical care.${s || D.log.length ? ` <button class="lblink" type="button" data-wipe>Erase my Health Lab data</button>` : ""}</p></div>`;
  if (s) wirePlan(r, () => { const y = r.scrollTop; hub(); r.scrollTop = y; });
  const w = $("[data-wipe]", r); if (w) w.onclick = () => { if (w.dataset.sure) { D = { log: [] }; try { localStorage.removeItem(KEY); } catch (e) {} A = {}; step = -1; W = null; R = null; kitchen.wipe(); gyms.wipe(); race.wipe(); combine.wipe(); if (root("race").innerHTML) race.open(); hub(); if (root("score").innerHTML) score(); } else { w.dataset.sure = 1; w.textContent = "Tap again to erase it all"; } };
}

/* ------------------------------------------------------------------ Xitzone Score */
let A = {}, step = -1, sentAt = 0;
const pushPts = (n) => { const c = PUSH[A.sex === 1 ? "f" : "m"][Math.min(4, Math.max(0, Math.floor(A.age / 10) - 2))], i = c.findIndex((x) => n >= x); return n === 0 ? 5 : [100, 88, 75, 50][i] ?? 25; };
function grade() {
  const areas = {};
  for (const k of Object.keys(PLAN)) { let a = 0, w = 0; for (const q of QS.filter((x) => x.a === k)) { const v = A[q.id]; if (v == null || v === "skip") continue; a += q.w * (q.num ? pushPts(v) : q.pts[v]); w += q.w; } areas[k] = Math.round(a / w); }
  const total = Math.round(Object.values(areas).reduce((a, b) => a + b, 0) / 6), order = Object.keys(areas).sort((a, b) => areas[a] - areas[b]);
  return { total, areas, plan: order.filter((k) => A.health !== 1 || !["strength", "cardio", "move"].includes(k)).slice(0, 3), at: Date.now(), goal: A.goal, gear: A.gear, health: A.health, over: A.r1 === 3 };
}
function program(s) {
  const id = { 0: "lean-down", 1: "size-up", 2: "foundation-strength", 3: "run-strong", 5: "strong-for-life", 6: "duty-ready" };
  if (s.goal === 4) return ["warp", "WARP", "Six weeks of private training for focus and calm under pressure."];
  let p = s.goal === 3 ? (s.gear ? "threshold-run" : id[3]) : s.gear ? "home-base" : id[s.goal];
  if (!s.gear && [1, 2].includes(s.goal) && s.areas.strength < 35) p = "strong-for-life";
  const x = H.PROGS.find((y) => y.id === p); return [p, x.title, x.tag];
}
const word = (n) => (n >= 85 ? "Dialed in" : n >= 70 ? "Strong base" : n >= 50 ? "Building" : "Starting line");
function score() {
  const r = root("score");
  if (step < 0) {
    if (D.score) return results();
    r.innerHTML = `<div class="pad lbq"><h2 tabindex="-1">Xitzone Score</h2><p>One number for how you're really doing, from six areas: strength, cardio, movement, sleep, stress and food.</p><ul><li>${QS.length} quick questions, about 4 minutes</li><li>See your weak spot and your strong suit</li><li>Get a simple plan for this week</li></ul><div class="lbrow"><button class="lbgo" type="button" data-go>Start</button></div><p class="rmtip">${H.keeps()} Cayd only sees your answers if you send them. It's a fitness check, not a medical test.</p></div>`;
    $("[data-go]", r).onclick = () => { step = 0; ask(); }; return;
  }
  ask();
}
function ask() {
  const r = root("score"), q = QS[step], v = A[q.id];
  r.innerHTML = `<div class="pad lbq"><div class="lbbar" role="img" aria-label="Question ${step + 1} of ${QS.length}"><i style="width:${(step / QS.length) * 100}%"></i></div><p class="rmtip">${step + 1} of ${QS.length}${q.a ? ` · ${PLAN[q.a][0]}` : ""}</p><h2 tabindex="-1">${q.q}</h2>${q.why ? `<p>${q.why}</p>` : ""}${q.list ? `<ul>${q.list.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
    ${q.num ? `<form class="lbnum" onsubmit="return false"><input inputmode="numeric" maxlength="3" autocomplete="off" aria-label="${q.q}" value="${v == null || v === "skip" ? "" : v}"><button class="lbgo">Next</button></form><p class="lberr" role="alert"></p>` : `<div class="lbopts">${q.opts.map((o, i) => `<button type="button" data-a="${i}" aria-pressed="${v === i}">${o}</button>`).join("")}</div>`}
    <div class="lbrow">${`<button class="lblink" type="button" data-b>Back</button>`}${q.skip ? `<button class="lblink" type="button" data-s>Skip this one</button>` : ""}</div></div>`;
  const next = (x) => {
    A[q.id] = x;
    if (q.id === "age" && x < 18) { r.innerHTML = `<div class="pad lbq"><h2 tabindex="-1">This one is made for adults</h2><p>You're still growing, so a score like this wouldn't be fair to you. Sleep 8 to 10 hours, move for an hour a day, eat real meals, and ask a parent or coach to help you train.</p><button class="lbbtn" type="button">Go back</button></div>`; $("button", r).onclick = () => { A = {}; step = -1; score(); }; return; }
    if (++step >= QS.length) { step = -1; const s = grade(); if (D.score) { D.hist = [{ total: D.score.total, areas: D.score.areas, at: D.score.at }, ...(D.hist || [])].slice(0, 12); } D.score = s; D.age = A.age; D.sex = A.sex; D.flag = A.health === 1; D.gear = A.gear; save(); if (root("lab").innerHTML) hub(); return results(); }
    ask();
  };
  if (q.num) $("form", r).onsubmit = () => { const t = $("input", r).value.trim(), n = Number(t); if (!/^\d+$/.test(t) || n < q.num[0] || n > q.num[1]) { $(".lberr", r).textContent = `Enter a number from ${q.num[0]} to ${q.num[1]}.`; return false; } next(n); return false; };
  $$("[data-a]", r).forEach((b) => (b.onclick = () => next(+b.dataset.a)));
  $("[data-b]", r).onclick = () => { step--; step < 0 && D.score ? results() : score(); }; if (q.skip) $("[data-s]", r).onclick = () => next("skip");
  r.scrollTop = 0; $("h2", r).focus({ preventScroll: true });
}
function results() {
  const r = root("score"), s = D.score, order = Object.keys(s.areas).sort((a, b) => s.areas[a] - s.areas[b]), low = order[0], top = order[5], prev = D.hist?.[0], diff = prev ? s.total - prev.total : 0, pg = program(s), fresh = !!Object.keys(A).length && sentAt !== s.at;
  r.innerHTML = `<div class="pad"><div class="lbdark lbres">${ring(s.total)}<div><h2 tabindex="-1">${word(s.total)}</h2><p>${prev ? (diff ? `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)} since ${day(prev.at)}.` : `Same as ${day(prev.at)}.`) : `Taken ${day(s.at)}.`} ${s.areas[low] === s.areas[top] ? "You're even across the board." : `Your strong suit is ${PLAN[top][0].toLowerCase()}. ${PLAN[low][0]} has the most room to grow.`}</p>${bars(s.areas)}</div></div>
    ${s.health === 1 ? `<div class="mcstop" style="margin-top:14px"><b>See your doctor before you start training.</b><p>You said yes on the health question. Get cleared first, and start with sleep, food and breathing.</p><p>Chest pain, fainting or trouble breathing right now? Call 911.</p></div>` : ""}${s.over ? `<p class="mcnote">Feeling overwhelmed almost all the time is a lot to carry. A doctor or counselor can help. If you ever feel like you might hurt yourself, call or text 988 any time.</p>` : ""}
    <h3>Your plan this week</h3><p>${s.health === 1 ? "These are safe places to start while you check with your doctor." : "These three moves will raise your score the most."}</p>${planList()}
    ${s.health === 1 && pg[0] !== "warp" ? "" : `<h3>The program I'd pick for you</h3><div class="lbblock"><div><b>${esc(pg[1])}</b><em>${pg[0] === "warp" ? "6 weeks" : "Week 1 free"}</em><span>${esc(pg[2])}</span></div></div><div class="lbrow"><button class="lbgo" type="button" data-prog>Take a look</button><button class="lbbtn" type="button" data-open="coach">Have Cayd coach me</button></div>`}
    <form class="lbsend lbf" onsubmit="return false" novalidate><h3>Want Cayd's take on it?</h3>${fresh ? `<p>Send him your score and answers. He'll reply by email with where he'd start.</p><div class="lbg"><label>Name<input name="name" autocomplete="name" maxlength="80"></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120"></label></div><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;min-height:0"><label class="lbck"><input type="checkbox" name="ok"><span>Send Cayd my score and all my answers, including the health ones. He can email me about training.</span></label><p class="lberr" role="alert"></p><button class="lbgo">Send to Cayd</button>` : sentAt === s.at ? `<p>Sent. Cayd has your score and will email you.</p>` : `<p>Retake the score and you can send Cayd your answers at the end.</p>`}</form>
    <div class="lbrow"><button class="lbbtn" type="button" data-open="lab">Open my Health Lab</button><button class="lbbtn" type="button" data-copy>Copy my score</button><button class="lbbtn" type="button" data-again>Retake it</button></div><p class="rmtip" role="status" data-say>Retake it in 4 weeks to see your progress.</p></div>`;
  wirePlan(r, () => { const y = r.scrollTop; results(); r.scrollTop = y; });
  const pb = $("[data-prog]", r); if (pb) pb.onclick = () => (pg[0] === "warp" ? H.openWin("warp") : H.openProgram(pg[0]));
  $("[data-again]", r).onclick = () => { A = {}; step = 0; ask(); };
  $("[data-copy]", r).onclick = async () => { const t = `My Xitzone Score: ${s.total}/100\n${Object.entries(s.areas).map(([k, v]) => `${PLAN[k][0]} ${v}`).join("\n")}\nGet yours: https://www.xitzone.com/#score`; try { await navigator.clipboard.writeText(t); $("[data-say]", r).textContent = "Copied. Send it to a friend."; } catch (e) { $("[data-say]", r).textContent = "Your browser blocked copying. Take a screenshot instead."; } };
  if (fresh) $("form", r).onsubmit = () => { send(r, s); return false; };
  r.scrollTop = 0; $("h2", r).focus({ preventScroll: true });
}
async function send(r, s) {
  const f = $("form", r), e = f.elements, err = $(".lberr", f), b = $("button", f), name = e.name.value.trim(), email = e.email.value.trim().toLowerCase(); err.textContent = "";
  const bad = (m, el) => { err.textContent = m; el.focus(); };
  if (e.website.value) return; if (name.length < 2) return bad("Please enter your name.", e.name); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad("Please enter a valid email.", e.email); if (!e.ok.checked) return bad("Check the box so I know it's OK to send.", e.ok);
  b.disabled = true; b.textContent = "Sending...";
  const lines = [`Plan: Xitzone Score (just a score, not a coaching sign-up)`, `Score: ${s.total}/100`, ...Object.entries(s.areas).map(([k, v]) => `${PLAN[k][0]}: ${v}`), "", ...QS.map((q) => `${q.q} ${A[q.id] === "skip" ? "Skipped" : q.num ? A[q.id] : q.opts[A[q.id]]}`)];
  try { await H.send({ name, email, phone: "", goals: `Xitzone Score ${s.total}/100. Wants to: ${QS.find((q) => q.id === "goal").opts[s.goal].toLowerCase()}. Lowest: ${PLAN[Object.keys(s.areas).sort((a, b) => s.areas[a] - s.areas[b])[0]][0].toLowerCase()}.`, parqYes: s.health === 1, summary: lines.join("\n").slice(0, 8000), status: "new" }); sentAt = s.at; f.innerHTML = `<h3 tabindex="-1">Sent. Thanks, ${esc(name.split(" ")[0])}.</h3><p>Cayd has your score and will email you.</p>`; $("h3", f).focus(); }
  catch (x) { console.warn("score", x); b.disabled = false; b.textContent = "Send to Cayd"; err.textContent = "That didn't send. Check your connection and try again."; }
}

/* ------------------------------------------------------------------ Workout Builder */
let W = null, F = null;
const GOALS = [["strength", "Get stronger"], ["muscle", "Build muscle"], ["burn", "Sweat and burn fat"], ["athlete", "Power and athletic"]], GEAR = [["g", "Full gym"], ["d", "Dumbbells"], ["k", "One kettlebell"], ["b", "Just my body"]];
const PHASE = { ecc: ["Lower slow", "Take 5 seconds to lower. Go lighter than normal."], iso: ["Pause", "Hold 5 seconds at the bottom. Go lighter than normal."], con: ["Explode", "Drive up as fast as you can with good form."] };
const pickMove = (pat, used, f = F) => {
  for (const p of [pat, ...({ pushv: ["push"], power: ["hinge"], single: ["hinge"], squat: ["hinge"], pull: ["core"], cond: ["core"] }[pat] || []), "core", "hinge"]) {
    const l = MOVES.filter((m) => m.p === p && m.lvl <= f.level && [...m.gear].some((g) => g === "b" || g === f.gear || (f.gear === "g" && "dkg".includes(g))) && ![...m.avoid].some((a) => f.avoid.includes(a)) && !used.has(m.name));
    if (!l.length) continue;
    const wt = l.map((m) => (f.gear !== "b" && m.gear !== "b" ? 5 : 1) * (m.lvl === f.level ? 1.6 : 1)); let x = Math.random() * wt.reduce((a, b) => a + b, 0);
    const m = l.find((_, i) => (x -= wt[i]) <= 0) || l[0]; used.add(m.name); return m;
  }
  return null;
};
const body = (m) => m.gear === "b" || F.gear === "b";
function rx(m, reps) { if (HOLDS[m.name]) return { sec: HOLDS[m.name], txt: `${HOLDS[m.name]} sec${m.side ? " each side" : ""}` }; const n = body(m) && m.p !== "power" ? Math.max(reps, [8, 10, 12][F.level - 1]) : reps; return { txt: `${n} reps${m.side ? " each side" : ""}` }; }
const moveSec = (m) => (HOLDS[m.name] || 38) * (m.side ? 1.7 : 1) + 8;
const blockMin = (b) => (b.kind === "sets" ? (b.sets * (b.moves.reduce((a, m) => a + moveSec(m), 0) + b.rest)) / 60 : b.kind === "circuit" ? (b.sets * (b.moves.length * (b.work + b.off) + b.rest)) / 60 : b.moves.reduce((a, m) => a + (m.sec || 0), 0) / 60);
const total = (w) => w.reduce((a, b) => a + blockMin(b), 0);
function build() {
  const used = new Set(), t = F.time, lv = F.level, out = [], timed = (list, n, sec) => [...list].sort(() => Math.random() - 0.5).slice(0, n).map(([name, cue]) => ({ name, cue, sec })), P1 = (p) => pickMove(p, used), add = (b) => { b.moves = b.moves.filter(Boolean); if (b.moves.length) out.push(b); };
  const wn = t <= 20 ? 3 : t <= 30 ? 5 : 7; out.push({ title: "Warm-up", kind: "timed", moves: [{ name: WARM[0][0], cue: WARM[0][1], sec: 60 }, ...timed(WARM.slice(1).filter(([n]) => !(F.avoid.includes("s") && n === "Inchworms") && !(F.avoid.includes("k") && n === "Slow squats")), wn - 1, t <= 20 ? 45 : 55)] });
  const main = { full: [["squat", "hinge"], ["push", "pull"], ["single", "pushv"]], upper: [["push"], ["pull", "pushv"], ["pull", "push"]], lower: [["squat"], ["hinge", "single"], ["single", "squat"]] }[F.focus];
  if (F.goal === "burn") {
    const work = lv === 1 ? 30 : 40, off = lv === 1 ? 30 : 20, pats = { full: ["squat", "push", "cond", "pull", "cond"], upper: ["push", "pull", "cond", "pull", "cond"], lower: ["squat", "cond", "hinge", "single", "cond"] }[F.focus];
    add({ title: "A. Circuit", kind: "circuit", sets: t <= 15 ? 2 : 3, work, off, rest: t <= 15 ? 30 : 60, moves: pats.map(P1) });
    if (t >= 30) add({ title: "B. EMOM", note: "Start each move at the top of the minute", kind: "circuit", sets: t >= 60 ? 5 : t >= 45 ? 4 : 3, work: 40, off: 20, rest: 0, moves: ["hinge", "core", "cond"].map(P1) });
    if (t >= 45) add({ title: "C. Tabata finisher", kind: "circuit", sets: t >= 60 ? 6 : 4, work: 20, off: 10, rest: 0, moves: ["cond", "cond"].map(P1) });
  } else {
    const [sA, rA, restA, rB, rC] = { strength: lv === 1 ? [3, 8, 90, 10, 10] : [5, 5, 120, 8, 10], muscle: [lv === 1 ? 3 : 4, 8, 90, 10, 12], athlete: lv === 1 ? [3, 6, 75, 8, 10] : [4, 5, 90, 8, 8] }[F.goal];
    if (F.goal === "athlete" && t >= 30) add({ title: "Power", kind: "sets", sets: 3, reps: 5, rest: 45, note: "Fast and crisp. Stop before you slow down", moves: [P1("power")] });
    const ph = lv > 1 && F.phase && t >= 30 ? PHASE[F.phase] : null, first = Math.random() < 0.5 || main[0].length < 2 ? 0 : 1, L = "ABCDE"; let n = 0;
    if (t >= 30) add({ title: `${L[n++]}. Main lift`, kind: "sets", sets: ph ? 3 : sA, reps: ph ? 5 : rA, rest: restA, note: ph ? `${ph[0]}: ${ph[1]}` : "", moves: [P1(main[0][first])] });
    else main[1] = F.focus === "full" ? ["squat", "push"] : main[1];
    add({ title: `${L[n++]}. Superset`, kind: "sets", sets: 3, reps: rB, rest: 60, moves: main[1].map(P1) });
    if (t !== 15 && t !== 30) add({ title: `${L[n++]}. Superset`, kind: "sets", sets: t === 20 ? 2 : 3, reps: rC, rest: 45, moves: (t === 20 && F.focus === "full" ? ["pull", "hinge"] : main[2]).map(P1) });
    if (t !== 20) add({ title: `${L[n++]}. Core`, kind: "sets", sets: t === 15 ? 2 : 3, reps: 10, rest: 20, moves: (t === 15 ? ["core"] : ["core", "core"]).map(P1) });
    if (t >= 60) add({ title: "Finisher", kind: "circuit", sets: 4, work: 20, off: 10, rest: 0, note: "Tabata: go hard for 20, rest for 10", moves: ["cond", "cond"].map(P1) });
  }
  out.push({ title: "Cool down", kind: "timed", moves: timed(COOL, t <= 20 ? 2 : t <= 45 ? 3 : 5, 60) });
  // Trim or add sets until it fits the time they have.
  const flex = out.filter((b) => b.kind !== "timed");
  for (let i = 0; i < 40 && total(out) > t + 1; i++) { const b = flex.filter((x) => x.sets > 1).sort((x, y) => blockMin(y) - blockMin(x))[0]; if (!b) break; b.sets--; }
  for (let i = 0; i < 40; i++) { const b = flex.filter((x) => x.sets < (x.kind === "circuit" ? 8 : 5) && x.title !== "Power" && total(out) + blockMin(x) / x.sets <= t + 1).sort((x, y) => x.sets - y.sets)[0]; if (!b) break; b.sets++; }
  return out;
}
const yt = (n) => `https://www.youtube.com/results?search_query=${encodeURIComponent("how to do " + n)}`;
const fmtBlock = (b) => (b.kind === "sets" ? `${b.sets} sets, rest ${b.rest} sec` : b.kind === "circuit" ? `${b.sets} rounds, ${b.work} on / ${b.off} off` : `${Math.round(blockMin(b))} min`);
const amt = (b, m) => (b.kind === "sets" ? rx(m, b.reps).txt : b.kind === "circuit" ? `${b.work} sec` : `${m.sec} sec`);
function builder() {
  const r = root("build"); F ||= { goal: "strength", time: 30, gear: D.gear == null ? "d" : ["g", "d", "b"][D.gear], level: 1, focus: "full", phase: "", avoid: "" };
  r.innerHTML = `<div class="rmin"><form class="rmform" onsubmit="return false"><h2>Build my workout</h2>
    <label>Goal<select name="goal">${opts(GOALS, F.goal)}</select></label><label>Time<select name="time">${opts([15, 20, 30, 45, 60].map((x) => [x, x + " minutes"]), F.time)}</select></label><label>What do you have?<select name="gear">${opts(GEAR, F.gear)}</select></label>
    <label>Experience<select name="level">${opts([[1, "New or coming back"], [2, "I train most weeks"], [3, "Experienced"]], F.level)}</select></label><label>Focus<select name="focus">${opts([["full", "Total body"], ["upper", "Upper body"], ["lower", "Lower body"]], F.focus)}</select></label>
    <label data-ph>Main lift style<select name="phase">${opts([["", "Normal"], ["ecc", "Lower slow (5 seconds)"], ["iso", "Pause (5 seconds)"], ["con", "Explode up"]], F.phase)}</select></label>
    <div><span class="lab">Go easy on</span><div class="lbchips">${[["k", "Knees"], ["l", "Low back"], ["s", "Shoulders"]].map(([k, t]) => `<label><input type="checkbox" value="${k}"${F.avoid.includes(k) ? " checked" : ""}>${t}</label>`).join("")}</div></div>
    <button class="lbgo" type="submit">${W ? "Build a new one" : "Build it"}</button></form><div class="rmout" tabindex="-1"></div></div>`;
  const f = $("form", r), ph = $("[data-ph]", r), sync = () => { ph.hidden = +f.level.value < 2 || f.goal.value === "burn" || +f.time.value < 30; ph.style.display = ph.hidden ? "none" : ""; }; sync(); f.onchange = sync;
  f.onsubmit = () => { F = { goal: f.goal.value, time: +f.time.value, gear: f.gear.value, level: +f.level.value, focus: f.focus.value, phase: ph.hidden ? "" : f.phase.value, avoid: $$(".lbchips input:checked", f).map((x) => x.value).join("") }; W = build(); $("button[type=submit]", f).textContent = "Build a new one"; list(); const o = $(".rmout", r); o.scrollIntoView({ block: "start", behavior: H.reduced ? "auto" : "smooth" }); o.focus({ preventScroll: true }); return false; };
  list();
}
const wname = () => `${F.time}-Minute ${{ strength: "Strength", muscle: "Muscle", burn: "Burner", athlete: "Athlete" }[F.goal]}`;
function list() {
  const o = $(".rmout", root("build"));
  if (!W) { o.innerHTML = `<h2>Never wonder what to do today</h2><p>Pick your goal, time and gear. You get a full workout in Cayd's style: warm-up, main lift, supersets, core and cool down.</p><ul><li>Swap any move you don't like</li><li>Press Start and it walks you through every set, with rest timers</li><li>Tell it what to go easy on and it works around it</li></ul>`; return; }
  o.innerHTML = `<div class="lbdark"><h2>${wname()}</h2><p>${F.focus === "full" ? "Total body" : F.focus === "upper" ? "Upper body" : "Lower body"}, about ${Math.round(total(W))} minutes. ${F.gear === "b" || F.goal === "burn" ? "Move well first, then move fast." : "Pick weights that leave about 2 good reps in the tank."}</p><div class="lbrow"><button class="lbgo" type="button" data-start>Start workout</button><button class="lbbtn" type="button" data-copy>Copy it</button></div><p role="status" data-say style="margin:6px 0 0"></p></div>
    ${W.map((b, i) => `<section class="lbblock"><h4>${b.title}<span>${fmtBlock(b)}</span></h4>${b.note ? `<div><span>${b.note.replace(/\.$/, "")}.</span></div>` : ""}${b.moves.map((m, j) => `<div><b>${m.name}</b><em>${amt(b, m)}</em><span>${m.cue} ${b.kind === "timed" ? "" : guideFor(m.name) ? `<button class="lblink mvin" type="button" data-how="${m.name}" aria-label="How to do ${m.name}">How to</button>` : `<a href="${yt(m.name)}" target="_blank" rel="noopener" aria-label="Watch how to do ${m.name}">Watch how</a>`}</span>${b.kind === "timed" ? "" : `<button class="lblink" type="button" data-swap="${i},${j}" aria-label="Swap ${m.name}">Swap</button>`}</div>`).join("")}</section>`).join("")}
    <p class="rmtip">Stop if you feel sharp pain, dizzy or short of breath.</p>`;
  $$("[data-how]", o).forEach((b) => (b.onclick = () => H.go("moves", b.dataset.how)));
  $("[data-start]", o).onclick = () => ready("build", startWorkout);
  $("[data-copy]", o).onclick = async () => { const t = `${wname()} (xitzone.com/#build)\n\n` + W.map((b) => `${b.title}: ${fmtBlock(b)}\n${b.moves.map((m) => `- ${m.name}, ${amt(b, m)}`).join("\n")}`).join("\n\n"); let ok = true; try { await navigator.clipboard.writeText(t); } catch (e) { ok = false; } $("[data-say]", o).textContent = ok ? "Copied. Paste it in your notes." : "Your browser blocked copying. Take a screenshot instead."; };
  $$("[data-swap]", o).forEach((b) => (b.onclick = () => { const [i, j] = b.dataset.swap.split(",").map(Number), used = new Set(W.flatMap((x) => x.moves.map((m) => m.name))), old = W[i].moves[j], m = MOVES.some((x) => x.p === old.p) ? pickMove(old.p, used) : null; if (m) { W[i].moves[j] = m; const y = root("build").scrollTop; list(); root("build").scrollTop = y; $(`[data-swap="${i},${j}"]`, root("build"))?.focus({ preventScroll: true }); } }));
}
function startWorkout() {
  const st = [{ name: "Get ready", sec: 10, cue: "Grab your gear and some water.", rest: 1 }];
  W.forEach((b, bi) => {
    if (b.kind === "timed") return b.moves.forEach((m) => st.push({ name: m.name, sec: m.sec, sub: b.title, cue: m.cue }));
    for (let s = 1; s <= b.sets; s++) {
      b.moves.forEach((m, mi) => {
        const lab = `${b.kind === "circuit" ? "Round" : "Set"} ${s} of ${b.sets}`;
        if (b.kind === "circuit") { st.push({ name: m.name, sec: b.work, sub: lab, cue: m.cue + (m.side ? " Switch sides halfway." : "") }); if (!(s === b.sets && mi === b.moves.length - 1)) st.push({ name: "Rest", sec: b.off, rest: 1, cue: "Breathe." }); }
        else { const x = rx(m, b.reps); if (x.sec) (m.side ? ["left side", "right side"] : [""]).forEach((sd) => st.push({ name: m.name, sec: x.sec, sub: lab + (sd ? `, ${sd}` : ""), cue: m.cue })); else st.push({ name: m.name, big: x.txt, sub: lab, cue: `${m.cue}${b.note && b.moves.length === 1 ? ` ${b.note}` : ""}` }); }
      });
      if (b.rest && s < b.sets) st.push({ name: "Rest", sec: b.rest, rest: 1, cue: "Breathe through your nose if you can." });
    }
    if (W[bi + 1]) st.push({ name: "Set up", sec: 30, rest: 1, cue: `Coming up: ${W[bi + 1].title}.` });
  });
  play("build", wname(), st, F.goal === "burn" ? "cardio" : "strength");
}

/* ------------------------------------------------------------------ Engine Lab */
let etab = "zones", want = "", E = { unit: "mi" };
const ZC = ["#6B7F8F", "#2F7044", "#A8790A", "#C2571F", "#A32A1C"], ZN = ["Very easy", "Easy", "Steady", "Hard", "Very hard"], ZD = ["Warm-ups, cool downs and rest days.", "You can talk in full sentences. Most of your cardio belongs here.", "You can talk, but you'd rather not.", "Comfortably hard. A few words at a time.", "Short bursts only."];
const zones = () => { const mx = num(E.max) || (num(E.age) ? 208 - 0.7 * num(E.age) : 0), rest = num(E.rest); if (!mx) return null; return [0.5, 0.6, 0.7, 0.8, 0.9].map((p) => [p, p + 0.1].map((x) => Math.round(rest ? rest + x * (mx - rest) : x * mx))); };
const pct = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t), vo = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v, vdot = (d, t) => vo(d / t) / pct(t);
const raceTime = (d, V) => { let a = d / 700, b = d / 25; for (let i = 0; i < 70; i++) { const m = (a + b) / 2; vdot(d, m) > V ? (a = m) : (b = m); } return a; }, vel = (x) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + x))) / (2 * 0.000104);
const DIST = [["1609.34", "1 mile"], ["3000", "3K"], ["5000", "5K"], ["10000", "10K"], ["21097.5", "Half marathon"], ["42195", "Marathon"]];
function engine() {
  if (["zones", "race", "test", "go"].includes(want)) { etab = want; want = ""; }
  const r = root("engine"); if (E.age == null && D.age) E.age = D.age;
  r.innerHTML = `<div class="pad">${tabs([["zones", "Heart zones"], ["race", "Race paces"], ["test", "Fitness test"], ["go", "Guided cardio"]], etab)}<div data-body></div></div>`;
  $$("[data-tab]", r).forEach((b) => (b.onclick = () => { etab = b.dataset.tab; engine(); $(`[data-tab="${etab}"]`, r).focus(); }));
  const b = $("[data-body]", r), inp = (k, t, x = "") => `<label>${t}<input data-e="${k}" inputmode="decimal" maxlength="5" autocomplete="off" value="${esc(E[k] ?? "")}" ${x}></label>`;
  const live = (fn) => { fn(); $$("[data-e]", b).forEach((i) => (i.oninput = i.onchange = () => { E[i.dataset.e] = i.value; if (i.dataset.re) return engine(); fn(); })); };
  if (etab === "zones") {
    b.innerHTML = `<h3>Train at the right effort</h3><div class="lbf lbg">${inp("age", "Age")}${inp("rest", "Resting heart rate", 'placeholder="Optional"')}${inp("max", "Max heart rate", 'placeholder="If you know it"')}</div><div data-out></div>`;
    live(() => { const o = $("[data-out]", b), a = num(E.age), rs = num(E.rest), mx = num(E.max); if ((!a && !mx) || (a && (a < 10 || a > 99)) || (rs && (rs < 30 || rs > 110)) || (mx && (mx < 120 || mx > 230))) { o.innerHTML = `<p class="rmempty">${a || mx ? "One of those numbers looks off. Check it and try again." : "Enter your age to see your five zones."}</p>`; return; }
      o.innerHTML = zones().map((z, i) => `<div class="lbz"><i style="background:${ZC[i]}"></i><b>Zone ${i + 1}: ${ZN[i]}</b><b>${z[0]} to ${z[1]}</b><span>${ZD[i]}</span></div>`).reverse().join("") + `<p class="mcnote">${mx ? "Based on the max you entered." : `Based on an estimated max of ${Math.round(208 - 0.7 * a)}. Yours could be 10 beats higher or lower, so trust the talk test too.`} ${rs ? "Your resting heart rate makes these more personal." : "Add your resting heart rate for better zones. Check it before you get out of bed."}</p><p class="rmtip">Heart medicine like beta blockers changes these numbers. Go by how it feels and ask your doctor.</p>`; });
  }
  if (etab === "race") {
    E.d ||= "5000";
    b.innerHTML = `<h3>Turn one race into every pace</h3><div class="lbf lbg"><label>A recent race or time trial<select data-e="d">${opts(DIST, E.d)}</select></label>${inp("h", "Hours", 'placeholder="0"')}${inp("m", "Minutes")}${inp("s", "Seconds", 'placeholder="0"')}<label>Show pace per<select data-e="unit">${opts([["mi", "Mile"], ["km", "Kilometer"]], E.unit)}</select></label></div><div data-out></div>`;
    live(() => { const o = $("[data-out]", b), t = num(E.h) * 60 + num(E.m) + num(E.s) / 60, d = +E.d, V = t ? vdot(d, t) : 0; if (!t) { o.innerHTML = `<p class="rmempty">Enter your time to see your race predictions and training paces.</p>`; return; } if (num(E.s) >= 60 || !(V >= 15 && V <= 86)) { o.innerHTML = `<p class="rmempty">That time doesn't look right for that distance. Check it and try again.</p>`; return; }
      const u = E.unit === "km" ? 1000 : 1609.34, pc = (x) => mmss((u / vel(V * x)) * 60);
      o.innerHTML = `<table><thead><tr><th>Training pace</th><th>Per ${E.unit === "km" ? "km" : "mile"}</th></tr></thead><tbody>${[["Easy days", `${pc(0.74)} to ${pc(0.62)}`], ["Threshold (comfortably hard)", pc(0.88)], ["Intervals (3 to 5 minutes hard)", pc(0.98)], ["Short fast reps", pc(1.05)]].map(([a, c]) => `<tr><td>${a}</td><td class="on">${c}</td></tr>`).join("")}</tbody></table><table><thead><tr><th>Race prediction</th><th>Time</th><th>Pace</th></tr></thead><tbody>${DIST.map(([m, n]) => { const x = raceTime(+m, V); return `<tr${m === E.d ? ' class="sel"' : ""}><td>${n}</td><td class="on">${mmss(x * 60)}</td><td>${mmss((x * 60 * u) / m)}</td></tr>`; }).join("")}</tbody></table><p class="rmtip">Uses the Daniels and Gilbert running formula. Longer predictions only hold up if you've trained for that distance.</p><div class="lbrow"><button class="lbbtn" type="button" data-open="race">Build my race plan</button><button class="lblink" type="button" data-run>See the running programs</button></div>`;
      $("[data-run]", o).onclick = () => H.openProgram(t && d >= 10000 ? "threshold-run" : "run-strong"); });
  }
  if (etab === "test") {
    E.test ||= "walk"; const T = { walk: "1-mile walk", run: "1.5-mile run", coop: "12-minute run" };
    b.innerHTML = `<h3>How fit is your engine?</h3><p>${{ walk: "Walk 1 mile as fast as you can on flat ground. Check your heart rate right at the end. The best choice if you're new.", run: "Run 1.5 miles as fast as you can on a track or treadmill. Only if you already run.", coop: "Run as far as you can in 12 minutes. Only if you already run." }[E.test]}</p><div class="lbf lbg"><label>Test<select data-e="test" data-re="1">${opts(Object.entries(T), E.test)}</select></label>${E.test === "coop" ? inp("miles", "Miles covered") : inp("tm", "Minutes") + inp("ts", "Seconds", 'placeholder="0"')}${E.test === "walk" ? inp("hr", "Heart rate at the end") + inp("lb", "Weight (lb)") + inp("age", "Age") + `<label>Sex<select data-e="sex">${opts([["", "Pick"], ["m", "Male"], ["f", "Female"]], E.sex ?? (D.sex == null ? "" : D.sex ? "f" : "m"))}</select></label>` : ""}</div><div data-out></div>`;
    if (E.test === "walk" && E.sex == null && D.sex != null) E.sex = D.sex ? "f" : "m";
    live(() => { const o = $("[data-out]", b), t = num(E.tm) + num(E.ts) / 60; let v = 0, need = 0;
      if (E.test === "coop") { need = !num(E.miles); v = (num(E.miles) * 1609.34 - 504.9) / 44.73; } else if (E.test === "run") { need = !t; v = 3.5 + 483 / t; } else { need = !t || !num(E.hr) || !num(E.lb) || !num(E.age) || !E.sex; v = 132.853 - 0.0769 * num(E.lb) - 0.3877 * num(E.age) + (E.sex === "m" ? 6.315 : 0) - 3.2649 * t - 0.1565 * num(E.hr); }
      const hist = (D.vo || []).filter((x) => x.test === E.test);
      o.innerHTML = need ? `<p class="rmempty">Do the test, then fill this in.</p>` : !(v >= 10 && v <= 90) ? `<p class="rmempty">Those numbers don't add up. Check them and try again.</p>` : `<div class="rmbig"><div><span>Estimated VO2 max</span><b>${v.toFixed(1)}</b><span>How much oxygen your body can use. Higher means a bigger engine.</span></div><button type="button" class="cogo2" data-keep>Save it</button></div>`;
      o.innerHTML += (hist.length ? `<table><thead><tr><th>Your ${T[E.test]} tests</th><th>VO2 max</th></tr></thead><tbody>${hist.map((x) => `<tr><td>${day(x.at)}</td><td class="on">${x.v.toFixed(1)}</td></tr>`).join("")}</tbody></table>` : "") + `<p class="rmtip">This is an estimate. Compare yourself with yourself: same test, same route, every 6 to 8 weeks.</p>`;
      const k = $("[data-keep]", o); if (k) k.onclick = () => { D.vo = [{ test: E.test, v: +v.toFixed(1), at: Date.now() }, ...(D.vo || [])].slice(0, 30); save(); engine(); }; });
  }
  if (etab === "go") {
    b.innerHTML = `<h3>Press start and go</h3><p>Use any cardio you like: walk, run, bike, row or stairs.</p>${Object.entries(CARDIO).map(([k, [n, d, s]]) => `<section class="lbblock"><div><b>${n}</b><em>${Math.round(s.reduce((a, x) => a + x[1], 0) / 60)} min</em><span>${d}</span><button class="lbbtn" type="button" data-c="${k}" aria-label="Start ${n}">Start</button></div></section>`).join("")}`;
    $$("[data-c]", b).forEach((x) => (x.onclick = () => ready("engine", () => { const [n, , s] = CARDIO[x.dataset.c], z = zones(); play("engine", n, [{ name: "Get ready", sec: 10, rest: 1, cue: "Shoes tied. Water close." }, ...s.map(([name, sec, h, cue]) => ({ name, sec, rest: h < 2, sub: z ? `Zone ${h}: ${z[h - 1][0]} to ${z[h - 1][1]} beats` : `Effort: ${ZN[h - 1].toLowerCase()}`, cue }))], "cardio"); })));
  }
}

/* ------------------------------------------------------------------ Fix-It Mobility */
let R = null, mins = 5;
const SPOTS = { neck: [100, 62, 13], shoulders: [66, 88, 15], upperback: [100, 110, 17], lowback: [100, 152, 16], hips: [78, 186, 15], wrists: [38, 190, 12], hamstrings: [120, 234, 15], knees: [80, 272, 14], ankles: [119, 336, 14] };
function fix() {
  const r = root("fix");
  r.innerHTML = `<div class="pad"><h2 tabindex="-1">What feels stiff?</h2><p>Tap the spot. You get a short routine that walks you through every move.</p><div class="lbbody"><svg viewBox="0 0 200 372" aria-hidden="true"><g fill="#D9D1C2"><circle cx="100" cy="30" r="22"/><rect x="91" y="48" width="18" height="20"/><path d="M62 74h76q14 0 16 16l14 92q1 12-9 12t-11-10L134 112l-4 66q8 18 6 46l-6 62 2 62q0 10-11 10t-12-10l-5-62-4-54-4 54-5 62q-1 10-12 10t-11-10l2-62-6-62q-2-28 6-46l-4-66-14 72q-1 10-11 10t-9-12l14-92q2-16 16-16z"/></g>${Object.entries(SPOTS).map(([k, [x, y, z]]) => `<circle class="sp" data-m="${k}" cx="${x}" cy="${y}" r="${z}"/>`).join("")}</svg><div class="lbopts">${Object.entries(AREAS).map(([k, [n]]) => `<button type="button" data-m="${k}">${n}</button>`).join("")}</div></div><p class="rmtip">This is for everyday stiffness, not injuries.</p></div>`;
  $$("[data-m]", r).forEach((b) => { b.onclick = () => { R = b.dataset.m; flags(); }; b.onmouseenter = () => $(`.sp[data-m="${b.dataset.m}"]`, r).classList.add("on"); b.onmouseleave = () => $(`.sp[data-m="${b.dataset.m}"]`, r).classList.remove("on"); });
}
function flags() {
  const r = root("fix"), back = R === "lowback", n = AREAS[R][0];
  r.innerHTML = `<div class="pad lbq"><h2 tabindex="-1">Is any of this going on?</h2><ul><li>Sharp pain, swelling, or you can't put weight on it</li><li>It started with a fall, a hit or a pop</li><li>Numbness, tingling or weakness, or pain that shoots down an arm or leg</li><li>Fever, or pain that wakes you up at night</li>${R === "neck" ? "<li>A bad headache, dizziness or trouble seeing with it</li>" : ""}${back ? "<li>Trouble controlling your bladder or bowels, or numbness between your legs</li>" : ""}${R === "ankles" ? "<li>One calf is swollen, warm or red</li>" : ""}${["shoulders", "upperback", "neck"].includes(R) ? "<li>Chest pain, or trouble breathing with it</li>" : ""}</ul><div class="lbopts"><button type="button" data-n>No, it's just stiff</button><button type="button" data-y>Yes, at least one</button></div><div class="lbrow"><button class="lblink" type="button" data-b>Back</button></div></div>`;
  $("[data-b]", r).onclick = fix; $("[data-n]", r).onclick = routine;
  $("[data-y]", r).onclick = () => { r.innerHTML = `<div class="pad lbq"><div class="mcstop"><h2 tabindex="-1">Let a pro look at this first</h2><p>Stretching isn't the right move here. See a doctor or physical therapist soon.</p><p><b>${back ? "If you have trouble with your bladder or bowels, or numbness between your legs, go to the ER now." : ["shoulders", "upperback", "neck"].includes(R) ? "Chest pain, trouble breathing, or a sudden terrible headache? Call 911." : R === "ankles" ? "A swollen, warm or red calf needs care today. If you're also short of breath, call 911." : "If you can't move it or put weight on it, get seen today."}</b></p><button class="lbbtn" type="button">Go back</button></div></div>`; $("button", r).onclick = fix; $("h2", r).focus(); };
  r.scrollTop = 0; $("h2", r).focus({ preventScroll: true });
}
function moves() { const all = AREAS[R][1], out = []; let s = 0; for (let k = 0; k < 2; k++) for (const m of all) { const d = m[1] * (m[2] ? 2 : 1) + 5; if (s + d > mins * 60 + 25) continue; out.push(m); s += d; if (s > mins * 60 - 25) return out; } return out; }
function routine() {
  const r = root("fix"), l = moves();
  r.innerHTML = `<div class="pad"><h2 tabindex="-1">${AREAS[R][0]} routine</h2><div class="rmseg" role="group" aria-label="Length" style="max-width:420px;margin:12px 0">${[3, 5, 8].map((x) => `<button type="button" data-l="${x}" aria-pressed="${x === mins}">${x} min</button>`).join("")}</div><section class="lbblock">${l.map((m) => `<div><b>${m[0]}</b><em>${m[1]} sec${m[2] ? " each side" : ""}</em><span>${m[3]} <a href="${yt(m[0] + " exercise")}" target="_blank" rel="noopener" aria-label="Watch how to do ${m[0]}">Watch how</a></span></div>`).join("")}</section><div class="lbrow"><button class="lbgo" type="button" data-s>Start routine</button><button class="lbbtn" type="button" data-b>Pick another spot</button></div><p class="rmtip">Go to a mild stretch, never into pain. If it isn't better in 2 weeks, see a pro.</p></div>`;
  $$("[data-l]", r).forEach((b) => (b.onclick = () => { mins = +b.dataset.l; routine(); $(`[data-l="${mins}"]`, r).focus(); })); $("[data-b]", r).onclick = fix;
  $("[data-s]", r).onclick = () => ready("fix", () => play("fix", `${AREAS[R][0]} routine`, [{ name: "Get ready", sec: 8, rest: 1, cue: "Find some floor space." }, ...l.flatMap((m, i) => [...(m[2] ? ["Left side", "Right side"] : [""]).map((sd) => ({ name: m[0], sec: m[1], sub: sd, cue: m[3] })), ...(i < l.length - 1 ? [{ name: "Switch", sec: 5, rest: 1, cue: `Up next: ${l[i + 1][0]}.` }] : [])])], "mobility"));
  r.scrollTop = 0; $("h2", r).focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ Reset Room */
let rtab = "breathe", B = null, T = null, X = null, wake = "06:30";
const BREATH = { calm: ["Slow and Steady", "In for 4, out for 6. Good any time.", [["Breathe in", 4, 1], ["Breathe out", 6, 0.45]]], sigh: ["The Sigh", "Two breaths in, one long breath out. Best when you're wound up.", [["Breathe in", 3, 0.85], ["Sip in more", 1.5, 1], ["Long breath out", 6.5, 0.45]]], box: ["Box Breathing", "4 in, 4 hold, 4 out, 4 hold. Steady before a big moment.", [["Breathe in", 4, 1], ["Hold", 4, 1], ["Breathe out", 4, 0.45], ["Hold", 4, 0.45]]] };
function reset() {
  if (["sleep", "breathe", "focus", "react"].includes(want)) { rtab = want; want = ""; }
  const r = root("reset"); quiet();
  r.innerHTML = `<div class="pad">${tabs([["breathe", "Breathe"], ["focus", "Focus"], ["react", "Reactions"], ["sleep", "Sleep"]], rtab)}<div data-body></div></div>`;
  $$("[data-tab]", r).forEach((b) => (b.onclick = () => { rtab = b.dataset.tab; reset(); $(`[data-tab="${rtab}"]`, r).focus(); }));
  const b = $("[data-body]", r);
  if (rtab === "breathe") {
    b.innerHTML = `<h3>Settle down in a few minutes</h3><p>Sit or lie down. Follow the circle.</p><div class="lbf lbg"><label>How long?<select data-len>${opts([[2, "2 minutes"], [5, "5 minutes"], [10, "10 minutes"]], 5)}</select></label></div>${Object.entries(BREATH).map(([k, [n, d]]) => `<section class="lbblock"><div><b>${n}</b><em></em><span>${d}</span><button class="lbbtn" type="button" data-br="${k}" aria-label="Start ${n}">Start</button></div></section>`).join("")}<p class="rmtip">Never do this while driving or in water. If you get dizzy, stop and breathe normally. Skip the holds if you're pregnant or have a heart or lung condition.</p>`;
    $$("[data-br]", b).forEach((x) => (x.onclick = () => breathe(x.dataset.br, +$("[data-len]", b).value, "calm")));
  }
  if (rtab === "focus") {
    b.innerHTML = `<h3>One thing at a time</h3><p>Pick a length, put your phone face down, and work on one thing until it beeps.</p><div class="lbrow">${[15, 25, 50].map((m) => `<button class="lbbtn" type="button" data-f="${m}">${m} minutes</button>`).join("")}</div><p class="rmtip">Take a 5-minute break after. Stand up and walk.</p>`;
    $$("[data-f]", b).forEach((x) => (x.onclick = () => play("reset", "Focus block", [{ name: "Focus", sec: x.dataset.f * 60, cue: "One thing. Everything else can wait." }, { name: "Break", sec: 300, rest: 1, cue: "Stand up, walk, look far away." }], "focus")));
  }
  if (rtab === "react") {
    b.innerHTML = `<h3>How quick are you today?</h3><p>Tap the box the moment it turns green. Five tries.</p><button class="lbreact" type="button">Tap to start</button><p role="status" data-say></p><p class="rmtip">${D.react ? `Your best average: ${D.react} ms. ` : ""}Screens add a little delay, so only compare with yourself on the same device. Slower than normal? You may need sleep.</p>`;
    react($(".lbreact", b), $("[data-say]", b));
  }
  if (rtab === "sleep") {
    b.innerHTML = `<h3>Plan tonight</h3><div class="lbf lbg"><label>I need to be up at<input type="time" data-w value="${wake}"></label></div><div data-out></div><div class="lbdark" style="margin-top:16px"><b style="font-size:19px">5-minute wind-down</b><p>Lights low, phone down after you press start. Slow breathing with a long breath out.</p><button class="lbgo" type="button" data-wd>Start wind-down</button></div><p class="rmtip">Loud snoring, gasping at night, or tired no matter how long you sleep? Ask your doctor about it.</p>`;
    const o = $("[data-out]", b), show = () => { const [h, m] = wake.split(":").map(Number); if (isNaN(h)) { o.innerHTML = ""; return; } const at = (off) => { const x = (((h * 60 + m - off) % 1440) + 1440) % 1440, hh = Math.floor(x / 60); return `${hh % 12 || 12}:${String(x % 60).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`; }; o.innerHTML = `<table><tbody><tr class="sel"><td><b>In bed for 8 hours of sleep</b></td><td class="on">${at(495)}</td></tr><tr><td>Latest, for 7 hours</td><td class="on">${at(435)}</td></tr><tr><td>Screens down, lights low</td><td class="on">${at(555)}</td></tr><tr><td>Last caffeine</td><td class="on">${at(975)}</td></tr></tbody></table><p class="rmtip">Gives you 15 minutes to fall asleep.</p>`; };
    $("[data-w]", b).oninput = (e) => { wake = e.target.value; show(); }; show();
    $("[data-wd]", b).onclick = () => breathe("calm", 5, "sleep");
  }
}
function quiet() { if (B) { clearTimeout(B.t); B = null; awake(false); } clearTimeout(T); T = null; }
function breathe(k, min, kind) {
  stop(); quiet(); const [name, , ph] = BREATH[k], r = root("reset"), end = Date.now() + min * 60000; B = { i: 0 }; awake(true); beep(1, 1); let at = Date.now();
  r.innerHTML = `<div class="lbplay"><div class="top"><button type="button" data-x>End</button><span>${kind === "sleep" ? "Wind-down" : name}</span><span data-left></span></div><div class="lborb"><i></i><b></b></div><p>In through your nose. Let your shoulders drop.</p></div>`;
  $("[data-x]", r).onclick = () => { quiet(); reset(); }; r.scrollTop = 0; $("[data-x]", r).focus();
  const orb = $(".lborb i", r), lab = $(".lborb b", r);
  const next = () => {
    if (!B) return; const now = Date.now();
    if (now >= end && B.i % ph.length === 0) { quiet(); log(kind, kind === "sleep" ? "Wind-down" : name, min); beep(784, 400); r.innerHTML = `<div class="pad"><div class="lbdark"><h2 tabindex="-1">${kind === "sleep" ? "Good night." : "There you go."}</h2><p>${kind === "sleep" ? "Lights out. See you tomorrow." : "Notice how your shoulders and jaw feel now."}</p><div class="lbrow"><button class="lbgo" type="button" data-open="lab">See my week</button><button class="lbbtn" type="button" data-b>Back to the Reset Room</button></div></div>${upsell(kind)}</div>`; $("[data-b]", r).onclick = reset; $("h2", r).focus(); return; }
    const [t, s, z] = ph[B.i++ % ph.length]; lab.textContent = t; $("[data-left]", r).textContent = mmss(Math.max(0, end - now) / 1000);
    orb.style.transitionDuration = s + "s"; void orb.offsetWidth; orb.style.transform = `scale(${z})`; if (kind !== "sleep") beep(t.startsWith("Hold") ? 330 : z > 0.5 ? 392 : 294, 180);
    at = Math.max(at + s * 1000, now + 200); B.t = setTimeout(next, at - now);
  };
  next();
}
function react(b, say) {
  let st = "idle", t0 = 0, got = [];
  const wait = () => { st = "wait"; b.className = "lbreact"; b.textContent = "Wait for green..."; T = setTimeout(() => { st = "go"; b.className = "lbreact go"; b.textContent = "TAP!"; requestAnimationFrame(() => (t0 = performance.now())); }, 1500 + Math.random() * 2500); };
  const hit = (e) => {
    if (e.type === "keydown" && ![" ", "Enter"].includes(e.key)) return; if (e.repeat) return; e.preventDefault(); b.focus();
    if (st === "wait") { clearTimeout(T); st = "early"; b.className = "lbreact early"; b.textContent = "Too soon. Tap to try that one again."; }
    else if (st === "go") { const ms = Math.round((e.timeStamp || performance.now()) - t0); if (ms < 80) { st = "early"; b.className = "lbreact early"; b.textContent = "That was a guess. Tap to try that one again."; return; } got.push(ms); b.className = "lbreact"; if (got.length < 5) { st = "next"; b.textContent = `${ms} ms. Tap for try ${got.length + 1} of 5.`; } else { st = "done"; const avg = Math.round(got.reduce((a, x) => a + x, 0) / 5), best = !D.react || avg < D.react; if (best) { D.react = avg; save(); } b.textContent = `${avg} ms average. Tap to go again.`; say.textContent = `Your tries: ${got.join(", ")}. ${best ? "That's your best yet on this device." : `Your best is ${D.react} ms.`}`; } }
    else { if (st === "done") { got = []; say.textContent = ""; } wait(); }
  };
  b.onpointerdown = hit; b.onkeydown = hit;
}

/* ------------------------------------------------------------------ wiring */
let race, kitchen, gyms, library, combine, locker;
const APPS = { lab: hub, score, build: builder, engine, fix, reset, race: () => race.open(), kitchen: () => kitchen.open(), gyms: () => gyms.open(), moves: () => library.open(), combine: () => combine.open(), locker: () => locker.open() };
export function init(h) {
  H = h; const ctx = { H, data: () => D, save, esc, mmss, opts, tabs, ready, play, log, day, beep, awake }; race = raceLab(ctx); kitchen = kitchenApp(ctx); gyms = gymApp(ctx); library = moveApp(ctx); combine = combineApp(ctx); locker = lockerApp(ctx);
  return {
    open(id) { if (P?.id === id) return P.on ? draw() : draw(); APPS[id](); },
    close(id) { if (P?.id === id) hold(); if (id === "race") race.stop(); if (id === "gyms") gyms.stop(); if (id === "combine") combine.stop(); if (id === "reset") { if (B) { quiet(); reset(); } clearTimeout(T); } },
    // Opens an app at the right spot. Used by Clip and XZ-1.
    go(id, opt) {
      if (P?.id === id) return draw();
      if (id === "fix" && AREAS[opt]) { R = opt; return flags(); }
      if (id === "build" && opt && Object.keys(opt).length) { F = { goal: "strength", time: 30, gear: D.gear == null ? "d" : ["g", "d", "b"][D.gear], level: 1, focus: "full", phase: "", avoid: "", ...opt }; W = build(); builder(); $(".rmout", root(id)).scrollIntoView({ block: "start" }); return; }
      if (id === "race") return race.go(opt); if (id === "kitchen") return kitchen.go(opt); if (id === "gyms") return gyms.go(opt); if (id === "moves") return library.go(opt); if (id === "combine") return combine.go(); if (id === "locker") return locker.go(opt);
      want = typeof opt === "string" ? opt : ""; APPS[id]();
    },
    test: { MOVES, AREAS, build: (f) => { F = f; return { w: build(), min: 0 }; }, total, vdot, raceTime, race: () => race.test, moves: () => library.test, combine: () => combine.test, won: () => locker.won(), grade: (a) => { A = a; return grade(); }, program, state: () => ({ P, D }) },
  };
}
