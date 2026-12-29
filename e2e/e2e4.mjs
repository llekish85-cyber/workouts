import puppeteer from 'puppeteer-core';
const SP = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = []; const dialogs = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const skipFb = async () => { if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(300); } };
const text = () => page.$eval('#app', (e) => e.innerText);
const has = (sel) => page.$(sel).then(Boolean);
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.type(sel, v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'));
  localStorage.setItem('w_a', JSON.stringify({ d: '2026-12-01', e: [{ x: 'squat_barbell', s: [[50, 10]] }, { x: 'run', s: [[6, 5], [10, 20]] }] }));
  localStorage.setItem('w_b', JSON.stringify({ d: '2026-12-15', e: [{ x: 'squat_barbell', s: [[62.5, 8], [60, 7]] }] }));
});
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);

// prev hint on a new workout for today
await page.click('[data-act=new]'); await wait(150);
await page.select('#add-ex', 'squat_barbell'); await wait(150);
check('prev hint on today workout', (await text()).includes('прошлый раз 15.12: 62,5×8, 60×7'));
await page.click('[data-act=back]'); await wait(200);

// no prev hint on old workout
await page.click('.workout[data-id="b"]'); await wait(200);
check('no prev hint on old workout', !(await text()).includes('прошлый раз'));

// repeat today
check('repeat button exists', await has('[data-act=repeat]'));
if (await has('[data-act=repeat]')) {
  await page.click('[data-act=repeat]'); await wait(200);
  const today = await page.evaluate(() => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; });
  check('repeat uses today', (await page.$eval('#date', (e) => e.value)) === today);
  check('repeat copies sets', (await page.$eval('input[data-i="0"][data-j="0"][data-k="0"]', (e) => e.value)) === '62,5');
  check('repeat is a new workout', (await text()).includes('Новая тренировка'));
  // beat the record
  await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '70');
  await page.click('[data-act=save]'); await wait(400);
  check('record announced', (await text()).includes('Новый рекорд') && (await text()).includes('Приседания со штангой — 70 кг (было 62,5)'));
  await skipFb();
  check('three workouts now', (await page.$$('.workout')).length === 3);
}

// progress screen
check('progress button exists', await has('[data-act=progress]'));
if (await has('[data-act=progress]')) {
  await page.click('[data-act=progress]'); await wait(200);
  const t = await text();
  check('progress lists exercises with data', t.includes('Приседания со штангой') && t.includes('Бег') && !t.includes('Жим штанги лёжа'));
  await page.click('[data-act=prog-ex][data-x="squat_barbell"]'); await wait(200);
  check('two charts', (await page.$$('svg.chart')).length === 2);
  check('record line', (await text()).includes('Рекорд: 70 кг'));
  check('chart titles', (await text()).includes('Макс. вес, кг') && (await text()).includes('Тоннаж, кг'));
  const pts = await page.$$('svg.chart circle.pt');
  check('points drawn', pts.length === 6);
  await pts[2].click(); await wait(100);
  check('tap shows value', (await text()).includes('70 кг'));
  check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
  await page.screenshot({ path: SP + '/progress.png', fullPage: true });
  await page.click('[data-act=back]'); await wait(200);
  check('back to exercise list', await has('[data-act=prog-ex]'));
  await page.click('[data-act=prog-ex][data-x="run"]'); await wait(200);
  check('run charts', (await text()).includes('Дистанция, км') && (await text()).includes('Рекорд: 3,8 км'));
}
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
