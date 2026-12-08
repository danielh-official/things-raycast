import { getPreferenceValues } from '@raycast/api';

import DatabaseRequiredView from './components/DatabaseRequiredView';
import TodoList from './components/TodoList';
import { loadLogbookPage } from './db/logbook';
import type { Todo } from './types';

async function loadTodosPage(options: { page: number; lastItem?: Todo; cursor?: unknown }) {
  return loadLogbookPage(options.page);
}

/**
 * Logbook to-dos (completed / canceled), newest logged-at first, SQL pages.
 * Logged-at (`stopDate`) is stored in `creationDate` for day grouping.
 */
export default function Command() {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="Show Logbook List" />;
  }

  return (
    <TodoList
      commandListName="logbook"
      loadTodosPage={loadTodosPage}
      groupBy="creationDate"
      dateGroupOrder="desc"
    />
  );
}
