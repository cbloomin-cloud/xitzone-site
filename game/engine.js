/* Exit Quest: rules and levels, no drawing. step() moves the world one frame (60 a second) and is fully
   predictable, so tools/quest-test.js can have a bot prove every level can be finished. */
export const T = 16, ROWS = 12, VW = 320, VH = 192;
const SOLID = new Set([..."#U=?!*xDtTiG"]), at = (S, x, y) => (y < 0 || y >= ROWS ? "." : x < 0 || x >= S.w ? "U" : S.t[y][x]);
const solid = (S, c) => SOLID.has(c);

/* ---------------------------------------------------------------- levels */
function map(w) {
  const g = Array.from({ length: ROWS }, () => Array(w).fill(".")), mv = [], o = {
    g, w, mv,
    ground(a, b, top = 10, ch = "#") { for (let x = a; x <= b; x++) for (let y = top; y < ROWS; y++) g[y][x] = y === top ? ch : "#"; return o; },
    put(x, y, s) { [...s].forEach((c, i) => c !== " " && (g[y][x + i] = c)); return o; },
    col(x, y0, y1, c = "U") { for (let y = y0; y <= y1; y++) g[y][x] = c; return o; },
    stairs(x, n, floor = 10) { for (let i = 0; i < n; i++) o.col(x + i, floor - 1 - i, floor - 1); return o; },
    // a platform w tiles wide that swings between two spots
    lift(x, y, w2, dx, dy, per, ph = 0) { mv.push({ x: x * T, y: y * T, bx: x * T, by: y * T, w: w2 * T, dx: dx * T, dy: dy * T, per, ph, vx: 0, vy: 0 }); return o; },
  };
  return o;
}
export const LEVELS = [
  { id: "1", name: "The Comfort Zone", tip: "Get off the couch. The way out is to the right.", theme: "home", make() {
    const m = map(178);
    m.ground(0, 27).ground(30, 58).ground(62, 92).ground(96, 125).ground(135, 177);
    m.put(9, 7, "?").put(14, 7, "=?=!=").put(16, 4, "?").put(19, 9, "z").put(24, 9, "z").put(21, 9, "DDD").put(28, 6, "oo");
    m.col(34, 9, 9).put(36, 9, "z").col(38, 8, 9).put(40, 9, "z z").col(44, 7, 9).put(47, 4, "----").put(47, 3, "ooo$").put(52, 7, "?=?").put(54, 9, "h");
    m.put(59, 6, "ooo").put(66, 7, "=?==").put(70, 4, "===?").put(68, 9, "z").put(75, 9, "k").put(80, 9, "z z").put(84, 9, "DDD").stairs(89, 3).col(92, 7, 9).put(93, 5, "ooo");
    m.put(98, 9, "C").put(101, 7, "!").put(104, 9, "j").put(107, 4, "------").put(107, 3, "oooo$").put(114, 6, "f").put(120, 9, "h").put(117, 7, "=?=");
    m.lift(127, 9, 3, 4, 0, 260).put(128, 6, "ooooo");
    m.put(138, 7, "*").put(143, 9, "z z z").put(147, 7, "====").put(150, 4, "$").put(152, 9, "k").put(155, 9, "z").put(153, 6, "f").stairs(161, 4).col(165, 6, 9).put(168, 6, "ooo").put(173, 9, "E");
    return m;
  } },
  { id: "2", name: "The Old Gym", tip: "Stomp a kettlebell, then kick it at the clocks.", theme: "gym", make() {
    const m = map(182);
    m.put(0, 0, "#".repeat(182)).ground(0, 20).ground(21, 30, 11).ground(31, 50).ground(57, 90).ground(113, 150).ground(154, 181);
    m.put(7, 7, "=!=").put(14, 9, "k").put(17, 7, "?").put(21, 10, "^".repeat(10)).put(23, 8, "---").put(23, 7, "ooo").put(28, 7, "--").put(28, 6, "oo");
    m.put(35, 7, "=?=?=").col(42, 1, 6).put(45, 9, "k").put(47, 9, "z z").put(38, 9, "h");
    m.lift(52, 6.5, 3, 0, 3, 240).put(57, 6, "U".repeat(24)).put(61, 5, "oo  h   o$").put(74, 3, "f").put(77, 5, "oo").put(63, 9, "^  z ^  z ^").put(77, 9, "k").put(84, 9, "C").put(87, 7, "?!?");
    m.lift(93, 8, 3, 2.5, 0, 220).lift(99, 7, 3, 2.5, 0, 220, 3.1).lift(106, 8, 3, 2.5, 0, 220).put(95, 5, "ooo").put(102, 3, "$").put(108, 5, "ooo");
    m.put(115, 7, "=?=").put(119, 9, "j").col(122, 4, 9).col(123, 4, 9).put(121, 2, "ooo").put(127, 9, "k").put(132, 9, "z z z").put(131, 7, "=!=?").put(138, 10, "tttttttttttt").put(143, 9, "h").put(147, 5, "f").put(141, 7, "ooo ooo").put(151, 6, "ooo");
    m.put(156, 9, "k").put(160, 7, "?*?").put(163, 9, "z z").put(166, 7, "---").put(169, 4, "---").put(170, 3, "$").put(177, 9, "E");
    return m;
  } },
  { id: "3", name: "Pikes Peak", tip: "Slick ground. Watch the icicles. Someone is waiting at the top.", theme: "peak", make() {
    const m = map(204);
    m.ground(0, 14).ground(15, 20, 9).ground(21, 27, 8).ground(31, 40, 8).ground(44, 60, 9, "i").ground(70, 84).ground(94, 104, 9, "i").ground(108, 118, 7, "i").ground(122, 126, 9).ground(138, 203);
    m.put(6, 7, "=!?").put(12, 9, "z").put(18, 8, "z").put(25, 7, "h").put(28, 4, "ooo").put(34, 5, "?=?").put(38, 7, "k").put(41, 5, "ooo");
    m.put(48, 4, "-----").put(48, 5, "v").put(52, 5, "v").put(49, 3, "oo$").put(50, 8, "z").put(56, 8, "h").put(57, 5, "f");
    m.lift(62, 8, 3, 0, -3, 200).lift(66, 6, 3, 0, 3, 200, 1).put(63, 3, "o").put(67, 3, "o").put(72, 9, "C").put(75, 7, "?!=").put(80, 9, "k").put(83, 5, "f");
    m.lift(86, 9, 3, 5, 0, 300).put(88, 6, "ooo").put(98, 8, "z z").put(96, 5, "-------").put(96, 6, "v").put(100, 6, "v").put(102, 4, "o$").put(105, 5, "ooo");
    m.put(112, 6, "h").put(110, 3, "f").put(116, 3, "?").put(124, 8, "j").put(127, 3, "ooo").put(127, 4, "---").lift(131, 5, 3, 0, 3, 220).lift(135, 7, 2, 0, -2, 220, 2).put(140, 9, "C").put(143, 7, "!");
    m.put(155, 7, "----").put(166, 7, "----").put(161, 4, "---").put(162, 3, "$").put(192, 6, "ooooo").put(197, 9, "E"); m.arena = [150, 176]; return m;
  } },
];
const EN = "zkhfv", SIZE = { z: [14, 14], k: [14, 14], h: [14, 12], f: [18, 12], v: [8, 16] };
export function start(n, keep = {}) {
  const m = LEVELS[n].make(), S = { n, w: m.w, t: m.g, f: 0, en: [], it: [], pr: [], mv: m.mv, coins: keep.coins || 0, score: keep.score || 0, med: new Set(keep.med || []), cp: keep.cp || null, clock: keep.clock || 0, done: 0, dead: 0, ev: [], boss: null };
  let id = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < m.w; x++) { const c = m.g[y][x]; if (EN.includes(c)) { const [w, h] = SIZE[c]; S.en.push({ id: id++, k: c, x: x * T + (T - w) / 2, y: (y + 1) * T - h - (c === "v" ? T - h : 0), w, h, vx: 0, vy: 0, d: -1, st: 0, tm: 0, by: y * T, on: 0, up: 0 }); m.g[y][x] = "."; } else if (c === "$" && S.med.has(x)) m.g[y][x] = "."; }
  if (m.arena) S.boss = { on: 0, hp: 3, x: (m.arena[1] - 5) * T, y: 40, w: 30, h: 22, tm: 0, inv: 0, st: "wait", a: m.arena[0] * T, b: m.arena[1] * T, gone: 0, tx: 0 };
  const [sx, sy] = S.cp || [2, 9];
  S.p = { x: sx * T + 3, y: (sy + 1) * T - 15, w: 10, h: 15, vx: 0, vy: 0, on: 1, face: 1, coy: 0, buf: 0, jh: 0, run: 0, big: 0, inv: 0, star: 0, ride: -1, walk: 0 };
  return S;
}
export function copy(S) { return { ...S, p: { ...S.p }, en: S.en.map((e) => ({ ...e })), it: S.it.map((e) => ({ ...e })), pr: S.pr.map((e) => ({ ...e })), mv: S.mv.map((e) => ({ ...e })), med: new Set(S.med), ev: [], boss: S.boss && { ...S.boss } }; }

