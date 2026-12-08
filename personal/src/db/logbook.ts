import { executeSQL } from '@raycast/utils';

import { NEXT_INSTANCE_PLACEHOLDER, resolveEffectiveDates } from '../things-internals';
import type { Area, Project, Todo } from '../types';

import { findThingsDBPath } from './path';

/** Large enough that the Raycast window can scroll and trigger `onLoadMore`. */
export const LOGBOOK_PAGE_SIZE = 25;

type LogbookRow = {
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
  stopDate: number;
};

function mapStatus(n: number | null): Todo['status'] {
  return n === 2 ? 'canceled' : n === 3 ? 'completed' : 'open';
}

const taskTagsSql = (alias: string) =>
  `(SELECT GROUP_CONCAT(tg.title, ', ') FROM TMTaskTag tt JOIN TMTag tg ON tg.uuid = tt.tags WHERE tt.tasks = ${alias}.uuid)`;

function mapRow(row: LogbookRow): Todo {
  const { effectiveDeadline, effectiveStartDate, dueDateIsRecurring } = resolveEffectiveDates(
    row.startDate ?? 0,
    row.deadline ?? 0,
    row.nextInstanceStartDate ?? 0,
    row.recurrenceRule,
  );

  let project: Project | undefined;
  let area: Area | undefined;
  let areaTags: string | null = null;

  if (row.projectId) {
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

  // Logged-at lives in stopDate; store in creationDate so TodoList can group by day.
  return {
    id: row.id,
    name: row.name,
    status: mapStatus(row.status),
    notes: row.notes,
    tags: row.tagList ?? '',
    dueDate: effectiveDeadline ?? '',
    activationDate: effectiveStartDate ?? '',
    creationDate: new Date(row.stopDate * 1000).toISOString(),
    isProject: false,
    isRecurring: Boolean(row.isRecurring),
    dueDateIsRecurring,
    areaTags,
    project,
    area,
  };
}

/**
 * One page of Logbook to-dos (completed/canceled), newest logged-at first.
 * `page` is 0-indexed (Raycast `usePromise` pagination).
 */
export async function loadLogbookPage(page: number): Promise<{ data: Todo[]; hasMore: boolean }> {
  const dbPath = findThingsDBPath();
  const offset = page * LOGBOOK_PAGE_SIZE;

  const rows = await executeSQL<LogbookRow>(
    dbPath,
    `
    SELECT
      t.uuid as id,
      t.title as name,
      t.deadline,
      t.startDate,
      NULLIF(t.rt1_nextInstanceStartDate, ${NEXT_INSTANCE_PLACEHOLDER}) as nextInstanceStartDate,
      t.rt1_recurrenceRule as recurrenceRule,
      (t.rt1_recurrenceRule IS NOT NULL OR t.rt1_repeatingTemplate IS NOT NULL) as isRecurring,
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
      t.stopDate as stopDate
    FROM TMTask t
    LEFT JOIN TMTask p ON t.project = p.uuid
    LEFT JOIN TMArea pa ON p.area = pa.uuid
    LEFT JOIN TMArea a ON t.area = a.uuid
    WHERE
      t.type = 0
      AND t.trashed = 0
      AND t.status IN (2, 3)
      AND t.stopDate IS NOT NULL
      AND COALESCE(p.trashed, 0) = 0
    ORDER BY t.stopDate DESC, t.uuid DESC
    LIMIT ${LOGBOOK_PAGE_SIZE} OFFSET ${offset}
  `,
  );

  return {
    data: rows.map(mapRow),
    hasMore: rows.length === LOGBOOK_PAGE_SIZE,
  };
}
