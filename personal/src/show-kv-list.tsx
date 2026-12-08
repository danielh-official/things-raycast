import { Action, ActionPanel, getPreferenceValues, Icon, List } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo } from 'react';

import ErrorView from './components/ErrorView';
import KvRequiredView from './components/KvRequiredView';
import { KvFieldDetail } from './kv/KvFieldDetail';
import { loadKvData } from './kv/load';
import { buildFieldRows, kvRefsFromTodos, normalizeKvPrefs, plural } from './kv/model';
import { SearchInThings } from './kv/SearchInThings';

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

  const { data, isLoading, error, revalidate } = useCachedPromise(loadKvData);

  const fields = useMemo(
    () => (data ? buildFieldRows(kvRefsFromTodos(data.todos), { prefix, equator }) : []),
    [data, prefix, equator],
  );

  if (error) {
    return <ErrorView error={error} onRetry={() => revalidate()} />;
  }

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Filter fields">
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
                    data={data!}
                    prefix={prefix}
                    equator={equator}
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
          description={`Add ${prefix}field${equator}value markers to open to-do notes.`}
          icon={Icon.Key}
        />
      ) : null}
    </List>
  );
}
