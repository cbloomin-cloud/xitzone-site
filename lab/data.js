/* Exercises, mobility routines, cardio sessions and score questions for the Health Lab. */
// name | pattern | gear (b body, d dumbbells, k kettlebell, g full gym) | level 1-3 | skip if sore (k knees, l low back, s shoulders) | each side? | cue
const RAW = `
Box Squat to a Chair|squat|bdkg|1|||Sit back until you touch the chair, then stand tall.
Bodyweight Squat|squat|b|1|k||Feet shoulder width. Sit down between your hips.
Goblet Squat|squat|dkg|1|k||Hold the weight at your chest. Elbows inside your knees.
Leg Press|squat|g|1|k||Lower slow. Keep your low back on the pad.
Barbell Back Squat|squat|g|2|kl||Big breath in, brace, then sit down and drive up.
Barbell Front Squat|squat|g|3|k||Elbows high the whole way.
Marching Bridge|hinge|b|1|||Hips up. Lift one foot at a time without dropping them.
Glute Bridge|hinge|b|1|||Push through your heels and squeeze at the top.
Single Leg Glute Bridge|hinge|b|2||1|Keep your hips level.
Dumbbell Romanian Deadlift|hinge|dkg|1|l||Push your hips back. Weights slide down your thighs.
Dumbbell Hip Thrust|hinge|dkg|1|||Shoulders on a bench or couch. Squeeze at the top.
Trap Bar Deadlift|hinge|g|1|l||Chest up, push the floor away.
Cable Pull Through|hinge|g|1|||Hips back, then stand tall and squeeze.
Barbell Deadlift|hinge|g|3|l||Bar close to your shins. Brace before you pull.
Single Leg Balance Reach|single|b|1||1|Stand on one foot and reach the other out front, side and back.
Side Lying Leg Raise|single|b|1||1|Lead with your heel. Don't roll back.
Reverse Lunge|single|bdkg|1|k|1|Step back softly. Front heel stays down.
Weighted Step Up|single|dkg|1|k|1|Drive through the top foot. Don't push off the floor.
Rear Foot Elevated Split Squat|single|dkg|2|k|1|Most of your weight on the front foot.
Single Leg Romanian Deadlift|single|dkg|2|l|1|Soft knee, hips square to the floor.
Lateral Band Walk|single|g|1||1|Stay low. Small steps, tension on the band.
Wall Push-Up|push|b|1|||Hands on the wall, body straight like a plank.
Incline Push-Up|push|b|1|s||Hands on a counter or bench. Chest to the edge.
Push-Up|push|b|2|s||Body in one line. Elbows about 45 degrees.
Close Grip Push-Up|push|b|3|s||Hands under your shoulders, elbows brush your ribs.
Dumbbell Floor Press|push|dkg|1|||Upper arms touch the floor softly, then press.
Dumbbell Bench Press|push|g|1|s||Shoulder blades pulled down and back.
Barbell Bench Press|push|g|2|s||Feet planted. Bar to your lower chest.
Half Kneeling Dumbbell Press|pushv|dkg|1|s|1|Squeeze the back glute. Ribs down.
Dumbbell Push Press|pushv|dkg|2|ks||Small dip, then drive with your legs.
Pike Push-Up|pushv|b|3|s||Hips high. Lower the top of your head toward the floor.
Landmine Press|pushv|g|1||1|Press up and slightly forward.
Prone W Raise|pull|b|1|||Face down. Pull your elbows to your back pockets.
Superman Pull|pull|b|1|l||Lift your chest and pull your elbows down.
Reverse Snow Angel|pull|b|2|s||Face down, arms sweep wide and slow.
One Arm Dumbbell Row|pull|dkg|1||1|Hand on a bench. Pull your elbow to your hip.
TRX Row|pull|g|1|||Body straight. Pull your chest to your hands.
Seated Cable Row|pull|g|1|||Sit tall, then pull to your belly.
Lat Pulldown|pull|g|1|s||Pull the bar to your collarbone.
Pull-Up|pull|g|3|s||Start from a dead hang. Chin over the bar.
Dead Bug|core|b|1|||Low back pressed to the floor the whole time.
Bird Dog|core|b|1|||Reach long. Don't let your hips tip.
Plank|core|b|1|s||Squeeze your glutes. Breathe.
Side Plank|core|b|2|s|1|Hips high, body in one line.
Hollow Hold|core|b|3|l||Low back glued down. Bend your knees to make it easier.
Suitcase Carry|core|dkg|1||1|Walk tall with weight in one hand. Don't lean.
Pallof Press|core|g|1||1|Press straight out. Don't let the cable turn you.
March in Place|cond|b|1|||Knees up, arms swinging.
Shadow Boxing|cond|b|1|||Light feet, quick hands.
Step Jacks|cond|b|1|||Step side to side with your arms overhead.
Jumping Jacks|cond|b|1|k||Land soft.
Fast Feet|cond|b|1|k||Stay low, tiny quick steps.
Mountain Climbers|cond|b|2|s||Hips level, drive your knees.
Skater Steps|cond|b|2|k||Push off sideways and stick the landing.
High Knees|cond|b|2|k||Run in place, knees to hip height.
Bear Crawl|cond|b|2|s||Knees one inch off the floor.
Burpee|cond|b|3|ksl||Step it back if you need to.
Kettlebell Swing|cond|kg|2|l||Snap your hips. Your arms are just ropes.
Dumbbell Thruster|cond|dkg|2|ks||Squat, then use the drive to press.
Farmer Carry|cond|dkg|1|||Heavy weights, tall posture, quick steps.
Rowing Machine|cond|g|1|l||Legs, then back, then arms.
Stationary Bike|cond|g|1|||Push hard enough that talking is tough.
Squat Jump|power|bdkg|2|k||Jump high, land quiet, reset each rep.
Broad Jump|power|b|3|k||Swing your arms and stick the landing.
Plyo Push-Up|power|b|3|s||Push hard enough that your hands leave the floor.
Fast Glute Bridge|power|b|1|||Drive up as fast as you can, lower slow.
Med Ball Chest Pass|power|g|1|||Throw it at the wall like you mean it.
Med Ball Slam|power|g|1|l||Reach tall, then slam it down.`;
export const MOVES = RAW.trim().split("\n").map((l) => { const [name, p, gear, lvl, avoid, side, cue] = l.split("|"); return { name, p, gear, lvl: +lvl, avoid, side: !!side, cue }; });
export const HOLDS = { Plank: 30, "Side Plank": 25, "Hollow Hold": 25, "Suitcase Carry": 30, "Lateral Band Walk": 30, "Single Leg Balance Reach": 30 };
export const WARM = [["Easy march or bike", "Get your heart rate up a little."], ["Arm circles", "Big and slow, both ways."], ["Cat cow", "Round your back, then let it sag. Follow your breath."], ["Hip hinges", "Hands on hips, push them back, stand tall."], ["World's greatest stretch", "Long lunge, elbow down, then reach up. Switch halfway."], ["Glute bridges", "Squeeze at the top."], ["Slow squats", "Only as deep as feels good."], ["Inchworms", "Walk your hands out, then back in."]];
export const COOL = [["Slow breathing walk", "In through your nose, long breath out."], ["Hip flexor stretch", "Half kneeling. Switch halfway."], ["Chest stretch", "Hands behind you, open up."], ["Hamstring stretch", "One leg out. Switch halfway."], ["Child's pose", "Sink back and breathe."]];

