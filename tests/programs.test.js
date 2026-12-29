import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAMS, getProgram, stepFor, nextSession, entriesFromProgram } from '../src/programs.js';
import { TEMPLATES } from '../src/templates.js';
import { validateWorkout, pickWorkout } from '../src/model.js';
import { getExercise } from '../src/exercises.js';

const P = getProgram('fullbody_easy');
const item = (x) => P.sessions.flatMap((s) => s.items).find((i) => i.x === x);
const w = (id, d, n, e, p = 'fullbody_easy') => ({ id, d, p, n, e });

test('Фуллбоди лёгкий старт: three sessions, all exercises known', () => {
  assert.equal(P.name, 'Фуллбоди лёгкий старт');
  assert.equal(P.progression.type, 'linear');
  assert.deepEqual(P.sessions.map((s) => s.name), ['Занятие 1', 'Занятие 2', 'Занятие 3']);
  for (const s of P.sessions) for (const i of s.items) assert.notEqual(getExercise(i.x).name, 'Неизвестное упражнение', i.x);
  assert.equal(new Set(PROGRAMS.map((p) => p.id)).size, PROGRAMS.length);
});

test('templates come from the program sessions', () => {
  assert.deepEqual(TEMPLATES.map((t) => t.name), ['Занятие 1', 'Занятие 2', 'Занятие 3']);
  assert.deepEqual(TEMPLATES[1].items.map((i) => i.x), P.sessions[1].items.map((i) => i.x));
});

test('weight steps agreed with Lena', () => {
  for (const x of ['squat_barbell', 'deadlift', 'glute_bridge']) assert.equal(stepFor(item(x), 50), 5, x);
  for (const x of ['bench_press', 'overhead_press', 'db_seated_press', 'db_incline_press', 'bent_over_row', 'db_row', 'lat_pulldown', 'seated_cable_row']) {
    assert.equal(stepFor(item(x), 50), 2.5, x);
  }
  for (const x of ['lateral_raise', 'goblet_squat', 'hyperextension', 'pull_up', 'run']) assert.equal(stepFor(item(x), 50), 0, x);
});

test('romanian deadlift: +5 below 60 kg, +2,5 from 60', () => {
  assert.equal(stepFor(item('romanian_deadlift'), 55), 5);
  assert.equal(stepFor(item('romanian_deadlift'), 60), 2.5);
  assert.equal(stepFor(item('romanian_deadlift'), 70), 2.5);
});

test('next session: first when nothing done, then rotates, wraps around', () => {
  assert.equal(nextSession(P, []).name, 'Занятие 1');
  const hist = [w('b', '2026-12-20', 's2', []), w('a', '2026-12-18', 's1', [])];
  assert.equal(nextSession(P, hist).name, 'Занятие 3');
  assert.equal(nextSession(P, [w('c', '2026-12-22', 's3', []), ...hist]).name, 'Занятие 1');
});

test('next session ignores workouts of other programs and without a program', () => {
  const hist = [w('z', '2026-12-25', 's1', [], 'other'), { id: 'y', d: '2026-12-24', e: [] }, w('a', '2026-12-18', 's1', [])];
  assert.equal(nextSession(P, hist).name, 'Занятие 2');
});

test('next session: same date — later id wins', () => {
  const hist = [w('a', '2026-12-20', 's1', []), w('b', '2026-12-20', 's2', [])];
  assert.equal(nextSession(P, hist).name, 'Занятие 3');
});

const s1 = () => P.sessions[0];
const squat = (sets) => ({ x: 'squat_barbell', s: sets });

test('first time in the program: no weight, reps from lower bound', () => {
  const en = entriesFromProgram(P, s1(), [{ id: 'old', d: '2026-12-01', e: [squat([[60, 10]])] }]);
  assert.deepEqual(en[0].s, [['', '6'], ['', '6'], ['', '6']]);
  assert.match(en[0].hint, /первый раз/);
});

