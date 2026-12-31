/**
 * The Iron Dominion program: 12 weeks, three whole-body days and an optional
 * easy day, with one 10 kg kettlebell and a chair. Pull-ups are
 * optional and never count toward finishing a session.
 *
 * Pure data and pure functions, so the browser and the tests share it.
 * Session codes stay A-D because synced history, the command center and older
 * open tabs all key on those four letters. An older tab drops codes it does not
 * know and then syncs, which would delete those sessions from the account.
 */
export const PROGRAM_VERSION = 2;
export const WEEKS = 12;
export const BELL_KG = 10;

export const SESSIONS = {
  A: { name: 'Strength', day: 'Monday', intent: 'Slow, heavy reps for the whole body. Rest fully and make every rep count.' },
  B: { name: 'Cardio', day: 'Wednesday', intent: 'Snatches on the clock, then push-ups and squats every minute. Hold the same pace from start to finish.' },
  C: { name: 'Combat', day: 'Friday', intent: 'Match-length rounds. Keep moving for the whole round, then recover for two minutes.' },
  D: { name: 'Easy', day: 'Optional', optional: true, intent: 'Easy cardio that builds your base and helps you recover. Skip it if you are worn out.' },
};

/** Tested every fourth week. Targets are goals chosen for this program, not published norms. */
export const TEST = { key: 'snatch10', name: '10-minute snatch test', unit: 'snatches', weeks: [4, 8, 12], targets: [160, 200, 240], max: 260 };
export const BENCHMARKS = { [TEST.key]: TEST };
export const isTestWeek = (week) => TEST.weeks.includes(week);

/** When the bell stops being hard, the position gets harder instead. */
export const LADDERS = {
  getup: { start: 1, levels: [
    { name: 'Turkish get-up', how: 'From the floor to standing and back down, smooth and controlled. Switch arms every rep, and start each set with the other arm.' },
    { name: 'Bottoms-up get-up to the hand', how: 'Hold the bell upside down. Go from the floor to sitting on a straight arm, pause, and come back.' },
    { name: 'Bottoms-up get-up', how: 'Hold the bell upside down all the way up and all the way down. If it tips, let it fall away from you.' },
  ] },
  push: { start: 2, levels: [
    { name: 'Slow push-up', add: 2, how: 'Feet on the floor. Take 3 seconds down, pause for 1 second at the bottom, then push up fast.' },
    { name: 'Slow push-up, feet on a chair', add: 0, how: 'Take 3 seconds down, pause for 1 second at the bottom, then push up fast. Put the chair against a wall.' },
    { name: 'Slow push-up, feet on a table', add: -2, how: 'Feet higher than your hips, on something that will not slide. Same slow count.' },
    { name: 'Slow push-up, one foot on a table', add: -3, how: 'Lift the other leg and keep your hips level. Swap legs every set.' },
  ] },
  row: { start: 1, levels: [
    { name: 'Slow one-arm row', add: 0, how: 'Free hand on a chair, back flat. Pull to your hip, squeeze for 2 seconds, then take 3 seconds down.' },
    { name: 'Slow row from a plank', add: -2, how: 'Push-up position with your feet wide and one hand on the floor. Row with the other arm and keep your hips level.' },
    { name: 'Slow row from a plank, feet together', add: -3, how: 'Same row with your feet together. Squeeze for 3 seconds at the top.' },
  ] },
  pull: { start: 1, levels: [
    { name: 'Strict pull-up', add: 1, how: 'Start from a dead hang and get your chin over the bar. No kick.' },
    { name: 'Pull-up with the bell', add: 0, how: 'Hang the bell from a belt, or hook it over one foot with your toes pulled up.' },
    { name: 'Pull-up with the bell, slow lower', add: -1, how: 'Pull up fast, then take 5 seconds to come down.' },
    { name: 'Archer pull-up', add: -1, how: 'Wide grip. Pull toward one hand while the other arm straightens, and switch sides every rep.' },
  ] },
  squat: { start: 2, levels: [
    { name: 'Split squat', add: 2, how: 'Both feet on the floor and the bell at your chest. Take 5 seconds down, then drive up.' },
    { name: 'Split squat, back foot raised', add: 0, how: 'Back foot on a chair and the bell at your chest. Take 5 seconds down, then drive up.' },
    { name: 'Split squat, back foot raised, with a pause', add: -1, how: 'Same 5 seconds down, then hold the bottom for 2 seconds before you drive up.' },
    { name: 'Pistol squat', add: -3, how: 'One leg, full depth, with the bell held out in front of you for balance.' },
  ] },
};

