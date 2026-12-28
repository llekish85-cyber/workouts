import { PROGRAMS } from './programs.js?v=2026.12.28-9';

// Заготовки занятий для выбора «+ Занятие…» — берутся из занятий программы
// «Фуллбоди лёгкий старт» (src/programs.js), чтобы не хранить список дважды.
// Веса и повторы подставляются из прошлого раза (без прогрессии).
export const TEMPLATES = PROGRAMS[0].sessions.map(({ name, items }) => ({
  name,
  items: items.map(({ x, sets, reps }) => ({ x, sets, reps })),
}));
