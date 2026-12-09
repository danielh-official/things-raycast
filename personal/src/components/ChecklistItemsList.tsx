import { Action, ActionPanel, Color, Icon, List, getPreferenceValues } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';

import { loadChecklistItems, type ChecklistItemRow } from '../db/checklist-items';
import type { Todo } from '../types';

import DatabaseRequiredView from './DatabaseRequiredView';
import ErrorView from './ErrorView';
import OpenInThings from './OpenInThings';

type ChecklistItemsListProps = {
  todo: Todo;
  parentRefresh: () => Promise<void>;
};

function checklistIcon(status: ChecklistItemRow['status']) {
  if (status === 'completed') return { source: Icon.CheckCircle, tintColor: Color.Green };
  if (status === 'canceled') return { source: Icon.XMarkCircle, tintColor: Color.Red };
  return { source: Icon.Circle, tintColor: Color.SecondaryText };
}

/** Checklist lines for a to-do, as a standard list index. */
export default function ChecklistItemsList({ todo, parentRefresh }: ChecklistItemsListProps) {
  const { useUnofficialApi } = getPreferenceValues<Preferences>();
  if (!useUnofficialApi) {
    return <DatabaseRequiredView feature="View Items" />;
  }

  return <ChecklistItemsBody todo={todo} parentRefresh={parentRefresh} />;
}

function ChecklistItemsBody({ todo, parentRefresh }: ChecklistItemsListProps) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (todoId: string) => loadChecklistItems(todoId),
    [todo.id],
  );

  const refresh = async () => {
    await revalidate();
    await parentRefresh();
  };

  if (error) {
    return <ErrorView error={error} onRetry={refresh} />;
  }

  const items = data ?? [];
  const openCount = items.filter((i) => i.status === 'open').length;
  const doneCount = items.filter((i) => i.status === 'completed').length;
  const canceledCount = items.filter((i) => i.status === 'canceled').length;
  const subtitleParts = [`${openCount} open`, `${doneCount} done`];
  if (canceledCount) subtitleParts.push(`${canceledCount} canceled`);

  return (
    <List
      isLoading={isLoading}
      navigationTitle={todo.name}
      searchBarPlaceholder="Filter checklist items"
      filtering
    >
      {items.length > 0 ? (
        <List.Section title="Checklist" subtitle={subtitleParts.join(' · ')}>
          {items.map((item) => (
            <List.Item
              key={item.id}
              title={item.title}
              icon={checklistIcon(item.status)}
              accessories={
                item.status === 'completed'
                  ? [{ tag: { value: 'Done', color: Color.Green } }]
                  : item.status === 'canceled'
                    ? [{ tag: { value: 'Canceled', color: Color.Red } }]
                    : undefined
              }
              actions={
                <ActionPanel>
                  <ActionPanel.Section title={item.title}>
                    <OpenInThings id={todo.id} title="Open To-Do in Things" />
                    <Action.CopyToClipboard title="Copy Item Title" content={item.title} />
                  </ActionPanel.Section>
                  <ActionPanel.Section>
                    <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={refresh} />
                  </ActionPanel.Section>
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      ) : null}

      {!isLoading && items.length === 0 ? (
        <List.EmptyView title="No checklist items" description="This to-do has an empty checklist." />
      ) : null}
    </List>
  );
}
