// Xitzone coaching portal: one coach (Cayd), a handful of online clients.
import { createStore } from "./store.js?v=10";
import { TEMPLATES, WARMUP, COOLDOWN } from "./templates.js?v=2";
import { COACH_EMAIL, SITE_URL } from "./config.js";
import { VERSION, fullText } from "../waiver/text.js";
import { printCopy, signedAt } from "../waiver/copy.js";
const WAIVER_URL = new URL("../waiver/", SITE_URL).href;

/* ------------------------------------------------------------------ helpers */
const app = document.getElementById("app");
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const toDate = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const fmt = (s, opts = { month: "short", day: "numeric" }) => (s ? toDate(s).toLocaleDateString(undefined, opts) : "");
const fmtLong = (s) => fmt(s, { weekday: "short", month: "short", day: "numeric" });
const nextMonday = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return iso(d); };
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "there";
const num = (v) => { const n = parseFloat(String(v).replace(/[^\d.\-]/g, "")); return Number.isFinite(n) ? n : null; };
// The whole value is checked, not just the start: anything after the picture data could carry code into Cayd's login.
const safeImg = (src) => (typeof src === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) ? src : "");

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}
function authError(e) {
  const c = e?.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "That email and password don't match.";
  if (c.includes("email-already-in-use")) return "That email already has an account. Sign in instead.";
  if (c.includes("weak-password")) return "Use a password with at least 8 characters.";
  if (c.includes("invalid-email")) return "That doesn't look like an email address.";
  if (c.includes("too-many-requests")) return "Too many tries. Wait a few minutes and try again.";
  if (c.includes("popup-blocked")) return "Your browser blocked the Google window. Allow pop-ups, or use your email.";
  if (c.includes("popup-closed") || c.includes("cancelled-popup")) return "Google sign-in was closed. Try again, or use your email.";
  if (c.includes("invalid-action-code") || c.includes("expired-action-code")) return "That link was already used or has expired. Send a new one.";
  if (c.includes("network")) return "No connection. Check your internet and try again.";
  if (c.includes("permission-denied")) return "You don't have access to that.";
  return e?.message || "Something went wrong. Try again.";
}
// "4 x 6 @ RPE 7" -> {sets:4, reps:"6"}
function parseRx(rx) {
  const m = String(rx || "").match(/(\d+)\s*[x×]\s*([\d\-–]+(?:\s*\/\s*\w+)?)/i);
  if (!m) return { sets: 1, reps: "" };
  return { sets: Math.min(10, +m[1]), reps: m[2].replace(/\s+/g, "") };
}
function weekInfo(c) {
  if (!c?.startDate) return { w: 1, before: false, done: false, day: 0 };
  const d = daysBetween(c.startDate, today());
  if (d < 0) return { w: 1, before: true, until: -d, done: false, day: 0 };
  const n = weekCount(c);
  return { w: Math.min(n, Math.floor(d / 7) + 1), before: false, done: d >= n * 7, day: d };
}
const programWeeks = (c) => c?.program?.weeks || [];
const weekCount = (c) => programWeeks(c).length || 8;

// Emails go through an outside service, so they only say who did what. The details stay behind the login.
const ping = (kind) => store.notify(kind);

/* ------------------------------------------------------------------ state + boot */
let bk = null;                      // booking hours and policy, when Cayd has set them
let store, user = null, me = null; // me = signed-in client's doc
let guard = null;                   // returns a message when the page has unsaved edits
let renderId = 0;

let unwatch = null;                 // stops the live message listener when you leave the page
window.addEventListener("hashchange", () => {
  if (guard) { const m = guard(); if (m && !confirm(m)) { history.replaceState(null, "", guard.hash); return; } }
  guard = null; render();
});
window.addEventListener("beforeunload", (e) => { if (guard && guard()) { e.preventDefault(); e.returnValue = ""; } });

