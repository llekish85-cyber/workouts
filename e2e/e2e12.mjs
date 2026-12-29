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
const typeInto = async (sel, v) => { await page.$eval(sel, (e) => { e.value = ''; }); await page.type(sel, v); };
const has = async (sel) => Boolean(await page.$(sel));
const today = new Date(); const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
const day = today.getDate();

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => (localStorage.clear(), localStorage.setItem('s_intro', '1')));
await page.reload({ waitUntil: 'networkidle0' }); await wait(300);

// weight screen
await page.click('[data-act=weight]'); await wait(300);
check('weight screen empty', (await text()).includes('Пока нет записей'));
await typeInto('#bw-kg', '500');
await page.click('[data-act=bw-save]'); await wait(200);
check('bad weight rejected', (await text()).includes('от 20 до 300'));
await typeInto('#bw-kg', '62,5');
await page.click('[data-act=bw-save]'); await wait(200);
check('weight stored by month', await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), `s_bw_${ym}`).then((m) => m[day] === 62.5));
check('entry listed', (await text()).includes('62,5 кг'));
// an earlier entry in the same month (or previous) → chart and diff
const prev = new Date(today); prev.setDate(prev.getDate() - 3);
const prevStr = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prev.getDate()).padStart(2, '0')}`;
await page.$eval('#bw-date', (e, v) => { e.value = v; }, prevStr);
await typeInto('#bw-kg', '64');
await page.click('[data-act=bw-save]'); await wait(200);
let t = await text();
check('chart shown', await has('svg.chart'));
check('diff shown', t.includes('−1,5 кг'));
await page.screenshot({ path: SP + '/weight.png', fullPage: true });
await page.click(`[data-act=bw-del][data-d="${prevStr}"]`); await wait(200);
check('entry deleted', !(await text()).includes('64 кг'));
await page.click('[data-act=back-home]'); await wait(300);

// after workout: weight field
await page.click('[data-act=new]'); await wait(150);
await page.select('#add-ex', 'squat_barbell'); await wait(100);
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '60');
await typeInto('input[data-i="0"][data-j="0"][data-k="1"]', '10');
await page.click('[data-act=save]'); await wait(400);
check('feedback has weight field', await has('#fb-bw'));
check('placeholder = last weight', (await page.$eval('#fb-bw', (e) => e.placeholder)) === '62,5');
await page.screenshot({ path: SP + '/feedback-weight.png', fullPage: true });
await typeInto('#fb-bw', 'abc');
await page.click('[data-act=fb-done]'); await wait(300);
check('bad weight on feedback shows error', (await text()).includes('от 20 до 300') && await has('#fb-bw'));
await typeInto('#fb-bw', '61.8');
await page.click('[data-act=fb-done]'); await wait(500);
check('back on home', (await text()).includes('Тренировки'));
check('weight saved from feedback', await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), `s_bw_${ym}`).then((m) => m[day] === 61.8));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
