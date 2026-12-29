import { formatNumber, lastEntry } from './model.js?v=2026.12.29-3';
import { getExercise } from './exercises.js?v=2026.12.29-3';

// Программы тренировок. Меняются только при пересборке приложения.
// id программы и занятий не меняйте: они сохраняются в тренировках (поля p и n).
//
// progression.type:
//   'linear' — если в прошлый раз (в этой программе) все подходы сделаны на верхнюю
//              границу reps, вес растёт на step, повторы — снова нижняя граница;
//              иначе вес тот же, в каждом подходе +repStep повторов (не выше верхней границы).
// Элемент занятия: x — id упражнения, sets — подходы, reps — [от, до] или null,
//   step — прибавка в кг: число (0 — вес не меняется) или ступени [[до веса, шаг], …].
// Типы программ. Одновременно активна одна программа каждого типа; разные типы идут параллельно.
export const KINDS = { gym: 'Тренажёрный зал', kb: 'Гиря', run: 'Бег' };

const BIG = 5;
const SMALL = 2.5;

export const PROGRAMS = [
  {
    id: 'fullbody_easy',
    name: 'Фуллбоди лёгкий старт',
    kind: 'gym',
    progression: { type: 'linear', repStep: 2 },
    sessions: [
      {
        id: 's1',
        name: 'Занятие 1',
        items: [
          { x: 'squat_barbell', sets: 3, reps: [6, 10], step: BIG },
          { x: 'bench_press', sets: 3, reps: [6, 10], step: SMALL },
          { x: 'bent_over_row', sets: 3, reps: [8, 12], step: SMALL },
          { x: 'romanian_deadlift', sets: 3, reps: [8, 12], step: [[60, BIG], [Infinity, SMALL]] },
          { x: 'lateral_raise', sets: 2, reps: [12, 15], step: 0 },
          { x: 'run', sets: 1, reps: null, step: 0 },
        ],
      },
      {
        id: 's2',
        name: 'Занятие 2',
        items: [
          { x: 'deadlift', sets: 2, reps: [5, 6], step: BIG },
          { x: 'db_seated_press', sets: 3, reps: [8, 12], step: SMALL },
          { x: 'lat_pulldown', sets: 3, reps: [8, 12], step: SMALL },
          { x: 'glute_bridge', sets: 3, reps: [10, 12], step: BIG },
          { x: 'db_incline_press', sets: 2, reps: [8, 12], step: SMALL },
          { x: 'hyperextension', sets: 3, reps: null, step: 0 },
        ],
      },
      {
        id: 's3',
        name: 'Занятие 3',
        items: [
          { x: 'goblet_squat', sets: 3, reps: [10, 12], step: 0 },
          { x: 'overhead_press', sets: 3, reps: [8, 12], step: SMALL },
          { x: 'db_row', sets: 3, reps: [10, 12], step: SMALL },
          { x: 'seated_cable_row', sets: 3, reps: [12, 15], step: SMALL },
          { x: 'pull_up', sets: 5, reps: [3, 3], step: 0 },
        ],
      },
    ],
  },
  {
    // Тестовая. Для бега «вес» — скорость (км/ч), «повторы» — минуты.
    id: 'run_test',
    name: 'Бег: тестовая',
    kind: 'run',
    progression: { type: 'linear', repStep: 2 },
    sessions: [
      { id: 's1', name: 'Лёгкий бег', items: [{ x: 'run', sets: 1, reps: [20, 30], step: 0.5 }] },
      { id: 's2', name: 'Интервалы', items: [{ x: 'run', sets: 4, reps: [2, 4], step: 0.5 }] },
      { id: 's3', name: 'Длинный бег', items: [{ x: 'run', sets: 1, reps: [30, 45], step: 0.5 }] },
    ],
  },
];

export const getProgram = (id) => PROGRAMS.find((p) => p.id === id) ?? null;

export function stepFor(item, weight) {
  if (typeof item.step === 'number') return item.step;
  return item.step.find(([below]) => weight < below)?.[1] ?? 0;
}

const newestFirst = (a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id);

// Session id a workout belongs to in this program, or null. Workouts saved without a
// program (e.g. old ones via «+ Занятие…») are recognized when more than half of a
// session's exercises are in them.
export function sessionOf(program, w) {
  if (w.p) return w.p === program.id ? w.n : null;
  const xs = new Set(w.e.map((en) => en.x));
  let best = null;
  let bestShare = 0.5;
  for (const s of program.sessions) {
    const share = s.items.filter((i) => xs.has(i.x)).length / s.items.length;
    if (share > bestShare) { best = s.id; bestShare = share; }
  }
  return best;
}

