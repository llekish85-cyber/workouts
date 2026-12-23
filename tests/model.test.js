import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, GROUPS, getExercise } from '../src/exercises.js';
import {
  parseNumber, formatNumber, validateWorkout, newWorkoutId,
  summarizeEntry, entryTonnage, entryMaxWeight, entriesFromTemplate, FEELINGS,
} from '../src/model.js';
import { TEMPLATES } from '../src/templates.js';

const ok = (x, s) => ({ d: '2026-12-22', e: [{ x, s }] });

test('exercise list has 17 unique items, run is cardio', () => {
  assert.equal(EXERCISES.length, 20);
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, 20);
  assert.equal(getExercise('run').type, 'cardio');
  assert.equal(getExercise('squat_barbell').name, 'Приседания со штангой');
  assert.equal(EXERCISES.filter((e) => e.type === 'cardio').length, 1);
});

test('every exercise belongs to one of the groups', () => {
  assert.deepEqual(GROUPS, ['Ноги', 'Всё тело', 'Руки', 'Спина / грудь', 'Гиря']);
  for (const e of EXERCISES) assert.ok(GROUPS.includes(e.group), e.id);
  assert.equal(getExercise('deadlift').group, 'Всё тело');
  assert.equal(getExercise('run').group, 'Всё тело');
  assert.equal(getExercise('squat_barbell').group, 'Ноги');
  assert.equal(getExercise('bench_press').group, 'Спина / грудь');
  assert.equal(getExercise('pull_up').group, 'Спина / грудь');
  assert.equal(getExercise('overhead_press').group, 'Руки');
  assert.deepEqual(EXERCISES.filter((e) => e.group === 'Гиря').map((e) => e.name), ['Махи гирей', 'Рывки гирей', 'Жим гири вверх']);
});

test('unknown exercise id gives placeholder instead of crashing', () => {
  const e = getExercise('nope');
  assert.equal(e.name, 'Неизвестное упражнение');
  assert.equal(e.type, 'strength');
});

test('parseNumber accepts comma and dot', () => {
  assert.equal(parseNumber('62,5'), 62.5);
  assert.equal(parseNumber('62.5'), 62.5);
  assert.equal(parseNumber(' 10 '), 10);
  assert.ok(Number.isNaN(parseNumber('')));
  assert.ok(Number.isNaN(parseNumber('abc')));
});

test('formatNumber uses comma', () => {
  assert.equal(formatNumber(62.5), '62,5');
  assert.equal(formatNumber(60), '60');
});

test('valid workouts pass validation', () => {
  assert.equal(validateWorkout(ok('squat_barbell', [[60, 10]])), null);
  assert.equal(validateWorkout(ok('pull_up', [[0, 5]])), null);
  assert.equal(validateWorkout(ok('run', [[10.5, 20]])), null);
});

test('invalid workouts are rejected with a message', () => {
  const bad = [
    { d: '2026-12-22', e: [] },
    ok('squat_barbell', []),
    ok('squat_barbell', [[60, 0]]),
    ok('squat_barbell', [[-5, 10]]),
    ok('squat_barbell', [[62.3, 10]]),
    ok('squat_barbell', [[60, 2.5]]),
    ok('squat_barbell', [[NaN, 10]]),
    ok('run', [[0, 20]]),
    ok('run', [[10.05, 20]]),
    ok('run', [[10, 0]]),
    { d: '22.12.2026', e: [{ x: 'squat_barbell', s: [[60, 10]] }] },
    ok('squat_barbell', Array.from({ length: 400 }, () => [100.5, 10])),
  ];
  for (const w of bad) {
    const r = validateWorkout(w);
    assert.equal(typeof r, 'string', JSON.stringify(w).slice(0, 80));
  }
});

test('newWorkoutId is base36 timestamp', () => {
  assert.equal(newWorkoutId(36 ** 3), '1000');
});

test('tonnage and max weight', () => {
  const e = { x: 'squat_barbell', s: [[60, 10], [70, 8], [70, 8]] };
  assert.equal(entryTonnage(e), 1720);
  assert.equal(entryMaxWeight(e), 70);
});

