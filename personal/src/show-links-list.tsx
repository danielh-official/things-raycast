import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo } from 'react';

import ErrorView from './components/ErrorView';
import { LinkDetail } from './links/LinkDetail';
import { loadLinksData } from './links/load';
import { buildDomainRows, isWebHref, plural } from './links/model';

export default function Command() {
  const { data, isLoading, error, revalidate } = useCachedPromise(loadLinksData);

  const domains = useMemo(() => (data ? buildDomainRows(data.todos) : []), [data]);

  if (error) {
    return <ErrorView error={error} onRetry={() => revalidate()} />;
  }

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Filter by domain">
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
                target={<LinkDetail nodeKey={domain.key} data={data!} revalidate={revalidate} />}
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
          description="Open to-dos with http(s) URLs in the title or notes will show up here."
          icon={Icon.Link}
        />
      ) : null}
    </List>
  );
}
