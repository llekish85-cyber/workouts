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
const text = () => page.$eval('#app', (e) => e.innerText);
const has = (sel) => page.$(sel).then(Boolean);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, ' ');

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
const ym = await page.evaluate(() => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'));
  const t = new Date(); const ym = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
  localStorage.setItem('w_a', JSON.stringify({ d: `${ym}-04`, e: [{ x: 'squat_barbell', s: [[60, 10], [70, 8]] }, { x: 'run', s: [[10, 30]] }] }));
  localStorage.setItem('w_b', JSON.stringify({ d: `${ym}-04`, e: [{ x: 'bench_press', s: [[40, 8]] }] }));
  localStorage.setItem('w_c', JSON.stringify({ d: `${ym}-08`, e: [{ x: 'pull_up', s: [[0, 5]] }] }));
  return ym;
});
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);

check('calendar tab exists', await has('[data-act=tab-cal]'));
if (await has('[data-act=tab-cal]')) {
  await page.click('[data-act=tab-cal]'); await wait(150);
  check('month grid shown', (await page.$$('.cal-cell')).length >= 28);
  check('two days highlighted', (await page.$$('.cal-cell.has')).length === 2);
  await page.screenshot({ path: SP + '/calendar.png', fullPage: true });
  await page.click(`[data-act=cal-day][data-d="${ym}-08"]`); await wait(200);
  check('single-workout day opens editor', await has('#add-ex'));
  await page.click('[data-act=back]'); await wait(200);
  check('back returns to calendar', await has('.cal-cell'));
  await page.click(`[data-act=cal-day][data-d="${ym}-04"]`); await wait(200);
  check('multi-workout day lists both', (await page.$$('.workout')).length === 2 && await has('.cal-cell'));
  const title = await page.$eval('.cal-title', (e) => e.textContent);
  await page.click('[data-act=cal-prev]'); await wait(150);
  check('prev month', (await page.$eval('.cal-title', (e) => e.textContent)) !== title && (await page.$$('.cal-cell.has')).length === 0);
  await page.click('[data-act=cal-next]'); await wait(150);
  check('next month back', (await page.$eval('.cal-title', (e) => e.textContent)) === title);
  await page.click('[data-act=tab-list]'); await wait(150);
  check('list tab', (await page.$$('.workout')).length === 3 && !(await has('.cal-cell')));
}

// tonnage in editor
await page.click('.workout[data-id="a"]'); await wait(200);
check('tonnage next to date', norm(await text()).includes('Тоннаж: 1 160 кг'));
await page.click('input[data-i="0"][data-j="0"][data-k="0"]', { clickCount: 3 }); await page.type('input[data-i="0"][data-j="0"][data-k="0"]', '80');
check('tonnage updates live', norm(await text()).includes('Тоннаж: 1 360 кг'));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
