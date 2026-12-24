/* Gym Radar: finds places to train nearby with Google Maps, then helps people tour and compare them.
   A search only goes to Google when the person taps Scan. The place they type isn't saved. */
let X, kind = "gym", place = "", q = "", tab = "find", anim = 0, timer = 0, on = {}, msg = "", spot = null;
const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], root = () => document.getElementById("lb-gyms"), D = () => X.data();
/* key: label, search words, the programs folder that fits, what to look for */
export const KINDS = {
  gym: ["Any gym", "gyms", "commercial", "Go at the hour you'd really train. A gym that's empty at noon can be packed at 5."],
  day: ["Open 24 hours", "24 hour gyms", "commercial", "Ask when staff are there, how the doors are locked at night, and if there are cameras."],
  strength: ["Strength gym", "powerlifting strength gym", "sport", "Count the racks and platforms. Look for calibrated plates, chalk, and people who re-rack their weights."],
  cross: ["CrossFit and HYROX", "crossfit hyrox gym", "hybrid", "Watch a full class first. The coach should be fixing form, not just running the clock."],
  studio: ["Classes and studios", "group fitness classes studio", "", "Ask about the cancel policy. Late fees add up fast."],
  yoga: ["Yoga and Pilates", "yoga pilates studio", "", "Try the beginner class even if you're fit. You'll learn how they coach."],
  pool: ["Pool", "gym with swimming pool", "", "Ask for the lap lane schedule. Swim team can own the pool from 4 to 7."],
  climb: ["Climbing", "climbing gym", "", "Most climbing gyms have a weight room too. Ask what's in it."],
  fight: ["Boxing and martial arts", "boxing martial arts gym", "", "A good gym won't make you spar in your first week. Be careful of one that does."],
  rec: ["Rec center", "community recreation center", "municipal", "Often the best deal in town. Ask for the resident rate."],
  run: ["Tracks and trails", "running track trails", "", "Check the hours for school tracks. Tell someone where you're going on trails."],
  store: ["Running shoe store", "running shoe store", "", "Try on a few pairs and jog in them. Comfort beats everything else."],
};
const TOUR = ["Visit at the hour you'd really train", "Try the machines you'd use most", "Check for broken gear or out-of-order signs", "Look at the bathrooms. They tell you everything", "Count the racks and benches, and who's waiting", "Check the air. Is it hot, stale or loud?", "Say hi to the staff. Do they look up?", "Ask for a free day pass and do a full workout"];
const ASK = ["What's the total cost, with the sign-up and yearly fees?", "Is it month to month, or a contract?", "How do I cancel, and how much notice do you need?", "Can I freeze it if I travel or get hurt?", "Can I bring a guest, or use other locations?"];
const RATE = [["gear", "Equipment"], ["clean", "Clean"], ["room", "Room to train"], ["vibe", "People and vibe"]];
const list = () => (D().gyms ||= []), num = (v) => parseFloat(String(v || "").replace(",", ".")) || 0;
/* Out of 100. How close it is counts most, because the gym you get to is the one that works. */
export function score(g) {
  const near = Math.max(0, Math.min(1, 1 - (g.min - 5) / 30)), feel = RATE.reduce((a, [k]) => a + (g[k] - 1) / 4, 0) / RATE.length, cost = Math.max(0, Math.min(1, 1 - (g.price - 15) / 185)), free = g.deal === "month" ? 1 : g.deal === "year" ? 0.35 : 0.6;
  return Math.round((near * 0.35 + feel * 0.4 + cost * 0.15 + free * 0.1) * 100);
}
export const query = () => `${KINDS[kind][1]} near ${spot || place}`;
const embed = () => `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed`, link = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || KINDS[kind][1])}`;

function draw(focus) {
  const r = root(); cancelAnimationFrame(anim); clearTimeout(timer);
  r.innerHTML = `<div class="pad"><div class="lbdark gytop"><canvas width="150" height="150" aria-hidden="true"></canvas><div><h2 tabindex="-1">Find your gym.</h2><p>I design gyms for a living. Let's find you a good one, then make sure it's worth your money.</p></div></div>
  ${X.tabs([["find", "Find one"], ["tour", "Tour it"], ["pick", "Pick a winner"]], tab)}<div data-b></div></div>`;
  radar($("canvas", r)); $$("[data-tab]", r).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; msg = ""; draw(); $(`[data-tab="${tab}"]`, r).focus(); }));
  ({ find, tour, pick })[tab]($("[data-b]", r)); if (focus) { r.scrollTop = 0; $("h2", r).focus(); }
}
function find(b) {
  const [, , fit, tip] = KINDS[kind];
  b.innerHTML = `<h3>What are you looking for?</h3><div class="lbopts gykinds">${Object.entries(KINDS).map(([k, x]) => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${x[0]}</button>`).join("")}</div>
  <form class="lbf" novalidate><label>Where?<input data-p autocomplete="postal-code" maxlength="60" value="${X.esc(place)}" placeholder="ZIP code or city"></label><p class="lberr" role="alert">${msg}</p><div class="lbrow"><button class="lbgo">Scan the area</button><button class="lbbtn" type="button" data-me>Use my location</button></div><p class="rmtip">Your search goes to Google Maps when you scan. Xitzone doesn't see it or save it.</p></form>
  ${q ? `<div class="gymap" data-map><iframe title="Google map: ${X.esc(KINDS[kind][0])} nearby" src="${X.esc(embed())}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe><div class="gyscan" aria-hidden="true"><span>SCANNING...</span></div></div><div class="lbrow"><a class="lbgo" href="${X.esc(link())}" target="_blank" rel="noopener">Open in Google Maps</a><button class="lbbtn" type="button" data-t="tour">What to check on a tour</button></div><p class="rmtip">Hours, reviews and directions are in Google Maps. Results come from Google, not from me.</p>` : ""}
  <p class="mcnote"><b>Cayd's tip:</b> ${tip}</p>${fit ? `<h3>Already have a gym like this?</h3><p>I've got 12-week programs built for that kind of space. Week 1 is free.</p><button class="lbbtn" type="button" data-fit="${fit}">See programs that fit</button>` : ""}
  <h3>Nothing close by?</h3><p>The shortest drive is to your garage. Tell me about your space and I'll help you set it up.</p><button class="lbbtn" type="button" data-open="gear">Plan a home gym</button>`;
  $$("[data-k]", b).forEach((x) => (x.onclick = () => { kind = x.dataset.k; place = $("[data-p]", b).value.trim() || place; if (q) q = query(); const y = root().scrollTop; msg = ""; draw(); root().scrollTop = y; $(`[data-k="${kind}"]`, root()).focus(); sweep(); }));
  $("form", b).onsubmit = (e) => { e.preventDefault(); place = $("[data-p]", b).value.trim(); if (place) spot = null; if (!place && !spot) { $(".lberr", b).textContent = "Type a ZIP code or city first."; return; } scan(); };
  $("[data-me]", b).onclick = (e) => { const er = $(".lberr", b), no = () => { er.textContent = "I couldn't get your location. Type a ZIP code or city instead."; e.target.disabled = false; }; if (!navigator.geolocation) return no(); e.target.disabled = true; er.textContent = "Your browser will ask if that's OK."; navigator.geolocation.getCurrentPosition((p) => { spot = `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`; place = ""; scan(); }, no, { timeout: 12000, maximumAge: 6e5 }); };
  const t = $("[data-t]", b), f = $("[data-fit]", b); if (t) t.onclick = () => { tab = "tour"; draw(true); }; if (f) f.onclick = () => X.H.openPrograms(f.dataset.fit);
}
function scan() { q = query(); msg = ""; draw(); sweep(); $("[data-map]", root())?.scrollIntoView({ block: "center" }); }
function sweep() { const m = $(".gyscan", root()); if (!m) return; if (X.H.reduced) return m.remove(); clearTimeout(timer); timer = setTimeout(() => m.classList.add("off"), 1500); }
function tour(b) {
  b.innerHTML = `<h3>Walk through it like I would</h3><p>Pull this up on your phone while you're there.</p><div class="lbf gycheck">${TOUR.map((t, i) => `<label class="lbck"><input type="checkbox" data-c="${i}"${on[i] ? " checked" : ""}><span>${t}</span></label>`).join("")}</div><h3>Ask before you sign</h3><ul>${ASK.map((t) => `<li>${t}</li>`).join("")}</ul><p class="mcnote"><b>If they say the price is only good today, walk out.</b> It'll be there tomorrow. Get the cancel rules in writing too.</p><div class="lbrow"><button class="lbgo" type="button" data-r>Rate this gym</button></div>`;
  $$("[data-c]", b).forEach((c) => (c.onchange = () => (on[c.dataset.c] = c.checked))); $("[data-r]", b).onclick = () => { tab = "pick"; draw(true); };
}
function pick(b) {
  const l = list().map((g, i) => ({ ...g, i, s: score(g) })).sort((a, c) => c.s - a.s), top = l[0], per = (g) => (g.price * 12) / (52 * (D().gymdays || 3)), o = X.opts;
  const why = (g) => [["close to home", 1 - g.min / 35], ["clean", g.clean / 5], ["well equipped", g.gear / 5], ["a place you feel good in", g.vibe / 5], ["roomy", g.room / 5], ["easy on your wallet", 1 - g.price / 200]].sort((x, y) => y[1] - x[1]).slice(0, 2).map((x) => x[0]).join(" and ");
  b.innerHTML = `${top ? `<div class="rmbig"><div><span>${l.length > 1 ? "Your winner" : "Your first one"}</span><b>${X.esc(top.name)}</b><span>${top.s} out of 100. It's ${why(top)}.</span></div></div>${l.map((g) => `<div class="gyrow"><div><b>${X.esc(g.name)}</b><span>${g.min} min away, $${g.price} a month, about $${per(g).toFixed(2)} a visit</span></div><i><u style="width:${g.s}%"></u></i><strong>${g.s}</strong><button class="lblink" type="button" data-x="${g.i}" aria-label="Remove ${X.esc(g.name)}">Remove</button></div>`).join("")}<div class="lbf"><label>Visits a week<select data-dy>${o([1, 2, 3, 4, 5, 6].map((n) => [n, n]), D().gymdays || 3)}</select></label></div>` : `<h3>Compare the gyms you visit</h3><p>Rate each one right after your tour. I'll do the math and pick a winner.</p>`}
  ${l.length < 5 ? `<h3>${l.length ? "Add another" : "Add a gym"}</h3><form class="lbf" novalidate><div class="lbg"><label>Gym name<input data-f="name" maxlength="40" autocomplete="off"></label><label>Minutes to get there<input data-f="min" inputmode="numeric" maxlength="3"></label><label>Cost a month ($)<input data-f="price" inputmode="decimal" maxlength="6"></label><label>The deal<select data-f="deal">${o([["month", "Month to month"], ["year", "Yearly contract"], ["pass", "Class pack or day pass"]], "month")}</select></label>${RATE.map(([k, t]) => `<label>${t}<select data-f="${k}">${o([[5, "Great"], [4, "Good"], [3, "Fine"], [2, "Meh"], [1, "Bad"]], 3)}</select></label>`).join("")}</div><p class="lberr" role="alert"></p><button class="lbgo">Score it</button></form>` : `<p>That's five gyms. Remove one to add another.</p>`}<p class="rmtip">How close it is counts most. The best gym is the one you'll keep going to. Your list stays on this device.</p>`;
  const f = $("form", b); if (f) f.onsubmit = (e) => { e.preventDefault(); const g = {}; $$("[data-f]", f).forEach((x) => (g[x.dataset.f] = x.value.trim())); ["min", "price", "gear", "clean", "room", "vibe"].forEach((k) => (g[k] = k === "min" && g[k] === "" ? NaN : k === "price" && g[k] === "" ? NaN : num(g[k]))); if (!g.name || !(g.min >= 0 && g.min <= 240) || !(g.price >= 0 && g.price <= 2000)) { $(".lberr", f).textContent = "Add a name, the minutes to get there and the monthly cost."; return; } list().push(g); X.save(); on = {}; draw(true); };
  $$("[data-x]", b).forEach((x) => (x.onclick = () => { list().splice(+x.dataset.x, 1); X.save(); draw(); })); const d = $("[data-dy]", b); if (d) d.onchange = () => { D().gymdays = +d.value; X.save(); const y = root().scrollTop; draw(); root().scrollTop = y; };
}
function radar(cv) {
  const g = cv.getContext("2d"), t0 = performance.now(), bl = [[38, 0.7], [52, 2.4], [28, 4], [58, 5.2], [44, 3.2]], f = (t) => {
    if (!cv.isConnected) return; const a = ((t - t0) / 1000) * 1.7; g.fillStyle = "#0B120D"; g.fillRect(0, 0, 150, 150); g.strokeStyle = "#2F6B3F"; g.lineWidth = 2; [22, 44, 66].forEach((r) => { g.beginPath(); g.arc(75, 75, r, 0, 7); g.stroke(); }); g.fillStyle = "#2F6B3F"; g.fillRect(74, 8, 2, 134); g.fillRect(8, 74, 134, 2);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(143,224,120,${0.5 - i * 0.019})`; g.beginPath(); g.moveTo(75, 75); g.lineTo(75 + 66 * Math.cos(a - i * 0.035), 75 + 66 * Math.sin(a - i * 0.035)); g.stroke(); }
    bl.forEach(([r, w]) => { const d = (((a - w) % 6.283) + 6.283) % 6.283, o = Math.max(0.12, 1 - d / 5); g.fillStyle = `rgba(242,193,78,${o})`; g.fillRect(75 + r * Math.cos(w) - 4, 75 + r * Math.sin(w) - 1, 8, 2); g.fillRect(75 + r * Math.cos(w) - 5, 75 + r * Math.sin(w) - 4, 2, 8); g.fillRect(75 + r * Math.cos(w) + 3, 75 + r * Math.sin(w) - 4, 2, 8); });
    if (!X.H.reduced) anim = requestAnimationFrame(f); }; f(t0 + 900);
}
export function init(x) { X = x; return { open: () => draw(), stop() { cancelAnimationFrame(anim); }, wipe() { q = ""; place = ""; spot = null; on = {}; tab = "find"; }, go(o) { if (KINDS[o]) { kind = o; tab = "find"; } else if (["tour", "pick"].includes(o)) tab = o; draw(); } }; }
