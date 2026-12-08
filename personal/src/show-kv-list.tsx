import { Action, ActionPanel, getPreferenceValues, Icon, List } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo, useState } from 'react';

import ErrorView from './components/ErrorView';
import KvRequiredView from './components/KvRequiredView';
import { listItems } from './helpers';
import { KvFieldDetail } from './kv/KvFieldDetail';
import { loadKvData } from './kv/load';
import { buildFieldRows, kvRefsFromTodos, normalizeKvPrefs, plural } from './kv/model';
import { SearchInThings } from './kv/SearchInThings';
import {
  filterTodosBySmartList,
  groupTodosBySmartList,
  SMART_LIST_SECTION_ORDER,
  SMART_LIST_TITLES,
  type SmartListFilter,
} from './links/model';

export default function Command() {
  const preferences = getPreferenceValues<Preferences>();
  if (!preferences.enableKv) {
    return <KvRequiredView feature="Show K/V Pair List" />;
  }

  return <KvList />;
}

function KvList() {
  const preferences = getPreferenceValues<Preferences>();
  const { prefix, equator } = normalizeKvPrefs({
    prefix: preferences.kvFieldPrefix,
    equator: preferences.kvEquator,
  });

  const [statusFilter, setStatusFilter] = useState<SmartListFilter>('all');
  const { data, isLoading, error, revalidate } = useCachedPromise(loadKvData);

  const filteredTodos = useMemo(() => {
    if (!data) return [];
    return filterTodosBySmartList(data.todos, data.membership, statusFilter);
  }, [data, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<SmartListFilter, number> = {
      all: data?.todos.length ?? 0,
      inbox: 0,
      today: 0,
      anytime: 0,
      upcoming: 0,
      someday: 0,
      other: 0,
    };
    if (!data) return counts;
    const grouped = groupTodosBySmartList(data.todos, data.membership);
    for (const list of SMART_LIST_SECTION_ORDER) {
      counts[list] = grouped[list].length;
    }
    return counts;
  }, [data]);

  const fields = useMemo(
    () => buildFieldRows(kvRefsFromTodos(filteredTodos), { prefix, equator }),
    [filteredTodos, prefix, equator],
  );

  if (error) {
    return <ErrorView error={error} onRetry={() => revalidate()} />;
  }

  const filteredData = data ? { ...data, todos: filteredTodos } : undefined;

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Filter fields"
      searchBarAccessory={
        <List.Dropdown
          tooltip="Filter by Status"
          value={statusFilter}
          onChange={(value) => setStatusFilter(value as SmartListFilter)}
          placeholder="Status"
        >
          <List.Dropdown.Item title={`All (${statusCounts.all})`} value="all" icon={Icon.Globe} />
          {SMART_LIST_SECTION_ORDER.map((list) => {
            const icon =
              list === 'other'
                ? Icon.Dot
                : listItems[list as Exclude<typeof list, 'other'>].icon;
            return (
              <List.Dropdown.Item
                key={list}
                title={`${SMART_LIST_TITLES[list]} (${statusCounts[list]})`}
                value={list}
                icon={icon}
              />
            );
          })}
        </List.Dropdown>
      }
    >
      {fields.map((row) => (
        <List.Item
          key={row.field}
          title={row.field}
          icon={Icon.Key}
          accessories={[{ text: plural(row.todoCount, 'task') }]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Show Values"
                icon={Icon.ArrowRight}
                target={
                  <KvFieldDetail
                    field={row.field}
                    data={filteredData!}
                    prefix={prefix}
                    equator={equator}
                    statusFilter={statusFilter}
                    revalidate={revalidate}
                  />
                }
              />
              <SearchInThings query={`${prefix}${row.field}${equator}`} />
              <Action.CopyToClipboard title="Copy Field Marker" content={`${prefix}${row.field}${equator}`} />
              <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={() => revalidate()} />
            </ActionPanel>
          }
        />
      ))}
      {!isLoading && fields.length === 0 ? (
        <List.EmptyView
          title="No K/V fields found"
          description={
            statusFilter === 'all'
              ? `Add ${prefix}field${equator}value markers to open to-do notes.`
              : `No fields have tasks in ${SMART_LIST_TITLES[statusFilter]}.`
          }
          icon={Icon.Key}
        />
      ) : null}
    </List>
  );
}