(async function boot() {
  if (window.top !== window.self) { app.innerHTML = `<div class="empty"><a href="${SITE_URL}" target="_blank" rel="noopener">Open the portal</a></div>`; return; } // never run inside someone else's page
  try { store = await createStore(); }
  catch (e) { app.innerHTML = `<div class="empty">Couldn't load the portal. Check your connection and refresh.</div>`; return; }
  if (store.mode === "demo") {
    $("#demo-band").hidden = false;
    $("#demo-reset").onclick = (e) => { e.preventDefault(); localStorage.removeItem("xz_portal_demo_v1"); sessionStorage.clear(); location.reload(); };
    await loadTemplates(); if (!store.seeded) await seedDemo();
  }
  if (store.isLink(location.href)) await finishLink(location.href);
  store.onAuth(async (u) => { user = u; me = null; if (u && /^#\/?join(\/|$)/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); await render(); });
})();

// The full programs live in the database, not in the site's public files.
async function loadTemplates() {
  if (TEMPLATES.length) return;
  const seen = new Set(); for (const { id, slug, ...t } of await store.listTemplates()) { const k = slug || id; if (!seen.has(k)) { seen.add(k); TEMPLATES.push({ ...t, id: k }); } }
  TEMPLATES.sort((a, b) => a.title.localeCompare(b.title));
}

/* ------------------------------------------------------------------ router */
async function render() {
  const id = ++renderId;
  const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  document.body.className = "";
  if (unwatch) { unwatch(); unwatch = null; }
  app.oninput = app.onchange = app.onclick = null;
  window.scrollTo(0, 0);
  if (!user) return showAuth();
  if (!user.verified) return showVerify();
  try {
    if (user.isCoach) {
      document.body.classList.add("coach");
      await loadTemplates().catch((e) => console.warn("programs", e)); if (id !== renderId) return;
      nav([["#/", "Clients", !parts[0] || parts[0] === "c"], ["#/schedule", "Schedule", parts[0] === "schedule"], ["#/signups", "Sign-ups", parts[0] === "signups"], ["#/library", "Library", parts[0] === "library"]], true);
      if (parts[0] === "schedule") return await coachSchedule(id);
      if (parts[0] === "importcal") return await coachImportCal(parts[1] || "", id);
      if (parts[0] === "import") return await coachImport(parts[1] || "", id);
      if (parts[0] === "signups") return await coachSignups(id);
      if (parts[0] === "library") return await coachLibrary(id);
      if (parts[0] === "c" && parts[1] && parts[2] === "w") return await workoutBuilder(parts[1], parts[3], id);
      if (parts[0] === "c" && parts[1]) return await coachClient(parts[1], parts[2] || "calendar", id, parts[3]);
      return await coachHome(id);
    }
    document.body.classList.add("client");
    if (!me) { me = await store.getClient(user.email); bk = me ? await store.getBooking().catch(() => null) : null; }
    if (id !== renderId) return;
    if (!me) return noAccount();
    nav([["#/", "Today", !parts[0] || ["week", "s", "w", "cal"].includes(parts[0])], ...(bk?.on ? [["#/book", "Book", parts[0] === "book"]] : []), ["#/chat", "Messages", parts[0] === "chat"], ["#/checkin", "Check-in", parts[0] === "checkin"], ["#/progress", "Progress", parts[0] === "progress"]], true);
    if (parts[0] === "w") return await workoutPage(parts[1], id);
    if (parts[0] === "cal") return await clientCalendar(+parts[1] || 0, id);
    if (parts[0] === "book" && bk?.on) return await bookPage(id);
    if (parts[0] === "chat") return await chatPage(user.email, app, "client", me.name, id);
    if (parts[0] === "week") return clientWeek(+parts[1] || weekInfo(me).w);
    if (parts[0] === "s") return await sessionPage(me, +parts[1], +parts[2], id);
    if (parts[0] === "checkin") return await checkinPage(id);
    if (parts[0] === "progress") return await progressPage(user.email, app, id, true);
    await clientHome(id);
    if (id === renderId) { installCard(); await sessionCard(id); }
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty"><p>${esc(authError(e))}</p><p style="margin-top:14px"><a class="btn btn-ghost btn-sm" href="#/">Back</a></p></div>`;
  }
}

const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/></svg>';
const ICONS = {
  Book: CLOCK, Schedule: CLOCK,
  Today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/></svg>',
  "Check-in": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8 2v4M16 2v4M8.5 13l2.5 2.5 5-5"/></svg>',
  Messages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h16v12H10l-5 4v-4H4z"/></svg>',
  Clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.5-7 8-7s8 2 8 7"/></svg>',
  "Sign-ups": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 13l3-9h12l3 9v7H3zM3 13h5l1.500 3h5l1.500-3h5"/></svg>',
  Library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h5v16H4zM9 4h5v16H9zM15 5l4-1 3 15-4 1z"/></svg>',
  Progress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 20h18M5 16l5-5 4 3 6-7"/></svg>',
};
// Signing out wipes half-finished workouts from this device, so nothing is left on a shared phone.
function leaveNoTrace() {
  try {
    const keys = Object.keys(localStorage), drafts = keys.filter((k) => k.startsWith("xz_draft_"));
    if (drafts.length && !confirm("You have a workout that isn't saved yet. Sign out and lose it?")) return false;
    [...drafts, ...keys.filter((k) => k.startsWith("xz_seen_"))].forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
  return true;
}
function nav(items, withTabs = false) {
  $("#topnav").innerHTML = items.map(([h, t, on]) => `<a class="tablink${on ? " on" : ""}" href="${h}">${t}</a>`).join("") + `<button id="signout">Sign out</button>`;
  $("#signout").onclick = async () => { if (guard && guard() && !confirm(guard())) return; if (!leaveNoTrace()) return; guard = null; location.hash = ""; await store.signOut(); };
  const tb = $("#tabbar");
  tb.hidden = !withTabs;
  tb.innerHTML = withTabs ? items.map(([h, t, on]) => `<a class="${on ? "on" : ""}" href="${h}">${ICONS[t] || ""}${t}</a>`).join("") : "";
}

/* ------------------------------------------------------------------ auth screens */
const mem = { get: (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const isEmail = (e) => /^\S+@\S+\.\S+$/.test(e);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function invitedEmail() {
  const m = location.hash.match(/^#\/?join\/(.+)$/);
  let e = ""; try { e = m ? decodeURIComponent(m[1]) : new URLSearchParams(location.search).get("invite") || ""; } catch (x) {}
  return isEmail(e) ? e.toLowerCase() : "";
}
let googleOn = null; // checked once, then remembered for this visit
let authStep = 0;    // drops slow answers from a screen that's gone

// One screen for new and returning clients: Google, or an email. A password is only asked for when it has to be.
function showAuth() {
  $("#topnav").innerHTML = ""; $("#tabbar").hidden = true;
  if (store.mode === "demo") return demoAuth();
  const invite = invitedEmail();
  if (!invite && mem.get("xz_how") === "pw") return passwordStep(mem.get("xz_email"), false);
  const step = ++authStep;
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">Xitzone coaching</div>
    <h1 class="display">${invite ? "Cayd saved you a spot" : "Let's train"}</h1>
    <p class="muted" style="margin-bottom:22px">${invite ? "Your training is ready. Confirm your email and you're in." : "New or returning, start here. Use the email Cayd has for you."}</p>
    <div class="card">
      <div id="gbox" hidden><button class="btn btn-google btn-block" id="google" type="button">${GOOGLE_G} Continue with Google</button><div class="or"><span>or</span></div></div>
      <form id="af" novalidate>
        <label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" value="${esc(invite || mem.get("xz_email"))}"></label>
        <div class="err" id="aerr" role="alert"></div>
        <button class="btn btn-primary btn-block" type="submit">Continue</button>
      </form>
    </div>
    <div class="switch"><button id="usepw" type="button">Use a password instead</button></div>
  </div>`;
  const f = $("#af"), err = $("#aerr");
  $("#usepw").onclick = () => passwordStep(f.email.value.trim(), !!invite);
  const showG = () => { const g = $("#gbox"); if (g && googleOn && step === authStep) g.hidden = false; };
  if (googleOn === null) store.googleReady().then((ok) => { googleOn = ok; showG(); }); else showG();
  $("#google").onclick = async () => { err.textContent = ""; try { await store.signInGoogle(f.email.value.trim()); mem.set("xz_how", ""); } catch (e) { err.textContent = authError(e); } };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const email = f.email.value.trim().toLowerCase(), btn = $("button[type=submit]", f);
    if (!isEmail(email)) return (err.textContent = "Enter your email.");
    err.textContent = ""; btn.disabled = true; mem.set("xz_email", email);
    try { await store.sendLink(email); if (step === authStep) linkSent(email, !!invite); }
    catch (ex) {
      if (step !== authStep) return;
      const c = ex?.code || "";
      if (c.includes("invalid-email") || c.includes("network")) { err.textContent = authError(ex); btn.disabled = false; return; }
      passwordStep(email, !!invite); // links are off, or today's limit is used up
    }
  };
}
const GOOGLE_G = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.500c0-1.600-.1-2.700-.4-4H24v7.300h12.100c-.2 2-1.600 5-4.500 7l6.900 5.300C42.600 36.300 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-6.900-5.400c-1.800 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7.100 5.500C8 41 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.500 28.400c-.5-1.400-.7-2.900-.7-4.400s.3-3 .7-4.400l-7.100-5.500C2.900 17.100 2 20.400 2 24s.9 6.900 2.400 9.900z"/><path fill="#EA4335" d="M24 10.500c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.200 29.900 2 24 2 15.400 2 8 7 4.400 14.100l7.100 5.500c1.800-5.300 6.700-9.100 12.500-9.100z"/></svg>';

function passwordStep(email, isNew) {
  ++authStep;
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">Xitzone coaching</div>
    <h1 class="display">${isNew ? "Pick a password" : "Welcome back"}</h1>
    <p class="muted" style="margin-bottom:22px">${isNew ? "8 characters or more. Your phone can save it for you." : "Sign in to see your training."}</p>
    <form id="af" class="card" novalidate>
      <label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" value="${esc(email)}"></label>
      <label class="f"><span>Password</span><span class="pwrow"><input class="in" type="password" name="pw" autocomplete="${isNew ? "new-password" : "current-password"}"><button type="button" id="eye">Show</button></span></label>
      <div class="err" id="aerr" role="alert"></div>
      <button class="btn btn-primary btn-block" type="submit">${isNew ? "Create my account" : "Sign in"}</button>
    </form>
    <div class="switch">${isNew ? `Been here before? <button data-m="in" type="button">Sign in</button>` : `First time? <button data-m="up" type="button">Create your account</button> &middot; <button data-m="reset" type="button">Forgot password?</button>`} &middot; <button data-m="back" type="button">Other ways in</button></div>
  </div>`;
  const f = $("#af"), err = $("#aerr"), btn = $("button[type=submit]", f);
  (email ? f.pw : f.email).focus({ preventScroll: true });
  $("#eye").onclick = () => { const s = f.pw.type === "password"; f.pw.type = s ? "text" : "password"; $("#eye").textContent = s ? "Hide" : "Show"; };
  $$("[data-m]").forEach((b) => (b.onclick = async () => {
    const m = b.dataset.m, e = f.email.value.trim();
    if (m === "in" || m === "up") return passwordStep(e, m === "up");
    if (m === "back") { mem.set("xz_how", ""); return showAuth(); }
    if (!isEmail(e)) return (err.textContent = "Enter your email first, then tap Forgot password.");
    try { await store.resetPassword(e); err.textContent = ""; toast("If that email has an account, a reset link is on its way."); } catch (ex) { err.textContent = authError(ex); }
  }));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const e = f.email.value.trim().toLowerCase(), pw = f.pw.value;
    if (!isEmail(e)) return (err.textContent = "Enter your email.");
    if (pw.length < 8) return (err.textContent = "Passwords here have at least 8 characters.");
    err.textContent = ""; btn.disabled = true;
    try {
      if (!isNew) await store.signIn(e, pw);
      else try { await store.signUp(e, pw); } catch (x) { if (!String(x?.code).includes("email-already-in-use")) throw x; await store.signIn(e, pw); }
      mem.set("xz_how", "pw"); mem.set("xz_email", e);
    } catch (ex) { err.textContent = authError(ex); btn.disabled = false; }
  };
}

function linkSent(email, isNew) {
  ++authStep;
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">Check your email</div>
    <h1 class="display">Tap the link</h1>
    <p class="muted">We sent a sign-in link to <b>${esc(email)}</b>. Open it on this phone and you're in. Check spam if you don't see it.</p>
    <details class="warm" style="margin-top:20px" ${standalone() ? "open" : ""}><summary>Using the home screen app?</summary>
      <p class="small muted" style="margin:8px 0">Press and hold the link in the email, copy it, then paste it here.</p>
      <form id="pl"><input class="in" name="u" aria-label="Sign-in link" placeholder="Paste the link" autocomplete="off"><div class="err" id="aerr" role="alert"></div><button class="btn btn-dark btn-sm" type="submit">Sign in</button></form></details>
    <div class="switch"><button id="again" type="button">Start over</button> &middot; <button id="usepw" type="button">Use a password instead</button></div>
  </div>`;
  $("#again").onclick = () => showAuth();
  $("#usepw").onclick = () => passwordStep(email, isNew);
  $("#pl").onsubmit = async (e) => {
    e.preventDefault(); const u = e.target.u.value.trim();
    if (!store.isLink(u)) return ($("#aerr").textContent = "That doesn't look like the sign-in link. Copy the whole thing.");
    try { await store.finishLink(email, u); } catch (ex) { $("#aerr").textContent = authError(ex); }
  };
}

// Runs when someone lands here from the emailed link.
async function finishLink(url) {
  const clean = () => history.replaceState(null, "", location.pathname);
  const go = async (email) => { await store.finishLink(email, url); mem.set("xz_email", email); mem.set("xz_how", ""); clean(); };
  const known = mem.get("xz_email");
  if (known) { try { return await go(known); } catch (e) { if (!/invalid-email/.test(e?.code || "")) { clean(); toast(authError(e)); return; } } }
  await new Promise((done) => {
    app.innerHTML = `<div class="auth"><div class="eyebrow">Almost in</div><h1 class="display">Which email?</h1><p class="muted" style="margin-bottom:22px">Type the email the link was sent to.</p>
    <form id="af" class="card" novalidate><label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="email"></label><div class="err" id="aerr" role="alert"></div><button class="btn btn-primary btn-block" type="submit">Continue</button></form></div>`;
    $("#af").onsubmit = async (e) => { e.preventDefault(); const m = e.target.email.value.trim().toLowerCase(); if (!isEmail(m)) return ($("#aerr").textContent = "Enter your email."); try { await go(m); done(); } catch (ex) { if (/action-code/.test(ex?.code || "")) { clean(); toast(authError(ex)); done(); } else $("#aerr").textContent = authError(ex); } };
  });
}

/* ------------------------------------------------------------------ put it on the phone */
let installEvt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (user && !user.isCoach && $(".hero")) installCard(); });
function installCard() {
  if (standalone() || mem.get("xz_noinstall") || $("#install")) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios && !installEvt) return;
  const el = document.createElement("div"); el.className = "card install"; el.id = "install";
  el.innerHTML = `<img src="icon-200.png" alt="" width="52" height="52"><div><b>Put Xitzone on your home screen</b><p class="small muted">${ios ? `Tap Share <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg> (it may be under •••), then <b>Add to Home Screen</b>. You'll sign in once more there.` : "Opens like an app. No app store needed."}</p>${installEvt ? `<button class="btn btn-primary btn-sm" id="doinstall" type="button">Add it</button>` : ""}</div><button class="x" id="noinstall" type="button" aria-label="Dismiss">×</button>`;
  ($(".hero") || app.lastElementChild)?.after(el);
  $("#noinstall").onclick = () => { mem.set("xz_noinstall", "1"); el.remove(); };
  if (installEvt) $("#doinstall").onclick = async () => { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === "accepted") el.remove(); };
}

function showVerify() {
  $("#topnav").innerHTML = `<button id="signout">Sign out</button>`; $("#signout").onclick = () => { if (leaveNoTrace()) store.signOut(); };
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">One more step</div>
    <h1 class="display">Confirm your email</h1>
    <p class="muted">We sent a link to <b>${esc(user.email)}</b>. Tap it, then come back here. Check spam if you don't see it.</p>
    <div class="row" style="margin-top:22px">
      <button class="btn btn-primary" id="done">I confirmed it</button>
      <button class="btn btn-quiet" id="resend">Send it again</button>
    </div>
    <div class="err" id="verr" style="margin-top:12px"></div>
  </div>`;
  $("#done").onclick = async () => { const u = await store.reloadUser(); if (u?.verified) { user = u; render(); } else $("#verr").textContent = "Not confirmed yet. Tap the link in the email first."; };
  const check = async () => { if (document.hidden || !$("#done")) return; document.removeEventListener("visibilitychange", check); const u = await store.reloadUser().catch(() => null); if (u?.verified) { user = u; render(); } else if ($("#done")) document.addEventListener("visibilitychange", check); };
  document.addEventListener("visibilitychange", check);
  $("#resend").onclick = async () => { try { await store.resendVerification(); toast("Sent. Check your inbox."); } catch (e) { $("#verr").textContent = authError(e); } };
}

function noAccount() {
  app.innerHTML = `<div class="auth"><div class="eyebrow">Almost there</div><h1 class="display">No program yet</h1>
  <p class="muted">There's no coaching account for <b>${esc(user.email)}</b> yet. If Cayd invited you with a different email, sign out and use that one. Otherwise reach out and Cayd will set you up.</p>
  <p style="margin-top:20px"><a class="btn btn-ghost" href="../index.html#contact">Contact Cayd</a></p></div>`;
}

function demoAuth() {
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">Xitzone coaching portal &middot; demo</div>
    <h1 class="display">Pick a view</h1>
    <p class="muted" style="margin-bottom:22px">Demo mode skips real logins. The live portal uses email and password.</p>
    <div class="stack">
      <button class="btn btn-dark btn-block" data-e="${esc(COACH_EMAIL)}">Enter as Cayd (coach)</button>
      <button class="btn btn-ghost btn-block" data-e="jordan@example.com">Enter as Jordan (client, week 4)</button>
      <button class="btn btn-ghost btn-block" data-e="sam@example.com">Enter as Sam (client, week 2)</button>
    </div>
  </div>`;
  $$("[data-e]").forEach((b) => (b.onclick = () => { location.hash = ""; store.signIn(b.dataset.e); }));
}

/* ------------------------------------------------------------------ client: today */
async function clientHome(id) {
  const [logs, checkins, workouts, msgs] = await Promise.all([store.listLogs(user.email), store.listCheckins(user.email), store.listWorkouts(user.email, true), store.listMessages(user.email)]);
  if (id !== renderId) return;
  if (workouts.length) return trainingHome(logs, checkins, workouts, msgs);
  const wi = weekInfo(me), weeks = programWeeks(me);
  const wk = weeks[wi.w - 1] || { days: [] };
  const doneSet = new Set(logs.filter((l) => l.done !== false && !l.wid).map((l) => `${l.week}-${l.day}`));
  const nextIdx = wk.days.findIndex((_, i) => !doneSet.has(`${wi.w}-${i}`));
  const weekDone = wk.days.filter((_, i) => doneSet.has(`${wi.w}-${i}`)).length;
  const totalPlanned = weeks.reduce((a, w) => a + w.days.length, 0);
  const totalDone = new Set(logs.filter((l) => l.done !== false && !l.wid).map((l) => `${l.week}-${l.day}`)).size;
  const lastCi = checkins[0];
  const ciDue = !lastCi ? (wi.day >= 0 && !wi.before) : daysBetween(lastCi.date, today()) >= 28;
  const nextCiDate = lastCi ? addDays(lastCi.date, 30) : today();

  let heroBody;
  if (!weeks.length) heroBody = `<h2>Your program is on the way</h2><p>Cayd is building it. You'll see it here as soon as it's ready.</p>`;
  else if (wi.before) heroBody = `<h2>Starts ${esc(fmtLong(me.startDate))}</h2><p>${wi.until} day${wi.until === 1 ? "" : "s"} to go. Look over week 1 so you know what's coming.</p><a class="btn btn-primary" href="#/week/1">Preview week 1</a>`;
  else if (wi.done) heroBody = `<h2>${weeks.length} weeks complete</h2><p>You finished the block. Do your check-in so Cayd can plan what's next.</p><a class="btn btn-primary" href="#/checkin">Do your check-in</a>`;
  else if (nextIdx === -1) heroBody = `<h2>Week ${wi.w} done</h2><p>Every session this week is logged. Recover well${wi.w < weeks.length ? `; week ${wi.w + 1} is next` : ""}.</p><a class="btn btn-primary" href="#/week/${wi.w}">Review the week</a>`;
  else heroBody = `<h2>${esc(wk.days[nextIdx].name)}</h2><p>${esc(wk.days[nextIdx].exercises.length)} exercises${wk.days[nextIdx].note ? " · " + esc(wk.days[nextIdx].note) : ""}</p><a class="btn btn-primary" href="#/s/${wi.w}/${nextIdx}">Start session</a>`;

  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">${esc(me.program?.title || "Your program")}</div><h1 class="display">Hey ${esc(firstName(me.name))}</h1></div></div>
  <div class="hero">
    <div class="eyebrow">${wi.before ? "Coming up" : `Week ${wi.w} of ${weeks.length || 8} · next session`}</div>
    ${heroBody}
    ${weeks.length ? `<div class="meter" title="${totalDone} of ${totalPlanned} sessions"><i style="width:${totalPlanned ? Math.round((totalDone / totalPlanned) * 100) : 0}%"></i></div><p class="small" style="margin-top:8px">${totalDone} of ${totalPlanned} sessions logged</p>` : ""}
  </div>
  ${ciDue ? `<a class="card" href="#/checkin" style="display:block;margin-top:14px;text-decoration:none;border-color:var(--accent)"><div class="spread"><div><div class="eyebrow">Monthly check-in</div><b>${lastCi ? "Your check-in is due" : "Do your first check-in"}</b><div class="small muted">Takes about 3 minutes. Cayd reviews every one.</div></div><span class="btn btn-primary btn-sm">Start</span></div></a>` : ""}
  ${weeks.length ? `
  <div class="spread" style="margin:26px 0 10px"><h2 class="display" style="font-size:1.6rem">This week</h2><span class="chip">${weekDone} / ${wk.days.length} done</span></div>
  ${sessionList(wi.w, wk, doneSet)}
  <div style="margin-top:22px"><div class="eyebrow" style="margin-bottom:8px">All weeks</div>${weekStrip(wi.w, wi.w, (n) => `#/week/${n}`, weeks.length)}</div>` : ""}
  ${me.goal ? `<div class="card" style="margin-top:22px"><div class="eyebrow">Your goal</div><p style="margin-top:6px">${esc(me.goal)}</p></div>` : ""}
  ${lastCi?.coachReply ? `<div class="card"><div class="eyebrow">Latest from Cayd</div><p style="margin-top:6px;white-space:pre-wrap">${esc(lastCi.coachReply)}</p></div>` : !ciDue && lastCi ? `<p class="small muted" style="margin-top:18px">Next check-in around ${esc(fmt(nextCiDate))}.</p>` : ""}`;
}

function weekStrip(active, now, href, n = 8) {
  return `<div class="weeks">${Array.from({ length: n }, (_, i) => i + 1).map((n) => `<a href="${href(n)}" class="${n === active ? "on" : ""} ${n === now ? "now" : ""}">W${n}</a>`).join("")}</div>`;
}
function sessionList(w, wk, doneSet) {
  if (!wk.days.length) return `<div class="empty">No sessions set for this week.</div>`;
  return wk.days.map((d, i) => {
    const done = doneSet.has(`${w}-${i}`);
    return `<a class="sess${done ? " done" : ""}" href="#/s/${w}/${i}"><div class="num">${done ? "✓" : i + 1}</div><div class="t"><b>${esc(d.name)}</b><span>${d.exercises.length} exercises${done ? " · logged" : ""}</span></div><span aria-hidden="true">›</span></a>`;
  }).join("");
}

async function clientWeek(w) {
  w = Math.max(1, Math.min(8, w));
  const logs = await store.listLogs(user.email);
  const wk = programWeeks(me)[w - 1] || { days: [], note: "" };
  const doneSet = new Set(logs.filter((l) => l.done !== false && !l.wid).map((l) => `${l.week}-${l.day}`));
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">${esc(me.program?.title || "")}</div><h1 class="display">Week ${w}</h1></div><a class="btn btn-quiet" href="#/">‹ Today</a></div>
  ${weekStrip(w, weekInfo(me).w, (n) => `#/week/${n}`, weekCount(me))}
  ${wk.note ? `<div class="card" style="margin-top:14px"><div class="eyebrow">This week</div><p class="small" style="margin-top:6px">${esc(wk.note)}</p></div>` : ""}
  <div style="margin-top:14px">${sessionList(w, wk, doneSet)}</div>
  ${me.program?.notes?.length ? `<div class="card" style="margin-top:22px"><div class="eyebrow">Coach's notes</div><ul style="margin:8px 0 0 18px">${me.program.notes.map((n) => `<li class="small" style="margin:4px 0">${esc(n)}</li>`).join("")}</ul></div>` : ""}`;
}

/* ------------------------------------------------------------------ session logging */
async function sessionPage(client, w, d, id) {
  const day = programWeeks(client)[w - 1]?.days?.[d];
  if (!day) { app.innerHTML = `<div class="empty">That session isn't in your program. <a href="#/">Back to today</a></div>`; return; }
  const logs = await store.listLogs(client.id || user.email);
  if (id !== renderId) return;
  const existing = logs.find((l) => !l.wid && l.week === w && l.day === d);
  logger({ client, day, logs, existing, logId: null, key: `p${w}-${d}`, meta: { week: w, day: d }, eyebrow: `Week ${w} · ${client.program?.title || ""}`, back: [`#/week/${w}`, `‹ Week ${w}`] });
}
const howTo = (ex) => safeUrl(ex.video) || `https://www.youtube.com/results?search_query=${encodeURIComponent("how to " + ex.name + " exercise form")}`;
const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "").trim()) ? String(u).trim() : "");
function groupLabels(exs) { const seen = {}, count = {}; exs.forEach((e) => { const g = e.group || ""; if (g) count[g] = (count[g] || 0) + 1; }); return exs.map((e) => { const g = e.group || ""; if (!g) return ""; seen[g] = (seen[g] || 0) + 1; return count[g] > 1 ? g + seen[g] : g; }); }
const bestLoad = (sets) => Math.max(0, ...(sets || []).map((s) => num(s.load) || 0));

function logger({ client, day, logs, existing, logId, key, meta, eyebrow, back }) {
  const email = client.id || user.email, draftKey = `xz_draft_${email}_${key}`;
  let draft = null; try { draft = JSON.parse(localStorage.getItem(draftKey)); } catch (e) {}
  const src = draft || existing;
  const lastByName = {};
  for (const l of logs) if (l !== existing) for (const e of l.entries || []) if (!lastByName[e.name] && e.sets?.some((s) => s.load)) lastByName[e.name] = { date: l.date, sets: e.sets };

  const labels = groupLabels(day.exercises);
  const exHtml = day.exercises.map((ex, i) => {
    const prev = src?.entries?.[i]?.name === ex.name ? src.entries[i] : src?.entries?.find((e) => e.name === ex.name);
    const { sets, reps } = parseRx(ex.rx);
    const rows = prev?.sets?.length ? prev.sets : Array.from({ length: sets }, () => ({ load: "", reps: "", rpe: "" }));
    const last = lastByName[ex.name];
    return `
    <div class="ex${labels[i].length > 1 ? " super" : ""}" data-i="${i}">
      <div class="spread"><h3>${labels[i] ? `<span class="lab">${esc(labels[i])}</span> ` : ""}${esc(ex.name)}</h3><span class="rx">${esc(ex.rx)}</span></div>
      <div class="row extools"><a href="${esc(howTo(ex))}" target="_blank" rel="noopener">▶ ${safeUrl(ex.video) ? "Watch Cayd's demo" : "How to"}</a>${num(ex.rest) ? `<button type="button" class="rest" data-rest="${num(ex.rest)}">⏱ Rest ${num(ex.rest)}s</button>` : `<button type="button" class="rest" data-rest="90">⏱ Rest 90s</button>`}</div>
      ${ex.notes ? `<div class="small muted">${esc(ex.notes)}</div>` : ""}
      ${last ? `<div class="small" style="margin-top:4px"><span class="muted">Last time (${esc(fmt(last.date))}):</span> ${esc(last.sets.filter((s) => s.load || s.reps).map((s) => `${s.load || "–"}×${s.reps || "–"}`).join(", "))}</div>` : ""}
      <table class="sets"><thead><tr><th>Set</th><th>Load (lb)</th><th>Reps / time</th><th>RPE</th><th></th></tr></thead>
      <tbody>${rows.map((s, k) => setRow(k, s, reps)).join("")}</tbody></table>
      <button class="btn btn-quiet btn-sm add-set" type="button">+ Add set</button>
    </div>`;
  }).join("");

  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1 class="display">${esc(day.name)}</h1></div><a class="btn btn-quiet" href="${esc(back[0])}">${esc(back[1])}</a></div>
  ${existing?.coachReply ? `<div class="reply" style="margin:0 0 12px"><b>Cayd:</b> <span style="white-space:pre-wrap">${esc(existing.coachReply)}</span></div>` : ""}
  ${draft ? `<p class="small muted" style="margin-bottom:10px">Picked up where you left off. Not saved yet.</p>` : ""}
  ${day.note ? `<p class="card small" style="margin-bottom:12px">${esc(day.note)}</p>` : ""}
  <details class="warm"><summary>Warm-up (8-10 min)</summary><ul>${WARMUP.map((x) => `<li><b>${esc(x.name)}</b> · ${esc(x.rx)}${x.notes ? ` <span class="muted">(${esc(x.notes)})</span>` : ""}</li>`).join("")}</ul></details>
  <form id="sf">
    ${exHtml}
    <div class="card" style="margin-top:12px">
      <div class="grid g2">
        <label class="f"><span>Date</span><input class="in" type="date" name="date" value="${esc(src?.date || today())}" max="${today()}"></label>
        <label class="f"><span>How did it feel overall? (1 easy, 10 max)</span><input class="in" type="number" name="feel" min="1" max="10" inputmode="numeric" value="${esc(src?.feel || "")}"></label>
      </div>
      <label class="f" style="margin:0"><span>Notes for Cayd</span><textarea class="in" name="notes" maxlength="4000" placeholder="Anything hurt, felt great, or got skipped?">${esc(src?.notes || "")}</textarea></label>
      <div class="photos" id="pics"></div>
      <label class="btn btn-quiet btn-sm addpic" id="addpic"><span>+ Add a photo</span><input type="file" accept="image/*" multiple></label>
      <p class="small muted" style="margin-top:6px">Up to ${MAX_PICS}. Only you and Cayd can see them.</p>
    </div>
    <p class="small muted" style="margin-top:12px"><b>Cool-down:</b> ${esc(COOLDOWN)}</p>
    <div class="savebar">
      <button class="btn btn-primary" style="flex:1" type="submit">${existing ? "Update session" : "Save session"}</button>
      ${existing ? `<button class="btn btn-danger" type="button" id="dellog">Delete</button>` : ""}
    </div>
  </form>`;

  let dirty = false, pics = [], picsNew = false;
  const form = $("#sf");
  const drawPics = () => {
    $("#pics").innerHTML = pics.map((p, k) => `<div class="pic"><img alt="Lift photo ${k + 1}" src="${safeImg(p)}"><button type="button" data-k="${k}" aria-label="Remove photo ${k + 1}">×</button></div>`).join("");
    $("#addpic").hidden = pics.length >= MAX_PICS; bindLightbox();
    $$("#pics button").forEach((b) => (b.onclick = () => { pics.splice(+b.dataset.k, 1); picsNew = true; drawPics(); }));
  };
  if (existing?.photos) {
    $("#addpic").hidden = true;
    store.getPhotos(email, existing.id).then((p) => { if (form.isConnected) { pics = p.filter(safeImg); drawPics(); } }).catch(() => toast("Couldn't load your photos."));
  }
  $("#addpic input").onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = "";
    if (files.length > MAX_PICS - pics.length) toast(`You can add up to ${MAX_PICS} photos.`);
    for (const f of files) {
      if (pics.length >= MAX_PICS) break;
      try { const p = safeImg(await shrink(f)); if (!p) throw 0; if (pics.length < MAX_PICS) { pics.push(p); picsNew = true; } } catch (x) { toast("Couldn't read that photo. Try another one."); }
    }
    if (form.isConnected) drawPics();
  };
  const collect = () => $$(".ex", form).map((el) => {
    const ex = day.exercises[+el.dataset.i];
    const sets = $$("tbody tr", el).map((tr) => ({ load: tr.querySelector("[name=load]").value.trim(), reps: tr.querySelector("[name=reps]").value.trim() || (tr.querySelector("[name=load]").value.trim() ? tr.querySelector("[name=reps]").placeholder.replace("–", "") : ""), rpe: tr.querySelector("[name=rpe]").value.trim() })).filter((s) => s.load || s.reps || s.rpe);
    return { name: ex.name, rx: ex.rx, sets };
  });
  // Every keystroke is kept on this device, so a locked phone or closed tab never loses a session.
  const stash = () => { try { localStorage.setItem(draftKey, JSON.stringify({ date: form.date.value, feel: form.feel.value, notes: form.notes.value, entries: collect() })); dirty = false; } catch (e) { dirty = true; } }; // the draft survives leaving, so only warn if it could not be stored
  form.addEventListener("input", stash);
  guard = () => (dirty || picsNew ? "You have unsaved sets or photos. Leave without saving?" : "");
  guard.hash = location.hash;
  form.addEventListener("click", (e) => {
    if (e.target.closest(".add-set")) {
      const tb = e.target.closest(".ex").querySelector("tbody");
      const lastRow = tb.lastElementChild;
      const copy = lastRow ? { load: lastRow.querySelector("[name=load]").value, reps: lastRow.querySelector("[name=reps]").value, rpe: "" } : {};
      tb.insertAdjacentHTML("beforeend", setRow(tb.children.length, copy, ""));
      stash();
    }
    if (e.target.closest(".x")) {
      const tb = e.target.closest("tbody"); e.target.closest("tr").remove();
      [...tb.children].forEach((tr, k) => (tr.firstElementChild.textContent = k + 1)); stash();
    }
    const rb = e.target.closest(".rest"); if (rb) restTimer(+rb.dataset.rest);
  });
  if (existing) $("#dellog").onclick = async () => {
    if (!confirm("Delete this logged session?")) return;
    await store.deleteLog(email, existing.id); dirty = picsNew = false; localStorage.removeItem(draftKey); toast("Session deleted"); location.hash = back[0];
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const entries = collect();
    const data = { ...meta, dayName: day.name, date: form.date.value || today(), feel: form.feel.value, notes: form.notes.value.trim(), entries, done: true };
    const btn = form.querySelector("[type=submit]"); btn.disabled = true;
    try {
      let key = existing?.id || logId;
      if (existing) await store.updateLog(email, key, data); else if (logId) await store.updateLog(email, key, { ...data, created: Date.now() }); else key = (await store.addLog(email, data)).id;
      let picFail = false;
      if (picsNew) try { await store.savePhotos(email, key, pics); await store.updateLog(email, key, { photos: pics.length }); } catch (x) { picFail = true; }
      dirty = picsNew = false; localStorage.removeItem(draftKey); stopRest();
      const sorry = "Workout saved, but the photos didn't go through. Open it again to retry.";
      if (existing) { toast(picFail ? sorry : "Session updated"); location.hash = "#/"; return; }
      const prs = entries.filter((x) => { const b = bestLoad(x.sets), old = Math.max(0, ...logs.flatMap((l) => (l.entries || []).filter((q) => q.name === x.name).map((q) => bestLoad(q.sets)))); return old > 0 && b > old; }).map((x) => `${x.name}: ${bestLoad(x.sets)} lb`);
      ping("workout");
      guard = null; victory(day, entries, prs, [...logs, data]); if (picFail) toast(sorry);
    } catch (ex) { toast(authError(ex)); btn.disabled = false; }
  };
}
const MAX_PICS = 3;
function setRow(k, s, repsHint) {
  return `<tr><td>${k + 1}</td><td><input name="load" inputmode="decimal" value="${esc(s.load || "")}" placeholder="–"></td><td><input name="reps" value="${esc(s.reps || "")}" placeholder="${esc(repsHint || "–")}"></td><td><input name="rpe" inputmode="decimal" value="${esc(s.rpe || "")}" placeholder="–"></td><td><button type="button" class="x" aria-label="Remove set">×</button></td></tr>`;
}


/* ------------------------------------------------------------------ rest timer */
let restT = null, restAC = null;
function stopRest() { clearInterval(restT); restT = null; $("#resttimer")?.remove(); }
function restTimer(sec) {
  stopRest();
  try { restAC ||= new (window.AudioContext || window.webkitAudioContext)(); restAC.resume(); } catch (e) {}
  const end = Date.now() + sec * 1000, el = document.createElement("div"); el.id = "resttimer";
  el.innerHTML = `<i></i><b></b><span>rest</span><button type="button">Skip</button>`; document.body.appendChild(el);
  el.querySelector("button").onclick = stopRest;
  const tick = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    el.querySelector("b").textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`; el.querySelector("i").style.width = `${100 - (left / sec) * 100}%`;
    if (!left) {
      clearInterval(restT); el.classList.add("go"); el.querySelector("span").textContent = "GO!"; navigator.vibrate?.([200, 100, 200]);
      try { [0, 0.18, 0.36].forEach((d, i) => { const o = restAC.createOscillator(), g = restAC.createGain(), s = restAC.currentTime + d; o.type = "square"; o.frequency.value = i === 2 ? 1320 : 880; g.gain.setValueAtTime(0.08, s); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.16); o.connect(g); g.connect(restAC.destination); o.start(s); o.stop(s + 0.17); }); } catch (e) {}
      setTimeout(() => el.isConnected && el.remove(), 2500);
    }
  };
  tick(); restT = setInterval(tick, 250);
}
window.addEventListener("hashchange", stopRest);

/* ------------------------------------------------------------------ XP, streaks and the victory screen */
const RANKS = [[0, "Comfort Zone"], [300, "First Rep"], [800, "Showed Up Twice"], [1500, "Habit.exe"], [2500, "Iron Regular"], [4000, "Kettle Apprentice"], [6000, "Grid Runner"], [9000, "Master Kettle"], [13000, "Exited the Zone"]];
const mondayOf = (s) => { const d = toDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
function gameStats(logs) {
  const L = logs.filter((l) => l.done !== false && l.date).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const best = {}; let prs = 0;
  for (const l of L) for (const e of l.entries || []) { const b = bestLoad(e.sets); if (!b) continue; if (best[e.name] && b > best[e.name]) prs++; best[e.name] = Math.max(best[e.name] || 0, b); }
  const xp = L.length * 100 + prs * 50, weeks = new Set(L.map((l) => mondayOf(l.date)));
  let streak = 0, m = mondayOf(today()); if (!weeks.has(m)) m = addDays(m, -7);
  while (weeks.has(m)) { streak++; m = addDays(m, -7); }
  let r = 0; while (RANKS[r + 1] && xp >= RANKS[r + 1][0]) r++;
  const lo = RANKS[r][0], hi = RANKS[r + 1]?.[0];
  return { xp, prs, streak, level: r + 1, rank: RANKS[r][1], pct: hi ? Math.round(((xp - lo) / (hi - lo)) * 100) : 100, toNext: hi ? hi - xp : 0 };
}
function xpCard(g) {
  return `<div class="xp"><div class="spread"><div><span class="eyebrow">Level ${g.level}</span><b>${esc(g.rank)}</b></div><div class="xpn"><b>${g.streak}</b><span>week streak</span></div><div class="xpn"><b>${g.prs}</b><span>PRs</span></div></div><div class="xpbar"><i style="width:${g.pct}%"></i></div><div class="small muted">${g.xp} XP${g.toNext ? ` · ${g.toNext} to level ${g.level + 1}` : " · top rank"}</div></div>`;
}
function victory(day, entries, prs, logs) {
  const after = gameStats(logs), before = gameStats(logs.slice(0, -1)), up = after.level > before.level;
  const sets = entries.reduce((a, e) => a + e.sets.length, 0), vol = entries.reduce((a, e) => a + e.sets.reduce((q, s) => q + (num(s.load) || 0) * (parseInt(s.reps) || 0), 0), 0);
  window.scrollTo(0, 0);
  app.innerHTML = `<div class="victory"><canvas id="boom"></canvas><div class="eyebrow">${up ? "Level up" : "Session complete"}</div><h1 class="display">${up ? esc(after.rank) : prs.length ? "New best!" : "Rep earned"}</h1>
    <p class="muted">${esc(day.name)}</p>
    <div class="stats"><div class="stat"><b>+${after.xp - before.xp}</b><span>XP</span></div><div class="stat"><b>${sets}</b><span>Sets</span></div><div class="stat"><b>${vol ? vol.toLocaleString() : "–"}</b><span>Lb moved</span></div></div>
    ${prs.length ? `<div class="card" style="margin-top:14px"><div class="eyebrow">Personal bests</div>${prs.map((p) => `<p style="margin-top:6px"><b>★ ${esc(p)}</b></p>`).join("")}</div>` : ""}
    <div style="margin-top:14px">${xpCard(after)}</div><a class="btn btn-primary btn-block" style="margin-top:18px" href="#/" id="vdone">Done</a><p class="small muted" style="margin-top:12px">Cayd gets your results.</p></div>`;
  $("#vdone").onclick = (e) => { e.preventDefault(); if (location.hash === "#/") render(); else location.hash = "#/"; };
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const c = $("#boom"), g = c.getContext("2d"); c.width = c.offsetWidth; c.height = c.offsetHeight;
  const P = Array.from({ length: prs.length || up ? 150 : 70 }, () => { const a = Math.random() * 6.28, v = 2 + Math.random() * 7; return { x: c.width / 2, y: 130, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, s: 4 + Math.floor(Math.random() * 3) * 3, c: ["#FF5A1F", "#00E5FF", "#FF2BD6", "#FFE600", "#7CFF4F"][Math.floor(Math.random() * 5)], t: 70 + Math.random() * 60 }; });
  (function f() { if (!c.isConnected) return; g.clearRect(0, 0, c.width, c.height); let live = 0; for (const p of P) { if (p.t-- < 0) continue; live++; p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.vx *= 0.985; g.globalAlpha = Math.min(1, p.t / 30); g.fillStyle = p.c; g.fillRect(Math.round(p.x / 3) * 3, Math.round(p.y / 3) * 3, p.s, p.s); } if (live) requestAnimationFrame(f); })();
}

/* ------------------------------------------------------------------ client: dated workouts */
const logFor = (logs, w) => logs.find((l) => l.wid === w.id);
function woRow(w, log, href, who = "client") {
  const missed = !log && w.date < today();
  return `<a class="sess${log ? " done" : ""}${missed ? " missed" : ""}" href="${href}"><div class="num day"><small>${esc(fmt(w.date, { weekday: "short" }))}</small>${toDate(w.date).getDate()}</div><div class="t"><b>${esc(w.title)}</b><span>${w.exercises.length} exercise${w.exercises.length === 1 ? "" : "s"}${log ? (log.coachReply && who === "client" ? " · Cayd replied" : " · done") : missed ? " · not logged" : w.date === today() ? " · today" : ""}</span></div><span aria-hidden="true">${log ? "✓" : "›"}</span></a>`;
}
function trainingHome(logs, checkins, workouts, msgs) {
  const t = today(), g = gameStats(logs), open = workouts.filter((w) => !logFor(logs, w));
  const now = open.find((w) => w.date === t) || open.find((w) => w.date > t), missed = open.filter((w) => w.date < t && daysBetween(w.date, t) <= 7);
  const doneToday = workouts.some((w) => w.date === t && logFor(logs, w));
  const mon = mondayOf(t), week = workouts.filter((w) => w.date >= mon && w.date <= addDays(mon, 6));
  const seen = +(localStorage.getItem("xz_seen_" + user.email) || 0), unread = msgs.filter((m) => m.from === "coach" && m.created > seen);
  const lastCi = checkins[0], ciDue = lastCi ? daysBetween(lastCi.date, t) >= 28 : logs.length > 0;
  const hero = now && !(doneToday && now.date > t)
    ? `<div class="eyebrow">${now.date === t ? "Today" : `Up next · ${esc(fmtLong(now.date))}`}</div><h2>${esc(now.title)}</h2><p>${now.exercises.length} exercises${now.note ? " · " + esc(now.note) : ""}</p><a class="btn btn-primary" href="#/w/${esc(now.id)}">${now.date === t ? "Start workout" : "Look it over"}</a>`
    : `<div class="eyebrow">${doneToday ? "Done for today" : "All caught up"}</div><h2>${doneToday ? "Rep earned" : "Nothing scheduled"}</h2><p>${now ? `Next: ${esc(now.title)}, ${esc(fmtLong(now.date))}.` : "Your next workouts will show up here when Cayd sends them."}</p>`;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Player 1</div><h1 class="display">Hey ${esc(firstName(me.name))}</h1></div></div>
  <div class="hero">${hero}</div>
  <div style="margin-top:14px">${xpCard(g)}</div>
  ${unread.length ? `<a class="card callout" href="#/chat"><div class="eyebrow">New from Cayd</div><p>${esc(unread.at(-1).text.slice(0, 140))}</p></a>` : ""}
  ${ciDue ? `<a class="card callout" href="#/checkin"><div class="eyebrow">Monthly check-in</div><p><b>${lastCi ? "Your check-in is due" : "Do your first check-in"}</b> · about 3 minutes</p></a>` : ""}
  ${missed.length ? `<h2 class="display sec">Catch up</h2>${missed.map((w) => woRow(w, null, `#/w/${w.id}`)).join("")}` : ""}
  <div class="spread sec"><h2 class="display">This week</h2><a class="btn btn-quiet btn-sm" href="#/cal">Full calendar ›</a></div>
  ${week.length ? week.map((w) => woRow(w, logFor(logs, w), `#/w/${w.id}`)).join("") : `<div class="card empty">Nothing on the calendar this week.</div>`}
  ${me.goal ? `<div class="card" style="margin-top:22px"><div class="eyebrow">Your goal</div><p style="margin-top:6px">${esc(me.goal)}</p></div>` : ""}
  ${programWeeks(me).some((w) => w.days.length) ? `<p class="small" style="margin-top:18px"><a href="#/week/${weekInfo(me).w}">See your full plan ›</a></p>` : ""}`;
}
async function clientCalendar(off, id) {
  const [logs, workouts] = await Promise.all([store.listLogs(user.email), store.listWorkouts(user.email, true)]);
  if (id !== renderId) return;
  const start = addDays(mondayOf(today()), off * 28);
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(fmt(start))} to ${esc(fmt(addDays(start, 27)))}</div><h1 class="display">Calendar</h1></div><div class="row"><a class="btn btn-quiet" href="#/cal/${off - 1}">‹</a><a class="btn btn-quiet" href="#/">Today</a><a class="btn btn-quiet" href="#/cal/${off + 1}">›</a></div></div>
  ${[0, 1, 2, 3].map((k) => { const a = addDays(start, k * 7), list = workouts.filter((w) => w.date >= a && w.date <= addDays(a, 6)); return `<div class="eyebrow" style="margin:20px 0 8px">Week of ${esc(fmt(a))}</div>${list.length ? list.map((w) => woRow(w, logFor(logs, w), `#/w/${w.id}`)).join("") : `<p class="small muted">Nothing scheduled.</p>`}`; }).join("")}`;
}
async function workoutPage(wid, id) {
  const [w, logs] = await Promise.all([store.getWorkout(user.email, wid), store.listLogs(user.email)]);
  if (id !== renderId) return;
  if (!w || !w.sent) { app.innerHTML = `<div class="empty">That workout isn't on your calendar anymore. <a href="#/">Back to today</a></div>`; return; }
  logger({ client: me, day: { name: w.title, note: w.note, exercises: w.exercises }, logs, existing: logFor(logs, w), logId: "w_" + w.id, key: "w" + w.id, meta: { wid: w.id }, eyebrow: fmtLong(w.date), back: ["#/", "‹ Today"] });
}

/* ------------------------------------------------------------------ messages (both sides) */
async function chatPage(email, root, side, name, id) {
  const other = side === "client" ? "Cayd" : firstName(name);
  root.innerHTML = `${side === "client" ? `<div class="page-head"><div><div class="eyebrow">Direct line</div><h1 class="display">Messages</h1></div></div>` : ""}
  <div class="chat"><div id="msgs" class="msgs" aria-live="polite"></div><form id="mf"><textarea class="in" name="t" rows="1" maxlength="2000" placeholder="Message ${esc(other)}"></textarea><button class="btn btn-primary" type="submit">Send</button></form></div>`;
  const box = $("#msgs", root);
  const stop = store.watchMessages(email, (list) => {
    if (id !== renderId) return;
    box.innerHTML = list.length ? list.map((m) => { const mine = m.from === side; return `<div class="msg${mine ? " mine" : ""}"><p>${esc(m.text)}</p><time>${esc(new Date(m.created).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</time></div>`; }).join("") : `<div class="empty">Say hi. ${esc(other)} will see it here.</div>`;
    box.scrollTop = box.scrollHeight;
    const last = list.at(-1)?.created || 0;
    if (side === "client") localStorage.setItem("xz_seen_" + email, String(last)); else if (last) store.savePrivate(email, { readAt: last }).catch(() => {});
  }, (e) => { box.innerHTML = `<div class="empty">${esc(authError(e))}</div>`; });
  if (id !== renderId) return stop();
  unwatch = stop;
  const f = $("#mf", root);
  f.t.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); f.requestSubmit(); } };
  f.onsubmit = async (e) => {
    e.preventDefault(); const text = f.t.value.trim(); if (!text) return;
    const b = $("button", f); b.disabled = true;
    try { await store.addMessage(email, side, text); f.t.value = ""; if (side === "client") ping("message"); }
    catch (ex) { toast(authError(ex)); }
    b.disabled = false; f.t.focus();
  };
}

/* ------------------------------------------------------------------ coach: calendar */
async function coachCalendar(c, pane, id, offArg) {
  const off = +offArg || 0;
  const [workouts, logs, lib] = await Promise.all([store.listWorkouts(c.id), store.listLogs(c.id), store.getLibrary()]);
  if (id !== renderId) return;
  const base = `#/c/${encodeURIComponent(c.id)}`, start = addDays(mondayOf(today()), off * 28), drafts = workouts.filter((w) => !w.sent);
  const chip = (w) => { const l = logFor(logs, w), st = l ? "done" : !w.sent ? "draft" : w.date < today() ? "missed" : "sent"; return `<a class="cw ${st}" draggable="${!l}" data-w="${esc(w.id)}" href="${base}/w/${esc(w.id)}"><b>${esc(w.title)}</b><span>${{ done: "Done", draft: "Draft", missed: "Not logged", sent: "Sent" }[st]}</span></a>`; };
  pane.innerHTML = `
  <div class="spread" style="margin-bottom:12px"><div class="row"><a class="btn btn-quiet btn-sm" href="${base}/calendar/${off - 1}">‹</a><b>${esc(fmt(start))} to ${esc(fmt(addDays(start, 27)))}</b><a class="btn btn-quiet btn-sm" href="${base}/calendar/${off + 1}">›</a></div>
    <div class="row"><a class="btn btn-primary btn-sm" href="${base}/w/new-${today()}">+ Workout</a><button class="btn btn-ghost btn-sm" id="planbtn" type="button">Schedule a program</button>${drafts.length ? `<button class="btn btn-dark btn-sm" id="sendall" type="button">Send ${drafts.length} draft${drafts.length > 1 ? "s" : ""}</button>` : ""}</div></div>
  <form class="card" id="planf" hidden style="margin-bottom:14px"><h2>Put a whole program on the calendar</h2><div class="grid g3">
    <label class="f"><span>Program</span><select class="in" name="src">${programWeeks(c).some((w) => w.days.length) ? `<option value="mine">${esc(c.program.title || "This client's plan")} (their plan)</option>` : ""}${TEMPLATES.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("")}</select></label>
    <label class="f"><span>Week 1 starts (Monday)</span><input class="in" type="date" name="start" value="${mondayOf(today()) >= today() ? today() : nextMonday()}"></label>
    <label class="f"><span>Weeks to schedule</span><select class="in" name="n">${[1, 2, 4, 8, 12].map((n) => `<option ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
    <div class="f"><b class="small">Training days</b><div class="row dow" style="margin:8px 0 14px">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => `<label class="pill"><input type="checkbox" name="d" value="${i}" ${[0, 1, 3, 4].includes(i) ? "checked" : ""}><span>${d}</span></label>`).join("")}</div></div>
    <div class="err" id="planerr"></div><div class="row"><button class="btn btn-dark" type="submit">Add as drafts</button><span class="small muted">They stay hidden until you send them.</span></div></form>
  <div class="cal"><div class="calh">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<span>${d}</span>`).join("")}</div>
  ${[0, 1, 2, 3].map((k) => `<div class="calw">${Array.from({ length: 7 }, (_, i) => { const d = addDays(start, k * 7 + i); return `<div class="cd${d === today() ? " today" : ""}${d < today() ? " past" : ""}" data-d="${d}"><a class="dn" href="${base}/w/new-${d}" title="Add a workout"><span class="dow1">${esc(fmt(d, { weekday: "short" }))} </span>${toDate(d).getDate() === 1 || (!k && !i) ? esc(fmt(d)) : toDate(d).getDate()}<i>+</i></a>${workouts.filter((w) => w.date === d).map(chip).join("")}</div>`; }).join("")}</div><div class="calcopy"><button class="btn btn-quiet btn-sm" type="button" data-cp="${addDays(start, k * 7)}">Copy this week to the next ↓</button></div>`).join("")}</div>
  <p class="small muted" style="margin-top:10px">Click a day to add a workout. Drag a workout to move it.</p>`;
  const again = () => coachCalendar(c, pane, id, off);
  const run = async (fn, ok) => { try { await fn(); toast(ok); } catch (e) { toast(authError(e)); } again(); };
  $("#planbtn").onclick = () => { const f = $("#planf"); f.hidden = !f.hidden; };
  if (drafts.length) $("#sendall").onclick = () => { if (confirm(`Send ${drafts.length} draft${drafts.length > 1 ? "s" : ""} to ${firstName(c.name)}? They'll show up on ${firstName(c.name)}'s calendar right away.`)) run(() => Promise.all(drafts.map((w) => store.saveWorkout(c.id, w.id, { sent: true }))), "Sent"); };
  $("#planf").onsubmit = (e) => {
    e.preventDefault(); const f = e.target, days = $$("[name=d]:checked", f).map((x) => +x.value), weeks = f.src.value === "mine" ? programWeeks(c) : TEMPLATES.find((t) => t.id === f.src.value).weeks, n = +f.n.value;
    const need = Math.max(...weeks.slice(0, n).map((w) => w.days.length)); if (!f.start.value) return ($("#planerr").textContent = "Pick a start date.");
    if (days.length < need) return ($("#planerr").textContent = `This program has ${need} sessions a week. Pick at least ${need} days.`);
    const mon = mondayOf(f.start.value), out = [];
    weeks.slice(0, n).forEach((w, k) => w.days.forEach((d, i) => out.push({ date: addDays(mon, k * 7 + days[i]), title: d.name, note: d.note || "", exercises: d.exercises.map((x) => ({ group: "", rest: "", video: lib.videos?.[x.name.toLowerCase()] || "", ...clone(x) })), sent: false })));
    run(() => Promise.all(out.map((w) => store.saveWorkout(c.id, null, w))), `${out.length} drafts added`);
  };
  $$("[data-cp]", pane).forEach((b) => (b.onclick = () => { const a = b.dataset.cp, list = workouts.filter((w) => w.date >= a && w.date <= addDays(a, 6)); if (!list.length) return toast("That week is empty"); run(() => Promise.all(list.map((w) => store.saveWorkout(c.id, null, { date: addDays(w.date, 7), title: w.title, note: w.note || "", exercises: clone(w.exercises), sent: false }))), "Copied as drafts"); }));
  let drag = null;
  $$(".cw[draggable=true]", pane).forEach((a) => { a.ondragstart = (e) => { drag = a.dataset.w; e.dataTransfer.setData("text/plain", drag); e.dataTransfer.effectAllowed = "move"; }; });
  $$(".cd", pane).forEach((d) => { d.ondragover = (e) => { if (drag) { e.preventDefault(); d.classList.add("over"); } }; d.ondragleave = () => d.classList.remove("over"); d.ondrop = (e) => { e.preventDefault(); if (drag) { const w = drag; drag = null; run(() => store.saveWorkout(c.id, w, { date: d.dataset.d }), "Moved"); } }; });
}

