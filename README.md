# things-raycast

Workspace for contributing changes to the [Things](https://www.raycast.com/loris/things)
Raycast extension. The extension's source is
`extensions/things` in [raycast/extensions](https://github.com/raycast/extensions)
(MIT, by loris and contributors).

```
upstream extensions/things @ UPSTREAM  +  modification/   --build-->   build/   --publish--> PR
```

| Path | What it is |
|---|---|
| `modification/` | Only what we add or change. This is the only extension source tracked here. |
| `build/` | Generated (gitignored): upstream at the pinned commit plus `modification/`. Run and publish from here. |
| `UPSTREAM` | The upstream commit `build/` is based on. |
| `tests/` | Vitest regression tests that run against `build/`. They never ship with the extension. |
| `scripts/build.mts` | Generates `build/`, compiles it and refreshes Raycast. Needs Node 22.18+ (runs TypeScript natively). |

## Commands

```sh
npm install           # test tooling only
npm run build         # build/ from the pinned upstream commit
npm run build:latest  # move the pin to upstream main, then build
npm run build:vanilla # plain upstream at the pinned commit, without modification/
npm test              # assembles build/ (no compile), then runs the tests
```

Every build also compiles `build/` and tells Raycast to reload the extension, so
removed commands (e.g. View Tags after `build:vanilla`) disappear from Raycast.
Pass `--no-compile` to only assemble `build/`. `--vanilla` combines with `--latest`
or a ref (`node scripts/build.mts --vanilla --latest`). Rebuild without it to get the
modified extension back; `npm test` always assembles the modified one.

For live reload while editing: `cd build && npm run dev`.

## What goes in `modification/`

Paths mirror the extension. The build overlays them on upstream:

- **New files** (`src/...`, `assets/...`) are copied in. Prefer purely additive changes.
- **`package.json`** is merged into upstream's. Objects merge, arrays append
  (commands, contributors), scalars override.
- **`CHANGELOG.md`** entries are inserted under upstream's title.
- **`patches/*.patch`** are applied with `git apply`. Use only when an existing file
  must change; they break if upstream edits the same lines.
- A modified file at the same path as an upstream file replaces it entirely.

## Publishing

`npm run publish` replaces the whole `extensions/things` folder in your fork of
`raycast/extensions`, so a stale `build/` would revert other people's merged changes.
Always rebuild from the latest upstream first:

```sh
npm run build:latest
cd build && npm install && npm run lint && npm run publish
```

The publish step from a gitignored folder inside this repo is untested; the Ray CLI
runs git commands from the working folder, so `build/` may need its own `git init`.

## License

The extension is MIT-licensed. Keep the original author and contributor credits.
