import { executeSQL } from '@raycast/utils';

import { getListTodosFromDB } from '../api-sql';
import type { Todo } from '../types';

import { findThingsDBPath } from './path';
import { decodeReminderMinutes } from './reminder';

export type TodayRowMeta = {
  /** Things startBucket: 1 = This Evening; 0/null = Now. */
  startBucket: number | null;
  /** Minutes from midnight when a reminder is set; otherwise null. */
  reminderMinutes: number | null;
};

export type TodayWithMeta = {
  todos: Todo[];
  meta: Map<string, TodayRowMeta>;
};

async function assertColumns(dbPath: string, names: string[]): Promise<void> {
  const cols = await executeSQL<{ name: string }>(dbPath, `PRAGMA table_info(TMTask)`);
  const have = new Set(cols.map((c) => c.name));
  const missing = names.filter((n) => !have.has(n));
  if (missing.length) {
    throw new Error(
      `Things database is missing column(s) ${missing.join(', ')} — enable database access on a Things version that has them, or the schema changed.`,
    );
  }
}

/** Today list from SQL plus startBucket / reminderTime for each row. */
export async function loadTodayWithMeta(): Promise<TodayWithMeta> {
  const dbPath = findThingsDBPath();
  await assertColumns(dbPath, ['startBucket', 'reminderTime']);

  const [todos, rows] = await Promise.all([
    getListTodosFromDB('today'),
    executeSQL<{ id: string; startBucket: number | null; reminderTime: number | null }>(
      dbPath,
      `SELECT uuid as id, startBucket, reminderTime FROM TMTask WHERE trashed = 0 AND status = 0`,
    ),
  ]);

  const meta = new Map<string, TodayRowMeta>();
  for (const row of rows) {
    meta.set(row.id, {
      startBucket: row.startBucket,
      reminderMinutes: decodeReminderMinutes(row.reminderTime),
    });
  }

  return { todos, meta };
}

export function isEvening(meta: TodayRowMeta | undefined): boolean {
  return meta?.startBucket === 1;
}

export function hasReminder(meta: TodayRowMeta | undefined): boolean {
  return meta?.reminderMinutes != null;
}