/* ------------------------------------------------------------------ coach: workout builder */
// "A1 Bench press 4x8 @ RPE 7 rest 90" -> exercise. Lines without numbers become a name only.
function parseLine(line) {
  let s = line.trim().replace(/^[-*•]\s*/, ""); if (!s) return null;
  const ex = { group: "", name: "", rx: "", rest: "", notes: "", video: "" }; let m;
  if ((m = s.match(/\bhttps:\/\/\S+/))) { ex.video = m[0]; s = s.replace(m[0], ""); }
  if ((m = s.match(/^([A-H])\d?\s*[).:\-]\s*/)) || (m = s.match(/^([A-H])\d?\s+(?=[A-Z0-9])/))) { ex.group = m[1]; s = s.slice(m[0].length); } else s = s.replace(/^\d+[).]\s+/, "");
  if ((m = s.match(/[,;]?\s*\brest\s*:?\s*(\d+)(?::(\d\d))?\s*(min|m)?\w*/i))) { ex.rest = String(m[2] ? +m[1] * 60 + +m[2] : m[3] ? +m[1] * 60 : +m[1]); s = s.replace(m[0], ""); }
  if ((m = s.match(/\s\(([^)]*)\)\s*$/))) { ex.notes = m[1]; s = s.slice(0, m.index); }
  if ((m = s.match(/^(.*?\S)[\s:,\-–]+(\d+\s*(?:[x×]\s*\S|(?:min|sec|s|m|km|mi|cal|reps?|rounds?)\b).*)$/i))) { ex.name = m[1]; ex.rx = m[2].trim(); } else ex.name = s;
  ex.name = ex.name.trim().replace(/[,;:]$/, ""); return ex.name ? ex : null;
}
const blankEx = () => ({ group: "", name: "", rx: "", rest: "", notes: "", video: "" });
let builderSeed = null; // carries a saved workout from the library into the builder
async function workoutBuilder(email, wid, id) {
  const isNew = wid.startsWith("new-");
  const [c, w0, lib, clients, logs] = await Promise.all([store.getClient(email), isNew ? null : store.getWorkout(email, wid), store.getLibrary(), store.listClients(), store.listLogs(email)]);
  if (id !== renderId) return;
  const base = `#/c/${encodeURIComponent(email)}`;
  if (!c || (!isNew && !w0)) { app.innerHTML = `<div class="empty">Not found. <a href="#/">Back to clients</a></div>`; return; }
  const w = w0 ? clone(w0) : { date: /^\d{4}-\d\d-\d\d$/.test(wid.slice(4)) ? wid.slice(4) : today(), title: "", note: "", exercises: [blankEx(), blankEx(), blankEx()], sent: false };
  const log = logs.find((l) => l.wid === wid), others = clients.filter((x) => x.id !== c.id);
  const saved = lib.workouts || [], names = [...new Set([...Object.values(lib.names || {}), ...TEMPLATES.flatMap((t) => t.weeks[0].days.flatMap((d) => d.exercises.map((e) => e.name)))])].sort();
  let dirty = false; guard = () => (dirty ? "This workout isn't saved. Leave anyway?" : ""); guard.hash = location.hash;
  const draw = () => {
    const labels = groupLabels(w.exercises);
    app.innerHTML = `
    <div class="page-head"><div><a class="btn btn-quiet btn-sm" href="${base}/calendar" style="margin-left:-12px">‹ ${esc(firstName(c.name))}'s calendar</a><h1 class="display">${isNew ? "New workout" : "Edit workout"}</h1></div>${w.sent ? `<span class="chip ok">Sent</span>` : `<span class="chip">Draft</span>`}</div>
    ${log ? `<div class="reply" style="margin-bottom:14px"><b>Already logged.</b> <a href="${base}/sessions">See the results ›</a> Edits here won't change what was logged.</div>` : ""}
    <div class="card"><div class="grid g2"><label class="f"><span>Workout name</span><input class="in" data-p="title" value="${esc(w.title)}" placeholder="Lower strength"></label><label class="f"><span>Date</span><input class="in" type="date" data-p="date" value="${esc(w.date)}"></label></div>
      <label class="f" style="margin:0"><span>Note to ${esc(firstName(c.name))} (optional)</span><input class="in" data-p="note" value="${esc(w.note || "")}" placeholder="Keep it smooth today, save it for Friday"></label></div>
    <div class="grid g2" style="margin:14px 0"><details class="warm" style="margin:0"><summary>⚡ Quick type or paste</summary><p class="small muted" style="margin:8px 0">One exercise per line. The same letter makes a superset.</p><textarea class="in" id="qt" rows="5" placeholder="A Back squat 4x6 @ RPE 7 rest 120&#10;B1 Bench press 3x8 rest 60&#10;B2 Row 3x10 (squeeze)&#10;Bike 10 min"></textarea><button class="btn btn-dark btn-sm" type="button" data-a="quick" style="margin-top:8px">Add these</button></details>
      <details class="warm" style="margin:0"><summary>📚 Start from a saved workout</summary><select class="in" id="ls" style="margin:10px 0 8px"><option value="">Choose…</option>${saved.length ? `<optgroup label="My library">${saved.map((s, i) => `<option value="s${i}">${esc(s.title)}</option>`).join("")}</optgroup>` : ""}${TEMPLATES.map((t, a) => `<optgroup label="${esc(t.title)}">${t.weeks[0].days.map((d, b) => `<option value="t${a}-${b}">${esc(d.name)}</option>`).join("")}</optgroup>`).join("")}</select><button class="btn btn-dark btn-sm" type="button" data-a="load">Load it</button></details></div>
    <datalist id="exn">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
    ${w.exercises.map((e, j) => `<div class="bx${labels[j].length > 1 ? " super" : ""}"><div class="bxl"><input class="grp" data-p="e.${j}.group" value="${esc(e.group || "")}" maxlength="1" placeholder="–" aria-label="Superset letter" title="Same letter = superset"><small>${esc(labels[j])}</small></div>
      <div class="bxf"><input class="nm" list="exn" data-p="e.${j}.name" value="${esc(e.name)}" placeholder="Exercise" aria-label="Exercise"><input data-p="e.${j}.rx" value="${esc(e.rx)}" placeholder="4 x 6 @ RPE 7" aria-label="Sets and reps"><input data-p="e.${j}.rest" value="${esc(e.rest || "")}" inputmode="numeric" placeholder="Rest (sec)" aria-label="Rest in seconds"><input class="wide" data-p="e.${j}.notes" value="${esc(e.notes || "")}" placeholder="Cue or load note" aria-label="Notes"><input class="wide" data-p="e.${j}.video" value="${esc(e.video || "")}" placeholder="Demo video link (optional)" aria-label="Video link"></div>
      <div class="bxt">${j ? `<button class="x" type="button" data-a="up" data-j="${j}" aria-label="Move up">↑</button>` : ""}<button class="x" type="button" data-a="dupe" data-j="${j}" aria-label="Duplicate">⧉</button><button class="x" type="button" data-a="del" data-j="${j}" aria-label="Remove">×</button></div></div>`).join("")}
    <button class="btn btn-ghost btn-sm" type="button" data-a="add" style="margin-top:12px">+ Exercise</button>
    ${others.length ? `<div class="card" style="margin-top:16px"><h2>Also give this to</h2><div class="row">${others.map((o) => `<label class="pill"><input type="checkbox" name="also" value="${esc(o.id)}"><span>${esc(o.name || o.id)}</span></label>`).join("")}</div><p class="small muted" style="margin-top:8px">Each person gets their own copy on the same date.</p></div>` : ""}
    <div class="err" id="berr" style="margin-top:12px"></div>
    <div class="savebar"><button class="btn btn-primary" style="flex:1" type="button" data-a="send">${w.sent ? "Save changes" : "Send workout"}</button>${w.sent ? "" : `<button class="btn btn-ghost" type="button" data-a="draft">Save draft</button>`}</div>
    <div class="row"><button class="btn btn-quiet btn-sm" type="button" data-a="lib">Save to my library</button>${isNew ? "" : `<button class="btn btn-quiet btn-sm" type="button" data-a="again">Copy to another day</button><button class="btn btn-quiet btn-sm" type="button" data-a="kill">Delete</button>`}</div>`;
  };
  if (builderSeed && isNew) { Object.assign(w, clone(builderSeed)); builderSeed = null; dirty = true; }
  const clean = () => w.exercises.filter((e) => e.name.trim()).map((e) => ({ group: (e.group || "").toUpperCase().replace(/[^A-Z]/g, ""), name: e.name.trim(), rx: (e.rx || "").trim(), rest: String(num(e.rest) || ""), notes: (e.notes || "").trim(), video: safeUrl(e.video) }));
  const also = () => $$("[name=also]:checked", app).map((x) => x.value);
  app.oninput = (e) => {
    const p = e.target.dataset.p; if (!p) return; dirty = true; const k = p.split(".");
    if (k[0] !== "e") { w[p] = e.target.value; return; }
    const ex = w.exercises[+k[1]]; ex[k[2]] = e.target.value;
    // reuse the demo video saved for this exercise
    if (k[2] === "name" && !ex.video) { const v = lib.videos?.[ex.name.trim().toLowerCase()]; if (v) { ex.video = v; $(`[data-p="e.${k[1]}.video"]`).value = v; } }
  };
  app.onchange = (e) => { if (/\.group$/.test(e.target.dataset.p || "")) { const ex = w.exercises[+e.target.dataset.p.split(".")[1]]; ex.group = ex.group.toUpperCase().replace(/[^A-Z]/g, ""); const keep = also(); draw(); $$("[name=also]").forEach((x) => (x.checked = keep.includes(x.value))); } };
  app.onclick = async (e) => {
    const b = e.target.closest("[data-a]"); if (!b || !app.contains(b)) return; e.preventDefault();
    const a = b.dataset.a, j = +b.dataset.j, err = (m) => ($("#berr").textContent = m), keep = also();
    if (a === "send" || a === "draft") {
      const exs = clean(); if (!w.title.trim()) return err("Give the workout a name."); if (!w.date) return err("Pick a date."); if (!exs.length) return err("Add at least one exercise.");
      const bad = w.exercises.find((x) => x.name.trim() && x.video && !safeUrl(x.video)); if (bad) return err(`The video link for ${bad.name} needs to start with https://`);
      b.disabled = true;
      const data = { date: w.date, title: w.title.trim(), note: (w.note || "").trim(), exercises: exs, sent: w.sent || a === "send" };
      try {
        await store.saveWorkout(c.id, isNew ? null : wid, data);
        for (const o of keep) await store.saveWorkout(o, null, clone(data));
        lib.videos ||= {}; lib.names ||= {}; let ch = false;
        for (const x of exs) { const n = x.name.toLowerCase(); if (!lib.names[n]) { lib.names[n] = x.name; ch = true; } if (x.video && lib.videos[n] !== x.video) { lib.videos[n] = x.video; ch = true; } }
        if (ch) await store.saveLibrary(lib);
        dirty = false; guard = null;
        const fresh = a === "send" && !w.sent; if (fresh) return sentScreen(c, data, keep.map((k2) => clients.find((x) => x.id === k2)));
        toast("Saved"); location.hash = `${base}/calendar`;
      } catch (ex) { err(authError(ex)); b.disabled = false; }
      return;
    }
    if (a === "lib") { const exs = clean(); if (!w.title.trim() || !exs.length) return err("Add a name and at least one exercise first."); lib.workouts = [...saved.filter((s) => s.title !== w.title.trim()), { title: w.title.trim(), note: w.note || "", exercises: exs }]; try { await store.saveLibrary(lib); toast("Saved to your library"); } catch (ex) { toast(authError(ex)); } return; }
    if (a === "again") { if (dirty && !confirm("Copy the last saved version? Unsaved edits won't be kept here.")) return; builderSeed = { title: w.title, note: w.note, exercises: clone(w.exercises) }; dirty = false; guard = null; location.hash = `${base}/w/new-${addDays(w.date, 7)}`; return; }
    if (a === "kill") { if (!confirm(`Delete ${w.title}? It comes off ${firstName(c.name)}'s calendar. This can't be undone.`)) return; try { await store.deleteWorkout(c.id, wid); dirty = false; guard = null; toast("Deleted"); location.hash = `${base}/calendar`; } catch (ex) { toast(authError(ex)); } return; }
    if (a === "quick") { const add = $("#qt").value.split("\n").map(parseLine).filter(Boolean); if (!add.length) return; add.forEach((x) => { if (!x.video) x.video = lib.videos?.[x.name.toLowerCase()] || ""; }); w.exercises = [...w.exercises.filter((x) => x.name.trim()), ...add]; }
    else if (a === "load") { const v = $("#ls").value; if (!v) return; let s; if (v[0] === "s") s = saved[+v.slice(1)]; else { const [x, y] = v.slice(1).split("-").map(Number), d = TEMPLATES[x].weeks[0].days[y]; s = { title: d.name, note: d.note, exercises: d.exercises }; } if (w.exercises.some((x) => x.name.trim()) && !confirm("Replace the exercises here?")) return; w.title = s.title; w.note = s.note || ""; w.exercises = clone(s.exercises).map((x) => ({ ...blankEx(), ...x, video: x.video || lib.videos?.[x.name.toLowerCase()] || "" })); }
    else if (a === "add") w.exercises.push(blankEx());
    else if (a === "up") [w.exercises[j - 1], w.exercises[j]] = [w.exercises[j], w.exercises[j - 1]];
    else if (a === "dupe") w.exercises.splice(j + 1, 0, clone(w.exercises[j]));
    else if (a === "del") w.exercises.splice(j, 1);
    else return;
    dirty = true; draw(); $$("[name=also]").forEach((x) => (x.checked = keep.includes(x.value))); if (a === "add") $$(".nm").at(-1).focus();
  };
  draw();
}
// The portal can't email clients itself, so make the heads-up a one-tap text or email from Cayd.
function sentScreen(c, w, more) {
  app.oninput = app.onchange = app.onclick = null; window.scrollTo(0, 0);
  const all = [c, ...more.filter(Boolean)], msg = (x) => `${firstName(x.name)}, your ${fmtLong(w.date)} workout is up: ${w.title}. ${SITE_URL}`;
  app.innerHTML = `<div class="victory"><div class="eyebrow">Workout sent</div><h1 class="display">${esc(w.title)}</h1><p class="muted">On the calendar for ${esc(fmtLong(w.date))}. Want to give a heads-up?</p>
  ${all.map((x, i) => `<div class="card" style="text-align:left"><b>${esc(x.name || x.id)}</b><p class="small muted" style="margin:6px 0 10px">${esc(msg(x))}</p><div class="row"><a class="btn btn-primary btn-sm" href="sms:?&body=${encodeURIComponent(msg(x))}">Text it</a><a class="btn btn-ghost btn-sm" href="mailto:${encodeURIComponent(x.id)}?subject=${encodeURIComponent("New workout: " + w.title)}&body=${encodeURIComponent(msg(x))}">Email it</a><button class="btn btn-quiet btn-sm" type="button" data-copy="${i}">Copy</button></div></div>`).join("")}
  <a class="btn btn-dark btn-block" style="margin-top:18px" href="#/c/${encodeURIComponent(c.id)}/calendar">Back to the calendar</a></div>`;
  $$("[data-copy]").forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(msg(all[+b.dataset.copy])); toast("Copied"); } catch (e) { toast("Couldn't copy. Select the text instead."); } }));
}

