// A signed waiver as a clean page to print or save as a PDF. Used by the signing page and the coach portal.
// Everything goes in as plain text, so nothing a signer types can run as code.
export const safeSig = (s) => (typeof s === "string" && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : "");
export const signedAt = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "long", timeStyle: "short" }) + " (Colorado time)";
export function signedCopy(x) {
  const el = document.createElement("div"), add = (t, s, c) => { const e = document.createElement(t); e.textContent = s; if (c) e.className = c; el.append(e); return e; };
  el.className = "wcopy";
  add("div", x.text, "wtext");
  const box = add("div", "", "wsign"), line = (k, v) => { if (!v) return; const p = document.createElement("p"), b = document.createElement("b"); b.textContent = k + ": "; p.append(b, v); box.append(p); };
  const src = safeSig(x.sig);
  if (src) { const im = new Image(); im.alt = "Signature"; im.src = src; box.append(im); }
  line(x.child ? "Signed by parent or guardian" : "Signed by", x.name); line("Child", x.child); line("Email", x.email);
  line("Signed", signedAt(x.created)); line("Waiver version", x.version); line("Record", x.id);
  return el;
}
export async function printCopy(x) {
  document.querySelectorAll(".wprint").forEach((e) => e.remove());
  const el = signedCopy(x), st = document.createElement("style"); el.classList.add("wprint"); st.className = "wprint";
  st.textContent = `@media screen{.wprint{display:none}}@media print{body>*:not(.wprint){display:none!important}html,body{background:#fff!important}.wprint.wcopy{display:block;color:#000;font:10.5pt/1.5 Inter,Helvetica,sans-serif}.wtext{white-space:pre-wrap}.wsign{break-inside:avoid;margin-top:16pt;padding-top:10pt;border-top:2px solid #000}.wsign img{display:block;height:70pt}}`;
  document.body.append(st, el);
  const im = el.querySelector("img"); if (im) await im.decode().catch(() => {});
  const old = document.title; document.title = `Signed waiver - ${x.name}`; window.print(); setTimeout(() => (document.title = old), 1500);
}