// Mobility. [name, seconds, each side?, cue]
export const AREAS = {
  neck: ["Neck", [["Chin tucks", 40, 0, "Slide your chin straight back like you're making a double chin."], ["Slow neck turns", 40, 0, "Look over one shoulder, then the other. No forcing."], ["Ear to shoulder", 30, 1, "Let the weight of your head do the work."], ["Shoulder blade squeezes", 40, 0, "Pull back and down, hold 2 seconds."], ["Look to your armpit", 30, 1, "Turn 45 degrees and look down. Gentle."], ["Open book", 30, 1, "On your side, knees bent. Open your top arm and follow it with your eyes."]]],
  shoulders: ["Shoulders", [["Arm circles", 40, 0, "Start small and get bigger. Switch directions halfway."], ["Wall slides", 45, 0, "Forearms on the wall. Slide up and keep your ribs down."], ["Doorway chest stretch", 40, 0, "Forearms on the frame, step through until you feel your chest."], ["Cross body stretch", 30, 1, "Pull your arm across, shoulder down."], ["Thread the needle", 30, 1, "On hands and knees, slide one arm under."], ["Prone W raise", 40, 0, "Face down, elbows to your back pockets."]]],
  upperback: ["Upper back", [["Cat cow", 45, 0, "Move one bone at a time."], ["Thread the needle", 30, 1, "On hands and knees, slide one arm under."], ["Open book", 30, 1, "On your side, knees bent. Open your top arm."], ["Wall angels", 45, 0, "Back on the wall. Slide your arms up and down."], ["Child's pose side reach", 30, 1, "Walk both hands to one side."], ["Shoulder blade push-ups", 40, 0, "On hands and knees, arms straight. Sink, then push away."]]],
  lowback: ["Low back", [["Pelvic tilts", 45, 0, "On your back, knees bent. Flatten your low back, then let go."], ["Cat cow", 45, 0, "Slow and easy. Stay where it feels good."], ["Knee to chest", 30, 1, "Hug one knee in and breathe out."], ["Glute bridges", 45, 0, "Squeeze your glutes, not your back."], ["Bird dog", 45, 0, "Reach long and keep your hips level."], ["Child's pose", 45, 0, "Knees wide, sink back, breathe into your back."]]],
  hips: ["Hips", [["90/90 switches", 45, 0, "Sit tall and rotate your knees side to side."], ["Half kneeling hip flexor stretch", 40, 1, "Squeeze the back glute before you lean."], ["Figure four stretch", 40, 1, "On your back, ankle over knee, pull in."], ["World's greatest stretch", 30, 1, "Long lunge, elbow down, then reach up."], ["Glute bridges", 45, 0, "Squeeze for 2 seconds at the top."], ["Supported deep squat", 40, 0, "Hold a door frame and sit down as low as feels good."]]],
  knees: ["Knees", [["Heel slides", 40, 1, "On your back, slide your heel in and out."], ["Quad stretch", 30, 1, "Stand and hold a wall. Knees close together."], ["Glute bridges", 45, 0, "Strong hips take load off your knees."], ["Side lying leg raise", 30, 1, "Lead with your heel."], ["Wall calf stretch", 30, 1, "Back heel stays down."], ["Straight leg raise", 30, 1, "Tighten your thigh, then lift to the height of the other knee."]]],
  hamstrings: ["Hamstrings", [["Hip hinges", 45, 0, "Soft knees, push your hips back."], ["Leg swings", 25, 1, "Hold a wall. Easy and loose."], ["Hamstring floss", 30, 1, "On your back, hold your thigh. Straighten and bend your knee."], ["Seated hamstring stretch", 30, 1, "Sit tall and lean from your hips."], ["Glute bridge walkouts", 40, 0, "Hips up, walk your feet out and back."], ["Slow toe reach", 40, 0, "Roll down, let your head hang, roll up."]]],
  ankles: ["Ankles and calves", [["Knee to wall rocks", 40, 1, "Drive your knee over your toes. Heel stays down."], ["Straight leg calf stretch", 30, 1, "Hands on a wall, back leg straight."], ["Bent knee calf stretch", 30, 1, "Same setup, back knee bent."], ["Heel raises", 45, 0, "Up for 1, down for 3."], ["Ankle circles", 20, 1, "Slow, big circles both ways."], ["Toe raises", 40, 0, "Back on a wall, lift your toes."]]],
  wrists: ["Wrists and elbows", [["Wrist circles", 40, 0, "Both ways, nice and slow."], ["Prayer stretch", 40, 0, "Palms together, lower your hands."], ["Palm up forearm stretch", 30, 1, "Arm straight, pull your fingers back."], ["Palm down forearm stretch", 30, 1, "Arm straight, fingers point to the floor."], ["Open and close your hands", 40, 0, "Fist, then spread wide."], ["Table wrist rocks", 40, 0, "Hands flat on a table, rock forward gently."]]],
};