/* ------------------------------------------------------------------ coach: sign-ups from the homepage wizard */
async function coachSignups(id) {
  const [list, clients, waivers, leads, members] = await Promise.all([store.listIntakes(), store.listClients(), store.listWaivers().catch(() => null), store.listLeads().catch(() => null), store.listMembers().catch(() => null)]);
  if (id !== renderId) return;
  const has = new Set(clients.map((c) => c.id)), open = list.filter((x) => x.status !== "archived");
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Train with Cayd</div><h1 class="display">Sign-ups</h1></div></div>
  ${open.length ? open.map((x) => { const mail = String(x.email || "").toLowerCase(), isC = has.has(mail); return `<div class="card" data-in="${esc(x.id)}"><div class="spread"><div><b>${esc(x.name)}</b> <span class="small muted">${esc(mail)}${x.phone ? " · " + esc(x.phone) : ""}</span></div><div class="row" style="gap:6px">${x.parqYes ? `<span class="chip warn">Health check: yes</span>` : ""}${isC ? `<span class="chip ok">Client</span>` : `<span class="chip">New</span>`}${x.created ? `<span class="chip dark">${esc(fmt(iso(new Date(x.created))))}</span>` : ""}</div></div>
    <p class="small" style="margin-top:8px"><b>Goals:</b> ${esc(x.goals)}</p><details style="margin-top:8px"><summary class="small" style="cursor:pointer;font-weight:700">Read all answers</summary><p class="small" style="white-space:pre-wrap;margin-top:8px">${esc(x.summary)}</p></details>
    <div class="row" style="margin-top:12px">${isC ? `<a class="btn btn-dark btn-sm" href="#/c/${encodeURIComponent(mail)}/calendar">Open client</a>` : `<button class="btn btn-primary btn-sm" data-mk="${esc(x.id)}" type="button">Make client</button>`}<button class="btn btn-quiet btn-sm" data-ar="${esc(x.id)}" type="button">Archive</button></div></div>`; }).join("") : `<div class="card empty"><p><b>No sign-ups waiting.</b></p><p class="small">When someone finishes Train with Cayd on your homepage, they show up here.</p></div>`}`;
  // People who opened a free week 1.
  const pname = (s) => TEMPLATES.find((t) => t.id === s)?.title || s, mails = [...new Set((leads || []).map((x) => x.email))];
  app.insertAdjacentHTML("beforeend", `<h2 class="display sec">Free week downloads</h2>${!leads ? `<div class="card empty"><p>Couldn't load these. Refresh to try again.</p></div>` : leads.length ? `<div class="card"><div class="spread"><p class="small"><b>${mails.length}</b> ${mails.length === 1 ? "person" : "people"} so far. All agreed to the waiver.</p><button class="btn btn-primary btn-sm" id="lmails" type="button">Copy all emails</button></div><table class="tbl"><tbody>${leads.map((x) => `<tr><td><b>${esc(x.name)}</b><div class="small muted">${esc(x.email)}${x.phone ? " · " + esc(x.phone) : ""}</div></td><td class="small">${esc(pname(x.program))}<div class="muted">${esc(fmt(iso(new Date(x.created))))}</div></td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty"><p>No downloads yet.</p></div>`}`);
  if ($("#lmails")) $("#lmails").onclick = async () => { try { await navigator.clipboard.writeText(mails.join(", ")); toast("Emails copied. Paste them in BCC."); } catch (e) { toast("Couldn't copy. Select the text instead."); } };
  // Free tool accounts. Saved results aren't shown here on purpose: only the member can open those.
  const TOOL = { score: "Xitzone Score", build: "Workout Builder", engine: "Engine Room", race: "Race Lab", kitchen: "Kitchen", gyms: "Gym Radar", fix: "Fix What's Stiff", reset: "Reset Room", macro: "Macros", max: "One-Rep Max", locker: "My Locker", combine: "The Combine", moves: "Movement Library" };
  const day = (t) => (t ? fmt(iso(new Date(t))) : ""), top = (m) => Object.entries(m.tools || {}).filter(([k]) => k !== "locker").sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => TOOL[k] || k).join(", "), tips = (members || []).filter((m) => m.tips && m.verified), used = {};
  (members || []).forEach((m) => Object.entries(m.tools || {}).forEach(([k, n]) => (used[k] = (used[k] || 0) + n))); const hot = Object.entries(used).filter(([k]) => k !== "locker").sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `${TOOL[k] || k} (${n})`).join(", ");
  app.insertAdjacentHTML("beforeend", `<h2 class="display sec">Members</h2>${!members ? `<div class="card empty"><p>Couldn't load your members. Refresh to try again.</p></div>` : members.length ? `<div class="card"><div class="spread"><p class="small"><b>${members.length}</b> free ${members.length === 1 ? "account" : "accounts"}. <b>${tips.length}</b> can get your tips and offers.${hot ? `<br>Most opened: ${esc(hot)}` : ""}</p><div class="row"><button class="btn btn-primary btn-sm" id="mtips" type="button"${tips.length ? "" : " disabled"}>Copy emails for tips</button><button class="btn btn-quiet btn-sm" id="mcsv" type="button">Download list</button></div></div><p class="small muted">Only email tips and offers to people marked "Tips: yes." The rest said no or haven't confirmed their email.</p><table class="tbl"><tbody>${members.map((m) => `<tr><td><b>${esc(m.name)}</b>${has.has(m.email) ? ` <span class="chip ok">Client</span>` : ""}<div class="small muted">${esc(m.email)}${m.verified ? "" : " · not confirmed"}</div></td><td class="small">${esc(top(m) || "No tools yet")}<div class="muted">Joined ${esc(day(m.created))} · Last here ${esc(day(m.last))} · ${m.visits || 0} ${m.visits === 1 ? "visit" : "visits"} · Tips: ${m.tips ? "yes" : "no"}</div></td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty"><p>No members yet. People show up here when they sign in to use a free tool.</p></div>`}`);
  if ($("#mtips")) $("#mtips").onclick = async () => { try { await navigator.clipboard.writeText(tips.map((m) => m.email).join(", ")); toast("Emails copied. Paste them in BCC."); } catch (e) { toast("Couldn't copy. Select the text instead."); } };
  if ($("#mcsv")) $("#mcsv").onclick = () => { const q = (v) => { const t = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; }, rows = [["Name", "Email", "Confirmed", "Tips", "Joined", "Last here", "Visits", "Favorite tools"], ...members.map((m) => [m.name, m.email, m.verified ? "yes" : "no", m.tips ? "yes" : "no", day(m.created), day(m.last), m.visits || 0, top(m)])], a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv" })); a.download = "xitzone-members.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  // Signed waivers. They can't be edited, and one whose wording was changed before sending gets flagged.
  app.insertAdjacentHTML("beforeend", `<h2 class="display sec">Signed waivers</h2><div class="card"><p class="small">Text this link to a client. They read it, sign with a finger and it shows up here.</p><div class="row" style="margin-top:12px"><button class="btn btn-primary btn-sm" id="wcopy" type="button">Copy text and link</button><a class="btn btn-quiet btn-sm" href="${WAIVER_URL}" target="_blank" rel="noopener">Open the page</a></div></div>
  ${!waivers ? `<div class="card empty"><p>Couldn't load the signed waivers. Refresh to try again.</p></div>` : waivers.length ? waivers.map((w, i) => `<div class="card"><div class="spread"><div><b>${esc(w.name)}</b> <span class="small muted">${esc(w.email)}</span>${w.child ? `<div class="small">For ${esc(w.child)} (under 18)</div>` : ""}<div class="small muted">Signed ${esc(signedAt(w.created))}</div></div><div class="row" style="gap:6px">${w.version !== VERSION ? `<span class="chip">Version ${esc(w.version)}</span>` : w.text !== fullText() ? `<span class="chip warn">Wording was changed</span>` : ""}<button class="btn btn-dark btn-sm" data-wv="${i}" type="button">Open or print</button></div></div></div>`).join("") : `<div class="card empty"><p>No signed waivers yet.</p></div>`}`);
  $("#wcopy").onclick = async () => { try { await navigator.clipboard.writeText(`Before we start, please read and sign my training waiver. It takes about 2 minutes on your phone: ${WAIVER_URL}`); toast("Copied. Paste it in a text."); } catch (e) { toast("Couldn't copy. Open the page and share it instead."); } };
  $$("[data-wv]").forEach((b) => (b.onclick = () => printCopy(waivers[+b.dataset.wv])));
  $$("[data-ar]").forEach((b) => (b.onclick = async () => { try { await store.updateIntake(b.dataset.ar, { status: "archived" }); render(); } catch (e) { toast(authError(e)); } }));
  $$("[data-mk]").forEach((b) => (b.onclick = async () => {
    const x = list.find((q) => q.id === b.dataset.mk), mail = String(x.email).toLowerCase(); b.disabled = true;
    const win = (String(x.summary).match(/^12-week win: (.+)$/m) || [])[1];
    try {
      if (!(await store.getClient(mail))) await store.saveClient(mail, { name: x.name, email: mail, goal: (win || x.goals || "").slice(0, 400), startDate: nextMonday(), created: Date.now(), program: { title: "", notes: [], weeks: blankWeeks() } });
      const priv = await store.getPrivate(mail); if (!priv.notes) await store.savePrivate(mail, { notes: `From sign-up form:\n${x.summary}` });
      await store.updateIntake(x.id, { status: "client" }); toast(`${firstName(x.name)} is a client. Send the invite next.`); location.hash = `#/c/${encodeURIComponent(mail)}/profile`;
    } catch (e) { toast(authError(e)); b.disabled = false; }
  }));
}

