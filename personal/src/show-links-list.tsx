import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo, useState } from 'react';

import ErrorView from './components/ErrorView';
import { listItems } from './helpers';
import { LinkDetail } from './links/LinkDetail';
import { loadLinksData } from './links/load';
import {
  buildDomainRows,
  filterTodosBySmartList,
  isWebHref,
  plural,
  SMART_LIST_TITLES,
  type SmartListFilter,
} from './links/model';

const STATUS_FILTERS = ['inbox', 'today', 'anytime', 'someday'] as const;

export default function Command() {
  const [statusFilter, setStatusFilter] = useState<SmartListFilter>('all');
  const { data, isLoading, error, revalidate } = useCachedPromise(loadLinksData);

  const filteredData = useMemo(
    () => (data ? { ...data, todos: filterTodosBySmartList(data.todos, data.membership, statusFilter) } : undefined),
    [data, statusFilter],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUS_FILTERS.map((list) => [
          list,
          data ? filterTodosBySmartList(data.todos, data.membership, list).length : 0,
        ]),
      ) as Record<(typeof STATUS_FILTERS)[number], number>,
    [data],
  );
  const domains = useMemo(() => (filteredData ? buildDomainRows(filteredData.todos) : []), [filteredData]);

  if (error) {
    return <ErrorView error={error} onRetry={() => revalidate()} />;
  }

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Filter by domain"
      searchBarAccessory={
        <List.Dropdown
          tooltip="Filter by Status"
          value={statusFilter}
          onChange={(value) => setStatusFilter(value as SmartListFilter)}
        >
          <List.Dropdown.Item title={`All (${data?.todos.length ?? 0})`} value="all" icon={Icon.Globe} />
          {STATUS_FILTERS.map((list) => (
            <List.Dropdown.Item
              key={list}
              title={`${SMART_LIST_TITLES[list]} (${counts[list]})`}
              value={list}
              icon={listItems[list].icon}
            />
          ))}
        </List.Dropdown>
      }
    >
      {domains.map((domain) => (
        <List.Item
          key={domain.key}
          title={domain.title}
          icon={Icon.Globe}
          accessories={[{ text: plural(domain.todoCount, 'task') }]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Show Link"
                icon={Icon.ArrowRight}
                target={<LinkDetail nodeKey={domain.key} data={filteredData!} revalidate={revalidate} />}
              />
              {isWebHref(domain.href) ? (
                <Action.OpenInBrowser url={domain.href} />
              ) : (
                <Action.Open title="Open Link" target={domain.href} />
              )}
              <Action.CopyToClipboard title="Copy URL" content={domain.href} />
              <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={() => revalidate()} />
            </ActionPanel>
          }
        />
      ))}
      {!isLoading && domains.length === 0 ? (
        <List.EmptyView
          title="No links found"
          description="Open to-dos with links (https://, things:///, …) in the title or notes show up here."
          icon={Icon.Link}
        />
      ) : null}
    </List>
  );
}
