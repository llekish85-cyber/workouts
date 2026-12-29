import { EXERCISES, GROUPS, getExercise } from './exercises.js?v=2026.12.29-3';
import { parseNumber, formatNumber, summarizeEntry, entriesFromTemplate, workoutTonnage, FEELINGS, MAX_COMMENT_LENGTH } from './model.js?v=2026.12.29-3';
import { TEMPLATES } from './templates.js?v=2026.12.29-3';
import { parseDays, nextPlannedDate, plannedDates, formatPlanned } from './schedule.js?v=2026.12.29-3';
import { PROGRAMS, getProgram, nextSession, entriesFromProgram, sessionOf, parseActives, afterStart, KINDS } from './programs.js?v=2026.12.29-3';
import { historyFor, prevHint, findRecords, exerciseSeries, exercisesWithData } from './progress.js?v=2026.12.29-3';
import { lineChart } from './chart.js?v=2026.12.29-3';
import { monthGrid, monthTitle, workoutsOnDays } from './calendar.js?v=2026.12.29-3';
import { createStorage, pickBackend } from './storage.js?v=2026.12.29-3';
import { VERSION } from './version.js?v=2026.12.29-3';
import { createOfflineStore } from './offline.js?v=2026.12.29-3';
import { initVk } from './vk.js?v=2026.12.29-3';
import { BW_MONTHS, monthOf, monthsBack, withEntry, bwSeries, parseBodyWeight } from './bodyweight.js?v=2026.12.29-3';

const tg = window.Telegram?.WebApp;
const inTg = Boolean(tg?.initData);
const app = document.getElementById('app');
// VK Mini App: same app, storage in VK (each user has their own data).
let vk = null;
try { vk = await initVk(); } catch (e) {
  app.innerHTML = '<div class="error">Не удалось подключиться к ВКонтакте. Закройте и откройте приложение ещё раз.</div>';
  throw e;
}
const inVk = Boolean(vk);
const storage = createStorage(pickBackend(vk));
const store = createOfflineStore(storage);
let offline = false;
let onHistory = false;
const fileInput = document.getElementById('import-file');

if (inTg) {
  document.documentElement.classList.add('tg');
  tg.ready();
  tg.expand();
}

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function formatDate(d) {
  const dt = new Date(d + 'T00:00:00');
  const date = dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.?$/, '');
  const wd = dt.toLocaleDateString('ru-RU', { weekday: 'short' });
  return `${date}, ${wd}`;
}

const alertMsg = (msg) => new Promise((res) => (inTg ? tg.showAlert(msg, res) : (alert(msg), res())));
const confirmMsg = (msg) => new Promise((res) => (inTg ? tg.showConfirm(msg, res) : res(confirm(msg))));

// Native Telegram buttons, with a single active handler each.
let mainHandler = null;
let backHandler = null;
function setMainButton(text, handler) {
  if (!inTg) return;
  if (mainHandler) tg.MainButton.offClick(mainHandler);
  mainHandler = handler;
  if (handler) { tg.MainButton.setText(text); tg.MainButton.onClick(handler); tg.MainButton.show(); }
  else tg.MainButton.hide();
}
function setBackButton(handler) {
  if (!inTg) return;
  if (backHandler) tg.BackButton.offClick(backHandler);
  backHandler = handler;
  if (handler) { tg.BackButton.onClick(handler); tg.BackButton.show(); } else tg.BackButton.hide();
}

// Protect an unfinished workout: confirm on close, no swipe-to-close while editing.
function setEditingGuards(on) {
  if (!inTg) return;
  try {
    if (tg.isVersionAtLeast('6.2')) on ? tg.enableClosingConfirmation() : tg.disableClosingConfirmation();
    if (tg.isVersionAtLeast('7.7')) on ? tg.disableVerticalSwipes() : tg.enableVerticalSwipes();
  } catch { /* old client */ }
}

// ---------- state ----------
let workouts = [];
let draft = null;      // { id?, d, e: [{ x, s: [[str, str]] }] } — inputs kept as strings
let snapshot = '';
let saving = false;
let progressBack = () => showHistory();
let tab = 'list';
let trainDays = []; // weekdays 1..7 from settings
let actives = parseActives(''); // { kind: { id, start } } (setting 'programs')
const now = new Date();
let calMonth = { y: now.getFullYear(), m: now.getMonth() };
let calSelected = null;

// Unfinished workout survives app close / reload (device-local).
const DRAFT_KEY = 'draft_v1';
function persistDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ draft, snapshot })); } catch { /* ignore */ }
}
function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}
function loadDraft() {
  try {
    const v = JSON.parse(localStorage.getItem(DRAFT_KEY));
    return v?.draft && Array.isArray(v.draft.e) ? v : null;
  } catch { return null; }
}

