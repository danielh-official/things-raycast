import { getPreferenceValues } from '@raycast/api';

import DatabaseRequiredView from './components/DatabaseRequiredView';
import TodoList from './components/TodoList';
import { loadOpenChecklistTodos } from './db/checklists';

/** Open to-dos that have a checklist, with progress rings (and pace when due). Needs DB. */
export default function Command() {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="Show Checklists" />;
  }

  return <TodoList commandListName="anytime" loadTodos={loadOpenChecklistTodos} forceViewItems />;
}
