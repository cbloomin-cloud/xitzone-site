/* Gym Gear Finder: a short form that goes straight to Cayd's Johnson Fitness inbox. */
const TO = ["cayd.bloomquist", "johnsonfit.com"].join("@");
const GEAR = [["treadmill", "Treadmill", "Horizon 7.8 AT"], ["bike", "Bike", "Schwinn IC4"], ["rower", "Rower", "WaterRower Original"], ["elliptical", "Elliptical", "Horizon 7.0 AE"], ["allinone", "All-in-one rack", "Force USA C20"], ["trainer", "Cable machine", "Inspire FTX"], ["dumbbells", "Dumbbells", "Nike Grind"], ["kettlebell", "Kettlebells", "Nike Rubber Coated"], ["plates", "Plates and bars", "Nike Grind Bumpers"], ["bench", "Bench", "Nike Adjustable"], ["floor", "Flooring and mats", "SuperMats"], ["recovery", "Recovery and massage", "Synca KAGRA"]];
const STEPS = [
  { t: "What's on your wish list?", p: "Tap everything that catches your eye.", pics: 1 },
  { t: "How will you train?", p: "This helps me match the gear to you, not the other way around.", f: [
    ["goal", "What's the main goal?", ["Lose weight and feel better", "Build muscle", "Get stronger", "Run, ride or build endurance", "Stay active and pain free", "Train for a sport or a job", "A bit of everything"]],
    ["who", "Who's going to use it?", ["Just me", "Me and a partner", "The whole family", "Kids or teen athletes too", "Someone else, it's a gift"]],
    ["often", "How often will it get used?", ["1 or 2 days a week", "3 or 4 days a week", "5 days or more", "Several people every day"]],
    ["level", "How long have you been training?", ["Just getting started", "Coming back after a break", "A few years", "Most of my life"]],
    ["own", "What do you already have?", ["Starting from zero", "A few basics", "A good setup I want to upgrade", "Replacing something old or broken"]]] },
  { t: "Tell me about the space", p: "Rough guesses are fine. We'll measure later.", f: [
    ["room", "Where is it going?", ["Garage", "Basement", "Spare room", "Living room or bedroom", "Upstairs or a loft", "Apartment or condo", "Shed or separate building", "Not sure yet"]],
    ["size", "How much room do you have?", ["A corner (about 6 x 8 feet)", "Half a room (about 10 x 10 feet)", "One-car garage size", "Two-car garage size or bigger", "Not sure"]],
    ["ceiling", "How high is the ceiling?", ["Under 7 feet", "7 to 8 feet", "8 to 9 feet", "Over 9 feet", "Not sure"]],
    ["floor", "What's on the floor now?", ["Concrete", "Carpet", "Wood or laminate", "Tile", "Rubber or gym floor", "Not sure"]],
    ["access", "Anything tricky about getting it in?", ["Nope, easy access", "A flight of stairs", "Tight hallway or doorway", "Elevator building", "Not sure"]]] },
  { t: "Budget and timing", p: "A ballpark keeps me from wasting your time.", f: [
    ["budget", "What do you want to spend?", ["Under $1,000", "$1,000 to $2,500", "$2,500 to $5,000", "$5,000 to $10,000", "$10,000 to $20,000", "Over $20,000", "Help me figure it out"]],
    ["when", "When do you want it?", ["As soon as possible", "In the next month", "1 to 3 months", "3 to 6 months", "Just looking for now"]],
    ["setup", "Want help with delivery and setup?", ["Yes, do it all for me", "Deliver it, I'll put it together", "I'll pick it up", "Not sure"]],
    ["matters", "What matters most?", ["Best value", "Lasts forever", "Takes up less space", "Quiet", "Screens, classes and apps", "Looks great"]]] },
  { t: "Where should I send your ideas?", p: "I'll look at your answers and get back to you myself.", contact: 1 },
];
let H, step = 0, A = { pics: [] }, sent = false;
const $ = (s, r) => r.querySelector(s);

