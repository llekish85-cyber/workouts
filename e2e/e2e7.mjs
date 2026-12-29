import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const SP = process.argv[2];
const fake = fs.readFileSync(new URL('./faketg.js', import.meta.url), 'utf8');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
await page.setRequestInterception(true);
page.on('request', (r) => r.url().includes('telegram.org') ? r.respond({ contentType: 'text/javascript', body: fake }) : r.continue());
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async () => (await page.$eval('#app', (e) => e.innerText)).replace(/[  ]/g, ' ');
const main = () => page.evaluate(() => Telegram.WebApp.MainButton.h());
const net = (on) => page.evaluate((on) => localStorage.setItem('net', on ? 'on' : 'off'), on);
const cloudCount = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cloud_w_')).length);
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.type(sel, v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => {
  (localStorage.clear(), localStorage.setItem('s_intro', '1'), localStorage.setItem('cloud_s_intro', '1'));
  localStorage.setItem('cloud_w_a', JSON.stringify({ d: '2026-12-15', e: [{ x: 'squat_barbell', s: [[62.5, 8]] }] }));
});
await page.reload({ waitUntil: 'networkidle0' }); await wait(300);
check('online: workout loaded', (await text()).includes('Приседания со штангой'));
check('online: no offline banner', !(await text()).includes('Нет связи'));

// internet disappears in the gym
await net(false);
await main(); await wait(200);
await page.select('#add-ex', 'squat_barbell'); await wait(150);
check('prev hint works offline', (await text()).includes('прошлый раз 15.12'));
await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '65');
await typeInto('input[data-i="0"][data-j="0"][data-k="1"]', '8');
const t0 = Date.now();
await main(); await wait(5600);
const ft = await text();
check('feedback page after offline save', ft.includes('Тренировка сохранена') && ft.includes('сохранена на телефоне'));
check('record still detected offline', ft.includes('Новый рекорд'));
check('not in cloud yet', (await cloudCount()) === 1);
await page.click('[data-act=fb-feel][data-f="1"]');
await main(); await wait(11500); // re-save feedback (5s timeout) + list (5s timeout)
let h = await text();
check('history offline banner', h.includes('Нет связи — показаны сохранённые данные'));
check('both workouts shown', (await page.$$('.workout')).length === 2);
check('pending mark', h.includes('⏳ не отправлено'));
check('feeling kept on pending card', h.includes('Отличное'));
await page.screenshot({ path: SP + '/offline.png', fullPage: true });

// delete offline is refused
await page.click('.workout[data-id="a"]'); await wait(200);
await page.click('[data-act=del-workout]'); await wait(5600);
check('delete offline refused', (await text()).includes('Удаление доступно только с интернетом'));
check('still in cloud', (await cloudCount()) === 1);
await page.evaluate(() => Telegram.WebApp.BackButton.h()); await wait(5600);

// reload while offline: pending survives (simulates reopening; app stays local in test)
await page.reload({ waitUntil: 'networkidle0' }); await wait(5600);
check('pending survives reload', (await page.$$('.workout')).length === 2 && (await text()).includes('⏳'));

// internet returns
await net(true);
await page.evaluate(() => window.dispatchEvent(new Event('online'))); await wait(6500);
h = await text();
check('synced to cloud', (await cloudCount()) === 2);
check('pending mark gone', !h.includes('⏳'));
check('offline banner gone', !h.includes('Нет связи'));
check('feeling synced', await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cloud_w_')).some((k) => JSON.parse(localStorage[k]).f === 1)));
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
