// Map, charts and the fix-a-route slider. No libraries.
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
};
const hourName = h => { h %= 24; const n = h % 12 || 12; return `${n} ${h < 12 ? 'a.m.' : 'p.m.'}`; };
const hourTick = h => { h %= 24; return `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`; };
const byRoute = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const mins = v => `${v.toFixed(1)} ${v.toFixed(1) === '1.0' ? 'minute' : 'minutes'}`;
const lateness = v => v > -0.05 && v < 0.05 ? 'on time' : v > 0 ? `${mins(v)} late` : `${mins(-v)} early`;

function showTip(box, tip, x, y, title, lines) {
  tip.replaceChildren();
  const b = document.createElement('b'); b.textContent = title; tip.append(b);
  for (const l of lines) { const d = document.createElement('div'); d.textContent = l; tip.append(d); }
  tip.hidden = false;
  tip.style.left = Math.max(4, Math.min(box.clientWidth - tip.offsetWidth - 4, x - tip.offsetWidth / 2)) + 'px';
  tip.style.top = (y - tip.offsetHeight - 14 < 4 ? y + 18 : y - tip.offsetHeight - 14) + 'px';
}

// ---------- Map ----------
function buildMap(P) {
  const box = $('map-box'), cv = $('map'), cx = cv.getContext('2d'), tip = $('map-tip'), slider = $('hour');
  const stops = [[0, 74, 65, 82], [3.3, 163, 79, 69], [6.6, 255, 122, 89], [10, 255, 210, 188]];
  const color = v => {
    v = Math.max(0, Math.min(10, v));
    let i = 0; while (i < 2 && v > stops[i + 1][0]) i++;
    const a = stops[i], b = stops[i + 1], t = (v - a[0]) / (b[0] - a[0]);
    return `rgb(${[1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t)).join(',')})`;
  };
  const list = Object.entries(P.routes).filter(([, r]) => r.g.length);
  const kx = Math.cos(40 * Math.PI / 180);
  let W, H, sx, ox, oy, hour = 5, hot = null, timer = null;
  // Frame the city and inner suburbs; long suburban routes run off the edge.
  const view = { x0: -75.40, x1: -74.95, y0: 39.86, y1: 40.14 };
  const px = x => ox + ((x / 1e4 - 75.6) - view.x0) * kx * sx, py = y => oy + (view.y1 - (y / 1e4 + 39.8)) * sx;
  const delay = (r, h) => {
    const i = h - 4, a = Math.floor(i), b = Math.min(21, a + 1), t = i - a, p = r.h[a], q = r.h[b];
    if (p == null) return t > .5 ? q : null;
    return q == null ? (t < .5 ? p : null) : p + (q - p) * t;
  };
  function size() {
    const d = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight;
    cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
    const w = (view.x1 - view.x0) * kx, hh = view.y1 - view.y0;
    sx = Math.max(W / w, H / hh) ; if (W < 600) sx = H / hh;
    ox = (W - w * sx) / 2; oy = (H - hh * sx) / 2; draw();
  }
  const trace = r => { cx.beginPath(); for (const l of r.g) for (let i = 0; i < l.length; i += 2) cx[i ? 'lineTo' : 'moveTo'](px(l[i]), py(l[i + 1])); };
  function draw() {
    cx.clearRect(0, 0, W, H); cx.lineJoin = cx.lineCap = 'round';
    const items = list.map(([n, r]) => [n, r, delay(r, hour)]).sort((a, b) => (a[2] ?? -99) - (b[2] ?? -99));
    for (const [n, r, v] of items) {
      trace(r); const off = v == null;
      cx.strokeStyle = off ? '#24385A' : color(v); cx.lineWidth = off ? 1 : 1.3 + Math.max(0, Math.min(10, v)) * .28; cx.stroke();
    }
    if (hot) { trace(P.routes[hot]); cx.strokeStyle = '#F2F4F1'; cx.lineWidth = 4; cx.stroke(); }
    const h = Math.round(hour); $('clock').textContent = hourName(h); $('clock-sub').textContent = `Average bus: ${lateness(P.hours[h - 4])}`;
    slider.value = h; slider.setAttribute('aria-valuetext', hourName(h));
  }
  function stop(done) { cancelAnimationFrame(timer); timer = null; $('play').textContent = done ? 'Play again' : 'Play the day'; }
  function play() {
    if (timer) return stop();
    if (hour >= 24.9) hour = 4;
    const start = performance.now(), from = hour; $('play').textContent = 'Pause';
    const step = t => { hour = Math.min(25, from + (t - start) / 620); draw(); if (hour >= 25) return stop(true); timer = requestAnimationFrame(step); };
    timer = requestAnimationFrame(step);
  }
  $('play').addEventListener('click', play);
  slider.addEventListener('input', () => { stop(); hour = +slider.value; draw(); });
  const nearest = (mx, my) => {
    let best = null, bd = 12 * 12;
    for (const [n, r] of list) for (const l of r.g) for (let i = 2; i < l.length; i += 2) {
      const x0 = px(l[i - 2]), y0 = py(l[i - 1]), dx = px(l[i]) - x0, dy = py(l[i + 1]) - y0;
      const t = Math.max(0, Math.min(1, ((mx - x0) * dx + (my - y0) * dy) / (dx * dx + dy * dy || 1)));
      const d = (x0 + t * dx - mx) ** 2 + (y0 + t * dy - my) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  };
  const point = e => {
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, n = nearest(x, y);
    if (n !== hot) { hot = n; if (!timer) draw(); }
    if (!n) { tip.hidden = true; return; }
    const r = P.routes[n], v = delay(r, Math.round(hour));
    showTip(box, tip, x, y, `Route ${n}`, [r.n, v == null ? 'No trips starting this hour' : `${lateness(v)} on average`].filter(Boolean));
  };
  cv.addEventListener('pointermove', point); cv.addEventListener('pointerdown', point);
  cv.addEventListener('pointerleave', () => { hot = null; tip.hidden = true; draw(); });
  new ResizeObserver(size).observe(box); size();
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); if (!timer) play(); } }, { threshold: .5 });
    io.observe(box);
  }
}