test('summaries for strength and cardio', () => {
  assert.equal(summarizeEntry({ x: 'run', s: [[6, 5], [10, 20]] }), '25 мин, ≈ 3,8 км');
  assert.equal(
    summarizeEntry({ x: 'squat_barbell', s: [[60, 10], [70, 8], [70, 8]] }),
    '60 кг: 1 × 10, 70 кг: 2 × 8',
  );
  assert.equal(summarizeEntry({ x: 'pull_up', s: Array(5).fill([0, 3]) }), '5 × 3');
  assert.equal(summarizeEntry({ x: 'squat_barbell', s: [[60, 8], [60, 7], [60, 7]] }), '60 кг: 1 × 8, 2 × 7');
  assert.equal(summarizeEntry({ x: 'squat_barbell', s: [[40, 8], [40, 8], [40, 8]] }), '40 кг: 3 × 8');
});

test('templates: three sessions built from known exercises', () => {
  assert.deepEqual(TEMPLATES.map((t) => t.name), ['Занятие 1', 'Занятие 2', 'Занятие 3']);
  assert.deepEqual(TEMPLATES.map((t) => t.items.length), [6, 6, 5]);
  for (const t of TEMPLATES) for (const it of t.items) {
    assert.notEqual(getExercise(it.x).name, 'Неизвестное упражнение', it.x);
  }
  assert.equal(getExercise('hyperextension').name, 'Гиперэкстензия');
  assert.equal(getExercise('hyperextension').group, 'Спина / грудь');
});

const tpl = (items) => ({ name: 't', items });

test('template without history: lower bound reps, empty weight, bodyweight 0', () => {
  const r = entriesFromTemplate(tpl([
    { x: 'squat_barbell', sets: 3, reps: [6, 10] },
    { x: 'pull_up', sets: 5, reps: [3, 3] },
    { x: 'run', sets: 1, reps: null },
    { x: 'hyperextension', sets: 3, reps: null },
  ]), []);
  assert.deepEqual(r[0], { x: 'squat_barbell', s: [['', '6'], ['', '6'], ['', '6']], hint: 'цель: 3 × 6–10' });
  assert.deepEqual(r[1], { x: 'pull_up', s: Array(5).fill(['0', '3']), hint: 'цель: 5 × 3' });
  assert.deepEqual(r[2], { x: 'run', s: [['', '']], hint: null });
  assert.deepEqual(r[3], { x: 'hyperextension', s: Array(3).fill(['0', '']), hint: null });
});

test('template takes sets from the most recent workout with that exercise', () => {
  const history = [ // newest first, as storage.list() returns
    { id: 'b', d: '2026-12-20', e: [{ x: 'bench_press', s: [[40, 8]] }] },
    { id: 'a', d: '2026-12-15', e: [{ x: 'squat_barbell', s: [[62.5, 8], [60, 7]] }] },
    { id: 'z', d: '2026-12-01', e: [{ x: 'squat_barbell', s: [[50, 10], [50, 10], [50, 10]] }] },
  ];
  const [sq] = entriesFromTemplate(tpl([{ x: 'squat_barbell', sets: 3, reps: [6, 10] }]), history);
  assert.deepEqual(sq.s, [['62,5', '8'], ['60', '7'], ['60', '7']]);
});

test('feeling and comment are optional and validated', () => {
  assert.deepEqual(FEELINGS.map((f) => f.name), ['Отличное', 'Нормальное', 'Усталость', 'Сильная усталость']);
  const base = ok('squat_barbell', [[60, 10]]);
  assert.equal(validateWorkout({ ...base, f: 3, c: 'Тяжело далась тяга' }), null);
  assert.equal(validateWorkout({ ...base, c: '' }), null);
  assert.equal(typeof validateWorkout({ ...base, f: 5 }), 'string');
  assert.equal(typeof validateWorkout({ ...base, f: 0 }), 'string');
  assert.equal(typeof validateWorkout({ ...base, c: 'x'.repeat(501) }), 'string');
  assert.equal(typeof validateWorkout({ ...base, c: 42 }), 'string');
});
