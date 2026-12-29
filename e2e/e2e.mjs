import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const SP = process.argv[2];
const DL = fs.mkdtempSync(SP + '/dl-');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = []; const dialogs = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept(); });
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
const text = () => page.$eval('#app', (e) => e.innerText);
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const skipFb = async () => { if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(300); } };
const click = async (sel) => { await page.click(sel); await wait(150); };
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.type(sel, v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.setItem('s_intro', '1')); await page.reload({ waitUntil: 'networkidle0' });
check('empty history', (await text()).includes('Пока нет тренировок'));

await click('[data-act=new]');
await page.select('#add-ex', 'squat_barbell'); await wait(100);
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '60');
await typeInto('input[data-i="0"][data-j="0"][data-k="1"]', '10');
await click('[data-act=add-set][data-i="0"]');
check('new set copies previous', (await page.$eval('input[data-i="0"][data-j="1"][data-k="0"]', (e) => e.value)) === '60');
await typeInto('input[data-i="0"][data-j="1"][data-k="0"]', '70');
await typeInto('input[data-i="0"][data-j="1"][data-k="1"]', '8');
await page.select('#add-ex', 'run'); await wait(100);
await typeInto('input[data-i="1"][data-j="0"][data-k="0"]', '6');
await typeInto('input[data-i="1"][data-j="0"][data-k="1"]', '5');
await click('[data-act=add-set][data-i="1"]');
await typeInto('input[data-i="1"][data-j="1"][data-k="0"]', '10');
await typeInto('input[data-i="1"][data-j="1"][data-k="1"]', '20');
await click('[data-act=save]'); await wait(200); await skipFb();
let t = await text();
check('strength summary', t.includes('60 кг: 1 × 10, 70 кг: 1 × 8') && t.replace(/\s/g, '').includes('1160кг'));
check('cardio summary', t.includes('25 мин, ≈ 3,8 км'));

await click('.workout');
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '62,5');
await click('[data-act=save]'); await wait(200); await skipFb();
check('comma weight saved', (await text()).includes('62,5 кг: 1 × 10'));

await click('[data-act=new]');
await page.select('#add-ex', 'bench_press'); await wait(100);
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '40');
await typeInto('input[data-i="0"][data-j="0"][data-k="1"]', '0');
await click('[data-act=save]'); await wait(200); await skipFb();
check('validation error shown', (await text()).includes('Повторы'));
check('form keeps input', (await page.$eval('input[data-i="0"][data-j="0"][data-k="0"]', (e) => e.value)) === '40');
await click('[data-act=back]'); await wait(200);
check('unsaved confirm asked', dialogs.includes('Выйти без сохранения?'));
check('still one workout', (await page.$$('.workout')).length === 1);

await click('[data-act=settings]'); await wait(200);
check('settings has version', (await text()).includes('Версия 20'));
await click('[data-act=export]'); await wait(800);
await click('[data-act=back-home]'); await wait(300);
check('export moved off history', !(await page.$('[data-act=export]')));
const files = fs.readdirSync(DL);
check('export downloaded', files.length === 1 && files[0].startsWith('workouts-'));
const exported = fs.readFileSync(DL + '/' + files[0], 'utf8');

await click('.workout'); await click('[data-act=del-workout]'); await wait(200);
check('deleted', (await text()).includes('Пока нет тренировок'));

const input = await page.$('#import-file');
await input.uploadFile(DL + '/' + files[0]); await wait(500);
check('import restored', (await page.$$('.workout')).length === 1 && (await text()).includes('62,5 кг: 1 × 10'));

fs.writeFileSync(DL + '/junk.txt', 'hello');
await input.uploadFile(DL + '/junk.txt'); await wait(500);
check('junk import rejected', dialogs.some((d) => d.startsWith('Импорт не выполнен')));
check('data intact after junk', (await page.$$('.workout')).length === 1);

check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
await click('.workout');
await page.screenshot({ path: SP + '/editor.png', fullPage: true });
await click('[data-act=back]');
await page.screenshot({ path: SP + '/history.png', fullPage: true });
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
console.log('export sample:', exported);
await browser.close();
