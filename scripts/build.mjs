#!/usr/bin/env node
// Builds build/ = upstream raycast/extensions `extensions/things` (at the commit in
// UPSTREAM) + everything in modification/.
//
//   node scripts/build.mjs            build from the commit pinned in UPSTREAM
//   node scripts/build.mjs --latest   resolve upstream main, update UPSTREAM, then build
//   node scripts/build.mjs <ref>      same as --latest but for a branch, tag or SHA
//   node scripts/build.mjs --vanilla  skip modification/: build plain upstream (combines with the above)
//
// Overlay rules for modification/:
//   package.json   merged into upstream's: objects merge recursively, arrays append
//                  (skipping duplicates), scalars override.
//   CHANGELOG.md   its entries (everything after any "# Title" line) are inserted
//                  right below upstream's title.
//   patches/*.patch  applied with `git apply`, in filename order. Avoid if possible;
//                  additive changes never conflict with upstream.
//   anything else  copied over build/, replacing upstream files of the same path.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const UPSTREAM_URL = 'https://github.com/raycast/extensions';
const UPSTREAM_SUBDIR = 'extensions/things';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pinFile = join(root, 'UPSTREAM');
const modDir = join(root, 'modification');
const buildDir = join(root, 'build');
const cacheDir = join(root, '.cache');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

// ---- 1. Resolve which upstream commit to build from -------------------------
const args = process.argv.slice(2);
const vanilla = args.includes('--vanilla');
const arg = args.find((a) => a !== '--vanilla');
let ref = arg === '--latest' ? 'main' : arg;
const pinned = existsSync(pinFile) ? readFileSync(pinFile, 'utf8').trim() : '';
if (!ref && !pinned) ref = 'main';

// ---- 2. Fetch the upstream folder (cached per commit) -----------------------
function fetchUpstream(refToFetch) {
  mkdirSync(cacheDir, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'things-upstream-'));
  try {
    git(work, 'init', '-q');
    git(work, 'remote', 'add', 'origin', UPSTREAM_URL);
    git(work, 'sparse-checkout', 'set', UPSTREAM_SUBDIR);
    git(work, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', refToFetch);
    git(work, 'checkout', '-q', 'FETCH_HEAD');
    const sha = git(work, 'rev-parse', 'HEAD');
    const dest = join(cacheDir, sha);
    if (!existsSync(dest)) cpSync(join(work, UPSTREAM_SUBDIR), dest, { recursive: true });
    return sha;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

let sha;
if (ref) {
  console.log(`Fetching ${UPSTREAM_SUBDIR} @ ${ref} ...`);
  sha = fetchUpstream(ref);
  writeFileSync(pinFile, `${sha}\n`);
  console.log(`Pinned upstream to ${sha}`);
} else {
  sha = pinned;
  if (!existsSync(join(cacheDir, sha))) {
    console.log(`Fetching ${UPSTREAM_SUBDIR} @ ${sha} ...`);
    fetchUpstream(sha);
  }
}

// ---- 3. Start from a clean copy of upstream ---------------------------------
// Keep build/node_modules between builds so reinstalling isn't needed every time.
mkdirSync(buildDir, { recursive: true });
for (const name of readdirSync(buildDir)) {
  if (name !== 'node_modules') rmSync(join(buildDir, name), { recursive: true, force: true });
}
cpSync(join(cacheDir, sha), buildDir, { recursive: true });

// ---- 4. Overlay modification/ -----------------------------------------------
const SKIP = new Set(['.gitkeep', 'package.json', 'CHANGELOG.md', 'patches']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

if (existsSync(modDir) && !vanilla) {
  for (const file of walk(modDir)) {
    const rel = relative(modDir, file);
    if (SKIP.has(rel.split('/')[0]) || SKIP.has(rel)) continue;
    const target = join(buildDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(file, target);
  }

  // package.json: deep merge
  const modPkg = join(modDir, 'package.json');
  if (existsSync(modPkg)) {
    const merge = (base, extra) => {
      if (Array.isArray(base) && Array.isArray(extra)) {
        const seen = new Set(base.map((v) => JSON.stringify(v)));
        return [...base, ...extra.filter((v) => !seen.has(JSON.stringify(v)))];
      }
      if (base && extra && typeof base === 'object' && typeof extra === 'object' && !Array.isArray(base)) {
        const out = { ...base };
        for (const [k, v] of Object.entries(extra)) out[k] = k in base ? merge(base[k], v) : v;
        return out;
      }
      return extra;
    };
    const pkgPath = join(buildDir, 'package.json');
    const merged = merge(JSON.parse(readFileSync(pkgPath, 'utf8')), JSON.parse(readFileSync(modPkg, 'utf8')));
    writeFileSync(pkgPath, `${JSON.stringify(merged, null, 2)}\n`);
  }

  // CHANGELOG.md: insert entries under upstream's title
  const modLog = join(modDir, 'CHANGELOG.md');
  if (existsSync(modLog)) {
    const entries = readFileSync(modLog, 'utf8').replace(/^# .*\n+/, '').trimEnd();
    const logPath = join(buildDir, 'CHANGELOG.md');
    const upstreamLog = readFileSync(logPath, 'utf8');
    const m = upstreamLog.match(/^# .*\n+/);
    const head = m ? m[0] : '';
    writeFileSync(logPath, `${head}${entries}\n\n${upstreamLog.slice(head.length)}`);
  }

  // patches
  const patchDir = join(modDir, 'patches');
  if (existsSync(patchDir)) {
    for (const p of readdirSync(patchDir).filter((n) => n.endsWith('.patch')).sort()) {
      console.log(`Applying ${p}`);
      git(buildDir, 'apply', join(patchDir, p));
    }
  }
}

console.log(`Built build/ from upstream ${sha.slice(0, 12)}${vanilla ? ' (vanilla, no modification/)' : ' + modification/'}`);
