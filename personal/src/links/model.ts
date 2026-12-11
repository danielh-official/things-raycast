/** Smart-list bucket for a linked to-do (Things lists, not open/completed). */
export type SmartList = 'inbox' | 'today' | 'anytime' | 'upcoming' | 'someday' | 'other';

export const SMART_LIST_TITLES: Record<SmartList, string> = {
  inbox: 'Inbox',
  today: 'Today',
  anytime: 'Anytime',
  upcoming: 'Upcoming',
  someday: 'Someday',
  other: 'Other',
};

/** Section order in link detail. */
export const SMART_LIST_SECTION_ORDER: SmartList[] = ['inbox', 'today', 'anytime', 'upcoming', 'someday', 'other'];

/** Exclusive classification precedence when a to-do is in several lists. */
const CLASSIFY_ORDER: Exclude<SmartList, 'other'>[] = ['today', 'inbox', 'upcoming', 'anytime', 'someday'];

/** Smart-list id lists. Use string[] (not Set) so useCachedPromise JSON cache round-trips. */
export type ListMembership = Record<Exclude<SmartList, 'other'>, readonly string[]>;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Coerce cached/live membership into string arrays (Sets become [] after LocalStorage JSON). */
export function normalizeListMembership(raw: unknown): ListMembership {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const toIds = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.filter((id): id is string => typeof id === 'string');
    if (value instanceof Set) return [...value].filter((id): id is string => typeof id === 'string');
    return [];
  };
  return {
    inbox: toIds(src.inbox),
    today: toIds(src.today),
    anytime: toIds(src.anytime),
    upcoming: toIds(src.upcoming),
    someday: toIds(src.someday),
  };
}

export function classifyTodo(id: string, membership: ListMembership): SmartList {
  const lists = normalizeListMembership(membership);
  for (const list of CLASSIFY_ORDER) {
    if (lists[list].includes(id)) return list;
  }
  return 'other';
}

/** Dropdown value for smart-list filters (`all` = no filter). */
export type SmartListFilter = 'all' | SmartList;

/**
 * Keep to-dos whose exclusive smart-list bucket matches `filter` (`all` keeps everything).
 * Anytime also keeps Today to-dos, as Things' Anytime list does.
 */
export function filterTodosBySmartList<T extends { id: string }>(
  todos: T[],
  membership: ListMembership,
  filter: SmartListFilter,
): T[] {
  if (filter === 'all') return todos;
  const matches = filter === 'anytime' ? ['anytime', 'today'] : [filter];
  return todos.filter((todo) => matches.includes(classifyTodo(todo.id, membership)));
}

// Raw URLs and markdown (url) targets with any `scheme://` (http(s), things:///, obsidian://, …).
const RAW_URL_RE = /\b[a-z][a-z0-9+.-]*:\/\/[^\s<>"'`)\]]+/gi;
const MARKDOWN_URL_RE = /\[[^\]]*]\(\s*([a-z][a-z0-9+.-]*:\/\/[^)\s]+)\s*\)/gi;

/** True for http(s) hrefs (open in browser); false for app URL schemes like things:///. */
export function isWebHref(href: string): boolean {
  return /^https?:/i.test(href);
}

/** Pull unique `scheme://` URLs from title/notes text (order preserved). */
export function extractUrls(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(MARKDOWN_URL_RE)) {
    const raw = stripTrailingPunctuation(match[1]);
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(raw);
  }

  for (const match of text.matchAll(RAW_URL_RE)) {
    const raw = stripTrailingPunctuation(match[0]);
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(raw);
  }

  return found;
}

function stripTrailingPunctuation(url: string): string {
  return url.replace(/[.,;:!?)\]}>]+$/g, '');
}

export type NormalizedUrl = {
  /** Canonical href for open/copy (https, no fragment, no trailing slash except root). */
  href: string;
  /** Grouping key without scheme, www stripped (e.g. boot.dev/lessons/uuid). */
  key: string;
  host: string;
  pathSegments: string[];
};

export function normalizeUrl(raw: string): NormalizedUrl | null {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    // App URL schemes: group under the scheme (e.g. `things:`), keep the original href to open.
    const scheme = parsed.protocol.toLowerCase();
    const segments = [parsed.hostname, ...parsed.pathname.split('/')].map((x) => x.trim()).filter(Boolean);
    const search = parsed.search;
    // Bare `things:///` is the scheme node itself.
    const key = segments.length || search ? `${scheme}/${segments.join('/')}${search}` : scheme;
    return { href: parsed.href, key, host: scheme, pathSegments: segments };
  }

  const host = parsed.hostname.toLowerCase();
  const displayHost = host.replace(/^www\./, '');
  const pathSegments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  const path = pathSegments.length ? `/${pathSegments.join('/')}` : '';
  const search = parsed.search;
  const href = `https://${host}${path}${search}`;
  const key = `${displayHost}${pathSegments.length ? `/${pathSegments.join('/')}` : ''}${search}`;

  return { href, key, host: displayHost, pathSegments };
}

export type LinkTodoRef = { id: string; name: string; notes: string };

export type LinkRow = {
  href: string;
  key: string;
  title: string;
  todoIds: string[];
  todoCount: number;
};

type LeafEntry = {
  href: string;
  key: string;
  host: string;
  pathSegments: string[];
  todoIds: Set<string>;
};

