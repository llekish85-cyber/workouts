import puppeteer from 'puppeteer-core';
const SP = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = []; const dialogs = []; let answer = true;
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => { dialogs.push(d.message()); return answer ? d.accept() : d.dismiss(); });
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');
const val = (i, j, k) => page.$eval(`input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`, (e) => e.value);
const row = (x, s) => ({ x, s });

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate((w1) => { (localStorage.clear(), localStorage.setItem('s_intro', '1')); localStorage.setItem('w_a', JSON.stringify(w1)); },
  { d: '2026-12-18', p: 'fullbody_easy', n: 's1', e: [row('squat_barbell', [[60, 10], [60, 10], [60, 10]])] });
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('home: next is Занятие 2', (await text()).includes('▶ Следующая: Занятие 2'));

await page.click('[data-act=new]'); await wait(200); await page.click('[data-act=pick-prog]'); await wait(150);
let t = await text();
check('programs card shows active', t.includes('✅ Фуллбоди лёгкий старт') && t.includes('дальше: Занятие 2'));
check('restart button for active', t.includes('Начать сначала'));
await page.screenshot({ path: SP + '/programs-card.png', fullPage: true });

// cancel restart → nothing changes
answer = false;
await page.click('[data-act=prog-start]'); await wait(200);
check('restart asks', dialogs.some((d) => d.startsWith('Начать «Фуллбоди лёгкий старт» сначала?')));
check('cancel keeps editor empty', !(await page.$('.prog-label')));

// confirm restart → Занятие 1 with empty weights
answer = true;
await page.click('[data-act=prog-start]'); await wait(300);
t = await text();
check('restart starts Занятие 1', t.includes('📋 Фуллбоди лёгкий старт · Занятие 1'));
check('restart: weights empty', (await val(0, 0, 0)) === '' && t.includes('первый раз'));
check('start saved', await page.evaluate(() => JSON.parse(localStorage.getItem('s_programs')).gym.start !== null));
await page.click('[data-act=back]'); await wait(300);
check('home after restart: Занятие 1', (await text()).includes('▶ Следующая: Занятие 1'));

// survives reload
await page.reload({ waitUntil: 'networkidle0' }); await wait(400);
check('restart persists', (await text()).includes('▶ Следующая: Занятие 1'));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
