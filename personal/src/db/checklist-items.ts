import { executeSQL } from '@raycast/utils';

import { findThingsDBPath } from './path';

export type ChecklistItemRow = {
  id: string;
  title: string;
  status: 'open' | 'completed' | 'canceled';
};

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

function mapStatus(n: number): ChecklistItemRow['status'] {
  return n === 2 ? 'canceled' : n === 3 ? 'completed' : 'open';
}

/** Checklist lines for a to-do, in Things order. */
export async function loadChecklistItems(todoId: string): Promise<ChecklistItemRow[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<{ id: string; title: string; status: number }>(
    dbPath,
    `SELECT uuid as id, title, status FROM TMChecklistItem
     WHERE task = '${sqlEscape(todoId)}'
     ORDER BY "index" ASC`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, status: mapStatus(r.status) }));
}
