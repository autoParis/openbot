#!/usr/bin/env bash
set -euo pipefail

app_dir="$1"
fork_dir="$2"
force="${FORCE_BUILD:-false}"

upstream_sha="$(git -C "$app_dir" rev-parse HEAD)"
patch_sha="$(git -C "$fork_dir" rev-parse HEAD)"
marker="upstream ${upstream_sha} patch ${patch_sha}"

latest_notes="$(gh release view --repo "$GITHUB_REPOSITORY" --json body --jq .body 2>/dev/null || true)"
if [[ "$force" != "true" && "$latest_notes" == *"$marker"* ]]; then
  echo "No new upstream commit or patch. Nothing to build."
  echo "build=false" >> "$GITHUB_OUTPUT"
  exit 0
fi

mapfile -t commits < <(git -C "$fork_dir" log --reverse --format=%H --grep='^Android: ' HEAD)
if (( ${#commits[@]} == 0 )); then
  echo "No 'Android: ' commits on the fork branch." >&2
  exit 1
fi

git -C "$app_dir" config user.name "OpenBot test build"
git -C "$app_dir" config user.email "actions@users.noreply.github.com"
for sha in "${commits[@]}"; do
  git -C "$fork_dir" format-patch -1 --stdout "$sha" | git -C "$app_dir" am --3way
done

version="$(node -p "require('./${app_dir}/apps/mobile/app.json').expo.version")"
{
  echo "build=true"
  echo "marker=${marker}"
  echo "version=${version}"
  echo "upstream_short=${upstream_sha:0:7}"
} >> "$GITHUB_OUTPUT"