const row = (...v) => (week) => v[week - 1];
// Every session runs at least 30 minutes, warm-up included. Lighter weeks get there with easy work, not extra hard work.
const DOSE = {
  //         week 1   2   3   4*  5   6   7   8*  9  10  11  12*   (* lighter, with the test)
  getup: row(5, 5, 5, 3, 5, 5, 5, 3, 5, 5, 5, 3),
  getupRest: row(60, 60, 45, 60, 45, 45, 30, 60, 30, 30, 30, 60), // same 5 x 5, less rest
  sets: row(5, 5, 5, 3, 5, 5, 5, 3, 5, 5, 5, 3),
  push: row(8, 9, 10, 8, 10, 11, 12, 8, 12, 13, 14, 8),
  rowSets: row(4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3),
  row: row(10, 11, 12, 10, 12, 13, 14, 10, 14, 15, 16, 10),
  pull: row(5, 5, 6, 4, 5, 6, 6, 4, 6, 6, 7, 4),
  squatSets: row(4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 3),
  squat: row(8, 9, 10, 8, 9, 10, 11, 8, 10, 11, 12, 8),
  snatch: row(10, 12, 14, 0, 15, 16, 18, 0, 20, 20, 20, 0), // minutes of 15 on, 15 off
  density: row([8, 10], [8, 11], [8, 12], [5, 8], [8, 12], [8, 13], [8, 14], [5, 8], [10, 13], [10, 14], [10, 15], [5, 8]),
  squats: row([6, 10], [6, 11], [6, 12], 0, [6, 12], [6, 13], [6, 14], 0, [6, 14], [6, 15], [6, 16], 0),
  rounds: row([4, 5], [4, 5], [4, 6], [3, 5], [4, 6], [4, 6], [4, 7], [3, 5], [4, 7], [4, 7], [4, 8], [3, 5]),
  easy: row(30, 30, 35, 30, 35, 35, 40, 30, 40, 40, 45, 30),
};
const CIRCUIT = '10 snatches per arm, 10 push-ups, 10 squats, 5 sprawls, 1 get-up per side';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const levelOf = (key, levels = {}) => clamp(Math.round(Number(levels[key]) || LADDERS[key].start), 1, LADDERS[key].levels.length);
function laddered(key, levels) {
  const level = levelOf(key, levels), step = LADDERS[key].levels[level - 1];
  return { ladder: key, level, name: step.name, how: step.how, add: step.add || 0 };
}

