export type KvPrefs = {
  /** Marker before the field name (default `@`). */
  prefix: string;
  /** Separator between field and value (default `=`). */
  equator: string;
};

export type KvTodoRef = {
  id: string;
  notes: string;
  /** Project notes; K/V here is inherited by the to-do for filtering (like tags). */
  projectNotes?: string | null;
};

/** Map UI todos (with nested project) into K/V refs. */
export function kvRefsFromTodos(
  todos: { id: string; notes: string; project?: { notes?: string } | null }[],
): KvTodoRef[] {
  return todos.map((t) => ({
    id: t.id,
    notes: t.notes,
    projectNotes: t.project?.notes ?? null,
  }));
}

export type KvFieldRow = {
  field: string;
  todoIds: string[];
  todoCount: number;
};

export type KvValueRow = {
  field: string;
  value: string;
  todoIds: string[];
  todoCount: number;
};

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const DEFAULT_PREFIX = '@';
const DEFAULT_EQUATOR = '=';
const KEY_BODY = '[A-Za-z][A-Za-z0-9_-]*';

export function normalizeKvPrefs(prefs?: Partial<KvPrefs> | null): KvPrefs {
  const prefix = prefs?.prefix?.length ? prefs.prefix : DEFAULT_PREFIX;
  const equator = prefs?.equator?.length ? prefs.equator : DEFAULT_EQUATOR;
  return { prefix, equator };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function kvLineRegex(prefs?: Partial<KvPrefs> | null): RegExp {
  const { prefix, equator } = normalizeKvPrefs(prefs);
  return new RegExp(`${escapeRegExp(prefix)}(${KEY_BODY})\\s*${escapeRegExp(equator)}\\s*([^\\n]*)`, 'g');
}

/** Parse one notes blob into field → ordered unique values. */
export function parseKvFromNotes(notes: string, prefs?: Partial<KvPrefs> | null): Map<string, string[]> {
  const { prefix } = normalizeKvPrefs(prefs);
  const out = new Map<string, string[]>();
  if (!notes || !notes.includes(prefix)) return out;

  for (const match of notes.matchAll(kvLineRegex(prefs))) {
    const field = match[1];
    const raw = match[2] ?? '';
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) continue;

    let list = out.get(field);
    if (!list) {
      list = [];
      out.set(field, list);
    }
    const seen = new Set(list);
    for (const part of parts) {
      if (seen.has(part)) continue;
      seen.add(part);
      list.push(part);
    }
  }

  return out;
}

/** Own notes plus inherited project notes (project first, then own; deduped). */
export function effectiveKvMap(todo: KvTodoRef, prefs?: Partial<KvPrefs> | null): Map<string, string[]> {
  const merged = new Map<string, string[]>();
  const sources = [todo.projectNotes ?? '', todo.notes];
  for (const text of sources) {
    for (const [field, values] of parseKvFromNotes(text, prefs)) {
      let list = merged.get(field);
      if (!list) {
        list = [];
        merged.set(field, list);
      }
      const seen = new Set(list);
      for (const value of values) {
        if (seen.has(value)) continue;
        seen.add(value);
        list.push(value);
      }
    }
  }
  return merged;
}