/* ------------------------------------------------------------------ coach: library */
async function coachLibrary(id) {
  const lib = await store.getLibrary(); if (id !== renderId) return;
  const ws = lib.workouts || [], names = lib.names || {}, vids = lib.videos || {}, keys = [...new Set([...Object.keys(names), ...Object.keys(vids)])].sort();
  app.innerHTML = `<div class="page-head"><div><div class="eyebrow">Reuse your best work</div><h1 class="display">Library</h1></div></div>
  <h2 class="display sec">Saved workouts</h2>${ws.length ? ws.map((w, i) => `<div class="card"><div class="spread"><b>${esc(w.title)}</b><button class="btn btn-quiet btn-sm" data-dw="${i}" type="button">Remove</button></div><p class="small muted">${esc(w.exercises.map((e) => `${e.name} ${e.rx}`).join(" · "))}</p></div>`).join("") : `<div class="card empty">Build a workout, then tap "Save to my library" to reuse it for anyone.</div>`}
  <h2 class="display sec">Demo videos</h2><form class="card" id="vf"><div class="grid g2"><label class="f"><span>Exercise</span><input class="in" name="n" required></label><label class="f"><span>Video link (YouTube, etc.)</span><input class="in" name="v" type="url" placeholder="https://" required></label></div><div class="err" id="verr"></div><button class="btn btn-dark btn-sm" type="submit">Save video</button><p class="small muted" style="margin-top:8px">New workouts pick up the video automatically whenever you use that exercise.</p></form>
  ${keys.length ? `<div class="card"><table class="tbl"><tbody>${keys.map((k) => `<tr><td><b>${esc(names[k] || k)}</b></td><td class="small">${safeUrl(vids[k]) ? `<a href="${esc(vids[k])}" target="_blank" rel="noopener">▶ Watch</a>` : `<span class="muted">No video</span>`}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  $$("[data-dw]").forEach((b) => (b.onclick = async () => { if (!confirm("Remove this saved workout?")) return; ws.splice(+b.dataset.dw, 1); lib.workouts = ws; await store.saveLibrary(lib); render(); }));
  $("#vf").onsubmit = async (e) => { e.preventDefault(); const n = e.target.n.value.trim(), v = safeUrl(e.target.v.value); if (!n || !v) return ($("#verr").textContent = "Add an exercise and a link that starts with https://"); (lib.names ||= {})[n.toLowerCase()] = n; (lib.videos ||= {})[n.toLowerCase()] = v; try { await store.saveLibrary(lib); toast("Saved"); render(); } catch (ex) { toast(authError(ex)); } };
}

/* ------------------------------------------------------------------ check-in */
async function checkinPage(id) {
  const list = await store.listCheckins(user.email);
  if (id !== renderId) return;
  const scale = (name, lo, hi) => `<div class="scale">${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `<label><input type="radio" name="${name}" value="${n}"><span>${n}</span></label>`).join("")}</div><div class="spread small muted" style="margin-top:4px"><span>${lo}</span><span>${hi}</span></div>`;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Once a month</div><h1 class="display">Check-in</h1></div></div>
  <form id="cf" class="stack">
    <div class="card">
      <div class="grid g3">
        <label class="f"><span>Date</span><input class="in" type="date" name="date" value="${today()}" max="${today()}"></label>
        <label class="f"><span>Bodyweight (lb, optional)</span><input class="in" name="weight" inputmode="decimal"></label>
        <label class="f"><span>Average sleep (hours)</span><input class="in" name="sleep" inputmode="decimal"></label>
      </div>
      <label class="f"><span>Energy this month</span>${scale("energy", "Drained", "Great")}</label>
      <label class="f"><span>Stress this month</span>${scale("stress", "Calm", "Maxed out")}</label>
      <label class="f" style="margin:0"><span>How well did you follow the plan?</span>${scale("adherence", "Barely", "Every session")}</label>
    </div>
    <div class="card">
      <label class="f"><span>Wins</span><textarea class="in" name="wins" placeholder="PRs, habits, anything that went right"></textarea></label>
      <label class="f"><span>What was hard?</span><textarea class="in" name="struggles" placeholder="Schedule, pain, motivation, equipment"></textarea></label>
      <label class="f" style="margin:0"><span>Questions for Cayd</span><textarea class="in" name="questions"></textarea></label>
    </div>
    <div class="err" id="cerr"></div>
    <button class="btn btn-primary btn-block" type="submit">Send check-in</button>
  </form>
  <h2 class="display" style="font-size:1.6rem;margin:34px 0 12px">Past check-ins</h2>
  ${list.length ? list.map((c) => checkinCard(c)).join("") : `<div class="empty">Your check-ins will show up here.</div>`}`;

  let dirty = false;
  $("#cf").addEventListener("input", () => (dirty = true));
  guard = () => (dirty ? "Your check-in isn't sent yet. Leave anyway?" : ""); guard.hash = location.hash;
  $("#cf").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, v = (n) => (f[n]?.value ?? "").trim();
    const data = { date: v("date") || today(), weight: v("weight"), sleep: v("sleep"), energy: v("energy"), stress: v("stress"), adherence: v("adherence"), wins: v("wins"), struggles: v("struggles"), questions: v("questions") };
    if (!data.energy || !data.stress || !data.adherence) return ($("#cerr").textContent = "Pick a number for energy, stress and how well you followed the plan.");
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      await store.addCheckin(user.email, data);
      ping("checkin");
      dirty = false; toast("Check-in sent to Cayd"); render();
    } catch (ex) { $("#cerr").textContent = authError(ex); btn.disabled = false; }
  };
}
function checkinCard(c, coach = false) {
  const m = (label, v, suf = "") => (v ? `<span class="chip">${label} <b>${esc(v)}${suf}</b></span>` : "");
  return `
  <div class="card" data-ci="${esc(c.id)}">
    <div class="spread"><b>${esc(fmtLong(c.date))}</b><div class="row" style="gap:6px">${m("Wt", c.weight, " lb")}${m("Sleep", c.sleep, " h")}${m("Energy", c.energy, "/10")}${m("Stress", c.stress, "/10")}${m("Plan", c.adherence, "/10")}</div></div>
    ${c.wins ? `<p class="small" style="margin-top:10px"><b>Wins:</b> ${esc(c.wins)}</p>` : ""}
    ${c.struggles ? `<p class="small" style="margin-top:6px"><b>Hard:</b> ${esc(c.struggles)}</p>` : ""}
    ${c.questions ? `<p class="small" style="margin-top:6px"><b>Questions:</b> ${esc(c.questions)}</p>` : ""}
    ${coach
      ? `<label class="f" style="margin:14px 0 8px"><span>Your reply (the client sees this)</span><textarea class="in" name="reply">${esc(c.coachReply || "")}</textarea></label><button class="btn btn-dark btn-sm save-reply" type="button">${c.coachReply ? "Update reply" : "Send reply"}</button>`
      : c.coachReply ? `<div class="reply"><b>Cayd:</b> <span style="white-space:pre-wrap">${esc(c.coachReply)}</span></div>` : `<p class="small muted" style="margin-top:10px">Cayd will reply here.</p>`}
  </div>`;
}
function bindLightbox() {
  $$(".photos img").forEach((img) => (img.onclick = () => {
    const lb = document.createElement("div"); lb.className = "lightbox";
    lb.innerHTML = `<img alt="" src="${img.src}">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb);
  }));
}
// Shrink a photo on the phone so it fits in the database. Redrawing it also strips hidden data like GPS location.
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      let size = 720, q = 0.72, out;
      do {
        const s = Math.min(1, size / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q); size -= 120; q -= 0.08;
      } while (out.length > 240000 && size > 300);
      URL.revokeObjectURL(url); res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bad image")); };
    img.src = url;
  });
}

/* ------------------------------------------------------------------ progress (client + coach) */
async function progressPage(email, root, id, asClient = false) {
  const [logs, checkins, client, workouts] = await Promise.all([store.listLogs(email), store.listCheckins(email), asClient ? me : store.getClient(email), store.listWorkouts(email, asClient)]);
  if (id !== renderId) return;
  const asc = (a, b) => String(a.date).localeCompare(String(b.date));
  const L = [...logs].sort(asc), C = [...checkins].sort(asc);

  // top logged load per exercise per session
  const lifts = {};
  for (const l of L) for (const e of l.entries || []) {
    const loads = (e.sets || []).map((s) => num(s.load)).filter((n) => n != null && n > 0);
    if (loads.length) (lifts[e.name] ||= []).push({ x: l.date, y: Math.max(...loads) });
  }
  const liftNames = Object.keys(lifts).sort((a, b) => lifts[b].length - lifts[a].length);
  const weeks = programWeeks(client), wi = weekInfo(client);
  const due = workouts.filter((w) => w.sent && w.date <= today());
  const plannedSoFar = due.length || weeks.slice(0, wi.before ? 0 : wi.w).reduce((a, w) => a + w.days.length, 0);
  const doneSoFar = due.length ? due.filter((w) => logFor(L, w)).length : new Set(L.filter((l) => l.week <= wi.w).map((l) => `${l.week}-${l.day}`)).size;
  const sevenAgo = addDays(today(), -7);
  const thisWeek = L.filter((l) => l.date > sevenAgo).length;

  root.innerHTML = `
  ${asClient ? `<div class="page-head"><div><div class="eyebrow">${esc(client?.program?.title || "")}</div><h1 class="display">Progress</h1></div></div>` : ""}
  <div style="margin-bottom:14px">${xpCard(gameStats(L))}</div>
  <div class="stats">
    <div class="stat"><b>${L.length}</b><span>Sessions logged</span></div>
    <div class="stat"><b>${plannedSoFar ? Math.min(100, Math.round((doneSoFar / plannedSoFar) * 100)) : 0}%</b><span>Of planned sessions so far</span></div>
    <div class="stat"><b>${thisWeek}</b><span>Sessions in the last 7 days</span></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="spread"><h2 style="margin:0">Strength</h2>${liftNames.length ? `<select class="in" id="liftsel" style="width:auto;max-width:100%">${liftNames.map((n) => `<option>${esc(n)}</option>`).join("")}</select>` : ""}</div>
    <div id="liftchart" style="margin-top:12px">${liftNames.length ? "" : `<div class="empty">Log a few sessions with loads and your lifts will chart here.</div>`}</div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h2>Bodyweight</h2>${lineChart([{ name: "lb", color: "var(--ink)", pts: C.filter((c) => num(c.weight)).map((c) => ({ x: c.date, y: num(c.weight) })) }], { unit: " lb", empty: "Add bodyweight in a check-in to see it here." })}</div>
    <div class="card"><h2>How you're feeling</h2>${lineChart([
      { name: "Energy", color: "var(--accent)", pts: C.filter((c) => num(c.energy)).map((c) => ({ x: c.date, y: num(c.energy) })) },
      { name: "Stress", color: "var(--muted)", pts: C.filter((c) => num(c.stress)).map((c) => ({ x: c.date, y: num(c.stress) })) },
      { name: "Sleep h", color: "var(--ink)", pts: C.filter((c) => num(c.sleep)).map((c) => ({ x: c.date, y: num(c.sleep) })) },
    ], { min: 0, empty: "Check-ins will chart here." })}</div>
  </div>`;
  const draw = () => {
    const n = $("#liftsel", root).value;
    $("#liftchart", root).innerHTML = lineChart([{ name: n, color: "var(--accent)", pts: lifts[n] }], { unit: " lb", area: true });
  };
  if (liftNames.length) { $("#liftsel", root).onchange = draw; draw(); }
}

// Small dependency-free SVG line chart. Series share a date x-axis.
function lineChart(series, o = {}) {
  series = series.filter((s) => s.pts?.length);
  const all = series.flatMap((s) => s.pts);
  if (!all.length) return `<div class="empty">${esc(o.empty || "No data yet.")}</div>`;
  const W = 480, H = 220, P = { l: 40, r: 12, t: 14, b: 28 };
  const xs = all.map((p) => toDate(p.x).getTime()), ys = all.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  let y0 = o.min ?? Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= 5; y1 += 5; }
  const padY = (y1 - y0) * 0.12; if (o.min == null) y0 -= padY; y1 += padY;
  const X = (t) => P.l + ((t - x0) / (x1 - x0)) * (W - P.l - P.r);
  const Y = (v) => H - P.b - ((v - y0) / (y1 - y0)) * (H - P.t - P.b);
  const ticks = [0, 0.5, 1].map((f) => y0 + (y1 - y0) * f);
  const grid = ticks.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join("");
  const xl = `<text x="${P.l}" y="${H - 6}">${esc(fmt(iso(new Date(x0))))}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${esc(fmt(iso(new Date(x1))))}</text>`;
  const lines = series.map((s) => {
    const pts = [...s.pts].sort((a, b) => String(a.x).localeCompare(String(b.x)));
    const d = pts.map((p, i) => `${i ? "L" : "M"}${X(toDate(p.x).getTime()).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
    const area = o.area && pts.length > 1 ? `<path d="${d}L${X(toDate(pts.at(-1).x).getTime()).toFixed(1)},${H - P.b}L${X(toDate(pts[0].x).getTime()).toFixed(1)},${H - P.b}Z" fill="${s.color}" opacity=".08"/>` : "";
    const dots = pts.map((p) => `<circle cx="${X(toDate(p.x).getTime()).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.5" fill="var(--paper)" stroke="${s.color}" stroke-width="2"><title>${esc(fmt(p.x))}: ${p.y}${esc(o.unit || "")}</title></circle>`).join("");
    return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }).join("");
  const last = series.length === 1 ? (() => { const p = [...series[0].pts].sort((a, b) => String(a.x).localeCompare(String(b.x))); const f = p[0].y, l = p.at(-1).y; const d = Math.round((l - f) * 10) / 10; return `<div class="small muted" style="margin-bottom:6px">Latest <b style="color:var(--ink)">${l}${esc(o.unit || "")}</b>${p.length > 1 ? ` · ${d >= 0 ? "+" : ""}${d}${esc(o.unit || "")} since ${esc(fmt(p[0].x))}` : ""}</div>`; })() : "";
  const legend = series.length > 1 ? `<div class="row small" style="gap:14px;margin-top:6px">${series.map((s) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${s.color};margin-right:6px"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  return `${last}<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(", "))} chart">${grid}${xl}${lines}</svg>${legend}`;
}

