// Заготовки занятий. Выбор занятия в редакторе добавляет все его упражнения.
// x — id упражнения из exercises.js, sets — число подходов,
// reps — [от, до] повторов (цель, показывается в форме) или null, если цели нет.
// Веса и повторы подставляются из прошлого раза.
export const TEMPLATES = [
  {
    name: 'Занятие 1',
    items: [
      { x: 'squat_barbell', sets: 3, reps: [6, 10] },
      { x: 'bench_press', sets: 3, reps: [6, 10] },
      { x: 'bent_over_row', sets: 3, reps: [8, 12] },
      { x: 'romanian_deadlift', sets: 2, reps: [8, 12] },
      { x: 'lateral_raise', sets: 2, reps: [12, 15] },
      { x: 'run', sets: 1, reps: null },
    ],
  },
  {
    name: 'Занятие 2',
    items: [
      { x: 'deadlift', sets: 2, reps: [5, 6] },
      { x: 'db_seated_press', sets: 3, reps: [8, 12] },
      { x: 'lat_pulldown', sets: 3, reps: [8, 12] },
      { x: 'glute_bridge', sets: 3, reps: [10, 12] },
      { x: 'db_incline_press', sets: 2, reps: [8, 12] },
      { x: 'hyperextension', sets: 3, reps: null },
    ],
  },
  {
    name: 'Занятие 3',
    items: [
      { x: 'goblet_squat', sets: 3, reps: [10, 12] },
      { x: 'overhead_press', sets: 3, reps: [8, 12] },
      { x: 'db_row', sets: 3, reps: [10, 12] },
      { x: 'seated_cable_row', sets: 3, reps: [12, 15] },
      { x: 'pull_up', sets: 5, reps: [3, 3] },
    ],
  },
];
