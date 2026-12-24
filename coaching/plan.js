// The online coaching offer. This one file feeds the homepage, the waiver page and the welcome page.
// To raise the price: make a new Stripe payment link, then change PRICE, BUY and FOUNDING here. Current clients keep their price.
// Then change plan.js?v=1 to v=2 in index.html and waiver/sign.js so phones pick up the new price.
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
