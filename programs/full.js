// The paid program. Stripe sends buyers here with a private key after the #. Without the right key the database returns nothing.
import { esc, week, warmup, notes, guide, swaps } from "./view.js?v=3";
import { FIREBASE } from "../portal/config.js";
const box = document.getElementById("gate"), id = location.hash.slice(1);
const no = (m) => { box.innerHTML = `<h2 class="display">We couldn't open your program</h2><p>${m}</p>`; };
(async () => {
  if (!/^[a-z0-9-]+_[0-9a-f]{32}$/.test(id)) return no(`Use the link you got right after paying. Lost it? Email caydrick@xitzone.com with your receipt.`);
  try {
    const V = "10.12.2", [{ initializeApp }, F] = await Promise.all([import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`), import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore-lite.js`)]);
    const s = await F.getDoc(F.doc(F.getFirestore(initializeApp(FIREBASE)), "fullprograms", id));
    if (!s.exists()) return no(`This link isn't active. Email caydrick@xitzone.com with your receipt and Cayd will sort it out.`);
    const t = s.data(); document.title = `${t.title} | Xitzone`;
    box.innerHTML = `<div class="eyebrow">Your full program</div><h1 class="display" style="font-size:clamp(2.6rem,8vw,4.6rem);margin:10px 0 16px">${esc(t.title)}</h1><div class="card no-print" style="margin-bottom:30px"><h3>Save this now</h3><p>This page is your copy. Save it as a PDF or bookmark it so you can open it at the gym.</p><p style="margin-top:14px"><button class="btn btn-primary" id="print" type="button">Print or save as PDF</button></p></div>${guide(t)}${notes(t)}${swaps(t)}${warmup()}<div class="jump no-print"><b>Go to week</b>${t.weeks.map((_, i) => `<button type="button" data-w="${i}">${i + 1}</button>`).join("")}</div>${t.weeks.map((w, i) => week(w, i + 1)).join("")}<p class="disclaimer">General fitness education, not medical advice. Check with a healthcare provider before starting, stop anything that causes pain, and scale every movement to your level.</p>`;
    document.getElementById("print").onclick = () => print();
    const wk = box.querySelectorAll(".wk-block");
    box.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => wk[b.dataset.w].scrollIntoView({ behavior: "instant" })));
  } catch (e) { console.warn(e); no("Check your connection and refresh the page."); }
})();
