// The site's one way to email Cayd. It posts to a small script in Cayd's Google account (source: tools/mail-script.gs).
// The script decides who gets the email and the wording of alerts. To move it, change MAIL_URL here.
export const MAIL_URL = "https://script.google.com/macros/s/AKfycby9TUCfwRcop3ZtoYZ4VUTMkf44oGVrkxBjVIbpz22BA0gCqFSuryXRLa1bFM7RZsvJ/exec";
export async function mail(kind, data = {}) {
  if (!MAIL_URL) throw new Error("mail not set up");
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 25000);
  try {
    // Plain text on purpose: Google's scripts don't answer the extra permission check browsers send for JSON.
    const r = await fetch(MAIL_URL, { method: "POST", signal: stop.signal, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ kind, ...data }) }), j = await r.json();
    if (!j.ok) throw new Error(j.error || "mail");
  } finally { clearTimeout(t); }
}
// For alerts: the details are already saved in the portal, so a failed email never bothers the visitor.
export const alertCayd = (kind) => mail(kind).catch((e) => console.warn("alert", e));
