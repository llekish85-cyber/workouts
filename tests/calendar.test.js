import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, workoutsOnDays, monthTitle } from '../src/calendar.js';
import { workoutTonnage } from '../src/model.js';

test('monthGrid: Monday-first weeks for December 2026', () => {
  const g = monthGrid(2026, 11); // 0-based month
  assert.equal(g.length, 5);
  assert.deepEqual(g[0], [null, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(g[4], [28, 29, 30, 31, null, null, null]);
});

test('monthGrid: month starting on Monday and Sunday', () => {
  assert.deepEqual(monthGrid(2026, 5)[0], [1, 2, 3, 4, 5, 6, 7]); // June 2026 starts Monday
  assert.deepEqual(monthGrid(2026, 2)[0], [null, null, null, null, null, null, 1]); // March 2026 starts Sunday
});

test('monthTitle in Russian', () => {
  assert.equal(monthTitle(2026, 11), 'Декабрь 2026');
  assert.equal(monthTitle(2027, 0), 'Январь 2027');
});

test('workoutsOnDays groups ids by date', () => {
  const m = workoutsOnDays([{ id: 'a', d: '2026-12-04' }, { id: 'b', d: '2026-12-04' }, { id: 'c', d: '2026-12-08' }]);
  assert.deepEqual(m.get('2026-12-04'), ['a', 'b']);
  assert.deepEqual(m.get('2026-12-08'), ['c']);
});

test('workoutTonnage sums strength sets only, skipping incomplete ones', () => {
  assert.equal(workoutTonnage({ e: [
    { x: 'squat_barbell', s: [[60, 10], [70, 8]] },
    { x: 'run', s: [[10, 30]] },
    { x: 'pull_up', s: [[0, 5]] },
    { x: 'bench_press', s: [[40, NaN], [40, 8]] },
  ] }), 1480);
});