function collectLeaves(todos: LinkTodoRef[]): Map<string, LeafEntry> {
  const byKey = new Map<string, LeafEntry>();
  for (const todo of todos) {
    const urls = [...extractUrls(todo.name), ...extractUrls(todo.notes)];
    for (const raw of urls) {
      const norm = normalizeUrl(raw);
      if (!norm) continue;
      let entry = byKey.get(norm.key);
      if (!entry) {
        entry = {
          href: norm.href,
          key: norm.key,
          host: norm.host,
          pathSegments: norm.pathSegments,
          todoIds: new Set(),
        };
        byKey.set(norm.key, entry);
      }
      entry.todoIds.add(todo.id);
    }
  }
  return byKey;
}

function hrefForKey(key: string, leaves: Map<string, LeafEntry>): string {
  const leaf = leaves.get(key);
  if (leaf) return leaf.href;
  // Scheme group/path node (e.g. `things:` or `things:/show`): opening the scheme launches its app.
  if (/^[a-z][a-z0-9+.-]*:/.test(key)) return key.split('/')[0]!;
  return key.includes('/') ? `https://${key}` : `https://${key}/`;
}

function rowFrom(key: string, href: string, todoIds: Set<string>): LinkRow {
  const ids = [...todoIds];
  return { href, key, title: key, todoIds: ids, todoCount: ids.length };
}

/** Root list: one flat row per domain (www stripped), no sections. */
export function buildDomainRows(todos: LinkTodoRef[]): LinkRow[] {
  const leaves = collectLeaves(todos);
  const byHost = new Map<string, Set<string>>();
  for (const leaf of leaves.values()) {
    let ids = byHost.get(leaf.host);
    if (!ids) {
      ids = new Set();
      byHost.set(leaf.host, ids);
    }
    for (const id of leaf.todoIds) ids.add(id);
  }

  return [...byHost.entries()]
    .map(([host, todoIds]) => rowFrom(host, hrefForKey(host, leaves), todoIds))
    .sort((a, b) => b.todoCount - a.todoCount || a.key.localeCompare(b.key));
}

/**
 * Direct child nodes under `nodeKey`:
 * - domain → next path segment groups (e.g. boot.dev → boot.dev/lessons)
 * - path → deeper segments or leaf URLs
 */
function directChildren(nodeKey: string, leaves: Map<string, LeafEntry>): LinkRow[] {
  const prefix = `${nodeKey}/`;
  const childMap = new Map<string, Set<string>>();

  for (const leaf of leaves.values()) {
    if (!leaf.key.startsWith(prefix)) continue;
    const rest = leaf.key.slice(prefix.length);
    if (!rest) continue;
    const nextSeg = rest.split('/')[0]!;
    const childKey = `${nodeKey}/${nextSeg}`;
    let ids = childMap.get(childKey);
    if (!ids) {
      ids = new Set();
      childMap.set(childKey, ids);
    }
    for (const id of leaf.todoIds) ids.add(id);
  }

  return [...childMap.entries()]
    .map(([key, todoIds]) => {
      const leaf = leaves.get(key);
      const title = leaf ? leaf.href : key;
      const href = leaf?.href ?? hrefForKey(key, leaves);
      const ids = [...todoIds];
      return { href, key, title, todoIds: ids, todoCount: ids.length };
    })
    .sort((a, b) => b.todoCount - a.todoCount || a.title.localeCompare(b.title));
}

function subtreeTodoIds(nodeKey: string, leaves: Map<string, LeafEntry>): string[] {
  const ids = new Set<string>();
  const prefix = `${nodeKey}/`;
  for (const leaf of leaves.values()) {
    if (leaf.key === nodeKey || leaf.key.startsWith(prefix)) {
      for (const id of leaf.todoIds) ids.add(id);
    }
  }
  return [...ids];
}

export type LinkDetailModel = {
  href: string;
  key: string;
  title: string;
  sublinks: LinkRow[];
  /** Todo ids under this node (exact match for leaf; subtree for parent path/domain). */
  todoIds: string[];
};

/** Detail for a domain, path prefix, or leaf URL key. */
export function buildLinkDetail(nodeKey: string, todos: LinkTodoRef[]): LinkDetailModel | null {
  const leaves = collectLeaves(todos);
  const todoIds = subtreeTodoIds(nodeKey, leaves);
  const sublinks = directChildren(nodeKey, leaves);
  const exact = leaves.get(nodeKey);

  // Unknown node with no subtree
  if (!exact && todoIds.length === 0 && sublinks.length === 0) return null;

  return {
    href: exact?.href ?? hrefForKey(nodeKey, leaves),
    key: nodeKey,
    title: exact?.href ?? nodeKey,
    sublinks,
    todoIds,
  };
}

export function groupTodosBySmartList<T extends { id: string }>(
  todos: T[],
  membership: ListMembership,
): Record<SmartList, T[]> {
  const out: Record<SmartList, T[]> = {
    inbox: [],
    today: [],
    anytime: [],
    upcoming: [],
    someday: [],
    other: [],
  };
  for (const todo of todos) {
    out[classifyTodo(todo.id, membership)].push(todo);
  }
  for (const list of SMART_LIST_SECTION_ORDER) {
    out[list].sort((a, b) => ('name' in a && 'name' in b ? String(a.name).localeCompare(String(b.name)) : 0));
  }
  return out;
}
