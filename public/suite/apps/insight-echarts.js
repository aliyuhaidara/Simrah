/* Insight Studio: more shapes of chart, drawn by Apache ECharts (kept on our own server). Each is drawn as a plain
   picture (SVG) with the design's own colours, so the dashboard, slides, reports and saved pictures all work. */
(window.INSIGHT_PARTS = window.INSIGHT_PARTS || []).push(function (C) {
  'use strict';
  const { T, e, EXT, KIND, compact, unitFor, cut } = C, E = window.echarts; if (!E) return;
  /* stand-in colours that are swapped for the design's colour names once the picture is drawn */
  const S = k => '#0101' + String(11 + (k % 7)), INK = '#020211', MUTE = '#020212', CARD = '#020213', LINE = '#020214';
  const NAMES = { '#020211': '--ink', '#020212': '--mute', '#020213': '--card', '#020214': '--line' }; for (let k = 0; k < 7; k++) NAMES[S(k)] = '--s' + (k + 1);
  const font = { fontFamily: 'Segoe UI, Roboto, Arial, sans-serif', fontSize: 12, color: INK };
  let seq = 0;
  function picture(option, W, H, label, tips, drills) {
    const c = E.init(null, null, { renderer: 'svg', ssr: true, width: W, height: H }); let svg;
    try { c.setOption({ animation: false, textStyle: font, ...option }); svg = c.renderToSVGString(); } finally { c.dispose(); }
    const n = 'ec' + ++seq + '-';
    svg = svg.replace(/<style[\s\S]*?<\/style>/g, '').replace(/\sclass="zr\d+-cls-\d+"/g, '').replace(/zr\d+-/g, n)
      .replace(/#0(?:101|202)\d\d/g, m => (NAMES[m] ? 'var(' + NAMES[m] + ')' : m))
      .replace(/ecmeta_series_index="(\d+)" ecmeta_data_index="(\d+)"( ecmeta_silent="\w+")? ecmeta_ssr_type="\w+"/g, (m, s, i) => {
        const tip = tips(+s, +i), k = drills && drills(+s, +i);
        return (tip ? 'data-tip="' + e(tip) + '"' : '') + (k === undefined || k === null ? '' : ' data-a="drill" data-k="' + e(k) + '" role="button" tabindex="0" style="cursor:pointer" aria-label="' + e(tip.replace('\n', ', ') + '. See the rows') + '"');
      })
      .replace(/\secmeta_\w+="[^"]*"/g, '')
      .replace('<svg ', '<svg role="' + (drills ? 'group' : 'img') + '" aria-label="' + e(label) + '" style="max-width:100%;height:auto" ');
    return '<div class="chart">' + svg + '</div>';
  }
  const none = m => ({ html: '<p class="mute">' + e(m) + '</p>' });
  const summary = (t, q, top) => { const s = T.summary(t, { ...q, split: top === 'split' ? q.split : undefined, top: q.top === undefined ? 12 : q.top }); return { s, names: s.keys.map(k => String(s.isDate ? T.periodName(k) : k)) }; };
  const title = q => C.label(q) + (q.kind === 'gauge' ? ' against a target' : ' by ' + (q.per || String(q.by).toLowerCase())) + (q.kind === 'heat' && q.split ? ' and ' + q.split.toLowerCase() : '');
  const cols = q => [q.by, q.value, q.split, ...(q.filters || []).map(f => f.col)];
  /* shares of a whole: only figures above nothing can have one */
  function parts(t, q, W, H, drill, make) {
    const { s, names } = summary(t, q), u = unitFor(q), v = s.series[0] ? s.series[0].values : [];
    let rows = names.map((n, i) => ({ n, v: v[i], k: s.keys[i] })).filter(r => r.v > 0); const left = names.length - rows.length;
    if (!rows.length) return none('No figures above zero match these choices, so there is nothing to share out.');
    let more = 0; if (rows.length > 24) { const tail = rows.slice(23); more = tail.length; rows = rows.slice(0, 23).concat({ n: 'The rest', v: tail.reduce((a, r) => a + r.v, 0), k: null }); }
    const all = rows.reduce((a, r) => a + r.v, 0), tip = i => (rows[i] ? rows[i].n + '\n' + T.fmt(rows[i].v, u) + ', ' + T.pct(rows[i].v / all) : '');
    const made = make(rows, all, u); const html = picture(made.option, W, made.height || H, title(q), (a, i) => tip(made.index ? made.index(i) : i), drill && (['sum', 'count'].includes(q.how) || q.how) ? (a, i) => { const r = rows[made.index ? made.index(i) : i]; return r && r.k !== 'Other' ? r.k : null; } : null);
    return { html: html + (made.after || ''), sum: s, note: [left ? left + ' with nothing or less than nothing ' + (left === 1 ? 'is' : 'are') + ' left out.' : '', more ? 'The smallest ' + more + ' are added together.' : ''].filter(Boolean).join(' ') || undefined };
  }
  const key = (rows, all) => '<div class="legend">' + rows.map((r, i) => '<span><i style="background:var(--s' + (i % 7 + 1) + ')"></i>' + e(cut(r.n, 24)) + ' ' + T.pct(r.v / all) + '</span>').join('') + '</div>';
  const colour = (r, i) => ({ name: r.n, value: r.v, itemStyle: { color: S(i), opacity: 1 - Math.floor(i / 7) * .22, borderColor: CARD, borderWidth: 2 } });
  const DRAW = {
    donut: (t, q, W, H, drill) => parts(t, q, W, H, drill, (rows, all, u) => ({
      option: { title: { text: compact(all, u), left: 'center', top: 'middle', textStyle: { ...font, fontSize: 22, fontWeight: 700 } }, series: [{ type: 'pie', radius: ['54%', '88%'], label: { show: false }, labelLine: { show: false }, data: rows.map(colour) }] },
      height: Math.min(H, W), after: key(rows, all) })),
    funnel: (t, q, W, H, drill) => parts(t, q, W, H, drill, (rows, all, u) => ({
      option: { series: [{ type: 'funnel', sort: 'none', left: 4, right: Math.min(230, W * .42), top: 4, bottom: 4, minSize: '6%', gap: 2, label: { show: true, position: 'right', ...font, formatter: p => cut(p.name, W < 500 ? 14 : 22) + '  ' + compact(p.value, u) }, labelLine: { lineStyle: { color: LINE } }, data: rows.map(colour) }] },
      height: Math.max(220, Math.min(H, rows.length * 44)) })),
    treemap: (t, q, W, H, drill) => parts(t, q, W, H, drill, (rows, all, u) => ({
      option: { series: [{ type: 'treemap', left: 0, right: 0, top: 0, bottom: 0, roam: false, nodeClick: false, breadcrumb: { show: false }, sort: false, label: { show: true, ...font, color: '#fff', overflow: 'truncate', formatter: p => p.name + '\n' + compact(p.value, u) }, data: rows.map((r, i) => ({ name: r.n, value: r.v, itemStyle: { color: S(i), borderColor: CARD, borderWidth: 1, gapWidth: 1 } })) }] },
      /* the treemap counts its whole as the first item */
      index: i => i - 1 })),
    heat(t, q, W, H) {
      if (!q.split) return none('Choose a column under "Split by" to make the second side of the heat map.');
      const { s, names } = summary(t, q, 'split'), u = unitFor(q), rows = s.series.slice(0, 16), xs = names.slice(0, 40), data = [];
      rows.forEach((z, j) => z.values.slice(0, xs.length).forEach((v, i) => { if (v !== null) data.push([i, j, v]); }));
      if (!data.length) return none('No rows match these choices.');
      const hi = Math.max(...data.map(d => d[2])), lo = Math.min(0, ...data.map(d => d[2])), show = W / xs.length >= 46, left = Math.min(150, W * .28), h = Math.max(200, rows.length * 34 + 50);
      const option = { grid: { left, right: 6, top: 6, bottom: 34 }, xAxis: { type: 'category', data: xs, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: MUTE, hideOverlap: true, formatter: v => cut(v, 12) } }, yAxis: { type: 'category', inverse: true, data: rows.map(z => String(z.name)), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: MUTE, width: left - 10, overflow: 'truncate' } },
        series: [{ type: 'heatmap', label: { show: false }, data: data.map(d => ({ value: d, itemStyle: { color: S(0), opacity: .12 + .88 * ((d[2] - lo) / (hi - lo || 1)), borderColor: CARD, borderWidth: 2 }, label: show ? { show: true, ...font, color: (d[2] - lo) / (hi - lo || 1) > .5 ? '#fff' : INK, formatter: () => compact(d[2], u) } : undefined })) }] };
      return { html: picture(option, W, h, title(q), (a, i) => { const d = data[i]; return d ? rows[d[1]].name + ', ' + xs[d[0]] + '\n' + T.fmt(d[2], u) : ''; }), sum: s, note: s.series.length > rows.length || names.length > xs.length ? 'The first ' + rows.length + ' rows and ' + xs.length + ' columns are shown.' : 'A darker square is a larger figure.' };
    },
    radar(t, q, W, H) {
      const { s, names } = summary(t, q, 'split'), u = unitFor(q), axes = names.slice(0, 10);
      if (axes.length < 3) return none('A radar chart needs at least three groups.');
      const rows = s.series.slice(0, 4), all = rows.flatMap(z => z.values.slice(0, axes.length)).map(v => v || 0), max = Math.max(...all, 0), min = Math.min(...all, 0);
      if (max <= min) return none('All the figures are zero.');
      const h = Math.min(H, Math.max(280, W * .8)), option = { radar: { radius: Math.min(W / 2 - 70, h / 2 - 34), indicator: axes.map(n => ({ name: cut(n, W < 500 ? 11 : 18), max, min })), axisName: { color: MUTE }, splitLine: { lineStyle: { color: LINE } }, splitArea: { show: false }, axisLine: { lineStyle: { color: LINE } } },
        series: [{ type: 'radar', symbolSize: 6, data: rows.map((z, j) => ({ name: String(z.name), value: axes.map((_, i) => z.values[i] || 0), itemStyle: { color: S(j) }, lineStyle: { color: S(j), width: 2 }, areaStyle: { color: S(j), opacity: .12 } })) }] };
      const tip = (a, i) => { const z = rows[i]; return z ? (rows.length > 1 ? z.name + '\n' : '') + axes.map((n, k) => n + ': ' + T.fmt(z.values[k] || 0, u)).join('\n') : ''; };
      return { html: (rows.length > 1 ? C.legend(rows.map(z => z.name)) : '') + picture(option, W, h, title(q), tip), sum: s, note: names.length > axes.length ? 'The first ' + axes.length + ' groups are shown.' : undefined };
    },
    /* how far the total has got towards a target the reader gives */
    gauge(t, q, W, H) {
      const s = T.summary(t, { ...q, split: undefined }), u = unitFor(q), v = s.total;
      if (!s.rows) return none('No rows match these choices.');
      const step = x => { const p = 10 ** Math.floor(Math.log10(Math.abs(x) || 1)); return Math.ceil((x * 1.1) / p) * p || 100; }, target = +q.target > 0 ? +q.target : u === '%' ? 100 : step(v), h = Math.max(220, Math.min(H, W * .6));
      const option = { series: [{ type: 'gauge', startAngle: 200, endAngle: -20, min: 0, max: target, center: ['50%', '60%'], radius: Math.min(W / 2 - 8, h * .58), progress: { show: true, width: 22, itemStyle: { color: S(0) } }, axisLine: { lineStyle: { width: 22, color: [[1, LINE]] } }, pointer: { show: false }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, anchor: { show: false }, title: { show: true, offsetCenter: [0, '24%'], color: MUTE, fontSize: 13 }, detail: { offsetCenter: [0, '-4%'], fontSize: 30, fontWeight: 700, color: INK, formatter: () => compact(v, u) }, data: [{ value: Math.max(0, Math.min(v, target)), name: T.pct(v / target) + ' of ' + compact(target, u) }] }] };
      return { html: picture(option, W, h, C.label(q) + ', ' + T.pct(v / target) + ' of the target', () => C.label(q) + '\n' + T.fmt(v, u)), sum: s, note: +q.target > 0 ? undefined : 'Type your own figure under Target.' };
    },
  };
  const LABELS = { donut: 'Donut', treemap: 'Tree map', funnel: 'Funnel', heat: 'Heat map', radar: 'Radar', gauge: 'Gauge' };
  for (const k of Object.keys(LABELS)) {
    KIND[k] = LABELS[k];
    EXT[k] = { title, cols, filters: true,
      draw(t, q, W, H, drill) { W = Math.max(280, W); return DRAW[k](t, q, W, H || Math.max(260, Math.min(380, W * .6)), drill); },
      lead(t, q) { const s = T.summary(t, { ...q, split: undefined }), u = unitFor(q), v = s.series[0] ? s.series[0].values : []; if (k === 'gauge') return C.label(q) + ': ' + compact(s.total, u) + (+q.target > 0 ? '\n' + T.pct(s.total / q.target) + ' of the target' : ''); return C.lead(t, { ...q, kind: 'bar', split: undefined }) || (v.length ? 'Total: ' + compact(s.total, u) : ''); } };
  }
});
