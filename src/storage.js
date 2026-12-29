import { validateWorkout, newWorkoutId, pickWorkout } from './model.js?v=2026.12.29-2';
import { vkBackend } from './vk.js?v=2026.12.29-2';

const PREFIX = 'w_';
const MAX_KEYS = 1024;
const BATCH = 50;
const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

// localStorage behind the same callback API as Telegram CloudStorage.
export function localBackend(ls = globalThis.localStorage) {
  const wrap = (fn) => (...args) => {
    const cb = args.pop();
    try { cb(null, fn(...args)); } catch (e) { cb(String(e?.message ?? e)); }
  };
  return {
    setItem: wrap((k, v) => { ls.setItem(k, v); return true; }),
    getItem: wrap((k) => ls.getItem(k) ?? ''),
    getItems: wrap((keys) => Object.fromEntries(keys.map((k) => [k, ls.getItem(k) ?? '']))),
    removeItem: wrap((k) => { ls.removeItem(k); return true; }),
    getKeys: wrap(() => {
      const keys = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k?.startsWith(PREFIX)) keys.push(k);
      }
      return keys;
    }),
  };
}

export function pickBackend(vkBridge) {
  if (vkBridge) return vkBackend(vkBridge);
  const tg = globalThis.Telegram?.WebApp;
  if (tg?.initData && tg.isVersionAtLeast?.('6.9') && tg.CloudStorage) return tg.CloudStorage;
  return localBackend();
}

const call = (backend, method, ...args) =>
  new Promise((resolve, reject) => {
    backend[method](...args, (err, result) => (err ? reject(err) : resolve(result)));
  });

export function createStorage(backend) {
  const workoutKeys = async () =>
    (await call(backend, 'getKeys')).filter((k) => k.startsWith(PREFIX));

  async function list() {
    const keys = await workoutKeys();
    const out = [];
    for (let i = 0; i < keys.length; i += BATCH) {
      const values = await call(backend, 'getItems', keys.slice(i, i + BATCH));
      for (const [k, v] of Object.entries(values)) {
        try {
          const w = JSON.parse(v);
          if (w && typeof w.d === 'string' && Array.isArray(w.e)) {
            out.push({ id: k.slice(PREFIX.length), ...pickWorkout(w) });
          }
        } catch { /* skip broken value */ }
      }
    }
    return out.sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));
  }

  async function write(id, w) {
    try {
      await call(backend, 'setItem', PREFIX + id, JSON.stringify(pickWorkout(w)));
    } catch (err) {
      throw new Error(`Не удалось сохранить: ${err}`);
    }
  }

  async function save(workout, id) {
    const err = validateWorkout(workout);
    if (err) throw new Error(err);
    if (!id) {
      const keys = new Set(await workoutKeys());
      if (keys.size >= MAX_KEYS) {
        throw new Error('Хранилище заполнено (1024 тренировки). Сделайте экспорт.');
      }
      let now = Date.now();
      do { id = newWorkoutId(now++); } while (keys.has(PREFIX + id));
    }
    await write(id, workout);
    return id;
  }

  async function remove(id) {
    await call(backend, 'removeItem', PREFIX + id);
  }

  async function exportJson() {
    return JSON.stringify({ version: 1, workouts: await list() });
  }

  async function importJson(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('Файл не похож на экспорт тренировок'); }
    if (!data || data.version !== 1 || !Array.isArray(data.workouts)) {
      throw new Error('Файл не похож на экспорт тренировок');
    }
    if (data.workouts.length > MAX_KEYS) throw new Error('В файле больше 1024 тренировок');
    const ids = new Set();
    for (const w of data.workouts) {
      if (typeof w?.id !== 'string' || !ID_RE.test(w.id) || ids.has(w.id)) {
        throw new Error('В файле некорректный id тренировки');
      }
      ids.add(w.id);
      const err = validateWorkout(w);
      if (err) throw new Error(`Тренировка ${w.d}: ${err}`);
    }
    const leftovers = (await workoutKeys()).filter((k) => !ids.has(k.slice(PREFIX.length)));
    const removeLeftovers = async () => {
      for (const k of leftovers) await call(backend, 'removeItem', k);
    };
    // Normally write new data first, then drop leftovers, so a failure never leaves storage empty.
    // If old + new would exceed the key limit, leftovers must go first.
    const removeFirst = leftovers.length + ids.size > MAX_KEYS;
    try {
      if (removeFirst) await removeLeftovers();
      for (const w of data.workouts) await write(w.id, w);
      if (!removeFirst) await removeLeftovers();
    } catch (err) {
      const e = new Error(`Импорт прерван (${err?.message ?? err}), данные изменены частично — повторите импорт`);
      e.partial = true;
      throw e;
    }
    return data.workouts.length;
  }

  // Small settings (not workouts): key 's_<name>', string value.
  const getSetting = async (name) => (await call(backend, 'getItem', `s_${name}`)) ?? '';
  const setSetting = (name, value) => call(backend, 'setItem', `s_${name}`, value);

  return { list, save, remove, exportJson, importJson, getSetting, setSetting };
}