// ---------- history screen ----------
async function showHistory() {
  draft = null;
  clearDraft();
  setEditingGuards(false);
  setBackButton(null);
  setMainButton('+ Новая тренировка', () => openEditor());
  app.innerHTML = '<div class="empty">Загрузка…</div>';
  onHistory = true;
  const [r, daysText, progText] = await Promise.all([store.list(), store.getSetting('days'), store.getSetting('programs')]);
  ({ workouts, offline } = r);
  trainDays = parseDays(daysText);
  actives = parseActives(progText);
  if (!onHistory) return; // user moved on while loading
  renderHistory();
  trySync();
  tagLegacy();
}

// One-off: workouts saved via «+ Занятие…» before programs existed get their program mark.
let tagged = false;
async function tagLegacy() {
  if (tagged || offline) return;
  tagged = true;
  const prog = PROGRAMS[0];
  const todo = workouts.filter((w) => !w.p && !w.pending && sessionOf(prog, w));
  if (!todo.length) return;
  for (const w of todo) {
    const { id, pending, ...rest } = w;
    try { await store.save({ ...rest, p: prog.id, n: sessionOf(prog, w) }, id); } catch { return; }
  }
  if (!onHistory) return;
  ({ workouts, offline } = await store.list());
  if (onHistory) renderHistory();
}

const activePrograms = () => Object.values(actives).map((a) => getProgram(a.id));
const isActive = (p) => actives[p.kind]?.id === p.id;

// Workouts that count for a program: for an active one — only since its start.
const forProgram = (program, list) => (isActive(program) ? afterStart(list, actives[program.kind].start) : list);

function nextHtml() {
  const today = todayStr();
  return activePrograms().map((prog) => {
    const mine = forProgram(prog, workouts);
    const sess = nextSession(prog, mine);
    const doneToday = mine.some((w) => w.d === today && sessionOf(prog, w));
    const date = nextPlannedDate(trainDays, today, doneToday);
    return `<button class="card next" data-act="next" data-p="${esc(prog.id)}">
      <span class="next-title">▶ Следующая: ${esc(sess.name)}${date ? ` · ${esc(formatPlanned(date, today))}` : ''}</span>
      <span class="next-sub">${esc(prog.name)}</span>
    </button>`;
  }).join('');
}

// ---------- sending workouts saved without connection ----------
let syncing = false;
let syncAgain = false;
async function trySync() {
  if (syncing) { syncAgain = true; return; }
  if (!store.pendingCount() && !(offline && onHistory)) return;
  syncing = true;
  try {
    do {
      syncAgain = false;
      const before = store.pendingCount();
      const left = before ? await store.sync() : 0;
      if (onHistory && (left < before || offline)) {
        const r = await store.list();
        // Re-render only when something changed, so an open form isn't reset every 30 s.
        if (onHistory && (left < before || !r.offline)) {
          ({ workouts, offline } = r);
          renderHistory();
        }
      }
    } while (syncAgain);
  } finally {
    syncing = false;
  }
}
window.addEventListener('online', trySync);
setInterval(trySync, 30000);

const fmtKg = (t) => `${(Math.round(t * 10) / 10).toLocaleString('ru-RU')} кг`;

function cardHtml(w) {
  const ton = workoutTonnage(w);
  const feel = w.f ? FEELINGS[w.f - 1] : null;
  const fb = feel || w.c
    ? `<div class="line fb">${feel ? `${feel.emoji} ${esc(feel.name)}` : ''}${feel && w.c ? ' — ' : ''}${w.c ? esc(w.c) : ''}</div>`
    : '';
  return `
    <div class="card workout" data-id="${esc(w.id)}">
      <div class="date"><span>${esc(formatDate(w.d))}${w.pending ? ' <span class="pending" title="Сохранено на телефоне, отправится при появлении интернета">⏳ не отправлено</span>' : ''}</span>${ton > 0 ? `<span class="card-ton">${fmtKg(ton)}</span>` : ''}</div>
      ${w.p ? `<div class="line prog">📋 ${esc(programLabel(w))}</div>` : ''}
      ${w.e.map((en) => `<div class="line"><b>${esc(getExercise(en.x).name)}</b> — ${esc(summarizeEntry(en))}</div>`).join('')}
      ${fb}
    </div>`;
}

function calendarHtml() {
  const { y, m } = calMonth;
  const days = workoutsOnDays(workouts);
  const doneToday = activePrograms().some((prog) => forProgram(prog, workouts).some((w) => w.d === todayStr() && sessionOf(prog, w)));
  const planned = plannedDates(trainDays, y, m, todayStr(), new Set(days.keys()), doneToday);
  const today = todayStr();
  const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
  const count = workouts.filter((w) => w.d.startsWith(ym)).length;
  const cells = monthGrid(y, m).flat().map((day) => {
    if (!day) return '<span class="cal-cell empty"></span>';
    const d = `${ym}-${String(day).padStart(2, '0')}`;
    const cls = `cal-cell${days.has(d) ? ' has' : ''}${planned.has(d) ? ' plan' : ''}${d === today ? ' today' : ''}${d === calSelected ? ' sel' : ''}`;
    return days.has(d)
      ? `<button class="${cls}" data-act="cal-day" data-d="${d}">${day}</button>`
      : `<span class="${cls}">${day}</span>`;
  }).join('');
  const selected = calSelected ? workouts.filter((w) => w.d === calSelected) : [];
  return `
    <div class="card">
      <div class="cal-head">
        <button class="icon" data-act="cal-prev" aria-label="Предыдущий месяц">‹</button>
        <span class="cal-title">${monthTitle(y, m)}</span>
        <button class="icon" data-act="cal-next" aria-label="Следующий месяц">›</button>
      </div>
      <div class="cal-grid">
        ${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => `<span class="cal-wd">${d}</span>`).join('')}
        ${cells}
      </div>
      <div class="total">Тренировок в месяце: ${count}</div>
    </div>
    ${selected.map(cardHtml).join('')}`;
}

