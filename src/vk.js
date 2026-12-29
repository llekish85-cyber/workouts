// VK Mini Apps: storage via VK Bridge (VKWebAppStorage*), behind the same callback API
// as Telegram CloudStorage. VK has no "remove": a removed key is set to '' and skipped.
// Limits: key [A-Za-z0-9_-]{1,100}, value ≤ 4096 bytes, 1000 keys per user.
export const VK_BRIDGE_URL = 'https://unpkg.com/@vkontakte/vk-bridge@2.15.11/dist/browser.min.js';

// VK opens the app with signed launch params in the URL.
export function isVkLaunch(search = globalThis.location?.search ?? '') {
  const q = new URLSearchParams(search);
  return q.has('vk_app_id') && q.has('sign');
}

const reason = (e) => e?.error_data?.error_reason ?? e?.error_data?.error_msg ?? e?.message ?? String(e);
const GET_BATCH = 50;
const KEYS_PAGE = 1000;

export function vkBackend(bridge) {
  const wrap = (fn) => (...args) => {
    const cb = args.pop();
    fn(...args).then((r) => cb(null, r), (e) => cb(reason(e)));
  };
  const get = async (keys) => {
    const out = {};
    for (let i = 0; i < keys.length; i += GET_BATCH) {
      const r = await bridge.send('VKWebAppStorageGet', { keys: keys.slice(i, i + GET_BATCH) });
      for (const { key, value } of r.keys) out[key] = value ?? '';
    }
    return out;
  };
  return {
    setItem: wrap(async (key, value) => { await bridge.send('VKWebAppStorageSet', { key, value }); return true; }),
    getItem: wrap(async (key) => (await get([key]))[key] ?? ''),
    getItems: wrap(get),
    removeItem: wrap(async (key) => { await bridge.send('VKWebAppStorageSet', { key, value: '' }); return true; }),
    getKeys: wrap(async () => {
      const all = [];
      for (let offset = 0; ; offset += KEYS_PAGE) {
        const { keys } = await bridge.send('VKWebAppStorageGetKeys', { count: KEYS_PAGE, offset });
        all.push(...keys);
        if (keys.length < KEYS_PAGE) break;
      }
      const values = await get(all);
      return all.filter((k) => values[k] !== '');
    }),
  };
}

// Loads VK Bridge and tells VK the app is ready. Returns the bridge or null.
export async function initVk() {
  if (!isVkLaunch()) return null;
  if (!globalThis.vkBridge) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = VK_BRIDGE_URL;
      s.onload = resolve;
      s.onerror = () => reject(new Error('VK Bridge не загрузился'));
      document.head.appendChild(s);
    });
  }
  const bridge = globalThis.vkBridge;
  // Don't hang the app if VK never answers.
  try { await Promise.race([bridge.send('VKWebAppInit'), new Promise((r) => setTimeout(r, 3000))]); } catch { /* still usable */ }
  return bridge;
}
