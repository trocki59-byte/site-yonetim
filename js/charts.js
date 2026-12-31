// SiteDefter — Lightweight crisp SVG charts (zero external libraries)

import { esc, fmtCompactMoney, fmtMoney, CHART_COLORS } from './utils.js';

export function renderGroupedBarChart(series, opts = {}) {
  // series: [{ label, values: [accrued, collected, expense] }]
  if (!series || !series.length) {
    return '<div class="empty-inline">Henüz grafik verisi yok.</div>';
  }
  const legends = opts.legends || [
    { name: 'Tahakkuk', color: '#94a3b8' },
    { name: 'Tahsilat', color: '#15803d' },
    { name: 'Gider', color: '#dc2626' },
  ];
  const W = 680;
  const H = opts.height || 245;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(
    1000,
    ...series.flatMap((d) => d.values.map((v) => Number(v || 0)))
  );
  const niceMax = Math.ceil(maxVal / 1000) * 1000;
  const ticks = 4;

  let grid = '';
  for (let i = 0; i <= ticks; i++) {
    const val = (niceMax / ticks) * i;
    const y = padT + plotH - (val / niceMax) * plotH;
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="${i === 0 ? '' : '3 4'}"/>`;
    grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${esc(fmtCompactMoney(val))}</text>`;
  }

  const groupW = plotW / series.length;
  const barCount = legends.length;
  const barGap = 4;
  const maxBarW = Math.min(20, (groupW - 22 - barGap * (barCount - 1)) / barCount);
  const totalBarsW = maxBarW * barCount + barGap * (barCount - 1);

  let bars = '';
  series.forEach((d, idx) => {
    const gx = padL + idx * groupW + (groupW - totalBarsW) / 2;
    d.values.forEach((val, bIdx) => {
      const v = Math.max(0, Number(val || 0));
      const bh = (v / niceMax) * plotH;
      const x = gx + bIdx * (maxBarW + barGap);
      const y = padT + plotH - bh;
      const title = `${d.label} • ${legends[bIdx]?.name || ''}: ${fmtMoney(v)}`;
      bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${maxBarW.toFixed(1)}" height="${Math.max(bh, v > 0 ? 2 : 0).toFixed(1)}" rx="4" fill="${legends[bIdx]?.color || CHART_COLORS[bIdx]}"><title>${esc(title)}</title></rect>`;
    });
    const lx = padL + idx * groupW + groupW / 2;
    bars += `<text x="${lx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11.5" font-weight="500" fill="var(--text-secondary)">${esc(d.label)}</text>`;
  });

  const legendHtml = legends
    .map(
      (l) => `<span class="chart-legend-item"><i style="background:${l.color}"></i>${esc(l.name)}</span>`
    )
    .join('');

  return `
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Aylık gelir gider grafiği">
        ${grid}
        ${bars}
      </svg>
      <div class="chart-legend">${legendHtml}</div>
    </div>
  `;
}

export function renderDonutChart(items, centerLabel = 'Toplam') {
  // items: [{ label, value, color? }]
  const valid = (items || []).filter((i) => Number(i.value) > 0);
  const total = valid.reduce((s, i) => s + Number(i.value), 0);
  if (!total) {
    return '<div class="empty-inline">Bu dönemde gider kaydı bulunmuyor.</div>';
  }
  const size = 180;
  const r = 68;
  const stroke = 22;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const slices = valid
    .map((item, idx) => {
      const pct = item.value / total;
      const dash = pct * c;
      const color = item.color || CHART_COLORS[idx % CHART_COLORS.length];
      const seg = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${esc(item.label)}: ${fmtMoney(item.value)} (%${(pct * 100).toFixed(1)})</title></circle>`;
      offset += dash;
      return seg;
    })
    .join('');

  const legend = valid
    .slice(0, 7)
    .map((item, idx) => {
      const color = item.color || CHART_COLORS[idx % CHART_COLORS.length];
      const pct = ((item.value / total) * 100).toFixed(0);
      return `
        <div class="donut-row">
          <span class="donut-label"><i style="background:${color}"></i>${esc(item.label)}</span>
          <span class="donut-val tabular">${esc(fmtCompactMoney(item.value))} <small>%${pct}</small></span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="donut-layout">
      <div class="donut-svg-box">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Kategori dağılımı">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--bg-muted)" stroke-width="${stroke}"/>
          ${slices}
        </svg>
        <div class="donut-center">
          <span>${esc(centerLabel)}</span>
          <strong class="tabular">${esc(fmtCompactMoney(total))}</strong>
        </div>
      </div>
      <div class="donut-legend">${legend}</div>
    </div>
  `;
}

export function renderProgressBars(items) {
  if (!items || !items.length) return '<div class="empty-inline">Kayıt yok.</div>';
  return `
    <div class="progress-list">
      ${items
        .map((it) => {
          const pct = Math.min(100, Math.max(0, Number(it.pct || 0)));
          const color = it.color || (pct >= 85 ? 'var(--success)' : pct >= 60 ? 'var(--warning)' : 'var(--danger)');
          return `
            <div class="progress-item">
              <div class="progress-head">
                <span class="fw-600">${esc(it.label)}</span>
                <span class="tabular muted">${esc(it.rightText || `%${pct.toFixed(0)}`)}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>
              </div>
              ${it.sub ? `<div class="progress-sub">${esc(it.sub)}</div>` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
