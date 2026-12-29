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
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');
const val = (i, j, k) => page.$eval(`input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`, (e) => e.value);

// Old workouts saved via «+ Занятие…» before programs existed (no p/n).
const row = (x, s) => ({ x, s });
await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate((w1, w2) => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'));
  localStorage.setItem('w_a', JSON.stringify(w1));
  localStorage.setItem('w_b', JSON.stringify(w2));
}, { d: '2026-12-20', e: [row('squat_barbell', [[60, 10], [60, 10], [60, 10]]), row('bench_press', [[30, 8], [30, 8], [30, 8]]), row('bent_over_row', [[30, 10]]), row('romanian_deadlift', [[50, 12], [50, 12], [50, 12]]), row('lateral_raise', [[5, 15]])] },
   { d: '2026-12-22', e: [row('deadlift', [[70, 6], [70, 6]]), row('db_seated_press', [[10, 10]]), row('lat_pulldown', [[30, 10]]), row('glute_bridge', [[60, 12]])] });
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);

await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
check('old workouts counted: next is Занятие 3', (await page.$eval('[data-act=prog-next]', (b) => b.innerText)).endsWith('Занятие 3'));
await page.click('[data-act=to-editor]'); await wait(150);
await page.select('#add-tpl', '0'); await wait(200);
check('template marks program', (await text()).includes('📋 Фуллбоди лёгкий старт · Занятие 1') && !(await page.$('[data-act=prog-next]')));
await page.click('[data-act=back]'); await wait(200);

await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
await page.click('[data-act=prog-next]'); await wait(200);
await page.click('[data-act=back]'); await wait(200);
// simulate: Занятие 3 done → next wraps to 1 with progression from the old Занятие 1
await page.evaluate(() => localStorage.setItem('w_c', JSON.stringify({ d: '2026-12-24', e: [{ x: 'goblet_squat', s: [[16, 12]] }, { x: 'overhead_press', s: [[20, 8]] }, { x: 'db_row', s: [[12, 10]] }, { x: 'pull_up', s: [[0, 3]] }] })));
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);
await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
await page.click('[data-act=prog-next]'); await wait(200);
const t = await text();
check('wraps to Занятие 1', t.includes('· Занятие 1'));
check('squat +5 from old workout', (await val(0, 0, 0)) === '65' && t.includes('+5 кг: в прошлый раз все 3 × 10'));
check('romanian +5 below 60', (await val(3, 0, 0)) === '55');
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
