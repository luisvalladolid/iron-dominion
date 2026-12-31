/* Training page: today's session, the current move, one timer, and the logbook. */
import {
  BELL_KG, blockSeconds, LADDERS, METHOD, SESSIONS, TEST, WEEKS, benchmarkResults, buildSession, doneInWeek, entryTitle, latestBench,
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

let session, timer = null, restLeft = 90, hidden = false;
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

/* ---------- timer ---------- */
let audio, wake;
function beep(freq = 880, length = 0.14, times = 1) {
  if (!$('sound').checked) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    for (let i = 0; i < times; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.2;
      o.type = 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length + 0.02);
    }
  } catch { /* no audio on this device */ }
}
const stayAwake = async (on) => { try { if (on && !wake && 'wakeLock' in navigator) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } else if (!on) { await wake?.release(); wake = null; } } catch { wake = null; } };
const position = () => timer.offset + (timer.since ? (Date.now() - timer.since) / 1000 : 0);

function startTimer(list, meta) { timer = { list, ...meta, offset: 0, since: Date.now(), seen: 0, last: null }; stayAwake(true); beep(list[0].k === 'work' ? 980 : 520); renderTimer(); }
const startRest = (sec = restLeft) => startTimer([{ k: 'rest', s: Math.max(1, sec), label: 'Rest', sub: '' }], { rest: true });
function clearTimer() { timer = null; restLeft = item().rest || 60; stayAwake(false); renderTimer(); }
function toggleTimer() {
  if (timer) {
    if (timer.since) { timer.offset = position(); timer.since = null; stayAwake(false); } else { timer.since = Date.now(); stayAwake(true); }
    renderTimer(); return;
  }
  const it = item();
  if (!it.timer) { startRest(); return; }
  if (!active()) begin();
  let from = 0; while (from < it.sets && isDone(state.selected, from)) from++;
  if (from >= it.sets) from = 0;
  startTimer(segments(it, from), { index: state.selected });
}
function tick() {
  $('elapsed').textContent = clock(Math.floor(elapsed() / 1000));
  if (!timer?.since) return;
  const at = segmentAt(timer.list, position()), end = Math.min(at.i, timer.list.length);
  // Catch up on every segment that ended, including while the phone was locked.
  let ticked = false;
  for (; timer.seen < end; timer.seen++) { const s = timer.list[timer.seen]; if (s.pip !== undefined && timer.index !== undefined) { state.checked[`${timer.index}-${s.pip}`] = true; ticked = true; } }
  if (ticked) { save(); render(); }
  if (at.done) {
    const wasRest = timer.rest, index = timer.index;
    beep(wasRest ? 980 : 740, 0.3, wasRest ? 2 : 3); navigator.vibrate?.(wasRest ? 200 : [200, 100, 200]);
    clearTimer(); toast(wasRest ? 'Rest is over. Next set.' : `${session.items[index]?.name || 'Block'} done.`); render(); return;
  }
  const key = at.i, left = Math.ceil(at.left);
  if (timer.last && timer.last.i !== key) { const k = timer.list[at.i].k; beep(k === 'work' ? 980 : 520, 0.32, k === 'work' ? 1 : 2); navigator.vibrate?.(120); }
  else if (timer.last && left !== timer.last.left && left <= 3) beep(700, 0.09);
  timer.last = { i: key, left };
  renderTimer();
}
function renderTimer() {
  const box = $('timer'), it = item();
  box.dataset.on = String(!!timer?.since); $('auto-rest').closest('label').hidden = !!it.timer;
  const plain = !timer || timer.rest;
  $('less').hidden = $('more').hidden = !plain; $('timer-skip').hidden = !timer; $('timer-skip').textContent = timer?.rest ? 'Skip rest' : 'Stop';
  if (!timer) {
    const block = it.timer;
    box.dataset.kind = block ? 'work' : 'rest';
    $('timer-label').textContent = block ? 'Timed block' : 'Rest';
    $('timer-clock').textContent = clock(block ? blockSeconds(it) : restLeft);
    $('timer-sub').textContent = '';
    $('timer-fill').style.transform = 'scaleX(1)'; $('timer-toggle').textContent = block ? (doneCount(state.selected) && doneCount(state.selected) < it.sets ? 'Resume block' : 'Start block') : 'Start rest';
    if (block) $('less').hidden = $('more').hidden = true;
    return;
  }
  const at = segmentAt(timer.list, position()), s = timer.list[Math.min(at.i, timer.list.length - 1)];
  box.dataset.kind = s.k; $('timer-label').textContent = s.label; $('timer-sub').textContent = s.sub || (timer.list[at.i + 1] ? `Next: ${timer.list[at.i + 1].label}` : '');
  $('timer-clock').textContent = clock(at.left); $('timer-fill').style.transform = `scaleX(${Math.max(0, at.left / s.s)})`;
  $('timer-toggle').textContent = timer.since ? 'Pause' : 'Resume';
}