// Guided cardio. [label, seconds, how hard, cue]
export const CARDIO = {
  walk: ["First Steps", "Walk and jog. Best if you're new or coming back.", [["Brisk walk", 300, 1, "Warm up."], ...Array(8).fill([["Easy jog", 60, 3, "Slow enough to talk."], ["Walk", 90, 1, "Catch your breath."]]).flat(), ["Easy walk", 300, 1, "Cool down."]]],
  zone2: ["Easy Engine", "30 minutes steady. Builds your base.", [["Easy warm-up", 300, 1, "Start slower than you want to."], ["Steady and easy", 1200, 2, "You can talk in full sentences."], ["Cool down", 300, 1, "Bring it down slowly."]]],
  thirty: ["30/30s", "Short, fast bursts in 23 minutes.", [["Warm-up", 480, 2, "Build up slowly."], ...Array(10).fill([["Fast", 30, 5, "Quick, not an all-out sprint."], ["Easy", 30, 1, "Keep moving."]]).flat(), ["Cool down", 300, 1, "Easy to the finish."]]],
  four: ["4 x 4", "Four hard 4-minute pushes. For people who train already.", [["Warm-up", 480, 2, "Build up slowly."], ...[1, 2, 3, 4].flatMap((n) => [[`Hard push ${n} of 4`, 240, 5, "You can only say a few words."], ...(n < 4 ? [["Easy", 180, 2, "Keep moving."]] : [])]), ["Cool down", 300, 1, "Easy to the finish."]]],
  tempo: ["Threshold 3 x 8", "Comfortably hard. Makes your race pace feel easier.", [["Warm-up", 480, 2, "Build up slowly."], ...[1, 2, 3].flatMap((n) => [[`Comfortably hard ${n} of 3`, 480, 4, "Strong but under control. Short sentences only."], ...(n < 3 ? [["Easy", 120, 1, "Walk or jog."]] : [])]), ["Cool down", 300, 1, "Easy to the finish."]]],
};

