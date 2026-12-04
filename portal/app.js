// Xitzone coaching portal: one coach (Cayd), a handful of online clients.
import { createStore } from "./store.js";
import { TEMPLATES, WARMUP, COOLDOWN } from "./templates.js";
import { COACH_EMAIL, SITE_URL } from "./config.js";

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
const safeImg = (src) => (typeof src === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(src) ? src : "");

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
  return { w: Math.min(8, Math.floor(d / 7) + 1), before: false, done: d >= 56, day: d };
}
const programWeeks = (c) => c?.program?.weeks || [];

/* ------------------------------------------------------------------ state + boot */
let store, user = null, me = null; // me = signed-in client's doc
let guard = null;                   // returns a message when the page has unsaved edits
let renderId = 0;

window.addEventListener("hashchange", () => {
  if (guard) { const m = guard(); if (m && !confirm(m)) { history.replaceState(null, "", guard.hash); return; } }
  guard = null; render();
});
window.addEventListener("beforeunload", (e) => { if (guard && guard()) { e.preventDefault(); e.returnValue = ""; } });

(async function boot() {
  try { store = await createStore(); }
  catch (e) { app.innerHTML = `<div class="empty">Couldn't load the portal. Check your connection and refresh.</div>`; return; }
  if (store.mode === "demo") {
    $("#demo-band").hidden = false;
    $("#demo-reset").onclick = (e) => { e.preventDefault(); localStorage.removeItem("xz_portal_demo_v1"); sessionStorage.clear(); location.reload(); };
    if (!store.seeded) await seedDemo();
  }
  store.onAuth(async (u) => { user = u; me = null; await render(); });
})();

/* ------------------------------------------------------------------ router */
async function render() {
  const id = ++renderId;
  const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  document.body.className = "";
  window.scrollTo(0, 0);
  if (!user) return showAuth();
  if (!user.verified) return showVerify();
  try {
    if (user.isCoach) {
      document.body.classList.add("coach");
      nav([["#/", "Clients", !parts[0]]]);
      if (parts[0] === "c" && parts[1]) return await coachClient(parts[1], parts[2] || "program", id);
      return await coachHome(id);
    }
    document.body.classList.add("client");
    if (!me) me = await store.getClient(user.email);
    if (id !== renderId) return;
    if (!me) return noAccount();
    nav([["#/", "Today", !parts[0] || parts[0] === "week" || parts[0] === "s"], ["#/checkin", "Check-in", parts[0] === "checkin"], ["#/progress", "Progress", parts[0] === "progress"]], true);
    if (parts[0] === "week") return clientWeek(+parts[1] || weekInfo(me).w);
    if (parts[0] === "s") return await sessionPage(me, +parts[1], +parts[2], id);
    if (parts[0] === "checkin") return await checkinPage(id);
    if (parts[0] === "progress") return await progressPage(user.email, app, id, true);
    return await clientHome(id);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty"><p>${esc(authError(e))}</p><p style="margin-top:14px"><a class="btn btn-ghost btn-sm" href="#/">Back</a></p></div>`;
  }
}

const ICONS = {
  Today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/></svg>',
  "Check-in": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8 2v4M16 2v4M8.5 13l2.5 2.5 5-5"/></svg>',
  Progress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 20h18M5 16l5-5 4 3 6-7"/></svg>',
};
function nav(items, withTabs = false) {
  $("#topnav").innerHTML = items.map(([h, t, on]) => `<a class="tablink${on ? " on" : ""}" href="${h}">${t}</a>`).join("") + `<button id="signout">Sign out</button>`;
  $("#signout").onclick = async () => { if (guard && guard() && !confirm(guard())) return; guard = null; location.hash = ""; await store.signOut(); };
  const tb = $("#tabbar");
  tb.hidden = !withTabs;
  tb.innerHTML = withTabs ? items.map(([h, t, on]) => `<a class="${on ? "on" : ""}" href="${h}">${ICONS[t] || ""}${t}</a>`).join("") : "";
}

