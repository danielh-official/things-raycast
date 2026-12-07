# Agent notes

- `published/` is vendored from raycast/extensions `extensions/things`. Keep changes
  there minimal and upstream-friendly (Raycast conventions, CHANGELOG entry, MIT,
  keep existing contributors). Never hand-edit `UPSTREAM`.
- Do not commit directly to the `upstream` branch; only `scripts/sync-upstream.sh`
  writes to it.
- Tests live in `tests/` (vitest) and must not be added under `published/`.
- Run `npm test` after changing anything in `published/src`.
