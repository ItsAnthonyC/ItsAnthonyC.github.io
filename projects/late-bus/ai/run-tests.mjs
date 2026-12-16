// Scores the AI: npm install sql.js, then  node run-tests.mjs
// A test passes when the reference answer appears in the first row the AI's query returns.
import { readFileSync } from 'node:fs';
import initSqlJs from 'sql.js';
const API = process.env.API || 'https://late-bus-analyst.anthonycalvanowork.workers.dev/';
const REF_ONLY = process.argv.includes('--reference-only');
const here = f => new URL(f, import.meta.url);
const db = new (await initSqlJs()).Database(readFileSync(here('../data/septa.sqlite')));
const first = sql => db.exec(sql)[0]?.values[0] ?? [];
const same = (a, b) => typeof a === 'number' ? Math.abs(a - Number(b)) <= 0.051 : String(a) === String(b);
const tests = JSON.parse(readFileSync(here('tests.json')));
let pass = 0;
for (const [i, t] of tests.entries()) {
  if (REF_ONLY) { console.log(t.question, '=>', t.should_decline ? 'should decline' : first(t.reference_sql)); continue; }
  let ok = false, note = '';
  for (let n = 0; n < 2; n++) { // wait out the rate limit once
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://itsanthonyc.github.io' }, body: JSON.stringify({ step: 'sql', question: t.question }) });
    if (r.status === 429) { await new Promise(s => setTimeout(s, 605000)); continue; }
    const d = await r.json();
    if (!r.ok) { note = d.error; break; }
    if (t.should_decline) ok = !d.sql; else try { const want = first(t.reference_sql)[0]; ok = Boolean(d.sql) && first(d.sql).some(v => same(want, v)); } catch (e) { note = e.message; }
    note ||= ok ? '' : d.sql || d.message; break;
  }
  pass += ok; console.log(`${ok ? 'PASS' : 'FAIL'}  ${t.question}${note ? `\n      ${note}` : ''}`);
}
if (!REF_ONLY) console.log(`\n${pass} of ${tests.length} correct`);