/* ---------- session ---------- */
function begin() {
  if (active()) return;
  Object.assign(state, { startedAt: Date.now(), runSince: Date.now(), elapsedBefore: 0, finished: false });
  hidden = false; $('summary').hidden = true; save(); render(); window.scrollTo({ top: 0, behavior: 'instant' }); $('workout').focus({ preventScroll: true });
}
function resetSession(day = state.day) {
  Object.assign(state, { day, startedAt: null, runSince: null, elapsedBefore: 0, finished: false, checked: {}, results: {}, selected: 0 });
  timer = null; stayAwake(false); build(); restLeft = item().rest || 60; save(); render();
}
function leaveUnfinished() { return !active() || !anyDone() || confirm('You have an unfinished session. Drop it?'); }
function choose(day) { if (day === state.day && !state.finished) return; if (leaveUnfinished()) { $('summary').hidden = true; resetSession(day); } }
function goWeek(week) { if (week < 1 || week > WEEKS || week === state.program.week || !leaveUnfinished()) return; state.program.week = week; $('summary').hidden = true; resetSession(nextSession(state.history, state.program)); }
function finish() {
  const done = totalDone();
  if (!anyDone()) { if (confirm('Nothing is logged yet. End this session without saving?')) resetSession(); return; }
  if (done < session.sets && !confirm(`${done} of ${session.sets} sets are done. Finish and save?`)) return;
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
function select(i) { if (timer && !timer.rest && i !== state.selected) { if (timer.since && !confirm('Stop the running block?')) return; timer = null; stayAwake(false); } state.selected = i; if (!timer) restLeft = item().rest || 60; save(); render(); }
function toggleSet(j) {
  if (!active()) begin();
  const i = state.selected, k = `${i}-${j}`, was = !!state.checked[k];
  if (was) delete state.checked[k]; else state.checked[k] = true;
  save();
  const it = item(), all = doneCount(i) === it.sets, last = totalDone() === session.sets;
  if (!was && !it.timer && $('auto-rest').checked && !last) { restLeft = it.rest; startRest(it.rest); }
  render(); $('move').querySelectorAll('.set')[j]?.focus({ preventScroll: true });
  if (!was && !it.optional && all && last) toast('That was the last set. Finish to save it.');
}
function setLevel(ladder, delta) {
  const it = item(), level = Math.max(1, Math.min(LADDERS[ladder].levels.length, it.level + delta));
  state.program.levels[ladder] = level; build(); save(); render();
}

/* ---------- render ---------- */
function renderMove() {
  const it = item(), i = state.selected, n = doneCount(i), many = it.sets > 8;
  $('move').innerHTML = `<div class="move-top"><span>${it.optional ? 'Optional move' : `Move ${i + 1} of ${session.items.filter((x) => !x.optional).length}`}</span></div><h2>${esc(it.name)}</h2><p class="target">${esc(it.timer ? it.target : it.sets > 1 ? `${it.sets} sets of ${it.target}` : it.target)}</p>
    <div class="sets ${many ? 'many' : ''}" role="group" aria-label="Sets">${Array.from({ length: it.sets }, (_, j) => `<button class="set" data-set="${j}" aria-pressed="${isDone(i, j)}" aria-label="${esc(it.pipName || 'Set')} ${j + 1}">${j + 1}</button>`).join('')}</div>
    <p class="set-hint">${n === it.sets ? 'All done.' : it.timer ? (it.sets === 1 ? 'Ticks off when the clock runs out, or tap it.' : `${esc(it.pipName)}s tick off as the clock runs. You can also tap them.`) : 'Tap a set when you finish it.'}</p>
    ${it.how ? `<p class="how">${esc(it.how)}</p>` : ''}
    ${it.circuit ? `<ol class="circuit">${it.circuit.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>` : ''}
    ${it.cues.length ? `<ul class="cues">${it.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${it.ladder ? `<div class="level"><span>Version ${it.level} of ${LADDERS[it.ladder].levels.length}</span><button class="btn sm" data-level="-1" ${it.level === 1 ? 'disabled' : ''}>Easier version</button><button class="btn sm" data-level="1" ${it.level === LADDERS[it.ladder].levels.length ? 'disabled' : ''}>Harder version</button></div>` : ''}
    ${it.test ? `<form class="result"><label for="result">Your total ${esc(TEST.unit)}<input id="result" type="number" inputmode="numeric" min="0" max="400" value="${esc(state.results[it.test] || '')}"></label></form>` : ''}
    ${n === it.sets && nextMove() !== undefined ? '<button class="btn primary next-move" data-next>Next move</button>' : ''}`;
}
$('move').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.set) toggleSet(Number(b.dataset.set));
  if (b.dataset.level) setLevel(item().ladder, Number(b.dataset.level));
  if ('next' in b.dataset) { select(nextMove() ?? state.selected); $('workout').scrollIntoView({ block: 'start', behavior: 'instant' }); }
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
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'iron-dominion-logbook.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('clear-history').onclick = () => { if (confirm('Clear the workout history on this device? If you are signed in, your synced history can come back.')) { state.history = []; save(); render(); renderLog(); } };

/* ---------- wiring ---------- */
$('begin').onclick = () => { if (active()) { hidden = false; render(); window.scrollTo({ top: 0, behavior: 'instant' }); } else begin(); };
$('session-tabs').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) choose(b.dataset.day); };
$('week-prev').onclick = () => goWeek(state.program.week - 1); $('week-next').onclick = () => goWeek(state.program.week + 1);
$('weeks').onclick = (e) => { const b = e.target.closest('[data-goto]'); if (b) goWeek(Number(b.dataset.goto)); };
$('move-list').onclick = (e) => { const b = e.target.closest('[data-move]'); if (b) { select(Number(b.dataset.move)); if ($('stage').getBoundingClientRect().top < 0) $('workout').scrollIntoView({ block: 'start', behavior: 'instant' }); } };
$('leave').onclick = () => { hidden = !hidden; render(); };
$('pause').onclick = () => { if (state.runSince) { state.elapsedBefore = elapsed(); state.runSince = null; if (timer?.since) toggleTimer(); } else state.runSince = Date.now(); save(); render(); };
$('finish').onclick = finish;
$('timer-toggle').onclick = toggleTimer; $('timer-skip').onclick = () => { clearTimer(); render(); };
const nudge = (d) => { if (timer?.rest) { const left = segmentAt(timer.list, position()).left + d; if (left <= 0) clearTimer(); else { timer.list[0].s = Math.max(timer.list[0].s, left); timer.offset = timer.list[0].s - left; if (timer.since) timer.since = Date.now(); renderTimer(); } } else { restLeft = Math.max(15, restLeft + d); renderTimer(); } };
$('less').onclick = () => nudge(-15); $('more').onclick = () => nudge(15);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (timer?.since) stayAwake(true); } });
window.addEventListener('iron-dominion-history-synced', () => { const h = read().history; if (!Array.isArray(h)) return; const fresh = !state.history.some((x) => x.program >= 2); state = migrateState({ ...state, history: h, program: fresh && !active() ? undefined : state.program }); if (!active()) { if (fresh) state.day = nextSession(state.history, state.program); build(); } render(); renderLog(); });

$('method').innerHTML = METHOD;
build(); restLeft = item().rest || 60; save(); render(); renderLog(); setInterval(tick, 200);
