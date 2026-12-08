import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useMemo } from 'react';

import type { SmartListFilter } from '../links/model';

import type { KvData } from './load';
import { KvValueDetail } from './KvValueDetail';
import { buildValueRows, kvRefsFromTodos, plural } from './model';
import { SearchInThings } from './SearchInThings';

type Props = {
  field: string;
  data: KvData;
  prefix: string;
  equator: string;
  /** Already applied to `data.todos` by the parent; passed through for task views. */
  statusFilter?: SmartListFilter;
  revalidate: () => void;
};

export function KvFieldDetail({ field, data, prefix, equator, statusFilter = 'all', revalidate }: Props) {
  const values = useMemo(
    () => buildValueRows(kvRefsFromTodos(data.todos), field, { prefix, equator }),
    [data.todos, field, prefix, equator],
  );

  return (
    <List navigationTitle={field} searchBarPlaceholder="Filter values">
      {values.map((row) => (
        <List.Item
          key={row.value}
          title={row.value}
          icon={Icon.Tag}
          accessories={[{ text: plural(row.todoCount, 'task') }]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Show Tasks"
                icon={Icon.ArrowRight}
                target={
                  <KvValueDetail
                    field={field}
                    value={row.value}
                    data={data}
                    prefix={prefix}
                    equator={equator}
                    statusFilter={statusFilter}
                    revalidate={revalidate}
                  />
                }
              />
              <SearchInThings query={`${prefix}${field}${equator}${row.value}`} />
              <Action.CopyToClipboard title="Copy Marker" content={`${prefix}${field}${equator}${row.value}`} />
              <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={() => revalidate()} />
            </ActionPanel>
          }
        />
      ))}
      {!values.length ? (
        <List.EmptyView title="No values" description="No values found for this field on matching to-dos." />
      ) : null}
    </List>
  );
}
