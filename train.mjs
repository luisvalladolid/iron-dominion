/* Training page: today's session, the current move, one timer, and the logbook. */
import {
  BELL_KG, blockSeconds, LADDERS, METHOD, MOVE_GAP, SESSIONS, TEST, WEEKS, benchmarkResults, buildSession, doneInWeek, entryTitle, latestBench,
  logEntry, migrateState, nextSession, readyToLevelUp, segmentAt, segments, weekNote,
} from './program.mjs';

const KEY = 'iron_dominion_training_v1';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const before = read();
let state = migrateState(before);
if (!(before.v >= 2) && before.history?.length) { try { localStorage.setItem(`${KEY}_backup`, JSON.stringify(before)); } catch { /* storage full: the history itself is untouched */ } }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('This browser is out of storage, so progress may not be saved.'); } };

let session, timer = null, hidden = false;
const active = () => !!state.startedAt && !state.finished;
const build = () => { session = buildSession(state.day, state.program.week, { bench: latestBench(state.history), levels: state.program.levels }); if (state.selected >= session.items.length) state.selected = 0; };
const item = () => session.items[state.selected];
const isDone = (i, j) => !!state.checked[`${i}-${j}`];
const doneCount = (i) => Array.from({ length: session.items[i].sets }, (_, j) => isDone(i, j)).filter(Boolean).length;
const totalDone = () => session.items.reduce((t, it, i) => t + (it.optional ? 0 : doneCount(i)), 0);
const anyDone = () => session.items.some((_, i) => doneCount(i));
const nextMove = () => session.items.map((_, k) => (state.selected + 1 + k) % session.items.length).find((k) => !session.items[k].optional && doneCount(k) < session.items[k].sets);
const elapsed = () => state.elapsedBefore + (state.runSince ? Math.max(0, Date.now() - state.runSince) : 0);
const clock = (s) => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
let toastTimer;
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }

/* ---------- sound ---------- */
let wake;
const BUZZ = { start: 200, swap: [80, 60, 80], end: [200, 100, 200, 100, 200], finish: [300, 120, 300, 120, 500] };
/** One ring starts work, three rings end it, knocks count down and call a change of sides. */
function play(name) {
  if (BUZZ[name]) navigator.vibrate?.(BUZZ[name]);
  if ($('sound').checked) RingBell.play(name);
}

