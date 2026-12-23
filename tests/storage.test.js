import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, localBackend } from '../src/storage.js';

// Fake with the Telegram CloudStorage callback API.
function fakeCloud() {
  const map = new Map();
  const b = {
    map,
    failNext: false,
    setItem(k, v, cb) {
      if (b.failNext) { b.failNext = false; return cb('STORAGE_ERROR'); }
      map.set(k, v); cb(null, true);
    },
    getItem(k, cb) { cb(null, map.get(k) ?? ''); },
    getItems(keys, cb) {
      if (keys.length > 50) return cb('TOO_MANY_KEYS');
      cb(null, Object.fromEntries(keys.map((k) => [k, map.get(k) ?? ''])));
    },
    removeItem(k, cb) { map.delete(k); cb(null, true); },
    removeItems(keys, cb) { keys.forEach((k) => map.delete(k)); cb(null, true); },
    getKeys(cb) { cb(null, [...map.keys()]); },
  };
  return b;
}

const w = (d, weight = 60) => ({ d, e: [{ x: 'squat_barbell', s: [[weight, 10]] }] });

test('save then list returns workouts newest first', async () => {
  const s = createStorage(fakeCloud());
  await s.save(w('2026-12-01'));
  await s.save(w('2026-12-20'));
  const list = await s.list();
  assert.deepEqual(list.map((x) => x.d), ['2026-12-20', '2026-12-01']);
  assert.equal(typeof list[0].id, 'string');
});

test('save with id overwrites; remove deletes', async () => {
  const b = fakeCloud();
  const s = createStorage(b);
  const id = await s.save(w('2026-12-01'));
  await s.save(w('2026-12-01', 80), id);
  let list = await s.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].e[0].s[0][0], 80);
  await s.remove(id);
  list = await s.list();
  assert.equal(list.length, 0);
});

test('invalid workout is rejected and nothing is written', async () => {
  const b = fakeCloud();
  const s = createStorage(b);
  await assert.rejects(s.save({ d: '2026-12-01', e: [] }));
  assert.equal(b.map.size, 0);
});

test('backend error rejects with readable message', async () => {
  const b = fakeCloud();
  const s = createStorage(b);
  b.failNext = true;
  await assert.rejects(s.save(w('2026-12-01')), /^Error: Не удалось сохранить/);
});

test('full storage rejects new workout but allows editing existing', async () => {
  const b = fakeCloud();
  for (let i = 0; i < 1024; i++) b.map.set('w_k' + i, JSON.stringify(w('2026-01-01')));
  const s = createStorage(b);
  await assert.rejects(s.save(w('2026-12-01')), /Хранилище заполнено/);
  await s.save(w('2026-12-01'), 'k5');
  assert.equal(JSON.parse(b.map.get('w_k5')).d, '2026-12-01');
});

test('list loads in batches and skips broken values', async () => {
  const b = fakeCloud();
  for (let i = 0; i < 120; i++) b.map.set('w_k' + i, JSON.stringify(w('2026-01-01')));
  b.map.set('w_bad', 'не json');
  b.map.set('other', 'x');
  const s = createStorage(b);
  const list = await s.list();
  assert.equal(list.length, 120);
});

test('export then import restores the same workouts', async () => {
  const s1 = createStorage(fakeCloud());
  await s1.save(w('2026-12-01'), 'a');
  await s1.save(w('2026-12-02', 70), 'b');
  const json = await s1.exportJson();
  assert.equal(JSON.parse(json).version, 1);
  const s2 = createStorage(fakeCloud());
  await s2.save(w('2025-01-01'), 'old');
  assert.equal(await s2.importJson(json), 2);
  assert.deepEqual(await s2.list(), await s1.list());
});

test('broken import is rejected and existing data stays intact', async () => {
  const b = fakeCloud();
  const s = createStorage(b);
  await s.save(w('2026-12-01'), 'keep');
  const before = new Map(b.map);
  await assert.rejects(s.importJson('{"version":1,"workouts":[{"id":"a","d":"bad","e":[]}]}'));
  await assert.rejects(s.importJson('мусор'));
  await assert.rejects(s.importJson('{"foo":1}'));
  assert.deepEqual(b.map, before);
});

function capped(b, cap = 1024) {
  const set = b.setItem;
  b.setItem = (k, v, cb) => (!b.map.has(k) && b.map.size >= cap ? cb('KEYS_TOO_MANY') : set(k, v, cb));
  return b;
}

test('import that would exceed 1024 keys alongside old data still succeeds', async () => {
  const src = fakeCloud();
  for (let i = 0; i < 600; i++) src.map.set('w_new' + i, JSON.stringify(w('2026-02-01')));
  const json = await createStorage(src).exportJson();
  const b = capped(fakeCloud());
  for (let i = 0; i < 600; i++) b.map.set('w_old' + i, JSON.stringify(w('2026-01-01')));
  assert.equal(await createStorage(b).importJson(json), 600);
  assert.equal(b.map.size, 600);
  assert.ok([...b.map.keys()].every((k) => k.startsWith('w_new')));
});

test('failure during import write phase says data was partly changed', async () => {
  const b = fakeCloud();
  const s = createStorage(b);
  await s.save(w('2026-12-01'), 'a');
  const json = JSON.stringify({ version: 1, workouts: [{ id: 'x', ...w('2026-12-05') }, { id: 'y', ...w('2026-12-06') }] });
  let n = 0;
  const set = b.setItem;
  b.setItem = (k, v, cb) => (++n === 2 ? cb('NETWORK') : set(k, v, cb));
  await assert.rejects(s.importJson(json), (err) => err.partial === true && /прерван/.test(err.message));
});

test('localBackend works with save/list/remove', async () => {
  const data = {};
  const ls = {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    key: (i) => Object.keys(data)[i] ?? null,
    get length() { return Object.keys(data).length; },
  };
  data.unrelated = 'x';
  const s = createStorage(localBackend(ls));
  const id = await s.save(w('2026-12-01'));
  assert.equal((await s.list()).length, 1);
  await s.remove(id);
  assert.equal((await s.list()).length, 0);
  assert.equal(data.unrelated, 'x');
});

test('feeling and comment survive save, list, export and import', async () => {
  const s1 = createStorage(fakeCloud());
  await s1.save({ ...w('2026-12-01'), f: 2, c: 'норм' }, 'a');
  const [got] = await s1.list();
  assert.equal(got.f, 2);
  assert.equal(got.c, 'норм');
  const s2 = createStorage(fakeCloud());
  await s2.importJson(await s1.exportJson());
  assert.deepEqual(await s2.list(), await s1.list());
});

test('workout without feeling has no f/c keys stored', async () => {
  const b = fakeCloud();
  await createStorage(b).save(w('2026-12-01'), 'a');
  assert.deepEqual(Object.keys(JSON.parse(b.map.get('w_a'))), ['d', 'e']);
});
