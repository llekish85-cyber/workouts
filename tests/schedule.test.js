import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDays, nextPlannedDate, plannedDates, formatPlanned } from '../src/schedule.js';

// 2026-12-28 is a Monday.
const MON = '2026-12-28';

test('parseDays keeps valid weekdays 1..7, sorted, unique', () => {
  assert.deepEqual(parseDays('[5,1,3,3,9,"x"]'), [1, 3, 5]);
  assert.deepEqual(parseDays(''), []);
  assert.deepEqual(parseDays('garbage'), []);
});

test('no days set → no planned date', () => {
  assert.equal(nextPlannedDate([], MON, false), null);
});

test('today is a training day and nothing done yet → today', () => {
  assert.equal(nextPlannedDate([1, 3, 5], MON, false), MON);
});

test('today done → next training day', () => {
  assert.equal(nextPlannedDate([1, 3, 5], MON, true), '2026-12-30');
});

test('wraps over the week and the year', () => {
  assert.equal(nextPlannedDate([1], '2026-12-29', false), '2027-01-04');
  assert.equal(nextPlannedDate([5], '2026-12-31', false), '2027-01-01');
});

test('planned dates in a month: from today on, not on days with workouts', () => {
  const s = plannedDates([1, 3, 5], 2026, 11, MON, new Set(['2026-12-30']), false);
  assert.deepEqual([...s], [MON]);
  const done = plannedDates([1, 3, 5], 2026, 11, MON, new Set([MON]), true);
  assert.deepEqual([...done], ['2026-12-30']);
  const jan = plannedDates([1], 2027, 0, MON, new Set(), false);
  assert.deepEqual([...jan], ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
});

test('formatPlanned: сегодня / завтра / weekday and date', () => {
  assert.equal(formatPlanned(MON, MON), 'сегодня');
  assert.equal(formatPlanned('2026-12-29', MON), 'завтра');
  assert.equal(formatPlanned('2026-12-30', MON), 'ср, 30 декабря');
});
