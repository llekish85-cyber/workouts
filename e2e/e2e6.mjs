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
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[\u00a0\u202f]/g, ' ');
const has = (sel) => page.$(sel).then(Boolean);
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.type(sel, v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'));
  localStorage.setItem('w_a', JSON.stringify({ d: '2026-12-01', e: [{ x: 'squat_barbell', s: [[50, 10]] }] }));
});
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);
check('tonnage on history card', (await text()).includes('500 кг'));

// new workout → save → feedback page
await page.click('[data-act=new]'); await wait(150);
await page.select('#add-ex', 'squat_barbell'); await wait(100);
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '60');
await typeInto('input[data-i="0"][data-j="0"][data-k="1"]', '10');
await page.click('[data-act=save]'); await wait(300);
check('feedback page shown', await has('[data-act=fb-feel]') && await has('#fb-comment'));
const t = await text();
check('four feelings', ['Отличное', 'Нормальное', 'Усталость', 'Сильная усталость'].every((f) => t.includes(f)));
check('record shown on feedback page', t.includes('Новый рекорд') && t.includes('60 кг (было 50)'));
check('no record alert dialog', !dialogs.some((d) => d.includes('рекорд')));
check('workout already saved', await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('w_')).length === 2));
await page.screenshot({ path: SP + '/feedback.png', fullPage: true });
await page.click('[data-act=fb-feel][data-f="3"]'); await wait(100);
check('feeling selected', await has('[data-act=fb-feel][data-f="3"].on'));
await page.type('#fb-comment', 'Тяжело, но кайф');
await page.click('[data-act=fb-done]'); await wait(300);
const h = await text();
check('back to history', (await page.$$('.workout')).length === 2);
check('feeling shown on card', h.includes('😮‍💨 Усталость'));
check('comment shown on card', h.includes('Тяжело, но кайф'));
check('new card tonnage', h.includes('600 кг'));

// editing shows prefilled feedback
const newId = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('w_') && k !== 'w_a').slice(2));
await page.click(`.workout[data-id="${newId}"]`); await wait(200);
await page.click('[data-act=save]'); await wait(300);
check('feedback prefilled on edit', await has('[data-act=fb-feel][data-f="3"].on') &&
  (await page.$eval('#fb-comment', (e) => e.value)) === 'Тяжело, но кайф');
await page.click('[data-act=fb-skip]'); await wait(300);
check('skip keeps existing feedback', (await text()).includes('Тяжело, но кайф'));

// repeat does not copy feedback
await page.click(`.workout[data-id="${newId}"]`); await wait(200);
await page.click('[data-act=repeat]'); await wait(200);
await page.click('[data-act=save]'); await wait(300);
check('repeat: feedback empty', !(await has('[data-act=fb-feel].on')) && (await page.$eval('#fb-comment', (e) => e.value)) === '');
await page.click('[data-act=fb-skip]'); await wait(300);
check('three workouts', (await page.$$('.workout')).length === 3);
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