function renderHistory() {
  const tabs = `
    <div class="tabs">
      <button data-act="tab-list" class="${tab === 'list' ? 'on' : ''}">Тренировки</button>
      <button data-act="tab-cal" class="${tab === 'cal' ? 'on' : ''}">Календарь</button>
    </div>`;
  const listHtml = `
    ${workouts.map(cardHtml).join('') || '<div class="empty">Пока нет тренировок</div>'}
`;
  app.innerHTML = `
    <h1>Тренировки</h1>
    ${offline ? '<div class="offline">Нет связи — показаны сохранённые данные</div>' : ''}
    ${inTg ? '' : '<button class="primary" data-act="new">+ Новая тренировка</button>'}
    <div class="top-links">
      ${workouts.length ? '<button class="link" data-act="progress">📈 Прогресс</button>' : ''}
      <button class="link" data-act="weight">⚖️ Мой вес</button>
      <button class="link" data-act="settings">⚙️ Настройки</button>
    </div>
    ${nextHtml()}
    ${tabs}
    ${tab === 'cal' ? calendarHtml() : listHtml}`;
}

// ---------- editor ----------
function openEditor(id) {
  const src = id ? workouts.find((w) => w.id === id) : null;
  draft = src
    ? { id: src.id, d: src.d, f: src.f, c: src.c, p: src.p, n: src.n, e: src.e.map((en) => ({ x: en.x, s: en.s.map(([a, b]) => [formatNumber(a), String(b)]) })) }
    : { d: todayStr(), e: [] };
  snapshot = JSON.stringify(draft);
  startEditing();
}

function startEditing() {
  onHistory = false;
  persistDraft();
  setEditingGuards(true);
  setBackButton(goBack);
  setMainButton('Сохранить', save);
  renderEditor();
}

function renderEditor(error = '') {
  persistDraft();
  const history = historyFor(workouts, draft.d, draft.id);
  const showPrev = draft.d === todayStr();
  const blocks = draft.e.map((en, i) => {
    const ex = getExercise(en.x);
    const cardio = ex.type === 'cardio';
    const rows = en.s.map(([a, b], j) => `
      <div class="row">
        <span class="n">${j + 1})</span>
        <input inputmode="decimal" data-i="${i}" data-j="${j}" data-k="0" value="${esc(a)}" placeholder="0">
        <span class="u">${cardio ? 'км/ч ×' : 'кг ×'}</span>
        <input inputmode="numeric" data-i="${i}" data-j="${j}" data-k="1" value="${esc(b)}" placeholder="0">
        <span class="u">${cardio ? 'мин' : 'повт'}</span>
        <button class="icon" data-act="del-set" data-i="${i}" data-j="${j}" aria-label="Удалить">×</button>
      </div>`).join('');
    return `
      <div class="card">
        <div class="ex-head"><span>${esc(ex.name)}</span>
          <button class="danger" data-act="del-ex" data-i="${i}">Удалить</button></div>
        ${en.hint ? `<div class="total">${esc(en.hint)}</div>` : ''}
        ${showPrev && prevHint(en.x, history) ? `<div class="total">${esc(prevHint(en.x, history))}</div>` : ''}
        ${rows}
        <button class="link" data-act="add-set" data-i="${i}">${cardio ? '+ отрезок' : '+ подход'}</button>
      </div>`;
  }).join('');
  const options = GROUPS.map((g) => `<optgroup label="${esc(g)}">${EXERCISES.filter((ex) => ex.group === g)
    .map((ex) => `<option value="${esc(ex.id)}">${esc(ex.name)}</option>`).join('')}</optgroup>`).join('');
  app.innerHTML = `
    <h1>${draft.id ? 'Тренировка' : 'Новая тренировка'}</h1>
    ${error ? `<div class="error">${esc(error)}</div>` : ''}
    <div class="card date-row"><input type="date" id="date" value="${esc(draft.d)}" max="${todayStr()}"><span id="tonnage" class="tonnage"></span></div>
    ${draft.p ? `<div class="card prog-label">📋 ${esc(programLabel(draft))}</div>` : ''}
    ${blocks}
    <div class="card">
      <select id="add-tpl"><option value="">+ Занятие…</option>${TEMPLATES.map((t, k) => `<option value="${k}">${esc(t.name)}</option>`).join('')}</select>
    </div>
    <div class="card">
      <select id="add-ex"><option value="">+ Добавить упражнение…</option>${options}</select>
    </div>
    <button class="card pick-prog" data-act="pick-prog">📋 Выбрать программу<span>›</span></button>
    ${inTg ? '' : '<button class="primary" data-act="save">Сохранить</button>'}
    ${draft.id ? '<div class="footer"><button class="link" data-act="repeat">↻ Повторить сегодня</button><button class="danger" data-act="del-workout">Удалить тренировку</button></div>' : ''}
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back">← Назад</button></div>'}`;
  updateTonnage();
}

