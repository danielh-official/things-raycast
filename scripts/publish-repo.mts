// The throwaway git repo `ray publish` is started from (see publish.mts for why it can't be
// this repo).
//
// The CLI tags the commit it published (__raycast_latest_publish_ext/things__) and, on the next
// publish, checks out that tagged commit and compares it with the fork's copy of the extension
// to detect edits by others. It also builds the PR's commit message from the commits made since
// the tag. So the repo is built like this:
//   1. plain upstream at the pinned commit, tagged: the fork has exactly this at that point
//   2. one commit per message (oldest first); only the last one carries build/ (upstream +
//      modification/), the rest are empty and exist so the CLI lists each message
// With one message the CLI uses it as the commit message, with more it adds them as a bullet list.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { basename, join } from 'node:path';

export const PUBLISH_TAG = '__raycast_latest_publish_ext/things__';

export function createPublishRepo(options: {
  dir: string;
  upstreamDir: string;
  buildDir: string;
  upstreamSha: string;
  messages: string[];
}) {
  const { dir, upstreamDir, buildDir, upstreamSha, messages } = options;
  if (!messages.length) throw new Error('createPublishRepo needs at least one commit message');
  mkdirSync(dir, { recursive: true });
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=things-raycast', '-c', 'user.email=things-raycast@localhost', ...args], {
      cwd: dir,
      stdio: 'ignore',
    });
  git('init', '-q');

  // Replace the working tree with the contents of `from`. node_modules is a gitignored symlink.
  const replaceTree = (from: string) => {
    for (const name of readdirSync(dir)) {
      if (name !== '.git' && name !== 'node_modules') rmSync(join(dir, name), { recursive: true, force: true });
    }
    cpSync(from, dir, {
      recursive: true,
      filter: (source) => !['node_modules', 'raycast-env.d.ts'].includes(basename(source)),
    });
  };

  replaceTree(upstreamDir);
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', `upstream raycast/extensions@${upstreamSha}`);
  git('tag', '-f', '-a', PUBLISH_TAG, '-m', 'Used by the Ray CLI to track the latest commit that was published');

  for (const message of messages.slice(0, -1)) git('commit', '-q', '--allow-empty', '-m', message);
  replaceTree(buildDir);
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', messages[messages.length - 1]);

  // Dependencies are only needed for the lint run inside `ray publish`.
  symlinkSync(join(buildDir, 'node_modules'), join(dir, 'node_modules'));
}
