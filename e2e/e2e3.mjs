import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 740 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
const check = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const skipFb = async () => { if (await page.$('[data-act=fb-skip]')) { await page.click('[data-act=fb-skip]'); await wait(300); } };
const val = (i, j, k) => page.$eval(`input[data-i="${i}"][data-j="${j}"][data-k="${k}"]`, (e) => e.value);
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.type(sel, v); };

await page.goto('http://localhost:8000/', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.setItem('s_intro', '1')); await page.reload({ waitUntil: 'networkidle0' });
await page.click('[data-act=new]'); await wait(150);
const hasTpl = Boolean(await page.$('#add-tpl'));
check('template picker exists', hasTpl);
if (hasTpl) {
  const opts = await page.$eval('#add-tpl', (s) => [...s.options].map((o) => o.text));
  check('template options', JSON.stringify(opts.slice(1)) === JSON.stringify(['Занятие 1', 'Занятие 2', 'Занятие 3']));
  await page.select('#add-tpl', '0'); await wait(200);
  const t = await page.$eval('#app', (e) => e.innerText);
  check('6 exercises added', (await page.$$('[data-act=del-ex]')).length === 6);
  check('target hint shown', t.includes('цель: 3 × 6–10'));
  check('reps prefilled with lower bound', (await val(0, 0, 1)) === '6');
  check('picker reset', (await page.$eval('#add-tpl', (s) => s.value)) === '');
  // fill all empty fields
  for (const inp of await page.$$('#app input[data-k]')) {
    if (!(await inp.evaluate((e) => e.value))) { await inp.type('10'); }
  }
  await typeInto('input[data-i="0"][data-j="0"][data-k="0"]', '62,5');
  await page.click('[data-act=save]'); await wait(300); await skipFb();
  check('saved', (await page.$$('.workout')).length === 1);
  const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('w_')).map((k) => localStorage[k]).join(''));
  check('hint not stored', !stored.includes('цель') && !stored.includes('hint'));

  await page.click('[data-act=new]'); await wait(150);
  await page.select('#add-tpl', '0'); await wait(200);
  check('weights from last time', (await val(0, 0, 0)) === '62,5' && (await val(0, 1, 0)) === '10');

  await page.select('#add-tpl', '2'); await wait(200);
  check('appended, not replaced', (await page.$$('[data-act=del-ex]')).length === 11);
  check('pull-ups bodyweight 0', (await val(10, 0, 0)) === '0' && (await val(10, 4, 1)) === '3');
}
check('no console errors', errors.length === 0); if (errors.length) console.log(errors);
await browser.close();
