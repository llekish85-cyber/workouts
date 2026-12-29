import puppeteer from 'puppeteer-core';
const SP = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);

let t = await text();
check('first launch shows intro 1/3', t.includes('Записывай тренировки') && (await page.$$('.dot')).length === 3);
await page.screenshot({ path: SP + '/intro1.png' });
await page.click('[data-act=intro-next]'); await wait(150);
check('intro 2: programs', (await text()).includes('Занимайся по программе'));
await page.screenshot({ path: SP + '/intro2.png' });
await page.click('[data-act=intro-next]'); await wait(150);
t = await text();
check('intro 3: progress, last button "Начать"', t.includes('Следи за прогрессом') && t.includes('Начать'));
await page.screenshot({ path: SP + '/intro3.png' });
await page.click('[data-act=intro-next]'); await wait(400);
check('then home', (await text()).includes('+ Новая тренировка'));
check('seen is saved', await page.evaluate(() => localStorage.getItem('s_intro') === '1'));
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('not shown again', !(await text()).includes('Записывай тренировки'));

// from settings, and "Пропустить"
await page.click('[data-act=settings]'); await wait(200);
await page.click('[data-act=intro]'); await wait(150);
check('opens from settings', (await text()).includes('Записывай тренировки'));
await page.click('[data-act=intro-skip]'); await wait(400);
check('skip goes home', (await text()).includes('+ Новая тренировка'));

// seen on another device (cloud setting) → not shown
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('s_intro', '1'); });
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('cloud flag respected', (await text()).includes('+ Новая тренировка'));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