/* ---------- the clock that runs the session ---------- */
/** Keep the screen on for as long as the session clock runs. */
async function stayAwake() {
  const on = active() && !!state.runSince;
  try {
    if (on && !wake && !document.hidden && 'wakeLock' in navigator) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}
const position = () => timer.offset + (timer.since ? (Date.now() - timer.since) / 1000 : 0);
const now = () => { const at = segmentAt(timer.list, position()); return { ...at, seg: timer.list[Math.min(at.i, timer.list.length - 1)] }; };
const startOf = (i) => timer.list.slice(0, i).reduce((t, s) => t + s.s, 0);
function startTimer(list, meta) { timer = { list, ...meta, offset: 0, since: Date.now(), seen: 0, last: null }; }

/** Run a move from its first unfinished set, then carry on through the session. */
function run(i = state.selected, lead) {
  RingBell.unlock(); if (!active()) open();
  state.runSince ||= Date.now(); state.selected = i;
  const it = item(), todo = Array.from({ length: it.sets }, (_, j) => j).filter((j) => !isDone(i, j));
  if (!todo.length) { advance(); return; }
  startTimer(segments(it, todo, lead), { index: i }); save(); stayAwake(); render();
}
function advance() {
  const it = item(), next = nextMove();
  // The score has to be typed in, so this is the one place the session waits.
  if (it.test && !state.results[it.test] && doneCount(state.selected) === it.sets) { timer = null; render(); $('result')?.scrollIntoView({ block: 'center' }); toast('Type your total, then tap Next move.'); return; }
  if (next === undefined) { wrapUp(); return; }
  run(next, { s: MOVE_GAP, label: 'Next up', sub: session.items[next].name });
  $('workout').scrollIntoView({ block: 'start', behavior: 'instant' });
}
/** Everything is done: stop the session clock and save, with time to change something first. */
function wrapUp() {
  state.elapsedBefore = elapsed(); state.runSince = null;
  const test = session.items.findIndex((it) => it.test && !state.results[it.test]);
  if (test >= 0) { timer = null; state.selected = test; toast('Type your test score, then tap Finish.'); } else {
    const extra = session.items.find((it, i) => it.optional && doneCount(i) < it.sets);
    startTimer([{ k: 'rest', s: 30, label: 'Workout done', sub: extra ? `Saving by itself. Have a bar? Tap ${extra.name}.` : 'Saving by itself' }], { saving: true });
  }
  save(); stayAwake(); render();
}
function setRunning(on) {
  if (on) RingBell.unlock(); else state.elapsedBefore = elapsed();
  if (!timer?.saving) state.runSince = on ? Date.now() : null;
  if (timer && on !== !!timer.since) { if (on) timer.since = Date.now(); else { timer.offset = position(); timer.since = null; } }
  save(); stayAwake(); render();
}
function toggleTimer() { if (timer) setRunning(!timer.since); else if (active() && doneCount(state.selected) === item().sets) advance(); else run(); }
/** Jump to the end of the current segment. The clock then ticks off the set and moves on. */
function skip() {
  if (!timer) return;
  if (timer.saving) { finish(true); return; }
  const { i, seg } = now();
  if (seg.k === 'work' && !seg.adj && item().timer?.mode !== 'single') { timer = null; render(); return; }
  timer.offset = startOf(i + 1); timer.since = timer.since ? Date.now() : null;
  if (!timer.since) setRunning(true); tick();
}
function nudge(d) {
  if (!timer) return;
  const { i, left, seg } = now();
  if (left + d <= 0) { skip(); return; }
  // Extra time on a set carries over to the sets after it.
  timer.list.forEach((s, k) => { if (k === i || (k > i && seg.k === 'work' && s.k === 'work')) s.s = Math.max(5, s.s + d); });
  renderTimer();
}
function tick() {
  $('elapsed').textContent = clock(Math.floor(elapsed() / 1000));
  if (!timer?.since) return;
  let at = now();
  // Pass over sets that were ticked by hand.
  while (!at.done && at.seg.set !== undefined && isDone(timer.index, at.seg.set)) { timer.offset = startOf(at.i + 1); timer.since = Date.now(); at = now(); }
  // Catch up on every segment that ended, including while the phone was locked.
  let ticked = false;
  for (; timer.seen < at.i; timer.seen++) { const s = timer.list[timer.seen]; if (s.pip !== undefined && !isDone(timer.index, s.pip)) { state.checked[`${timer.index}-${s.pip}`] = true; ticked = true; } }
  if (ticked) { save(); render(); }
  if (at.done) {
    if (timer.saving) { finish(true); return; }
    play(nextMove() === undefined ? 'finish' : 'end'); advance(); return;
  }
  const left = Math.ceil(at.left), last = timer.last, was = last && timer.list[last.i];
  if (last && last.i !== at.i) play(at.seg.k !== 'work' ? 'end' : was.side ? 'swap' : 'start');
  else if (last && left !== last.left && left <= 3 && !timer.saving) play('tick');
  timer.last = { i: at.i, left };
  renderTimer();
}
function renderTimer() {
  const box = $('timer'), it = item(), finished = doneCount(state.selected) === it.sets;
  box.dataset.on = String(!!timer?.since); $('timer-skip').hidden = !timer;
  if (!timer) {
    $('less').hidden = $('more').hidden = true; box.dataset.kind = 'work'; $('timer-label').textContent = it.name;
    $('timer-clock').textContent = clock(blockSeconds(it)); $('timer-sub').textContent = it.timer ? '' : 'Sets and rests run by themselves';
    $('timer-fill').style.transform = 'scaleX(1)'; $('timer-toggle').textContent = finished ? 'Next move' : doneCount(state.selected) ? 'Resume' : 'Start';
    return;
  }
  const { i, left, seg } = now(), work = seg.k === 'work';
  $('less').hidden = $('more').hidden = !seg.adj;
  $('timer-skip').textContent = timer.saving ? 'Save now' : seg.k === 'prep' ? 'Start now' : !work ? 'Skip rest' : seg.side ? 'Other side' : seg.adj ? 'Set done' : it.timer?.mode === 'single' ? 'Done' : 'Stop';
  box.dataset.kind = work ? 'work' : 'rest'; $('timer-label').textContent = seg.label; $('timer-sub').textContent = seg.sub || (timer.list[i + 1] ? `Next: ${timer.list[i + 1].label}` : '');
  $('timer-clock').textContent = clock(left); $('timer-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, left / seg.s))})`;
  $('timer-toggle').textContent = timer.since ? 'Pause' : 'Resume';
}

/* ---------- session ---------- */
function open() {
  Object.assign(state, { startedAt: Date.now(), runSince: Date.now(), elapsedBefore: 0, finished: false });
  hidden = false; $('summary').hidden = true; render(); window.scrollTo({ top: 0, behavior: 'instant' }); $('workout').focus({ preventScroll: true });
}
function resetSession(day = state.day) {
  Object.assign(state, { day, startedAt: null, runSince: null, elapsedBefore: 0, finished: false, checked: {}, results: {}, selected: 0 });
  timer = null; stayAwake(); build(); save(); render();
}
function restart() { if (confirm('Reset this session? The sets you ticked and the time are cleared. Your logbook stays as it is.')) { resetSession(); window.scrollTo({ top: 0, behavior: 'instant' }); toast('Session reset.'); } }
function leaveUnfinished() { return !active() || !anyDone() || confirm('You have an unfinished session. Drop it?'); }
function choose(day) { if (day === state.day && !state.finished) return; if (leaveUnfinished()) { $('summary').hidden = true; resetSession(day); } }
function goWeek(week) { if (week < 1 || week > WEEKS || week === state.program.week || !leaveUnfinished()) return; state.program.week = week; $('summary').hidden = true; resetSession(nextSession(state.history, state.program)); }
function finish(auto) {
  const done = totalDone();
  if (!anyDone()) { if (confirm('Nothing is logged yet. End this session without saving?')) resetSession(); return; }
  if (auto !== true && done < session.sets && !confirm(`${done} of ${session.sets} sets are done. Finish and save?`)) return;
  state.elapsedBefore = elapsed(); state.runSince = null;
  const entry = logEntry(session, state, { id: crypto.randomUUID() }), ups = readyToLevelUp(session, state), { week } = state.program;
  state.history.unshift(entry); state.finished = true;
  const name = session.name, next = nextSession(state.history, state.program), weekDone = doneInWeek(state.history, state.program.cycle, week), core = Object.keys(SESSIONS).filter((c) => !SESSIONS[c].optional);
  const complete = core.every((c) => weekDone.has(c));
  resetSession(next); window.dispatchEvent(new Event('iron-dominion-workout-completed')); renderLog();
  const box = $('summary');
  box.innerHTML = `<h2>${esc(name)} is done</h2><p>${clock(Math.floor(entry.ms / 1000))} on the clock, ${entry.completed} of ${entry.total} sets${entry.kettlebellReps ? `, ${entry.kettlebellReps} kettlebell reps` : ''}${entry.benchmarks?.[TEST.key] ? `. Test score: ${entry.benchmarks[TEST.key]} ${TEST.unit}` : ''}.</p>
    <div class="summary-actions">${complete ? (week < WEEKS ? `<button class="btn primary" data-week="${week + 1}">Go to week ${week + 1}</button>` : '<button class="btn primary" data-restart>Start a new 12 weeks</button>') : `<button class="btn primary" data-close>Next up: ${esc(SESSIONS[next].name)}</button>`}${ups.map((u) => `<button class="btn" data-up="${u.ladder}" data-level="${u.level}">Too easy? Move up to ${esc(u.to.toLowerCase())}</button>`).join('')}</div>`;
  box.hidden = false; box.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' }); box.focus({ preventScroll: true });
}
$('summary').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.up) { state.program.levels[b.dataset.up] = Number(b.dataset.level); b.disabled = true; b.textContent = 'Moved up'; build(); save(); render(); return; }
  if (b.dataset.week) state.program.week = Number(b.dataset.week);
  if (b.hasAttribute('data-restart')) { state.program.week = 1; state.program.cycle += 1; }
  $('summary').hidden = true; resetSession(nextSession(state.history, state.program)); window.scrollTo({ top: 0, behavior: 'instant' });
});
/** In a session, tapping a move starts it. Before one, it only shows the move. */
function select(i) {
  if (i === state.selected && timer && !timer.saving) return;
  if (timer?.since && now().seg.k === 'work' && !confirm('Stop this set and switch?')) return;
  timer = null; state.selected = i;
  if (active() && doneCount(i) < item().sets) run(i); else { save(); render(); }
}
function toggleSet(j) {
  if (!active()) open();
  const i = state.selected, k = `${i}-${j}`, was = !!state.checked[k], it = item();
  if (was) delete state.checked[k]; else state.checked[k] = true;
  save();
  if (timer?.saving) { if (was) { timer = null; } } else if (timer) tick();
  else if (!was && !it.timer) { if (doneCount(i) === it.sets) advance(); else run(i, { s: it.rest, label: 'Rest', sub: 'Then the next set' }); }
  render(); $('move').querySelectorAll('.set')[j]?.focus({ preventScroll: true });
}
function setLevel(ladder, delta) {
  const it = item(), level = Math.max(1, Math.min(LADDERS[ladder].levels.length, it.level + delta));
  state.program.levels[ladder] = level; build(); save();
  if (timer && !timer.saving) run(state.selected); else render();
}