const ofProgram = (program, workouts) => workouts
  .map((w) => ({ w, n: sessionOf(program, w) }))
  .filter((r) => r.n)
  .sort((a, b) => newestFirst(a.w, b.w));

// Session after the last saved one of this program; first if none.
export function nextSession(program, workouts) {
  const last = ofProgram(program, workouts)[0];
  const i = last ? program.sessions.findIndex((s) => s.id === last.n) : -1;
  return program.sessions[(i + 1) % program.sessions.length];
}

const repsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'повтор'
  : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'повтора' : 'повторов');
const rangeText = (reps) => (reps[0] === reps[1] ? `${reps[0]}` : `${reps[0]}–${reps[1]}`);

// Draft entries (input strings + hint) for a session, progressed from the last
// result in this program. `history` — workouts before the draft (any order).
export function entriesFromProgram(program, session, history) {
  const mine = ofProgram(program, history).map((r) => r.w);
  return session.items.map((item) => {
    const { x, sets, reps } = item;
    const prev = lastEntry(x, mine);
    const cardio = getExercise(x).type === 'cardio';
    const W = cardio ? { what: 'скорость', unit: 'км/ч', same: 'скорость та же' } : { what: 'вес', unit: 'кг', same: 'вес тот же' };
    const repsTxt = (n) => (cardio ? `${n} мин` : `${n} ${repsWord(n)}`);
    const goal = (r) => (cardio ? `${r} мин` : `${r}`);
    if (!prev) {
      const bw = getExercise(x).bodyweight;
      return {
        x,
        s: Array.from({ length: sets }, () => [bw ? '0' : '', reps ? String(reps[0]) : '']),
        hint: bw || (cardio && !reps)
          ? 'первый раз в программе'
          : `первый раз — впиши ${W.what}${reps ? `, цель ${sets} × ${goal(rangeText(reps))}` : ''}`,
      };
    }
    const copy = Array.from({ length: sets }, (_, i) => {
      const [a, b] = prev.s[Math.min(i, prev.s.length - 1)];
      return [formatNumber(a), String(b)];
    });
    const base = Math.max(...prev.s.map(([a]) => a));
    const step = stepFor(item, base);
    if (!reps || step === 0) return { x, s: copy, hint: 'как в прошлый раз' };
    const done = prev.s.length >= sets && prev.s.slice(0, sets).every(([, r]) => r >= reps[1]);
    if (done) {
      return {
        x,
        s: Array.from({ length: sets }, () => [formatNumber(base + step), String(reps[0])]),
        hint: `+${formatNumber(step)} ${W.unit}: в прошлый раз все ${sets} × ${goal(reps[1])}`,
      };
    }
    // Weight stays: +repStep reps in every set, up to the top of the range.
    const add = program.progression.repStep ?? 1;
    const more = copy.map(([a, b]) => [a, String(Math.min(Number(b) + add, reps[1]))]);
    return { x, s: more, hint: `${W.same}, +${repsTxt(add)} (цель — ${sets} × ${goal(reps[1])})` };
  });
}

// Active programs (setting 'programs'): { kind: { id, start: null | { d, skip: [ids] } } }.
// start — when the program was started from Занятие 1: workouts before that date, and
// those already saved on that date at the moment of start (skip), don't count for it.
export function parseActives(text) {
  let v;
  try { v = JSON.parse(text); } catch { v = null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { gym: { id: PROGRAMS.find((p) => p.kind === 'gym').id, start: null } };
  const out = {};
  for (const [kind, a] of Object.entries(v)) {
    const p = a && getProgram(a.id);
    if (!p || p.kind !== kind) continue;
    const ok = a.start && typeof a.start.d === 'string' && Array.isArray(a.start.skip);
    out[kind] = { id: a.id, start: ok ? { d: a.start.d, skip: a.start.skip.filter((x) => typeof x === 'string') } : null };
  }
  return out;
}

export function afterStart(workouts, start) {
  if (!start) return workouts;
  const skip = new Set(start.skip);
  return workouts.filter((w) => w.d >= start.d && !skip.has(w.id));
}