// ---------- Column chart ----------
function columns(box, data, unit) {
  const W = Math.max(300, box.clientWidth), H = 250, L = 30, B = 26, T = 22;
  const hi = Math.max(6, ...data.map(d => d.v)), lo = Math.min(0, ...data.map(d => d.v)), step = hi > 14 ? 5 : 2;
  const top = Math.ceil(hi / step) * step, bot = Math.floor(lo / step) * step;
  const y = v => T + (top - v) / (top - bot) * (H - T - B), bw = (W - L) / data.length;
  const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${unit} by trip start hour` });
  for (let v = bot; v <= top; v += step) { s.append(svgEl('line', { class: v === 0 ? 'base' : 'grid', x1: L, x2: W, y1: y(v), y2: y(v) }), svgEl('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v)); }
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
  const max = data.reduce((a, b) => b.v > a.v ? b : a);
  data.forEach((d, i) => {
    const x = L + i * bw, w = Math.min(24, bw - 2), bx = x + (bw - w) / 2, y0 = y(0), y1 = y(d.v), up = d.v >= 0, h = Math.abs(y1 - y0), r = Math.min(4, h, w / 2);
    const hit = svgEl('rect', { class: 'hit', x, y: 0, width: bw, height: H - B });
    const bar = svgEl('path', { class: 'bar', d: up ? `M${bx},${y0}V${y1 + r}Q${bx},${y1} ${bx + r},${y1}H${bx + w - r}Q${bx + w},${y1} ${bx + w},${y1 + r}V${y0}Z` : `M${bx},${y0}V${y1 - r}Q${bx},${y1} ${bx + r},${y1}H${bx + w - r}Q${bx + w},${y1} ${bx + w},${y1 - r}V${y0}Z`, 'pointer-events': 'none' });
    const on = () => showTip(box, tip, (x + bw / 2) * box.clientWidth / W, Math.min(y0, y1) * box.clientWidth / W, d.title, d.lines);
    hit.addEventListener('pointerenter', on); hit.addEventListener('pointerdown', on); hit.addEventListener('pointerleave', () => tip.hidden = true);
    s.append(hit, bar);
    if (i % Math.ceil(34 / bw) === 0) s.append(svgEl('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle' }, d.x));
    if (d === max && d.v > 0) s.append(svgEl('text', { class: 'val', x: x + bw / 2, y: y1 - 7, 'text-anchor': 'middle' }, d.v.toFixed(1)));
  });
  box.replaceChildren(s, tip);
}

// ---------- Two-line chart ----------
function lines(box, rows, o) {
  const W = Math.max(300, box.clientWidth), H = 290, L = 30, R = 46, B = 26, T = o.marks ? 46 : 14;
  const x = i => L + i / (rows.length - 1) * (W - L - R), y = v => T + (o.top - v) / (o.top - o.bot) * (H - T - B);
  const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label });
  for (let v = o.bot; v <= o.top; v += o.step) s.append(svgEl('line', { class: v === o.bot ? 'base' : 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), svgEl('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v));
  for (const m of o.marks || []) { const mx = x(m.at); s.append(svgEl('line', { class: 'ref', x1: mx, x2: mx, y1: T - 8, y2: H - B }), svgEl('text', { class: 'val', x: mx, y: T - 30, 'text-anchor': 'middle' }, m.a), svgEl('text', { x: mx, y: T - 14, 'text-anchor': 'middle' }, m.b)); }
  const path = k => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i)},${y(r[k])}`).join('');
  s.append(svgEl('path', { class: 'lall', d: path('b') }), svgEl('path', { class: 'l65', d: path('a') }));
  const last = rows.length - 1, every = Math.ceil(44 / ((W - L - R) / last));
  rows.forEach((r, i) => { if (i % every === 0) s.append(svgEl('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, r.x)); });
  const gap = Math.abs(y(rows[last].a) - y(rows[last].b)) < 16 ? 9 : 0, dir = rows[last].a >= rows[last].b ? -1 : 1;
  for (const [k, c, g] of [['b', 'dall', -dir], ['a', 'd65', dir]]) s.append(svgEl('circle', { class: c, cx: x(last), cy: y(rows[last][k]), r: 5 }), svgEl('text', { class: 'val', x: x(last) + 10, y: y(rows[last][k]) + 4 + g * gap }, rows[last][k].toFixed(o.dec)));
  const cross = svgEl('line', { class: 'grid', y1: T, y2: H - B, visibility: 'hidden' }); s.append(cross);
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
  const move = e => {
    const b = s.getBoundingClientRect(), f = b.width / W, i = Math.max(0, Math.min(last, Math.round(((e.clientX - b.left) / f - L) / (W - L - R) * last)));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    showTip(box, tip, x(i) * f, y(Math.max(rows[i].a, rows[i].b)) * f, rows[i].title, [`${o.an}: ${mins(rows[i].a)}`, `${o.bn}: ${mins(rows[i].b)}`]);
  };
  s.addEventListener('pointermove', move); s.addEventListener('pointerdown', move);
  s.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  box.replaceChildren(s, tip);
}

// ---------- Find your bus ----------
function buildFinder(P) {
  const R = $('f-route'), D = $('f-dir'), Y = $('f-day');
  for (const r of Object.keys(P.find).sort(byRoute)) R.add(new Option(`${r}  ${P.routes[r].n}`, r));
  const dirs = () => {
    const keep = D.value; D.replaceChildren();
    for (const d of Object.keys(P.find[R.value][Y.value] || {})) D.add(new Option(P.dirs[`${R.value}|${d}`] || `Direction ${d}`, d));
    if ([...D.options].some(o => o.value === keep)) D.value = keep;
  };
  const render = () => {
    const set = (P.find[R.value][Y.value] || {})[D.value], out = $('f-answer');
    if (!set) { out.textContent = `There isn’t enough fall data for Route ${R.value} on this day.`; $('f-chart').replaceChildren(); $('f-table').replaceChildren(); return; }
    const rows = Object.entries(set).map(([h, v]) => ({ h: +h, v: v[0], early: v[1], late: v[2], n: v[3], spring: v[4] })).sort((a, b) => a.h - b.h);
    const w = rows.reduce((a, b) => b.v > a.v ? b : a);
    out.textContent = w.v < 1 ? `Route ${R.value} usually keeps to its timetable in this direction. Even at its worst, around ${hourName(w.h)}, it typically runs ${lateness(w.v)}.`
      : `Route ${R.value} is typically latest on trips starting around ${hourName(w.h)}, at ${mins(w.v)} late. On a bad day it’s ${Math.round(w.late)} minutes or more.`;
    const ext = v => v < 0 ? `${mins(-v)} early` : `${mins(v)} late`;
    columns($('f-chart'), rows.map(r => ({ x: hourTick(r.h), v: r.v, title: `Trips starting ${hourName(r.h)}`, lines: [`Typically ${lateness(r.v)}`, `1 in 10: ${ext(r.late)} or worse`, `${r.n} trips, Sep–Oct 2026`] })), 'Typical delay in minutes');
    const t = document.createElement('table'); t.className = 'data-table';
    const add = (cells, th) => { const tr = t.insertRow(); for (const c of cells) { const e = document.createElement(th ? 'th' : 'td'); e.textContent = c; tr.append(e); } };
    add(['Trips starting', 'Typical delay (min)', 'Bad day (min)', 'Typical last spring (min)', 'Trips'], true);
    for (const r of rows) add([hourName(r.h), r.v.toFixed(1), r.late.toFixed(1), r.spring == null ? '–' : r.spring.toFixed(1), r.n]);
    $('f-table').replaceChildren(t);
  };
  R.value = P.find['47'] ? '47' : R.options[0].value;
  R.addEventListener('change', () => { dirs(); render(); }); Y.addEventListener('change', () => { dirs(); render(); }); D.addEventListener('change', render);
  dirs(); render(); return render;
}

// ---------- Route 65 ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function case65(P) {
  lines($('c65'), P.r65.map(([m, a, b]) => ({ x: MON[+m.slice(5) - 1], title: `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`, a, b })),
    { top: 14, bot: 0, step: 2, dec: 1, an: 'Route 65', bn: 'Other routes', label: 'Average weekday delay for Route 65 and all other bus routes, by month', marks: [{ at: 7 - .55, a: 'June 14', b: 'New timetable' }] });
  const old = Object.fromEntries(P.r65run.old);
  lines($('crun'), P.r65run.new.filter(([h]) => old[h]).map(([h, v]) => ({ x: hourTick(h), title: `Trips starting ${hourName(h)}`, a: v, b: old[h] })),
    { top: 65, bot: 25, step: 10, dec: 0, an: 'From June 14', bn: 'Before', label: 'Scheduled minutes per Route 65 trip before and after June 14, by start hour' });
}

// ---------- Fix a route ----------
const Phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
function buildFix(P) {
  const R = $('x-route'), M = $('x-min');
  R.add(new Option('65  before its new timetable (April–May 2026)', '65old'));
  for (const r of Object.keys(P.fix).sort(byRoute)) R.add(new Option(`${r}  ${P.routes[r].n}`, r));
  const render = () => {
    const old = R.value === '65old', r = old ? '65' : R.value, [avg, typ, p10, p90] = old ? P.fix65 : P.fix[r], add = +M.value, shift = add / 2;
    const trips = old ? 167 : P.sched[r][0];
    // Two half-bell curves drawn through the 10th percentile, median and 90th percentile.
    const split = (typ, p10, p90, shift) => {
      const below = v => Phi((v - (typ - shift)) / (Math.max(.1, v < typ - shift ? typ - p10 : p90 - typ) / 1.2816));
      const early = Math.round(100 * below(-1)), late = Math.round(100 * (1 - below(5)));
      return [['s-early', 'Early', early], ['s-ok', 'On time', 100 - early - late], ['s-late', 'Late', late]];
    };
    const paint = (bar, key, parts) => {
      bar.replaceChildren(); key.replaceChildren();
      for (const [c, n, v] of parts) {
        const i = document.createElement('i'); i.className = c; i.style.flexBasis = `calc(${v}% - 1.4px)`; bar.append(i);
        const s = document.createElement('span'), k = document.createElement('i'), b = document.createElement('b'); k.className = c; b.textContent = `${v}%`; s.append(k, `${n} `, b); key.append(s);
      }
      bar.setAttribute('aria-label', parts.map(p => `${p[2]}% ${p[1].toLowerCase()}`).join(', '));
    };
    const est = split(typ, p10, p90, shift), real = P.fix['65'], act = split(real[1], real[2], real[3], 0);
    $('x-out').textContent = add;
    paint($('x-bar'), $('x-key'), est);
    $('x-real').hidden = !(old && add === 8);
    if (!$('x-real').hidden) {
      paint($('x-bar2'), $('x-key2'), act);
      $('x-real-text').textContent = `In September and October, Route 65 averaged ${lateness(real[0])}, and about ${act[1][2]}% of its stops were on time, against my estimate of ${est[1][2]}%. The worst delays shrank too, which a simple shift can’t predict.`;
    }
    const now = avg - shift, hrs = Math.round(trips * add / 60);
    $('x-answer').textContent = !add ? `As it ran: ${lateness(avg)} on average, across ${trips} weekday trips. Drag the slider to add time.`
      : `Estimated average: ${lateness(now)}. That takes about ${hrs} more scheduled bus ${hrs === 1 ? 'hour' : 'hours'} every weekday.`;
  };
  R.addEventListener('change', () => { M.value = 0; render(); }); M.addEventListener('input', render); render();
}

fetch('data/page.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(P => {
  buildMap(P); const find = buildFinder(P); case65(P); buildFix(P);
  let w = innerWidth, t; addEventListener('resize', () => { if (innerWidth === w) return; w = innerWidth; clearTimeout(t); t = setTimeout(() => { find(); case65(P); }, 150); });
}).catch(() => { $('clock').textContent = 'The map data didn’t load. Refresh to try again.'; });