/* ------------------------------------------------------------------ auth screens */
function showAuth(mode) {
  nav([]); $("#topnav").innerHTML = ""; $("#tabbar").hidden = true;
  const params = new URLSearchParams(location.search);
  const invite = params.get("invite") || "";
  mode = mode || (invite ? "signup" : "signin");
  if (store.mode === "demo") return demoAuth();
  const T = {
    signin: ["Welcome back", "Sign in to see your training.", "Sign in"],
    signup: ["Create your account", "Use the email Cayd invited. You'll get a link to confirm it.", "Create account"],
    reset: ["Reset password", "We'll email you a link to set a new one.", "Send reset link"],
  }[mode];
  app.innerHTML = `
  <div class="auth">
    <div class="eyebrow">Xitzone coaching portal</div>
    <h1 class="display">${T[0]}</h1>
    <p class="muted" style="margin-bottom:22px">${T[1]}</p>
    <form id="af" class="card" novalidate>
      <label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="email" required value="${esc(invite)}"></label>
      ${mode === "reset" ? "" : `<label class="f"><span>Password</span><input class="in" type="password" name="pw" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" required minlength="8"></label>`}
      ${mode === "signup" ? `<label class="f"><span>Confirm password</span><input class="in" type="password" name="pw2" autocomplete="new-password" required></label>` : ""}
      <div class="err" id="aerr"></div>
      <button class="btn btn-primary btn-block" type="submit">${T[2]}</button>
    </form>
    <div class="switch">${mode === "signin"
      ? `New client? <button data-m="signup">Create your account</button> &middot; <button data-m="reset">Forgot password?</button>`
      : `Already have an account? <button data-m="signin">Sign in</button>`}</div>
  </div>`;
  $$(".switch button").forEach((b) => (b.onclick = () => showAuth(b.dataset.m)));
  $("#af").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, err = $("#aerr"), btn = f.querySelector("button[type=submit]");
    const email = f.email.value.trim();
    err.textContent = "";
    if (!/^\S+@\S+\.\S+$/.test(email)) return (err.textContent = "Enter your email.");
    if (mode !== "reset" && f.pw.value.length < 8) return (err.textContent = "Use a password with at least 8 characters.");
    if (mode === "signup" && f.pw.value !== f.pw2.value) return (err.textContent = "The passwords don't match.");
    btn.disabled = true;
    try {
      if (mode === "signin") await store.signIn(email, f.pw.value);
      else if (mode === "signup") { await store.signUp(email, f.pw.value); history.replaceState(null, "", location.pathname); }
      else { await store.resetPassword(email); app.querySelector(".auth").innerHTML = `<div class="eyebrow">Check your email</div><h1 class="display">Link sent</h1><p class="muted">If ${esc(email)} has an account, a reset link is on its way. Check spam too.</p><p style="margin-top:20px"><button class="btn btn-ghost" id="back">Back to sign in</button></p>`; $("#back").onclick = () => showAuth("signin"); }
    } catch (ex) { err.textContent = authError(ex); btn.disabled = false; }
  };
}

function showVerify() {
  $("#topnav").innerHTML = `<button id="signout">Sign out</button>`; $("#signout").onclick = () => store.signOut();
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
  $("#resend").onclick = async () => { try { await store.resendVerification(); toast("Sent. Check your inbox."); } catch (e) { $("#verr").textContent = authError(e); } };
}

function noAccount() {
  app.innerHTML = `<div class="auth"><div class="eyebrow">Almost there</div><h1 class="display">No program yet</h1>
  <p class="muted">There's no coaching account for <b>${esc(user.email)}</b> yet. If Cayd invited you with a different email, sign out and use that one. Otherwise reach out and he'll set you up.</p>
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
  const [logs, checkins] = await Promise.all([store.listLogs(user.email), store.listCheckins(user.email)]);
  if (id !== renderId) return;
  const wi = weekInfo(me), weeks = programWeeks(me);
  const wk = weeks[wi.w - 1] || { days: [] };
  const doneSet = new Set(logs.filter((l) => l.done !== false).map((l) => `${l.week}-${l.day}`));
  const nextIdx = wk.days.findIndex((_, i) => !doneSet.has(`${wi.w}-${i}`));
  const weekDone = wk.days.filter((_, i) => doneSet.has(`${wi.w}-${i}`)).length;
  const totalPlanned = weeks.reduce((a, w) => a + w.days.length, 0);
  const totalDone = new Set(logs.filter((l) => l.done !== false).map((l) => `${l.week}-${l.day}`)).size;
  const lastCi = checkins[0];
  const ciDue = !lastCi ? (wi.day >= 0 && !wi.before) : daysBetween(lastCi.date, today()) >= 28;
  const nextCiDate = lastCi ? addDays(lastCi.date, 30) : today();

  let heroBody;
  if (!weeks.length) heroBody = `<h2>Your program is on the way</h2><p>Cayd is building your 8 weeks. You'll see it here as soon as it's ready.</p>`;
  else if (wi.before) heroBody = `<h2>Starts ${esc(fmtLong(me.startDate))}</h2><p>${wi.until} day${wi.until === 1 ? "" : "s"} to go. Look over week 1 so you know what's coming.</p><a class="btn btn-primary" href="#/week/1">Preview week 1</a>`;
  else if (wi.done) heroBody = `<h2>8 weeks complete</h2><p>You finished the block. Do your check-in so Cayd can plan what's next.</p><a class="btn btn-primary" href="#/checkin">Do your check-in</a>`;
  else if (nextIdx === -1) heroBody = `<h2>Week ${wi.w} done</h2><p>Every session this week is logged. Recover well; week ${Math.min(8, wi.w + 1)} is next.</p><a class="btn btn-primary" href="#/week/${wi.w}">Review the week</a>`;
  else heroBody = `<h2>${esc(wk.days[nextIdx].name)}</h2><p>${esc(wk.days[nextIdx].exercises.length)} exercises${wk.days[nextIdx].note ? " · " + esc(wk.days[nextIdx].note) : ""}</p><a class="btn btn-primary" href="#/s/${wi.w}/${nextIdx}">Start session</a>`;

  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">${esc(me.program?.title || "Your program")}</div><h1 class="display">Hey ${esc(firstName(me.name))}</h1></div></div>
  <div class="hero">
    <div class="eyebrow">${wi.before ? "Coming up" : `Week ${wi.w} of 8 · next session`}</div>
    ${heroBody}
    ${weeks.length ? `<div class="meter" title="${totalDone} of ${totalPlanned} sessions"><i style="width:${totalPlanned ? Math.round((totalDone / totalPlanned) * 100) : 0}%"></i></div><p class="small" style="margin-top:8px">${totalDone} of ${totalPlanned} sessions logged</p>` : ""}
  </div>
  ${ciDue ? `<a class="card" href="#/checkin" style="display:block;margin-top:14px;text-decoration:none;border-color:var(--accent)"><div class="spread"><div><div class="eyebrow">Monthly check-in</div><b>${lastCi ? "Your check-in is due" : "Do your first check-in"}</b><div class="small muted">Takes about 3 minutes. Cayd reviews every one.</div></div><span class="btn btn-primary btn-sm">Start</span></div></a>` : ""}
  ${weeks.length ? `
  <div class="spread" style="margin:26px 0 10px"><h2 class="display" style="font-size:1.6rem">This week</h2><span class="chip">${weekDone} / ${wk.days.length} done</span></div>
  ${sessionList(wi.w, wk, doneSet)}
  <div style="margin-top:22px"><div class="eyebrow" style="margin-bottom:8px">All weeks</div>${weekStrip(wi.w, wi.w, (n) => `#/week/${n}`)}</div>` : ""}
  ${me.goal ? `<div class="card" style="margin-top:22px"><div class="eyebrow">Your goal</div><p style="margin-top:6px">${esc(me.goal)}</p></div>` : ""}
  ${lastCi?.coachReply ? `<div class="card"><div class="eyebrow">Latest from Cayd</div><p style="margin-top:6px;white-space:pre-wrap">${esc(lastCi.coachReply)}</p></div>` : !ciDue && lastCi ? `<p class="small muted" style="margin-top:18px">Next check-in around ${esc(fmt(nextCiDate))}.</p>` : ""}`;
}

function weekStrip(active, now, href) {
  return `<div class="weeks">${Array.from({ length: 8 }, (_, i) => i + 1).map((n) => `<a href="${href(n)}" class="${n === active ? "on" : ""} ${n === now ? "now" : ""}">W${n}</a>`).join("")}</div>`;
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
  const doneSet = new Set(logs.filter((l) => l.done !== false).map((l) => `${l.week}-${l.day}`));
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">${esc(me.program?.title || "")}</div><h1 class="display">Week ${w}</h1></div><a class="btn btn-quiet" href="#/">‹ Today</a></div>
  ${weekStrip(w, weekInfo(me).w, (n) => `#/week/${n}`)}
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
  const existing = logs.find((l) => l.week === w && l.day === d);
  const lastByName = {};
  for (const l of logs) if (l !== existing) for (const e of l.entries || []) if (!lastByName[e.name] && e.sets?.some((s) => s.load)) lastByName[e.name] = { date: l.date, sets: e.sets };

  const exHtml = day.exercises.map((ex, i) => {
    const prev = existing?.entries?.find((e) => e.name === ex.name);
    const { sets, reps } = parseRx(ex.rx);
    const rows = prev?.sets?.length ? prev.sets : Array.from({ length: sets }, () => ({ load: "", reps: "", rpe: "" }));
    const last = lastByName[ex.name];
    return `
    <div class="ex" data-i="${i}">
      <div class="spread"><h3>${esc(ex.name)}</h3><span class="rx">${esc(ex.rx)}</span></div>
      ${ex.notes ? `<div class="small muted">${esc(ex.notes)}</div>` : ""}
      ${last ? `<div class="small" style="margin-top:4px"><span class="muted">Last time (${esc(fmt(last.date))}):</span> ${esc(last.sets.filter((s) => s.load || s.reps).map((s) => `${s.load || "–"}×${s.reps || "–"}`).join(", "))}</div>` : ""}
      <table class="sets"><thead><tr><th>Set</th><th>Load (lb)</th><th>Reps / time</th><th>RPE</th><th></th></tr></thead>
      <tbody>${rows.map((s, k) => setRow(k, s, reps)).join("")}</tbody></table>
      <button class="btn btn-quiet btn-sm add-set" type="button">+ Add set</button>
    </div>`;
  }).join("");

  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Week ${w} · ${esc(client.program?.title || "")}</div><h1 class="display">${esc(day.name)}</h1></div><a class="btn btn-quiet" href="#/week/${w}">‹ Week ${w}</a></div>
  ${day.note ? `<p class="card small" style="margin-bottom:12px">${esc(day.note)}</p>` : ""}
  <details class="warm"><summary>Warm-up (8-10 min)</summary><ul>${WARMUP.map((x) => `<li><b>${esc(x.name)}</b> · ${esc(x.rx)}${x.notes ? ` <span class="muted">(${esc(x.notes)})</span>` : ""}</li>`).join("")}</ul></details>
  <form id="sf">
    ${exHtml}
    <div class="card" style="margin-top:12px">
      <div class="grid g2">
        <label class="f"><span>Date</span><input class="in" type="date" name="date" value="${esc(existing?.date || today())}" max="${today()}"></label>
        <label class="f"><span>How did it feel overall? (1 easy, 10 max)</span><input class="in" type="number" name="feel" min="1" max="10" inputmode="numeric" value="${esc(existing?.feel || "")}"></label>
      </div>
      <label class="f" style="margin:0"><span>Notes for Cayd</span><textarea class="in" name="notes" placeholder="Anything hurt, felt great, or got skipped?">${esc(existing?.notes || "")}</textarea></label>
    </div>
    <p class="small muted" style="margin-top:12px"><b>Cool-down:</b> ${esc(COOLDOWN)}</p>
    <div class="savebar">
      <button class="btn btn-primary" style="flex:1" type="submit">${existing ? "Update session" : "Save session"}</button>
      ${existing ? `<button class="btn btn-danger" type="button" id="dellog">Delete</button>` : ""}
    </div>
  </form>`;

  let dirty = false;
  const form = $("#sf");
  form.addEventListener("input", () => (dirty = true));
  guard = () => (dirty ? "You have unsaved sets. Leave without saving?" : "");
  guard.hash = location.hash;
  form.addEventListener("click", (e) => {
    if (e.target.closest(".add-set")) {
      const tb = e.target.closest(".ex").querySelector("tbody");
      const lastRow = tb.lastElementChild;
      const copy = lastRow ? { load: lastRow.querySelector("[name=load]").value, reps: lastRow.querySelector("[name=reps]").value, rpe: "" } : {};
      tb.insertAdjacentHTML("beforeend", setRow(tb.children.length, copy, ""));
      dirty = true;
    }
    if (e.target.closest(".x")) {
      const tb = e.target.closest("tbody"); e.target.closest("tr").remove();
      [...tb.children].forEach((tr, k) => (tr.firstElementChild.textContent = k + 1)); dirty = true;
    }
  });
  if (existing) $("#dellog").onclick = async () => {
    if (!confirm("Delete this logged session?")) return;
    await store.deleteLog(client.id || user.email, existing.id); dirty = false; toast("Session deleted"); location.hash = `#/week/${w}`;
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const entries = $$(".ex", form).map((el) => {
      const ex = day.exercises[+el.dataset.i];
      const sets = $$("tbody tr", el).map((tr) => ({ load: tr.querySelector("[name=load]").value.trim(), reps: tr.querySelector("[name=reps]").value.trim() || (tr.querySelector("[name=load]").value.trim() ? tr.querySelector("[name=reps]").placeholder.replace("–", "") : ""), rpe: tr.querySelector("[name=rpe]").value.trim() })).filter((s) => s.load || s.reps || s.rpe);
      return { name: ex.name, rx: ex.rx, sets };
    });
    const data = { week: w, day: d, dayName: day.name, date: form.date.value || today(), feel: form.feel.value, notes: form.notes.value.trim(), entries, done: true };
    const btn = form.querySelector("[type=submit]"); btn.disabled = true;
    try {
      if (existing) await store.updateLog(client.id || user.email, existing.id, data); else await store.addLog(client.id || user.email, data);
      dirty = false; toast(existing ? "Session updated" : "Session saved. Nice work."); location.hash = "#/";
    } catch (ex) { toast(authError(ex)); btn.disabled = false; }
  };
}
function setRow(k, s, repsHint) {
  return `<tr><td>${k + 1}</td><td><input name="load" inputmode="decimal" value="${esc(s.load || "")}" placeholder="–"></td><td><input name="reps" value="${esc(s.reps || "")}" placeholder="${esc(repsHint || "–")}"></td><td><input name="rpe" inputmode="decimal" value="${esc(s.rpe || "")}" placeholder="–"></td><td><button type="button" class="x" aria-label="Remove set">×</button></td></tr>`;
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
    <div class="card">
      <h2>Progress photos <span class="muted small">(optional, only you and Cayd can see them)</span></h2>
      <div class="photo-pick">${["Front", "Side", "Back"].map((p) => `<label>${p}<input type="file" accept="image/*" data-p="${p}"></label>`).join("")}</div>
    </div>
    <div class="err" id="cerr"></div>
    <button class="btn btn-primary btn-block" type="submit">Send check-in</button>
  </form>
  <h2 class="display" style="font-size:1.6rem;margin:34px 0 12px">Past check-ins</h2>
  ${list.length ? list.map((c) => checkinCard(c)).join("") : `<div class="empty">Your check-ins will show up here.</div>`}`;
  bindLightbox();

  const photos = {};
  $$(".photo-pick input").forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      photos[inp.dataset.p] = await shrink(f);
      const lab = inp.parentElement; lab.querySelector("img")?.remove();
      lab.insertAdjacentHTML("beforeend", `<img alt="" src="${photos[inp.dataset.p]}">`);
    } catch (e) { toast("Couldn't read that photo. Try a JPG or PNG."); }
  }));
  let dirty = false;
  $("#cf").addEventListener("input", () => (dirty = true));
  guard = () => (dirty ? "Your check-in isn't sent yet. Leave anyway?" : ""); guard.hash = location.hash;
  $("#cf").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, v = (n) => (f[n]?.value ?? "").trim();
    const data = { date: v("date") || today(), weight: v("weight"), sleep: v("sleep"), energy: v("energy"), stress: v("stress"), adherence: v("adherence"), wins: v("wins"), struggles: v("struggles"), questions: v("questions"), photos: ["Front", "Side", "Back"].map((p) => photos[p]).filter(Boolean) };
    if (!data.energy || !data.stress || !data.adherence) return ($("#cerr").textContent = "Pick a number for energy, stress and how well you followed the plan.");
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      await store.addCheckin(user.email, data);
      store.notify(`Xitzone check-in: ${me.name || user.email}`, [
        `${me.name || ""} <${user.email}> sent a check-in (${data.date}).`, "",
        `Bodyweight: ${data.weight || "-"}   Sleep: ${data.sleep || "-"} h`,
        `Energy ${data.energy}/10 · Stress ${data.stress}/10 · Followed plan ${data.adherence}/10`, "",
        `Wins: ${data.wins || "-"}`, `Hard: ${data.struggles || "-"}`, `Questions: ${data.questions || "-"}`,
        `Photos: ${data.photos.length}`, "", `Review it: ${SITE_URL}#/c/${encodeURIComponent(user.email)}/checkins`,
      ]);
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
    ${c.photos?.length ? `<div class="photos">${c.photos.map(safeImg).filter(Boolean).map((s) => `<img alt="Progress photo" src="${s}">`).join("")}</div>` : ""}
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
// Resize a photo in the browser so it fits in the database (no paid file storage needed).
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
  const [logs, checkins, client] = await Promise.all([store.listLogs(email), store.listCheckins(email), asClient ? me : store.getClient(email)]);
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
  const plannedSoFar = weeks.slice(0, wi.before ? 0 : wi.w).reduce((a, w) => a + w.days.length, 0);
  const doneSoFar = new Set(L.filter((l) => l.week <= wi.w).map((l) => `${l.week}-${l.day}`)).size;
  const sevenAgo = addDays(today(), -7);
  const thisWeek = L.filter((l) => l.date > sevenAgo).length;

  root.innerHTML = `
  ${asClient ? `<div class="page-head"><div><div class="eyebrow">${esc(client?.program?.title || "")}</div><h1 class="display">Progress</h1></div></div>` : ""}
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
    const [logs, cis] = await Promise.all([store.listLogs(c.id), store.listCheckins(c.id)]);
    return { c, lastLog: logs[0], lastCi: cis[0], unreplied: cis.filter((x) => !x.coachReply).length };
  }));
  if (id !== renderId) return;
  rows.sort((a, b) => (b.unreplied - a.unreplied) || String(a.c.name).localeCompare(String(b.c.name)));
  const status = ({ c, lastLog, lastCi, unreplied }) => {
    const out = [], wi = weekInfo(c);
    if (!c.program?.weeks?.length) out.push(`<span class="chip warn">Needs a program</span>`);
    if (unreplied) out.push(`<span class="chip warn">${unreplied} check-in${unreplied > 1 ? "s" : ""} to review</span>`);
    if (!wi.before && !wi.done && (!lastLog || daysBetween(lastLog.date, today()) > 7)) out.push(`<span class="chip warn">No session in 7+ days</span>`);
    if (!wi.before && (!lastCi || daysBetween(lastCi.date, today()) >= 30)) out.push(`<span class="chip">Check-in due</span>`);
    if (!out.length) out.push(`<span class="chip ok">On track</span>`);
    return out.join(" ");
  };
  app.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Coach dashboard</div><h1 class="display">Clients</h1></div><button class="btn btn-primary" id="addbtn">+ Add client</button></div>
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
    <thead><tr><th>Client</th><th>Week</th><th>Last session</th><th>Last check-in</th><th>Status</th></tr></thead>
    <tbody>${rows.map((r) => { const wi = weekInfo(r.c); return `<tr class="link" data-h="#/c/${encodeURIComponent(r.c.id)}/${r.unreplied ? "checkins" : "program"}">
      <td><b>${esc(r.c.name || r.c.id)}</b><div class="small muted">${esc(r.c.program?.title || "No program")}</div></td>
      <td>${wi.before ? `Starts ${esc(fmt(r.c.startDate))}` : wi.done ? "Done" : `${wi.w} / 8`}</td>
      <td>${r.lastLog ? esc(fmt(r.lastLog.date)) : "–"}</td>
      <td>${r.lastCi ? esc(fmt(r.lastCi.date)) : "–"}</td>
      <td>${status(r)}</td></tr>`; }).join("")}</tbody></table></div></div>`
    : `<div class="card empty"><p><b>No clients yet.</b></p><p class="small">Add your first client, pick a starting program, then send them their invite.</p></div>`}`;
  $$("tr.link").forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.h)));
  const f = $("#addf");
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
async function coachClient(email, tab, id) {
  const c = await store.getClient(email);
  if (id !== renderId) return;
  if (!c) { app.innerHTML = `<div class="empty">Client not found. <a href="#/">Back to clients</a></div>`; return; }
  const wi = weekInfo(c);
  const T = [["program", "Program"], ["sessions", "Sessions"], ["checkins", "Check-ins"], ["progress", "Progress"], ["profile", "Profile & invite"]];
  app.innerHTML = `
  <div class="page-head"><div><a class="btn btn-quiet btn-sm" href="#/" style="margin-left:-12px">‹ Clients</a><h1 class="display">${esc(c.name || c.id)}</h1>
    <div class="small muted">${esc(c.id)} · ${wi.before ? `starts ${esc(fmtLong(c.startDate))}` : wi.done ? "8 weeks complete" : `week ${wi.w} of 8`}${c.goal ? ` · ${esc(c.goal)}` : ""}</div></div></div>
  <nav class="tabs">${T.map(([k, t]) => `<a href="#/c/${encodeURIComponent(c.id)}/${k}" class="${k === tab ? "on" : ""}">${t}</a>`).join("")}</nav>
  <div id="pane"></div>`;
  const pane = $("#pane");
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
    <div class="spread" style="margin:20px 0 10px">${weekStrip(w + 1, weekInfo(c).w, () => "#").replace(/href="#"/g, 'href="#" data-a="wk"')}</div>
    <div class="card">
      <div class="spread"><h2 style="margin:0">Week ${w + 1}</h2><div class="row" style="gap:6px">
        ${w < 7 ? `<button class="btn btn-quiet btn-sm" type="button" data-a="copy">Copy to weeks ${w + 2}-8</button>` : ""}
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
      if (!confirm(`Replace all 8 weeks with ${t.title}? Save afterwards to keep it.`)) return;
      Object.assign(prog, { title: t.title, templateId: t.id, notes: clone(t.notes), weeks: clone(t.weeks) });
    }
    if (a === "copy" && confirm(`Copy week ${w + 1}'s sessions over weeks ${w + 2}-8?`)) for (let k = w + 1; k < 8; k++) prog.weeks[k].days = clone(wk.days);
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
      <div class="spread"><div><b>${esc(l.dayName || `Day ${l.day + 1}`)}</b> <span class="muted small">· week ${esc(l.week)}</span></div><div class="row" style="gap:6px">${l.feel ? `<span class="chip">Felt ${esc(l.feel)}/10</span>` : ""}<span class="chip dark">${esc(fmtLong(l.date))}</span></div></div>
      <table class="tbl" style="margin-top:8px"><tbody>${(l.entries || []).map((e) => `<tr><td style="width:45%"><b>${esc(e.name)}</b><div class="small muted">${esc(e.rx)}</div></td><td class="small">${e.sets?.length ? e.sets.map((s) => `${esc(s.load || "–")} × ${esc(s.reps || "–")}${s.rpe ? ` <span class="muted">@${esc(s.rpe)}</span>` : ""}`).join("<br>") : '<span class="muted">Skipped</span>'}</td></tr>`).join("")}</tbody></table>
      ${l.notes ? `<div class="reply"><b>Note:</b> ${esc(l.notes)}</div>` : ""}
    </div>`).join("") : `<div class="card empty">No sessions logged yet.</div>`;
}

async function coachCheckins(c, pane, id) {
  const list = await store.listCheckins(c.id);
  if (id !== renderId) return;
  pane.innerHTML = list.length ? list.map((x) => checkinCard(x, true)).join("") : `<div class="card empty">No check-ins yet. Clients are asked once a month.</div>`;
  bindLightbox();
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
  const link = `${SITE_URL}?invite=${encodeURIComponent(c.id)}`;
  const msg = `Hi ${firstName(c.name)},\n\nYour Xitzone coaching portal is ready. Your 8-week program, session logging and monthly check-ins all live here:\n\n${link}\n\nCreate your account with this email (${c.id}), confirm it from the email you get, and you're in. Save the page to your phone's home screen so it's one tap away.\n\nLet's get to work.\nCayd`;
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
        <button class="btn btn-primary btn-sm" id="copy" type="button">Copy message</button>
        <a class="btn btn-ghost btn-sm" href="mailto:${encodeURIComponent(c.id)}?subject=${encodeURIComponent("Your Xitzone coaching portal")}&body=${encodeURIComponent(msg)}">Open in email</a>
      </div>
      <hr>
      <h2>Remove client</h2>
      <p class="small muted">Deletes their program, sessions and check-ins. Their login stays but shows nothing.</p>
      <button class="btn btn-danger btn-sm" id="del" type="button" style="margin-top:10px">Delete ${esc(firstName(c.name))}</button>
    </div>
  </div>`;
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
  await store.addCheckin("jordan@example.com", { date: addDays(jStart, 13), weight: "188", sleep: "6.5", energy: "6", stress: "7", adherence: "9", wins: "Hit every session. Leg press up 15 lb.", struggles: "Sleep during a big work deadline.", questions: "Should I do cardio on rest days?", photos: [], coachReply: "Great first two weeks. Yes: 20-30 min easy walk or bike on rest days. Keep it conversational. Protect sleep this month: lights out by 10:30 on training nights." });
  await store.addCheckin("jordan@example.com", { date: addDays(today(), -2), weight: "186", sleep: "7.2", energy: "8", stress: "5", adherence: "8", wins: "Bench felt fast this week.", struggles: "", questions: "", photos: [] });
  const sd = hybrid.weeks[0].days;
  await store.addLog("sam@example.com", { week: 1, day: 0, dayName: sd[0].name, date: sStart, feel: "7", notes: "", entries: sd[0].exercises.map((e) => ({ name: e.name, rx: e.rx, sets: [{ load: "95", reps: "6", rpe: "7" }] })), done: true });
  store.markSeeded();
}
