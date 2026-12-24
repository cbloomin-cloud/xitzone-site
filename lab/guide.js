/* The shared brain behind Clip and XZ-1. It works out what someone wants and opens the right thing.
   It reads the Xitzone Score from this device only. Nothing here is sent anywhere. */
let H;
const lab = () => { try { return JSON.parse(localStorage.getItem("xz_lab") || "{}") || {}; } catch (e) { return {}; } };
const MOVE = { // area: [name, how many a week, logged as, button, action]
  strength: ["strength", 2, "strength", "Build a workout", () => H.go("build")], cardio: ["cardio", 2, "cardio", "Start guided cardio", () => H.go("engine", "go")],
  move: ["movement", 4, "mobility", "Loosen something up", () => H.go("fix")], sleep: ["sleep", 4, "sleep", "Start a wind-down", () => H.go("reset", "sleep")],
  stress: ["stress", 5, "calm", "Take a breathing break", () => H.go("reset", "breathe")], food: ["food", 3, "food", "Set my macros", () => H.openWin("macro")] };
const win = (label, id) => [label, () => H.openWin(id)], prog = (label, id) => [label, () => H.openProgram(id)], go = (label, id, o) => [label, () => H.go(id, o)];
const SCORE = win("Get my Xitzone Score", "score"), COACH = win("See coaching", "coach"), PROGS = win("See all programs", "programs"), LAB = win("Open the Health Lab", "lab");

/* What should this person do next? Uses their score and this week's log. */
export function next() {
  const d = lab(), s = d.score;
  if (!s) return { text: "Start with the Xitzone Score. It takes about 4 minutes, finds your weak spot and gives you a plan for the week.", chips: [SCORE, PROGS, win("Just show me the tools", "lab")] };
  if (Date.now() - s.at > 28 * 864e5) return { text: `It's been 4 weeks since your Xitzone Score of ${s.total}. Take it again and see how far you've come.`, chips: [win("Retake my score", "score"), LAB] };
  const m = new Date(); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  const left = s.plan.map((k) => [MOVE[k], (d.log || []).filter((x) => x.t === MOVE[k][2] && x.at >= +m).length]).filter(([a, n]) => n < a[1]);
  if (!left.length) return { text: "You finished your whole plan this week. That's how it's done. Want more structure?", chips: [PROGS, COACH, LAB] };
  const evening = new Date().getHours() >= 20 || new Date().getHours() < 4, x = (evening && left.find(([a]) => a[0] === "sleep")) || left.find(([a]) => !evening || !["strength", "cardio"].includes(a[0])) || left[0];
  return { text: `Next up for you: ${x[0][0]}. You've done ${x[1]} of ${x[0][1]} this week.`, chips: [[x[0][3], x[0][4]], win("See my week", "lab")] };
}

/* Reads things like "20 minute dumbbell workout, bad knees" */
function workout(t) {
  const o = {}, m = t.match(/(\d{2})\s*-?\s*min/), n = m ? +m[1] : /half (an )?hour/.test(t) ? 30 : /\b(an|one|1) hour/.test(t) ? 60 : /quick|short|busy|no time/.test(t) ? 15 : 0;
  if (n) o.time = [15, 20, 30, 45, 60].reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  if (/no (equipment|gear|weights)|body ?weight|hotel|travel/.test(t)) o.gear = "b"; else if (/dumbbells?/.test(t)) o.gear = "d"; else if (/kettlebells?/.test(t)) o.gear = "k"; else if (/\b(full |at the )?gym\b|barbell/.test(t)) o.gear = "g";
  if (/upper|arms?\b|chest|push|pull/.test(t)) o.focus = "upper"; else if (/lower|legs?\b|glutes?|butt/.test(t)) o.focus = "lower";
  if (/muscle|bigger|size/.test(t)) o.goal = "muscle"; else if (/hiit|sweat|fat|burn|cardio|tabata|emom/.test(t)) o.goal = "burn"; else if (/power|explosive|athletic/.test(t)) o.goal = "athlete"; else if (/strong|strength/.test(t)) o.goal = "strength";
  if (/beginner|new to|just start/.test(t)) o.level = 1; else if (/advanced|experienced/.test(t)) o.level = 3;
  const sore = /bad|sore|hurt|achy|easy on|protect|avoid|without/.test(t) ? (/knees?/.test(t) ? "k" : "") + (/back/.test(t) ? "l" : "") + (/shoulders?/.test(t) ? "s" : "") : ""; if (sore) o.avoid = sore;
  return o;
}
const SPOT = [["neck", /\bneck/], ["shoulders", /shoulder|rotator/], ["upperback", /upper back|mid back|between my shoulder/], ["lowback", /back\b/], ["hips", /\bhips?\b|hip flexor|glute/], ["hamstrings", /hamstring|back of my leg/], ["knees", /\bknees?\b/], ["ankles", /ankle|calf|calves|feet|foot/], ["wrists", /wrist|elbow|forearm/]];