// Score questions. pts matches opts. Blank pts means it guides the plan but isn't scored.
export const QS = [
  { id: "age", num: [13, 99], q: "How old are you?" },
  { id: "sex", q: "Are you male or female?", why: "The push-up test is scored by age and sex.", opts: ["Male", "Female"] },
  { id: "health", q: "Do any of these fit you?", list: ["Chest pain, fainting, or trouble breathing with easy activity", "A heart condition, or blood pressure that isn't under control", "Pregnant, or had surgery in the last 6 months", "A doctor told you to limit exercise"], opts: ["No, none of these", "Yes, at least one"] },
  { id: "goal", q: "What do you want most right now?", opts: ["Lose fat", "Build muscle", "Get stronger", "Run better or build my engine", "Stay sharp under pressure", "Feel and move better", "Be ready for a physical job"] },
  { id: "gear", q: "What can you train with?", opts: ["A full gym", "Dumbbells or a few things at home", "Just my body"] },
  { id: "s1", a: "strength", w: 3, q: "How many days a week do you do strength training?", opts: ["None", "1 day", "2 days", "3 or more"], pts: [0, 50, 88, 100] },
  { id: "s2", a: "strength", w: 2, num: [0, 150], skip: 1, q: "How many push-ups can you do in a row?", why: "Good form, no breaks. Men count from their toes. Women count from their knees. Try it now, use your best guess, or skip it." },
  { id: "c1", a: "cardio", w: 3, q: "How many minutes a week do you do cardio?", why: "Brisk walking counts. Count hard minutes twice.", opts: ["Almost none", "Under 75", "75 to 149", "150 to 299", "300 or more"], pts: [5, 35, 65, 92, 100] },
  { id: "c2", a: "cardio", w: 2, q: "You climb 4 flights of stairs without stopping. How do you feel?", opts: ["Fine", "Breathing hard, but I recover fast", "I need a minute", "I'd have to stop partway"], pts: [100, 78, 40, 5] },
  { id: "m1", a: "move", w: 1, q: "How long do you sit on a normal day?", opts: ["Under 4 hours", "4 to 6 hours", "6 to 9 hours", "More than 9 hours"], pts: [100, 80, 50, 20] },
  { id: "m2", a: "move", w: 2, q: "Can you get up off the floor without using your hands?", opts: ["Yes, easily", "With one hand", "With both hands or a knee", "I need help or furniture"], pts: [100, 75, 45, 10] },
  { id: "m3", a: "move", w: 2, q: "How often do you feel stiff or achy?", opts: ["Rarely", "Some days", "Most days"], pts: [100, 60, 20] },
  { id: "l1", a: "sleep", w: 3, q: "How much do you usually sleep?", opts: ["Under 5 hours", "5 to 6 hours", "6 to 7 hours", "7 to 9 hours", "More than 9 hours"], pts: [5, 35, 65, 100, 75] },
  { id: "l2", a: "sleep", w: 2, q: "How often do you wake up rested?", opts: ["Most days", "About half the time", "Rarely"], pts: [100, 55, 10] },
  { id: "l3", a: "sleep", w: 1, q: "Do you go to bed around the same time?", opts: ["Yes, within an hour", "Some nights", "It's all over the place"], pts: [100, 60, 20] },
  { id: "r1", a: "stress", w: 2, q: "In the last month, how often did you feel overwhelmed?", opts: ["Almost never", "Sometimes", "Often", "Almost all the time"], pts: [100, 70, 30, 5] },
  { id: "r2", a: "stress", w: 1, q: "After something stressful, how fast do you settle down?", opts: ["Pretty fast", "It takes a while", "It sticks with me all day"], pts: [100, 55, 15] },
  { id: "r3", a: "stress", w: 1, q: "How is your focus when it counts?", opts: ["Locked in", "Up and down", "I can't hold it"], pts: [100, 55, 15] },
  { id: "f1", a: "food", w: 1, q: "How many of your meals have a good serving of protein?", why: "About the size of your palm: meat, fish, eggs, yogurt, tofu or beans.", opts: ["Every meal", "About half", "One or none"], pts: [100, 60, 20] },
  { id: "f2", a: "food", w: 2, q: "How many servings of fruit and veggies do you eat a day?", why: "One serving is about the size of your fist.", opts: ["None or 1", "2 or 3", "4", "5 or more"], pts: [10, 50, 80, 100] },
  { id: "f3", a: "food", w: 1, q: "How often do you have soda, sweet drinks, fast food or alcohol?", opts: ["Rarely", "A few times a week", "Most days", "More than once a day"], pts: [100, 65, 30, 5] },
];
// Push-ups needed for excellent, very good, good and fair, by age group (20s to 60s and up).
export const PUSH = { m: [[36, 29, 22, 17], [30, 22, 17, 12], [25, 17, 13, 10], [21, 13, 10, 7], [18, 11, 8, 5]], f: [[30, 21, 15, 10], [27, 20, 13, 8], [24, 15, 11, 5], [21, 11, 7, 2], [17, 12, 5, 2]] };
// label, weekly move, how many a week, app, option, why it matters
export const PLAN = {
  strength: ["Strength", "Do 2 strength workouts", 2, "build", "", "Two days a week is the amount health guidelines ask for."],
  cardio: ["Cardio", "Do 2 cardio sessions", 2, "engine", "go", "Work toward 150 minutes a week. Brisk walks count."],
  move: ["Movement", "Do 4 mobility routines", 4, "fix", "", "Five minutes at a time. Stand up every hour too."],
  sleep: ["Sleep", "Do 4 wind-downs before bed", 4, "reset", "sleep", "Aim for 7 hours or more, with the same bedtime each night."],
  stress: ["Stress", "Take 5 breathing breaks", 5, "reset", "breathe", "Five minutes helps your body settle down."],
  food: ["Food", "Set your macros and hit your protein 3 days", 3, "macro", "", "Protein at each meal, and add one more veggie a day."],
};
