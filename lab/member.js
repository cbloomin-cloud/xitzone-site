/* Free Xitzone accounts: sign in with Google or email, agree to the terms, then use the tools.
   Uses the same login as the client portal. Who can read what is enforced by tools/firestore.rules.
   A member's saved results leave this device only if they turn on "Save my results". Cayd's portal can't open them. */
import { FIREBASE, COACH_EMAIL } from "../portal/config.js";

export const TERMS = "2026-12-24"; // bump this when the terms or privacy policy change in a way people must agree to again
const ME = "xz_member", KEYS = { lab: "xz_lab", macro: "xz_macro", max: "xz_max" }, SITE = "https://www.xitzone.com/", CAP = 200000;
const demo = new URLSearchParams(location.search).has("wzdemo"), root = () => document.getElementById("lb-signin");
const get = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); return true; } catch (e) { return false; } };
const read = () => { try { return JSON.parse(get(ME)) || null; } catch (e) { return null; } };
const $ = (s) => root().querySelector(s), first = (n) => String(n || "").trim().split(/\s+/)[0] || "";
let H, B = null, U = null, M = read(), pending = null, seen = new Set(), busy = false, known = false;

/* ---------------------------------------------------------------- backends */
async function firebase() {
  const V = "10.12.2", u = (x) => `https://www.gstatic.com/firebasejs/${V}/firebase-${x}.js`;
  const [P, A, F] = await Promise.all([import(u("app")), import(u("auth")), import(u("firestore"))]);
  const app = P.getApps()[0] || P.initializeApp(FIREBASE), auth = A.getAuth(app), db = F.getFirestore(app);
  const user = (x) => x && { uid: x.uid, email: String(x.email || "").toLowerCase(), name: x.displayName || "", verified: x.emailVerified, google: x.providerData.some((p) => p.providerId === "google.com"), at: Date.parse(x.metadata.lastSignInTime) || 0 };
  const m = (id) => F.doc(db, "members", id), l = (id) => F.doc(db, "members", id, "locker", "data"), goog = () => { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; };
  return {
    watch: (cb) => A.onAuthStateChanged(auth, (x) => cb(user(x))),
    google: async () => user((await A.signInWithPopup(auth, goog())).user),
    signIn: async (e, p) => user((await A.signInWithEmailAndPassword(auth, e, p)).user),
    async signUp(e, p) { const { user: x } = await A.createUserWithEmailAndPassword(auth, e, p); A.sendEmailVerification(x, { url: SITE }).catch(() => {}); return user(x); },
    resetPw: (e) => A.sendPasswordResetEmail(auth, e, { url: SITE }),
    async verify() { await A.sendEmailVerification(auth.currentUser, { url: SITE }); },
    refresh: async () => { await auth.currentUser?.reload(); if (auth.currentUser?.emailVerified) await auth.currentUser.getIdToken(true); return user(auth.currentUser); },
    out: () => A.signOut(auth),
    again: (pw) => (pw == null ? A.reauthenticateWithPopup(auth.currentUser, goog()) : A.reauthenticateWithCredential(auth.currentUser, A.EmailAuthProvider.credential(auth.currentUser.email, pw))),
    gone: () => A.deleteUser(auth.currentUser),
    member: async (id) => { const s = await F.getDoc(m(id)); return s.exists() ? s.data() : null; },
    join: (id, d) => F.setDoc(m(id), { ...d, created: F.serverTimestamp(), last: F.serverTimestamp() }),
    change: (id, d) => F.updateDoc(m(id), { ...d, last: F.serverTimestamp() }),
    count: (id, t, visit) => F.updateDoc(m(id), { last: F.serverTimestamp(), [`tools.${t}`]: F.increment(1), ...(visit ? { visits: F.increment(1) } : {}) }),
    leave: (id) => F.deleteDoc(m(id)),
    locker: async (id) => { const s = await F.getDoc(l(id)); return s.exists() ? s.data() : null; },
    store: (id, d) => F.setDoc(l(id), d), empty: (id) => F.deleteDoc(l(id)),
    // Coaching clients use the same login for the portal, so theirs must survive leaving the free tools.
    client: async (e) => (await F.getDoc(F.doc(db, "clients", e))).exists(),
  };
}
function pretend() { // ?wzdemo: fake accounts kept in this browser, for testing
  const K = "xz_demo_members", all = () => { try { return JSON.parse(get(K)) || {}; } catch (e) { return {}; } }, save = (d) => put(K, JSON.stringify(d)), wait = () => new Promise((r) => setTimeout(r, 120));
  let cb = () => {}; const cur = () => all().cur || null, set = (u) => { const d = all(); d.cur = u; save(d); cb(u); return u; };
  const doc = (id) => all().m?.[id] || null, edit = (id, f) => { const d = all(); (d.m ||= {})[id] = f(d.m[id]); if (!d.m[id]) delete d.m[id]; save(d); };
  const mk = (e, g) => ({ uid: "demo-" + e, email: e, name: g ? "Demo Member" : "", verified: !!g, google: !!g, at: Date.now() });
  return {
    watch: (f) => { cb = f; setTimeout(() => f(cur()), 0); }, google: async () => { await wait(); if (location.search.includes("popfail")) throw { code: "auth/popup-blocked" }; return set(mk("demo@example.com", 1)); },
    signIn: async (e, p) => { await wait(); if (p !== all().pw?.[e]) throw { code: "auth/invalid-credential" }; return set(mk(e)); }, signUp: async (e, p) => { await wait(); const d = all(); if (d.pw?.[e]) throw { code: "auth/email-already-in-use" }; (d.pw ||= {})[e] = p; save(d); return set(mk(e)); },
    resetPw: wait, verify: wait, refresh: async () => cur(), out: async () => { set(null); }, again: wait, gone: async () => { set(null); }, client: async () => location.search.includes("isclient"),
    member: async (id) => { await wait(); return doc(id); }, join: async (id, d) => edit(id, () => ({ ...d, created: Date.now(), last: Date.now() })), change: async (id, d) => edit(id, (x) => ({ ...x, ...d, last: Date.now() })),
    count: async (id, t, v) => edit(id, (x) => ({ ...x, tools: { ...x.tools, [t]: (x.tools?.[t] || 0) + 1 }, visits: (x.visits || 0) + (v ? 1 : 0) })), leave: async (id) => edit(id, () => null),
    locker: async (id) => all().l?.[id] || null, store: async (id, x) => { const d = all(); (d.l ||= {})[id] = x; save(d); }, empty: async (id) => { const d = all(); if (d.l) delete d.l[id]; save(d); },
  };
}
let ready = null;
function connect() {
  return (ready ||= (demo ? Promise.resolve(pretend()) : firebase()).then((b) => { B = b; return new Promise((ok) => b.watch((u) => { U = u; if (!known) { known = true; ok(); } else if (!u && M) lost(); })); }).catch((e) => { ready = null; throw e; }));
}
const lost = () => { if (busy) return; M = null; tellMe(); }; // signed out somewhere else: results stay put for when they come back