test('all sets at the top of the range: weight + step, reps back to lower bound', () => {
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [squat([[60, 10], [60, 10], [60, 10]])])]);
  assert.deepEqual(en[0].s, [['65', '6'], ['65', '6'], ['65', '6']]);
  assert.equal(en[0].hint, '+5 кг: в прошлый раз все 3 × 10');
});

test('not all sets at the top: same weights and reps, goal shown', () => {
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [squat([[60, 10], [60, 9], [57.5, 8]])])]);
  assert.deepEqual(en[0].s, [['60', '10'], ['60', '10'], ['57,5', '10']]);
  assert.equal(en[0].hint, 'вес тот же, +2 повтора (цель — 3 × 10)');
});

test('fewer sets than planned is not a success', () => {
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [squat([[60, 10], [60, 10]])])]);
  assert.equal(en[0].s[0][0], '60');
  assert.equal(en[0].s.length, 3);
});

test('success uses the heaviest set as the base', () => {
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [squat([[62.5, 10], [60, 10], [60, 11]])])]);
  assert.equal(en[0].s[0][0], '67,5');
});

test('exercise without progression repeats last time', () => {
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [{ x: 'lateral_raise', s: [[6, 15], [6, 15]] }])]);
  const lr = en.find((e) => e.x === 'lateral_raise');
  assert.deepEqual(lr.s, [['6', '15'], ['6', '15']]);
  assert.equal(lr.hint, 'как в прошлый раз');
});

test('progression looks only at this program, newest first', () => {
  const hist = [
    { id: 'n', d: '2026-12-22', e: [squat([[100, 10], [100, 10], [100, 10]])] },
    w('b', '2026-12-21', 's1', [squat([[60, 8], [60, 8], [60, 8]])]),
    w('a', '2026-12-18', 's1', [squat([[60, 10], [60, 10], [60, 10]])]),
  ];
  assert.equal(entriesFromProgram(P, s1(), hist)[0].s[0][0], '60');
});

test('bodyweight exercise first time gets 0 kg', () => {
  const pu = entriesFromProgram(P, P.sessions[2], []).find((e) => e.x === 'pull_up');
  assert.deepEqual(pu.s[0], ['0', '3']);
});

test('workout keeps program and session; bad values rejected', () => {
  const ok = { d: '2026-12-20', p: 'fullbody_easy', n: 's1', e: [squat([[60, 10]])] };
  assert.equal(validateWorkout(ok), null);
  assert.deepEqual(pickWorkout(ok), ok);
  assert.ok(validateWorkout({ ...ok, p: 5 }));
  assert.ok(validateWorkout({ ...ok, n: 'x'.repeat(60) }));
  assert.deepEqual(Object.keys(pickWorkout({ d: '2026-12-20', e: [] })), ['d', 'e']);
});

// Old workouts saved via «+ Занятие…» have no p/n — recognize them by their exercises.
const legacy = (id, d, k, sets = [[60, 10], [60, 10], [60, 10]]) => ({
  id, d, e: P.sessions[k].items.map((i) => ({ x: i.x, s: i.x === 'squat_barbell' ? sets : [[10, 10]] })),
});

test('legacy workouts count as program sessions for the next one', () => {
  const hist = [legacy('c', '2026-12-26', 1), legacy('b', '2026-12-24', 0)];
  assert.equal(nextSession(P, hist).name, 'Занятие 3');
});

test('legacy workout with only half or less of a session is not recognized', () => {
  const partial = { id: 'x', d: '2026-12-26', e: [{ x: 'squat_barbell', s: [[60, 10]] }] };
  assert.equal(nextSession(P, [partial]).name, 'Занятие 1');
});

test('progression uses legacy workouts too', () => {
  const en = entriesFromProgram(P, s1(), [legacy('b', '2026-12-24', 0)]);
  assert.deepEqual(en[0].s[0], ['65', '6']);
});

test('workout of another program is never recognized as this one', () => {
  const other = { ...legacy('b', '2026-12-24', 1), p: 'other', n: 's1' };
  assert.equal(nextSession(P, [other]).name, 'Занятие 1');
});

