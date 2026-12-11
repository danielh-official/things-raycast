import { executeSQL } from '@raycast/utils';

import { NEXT_INSTANCE_PLACEHOLDER, resolveEffectiveDates } from '../things-internals';
import type { Area, Todo } from '../types';

import { findThingsDBPath } from './path';
import { REPEATING_MASTER_SQL } from './repeating';

type ProjectContentRow = {
  id: string;
  name: string;
  type: number;
  headingId: string | null;
  deadline: number | null;
  startDate: number | null;
  nextInstanceStartDate: number | null;
  recurrenceRule: unknown;
  isRecurring: number;
  status: number;
  notes: string;
  tagList: string | null;
  areaId: string | null;
  areaName: string | null;
  areaTagList: string | null;
  creationDateRaw: number | null;
};

export type ProjectItemSection = {
  key: string;
  title?: string;
  todos: Todo[];
};

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

function mapStatus(n: number | null): Todo['status'] {
  return n === 2 ? 'canceled' : n === 3 ? 'completed' : 'open';
}

const taskTagsSql = (alias: string) =>
  `(SELECT GROUP_CONCAT(tg.title, ', ') FROM TMTaskTag tt JOIN TMTag tg ON tg.uuid = tt.tags WHERE tt.tasks = ${alias}.uuid)`;

function mapTodo(row: ProjectContentRow, project: { id: string; name: string }): Todo {
  const { effectiveDeadline, effectiveStartDate, dueDateIsRecurring } = resolveEffectiveDates(
    row.startDate ?? 0,
    row.deadline ?? 0,
    row.nextInstanceStartDate ?? 0,
    row.recurrenceRule,
  );

  let area: Area | undefined;
  let areaTags: string | null = null;
  if (row.areaId) {
    area = { id: row.areaId, name: row.areaName ?? '' };
    areaTags = row.areaTagList ?? null;
  }

  const creationDate = row.creationDateRaw ? new Date(row.creationDateRaw * 1000).toISOString() : '';

  return {
    id: row.id,
    name: row.name,
    status: mapStatus(row.status),
    notes: row.notes,
    tags: row.tagList ?? '',
    dueDate: effectiveDeadline ?? '',
    activationDate: effectiveStartDate ?? '',
    creationDate,
    isProject: false,
    isRecurring: Boolean(row.isRecurring),
    dueDateIsRecurring,
    areaTags,
    project: {
      id: project.id,
      name: project.name,
      status: 'open',
      notes: '',
      tags: '',
      dueDate: '',
      activationDate: '',
      area,
    },
    area: undefined,
  };
}

/**
 * Open to-dos in a project, sectioned by Things headers (`TMTask.type = 2`).
 * Ungrouped to-dos first, then one section per header, each in `"index"` order.
 */
export async function loadProjectItemSections(
  projectId: string,
  projectName: string,
): Promise<ProjectItemSection[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<ProjectContentRow>(
    dbPath,
    `
    SELECT
      t.uuid as id,
      t.title as name,
      t.type,
      t.heading as headingId,
      t.deadline,
      t.startDate,
      NULLIF(t.rt1_nextInstanceStartDate, ${NEXT_INSTANCE_PLACEHOLDER}) as nextInstanceStartDate,
      t.rt1_recurrenceRule as recurrenceRule,
      (t.rt1_recurrenceRule IS NOT NULL OR t.rt1_repeatingTemplate IS NOT NULL) as isRecurring,
      t.status,
      COALESCE(t.notes, '') as notes,
      ${taskTagsSql('t')} as tagList,
      a.uuid as areaId,
      a.title as areaName,
      (SELECT GROUP_CONCAT(tg.title, ', ') FROM TMAreaTag at2 JOIN TMTag tg ON tg.uuid = at2.tags WHERE at2.areas = a.uuid) as areaTagList,
      t.creationDate as creationDateRaw
    FROM TMTask t
    LEFT JOIN TMArea a ON a.uuid = t.area
    WHERE
      -- To-dos under a heading have project NULL and heading = header uuid.
      (
        t.project = '${sqlEscape(projectId)}'
        OR t.heading IN (SELECT h.uuid FROM TMTask h WHERE h.project = '${sqlEscape(projectId)}' AND h.type = 2 AND h.trashed = 0)
      )
      AND t.trashed = 0
      AND (
        t.type = 2
        OR (
          t.type = 0
          AND t.status IN (0, 2)
          -- Hide repeating templates (incl. paused); keep open instances.
          AND NOT (${REPEATING_MASTER_SQL})
        )
      )
    ORDER BY t."index" ASC
  `,
  );

  const project = { id: projectId, name: projectName };
  // Ungrouped to-dos first (as in Things), then each header with its to-dos; rows are already in "index" order.
  const ungrouped: ProjectItemSection = { key: 'ungrouped', title: undefined, todos: [] };
  const headers = new Map<string, ProjectItemSection>();
  for (const row of rows) {
    if (row.type === 2) headers.set(row.id, { key: row.id, title: row.name, todos: [] });
  }
  for (const row of rows) {
    if (row.type === 2) continue;
    (headers.get(row.headingId ?? '') ?? ungrouped).todos.push(mapTodo(row, project));
  }

  return [ungrouped, ...headers.values()].filter((s) => s.todos.length > 0);
}
