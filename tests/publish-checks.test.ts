import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { changelogEntryTitles, findRedundantModification } from '../scripts/publish-checks.mts';

let work: string;
const write = (folder: string, files: Record<string, string>) => {
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    const path = join(folder, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
  }
};

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'publish-checks-'));
});
afterEach(() => rmSync(work, { recursive: true, force: true }));

describe('changelogEntryTitles', () => {
  it('reads ## [Title] headings', () => {
    expect(changelogEntryTitles('## [Manage Tags] - {PR_MERGE_DATE}\n\n- x\n\n## [Show Deadlines List] - x\n')).toEqual([
      'Manage Tags',
      'Show Deadlines List',
    ]);
  });
});

describe('findRedundantModification', () => {
  it('flags identical source files and already-upstream package/changelog entries', () => {
    const upstream = join(work, 'upstream');
    const mod = join(work, 'modification');
    write(upstream, {
      'package.json': JSON.stringify({
        commands: [{ name: 'view-tags', title: 'Show Tags' }],
        contributors: ['loris', 'danielhaven'],
      }),
      'CHANGELOG.md': '# Changelog\n\n## [Manage Tags] - 2026-12-07\n\n- tags\n',
      'src/view-tags.tsx': 'tags',
      'src/other.tsx': 'other',
    });
    write(mod, {
      'package.json': JSON.stringify({
        commands: [
          { name: 'view-tags', title: 'Show Tags' },
          { name: 'show-deadlines-list', title: 'Show Deadlines List' },
        ],
        contributors: ['danielhaven'],
      }),
      'CHANGELOG.md': '## [Manage Tags] - {PR_MERGE_DATE}\n\n- tags\n\n## [Show Deadlines List] - {PR_MERGE_DATE}\n\n- d\n',
      'src/view-tags.tsx': 'tags',
      'src/show-deadlines-list.tsx': 'deadlines',
      'src/components/TodoList.tsx': 'fork',
    });

    const problems = findRedundantModification(mod, upstream);
    expect(problems.some((p) => p.startsWith('src/view-tags.tsx'))).toBe(true);
    expect(problems.some((p) => p.includes('command "view-tags"'))).toBe(true);
    expect(problems.some((p) => p.includes('contributor "danielhaven"'))).toBe(true);
    expect(problems.some((p) => p.includes('CHANGELOG.md entry "Manage Tags"'))).toBe(true);
    expect(problems.some((p) => p.includes('show-deadlines-list') || p.includes('Show Deadlines'))).toBe(false);
    expect(problems.some((p) => p.includes('TodoList'))).toBe(false);
  });

  it('ignores modification files that differ from upstream', () => {
    const upstream = join(work, 'upstream');
    const mod = join(work, 'modification');
    write(upstream, { 'src/components/TodoList.tsx': 'upstream' });
    write(mod, { 'src/components/TodoList.tsx': 'fork' });
    expect(findRedundantModification(mod, upstream)).toEqual([]);
  });
});
