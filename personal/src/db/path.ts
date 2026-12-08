import { existsSync, readdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

/** Same container layout as api-sql `findThingsDBPath` (not exported from upstream). */
export function findThingsDBPath(): string {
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
