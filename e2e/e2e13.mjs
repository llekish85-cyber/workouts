import puppeteer from 'puppeteer-core';
const SP = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = []; const dialogs = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => { dialogs.push(d.message()); return d.accept(); });
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');
const sel = (i, j, k) => `input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`;
const val = (i, j, k) => page.$eval(sel(i, j, k), (e) => e.value);
const setVal = async (i, j, k, v) => { await page.click(sel(i, j, k), { clickCount: 3 }); await page.type(sel(i, j, k), v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => (localStorage.clear(), localStorage.setItem('s_intro', '1')));
await page.reload({ waitUntil: 'networkidle0' }); await wait(300);

await page.click('[data-act=new]'); await wait(200);
check('editor has "Выбрать программу" button', (await text()).includes('📋 Выбрать программу'));
await page.click('[data-act=pick-prog]'); await wait(200);
let t = await text();
check('current program shown', t.includes('Текущие') && t.includes('✅ Фуллбоди лёгкий старт'));
check('can pick another: running', t.includes('Выбрать ещё программу') && t.includes('Бег: тестовая') && !t.includes('заменит'));
await page.screenshot({ path: SP + '/programs-screen.png', fullPage: true });

await page.click('[data-act=prog-start][data-p=run_test]'); await wait(300);
check('start asks', dialogs.at(-1).startsWith('Начать новую программу «Бег: тестовая»?'));
t = await text();
check('editor: run session', t.includes('📋 Бег: тестовая · Лёгкий бег'));
check('run first time: speed empty, 20 min', (await val(0, 0, 0)) === '' && (await val(0, 0, 1)) === '20' && t.includes('впиши скорость, цель 1 × 20–30 мин'));
check('both programs active', await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('s_programs')); return a.gym.id === 'fullbody_easy' && a.run.id === 'run_test'; }));
await setVal(0, 0, 0, '8');
await page.click('[data-act=save]'); await wait(400);
if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(400); }
t = await text();
check('home: two next buttons', (await page.$$('[data-act=next]')).length === 2 && t.includes('Следующая: Занятие 1') && t.includes('Следующая: Интервалы'));
await page.screenshot({ path: SP + '/home-two.png' });

await page.click('[data-act=new]'); await wait(200);
await page.click('[data-act=pick-prog]'); await wait(200);
t = await text();
check('both in current', t.includes('✅ Фуллбоди лёгкий старт') && t.includes('✅ Бег: тестовая') && t.includes('Бег · дальше: Интервалы'));
await page.click('[data-act=prog-next][data-p=run_test]'); await wait(300);
check('intervals: 4 parts', (await page.$$('input[data-k="1"]')).length === 4);
await page.click('[data-act=pick-prog]'); await wait(200);
const n = dialogs.length;
await page.click('[data-act=prog-next][data-p=fullbody_easy]'); await wait(300);
check('asks to replace', dialogs.length === n + 1 && dialogs.at(-1).includes('Заменить их'));
t = await text();
check('replaced with Занятие 1', t.includes('📋 Фуллбоди лёгкий старт · Занятие 1') && !t.includes('Интервалы'));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
