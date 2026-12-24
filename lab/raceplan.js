/* The training engine behind Race Lab. Pure math: no page code, so it can be tested on its own.
   Distances are miles, times are minutes, speeds are meters a minute. Days run Monday (0) to Sunday (6).
   Rules it never breaks: a long run grows by 1 mile or 10% at most, every 4th week backs off, hard days never touch. */
export const MI = 1609.34, NEWV = 26;
const pct = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t), vo = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v;
export const vdot = (d, t) => vo(d / t) / pct(t), vel = (x) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + x))) / (2 * 0.000104);
export const raceTime = (d, V) => { let a = d / 700, b = d / 25; for (let i = 0; i < 70; i++) { const m = (a + b) / 2; vdot(d, m) > V ? (a = m) : (b = m); } return a; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), half = (x) => Math.round(x * 2) / 2;
export const RACES = {
  "5000": { n: "5K", peak: [15, 22, 30, 38], cap: 8, mins: 90, taper: 1, min: 3, max: 16, newMax: 14, ready: 3, close: 2.5 },
  "21097.5": { n: "Half marathon", peak: [22, 30, 38, 48], cap: 13, mins: 150, taper: 2, min: 5, max: 20, newMax: 26, ready: 9, close: 7.5, time: 125 },
  "42195": { n: "Marathon", peak: [32, 40, 48, 56], cap: 20, mins: 195, taper: 3, min: 7, max: 24, newMax: 40, ready: 16, close: 13, time: 185 },
};
const LADDER = [[1, 2, 8], [1.5, 2, 7], [2, 2, 6], [3, 2, 5], [5, 2, 4], [8, 2, 3], [10, 1, 3], [14, 1, 2], [28, 0, 1]];

/* speed of each effort */
export function speed(z, c) { const V = c.V; return z === "W" ? 85 : z === "J" ? vel(V * 0.6) : z === "E" ? vel(V * 0.68) : z === "S" || z === "R" ? vel(V * 1.05) : z === "T" ? vel(V * 0.88) : z === "I" || z === "TT" ? vel(V * 0.98) : z === "H" ? vel(V * 0.75) : c.rp; }
export const segMin = (s, c) => (s.x ? s.x * (s.a.sec + s.b.sec) / 60 : s.min || (s.mi * MI) / speed(s.z, c));
export const segMi = (s, c) => (s.x ? (s.x * (s.a.sec * speed(s.a.z, c) + s.b.sec * speed(s.b.z, c))) / 60 / MI : s.mi || (s.min * speed(s.z, c)) / MI);
export const HARD = ["T", "I", "R", "H", "P", "TT"];
export const hardMin = (d, c) => d.seg.reduce((a, s) => a + (s.x ? (HARD.includes(s.a.z) ? (s.x * s.a.sec) / 60 : 0) : HARD.includes(s.z) ? segMin(s, c) : 0), 0);
function finish(d, c) { d.mi = d.seg.reduce((a, s) => a + segMi(s, c), 0); d.min = d.seg.reduce((a, s) => a + segMin(s, c), 0); return d; }

