import { existsSync, readdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

import { executeSQL } from '@raycast/utils';

import { getListTodosFromDB } from '../api-sql';
import type { Todo } from '../types';

/** Same container layout as api-sql `findThingsDBPath` (not exported from upstream). */
function findThingsDBPath(): string {
  const container = join(homedir(), 'Library', 'Group Containers', 'JLMPQHK86H.com.culturedcode.ThingsMac');
  const notFoundError = new Error(
    'Things database not found. Make sure Things is installed and Raycast has Full Disk Access in System Settings → Privacy & Security → Full Disk Access.',
  );
  if (!existsSync(container)) throw notFoundError;

  const candidates: string[] = [];
  const dataDir = readdirSync(container).find((e) => e.startsWith('ThingsData-'));
  if (dataDir) {
    candidates.push(join(container, dataDir, 'Things Database.thingsdatabase', 'main.sqlite'));
  }
  candidates.push(join(container, 'Things Database.thingsSQLite'));

  const found = candidates.find(existsSync);
  if (!found) throw notFoundError;
  return found;
}

async function assertStartBucketColumn(dbPath: string): Promise<void> {
  const cols = await executeSQL<{ name: string }>(dbPath, `PRAGMA table_info(TMTask)`);
  if (!cols.some((c) => c.name === 'startBucket')) {
    throw new Error(
      'Things database has no startBucket column — Evening vs Now needs a Things version that stores it, or the schema changed.',
    );
  }
}

/**
 * Today list filtered by Things’ evening bucket.
 * `evening === true` → startBucket = 1; otherwise treat as Now (0 or null).
 */
export async function loadTodayByEvening(evening: boolean): Promise<Todo[]> {
  const dbPath = findThingsDBPath();
  await assertStartBucketColumn(dbPath);

  const [todos, buckets] = await Promise.all([
    getListTodosFromDB('today'),
    executeSQL<{ id: string; startBucket: number | null }>(
      dbPath,
      `SELECT uuid as id, startBucket FROM TMTask WHERE trashed = 0 AND status = 0`,
    ),
  ]);

  const byId = new Map(buckets.map((r) => [r.id, r.startBucket]));
  return todos.filter((todo) => {
    const bucket = byId.get(todo.id);
    return evening ? bucket === 1 : bucket !== 1;
  });
}
