// Sets a new version (date + counter) and stamps ?v=<version> on every local import.
// Usage: npm run bump
import fs from 'node:fs';

const old = fs.readFileSync('src/version.js', 'utf8').match(/VERSION = '([^']*)'/)[1];
const t = new Date();
const today = `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getDate()).padStart(2, '0')}`;
const n = old.startsWith(today + '-') ? Number(old.split('-')[1]) + 1 : 1;
const next = `${today}-${n}`;

const files = ['index.html', ...fs.readdirSync('src').map((f) => `src/${f}`)];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8')
    .replace(/((?:from |src=|href=)['"]\.?\.?\/?[\w/]+\.(?:js|css))(\?v=[^'"]*)?(['"])/g, `$1?v=${next}$3`)
    .replace(/VERSION = '[^']*'/, `VERSION = '${next}'`);
  fs.writeFileSync(f, s);
}
console.log(`version ${old} → ${next}`);
