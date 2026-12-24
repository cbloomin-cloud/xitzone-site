/* Race Lab: builds a 5K, half or full marathon plan, adapts it, and rehearses race day.
   The training math lives in raceplan.js. Plans stay on this device. Nothing here is sent anywhere. */
import { MI, NEWV, RACES, gen, needed, minWeeks, maxWeeks, vdot, vel, speed, segMin, adj, goalCheck, splits, raceAdj, HARD } from "./raceplan.js?v=1";
let X, tab = "week", sel = null, open = null, anim = 0, up = "", I = {}, msg = "";
const D = () => X.data(), $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], root = () => document.getElementById("lb-race"), num = (v) => parseFloat(String(v ?? "").replace(",", ".")) || 0;
const ORDER = ["5000", "21097.5", "42195"];
const DAYN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], LONGD = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, at = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); }, plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; }, dow = (d) => (d.getDay() + 6) % 7, mon = (d) => plus(d, -dow(d)), gap = (a, b) => Math.round((b - a) / 864e5), nice = (d, o = { month: "short", day: "numeric" }) => d.toLocaleDateString("en-US", o);
const km = () => D().race?.unit === "km" || (!D().race && I.unit === "km"), U = () => (km() ? "km" : "mi"), ul = () => (km() ? 1000 : MI);
const dist = (mi) => { const x = km() ? mi * 1.60934 : mi, r = Math.round(x * 2) / 2; return `${r} ${km() ? "km" : r === 1 ? "mile" : "miles"}`; }, big = (mi) => Math.round(km() ? mi * 1.60934 : mi);
const clock = (min) => X.mmss(min * 60), pace = (v) => clock(ul() / v), hm = (min) => (min >= 60 ? `${Math.floor(min / 60)} hr${Math.round(min % 60) ? ` ${Math.round(min % 60)} min` : ""}` : `${Math.round(min)} min`), secs = (s) => (s % 60 && s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s >= 60 ? `${s / 60} min` : `${s} sec`);
const ZN = { W: "walk", E: "easy", J: "easy jog", T: "comfortably hard", I: "hard", R: "fast and relaxed", P: "race pace", H: "uphill, strong", S: "fast and smooth", TT: "best even effort" };
const FEEL = { W: "Brisk walk", E: "Full sentences", J: "Very easy, catch your breath", T: "A few words at a time", I: "One or two words", R: "Quick, not straining", P: "Controlled", H: "Strong, not sprinting", S: "Fast and loose", TT: "Hard but even" };
const PHASE = { start: ["Start", "#6B7F8F", "Run a little, walk a little. Your legs and lungs are learning."], base: ["Base", "#2F7044", "Easy miles and hills. Boring on purpose. This is what holds up the rest."], build: ["Build", "#A8790A", "Harder workouts and longer long runs. This is where you get faster."], peak: ["Peak", "#B8432A", "Race-pace work. Your biggest weeks. Sleep like it's your job."], taper: ["Taper", "#3E5670", "Less running so you show up fresh. Feeling restless is normal."], race: ["Race week", "#141414", "Nothing you do this week makes you fitter. Rest, eat, sleep, race."] };
/* strength, the way Cayd programs it: slow lowering, then pauses, then speed */
const LIFT = { start: ["Bodyweight basics", "2 rounds"], base: ["Lower for 5 seconds", "3 sets of 5, light"], build: ["Pause 5 seconds at the bottom", "3 sets of 5, light"], peak: ["Move up fast, lower under control", "3 sets of 5, light"], taper: ["Easy tune-up", "2 sets of 5, light"] };
const MOVES = { A: ["Goblet Squat", "Trap Bar Deadlift (or dumbbells)", "Marching Bridge", "Pallof Press"], B: ["Weighted Step Up", "Single-Leg Romanian Deadlift", "Calf Raise", "Dead Bug"] };
const R = () => D().race, info = () => RACES[R().in.dist], ctx = () => ({ V: R().V || NEWV, rp: +R().in.dist / R().train });
const paceTxt = (z) => { if (!R()?.V || z === "W" || z === "H" || z === "S") return FEEL[z]; const V = R().V; return z === "E" ? `${pace(vel(V * 0.74))} to ${pace(vel(V * 0.62))} /${U()}` : z === "J" ? FEEL.J : z === "TT" ? FEEL.TT : `${pace(speed(z, ctx()))} /${U()}`; };
const curWeek = () => Math.floor(gap(at(R().start), today()) / 7), dateOf = (w, d) => plus(at(R().start), w * 7 + d), key = (w, d) => `${w}-${d}`, runs = (w) => w.days.map((d, i) => [d, i]).filter(([d]) => d.k !== "rest");

