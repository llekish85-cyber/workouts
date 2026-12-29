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
const skipFb = async () => { if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(300); } };
const sel = (i, j, k) => `input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`;
const val = (i, j, k) => page.$eval(sel(i, j, k), (e) => e.value);
const setVal = async (i, j, k, v) => { await page.click(sel(i, j, k), { clickCount: 3 }); await page.type(sel(i, j, k), v); };
const fillEmpty = async (v) => { for (const inp of await page.$$('#app input[data-k]')) if (!(await inp.evaluate((e) => e.value))) await inp.type(v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => (localStorage.clear(), localStorage.setItem('s_intro', '1')));
await page.reload({ waitUntil: 'networkidle0' }); await wait(200);

await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
const pt = await text();
check('programs card: active program and next session', pt.includes('✅ Фуллбоди лёгкий старт') && pt.includes('Тренажёрный зал · дальше: Занятие 1') && (await page.$eval('[data-act=prog-next]', (b) => b.innerText)) === '▶ Занятие 1');
await page.click('[data-act=prog-next]'); await wait(200);
let t = await text();
check('label shown, picker hidden', t.includes('📋 Фуллбоди лёгкий старт · Занятие 1') && !(await page.$('[data-act=prog-next]')));
check('first time: weight empty, reps lower bound', (await val(0, 0, 0)) === '' && (await val(0, 0, 1)) === '6');
check('first time hint', t.includes('первый раз — впиши вес, цель 3 × 6–10'));
await page.screenshot({ path: SP + '/prog-first.png', fullPage: true });
for (let j = 0; j < 3; j++) { await setVal(0, j, 0, '60'); await setVal(0, j, 1, '10'); }
await fillEmpty('7');
await page.click('[data-act=save]'); await wait(300); await skipFb();
check('card shows program line', (await text()).includes('📋 Фуллбоди лёгкий старт · Занятие 1'));

await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
check('next is Занятие 2', (await page.$eval('[data-act=prog-next]', (b) => b.innerText)).endsWith('Занятие 2'));
await page.click('[data-act=prog-next]'); await wait(200);
await fillEmpty('20');
await page.click('[data-act=save]'); await wait(300); await skipFb();
await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
await page.click('[data-act=prog-next]'); await wait(200);
check('third is Занятие 3', (await text()).includes('· Занятие 3'));
await fillEmpty('20');
await page.click('[data-act=save]'); await wait(300); await skipFb();

await page.click('[data-act=new]'); await wait(150); await page.click('[data-act=pick-prog]'); await wait(150);
await page.click('[data-act=prog-next]'); await wait(200);
t = await text();
check('wraps to Занятие 1', t.includes('· Занятие 1'));
check('squat progressed +5', (await val(0, 0, 0)) === '65' && (await val(0, 0, 1)) === '6' && t.includes('+5 кг: в прошлый раз все 3 × 10'));
check('bench kept, goal shown', (await val(1, 0, 0)) === '7' && t.includes('вес тот же, +2 повтора (цель — 3 × 10)'));
check('lateral raise as last time', t.includes('как в прошлый раз'));
await page.screenshot({ path: SP + '/prog-next.png', fullPage: true });
await page.click('[data-act=back]'); await wait(200);

await page.click('.workout'); await wait(200);
await page.click('[data-act=repeat]'); await wait(200);
check('repeat: program button in editor', !!(await page.$('[data-act=pick-prog]')));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
