// The screen with charts and the story of the world. One line per chart; touch it to read the numbers.
(() => {
  const S = Sandbox, DAY = 60, $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const add = (parent, tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; parent.append(e); return e; };
  const show = v => Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, '');
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

  // sim, a list of points in time, the values, a title and a unit
  S.lineChart = function (box, times, values, title, unit) {
    const card = add(box, 'div', '', 'chart'), at = values.map((v, k) => [times[k] / DAY + 1, v]).filter(p => p[1] !== null && p[1] !== undefined), end = at[at.length - 1]; add(card, 'b', title);
    if (at.length < 2) { add(card, 'p', 'Not enough days yet.', 'help'); return; }
    const now = add(card, 'span', '', 'now'), W = 320, H = 120, L = 34, R = 8, T = 8, B = 20, low = Math.min(...at.map(p => p[1])), high = Math.max(...at.map(p => p[1])), step = nice((high - Math.min(0, low)) / 2 || 1), y0 = Math.floor(Math.min(0, low) / step) * step, y1 = Math.max(y0 + step, Math.ceil(high / step) * step);
    const x0 = at[0][0], x1 = end[0], X = d => L + (d - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - B - T), rest = () => { now.textContent = `${show(end[1])}${unit} now`; };
    const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${title}: from ${show(at[0][1])} on day ${Math.floor(x0)} to ${show(end[1])}${unit} on day ${Math.floor(x1)}` }, card);
    for (let v = y0; v <= y1 + 1e-6; v += step) { make('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }, svg); make('text', { x: L - 5, y: Y(v) + 4, 'text-anchor': 'end' }, svg).textContent = show(v); }
    make('text', { x: L, y: H - 4 }, svg).textContent = `Day ${Math.floor(x0)}`; make('text', { x: W - R, y: H - 4, 'text-anchor': 'end' }, svg).textContent = `Day ${Math.floor(x1)}`;
    make('path', { d: at.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(''), class: 'line' }, svg);
    const hair = make('line', { y1: T, y2: H - B, class: 'hair', visibility: 'hidden' }, svg), dot = make('circle', { r: 4, class: 'dot', cx: X(end[0]), cy: Y(end[1]) }, svg); rest();
    const point = e => { const r = svg.getBoundingClientRect(), d = x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (x1 - x0); let p = at[0]; for (const q of at) if (Math.abs(q[0] - d) < Math.abs(p[0] - d)) p = q; hair.setAttribute('visibility', 'visible'); hair.setAttribute('x1', X(p[0])); hair.setAttribute('x2', X(p[0])); dot.setAttribute('cx', X(p[0])); dot.setAttribute('cy', Y(p[1])); now.textContent = `Day ${Math.floor(p[0])}: ${show(p[1])}${unit}`; };
    svg.addEventListener('pointermove', point); svg.addEventListener('pointerdown', point); svg.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); dot.setAttribute('cx', X(end[0])); dot.setAttribute('cy', Y(end[1])); rest(); });
  };

  // Everything on the screen. go(text) moves the camera to the place an event names.
  S.showStory = function (sim, tab, scope, go) {
    const box = $('storyBody'); box.replaceChildren(); if (tab === 'people') { S.showPeople(box, sim, go, S.lookAt); S.lookAt = undefined; return; } if (tab === 'money') { S.showMoney(box, sim, go); return; }
    if (tab === 'story') {
      if (!sim.chronicle.length) add(box, 'p', 'Nothing great has happened yet. Let some days pass.', 'help'); let year = 0;
      for (const e of [...sim.chronicle].reverse()) { if (e.year !== year) { year = e.year; add(box, 'h2', `Year ${year}`); } const place = sim.villages.some(v => e.text.includes(v.name)), row = add(box, place ? 'button' : 'div', '', 'event'); add(row, 'small', `Day ${e.day}, ${S.SEASONS[e.season].toLowerCase()}`); add(row, 'span', e.text); if (place) row.addEventListener('click', () => go(e.text)); }
      return;
    }
    const T = sim.stats, data = scope === 'world' ? T.world : T.village[scope] || {}, wanted = Object.keys(S.CHARTS).filter(k => data[k]);
    if (T.t.length < 2) { add(box, 'p', 'The charts begin after the first day.', 'help'); return; }
    if (tab === 'table') {
      const wrap = add(box, 'div', '', 'scroller'), table = add(wrap, 'table'), head = add(add(table, 'thead'), 'tr'); add(head, 'th', 'Day'); for (const k of wanted) add(head, 'th', S.CHARTS[k][0]); const rows = add(table, 'tbody'), every = Math.max(1, Math.floor(T.t.length / 60));
      for (let i = T.t.length - 1; i >= 0; i -= every) { const r = add(rows, 'tr'); add(r, 'td', String(Math.floor(T.t[i] / DAY) + 1)); for (const k of wanted) add(r, 'td', data[k][i] === null ? '–' : show(data[k][i])); } return;
    }
    const grid = add(box, 'div', '', 'charts'); for (const k of wanted) S.lineChart(grid, T.t, data[k], ...S.CHARTS[k]);
  };
})();
