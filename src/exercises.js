// Список упражнений. Чтобы добавить новое — допишите строку в конец.
// id НЕ менять и НЕ удалять, если по упражнению уже есть записи:
// история хранит именно id. Название (name) и раздел (group) менять можно.
// type: 'strength' — вес × повторы, 'cardio' — скорость × время.
// group: один из GROUPS — заголовок раздела в списке выбора.
// bodyweight: true — упражнение со своим весом, в заготовке без истории вес = 0.
export const GROUPS = ['Ноги', 'Всё тело', 'Руки', 'Спина / грудь', 'Гиря'];

export const EXERCISES = [
  { id: 'squat_barbell', name: 'Приседания со штангой', type: 'strength', group: 'Ноги' },
  { id: 'bench_press', name: 'Жим штанги лёжа', type: 'strength', group: 'Спина / грудь' },
  { id: 'bent_over_row', name: 'Тяга штанги в наклоне', type: 'strength', group: 'Спина / грудь' },
  { id: 'romanian_deadlift', name: 'Румынская тяга', type: 'strength', group: 'Ноги' },
  { id: 'lateral_raise', name: 'Разведения гантелей в стороны', type: 'strength', group: 'Руки' },
  { id: 'run', name: 'Бег', type: 'cardio', group: 'Всё тело' },
  { id: 'deadlift', name: 'Становая тяга классическая', type: 'strength', group: 'Всё тело' },
  { id: 'db_seated_press', name: 'Жим гантелей сидя', type: 'strength', group: 'Руки' },
  { id: 'lat_pulldown', name: 'Вертикальная тяга блока', type: 'strength', group: 'Спина / грудь' },
  { id: 'glute_bridge', name: 'Ягодичный мост со штангой', type: 'strength', group: 'Ноги' },
  { id: 'db_incline_press', name: 'Жим гантелей на наклонной скамье', type: 'strength', group: 'Спина / грудь' },
  { id: 'goblet_squat', name: 'Приседания с гантелью', type: 'strength', group: 'Ноги' },
  { id: 'overhead_press', name: 'Жим штанги вверх', type: 'strength', group: 'Руки' },
  { id: 'db_row', name: 'Тяга гантели одной рукой', type: 'strength', group: 'Спина / грудь' },
  { id: 'seated_cable_row', name: 'Горизонтальная тяга блока', type: 'strength', group: 'Спина / грудь' },
  { id: 'pull_up', name: 'Подтягивания', type: 'strength', group: 'Спина / грудь', bodyweight: true },
  { id: 'hyperextension', name: 'Гиперэкстензия', type: 'strength', group: 'Спина / грудь', bodyweight: true },
  { id: 'kb_swing', name: 'Махи гирей', type: 'strength', group: 'Гиря' },
  { id: 'kb_snatch', name: 'Рывки гирей', type: 'strength', group: 'Гиря' },
  { id: 'kb_press', name: 'Жим гири вверх', type: 'strength', group: 'Гиря' },
];

const byId = new Map(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id) {
  return byId.get(id) ?? { id, name: 'Неизвестное упражнение', type: 'strength' };
}