test('weight not raised: every set gets +2 reps, capped at the top', () => {
  assert.equal(P.progression.repStep, 2);
  const row = { x: 'bent_over_row', s: [[30, 8], [30, 11], [30, 12]] };
  const en = entriesFromProgram(P, s1(), [w('a', '2026-12-20', 's1', [row])]).find((e) => e.x === 'bent_over_row');
  assert.deepEqual(en.s, [['30', '10'], ['30', '12'], ['30', '12']]);
});

import { parseActives, afterStart, KINDS } from '../src/programs.js';

test('every program has a known kind', () => {
  for (const p of PROGRAMS) assert.ok(KINDS[p.kind], p.id);
  assert.equal(P.kind, 'gym');
});

test('parseActives: default — first gym program active, no start', () => {
  const def = { gym: { id: 'fullbody_easy', start: null } };
  assert.deepEqual(parseActives(''), def);
  assert.deepEqual(parseActives('garbage'), def);
  assert.deepEqual(parseActives('{"gym":{"id":"nope"}}'), {});
});

test('parseActives: keeps one valid program per kind, drops wrong kind', () => {
  const a = { gym: { id: 'fullbody_easy', start: { d: '2026-12-28', skip: ['x'] } } };
  assert.deepEqual(parseActives(JSON.stringify(a)), a);
  assert.deepEqual(parseActives(JSON.stringify({ run: { id: 'fullbody_easy', start: null } })), {});
});

test('afterStart: drops workouts before the start and those already there on the start day', () => {
  const ws = [{ id: 'old', d: '2026-12-20' }, { id: 'x', d: '2026-12-28' }, { id: 'new', d: '2026-12-28' }, { id: 'later', d: '2026-12-30' }];
  assert.deepEqual(afterStart(ws, { d: '2026-12-28', skip: ['x'] }).map((w) => w.id), ['new', 'later']);
  assert.equal(afterStart(ws, null).length, 4);
});

test('after a fresh start: next is Занятие 1 and weights are empty', () => {
  const hist = [w('a', '2026-12-20', 's1', [squat([[60, 10], [60, 10], [60, 10]])])];
  const since = afterStart(hist, { d: '2026-12-28', skip: [] });
  assert.equal(nextSession(P, since).name, 'Занятие 1');
  assert.equal(entriesFromProgram(P, s1(), since)[0].s[0][0], '');
});

const RUN = getProgram('run_test');

test('test running program: kind run, three sessions of running', () => {
  assert.ok(RUN);
  assert.equal(RUN.kind, 'run');
  assert.equal(RUN.sessions.length, 3);
  for (const s of RUN.sessions) for (const i of s.items) assert.equal(getExercise(i.x).type, 'cardio');
});

const runW = (id, d, n, s) => ({ id, d, p: 'run_test', n, e: [{ x: 'run', s }] });

test('run first time: speed empty, minutes from lower bound, cardio wording', () => {
  const en = entriesFromProgram(RUN, RUN.sessions[0], [])[0];
  assert.deepEqual(en.s, [['', '20']]);
  assert.equal(en.hint, 'первый раз — впиши скорость, цель 1 × 20–30 мин');
});

test('run not at the top: same speed, +2 min', () => {
  const en = entriesFromProgram(RUN, RUN.sessions[0], [runW('a', '2026-12-20', 's1', [[8, 20]])])[0];
  assert.deepEqual(en.s, [['8', '22']]);
  assert.equal(en.hint, 'скорость та же, +2 мин (цель — 1 × 30 мин)');
});

test('run at the top: +0,5 km/h, minutes back to lower bound', () => {
  const en = entriesFromProgram(RUN, RUN.sessions[0], [runW('a', '2026-12-20', 's1', [[8, 30]])])[0];
  assert.deepEqual(en.s, [['8,5', '20']]);
  assert.equal(en.hint, '+0,5 км/ч: в прошлый раз все 1 × 30 мин');
});

test('gym and run programs are active in parallel', () => {
  const a = { gym: { id: 'fullbody_easy', start: null }, run: { id: 'run_test', start: null } };
  assert.deepEqual(parseActives(JSON.stringify(a)), a);
});
