{
  // Address of the Cloudflare Worker that talks to the AI. Empty = demo not connected yet.
  const API = "https://glossary-demo.anthonycalvanowork.workers.dev/";
  const chat = document.getElementById('chat');
  const form = document.getElementById('ask-form');
  const input = document.getElementById('q');
  const status = document.getElementById('status');
  const controls = [...document.querySelectorAll('#chips button'), document.getElementById('send')];
  const history = [];

  const add = (cls, text) => {
    const d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text;
    chat.appendChild(d);
    chat.scrollTop = chat.scrollHeight;
    return d;
  };
  const row = (dl, k, v) => {
    if (!v) return;
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    dl.append(dt, dd);
  };
  const busy = on => controls.forEach(c => c.disabled = on);

  async function ask(q) {
    q = q.trim();
    if (!q) return;
    add('q', q);
    input.value = '';
    if (!API) { add('a err', 'The live demo isn’t connected yet. Check back soon.'); return; }
    const wait = add('a thinking', 'Searching the glossary…');
    busy(true);
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, history }) });
      const data = await r.json().catch(() => ({}));
      wait.remove();
      if (!r.ok) { add('a err', data.error || 'Something went wrong. Try again.'); return; }
      const a = add('a', data.answer || 'No answer came back. Try rephrasing the question.');
      for (const t of (data.terms || []).slice(0, 2)) {
        const dl = document.createElement('dl');
        row(dl, 'Term', t.term);
        row(dl, 'Front end', t.frontEnd && `“${t.frontEnd.label}” · ${t.frontEnd.screen}`);
        row(dl, 'Back end', t.backEnd && `${t.backEnd.system} · ${t.backEnd.field}`);
        row(dl, 'Reporting', t.reporting ? `${t.reporting.dashboard} dashboard` : 'No dashboard yet');
        row(dl, 'Owner', t.owner);
        a.appendChild(dl);
      }
      history.push({ role: 'user', content: q }, { role: 'assistant', content: data.answer || '' });
      history.splice(0, Math.max(0, history.length - 6));
      chat.scrollTop = chat.scrollHeight;
    } catch {
      wait.remove();
      add('a err', 'Couldn’t reach the demo. Check your connection and try again.');
    } finally {
      busy(false);
      input.focus();
    }
  }

  form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  document.getElementById('chips').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') ask(e.target.textContent); });
}
