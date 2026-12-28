import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthOf, monthsBack, parseMonth, withEntry, bwSeries, parseBodyWeight } from '../src/bodyweight.js';

test('month setting name from date', () => {
  assert.equal(monthOf('2026-12-28'), 'bw_2026-12');
});

test('monthsBack: newest first, crosses the year', () => {
  assert.deepEqual(monthsBack('2027-02-10', 4), ['bw_2027-02', 'bw_2027-01', 'bw_2026-12', 'bw_2026-11']);
});

test('parseMonth keeps only valid day → kg', () => {
  assert.deepEqual(parseMonth('{"28":62.5,"40":60,"3":"x","1":10,"2":61}'), { 2: 61, 28: 62.5 });
  assert.deepEqual(parseMonth(''), {});
  assert.deepEqual(parseMonth('garbage'), {});
});

test('withEntry adds, replaces and removes a day', () => {
  let t = withEntry('', '2026-12-28', 62.5);
  assert.deepEqual(JSON.parse(t), { 28: 62.5 });
  t = withEntry(t, '2026-12-05', 63);
  t = withEntry(t, '2026-12-28', 62);
  assert.deepEqual(JSON.parse(t), { 5: 63, 28: 62 });
  t = withEntry(t, '2026-12-05', null);
  assert.deepEqual(JSON.parse(t), { 28: 62 });
});

test('bwSeries: oldest first across months', () => {
  const s = bwSeries({ 'bw_2026-12': '{"3":62,"28":61.5}', 'bw_2026-11': '{"30":63}' });
  assert.deepEqual(s, [{ d: '2026-11-30', v: 63 }, { d: '2026-12-03', v: 62 }, { d: '2026-12-28', v: 61.5 }]);
});

test('parseBodyWeight: comma, range 20–300', () => {
  assert.equal(parseBodyWeight('62,5'), 62.5);
  assert.equal(parseBodyWeight(' 70 '), 70);
  assert.equal(parseBodyWeight(''), null);
  assert.equal(parseBodyWeight('5'), null);
  assert.equal(parseBodyWeight('500'), null);
  assert.equal(parseBodyWeight('abc'), null);
});
