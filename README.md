# things-raycast

Working repo for a fork of the [Things](https://www.raycast.com/loris/things) Raycast extension.

| Path | What it is |
|---|---|
| `published/` | The `extensions/things` folder from [raycast/extensions](https://github.com/raycast/extensions) (MIT, by loris and contributors). This is the part that can be published or sent upstream. |
| `tests/` | Vitest regression tests for `published/`. They never ship with the extension. |
| `scripts/sync-upstream.sh` | Pulls the latest upstream `things` folder into `published/`. |
| `UPSTREAM` | The upstream commit SHA that `published/` was last synced from. |

## Commands

```sh
npm install        # test tooling only; the extension's own deps live in published/
npm test           # run the regression tests
npm run sync       # sync upstream (or: scripts/sync-upstream.sh <ref>)
```

## How syncing works

`sync-upstream.sh` sparse-clones only `extensions/things`, commits the snapshot to
the `upstream` branch (under `published/`), then merges `upstream` into the current
branch. Local changes in `published/` are three-way merged with upstream changes, so
conflicts show up as normal git conflicts.

## Running the extension

```sh
cd published && npm install && npm run dev
```

## Tests

Tests import straight from `published/src`. `@raycast/api` is aliased to
`tests/mocks/raycast-api.ts` in `vitest.config.ts`, so only code that doesn't need a
running Raycast can be tested directly; extend the mock as needed.

## License

`published/` is MIT-licensed (`"license": "MIT"` in its `package.json`). Keep the
original author and contributor credits when changing it.
