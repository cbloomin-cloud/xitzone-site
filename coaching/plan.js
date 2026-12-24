// The online coaching offer. This one file feeds the homepage, the waiver page and the welcome page.
// To raise the price: make a new Stripe payment link, then change PRICE, BUY and FOUNDING here. Current clients keep their price.
// Then bump plan.js?v= in index.html, waiver/sign.js and refer/index.html so phones pick up the new price.
export const PRICE = "$149";
export const BUY = "https://buy.stripe.com/6oU9AL46TehrbQwaBg7ok0b";
export const FOUNDING = "Founding price for the first 10 clients. Your price stays the same for as long as you stay.";
export const INCLUDED = [
  ["Your own program", "Written for you by Cayd, delivered in the TrueCoach app"],
  ["New training every week", "Adjusted to how last week went"],
  ["Form checks", "Feedback on up to 2 lift videos a week"],
  ["Message Cayd", "A reply within one business day"],
  ["Monthly team call", "Live online with Cayd and the other clients"],
  ["A 12-week program, free", "Pick any one from the shop"],
];

// WARP: the private one-on-one package. It has its own Stripe link, and referral codes don't apply to it.
export const WARP = {
  PRICE: "$495", // one payment for all 6 weeks, not monthly
  BUY: "https://buy.stripe.com/cNi5kvavh7T34o45gW7ok0d",
  INCLUDED: [
    ["3 private check-ins", "One every 2 weeks. 30 minutes, one on one with Cayd, live online"],
    ["The 5-minute daily routine", "Eye drills, breathing and self-talk. All you need is your thumbs"],
    ["The 30-minute Overdrive", "Once or twice a week, from seated up to walking"],
    ["Strength and intervals", "2 to 3 short sessions a week, built around your sport or job"],
    ["A test in week 1 and week 6", "Focus, calm, sleep and balance, so you can see what changed"],
    ["Message Cayd", "A reply within one business day, in the TrueCoach app"],
  ],
};

// Referrals: a friend's link is xitzone.com/coaching/?ref=name. The friend gets OFF dollars off month one through the
// Stripe promo code NAME50. Each approved name is stored as a fingerprint, so client names never sit in this public file.
export const OFF = 50;
const FRIENDS = ["0df066642afa5a14", "3f764f5ddd0bb242"];
const KEY = "xz_ref", DAYS = 60;
export async function friend(raw) {
  const code = String(raw || "").toLowerCase().trim();
  if (!/^[a-z]{2,20}$/.test(code)) return null;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("xz:" + code));
  const print = [...new Uint8Array(d)].map((n) => n.toString(16).padStart(2, "0")).join("").slice(0, 16);
  return FRIENDS.includes(print) ? { code, name: code[0].toUpperCase() + code.slice(1) } : null;
}
// Who sent this visitor: from the link, or remembered on this device for 60 days.
export async function sentBy() {
  const now = await friend(new URLSearchParams(location.search).get("ref")).catch(() => null);
  try {
    if (now) { localStorage.setItem(KEY, JSON.stringify([now.code, Date.now()])); return now; }
    const [code, at] = JSON.parse(localStorage.getItem(KEY) || "[]");
    return code && Date.now() - at < DAYS * 864e5 ? await friend(code) : null;
  } catch (e) { return now; }
}
export const FIRST = "$" + (PRICE.replace(/\D/g, "") - OFF);
export const payLink = (f) => (f ? `${BUY}?prefilled_promo_code=${f.code.toUpperCase()}${OFF}&client_reference_id=friend-${f.code}` : BUY);
