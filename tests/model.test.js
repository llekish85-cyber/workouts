import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, GROUPS, getExercise } from '../src/exercises.js';
import {
  parseNumber, formatNumber, validateWorkout, newWorkoutId,
  summarizeEntry, entryTonnage, entryMaxWeight,
} from '../src/model.js';

const ok = (x, s) => ({ d: '2026-12-22', e: [{ x, s }] });

test('exercise list has 16 unique items, run is cardio', () => {
  assert.equal(EXERCISES.length, 16);
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, 16);
  assert.equal(getExercise('run').type, 'cardio');
  assert.equal(getExercise('squat_barbell').name, 'Приседания со штангой');
  assert.equal(EXERCISES.filter((e) => e.type === 'cardio').length, 1);
});

test('every exercise belongs to one of the groups', () => {
  assert.deepEqual(GROUPS, ['Ноги', 'Всё тело', 'Руки', 'Спина / грудь']);
  for (const e of EXERCISES) assert.ok(GROUPS.includes(e.group), e.id);
  assert.equal(getExercise('deadlift').group, 'Всё тело');
  assert.equal(getExercise('run').group, 'Всё тело');
  assert.equal(getExercise('squat_barbell').group, 'Ноги');
  assert.equal(getExercise('bench_press').group, 'Спина / грудь');
  assert.equal(getExercise('pull_up').group, 'Спина / грудь');
  assert.equal(getExercise('overhead_press').group, 'Руки');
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
    '3 × до 70 кг, тоннаж 1720 кг',
  );
});
