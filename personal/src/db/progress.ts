import { executeSQL } from '@raycast/utils';

import type { Todo } from '../types';

import { findThingsDBPath } from './path';

export type ProgressCounts = { completed: number; total: number };

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

function inClause(ids: string[]): string {
  return ids.map((id) => `'${sqlEscape(id)}'`).join(', ');
}

/** Batched project + checklist completion counts for list-row progress rings. */
export async function loadProgressForTodos(todos: Todo[]): Promise<Record<string, ProgressCounts>> {
  const result: Record<string, ProgressCounts> = {};
  if (!todos.length) return result;

  const projectIds = todos.filter((t) => t.isProject).map((t) => t.id);
  const todoIds = todos.filter((t) => !t.isProject).map((t) => t.id);
  if (!projectIds.length && !todoIds.length) return result;

  const dbPath = findThingsDBPath();

  const queries: Promise<void>[] = [];

  if (projectIds.length) {
    queries.push(
      executeSQL<{ id: string; completed: number; total: number }>(
        dbPath,
        // To-dos under a heading have project NULL; resolve via the header's project.
        `SELECT COALESCE(t.project, h.project) as id,
          SUM(CASE WHEN t.status = 3 THEN 1 ELSE 0 END) as completed,
          SUM(CASE WHEN t.status IN (0, 3) THEN 1 ELSE 0 END) as total
         FROM TMTask t
         LEFT JOIN TMTask h ON h.uuid = t.heading
         WHERE COALESCE(t.project, h.project) IN (${inClause(projectIds)}) AND t.type = 0 AND t.trashed = 0 AND t.status IN (0, 3)
         GROUP BY COALESCE(t.project, h.project)`,
      ).then((rows) => {
        for (const row of rows) {
          if (row.total > 0) result[row.id] = { completed: row.completed, total: row.total };
        }
      }),
    );
  }

  if (todoIds.length) {
    queries.push(
      executeSQL<{ id: string; completed: number; total: number }>(
        dbPath,
        `SELECT task as id,
          SUM(CASE WHEN status = 3 THEN 1 ELSE 0 END) as completed,
          COUNT(*) as total
         FROM TMChecklistItem
         WHERE task IN (${inClause(todoIds)})
         GROUP BY task`,
      ).then((rows) => {
        for (const row of rows) {
          if (row.total > 0) result[row.id] = { completed: row.completed, total: row.total };
        }
      }),
    );
  }

  await Promise.all(queries);
  return result;
}
