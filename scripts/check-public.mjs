// Fails a build that could show personal figures to the public: in CI, if src/defaults.local.json exists
// at all; anywhere, if any of its values (numbers of 4+ digits, strings of 4+ characters) appear in dist/.
// Run after every build (package.json) and in CI.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LOCAL = 'src/defaults.local.json', DIST = 'dist';
const fail = msg => { console.error(`check-public: ${msg}`); process.exit(1); };

if (!existsSync(LOCAL)) { console.log('check-public: no personal defaults file, nothing to leak.'); process.exit(0); }
if (process.env.CI) fail(`${LOCAL} must not exist in CI: personal figures never belong in the repository.`);

// every number with 4 or more digits and every string of 4 or more characters in the file (but lower-case
// single words: those are option ids such as 'realisation', which the page has anyway)
const values = new Set();
const walk = v => {
  if (typeof v === 'number' && Math.abs(v) >= 1000) values.add(String(v));
  else if (typeof v === 'string' && v.trim().length >= 4 && !/^[a-z]+$/.test(v.trim())) values.add(v.trim());
  else if (v && typeof v === 'object') Object.values(v).forEach(walk);
};
walk(JSON.parse(readFileSync(LOCAL, 'utf8')));

const files = [];
const list = d => readdirSync(d).forEach(n => { const p = join(d, n); if (statSync(p).isDirectory()) list(p); else files.push(p); });
if (existsSync(DIST)) list(DIST);
// an ISO date or a word that the page also uses by chance is not a leak on its own: report every match
const hits = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const v of values) if (text.includes(v)) hits.push(`${f}: ${v.length > 12 ? v.slice(0, 4) + '…' : v}`);
}
if (hits.length) fail(`values from ${LOCAL} appear in the build:\n  ${hits.join('\n  ')}\nBuilds must use the example figures only.`);
console.log(`check-public: none of the ${values.size} personal values appear in ${DIST}/.`);
