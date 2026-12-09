import { getPreferenceValues } from '@raycast/api';

import DatabaseRequiredView from './components/DatabaseRequiredView';
import TodoList from './components/TodoList';
import { loadOpenRepeatingMasters } from './db/repeating';

/**
 * Open repeating templates (masters) only. Needs DB — JXA cannot tell templates
 * from instances (no rt1_recurrenceRule / rt1_repeatingTemplate).
 */
export default function Command() {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="Show Repeating List" />;
  }

  return (
    <TodoList commandListName="anytime" loadTodos={loadOpenRepeatingMasters} hideRepeatingTemplates={false} />
  );
}
