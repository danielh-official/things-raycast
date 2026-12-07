import { getPreferenceValues } from '@raycast/api';

import { getListTodosViaJXA } from './api-jxa';
import TodoList from './components/TodoList';
import type { Todo } from './types';

/**
 * Anytime to-dos with no When date. Uses the AppleScript Anytime list on purpose:
 * the unofficial SQL “anytime” query is broader, and empty `activationDate` there can
 * include rows that are not in Anytime (e.g. odd DB leftovers). Trash is its own list
 * in JXA and is never returned here; still require `status === 'open'`.
 */
async function loadUndatedTodos(): Promise<Todo[]> {
  const { thingsAppIdentifier } = getPreferenceValues<Preferences>();
  const todos = await getListTodosViaJXA(thingsAppIdentifier, 'anytime');
  return todos.filter((todo) => todo.status === 'open' && !todo.activationDate);
}

const Command = () => <TodoList commandListName="anytime" loadTodos={loadUndatedTodos} />;

export default Command;
