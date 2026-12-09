import { executeSQL } from '@raycast/utils';

import { NEXT_INSTANCE_PLACEHOLDER, resolveEffectiveDates } from '../things-internals';
import type { Area, Todo } from '../types';

import { findThingsDBPath } from './path';

type ProjectRow = {
  id: string;
  name: string;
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

function mapStatus(n: number | null): Todo['status'] {
  return n === 2 ? 'canceled' : n === 3 ? 'completed' : 'open';
}

const taskTagsSql = (alias: string) =>
  `(SELECT GROUP_CONCAT(tg.title, ', ') FROM TMTaskTag tt JOIN TMTag tg ON tg.uuid = tt.tags WHERE tt.tasks = ${alias}.uuid)`;

/** Open projects as Todo rows (`isProject: true`) for TodoList + progress rings. */
export async function loadOpenProjects(): Promise<Todo[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<ProjectRow>(
    dbPath,
    `
    SELECT
      p.uuid as id,
      p.title as name,
      p.deadline,
      p.startDate,
      NULLIF(p.rt1_nextInstanceStartDate, ${NEXT_INSTANCE_PLACEHOLDER}) as nextInstanceStartDate,
      p.rt1_recurrenceRule as recurrenceRule,
      (p.rt1_recurrenceRule IS NOT NULL OR p.rt1_repeatingTemplate IS NOT NULL) as isRecurring,
      p.status,
      COALESCE(p.notes, '') as notes,
      ${taskTagsSql('p')} as tagList,
      a.uuid as areaId,
      a.title as areaName,
      (SELECT GROUP_CONCAT(tg.title, ', ') FROM TMAreaTag at2 JOIN TMTag tg ON tg.uuid = at2.tags WHERE at2.areas = a.uuid) as areaTagList,
      p.creationDate as creationDateRaw
    FROM TMTask p
    LEFT JOIN TMArea a ON a.uuid = p.area
    WHERE p.type = 1 AND p.trashed = 0 AND p.status = 0
    ORDER BY
      CASE WHEN p.deadline IS NULL OR p.deadline = 0 THEN 1 ELSE 0 END,
      p.deadline ASC,
      p.title COLLATE NOCASE ASC
  `,
  );

  return rows.map((row) => {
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
      isProject: true,
      isRecurring: Boolean(row.isRecurring),
      dueDateIsRecurring,
      areaTags,
      area,
    };
  });
}