// ---------- programs screen (from the editor) ----------
function showPrograms() {
  setEditingGuards(true);
  setBackButton(backToEditor);
  setMainButton(null);
  const history = historyFor(workouts, draft.d, draft.id);
  const cur = activePrograms();
  const curHtml = cur.map((p) => {
    const next = nextSession(p, forProgram(p, history));
    return `
      <div class="prog-row active">
        <div class="prog-name">✅ ${esc(p.name)}</div>
        <div class="total">${esc(KINDS[p.kind])} · дальше: ${esc(next.name)}</div>
        <div class="prog-btns">
          <button class="primary small" data-act="prog-next" data-p="${esc(p.id)}">▶ ${esc(next.name)}</button>
          <button class="link" data-act="prog-start" data-p="${esc(p.id)}">Начать сначала</button>
        </div>
      </div>`;
  }).join('');
  const others = Object.entries(KINDS).map(([kind, label]) => {
    const list = PROGRAMS.filter((p) => p.kind === kind && !isActive(p));
    if (!list.length) return '';
    const busy = actives[kind] && getProgram(actives[kind].id);
    return `<div class="prog-kind">${esc(label)}</div>` + list.map((p) => `
      <div class="prog-row">
        <div class="prog-name">${esc(p.name)}</div>
        <div class="total">${p.sessions.map((x) => esc(x.name)).join(' · ')}${busy ? ` — заменит «${esc(busy.name)}»` : ''}</div>
        <div class="prog-btns"><button class="link" data-act="prog-start" data-p="${esc(p.id)}">Старт с первого занятия</button></div>
      </div>`).join('');
  }).join('');
  app.innerHTML = `
    <h1>Программы</h1>
    <div class="card"><div class="chart-title">Текущие</div>${curHtml || '<div class="total">Пока нет активной программы</div>'}</div>
    ${others ? `<div class="card"><div class="chart-title">Выбрать ещё программу</div>${others}</div>` : ''}
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="to-editor">← К тренировке</button></div>'}`;
}

function backToEditor() {
  setBackButton(goBack);
  setMainButton('Сохранить', save);
  renderEditor();
}

// The workout belongs to one program session: replace what's already in it (after asking).
async function takeSession(program, question) {
  const filled = draft.e.length > 0;
  const q = question ? `${question}${filled ? ' Упражнения, которые уже в тренировке, заменятся.' : ''}`
    : filled ? `В тренировке уже есть упражнения. Заменить их на «${nextSession(program, forProgram(program, historyFor(workouts, draft.d, draft.id))).name}»?` : '';
  if (q && !(await confirmMsg(q))) return false;
  draft.e = [];
  return true;
}

async function nextFromProgram(id) {
  const program = getProgram(id);
  if (!(await takeSession(program))) return;
  applyProgram(program);
  backToEditor();
}

async function startProgram(id) {
  const program = getProgram(id);
  const current = actives[program.kind] && getProgram(actives[program.kind].id);
  const tail = 'Начнём с Занятия 1, веса впишешь заново.';
  const q = current?.id === id
    ? `Начать «${program.name}» сначала? ${tail}`
    : current
      ? `Начать новую программу «${program.name}»? Она заменит «${current.name}». ${tail}`
      : `Начать новую программу «${program.name}»? ${tail}`;
  if (!(await takeSession(program, q))) return;
  const skip = workouts.filter((w) => w.d === draft.d && w.id !== draft.id).map((w) => w.id);
  actives = { ...actives, [program.kind]: { id, start: { d: draft.d, skip } } };
  applyProgram(program);
  backToEditor();
  await store.setSetting('programs', JSON.stringify(actives));
}

function applyProgram(program) {
  const history = forProgram(program, historyFor(workouts, draft.d, draft.id));
  const session = nextSession(program, history);
  draft.p = program.id;
  draft.n = session.id;
  draft.e.push(...entriesFromProgram(program, session, history));
}

function programLabel(w) {
  const p = getProgram(w.p);
  if (!p) return 'Программа';
  const s = p.sessions.find((x) => x.id === w.n);
  return s ? `${p.name} · ${s.name}` : p.name;
}

function updateTonnage() {
  const el = document.getElementById('tonnage');
  if (!el) return;
  const hasStrength = draft.e.some((en) => getExercise(en.x).type !== 'cardio');
  const t = Math.round(workoutTonnage(draftToWorkout()) * 10) / 10;
  el.textContent = hasStrength ? `Тоннаж: ${t.toLocaleString('ru-RU')} кг` : '';
}

