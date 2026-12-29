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
const val = (i, j, k) => page.$eval(`input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`, (e) => e.value);
const row = (x, s) => ({ x, s });

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate((w1, w2, w3) => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'));
  localStorage.setItem('w_a', JSON.stringify(w1));
  localStorage.setItem('w_b', JSON.stringify(w2));
  localStorage.setItem('w_c', JSON.stringify(w3));
},
{ d: '2026-12-18', e: [row('squat_barbell', [[60, 10], [60, 10], [60, 10]]), row('bench_press', [[30, 8]]), row('bent_over_row', [[30, 10]]), row('romanian_deadlift', [[50, 12]]), row('lateral_raise', [[5, 15]])] },
{ d: '2026-12-20', e: [row('deadlift', [[70, 6]]), row('db_seated_press', [[10, 10]]), row('lat_pulldown', [[30, 10]]), row('glute_bridge', [[60, 12]])] },
{ d: '2026-12-22', e: [row('goblet_squat', [[16, 12]]), row('overhead_press', [[20, 8]]), row('db_row', [[12, 10]]), row('pull_up', [[0, 3]])] });
await page.reload({ waitUntil: 'networkidle0' }); await wait(600);

let t = await text();
check('old workouts tagged with program', ['Занятие 1', 'Занятие 2', 'Занятие 3'].every((n) => t.includes(`📋 Фуллбоди лёгкий старт · ${n}`)));
check('tag stored', await page.evaluate(() => JSON.parse(localStorage.w_b).n === 's2' && JSON.parse(localStorage.w_b).p === 'fullbody_easy'));
check('next button without days: no date', t.includes('▶ Следующая: Занятие 1') && !t.includes('Занятие 1 ·'));

// settings: pick every day → next is today
await page.click('[data-act=settings]'); await wait(200);
for (let wd = 1; wd <= 7; wd++) { await page.click(`[data-act=day][data-wd="${wd}"]`); await wait(80); }
check('days toggled on', (await page.$$('.day.on')).length === 7);
await page.click(`[data-act=day][data-wd="7"]`); await wait(80);
check('day toggles off', (await page.$$('.day.on')).length === 6);
await page.click(`[data-act=day][data-wd="7"]`); await wait(80);
check('days saved', await page.evaluate(() => localStorage.getItem('s_days') === '[1,2,3,4,5,6,7]'));
await page.screenshot({ path: SP + '/settings-days.png', fullPage: true });
await page.click('[data-act=back-home]'); await wait(400);
check('next shows today', (await text()).includes('▶ Следующая: Занятие 1 · сегодня'));
await page.screenshot({ path: SP + '/home-next.png' });

// calendar shows planned days
await page.click('[data-act=tab-cal]'); await wait(200);
check('planned days in calendar', (await page.$$('.cal-cell.plan')).length > 0);
await page.click('[data-act=tab-list]'); await wait(200);

// next button opens the filled workout
await page.click('[data-act=next]'); await wait(300);
t = await text();
check('next opens program session', t.includes('📋 Фуллбоди лёгкий старт · Занятие 1'));
check('weights progressed from old workout', (await val(0, 0, 0)) === '65');

// days survive reload
await page.click('[data-act=back]'); await wait(300);
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('days persist after reload', (await text()).includes('· сегодня'));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
