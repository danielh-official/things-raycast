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
// repo's commits and compares them with the fork's copy of the extension to find edits made
// by others. build/ sits inside this repo, so that would act on this repo (and fail, since
// build/ is gitignored). So the extension is published from a throwaway repo in the temp
// folder (see publish-repo.mts).
//
// LATEST holds the commit of this repo whose modification/ was last published. The next PR's
// commit message lists the commits that touched modification/ since then. The script writes it
// after a successful publish; commit it, like UPSTREAM.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { createPublishRepo } from './publish-repo.mts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = join(root, 'build');
const latestFile = join(root, 'LATEST');
const dryRun = process.argv.includes('--dry-run');

if (!dryRun && !process.stdin.isTTY) {
  console.error('Publishing opens a public PR and asks for confirmation, so it needs an interactive terminal.');
  process.exit(1);
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

// LATEST must say which commit was published, so modification/ has to match HEAD.
if (git('status', '--porcelain', '--', 'modification')) {
  const problem = 'modification/ has uncommitted changes, so LATEST would not describe what is published.';
  if (!dryRun) {
    console.error(`${problem} Commit them first.`);
    process.exit(1);
  }
  console.warn(`Warning: ${problem}`);
}
const head = git('rev-parse', 'HEAD');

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

// The CLI uses the commits made since the last publish as the PR's commit message. Use this repo's
// commits that touched modification/ since LATEST (oldest first). Without LATEST (first publish),
// or without such commits, fall back to a single message.
function commitMessages(): string[] {
  if (existsSync(latestFile)) {
    const latest = readFileSync(latestFile, 'utf8').trim();
    try {
      const subjects = git('log', '--reverse', '--format=%s', `${latest}..HEAD`, '--', 'modification')
        .split('\n')
        .filter(Boolean);
      if (subjects.length) return subjects;
    } catch {
      console.warn(`Warning: LATEST (${latest}) is not in this repo's history; using a generic commit message.`);
    }
    return ['Update to latest upstream'];
  }
  const changelog = readFileSync(join(root, 'modification', 'CHANGELOG.md'), 'utf8');
  return [changelog.match(/^## \[(.+?)\]/m)?.[1] ?? 'Update things extension'];
}
const messages = commitMessages();
console.log(`Commit message: ${messages.length > 1 ? `${messages.length} commits since last publish` : messages[0]}`);

const publishDir = mkdtempSync(join(tmpdir(), 'things-publish-'));
// process.exit skips `finally`, so clean up on exit. A dry run keeps the folder for inspection.
if (!dryRun) process.on('exit', () => rmSync(publishDir, { recursive: true, force: true }));
createPublishRepo({
  dir: publishDir,
  upstreamDir: join(root, '.cache', upstream),
  buildDir,
  upstreamSha: upstream,
  messages,
});

// Same checks `ray publish` starts with, but from the folder it will publish from.
run('npx', ['ray', 'lint'], publishDir);

if (dryRun) {
  console.log(`\nDry run: stopped before publishing (staged repo: ${publishDir}).`);
  process.exit(0);
}

// `ray publish` pushes to the branch `ext/things` of your fork and updates the open PR from it, if there
// is one. Ask GitHub the way the CLI does, to word the prompt correctly: the owner of the fork comes from the
// CLI's fork clone (which only exists after a first publish, when there is no PR yet anyway), and the PR list
// of the public repo needs no login. If that fails, assume a new PR.
async function openPullRequest(): Promise<number | undefined> {
  try {
    const forkDir = join(homedir(), '.config', 'raycast', 'public-extensions-fork');
    const origin = execFileSync('git', ['-C', forkDir, 'remote', 'get-url', 'origin'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const owner = origin.match(/github\.com[:/]([^/]+)\//)?.[1];
    if (!owner) return undefined;
    const url = `https://api.github.com/repos/raycast/extensions/pulls?state=open&head=${owner}:${encodeURIComponent('ext/things')}`;
    const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return undefined;
    const pulls = (await response.json()) as { number: number; head: { ref: string; user: { login: string } } }[];
    return pulls.find((pr) => pr.head.ref === 'ext/things' && pr.head.user.login === owner)?.number;
  } catch {
    return undefined;
  }
}
const existingPr = await openPullRequest();

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(
  existingPr
    ? `This updates the existing PR on raycast/extensions (#${existingPr}). Continue? [y/N] `
    : 'This opens a public draft PR on raycast/extensions. Publish? [y/N] ',
);
rl.close();
if (answer.trim().toLowerCase() !== 'y') {
  console.log('Cancelled.');
  process.exit(1);
}

run('npm', ['run', 'publish'], publishDir);
writeFileSync(latestFile, `${head}\n`);
console.log(`
Next: commit LATEST and the new UPSTREAM pin.${
  existingPr ? '' : ' Close PR #34451 (the standalone extension) with a note linking the new PR.'
}`);