function draftToWorkout() {
  return { d: draft.d, f: draft.f, c: draft.c, p: draft.p, n: draft.n, e: draft.e.map((en) => ({ x: en.x, s: en.s.map(([a, b]) => [parseNumber(a), parseNumber(b)]) })) };
}

async function save() {
  if (saving) return;
  saving = true;
  if (inTg) tg.MainButton.showProgress();
  try {
    const workout = draftToWorkout();
    const records = findRecords(workout, historyFor(workouts, workout.d, draft.id));
    const { id, queued } = await store.save(workout, draft.id);
    showFeedback(id, workout, records, queued);
  } catch (err) {
    renderEditor(err.message ?? String(err));
    window.scrollTo(0, 0);
  } finally {
    saving = false;
    if (inTg) tg.MainButton.hideProgress();
  }
}

async function goBack() {
  if (JSON.stringify(draft) !== snapshot && !(await confirmMsg('Выйти без сохранения?'))) return;
  showHistory();
}

async function deleteWorkout() {
  if (!(await confirmMsg('Удалить эту тренировку?'))) return;
  try {
    await store.remove(draft.id);
    showHistory();
  } catch (err) {
    renderEditor(`Не удалось удалить: ${err}`);
  }
}

function repeatToday() {
  draft = { d: todayStr(), e: draft.e.map((en) => ({ x: en.x, s: en.s.map((set) => [...set]) })) };
  snapshot = '';
  startEditing();
}

// ---------- after save: feeling + comment ----------
let fb = null; // { id, workout, records, f, c }

function showFeedback(id, workout, records, queued) {
  onHistory = false;
  draft = null;
  clearDraft();
  setEditingGuards(false);
  fb = { id, workout, records, queued, f: workout.f ?? 0, c: workout.c ?? '', bw: '' };
  setBackButton(showHistory);
  setMainButton('Готово', feedbackDone);
  renderFeedback();
  loadBw().then(() => {
    const el = document.getElementById('fb-bw');
    const last = lastBw();
    if (el && last && !el.value) el.placeholder = formatNumber(last.v);
  });
}

function renderFeedback(error = '') {
  app.innerHTML = `
    <h1>Тренировка сохранена</h1>
    ${fb.queued ? '<div class="offline">⏳ Нет связи — тренировка сохранена на телефоне и отправится, когда появится интернет</div>' : ''}
    ${fb.records.length ? `<div class="card record-card">🏆 Новый рекорд!${fb.records.map((r) => `<div>${esc(r.text)}</div>`).join('')}</div>` : ''}
    ${error ? `<div class="error">${esc(error)}</div>` : ''}
    <div class="card">
      <div class="chart-title">Самочувствие после тренировки</div>
      <div class="feel-grid">
        ${FEELINGS.map((f, i) => `<button class="feel${fb.f === i + 1 ? ' on' : ''}" data-act="fb-feel" data-f="${i + 1}">${f.emoji} ${esc(f.name)}</button>`).join('')}
      </div>
      <div class="chart-title">Комментарий</div>
      <textarea id="fb-comment" class="comment" maxlength="${MAX_COMMENT_LENGTH}" placeholder="Как прошло, что заметила…">${esc(fb.c)}</textarea>
      <div class="chart-title">Мой вес, кг <span class="hint">— если взвешивалась</span></div>
      <input id="fb-bw" class="bw-input" inputmode="decimal" value="${esc(fb.bw)}" placeholder="${lastBw() ? esc(formatNumber(lastBw().v)) : 'например, 62,5'}">
    </div>
    ${inTg ? '' : '<button class="primary" data-act="fb-done">Готово</button>'}
    <div class="footer"><button class="link" data-act="fb-skip">Пропустить</button></div>`;
}

async function feedbackDone() {
  if (saving) return;
  saving = true;
  const kg = parseBodyWeight(fb.bw);
  if (fb.bw.trim() && kg == null) { saving = false; return renderFeedback(BW_ERROR); }
  if (inTg) tg.MainButton.showProgress();
  try {
    if (kg != null) await saveBw(fb.workout.d, kg);
    await store.save({ ...fb.workout, f: fb.f || undefined, c: fb.c.trim() || undefined }, fb.id);
    await showHistory();
  } catch (err) {
    renderFeedback(err.message ?? String(err));
  } finally {
    saving = false;
    if (inTg) tg.MainButton.hideProgress();
  }
}

// ---------- progress ----------
function showProgressList() {
  onHistory = false;
  setEditingGuards(false);
  setBackButton(showHistory);
  setMainButton(null);
  const ids = new Set(exercisesWithData(workouts));
  const groups = GROUPS.map((g) => {
    const items = EXERCISES.filter((ex) => ex.group === g && ids.has(ex.id));
    return items.length ? `<div class="group-title">${esc(g)}</div>` +
      items.map((ex) => `<button class="ex-link" data-act="prog-ex" data-x="${esc(ex.id)}">${esc(ex.name)}</button>`).join('') : '';
  }).join('');
  app.innerHTML = `
    <h1>Прогресс</h1>
    <div class="card">${groups || '<div class="empty">Пока нет данных</div>'}</div>
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back">← Назад</button></div>'}`;
  progressBack = showHistory;
}

