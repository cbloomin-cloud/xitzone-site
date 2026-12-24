// Program page: a short form and waiver checkbox, then week 1, then the option to buy all 12 weeks.
// Saves to Firestore "leads": anyone can add one, only Cayd can read them. Add ?demo to test without sending.
import { TEASERS } from "./teasers.js?v=3";
import { PRICE, BUY } from "./shop.js?v=2";
import { esc, week, warmup, notes, peek } from "./view.js?v=3";
import { VERSION, ACK, fullText } from "../waiver/text.js";
import { FIREBASE, NOTIFY_EMAIL } from "../portal/config.js";
const slug = document.querySelector("main").dataset.slug, t = TEASERS.find((x) => x.id === slug), box = document.getElementById("gate");
const demo = new URLSearchParams(location.search).has("demo"), KEY = "xz_week1_" + VERSION;
const has = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]").includes(slug); } catch (e) { return false; } };
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify([...new Set([...JSON.parse(localStorage.getItem(KEY) || "[]"), slug])])); } catch (e) {} };

function buy() {
  const url = BUY[slug];
  return `<div class="buy no-print"><h2 class="display">Get all 12 weeks: ${PRICE}</h2><p>The full ${esc(t.title)} program. One payment, yours to keep.</p><ul>${t.inside.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${url ? `<a class="btn btn-primary" href="${esc(url)}">Buy the full program</a>` : `<b>Coming soon.</b>`}</div>`;
}
function show() {
  box.innerHTML = `<p class="no-print" style="margin-bottom:22px"><button class="btn btn-ghost" id="print" type="button">Print or save as PDF</button></p>${week(t.weeks[0], 1)}${buy()}${warmup()}${notes(t)}`;
  document.getElementById("print").onclick = () => print();
}
function form() {
  box.innerHTML = `<form class="card gate-card" id="gf" novalidate><div class="eyebrow">Free</div><h2 class="display">Get week 1 free</h2><p>Tell me where to follow up and week 1 opens right here.</p>
  <label class="f">Name<input name="name" type="text" autocomplete="name" maxlength="80" required></label>
  <label class="f">Email<input name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" required></label>
  <label class="f">Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label>
  <input class="hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
  <details><summary>Read the training waiver</summary><div class="wtxt" tabindex="0"></div></details>
  <label class="c"><input name="agree" type="checkbox"><span></span></label>
  <p class="gate-err" role="alert"></p><button class="btn btn-primary" type="submit">Open week 1</button>
  <p class="note">Cayd may email you about your training. Reply "stop" any time and he won't.</p></form>`;
  const f = document.getElementById("gf"), el = f.elements, err = f.querySelector(".gate-err"), b = f.querySelector("button");
  f.querySelector(".wtxt").textContent = fullText(); f.querySelector(".c span").textContent = `I agree to the training waiver above. ${ACK}`;
  const fail = (m, i) => { err.textContent = m; i?.focus(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = "";
    const name = el.name.value.trim(), email = el.email.value.trim().toLowerCase();
    if (el.website.value) return;
    if (name.length < 2) return fail("Please enter your name.", el.name);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please enter a valid email.", el.email);
    if (!el.agree.checked) return fail("Please read the waiver and check the box.", el.agree);
    b.disabled = true; b.textContent = "Opening…";
    try { await send({ name, email, phone: el.phone.value.trim(), program: slug, agreed: true, version: VERSION }); remember(); show(); document.getElementById("get").scrollIntoView({ behavior: "instant" }); }
    catch (x) { console.warn(x); fail("That didn't go through. Check your connection and try again."); b.disabled = false; b.textContent = "Open week 1"; }
  };
}
async function send(x) {
  if (demo) { const K = "xz_portal_demo_v1", d = JSON.parse(localStorage.getItem(K) || "null"); if (d) { (d.leads ||= {})["d" + Date.now()] = { ...x, created: Date.now() }; localStorage.setItem(K, JSON.stringify(d)); } return; }
  const V = "10.12.2", [{ initializeApp }, F] = await Promise.all([import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`), import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-lite.js`)]);
  await F.addDoc(F.collection(F.getFirestore(initializeApp(FIREBASE, "lead" + Date.now())), "leads"), { ...x, created: F.serverTimestamp() });
  fetch(`https://formsubmit.co/ajax/${NOTIFY_EMAIL}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ _subject: "Someone opened a free week 1", _template: "box", message: "Open the portal to see who:\nhttps://www.xitzone.com/portal/#/signups" }) }).catch(() => {});
}
const look = document.getElementById("peek");
look.firstElementChild.innerHTML = `<div class="eyebrow">Look inside</div><h2 class="display">See what you'd be doing</h2>${peek(t, `<a class="btn btn-primary" href="#get">${has() ? "Go to week 1" : "Open all of week 1 free"}</a>`)}`;
look.hidden = false;
has() ? show() : form();
if (["#get", "#peek"].includes(location.hash)) document.getElementById(location.hash.slice(1)).scrollIntoView({ behavior: "instant" });
