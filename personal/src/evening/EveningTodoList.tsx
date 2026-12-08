import { getPreferenceValues } from '@raycast/api';

import DatabaseRequiredView from '../components/DatabaseRequiredView';
import TodoList from '../components/TodoList';

import { loadTodayByEvening } from './load';

type Props = {
  evening: boolean;
  feature: string;
};

/** Today list gated on unofficial DB access, filtered by evening bucket. */
export default function EveningTodoList({ evening, feature }: Props) {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature={feature} />;
  }

  return (
    <TodoList commandListName="today" loadTodos={() => loadTodayByEvening(evening)} />
  );
}
