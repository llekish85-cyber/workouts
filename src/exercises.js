// Список упражнений. Чтобы добавить новое — допишите строку в конец.
// id НЕ менять и НЕ удалять, если по упражнению уже есть записи:
// история хранит именно id. Название (name) менять можно.
// type: 'strength' — вес × повторы, 'cardio' — скорость × время.
export const EXERCISES = [
  { id: 'squat_barbell', name: 'Приседания со штангой', type: 'strength' },
  { id: 'bench_press', name: 'Жим штанги лёжа', type: 'strength' },
  { id: 'bent_over_row', name: 'Тяга штанги в наклоне', type: 'strength' },
  { id: 'romanian_deadlift', name: 'Румынская тяга', type: 'strength' },
  { id: 'lateral_raise', name: 'Разведения гантелей в стороны', type: 'strength' },
  { id: 'run', name: 'Бег', type: 'cardio' },
  { id: 'deadlift', name: 'Становая тяга классическая', type: 'strength' },
  { id: 'db_seated_press', name: 'Жим гантелей сидя', type: 'strength' },
  { id: 'lat_pulldown', name: 'Вертикальная тяга блока', type: 'strength' },
  { id: 'glute_bridge', name: 'Ягодичный мост со штангой', type: 'strength' },
  { id: 'db_incline_press', name: 'Жим гантелей на наклонной скамье', type: 'strength' },
  { id: 'goblet_squat', name: 'Приседания с гантелью', type: 'strength' },
  { id: 'overhead_press', name: 'Жим штанги вверх', type: 'strength' },
  { id: 'db_row', name: 'Тяга гантели одной рукой', type: 'strength' },
  { id: 'seated_cable_row', name: 'Горизонтальная тяга блока', type: 'strength' },
  { id: 'pull_up', name: 'Подтягивания', type: 'strength' },
];

const byId = new Map(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id) {
  return byId.get(id) ?? { id, name: 'Неизвестное упражнение', type: 'strength' };
}
