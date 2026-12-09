// Local fork of upstream components/TodoList.tsx: adds filterTodos, loadTodos,
// loadTodosPage, groupBy. Re-copy from upstream when that file changes, then re-apply.
import { List, getPreferenceValues, Icon } from '@raycast/api';
import { useCachedPromise, usePromise } from '@raycast/utils';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import { getListTodos, getCollections } from '../api';
import { loadProgressForTodos } from '../db/progress';
import { isJxaRepeatingTemplateHeuristic, loadRepeatingMasterIds } from '../db/repeating';
import { getLocalToday } from '../helpers';
import { plural } from '../utils';

import TodoListEmptyView from './TodoListEmptyView';
import TodoListItem from './TodoListItem';
import ErrorView from './ErrorView';
import type { CommandListName, TagWithParent, Todo } from '../types';

type TodoSection = { key: string; title: string };

type TodoPage = { data: Todo[]; hasMore: boolean; cursor?: unknown };

type TodoListProps = {
  commandListName: CommandListName;
  displayActivationDates?: boolean;
  /** Applied after the list is loaded (e.g. Anytime without a When date). */
  filterTodos?: (todo: Todo) => boolean;
  /** Override the default `getListTodos(commandListName)` fetch (e.g. force JXA). */
  loadTodos?: () => Promise<Todo[]>;
  /**
   * Paginated loader (Raycast List `pagination` via usePromise). When set,
   * `loadTodos` is ignored and pages append as the user scrolls.
   */
  loadTodosPage?: (options: { page: number; lastItem?: Todo; cursor?: unknown }) => Promise<TodoPage>;
  /** Sectioning; default follows the groupByProjectOrArea preference. Ignored when `getSection` is set. */
  groupBy?: 'projectOrArea' | 'dueDate' | 'creationDate' | 'none';
  /** For `groupBy: 'creationDate'`: day order. Default ascending (oldest first). */
  dateGroupOrder?: 'asc' | 'desc';
  /** Custom sections (e.g. Now/Evening or reminder periods). */
  getSection?: (todo: Todo) => TodoSection;
  /** Preferred section key order when using `getSection`. */
  sectionOrder?: string[];
  /** Always offer View Items (e.g. Show Checklists before progress meta loads). */
  forceViewItems?: boolean;
  /**
   * Hide repeating templates (masters) from this list. Default true.
   * DB: filter by master UUID set. Without DB: year-4001 due-date heuristic only.
   * Set false for Show Repeating List.
   */
  hideRepeatingTemplates?: boolean;
};

type Section = { title?: string; todos: Todo[] };

const ALL_TAGS = 'all';
const NO_TAG = 'none';

function parseTags(tagString: string | null | undefined): string[] {
  return tagString?.split(', ').filter(Boolean) ?? [];
}

function buildTagHierarchy(tags: TagWithParent[]) {
  const childrenMap: Record<string, string[]> = {};
  const ancestorPath: Record<string, string[]> = {};

  for (const tag of tags) {
    if (tag.parent) {
      childrenMap[tag.parent] ??= [];
      childrenMap[tag.parent].push(tag.name);
    }
  }

  function computeAncestorPath(tagName: string): string[] {
    if (ancestorPath[tagName]) return ancestorPath[tagName];

    const tag = tags.find((t) => t.name === tagName);
    if (!tag?.parent) {
      ancestorPath[tagName] = [];
      return [];
    }

    const parentPath = computeAncestorPath(tag.parent);
    ancestorPath[tagName] = [...parentPath, tag.parent];
    return ancestorPath[tagName];
  }

  function getDescendants(tagName: string): string[] {
    const children = childrenMap[tagName] || [];
    const descendants = [...children];
    for (const child of children) {
      descendants.push(...getDescendants(child));
    }
    return descendants;
  }

  for (const tag of tags) {
    computeAncestorPath(tag.name);
  }

  return { ancestorPath, getDescendants };
}

function dueDateSectionTitle(dueDate: string): string {
  const diff = dayjs(dueDate).diff(getLocalToday(), 'day');
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < -1) return `${-diff} days ago`;
  if (diff < 15) return dayjs(dueDate).format('dddd, MMM D');
  return dayjs(dueDate).format('MMM D, YYYY');
}