/* ---------------------------------------------------------------- physics */
const hit = (a, b, s = 0) => a.x + s < b.x + b.w && a.x + a.w - s > b.x && a.y + s < b.y + b.h && a.y + a.h > b.y + s;
const set = (S, x, y, c) => { S.t = S.t.slice(); S.t[y] = S.t[y].slice(); S.t[y][x] = c; };
function slide(S, o, dx) { // sideways, true if a wall stopped it
  o.x += dx; const y0 = Math.floor(o.y / T), y1 = Math.floor((o.y + o.h - 0.01) / T), x = Math.floor((dx > 0 ? o.x + o.w - 0.01 : o.x) / T);
  for (let y = y0; y <= y1; y++) if (solid(S, at(S, x, y))) { o.x = dx > 0 ? x * T - o.w : (x + 1) * T; return true; } return false;
}
function drop(S, o, dy, head) { // up or down. Returns the tile stood on, if any
  const was = o.y + o.h; o.y += dy; const x0 = Math.floor(o.x / T), x1 = Math.floor((o.x + o.w - 0.01) / T);
  if (dy >= 0) { const y = Math.floor((o.y + o.h - 0.01) / T); for (let x = x0; x <= x1; x++) { const c = at(S, x, y); if (solid(S, c) || c === "j" || (c === "-" && was <= y * T + 0.02)) { const mid = at(S, Math.floor((o.x + o.w / 2) / T), y); o.y = y * T - o.h; o.vy = 0; o.on = 1; return mid !== "." && (solid(S, mid) || mid === "j") ? mid : c; } } }
  else { const y = Math.floor(o.y / T); let best = -1, bo = 0; for (let x = x0; x <= x1; x++) if (solid(S, at(S, x, y))) { const ov = Math.min(o.x + o.w, (x + 1) * T) - Math.max(o.x, x * T); if (ov > bo) { bo = ov; best = x; } } if (best >= 0) { o.y = (y + 1) * T; o.vy = 0; head?.(best, y); } }
  return "";
}
const say = (S, k, x, y, v) => S.ev.push({ k, x, y, v });
const pts = (S, n, x, y) => { S.score += n; say(S, "pts", x, y, n); };
function coin(S, x, y) { S.coins++; S.score += 50; say(S, "coin", x, y); }
function hurt(S) { const p = S.p; if (p.inv || p.star || S.dead) return; if (p.big) { p.big = 0; p.y += 9; p.h = 15; p.inv = 110; say(S, "hurt", p.x, p.y); } else die(S); }
function die(S) { if (!S.dead) { S.dead = 1; say(S, "die", S.p.x, S.p.y); } }
function kill(S, e, n = 100) { e.gone = 1; pts(S, n, e.x, e.y); say(S, "pop", e.x + e.w / 2, e.y + e.h / 2, e.k); }
function bump(S, x, y) {
  const c = at(S, x, y), p = S.p; say(S, "bump", x, y);
  for (const e of S.en) if (!e.gone && e.k !== "f" && e.k !== "v" && Math.abs(e.y + e.h - y * T) < 3 && e.x + e.w > x * T && e.x < (x + 1) * T) kill(S, e);
  if (c === "?") { set(S, x, y, "x"); coin(S, x * T + 8, y * T - 8); }
  else if (c === "!" || c === "*") { set(S, x, y, "x"); S.it.push({ k: c, x: x * T + 2, y: y * T - 13, w: 12, h: 13, vx: 0.8, vy: 0, on: 0, tm: 0 }); say(S, "item", x * T, y * T); }
  else if (c === "=" && p.big) { set(S, x, y, "."); S.score += 10; say(S, "brick", x * T + 8, y * T + 8); }
}
function grow(S) { const p = S.p; if (p.big) return; p.big = 1; p.y -= 9; p.h = 24; const y = Math.floor(p.y / T); for (let x = Math.floor(p.x / T); x <= Math.floor((p.x + p.w - 0.01) / T); x++) if (solid(S, at(S, x, y))) { p.big = 0; p.y += 9; p.h = 15; return false; } return true; }

