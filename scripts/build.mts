#!/usr/bin/env node
// Builds build/ = upstream raycast/extensions `extensions/things` (at the commit in
// UPSTREAM) + everything in modification/.
//
//   node scripts/build.mts            build from the commit pinned in UPSTREAM
//   node scripts/build.mts --latest   resolve upstream main, update UPSTREAM, then build
//   node scripts/build.mts <ref>      same as --latest but for a branch, tag or SHA
//   node scripts/build.mts --vanilla  skip modification/: build plain upstream (combines with the above)
//   node scripts/build.mts --no-compile  only assemble build/; skip the Raycast compile step
//   node scripts/build.mts --dev      assemble, then keep `ray develop` running and copy changes
//                                     from modification/ into build/ as you save (combines with the above)
//
// Unless --no-compile or --dev is given, the result is also compiled and Raycast is told to
// reload the extension (see compileAndRefreshRaycast), so commands that were removed
// disappear from Raycast.
//
// Overlay rules for modification/:
//   package.json   merged into upstream's: objects merge recursively, arrays append
//                  (skipping duplicates), scalars override.
//   CHANGELOG.md   its entries (everything after any "# Title" line) are inserted
//                  right below upstream's title.
//   patches/*.patch  applied with `git apply`, in filename order. Avoid if possible;
//                  additive changes never conflict with upstream.
//   anything else  copied over build/, replacing upstream files of the same path.
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const UPSTREAM_URL = 'https://github.com/raycast/extensions';
const UPSTREAM_SUBDIR = 'extensions/things';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pinFile = join(root, 'UPSTREAM');
const modDir = join(root, 'modification');
const buildDir = join(root, 'build');
const cacheDir = join(root, '.cache');
// `ray develop` records its pid here while it runs (extension name: "things").
const rayPidFile = join(homedir(), '.config', 'raycast', 'extensions', 'things', 'cli.pid');

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

// ---- 0. Arguments, and a guard against a running dev session ------------------
const FLAGS = ['--vanilla', '--no-compile', '--dev'];
const args = process.argv.slice(2);
const vanilla = args.includes('--vanilla');
const dev = args.includes('--dev');
const compile = !args.includes('--no-compile') && !dev;
const arg = args.find((a) => !FLAGS.includes(a));
let ref: string | undefined = arg === '--latest' ? 'main' : arg;

// `ray develop` kills any earlier session of the same extension, and rebuilding build/
// under a running session breaks it, so refuse instead.
function runningRaySession(): number | undefined {
  try {
    const pid = Number(readFileSync(rayPidFile, 'utf8').trim());
    process.kill(pid, 0);
    const command = execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' });
    return command.includes('ray') ? pid : undefined;
  } catch {
    return undefined;
  }
}

const session = runningRaySession();
if (session) {
  console.error(
    `A Raycast dev session (ray develop, pid ${session}) is running. Stop it first (Ctrl-C in its terminal, or kill ${session}).`,
  );
  process.exit(1);
}

// ---- 1. Resolve which upstream commit to build from -------------------------
const pinned = existsSync(pinFile) ? readFileSync(pinFile, 'utf8').trim() : '';
if (!ref && !pinned) ref = 'main';