/** Build one session. ctx: { bench: { snatch10 }, levels: { push: 3 } } */
export function buildSession(code, week, ctx = {}) {
  const w = clamp(Math.round(Number(week) || 1), 1, WEEKS), levels = ctx.levels || {}, items = [];
  const add = (item) => items.push({ kb: 0, work: 30, rest: 90, cues: [], ...item });
  const warm = (cues) => add({ name: 'Warm-up', sets: 1, target: '5 minutes', timer: { mode: 'single', pips: 1, seconds: 300, label: 'Warm-up' }, cues });

  const flow = (m) => add({ name: 'Easy shadow wrestling', how: 'Stance, level changes, sprawls and stand-ups at a relaxed pace. You should be able to talk.', sets: 1, target: `${m} minutes, easy`, timer: { mode: 'single', pips: 1, seconds: m * 60, label: 'Easy pace' }, cues: ['This is recovery, so stay loose', 'Walking is fine if you are tired'] });

  if (code === 'A') {
    warm(['Bell circles around your head, 8 each way', 'Hip hinges holding the bell, 10', 'Easy push-ups, 10', 'Bodyweight squats, 10']);
    const push = laddered('push', levels), rows = laddered('row', levels), pull = laddered('pull', levels), squat = laddered('squat', levels), n = DOSE.sets(w);
    add({ ...laddered('getup', levels), sets: DOSE.getup(w), target: '5 reps, switching arms', kb: 5, work: 165, rest: DOSE.getupRest(w), cues: ['Watch the bell until you are on your hand', 'Keep your wrist straight and your arm locked'] });
    add({ ...push, sets: n, target: `${DOSE.push(w) + push.add} reps`, work: 50, cues: ['Body in one straight line', 'Stop the set if your hips sag'] });
    add({ ...rows, sets: DOSE.rowSets(w), target: `${DOSE.row(w) + rows.add} per side`, kb: (DOSE.row(w) + rows.add) * 2, work: 110, rest: 60, cues: ['Lead with your elbow, not your hand', 'Do not twist to get the bell up'] });
    add({ ...squat, sets: DOSE.squatSets(w), target: `${DOSE.squat(w) + squat.add} per leg`, work: 110, cues: ['Front heel stays down', 'Knee follows your toes'] });
    add({ ...pull, optional: true, sets: 3, target: `${DOSE.pull(w) + pull.add} reps`, work: 25, cues: ['Only if you have a bar. Skipping these changes nothing', 'Keep one good rep in the tank'] });
  } else if (code === 'B') {
    warm(['Shadow wrestling, 2 minutes', 'Hip hinges holding the bell, 10', 'Snatches, 10 easy and 5 fast per arm']);
    const minutes = DOSE.snatch(w), [m, reps] = DOSE.density(w);
    if (minutes) {
      // Interval pace follows the last test: 25% faster than the 10-minute average.
      const per = clamp(Math.round((Number(ctx.bench?.[TEST.key]) || 180) / 10 * 1.25 / 4), 4, 7);
      add({ name: 'Snatches', how: `15 seconds of work, 15 seconds of rest. Aim for ${per} snatches each time and switch arms every interval.`, sets: minutes, target: `${minutes} minutes, 15s on and 15s off`, pipName: 'Minute', kb: per * 2, timer: { mode: 'interval', pips: minutes, per }, cues: ['Punch through at the top so the bell lands softly', 'Loose grip on the way down saves your skin', 'If your form slips, do fewer reps and keep the clock running'] });
    } else {
      add({ name: TEST.name, test: TEST.key, how: 'Do as many snatches as you can in 10 minutes. Switch arms or put the bell down whenever you like.', sets: 10, target: '10 minutes, as many as you can', pipName: 'Minute', timer: { mode: 'minutes', pips: 10, label: 'Snatch', sub: 'Steady pace' }, cues: ['Start slower than you want to', 'Every rep stops overhead with a straight arm', 'Count out loud, then type your total below'] });
    }
    add({ name: 'Push-ups every minute', how: `Do ${reps} push-ups at the start of every minute. The rest of the minute is your rest.`, sets: m, target: `${m} minutes, ${reps} every minute`, pipName: 'Minute', timer: { mode: 'minutes', pips: m, label: 'Push-ups', sub: `${reps} reps, then rest` }, cues: ['Chest to the floor every rep', 'If you miss the number, drop by 2 and keep going'] });
    const squats = DOSE.squats(w);
    if (squats) add({ name: 'Goblet squats every minute', how: `Hold the bell at your chest. Do ${squats[1]} squats at the start of every minute. The rest of the minute is your rest.`, sets: squats[0], target: `${squats[0]} minutes, ${squats[1]} every minute`, pipName: 'Minute', kb: squats[1], timer: { mode: 'minutes', pips: squats[0], label: 'Squats', sub: `${squats[1]} reps, then rest` }, cues: ['Heels down, chest up', 'If you miss the number, drop by 2 and keep going'] });
    else flow(10);
  } else if (code === 'C') {
    warm(['Shadow wrestling, 2 minutes', 'Snatches, 10 easy per arm', 'Slow sprawls, 5']);
    const [r, m] = DOSE.rounds(w);
    add({ name: 'Combat rounds', how: 'Repeat this list without stopping until the round ends.', sets: r, target: `${r} rounds of ${m} minutes, 2 minutes rest`, pipName: 'Round', kb: Math.round(m / 2.3) * 22, circuit: CIRCUIT.split(', '), timer: { mode: 'rounds', pips: r, minutes: m, rest: 120 }, cues: ['Start at a pace you can hold in the last round', 'Breathe out hard on every snatch', ...(m >= 8 ? ['8 minutes is an adult brown belt match'] : [])] });
    if (isTestWeek(w)) flow(5);
  } else {
    const m = DOSE.easy(w);
    add({ name: 'Easy cardio', how: 'Run, bike, walk or skip rope. You should be able to speak in full sentences the whole time.', sets: 1, target: `${m} minutes`, timer: { mode: 'single', pips: 1, seconds: m * 60, label: 'Easy pace' }, cues: ['If you are breathing hard, slow down', 'An easy flow roll counts'] });
  }
  const main = items.filter((i) => !i.optional);
  const seconds = main.reduce((t, it) => t + (it.timer ? blockSeconds(it) : it.sets * it.work + (it.sets - 1) * it.rest) + 30, 0);
  return { code, week: w, name: SESSIONS[code].name, intent: SESSIONS[code].intent, items, sets: main.reduce((t, i) => t + i.sets, 0), minutes: Math.round(seconds / 60) };
}
export const blockSeconds = (item) => segments(item).slice(1).reduce((t, s) => t + s.s, 0);

