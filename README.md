# things-raycast

Workspace for contributing changes to the [Things](https://www.raycast.com/loris/things) Raycast extension. The extension's source is `extensions/things` in [raycast/extensions](https://github.com/raycast/extensions) (MIT, by loris and contributors).

| Path                | What it is                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `modification/`     | Changes intended for upstream. This is what `npm run publish` ships.                                     |
| `personal/`         | Local-only overlay for unreleased experiments. Included only with `--personal`; never published.         |
| `build/`            | Generated (gitignored): upstream at the pinned commit plus overlays. Run and publish from here.          |
| `UPSTREAM`          | The upstream commit `build/` is based on.                                                                |
| `LATEST`            | The commit of this repo whose `modification/` was last published as a PR (written by `npm run publish`). |
| `tests/`            | Vitest regression tests that run against `build/`. They never ship with the extension.                   |
| `scripts/build.mts` | Generates `build/`, compiles it and refreshes Raycast. Needs Node 22.18+ (runs TypeScript natively).     |

## Commands

```sh
npm install                      # test tooling only
npm run build                    # build/ from the pinned upstream commit + modification/
npm run build -- --latest        # move the pin to upstream main, then build
npm run build -- --vanilla       # plain upstream at the pinned commit, without overlays
npm run build -- --personal      # also overlay personal/ after modification/
npm run dev                      # same as build, then keep `ray develop` running with live reload
npm run personal                 # same as `npm run dev -- --personal`
npm test                         # assembles build/ (no compile), then runs the tests
npm run lint                     # ray lint on build/ (run a build first)
npm run format                   # prettier --write on everything that isn't gitignored
npm run format:check             # same, check only
```

Flags after `npm run <script> --` go to `scripts/build.mts` and combine freely (e.g. `npm run build -- --vanilla --latest`, `npm run personal -- --latest`).

Every build also compiles `build/` and tells Raycast to reload the extension, so removed commands (e.g. View Tags after `--vanilla`) disappear from Raycast. Pass `--no-compile` to only assemble `build/`. Rebuild without `--vanilla` to get the modified extension back; `npm test` always assembles `modification/` (not `personal/`).

`npm run dev` and `npm run personal` assemble `build/`, start `ray develop` and mirror every save in the active overlay(s) into `build/`, so Raycast reloads as you edit. Changes to `patches/` only print a notice; stop and re-run to apply them. Stop with Ctrl-C. Only one `ray develop` session can exist for the extension, so every build, dev, personal and `npm test` run refuses to start while one is running.

## What goes in `modification/` (and `personal/`)

Paths mirror the extension. The build overlays them on upstream (`personal/` after `modification/` when requested):

- **New files** (`src/...`, `assets/...`) are copied in. Prefer purely additive changes.
- **`package.json`** is merged into upstream's. Objects merge, arrays append (commands, contributors), scalars override.
- **`CHANGELOG.md`** entries are inserted under upstream's title.
- **`patches/*.patch`** are applied with `git apply`. Use only when an existing file must change; they break if upstream edits the same lines.
- A modified file at the same path as an upstream file replaces it entirely.

Keep upstream-bound work in `modification/`. Put local experiments in `personal/`.

## Publishing

```sh
npm run publish              # open or update the PR
npm run publish -- --dry-run # everything except the confirmation and the PR
```

Publishing replaces the whole `extensions/things` folder in your fork of `raycast/extensions`, so a stale `build/` would revert other people's merged changes. The script therefore rebuilds from the latest upstream (moving the `UPSTREAM` pin; commit it afterwards), installs `build/` dependencies, runs `npm run lint` and the tests, and then asks for confirmation before running `ray publish`. If you already have an open PR from the `ext/things` branch (checked through the GitHub API, no login needed), the prompt says it will update that PR and `ray publish` pushes a new commit to it; otherwise it opens a new draft PR. It needs an interactive terminal and a Raycast login (`npx ray login`), and refuses to run while a dev session is active. It never overlays `personal/`.

Don't run `ray publish` (or `npm run publish`) inside `build/` yourself. The Ray CLI runs git commands in its working folder, including checking out that repo's commits, and `build/` sits inside this repo. The script avoids that by publishing from a throwaway git repo in the temp folder: a commit of plain upstream (tagged `__raycast_latest_publish_ext/things__`, because the CLI compares the tagged commit with the fork's copy to find edits by others), then one commit per commit of this repo that touched `modification/` since `LATEST`, the last one carrying `build/`. The CLI turns those into the PR's commit message. A `--dry-run` keeps the repo and prints its path.

After a successful publish the script writes the current commit to `LATEST` (refusing to publish if `modification/` has uncommitted changes, so that commit really matches the PR). Commit `LATEST` and the moved `UPSTREAM` pin **before the next publish** — the script refuses to start if those pins are still dirty. It also rebuilds from latest upstream first and refuses if `modification/` still contains files, commands, contributors, or changelog entries that are already on that upstream (so a merged feature is not re-shipped in the next PR).
