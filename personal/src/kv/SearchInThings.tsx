import { Action, Icon } from '@raycast/api';

type Props = {
  /** Text passed to Things search (`things:///search?query=`). */
  query: string;
  title?: string;
};

/** Open Things’ search UI with the given query. */
export function SearchInThings({ query, title = 'Search in Things' }: Props) {
  return (
    <Action.Open
      title={title}
      icon={Icon.MagnifyingGlass}
      target={`things:///search?query=${encodeURIComponent(query)}`}
    />
  );
}
