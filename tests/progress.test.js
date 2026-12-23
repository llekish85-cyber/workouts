import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historyFor, prevHint, findRecords, exerciseSeries, exercisesWithData } from '../src/progress.js';

// newest first, as storage.list() returns
const W = [
  { id: 'c', d: '2026-12-20', e: [{ x: 'squat_barbell', s: [[70, 6], [65, 8]] }, { x: 'run', s: [[10, 30]] }] },
  { id: 'b', d: '2026-12-15', e: [{ x: 'squat_barbell', s: [[62.5, 8], [60, 7], [60, 7]] }, { x: 'pull_up', s: [[0, 3], [0, 4]] }] },
  { id: 'a', d: '2026-12-01', e: [{ x: 'squat_barbell', s: [[50, 10]] }, { x: 'run', s: [[6, 5], [10, 20]] }, { x: 'pull_up', s: [[0, 2]] }] },
];

test('historyFor keeps workouts up to the date, excluding the edited one', () => {
  assert.deepEqual(historyFor(W, '2026-12-15', 'b').map((w) => w.id), ['a']);
  assert.deepEqual(historyFor(W, '2026-12-31').map((w) => w.id), ['c', 'b', 'a']);
});

test('prevHint shows the most recent sets', () => {
  assert.equal(prevHint('squat_barbell', W), 'прошлый раз 20.12: 70×6, 65×8');
  assert.equal(prevHint('run', historyFor(W, '2026-12-10')), 'прошлый раз 01.12: 6 км/ч×5 мин, 10 км/ч×20 мин');
  assert.equal(prevHint('deadlift', W), null);
});

test('records: heavier weight beats earlier max, first entry and ties are not records', () => {
  const hist = historyFor(W, '2026-12-22');
  const r = findRecords({ d: '2026-12-22', e: [
    { x: 'squat_barbell', s: [[72.5, 5]] },
    { x: 'deadlift', s: [[100, 5]] },
  ] }, hist);
  assert.deepEqual(r, [{ x: 'squat_barbell', text: 'Приседания со штангой — 72,5 кг (было 70)' }]);
  assert.deepEqual(findRecords({ d: '2026-12-22', e: [{ x: 'squat_barbell', s: [[70, 10]] }] }, hist), []);
});

test('records: bodyweight by reps, run by distance', () => {
  const hist = historyFor(W, '2026-12-22');
  const r = findRecords({ d: '2026-12-22', e: [
    { x: 'pull_up', s: [[0, 5]] },
    { x: 'run', s: [[11, 30]] },
  ] }, hist);
  assert.deepEqual(r.map((x) => x.text), [
    'Подтягивания — 5 повт (было 4)',
    'Бег — 5,5 км (было 5)',
  ]);
});

test('series for strength: max weight and tonnage, oldest first, with record', () => {
  const s = exerciseSeries('squat_barbell', W);
  assert.deepEqual(s.charts.map((c) => c.title), ['Макс. вес, кг', 'Тоннаж, кг']);
  assert.deepEqual(s.charts[0].points, [{ d: '2026-12-01', v: 50 }, { d: '2026-12-15', v: 62.5 }, { d: '2026-12-20', v: 70 }]);
  assert.deepEqual(s.charts[1].points.map((p) => p.v), [500, 1340, 940]);
  assert.equal(s.record, 'Рекорд: 70 кг (20.12.2026)');
});

test('series for bodyweight and run', () => {
  const p = exerciseSeries('pull_up', W);
  assert.deepEqual(p.charts.map((c) => c.title), ['Макс. повторы в подходе', 'Всего повторов']);
  assert.deepEqual(p.charts[1].points.map((x) => x.v), [2, 7]);
  const r = exerciseSeries('run', W);
  assert.deepEqual(r.charts.map((c) => c.title), ['Дистанция, км', 'Средняя скорость, км/ч']);
  assert.deepEqual(r.charts[0].points.map((x) => x.v), [3.8, 5]);
  assert.deepEqual(r.charts[1].points.map((x) => x.v), [9.2, 10]);
});

test('exercisesWithData lists only exercises that have records, in list order', () => {
  assert.deepEqual(exercisesWithData(W), ['squat_barbell', 'run', 'pull_up']);
});