/* ---------- render ---------- */
function renderMove() {
  const it = item(), i = state.selected, n = doneCount(i), many = it.sets > 8;
  $('move').innerHTML = `<div class="move-top"><span>${it.optional ? 'Optional move' : `Move ${i + 1} of ${session.items.filter((x) => !x.optional).length}`}</span></div><h2>${esc(it.name)}</h2><p class="target">${esc(it.timer ? it.target : it.sets > 1 ? `${it.sets} sets of ${it.target}` : it.target)}</p>
    <div class="sets ${many ? 'many' : ''}" role="group" aria-label="Sets">${Array.from({ length: it.sets }, (_, j) => `<button class="set" data-set="${j}" aria-pressed="${isDone(i, j)}" aria-label="${esc(it.pipName || 'Set')} ${j + 1}">${j + 1}</button>`).join('')}</div>
    <p class="set-hint">${n === it.sets ? 'All done.' : it.sets === 1 ? 'Ticks off when the clock runs out, or tap it.' : `${esc(it.pipName || 'Set')}s tick off as the clock runs. You can also tap them.`}</p>
    ${it.how ? `<p class="how">${esc(it.how)}</p>` : ''}
    ${it.circuit ? `<ol class="circuit">${it.circuit.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>` : ''}
    ${it.cues.length ? `<ul class="cues">${it.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${it.ladder ? `<div class="level"><span>Version ${it.level} of ${LADDERS[it.ladder].levels.length}</span><button class="btn sm" data-level="-1" ${it.level === 1 ? 'disabled' : ''}>Easier version</button><button class="btn sm" data-level="1" ${it.level === LADDERS[it.ladder].levels.length ? 'disabled' : ''}>Harder version</button></div>` : ''}
    ${it.test ? `<form class="result"><label for="result">Your total ${esc(TEST.unit)}<input id="result" type="number" inputmode="numeric" min="0" max="400" value="${esc(state.results[it.test] || '')}"></label></form>` : ''}
    ${n === it.sets && !timer && nextMove() !== undefined ? '<button class="btn primary next-move" data-next>Next move</button>' : ''}`;
}
$('move').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.set) toggleSet(Number(b.dataset.set));
  if (b.dataset.level) setLevel(item().ladder, Number(b.dataset.level));
  if ('next' in b.dataset) advance();
});
$('move').addEventListener('input', (e) => { if (e.target.id === 'result') { state.results[item().test] = Math.max(0, Math.min(400, Math.round(Number(e.target.value) || 0))); save(); } });
$('move').addEventListener('submit', (e) => { e.preventDefault(); document.activeElement?.blur(); });

function render() {
  const { week, cycle } = state.program, done = doneInWeek(state.history, cycle, week), n = totalDone(), on = active(), pct = Math.round(n / session.sets * 100);
  document.body.classList.toggle('in-session', on && !hidden);
  $('week-label').textContent = `Week ${week} of ${WEEKS}`; $('week-note').textContent = weekNote(week).tag;
  $('week-prev').disabled = week === 1; $('week-next').disabled = week === WEEKS;
  $('session-name').textContent = session.name; $('session-intent').textContent = session.intent;
  $('session-tabs').innerHTML = Object.entries(SESSIONS).map(([c, s]) => `<button class="tab ${done.has(c) ? 'done' : ''}" data-day="${c}" aria-pressed="${c === state.day}"><strong>${esc(s.name)}</strong><span>${done.has(c) ? 'Done' : esc(s.day)}</span></button>`).join('');
  $('begin').textContent = on ? 'Back to your session' : 'Start session'; $('session-facts').textContent = `About ${session.minutes} minutes`;
  $('session-arc').style.strokeDashoffset = String(100 - (on ? pct : 0)); $('bell-caption').textContent = `${BELL_KG} kilogram kettlebell. ${pct}% of this session is done.`;
  $('session-bar').hidden = !on; $('progress-count').textContent = `${n}/${session.sets}`; $('pause').textContent = state.runSince ? 'Pause' : 'Resume'; $('leave').textContent = hidden ? 'Hide full page' : 'Show full page';
  $('progress').setAttribute('aria-valuenow', pct); $('progress').firstElementChild.style.width = `${pct}%`;
  $('move-list').innerHTML = session.items.map((it, i) => { const d = doneCount(i), full = d === it.sets; return `<li><button class="move-row ${full ? 'complete' : ''}" data-move="${i}" ${i === state.selected ? 'aria-current="step"' : ''}><span class="dot">${full ? '✓' : it.optional ? '+' : i + 1}</span><span><strong>${esc(it.name)}</strong><small>${it.optional ? 'Optional, ' : ''}${esc(it.timer || it.sets === 1 ? it.target : `${it.sets} × ${it.target}`)}</small></span><span class="count num">${d}/${it.sets}</span></button></li>`; }).join('');
  renderMove(); renderTimer(); renderWeeks();
}
function renderWeeks() {
  const { week, cycle } = state.program, codes = Object.keys(SESSIONS).filter((c) => !SESSIONS[c].optional), note = weekNote(week);
  $('week-summary').textContent = `Week ${week}: ${note.text}`;
  $('weeks').innerHTML = Array.from({ length: WEEKS }, (_, k) => { const w = k + 1, d = doneInWeek(state.history, cycle, w), h = Math.round(14 + weekNote(w).load * 26); return `<button class="week" data-goto="${w}" ${w === week ? 'aria-current="true"' : ''} aria-label="Week ${w}, ${d.size} sessions done"><span class="cells">${codes.map((c) => `<i class="${d.has(c) ? 'done' : ''}" style="height:${h}px"></i>`).join('')}</span><span class="n">${w}</span></button>`; }).join('');
  const r = benchmarkResults(state.history)[TEST.key], best = r?.best.value || 0, pos = (v) => Math.min(100, v / TEST.max * 100);
  $('tests').innerHTML = `<div class="test card"><strong>${esc(TEST.name)}</strong><span class="val num">${best ? best : ''}</span><div class="scale"><i style="width:${pos(best)}%"></i>${TEST.targets.map((t) => `<b style="left:${pos(t)}%"></b>`).join('')}</div><p>${r ? (r.all.length > 1 ? `First test ${r.first.value}, latest ${r.latest.value}. ` : '') + (best >= TEST.targets.at(-1) ? 'You passed the top target.' : `Next target: ${TEST.targets.find((t) => t > best)}.`) : `Your first test is in week ${TEST.weeks[0]}. Targets: ${TEST.targets.join(', ')}.`}</p></div>`;
}

/* ---------- logbook ---------- */
const dayKey = (d) => d.toLocaleDateString('en-CA');
const entryDate = (h) => { const v = h.date || h.createdAt; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v || Date.now()); };
const sorted = () => state.history.slice().sort((a, b) => String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || '')));
const span = (ms) => { const m = Math.round((ms || 0) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
function renderLog() {
  const list = sorted(), days = new Set(list.map((h) => dayKey(entryDate(h)))), today = new Date(); today.setHours(12, 0, 0, 0);
  let streak = 0; const cur = new Date(today); if (!days.has(dayKey(cur))) cur.setDate(cur.getDate() - 1); while (days.has(dayKey(cur))) { streak++; cur.setDate(cur.getDate() - 1); }
  $('log-metrics').innerHTML = [['Workouts', list.length], ['Sets', list.reduce((t, h) => t + (h.completed || 0), 0)], ['Training time', span(list.reduce((t, h) => t + (h.ms || 0), 0))], ['Day streak', streak]].map(([k, v]) => `<div class="log-metric"><strong>${esc(v)}</strong><span>${k}</span></div>`).join('');
  $('log-days').innerHTML = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 6 + i); return `<div class="log-day ${days.has(dayKey(d)) ? 'trained' : ''}">${d.toLocaleDateString('en-US', { weekday: 'short' })}<b>${d.getDate()}</b></div>`; }).join('');
  const box = $('log-entries');
  if (!list.length) { box.innerHTML = '<p class="empty">No sessions yet. Your first one shows up here when you finish it.</p>'; return; }
  box.innerHTML = list.map((h, i) => {
    const rows = Array.isArray(h.exerciseLog) ? h.exerciseLog : [];
    return `<details class="log-entry" data-i="${i}"><summary><time>${entryDate(h).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time><strong>${esc(entryTitle(h))}</strong><small>${esc(span(h.ms))}</small></summary><div class="log-details">${rows.length ? `<table><thead><tr><th>Move</th><th>Sets</th><th>Target</th></tr></thead><tbody>${rows.map((e) => `<tr><td>${esc(e.name)}</td><td>${esc(e.completed)}/${esc(e.sets)}</td><td>${esc(e.result ? `${e.result} logged` : e.target)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">This older session has no exercise details.</p>'}
      <label for="note-${i}">Notes</label><textarea id="note-${i}" maxlength="2000">${esc(h.note || '')}</textarea><label for="effort-${i}">How hard was it? (1 to 10)</label><select id="effort-${i}"><option value="">Not rated</option>${Array.from({ length: 10 }, (_, j) => `<option ${String(h.effort || '') === String(j + 1) ? 'selected' : ''}>${j + 1}</option>`).join('')}</select><button class="btn sm" data-save>Save notes</button></div></details>`;
  }).join('');
}
$('log-entries').addEventListener('click', (e) => { if (!e.target.closest('[data-save]')) return; const i = Number(e.target.closest('.log-entry').dataset.i), h = sorted()[i]; h.note = $(`note-${i}`).value; h.effort = $(`effort-${i}`).value; save(); toast('Notes saved.'); });
$('logbook-export').onclick = () => {
  const rows = [['Date', 'Workout', 'Week', 'Minutes', 'Sets completed', 'Sets planned', 'Kettlebell reps', 'Difficulty', 'Notes', 'Moves'], ...sorted().map((h) => [h.date || '', entryTitle(h), h.week || '', Math.round((h.ms || 0) / 60000), h.completed || 0, h.total || 0, h.kettlebellReps || 0, h.effort || '', h.note || '', (h.exerciseLog || []).map((x) => `${x.name}: ${x.completed}/${x.sets} (${x.result || x.target})`).join('; ')])];
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'agila-strength-logbook.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('clear-history').onclick = () => { if (confirm('Clear the workout history on this device? If you are signed in, your synced history can come back.')) { state.history = []; save(); render(); renderLog(); } };

/* ---------- wiring ---------- */
$('begin').onclick = () => { if (active()) { hidden = false; render(); window.scrollTo({ top: 0, behavior: 'instant' }); } else run(); };
$('session-tabs').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) choose(b.dataset.day); };
$('week-prev').onclick = () => goWeek(state.program.week - 1); $('week-next').onclick = () => goWeek(state.program.week + 1);
$('weeks').onclick = (e) => { const b = e.target.closest('[data-goto]'); if (b) goWeek(Number(b.dataset.goto)); };
$('move-list').onclick = (e) => { const b = e.target.closest('[data-move]'); if (b) { select(Number(b.dataset.move)); if ($('stage').getBoundingClientRect().top < 0) $('workout').scrollIntoView({ block: 'start', behavior: 'instant' }); } };
$('leave').onclick = () => { hidden = !hidden; render(); };
$('pause').onclick = () => setRunning(!state.runSince);
$('finish').onclick = () => finish();
document.querySelectorAll('[data-reset]').forEach((b) => { b.onclick = restart; });
document.querySelectorAll('[data-test-bell]').forEach((b) => { b.onclick = () => RingBell.play('end'); });
$('timer-toggle').onclick = toggleTimer; $('timer-skip').onclick = skip; $('less').onclick = () => nudge(-15); $('more').onclick = () => nudge(15);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (timer?.since) RingBell.unlock(); tick(); stayAwake(); } });
window.addEventListener('iron-dominion-history-synced', () => { const h = read().history; if (!Array.isArray(h)) return; const fresh = !state.history.some((x) => x.program >= 2); state = migrateState({ ...state, history: h, program: fresh && !active() ? undefined : state.program }); if (!active()) { if (fresh) state.day = nextSession(state.history, state.program); build(); } render(); renderLog(); });

$('method').innerHTML = METHOD;
build(); save(); render(); renderLog(); stayAwake(); setInterval(tick, 200);
