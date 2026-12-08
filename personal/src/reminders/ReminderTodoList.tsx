import { getPreferenceValues } from '@raycast/api';
import { useCallback, useMemo, useRef } from 'react';

import DatabaseRequiredView from '../components/DatabaseRequiredView';
import TodoList from '../components/TodoList';
import {
  REMINDER_PERIOD_ORDER,
  REMINDER_PERIOD_TITLES,
  reminderPeriod,
} from '../db/reminder';
import { hasReminder, isEvening, loadTodayWithMeta, type TodayRowMeta } from '../db/today';
import type { Todo } from '../types';

type Props = {
  /** true → only todos with a reminderTime; false → only without. */
  withReminder: boolean;
  feature: string;
};

/**
 * Today list gated on DB access, filtered by reminder presence, sectioned by
 * Now/Evening (no reminder) or Morning/Afternoon/Evening/Night (with reminder).
 */
export default function ReminderTodoList({ withReminder, feature }: Props) {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature={feature} />;
  }

  return <ReminderTodoListInner withReminder={withReminder} />;
}

function ReminderTodoListInner({ withReminder }: { withReminder: boolean }) {
  const metaRef = useRef(new Map<string, TodayRowMeta>());

  const loadTodos = useCallback(async () => {
    const { todos, meta } = await loadTodayWithMeta();
    metaRef.current = meta;
    const filtered = todos.filter((todo) => hasReminder(meta.get(todo.id)) === withReminder);
    if (!withReminder) return filtered;
    return [...filtered].sort((a, b) => {
      const am = meta.get(a.id)?.reminderMinutes ?? 0;
      const bm = meta.get(b.id)?.reminderMinutes ?? 0;
      return am - bm || a.name.localeCompare(b.name);
    });
  }, [withReminder]);

  const getSection = useCallback(
    (todo: Todo) => {
      const row = metaRef.current.get(todo.id);
      if (withReminder) {
        const minutes = row?.reminderMinutes ?? 0;
        const key = reminderPeriod(minutes);
        return { key, title: REMINDER_PERIOD_TITLES[key] };
      }
      if (isEvening(row)) return { key: 'evening', title: 'This Evening' };
      return { key: 'now', title: 'Now' };
    },
    [withReminder],
  );

  const sectionOrder = useMemo(
    () => (withReminder ? [...REMINDER_PERIOD_ORDER] : ['now', 'evening']),
    [withReminder],
  );

  return (
    <TodoList
      commandListName="today"
      loadTodos={loadTodos}
      getSection={getSection}
      sectionOrder={sectionOrder}
    />
  );
}
