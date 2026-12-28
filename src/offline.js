import { validateWorkout, newWorkoutId, pickWorkout } from './model.js?v=2026.12.28-5';

const CACHE_KEY = 'cache_v1';     // last list loaded from the cloud
const PENDING_KEY = 'pending_v1'; // { id: workout } saved without connection
const SETTINGS_KEY = 'settings_v1'; // { name: { v: value, dirty: bool } } — local copy of settings

export const OFFLINE_DELETE_MSG = 'Удаление доступно только с интернетом';

export function withTimeout(promise, ms) {
  let t;
  return Promise.race([
    promise,
    new Promise((_, reject) => { t = setTimeout(() => reject(new Error('Нет связи')), ms); }),
  ]).finally(() => clearTimeout(t));
}

const sortWorkouts = (list) => list.sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));

// Wraps cloud storage: saves fall back to the phone when there is no connection
// and are sent later by sync(); reads fall back to the last loaded copy.
export function createOfflineStore(storage, ls = globalThis.localStorage, { timeoutMs = 5000 } = {}) {
  const read = (key, fallback) => {
    try { return JSON.parse(ls.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => { try { ls.setItem(key, JSON.stringify(value)); } catch { /* storage full */ } };

  let cache = read(CACHE_KEY, []);
  let pending = read(PENDING_KEY, {});
  if (!Array.isArray(cache)) cache = [];
  if (!pending || typeof pending !== 'object') pending = {};

  let settings = read(SETTINGS_KEY, {});
  if (!settings || typeof settings !== 'object') settings = {};
  const saveSettings = () => write(SETTINGS_KEY, settings);

  const saveCache = () => write(CACHE_KEY, cache);
  const savePending = () => write(PENDING_KEY, pending);
  const upsertCache = (id, w) => { cache = [...cache.filter((x) => x.id !== id), { id, ...pickWorkout(w) }]; saveCache(); };

  const merged = () => {
    const out = cache.filter((x) => !pending[x.id]);
    for (const [id, w] of Object.entries(pending)) out.push({ id, ...pickWorkout(w), pending: true });
    return sortWorkouts(out);
  };

  async function list() {
    try {
      cache = await withTimeout(storage.list(), timeoutMs);
      saveCache();
      return { workouts: merged(), offline: false };
    } catch {
      return { workouts: merged(), offline: true };
    }
  }

  function freshId() {
    const known = new Set([...cache.map((x) => x.id), ...Object.keys(pending)]);
    let now = Date.now();
    let id;
    do { id = newWorkoutId(now++); } while (known.has(id));
    return id;
  }

  async function save(workout, id) {
    const err = validateWorkout(workout);
    if (err) throw new Error(err);
    id ||= freshId();
    try {
      await withTimeout(storage.save(workout, id), timeoutMs);
      delete pending[id];
      savePending();
      upsertCache(id, workout);
      return { id, queued: false };
    } catch {
      // A late success is harmless: sync rewrites the same id.
      pending[id] = pickWorkout(workout);
      savePending();
      return { id, queued: true };
    }
  }

  async function remove(id) {
    try {
      await withTimeout(storage.remove(id), timeoutMs);
    } catch {
      throw new Error(OFFLINE_DELETE_MSG);
    }
    delete pending[id];
    savePending();
    cache = cache.filter((x) => x.id !== id);
    saveCache();
  }

  async function getSetting(name) {
    if (settings[name]?.dirty) return settings[name].v;
    try {
      const v = await withTimeout(storage.getSetting(name), timeoutMs);
      settings[name] = { v };
      saveSettings();
      return v;
    } catch {
      return settings[name]?.v ?? '';
    }
  }

  async function setSetting(name, value) {
    settings[name] = { v: value, dirty: true };
    saveSettings();
    try {
      await withTimeout(storage.setSetting(name, value), timeoutMs);
      if (settings[name]?.v === value) { settings[name] = { v: value }; saveSettings(); }
    } catch { /* sent later by sync() */ }
  }

  // Sends pending settings and workouts; returns how many workouts are still waiting.
  async function sync() {
    for (const [name, { v, dirty }] of Object.entries(settings)) {
      if (!dirty) continue;
      try { await withTimeout(storage.setSetting(name, v), timeoutMs); } catch { break; }
      if (settings[name]?.v === v) { settings[name] = { v }; saveSettings(); }
    }
    for (const [id, w] of Object.entries(pending)) {
      try {
        await withTimeout(storage.save(w, id), timeoutMs);
      } catch {
        break;
      }
      delete pending[id];
      savePending();
      upsertCache(id, w);
    }
    return Object.keys(pending).length;
  }

  const pendingCount = () => Object.keys(pending).length + Object.values(settings).filter((x) => x.dirty).length;

  return { list, save, remove, sync, pendingCount, getSetting, setSetting };
}
