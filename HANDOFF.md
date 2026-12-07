# Handoff: things-raycast

Read `README.md` and `AGENTS.md` first. This file covers what they don't: why the repo
exists, what's done, and what's left.

## Goal

Add tag management (View Tags, Create Tag) to the existing Raycast **Things** extension
(`extensions/things` in https://github.com/raycast/extensions, MIT, author `loris`) by
opening a PR through `npm run publish`, instead of shipping a separate extension.

## Background

- The standalone extension is in `~/GitHub/things-tags-raycast`, PR
  https://github.com/raycast/extensions/pull/34451. Reviewer @0xdhrv asked for the
  features to go into the existing Things extension (duplicate-extension guideline).
- Plan: contribute upstream; if it's declined, keep this as a personal fork. Sharing a
  fork publicly is allowed by MIT. No Raycast rule found requiring a public or private
  source repo, but no developer-specific terms page was found either.
- The Things source is public in the monorepo. loris has no standalone repo.

## Design

`build/` (gitignored) = upstream `extensions/things` at the commit in `UPSTREAM` +
`modification/`. Built by `scripts/build.mts`. See README for overlay rules.

Why a build step: `npm run publish` replaces the whole `extensions/things` folder in
the fork (read from minified CLI code; not run), so the folder submitted must be full
Things source plus our additions.

## State (all committed on `main`, nothing pushed, no remote)

- Structure and build script: done.
- Tag port: done as its own commit. Files are in `modification/src/` (`view-tags.tsx`,
  `create-tag.tsx`, `tags/{model,api,use-tags,tag-form,merge-picker}.ts(x)`), plus
  `modification/package.json` (2 commands, contributor `danielhaven`) and
  `modification/CHANGELOG.md` (`[Manage Tags] - {PR_MERGE_DATE}`).
- Checked: `npm test` (17 pass), `ray lint` clean, `ray build` compiles and type-checks.
- Not checked: running the commands inside Raycast (`cd build && npm run dev`).

## Open items

1. Run the extension in Raycast and smoke-test View Tags, Create Tag, edit, merge,
   delete. Tag code uses JXA via `runAppleScript`; the Things extension has its own
   JXA/SQL layer (`api-jxa.ts`, `api-sql.ts`), which a reviewer may ask us to reuse.
2. Confirm `contributors` entry `danielhaven` is the user's Raycast username.
3. Optional: add screenshots to `modification/metadata/` (upstream has 3).
4. Publishing. Needs explicit user approval; it opens a public PR:
   - `npm run build:latest` first, or the PR may revert newer upstream changes.
   - `cd build && npm install && npm run lint && npm run publish`.
   - Untested from a gitignored folder inside this repo. The CLI runs git from the
     working folder, so `build/` may need its own `git init`.
   - Close PR #34451 afterward with a short note linking the new PR.
5. Tests only cover pure code (`model.ts`); `@raycast/api` is stubbed in
   `tests/mocks/raycast-api.ts`. Extend the stub if more is tested.

## Constraints from the user

- Keep changes minimal and additive; don't edit existing Things files unless needed.
- Keep the tag port in its own commit, separate from scaffolding.
- Never run `npm run publish` or push anywhere without explicit approval.