/**
 * Turn a timed exercise into a flat list of segments. A segment with a `pip`
 * ticks that set off when it ends. `from` resumes at the first unfinished set.
 */
export function segments(item, from = 0) {
  const t = item.timer, out = [{ k: 'prep', s: 10, label: 'Get ready', sub: '' }];
  for (let p = from; p < t.pips; p++) {
    const last = p === t.pips - 1;
    if (t.mode === 'interval') {
      out.push({ k: 'work', s: 15, label: 'Snatch', sub: `${t.per} reps, right arm` }, { k: 'rest', s: 15, label: 'Rest', sub: 'Next: left arm' });
      out.push({ k: 'work', s: 15, label: 'Snatch', sub: `${t.per} reps, left arm`, ...(last ? { pip: p } : {}) });
      if (!last) out.push({ k: 'rest', s: 15, label: 'Rest', sub: 'Next: right arm', pip: p });
    } else if (t.mode === 'single') {
      out.push({ k: 'work', s: t.seconds, label: t.label, sub: '', pip: p });
    } else if (t.mode === 'minutes') {
      out.push({ k: 'work', s: 60, label: `${t.label}, minute ${p + 1} of ${t.pips}`, sub: t.sub, pip: p });
    } else {
      out.push({ k: 'work', s: t.minutes * 60, label: `Round ${p + 1} of ${t.pips}`, sub: 'Keep moving', pip: p });
      if (!last) out.push({ k: 'rest', s: t.rest, label: 'Rest', sub: `Round ${p + 2} is next` });
    }
  }
  return out;
}

/** Where a running timer is after `sec` seconds. */
export function segmentAt(list, sec) {
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if (sec < start + list[i].s) return { i, left: start + list[i].s - sec, done: false };
    start += list[i].s;
  }
  return { i: list.length, left: 0, done: true };
}

export function weekNote(week) {
  const load = [0.55, 0.65, 0.78, 0.3, 0.72, 0.8, 0.9, 0.3, 0.9, 0.96, 1, 0.3][week - 1];
  if (isTestWeek(week)) return { load, tag: 'Lighter week with a test', text: `less hard work, and a 10-minute snatch test on ${SESSIONS.B.day}.` };
  const [r, m] = DOSE.rounds(week);
  return { load, tag: '', text: `${DOSE.push(week)} slow push-ups a set, ${DOSE.snatch(week)} minutes of snatches, ${r} rounds of ${m} minutes.` };
}

export const METHOD = `<details><summary>How the program works</summary><div class="body">
<p><strong>Every session is at least 30 minutes,</strong> warm-up included.</p>
<p><strong>Each week adds a little.</strong> The numbers go up for three weeks, then the fourth week is lighter and has a 10-minute snatch test. Your test score sets the snatch pace for the next weeks.</p>
<p><strong>If a move gets easy,</strong> tap Harder version. If your form breaks, tap Easier version. The site remembers your choice.</p>
<p><strong>If you miss a day,</strong> do the next session when you can. Weeks only move forward when you say so.</p>
<p><strong>If you are rolling too,</strong> train on lighter mat days. In a week with three or more hard mat sessions, skip Cardio.</p>
<p><strong>What 10 kg can and can't do.</strong> <a href="https://pubmed.ncbi.nlm.nih.gov/28834797/" rel="noopener" target="_blank">Heavy weights build more maximum strength</a> than light ones, so this program makes light weight harder with slow reps, one-leg work and raised feet. For cardio, 10 kg is plenty. In <a href="https://scholarworks.sjsu.edu/etd_theses/4044/" rel="noopener" target="_blank">a small study of college soccer players</a>, 20 minutes of 15-second snatch intervals three times a week raised aerobic fitness by about 6% in four weeks.</p>
<p><strong>Stop a set</strong> when your form slips, and stop the session if you feel sharp pain.</p></div></details>`;

