// Data layer for the Xitzone portal. Two backends with the same API:
//   firebase: real logins + Firestore (used when config.js has an apiKey)
//   demo:     everything in localStorage, for previewing without an account (?demo=1)
import { FIREBASE, COACH_EMAIL, SITE_URL } from "./config.js";
import { alertCayd } from "../mail.js?v=1";

const norm = (e) => String(e || "").trim().toLowerCase();
const isCoachEmail = (e) => norm(e) === norm(COACH_EMAIL);
const byDateDesc = (a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (b.created || 0) - (a.created || 0);

const byDateAsc = (a, b) => String(a.date || "").localeCompare(String(b.date || "")) || (a.created || 0) - (b.created || 0);
const byCreated = (a, b) => (a.created || 0) - (b.created || 0);

export async function createStore() {
  const demo = new URLSearchParams(location.search).has("demo") || !FIREBASE.apiKey;
  return demo ? demoStore() : firebaseStore();
}

/* ------------------------------------------------------------------ Firebase */
async function firebaseStore() {
  const V = "10.12.2";
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FIREBASE);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const continueUrl = location.hostname === "localhost" || location.hostname === "127.0.0.1" ? location.origin + location.pathname : SITE_URL;

  const toUser = (u) => u && { email: norm(u.email), verified: u.emailVerified, isCoach: isCoachEmail(u.email) };
  const all = async (q) => (await F.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
  const sub = (email, name) => F.collection(db, "clients", norm(email), name);

  return {
    mode: "firebase",
    onAuth: (cb) => A.onAuthStateChanged(auth, (u) => cb(toUser(u))),
    signIn: (e, p) => A.signInWithEmailAndPassword(auth, norm(e), p),
    async signUp(e, p) {
      const { user } = await A.createUserWithEmailAndPassword(auth, norm(e), p);
      await A.sendEmailVerification(user, { url: continueUrl });
    },
    resendVerification: () => A.sendEmailVerification(auth.currentUser, { url: continueUrl }),
    async reloadUser() { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return toUser(auth.currentUser); },
    resetPassword: (e) => A.sendPasswordResetEmail(auth, norm(e), { url: continueUrl }),
    signOut: () => A.signOut(auth),

    // One-tap Google. Only offered when it's switched on in the Firebase console, so nobody sees a dead button.
    async googleReady() {
      try {
        const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${FIREBASE.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ providerId: "google.com", continueUri: continueUrl }) });
        return r.ok;
      } catch (e) { return false; }
    },
    signInGoogle(hint) { const p = new A.GoogleAuthProvider(); p.setCustomParameters(hint ? { login_hint: norm(hint) } : { prompt: "select_account" }); return A.signInWithPopup(auth, p); },
    // Emailed sign-in link: no password, and it confirms the email at the same time.
    sendLink: (e) => A.sendSignInLinkToEmail(auth, norm(e), { url: continueUrl, handleCodeInApp: true }),
    isLink: (url) => A.isSignInWithEmailLink(auth, url),
    finishLink: (e, url) => A.signInWithEmailLink(auth, norm(e), url),

    async getClient(email) { const s = await F.getDoc(F.doc(db, "clients", norm(email))); return s.exists() ? { id: s.id, ...s.data() } : null; },
    listClients: () => all(F.collection(db, "clients")),
    saveClient: (email, data) => F.setDoc(F.doc(db, "clients", norm(email)), data, { merge: true }),
    async deleteClient(email) {
      for (const d of (await F.getDocs(sub(email, "sessions")).catch(() => ({ docs: [] }))).docs) { if (d.data().slot && d.data().status === "booked") await F.deleteDoc(F.doc(db, "busy", d.data().slot)); await F.deleteDoc(d.ref); }
      for (const name of ["photos", "logs", "checkins", "workouts", "messages"]) for (const d of (await F.getDocs(sub(email, name))).docs) await F.deleteDoc(d.ref);
      await F.deleteDoc(F.doc(db, "private", norm(email))).catch(() => {});
      await F.deleteDoc(F.doc(db, "clients", norm(email)));
    },
    async getPrivate(email) { const s = await F.getDoc(F.doc(db, "private", norm(email))); return s.exists() ? s.data() : {}; },
    savePrivate: (email, data) => F.setDoc(F.doc(db, "private", norm(email)), data, { merge: true }),

    listLogs: async (email) => (await all(sub(email, "logs"))).sort(byDateDesc),
    addLog: (email, data) => F.addDoc(sub(email, "logs"), { ...data, created: Date.now() }),
    updateLog: (email, id, data) => F.setDoc(F.doc(sub(email, "logs"), id), data, { merge: true }),
    async deleteLog(email, id) { await F.deleteDoc(F.doc(sub(email, "photos"), id)); await F.deleteDoc(F.doc(sub(email, "logs"), id)); },
    // Lift photos: one document per logged workout, same id as the log, so lists stay quick.
    async getPhotos(email, id) { const s = await F.getDoc(F.doc(sub(email, "photos"), id)); return s.exists() ? s.data().imgs || [] : []; },
    savePhotos: (email, id, imgs) => { const d = F.doc(sub(email, "photos"), id); return imgs.length ? F.setDoc(d, { imgs, created: Date.now() }) : F.deleteDoc(d); },

    listCheckins: async (email) => (await all(sub(email, "checkins"))).sort(byDateDesc),
    addCheckin: (email, data) => F.addDoc(sub(email, "checkins"), { ...data, created: Date.now() }),
    updateCheckin: (email, id, data) => F.setDoc(F.doc(sub(email, "checkins"), id), data, { merge: true }),

    // Dated workouts. Clients can only read the ones that were sent, so they must query with sent == true.
    listWorkouts: async (email, asClient = false) => (await all(asClient ? F.query(sub(email, "workouts"), F.where("sent", "==", true)) : sub(email, "workouts"))).sort(byDateAsc),
    async getWorkout(email, id) { const s = await F.getDoc(F.doc(sub(email, "workouts"), id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    async saveWorkout(email, id, data) { if (id) { await F.setDoc(F.doc(sub(email, "workouts"), id), data, { merge: true }); return { id }; } return F.addDoc(sub(email, "workouts"), { ...data, created: Date.now() }); },
    deleteWorkout: (email, id) => F.deleteDoc(F.doc(sub(email, "workouts"), id)),

    listMessages: async (email) => (await all(sub(email, "messages"))).sort(byCreated),
    watchMessages: (email, cb, fail) => F.onSnapshot(sub(email, "messages"), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byCreated)), fail),
    addMessage: (email, from, text) => F.addDoc(sub(email, "messages"), { from, text, created: Date.now() }),

    // Booking. A session and its /busy entry are always written together, so a time can't be half booked.
    async getBooking() { const s = await F.getDoc(F.doc(db, "booking", "settings")); return s.exists() ? s.data() : null; },
    saveBooking: (data) => F.setDoc(F.doc(db, "booking", "settings"), data),
    listBusy: (from) => all(F.query(F.collection(db, "busy"), F.where("at", ">=", from))),
    listSessions: async (email) => (await all(sub(email, "sessions"))).sort((a, b) => a.at - b.at),
    book(email, id, data) {
      const b = F.writeBatch(db);
      b.set(F.doc(sub(email, "sessions"), id), data); b.set(F.doc(db, "busy", data.slot), { at: data.at, mins: data.mins, sid: id });
      return b.commit();
    },
    cancelSession(email, s) {
      const b = F.writeBatch(db);
      b.update(F.doc(sub(email, "sessions"), s.id), { status: "cancelled", changed: Date.now() }); if (s.slot) b.delete(F.doc(db, "busy", s.slot));
      return b.commit();
    },
    // Coach only: email may be "" (just block the time). free = busy ids to release first.
    putSession(email, id, data, free) {
      const b = F.writeBatch(db);
      for (const k of free) if (k !== data.slot || data.status !== "booked") b.delete(F.doc(db, "busy", k));
      if (email) b.set(F.doc(sub(email, "sessions"), id), data);
      if (data.status === "booked") b.set(F.doc(db, "busy", data.slot), { at: data.at, mins: data.mins, sid: id });
      return b.commit();
    },

    listIntakes: async () => (await all(F.collection(db, "intakes"))).map((x) => ({ ...x, created: x.created?.toMillis ? x.created.toMillis() : x.created || 0 })).sort((a, b) => b.created - a.created),
    updateIntake: (id, data) => F.updateDoc(F.doc(db, "intakes", id), data),
    listWaivers: async () => (await all(F.collection(db, "waivers"))).map((x) => ({ ...x, created: x.created?.toMillis ? x.created.toMillis() : 0 })).sort((a, b) => b.created - a.created),
    listMembers: async () => (await all(F.collection(db, "members"))).map((x) => ({ ...x, created: x.created?.toMillis ? x.created.toMillis() : 0, last: x.last?.toMillis ? x.last.toMillis() : 0 })).sort((a, b) => b.created - a.created),
    listLeads: async () => (await all(F.collection(db, "leads"))).map((x) => ({ ...x, created: x.created?.toMillis ? x.created.toMillis() : 0 })).sort((a, b) => b.created - a.created),
    // The full 12-week programs. Only Cayd can list them.
    listTemplates: () => all(F.collection(db, "fullprograms")),
    // Coach-only library (saved workouts, demo videos). Lives beside the private notes.
    async getLibrary() { const s = await F.getDoc(F.doc(db, "private", "_library")); return s.exists() ? s.data() : {}; },
    saveLibrary: (data) => F.setDoc(F.doc(db, "private", "_library"), data),

    notify,
  };
}

