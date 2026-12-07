# Agent notes

- `build/` and `.cache/` are generated and gitignored. Never edit `build/`; change
  `modification/` and run `npm run build`.
- Keep `modification/` additive and upstream-friendly (Raycast conventions, a
  CHANGELOG entry using `{PR_MERGE_DATE}`, MIT, existing contributors kept).
- `UPSTREAM` is written by `scripts/build.mts`; don't edit it by hand.
- Tests live in `tests/` (vitest) and import from `../build/src`. They must not go
  into `modification/`.
- Never run `npm run publish` without the user's explicit go-ahead; it opens a public PR.