function draw() {
  const r = document.getElementById("lb-gear"), s = STEPS[step], esc = H.esc;
  if (sent) {
    r.innerHTML = `<div class="pad lbq"><div class="lbdark"><h2 tabindex="-1">Got it, ${esc(A.name.split(" ")[0])}.</h2><p>Your answers are on their way to me. I'll reach out with a few ideas that fit your space and your budget.</p><div class="lbrow"><button class="lbgo" type="button" data-open="build">Build a workout for now</button><button class="lbbtn" type="button" data-new>Start another</button></div></div></div>`;
    $("[data-new]", r).onclick = () => { sent = false; step = 0; A = { pics: [] }; draw(); }; $("h2", r).focus(); return;
  }
  r.innerHTML = `<div class="pad"><div class="lbbar" role="img" aria-label="Step ${step + 1} of ${STEPS.length}"><i style="width:${((step + 1) / STEPS.length) * 100}%"></i></div><p class="rmtip">Step ${step + 1} of ${STEPS.length}</p><h2 tabindex="-1">${s.t}</h2><p>${s.p}</p><form class="lbf" novalidate>
    ${s.pics ? `<div class="gfgrid">${GEAR.map(([k, n, b]) => `<label><input type="checkbox" value="${k}"${A.pics.includes(k) ? " checked" : ""}><img src="gear/${k}.jpg" alt="" width="280" height="280"><b>${n}</b><span>${b}</span></label>`).join("")}</div><label class="lbck gfno"><input type="checkbox" value="help"${A.pics.includes("help") ? " checked" : ""}><span><b>Not sure yet.</b> Help me pick.</span></label>` : ""}
    ${s.f ? `<div class="gfq">${s.f.map(([k, q, o]) => `<label>${q}<select name="${k}"><option value="">Pick one</option>${o.map((x) => `<option${A[k] === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div>` : ""}
    ${s.contact ? `<div class="gfq"><label>Name<input name="name" autocomplete="name" maxlength="80" value="${esc(A.name || "")}"></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" value="${esc(A.email || "")}"></label><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="30" value="${esc(A.phone || "")}"></label><label>ZIP code<input name="zip" inputmode="numeric" autocomplete="postal-code" maxlength="10" value="${esc(A.zip || "")}"></label><label>Best way to reach you<select name="reach">${["Email", "Text", "Phone call"].map((x) => `<option${A.reach === x ? " selected" : ""}>${x}</option>`).join("")}</select></label></div><label style="margin-top:14px">Anything else I should know?<textarea name="note" rows="3" maxlength="1000" placeholder="A model you like, a sore knee, a surprise party date">${esc(A.note || "")}</textarea></label><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;min-height:0"><p class="rmtip">This goes to Cayd Bloomquist at Johnson Fitness, who will use it to contact you about equipment. No spam.</p>` : ""}
    <p class="lberr" role="alert"></p><div class="lbrow"><button class="lbgo">${s.contact ? "Send it to Cayd" : "Next"}</button>${step ? `<button class="lblink" type="button" data-b>Back</button>` : ""}</div></form></div>`;
  const f = $("form", r), err = $(".lberr", r);
  const keep = () => { if (s.pics) A.pics = [...f.querySelectorAll("input:checked")].map((x) => x.value); else for (const e of f.elements) if (e.name) A[e.name] = e.value.trim(); };
  f.onchange = keep; if ($("[data-b]", r)) $("[data-b]", r).onclick = () => { keep(); step--; draw(); };
  f.onsubmit = (ev) => {
    ev.preventDefault(); keep(); err.textContent = "";
    const bad = (m, el) => { err.textContent = m; el?.focus(); };
    if (s.pics && !A.pics.length) return bad("Pick at least one, or check \"Not sure yet.\"", $("input", f));
    if (s.f) { const e = [...f.elements].find((x) => x.name && !x.value); if (e) return bad("Pick an answer for each one. \"Not sure\" is fine.", e); }
    if (s.contact) {
      if (A.website) return; if (A.name.length < 2) return bad("Please enter your name.", f.elements.name);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(A.email)) return bad("Please enter a valid email.", f.elements.email);
      if (!/^\d{5}(-\d{4})?$/.test(A.zip)) return bad("Please enter a 5-digit ZIP code.", f.elements.zip);
      if (A.reach !== "Email" && A.phone.replace(/\D/g, "").length < 10) return bad("Add your phone number so I can reach you that way.", f.elements.phone);
      return send(f, err);
    }
    step++; draw();
  };
  if (r.dataset.on) { r.scrollTop = 0; $("h2", r).focus({ preventScroll: true }); } r.dataset.on = 1;
}
export function message() {
  const m = { Name: A.name, email: A.email, Phone: A.phone || "Not given", "Best way to reach": A.reach, ZIP: A.zip, "Interested in": A.pics.map((k) => (k === "help" ? "Not sure, wants help picking" : GEAR.find((g) => g[0] === k)[1])).join(", ") };
  for (const s of STEPS) for (const [k, q] of s.f || []) m[q] = A[k];
  m["Anything else"] = A.note || "Nothing added"; return m;
}
async function send(f, err) {
  const b = $(".lbgo", f); b.disabled = true; b.textContent = "Sending (a few seconds)...";
  try {
    try {
      if (H.demo) { window.gearSent = message(); if (H.demo === "fail") throw new Error("demo"); }
      else {
      const stop = new AbortController(); setTimeout(() => stop.abort(), 15000);
      const x = await fetch("https://formsubmit.co/ajax/" + TO, { method: "POST", signal: stop.signal, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ _subject: `Gym gear request: ${A.budget}, ${A.when.toLowerCase()}`, _template: "table", ...message() }) });
      const j = await x.json().catch(() => ({})); if (!x.ok || String(j.success) !== "true") throw new Error(j.message || x.status);
      }
    } catch (e) {
      // The email service is down or not switched on yet: keep the request in Cayd's portal so it isn't lost.
      console.warn("gear email", e); const m = message();
      await H.backup({ name: A.name, email: A.email.toLowerCase(), phone: A.phone, goals: `Gym gear request: ${m["Interested in"]}. ${A.budget}, ${A.when.toLowerCase()}.`.slice(0, 300), parqYes: false, summary: ["Plan: Gym gear request (not a coaching sign-up)", ...Object.entries(m).map(([k, v]) => `${k}${/[?]$/.test(k) ? "" : ":"} ${v}`)].join("\n").slice(0, 8000), status: "new" });
    }
    sent = true; draw();
  } catch (e) {
    console.warn("gear", e); b.disabled = false; b.textContent = "Send it to Cayd";
    const body = Object.entries(message()).map(([k, v]) => `${k}: ${v}`).join("\n");
    err.innerHTML = `That didn't send. Try again, or <a href="mailto:${TO}?subject=${encodeURIComponent("Gym gear request")}&body=${encodeURIComponent(body)}">email it to me</a>. Your answers are filled in.`;
  }
}
export function init(h) { H = h; return { open: draw, pick(k) { if (!sent && step === 0 && k && !A.pics.includes(k)) A.pics.push(k); draw(); } }; }
