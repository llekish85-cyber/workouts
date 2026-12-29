import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vkBackend, isVkLaunch } from '../src/vk.js';
import { createStorage } from '../src/storage.js';
import { validateWorkout } from '../src/model.js';

// Fake VK Bridge: same methods and shapes as VKWebAppStorage*. A removed key stays with ''.
function fakeBridge() {
  const m = new Map();
  const calls = [];
  return {
    m, calls,
    send: async (method, p = {}) => {
      calls.push(method);
      if (method === 'VKWebAppStorageSet') {
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(p.key)) throw { error_type: 'client_error', error_data: { error_reason: 'bad key' } };
        m.set(p.key, p.value); return { result: true };
      }
      if (method === 'VKWebAppStorageGet') return { keys: p.keys.map((key) => ({ key, value: m.get(key) ?? '' })) };
      if (method === 'VKWebAppStorageGetKeys') return { keys: [...m.keys()].slice(p.offset, p.offset + p.count) };
      throw new Error('unknown ' + method);
    },
  };
}

test('detects a VK launch by its signed URL params', () => {
  assert.equal(isVkLaunch('?vk_app_id=123&vk_user_id=1&sign=abc'), true);
  assert.equal(isVkLaunch('?tgWebAppData=x'), false);
  assert.equal(isVkLaunch(''), false);
});

test('workouts save, list and delete through VK storage', async () => {
  const b = fakeBridge();
  const s = createStorage(vkBackend(b));
  const id = await s.save({ d: '2026-12-29', e: [{ x: 'squat_barbell', s: [[60, 10]] }] });
  assert.deepEqual((await s.list()).map((w) => w.id), [id]);
  await s.remove(id);
  assert.deepEqual(await s.list(), []);
});

test('removed keys (empty value) are not listed as keys', async () => {
  const b = fakeBridge();
  const be = vkBackend(b);
  b.m.set('w_a', '{"d":"2026-12-01","e":[]}');
  b.m.set('w_gone', '');
  const keys = await new Promise((res, rej) => be.getKeys((e, k) => (e ? rej(e) : res(k))));
  assert.deepEqual(keys, ['w_a']);
});

test('getKeys pages through more than 1000 keys', async () => {
  const b = fakeBridge();
  for (let i = 0; i < 1203; i++) b.m.set(`w_${i}`, 'x');
  const keys = await new Promise((res) => vkBackend(b).getKeys((e, k) => res(k)));
  assert.equal(keys.length, 1203);
});

test('settings work in VK', async () => {
  const s = createStorage(vkBackend(fakeBridge()));
  assert.equal(await s.getSetting('days'), '');
  await s.setSetting('days', '[1,3]');
  assert.equal(await s.getSetting('days'), '[1,3]');
});

test('bridge errors come back as a readable error', async () => {
  const be = vkBackend(fakeBridge());
  const err = await new Promise((res) => be.setItem('bad key!', 'v', (e) => res(e)));
  assert.match(String(err), /bad key/);
});

test('value limit is 4096 bytes: long Cyrillic comment is rejected', () => {
  const big = { d: '2026-12-29', c: 'я'.repeat(500), e: Array.from({ length: 65 }, () => ({ x: 'squat_barbell', s: [[60, 10], [60, 10], [60, 10]] })) };
  assert.ok(JSON.stringify(big).length < 4096);
  assert.match(validateWorkout(big) ?? '', /слишком/i);
});
