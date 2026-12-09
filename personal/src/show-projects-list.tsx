import { getPreferenceValues } from '@raycast/api';

import DatabaseRequiredView from './components/DatabaseRequiredView';
import TodoList from './components/TodoList';
import { loadOpenProjects } from './db/projects';

/** Open projects with progress rings (and pace when a deadline is set). Needs DB. */
export default function Command() {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="Show Projects List" />;
  }

  return <TodoList commandListName="anytime" loadTodos={loadOpenProjects} forceViewItems />;
}
