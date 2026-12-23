const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export const monthTitle = (y, m) => `${MONTHS[m]} ${y}`;

// Weeks (Monday first) of day numbers; null for cells outside the month. `m` is 0-based.
export function monthGrid(y, m) {
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function workoutsOnDays(workouts) {
  const m = new Map();
  for (const w of workouts) m.set(w.d, [...(m.get(w.d) ?? []), w.id]);
  return m;
}
