import { getExercise } from './exercises.js?v=2026.12.29-3';

export const MAX_VALUE_LENGTH = 4096;
export const MAX_COMMENT_LENGTH = 500;

// Feeling after workout, stored as f = index + 1.
export const FEELINGS = [
  { emoji: '💪', name: 'Отличное' },
  { emoji: '🙂', name: 'Нормальное' },
  { emoji: '😮‍💨', name: 'Усталость' },
  { emoji: '🥵', name: 'Сильная усталость' },
];

// Storable shape: only known fields; f/c omitted when empty.
export function pickWorkout(w) {
  const out = { d: w.d, e: w.e };
  if (w.f) out.f = w.f;
  if (w.c) out.c = w.c;
  if (w.p) out.p = w.p;
  if (w.n) out.n = w.n;
  return out;
}

export function parseNumber(str) {
  const s = String(str ?? '').trim().replace(',', '.');
  if (s === '') return NaN;
  return Number(s);
}

export function formatNumber(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

const isMultiple = (v, step) => Math.abs(Math.round(v / step) - v / step) < 1e-9;
const isPosInt = (v) => Number.isInteger(v) && v >= 1;

function validateSet(type, set) {
  if (!Array.isArray(set) || set.length !== 2) return 'Некорректный подход';
  const [a, b] = set;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 'Заполните все поля подходов';
  if (type === 'cardio') {
    if (a <= 0 || !isMultiple(a, 0.1)) return 'Скорость должна быть больше 0, шаг 0,1 км/ч';
    if (!isPosInt(b)) return 'Время — целое число минут, не меньше 1';
  } else {
    if (a < 0 || !isMultiple(a, 0.5)) return 'Вес должен быть не меньше 0, шаг 0,5 кг';
    if (!isPosInt(b)) return 'Повторы — целое число, не меньше 1';
  }
  return null;
}

export function validateWorkout(w) {
  if (!w || typeof w !== 'object') return 'Некорректная тренировка';
  if (typeof w.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w.d) || Number.isNaN(Date.parse(w.d))) {
    return 'Укажите дату';
  }
  if (!Array.isArray(w.e) || w.e.length === 0) return 'Добавьте хотя бы одно упражнение';
  for (const entry of w.e) {
    if (!entry || typeof entry.x !== 'string') return 'Некорректное упражнение';
    const ex = getExercise(entry.x);
    if (!Array.isArray(entry.s) || entry.s.length === 0) return `${ex.name}: добавьте хотя бы один подход`;
    for (const set of entry.s) {
      const err = validateSet(ex.type, set);
      if (err) return `${ex.name}: ${err}`;
    }
  }
  if (w.f !== undefined && !(Number.isInteger(w.f) && w.f >= 1 && w.f <= FEELINGS.length)) {
    return 'Некорректное самочувствие';
  }
  if (w.c !== undefined && (typeof w.c !== 'string' || w.c.length > MAX_COMMENT_LENGTH)) {
    return `Комментарий — не длиннее ${MAX_COMMENT_LENGTH} символов`;
  }
  for (const k of ['p', 'n']) {
    if (w[k] !== undefined && (typeof w[k] !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(w[k]))) {
      return 'Некорректная программа';
    }
  }
  // Bytes, not characters: VK counts bytes (Cyrillic = 2), Telegram is fine with either.
  if (new TextEncoder().encode(JSON.stringify(pickWorkout(w))).length > MAX_VALUE_LENGTH) {
    return 'Тренировка слишком большая для сохранения — разделите её на две';
  }
  return null;
}

export function newWorkoutId(now = Date.now()) {
  return now.toString(36);
}

export const entryTonnage = (entry) => entry.s.reduce((t, [w, r]) => t + w * r, 0);
export const entryMaxWeight = (entry) => Math.max(...entry.s.map(([w]) => w));

export function summarizeEntry(entry) {
  if (getExercise(entry.x).type === 'cardio') {
    const min = entry.s.reduce((t, [, m]) => t + m, 0);
    const km = entry.s.reduce((t, [v, m]) => t + (v * m) / 60, 0);
    return `${min} мин, ≈ ${formatNumber(Math.round(km * 10) / 10)} км`;
  }
  // Consecutive sets grouped by weight, then by reps: "62,5 кг: 1 × 8, 60 кг: 2 × 7".
  const groups = [];
  for (const [w, r] of entry.s) {
    let g = groups[groups.length - 1];
    if (!g || g.w !== w) groups.push(g = { w, runs: [] });
    const run = g.runs[g.runs.length - 1];
    if (run && run.r === r) run.n++; else g.runs.push({ r, n: 1 });
  }
  return groups.map(({ w, runs }) => {
    const sets = runs.map(({ r, n }) => `${n} × ${r}`).join(', ');
    return w > 0 ? `${formatNumber(w)} кг: ${sets}` : sets;
  }).join(', ');
}

export function lastEntry(x, history) {
  for (const w of history) {
    const en = w.e.find((e) => e.x === x);
    if (en) return en;
  }
  return null;
}

// Draft entries (input strings) for a template; values come from the most recent
// workout with the same exercise. `history` is newest-first, as storage.list() returns.
export function entriesFromTemplate(template, history) {
  return template.items.map(({ x, sets, reps }) => {
    const prev = lastEntry(x, history);
    const s = Array.from({ length: sets }, (_, i) => {
      if (prev) {
        const [a, b] = prev.s[Math.min(i, prev.s.length - 1)];
        return [formatNumber(a), String(b)];
      }
      return [getExercise(x).bodyweight ? '0' : '', reps ? String(reps[0]) : ''];
    });
    const range = reps && (reps[0] === reps[1] ? `${reps[0]}` : `${reps[0]}–${reps[1]}`);
    return { x, s, hint: range ? `цель: ${sets} × ${range}` : null };
  });
}

// Total tonnage of strength exercises; incomplete sets (NaN) are skipped.
export function workoutTonnage(workout) {
  return workout.e
    .filter((en) => getExercise(en.x).type !== 'cardio')
    .reduce((t, en) => t + en.s.reduce((u, [w, r]) => (Number.isFinite(w) && Number.isFinite(r) ? u + w * r : u), 0), 0);
}