/* ------------------------------------------------------------------ setup */
function form(err = "") {
  const r = root(), o = X.opts, d = I.dist || (I.dist = "5000"), f = (k, t, x = "", m = "decimal") => `<label>${t}<input data-i="${k}" inputmode="${m}" autocomplete="off" maxlength="6" value="${X.esc(I[k] ?? "")}" ${x}></label>`, u = I.unit === "km" ? "km" : "miles";
  I.date ||= iso(plus(mon(today()), ({ 5000: 10, 21097.5: 15, 42195: 21 })[d] * 7 + 5)); I.fit ||= "race"; I.d ||= "5000"; I.exp ||= "some"; I.days ||= "4"; I.ld ||= "6"; I.body ||= "good"; I.str ??= "2"; I.unit ||= "mi";
  r.innerHTML = `<div class="pad"><div class="lbdark rchero"><canvas width="320" height="70" aria-hidden="true"></canvas><h2 tabindex="-1">Pick a finish line.</h2><p>Tell me about your running. I'll build every workout from today to race day, then help you run a smart race.</p></div>
  <form class="lbf" novalidate><h3>Which race?</h3><div class="rcpick" role="radiogroup" aria-label="Race distance">${ORDER.map((k) => `<label><input type="radio" name="dist" value="${k}"${k === d ? " checked" : ""}><b>${{ 5000: "5K", 21097.5: "Half", 42195: "Marathon" }[k]}</b><span>${{ 5000: "3.1 miles", 21097.5: "13.1 miles", 42195: "26.2 miles" }[k]}</span></label>`).join("")}</div>
  <div class="lbg"><label>Race day<input type="date" data-i="date" min="${iso(plus(today(), 14))}" max="${iso(plus(today(), 400))}" value="${I.date}"></label><label>Race name (optional)<input data-i="name" maxlength="40" autocomplete="off" value="${X.esc(I.name || "")}" placeholder="Like Garden of the Gods"></label><label>Show distances in<select data-i="unit" data-re="1">${o([["mi", "Miles"], ["km", "Kilometers"]], I.unit)}</select></label></div>
  <h3>Your running now</h3><div class="lbg"><label>Which is most like you?<select data-i="exp" data-re="1">${o([["new", "I don't really run yet"], ["some", "I run most weeks"]], I.exp)}</select></label>${I.exp === "new" ? "" : f("now", `Usual ${u} a week`) + f("long", `Longest run in the last month (${u})`)}</div>
  ${I.exp === "new" ? "" : `<div class="lbg"><label>How should I set your paces?<select data-i="fit" data-re="1">${o([["race", "I have a recent race time"], ["easy", "I know my easy pace"], ["feel", "Go by feel, no paces"]], I.fit)}</select></label>${I.fit === "race" ? `<label>Distance<select data-i="d">${o([["1609.34", "1 mile"], ["5000", "5K"], ["10000", "10K"], ["21097.5", "Half marathon"], ["42195", "Marathon"]], I.d)}</select></label>${f("h", "Hours", 'placeholder="0"', "numeric")}${f("m", "Minutes", "", "numeric")}${f("s", "Seconds", 'placeholder="0"', "numeric")}` : I.fit === "easy" ? f("em", `Minutes per ${I.unit === "km" ? "km" : "mile"}`, "", "numeric") + f("es", "Seconds", 'placeholder="0"', "numeric") : ""}</div>
  ${I.fit === "feel" ? "" : `<h3>Got a goal time?</h3><p>Optional. I'll tell you honestly if it's realistic.</p><div class="lbg">${f("gh", "Hours", 'placeholder="0"', "numeric")}${f("gm", "Minutes", "", "numeric")}${f("gs", "Seconds", 'placeholder="0"', "numeric")}</div>`}`}
  <h3>Your week</h3><div class="lbg">${I.exp === "new" ? "" : `<label>Days you can run<select data-i="days">${o([["3", "3 days"], ["4", "4 days"], ["5", "5 days"], ["6", "6 days"]], I.days)}</select></label>`}<label>Long run day<select data-i="ld">${o(LONGD.map((x, i) => [i, x]), I.ld)}</select></label><label>Short strength sessions<select data-i="str">${o([["2", "2 a week"], ["1", "1 a week"], ["0", "None"]], I.str)}</select></label><label>How does your body feel?<select data-i="body">${o([["good", "Good"], ["niggle", "A small ache I'm watching"], ["back", "Coming back from time off"], ["pain", "It hurts when I run"]], I.body)}</select></label></div>
  <p class="lberr" role="alert">${err}</p><div class="lbrow"><button class="lbgo" type="submit">Build my plan</button>${R() ? `<button class="lbbtn" type="button" data-keep>Keep my current plan</button>` : ""}</div><p class="rmtip">Your plan stays on this device. This is fitness education, not medical care.</p></form></div>`;
  scene($("canvas", r));
  const g = $("form", r); $$("[data-i]", g).forEach((e) => (e.oninput = e.onchange = (ev) => { I[e.dataset.i] = e.value; if (e.dataset.re && ev.type === "change") { const y = r.scrollTop, k = e.dataset.i; form(); r.scrollTop = y; $(`[data-i="${k}"]`, r).focus(); } }));
  $$("[name=dist]", g).forEach((e) => (e.onchange = () => { I.dist = e.value; I.date = ""; const y = r.scrollTop; form(); r.scrollTop = y; $(`[value="${e.value}"]`, r).focus(); }));
  const k = $("[data-keep]", g); if (k) k.onclick = () => view();
  g.onsubmit = (e) => { e.preventDefault(); const x = check(); if (typeof x === "string") { $(".lberr", g).textContent = x; $(".lberr", g).scrollIntoView({ block: "center" }); return; } X.ready("race", () => decide(x)); };
}
function check() {
  const u = I.unit === "km" ? 1 / 1.60934 : 1, zero = I.exp === "new" || (num(I.now) < 5 && num(I.long) < 2), d = I.dist, t = (h, m, s) => num(h) * 60 + num(m) + num(s) / 60;
  if (!/^\d{4}-\d\d-\d\d$/.test(I.date) || isNaN(at(I.date))) return "Pick your race day.";
  const away = gap(today(), at(I.date)); if (away < 14) return "That race is less than 2 weeks away. It's too late to train for it safely, so keep your runs easy and pick a later one to build for."; if (away > 400) return "Pick a race in the next year or so.";
  if (I.exp !== "new" && (I.now === undefined || I.now === "" || I.long === undefined || I.long === "")) return "Fill in your weekly distance and your longest recent run.";
  const now = num(I.now) * u, long = num(I.long) * u; if (!zero && (now > 100 || long > 32)) return "Those distances look too high. Check them and try again."; if (!zero && long > now) return "Your longest run can't be more than your usual week. Check those two numbers.";
  if (I.body === "pain") return "Pain when you run is a reason to stop, not start a plan. See a doctor or physical therapist first. The plan will be here when you're ready.";
  let V = 0; if (!zero && I.fit === "race") { const m = t(I.h, I.m, I.s); if (!m) return "Enter your recent race time, or choose to go by feel."; if (num(I.s) >= 60) return "Seconds should be under 60."; V = vdot(+I.d, m); if (!(V >= 15 && V <= 86)) return "That time doesn't look right for that distance. Check it and try again."; }
  if (!zero && I.fit === "easy") { const m = num(I.em) + num(I.es) / 60; if (!(m >= 3 && m <= 25)) return "Enter your easy pace in minutes and seconds."; const v = (I.unit === "km" ? 1000 : MI) / m; V = (-4.6 + 0.182258 * v + 0.000104 * v * v) / 0.68; V = Math.max(15, Math.min(80, V)); }
  const goal = zero || I.fit === "feel" ? 0 : t(I.gh, I.gm, I.gs); if (goal && (goal < +d / 385 || goal > +d / 45)) return "That goal time doesn't look right for this race. Check the hours and minutes.";
  return { dist: d, date: I.date, name: (I.name || "").trim(), zero, now, long, V, goal, days: zero ? 3 : +I.days, ld: +I.ld, str: +I.str, niggle: I.body === "niggle" || I.body === "back", unit: I.unit };
}
/* Work out the calendar, then be honest about whether it's enough time */
function decide(x) {
  const rm = mon(at(x.date)), first = dow(today()) === 0 ? today() : plus(mon(today()), 7), avail = gap(first, rm) / 7 + 1, o = { ...x, dow: dow(at(x.date)), soft: !x.V }, W = Math.min(Math.round(avail), maxWeeks(o)), min = minWeeks(o);
  const g = W >= min ? gen({ ...o, W }) : null, need = needed(o);
  if (!g || g.level === "no") return tooSoon(x, need, first);
  build(x, o, W, plus(rm, -7 * (W - 1)), g);
}
function tooSoon(x, need, first) {
  const r = root(), c = RACES[x.dist], when = need ? plus(plus(first, (need - 1) * 7), x.ld) : null, others = ORDER.filter((k) => +k < +x.dist).reverse().filter((k) => { const o = { ...x, dist: k, dow: dow(at(x.date)), soft: !x.V }, W = Math.min(gap(first, mon(at(x.date))) / 7 + 1, maxWeeks(o)); return W >= minWeeks(o) && gen({ ...o, W }).level !== "no"; });
  r.innerHTML = `<div class="pad"><div class="mcstop"><h2 tabindex="-1">Not this one. Not yet.</h2><p>From where you are today, there isn't enough time to build up to ${x.dist === "5000" ? "a 5K" : `a ${c.n.toLowerCase()}`} by ${nice(at(x.date), { month: "long", day: "numeric" })} without a big injury risk. I'd rather tell you now than at mile ${x.dist === "42195" ? 18 : x.dist === "5000" ? 2 : 9}.</p>${need ? `<p><b>You'd need about ${need} weeks.</b> Look for a race on or after ${nice(when, { month: "long", day: "numeric", year: "numeric" })}.</p>` : `<p>Build up your weekly running first, then come back.</p>`}<div class="lbrow">${need ? `<button class="lbgo" type="button" data-later>Plan for ${nice(when)}</button>` : ""}${others.map((k) => `<button class="lbbtn" type="button" data-o="${k}">Train for a ${RACES[k].n === "5K" ? "5K" : "half"} on that date</button>`).join("")}<button class="lblink" type="button" data-b>Change my answers</button></div></div></div>`;
  $("[data-b]", r).onclick = () => form(); const l = $("[data-later]", r); if (l) l.onclick = () => { I.date = iso(when); decide({ ...x, date: I.date }); }; $$("[data-o]", r).forEach((b) => (b.onclick = () => { I.dist = b.dataset.o; I.gh = I.gm = I.gs = ""; decide({ ...x, dist: b.dataset.o, goal: 0 }); }));
  r.scrollTop = 0; $("h2", r).focus();
}
function build(x, o, W, start, g) {
  const gc = x.V ? goalCheck(x.dist, x.V, W, g.peak, x.goal) : null, train = gc ? gc.train : raceTimeNew(x);
  const g2 = gen({ ...o, W, rp: +x.dist / train });
  D().race = { in: x, unit: x.unit, start: iso(start), weeks: slim(g2.weeks), V: x.V, train, level: g2.level, peak: g.peak, done: {}, feel: {}, at: Date.now() }; X.save(); tab = "week"; sel = null; open = null; msg = ""; view(true);
}
const raceTimeNew = (x) => +x.dist / speed("E", { V: NEWV }) * (x.dist === "42195" ? 1.05 : 1);
const slim = (ws) => ws.map((w) => ({ phase: w.phase, down: !!w.down, mi: +w.mi.toFixed(2), long: +w.long.toFixed(2), days: w.days.map((d) => ({ ...d, mi: +d.mi.toFixed(2), min: +d.min.toFixed(1) })) }));
const retotal = (w) => { w.mi = w.days.reduce((a, d) => a + d.mi, 0); w.long = Math.max(0, ...w.days.filter((d) => d.k !== "race").map((d) => d.mi)); };

