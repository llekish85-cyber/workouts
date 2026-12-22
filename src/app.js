import { EXERCISES, getExercise } from './exercises.js';
import { parseNumber, formatNumber, summarizeEntry } from './model.js';
import { createStorage, pickBackend } from './storage.js';

const tg = window.Telegram?.WebApp;
const inTg = Boolean(tg?.initData);
const storage = createStorage(pickBackend());
const app = document.getElementById('app');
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

// ---------- state ----------
let workouts = [];
let draft = null;      // { id?, d, e: [{ x, s: [[str, str]] }] } — inputs kept as strings
let snapshot = '';
let saving = false;

// ---------- history screen ----------
async function showHistory() {
  draft = null;
  setBackButton(null);
  setMainButton('+ Новая тренировка', () => openEditor());
  app.innerHTML = '<div class="empty">Загрузка…</div>';
  try {
    workouts = await storage.list();
  } catch (err) {
    app.innerHTML = `<div class="error">Не удалось загрузить тренировки: ${esc(err)}</div>`;
    return;
  }
  const cards = workouts.map((w) => `
    <div class="card workout" data-id="${esc(w.id)}">
      <div class="date">${esc(formatDate(w.d))}</div>
      ${w.e.map((en) => `<div class="line"><b>${esc(getExercise(en.x).name)}</b> — ${esc(summarizeEntry(en))}</div>`).join('')}
    </div>`).join('');
  app.innerHTML = `
    <h1>Тренировки</h1>
    ${inTg ? '' : '<button class="primary" data-act="new">+ Новая тренировка</button>'}
    ${cards || '<div class="empty">Пока нет тренировок</div>'}
    <div class="footer">
      <button class="link" data-act="export">Экспорт</button>
      <button class="link" data-act="import">Импорт</button>
    </div>
    <div id="export-box" class="card hidden">
      <div class="total">Скопируйте текст и сохраните его, например, в «Избранное»:</div>
      <textarea readonly></textarea>
      <button class="link" data-act="copy">Скопировать</button>
    </div>`;
}

// ---------- editor ----------
function openEditor(id) {
  const src = id ? workouts.find((w) => w.id === id) : null;
  draft = src
    ? { id: src.id, d: src.d, e: src.e.map((en) => ({ x: en.x, s: en.s.map(([a, b]) => [formatNumber(a), String(b)]) })) }
    : { d: todayStr(), e: [] };
  snapshot = JSON.stringify(draft);
  setBackButton(goBack);
  setMainButton('Сохранить', save);
  renderEditor();
}

function renderEditor(error = '') {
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
        ${rows}
        <button class="link" data-act="add-set" data-i="${i}">${cardio ? '+ отрезок' : '+ подход'}</button>
      </div>`;
  }).join('');
  const options = EXERCISES.map((ex) => `<option value="${esc(ex.id)}">${esc(ex.name)}</option>`).join('');
  app.innerHTML = `
    <h1>${draft.id ? 'Тренировка' : 'Новая тренировка'}</h1>
    ${error ? `<div class="error">${esc(error)}</div>` : ''}
    <div class="card"><input type="date" id="date" value="${esc(draft.d)}" max="${todayStr()}"></div>
    ${blocks}
    <div class="card">
      <select id="add-ex"><option value="">+ Добавить упражнение…</option>${options}</select>
    </div>
    ${inTg ? '' : '<button class="primary" data-act="save">Сохранить</button>'}
    ${draft.id ? '<div class="footer"><button class="danger" data-act="del-workout">Удалить тренировку</button></div>' : ''}
    ${inTg ? '' : '<div class="footer"><button class="link" data-act="back">← Назад</button></div>'}`;
}

function draftToWorkout() {
  return { d: draft.d, e: draft.e.map((en) => ({ x: en.x, s: en.s.map(([a, b]) => [parseNumber(a), parseNumber(b)]) })) };
}

async function save() {
  if (saving) return;
  saving = true;
  if (inTg) tg.MainButton.showProgress();
  try {
    await storage.save(draftToWorkout(), draft.id);
    await showHistory();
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
    await storage.remove(draft.id);
    showHistory();
  } catch (err) {
    renderEditor(`Не удалось удалить: ${err}`);
  }
}

// ---------- export / import ----------
async function doExport() {
  const json = await storage.exportJson();
  const name = `workouts-${todayStr()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  if (!inTg) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  // Telegram WebView often can't download blobs — show the text to copy.
  const box = document.getElementById('export-box');
  box.querySelector('textarea').value = json;
  box.classList.remove('hidden');
  box.scrollIntoView({ behavior: 'smooth' });
}

async function doImport(file) {
  const text = await file.text();
  if (!(await confirmMsg('Заменить все тренировки данными из файла?'))) return;
  try {
    const n = await storage.importJson(text);
    await alertMsg(`Импортировано: ${n}`);
  } catch (err) {
    await alertMsg(`Импорт не выполнен: ${err.message ?? err}. Данные не изменены.`);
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
    case 'save': return save();
    case 'back': return goBack();
    case 'del-workout': return deleteWorkout();
    case 'export': return doExport();
    case 'import': fileInput.value = ''; return fileInput.click();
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

app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'date') draft.d = t.value;
  else if (t.dataset.k) draft.e[t.dataset.i].s[t.dataset.j][t.dataset.k] = t.value;
});

app.addEventListener('change', (e) => {
  if (e.target.id !== 'add-ex' || !e.target.value) return;
  draft.e.push({ x: e.target.value, s: [['', '']] });
  renderEditor();
  const inputs = app.querySelectorAll(`input[data-i="${draft.e.length - 1}"]`);
  inputs[0]?.focus();
});

fileInput.addEventListener('change', () => fileInput.files[0] && doImport(fileInput.files[0]));

showHistory();
