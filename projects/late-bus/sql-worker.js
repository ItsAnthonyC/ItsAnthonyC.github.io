// Runs SQL on an in-memory copy of the database, off the main thread.
importScripts('vendor/sql-wasm.js');
let db;
const ready = (async () => {
  const [SQL, buf] = await Promise.all([
    initSqlJs({ locateFile: f => 'vendor/' + f }),
    fetch('data/septa.sqlite').then(r => { if (!r.ok) throw new Error('The database didn’t load.'); return r.arrayBuffer(); })
  ]);
  db = new SQL.Database(new Uint8Array(buf));
  db.run('PRAGMA query_only = ON');
})();
ready.catch(() => {});
onmessage = async ({ data: { id, sql } }) => {
  try {
    await ready;
    postMessage({ id, started: true });
    if (!/^\s*(select|with)\b/i.test(sql)) throw new Error('Only SELECT queries can run here.');
    const st = db.prepare(sql), rows = [], cols = st.getColumnNames();
    while (rows.length < 50 && st.step()) rows.push(st.get());
    st.free();
    postMessage({ id, cols, rows });
  } catch (e) { postMessage({ id, error: String(e.message || e) }); }
};