function showProgressExercise(x) {
  onHistory = false;
  setBackButton(showProgressList);
  const { charts, record } = exerciseSeries(x, workouts);
  const unitOf = (title) => (title.split(', ')[1] ?? '');
  app.innerHTML = `
    <h1>${esc(getExercise(x).name)}</h1>
    <div class="card">
      ${charts.map((c) => `<div class="chart-title">${esc(c.title)}</div>${lineChart(c.points, unitOf(c.title))}<div class="chart-label"></div>`).join('')}
      ${record ? `<div class="record">🏆 ${esc(record)}</div>` : ''}
    </div>
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back">← Назад</button></div>'}`;
  progressBack = showProgressList;
}

// ---------- body weight ----------
const BW_ERROR = 'Вес — число от 20 до 300 кг';
let bwMonths = {}; // { 'bw_YYYY-MM': text }
async function loadBw() {
  const names = monthsBack(todayStr(), BW_MONTHS);
  const texts = await Promise.all(names.map((n) => store.getSetting(n)));
  bwMonths = Object.fromEntries(names.map((n, k) => [n, texts[k]]));
}
const bwList = () => bwSeries(bwMonths);
const lastBw = () => bwList().at(-1) ?? null;
async function saveBw(d, kg) {
  const name = monthOf(d);
  bwMonths[name] = withEntry(bwMonths[name] ?? (await store.getSetting(name)), d, kg);
  await store.setSetting(name, bwMonths[name]);
}

async function showWeight() {
  onHistory = false;
  setEditingGuards(false);
  setBackButton(showHistory);
  setMainButton('Записать вес', bwSave);
  app.innerHTML = '<div class="empty">Загрузка…</div>';
  await loadBw();
  renderWeight();
}

function renderWeight(error = '') {
  const list = bwList();
  const today = todayStr();
  const cur = list.find((p) => p.d === today);
  const first = list[0], last = list.at(-1);
  const diff = list.length > 1 ? Math.round((last.v - first.v) * 10) / 10 : null;
  const shortD = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  app.innerHTML = `
    <h1>Мой вес</h1>
    ${error ? `<div class="error">${esc(error)}</div>` : ''}
    <div class="card">
      <div class="bw-row">
        <input type="date" id="bw-date" value="${today}" max="${today}">
        <input id="bw-kg" class="bw-input" inputmode="decimal" value="${cur ? esc(formatNumber(cur.v)) : ''}" placeholder="${last ? esc(formatNumber(last.v)) : 'кг'}">
        <span class="u">кг</span>
      </div>
      ${inTg ? '' : '<button class="primary" data-act="bw-save">Записать вес</button>'}
    </div>
    ${list.length ? `<div class="card">
      <div class="chart-title">Вес, кг</div>
      ${lineChart(list, 'кг')}<div class="chart-label"></div>
      ${diff != null ? `<div class="total">С ${shortD(first.d)}: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${esc(formatNumber(Math.abs(diff)))} кг</div>` : ''}
    </div>
    <div class="card">
      ${[...list].reverse().map((p) => `<div class="bw-item"><span>${esc(formatDate(p.d))}</span><b>${esc(formatNumber(p.v))} кг</b>
        <button class="icon" data-act="bw-del" data-d="${p.d}" aria-label="Удалить">×</button></div>`).join('')}
    </div>` : '<div class="empty">Пока нет записей</div>'}
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back-home">← Назад</button></div>'}`;
}

async function bwSave() {
  const d = document.getElementById('bw-date')?.value;
  const kg = parseBodyWeight(document.getElementById('bw-kg')?.value ?? '');
  if (!d || d > todayStr()) return renderWeight('Выбери дату не позже сегодня');
  if (kg == null) return renderWeight(BW_ERROR);
  await saveBw(d, kg);
  renderWeight();
}

// ---------- intro (first launch, and from settings) ----------
const INTRO = [
  { icon: '🏋️', title: 'Записывай тренировки', lines: [
    'Нажми «+ Новая тренировка», добавь упражнения и впиши вес и повторы.',
    'Под каждым упражнением — что ты делала в прошлый раз.',
    'Нет интернета в зале? Тренировка сохранится на телефоне и отправится позже.',
  ] },
  { icon: '📋', title: 'Занимайся по программе', lines: [
    'Внизу тренировки — «📋 Выбрать программу».',
    'Приложение само подставит следующее занятие и прибавит вес, когда все подходы сделаны на верхнюю границу повторов.',
    'Можно вести несколько программ сразу: например, зал и бег.',
  ] },
  { icon: '📈', title: 'Следи за прогрессом', lines: [
    '«📈 Прогресс» — графики и рекорды по каждому упражнению.',
    '«⚖️ Мой вес» — записи веса и график. Вес можно вписать и после тренировки.',
    'В «⚙️ Настройках» — дни тренировок, резервная копия и это объяснение.',
  ] },
];
let introStep = 0;