// ---- 2. Fetch the upstream folder (cached per commit) -----------------------
function fetchUpstream(refToFetch: string): string {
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

let sha: string;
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
const upstreamDir = join(cacheDir, sha);

// ---- 3. Start from a clean copy of upstream ---------------------------------
// Keep build/node_modules between builds so reinstalling isn't needed every time.
mkdirSync(buildDir, { recursive: true });
for (const name of readdirSync(buildDir)) {
  if (name !== 'node_modules') rmSync(join(buildDir, name), { recursive: true, force: true });
}
cpSync(upstreamDir, buildDir, { recursive: true });

// ---- 4. Overlay modification/ -----------------------------------------------
// Files that aren't copied as-is. package.json and CHANGELOG.md are merged, patches are applied.
const SPECIAL = new Set(['.gitkeep', 'package.json', 'CHANGELOG.md', 'patches']);
const isSpecial = (rel: string) => SPECIAL.has(rel.split('/')[0]);

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

type Json = Record<string, unknown>;
const merge = (base: unknown, extra: unknown): unknown => {
  if (Array.isArray(base) && Array.isArray(extra)) {
    const seen = new Set(base.map((v) => JSON.stringify(v)));
    return [...base, ...extra.filter((v) => !seen.has(JSON.stringify(v)))];
  }
  if (base && extra && typeof base === 'object' && typeof extra === 'object' && !Array.isArray(base)) {
    const out: Json = { ...(base as Json) };
    for (const [k, v] of Object.entries(extra as Json)) out[k] = k in out ? merge(out[k], v) : v;
    return out;
  }
  return extra;
};

// package.json: deep merge. Always starts from upstream's copy, so it can be re-run.
function applyPackageJson() {
  const modPkg = join(modDir, 'package.json');
  const upstream = JSON.parse(readFileSync(join(upstreamDir, 'package.json'), 'utf8'));
  const merged = existsSync(modPkg) ? merge(upstream, JSON.parse(readFileSync(modPkg, 'utf8'))) : upstream;
  writeFileSync(join(buildDir, 'package.json'), `${JSON.stringify(merged, null, 2)}\n`);
}

// CHANGELOG.md: insert entries under upstream's title. Also starts from upstream's copy.
function applyChangelog() {
  const modLog = join(modDir, 'CHANGELOG.md');
  const upstreamLog = readFileSync(join(upstreamDir, 'CHANGELOG.md'), 'utf8');
  if (!existsSync(modLog)) return writeFileSync(join(buildDir, 'CHANGELOG.md'), upstreamLog);
  const entries = readFileSync(modLog, 'utf8')
    .replace(/^# .*\n+/, '')
    .trimEnd();
  const head = upstreamLog.match(/^# .*\n+/)?.[0] ?? '';
  writeFileSync(join(buildDir, 'CHANGELOG.md'), `${head}${entries}\n\n${upstreamLog.slice(head.length)}`);
}

function applyPatches() {
  const patchDir = join(modDir, 'patches');
  if (!existsSync(patchDir)) return;
  for (const p of readdirSync(patchDir)
    .filter((n) => n.endsWith('.patch'))
    .sort()) {
    console.log(`Applying ${p}`);
    git(buildDir, 'apply', join(patchDir, p));
  }
}

// Copies one modification/ file into build/. If it was deleted, upstream's version comes back
// (or the file goes away, if upstream has no such file).
function syncOverlayFile(rel: string) {
  const source = join(modDir, rel);
  const target = join(buildDir, rel);
  const original = join(upstreamDir, rel);
  if (existsSync(source)) {
    mkdirSync(dirname(target), { recursive: true });
    cpSync(source, target);
  } else if (existsSync(original)) {
    cpSync(original, target);
  } else {
    rmSync(target, { force: true });
  }
}

if (existsSync(modDir) && !vanilla) {
  for (const file of walk(modDir)) {
    const rel = relative(modDir, file);
    if (!isSpecial(rel)) syncOverlayFile(rel);
  }
  applyPackageJson();
  applyChangelog();
  applyPatches();
}

console.log(
  `Built build/ from upstream ${sha.slice(0, 12)}${vanilla ? ' (vanilla, no modification/)' : ' + modification/'}`,
);

// ---- 5. Compile and tell Raycast ----------------------------------------------
function installDependencies() {
  if (existsSync(join(buildDir, 'node_modules'))) return;
  console.log('Installing build/ dependencies ...');
  execFileSync('npm', ['install'], { cwd: buildDir, stdio: 'inherit' });
}

const rayBin = join(buildDir, 'node_modules', '.bin', 'ray');

// `ray build` only writes files; Raycast keeps listing commands that no longer exist
// ("Missing executable"). `ray develop` builds and also tells Raycast to reload the
// extension's manifest, so run it just until the build is done, then stop it (which
// tells Raycast that development mode ended).
function compileAndRefreshRaycast(): Promise<void> {
  installDependencies();
  return new Promise((done, fail) => {
    const ray = spawn(rayBin, ['develop'], { cwd: buildDir, stdio: ['ignore', 'pipe', 'inherit'] });
    let built = false;
    ray.stdout.on('data', (chunk: Buffer) => {
      process.stdout.write(chunk);
      if (!built && chunk.toString().includes('built extension successfully')) {
        built = true;
        ray.kill('SIGTERM');
      }
    });
    ray.on('error', fail);
    ray.on('close', (code) =>
      built ? done() : fail(new Error(`ray develop exited with code ${code} before the build finished`)),
    );
  });
}

// ---- 6. Dev mode: ray develop + copy modification/ changes into build/ ---------
// ray develop watches build/ and reloads Raycast, but you edit modification/, so mirror
// every save. Plain files are copied; package.json and CHANGELOG.md are re-merged from
// upstream's copy. Patches would need a full rebuild, so they only print a notice.
function develop(): Promise<number> {
  installDependencies();
  const ray = spawn(rayBin, ['develop'], { cwd: buildDir, stdio: 'inherit' });

  let watcher: ReturnType<typeof watch> | undefined;
  if (existsSync(modDir) && !vanilla) {
    const pending = new Set<string>();
    let timer: NodeJS.Timeout | undefined;
    const flush = () => {
      for (const rel of pending) {
        try {
          if (rel === 'package.json') applyPackageJson();
          else if (rel === 'CHANGELOG.md') applyChangelog();
          else if (rel.split('/')[0] === 'patches')
            console.log('patches/ changed: stop and re-run the dev script to apply it');
          else if (!isSpecial(rel)) syncOverlayFile(rel);
          else continue;
          console.log(`synced ${rel}`);
        } catch (e) {
          console.error(`could not sync ${rel}: ${e instanceof Error ? e.message : e}`);
        }
      }
      pending.clear();
    };
    watcher = watch(modDir, { recursive: true }, (_event, filename) => {
      // Skip editor temp files and directories (their files report their own events).
      if (!filename || basename(filename).startsWith('.') || filename.endsWith('~')) return;
      const full = join(modDir, filename);
      if (existsSync(full) && statSync(full).isDirectory()) return;
      pending.add(filename);
      clearTimeout(timer);
      timer = setTimeout(flush, 100);
    });
  }

  // Ctrl-C reaches ray directly through the terminal. Staying alive until it exits (and
  // passing on termination signals) lets ray tell Raycast the session ended.
  process.on('SIGINT', () => {});
  for (const signal of ['SIGTERM', 'SIGHUP'] as const) process.on(signal, () => ray.kill(signal));

  return new Promise((done) => {
    ray.on('close', (code) => {
      watcher?.close();
      done(code ?? 0);
    });
  });
}

if (dev) process.exit(await develop());
if (compile) await compileAndRefreshRaycast();