/* ------------------------------------------------------------------ coach: client list */
async function coachHome(id) {
  const clients = await store.listClients();
  const rows = await Promise.all(clients.map(async (c) => {
    const [logs, cis, wos, msgs, priv] = await Promise.all([store.listLogs(c.id), store.listCheckins(c.id), store.listWorkouts(c.id), store.listMessages(c.id), store.getPrivate(c.id)]);
    return { c, lastLog: logs[0], lastCi: cis[0], unreplied: cis.filter((x) => !x.coachReply).length, wos, unread: msgs.filter((m) => m.from === "client" && m.created > (priv.readAt || 0)).length, fresh: logs.filter((l) => !l.coachReply && !l.seen && daysBetween(l.date, today()) <= 7).length, next: wos.filter((w) => w.sent && w.date >= today()).at(-1) };
  }));
  if (id !== renderId) return;
  const signups = (await store.listIntakes().catch(() => [])).filter((x) => x.status === "new").length;
  if (id !== renderId) return;
  rows.sort((a, b) => (b.unread - a.unread) || (b.unreplied - a.unreplied) || String(a.c.name).localeCompare(String(b.c.name)));
  const status = ({ c, lastLog, lastCi, unreplied, wos, unread, fresh, next }) => {
    const out = [], wi = weekInfo(c), plan = programWeeks(c).some((w) => w.days.length) && !wi.done;
    if (unread) out.push(`<span class="chip hot">${unread} message${unread > 1 ? "s" : ""}</span>`);
    if (fresh) out.push(`<span class="chip hot">${fresh} new result${fresh > 1 ? "s" : ""}</span>`);
    if (!next && (wos.length || !plan)) out.push(`<span class="chip warn">Nothing scheduled</span>`);
    else if (next && daysBetween(today(), next.date) < 4) out.push(`<span class="chip">Runs out ${esc(fmt(next.date))}</span>`);
    if (unreplied) out.push(`<span class="chip warn">${unreplied} check-in${unreplied > 1 ? "s" : ""} to review</span>`);
    if (!wi.before && !wi.done && (!lastLog || daysBetween(lastLog.date, today()) > 7)) out.push(`<span class="chip warn">No session in 7+ days</span>`);
    if (!wi.before && (!lastCi || daysBetween(lastCi.date, today()) >= 30)) out.push(`<span class="chip">Check-in due</span>`);
    if (!out.length) out.push(`<span class="chip ok">On track</span>`);
    return out.join(" ");
  };
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Coach dashboard</div><h1 class="display">Clients</h1></div><div class="row">${rows.length ? `<button class="btn btn-ghost" id="todash" type="button">Copy for dashboard</button>` : ""}<button class="btn btn-primary" id="addbtn">+ Add client</button></div></div>
  ${signups ? `<a class="card callout" href="#/signups" style="margin:0 0 14px"><div class="eyebrow">Train with Cayd</div><p><b>${signups} new sign-up${signups > 1 ? "s" : ""}</b> waiting for you ›</p></a>` : ""}
  <form id="addf" class="card" hidden style="margin-bottom:18px">
    <h2>New client</h2>
    <div class="grid g2">
      <label class="f"><span>Name</span><input class="in" name="name" required></label>
      <label class="f"><span>Email (they sign in with this)</span><input class="in" type="email" name="email" required></label>
      <label class="f"><span>Start date</span><input class="in" type="date" name="start" value="${nextMonday()}"></label>
      <label class="f"><span>Starting program</span><select class="in" name="tpl"><option value="">Blank (I'll build it)</option>${TEMPLATES.map((t) => `<option value="${t.id}">${esc(t.title)} · ${esc(t.cat)}</option>`).join("")}</select></label>
    </div>
    <label class="f"><span>Goal</span><input class="in" name="goal" placeholder="e.g. First Hyrox in March, deadlift 300, feel good again"></label>
    <div class="err" id="adderr"></div>
    <div class="row"><button class="btn btn-dark" type="submit">Create client</button><button class="btn btn-quiet" type="button" id="addcancel">Cancel</button></div>
  </form>
  ${rows.length ? `<div class="card" style="padding:6px 6px"><div class="scroll-x"><table class="tbl">
    <thead><tr><th>Client</th><th>Booked to</th><th>Last session</th><th>Last check-in</th><th>Status</th></tr></thead>
    <tbody>${rows.map((r) => { const wi = weekInfo(r.c); return `<tr class="link" data-h="#/c/${encodeURIComponent(r.c.id)}/${r.unread ? "messages" : r.unreplied ? "checkins" : r.fresh ? "sessions" : "calendar"}">
      <td><b>${esc(r.c.name || r.c.id)}</b><div class="small muted">${esc(r.c.program?.title || r.c.goal || "")}</div></td>
      <td>${r.next ? esc(fmt(r.next.date)) : "–"}</td>
      <td>${r.lastLog ? esc(fmt(r.lastLog.date)) : "–"}</td>
      <td>${r.lastCi ? esc(fmt(r.lastCi.date)) : "–"}</td>
      <td>${status(r)}</td></tr>`; }).join("")}</tbody></table></div></div>`
    : `<div class="card empty"><p><b>No clients yet.</b></p><p class="small">Add your first client, pick a starting program, then send them their invite.</p></div>`}`;
  $$("tr.link").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.h)));
  const f = $("#addf");
  if (rows.length) {
    let text = ""; const td = $("#todash");
    td.onclick = async () => { // two taps if it's slow: browsers only allow copying right after a tap
      if (!text) { td.disabled = true; td.textContent = "Gathering…"; try { text = await copyForDashboard(clients); } catch (e) { toast(authError(e)); } td.disabled = false; td.textContent = "Copy for dashboard"; if (!text) return; }
      try { await navigator.clipboard.writeText(text); toast("Copied. Paste it in your dashboard."); text = ""; } catch (e) { td.textContent = "Ready: tap to copy"; }
    };
  }
  $("#addbtn").onclick = () => { f.hidden = false; f.name.focus(); };
  $("#addcancel").onclick = () => (f.hidden = true);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const email = f.email.value.trim().toLowerCase(), err = $("#adderr");
    if (!f.name.value.trim()) return (err.textContent = "Add a name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return (err.textContent = "Add a valid email.");
    if (email === COACH_EMAIL.toLowerCase()) return (err.textContent = "That's your coach email.");
    if (await store.getClient(email)) return (err.textContent = "A client with that email already exists.");
    const tpl = TEMPLATES.find((t) => t.id === f.tpl.value);
    await store.saveClient(email, {
      name: f.name.value.trim(), email, goal: f.goal.value.trim(), startDate: f.start.value || nextMonday(), created: Date.now(),
      program: tpl ? { title: tpl.title, templateId: tpl.id, notes: tpl.notes, weeks: clone(tpl.weeks) } : { title: "", notes: [], weeks: blankWeeks() },
    });
    toast("Client created. Send the invite next.");
    location.hash = `#/c/${encodeURIComponent(email)}/profile`;
  };
}
const blankWeeks = () => Array.from({ length: 8 }, () => ({ note: "", days: [] }));

/* ------------------------------------------------------------------ coach: one client */
async function coachClient(email, tab, id, arg) {
  const c = await store.getClient(email);
  if (id !== renderId) return;
  if (!c) { app.innerHTML = `<div class="empty">Client not found. <a href="#/">Back to clients</a></div>`; return; }
  const wi = weekInfo(c);
  const T = [["calendar", "Calendar"], ["messages", "Messages"], ["sessions", "Results"], ["program", "Full plan"], ["checkins", "Check-ins"], ["progress", "Progress"], ["profile", "Profile & invite"]];
  app.innerHTML = `
  <div class="page-head"><div><a class="btn btn-quiet btn-sm" href="#/" style="margin-left:-12px">‹ Clients</a><h1 class="display">${esc(c.name || c.id)}</h1>
    <div class="small muted">${esc(c.id)} · ${wi.before ? `starts ${esc(fmtLong(c.startDate))}` : `since ${esc(fmt(c.startDate))}`}${c.goal ? ` · ${esc(c.goal)}` : ""}</div></div></div>
  <nav class="tabs">${T.map(([k, t]) => `<a href="#/c/${encodeURIComponent(c.id)}/${k}" class="${k === tab ? "on" : ""}">${t}</a>`).join("")}</nav>
  <div id="pane"></div>`;
  const pane = $("#pane");
  if (tab === "calendar") return coachCalendar(c, pane, id, arg);
  if (tab === "messages") return chatPage(c.id, pane, "coach", c.name, id);
  if (tab === "program") return programEditor(c, pane);
  if (tab === "sessions") return coachSessions(c, pane, id);
  if (tab === "checkins") return coachCheckins(c, pane, id);
  if (tab === "progress") return progressPage(c.id, pane, id);
  return coachProfile(c, pane);
}

function programEditor(c, pane) {
  const prog = c.program?.weeks?.length ? clone(c.program) : { title: "", notes: [], weeks: blankWeeks() };
  while (prog.weeks.length < 8) prog.weeks.push({ note: "", days: [] });
  let w = Math.max(0, weekInfo(c).w - 1), dirty = false;
  guard = () => (dirty ? "You have unsaved program changes. Leave without saving?" : ""); guard.hash = location.hash;

  const draw = () => {
    const wk = prog.weeks[w];
    pane.innerHTML = `
    <div class="card">
      <div class="grid g2">
        <label class="f"><span>Program name</span><input class="in" data-p="title" value="${esc(prog.title)}"></label>
        <label class="f"><span>Replace with a template</span><div class="row" style="flex-wrap:nowrap"><select class="in" id="tplsel"><option value="">Choose…</option>${TEMPLATES.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("")}</select><button class="btn btn-ghost btn-sm" type="button" data-a="tpl">Load</button></div></label>
      </div>
      <label class="f" style="margin:0"><span>Coach's notes (one per line, shown to the client)</span><textarea class="in" data-p="notes">${esc((prog.notes || []).join("\n"))}</textarea></label>
    </div>
    <div class="spread" style="margin:20px 0 10px">${weekStrip(w + 1, weekInfo(c).w, () => "#", prog.weeks.length).replace(/href="#"/g, 'href="#" data-a="wk"')}</div>
    <div class="card">
      <div class="spread"><h2 style="margin:0">Week ${w + 1}</h2><div class="row" style="gap:6px">
        ${w < prog.weeks.length - 1 ? `<button class="btn btn-quiet btn-sm" type="button" data-a="copy">Copy to weeks ${w + 2}-${prog.weeks.length}</button>` : ""}
        ${w > 0 ? `<button class="btn btn-quiet btn-sm" type="button" data-a="pull">Copy from week ${w}</button>` : ""}
      </div></div>
      <label class="f" style="margin:10px 0 0"><span>Week focus (shown to the client)</span><input class="in" data-p="note" value="${esc(wk.note || "")}"></label>
    </div>
    ${wk.days.map((d, i) => `
    <div class="ed-day">
      <div class="row" style="flex-wrap:nowrap">
        <input class="in" data-p="d.${i}.name" value="${esc(d.name)}" placeholder="Day name" style="font-weight:700">
        ${i > 0 ? `<button class="x" type="button" data-a="dup" data-i="${i}" title="Move up">↑</button>` : ""}
        <button class="x" type="button" data-a="deld" data-i="${i}" title="Delete day">×</button>
      </div>
      <input class="in" data-p="d.${i}.note" value="${esc(d.note || "")}" placeholder="Session note (optional)" style="margin-top:6px">
      <div class="ed-head"><span>Exercise</span><span>Sets x reps / dose</span><span>Notes</span></div>
      ${d.exercises.map((e, j) => `
      <div class="ed-ex">
        <input data-p="d.${i}.e.${j}.name" value="${esc(e.name)}" placeholder="Exercise">
        <input data-p="d.${i}.e.${j}.rx" value="${esc(e.rx)}" placeholder="3 x 10">
        <input class="ed-notes" data-p="d.${i}.e.${j}.notes" value="${esc(e.notes || "")}" placeholder="Cue or load note">
        <button class="x" type="button" data-a="dele" data-i="${i}" data-j="${j}" title="Remove">×</button>
      </div>`).join("")}
      <button class="btn btn-quiet btn-sm" type="button" data-a="adde" data-i="${i}" style="margin-top:8px">+ Exercise</button>
    </div>`).join("")}
    <button class="btn btn-ghost btn-sm" type="button" data-a="addd" style="margin-top:12px">+ Add a day</button>
    <div class="savebar"><button class="btn btn-primary" style="flex:1" type="button" data-a="save">Save program</button></div>`;
  };
  pane.oninput = (e) => {
    const p = e.target.dataset.p; if (!p) return;
    dirty = true;
    const v = e.target.value, wk = prog.weeks[w], k = p.split(".");
    if (p === "title") prog.title = v;
    else if (p === "notes") prog.notes = v.split("\n").map((s) => s.trim()).filter(Boolean);
    else if (p === "note") wk.note = v;
    else if (k[0] === "d" && k[2] === "e") wk.days[+k[1]].exercises[+k[3]][k[4]] = v;
    else if (k[0] === "d") wk.days[+k[1]][k[2]] = v;
  };
  pane.onclick = async (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    e.preventDefault();
    const a = b.dataset.a, wk = prog.weeks[w], i = +b.dataset.i, j = +b.dataset.j;
    if (a === "wk") { w = +b.textContent.replace("W", "") - 1; draw(); return; }
    if (a === "save") {
      b.disabled = true;
      try { await store.saveClient(c.id, { program: prog }); c.program = clone(prog); dirty = false; toast("Program saved"); }
      catch (ex) { toast(authError(ex)); }
      b.disabled = false; return;
    }
    dirty = true;
    if (a === "tpl") {
      const t = TEMPLATES.find((x) => x.id === $("#tplsel", pane).value); if (!t) return;
      if (!confirm(`Replace the whole plan with ${t.title}? Save afterwards to keep it.`)) return;
      Object.assign(prog, { title: t.title, templateId: t.id, notes: clone(t.notes), weeks: clone(t.weeks) });
      w = Math.min(w, prog.weeks.length - 1);
    }
    if (a === "copy" && confirm(`Copy week ${w + 1}'s sessions over weeks ${w + 2}-${prog.weeks.length}?`)) for (let k = w + 1; k < prog.weeks.length; k++) prog.weeks[k].days = clone(wk.days);
    if (a === "pull") wk.days = clone(prog.weeks[w - 1].days);
    if (a === "addd") wk.days.push({ name: `Day ${wk.days.length + 1}`, note: "", exercises: [{ name: "", rx: "", notes: "" }] });
    if (a === "deld" && confirm(`Delete ${wk.days[i].name || "this day"}?`)) wk.days.splice(i, 1);
    if (a === "dup") [wk.days[i - 1], wk.days[i]] = [wk.days[i], wk.days[i - 1]];
    if (a === "adde") wk.days[i].exercises.push({ name: "", rx: "", notes: "" });
    if (a === "dele") wk.days[i].exercises.splice(j, 1);
    draw();
  };
  draw();
}

