import { parseNumber } from './model.js?v=2026.12.29-1';

// Body weight is stored per month in a setting 'bw_YYYY-MM' (key 's_bw_YYYY-MM'),
// value JSON { day: kg } — at most 31 entries, so it always fits a CloudStorage value.
export const BW_MONTHS = 12; // how many months the screen loads

export const monthOf = (d) => `bw_${d.slice(0, 7)}`;

export function monthsBack(today, n) {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(`bw_${y}-${String(m).padStart(2, '0')}`);
    if (--m === 0) { m = 12; y--; }
  }
  return out;
}

const validKg = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 20 && v <= 300;

export function parseMonth(text) {
  let v;
  try { v = JSON.parse(text); } catch { return {}; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out = {};
  for (const [k, kg] of Object.entries(v)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 31 && validKg(kg)) out[day] = kg;
  }
  return out;
}

// kg = null removes the day.
export function withEntry(text, d, kg) {
  const m = parseMonth(text);
  const day = Number(d.slice(8, 10));
  if (kg == null) delete m[day]; else m[day] = kg;
  return JSON.stringify(m);
}

// { 'bw_YYYY-MM': text } → [{ d, v }] oldest first.
export function bwSeries(months) {
  const out = [];
  for (const [name, text] of Object.entries(months)) {
    const ym = name.slice(3);
    for (const [day, v] of Object.entries(parseMonth(text))) out.push({ d: `${ym}-${String(day).padStart(2, '0')}`, v });
  }
  return out.sort((a, b) => a.d.localeCompare(b.d));
}

export function parseBodyWeight(str) {
  const v = parseNumber(str);
  return validKg(v) ? Math.round(v * 10) / 10 : null;
}
