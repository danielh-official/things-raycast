import { List, getPreferenceValues } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';

import { loadProjectItemSections } from '../db/project-items';
import type { Todo } from '../types';
import { plural } from '../utils';

import DatabaseRequiredView from './DatabaseRequiredView';
import ErrorView from './ErrorView';
import TodoListItem from './TodoListItem';

type ProjectItemsListProps = {
  project: Todo;
  /** Refresh the parent projects list when an item mutates. */
  parentRefresh: () => Promise<void>;
};

/** Standard to-do index inside a project; Things headers become list sections. */
export default function ProjectItemsList({ project, parentRefresh }: ProjectItemsListProps) {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="View Items" />;
  }

  return <ProjectItemsBody project={project} parentRefresh={parentRefresh} />;
}

function ProjectItemsBody({ project, parentRefresh }: ProjectItemsListProps) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (projectId: string, projectName: string) => loadProjectItemSections(projectId, projectName),
    [project.id, project.name],
  );

  const refresh = async () => {
    await revalidate();
    await parentRefresh();
  };

  if (error) {
    return <ErrorView error={error} onRetry={refresh} />;
  }

  const sections = data ?? [];
  const empty = !isLoading && sections.every((s) => s.todos.length === 0);

  return (
    <List
      isLoading={isLoading}
      navigationTitle={project.name}
      searchBarPlaceholder="Filter by name, notes, or tags"
      filtering
    >
      {sections.map((section) =>
        section.title ? (
          <List.Section key={section.key} title={section.title} subtitle={plural(section.todos.length, 'to-do')}>
            {section.todos.map((todo) => (
              <TodoListItem key={todo.id} todo={todo} refreshTodos={refresh} commandListName="anytime" />
            ))}
          </List.Section>
        ) : (
          section.todos.map((todo) => (
            <TodoListItem key={todo.id} todo={todo} refreshTodos={refresh} commandListName="anytime" />
          ))
        ),
      )}

      {empty ? <List.EmptyView title="No open to-dos" description="This project has no open items." /> : null}
    </List>
  );
}