function showIntro() {
  onHistory = false;
  draft = null;
  introStep = 0;
  setEditingGuards(false);
  setBackButton(null);
  renderIntro();
}

function renderIntro() {
  const s = INTRO[introStep];
  const last = introStep === INTRO.length - 1;
  setMainButton(last ? 'Начать' : 'Далее', introNext);
  app.innerHTML = `
    <div class="intro">
      <div class="intro-icon">${s.icon}</div>
      <h1>${esc(s.title)}</h1>
      ${s.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
      <div class="dots">${INTRO.map((_, k) => `<span class="dot${k === introStep ? ' on' : ''}"></span>`).join('')}</div>
    </div>
    ${inTg ? '' : `<button class="primary" data-act="intro-next">${last ? 'Начать' : 'Далее'}</button>`}
    <div class="footer">${last ? '' : '<button class="link" data-act="intro-skip">Пропустить</button>'}</div>`;
}

function introNext() {
  if (introStep < INTRO.length - 1) { introStep++; return renderIntro(); }
  return introDone();
}

function introDone() {
  try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* ignore */ }
  store.setSetting('intro', '1');
  showHistory();
}

// Seen once per user: cloud setting (other devices) + local copy (fast start).
const INTRO_KEY = 'intro_v1';
async function introSeen() {
  try { if (localStorage.getItem(INTRO_KEY)) return true; } catch { /* ignore */ }
  if ((await store.getSetting('intro')) !== '1') return false;
  try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* ignore */ }
  return true;
}

// ---------- settings ----------
function showSettings() {
  onHistory = false;
  setBackButton(showHistory);
  setMainButton(null);
  app.innerHTML = `
    <h1>Настройки</h1>
    <div class="card">
      <div class="chart-title">Резервная копия</div>
      <div class="total">Экспорт сохраняет все тренировки в файл, импорт заменяет ими текущие.</div>
      <div class="footer">
        <button class="link" data-act="export">Экспорт</button>
        <button class="link" data-act="import">Импорт файла</button>
        <button class="link" data-act="import-text">Импорт текста</button>
      </div>
    </div>
    <div id="import-box" class="card hidden">
      <div class="total">Вставьте текст экспорта:</div>
      <textarea id="import-text"></textarea>
      <button class="link" data-act="import-text-go">Импортировать</button>
    </div>
    <div id="export-box" class="card hidden">
      <div class="total">Скопируйте текст и сохраните его, например, в «Избранное»:</div>
      <textarea readonly></textarea>
      <button class="link" data-act="copy">Скопировать</button>
    </div>
    <div class="card">
      <div class="chart-title">Дни тренировок</div>
      <div class="total">По ним кнопка «Следующая» подскажет дату, а в календаре дни будут обведены.</div>
      <div class="days">
        ${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((n, i) => `<button class="day${trainDays.includes(i + 1) ? ' on' : ''}" data-act="day" data-wd="${i + 1}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="card"><button class="link" data-act="intro">❓ Как это работает</button></div>
    <div class="version">Версия ${esc(VERSION)}</div>
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back-home">← Назад</button></div>'}`;
}

