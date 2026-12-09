import { executeSQL } from '@raycast/utils';

import { NEXT_INSTANCE_PLACEHOLDER, resolveEffectiveDates } from '../things-internals';
import type { Area, Project, Todo } from '../types';

import { findThingsDBPath } from './path';

/** Open repeating master (template): has a recurrence rule and is not an instance. */
export const REPEATING_MASTER_SQL = `
  t.rt1_recurrenceRule IS NOT NULL
  AND t.rt1_repeatingTemplate IS NULL
`;

/**
 * JXA cannot read rt1_* fields. Recurring-deadline templates expose a year-4001
 * due date (same heuristic as Show Deadlines). Incomplete for repeats without that placeholder.
 */
export function isJxaRepeatingTemplateHeuristic(todo: Todo): boolean {
  return Boolean(todo.dueDate?.startsWith('4001'));
}

type MasterIdRow = { id: string };

type MasterRow = {
  id: string;
  name: string;
  type: number;
  deadline: number | null;
  startDate: number | null;
  nextInstanceStartDate: number | null;
  recurrenceRule: unknown;
  status: number;
  notes: string;
  tagList: string | null;
  projectId: string | null;
  projectName: string | null;
  projectStatus: number | null;
  projectDeadline: number | null;
  projectStartDate: number | null;
  projectNextInstanceStartDate: number | null;
  projectRecurrenceRule: unknown;
  projectNotes: string | null;
  projectTagList: string | null;
  projectAreaId: string | null;
  projectAreaName: string | null;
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

/** UUIDs of open repeating templates (todos and projects). JSON-safe string array for caching. */
export async function loadRepeatingMasterIds(): Promise<string[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<MasterIdRow>(
    dbPath,
    `
    SELECT t.uuid as id
    FROM TMTask t
    WHERE
      t.trashed = 0
      AND t.status = 0
      AND t.type IN (0, 1)
      AND ${REPEATING_MASTER_SQL}
  `,
  );
  return rows.map((r) => r.id);
}

/** Open repeating templates as Todo rows for Show Repeating List. */
export async function loadOpenRepeatingMasters(): Promise<Todo[]> {
  const dbPath = findThingsDBPath();
  const rows = await executeSQL<MasterRow>(
    dbPath,
    `
    SELECT
      t.uuid as id,
      t.title as name,
      t.type,
      t.deadline,
      t.startDate,
      NULLIF(t.rt1_nextInstanceStartDate, ${NEXT_INSTANCE_PLACEHOLDER}) as nextInstanceStartDate,
      t.rt1_recurrenceRule as recurrenceRule,
      t.status,
      COALESCE(t.notes, '') as notes,
      ${taskTagsSql('t')} as tagList,
      p.uuid as projectId,
      p.title as projectName,
      p.status as projectStatus,
      NULLIF(p.deadline, 0) as projectDeadline,
      NULLIF(p.startDate, 0) as projectStartDate,
      NULLIF(p.rt1_nextInstanceStartDate, ${NEXT_INSTANCE_PLACEHOLDER}) as projectNextInstanceStartDate,
      p.rt1_recurrenceRule as projectRecurrenceRule,
      COALESCE(p.notes, '') as projectNotes,
      ${taskTagsSql('p')} as projectTagList,
      pa.uuid as projectAreaId,
      pa.title as projectAreaName,
      a.uuid as areaId,
      a.title as areaName,
      (SELECT GROUP_CONCAT(tg.title, ', ') FROM TMAreaTag at2 JOIN TMTag tg ON tg.uuid = at2.tags WHERE at2.areas = COALESCE(a.uuid, pa.uuid)) as areaTagList,
      t.creationDate as creationDateRaw
    FROM TMTask t
    LEFT JOIN TMTask p ON t.project = p.uuid
    LEFT JOIN TMArea pa ON p.area = pa.uuid
    LEFT JOIN TMArea a ON t.area = a.uuid
    WHERE
      t.trashed = 0
      AND t.status = 0
      AND t.type IN (0, 1)
      AND ${REPEATING_MASTER_SQL}
    ORDER BY t.title COLLATE NOCASE ASC
  `,
  );

  return rows.map((row) => {
    const { effectiveDeadline, effectiveStartDate, dueDateIsRecurring } = resolveEffectiveDates(
      row.startDate ?? 0,
      row.deadline ?? 0,
      row.nextInstanceStartDate ?? 0,
      row.recurrenceRule,
    );

    let project: Project | undefined;
    let area: Area | undefined;
    let areaTags: string | null = null;

    if (row.type === 0 && row.projectId) {
      let projectArea: Area | undefined;
      if (row.projectAreaId) {
        projectArea = { id: row.projectAreaId, name: row.projectAreaName ?? '' };
        areaTags = row.areaTagList ?? null;
      }
      const { effectiveDeadline: projDue, effectiveStartDate: projStart } = resolveEffectiveDates(
        row.projectStartDate ?? 0,
        row.projectDeadline ?? 0,
        row.projectNextInstanceStartDate ?? 0,
        row.projectRecurrenceRule,
      );
      project = {
        id: row.projectId,
        name: row.projectName ?? '',
        status: mapStatus(row.projectStatus),
        notes: row.projectNotes ?? '',
        tags: row.projectTagList ?? '',
        dueDate: projDue ?? '',
        activationDate: projStart ?? '',
        area: projectArea,
      };
    } else if (row.areaId) {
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
      isProject: row.type === 1,
      isRecurring: true,
      dueDateIsRecurring,
      areaTags,
      project,
      area,
    };
  });
}
