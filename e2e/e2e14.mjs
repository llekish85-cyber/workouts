import puppeteer from 'puppeteer-core';
const SP = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');
const sel = (i, j, k) => `input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`;
const setVal = async (i, j, k, v) => { await page.click(sel(i, j, k), { clickCount: 3 }); await page.type(sel(i, j, k), v); };

// Fake VK Bridge: VK storage kept in localStorage 'vkfake' (so it survives reload), calls logged.
await page.evaluateOnNewDocument(() => {
  const load = () => JSON.parse(localStorage.getItem('vkfake') || '{}');
  const save = (m) => localStorage.setItem('vkfake', JSON.stringify(m));
  window.vkCalls = [];
  window.vkBridge = {
    send: async (method, p = {}) => {
      window.vkCalls.push(method);
      const m = load();
      if (method === 'VKWebAppInit') return { result: true };
      if (method === 'VKWebAppStorageSet') { m[p.key] = p.value; save(m); return { result: true }; }
      if (method === 'VKWebAppStorageGet') return { keys: p.keys.map((key) => ({ key, value: m[key] ?? '' })) };
      if (method === 'VKWebAppStorageGetKeys') return { keys: Object.keys(m).slice(p.offset, p.offset + p.count) };
      throw { error_data: { error_reason: 'unsupported' } };
    },
  };
});
const URL = 'http://localhost:8000/?vk_app_id=123&vk_user_id=1&sign=abc';
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.evaluate(() => (localStorage.clear(), localStorage.setItem('s_intro', '1'), localStorage.setItem('vkfake', JSON.stringify({ s_intro: '1' }))));
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);

check('VK init sent', await page.evaluate(() => window.vkCalls.includes('VKWebAppInit')));
check('home rendered with HTML buttons', (await text()).includes('+ Новая тренировка'));
await page.click('[data-act=new]'); await wait(150);
await page.select('#add-ex', 'squat_barbell'); await wait(100);
await setVal(0, 0, 0, '60'); await setVal(0, 0, 1, '10');
await page.click('[data-act=save]'); await wait(400);
if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(400); }
check('workout stored in VK storage', await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('vkfake') || '{}')).some((k) => k.startsWith('w_'))));
check('not in plain localStorage', await page.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('w_'))));
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('survives reload', (await text()).includes('60 кг'));
// delete → removed from list
await page.click('.workout'); await wait(200);
await page.click('[data-act=del-workout]'); await wait(400);
check('deleted workout gone', (await text()).includes('Пока нет тренировок'));
await page.screenshot({ path: SP + '/vk-home.png' });
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