export function step(S, i) {
  if (S.dead || S.done) return S;
  const p = S.p; S.f++; S.clock++;
  for (const m of S.mv) { const a = (S.f / m.per) * Math.PI * 2 + m.ph, x = m.bx + (m.dx * (1 - Math.cos(a))) / 2, y = m.by + (m.dy * (1 - Math.cos(a))) / 2; m.vx = x - m.x; m.vy = y - m.y; m.x = x; m.y = y; }
  if (p.ride >= 0) { const m = S.mv[p.ride]; slide(S, p, m.vx); p.y = m.y - p.h; }
  const under = p.on && p.ride < 0 ? at(S, Math.floor((p.x + p.w / 2) / T), Math.floor((p.y + p.h + 2) / T)) : "", ice = under === "i", d = (i.r ? 1 : 0) - (i.l ? 1 : 0);
  p.run = d && Math.sign(p.vx) === d && Math.abs(p.vx) > 1.5 ? Math.min(60, p.run + (p.on ? 1 : 0)) : 0;
  const top = p.run > 28 ? 2.4 : 1.7, acc = p.on ? (ice ? 0.06 : 0.13) : 0.1, slow = p.on ? (ice ? 0.025 : 0.17) : 0.05;
  if (d) { p.face = d; if (Math.sign(p.vx) !== d && p.vx) p.vx += d * slow; if (Math.abs(p.vx) < top || Math.sign(p.vx) !== d) p.vx = Math.max(-top, Math.min(top, p.vx + d * acc)); else p.vx -= d * 0.03; } else p.vx = Math.abs(p.vx) <= slow ? 0 : p.vx - Math.sign(p.vx) * slow;
  if (i.j && !p.jh) p.buf = 7; else if (p.buf) p.buf--; p.jh = !!i.j;
  p.coy = p.on ? 6 : Math.max(0, p.coy - 1);
  if (p.buf && p.coy) { p.vy = Math.abs(p.vx) > 2.1 ? -5.4 : -5.1; p.on = 0; p.coy = p.buf = 0; p.ride = -1; say(S, "jump", p.x, p.y); }
  if (slide(S, p, p.vx)) p.vx = 0;
  if (under === "t") slide(S, p, -0.8); else if (under === "T") slide(S, p, 0.8);
  p.vy = Math.min(5, p.vy + (p.vy < 0 && i.j ? 0.2 : 0.42));
  const feet = p.y + p.h, fell = p.vy; p.on = 0; p.ride = -1; const c = drop(S, p, p.vy, (x, y) => bump(S, x, y));
  if (c === "j") { p.vy = i.j ? -6.7 : -5.6; p.on = 0; p.coy = 0; say(S, "spring", p.x, p.y + p.h); }
  if (!p.on && fell >= 0) S.mv.forEach((m, k) => { if (p.x + p.w > m.x && p.x < m.x + m.w && feet <= m.y - m.vy + 1 && p.y + p.h >= m.y) { p.y = m.y - p.h; p.vy = 0; p.on = 1; p.ride = k; } });
  if (p.on && fell > 3) say(S, "land", p.x + 5, p.y + p.h); p.walk += Math.abs(p.vx);
  if (p.inv) p.inv--; if (p.star) p.star--;
  for (let y = Math.floor(p.y / T); y <= Math.floor((p.y + p.h - 0.01) / T); y++) for (let x = Math.floor(p.x / T); x <= Math.floor((p.x + p.w - 0.01) / T); x++) {
    const t = at(S, x, y);
    if (t === "o") { set(S, x, y, "."); coin(S, x * T + 8, y * T + 8); }
    else if (t === "$") { set(S, x, y, "."); S.med.add(x); pts(S, 1000, x * T, y * T); say(S, "medal", x * T + 8, y * T + 8); }
    else if (t === "^" && p.y + p.h > y * T + 9 && p.x + p.w > x * T + 3 && p.x < x * T + 13) { hurt(S); if (!S.dead && p.inv > 105) p.vy = -4; }
    else if (t === "C" && (!S.cp || S.cp[0] < x)) { S.cp = [x, y]; say(S, "check", x * T + 8, y * T); }
    else if (t === "E") { S.done = 1; say(S, "exit", x * T, y * T); }
  }
  if (p.y > ROWS * T + 24) die(S);
  for (const e of S.en) if (!e.gone) foe(S, e); if (S.en.some((e) => e.gone)) S.en = S.en.filter((e) => !e.gone);
  for (const o of S.it) { o.tm++; o.vy = Math.min(4, o.vy + 0.25); o.on = 0; if (slide(S, o, o.vx)) o.vx *= -1; drop(S, o, o.vy); if (o.k === "*" && o.on) o.vy = -3.4; if (o.y > 220 || o.tm > 1500) o.gone = 1; if (o.tm > 12 && hit(p, o)) { if (o.k === "*") { p.star = 540; o.gone = 1; } else if (grow(S) !== false) o.gone = 1; if (o.gone) { pts(S, 500, o.x, o.y); say(S, "power", o.x, o.y, o.k); } } }
  S.it = S.it.filter((o) => !o.gone); if (S.boss) boss(S);
  return S;
}
function foe(S, e) {
  const p = S.p, far = Math.abs(e.x - p.x); if (!e.up) { if (far > 230) return; e.up = 1; } e.tm++;
  if (e.k === "f") { e.x += e.d * 0.55; e.y = e.by + Math.sin(e.tm / 28) * 18; if (e.tm % 200 === 0) e.d *= -1; }
  else if (e.k === "v") { if (!e.st && far < 26 && p.y > e.y) { e.st = 1; e.tm = 0; say(S, "crack", e.x, e.y); } if (e.st && e.tm > 22) { e.vy = Math.min(4.5, e.vy + 0.25); e.y += e.vy; if (solid(S, at(S, Math.floor((e.x + 4) / T), Math.floor((e.y + e.h) / T))) || e.y > 200) { e.gone = 1; say(S, "ice", e.x + 4, e.y + e.h); return; } } if (hit(p, e, 1)) hurt(S); return; }
  else {
    const sp = e.k === "z" ? 0.55 : e.k === "h" ? (e.on ? 0 : 0.9) : e.st === 2 ? 3.1 : e.st ? 0 : 0.4;
    if (slide(S, e, sp * e.d)) { e.d *= -1; if (e.st === 2 && far < 200) say(S, "clank", e.x, e.y); }
    e.vy = Math.min(5, e.vy + 0.32); const was = e.on; e.on = 0; drop(S, e, e.vy);
    if (e.on && e.k !== "h" && e.st !== 2) { const x = Math.floor((e.d > 0 ? e.x + e.w : e.x) / T), t = at(S, x, Math.floor((e.y + e.h + 2) / T)); if (!solid(S, t) && t !== "-") e.d *= -1; }
    if (e.k === "h" && e.on) { if (!was) { e.d = p.x < e.x ? -1 : 1; e.st = 0; } if (++e.st > 48) { e.vy = -4.4; e.on = 0; const x = Math.floor((e.x + e.w / 2) / T) + e.d * 3; if (![7, 8, 9, 10].some((y) => solid(S, at(S, x, y)))) e.d *= -1; } }
    if (e.k === "k" && e.st === 1 && e.tm > 420) { e.st = 0; } if (e.y > 230) { e.gone = 1; return; }
    if (e.st === 2 && e.k === "k") for (const o of S.en) if (o !== e && !o.gone && o.k !== "v" && hit(e, o)) kill(S, o, 200);
  }
  if (!hit(p, e, 1)) { if (e.safe) e.safe--; return; }
  if (p.star) return kill(S, e, 200);
  if (p.vy > 0.4 && p.y + p.h - e.y < 10) {
    p.vy = p.jh ? -4.7 : -3.4; p.y = e.y - p.h; say(S, "stomp", e.x + e.w / 2, e.y);
    if (e.k === "k") { if (e.st === 1) { e.st = 2; e.d = p.x + 5 < e.x + 7 ? 1 : -1; } else e.st = 1; e.tm = 0; e.safe = 14; pts(S, 100, e.x, e.y); } else kill(S, e); return;
  }
  if (e.k === "k" && e.st === 1) { e.st = 2; e.d = p.x + p.w / 2 < e.x + e.w / 2 ? 1 : -1; e.tm = 0; e.safe = 14; say(S, "kick", e.x, e.y); return; }
  if (!e.safe) hurt(S);
}
function boss(S) {
  const b = S.boss, p = S.p, hard = 3 - b.hp; if (b.gone) return; const gate = (c) => { for (const x of [b.a / T, b.b / T]) for (let y = 0; y < 10; y++) set(S, x, y, c); };
  if (!b.on) { if (p.x > b.a + 24) { b.on = 1; b.st = "float"; b.tm = 0; gate("G"); say(S, "boss", b.x, b.y); } return; }
  b.tm++; if (b.inv) b.inv--;
  if (b.st === "float") { const mid = (b.a + b.b) / 2 + 8, a = b.tm / (70 - hard * 9); b.x += Math.max(-2.4, Math.min(2.4, mid + Math.sin(a) * 150 - 15 - b.x)); b.y += (34 + Math.sin(b.tm / 17) * 8 - b.y) * 0.08;
    if (b.tm % (120 - hard * 18) === 60) { const dx = p.x - b.x, dy = p.y - b.y, L = Math.hypot(dx, dy) || 1, v = 1.35 + hard * 0.2; S.pr.push({ x: b.x + 10, y: b.y + 16, w: 9, h: 9, vx: (dx / L) * v, vy: (dy / L) * v, tm: 0, n: (S.f + hard) % 5 }); say(S, "word", b.x, b.y); }
    if (b.tm > 330 - hard * 40) { b.st = "aim"; b.tm = 0; } }
  else if (b.st === "aim") { b.x += Math.max(-2.2, Math.min(2.2, p.x - 10 - b.x)); b.x = Math.max(b.a + 20, Math.min(b.b - 36, b.x)); b.y += (30 - b.y) * 0.1; if (b.tm > 55) { b.st = "slam"; b.tm = 0; say(S, "aim", b.x, b.y); } }
  else if (b.st === "slam") { b.y += Math.min(4.4, b.tm * 0.3); if (b.y >= 160 - b.h) { b.y = 160 - b.h; b.st = "dizzy"; b.tm = 0; say(S, "slam", b.x + 15, 160); } }
  else if (b.tm > 100 - hard * 15) { b.st = "float"; b.tm = 0; }
  if (b.st === "dizzy" || !b.inv) if (hit(p, b, 3)) {
    if (!b.inv && ((p.vy > 0.4 && p.y + p.h - b.y < 13) || p.star)) { b.hp--; b.inv = 110; p.vy = -4.8; p.star = 0; pts(S, 1000, b.x, b.y); say(S, "crit", b.x + 15, b.y + 10, b.hp); b.st = "float"; b.tm = 0; S.pr = []; if (!b.hp) { b.gone = 1; gate("."); S.pr = []; say(S, "win", b.x + 15, b.y + 10); } }
    else if (!b.inv) hurt(S);
  }
  for (const o of S.pr) { o.x += o.vx; o.y += o.vy; if (++o.tm > 300 || o.y > 156) o.gone = 1; else if (hit(p, o, 1)) { hurt(S); o.gone = 1; } } if (S.pr.length) S.pr = S.pr.filter((o) => !o.gone);
}
