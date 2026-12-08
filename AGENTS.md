# Agent notes

Read `README.md` first for the layout, commands and overlay rules.

## Goal and background

Add tag management (View Tags, Create Tag) to the existing Raycast **Things** extension
(`extensions/things` in https://github.com/raycast/extensions, MIT, author `loris`) by
opening a PR through `npm run publish`, instead of shipping a separate extension.

- The standalone extension is in `~/GitHub/things-tags-raycast`, PR
  https://github.com/raycast/extensions/pull/34451. Reviewer @0xdhrv asked for the
  features to go into the existing Things extension (duplicate-extension guideline).
- Plan: contribute upstream; if it's declined, keep this as a personal fork. Sharing a
  fork publicly is allowed by MIT. No Raycast rule found requiring a public or private
  source repo, but no developer-specific terms page was found either.
- The Things source is public in the monorepo. loris has no standalone repo.
- Why a build step: `npm run publish` replaces the whole `extensions/things` folder in
  the fork (read from minified CLI code; not run), so the folder submitted must be full
  Things source plus our additions.

## Rules

- `build/` and `.cache/` are generated and gitignored. Never edit `build/`; change
  `modification/` (or `personal/`) and run `npm run build` / `npm run personal`.
- Keep `modification/` additive and upstream-friendly (Raycast conventions, a
  CHANGELOG entry using `{PR_MERGE_DATE}`, MIT, existing contributors kept). Don't edit
  existing Things files unless needed. Put local-only experiments in `personal/`; publish
  never includes it.
- `UPSTREAM` is written by `scripts/build.mts`; don't edit it by hand.
- Tests live in `tests/` (vitest) and import from `../build/src`. They must not go
  into `modification/`.
- Keep the tag port in its own commit, separate from scaffolding.
- Never run `npm run publish` or push anywhere without the user's explicit go-ahead; it
  opens a public PR.
- For Raycast API / UI behavior (List, hooks, pagination, preferences, etc.), check
  https://developers.raycast.com (prefer `.md` URLs) before answering or implementing.
  Do not rely on memory of the API.

## Build notes

- `npm run build` compiles `build/` and refreshes Raycast (via a short `ray develop`
  start/stop), so commands removed by `npm run build -- --vanilla` disappear from Raycast.
  Pass flags with `npm run build -- --latest` / `--vanilla` / `--personal`. `npm test`
  only assembles (`--no-compile`) and never includes `personal/`.
- `npm run dev` / `npm run personal` keep `ray develop` running and mirror overlay saves
  into `build/`. While either runs, every build/test script refuses to start (rebuilding
  `build/` under it breaks it). Don't start them from an agent session; they never exit.
- `ray build` alone doesn't tell Raycast anything; stale commands then show
  "Missing executable".

## State (nothing pushed, no remote)

- Structure and build script: done.
- Tag port: done as its own commit. Files are in `modification/src/` (`view-tags.tsx`,
  `create-tag.tsx`, `tags/{model,api,use-tags,tag-form,merge-picker}.ts(x)`), plus
  `modification/package.json` (2 commands, contributor `danielhaven`) and
  `modification/CHANGELOG.md` (`[Manage Tags] - {PR_MERGE_DATE}`).
- Checked: `npm test` (17 pass), `ray lint` clean, `ray build` compiles and type-checks.
- Not checked: using the commands inside Raycast.

## Open items

1. Smoke-test View Tags, Create Tag, edit, merge, delete in Raycast. Tag code uses JXA
   via `runAppleScript`; the Things extension has its own JXA/SQL layer (`api-jxa.ts`,
   `api-sql.ts`), which a reviewer may ask us to reuse.
2. Confirm `contributors` entry `danielhaven` is the user's Raycast username.
3. Optional: add screenshots to `modification/metadata/` (upstream has 3).
4. Publishing (needs explicit approval):
   - `npm run publish` does all of it (latest build so the PR can't revert newer upstream changes, install, lint, tests, confirmation prompt, `ray publish`).
     It needs a TTY, so agents can't run it; `npm run publish -- --dry-run` is safe to run.
   - Never run `npm run publish` (or `ray publish`) from `build/` directly: the CLI runs git
     in its working folder (checks out the repo's commits), which here is this repo. The
     script publishes from a throwaway repo in the temp folder instead (`scripts/publish-repo.mts`).
   - `LATEST` (tracked, like `UPSTREAM`) holds the commit of this repo whose `modification/` was last
     published; the script writes it after a successful publish — commit it (and `UPSTREAM`) before
     the next publish. Publish refuses dirty pins and refuses `modification/` entries already on
     upstream. The next PR's commit message lists the commits that touched `modification/` since
     `LATEST`.
   - First publish done: PR https://github.com/raycast/extensions/pull/34582 (`LATEST` was set by hand
     to `c2ca7ec`, the commit that was HEAD when it was published).
   - Close PR #34451 afterward with a short note linking the new PR.
5. Tests only cover pure code (`model.ts`); `@raycast/api` is stubbed in
   `tests/mocks/raycast-api.ts`. Extend the stub if more is tested.
