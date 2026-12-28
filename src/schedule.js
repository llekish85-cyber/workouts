// Training days of the week: 1 = Monday … 7 = Sunday. Dates are 'YYYY-MM-DD'.
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

const toUtc = (d) => { const [y, m, day] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, day)); };
const fromUtc = (t) => t.toISOString().slice(0, 10);
const addDays = (d, n) => { const t = toUtc(d); t.setUTCDate(t.getUTCDate() + n); return fromUtc(t); };
export const weekday = (d) => ((toUtc(d).getUTCDay() + 6) % 7) + 1;

export function parseDays(text) {
  let v;
  try { v = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b);
}

// Next training day from today (today itself if it's a training day and not done yet).
export function nextPlannedDate(days, today, doneToday) {
  if (!days.length) return null;
  for (let i = doneToday ? 1 : 0; i <= 7; i++) {
    const d = addDays(today, i);
    if (days.includes(weekday(d))) return d;
  }
  return null;
}

// Planned training days of month m (0-based) of year y: from today on, without workouts.
export function plannedDates(days, y, m, today, busy, doneToday) {
  const out = new Set();
  if (!days.length) return out;
  const n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  for (let day = 1; day <= n; day++) {
    const d = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (d < today || (d === today && doneToday) || busy.has(d)) continue;
    if (days.includes(weekday(d))) out.add(d);
  }
  return out;
}

export function formatPlanned(d, today) {
  if (d === today) return 'сегодня';
  if (d === addDays(today, 1)) return 'завтра';
  const t = toUtc(d);
  return `${WD[weekday(d) - 1]}, ${t.getUTCDate()} ${MONTHS_GEN[t.getUTCMonth()]}`;
}