export default function TodoList({
  commandListName,
  displayActivationDates,
  filterTodos,
  loadTodos,
  loadTodosPage,
  groupBy,
  dateGroupOrder = 'asc',
  getSection,
  sectionOrder,
  forceViewItems,
  hideRepeatingTemplates = true,
}: TodoListProps) {
  const preferences = getPreferenceValues<Preferences>();
  const paginated = !!loadTodosPage;

  const [searchText, setSearchText] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>(ALL_TAGS);

  const cached = useCachedPromise(
    (listName: CommandListName, loader: (() => Promise<Todo[]>) | undefined) =>
      loader ? loader() : getListTodos(listName),
    [commandListName, loadTodos],
    { execute: !paginated },
  );

  const paged = usePromise(
    (loader: NonNullable<TodoListProps['loadTodosPage']>) =>
      async (options: { page: number; lastItem?: Todo; cursor?: unknown }) =>
        loader(options),
    // Stable module-level loaders only — a new function identity resets pagination.
    [loadTodosPage as NonNullable<TodoListProps['loadTodosPage']>],
    { execute: paginated },
  );

  const { data: repeatingMasterIds, revalidate: revalidateRepeatingMasters } = useCachedPromise(
    async () => {
      try {
        return await loadRepeatingMasterIds();
      } catch {
        return [] as string[];
      }
    },
    [],
    { execute: hideRepeatingTemplates && preferences.useUnofficialApi },
  );

  const loadedTodos = paginated ? paged.data : cached.data;
  const isLoading = paginated ? paged.isLoading : cached.isLoading;
  const error = paginated ? paged.error : cached.error;
  const pagination = paginated ? paged.pagination : undefined;

  const todos = useMemo(() => {
    let list = filterTodos ? loadedTodos?.filter(filterTodos) : loadedTodos;
    if (!list || !hideRepeatingTemplates) return list;

    if (preferences.useUnofficialApi) {
      if (!repeatingMasterIds?.length) return list;
      const masters = new Set(repeatingMasterIds);
      return list.filter((todo) => !masters.has(todo.id));
    }

    return list.filter((todo) => !isJxaRepeatingTemplateHeuristic(todo));
  }, [loadedTodos, filterTodos, hideRepeatingTemplates, preferences.useUnofficialApi, repeatingMasterIds]);

  const progressIdsKey = useMemo(() => (todos?.length ? todos.map((t) => t.id).sort().join(',') : ''), [todos]);

  const { data: progressById, revalidate: revalidateProgress } = useCachedPromise(
    async (idsKey: string) => {
      if (!idsKey || !todos?.length) return {};
      try {
        return await loadProgressForTodos(todos);
      } catch {
        return {};
      }
    },
    [progressIdsKey],
    { execute: preferences.useUnofficialApi && !!progressIdsKey },
  );

  const refreshTodos = async () => {
    if (paginated) {
      await paged.revalidate();
    } else {
      await cached.mutate();
    }
    if (preferences.useUnofficialApi) {
      await revalidateProgress();
      if (hideRepeatingTemplates) {
        await revalidateRepeatingMasters();
      }
    }
  };

  const { data: collections } = useCachedPromise(() => getCollections('tagsWithHierarchy', 'lists'), [], {
    execute: !!todos,
  });
  const tagsWithHierarchy = collections?.tagsWithHierarchy;
  const lists = collections?.lists;

  const tagHierarchy = useMemo(() => {
    if (!tagsWithHierarchy) return null;
    return buildTagHierarchy(tagsWithHierarchy);
  }, [tagsWithHierarchy]);

  const applicableTags = useMemo(() => {
    if (!todos || !tagHierarchy) return new Set<string>();

    const tagSet = new Set<string>();

    for (const todo of todos) {
      for (const tag of parseTags(todo.tags)) tagSet.add(tag);
      for (const tag of parseTags(todo.project?.tags)) tagSet.add(tag);
      for (const tag of parseTags(todo.areaTags)) tagSet.add(tag);
    }

    // Include ancestor tags so users can filter by parent
    const withAncestors = new Set<string>();
    for (const tag of tagSet) {
      withAncestors.add(tag);
      for (const ancestor of tagHierarchy.ancestorPath[tag] || []) {
        withAncestors.add(ancestor);
      }
    }

    return withAncestors;
  }, [todos, tagHierarchy]);

  const applicableTagsWithHierarchy = useMemo(() => {
    if (!tagsWithHierarchy) return [];
    return tagsWithHierarchy.filter((t) => applicableTags.has(t.name));
  }, [tagsWithHierarchy, applicableTags]);

  const tagDisplayNames = useMemo(() => {
    if (!tagsWithHierarchy || !tagHierarchy) return {};
    const display: Record<string, string> = {};
    for (const tag of tagsWithHierarchy) {
      const path = tagHierarchy.ancestorPath[tag.name];
      display[tag.name] = path.length > 0 ? `${path.join(' › ')} › ${tag.name}` : tag.name;
    }
    return display;
  }, [tagsWithHierarchy, tagHierarchy]);

  const expandedTags = useMemo(() => {
    if (selectedTag === ALL_TAGS || selectedTag === NO_TAG || !tagHierarchy) return null;
    const descendants = tagHierarchy.getDescendants(selectedTag);
    return new Set([selectedTag, ...descendants]);
  }, [selectedTag, tagHierarchy]);

  const filteredTodos = useMemo(() => {
    if (selectedTag === ALL_TAGS) return todos;

    if (selectedTag === NO_TAG) {
      return todos?.filter((todo) => {
        const allTags = [...parseTags(todo.tags), ...parseTags(todo.project?.tags), ...parseTags(todo.areaTags)];
        return allTags.length === 0;
      });
    }

    if (!expandedTags) return todos;

    return todos?.filter((todo) => {
      const allTags = [...parseTags(todo.tags), ...parseTags(todo.project?.tags), ...parseTags(todo.areaTags)];
      return allTags.some((tag) => expandedTags.has(tag));
    });
  }, [selectedTag, todos, expandedTags]);

  if (error) {
    return <ErrorView error={error} onRetry={refreshTodos} />;
  }

  const resolvedGroupBy = groupBy ?? (preferences.groupByProjectOrArea !== false ? 'projectOrArea' : 'none');

  const sections: Record<string, Section> = getSection
    ? (filteredTodos?.reduce<Record<string, Section>>((acc, todo) => {
        const { key, title } = getSection(todo);
        acc[key] ??= { title, todos: [] };
        acc[key].todos.push(todo);
        return acc;
      }, {}) ?? {})
    : resolvedGroupBy === 'dueDate'
      ? (filteredTodos?.reduce<Record<string, Section>>((acc, todo) => {
          const key = todo.dueDate || 'none';
          acc[key] ??= { title: todo.dueDate ? dueDateSectionTitle(todo.dueDate) : 'No deadline', todos: [] };
          acc[key].todos.push(todo);
          return acc;
        }, {}) ?? {})
      : resolvedGroupBy === 'creationDate'
        ? (() => {
            const acc =
              filteredTodos?.reduce<Record<string, Section>>((out, todo) => {
                const key = todo.creationDate ? dayjs(todo.creationDate).format('YYYY-MM-DD') : 'none';
                out[key] ??= {
                  title: todo.creationDate ? dueDateSectionTitle(key) : 'Unknown',
                  todos: [],
                };
                out[key].todos.push(todo);
                return out;
              }, {}) ?? {};
            const dateCmp = (a: string, b: string) =>
              dateGroupOrder === 'desc' ? b.localeCompare(a) : a.localeCompare(b);
            for (const section of Object.values(acc)) {
              section.todos.sort((a, b) => dateCmp(a.creationDate, b.creationDate) || a.name.localeCompare(b.name));
            }
            return acc;
          })()
        : resolvedGroupBy === 'projectOrArea'
          ? (filteredTodos?.reduce<Record<string, Section>>((acc, todo) => {
              const key = todo.project?.id || todo.area?.id || 'no-project-or-area';
              acc[key] ??= { title: todo.project?.name || todo.area?.name, todos: [] };
              acc[key].todos.push(todo);
              return acc;
            }, {}) ?? {})
          : { 'no-project-or-area': { title: undefined, todos: filteredTodos ?? [] } };

  const sectionEntries = Object.entries(sections);
  if (getSection && sectionOrder?.length) {
    const rank = new Map(sectionOrder.map((k, i) => [k, i]));
    sectionEntries.sort(([a], [b]) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999) || a.localeCompare(b));
  } else if (resolvedGroupBy === 'creationDate') {
    sectionEntries.sort(([a], [b]) => {
      if (a === 'none') return 1;
      if (b === 'none') return -1;
      return dateGroupOrder === 'desc' ? b.localeCompare(a) : a.localeCompare(b);
    });
  }

  const tags = tagsWithHierarchy?.map((t) => t.name);

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Filter by name, notes, project or area"
      onSearchTextChange={setSearchText}
      filtering
      pagination={pagination}
      searchBarAccessory={
        <List.Dropdown tooltip="Filter by Tag" value={selectedTag} onChange={setSelectedTag} placeholder="Tag">
          <List.Dropdown.Section>
            <List.Dropdown.Item title="All Tags" value={ALL_TAGS} />
            <List.Dropdown.Item title="No Tag" value={NO_TAG} />
          </List.Dropdown.Section>
          <List.Dropdown.Section>
            {applicableTagsWithHierarchy.map((tag) => (
              <List.Dropdown.Item
                key={tag.name}
                title={tagDisplayNames[tag.name] || tag.name}
                value={tag.name}
                icon={Icon.Tag}
              />
            ))}
          </List.Dropdown.Section>
        </List.Dropdown>
      }
    >
      {sectionEntries.map(([key, section]) => {
        if (key === 'no-project-or-area') {
          return section.todos.map((todo) => (
            <TodoListItem
              key={todo.id}
              todo={todo}
              refreshTodos={refreshTodos}
              commandListName={commandListName}
              displayActivationDates={displayActivationDates}
              tags={tags}
              lists={lists}
              progress={progressById?.[todo.id]}
              forceViewItems={forceViewItems}
            />
          ));
        }

        return (
          <List.Section key={key} title={section.title} subtitle={plural(section.todos.length, 'to-do')}>
            {section.todos.map((todo) => (
              <TodoListItem
                key={todo.id}
                todo={todo}
                refreshTodos={refreshTodos}
                commandListName={commandListName}
                displayActivationDates={displayActivationDates}
                tags={tags}
                lists={lists}
                progress={progressById?.[todo.id]}
                forceViewItems={forceViewItems}
              />
            ))}
          </List.Section>
        );
      })}

      <TodoListEmptyView searchText={searchText} commandListName={commandListName} />
    </List>
  );
}
