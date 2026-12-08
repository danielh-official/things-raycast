// Pre-publish checks so the next PR only carries work that is not already upstream.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SPECIAL_TOP = new Set(['.gitkeep', 'package.json', 'CHANGELOG.md', 'patches', 'README.md']);

function* walkFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walkFiles(full);
    else yield full;
  }
}

/** `## [Title] - …` headings in a changelog body. */
export function changelogEntryTitles(text: string): string[] {
  const titles: string[] = [];
  for (const match of text.matchAll(/^## \[([^\]]+)\]/gm)) titles.push(match[1]);
  return titles;
}

/**
 * Paths / package keys in modification/ that are already present on the pinned
 * upstream (and should be removed from modification/ before the next publish).
 */
export function findRedundantModification(modDir: string, upstreamDir: string): string[] {
  const problems: string[] = [];

  for (const full of walkFiles(modDir)) {
    const rel = relative(modDir, full);
    const top = rel.split(/[/\\]/)[0];
    if (SPECIAL_TOP.has(top)) continue;

    const upstreamFile = join(upstreamDir, rel);
    if (!existsSync(upstreamFile)) continue;
    if (readFileSync(full).equals(readFileSync(upstreamFile))) {
      problems.push(`${rel} (identical to upstream — remove from modification/)`);
    }
  }

  const modPkgPath = join(modDir, 'package.json');
  const upPkgPath = join(upstreamDir, 'package.json');
  if (existsSync(modPkgPath) && existsSync(upPkgPath)) {
    const modPkg = JSON.parse(readFileSync(modPkgPath, 'utf8')) as {
      commands?: { name?: string }[];
      contributors?: string[];
    };
    const upPkg = JSON.parse(readFileSync(upPkgPath, 'utf8')) as {
      commands?: { name?: string }[];
      contributors?: string[];
    };
    const upCommandNames = new Set((upPkg.commands ?? []).map((c) => c.name).filter(Boolean));
    for (const command of modPkg.commands ?? []) {
      if (command.name && upCommandNames.has(command.name)) {
        problems.push(`package.json command "${command.name}" (already on upstream — remove from modification/)`);
      }
    }
    const upContributors = new Set(upPkg.contributors ?? []);
    for (const contributor of modPkg.contributors ?? []) {
      if (upContributors.has(contributor)) {
        problems.push(`package.json contributor "${contributor}" (already on upstream — remove from modification/)`);
      }
    }
  }

  const modLogPath = join(modDir, 'CHANGELOG.md');
  const upLogPath = join(upstreamDir, 'CHANGELOG.md');
  if (existsSync(modLogPath) && existsSync(upLogPath)) {
    const upstreamTitles = new Set(changelogEntryTitles(readFileSync(upLogPath, 'utf8')));
    for (const title of changelogEntryTitles(readFileSync(modLogPath, 'utf8'))) {
      if (upstreamTitles.has(title)) {
        problems.push(`CHANGELOG.md entry "${title}" (already on upstream — remove from modification/)`);
      }
    }
  }

  return problems;
}