/* ------------------------------------------------------------------ the plan */
function view(focus) {
  const q = R(), r = root(); if (!q) return form();
  cancelAnimationFrame(anim); const w = curWeek(), left = gap(today(), at(q.in.date)), c = info();
  if (sel == null) sel = Math.max(0, Math.min(q.weeks.length - 1, w));
  const gc = q.V ? goalCheck(q.in.dist, q.V, Math.max(1, q.weeks.length - Math.max(0, w)), q.peak, q.in.goal) : null, all = q.weeks.flatMap((x, i) => runs(x).map(([, j]) => key(i, j))), dn = all.filter((k) => q.done[k]).length;
  r.innerHTML = `<div class="pad"><div class="lbdark rctop"><div><h2 tabindex="-1">${X.esc(q.in.name || c.n)}</h2><p>${nice(at(q.in.date), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p></div><div class="rcdays"><b>${Math.max(0, left)}</b><span>${left === 1 ? "day" : "days"} to go</span></div><div class="rcstat">${gc ? `<div><b>${clock(gc.now)}</b><span>Your fitness today</span></div><div><b>${clock(q.train)}</b><span>${q.in.goal && Math.abs(q.train - q.in.goal) < 0.02 ? "Your goal" : "Training target"}</span></div>` : ""}<div><b>${dn} of ${all.length}</b><span>Runs done</span></div><div><b>${big(Math.max(...q.weeks.slice(0, -1).map((x) => x.mi)))}</b><span>Biggest week (${km() ? "km" : "miles"})</span></div></div></div>
  ${note(q, gc)}${msg ? `<p class="mcnote" role="status">${msg}</p>` : ""}${X.tabs([["week", "My plan"], ["race", "Race day"], ["pace", "Paces"], ["fix", "Life happened"]], tab)}<div data-body></div></div>`;
  $$("[data-tab]", r).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; msg = ""; view(); $(`[data-tab="${tab}"]`, r).focus(); }));
  ({ week, race: raceDay, pace: paces, fix })[tab]($("[data-body]", r));
  if (focus) { r.scrollTop = 0; $("h2", r).focus(); }
}
function note(q, gc) {
  const t = []; if (q.level === "close") t.push(q.in.zero && q.in.dist === "5000" ? "This is a short runway. Plan to run-walk the race, and be proud of it." : "This is tight. You can get to the finish, but plan on a relaxed race with some walk breaks, not a fast one.");
  if (gc && q.in.goal) { const g = clock(q.in.goal); t.push({ easy: `You're already fit enough to run ${g}. Think about a faster goal.`, fair: `${g} is a fair goal. It will take steady work, and this plan is built around it.`, stretch: `${g} is a big stretch in this amount of time. Your workouts are set for ${clock(q.train)}. If training goes well, update your fitness and I'll move it.`, far: `${g} is too far from today's fitness for this race. I set your workouts for ${clock(q.train)} so you don't get hurt chasing it. Keep ${g} for a later one.` }[gc.k]); }
  return t.length ? `<p class="mcnote">${t.join(" ")}</p>` : "";
}
function mountain() {
  const q = R(), n = q.weeks.length, mx = Math.max(...q.weeks.map((w, i) => (i === n - 1 ? 0 : w.mi)), 1), cw = curWeek(), bw = 100 / n;
  return `<div class="rcmt" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${q.weeks.map((w, i) => { const last = i === n - 1, m = last ? w.mi - +q.in.dist / MI : w.mi, all = runs(w), ok = all.filter(([, d]) => q.done[key(i, d)]).length; return `<button type="button" data-w="${i}" aria-pressed="${i === sel}" aria-label="Week ${i + 1}, ${PHASE[w.phase][0]}, ${dist(m)}${last ? " plus the race" : ""}"><i class="${i < cw ? "past" : ""}" style="height:${last ? 100 : Math.max(8, (m / mx) * 100)}%;background:${last ? "#141414" : PHASE[w.phase][1]}">${last ? "🏁" : ""}</i><em>${i === cw ? "Now" : i + 1}</em></button>`; }).join("")}</div><div class="rckey">${[...new Set(q.weeks.map((w) => w.phase))].map((p) => `<span><i style="background:${PHASE[p][1]}"></i>${PHASE[p][0]}</span>`).join("")}</div>`;
}
function segTxt(s) { const f = (z, x) => `${x} ${ZN[z]}`; return s.x ? `${s.x} × ${secs(s.a.sec)} ${ZN[s.a.z]}, ${secs(s.b.sec)} ${ZN[s.b.z]} between` : s.min ? f(s.z, `${s.min} min`) : s.z === "TT" ? (s.mi > 2.5 ? "5K, your best even effort" : "3K, your best even effort") : f(s.z, dist(s.mi)); }
function week(b) {
  const q = R(), w = q.weeks[sel], cw = curWeek(), td = gap(at(q.start), today()) - sel * 7, last = sel === q.weeks.length - 1, over = gap(at(q.in.date), today()) > 0, late = cw < 0;
  b.innerHTML = `${over ? `<div class="lbdark"><h2>You did it.</h2><p>Take a week off hard running. Walk, sleep, eat, brag a little. Then pick the next one.</p><div class="lbrow"><button class="lbgo" type="button" data-new>Pick my next race</button></div></div>` : late ? `<p class="mcnote"><b>Your plan starts ${nice(at(q.start), { weekday: "long", month: "long", day: "numeric" })}.</b> ${q.in.zero ? "Until then, walk 20 to 30 minutes a few days a week." : "Until then, keep doing the running you do now."}</p>` : ""}
  <h3>Your climb to race day</h3><p>Tap a week to open it. The dips are easy weeks. They're there on purpose.</p>${mountain()}
  <div class="rcwk"><h3>Week ${sel + 1}: ${PHASE[w.phase][0]}${w.down ? ", easy week" : ""}</h3><p>${nice(dateOf(sel, 0))} to ${nice(dateOf(sel, 6))}. <b>About ${dist(last ? w.mi - +q.in.dist / MI : w.mi)}${last ? " plus the race" : ""}.</b> ${w.down ? "Back off so your body can catch up. You come out of this week stronger." : PHASE[w.phase][2]}</p></div>
  ${w.days.map((d, i) => { const k = key(sel, i), on = open === k || (open == null && i === td && d.k !== "rest"), dn = q.done[k]; if (d.k === "rest" && !d.s) return `<div class="rcday rest${i === td ? " now" : ""}"><b>${DAYN[i]}</b><span>${d.t}</span></div>`;
    return `<section class="rcday ${d.k}${i === td ? " now" : ""}${dn ? " did" : ""}"><button type="button" data-d="${k}" aria-expanded="${on}"><b>${DAYN[i]}</b><span><strong>${d.t}</strong>${d.k === "race" ? X.esc(info().n) : `${dist(d.mi)}, about ${hm(d.min)}`}${d.s ? " + strength" : ""}</span><em>${dn ? "Done" : i === td ? "Today" : ""}</em></button>${on ? detail(d, sel, i) : ""}</section>`; }).join("")}
  <div class="lbrow"><button class="lbbtn" type="button" data-ics>Add it all to my calendar</button><button class="lbbtn" type="button" data-print>Print or save my plan</button><button class="lblink" type="button" data-new>Start a new plan</button></div>
  <h3>Want a coach in your corner?</h3><p>This plan adjusts when you tell it to. A coach notices before you do. Cayd can write your running and lifting together and check your form.</p><div class="lbrow"><button class="lbbtn" type="button" data-open="coach">See coaching</button><button class="lbbtn" type="button" data-prog>${q.in.dist === "5000" ? "Run Strong program" : "Threshold Run program"}</button></div>`;
  $$("[data-w]", b).forEach((x) => (x.onclick = () => { sel = +x.dataset.w; open = ""; const y = root().scrollTop; view(); root().scrollTop = y; $(`[data-w="${sel}"]`, root()).focus(); }));
  $$("[data-d]", b).forEach((x) => (x.onclick = () => { open = x.getAttribute("aria-expanded") === "true" ? "" : x.dataset.d; re(); $(`[data-d="${x.dataset.d}"]`, root()).focus(); }));
  $$("[data-new]", b).forEach((x) => (x.onclick = () => { I = { ...I, date: "" }; form(); root().scrollTop = 0; }));
  $("[data-ics]", b).onclick = ics; $("[data-print]", b).onclick = print; $("[data-prog]", b).onclick = () => X.H.openProgram(q.in.dist === "5000" ? "run-strong" : "threshold-run");
  const go = $("[data-start]", b); if (go) go.onclick = () => { const [a, c] = go.dataset.start.split("-").map(Number); X.ready("race", () => start(a, c)); };
  $$("[data-feel]", b).forEach((x) => (x.onclick = () => mark(x.dataset.k, x.dataset.feel))); $$("[data-undo]", b).forEach((x) => (x.onclick = () => { delete q.done[x.dataset.undo]; X.save(); re(); }));
  const rp = $("[data-tab2]", b); if (rp) rp.onclick = () => { tab = "race"; view(true); };
  const mv = $("[data-mv]", b); if (mv) mv.onchange = () => { const [a, c] = mv.dataset.mv.split("-").map(Number), t = +mv.value, ds = q.weeks[a].days; [ds[c], ds[t]] = [ds[t], ds[c]]; const h = (d) => d && ["q", "long"].includes(d.k); msg = ds.some((d, i) => h(d) && h(ds[i + 1])) ? "Moved. That puts two hard days back to back, so make the second one easy or move it again." : `Moved to ${LONGD[t]}.`; open = key(a, t); X.save(); view(); };
}
const re = () => { const y = root().scrollTop; view(); root().scrollTop = y; };
function detail(d, w, i) {
  const q = R(), k = key(w, i), dn = q.done[k], fuel = d.min > 75 && d.k === "long";
  return `<div class="rcbody"><p>${d.why}</p><ol>${d.seg.map((s) => `<li><b>${segTxt(s)}</b><span>${s.x ? `${paceTxt(s.a.z)}` : paceTxt(s.z)}</span></li>`).join("")}</ol>${fuel ? `<p class="rmtip">Over 75 minutes: take 30 to 60 grams of carbs an hour. Practice with what you'll use on race day. Sip when you're thirsty.</p>` : ""}${d.s ? `<div class="rclift"><b>Strength, about 20 minutes: ${LIFT[q.weeks[w].phase]?.[0] || LIFT.base[0]}</b><span>${MOVES[d.s].join(", ")}. ${LIFT[q.weeks[w].phase]?.[1] || ""}. Do it after your run, or later the same day.</span></div>` : ""}
  ${d.k === "race" ? `<div class="lbrow"><button class="lbgo" type="button" data-tab2>See my race plan</button></div>` : dn ? `<p><b>Done.</b> ${{ easy: "Felt easy.", right: "Felt just right.", rough: "Felt rough. That happens." }[dn] || ""} <button class="lblink" type="button" data-undo="${k}">Undo</button></p>` : `<div class="lbrow"><button class="lbgo" type="button" data-start="${k}">Guide me through it</button><div class="rcfeel"><span>Already did it? It felt:</span>${[["easy", "Easy"], ["right", "Just right"], ["rough", "Rough"]].map(([a, t]) => `<button class="lbbtn" type="button" data-k="${k}" data-feel="${a}">${t}</button>`).join("")}</div></div><label class="rcmv">Move it to <select data-mv="${k}">${X.opts(DAYN.map((x, j) => [j, x]).filter(([j]) => q.weeks[w].days[j].k !== "race" && !q.done[key(w, j)]), i)}</select></label>`}</div>`;
}
function mark(k, f) {
  const q = R(), [w, i] = k.split("-").map(Number), d = q.weeks[w].days[i]; q.done[k] = f; X.log("cardio", d.t, Math.round(d.min));
  const last = Object.entries(q.done).sort((a, b) => { const v = (x) => { const [p, r] = x[0].split("-").map(Number); return p * 7 + r; }; return v(b) - v(a); }).slice(0, 3).map((x) => x[1]);
  msg = last.filter((x) => x === "rough").length >= 2 ? "Two rough runs lately. That's your body talking. Check your sleep and food, and use Life happened to ease this week." : f === "easy" && d.k === "q" ? "Hard day felt easy? Nice. If that keeps happening, run a checkpoint and update your fitness under Paces." : "Logged. That's one more in the bank."; X.save(); re();
}
function steps(d) {
  const out = [], one = (z, sec, mi, n) => out.push({ name: n || { W: "Walk", E: "Easy", J: "Easy jog", T: "Comfortably hard", I: "Hard", R: "Fast and relaxed", P: "Race pace", H: "Up the hill", S: "Stride", TT: "Go!" }[z], ...(sec ? { sec } : { big: mi }), rest: !HARD.includes(z) && z !== "S", sub: paceTxt(z), cue: FEEL[z] });
  d.seg.forEach((s) => { if (s.x) for (let i = 0; i < s.x; i++) { one(s.a.z, s.a.sec, 0); out.at(-1).cue = `Number ${i + 1} of ${s.x}`; if (s.b.sec) one(s.b.z, s.b.sec); } else one(s.z, s.min ? s.min * 60 : 0, s.z === "TT" ? (s.mi > 2.5 ? "5K" : "3K") : dist(s.mi || 0)); });
  return [{ name: "Get ready", sec: 10, rest: 1, cue: "Keep your screen on and your phone handy." }, ...out];
}
function start(w, i) { const d = R().weeks[w].days[i]; X.play("race", d.t, steps(d), "cardio", () => { R().done[key(w, i)] = "right"; X.save(); }); }