// Emails Cayd a short alert with no client details. Failures never block the client.
const notify = (kind) => alertCayd(kind);

/* ------------------------------------------------------------------ Demo */
function demoStore() {
  const KEY = "xz_portal_demo_v1";
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!db) db = { clients: {}, logs: {}, checkins: {}, private: {}, seeded: false };
  for (const b of ["workouts", "messages", "intakes", "sessions", "busy", "photos", "waivers", "leads"]) db[b] ||= {};
  let watchers = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const uid = () => Math.random().toString(36).slice(2, 10);
  let listeners = [], current = null;
  try { current = JSON.parse(sessionStorage.getItem(KEY + "_user")); } catch (e) {}
  const setUser = (u) => { current = u; try { sessionStorage.setItem(KEY + "_user", JSON.stringify(u)); } catch (e) {} listeners.forEach((cb) => cb(u)); };
  const list = (bucket, email) => Object.entries(db[bucket][norm(email)] || {}).map(([id, v]) => ({ id, ...v })).sort(byDateDesc);
  const put = (bucket, email, id, data) => { const b = (db[bucket][norm(email)] ||= {}); b[id] = { ...(b[id] || {}), ...data }; save(); return { id }; };

  return {
    mode: "demo",
    get seeded() { return db.seeded; },
    markSeeded() { db.seeded = true; save(); },
    onAuth(cb) { listeners.push(cb); setTimeout(() => cb(current), 0); },
    async signIn(e) { setUser({ email: norm(e), verified: true, isCoach: isCoachEmail(e) }); },
    async signUp(e) { setUser({ email: norm(e), verified: true, isCoach: isCoachEmail(e) }); },
    async resendVerification() {},
    async reloadUser() { return current; },
    async resetPassword() {},
    async signOut() { setUser(null); },
    async googleReady() { return false; },
    isLink: () => false,

    async getClient(email) { const c = db.clients[norm(email)]; return c ? { id: norm(email), ...c } : null; },
    async listClients() { return Object.entries(db.clients).map(([id, v]) => ({ id, ...v })); },
    async saveClient(email, data) { db.clients[norm(email)] = { ...(db.clients[norm(email)] || {}), ...data }; save(); },
    async deleteClient(email) { for (const s of Object.values(db.sessions[norm(email)] || {})) if (s.status === "booked") delete db.busy[s.slot]; for (const b of ["photos", "sessions", "clients", "logs", "checkins", "private", "workouts", "messages"]) delete db[b][norm(email)]; save(); },
    async getPrivate(email) { return db.private[norm(email)] || {}; },
    async savePrivate(email, data) { db.private[norm(email)] = { ...(db.private[norm(email)] || {}), ...data }; save(); },

    async listLogs(email) { return list("logs", email); },
    async addLog(email, data) { return put("logs", email, uid(), { ...data, created: Date.now() }); },
    async updateLog(email, id, data) { put("logs", email, id, data); },
    async deleteLog(email, id) { delete (db.logs[norm(email)] || {})[id]; delete (db.photos[norm(email)] || {})[id]; save(); },
    async getPhotos(email, id) { return [...((db.photos[norm(email)] || {})[id]?.imgs || [])]; },
    async savePhotos(email, id, imgs) { const b = (db.photos[norm(email)] ||= {}); if (imgs.length) b[id] = { imgs: [...imgs], created: Date.now() }; else delete b[id]; save(); },

    async listCheckins(email) { return list("checkins", email); },
    async addCheckin(email, data) { return put("checkins", email, uid(), { ...data, created: Date.now() }); },
    async updateCheckin(email, id, data) { put("checkins", email, id, data); },

    async listWorkouts(email, asClient = false) { return list("workouts", email).filter((w) => !asClient || w.sent).sort(byDateAsc); },
    async getWorkout(email, id) { const w = (db.workouts[norm(email)] || {})[id]; return w ? { id, ...w } : null; },
    async saveWorkout(email, id, data) { return put("workouts", email, id || uid(), id ? data : { ...data, created: Date.now() }); },
    async deleteWorkout(email, id) { delete (db.workouts[norm(email)] || {})[id]; save(); },

    async listMessages(email) { return list("messages", email).sort(byCreated); },
    watchMessages(email, cb) { const f = () => cb(list("messages", email).sort(byCreated)); watchers.push(f); f(); return () => (watchers = watchers.filter((x) => x !== f)); },
    async addMessage(email, from, text) { put("messages", email, uid(), { from, text, created: Date.now() }); watchers.forEach((f) => f()); },

    async getBooking() { return db.booking ? JSON.parse(JSON.stringify(db.booking)) : null; },
    async saveBooking(data) { db.booking = JSON.parse(JSON.stringify(data)); save(); },
    async listBusy(from) { return Object.entries(db.busy).map(([id, v]) => ({ id, ...v })).filter((x) => x.at >= from); },
    async listSessions(email) { return Object.entries(db.sessions[norm(email)] || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.at - b.at); },
    async book(email, id, data) { if (db.busy[data.slot]) throw { code: "permission-denied" }; put("sessions", email, id, data); db.busy[data.slot] = { at: data.at, mins: data.mins, sid: id }; save(); },
    async cancelSession(email, s) { put("sessions", email, s.id, { status: "cancelled", changed: Date.now() }); delete db.busy[s.slot]; save(); },
    async putSession(email, id, data, free) { free.forEach((k) => delete db.busy[k]); if (email) { (db.sessions[norm(email)] ||= {})[id] = data; } if (data.status === "booked") db.busy[data.slot] = { at: data.at, mins: data.mins, sid: id }; save(); },

    async listIntakes() { return Object.entries(db.intakes).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.created - a.created); },
    async updateIntake(id, data) { db.intakes[id] = { ...(db.intakes[id] || {}), ...data }; save(); },
    async listMembers() { const d = Date.now(); return [{ id: "a", name: "Sam", email: "sam@example.com", how: "google", tips: true, verified: true, visits: 6, tools: { score: 4, build: 9, race: 2 }, created: d - 864e5, last: d }, { id: "b", name: "Alex", email: "alex@example.com", how: "email", tips: false, verified: false, visits: 1, tools: { kitchen: 1 }, created: d - 6e8, last: d - 5e8 }]; },
    async listLeads() { return Object.entries(db.leads).map(([id, v]) => ({ ...v, id })).sort((a, b) => b.created - a.created); },
    async listTemplates() { const { TEASERS } = await import("../programs/teasers.js?v=2"); return TEASERS.map((t) => ({ ...t, weeks: Array.from({ length: 12 }, () => t.weeks[0]) })); }, // demo repeats week 1
    async listWaivers() { return Object.entries(db.waivers).map(([id, v]) => ({ ...v, id })).sort((a, b) => b.created - a.created); },
    async getLibrary() { return JSON.parse(JSON.stringify(db.private._library || {})); },
    async saveLibrary(data) { db.private._library = JSON.parse(JSON.stringify(data)); save(); },

    async notify() {},
  };
}