/* the workouts */
const E = (min) => ({ z: "E", min }), reps = (x, az, a, bz, b) => ({ x, a: { z: az, sec: a }, b: { z: bz, sec: b } });
const easy = (mi, t = "Easy run", why = "Builds your engine without wearing you out. You should be able to talk the whole way.") => ({ k: "easy", t, why, seg: [{ z: "E", mi }] });
const strides = (mi) => ({ k: "easy", t: "Easy run + strides", why: "Strides teach your legs to move fast while you're still fresh. Fast and smooth, not a sprint.", seg: [{ z: "E", mi }, reps(6, "S", 20, "W", 70)] });
const rest = () => ({ k: "rest", t: "Rest", why: "This is when you get faster. Walk, stretch, sleep.", seg: [], mi: 0, min: 0 });
function quality(type, p, wk, dist) {
  const w = wk < 160 ? 8 : 10, wrap = (t, why, mid) => ({ k: "q", type, t, why, seg: [E(w), ...mid, E(w)] });
  const pick = (l) => l[Math.min(l.length - 1, Math.floor(p * l.length))], n = (tot, len, a, b) => clamp(Math.round(tot / len), a, b);
  if (type === "hills") return wrap("Hill repeats", "Strength training in running shoes. Hills build power and are easier on your legs than flat sprints.", [reps(Math.round(clamp((wk * 0.04) / 0.75, 4, 10)), "H", 45, "J", 90)]);
  if (type === "fart") return wrap("Speed play", "Short pickups wake up your fast gears without a hard day.", [reps(Math.round(clamp(wk * 0.05, 5, 12)), "I", 60, "J", 60)]);
  if (type === "pick") return wrap("Steady pickups", "Your first taste of faster running. Strong and in control, never gasping.", [reps(Math.round(clamp(wk * 0.04, 4, 8)), "T", 90, "J", 90)]);
  if (type === "T") { const tot = clamp(wk * 0.1, 12, 40); if (p > 0.6 && tot >= 18) return wrap("Tempo run", "One long block at a comfortably hard pace. It raises the speed you can hold for a long time.", [{ z: "T", min: Math.round(Math.min(tot * 0.8, 30)) }]); const len = tot < 16 ? 5 : pick([6, 8, 10]); return wrap("Threshold repeats", "Comfortably hard, with short breaks. The best workout for racing longer than a mile.", [reps(n(tot, len, 2, 5), "T", len * 60, "J", 90)]); }
  if (type === "I") { const len = wk < 170 ? 2 : pick([2, 3, 4]); return wrap("Intervals", "Hard but even. The last one should look like the first one. This makes your engine bigger.", [reps(n(clamp(wk * 0.07, 8, 21), len, 3, 7), "I", len * 60, "J", Math.max(90, len * 45))]); }
  if (type === "R") return wrap("Fast reps", "Quick, relaxed legs with lots of rest. This makes race pace feel slower.", [reps(n(clamp(wk * 0.04, 5, 10), 1, 5, 10), "R", 60, "J", 120)]);
  if (type === "P" && dist === "5000") { const len = pick([2, 3, 4]); return wrap("5K race pace", "Practice the exact speed of race day until your legs know it by heart.", [reps(n(clamp(wk * 0.07, 9, 18), len, 3, 6), "P", len * 60, "J", 90)]); }
  if (type === "P" && dist === "21097.5") { const len = wk < 220 ? 8 : pick([10, 12, 15]); return wrap("Half marathon pace", "Lock in your race rhythm. It should feel controlled now so it feels normal on race day.", [reps(n(clamp(wk * 0.13, 16, 48), len, 2, 4), "P", len * 60, "J", 120)]); }
  return wrap("Marathon pace run", "Steady and patient. Practice drinking and fueling at this speed.", [{ z: "P", min: Math.round(clamp(wk * 0.13, 16, 75)) }]);
}
const PLANQ = { "5000": { base: ["hills", "fart"], build: ["I", "T"], peak: ["P", "R"] }, "21097.5": { base: ["hills", "T"], build: ["T", "I"], peak: ["P", "T"] }, "42195": { base: ["hills", "T"], build: ["T", "P"], peak: ["P", "T"] } };
const SLOTS = { 3: { 2: "q1", 5: "e" }, 4: { 2: "q1", 4: "e", 5: "q2" }, 5: { 2: "q1", 3: "e", 5: "q2", 6: "e" }, 6: { 1: "e", 2: "q1", 3: "e", 5: "q2", 6: "e" } };
SLOTS[4] = { 2: "q1", 3: "e", 5: "q2" };