/* ---------- history ---------- */

// The last plans on the old site, used to save a session that was still open during the upgrade.
export const LEGACY = {
  A: { name: 'Explosive Power', ex: [['Turkish Get-Ups', 3, '3 per arm'], ['Kettlebell Snatches', 5, '5 per arm'], ['Push-Ups', 4, '15'], ['Bulgarian Split Squats', 3, '10 per leg'], ['One-Arm KB Rows', 4, '12 per arm'], ['Suitcase Carries', 3, '40 sec per side']] },
  B: { name: 'Functional Strength', ex: [['Turkish Get-Ups', 3, '1 per arm'], ['Single-Leg Romanian Deadlifts', 3, '10 per leg'], ['Pike Push-Ups', 3, '8–12'], ['One-Arm KB Rows', 4, '12 per arm'], ['Goblet Squats', 3, '15'], ['Side Planks', 3, '30 sec per side']] },
  C: { name: 'Conditioning', ex: [['Kettlebell Snatches', 5, '5 per arm'], ['Push-Ups', 5, '20'], ['Reverse Lunges', 3, '12 per leg'], ['One-Arm KB Rows', 4, '15 per arm'], ['Dead Bugs', 3, '10 per side']] },
  D: { name: 'Recovery & Mobility', ex: [['Light Turkish Get-Ups', 2, '1 per arm'], ['Bodyweight Squats', 2, '15'], ['Hip Mobility', 1, '5 min'], ['Thoracic Rotations', 2, '8 per side'], ['Easy Walk', 1, '15–20 min']] },
};
/** Old entries never stored a title, so their letter means the old plan. */
export const entryTitle = (h) => (h?.program >= 2 && h.title) || LEGACY[h?.day]?.name || 'Workout';

export function benchmarkResults(history = []) {
  const out = {};
  const entries = history.filter((h) => h?.benchmarks && typeof h.benchmarks === 'object').sort((a, b) => String(a.createdAt || a.date || '').localeCompare(String(b.createdAt || b.date || '')));
  for (const key of Object.keys(BENCHMARKS)) {
    const all = entries.filter((h) => Number(h.benchmarks[key]) > 0).map((h) => ({ date: h.date, week: h.week, value: Number(h.benchmarks[key]) }));
    if (all.length) out[key] = { first: all[0], latest: all.at(-1), best: all.reduce((b, x) => (x.value > b.value ? x : b)), all };
  }
  return out;
}
export const latestBench = (history) => Object.fromEntries(Object.entries(benchmarkResults(history)).map(([k, v]) => [k, v.latest.value]));

/** Sessions finished in a given week of the current 12-week run. */
export function doneInWeek(history, cycle, week) {
  return new Set((history || []).filter((h) => h?.program >= 2 && (h.cycle || 1) === cycle && h.week === week && h.completed > 0).map((h) => h.day));
}
export function nextSession(history, program) {
  const done = doneInWeek(history, program.cycle, program.week);
  return Object.keys(SESSIONS).find((c) => !done.has(c)) || 'A';
}

/** Program position, repaired from synced history on a new device. */
export function normalizeProgram(raw, history = []) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const latest = history.filter((h) => h?.program >= 2 && h.week).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
  return {
    week: clamp(Math.round(Number(p.week) || latest?.week || 1), 1, WEEKS), cycle: Math.max(1, Math.round(Number(p.cycle) || latest?.cycle || 1)),
    levels: { ...((p.levels && typeof p.levels === 'object' ? p.levels : latest?.levels) || {}) },
  };
}