async function coachSessions(c, pane, id) {
  const logs = await store.listLogs(c.id);
  if (id !== renderId) return;
  pane.innerHTML = logs.length ? logs.map((l) => `
    <div class="card">
      <div class="spread"><div><b>${esc(l.dayName || `Day ${l.day + 1}`)}</b> ${l.week ? `<span class="muted small">· week ${esc(l.week)}</span>` : ""}</div><div class="row" style="gap:6px">${l.feel ? `<span class="chip">Felt ${esc(l.feel)}/10</span>` : ""}<span class="chip dark">${esc(fmtLong(l.date))}</span></div></div>
      <table class="tbl" style="margin-top:8px"><tbody>${(l.entries || []).map((e) => `<tr><td style="width:45%"><b>${esc(e.name)}</b><div class="small muted">${esc(e.rx)}</div></td><td class="small">${e.sets?.length ? e.sets.map((s) => `${esc(s.load || "–")} × ${esc(s.reps || "–")}${s.rpe ? ` <span class="muted">@${esc(s.rpe)}</span>` : ""}`).join("<br>") : '<span class="muted">Skipped</span>'}</td></tr>`).join("")}</tbody></table>
      ${l.notes ? `<div class="reply"><b>Note:</b> ${esc(l.notes)}</div>` : ""}
      ${num(l.photos) > 0 ? `<div class="photos"><button class="btn btn-quiet btn-sm" type="button" data-pics="${esc(l.id)}">See ${num(l.photos) === 1 ? "photo" : `${num(l.photos)} photos`}</button></div>` : ""}
      <label class="f" style="margin:12px 0 8px"><span>Your reply</span><textarea class="in" data-lr="${esc(l.id)}" style="min-height:52px" placeholder="Bar speed looked great. Add 5 lb next week.">${esc(l.coachReply || "")}</textarea></label><button class="btn btn-dark btn-sm" type="button" data-ls="${esc(l.id)}">${l.coachReply ? "Update reply" : "Send reply"}</button>
    </div>`).join("") : `<div class="card empty">No sessions logged yet.</div>`;
  $$("[data-pics]", pane).forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { const p = (await store.getPhotos(c.id, b.dataset.pics)).map(safeImg).filter(Boolean); b.parentElement.innerHTML = p.map((s, k) => `<img alt="Lift photo ${k + 1}" src="${s}">`).join("") || `<span class="small muted">No photos here anymore.</span>`; bindLightbox(); }
    catch (e) { toast(authError(e)); b.disabled = false; }
  }));
  $$("[data-ls]", pane).forEach((b) => (b.onclick = async () => { b.disabled = true; try { await store.updateLog(c.id, b.dataset.ls, { coachReply: $(`[data-lr="${b.dataset.ls}"]`, pane).value.trim() }); toast("Reply saved"); b.textContent = "Update reply"; } catch (e) { toast(authError(e)); } b.disabled = false; }));
  logs.filter((l) => !l.seen).slice(0, 20).forEach((l) => store.updateLog(c.id, l.id, { seen: true }).catch(() => {}));
}

async function coachCheckins(c, pane, id) {
  const list = await store.listCheckins(c.id);
  if (id !== renderId) return;
  pane.innerHTML = list.length ? list.map((x) => checkinCard(x, true)).join("") : `<div class="card empty">No check-ins yet. Clients are asked once a month.</div>`;
  $$(".save-reply", pane).forEach((b) => (b.onclick = async () => {
    const card = b.closest("[data-ci]"), reply = card.querySelector("[name=reply]").value.trim();
    b.disabled = true;
    try { await store.updateCheckin(c.id, card.dataset.ci, { coachReply: reply, replyDate: today() }); toast("Reply saved. The client sees it on their next visit."); b.textContent = "Update reply"; }
    catch (ex) { toast(authError(ex)); }
    b.disabled = false;
  }));
}

async function coachProfile(c, pane) {
  const priv = await store.getPrivate(c.id);
  const link = `${SITE_URL}#join/${encodeURIComponent(c.id)}`;
  const msg = `${firstName(c.name)}, your Xitzone training is ready. Tap this on your phone to get in:\n\n${link}\n\nUse this email: ${c.id}. Then add it to your home screen so it's one tap away.\n\nCayd`;
  pane.innerHTML = `
  <div class="grid g2">
    <form class="card" id="pf">
      <h2>Profile</h2>
      <label class="f"><span>Name</span><input class="in" name="name" value="${esc(c.name || "")}"></label>
      <label class="f"><span>Goal (the client sees this)</span><input class="in" name="goal" value="${esc(c.goal || "")}"></label>
      <label class="f"><span>Program start date (week 1, day 1)</span><input class="in" type="date" name="start" value="${esc(c.startDate || "")}"></label>
      <label class="f"><span>Private notes (only you see these)</span><textarea class="in" name="priv" style="min-height:120px">${esc(priv.notes || "")}</textarea></label>
      <button class="btn btn-dark" type="submit">Save profile</button>
    </form>
    <div class="card">
      <h2>Invite</h2>
      <p class="small muted" style="margin-bottom:10px">Send this to ${esc(firstName(c.name))}. The link fills in their email on the sign-up page.</p>
      <div class="copybox" id="msg">${esc(msg)}</div>
      <div class="row" style="margin-top:12px">
        <a class="btn btn-primary btn-sm" href="sms:?&body=${encodeURIComponent(msg)}">Text it</a>
        <button class="btn btn-ghost btn-sm" id="qr" type="button">Show QR code</button>
        <button class="btn btn-ghost btn-sm" id="copy" type="button">Copy message</button>
        <a class="btn btn-ghost btn-sm" href="mailto:${encodeURIComponent(c.id)}?subject=${encodeURIComponent("Your Xitzone coaching portal")}&body=${encodeURIComponent(msg)}">Open in email</a>
      </div>
      <hr>
      <h2>Remove client</h2>
      <p class="small muted">Deletes their program, sessions and check-ins. Their login stays but shows nothing.</p>
      <button class="btn btn-danger btn-sm" id="del" type="button" style="margin-top:10px">Delete ${esc(firstName(c.name))}</button>
    </div>
  </div>`;
  $("#qr").onclick = () => showQr(link, firstName(c.name));
  $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(msg); toast("Copied"); } catch (e) { getSelection().selectAllChildren($("#msg")); toast("Select-all done: copy it"); } };
  $("#pf").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    await store.saveClient(c.id, { name: f.name.value.trim(), goal: f.goal.value.trim(), startDate: f.start.value });
    await store.savePrivate(c.id, { notes: f.priv.value });
    toast("Profile saved"); render();
  };
  $("#del").onclick = async () => {
    const typed = prompt(`This permanently deletes everything for ${c.name}. Type DELETE to confirm.`);
    if (typed !== "DELETE") return;
    await store.deleteClient(c.id); toast("Client deleted"); location.hash = "#/";
  };
}

// The browser refuses this file if a single byte differs from the version checked here.
const loadQr = () => window.qrcode ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.crossOrigin = "anonymous";
  s.integrity = "sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k"; s.onload = ok; s.onerror = no; document.head.append(s);
});
// In person: the client points their camera at Cayd's screen and lands on their own sign-in page.
async function showQr(link, name) {
  let svg = "";
  try { await loadQr(); const q = window.qrcode(0, "M"); q.addData(link); q.make(); svg = q.createSvgTag({ cellSize: 8, margin: 16, scalable: true }); }
  catch (e) { return toast("Couldn't make the code. Text the link instead."); }
  const el = document.createElement("div"); el.className = "lightbox"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Sign-up code");
  el.innerHTML = `<div class="qr"><div class="display">${esc(name)}, scan to join</div>${svg}<button class="btn btn-dark btn-block" type="button">Done</button></div>`;
  el.onclick = () => el.remove(); document.body.append(el); $("button", el).focus();
}

/* ------------------------------------------------------------------ booking
   Hours are kept in Cayd's time zone. Each session stores the exact moment (at), so clients elsewhere see their own time. */