/* o: { dist, W weeks, dow race weekday, now weekly miles, long longest recent run, days, ld long-run weekday, V, rp race speed, soft, niggle, str, pos } */
export function gen(o) {
  const R = RACES[o.dist], c = { V: o.V || NEWV, rp: o.rp || (+o.dist / raceTime(+o.dist, o.V || NEWV)) }, ep = MI / speed("E", c), weeks = [];
  let W = o.W, now = o.now, long = o.long, soft = o.soft, lad = 0;
  /* brand new runners climb a run-walk ladder first */
  if (o.zero) {
    lad = o.dist === "5000" ? W - 1 : Math.max(0, Math.min(9, W - 4));
    for (let i = 0; i < lad; i++) {
      const s = lad >= LADDER.length ? Math.round((i * (LADDER.length - 1)) / (lad - 1)) : i, [r, w, x] = LADDER[s], days = Array.from({ length: 7 }, rest);
      [0, 2, 5].forEach((off) => { days[(o.ld + off) % 7] = finish({ k: off ? "easy" : "long", t: w ? "Run-walk" : "Steady run", why: w ? "Walking is part of the plan, not a failure. Run slower than you think you should." : "No walk breaks needed. Look how far you've come.", seg: [{ z: "W", min: 5 }, w ? reps(x, "E", r * 60, "W", w * 60) : { z: "E", min: r }, { z: "W", min: 5 }] }, c); });
      weeks.push({ phase: "start", days });
    }
    now = 9; long = 3; soft = true; W -= lad;
  }
  const tp = o.zero && o.dist === "5000" ? 1 : Math.max(1, Math.min(R.taper, W - 1)), B = Math.max(0, W - tp), late = o.dow <= 2 && !(o.zero && o.dist === "5000");
  const minT = Math.max(now, 7), peak = Math.max(R.peak[o.days - 3] * (o.niggle ? 0.85 : 1), Math.min(now * 1.08, now + 5)), cap = Math.max(3, Math.min(Math.max(R.cap, Math.min(long, R.cap * 1.5, 20)), R.mins / ep)), share = { 3: 0.58, 4: 0.48, 5: 0.42, 6: 0.38 }, cyc = o.niggle ? 3 : 4, pos = o.pos || 0;
  let hi = minT, Lhi = Math.min(Math.max(long, 2), cap), best = Lhi, prevBig = false, tests = 0;
  for (let i = 0; i < B; i++) {
    const down = i > 0 && i % cyc === cyc - 1 && i < B - 1, x = pos + ((1 - pos) * i) / B, phase = x < 0.35 ? "base" : x < 0.75 ? "build" : "peak", p = clamp((x - (phase === "base" ? 0 : phase === "build" ? 0.35 : 0.75)) / (phase === "base" ? 0.35 : phase === "build" ? 0.4 : 0.25), 0, 0.99);
    if (i && !down) { hi = Math.min(peak, hi + Math.max(hi * (o.niggle ? 0.07 : 0.1), 1)); }
    const nd = Math.min(o.days, Math.max(3, Math.floor(hi / 3))), target = down ? hi * 0.78 : hi;
    let L = down ? Lhi * 0.72 : i ? Math.min(cap, Lhi + Math.max(Lhi * 0.1, 1), Math.max(Lhi, share[nd] * hi)) : Lhi;
    L = Math.max(2, Math.floor(L * 2) / 2); const skip = !down && L >= 16 && prevBig; if (skip) L *= 0.7; else if (!down) Lhi = L;
    prevBig = !down && !skip && L >= 16; best = Math.max(best, L);
    let test = false;
    if (down && o.V && !soft && !o.niggle && i >= 3 && tests < 2 && B - i > 2) { test = true; tests++; }
    weeks.push(week({ target, L: Math.max(2, Math.floor(L * 2) / 2), nd, phase, p, down, i, test, xs: skip }));
  }
  for (let k = 0; k < tp; k++) { /* taper, then race week */
    const left = tp - 1 - k; if (!left) { weeks.push(raceWeek()); break; }
    const f = left === 2 ? 0.8 : late ? 0.45 : 0.6; weeks.push(week({ target: hi * f, L: Math.max(2, half(Math.min(Lhi, best) * (left === 2 ? 0.65 : late ? 0.35 : 0.48))), nd: Math.min(o.days, Math.max(3, Math.floor(hi / 3))), phase: "taper", p: 0.2, down: true, i: 99, taper: true }));
  }
  /* keep at least three quarters of every week easy */
  function trim(days) {
    const share = () => days.reduce((a, d) => a + hardMin(d, c), 0) / days.reduce((a, d) => a + d.min, 0);
    for (let g = 0; g < 30 && share() > 0.24; g++) {
      const q = days.filter((d) => d.k === "q" && d.type !== "TT").sort((x, y) => hardMin(y, c) - hardMin(x, c))[0], l = days.find((d) => d.k === "long" && d.seg[1]?.z === "P" && d.seg[1].mi > 1), m = q?.seg[1];
      if (m && (m.x > 2 || m.min > 12)) { m.x ? m.x-- : (m.min -= 2); finish(q, c); } else if (l) { l.seg[1].mi -= 0.5; l.seg[0].mi += 0.5; finish(l, c); } else if (q) { const i = days.indexOf(q), str = q.s; days[i] = finish(easy(Math.max(1.5, half(q.mi))), c); if (str) days[i].s = str; } else break;
    }
  }
  function week(a) {
    const days = Array.from({ length: 7 }, rest), wk = a.target * ep, slot = SLOTS[a.nd], put = (off, d) => (days[(o.ld + off) % 7] = finish(d, c));
    /* the long run */
    let Ld = { k: "long", t: "Long run", why: "The most important run of the week. Slow is the point.", seg: [{ z: "E", mi: a.L }] }, big = false;
    if (!a.down && !soft && !o.niggle && o.dist !== "5000" && a.phase !== "base" && a.i % 2 === 0 && a.L >= (o.dist === "42195" ? 9 : 7)) { const f = Math.min(a.L * 0.35, (wk * 0.13) / (MI / c.rp)), m = Math.max(1, Math.floor(f * 2) / 2); big = true; Ld = { k: "long", t: "Long run, strong finish", why: "Start slow, then finish at race pace on tired legs. This is the closest thing to race day.", seg: [{ z: "E", mi: a.L - m }, { z: "P", mi: m }] }; }
    if (a.xs) Ld.why = "Shorter on purpose. Your body is still soaking up last week's long one.";
    put(0, Ld);
    /* the hard days */
    const Q = PLANQ[o.dist][a.phase === "taper" ? "peak" : a.phase], early = o.niggle && a.i < 3;
    let q1 = null, q2 = null;
    if (soft) q1 = a.phase === "base" || a.down ? "strides" : "pick"; else if (early) q1 = null;
    else if (a.test) q1 = "TT"; else if (a.down && !a.taper) q1 = "strides"; else { q1 = a.nd === 3 && a.i % 2 ? Q[1] : Q[0]; q2 = a.nd > 3 && !big && !a.taper ? Q[1] : "strides"; }
    const offs = Object.keys(slot).map(Number), nE = offs.length;
    const make = (ty) => (ty === "TT" ? { k: "q", type: "TT", t: a.target >= 20 ? "Checkpoint: 5K time trial" : "Checkpoint: 3K time trial", why: "Run it as fast as you can hold evenly, then enter your time under Paces. Your whole plan updates.", seg: [E(10), { z: "TT", mi: a.target >= 20 ? 3.107 : 1.864 }, E(8)] } : quality(ty, a.p, a.taper ? wk * 0.75 : wk, o.dist));
    const isQ = (t) => t && t !== "strides";
    let D1 = isQ(q1) ? finish(make(q1), c) : null, D2 = isQ(q2) ? finish(make(q2), c) : null, room = () => a.target - a.L - (D1?.mi || 0) - (D2?.mi || 0), eN = () => nE - (D1 ? 1 : 0) - (D2 ? 1 : 0);
    if (D2 && room() < eN() * 2) { D2 = null; q2 = "strides"; }
    if (D1 && q1 !== "TT" && (a.target < (a.taper ? 14 : 10) || room() < eN() * 1.5)) { D1 = null; q1 = "strides"; }
    const each = clamp(room() / Math.max(1, eN()), 1.5, Math.max(1.5, Math.min(a.L * 0.8, 75 / ep))), em = Math.max(1.5, Math.floor(each * 2) / 2);
    for (const off of offs) { const s = slot[off]; if (s === "q1" && D1) put(off, D1); else if (s === "q2" && D2) put(off, D2); else put(off, (s === "q1" && q1 === "strides") || (s === "q2" && q2 === "strides") || (a.nd === 3 && s === "e" && !soft && !o.niggle && !a.down) ? strides(Math.max(1.5, em - 0.5)) : easy(em)); }
    trim(days);
    if (o.str && !(a.taper && a.i === 99 && late)) { const w = [2, 5].slice(0, a.taper || a.down ? 1 : o.str); w.forEach((off, j) => (days[(o.ld + off) % 7].s = j ? "B" : "A")); }
    return { phase: a.phase, down: a.down && !a.taper, days };
  }
  function raceWeek() {
    const days = Array.from({ length: 7 }, rest), r = o.dow, m = o.zero && o.dist === "5000" ? 2 : clamp(half(hi / 9), 2, 4), put = (d, x) => { if (d >= 0) days[d] = finish(x, c); };
    const rw = (min) => ({ k: "easy", t: "Easy run-walk", why: "Short and relaxed. The work is already done.", seg: [{ z: "W", min: 3 }, reps(Math.round(min / 4), "E", 180, "W", 60), { z: "W", min: 3 }] }), nw = o.zero && o.dist === "5000";
    put(r - 5, nw ? rw(16) : soft || o.niggle ? easy(m) : { k: "q", type: "sharp", t: "Race pace tune-up", why: "A few short minutes at race pace so it feels familiar. Stop while you feel great.", seg: [E(10), reps(o.dist === "5000" ? 3 : 4, "P", 120, "J", 90), E(8)] });
    put(r - 3, nw ? rw(12) : easy(m)); if (!nw && o.days > 3) put(r - 1, { k: "easy", t: "Shakeout", why: "Just enough to calm the nerves. Lay out your gear when you get home.", seg: [E(12), reps(4, "S", 15, "W", 60)] });
    days[r] = finish({ k: "race", t: "RACE DAY", why: "Start slower than you want to. Pass people at the end.", seg: [{ z: "P", mi: +o.dist / MI }] }, c);
    return { phase: "race", days };
  }
  /* nothing long or hard in the 4 days before the race, whatever day it falls on */
  const seq = weeks.flatMap((w) => w.days), ri = seq.findIndex((d) => d.k === "race");
  for (let i = Math.max(0, ri - 4); i < ri; i++) if (seq[i].k === "q" || seq[i].k === "long" || (i === ri - 1 && seq[i].k === "easy" && seq[i].t !== "Shakeout")) weeks[(i / 7) | 0].days[i % 7] = i === ri - 1 ? rest() : finish(easy(Math.min(3, Math.max(1.5, half(seq[i].mi * 0.5)))), c);
  weeks.forEach((w) => { w.mi = w.days.reduce((a, d) => a + d.mi, 0); w.long = Math.max(0, ...w.days.filter((d) => d.k !== "race").map((d) => d.mi)); });
  const lvl = o.zero && o.dist === "5000" ? (o.W >= 9 ? "ready" : "close") : best >= R.ready || (R.time && best * ep >= R.time) ? "ready" : best >= R.close ? "close" : "no";
  return { weeks, level: lvl, best, peak: Math.max(...weeks.slice(0, -1).map((w) => w.mi), 0), ctx: c };
}
/* Fewest weeks this runner needs to be ready */
export function needed(o) { const R = RACES[o.dist]; for (let W = o.zero ? 6 : R.min; W <= 44; W++) if (gen({ ...o, W }).level === "ready") return W; return 0; }
export const minWeeks = (o) => (o.zero ? 6 : RACES[o.dist].min), maxWeeks = (o) => (o.zero ? RACES[o.dist].newMax : RACES[o.dist].max);

