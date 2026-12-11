import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useMemo } from 'react';

import TodoListItem from '../components/TodoListItem';
import type { Todo } from '../types';

import type { LinksData } from './load';
import {
  SMART_LIST_SECTION_ORDER,
  SMART_LIST_TITLES,
  buildLinkDetail,
  groupTodosBySmartList,
  isWebHref,
  plural,
  type LinkRow,
} from './model';

type LinkDetailProps = {
  nodeKey: string;
  data: LinksData;
  revalidate: () => void;
};

export function LinkDetail({ nodeKey, data, revalidate }: LinkDetailProps) {
  const detail = useMemo(() => buildLinkDetail(nodeKey, data.todos), [nodeKey, data.todos]);

  const todosById = useMemo(() => new Map(data.todos.map((t) => [t.id, t])), [data.todos]);
  const linkedTodos = useMemo(() => {
    if (!detail) return [] as Todo[];
    return detail.todoIds.map((id) => todosById.get(id)).filter((t): t is Todo => Boolean(t));
  }, [detail, todosById]);

  const byList = useMemo(() => groupTodosBySmartList(linkedTodos, data.membership), [linkedTodos, data.membership]);

  if (!detail) {
    return (
      <List navigationTitle="Link">
        <List.EmptyView title="Link not found" description="Go back and pick another link." />
      </List>
    );
  }

  const refresh = async () => {
    revalidate();
  };

  return (
    <List navigationTitle={detail.title} searchBarPlaceholder="Filter tasks or sublinks">
      {detail.sublinks.length > 0 ? (
        <List.Section title="Sublinks" subtitle={plural(detail.sublinks.length, 'link')}>
          {detail.sublinks.map((link) => (
            <SublinkItem key={link.key} link={link} data={data} revalidate={revalidate} />
          ))}
        </List.Section>
      ) : null}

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
              />
            ))}
          </List.Section>
        );
      })}

      {!detail.sublinks.length && !linkedTodos.length ? (
        <List.EmptyView title="No tasks" description="Nothing linked under this URL." />
      ) : null}
    </List>
  );
}

function SublinkItem({ link, data, revalidate }: { link: LinkRow; data: LinksData; revalidate: () => void }) {
  return (
    <List.Item
      title={link.title}
      accessories={[{ text: plural(link.todoCount, 'task') }]}
      icon={Icon.Link}
      actions={
        <ActionPanel>
          <Action.Push
            title="Show Link"
            icon={Icon.ArrowRight}
            target={<LinkDetail nodeKey={link.key} data={data} revalidate={revalidate} />}
          />
          {isWebHref(link.href) ? (
            <Action.OpenInBrowser url={link.href} />
          ) : (
            <Action.Open title="Open Link" target={link.href} />
          )}
          <Action.CopyToClipboard title="Copy URL" content={link.href} />
        </ActionPanel>
      }
    />
  );
}