/** Remove K/V marker lines from notes; keep other text. */
export function stripKvMarkers(notes: string, prefs?: Partial<KvPrefs> | null): string {
  if (!notes) return '';
  const re = kvLineRegex(prefs);
  const kept = notes
    .split('\n')
    .filter((line) => {
      re.lastIndex = 0;
      return !re.test(line);
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return kept;
}

export function serializeKvMap(map: Map<string, string[]>, prefs?: Partial<KvPrefs> | null): string {
  const { prefix, equator } = normalizeKvPrefs(prefs);
  const lines: string[] = [];
  const fields = [...map.keys()].sort((a, b) => a.localeCompare(b));
  for (const field of fields) {
    const values = map.get(field) ?? [];
    if (!values.length) continue;
    lines.push(`${prefix}${field}${equator}${values.join(',')}`);
  }
  return lines.join('\n');
}

/**
 * Merge field/values into notes: updates that field's marker (or appends), preserves other text.
 * Empty values removes the field. Returns notes unchanged if field is empty.
 */
export function mergeKvIntoNotes(
  notes: string,
  field: string,
  values: string[],
  prefs?: Partial<KvPrefs> | null,
): string {
  const trimmedField = field.trim();
  if (!trimmedField) return notes;

  const cleanedValues = values.map((v) => v.trim()).filter(Boolean);
  const map = parseKvFromNotes(notes, prefs);
  if (cleanedValues.length) {
    const existing = map.get(trimmedField) ?? [];
    const seen = new Set(existing);
    const merged = [...existing];
    for (const v of cleanedValues) {
      if (seen.has(v)) continue;
      seen.add(v);
      merged.push(v);
    }
    map.set(trimmedField, merged);
  } else {
    map.delete(trimmedField);
  }

  const body = stripKvMarkers(notes, prefs);
  const block = serializeKvMap(map, prefs);
  if (!body) return block;
  if (!block) return body;
  return `${body}\n\n${block}`;
}

export function parseCommaValues(text: string): string[] {
  return text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}

type Index = Map<string, Map<string, Set<string>>>; // field → value → todo ids

function buildIndex(todos: KvTodoRef[], prefs?: Partial<KvPrefs> | null): Index {
  const index: Index = new Map();
  for (const todo of todos) {
    const parsed = effectiveKvMap(todo, prefs);
    for (const [field, values] of parsed) {
      let byValue = index.get(field);
      if (!byValue) {
        byValue = new Map();
        index.set(field, byValue);
      }
      for (const value of values) {
        let ids = byValue.get(value);
        if (!ids) {
          ids = new Set();
          byValue.set(value, ids);
        }
        ids.add(todo.id);
      }
    }
  }
  return index;
}

/** All known field names (sorted). */
export function listFields(todos: KvTodoRef[], prefs?: Partial<KvPrefs> | null): string[] {
  return [...buildIndex(todos, prefs).keys()].sort((a, b) => a.localeCompare(b));
}

/** All known values for a field (sorted). */
export function listValuesForField(todos: KvTodoRef[], field: string, prefs?: Partial<KvPrefs> | null): string[] {
  const byValue = buildIndex(todos, prefs).get(field);
  if (!byValue) return [];
  return [...byValue.keys()].sort((a, b) => a.localeCompare(b));
}

/** Fields with distinct open-task counts; count desc, then name. */
export function buildFieldRows(todos: KvTodoRef[], prefs?: Partial<KvPrefs> | null): KvFieldRow[] {
  const index = buildIndex(todos, prefs);
  const rows: KvFieldRow[] = [];
  for (const [field, byValue] of index) {
    const ids = new Set<string>();
    for (const set of byValue.values()) {
      for (const id of set) ids.add(id);
    }
    rows.push({ field, todoIds: [...ids], todoCount: ids.size });
  }
  return rows.sort((a, b) => b.todoCount - a.todoCount || a.field.localeCompare(b.field));
}

/** Values for one field; count desc, then name. */
export function buildValueRows(todos: KvTodoRef[], field: string, prefs?: Partial<KvPrefs> | null): KvValueRow[] {
  const byValue = buildIndex(todos, prefs).get(field);
  if (!byValue) return [];
  return [...byValue.entries()]
    .map(([value, ids]) => ({
      field,
      value,
      todoIds: [...ids],
      todoCount: ids.size,
    }))
    .sort((a, b) => b.todoCount - a.todoCount || a.value.localeCompare(b.value));
}

/** Todo ids that have field=value (including via project notes). */
export function todoIdsFor(
  todos: KvTodoRef[],
  field: string,
  value: string,
  prefs?: Partial<KvPrefs> | null,
): string[] {
  const ids = buildIndex(todos, prefs).get(field)?.get(value);
  return ids ? [...ids] : [];
}