const HOUR = 36e5, WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], myTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const BK0 = () => ({ on: false, tz: myTz(), mins: 60, notice: 12, cancel: 24, ahead: 21, max: 4, type: "In person", place: "", hours: { 0: ["06:00-11:00", "16:00-19:00"], 1: ["06:00-11:00", "16:00-19:00"], 2: ["06:00-11:00", "16:00-19:00"], 3: ["06:00-11:00", "16:00-19:00"], 4: ["06:00-11:00"], 5: [], 6: [] } });
const wall = (at, tz) => { const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at)) o[p.type] = p.value; return { date: `${o.year}-${o.month}-${o.day}`, time: `${o.hour}:${o.minute}` }; };
const asUtc = (date, time) => Date.parse(`${date}T${time}:00Z`);
function moment(date, time, tz) { const u = asUtc(date, time), off = (t) => { const w = wall(t, tz); return asUtc(w.date, w.time) - Math.floor(t / 6e4) * 6e4; }; return u - off(u - off(u)); }
const atDay = (at, tz) => new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: tz });
const atTime = (at, tz) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz });
const slotId = (date, time) => `${date}_${time.replace(":", "")}`;
const sid = () => "se_" + [...crypto.getRandomValues(new Uint8Array(10))].map((b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hrs = (n) => (n >= 48 && n % 24 === 0 ? `${n / 24} days` : `${n} hour${n === 1 ? "" : "s"}`);
function openSlots(b, busy, now = Date.now()) {
  const out = [], start = wall(now, b.tz).date;
  for (let i = 0; i <= b.ahead; i++) {
    const date = addDays(start, i); if ((b.off || []).includes(date)) continue;
    for (const r of b.hours?.[(toDate(date).getDay() + 6) % 7] || []) {
      const [f, t] = r.split("-").map(toMin);
      for (let m = f; m + b.mins <= t; m += b.mins) {
        const time = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, at = moment(date, time, b.tz);
        if (at >= now + b.notice * HOUR && !busy.some((x) => x.at < at + b.mins * 6e4 && x.at + x.mins * 6e4 > at)) out.push({ at, slot: slotId(date, time) });
      }
    }
  }
  return out;
}
const upcoming = (l) => l.filter((s) => s.status === "booked" && s.at + s.mins * 6e4 > Date.now());
const tzNote = (at) => (bk && wall(at, bk.tz).time !== wall(at, myTz()).time ? ` <span class="muted">(${esc(atTime(at, bk.tz))} for Cayd)</span>` : "");
const sessLine = (s) => `${esc(s.type || "Session")}, ${s.mins} min${s.place ? ` · ${safeUrl(s.place) ? `<a href="${esc(safeUrl(s.place))}" target="_blank" rel="noopener">Join the call</a>` : esc(s.place)}` : ""}`;
function addToCalendar(s) {
  const z = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ""), t = (v) => String(v).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Xitzone//Coaching//EN", "BEGIN:VEVENT", `UID:${s.id}@xitzone.com`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(s.at)}`, `DTEND:${z(s.at + s.mins * 6e4)}`, "SUMMARY:Training with Cayd", ...(s.place ? [`LOCATION:${t(s.place)}`] : []), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Training with Cayd", "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "xitzone-session.ics"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
// Home screen: the next session, or a nudge to book one.
async function sessionCard(id) {
  const next = upcoming(await store.listSessions(user.email).catch(() => []))[0];
  if (id !== renderId || (!next && !bk?.on)) return;
  const el = document.createElement(bk?.on ? "a" : "div"); el.className = "card callout"; if (bk?.on) el.href = "#/book";
  el.innerHTML = next ? `<div class="eyebrow">Next session with Cayd</div><p><b>${esc(atDay(next.at))}, ${esc(atTime(next.at))}</b></p><p class="small muted">${esc(next.type || "Session")}, ${next.mins} min</p>` : `<div class="spread"><div><div class="eyebrow">Train with Cayd</div><p><b>Book a session</b></p></div><span class="btn btn-primary btn-sm">See open times</span></div>`;
  $(".hero")?.after(el);
}
let bookDay = "";
async function bookPage(id) {
  const [fresh, mine, busy] = await Promise.all([store.getBooking(), store.listSessions(user.email), store.listBusy(Date.now() - 24 * HOUR)]);
  if (id !== renderId) return;
  bk = fresh; if (!bk?.on) { app.innerHTML = `<div class="empty">Booking is closed right now. Message Cayd to set up a time.</div>`; return; }
  const up = upcoming(mine), full = up.length >= bk.max, days = new Map();
  for (const s of openSlots(bk, busy)) { const d = iso(new Date(s.at)); days.has(d) ? days.get(d).push(s) : days.set(d, [s]); }
  if (!days.has(bookDay)) bookDay = [...days.keys()][0] || "";
  let pick = null;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Train with Cayd</div><h1 class="display">Book a session</h1></div></div>
  ${up.map((s) => { const late = s.at < Date.now() + bk.cancel * HOUR; return `<div class="card booked"><div class="spread"><div><b>${esc(atDay(s.at))}, ${esc(atTime(s.at))}</b>${tzNote(s.at)}<p class="small muted">${sessLine(s)}</p></div><span class="chip ok">Booked</span></div><div class="row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-ics="${esc(s.id)}">Add to calendar</button>${late ? `<a class="btn btn-quiet btn-sm" href="#/chat">Message Cayd to change it</a>` : `<button class="btn btn-quiet btn-sm" type="button" data-cancel="${esc(s.id)}">Cancel session</button>`}</div></div>`; }).join("")}
  <h2 class="display sec">Open times</h2>
  ${full ? `<div class="card">You have ${up.length} sessions booked, which is the most at one time. Finish or cancel one to book more.</div>` : !days.size ? `<div class="card empty">No open times in the next ${bk.ahead} days. <a href="#/chat">Message Cayd</a> and get something set up.</div>` : `
  <div class="weeks bdays" role="group" aria-label="Day">${[...days].map(([d, l]) => `<button type="button" data-day="${d}">${esc(fmt(d, { weekday: "short" }))}<b>${toDate(d).getDate()}</b><small>${l.length} open</small></button>`).join("")}</div><div id="times"></div>`}
  <p class="small muted" style="margin-top:14px">${bk.cancel ? `Cancel up to ${hrs(bk.cancel)} before. After that, message Cayd.` : "You can cancel any time before the session."}</p>`;
  const times = () => {
    if (!$("#times")) return;
    $$("[data-day]").forEach((b) => { b.classList.toggle("on", b.dataset.day === bookDay); b.setAttribute("aria-pressed", b.dataset.day === bookDay); });
    $("#times").innerHTML = `<p style="margin:14px 0 8px"><b>${esc(fmt(bookDay, { weekday: "long", month: "long", day: "numeric" }))}</b></p><div class="slots">${days.get(bookDay).map((s) => `<button type="button" data-slot="${s.slot}" class="${s === pick ? "on" : ""}" aria-pressed="${s === pick}">${esc(atTime(s.at))}</button>`).join("")}</div>
    ${pick ? `<div class="savebar"><button class="btn btn-primary btn-block" id="bookit" type="button">Book ${esc(atDay(pick.at))}, ${esc(atTime(pick.at))}</button></div><p class="small">${sessLine(bk)}${tzNote(pick.at)}</p>` : ""}<div class="err" id="berr" role="alert"></div>`;
    if (pick) $("#bookit").onclick = bookIt;
  };
  async function bookIt() {
    const btn = $("#bookit"), p = pick, key = sid(); btn.disabled = true; btn.textContent = "Booking…";
    const data = { at: p.at, mins: bk.mins, type: bk.type, place: bk.place, status: "booked", by: "client", slot: p.slot, changed: Date.now() };
    try { await store.book(user.email, key, data); }
    catch (e) {
      if (!String(e?.code).includes("permission-denied")) { $("#berr").textContent = authError(e); btn.disabled = false; btn.textContent = "Try again"; return; }
      const taken = (await store.listBusy(Date.now() - 24 * HOUR).catch(() => [])).some((x) => x.id === p.slot);
      if (id === renderId) { await render(); toast(taken ? "Someone just took that time. Pick another." : "That time can't be booked. Pick another or message Cayd."); } return;
    }
    ping("client");
    if (id !== renderId) return;
    app.innerHTML = `<div class="victory"><div class="eyebrow">You're booked</div><h1 class="display">${esc(atDay(p.at))}<br>${esc(atTime(p.at))}</h1><p class="muted">${sessLine(bk)}${tzNote(p.at)}</p><div class="stack" style="margin-top:22px"><button class="btn btn-primary btn-block" id="ics" type="button">Add to calendar</button><button class="btn btn-ghost btn-block" id="more" type="button">Done</button></div></div>`;
    window.scrollTo(0, 0); $("#ics").onclick = () => addToCalendar({ id: key, ...data }); $("#more").onclick = () => render();
  }
  times();
  app.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.day) { bookDay = d.day; pick = null; times(); }
    else if (d.slot) { pick = days.get(bookDay).find((s) => s.slot === d.slot); times(); $("#bookit").focus({ preventScroll: true }); }
    else if (d.ics) addToCalendar(up.find((s) => s.id === d.ics));
    else if (d.cancel) {
      const s = up.find((x) => x.id === d.cancel); if (!confirm(`Cancel ${atDay(s.at)} at ${atTime(s.at)}? The time opens up for someone else.`)) return;
      b.disabled = true;
      try { await store.cancelSession(user.email, s); ping("client"); await render(); toast("Session cancelled"); }
      catch (ex) { b.disabled = false; toast(String(ex?.code).includes("permission-denied") ? "It's too late to cancel here. Message Cayd." : authError(ex)); }
    }
  };
}
const needRules = () => { app.innerHTML = `<div class="empty"><p><b>One setup step left.</b></p><p>Booking needs the new Firebase rules. Follow "Client booking" in HOSTING_GUIDE.md, then reload.</p><p style="margin-top:14px"><a class="btn btn-ghost btn-sm" href="#/">Clients</a></p></div>`; };
const rulesReady = () => store.getBooking().then(() => true, (e) => { if (String(e?.code).includes("permission-denied")) return false; throw e; });
async function coachSchedule(id) {
  if (!(await rulesReady())) { if (id === renderId) needRules(); return; }
  const [saved, clients] = await Promise.all([store.getBooking(), store.listClients()]);
  const all = (await Promise.all(clients.map(async (c) => (await store.listSessions(c.id)).map((s) => ({ ...s, c }))))).flat();
  if (id !== renderId) return;
  const b = { ...BK0(), ...saved }, up = upcoming(all).sort((x, y) => x.at - y.at), sel = (n, list) => `<select class="in" name="${n}">${list.map(([v, t]) => `<option value="${v}" ${v === b[n] ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  let off = (b.off || []).filter((d) => d >= today()).sort();
  let dirty = false; guard = () => (dirty ? "Your booking hours aren't saved. Leave anyway?" : ""); guard.hash = location.hash;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Sessions</div><h1 class="display">Schedule</h1></div><span class="chip ${b.on ? "ok" : ""}">${b.on ? "Booking is open" : "Booking is off"}</span></div>
  ${up.length ? up.map((s) => `<div class="card booked"><div class="spread"><div><b>${esc(atDay(s.at, b.tz))}, ${esc(atTime(s.at, b.tz))}</b> <a href="#/c/${encodeURIComponent(s.c.id)}/calendar">${esc(s.c.name || s.c.id)}</a><p class="small muted">${sessLine(s)}${s.by === "client" ? " · booked by client" : ""}</p></div><button class="btn btn-quiet btn-sm" type="button" data-cancel="${esc(s.id)}">Cancel</button></div></div>`).join("") : `<div class="card empty">No sessions coming up.</div>`}
  <h2 class="display sec">Booking hours</h2>
  <form class="card" id="bf">
    <label class="pill" style="display:inline-block;margin-bottom:16px"><input type="checkbox" name="on" ${b.on ? "checked" : ""}><span>Let clients book themselves</span></label>
    <div class="hoursgrid">${WEEK.map((d, i) => { const w = b.hours[i] || []; return `<b>${d}</b>${[0, 1].map((k) => { const [f, t] = (w[k] || "-").split("-"); return `<span class="hr"><input class="in" type="time" name="h${i}${k}f" value="${esc(f)}" aria-label="${d} ${k ? "second " : ""}opens"><span>to</span><input class="in" type="time" name="h${i}${k}t" value="${esc(t)}" aria-label="${d} ${k ? "second " : ""}closes"></span>`; }).join("")}`; }).join("")}</div>
    <p class="small muted" style="margin:10px 0 18px">Two blocks a day, so you can keep midday free. Clear a block to close it. Times are ${esc(b.tz.replace(/_/g, " "))}.</p>
    <div class="grid g3">
      <label class="f"><span>Session length</span>${sel("mins", [[30, "30 min"], [45, "45 min"], [60, "60 min"], [75, "75 min"], [90, "90 min"]])}</label>
      <label class="f"><span>Book at least this far ahead</span>${sel("notice", [[1, "1 hour"], [4, "4 hours"], [12, "12 hours"], [24, "24 hours"], [48, "2 days"]])}</label>
      <label class="f"><span>Cancel up to</span>${sel("cancel", [[0, "Any time before"], [4, "4 hours before"], [12, "12 hours before"], [24, "24 hours before"], [48, "2 days before"]])}</label>
      <label class="f"><span>Calendar opens</span>${sel("ahead", [[7, "1 week out"], [14, "2 weeks out"], [21, "3 weeks out"], [42, "6 weeks out"]])}</label>
      <label class="f"><span>Most booked at once, per client</span>${sel("max", [1, 2, 3, 4, 6, 8, 12].map((n) => [n, n]))}</label>
      <label class="f"><span>Type</span>${sel("type", ["In person", "Video call", "Assessment"].map((t) => [t, t]))}</label>
    </div>
    <div class="f"><b class="small">Days off</b><div class="row" style="margin:8px 0 16px"><input class="in" type="date" id="offd" min="${today()}" aria-label="Day off" style="width:auto"><button class="btn btn-ghost btn-sm" type="button" id="offadd">Add day off</button><span class="row" id="offl"></span></div></div>
    <label class="f"><span>Place or video link (clients see this)</span><input class="in" name="place" value="${esc(b.place)}" maxlength="200" placeholder="Main gym"></label>
    <div class="err" id="bferr" role="alert"></div><button class="btn btn-primary" type="submit">Save booking hours</button>
  </form>
  <p class="small muted" style="margin-top:12px">Sessions on your coach desk block these times once you send them over from its Schedule page.</p>`;
  const drawOff = () => { $("#offl").innerHTML = off.map((d) => `<button class="btn btn-quiet btn-sm" type="button" data-off="${d}" aria-label="Remove ${esc(fmtLong(d))}">${esc(fmtLong(d))} ×</button>`).join(""); $$("[data-off]").forEach((x) => (x.onclick = () => { off = off.filter((d) => d !== x.dataset.off); dirty = true; drawOff(); })); };
  drawOff(); $("#offadd").onclick = () => { const v = $("#offd").value; if (!v || v < today()) return; off = [...new Set([...off, v])].sort(); $("#offd").value = ""; dirty = true; drawOff(); };
  const f = $("#bf"); f.oninput = () => (dirty = true);
  f.onsubmit = async (e) => {
    e.preventDefault(); const hours = {}, err = (m) => ($("#bferr").textContent = m), mins = +f.mins.value;
    for (let i = 0; i < 7; i++) { hours[i] = []; let end = -1; for (const k of [0, 1]) { const a = f[`h${i}${k}f`].value, z = f[`h${i}${k}t`].value; if (!a && !z) continue; if (!a || !z) return err(`${WEEK[i]} needs both an open and a close time.`); if (toMin(z) - toMin(a) < mins) return err(`${WEEK[i]} ${a} to ${z} is too short for one session.`); if (toMin(a) < end) return err(`${WEEK[i]}'s two blocks overlap.`); end = toMin(z); hours[i].push(`${a}-${z}`); } }
    if (f.on.checked && !Object.values(hours).some((h) => h.length)) return err("Add hours for at least one day.");
    try { await store.saveBooking({ on: f.on.checked, tz: b.tz, mins, notice: +f.notice.value, cancel: +f.cancel.value, ahead: +f.ahead.value, max: +f.max.value, type: f.type.value, place: f.place.value.trim(), hours, off }); dirty = false; await render(); toast(f.on.checked ? "Saved. Clients can book now." : "Saved. Booking is off."); }
    catch (ex) { err(String(ex?.code).includes("permission-denied") ? "Firebase needs the new rules first. See the booking steps in HOSTING_GUIDE.md." : authError(ex)); }
  };
  $$("[data-cancel]").forEach((x) => (x.onclick = async () => { const s = up.find((q) => q.id === x.dataset.cancel); if (!confirm(`Cancel ${s.c.name || s.c.id}, ${atDay(s.at, b.tz)} at ${atTime(s.at, b.tz)}? They aren't told automatically.`)) return; x.disabled = true; try { await store.cancelSession(s.c.id, s); if (!dirty) await render(); else x.closest(".card").remove(); toast("Cancelled. Send them a message."); } catch (e) { x.disabled = false; toast(authError(e)); } }));
}
// Sessions from the coach desk: #/importcal/<base64url JSON>. They land on each client's portal and block the time.
function readCal(b64) {
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))), str = (v, n) => String(v ?? "").trim().slice(0, n);
    if (d.v !== 2 || !Array.isArray(d.s)) return null;
    const l = d.s.slice(0, 200).map(([id, date, time, mins, type, place, off, who]) => { const c = d.c?.[who] || []; return { id: str(id, 40), date: str(date, 10), time: str(time, 5), mins: Math.round(+mins), type: str(type, 40), place: str(place, 200), off: !!off, name: str(c[0], 80), email: str(c[1], 120).toLowerCase() }; });
    return l.length && l.every((s) => /^[\w-]{4,40}$/.test(s.id) && /^\d{4}-\d\d-\d\d$/.test(s.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) && s.mins >= 5 && s.mins <= 600) ? l.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) : null;
  } catch (e) { return null; }
}
async function coachImportCal(b64, id) {
  const list = readCal(b64);
  if (!list) { app.innerHTML = `<div class="empty"><p>That link from your desk is incomplete. Go back and press Send again.</p></div>`; return; }
  if (!(await rulesReady())) { if (id === renderId) needRules(); return; }
  const [b, clients, busy] = await Promise.all([store.getBooking(), store.listClients(), store.listBusy(Date.now() - 24 * HOUR)]);
  if (id !== renderId) return;
  const tz = b?.tz || myTz(), known = new Set(clients.map((c) => c.id));
  for (const s of list) { s.at = moment(s.date, s.time, tz); s.to = known.has(s.email) ? s.email : ""; s.hit = !s.off && busy.find((x) => x.sid !== s.id && !list.some((q) => q.id === x.sid) && x.at < s.at + s.mins * 6e4 && x.at + x.mins * 6e4 > s.at); }
  const hits = list.filter((s) => s.hit).length;
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">From your desk</div><h1 class="display">${list.length} calendar change${list.length > 1 ? "s" : ""}</h1></div></div>
  ${hits ? `<div class="card callout" style="margin:0 0 14px"><b>${hits} overlap${hits > 1 ? "" : "s"} a time already booked in the portal.</b><p class="small muted">You can still save. Message whoever needs to move.</p></div>` : ""}
  ${list.map((s) => `<div class="card booked"><div class="spread"><div><b>${esc(atDay(s.at, tz))}, ${esc(atTime(s.at, tz))}</b> ${esc(s.name)}<p class="small muted">${sessLine(s)}${s.off || s.to ? "" : " · blocks the time only"}</p></div><span class="chip ${s.off || s.hit ? "warn" : "ok"}">${s.off ? "Remove" : s.hit ? "Overlaps" : "Save"}</span></div></div>`).join("")}
  <div class="err" id="ierr" role="alert"></div><div class="savebar"><button class="btn btn-primary btn-block" id="isend" type="button">Save to the portal</button></div>`;
  $("#isend").onclick = async () => {
    $("#isend").disabled = true; const taken = new Map(busy.map((x) => [x.id, x.sid]));
    try {
      for (const s of list) {
        const free = [...taken].filter(([, v]) => v === s.id).map(([k]) => k); free.forEach((k) => taken.delete(k));
        let slot = slotId(s.date, s.time); if (taken.has(slot)) slot += "_" + s.id;
        const old = s.to ? (await store.listSessions(s.to)).find((x) => x.id === s.id) : null;
        if (!s.off) taken.set(slot, s.id); else if (s.to && !old && !free.length) continue;
        await store.putSession(s.to, s.id, { at: s.at, mins: s.mins, type: s.type, place: s.place, status: s.off ? "cancelled" : "booked", by: old?.by || "coach", slot, changed: Date.now() }, free);
      }
      toast("Calendar saved"); location.replace("#/schedule");
    } catch (e) { $("#ierr").textContent = authError(e); $("#isend").disabled = false; }
  };
}

/* ------------------------------------------------------------------ coach: desktop dashboard hand-off
   The dashboard opens #/import/<base64url JSON>. Nothing is saved until Cayd presses a button here. Workouts
   keep their dashboard ids, so sending the same week twice updates it instead of doubling it. */
function readHandoff(b64) {
  try {
    const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/")), d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const str = (v, n) => String(v ?? "").trim().slice(0, n), email = str(d.c?.[1], 120).toLowerCase();
    if (d.v !== 1 || !/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(email) || !Array.isArray(d.w)) return null;
    const list = d.w.slice(0, 60).map(([id, date, title, note, ex]) => ({ id: str(id, 40), date: str(date, 10), title: str(title, 120), note: str(note, 600), exercises: (Array.isArray(ex) ? ex : []).slice(0, 40).map(([group, name, rx, rest, notes, video]) => ({ group: str(group, 1).toUpperCase().replace(/[^A-Z]/g, ""), name: str(name, 120), rx: str(rx, 120), rest: String(num(rest) || ""), notes: str(notes, 300), video: safeUrl(video) })).filter((x) => x.name) }));
    if (!list.length || list.some((w) => !/^[\w-]{6,40}$/.test(w.id) || !/^\d{4}-\d\d-\d\d$/.test(w.date) || !w.title || !w.exercises.length)) return null;
    return { name: str(d.c[0], 80) || email, email, goal: str(d.c[2], 400), list: list.sort((a, b) => a.date.localeCompare(b.date)) };
  } catch (e) { return null; }
}
async function coachImport(b64, id) {
  const h = readHandoff(b64);
  if (!h) { app.innerHTML = `<div class="empty"><p>That dashboard link is incomplete. Go back to the dashboard and press Send again.</p><p style="margin-top:14px"><a class="btn btn-ghost btn-sm" href="#/">Clients</a></p></div>`; return; }
  const c = await store.getClient(h.email), old = c ? await store.listWorkouts(h.email) : [];
  if (id !== renderId) return;
  const has = new Map(old.map((w) => [w.id, w])), n = h.list.length, who = esc(firstName(c?.name || h.name)), s = n > 1 ? "s" : "";
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">From your dashboard</div><h1 class="display">${n} workout${s} for ${who}</h1><p class="muted">${esc(h.email)}</p></div></div>
  ${c ? "" : `<div class="card callout" style="margin:0 0 14px"><b>${who} isn't in the portal yet.</b><p class="small muted">Sending creates the client too. You'll get the invite to text next.</p></div>`}
  ${h.list.map((w) => `<div class="card"><div class="spread"><b>${esc(w.title)}</b><span class="row" style="gap:6px">${has.has(w.id) ? `<span class="chip">Updates existing</span>` : ""}<span class="chip dark">${esc(fmtLong(w.date))}</span></span></div>${w.note ? `<p class="small" style="margin-top:6px">${esc(w.note)}</p>` : ""}<p class="small muted" style="margin-top:6px">${w.exercises.map((e) => esc(`${e.name} ${e.rx}`.trim())).join(" · ")}</p></div>`).join("")}
  <div class="err" id="ierr" role="alert" style="margin-top:12px"></div>
  <div class="savebar"><button class="btn btn-primary" style="flex:1" id="isend" type="button">Send to ${who}</button><button class="btn btn-ghost" id="idraft" type="button">Save as drafts</button></div>`;
  const go = async (sent) => {
    $("#isend").disabled = $("#idraft").disabled = true;
    try {
      if (!c) await store.saveClient(h.email, { name: h.name, email: h.email, goal: h.goal, startDate: h.list[0].date, created: Date.now(), program: { title: "", notes: [], weeks: blankWeeks() } });
      for (const { id: wid, ...w } of h.list) await store.saveWorkout(h.email, wid, { ...w, sent: sent || !!has.get(wid)?.sent, created: has.get(wid)?.created || Date.now() });
      toast(sent ? "Sent" : "Saved as drafts"); location.replace(`#/c/${encodeURIComponent(h.email)}/${c ? "calendar" : "profile"}`);
    } catch (e) { $("#ierr").textContent = authError(e); $("#isend").disabled = $("#idraft").disabled = false; }
  };
  $("#isend").onclick = () => go(true); $("#idraft").onclick = () => go(false);
}
// The other direction: clients, workouts and what got done, as text to paste into the dashboard.
async function copyForDashboard(clients) {
  const from = addDays(today(), -60), tz = (await store.getBooking().catch(() => null))?.tz || myTz();
  return JSON.stringify({ xz: 1, at: Date.now(), clients: await Promise.all(clients.map(async (c) => {
    const [wos, logs, ses] = await Promise.all([store.listWorkouts(c.id), store.listLogs(c.id), store.listSessions(c.id).catch(() => [])]);
    return { name: c.name || c.id, email: c.id, goal: c.goal || "", sessions: ses.map((s) => { const w = wall(s.at, tz); return { id: s.id, date: w.date, start: w.time, mins: s.mins, type: s.type || "", place: s.place || "", status: s.status, by: s.by || "" }; }).filter((s) => s.date >= from), workouts: wos.filter((w) => w.date >= from).map((w) => ({ id: w.id, date: w.date, title: w.title, note: w.note || "", exercises: w.exercises, sent: !!w.sent })),
      results: logs.filter((l) => l.date >= from).map((l) => ({ wid: l.wid || "", date: l.date, title: l.dayName || "", feel: l.feel || "", notes: l.notes || "", entries: (l.entries || []).map((e) => ({ name: e.name, sets: (e.sets || []).map((x) => ({ load: x.load || "", reps: x.reps || "", rpe: x.rpe || "" })) })) })) };
  })) });
}

/* ------------------------------------------------------------------ demo data */
async function seedDemo() {
  const strength = TEMPLATES.find((t) => t.id === "foundation-strength") || TEMPLATES[0];
  const hybrid = TEMPLATES.find((t) => t.id === "hybrid-engine") || TEMPLATES[0];
  const jStart = addDays(today(), -24), sStart = addDays(today(), -9);
  await store.saveClient("jordan@example.com", { name: "Jordan Reyes", email: "jordan@example.com", goal: "Get strong again after a desk-job year. Deadlift 275 by spring.", startDate: jStart, created: Date.now(), program: { title: strength.title, templateId: strength.id, notes: strength.notes, weeks: clone(strength.weeks) } });
  await store.saveClient("sam@example.com", { name: "Sam Okafor", email: "sam@example.com", goal: "First Hyrox race in March.", startDate: sStart, created: Date.now(), program: { title: hybrid.title, templateId: hybrid.id, notes: hybrid.notes, weeks: clone(hybrid.weeks) } });
  // Jordan: weeks 1-3 fully logged, week 4 one session, rising loads
  const base = [135, 45, 70, 30, 90];
  for (let w = 1; w <= 4; w++) {
    const days = strength.weeks[w - 1].days;
    for (let d = 0; d < days.length && (w < 4 || d < 1); d++) {
      const date = addDays(jStart, (w - 1) * 7 + [0, 1, 3, 4][d] ?? d);
      const entries = days[d].exercises.map((e, k) => {
        const { sets, reps } = parseRx(e.rx);
        const load = Math.round((base[k] || 25) * (1 + (w - 1) * 0.05) * (d % 2 ? 0.7 : 1) / 5) * 5;
        return { name: e.name, rx: e.rx, sets: Array.from({ length: sets }, () => ({ load: String(load), reps: (reps || "10").split(/[-–]/)[0], rpe: String(7 + Math.min(1.5, w * 0.3)) })) };
      });
      await store.addLog("jordan@example.com", { week: w, day: d, dayName: days[d].name, date, feel: String(6 + (w % 3)), notes: w === 2 && d === 0 ? "Left knee a little cranky on the lunges. Fine after warm-up." : "", entries, done: true });
    }
  }
  await store.addCheckin("jordan@example.com", { date: addDays(jStart, 13), weight: "188", sleep: "6.5", energy: "6", stress: "7", adherence: "9", wins: "Hit every session. Leg press up 15 lb.", struggles: "Sleep during a big work deadline.", questions: "Should I do cardio on rest days?", coachReply: "Great first two weeks. Yes: 20-30 min easy walk or bike on rest days. Keep it conversational. Protect sleep this month: lights out by 10:30 on training nights." });
  await store.addCheckin("jordan@example.com", { date: addDays(today(), -2), weight: "186", sleep: "7.2", energy: "8", stress: "5", adherence: "8", wins: "Bench felt fast this week.", struggles: "", questions: "" });
  const sd = hybrid.weeks[0].days;
  await store.addLog("sam@example.com", { week: 1, day: 0, dayName: sd[0].name, date: sStart, feel: "7", notes: "", entries: sd[0].exercises.map((e) => ({ name: e.name, rx: e.rx, sets: [{ load: "95", reps: "6", rpe: "7" }] })), done: true });
  const mk = (d, title, note, sent, exercises) => store.saveWorkout("jordan@example.com", null, { date: d, title, note, sent, exercises });
  const E = (group, name, rx, rest = "", notes = "") => ({ group, name, rx, rest, notes, video: "" });
  const lower = [E("A", "Back squat", "4 x 6 @ RPE 7", "120", "Brace before you move"), E("B", "Romanian deadlift", "3 x 8", "60"), E("B", "Walking lunge", "3 x 10 / side", "60"), E("C", "Farmer carry", "4 x 40 m", "90", "Tall posture")];
  const upper = [E("A", "Bench press", "4 x 6 @ RPE 7", "120"), E("B", "One-arm row", "3 x 10", "60"), E("B", "Overhead press", "3 x 8", "60"), E("C", "Bike", "10 min", "", "Easy, nose breathing")];
  await mk(addDays(today(), -2), "Upper strength", "", true, upper);
  await mk(today(), "Lower strength", "Smooth reps today. Save the grind for Friday.", true, lower);
  await mk(addDays(today(), 2), "Engine day", "", true, [E("", "Row intervals", "6 x 2 min", "60", "Hard but repeatable"), E("", "Plank", "3 x 40 sec", "45")]);
  await mk(addDays(today(), 4), "Upper strength 2", "", false, upper);
  await store.addMessage("jordan@example.com", "client", "Knee felt way better on the lunges this week.");
  await store.addMessage("jordan@example.com", "coach", "Love it. We'll add a little load Thursday. Keep the shin vertical.");
  await store.updateIntake("demo1", { name: "Riley Test", email: "riley@example.com", phone: "", goals: "Build strength, Run faster or farther", parqYes: false, status: "new", created: Date.now(), summary: "Name: Riley Test\nEmail: riley@example.com\nGoals: Build strength, Run faster or farther\n12-week win: Run a 5K without walking.\nDays per week: 4\nTrains at: Commercial gym" });
  await store.saveBooking({ ...BK0(), on: true, place: "Main gym" });
  store.markSeeded();
}
