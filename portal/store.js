// Data layer for the Xitzone portal. Two backends with the same API:
//   firebase: real logins + Firestore (used when config.js has an apiKey)
//   demo:     everything in localStorage, for previewing without an account (?demo=1)
import { FIREBASE, COACH_EMAIL, NOTIFY_EMAIL, SITE_URL } from "./config.js";

const norm = (e) => String(e || "").trim().toLowerCase();
const isCoachEmail = (e) => norm(e) === norm(COACH_EMAIL);
const byDateDesc = (a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (b.created || 0) - (a.created || 0);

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

    async getClient(email) { const s = await F.getDoc(F.doc(db, "clients", norm(email))); return s.exists() ? { id: s.id, ...s.data() } : null; },
    listClients: () => all(F.collection(db, "clients")),
    saveClient: (email, data) => F.setDoc(F.doc(db, "clients", norm(email)), data, { merge: true }),
    async deleteClient(email) {
      for (const name of ["logs", "checkins"]) for (const d of (await F.getDocs(sub(email, name))).docs) await F.deleteDoc(d.ref);
      await F.deleteDoc(F.doc(db, "private", norm(email))).catch(() => {});
      await F.deleteDoc(F.doc(db, "clients", norm(email)));
    },
    async getPrivate(email) { const s = await F.getDoc(F.doc(db, "private", norm(email))); return s.exists() ? s.data() : {}; },
    savePrivate: (email, data) => F.setDoc(F.doc(db, "private", norm(email)), data, { merge: true }),

    listLogs: async (email) => (await all(sub(email, "logs"))).sort(byDateDesc),
    addLog: (email, data) => F.addDoc(sub(email, "logs"), { ...data, created: Date.now() }),
    updateLog: (email, id, data) => F.setDoc(F.doc(sub(email, "logs"), id), data, { merge: true }),
    deleteLog: (email, id) => F.deleteDoc(F.doc(sub(email, "logs"), id)),

    listCheckins: async (email) => (await all(sub(email, "checkins"))).sort(byDateDesc),
    addCheckin: (email, data) => F.addDoc(sub(email, "checkins"), { ...data, created: Date.now() }),
    updateCheckin: (email, id, data) => F.setDoc(F.doc(sub(email, "checkins"), id), data, { merge: true }),

    notify,
  };
}

// Emails Cayd a short notice through FormSubmit. Failures never block the client.
async function notify(subject, lines) {
  try {
    await fetch(`https://formsubmit.co/ajax/${NOTIFY_EMAIL}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ _subject: subject, _template: "box", message: lines.join("\n") }),
    });
  } catch (e) { /* offline or blocked: the check-in is still saved */ }
}

/* ------------------------------------------------------------------ Demo */
function demoStore() {
  const KEY = "xz_portal_demo_v1";
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!db) db = { clients: {}, logs: {}, checkins: {}, private: {}, seeded: false };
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

    async getClient(email) { const c = db.clients[norm(email)]; return c ? { id: norm(email), ...c } : null; },
    async listClients() { return Object.entries(db.clients).map(([id, v]) => ({ id, ...v })); },
    async saveClient(email, data) { db.clients[norm(email)] = { ...(db.clients[norm(email)] || {}), ...data }; save(); },
    async deleteClient(email) { for (const b of ["clients", "logs", "checkins", "private"]) delete db[b][norm(email)]; save(); },
    async getPrivate(email) { return db.private[norm(email)] || {}; },
    async savePrivate(email, data) { db.private[norm(email)] = { ...(db.private[norm(email)] || {}), ...data }; save(); },

    async listLogs(email) { return list("logs", email); },
    async addLog(email, data) { return put("logs", email, uid(), { ...data, created: Date.now() }); },
    async updateLog(email, id, data) { put("logs", email, id, data); },
    async deleteLog(email, id) { delete (db.logs[norm(email)] || {})[id]; save(); },

    async listCheckins(email) { return list("checkins", email); },
    async addCheckin(email, data) { return put("checkins", email, uid(), { ...data, created: Date.now() }); },
    async updateCheckin(email, id, data) { put("checkins", email, id, data); },

    async notify() {},
  };
}
