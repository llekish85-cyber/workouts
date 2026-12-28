import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, localBackend } from '../src/storage.js';
import { createOfflineStore } from '../src/offline.js';

// In-memory localStorage.
function memLs() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

// Cloud backend that can be switched to 'ok', 'hang' (no callback) or 'fail'.
function switchable() {
  const inner = localBackend(memLs());
  const b = { mode: 'ok' };
  for (const name of ['setItem', 'getItem', 'getItems', 'removeItem', 'getKeys']) {
    b[name] = (...args) => {
      if (b.mode === 'hang') return;
      if (b.mode === 'fail') return args.pop()('NETWORK');
      inner[name](...args);
    };
  }
  return b;
}

const w = (d, weight = 60) => ({ d, e: [{ x: 'squat_barbell', s: [[weight, 10]] }] });

function setup() {
  const cloud = switchable();
  const storage = createStorage(cloud);
  const ls = memLs();
  const store = createOfflineStore(storage, ls, { timeoutMs: 20 });
  return { cloud, storage, ls, store };
}

test('online list returns cloud workouts and is not offline', async () => {
  const { storage, store } = setup();
  await storage.save(w('2026-12-01'), 'a');
  const r = await store.list();
  assert.equal(r.offline, false);
  assert.deepEqual(r.workouts.map((x) => x.id), ['a']);
});

test('when cloud hangs, list falls back to the last loaded copy', async () => {
  const { cloud, storage, store } = setup();
  await storage.save(w('2026-12-01'), 'a');
  await store.list();
  cloud.mode = 'hang';
  const r = await store.list();
  assert.equal(r.offline, true);
  assert.deepEqual(r.workouts.map((x) => x.id), ['a']);
});

test('online save goes to the cloud', async () => {
  const { storage, store } = setup();
  const r = await store.save(w('2026-12-02'));
  assert.equal(r.queued, false);
  assert.deepEqual((await storage.list()).map((x) => x.id), [r.id]);
});

test('save while cloud hangs is kept on the phone and shown as pending', async () => {
  const { cloud, store } = setup();
  cloud.mode = 'hang';
  const r = await store.save(w('2026-12-02'));
  assert.equal(r.queued, true);
  const l = await store.list();
  assert.equal(l.workouts.length, 1);
  assert.equal(l.workouts[0].id, r.id);
  assert.equal(l.workouts[0].pending, true);
});

test('save while cloud errors is kept on the phone', async () => {
  const { cloud, store } = setup();
  cloud.mode = 'fail';
  const r = await store.save(w('2026-12-02'));
  assert.equal(r.queued, true);
  assert.equal(store.pendingCount(), 1);
});

test('pending survives a restart (new store over the same localStorage)', async () => {
  const { cloud, storage, ls, store } = setup();
  cloud.mode = 'hang';
  await store.save(w('2026-12-02'));
  const again = createOfflineStore(storage, ls, { timeoutMs: 20 });
  assert.equal(again.pendingCount(), 1);
});

test('sync sends pending workouts once the cloud is back', async () => {
  const { cloud, storage, store } = setup();
  cloud.mode = 'hang';
  const { id } = await store.save(w('2026-12-02'));
  cloud.mode = 'ok';
  assert.equal(await store.sync(), 0);
  assert.equal(store.pendingCount(), 0);
  assert.deepEqual((await storage.list()).map((x) => x.id), [id]);
  const l = await store.list();
  assert.equal(l.workouts[0].pending, undefined);
});

test('sync while still offline keeps pending', async () => {
  const { cloud, store } = setup();
  cloud.mode = 'fail';
  await store.save(w('2026-12-02'));
  assert.equal(await store.sync(), 1);
  assert.equal(store.pendingCount(), 1);
});

test('editing a workout offline: pending version wins over the cloud one', async () => {
  const { cloud, storage, store } = setup();
  await storage.save(w('2026-12-01', 50), 'a');
  await store.list();
  cloud.mode = 'hang';
  await store.save(w('2026-12-01', 70), 'a');
  cloud.mode = 'ok';
  store.sync = undefined; // list must merge on its own
  const l = await store.list();
  assert.equal(l.workouts.length, 1);
  assert.equal(l.workouts[0].e[0].s[0][0], 70);
  assert.equal(l.workouts[0].pending, true);
});

test('invalid workout is rejected, not queued', async () => {
  const { cloud, store } = setup();
  cloud.mode = 'hang';
  await assert.rejects(store.save({ d: '2026-12-02', e: [] }));
  assert.equal(store.pendingCount(), 0);
});

test('delete without connection says internet is needed', async () => {
  const { cloud, storage, store } = setup();
  await storage.save(w('2026-12-01'), 'a');
  cloud.mode = 'hang';
  await assert.rejects(store.remove('a'), /интернет/);
});

test('online delete removes it from the cloud and the local copy', async () => {
  const { cloud, storage, store } = setup();
  await storage.save(w('2026-12-01'), 'a');
  await store.list();
  await store.remove('a');
  cloud.mode = 'hang';
  assert.deepEqual((await store.list()).workouts, []);
});

test('new ids do not collide with known workouts', async () => {
  const { cloud, store } = setup();
  cloud.mode = 'hang';
  const a = await store.save(w('2026-12-02'));
  const b = await store.save(w('2026-12-03'));
  assert.notEqual(a.id, b.id);
});

test('settings: saved to the cloud and read back', async () => {
  const { store, storage, ls } = setup();
  await store.setSetting('days', '[1,3,5]');
  const fresh = createOfflineStore(storage, memLs(), { timeoutMs: 20 });
  assert.equal(await fresh.getSetting('days'), '[1,3,5]');
  assert.ok(ls);
});

test('settings offline: kept locally and sent by sync', async () => {
  const { cloud, store, storage } = setup();
  cloud.mode = 'hang';
  await store.setSetting('days', '[2]');
  assert.equal(await store.getSetting('days'), '[2]');
  cloud.mode = 'ok';
  await store.sync();
  const fresh = createOfflineStore(storage, memLs(), { timeoutMs: 20 });
  assert.equal(await fresh.getSetting('days'), '[2]');
});

test('settings: empty string when never set', async () => {
  const { store } = setup();
  assert.equal(await store.getSetting('days'), '');
});