/* Ordered: the first match wins. Each returns {text, chips, open}. open runs right away. */
const T = [
  [/chest pain|can'?t breathe|heart attack|having a stroke|passed out|fainted/, () => ({ text: "Stop exercising. If you have chest pain, trouble breathing or you passed out, call 911 now. Please don't wait on a website.", chips: [] })],
  [/suicid|kill myself|end my life|hurt myself|self harm|want to die/, () => ({ text: "I'm really glad you said something. Please call or text 988 right now. It's free, private and open all day and night. If you're in danger, call 911.", chips: [] })],
  [/(starv(e|ing) myself|\bpurg|myself (throw|puke)|eating disorder|anorexi|bulimi)/, () => ({ text: "That's more than a website should handle, and you deserve real support. Please talk to a doctor or someone you trust. If you're in crisis, call or text 988.", chips: [] })],
  [/^(what|where) (should|do) (i|we) (do|start)|where (to|do i|should i) (start|begin)|what('?s| is) next|what now|get started|new here|recommend|help me (choose|decide|pick)\b(?!.*(gear|equipment|treadmill|bike))|not sure|overwhelmed by/, () => next()],
  [/my (score|results|week|plan|progress)\b|how am i doing/, () => (lab().score ? { ...next(), open: () => H.openWin("lab") } : next())],
  [/log ?in|password|client portal|my (coach|account)|truecoach|sign in/, () => ({ text: "Clients log in at the client portal. Trouble getting in? Message Cayd and he'll sort it out.", chips: [["Go to client login", () => (location.href = "portal/")], win("Message Cayd", "contact")] })],
  [/(buy|shop|purchase|choose|pick|need|want|looking (for|at)|best|which|set ?up|build|price|cost|cheap|deal).*(equipment|treadmill|elliptical|rower|rowing machine|squat rack|power rack|\brack\b|dumbbells?|kettlebells?|bench\b|home gym|garage gym|massage chair|functional trainer|cable machine|flooring|gear\b|peloton|exercise bike|spin bike)|^(equipment|treadmills?|ellipticals?|home gym|garage gym|gym gear|gear|massage chairs?|squat rack|exercise bike)$/, (t) => (/workout/.test(t) ? null : { text: "Cayd helps people set up their space for a living. Answer a few quick questions and he'll send you ideas that fit your room and budget.", open: () => H.gear((/treadmill/.test(t) && "treadmill") || (/bike|peloton/.test(t) && "bike") || (/ellip/.test(t) && "elliptical") || (/row/.test(t) && "rower") || (/rack/.test(t) && "allinone") || (/massage/.test(t) && "recovery") || (/dumbbell/.test(t) && "dumbbells") || (/kettle/.test(t) && "kettlebell") || (/floor/.test(t) && "floor") || (/cable|functional/.test(t) && "trainer") || "") })],
  [/refund|money back|cancel/, (t) => ({ text: /warp/.test(t) ? "WARP: full refund any time before week 1 is delivered. No refunds after that." : `Coaching is month to month, so you can cancel anytime. WARP has a full refund until week 1 is delivered. For anything else, message Cayd.`, chips: [win("Message Cayd", "contact")] })],
  [/warp|neuro|brain|vestibular|under pressure|reaction (training|speed)/, () => ({ text: `WARP is 6 weeks of private brain and body training, with a check-in every 2 weeks. It's one payment of ${H.warp}. It's built for people who have to perform under pressure.`, open: () => H.openWin("warp"), chips: [go("Test my reactions free", "reset", "react"), win("Message Cayd", "contact")] })],
  [/how much.*(program|plan)|program.*(price|cost)|19\.95|free week|free program|week (1|one)/, () => ({ text: "Every 12-week program lets you try week 1 free. If you like it, the full 12 weeks is $19.95, one time.", open: () => H.openWin("programs"), chips: [["Help me pick one", () => H.pickProgram()], SCORE] })],
  [/coaching|coach me|personal train|online train|train with|1.on.1|one on one|accountab|work with cayd|sign me up|hire/, () => ({ text: `Online coaching is ${H.coach} a month: your own program, form checks and a monthly team call. Cancel anytime. Not sure you need it? Try a free week first.`, open: () => H.openWin("coach"), chips: [PROGS, SCORE] })],
  [/(price|pricing|cost|how much)( is| does| are)?( it| this| everything| you)?( charge)?\??$/, () => ({ text: `The tools are free. Programs are $19.95 with week 1 free. Coaching is ${H.coach} a month. WARP is ${H.warp} for 6 weeks.`, chips: [LAB, PROGS, COACH, win("See WARP", "warp")] })],
  [/pregnan|postpartum|surgery|heart condition|blood pressure|diabet|medication|injur(y|ed)|torn|broke my|numb/, () => ({ text: "Check with your doctor or physical therapist first. They know your history and I don't. Once you're cleared, Cayd can work with you.", chips: [win("Message Cayd", "contact"), go("Try slow breathing", "reset", "breathe")] })],
  [/protein|macros?|calorie|carbs?\b|tdee|what (should|do) i eat|diet|nutrition|meal/, (t) => ({ text: /protein/.test(t) ? "Most people who train do well on about 0.7 to 1 gram of protein per pound of goal weight a day. The macro calculator gives you your number." : "The macro calculator works out your calories, protein, carbs and fat, then helps you build a plate.", open: () => H.openWin("macro"), chips: [] })],
  [/creatine|supplement|pre.?workout|vitamin/, () => ({ text: "Food, sleep and training come first. Creatine is the best studied supplement for strength, and 3 to 5 grams a day is the usual amount. Ask your doctor if you take medicine or have kidney trouble.", chips: [win("Set my macros", "macro")] })],
  [/1 ?rm|one.rep|1.rep|rep max|\bmax\b(?!.*heart)|plate (math|load)|percentages?/, () => ({ text: "Enter one hard set and you'll get your max, your training weights and what plates to load, in pounds or kilos.", open: () => H.openWin("max"), chips: [] })],
  [/heart rate|heart zone|zone (2|two)|\bbpm\b/, () => ({ text: "Here are your heart zones. Most of your cardio should be easy enough to talk.", open: () => H.go("engine", "zones"), chips: [go("Start a 30-minute easy session", "engine", "go")] })],
  [/\b(5k|half|marathon|13\.1|26\.2)\b.*(plan|train|program|ready|first|prepare|sign|schedule)|(plan|train|program|ready|first|prepare|sign|schedule|run|want).*\b(5k|half marathon|marathon|13\.1|26\.2|race)\b|couch to 5k|race (plan|lab|day)/, (t) => { const d = /half|13\.1/.test(t) ? "21097.5" : /marathon|26\.2/.test(t) ? "42195" : /5k/.test(t) ? "5000" : "", n = { "21097.5": "half marathon", 42195: "marathon", 5000: "5K" }[d], q = lab().race; return { text: q && (!d || q.in.dist === d) ? "Opening your race plan. If training hasn't gone perfectly, tap Life happened and it'll adjust." : `Let's build your ${n || "race"} plan. Answer a few questions and you'll have every run from now to race day. It's free.`, open: () => H.go("race", { dist: d, fresh: /first|couch|beginner|never|new to/.test(t) }), chips: [go("Just show me paces", "engine", "race")] }; }],
  [/\bpaces?\b|(5k|10k|marathon|race).*(time|predict|pace)|predict/, () => ({ text: "Put in one recent race and you'll get training paces and predictions from the mile to the marathon.", open: () => H.go("engine", "race"), chips: [prog("See Run Strong", "run-strong")] })],
  [/vo2|how fit|fitness test|cooper/, () => ({ text: "Pick a simple test and I'll estimate your VO2 max. The 1-mile walk is great if you're new.", open: () => H.go("engine", "test"), chips: [] })],
  [/(can'?t|trouble|hard to|help( me)?|better|how much|fall(ing)? a?) ?(to )?sleep|insomnia|bedtime|wind.?down|\bsleep\b|tired|no energy|exhausted/, () => ({ text: "Aim for 7 hours or more, with the same bedtime each night. Set your wake-up time and I'll work backward, then try the 5-minute wind-down.", open: () => H.go("reset", "sleep"), chips: [] })],
  [/reaction|reflex/, () => ({ text: "Five tries, tap when it turns green. Let's see how quick you are.", open: () => H.go("reset", "react"), chips: [win("What's WARP?", "warp")] })],
  [/pomodoro|\bfocus|concentrat|distract/, () => ({ text: "Pick 15, 25 or 50 minutes and do one thing. I'll keep time.", open: () => H.go("reset", "focus"), chips: [] })],
  [/stress|anxious|anxiety|panic|breath|calm|relax|overwhelm/, () => ({ text: "Let's slow it down. Sit somewhere comfy and follow the circle for a few minutes.", open: () => H.go("reset", "breathe"), chips: [] })],
  [/(stiff|tight|sore|achy|loosen|stretch|mobility|\bhurts?|\bpain(ful)?\b|foam roll)(?!.*\bworkout)/, (t) => { const s = SPOT.find(([, r]) => r.test(t)); return { text: s ? "Let's loosen that up. Quick safety check first, then a guided routine." : "Tap the spot that feels stiff and you'll get a guided routine.", open: () => H.go("fix", s?.[0]), chips: [] }; }],
  [/(build|make|give|need|want|do|get|today'?s|random|quick|short|\d\d.?min\w*|dumbbell|kettlebell|body ?weight|upper|lower|leg|full body|hotel|tabata|emom|hiit).*workout|workout (builder|today|for today|now)|^workouts?$|what should i train/, (t) => { const o = workout(t); return { text: Object.keys(o).length ? "Built it. Swap anything you don't like, then press Start and it walks you through." : "Pick your time and gear, and you'll get a full workout with timers.", open: () => H.go("build", o), chips: [] }; }],
  [/lose (weight|fat|\d+)|weight loss|fat loss|slim|\blean|belly|get in shape/, () => ({ text: "Lift a few days a week, walk more, and eat enough protein in a small calorie deficit. Lean Down is the program for it, and week 1 is free.", chips: [prog("See Lean Down", "lean-down"), win("Set my calories", "macro"), COACH] })],
  [/(build|gain|put on|more|add) (some |more |lean )?(muscle|mass|size|weight)|bulk|bigger|hypertrophy|toned?\b/, () => ({ text: "Train each muscle about twice a week, push close to your limit, and eat enough. Size Up does that for 12 weeks.", chips: [prog("See Size Up", "size-up"), win("Set my macros", "macro")] })],
  [/stronger|strength program|powerlift|bench more|squat more|deadlift/, () => ({ text: "Get good at a few big lifts and add weight slowly. Foundation Strength is built for that.", chips: [prog("See Foundation Strength", "foundation-strength"), win("Find my max", "max")] })],
  [/beginner|never (worked|lifted|trained)|out of shape|(over|after) (40|50|60)|older|senior|coming back/, () => ({ text: "You're in the right place. Strong for Life starts easy and builds up, whether you're new or coming back.", chips: [prog("See Strong for Life", "strong-for-life"), SCORE] })],
  [/hyrox|hybrid|crossfit/, () => ({ text: "Hybrid Engine mixes lifting and conditioning so you don't have to choose.", chips: [prog("See Hybrid Engine", "hybrid-engine"), go("Try a cardio session", "engine", "go")] })],
  [/police|fire ?fight|military|army|marine|tactical|academy|first responder|sheriff/, () => ({ text: "Duty Ready gets you strong and conditioned for the job. If staying sharp under pressure is the goal, look at WARP.", chips: [prog("See Duty Ready", "duty-ready"), win("See WARP", "warp")] })],
  [/no (equipment|gear|gym)|at home|home workouts?|hotel|travel|body ?weight/, () => ({ text: "No gym needed. Home Base uses body weight and a pair of dumbbells. Or I can build you one workout right now.", chips: [prog("See Home Base", "home-base"), go("Build a no-gear workout", "build", { gear: "b" })] })],
  [/run(ning|ner)?\b|5k|10k|marathon|jog|endurance/, () => ({ text: "Run Strong pairs running with the lifting that keeps you healthy. New to running? Start with a guided walk and jog.", chips: [go("Build my race plan", "race"), prog("See Run Strong", "run-strong"), go("Guided walk and jog", "engine", "go")] })],
  [/cardio|conditioning|intervals?/, () => ({ text: "Press start and it tells you when to push and when to ease off.", open: () => H.go("engine", "go"), chips: [] })],
  [/how (often|many days|many times).*(train|work ?out|lift|exercise)/, () => ({ text: "Two or three strength days plus about 150 minutes of easy cardio a week works for most people. Start with what you can keep up.", chips: [SCORE, PROGS] })],
  [/xitzone score|\bscore\b|health check|assess/, () => ({ text: "About 4 minutes. You'll get a number, your weak spot and a plan for the week.", open: () => H.openWin("score"), chips: [] })],
  [/health lab|\btools?\b|\bapps?\b|calculators?/, () => ({ text: "Everything free is in the Health Lab: your score, workouts, cardio, mobility, breathing, macros and your max.", open: () => H.openWin("lab"), chips: [] })],
  [/\brefer|tell a friend|bring a friend/, () => ({ text: "Training is better with company. Coaching clients can ask Cayd for a referral link.", chips: [win("Race a friend in XZ Kart", "kart"), win("Message Cayd", "contact")] })],
  [/what (can|do) you do|^help\b|^menu$|how does this (site )?work|show me around|tour/, () => ({ text: "Tell me what you want in plain words, like \"20 minute dumbbell workout\" or \"my hips are tight.\" Or pick one:", chips: [["What should I do first?", () => H.reply(next())], win("Free tools", "lab"), ["Find a program", () => H.pickProgram()], COACH, ["Gym gear", () => H.gear()]] })],
];
/* Fix small typos in longer words before matching. */
const VOCAB = "program programs workout workouts dumbbell dumbbells kettlebell protein calories macros mobility shoulder shoulders hamstring stretch breathing treadmill equipment elliptical coaching marathon muscle stronger strength nutrition reaction anxiety stressed running beginner weight minute minutes creatine refund cancel password bodyweight hybrid cardio sleep".split(" ");
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a[i] === b[j + 1] && a[i + 1] === b[j]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1; };
export const clean = (s) => s.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9'.$% -]/g, " ").replace(/\s+/g, " ").trim().split(" ").map((w) => (w.length < 6 || VOCAB.includes(w) ? w : VOCAB.find((v) => v.length > 4 && v[0] === w[0] && near(w, v)) || w)).join(" ");
export function answer(raw) { const t = clean(raw); for (const [r, f] of T) if (r.test(t)) { const a = f(t); if (a) return a; } return null; }

/* Clip: one useful tip per window, with a button that does something. */
export const TIPS = {
  programs: () => { const s = lab().score; return { text: s ? `Your score says ${MOVE[s.plan[0]][0]} is your weak spot. Want help picking a program that fits?` : "Eleven programs is a lot. Tell me where you train and I'll narrow it down.", chips: [["Help me pick", () => H.pickProgram()]] }; },
  about: () => ({ text: "Want to train with the guy in the photos? He takes online clients.", chips: [COACH] }),
  contact: () => ({ text: "Tell Cayd what you're training for, how many days you have and any injuries. You'll get a better answer.", chips: [] }),
  journal: () => ({ text: "Done reading? Put it to work. I can build you a workout in one click.", chips: [go("Build one", "build")] }),
  watch: () => ({ text: "Planning a space of your own? Cayd can help you pick the gear.", chips: [["Plan my gym", () => H.gear()]] }),
  kart: () => ({ text: "Quick hands help here. Want to test your reaction time first?", chips: [go("Test me", "reset", "react")] }),
  fun: () => ({ text: "Rest days count. A 5-minute stretch between races counts too.", chips: [go("Loosen up", "fix")] }),
  trash: () => ({ text: "It's mostly excuses in there. Empty it, then pick one small thing to do today.", chips: [["What should I do?", () => H.reply(next())]] }),
};
/* Clip: a next step after someone closes a tool. */
export const AFTER = {
  score: () => (lab().score ? next() : { text: "No rush. The score saves nothing until you finish. Want something quicker?", chips: [go("Build a workout", "build")] }),
  macro: () => ({ text: "Food's handled. Want a workout to go with it?", chips: [go("Build a workout", "build")] }),
  max: () => ({ text: "Got your max? Foundation Strength shows you what to do with it. Week 1 is free.", chips: [prog("Take a look", "foundation-strength")] }),
  build: () => ({ text: "One workout is a start. A 12-week program gets you there, and week 1 is free.", chips: [["Help me pick", () => H.pickProgram()]] }),
  engine: () => ({ text: "Want those paces turned into a real plan?", chips: [go("Build my race plan", "race")] }),
  race: () => (lab().race ? { text: "Runners who lift get hurt less often and hold form longer. Want something for today?", chips: [go("Build a workout", "build"), go("Loosen up", "fix")] } : { text: "Not sure you're ready for a race? Start with your score.", chips: [SCORE] }),
  fix: () => ({ text: "Feel looser? Do that most days and it adds up.", chips: [LAB] }),
  reset: () => ({ text: "Nice reset. What's next?", chips: [["You tell me", () => H.reply(next())]] }),
  coach: () => ({ text: "Still thinking it over? Try a week free first.", chips: [PROGS, win("Ask Cayd a question", "contact")] }),
  warp: () => ({ text: "Got questions about WARP? Cayd answers them himself.", chips: [win("Ask Cayd", "contact")] }),
};
export function init(h) { H = h; return { next, answer, TIPS, AFTER, clean, lab }; }