/* ------------------------------------------------------------------ race day */
function raceDay(b) {
  const q = R(), P = (q.day ||= { start: "07:30", heat: "cool", hill: "flat" }), o = X.opts, base = P.goal || q.train, t = raceAdj(q.in.dist, base, P.heat, P.hill), sp = splits(q.in.dist, t, ul()), mx = Math.max(...sp.map((s) => s.pace)), mn = Math.min(...sp.map((s) => s.pace)), L = +q.in.dist / ul();
  const [h, m] = P.start.split(":").map(Number), T = (min) => { const x = (h * 60 + m + min + 2880) % 1440; return `${Math.floor(x / 60) % 12 || 12}:${String(x % 60).padStart(2, "0")} ${x < 720 ? "AM" : "PM"}`; }, long = t > 75, gels = []; if (long) for (let x = 35; x < t - 12; x += 35) gels.push(x);
  const show = sp.filter((s, i) => sp.length <= 14 || (i + 1) % (km() ? 5 : 2) === 0 || i === sp.length - 1 || i === 0);
  b.innerHTML = `<h3>Watch your race before you run it</h3><p>Two of you line up. One starts patient. One feels amazing and goes out too fast. Watch what happens.</p><div class="rcsim"><canvas width="360" height="150" role="img" aria-label="Animated race: the patient runner starts slower and wins"></canvas><div><button class="lbgo" type="button" data-run>Start the race</button><span data-clock aria-live="polite">0:00</span></div></div>
  <h3>Your race plan</h3><div class="lbf lbg"><label>Start time<input type="time" data-p="start" value="${P.start}"></label><label>Weather<select data-p="heat">${o([["cool", "Cool (under 60°F)"], ["warm", "Warm (60 to 74°F)"], ["hot", "Hot (75°F or more)"]], P.heat)}</select></label><label>Course<select data-p="hill">${o([["flat", "Mostly flat"], ["roll", "Rolling"], ["hilly", "Hilly"]], P.hill)}</select></label><label>Goal hours<input data-g="h" inputmode="numeric" maxlength="1" value="${Math.floor(base / 60)}"></label><label>Goal minutes<input data-g="m" inputmode="numeric" maxlength="3" value="${Math.floor(base % 60)}"></label></div>
  <div class="rmbig"><div><span>Smart target for that day</span><b>${clock(t)}</b><span>${pace(+q.in.dist / t)} per ${km() ? "km" : "mile"}${t > base + 0.01 ? `. I added ${clock(t - base)} for the ${[P.heat !== "cool" ? "heat" : "", P.hill !== "flat" ? "hills" : ""].filter(Boolean).join(" and ")}.` : ""}</span></div></div>${P.heat === "hot" ? `<p class="mcnote"><b>Hot race?</b> Slow down early, use every water stop, and walk if you feel dizzy, sick or stop sweating. Get to the medical tent. No finish time is worth it.</p>` : ""}
  <table class="rcsp"><thead><tr><th>${km() ? "Km" : "Mile"}</th><th>Pace</th><th>Clock</th></tr></thead><tbody>${show.map((s) => `<tr><td>${s.len < 1 ? "Finish" : Math.round(s.at)}</td><td><i style="width:${30 + ((mx - s.pace) / (mx - mn || 1)) * 60}%"></i>${clock(s.pace)}</td><td class="on">${clock(s.t)}</td></tr>`).join("")}</tbody></table>
  <h3>Your morning</h3><ul class="rctl">${[[-180, long ? "Wake up. Eat a breakfast you've practiced: mostly carbs, low fiber." : "Wake up. Light breakfast you know sits well."], [-60, "Get there. Bathroom line first, always."], [-30, `Easy jog for ${q.in.dist === "42195" ? "5" : "10"} minutes, then a few leg swings.`], [-10, "Line up a little farther back than your ego wants."], [0, "Go. The first mile should feel too easy."], ...gels.map((x, i) => [Math.round(x), `Fuel ${i + 1}: a gel or chews with water, around ${km() ? "km" : "mile"} ${Math.max(1, Math.round((x / t) * L))}.`]), [Math.round(t * 0.75), "This is the race. Pick one runner ahead of you and reel them in."], [Math.round(t), "Finish line. Arms up. Smile for the photo."]].sort((a, c) => a[0] - c[0]).map(([x, s]) => `<li><b>${T(x)}</b><span>${s}</span></li>`).join("")}</ul>
  ${long ? `<p class="rmtip">Fueling is about 30 to 60 grams of carbs an hour. One gel is often 20 to 30 grams, so check the label and add more if you've practiced it. Drink when you're thirsty. Too much water can be dangerous too.</p>` : ""}<p class="rmtip">Weather and hill changes are rough estimates. Nothing new on race day: not shoes, not food, not socks.</p><div class="lbrow"><button class="lbbtn" type="button" data-band>Print my pace band</button></div>`;
  $$("[data-p]", b).forEach((e) => (e.onchange = () => { if (e.value) P[e.dataset.p] = e.value; X.save(); re(); }));
  $$("[data-g]", b).forEach((e) => (e.onchange = () => { const v = num($("[data-g=h]", b).value) * 60 + num($("[data-g=m]", b).value); if (v > +q.in.dist / 385 && v < +q.in.dist / 45) { P.goal = v; msg = ""; } else msg = "That goal doesn't look right for this race, so I kept the old one."; X.save(); re(); }));
  const cv = $("canvas", b); sim(cv, $("[data-clock]", b), t, false); $("[data-run]", b).onclick = (e) => { e.target.disabled = true; sim(cv, $("[data-clock]", b), t, true, () => { e.target.disabled = false; e.target.textContent = "Run it again"; }); };
  $("[data-band]", b).onclick = () => paper(`<h1>${X.esc(q.in.name || info().n)}</h1><p>Target ${clock(t)}. Start easy. Finish strong.</p><table class="band">${sp.map((s) => `<tr><td>${s.len < 1 ? "Finish" : Math.round(s.at)}</td><td>${clock(s.t)}</td></tr>`).join("")}</table><p>Cut it out, wrap it around your wrist, and cover it with clear tape.</p>`, "Pace band");
}
/* pixel art */
function runner(g, x, y, f, shirt, tired) {
  const p = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x + a), Math.round(y + b), w, h); }, k = Math.floor(f) % 4, lean = tired ? 2 : 0;
  p("#E8B48C", 5 + lean, 0, 5, 5); p("#3B2A20", 5 + lean, -1, 5, 2); p("#F2C14E", 5 + lean, 1, 5, 1); p(shirt, 4 + (lean >> 1), 5, 5, 7); p("#26231F", 4, 12, 5, 3);
  [[0, 15, 3, 2, 8, 15, 2, 4], [3, 15, 2, 5, 6, 15, 2, 3], [7, 15, 3, 2, 2, 15, 2, 4], [3, 15, 2, 3, 6, 15, 2, 5]][k].reduce((a, v, i, l) => { if (i % 4 === 0) p("#E8B48C", l[i], l[i + 1], l[i + 2], l[i + 3]); return a; }, 0);
  p("#fff", [0, 3, 9, 3][k], [17, 20, 17, 18][k], 3, 2); p("#fff", [8, 6, 2, 6][k], [19, 18, 19, 20][k], 3, 2); p("#E8B48C", k % 2 ? 9 + lean : 1, tired ? 9 : 7, 3, 2);
  if (tired) { p("#7FB6D9", 12, -2 + (k % 2), 1, 2); p("#7FB6D9", 2, -1 - (k % 2), 1, 2); }
}
function land(g, W, H, off, end) {
  g.fillStyle = "#1B2A3A"; g.fillRect(0, 0, W, H); g.fillStyle = "#C2571F"; g.fillRect(0, H * 0.36, W, H * 0.2); g.fillStyle = "#F2C14E"; g.fillRect(W * 0.72, H * 0.24, 18, 18);
  g.fillStyle = "#3E5670"; for (let i = -1; i < W / 60 + 1; i++) { const x = i * 60 - ((off * 0.15) % 60); for (let s = 0; s < 22; s += 2) g.fillRect(x + s, H * 0.56 - s, 60 - s * 2, 2); }
  g.fillStyle = "#2F7044"; g.fillRect(0, H * 0.56, W, H * 0.44); g.fillStyle = "#1F4A2E"; for (let i = -1; i < W / 34 + 1; i++) { const x = i * 34 - ((off * 0.5) % 34); g.fillRect(x + 8, H * 0.48, 10, 12); g.fillRect(x + 12, H * 0.56, 2, 5); }
  g.fillStyle = "#6B665E"; g.fillRect(0, H * 0.68, W, H * 0.24); g.fillStyle = "#E9E2D6"; for (let i = -1; i < W / 24 + 1; i++) g.fillRect(i * 24 - (off % 24), H * 0.8, 12, 1);
}
function scene(cv) { if (!cv) return; const g = cv.getContext("2d"); let t0 = performance.now(); cancelAnimationFrame(anim); const f = (t) => { if (!cv.isConnected) return; const s = (t - t0) / 1000; land(g, 320, 70, s * 60); runner(g, 70, 32, s * 10, "#B8432A"); runner(g, 130, 40, s * 9.4, "#3E5670"); runner(g, 200, 34, s * 9.8, "#F2C14E"); if (!X.H.reduced) anim = requestAnimationFrame(f); }; f(t0); }
const SAY = [[0.02, 0.14, "Patience.", "I feel AMAZING!"], [0.2, 0.36, "Right on pace.", "This is easy!"], [0.44, 0.58, "Still smooth.", "Uh oh."], [0.64, 0.78, "Here we go.", "Who moved the finish?"], [0.84, 0.97, "See ya!", "...ow."]];
export const hot = (x) => (x < 0.35 ? x * 1.09 : x < 0.55 ? 0.3815 + (x - 0.35) * 1.0 : 0.5815 + (x - 0.55) * 0.82);
function sim(cv, ck, total, go, end) {
  cancelAnimationFrame(anim); const g = cv.getContext("2d"), W = 360, H = 150, K = 2600, DUR = 20000, t0 = performance.now(), still = X.H.reduced;
  const draw = (x) => {
    const a = Math.min(1, x), b = Math.min(1, hot(x)), cam = Math.min(Math.max(a, b) * K - 215, K - 260), fr = x * 320; land(g, W, H, cam);
    g.font = "8px monospace"; const L = +R().in.dist / ul(), stepM = L > 15 ? 2 : L > 6 && !km() ? 1 : km() ? 5 : 1; for (let m = stepM; m < L; m += stepM) { const px = (m / L) * K - cam; if (px > -30 && px < W) { g.fillStyle = "#F3EFE8"; g.fillRect(px, H * 0.5, 22, 12); g.fillRect(px + 10, H * 0.58, 2, 14); g.fillStyle = "#141414"; g.fillText(String(m), px + 5, H * 0.5 + 9); } }
    const fx = K - cam; if (fx < W + 40) { for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#fff" : "#141414"; g.fillRect(fx + 8 + j * 5, H * 0.68 + i * 4, 5, 4); } g.fillStyle = "#B8432A"; g.fillRect(fx - 14, H * 0.28, 60, 13); g.fillRect(fx - 14, H * 0.28, 3, 62); g.fillRect(fx + 43, H * 0.28, 3, 62); g.fillStyle = "#fff"; g.fillText("FINISH", fx + 1, H * 0.28 + 9); }
    const ax = a * K - cam - 6 + (x > 1 ? 22 : 0), bx = b * K - cam - 6; runner(g, bx, H * 0.6, b >= 1 ? 1 : fr * (x > 0.55 ? 0.75 : 1.05), "#6B7F8F", x > 0.5); runner(g, ax, H * 0.74, a >= 1 ? 1 : fr, "#B8432A");
    const s = SAY.find(([p, q]) => x >= p && x < q); if (s) { say(g, s[2], ax, H * 0.74 - 3, W); say(g, s[3], bx, H * 0.6 - 3, W); }
    if (x >= 1) for (let i = 0; i < 40; i++) { g.fillStyle = ["#F2C14E", "#B8432A", "#fff", "#7FB6D9"][i % 4]; g.fillRect((i * 47) % W, ((i * 31 + x * 900) % 100), 3, 3); }
    ck.textContent = clock(Math.min(1, x) * total);
  };
  if (!go) return draw(0); if (still) { draw(1.03); ck.textContent = `${clock(total)}. Patient you wins.`; return end?.(); }
  const f = (t) => { if (!cv.isConnected) return; const x = Math.max(0, t - t0) / DUR; draw(x); if (hot(x) < 1 && x < 1.25) anim = requestAnimationFrame(f); else { ck.textContent = `Patient you: ${clock(total)}. Too-fast you: ${clock(total * x)}.`; end?.(); } }; anim = requestAnimationFrame(f);
}
function say(g, t, x, y, W) { g.font = "9px monospace"; const w = g.measureText(t).width + 8, a = Math.max(2, Math.min(W - w - 2, x + 8)); g.fillStyle = "#fff"; g.fillRect(a, y - 12, w, 13); g.fillStyle = "#141414"; g.fillText(t, a + 4, y - 3); }

/* ------------------------------------------------------------------ paces and fitness updates */
function paces(b) {
  const q = R(), o = X.opts, dd = q.in.dist;
  b.innerHTML = `${q.V ? `<h3>Your training paces</h3><table><thead><tr><th>Effort</th><th>Per ${km() ? "km" : "mile"}</th><th>Talk test</th></tr></thead><tbody>${[["Easy and long runs", "E"], ["Comfortably hard", "T"], ["Hard intervals", "I"], ["Fast reps", "R"], ["Your race pace", "P"]].map(([n, z]) => `<tr><td>${n}</td><td class="on">${paceTxt(z).replace(/ \/\w+$/, "")}</td><td>${FEEL[z]}</td></tr>`).join("")}</tbody></table><p class="rmtip">Hot, hilly, tired or up high? Go by effort and let the pace slow down.</p>` : `<h3>You're running by feel</h3><p>Easy means you can talk in full sentences. Comfortably hard means a few words at a time. Want real paces? Run a time trial or race and enter it here.</p>`}
  <h3>Got a new time?</h3><p>Ran a race or a checkpoint? Enter it and every pace left in your plan updates.</p><div class="lbf lbg"><label>Distance<select data-n="d">${o([["1609.34", "1 mile"], ["3000", "3K"], ["5000", "5K"], ["10000", "10K"], ["21097.5", "Half marathon"]], "5000")}</select></label><label>Hours<input data-n="h" inputmode="numeric" maxlength="1" placeholder="0"></label><label>Minutes<input data-n="m" inputmode="numeric" maxlength="3"></label><label>Seconds<input data-n="s" inputmode="numeric" maxlength="2" placeholder="0"></label></div><p class="lberr" role="alert"></p><button class="lbgo" type="button" data-upd>Update my fitness</button>
  <p class="rmtip">Paces use the Daniels and Gilbert running formula. Predictions for longer races add time if your weekly distance is low.</p>`;
  $("[data-upd]", b).onclick = () => { const v = (k) => num($(`[data-n=${k}]`, b).value), m = v("h") * 60 + v("m") + v("s") / 60, V = m ? vdot(+$("[data-n=d]", b).value, m) : 0; if (!(V >= 15 && V <= 86) || v("s") >= 60) { $(".lberr", b).textContent = "That time doesn't look right for that distance. Check it and try again."; return; }
    const was = q.V, gc = goalCheck(dd, V, Math.max(1, q.weeks.length - Math.max(0, curWeek())), q.peak, q.in.goal); q.V = V; q.train = gc.train; if (q.day) delete q.day.goal; msg = !was ? "You've got real paces now. They're in every workout." : V > was + 0.3 ? `You're fitter. Your ${info().n} prediction is now ${clock(gc.now)}, and every pace is updated.` : V < was - 0.3 ? "Paces eased back to match today. One slow day isn't your whole story." : "Right on track. Your paces barely moved."; X.save(); view(); root().scrollTop = 0; };
}

/* ------------------------------------------------------------------ life happened: rebuild from where they really are */
const LIFE = [["few", "I missed 1 to 3 runs"], ["week", "I missed about a week"], ["more", "I missed 2 weeks or more"], ["tired", "I'm worn out"], ["busy", "This week is crazy busy"], ["sick", "I'm sick"], ["sore", "Something hurts"]];
function fix(b) {
  const q = R(); b.innerHTML = `<h3>What happened?</h3><p>Every runner has a bad week. Tap one and the plan bends so you don't break.</p><div class="lbopts">${LIFE.map(([k, t]) => `<button type="button" data-l="${k}">${t}</button>`).join("")}</div>${q.prev ? `<div class="lbrow"><button class="lbbtn" type="button" data-undo>Undo the last change</button></div>` : ""}<div class="lbrow"><button class="lblink" type="button" data-new>Change my race or start over</button></div>`;
  $$("[data-l]", b).forEach((x) => (x.onclick = () => { life(x.dataset.l); X.save(); tab = "week"; sel = Math.max(0, Math.min(R().weeks.length - 1, curWeek())); open = ""; view(); root().scrollTop = 0; }));
  const u = $("[data-undo]", b); if (u) u.onclick = () => { q.weeks = JSON.parse(q.prev); delete q.prev; msg = "Put back the way it was."; X.save(); tab = "week"; view(); }; $("[data-new]", b).onclick = () => { form(); root().scrollTop = 0; };
}
export function life(k) {
  const q = R(), w = curWeek(), n = q.weeks.length, td = dow(today()), cur = q.weeks[w];
  if (w < 0) { msg = "Your plan hasn't started yet, so there's nothing to fix. If your running has changed a lot, start a new plan."; return; } if (w >= n) { msg = "Your race is done. Pick a new one when you're ready."; return; }
  if (k === "few") { msg = "No changes needed. Skip what you missed and pick up with today's run. Don't try to cram them in."; return; }
  if (w >= n - 2 && k !== "sick" && k !== "sore") { msg = "Race day is too close to build more fitness, and that's fine. Drop the hard runs, keep the easy ones, and show up rested."; const s = JSON.stringify(q.weeks); for (let i = w; i < n; i++) q.weeks[i].days.forEach((d, j) => { if (d.k === "q" && (i > w || j >= td)) ease(q, i, j, 0.7); }); q.weeks.forEach(retotal); q.prev = s; return; }
  q.prev = JSON.stringify(q.weeks);
  const rest = { k: "rest", t: "Rest", why: "", seg: [], mi: 0, min: 0 }, left = (fn) => cur.days.forEach((d, j) => { if (j >= td && d.k !== "rest" && d.k !== "race" && !q.done[key(w, j)]) fn(d, j); });
  if (k === "tired") { left((d, j) => ease(q, w, j, 0.7)); retotal(cur); msg = "This week is lighter now: no hard runs, and everything is shorter. If you're still wiped out in a week or two, talk to your doctor."; return; }
  if (k === "busy") { let hard = 0; left((d, j) => { if (d.k === "easy") cur.days[j] = { ...rest }; else hard++; }); retotal(cur); msg = hard ? "Trimmed to the runs that matter most. Do those and call it a win." : "The rest of this week is off. Next week is waiting for you."; return; }
  if (k === "sick" || k === "sore") left((d, j) => (cur.days[j] = { ...rest, t: k === "sick" ? "Rest and get well" : "Rest, or easy bike or swim if it's pain free" })); retotal(cur);
  const f = { week: 0.8, more: 0.6, sick: 0.75, sore: 0.7 }[k], ok = rebuild(q, w + 1, f);
  msg = { week: "One week off barely dents your fitness. I rebuilt the plan from next week, starting a little lower.", more: "Welcome back. I rebuilt the plan from next week at a safe level. Don't try to make up what you missed.", sick: "Rest this week. With a fever, chest symptoms or a stomach bug, don't run at all. I lowered next week so you can ease back in. Call your doctor if it isn't clearing up.", sore: "Rest this week. If it hurts to walk, there's swelling, the pain is in one spot on a bone, or it lasts more than a week, see a doctor or physical therapist before you run again. Next week starts lower." }[k] + (ok === "no" ? " <b>Honestly, this race may be too soon now.</b> Think about a later race or a shorter distance." : ok === "close" ? " It's going to be tight, so plan on a relaxed race." : "");
}
function ease(q, i, j, f) { const d = q.weeks[i].days[j], mi = Math.max(1.5, Math.round(d.mi * f * 2) / 2), c = ctx(), s = { z: "E", mi }; q.weeks[i].days[j] = { k: d.k === "long" ? "long" : "easy", t: d.k === "long" ? "Shorter long run" : "Easy run", why: "Dialed back on purpose. Recovery is training.", seg: [s], mi, min: segMin(s, c), ...(d.s ? { s: d.s } : {}) }; }
function rebuild(q, from, f) {
  const n = q.weeks.length, W = n - from; if (W < 2) return q.level; const full = JSON.parse(q.prev).slice(Math.max(0, from - 4), from);
  if (q.weeks[from].phase === "start") { const keep = q.weeks.slice(0, from), back = JSON.parse(q.prev), sh = f < 0.7 ? 2 : 1, ns = back.slice(from).map((w, i) => (w.phase === "start" ? { ...back[Math.max(0, from + i - sh)], phase: "start" } : w)); q.weeks = keep.concat(ns); return q.level; }
  const next = JSON.parse(q.prev)[from], now = Math.max(6, Math.min(Math.max(...full.map((w) => w.mi)) * f, next.mi * 0.85)), long = Math.max(2, Math.min(Math.max(...full.map((w) => w.long)) * f, next.long)), g = gen({ ...q.in, zero: false, V: q.V, soft: !q.V, dow: dow(at(q.in.date)), W, now, long, rp: +q.in.dist / q.train, pos: Math.min(0.7, from / n), niggle: q.in.niggle });
  q.weeks = q.weeks.slice(0, from).concat(slim(g.weeks)); q.level = g.level; return g.level;
}

/* ------------------------------------------------------------------ take it with you */
export function calendar() {
  const q = R(), e = (s) => String(s).replace(/<[^>]+>/g, "").replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n"), d8 = (d) => iso(d).replace(/-/g, ""), out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Xitzone//Race Lab//EN", "CALSCALE:GREGORIAN"], st = `${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`;
  q.weeks.forEach((w, i) => runs(w).forEach(([d, j]) => out.push("BEGIN:VEVENT", `UID:xz-${q.at}-${i}-${j}@xitzone.com`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${d8(dateOf(i, j))}`, `DTEND;VALUE=DATE:${d8(dateOf(i, j + 1))}`, `SUMMARY:${e(d.k === "race" ? `RACE DAY: ${q.in.name || info().n}` : `${d.t}, ${dist(d.mi)}`)}`, `DESCRIPTION:${e(d.seg.map((s) => `${segTxt(s)} (${s.x ? paceTxt(s.a.z) : paceTxt(s.z)})`).join("\n") + (d.s ? `\nStrength: ${MOVES[d.s].join(", ")}` : ""))}`, "END:VEVENT")));
  out.push("END:VCALENDAR"); const enc = new TextEncoder(), fold = (l) => { let r = "", n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { r += "\r\n "; n = 1; } r += c; n += b; } return r; }; return out.map(fold).join("\r\n") + "\r\n";
}
function ics() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendar()], { type: "text/calendar" })); a.download = "xitzone-race-plan.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg = "Open the file you just downloaded and your calendar will add every run. If you change your plan later, delete the old ones first."; re(); }
function print() { const q = R(); paper(`<h1>${X.esc(q.in.name || info().n)} plan</h1><p>${nice(at(q.in.date), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}. ${q.V ? `Easy pace ${paceTxt("E")}.` : "Run by feel."}</p><table><thead><tr><th>Week</th>${DAYN.map((d) => `<th>${d}</th>`).join("")}</tr></thead><tbody>${q.weeks.map((w, i) => `<tr><td><b>${i + 1}</b><br>${nice(dateOf(i, 0))}<br>${PHASE[w.phase][0]}</td>${w.days.map((d) => `<td>${d.k === "rest" ? "Rest" : `<b>${d.t}</b><br>${d.k === "race" ? "" : dist(d.mi)}${d.k === "q" ? `<br>${d.seg.slice(1, -1).map(segTxt).join("; ")}` : ""}${d.s ? "<br>+ strength" : ""}`}</td>`).join("")}</tr>`).join("")}</tbody></table><p>Built at xitzone.com. Fitness education, not medical care.</p>`, "Race plan"); }
function paper(html, title) {
  const w = window.open("", "_blank"); if (!w) { msg = "Your browser blocked the print page. Allow pop-ups for this site and try again."; return re(); }
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{font:12px/1.4 system-ui,sans-serif;margin:24px;color:#141414}h1{font-size:24px;margin:0}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #bbb;padding:5px;vertical-align:top;text-align:left;font-size:11px}tr{break-inside:avoid}.band{width:150px}.band td{font:700 13px system-ui;padding:3px 8px}@page{margin:12mm;size:landscape}</style>${html}`); w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

/* ------------------------------------------------------------------ wiring */
export function init(x) {
  X = x;
  return { open() { if (I.dist && !R()) return form(); view(); }, stop() { cancelAnimationFrame(anim); }, wipe() { I = {}; sel = null; open = null; msg = ""; },
    go(opt) { const o = opt && typeof opt === "object" ? opt : { tab: opt }; if (o.dist && (!R() || R().in.dist !== o.dist)) { I.dist = o.dist; I.date = ""; if (o.fresh) I.exp = "new"; return form(); } if (["race", "pace", "fix", "week"].includes(o.tab)) tab = o.tab; view(); },
    test: { set: (v) => { I = v; }, check, decide, life, calendar, steps, R, curWeek, form, view, setTab: (t) => { tab = t; }, msg: () => msg } };
}