const FOUR_HOURS = 4 * 60 * 60 * 1000;
/** Move a saved state from the old four-plan site to this program without losing work. */
export function migrateState(saved, { now = Date.now(), id = () => crypto.randomUUID() } = {}) {
  const s = saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {};
  s.history = Array.isArray(s.history) ? s.history.filter((h) => h && typeof h === 'object') : [];
  if (!(s.v >= PROGRAM_VERSION)) {
    const plan = LEGACY[s.day], checked = s.checked && typeof s.checked === 'object' ? s.checked : {};
    const completed = Object.values(checked).filter(Boolean).length;
    if (plan && s.startedAt && !s.finished && completed) {
      const live = s.runSince ? Math.max(0, now - s.runSince) : 0, total = plan.ex.reduce((t, e) => t + e[1], 0);
      const ms = (s.elapsedBefore || 0) + (live < FOUR_HOURS ? live : 0);
      const exerciseLog = plan.ex.map((e, i) => ({ name: e[0], sets: e[1], target: e[2], completed: Array.from({ length: e[1] }, (_, j) => !!checked[`${i}-${j}`]).filter(Boolean).length }));
      const kettlebellReps = exerciseLog.filter((e) => /Kettlebell|KB /.test(e.name)).reduce((t, e) => t + e.completed * (parseInt(e.target, 10) || 0) * 2, 0);
      const at = new Date(s.startedAt);
      s.history = [{ cloudId: id(), createdAt: at.toISOString(), date: at.toLocaleDateString('en-CA'), day: s.day, ms, kettlebellReps, completed, total, exerciseLog, finished: true }, ...s.history];
    }
    Object.assign(s, { v: PROGRAM_VERSION, startedAt: null, elapsedBefore: 0, runSince: null, finished: false, checked: {}, results: {}, selected: 0, program: undefined, day: undefined });
  }
  s.program = normalizeProgram(s.program, s.history);
  if (!SESSIONS[s.day]) s.day = nextSession(s.history, s.program);
  for (const k of ['checked', 'results']) if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {};
  s.elapsedBefore = Number(s.elapsedBefore) || 0;
  s.selected = Number.isInteger(s.selected) && s.selected >= 0 ? s.selected : 0;
  return s;
}

/** The record saved when a session ends. Extra fields ride along in the synced payload. */
export function logEntry(session, state, { id, now = new Date() }) {
  const benchmarks = {};
  const log = session.items.map((it, i) => {
    const completed = Array.from({ length: it.sets }, (_, j) => !!state.checked[`${i}-${j}`]).filter(Boolean).length;
    const result = it.test ? Math.max(0, Math.round(Number(state.results[it.test]) || 0)) : 0;
    if (result) benchmarks[it.test] = result;
    return { name: it.name, sets: it.sets, target: it.target, completed, ...(it.level ? { level: it.level } : {}), ...(result ? { result } : {}) };
  });
  const exerciseLog = log.filter((e, i) => e.completed || !session.items[i].optional);
  const reps = session.items.reduce((t, it, i) => t + log[i].completed * it.kb, 0) + (benchmarks.snatch10 || 0);
  return {
    cloudId: id, createdAt: now.toISOString(), date: now.toLocaleDateString('en-CA'), day: session.code, ms: state.elapsedBefore,
    kettlebellReps: Math.round(reps), completed: exerciseLog.reduce((t, e) => t + e.completed, 0), total: session.sets + session.items.reduce((t, it, i) => t + (it.optional ? log[i].completed : 0), 0), exerciseLog, finished: true,
    program: PROGRAM_VERSION, cycle: state.program.cycle, week: session.week, title: session.name, levels: { ...state.program.levels },
    ...(Object.keys(benchmarks).length ? { benchmarks } : {}),
  };
}

/** Ladders where every set was finished and there is a harder rung. */
export const readyToLevelUp = (session, state) => session.items.map((it, i) => ({ it, i })).filter(({ it, i }) => it.ladder && it.level < LADDERS[it.ladder].levels.length && Array.from({ length: it.sets }, (_, j) => state.checked[`${i}-${j}`]).every(Boolean)).map(({ it }) => ({ ladder: it.ladder, from: it.name, to: LADDERS[it.ladder].levels[it.level].name, level: it.level + 1 }));
