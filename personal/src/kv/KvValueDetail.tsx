import { Icon, List } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo, useState } from 'react';

import { getCollections } from '../api';
import TodoListItem from '../components/TodoListItem';
import {
  filterTodosBySmartList,
  groupTodosBySmartList,
  SMART_LIST_SECTION_ORDER,
  SMART_LIST_TITLES,
  type SmartListFilter,
} from '../links/model';
import type { Todo } from '../types';

import type { KvData } from './load';
import { kvRefsFromTodos, plural, todoIdsFor } from './model';

const ALL_TAGS = 'all';
const NO_TAG = 'none';

function parseTags(tagString: string | null | undefined): string[] {
  return tagString?.split(', ').filter(Boolean) ?? [];
}

function todoAllTags(todo: Todo): string[] {
  return [...parseTags(todo.tags), ...parseTags(todo.project?.tags), ...parseTags(todo.areaTags)];
}

type Props = {
  field: string;
  value: string;
  data: KvData;
  prefix: string;
  equator: string;
  statusFilter?: SmartListFilter;
  revalidate: () => void;
};

export function KvValueDetail({
  field,
  value,
  data,
  prefix,
  equator,
  statusFilter = 'all',
  revalidate,
}: Props) {
  const [selectedTag, setSelectedTag] = useState(ALL_TAGS);

  const todosById = useMemo(() => new Map(data.todos.map((t) => [t.id, t])), [data.todos]);
  const matched = useMemo(() => {
    const ids = todoIdsFor(kvRefsFromTodos(data.todos), field, value, { prefix, equator });
    const todos = ids.map((id) => todosById.get(id)).filter((t): t is Todo => Boolean(t));
    return filterTodosBySmartList(todos, data.membership, statusFilter);
  }, [data.todos, data.membership, field, value, prefix, equator, statusFilter, todosById]);

  const applicableTags = useMemo(() => {
    const set = new Set<string>();
    for (const todo of matched) {
      for (const tag of todoAllTags(todo)) set.add(tag);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [matched]);

  const filtered = useMemo(() => {
    if (selectedTag === ALL_TAGS) return matched;
    if (selectedTag === NO_TAG) return matched.filter((t) => todoAllTags(t).length === 0);
    return matched.filter((t) => todoAllTags(t).includes(selectedTag));
  }, [matched, selectedTag]);

  const byList = useMemo(() => groupTodosBySmartList(filtered, data.membership), [filtered, data.membership]);

  const { data: collections } = useCachedPromise(() => getCollections('tags', 'lists'), []);
  const tags = collections?.tags;
  const lists = collections?.lists;

  const refresh = async () => {
    revalidate();
  };

  return (
    <List
      navigationTitle={`${field}${equator}${value}`}
      searchBarPlaceholder="Filter tasks"
      filtering
      searchBarAccessory={
        <List.Dropdown tooltip="Filter by Tag" value={selectedTag} onChange={setSelectedTag} placeholder="Tag">
          <List.Dropdown.Section>
            <List.Dropdown.Item title="All Tags" value={ALL_TAGS} />
            <List.Dropdown.Item title="No Tag" value={NO_TAG} />
          </List.Dropdown.Section>
          <List.Dropdown.Section>
            {applicableTags.map((tag) => (
              <List.Dropdown.Item key={tag} title={tag} value={tag} icon={Icon.Tag} />
            ))}
          </List.Dropdown.Section>
        </List.Dropdown>
      }
    >
      {SMART_LIST_SECTION_ORDER.map((list) => {
        const todos = byList[list];
        if (!todos.length) return null;
        return (
          <List.Section key={list} title={SMART_LIST_TITLES[list]} subtitle={plural(todos.length, 'task')}>
            {todos.map((todo) => (
              <TodoListItem
                key={todo.id}
                todo={todo}
                refreshTodos={refresh}
                commandListName={list === 'other' ? 'anytime' : list}
                tags={tags}
                lists={lists}
              />
            ))}
          </List.Section>
        );
      })}

      {!filtered.length ? (
        <List.EmptyView title="No tasks" description="No open to-dos match this field value and tag filter." />
      ) : null}
    </List>
  );
}
