import { executeSQL } from '@raycast/utils';

import type { ChecklistItem } from '../types';

import { findThingsDBPath } from './path';

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

/** Checklist lines for a to-do, in Things order. */
export async function loadChecklistItems(todoId: string): Promise<ChecklistItem[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<{ id: string; title: string; status: number }>(
    dbPath,
    `SELECT uuid as id, title, status FROM TMChecklistItem
     WHERE task = '${sqlEscape(todoId)}'
     ORDER BY "index" ASC`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, completed: r.status === 3 }));
}
