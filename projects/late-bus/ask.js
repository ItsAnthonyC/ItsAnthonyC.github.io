// Ask the data: example questions use SQL I wrote; typed questions use SQL the AI writes.
{
  const API = 'https://late-bus-analyst.anthonycalvanowork.workers.dev/';
  const el = id => document.getElementById(id);
  const EXAMPLES = [
    { q: 'Which routes run latest?', sql: `SELECT route, ROUND(SUM(avg_delay * trips) / SUM(trips), 1) AS avg_minutes_late, SUM(trips) AS trips\nFROM route_month\nWHERE day_type = 'weekday' AND month IN ('2026-09', '2026-10')\nGROUP BY route\nHAVING SUM(trips) >= 500\nORDER BY avg_minutes_late DESC\nLIMIT 10`,
      a: r => `Route ${r[0][0]} ran latest on weekdays in September and October 2026, averaging ${r[0][1]} minutes late.` },
    { q: 'Are weekends any better?', sql: `SELECT day_type, ROUND(SUM(typical_delay * trips) / SUM(trips), 1) AS typical_minutes_late, SUM(trips) AS trips\nFROM route_month\nGROUP BY day_type\nORDER BY typical_minutes_late DESC`,
      a: r => { const g = Object.fromEntries(r.map(x => [x[0], x[1]])); return `No. A typical Saturday bus runs ${g.saturday.toFixed(1)} minutes late and a Sunday bus ${g.sunday.toFixed(1)}, against ${g.weekday.toFixed(1)} on weekdays.`; } },
    { q: 'What happened to Route 65’s timetable?', sql: `SELECT effective_date, weekday_trips, minutes_per_trip\nFROM timetable\nWHERE route = '65'\nORDER BY effective_date`,
      a: r => `The number of weekday trips barely moved (${r[0][1]} to ${r[r.length - 1][1]}), but the average trip went from ${r[0][2]} scheduled minutes to ${r[r.length - 1][2]}.` },
    { q: 'Which routes improved most?', sql: `WITH m AS (\n  SELECT route,\n    SUM(CASE WHEN month IN ('2026-04','2026-05') THEN avg_delay * trips END) / SUM(CASE WHEN month IN ('2026-04','2026-05') THEN trips END) AS spring,\n    SUM(CASE WHEN month IN ('2026-09','2026-10') THEN avg_delay * trips END) / SUM(CASE WHEN month IN ('2026-09','2026-10') THEN trips END) AS fall,\n    SUM(trips) AS trips\n  FROM route_month WHERE day_type = 'weekday' GROUP BY route\n)\nSELECT route, ROUND(spring, 1) AS spring_delay, ROUND(fall, 1) AS fall_delay, ROUND(fall - spring, 1) AS change\nFROM m WHERE trips > 3000 AND spring IS NOT NULL AND fall IS NOT NULL\nORDER BY change LIMIT 10`,
      a: r => `Route ${r[0][0]} improved most, from ${r[0][1]} minutes late in April and May to ${r[0][2]} in September and October.` }
  ];

  let worker, seq = 0; const jobs = new Map();
  const start = () => {
    worker = new Worker('sql-worker.js');
    worker.onmessage = ({ data }) => {
      const j = jobs.get(data.id); if (!j) return;
      // The time limit covers the query itself, not the first download.
      if (data.started) { j.timer = setTimeout(() => { worker.terminate(); worker = null; jobs.delete(data.id); j.no(new Error('That query took too long, so I stopped it.')); }, 5000); return; }
      clearTimeout(j.timer); jobs.delete(data.id); data.error ? j.no(new Error(data.error)) : j.ok(data);
    };
    worker.onerror = () => { for (const j of jobs.values()) { clearTimeout(j.timer); j.no(new Error('The database couldn’t start in this browser.')); } jobs.clear(); worker = null; };
  };
  const run = sql => new Promise((ok, no) => { if (!worker) start(); const id = ++seq; jobs.set(id, { ok, no }); worker.postMessage({ id, sql }); });

  const out = el('ask-out'), form = el('ask-form'), input = el('q');
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const busy = on => document.querySelectorAll('#chips button, #ask-form button').forEach(b => b.disabled = on);
  const table = ({ cols, rows }) => {
    const w = make('div', null, 'table-wrap'), t = make('table', null, 'data-table'), h = t.insertRow();
    cols.forEach(c => h.append(make('th', c.replace(/_/g, ' '))));
    const dec = cols.map((_, i) => Math.max(0, ...rows.map(r => typeof r[i] === 'number' ? Math.min(2, (String(r[i]).split('.')[1] || '').length) : 0)));
    rows.slice(0, 12).forEach(r => { const tr = t.insertRow(); r.forEach((v, i) => tr.append(make('td', v == null ? '–' : typeof v === 'number' ? v.toLocaleString('en-US', { minimumFractionDigits: dec[i], maximumFractionDigits: dec[i] }) : String(v)))); });
    w.append(t); return w;
  };
  function show(box, answer, sql, res, fixed) {
    box.append(make('p', answer, 'answer'), table(res));
    if (res.rows.length > 12) box.append(make('p', `Showing 12 of ${res.rows.length}${res.rows.length === 50 ? ' or more' : ''} rows.`, 'note'));
    const d = make('details'), p = make('pre'); p.append(make('code', sql)); p.firstChild.style.background = 'none';
    d.append(make('summary', 'Show the SQL'), p);
    if (fixed) d.append(make('p', `The AI’s first query failed (“${fixed}”), so it rewrote it.`, 'note'));
    box.append(d);
  }
  const panel = q => { const b = make('div', null, 'result'); b.append(make('h3', q)); out.replaceChildren(b); return b; };

  for (const ex of EXAMPLES) {
    const b = make('button', ex.q); b.type = 'button';
    b.addEventListener('click', async () => {
      const box = panel(ex.q), wait = make('p', 'Running the query…', 'err'); box.append(wait); busy(true);
      try { const r = await run(ex.sql); wait.remove(); show(box, ex.a(r.rows), ex.sql, r); }
      catch (e) { wait.textContent = e.message; } finally { busy(false); }
    });
    el('chips').append(b);
  }

  const call = async body => {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'The AI didn’t answer. Try again in a minute.');
    return d;
  };
  form.addEventListener('submit', async e => {
    e.preventDefault(); const q = input.value.trim(); if (!q) return;
    const box = panel(q), wait = make('p', 'Writing the query…', 'err'); box.append(wait); busy(true);
    try {
      let a = await call({ step: 'sql', question: q }), res, fixed = '';
      if (!a.sql) { wait.textContent = a.message || 'I can’t answer that from this data. Try asking about a route, hour or month.'; return; }
      wait.textContent = 'Running it…';
      try { res = await run(a.sql); }
      catch (err) {
        fixed = err.message; wait.textContent = 'That query failed. Rewriting it…';
        a = await call({ step: 'sql', question: q, badSql: a.sql, error: fixed });
        if (!a.sql) throw new Error('I couldn’t write a working query for that. Try rephrasing it.');
        res = await run(a.sql);
      }
      if (!res.rows.length) { wait.remove(); show(box, 'No trips in the data match that question.', a.sql, res, fixed); return; }
      wait.textContent = 'Reading the results…';
      let text = 'Here are the results.';
      try { text = (await call({ step: 'explain', question: q, sql: a.sql, cols: res.cols, rows: res.rows.slice(0, 12) })).answer || text; } catch { /* the table still answers it */ }
      wait.remove(); show(box, text, a.sql, res, fixed);
    } catch (err) { wait.textContent = err instanceof TypeError ? 'Couldn’t reach the AI. The example questions still work.' : err.message; }
    finally { busy(false); }
  });

  // Show the question box only when the AI service is up.
  fetch(API).then(r => r.ok && r.json()).then(d => {
    if (!d || !d.ok) return;
    form.hidden = false; el('ai-note').hidden = false;
    el('ask-intro').textContent = 'Pick a question or type your own. The query runs on a database inside your browser, and you can read the SQL behind every answer.';
  }).catch(() => {});
}