/* What time is fair to expect? Race formulas are too kind to marathoners on low mileage, so this adds a little back. */
export const adj = (dist, V, peak) => raceTime(+dist, V) * (1 + (dist === "42195" ? clamp(((45 - peak) / 45) * 0.1, 0, 0.06) : dist === "21097.5" ? clamp(((25 - peak) / 25) * 0.06, 0, 0.03) : 0));
export function goalCheck(dist, V, W, peak, goal) {
  const gain = ((V < 35 ? 1.3 : V < 45 ? 1 : V < 55 ? 0.6 : 0.4) * Math.min(W, 16)) / 4, now = adj(dist, V, peak), fair = adj(dist, V + gain, peak), wild = adj(dist, V + gain * 1.7, peak);
  const k = !goal ? "none" : goal >= now ? "easy" : goal >= fair ? "fair" : goal >= wild ? "stretch" : "far";
  return { now, fair, k, train: !goal ? (now + fair) / 2 : Math.max(goal, fair) };
}
/* Mile (or km) splits: a touch slow at first, even in the middle, quicker at the end */
export function splits(dist, min, unit) {
  const L = +dist / unit, out = []; for (let i = 0; i < L - 0.001; i++) { const len = Math.min(1, L - i), x = (i + len / 2) / L; out.push({ len, w: x < 0.1 ? 1.02 : x < 0.75 ? 1 : 0.985 }); }
  const k = min / out.reduce((a, s) => a + s.len * s.w, 0); let t = 0; return out.map((s, i) => ({ at: i + s.len, len: s.len, pace: s.w * k, t: (t += s.len * s.w * k) }));
}
export const HEAT = { cool: 0, warm: { "5000": 0.01, "21097.5": 0.02, "42195": 0.03 }, hot: { "5000": 0.03, "21097.5": 0.05, "42195": 0.08 } }, HILL = { flat: 0, roll: 0.01, hilly: 0.03 };
export const raceAdj = (dist, min, heat, hill) => min * (1 + (HEAT[heat]?.[dist] || 0) + (HILL[hill] || 0));
