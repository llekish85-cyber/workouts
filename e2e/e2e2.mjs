import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const skipFb = async () => { if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(300); } };
const has = (sel) => page.$(sel).then(Boolean);
const text = () => page.$eval('#app', (e) => e.innerText);

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => (localStorage.clear(), localStorage.setItem('s_intro', '1')));
await page.reload({ waitUntil: 'networkidle0' });

check('file picker accepts any file', !(await page.$eval('#import-file', (e) => e.hasAttribute('accept'))));

// text import
await page.click('[data-act=settings]'); await wait(200);
check('import-from-text button exists', await has('[data-act=import-text]'));
if (await has('[data-act=import-text]')) {
  await page.click('[data-act=import-text]'); await wait(150);
  const json = JSON.stringify({ version: 1, workouts: [{ id: 'a1', d: '2026-12-10', e: [{ x: 'deadlift', s: [[100, 5]] }] }] });
  await page.$eval('#import-text', (el, v) => { el.value = v; }, json);
  await page.click('[data-act=import-text-go]'); await wait(400);
  check('text import restored workout', (await text()).includes('Становая тяга классическая'));
}

// draft survives reload
await page.click('[data-act=new]'); await wait(150);
await page.select('#add-ex', 'squat_barbell'); await wait(100);
await page.type('input[data-i="0"][data-j="0"][data-k="0"]', '50');
await page.type('input[data-i="0"][data-j="0"][data-k="1"]', '5');
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);
const restored = await page.$('input[data-i="0"][data-j="0"][data-k="0"]');
check('draft restored after reload', restored && (await restored.evaluate((e) => e.value)) === '50');
if (restored) {
  await page.click('[data-act=save]'); await wait(300); await skipFb();
  await page.reload({ waitUntil: 'networkidle0' }); await wait(200);
  check('draft cleared after save', (await text()).includes('Тренировки') && !(await has('#add-ex')));
}
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
