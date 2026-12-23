import { formatNumber } from './model.js?v=2026.12.23-1';

// Single-series line chart as an SVG string. Points: [{ d: 'YYYY-MM-DD', v: number }], oldest first.
// Each point carries data-label for the tap readout; hit area is a wide transparent stroke.
const W = 320, H = 150, L = 40, R = 22, T = 10, B = 22;
const shortDate = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

export function lineChart(points, unit) {
  if (!points.length) return '';
  const vs = points.map((p) => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi === lo) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15;
  lo = Math.max(0, lo - pad); hi += pad;
  const n = points.length;
  const x = (i) => (n === 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (n - 1));
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const label = (p) => `${shortDate(p.d)}: ${formatNumber(p.v)}${unit ? ' ' + unit : ''}`;
  const grid = [hi - pad, lo + (lo > 0 ? pad : 0)].map((v) =>
    `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/>` +
    `<text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" class="axis" text-anchor="end">${formatNumber(Math.round(v * 10) / 10)}</text>`).join('');
  const xLabels = n > 1
    ? `<text x="${L}" y="${H - 6}" class="axis" text-anchor="middle">${shortDate(points[0].d)}</text>` +
      `<text x="${W - R}" y="${H - 6}" class="axis" text-anchor="middle">${shortDate(points[n - 1].d)}</text>`
    : `<text x="${(L + W - R) / 2}" y="${H - 6}" class="axis" text-anchor="middle">${shortDate(points[0].d)}</text>`;
  const dots = points.map((p, i) =>
    `<circle class="pt" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4.5" data-label="${label(p)}"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${points.map(label).join('; ')}">` +
    `${grid}${xLabels}<path d="${path}" class="line"/>${dots}</svg>`;
}
