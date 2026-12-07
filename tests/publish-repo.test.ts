import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPublishRepo, PUBLISH_TAG } from '../scripts/publish-repo.mts';

let work: string;
const dir = () => join(work, 'repo');
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir(), encoding: 'utf8' }).trim();
const write = (folder: string, files: Record<string, string>) => {
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
};

function publish(messages: string[], upstreamFiles: Record<string, string> = { 'a.txt': 'one' }) {
  const upstreamDir = join(work, 'upstream');
  const buildDir = join(work, 'build');
  write(upstreamDir, upstreamFiles);
  write(buildDir, { ...upstreamFiles, 'view-tags.tsx': 'tags', 'raycast-env.d.ts': 'generated' });
  mkdirSync(join(buildDir, 'node_modules'), { recursive: true });
  createPublishRepo({ dir: dir(), upstreamDir, buildDir, upstreamSha: 'aaa', messages });
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'publish-repo-test-'));
});
afterEach(() => rmSync(work, { recursive: true, force: true }));

describe('createPublishRepo', () => {
  it('tags plain upstream, with the modified build on top', () => {
    publish(['Manage Tags']);
    expect(git('log', '--pretty=format:%s')).toBe('Manage Tags\nupstream raycast/extensions@aaa');
    expect(git('rev-list', '-n1', PUBLISH_TAG)).toBe(git('rev-parse', 'HEAD~1'));
    expect(git('ls-tree', '-r', '--name-only', PUBLISH_TAG)).toBe('a.txt');
    expect(git('ls-tree', '-r', '--name-only', 'HEAD').split('\n')).toEqual(['a.txt', 'view-tags.tsx']);
  });

  it('adds one commit per message, only the last one carrying the build', () => {
    publish(['first', 'second', 'third']);
    // What the CLI reads to build the PR's commit message: the commits since the tag, newest first.
    expect(git('log', '--pretty=format:%s', `HEAD...${PUBLISH_TAG}`)).toBe('third\nsecond\nfirst');
    expect(git('ls-tree', '-r', '--name-only', 'HEAD~2')).toBe('a.txt');
    expect(git('ls-tree', '-r', '--name-only', 'HEAD').split('\n')).toEqual(['a.txt', 'view-tags.tsx']);
    expect(readFileSync(join(dir(), 'view-tags.tsx'), 'utf8')).toBe('tags');
  });

  it('leaves a clean working tree, ignoring the node_modules link', () => {
    publish(['Manage Tags'], { 'a.txt': 'one', '.gitignore': '/node_modules\n' });
    expect(git('status', '--porcelain')).toBe('');
  });

  it('needs at least one message', () => {
    expect(() => publish([])).toThrow();
  });
});
