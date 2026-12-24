// The signing page. Saves to Firestore "waivers": anyone can add one, only Cayd can open them, nobody can edit them.
// Add ?demo to practice without sending anything.
import { VERSION, TITLE, INTRO, SECTIONS, ACK, fullText } from "./text.js";
import { printCopy } from "./copy.js";
import { FIREBASE, NOTIFY_EMAIL } from "../portal/config.js";
import { PRICE, BUY, OFF, FIRST, sentBy, payLink, WARP } from "../coaching/plan.js?v=4";
const $ = (s) => document.querySelector(s), f = $("#f"), el = f.elements, demo = new URLSearchParams(location.search).has("demo");
$("#demo").hidden = !demo; $("#ack").textContent = ACK;

const add = (p, t, s, c = "") => { const e = document.createElement(t); e.textContent = s; e.className = c; p.append(e); return e; };
add($("#paper"), "p", TITLE, "first"); add($("#paper"), "p", INTRO);
SECTIONS.forEach(([h, b], i) => { const s = add($("#paper"), "section", "", h === "Release of liability" ? "rel" : ""); add(s, "h3", `${i + 1}. ${h}`); add(s, "p", b); });

/* signature: drawn, or typed for anyone who can't draw */
const cv = $("#pad"), g = cv.getContext("2d"); let ink = 0, last = null, typed = false;
const wipe = () => { g.clearRect(0, 0, 900, 300); ink = 0; $("#hint").hidden = typed; };
const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * 900) / r.width, ((e.clientY - r.top) * 300) / r.height]; };
cv.onpointerdown = (e) => { if (typed) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); last = at(e); $("#hint").hidden = true; };
cv.onpointermove = (e) => {
  if (!last) return;
  g.strokeStyle = "#10131f"; g.lineWidth = 6; g.lineCap = g.lineJoin = "round";
  for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(q); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); ink += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; }
};
cv.onpointerup = cv.onpointercancel = () => { last = null; if (!ink) $("#hint").hidden = false; };
const drawName = () => { wipe(); const n = el.name.value.trim(); if (!n) return; let s = 110; do { g.font = `italic ${s}px "Snell Roundhand","Segoe Script","Dancing Script",cursive`; s -= 4; } while (g.measureText(n).width > 820 && s > 20); g.fillStyle = "#10131f"; g.fillText(n, 40, 215); ink = 999; };
$("#type").onclick = () => { if (!typed && !el.name.value.trim()) { fail("Enter your full name first, then tap Type it instead.", el.name); return; } typed = !typed; $("#type").textContent = typed ? "Draw it instead" : "Type it instead"; $("#err").textContent = ""; typed ? drawName() : wipe(); };
$("#clear").onclick = () => { typed = false; $("#type").textContent = "Type it instead"; wipe(); };
el.name.oninput = () => typed && drawName();
el.minor.onchange = () => { $("#childrow").hidden = !el.minor.checked; };

function fail(msg, field) { $("#err").textContent = msg; field?.focus(); return false; }
function ok() {
  if (el.name.value.trim().length < 3) return fail("Please enter your full name.", el.name);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.email.value.trim())) return fail("Please enter a valid email.", el.email);
  if (el.minor.checked && el.child.value.trim().length < 3) return fail("Please enter the child's full name.", el.child);
  if (ink < 120) return fail("Please sign in the white box.", $("#type"));
  if (!el.agree.checked) return fail("Please check the box to agree.", el.agree);
  return true;
}
async function send(x) {
  if (demo) { const K = "xz_portal_demo_v1", d = JSON.parse(localStorage.getItem(K) || "null"); if (d) { (d.waivers ||= {})[x.id] = { ...x }; localStorage.setItem(K, JSON.stringify(d)); } return; }
  const V = "10.12.2", [{ initializeApp }, F] = await Promise.all([import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`), import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-lite.js`)]);
  const { id, created, ...data } = x, ref = F.doc(F.collection(F.getFirestore(initializeApp(FIREBASE, id)), "waivers"), id);
  await F.setDoc(ref, { ...data, created: F.serverTimestamp() });
  // The email only says that one came in. The details stay behind Cayd's login.
  fetch(`https://formsubmit.co/ajax/${NOTIFY_EMAIL}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ _subject: "New signed waiver", _template: "box", message: "Open the portal to see it:\nhttps://www.xitzone.com/portal/#/signups" }) }).catch(() => {});
}
let signed = null;
f.onsubmit = async (e) => {
  e.preventDefault(); $("#err").textContent = ""; if (!ok()) return;
  const b = $("#go"); b.disabled = true; b.textContent = "Saving…";
  const x = { id: [...crypto.getRandomValues(new Uint8Array(10))].map((n) => n.toString(16).padStart(2, "0")).join(""), name: el.name.value.trim(), email: el.email.value.trim().toLowerCase(), child: el.minor.checked ? el.child.value.trim() : "", sig: cv.toDataURL("image/png"), typed, agreed: true, version: VERSION, text: fullText(), created: Date.now() };
  try { await send(x); signed = x; try { sessionStorage.removeItem("xz_coach_who"); } catch (e) {} $("#sign").hidden = true; $("#done").hidden = false; scrollTo(0, 0); $("#dh").focus(); }
  catch (err) { console.warn(err); fail("That didn't save. Check your connection and tap Sign again."); b.disabled = false; b.textContent = "Sign the waiver"; }
};
/* Came here from the coaching sign-up: fill in their name and email, and offer payment once they've signed. */
const next = new URLSearchParams(location.search).get("next"), warp = next === "warp" && WARP.BUY, coaching = next === "coaching" && BUY;
if (coaching || warp) {
  try { const [n, m] = JSON.parse(sessionStorage.getItem("xz_coach_who") || "[]"); if (n) el.name.value = n; if (m) el.email.value = m; } catch (e) {}
  $("#price").textContent = warp ? WARP.PRICE : PRICE; $("#paygo").href = warp || BUY; if (warp) { $("#paygo").textContent = "Start WARP"; $("#what").textContent = "start WARP"; $("#per").textContent = ", one payment for all 6 weeks."; $("#bill").textContent = "It's a one-time charge. Nothing renews. Full refund before week 1 is delivered, no refunds after that."; } $("#pay").hidden = false; $("#save").classList.add("alt");
  $("#dh").textContent = "Waiver signed"; $("#dnote").textContent = "Cayd has your signed waiver.";
  sentBy().then((r) => {
    if (!r || warp) return;
    $("#paygo").href = payLink(r); $("#price").textContent = FIRST;
    $("#per").textContent = ` for your first month ($${OFF} off, thanks to ${r.name}), then ${PRICE} a month. You can cancel anytime.`;
  });
}
$("#save").onclick = () => printCopy(signed);
