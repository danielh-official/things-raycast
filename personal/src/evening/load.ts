import type { Todo } from '../types';
import { isEvening, loadTodayWithMeta } from '../db/today';

/**
 * Today list filtered by Things’ evening bucket.
 * `evening === true` → startBucket = 1; otherwise treat as Now (0 or null).
 */
export async function loadTodayByEvening(evening: boolean): Promise<Todo[]> {
  const { todos, meta } = await loadTodayWithMeta();
  return todos.filter((todo) => isEvening(meta.get(todo.id)) === evening);
}
