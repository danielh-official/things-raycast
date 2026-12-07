#!/usr/bin/env node
// Publishes build/ (latest upstream Things + modification/) as a pull request to
// raycast/extensions, which updates the existing Things extension.
//
//   npm run publish                 build, check, ask for confirmation, then open the PR
//   npm run publish -- --dry-run    everything except the confirmation and the PR
//
// `ray publish` replaces the whole extensions/things folder in your fork, so build/ must be
// based on the latest upstream or the PR would revert other people's merged changes. Hence
// the rebuild with --latest first. The final step needs an interactive terminal, so it
// can't be run by a script or an agent by accident.
//
// `ray publish` also runs git commands in the folder it is started from: it checks out that
// repo's first commit and compares it with the fork's copy of the extension to find edits
// made by others. build/ sits inside this repo, so that would act on this repo (and fail,
// since build/ is gitignored). So the extension is published from a throwaway repo in the
// temp folder: commit 1 is plain upstream, commit 2 adds modification/.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = join(root, 'build');
const dryRun = process.argv.includes('--dry-run');

if (!dryRun && !process.stdin.isTTY) {
  console.error('Publishing opens a public PR and asks for confirmation, so it needs an interactive terminal.');
  process.exit(1);
}

function run(command: string, args: string[], cwd = root) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const { status } = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (status !== 0) {
    console.error(
      `\n"${command} ${args.join(' ')}" failed${status ? ` (exit ${status})` : ''}; nothing was published.`,
    );
    process.exit(status ?? 1);
  }
}

// A standalone repo whose first commit is upstream's extension and whose HEAD is build/.
function createPublishRepo(upstream: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'things-publish-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=things-raycast', '-c', 'user.email=things-raycast@localhost', ...args], {
      cwd: dir,
      stdio: 'ignore',
    });

  cpSync(join(root, '.cache', upstream), dir, { recursive: true });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', `upstream raycast/extensions@${upstream}`);

  for (const name of readdirSync(dir)) if (name !== '.git') rmSync(join(dir, name), { recursive: true, force: true });
  cpSync(buildDir, dir, {
    recursive: true,
    filter: (source) => !['node_modules', 'raycast-env.d.ts'].includes(basename(source)),
  });
  git('add', '-A');
  git('commit', '-q', '-m', 'modification');

  // Dependencies are only needed for the lint run inside `ray publish`; node_modules is gitignored.
  symlinkSync(join(buildDir, 'node_modules'), join(dir, 'node_modules'));
  return dir;
}

// Move the pin to upstream main and assemble the modified extension (not vanilla).
run('node', ['scripts/build.mts', '--latest', '--no-compile']);
run('npm', ['install'], buildDir);
run('npm', ['run', 'lint']);
run('npx', ['vitest', 'run']);

const pkg = JSON.parse(readFileSync(join(buildDir, 'package.json'), 'utf8'));
const upstream = readFileSync(join(root, 'UPSTREAM'), 'utf8').trim();
const commands: string[] = pkg.commands.map((c: { name: string }) => c.name);
console.log(`
Ready to publish "${pkg.title}" (${commands.length} commands, contributors: ${pkg.contributors.join(', ')})
based on raycast/extensions@${upstream.slice(0, 12)}.`);

const publishDir = createPublishRepo(upstream);
// process.exit skips `finally`, so clean up on exit. A dry run keeps the folder for inspection.
if (!dryRun) process.on('exit', () => rmSync(publishDir, { recursive: true, force: true }));

// Same checks `ray publish` starts with, but from the folder it will publish from.
run('npx', ['ray', 'lint'], publishDir);

if (dryRun) {
  console.log(`\nDry run: stopped before publishing (staged repo: ${publishDir}).`);
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('This opens a public draft PR on raycast/extensions. Publish? [y/N] ');
rl.close();
if (answer.trim().toLowerCase() !== 'y') {
  console.log('Cancelled.');
  process.exit(1);
}

run('npm', ['run', 'publish'], publishDir);
console.log(`
Next: commit the new UPSTREAM pin, and close PR #34451 (the standalone extension) with a note linking the new PR.`);
