import { EXERCISES, getExercise } from './exercises.js?v=2026.12.23-1';
import { formatNumber, entryTonnage, entryMaxWeight, lastEntry } from './model.js?v=2026.12.23-1';

const round1 = (v) => Math.round(v * 10) / 10;
const shortDate = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
const fullDate = (d) => `${shortDate(d)}.${d.slice(0, 4)}`;

const runMinutes = (en) => en.s.reduce((t, [, m]) => t + m, 0);
const runKm = (en) => en.s.reduce((t, [v, m]) => t + (v * m) / 60, 0);
const maxReps = (en) => Math.max(...en.s.map(([, r]) => r));
const totalReps = (en) => en.s.reduce((t, [, r]) => t + r, 0);

// Workouts that count as "before" a workout on `date` (newest first preserved).
export function historyFor(workouts, date, excludeId) {
  return workouts.filter((w) => w.id !== excludeId && w.d <= date);
}

export function prevHint(x, history) {
  const w = history.find((h) => h.e.some((e) => e.x === x));
  if (!w) return null;
  const en = lastEntry(x, [w]);
  const cardio = getExercise(x).type === 'cardio';
  const sets = en.s.map(([a, b]) => (cardio ? `${formatNumber(a)} км/ч×${b} мин` : `${formatNumber(a)}×${b}`));
  return `прошлый раз ${shortDate(w.d)}: ${sets.join(', ')}`;
}

// How an exercise is measured for records/charts, decided from all its entries.
function metricFor(x, entries) {
  if (getExercise(x).type === 'cardio') return 'run';
  return entries.some((en) => en.s.some(([w]) => w > 0)) ? 'weight' : 'reps';
}

const RECORD = {
  weight: { value: entryMaxWeight, unit: 'кг' },
  reps: { value: maxReps, unit: 'повт' },
  run: { value: (en) => round1(runKm(en)), unit: 'км' },
};

const entriesOf = (x, workouts) => workouts.flatMap((w) => w.e.filter((e) => e.x === x));

export function findRecords(workout, history) {
  const out = [];
  for (const en of workout.e) {
    const prev = entriesOf(en.x, history);
    if (prev.length === 0) continue;
    const m = RECORD[metricFor(en.x, [...prev, en])];
    const best = Math.max(...prev.map(m.value));
    const now = m.value(en);
    if (now > best + 1e-9 && !out.some((r) => r.x === en.x)) {
      out.push({ x: en.x, text: `${getExercise(en.x).name} — ${formatNumber(now)} ${m.unit} (было ${formatNumber(best)})` });
    }
  }
  return out;
}

const CHARTS = {
  weight: [['Макс. вес, кг', entryMaxWeight], ['Тоннаж, кг', entryTonnage]],
  reps: [['Макс. повторы в подходе', maxReps], ['Всего повторов', totalReps]],
  run: [['Дистанция, км', (en) => round1(runKm(en))], ['Средняя скорость, км/ч', (en) => round1(runKm(en) / (runMinutes(en) / 60))]],
};

export function exerciseSeries(x, workouts) {
  const rows = [...workouts]
    .sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))
    .flatMap((w) => w.e.filter((e) => e.x === x).map((en) => ({ d: w.d, en })));
  const metric = metricFor(x, rows.map((r) => r.en));
  const charts = CHARTS[metric].map(([title, fn]) => ({ title, points: rows.map(({ d, en }) => ({ d, v: fn(en) })) }));
  let record = null;
  if (rows.length) {
    const m = RECORD[metric];
    const best = rows.reduce((b, r) => (m.value(r.en) > m.value(b.en) ? r : b));
    record = `Рекорд: ${formatNumber(m.value(best.en))} ${m.unit} (${fullDate(best.d)})`;
  }
  return { charts, record };
}

export function exercisesWithData(workouts) {
  const have = new Set(workouts.flatMap((w) => w.e.map((e) => e.x)));
  return EXERCISES.filter((e) => have.has(e.id)).map((e) => e.id);
}
