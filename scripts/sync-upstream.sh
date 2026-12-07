#!/usr/bin/env bash
# Pull the latest raycast/extensions `extensions/things` folder into `published/`.
#
# How it works (vendor-branch pattern):
#   1. Sparse-clone only extensions/things from upstream at <ref> (default: main).
#   2. Commit that snapshot to the `upstream` branch, under published/.
#   3. Merge `upstream` into the current branch, so local changes in published/
#      are three-way merged with upstream changes.
#
# Usage: scripts/sync-upstream.sh [ref]     # ref: branch, tag or commit SHA
set -euo pipefail

UPSTREAM_URL="https://github.com/raycast/extensions"
UPSTREAM_SUBDIR="extensions/things"
REF="${1:-main}"

cd "$(git rev-parse --show-toplevel)"

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "Working tree has uncommitted changes; commit or stash them first." >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'git worktree remove --force "$tmp/wt" 2>/dev/null || true; rm -rf "$tmp"' EXIT

echo "Fetching $UPSTREAM_SUBDIR @ $REF from $UPSTREAM_URL ..."
git init -q "$tmp/src"
git -C "$tmp/src" remote add origin "$UPSTREAM_URL"
git -C "$tmp/src" sparse-checkout set "$UPSTREAM_SUBDIR"
git -C "$tmp/src" fetch -q --depth 1 --filter=blob:none origin "$REF"
git -C "$tmp/src" checkout -q FETCH_HEAD
sha="$(git -C "$tmp/src" rev-parse HEAD)"

# Create the (empty) upstream branch on first run.
if ! git rev-parse -q --verify refs/heads/upstream >/dev/null; then
  empty_tree="$(git hash-object -t tree /dev/null)"
  git branch upstream "$(git commit-tree "$empty_tree" -m 'upstream: empty')"
fi

git worktree add -q "$tmp/wt" upstream
if [ "$(cat "$tmp/wt/UPSTREAM" 2>/dev/null || true)" = "$sha" ]; then
  echo "Already at $sha; nothing to do."
else
  mkdir -p "$tmp/wt/published"
  rsync -a --delete --exclude node_modules "$tmp/src/$UPSTREAM_SUBDIR/" "$tmp/wt/published/"
  echo "$sha" > "$tmp/wt/UPSTREAM"
  git -C "$tmp/wt" add -A
  git -C "$tmp/wt" commit -q -m "upstream: raycast/extensions $UPSTREAM_SUBDIR @ ${sha:0:12}"
  echo "Snapshot committed to upstream branch."
fi
git worktree remove --force "$tmp/wt"

merge_args=(--no-edit)
if ! git merge-base HEAD upstream >/dev/null 2>&1; then
  merge_args+=(--allow-unrelated-histories)
fi
git merge "${merge_args[@]}" upstream -m "Merge upstream things @ ${sha:0:12}"
