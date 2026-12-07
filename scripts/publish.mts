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
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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

if (dryRun) {
  console.log('\nDry run: stopped before publishing.');
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('This opens a public draft PR on raycast/extensions. Publish? [y/N] ');
rl.close();
if (answer.trim().toLowerCase() !== 'y') {
  console.log('Cancelled.');
  process.exit(1);
}

run('npm', ['run', 'publish'], buildDir);
console.log(`
Next: commit the new UPSTREAM pin, and close PR #34451 (the standalone extension) with a note linking the new PR.`);