// ---------- export / import ----------
async function doExport() {
  // Export the copy already loaded (works without connection too).
  const json = JSON.stringify({ version: 1, workouts: workouts.map(({ pending, ...w }) => w) });
  const name = `workouts-${todayStr()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  if (!inTg && !inVk) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  // Telegram / VK WebView often can't download blobs — show the text to copy.
  const box = document.getElementById('export-box');
  box.querySelector('textarea').value = json;
  box.classList.remove('hidden');
  box.scrollIntoView({ behavior: 'smooth' });
}

async function doImport(text) {
  if (offline) return alertMsg('Импорт доступен только с интернетом');
  if (!(await confirmMsg('Заменить все тренировки импортируемыми данными?'))) return;
  try {
    const n = await storage.importJson(text);
    await alertMsg(`Импортировано: ${n}`);
  } catch (err) {
    await alertMsg(err.partial ? err.message : `Импорт не выполнен: ${err.message ?? err}. Данные не изменены.`);
  }
  showHistory();
}

// ---------- events ----------
app.addEventListener('click', async (e) => {
  const card = e.target.closest('.workout');
  if (card) return openEditor(card.dataset.id);
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const i = Number(btn.dataset.i);
  const j = Number(btn.dataset.j);
  switch (btn.dataset.act) {
    case 'new': return openEditor();
    case 'settings': return showSettings();
    case 'intro': return showIntro();
    case 'intro-next': return introNext();
    case 'intro-skip': return introDone();
    case 'weight': return showWeight();
    case 'bw-save': return bwSave();
    case 'bw-del': {
      if (!(await confirmMsg('Удалить эту запись веса?'))) return;
      await saveBw(btn.dataset.d, null);
      return renderWeight();
    }
    case 'back-home': return showHistory();
    case 'fb-feel': {
      const f = Number(btn.dataset.f);
      fb.f = fb.f === f ? 0 : f;
      app.querySelectorAll('[data-act=fb-feel]').forEach((b) => b.classList.toggle('on', Number(b.dataset.f) === fb.f));
      return;
    }
    case 'fb-done': return feedbackDone();
    case 'fb-skip': return showHistory();
    case 'tab-list': tab = 'list'; return renderHistory();
    case 'prog-next': return nextFromProgram(btn.dataset.p);
    case 'pick-prog': return showPrograms();
    case 'to-editor': return backToEditor();
    case 'prog-start': return startProgram(btn.dataset.p);
    case 'next': {
      openEditor();
      applyProgram(getProgram(btn.dataset.p));
      snapshot = '';
      return renderEditor();
    }
    case 'day': {
      const wd = Number(btn.dataset.wd);
      trainDays = trainDays.includes(wd) ? trainDays.filter((x) => x !== wd) : [...trainDays, wd].sort((a, b) => a - b);
      showSettings();
      await store.setSetting('days', JSON.stringify(trainDays));
      return;
    }
    case 'tab-cal': tab = 'cal'; return renderHistory();
    case 'cal-prev':
    case 'cal-next': {
      const d = new Date(calMonth.y, calMonth.m + (btn.dataset.act === 'cal-next' ? 1 : -1), 1);
      calMonth = { y: d.getFullYear(), m: d.getMonth() };
      calSelected = null;
      return renderHistory();
    }
    case 'cal-day': {
      const ids = workoutsOnDays(workouts).get(btn.dataset.d) ?? [];
      if (ids.length === 1) return openEditor(ids[0]);
      calSelected = btn.dataset.d;
      return renderHistory();
    }
    case 'repeat': return repeatToday();
    case 'progress': return showProgressList();
    case 'prog-ex': return showProgressExercise(btn.dataset.x);
    case 'save': return save();
    case 'back': return draft ? goBack() : progressBack();
    case 'del-workout': return deleteWorkout();
    case 'export': return doExport();
    case 'import': fileInput.value = ''; return fileInput.click();
    case 'import-text': {
      const box = document.getElementById('import-box');
      box.classList.remove('hidden');
      return box.querySelector('textarea').focus();
    }
    case 'import-text-go': {
      const txt = document.getElementById('import-text').value.trim();
      return txt ? doImport(txt) : alertMsg('Вставьте текст экспорта');
    }
    case 'copy': {
      const ta = document.querySelector('#export-box textarea');
      ta.select();
      try { await navigator.clipboard.writeText(ta.value); } catch { document.execCommand('copy'); }
      return alertMsg('Скопировано');
    }
    case 'add-set': {
      const s = draft.e[i].s;
      s.push(s.length ? [...s[s.length - 1]] : ['', '']);
      return renderEditor();
    }
    case 'del-set': draft.e[i].s.splice(j, 1); return renderEditor();
    case 'del-ex':
      if (await confirmMsg(`Удалить «${getExercise(draft.e[i].x).name}» из тренировки?`)) {
        draft.e.splice(i, 1);
        renderEditor();
      }
  }
});

app.addEventListener('click', (e) => {
  const pt = e.target.closest('circle.pt');
  if (!pt) return;
  const svg = pt.closest('svg');
  svg.querySelectorAll('circle.pt.on').forEach((c) => c.classList.remove('on'));
  pt.classList.add('on');
  svg.nextElementSibling.textContent = pt.dataset.label;
});

app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'date') draft.d = t.value;
  else if (t.id === 'fb-comment') { fb.c = t.value; return; }
  else if (t.id === 'fb-bw') { fb.bw = t.value; return; }
  else if (t.dataset.k) draft.e[t.dataset.i].s[t.dataset.j][t.dataset.k] = t.value;
  else return;
  persistDraft();
  updateTonnage();
});

app.addEventListener('change', (e) => {
  if (e.target.id === 'date') return renderEditor();
  if (e.target.id === 'add-tpl' && e.target.value) {
    const history = historyFor(workouts, draft.d, draft.id);
    const k = Number(e.target.value);
    draft.e.push(...entriesFromTemplate(TEMPLATES[k], history));
    // Templates are the sessions of the first program — mark the workout so the program counts it.
    if (!draft.p) { draft.p = PROGRAMS[0].id; draft.n = PROGRAMS[0].sessions[k].id; }
    return renderEditor();
  }
  if (e.target.id !== 'add-ex' || !e.target.value) return;
  draft.e.push({ x: e.target.value, s: [['', '']] });
  renderEditor();
  const inputs = app.querySelectorAll(`input[data-i="${draft.e.length - 1}"]`);
  inputs[0]?.focus();
});

fileInput.addEventListener('change', async () => fileInput.files[0] && doImport(await fileInput.files[0].text()));

const saved = loadDraft();
if (saved) {
  ({ draft, snapshot } = saved);
  Promise.all([store.list(), store.getSetting('programs')]).then(([r, progText]) => {
    ({ workouts, offline } = r);
    actives = parseActives(progText);
    trySync();
  });
  startEditing();
} else {
  introSeen().then((seen) => (seen ? showHistory() : showIntro()));
}