/* ---------------------------------------------------------------- results on this device, one person at a time */
const mine = () => Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, get(v)])), print = (o) => { let h = 5381; for (const c of Object.values(o).join("\u0001")) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const some = (o) => Object.values(o).some((v) => v && v !== "{}"), write = (o) => Object.entries(KEYS).forEach(([k, v]) => put(v, o[k] || ""));
const remember = () => put(ME, M ? JSON.stringify(M) : "");
/* Returns true when what's on this device was swapped, so the page needs a fresh start. */
async function settle(prev) {
  let swapped = false; const here = mine(), stash = `xz_stash_${U.uid}`;
  if (prev && prev.uid !== U.uid) { if (some(here)) put(`xz_stash_${prev.uid}`, JSON.stringify(here)); write({}); swapped = some(here); }
  if (get(stash)) { try { if (!some(mine())) { write(JSON.parse(get(stash))); swapped = true; } } catch (e) {} put(stash, ""); }
  return (M.sync ? await pull() : false) || swapped;
}
async function pull() {
  const c = await B.locker(M.uid), now = mine(), mark = print(now), changed = mark !== M.synced;
  if (c && c.at !== M.cloudAt && (!changed || !M.synced)) {
    const o = Object.fromEntries(Object.keys(KEYS).map((k) => [k, c[k] || (M.synced ? "" : now[k])])), diff = print(o) !== mark;
    write(o); M.synced = print({ lab: c.lab || "", macro: c.macro || "", max: c.max || "" }); M.cloudAt = c.at; remember(); if (print(o) !== M.synced) await push(); return diff;
  }
  if (changed) await push(); return false;
}
async function push() {
  if (!M?.sync || !B || !U || U.uid !== M.uid) return; const o = mine(), p = print(o); if (p === M.synced || Object.values(o).some((v) => v.length > CAP)) return;
  const at = Date.now(); await B.store(M.uid, { ...o, at }); if (M) { M.synced = p; M.cloudAt = at; remember(); }
}
const soon = () => push().catch((e) => console.warn("save", e.code || e));
setInterval(soon, 20000); addEventListener("visibilitychange", () => { if (document.hidden) soon(); }); 

/* ---------------------------------------------------------------- sign-in window */
const inApp = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp/i.test(navigator.userAgent);
const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const LINKS = 'By continuing, you agree to the <a href="legal/terms.html" target="_blank" rel="noopener">Terms</a> and acknowledge the <a href="legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.';
const say = (t, ok) => { const e = $(".sierr"); if (e) { e.textContent = t; e.classList.toggle("ok", !!ok); } };
const WHY = { "auth/popup-closed-by-user": "The Google window closed before you finished. Try again.", "auth/cancelled-popup-request": "", "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, or use your email below.", "auth/invalid-credential": "That email and password don't match. If you normally use Google, use the button above.", "auth/wrong-password": "That email and password don't match.", "auth/user-not-found": "That email and password don't match.", "auth/invalid-email": "Check your email address.", "auth/email-already-in-use": "You already have an account. Sign in instead.", "auth/weak-password": "Use at least 8 characters.", "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.", "auth/network-request-failed": "You seem to be offline. Check your connection.", "auth/account-exists-with-different-credential": "You already have an account with this email. Sign in with your email and password." };
const why = (e) => WHY[e?.code] ?? "That didn't work. Try again in a minute.";

let mode = "in", mail = ""; try { mail = JSON.parse(get("xz_who") || "{}").email || ""; } catch (e) {} // from the free week form, so they don't type it twice
function card(inner) { root().innerHTML = `<div class="sibox"><div class="silogo">XIT<i>ZONE</i></div>${inner}</div>`; root().scrollTop = 0; }
function door() {
  const up = mode === "up";
  card(`<h2 tabindex="-1">${up ? "Create your free account" : "Sign in to use the free tools"}</h2><p class="sisub">Free for everyone. Your score, plans and personal bests all in one place.</p>
  ${inApp() ? '<p class="sinote">Google sign-in may not work inside this app. Open xitzone.com in Safari or Chrome, or use your email.</p>' : ""}
  <button class="sigoog" type="button">${G}<span>Continue with Google</span></button><div class="sior"><span>or</span></div>
  <form novalidate><label>Email<input name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" value="${H.esc(mail)}"></label><label>Password<input name="pw" type="password" autocomplete="${up ? "new-password" : "current-password"}" maxlength="100"></label>${up ? '<p class="sihint">At least 8 characters.</p>' : ""}
  <p class="sierr" role="alert"></p><button class="lbgo" type="submit">${up ? "Create account" : "Sign in"}</button></form>
  <p class="sialt">${up ? "Already have an account?" : "New here?"} <button class="lblink" type="button" data-flip>${up ? "Sign in" : "Create a free account"}</button>${up ? "" : ' <button class="lblink" type="button" data-forgot>Forgot password?</button>'}</p><p class="sifine">${LINKS}</p>`);
  const f = $("form"), g = $(".sigoog"), hold = (on) => { busy = on; root().querySelectorAll("button,input").forEach((x) => (x.disabled = on)); };
  const go = async (fn) => { say(""); hold(true); try { U = await fn(); await enter(); } catch (e) { hold(false); if (!WHY[e?.code] && WHY[e?.code] !== "") console.warn("sign in", e); say(why(e)); } finally { busy = false; } };
  g.onclick = () => { if (!B) { say("One second, still connecting. Tap it again."); return; } go(() => B.google()); };
  f.onsubmit = (e) => { e.preventDefault(); mail = f.email.value.trim().toLowerCase(); const p = f.pw.value; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { say("Enter your email address."); f.email.focus(); return; } if (p.length < (up ? 8 : 1)) { say(up ? "Use at least 8 characters for your password." : "Enter your password."); f.pw.focus(); return; } if (!B) { say("One second, still connecting. Try again."); return; } go(() => (up ? B.signUp(mail, p) : B.signIn(mail, p))); };
  $("[data-flip]").onclick = () => { mail = f.email.value.trim(); mode = up ? "in" : "up"; door(); $("h2").focus(); };
  const fg = $("[data-forgot]"); if (fg) fg.onclick = async () => { mail = f.email.value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { say("Type your email first, then tap Forgot password."); f.email.focus(); return; } try { await B.resetPw(mail); } catch (e) { if (e?.code === "auth/too-many-requests" || e?.code === "auth/network-request-failed") { say(why(e)); return; } } say("If that email has an account, a reset link is on its way.", true); };
}
function agree(d) {
  const back = !!d;
  card(`<h2 tabindex="-1">${back ? "We updated our terms" : "One last thing"}</h2><p class="sisub">Signed in as <b>${H.esc(U.email)}</b></p><form novalidate>
  <label>First name<input name="name" type="text" autocomplete="given-name" maxlength="40" value="${H.esc(first(d?.name || U.name))}"></label>
  <label class="lbck"><input type="checkbox" name="ok"><span>I'm 18 or older, and I agree to the <a href="legal/terms.html" target="_blank" rel="noopener">Terms</a>. They cover exercising at my own risk.</span></label>
  <div class="siopt"><b>Your choice</b><label class="lbck"><input type="checkbox" name="sync"${d?.sync ? " checked" : ""}><span><b>Save my results to my account.</b> This stores what I enter in the tools, including health and fitness answers, so I can see it on any device. Leave it off to keep results on this device only. <a href="legal/health-data.html" target="_blank" rel="noopener">How health data is handled</a></span></label>
  <label class="lbck"><input type="checkbox" name="tips"${d?.tips ? " checked" : ""}><span><b>Email me tips and offers from Cayd.</b> I can stop anytime.</span></label></div>
  <p class="sierr" role="alert"></p><button class="lbgo" type="submit">Start using the tools</button></form><p class="sialt"><button class="lblink" type="button" data-no>Not now, sign me out</button></p><p class="sifine">Your name, email and which tools you open are saved so Cayd knows who uses the site. <a href="legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>`);
  const f = $("form"), b = $(".lbgo"); $("h2").focus();
  $("[data-no]").onclick = async () => { busy = true; try { await B.out(); } catch (e) {} busy = false; U = null; door(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) { say("What's your first name?"); f.name.focus(); return; } if (!f.ok.checked) { say("Check the first box to keep going. You need to be 18 or older."); f.ok.focus(); return; }
    b.disabled = true; b.textContent = "Setting up..."; const x = { name, terms: TERMS, adult: true, sync: f.sync.checked, tips: f.tips.checked, verified: U.verified };
    try { if (back) { await B.change(U.uid, x); if (!x.sync && d.sync) await B.empty(U.uid); } else await B.join(U.uid, { ...x, email: U.email, how: U.google ? "google" : "email", visits: 0, tools: {} }); await finish(x); }
    catch (err) { console.warn("join", err); b.disabled = false; b.textContent = "Start using the tools"; say("That didn't save. Check your connection and try again."); }
  };
}
async function enter() {
  if (!U.verified) U = (await B.refresh().catch(() => null)) || U;
  const d = await B.member(U.uid); if (!d || d.terms !== TERMS) return agree(d);
  if (d.verified !== U.verified) B.change(U.uid, { verified: U.verified }).catch(() => {}); await finish(d);
}
async function finish(d) {
  const prev = read(), same = prev?.uid === U.uid; M = { ...(same ? prev : {}), uid: U.uid, email: U.email, name: d.name, terms: TERMS, sync: !!d.sync, tips: !!d.tips, google: U.google, verified: U.verified }; if (!M.sync) { delete M.synced; delete M.cloudAt; }
  let swap = false; try { swap = await settle(prev); } catch (e) { console.warn("saved results", e); } remember(); const p = pending; pending = null;
  if (swap || (prev && !same)) { try { sessionStorage.setItem("xz_after", p?.id || "locker"); } catch (e) {} H.fresh(); return; }
  tellMe(); H.closeWin("signin"); p?.go ? p.go() : H.openWin(p?.id || "locker");
}
const tellMe = () => H.changed(M && { name: M.name, email: M.email });

/* ---------------------------------------------------------------- for the rest of the site */
export function init(h) {
  H = h;
  const api = {
    ok: () => !!M && M.terms === TERMS, who: () => M && { ...M },
    // Shows the sign-in window. go() or the window called id opens once they're in.
    ask(id, go) { pending = { id, go }; H.openWin("signin"); },
    async show() {
      mode = get("xz_been") || M ? "in" : "up"; put("xz_been", "1"); door(); if (!document.querySelector('.win[data-id="signin"]').hidden) $("h2").focus();
      try { await connect(); if (U && !busy) { busy = true; root().querySelectorAll("button,input").forEach((x) => (x.disabled = true)); try { await enter(); } finally { busy = false; } } } catch (e) { console.warn("sign in", e); root().querySelectorAll("button,input").forEach((x) => (x.disabled = false)); say("Sign-in didn't load. Check your connection, then close this window and try again."); }
    },
    shut() { pending = null; },
    used(id) { if (!M || seen.has(id)) return; const visit = !seen.size; seen.add(id); connect().then(() => U?.uid === M?.uid && B.count(M.uid, id, visit)).catch(() => {}); },
    save: soon,
    async set(k, on) { await connect(); if (!U) throw { code: "signed-out" }; await B.change(M.uid, { [k]: on }); M[k] = on; if (k === "sync") { delete M.synced; delete M.cloudAt; if (on) { remember(); await push(); } else await B.empty(M.uid); } remember(); },
    async rename(n) { await connect(); await B.change(M.uid, { name: n }); M.name = n; remember(); tellMe(); },
    async verify() { await connect(); await B.verify(); },
    async out() { busy = true; await connect(); if (M.sync) await push().catch(() => {}); const h = mine(); if (some(h) && (!M.sync || print(h) !== M.synced)) put(`xz_stash_${M.uid}`, JSON.stringify(h)); write({}); put("xz_who", ""); await B.out(); M = null; remember(); H.fresh(); },
    async facts() { await connect(); const d = await B.member(M.uid), clean = (x) => x?.toMillis ? new Date(x.toMillis()).toISOString() : x; const c = Object.fromEntries(Object.entries(mine()).map(([k, v]) => { try { return [k, JSON.parse(v || "null")]; } catch (e) { return [k, v]; } })); return { account: Object.fromEntries(Object.entries(d || {}).map(([k, v]) => [k, clean(v)])), results: c }; },
    // Erases the account, its saved copy and the results on this device. Google or the password confirms it's really them.
    async erase(pw) {
      busy = true;
      try { await connect(); if (!U) throw { code: "signed-out" }; const keep = U.email === COACH_EMAIL || (await B.client(U.email).catch((e) => e?.code !== "permission-denied")); await B.again(U.google ? null : pw); await B.empty(M.uid).catch(() => {}); await B.leave(M.uid); if (keep) await B.out(); else await B.gone(); write({}); put(`xz_stash_${M.uid}`, ""); put("xz_who", ""); M = null; remember(); return keep; } finally { busy = false; }
    },
    why,
  };
  if (M) setTimeout(() => connect().then(async () => { if (!U || U.uid !== M?.uid) return lost(); if (!M.verified) U = (await B.refresh()) || U; if (U.verified && !M.verified) { M.verified = true; remember(); B.change(M.uid, { verified: true }).catch(() => {}); } if (M.sync && (await pull())) H.fresh(true); }).catch((e) => console.warn("account", e.code || e)), 1200);
  if (M && M.terms !== TERMS) M = { ...M }; tellMe();
  return api;
}
